import type { Context } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { usuarios, type Usuario } from "../db/schema";
import { canjearCodigo, crearSolicitud, type IdentidadGoogle } from "../shared/google-oauth";
import { obtenerDb } from "./db";
import type { AppEnv, Env } from "./env";
import { secreto, siHayTabla } from "./seguridad";

const COOKIE = "hechicero_google";
const RUTA = "/api/acceso/google";
const vuelta = (c: Context<AppEnv>) => `${new URL(c.req.url).origin}${RUTA}/vuelta`;

function credenciales(env: Env) {
  return env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clienteId: env.GOOGLE_CLIENT_ID, clienteSecreto: env.GOOGLE_CLIENT_SECRET } : null;
}
export const conGoogle = (env: Env) => credenciales(env) !== null;

const esquemaCookie = z.object({ estado: z.string().min(20), nonce: z.string().min(20), verificador: z.string().min(20) });

export async function irAGoogle(c: Context<AppEnv>): Promise<string | null> {
  const cred = credenciales(c.env);
  if (!cred) return null;
  const { url, solicitud } = await crearSolicitud(cred.clienteId, vuelta(c));
  await setSignedCookie(c, COOKIE, JSON.stringify(solicitud), secreto(c), {
    path: RUTA,
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    // Lax y no Strict: la vuelta llega desde google.com
    sameSite: "Lax",
    maxAge: 600,
  });
  return url;
}

/** Quién volvió de Google, o null si canceló o si esta vuelta no la pidió este navegador. */
export async function identidadDeVuelta(c: Context<AppEnv>): Promise<IdentidadGoogle | null> {
  const cred = credenciales(c.env);
  const cookie = await getSignedCookie(c, secreto(c), COOKIE);
  deleteCookie(c, COOKIE, { path: RUTA });
  const codigo = c.req.query("code");
  if (!cred || !cookie || !codigo) return null;
  try {
    const solicitud = esquemaCookie.parse(JSON.parse(cookie));
    if (c.req.query("state") !== solicitud.estado) return null;
    return await canjearCodigo({ ...cred, vuelta: vuelta(c), codigo, solicitud });
  } catch (e) {
    console.error("Entrar con Google:", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * El dueño activo de esa cuenta de Google. La primera vez se busca por correo y queda ligada;
 * después solo entra esa misma cuenta.
 */
export async function duenoDeGoogle(c: Context<AppEnv>, quien: IdentidadGoogle): Promise<Usuario | null> {
  const db = obtenerDb(c.env.DB);
  const dueno = (donde: ReturnType<typeof eq>) => db.query.usuarios.findFirst({ where: and(donde, eq(usuarios.rol, "dueno"), eq(usuarios.activo, true)) });
  const ligada = await c.env.DB.prepare("SELECT usuario_id FROM cuentas_google WHERE sub = ?").bind(quien.sub).first<{ usuario_id: number }>();
  if (ligada) return (await dueno(eq(usuarios.id, ligada.usuario_id))) ?? null;
  const porCorreo = await dueno(eq(usuarios.correo, quien.correo));
  if (!porCorreo) return null;
  // Si ese dueño ya tiene otra cuenta ligada, no se toca y no entra
  const nueva = await c.env.DB.prepare("INSERT INTO cuentas_google (usuario_id, sub, ligada_en) VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING usuario_id")
    .bind(porCorreo.id, quien.sub, Date.now())
    .first();
  return nueva ? porCorreo : null;
}

/** Al cambiar el correo de alguien, la próxima cuenta de Google se liga de nuevo. */
export const desligarGoogle = (c: Context<AppEnv>, usuarioId: number) =>
  siHayTabla(c.env.DB.prepare("DELETE FROM cuentas_google WHERE usuario_id = ?").bind(usuarioId).run(), null);
