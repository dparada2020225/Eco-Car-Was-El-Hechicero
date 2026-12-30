import type { Context } from "hono";
import { aBase32, pasoValido } from "../shared/totp";
import type { AppEnv } from "./env";

const texto = new TextEncoder();
const aB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const deB64 = (t: string) => Uint8Array.from(atob(t), (x) => x.charCodeAt(0));

export function secreto(c: Context<AppEnv>): string {
  const s = c.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    throw new Error("Falta SESSION_SECRET (mínimo 32 caracteres) en .dev.vars o en los secretos del Worker");
  }
  return s;
}

export async function firmar(c: Context<AppEnv>, dato: string): Promise<string> {
  const llave = await crypto.subtle.importKey("raw", texto.encode(secreto(c)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return aB64(new Uint8Array(await crypto.subtle.sign("HMAC", llave, texto.encode(dato))));
}

/** Si la migración 0006 todavía no está aplicada, la función se comporta como si la tabla estuviera vacía. */
export async function siHayTabla<T>(consulta: Promise<T>, siNo: T): Promise<T> {
  try {
    return await consulta;
  } catch (e) {
    if (/no such table/i.test(`${e} ${(e as { cause?: unknown }).cause ?? ""}`)) return siNo;
    throw e;
  }
}

// ───────── Freno por conexión ─────────

/** true si esta conexión ya pasó del máximo en la ventana. Se cuenta en una sola sentencia: dos peticiones a la vez no se pisan. */
export async function pasoElLimite(c: Context<AppEnv>, que: string, maximo: number, ventanaMs: number): Promise<boolean> {
  const ip = c.req.header("cf-connecting-ip") ?? "local";
  const ahora = Date.now();
  const clave = await firmar(c, `limite:${que}:${ip}`);
  const fila = await siHayTabla(
    c.env.DB.prepare(
      `INSERT INTO limites (clave, veces, hasta) VALUES (?1, 1, ?2)
       ON CONFLICT(clave) DO UPDATE SET
         veces = CASE WHEN hasta < ?3 THEN 1 ELSE veces + 1 END,
         hasta = CASE WHEN hasta < ?3 THEN ?2 ELSE hasta END
       RETURNING veces`,
    )
      .bind(clave, ahora + ventanaMs, ahora)
      .first<{ veces: number }>(),
    null,
  );
  if (fila?.veces === 1) await c.env.DB.prepare("DELETE FROM limites WHERE hasta < ?").bind(ahora).run();
  return !!fila && fila.veces > maximo;
}

// ───────── Verificación en dos pasos ─────────

interface Fila {
  secreto_cifrado: string;
  confirmado: number;
  ultimo_paso: number;
  respaldos_json: string;
}

async function llaveCifrado(c: Context<AppEnv>) {
  const base = await crypto.subtle.importKey("raw", texto.encode(secreto(c)), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: texto.encode("segundo-factor-v1") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function cifrar(c: Context<AppEnv>, claro: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const datos = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await llaveCifrado(c), texto.encode(claro));
  return `${aB64(iv)}.${aB64(new Uint8Array(datos))}`;
}

async function descifrar(c: Context<AppEnv>, guardado: string) {
  const [iv = "", datos = ""] = guardado.split(".");
  const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(iv) }, await llaveCifrado(c), deB64(datos));
  return new TextDecoder().decode(claro);
}

const SIN_TABLA = Symbol("sin tabla");
const leer = (c: Context<AppEnv>, usuarioId: number) =>
  siHayTabla<Fila | null | typeof SIN_TABLA>(
    c.env.DB.prepare("SELECT secreto_cifrado, confirmado, ultimo_paso, respaldos_json FROM segundo_factor WHERE usuario_id = ?")
      .bind(usuarioId)
      .first<Fila>(),
    SIN_TABLA,
  );

export async function estadoDosPasos(c: Context<AppEnv>, usuarioId: number) {
  const fila = await leer(c, usuarioId);
  if (fila === SIN_TABLA) return { disponible: false, activo: false, respaldos: 0 };
  const activo = !!fila?.confirmado;
  return { disponible: true, activo, respaldos: activo ? (JSON.parse(fila!.respaldos_json) as string[]).length : 0 };
}

/** Crea un secreto nuevo sin activarlo: se activa al escribir el primer código. */
export async function iniciarDosPasos(c: Context<AppEnv>, usuarioId: number, correo: string) {
  const clave = aBase32(crypto.getRandomValues(new Uint8Array(20)));
  const r = await c.env.DB.prepare(
    `INSERT INTO segundo_factor (usuario_id, secreto_cifrado) VALUES (?1, ?2)
     ON CONFLICT(usuario_id) DO UPDATE SET secreto_cifrado = ?2, ultimo_paso = 0 WHERE confirmado = 0`,
  )
    .bind(usuarioId, await cifrar(c, clave))
    .run();
  if (!r.meta.changes) return null;
  const enlace = `otpauth://totp/${encodeURIComponent(`El Hechicero:${correo}`)}?secret=${clave}&issuer=${encodeURIComponent("El Hechicero")}`;
  return { clave, enlace };
}

const normalizar = (codigo: string) => codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
const hashRespaldo = (c: Context<AppEnv>, usuarioId: number, codigo: string) => firmar(c, `respaldo:${usuarioId}:${codigo}`);

/** Revisa un código de la app (6 dígitos) o uno de respaldo, y lo gasta: ninguno sirve dos veces. */
export async function gastarCodigo(c: Context<AppEnv>, usuarioId: number, crudo: string, confirmando = false): Promise<boolean> {
  const fila = await leer(c, usuarioId);
  if (!fila || fila === SIN_TABLA || !!fila.confirmado === confirmando) return false;
  const codigo = normalizar(crudo);
  if (/^\d{6}$/.test(codigo)) {
    const paso = await pasoValido(await descifrar(c, fila.secreto_cifrado), codigo, fila.ultimo_paso, Date.now());
    if (paso === null) return false;
    const r = await c.env.DB.prepare("UPDATE segundo_factor SET ultimo_paso = ?1 WHERE usuario_id = ?2 AND ultimo_paso < ?1").bind(paso, usuarioId).run();
    return r.meta.changes === 1;
  }
  if (confirmando || codigo.length !== 10) return false;
  const hash = await hashRespaldo(c, usuarioId, codigo);
  const lista = JSON.parse(fila.respaldos_json) as string[];
  if (!lista.includes(hash)) return false;
  const r = await c.env.DB.prepare("UPDATE segundo_factor SET respaldos_json = ? WHERE usuario_id = ? AND respaldos_json = ?")
    .bind(JSON.stringify(lista.filter((x) => x !== hash)), usuarioId, fila.respaldos_json)
    .run();
  return r.meta.changes === 1;
}

/** Activa los dos pasos y devuelve 8 códigos de respaldo (solo se ven esta vez). */
export async function confirmarDosPasos(c: Context<AppEnv>, usuarioId: number, codigo: string): Promise<string[] | null> {
  if (!(await gastarCodigo(c, usuarioId, codigo, true))) return null;
  const codigos = Array.from({ length: 8 }, () => aBase32(crypto.getRandomValues(new Uint8Array(7))).slice(0, 10));
  const hashes = await Promise.all(codigos.map((x) => hashRespaldo(c, usuarioId, x)));
  await c.env.DB.prepare("UPDATE segundo_factor SET confirmado = 1, respaldos_json = ? WHERE usuario_id = ?").bind(JSON.stringify(hashes), usuarioId).run();
  return codigos.map((x) => `${x.slice(0, 5)}-${x.slice(5)}`);
}

export const quitarDosPasos = (c: Context<AppEnv>, usuarioId: number) =>
  c.env.DB.prepare("DELETE FROM segundo_factor WHERE usuario_id = ?").bind(usuarioId).run();
