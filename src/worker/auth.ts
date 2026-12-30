import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { and, eq, gt, or } from "drizzle-orm";
import { auditoria, usuarios, type Usuario } from "../db/schema";
import { puede, type Permiso } from "../shared/permisos";
import { obtenerDb } from "./db";
import type { AppEnv } from "./env";
import { INACTIVIDAD_MS, MARGEN_INACTIVIDAD_MS } from "../shared/inactividad";
import type { Rol } from "../shared/permisos";
import { firmar, secreto } from "./seguridad";

export const COOKIE_DISPOSITIVO = "hechicero_dispositivo";
export const COOKIE_SESION = "hechicero_sesion";

export const DURACION_DISPOSITIVO_MS = 90 * 24 * 60 * 60 * 1000; // 90 días
export const DURACION_SESION_MS = 12 * 60 * 60 * 1000; // un turno: 12 horas

interface CargaDispositivo {
  d: string; // id aleatorio del dispositivo
  u: number; // dueño que lo autorizó
  v: string; // huella de su contraseña al autorizar
  exp: number;
}

interface CargaSesion {
  u: number; // usuario
  d: string; // dispositivo donde inició
  v: string; // huella de su PIN y contraseña al entrar
  exp: number;
  a?: number; // última vez que la persona tocó la tablet
}

function opcionesCookie(c: Context<AppEnv>, maxAgeMs: number) {
  const https = new URL(c.req.url).protocol === "https:";
  return {
    path: "/",
    httpOnly: true,
    secure: https,
    sameSite: "Strict" as const,
    maxAge: Math.floor(maxAgeMs / 1000),
  };
}

async function leer<T extends { exp: number }>(c: Context<AppEnv>, nombre: string): Promise<T | null> {
  const valor = await getSignedCookie(c, secreto(c), nombre);
  if (!valor) return null;
  try {
    const carga = JSON.parse(valor) as T;
    if (typeof carga.exp !== "number" || carga.exp < Date.now()) return null;
    return carga;
  } catch {
    return null;
  }
}

/**
 * Huella de las credenciales actuales. Va dentro de la cookie: al cambiar la contraseña o el PIN
 * la huella ya no coincide y todas las cookies anteriores dejan de servir, en cualquier aparato.
 */
const huella = (c: Context<AppEnv>, u: Usuario, de: "dispositivo" | "sesion") =>
  firmar(c, `${de}:${u.id}:${u.contrasenaHash ?? ""}:${de === "sesion" ? u.pinHash : ""}`);

/** Tablet autorizada: cookie firmada, dueño activo con la misma contraseña y autorización sin quitar. */
export async function leerDispositivo(c: Context<AppEnv>): Promise<CargaDispositivo | null> {
  const carga = await leer<CargaDispositivo>(c, COOKIE_DISPOSITIVO);
  if (!carga?.v) return null;
  const db = obtenerDb(c.env.DB);
  const [dueno, quitada] = await Promise.all([
    db.query.usuarios.findFirst({ where: eq(usuarios.id, carga.u) }),
    db.query.auditoria.findFirst({
      columns: { id: true },
      // Quitada desde la propia tablet, o su dueño cerró todas las suyas después de autorizar esta
      where: and(
        gt(auditoria.creadoEn, new Date(carga.exp - DURACION_DISPOSITIVO_MS)),
        or(
          and(eq(auditoria.accion, "desautorizar_dispositivo"), eq(auditoria.entidadId, carga.d)),
          and(eq(auditoria.accion, "cerrar_tablets"), eq(auditoria.entidadId, String(carga.u))),
        ),
      ),
    }),
  ]);
  if (quitada || !dueno?.activo || dueno.rol !== "dueno") return null;
  return (await huella(c, dueno, "dispositivo")) === carga.v ? carga : null;
}

/** Sesión vigente en esta tablet, con su usuario tal como está ahora en la base. */
export async function leerSesion(c: Context<AppEnv>, dispositivo: CargaDispositivo) {
  const carga = await leer<CargaSesion>(c, COOKIE_SESION);
  if (!carga?.v || carga.d !== dispositivo.d) return null;
  const usuario = await obtenerDb(c.env.DB).query.usuarios.findFirst({ where: eq(usuarios.id, carga.u) });
  if (!usuario?.activo || (await huella(c, usuario, "sesion")) !== carga.v) return null;
  return { carga, usuario };
}

export async function autorizarDispositivo(c: Context<AppEnv>, dueno: Usuario, dispositivoId: string = crypto.randomUUID()) {
  const carga: CargaDispositivo = {
    d: dispositivoId,
    u: dueno.id,
    v: await huella(c, dueno, "dispositivo"),
    exp: Date.now() + DURACION_DISPOSITIVO_MS,
  };
  await setSignedCookie(c, COOKIE_DISPOSITIVO, JSON.stringify(carga), secreto(c), opcionesCookie(c, DURACION_DISPOSITIVO_MS));
  return carga.d;
}

export async function iniciarSesion(c: Context<AppEnv>, usuario: Usuario, dispositivoId: string) {
  await guardarSesion(c, { u: usuario.id, d: dispositivoId, v: await huella(c, usuario, "sesion"), exp: Date.now() + DURACION_SESION_MS, a: Date.now() });
}

/** Quien cambia su propio acceso sigue adentro en esta tablet; las demás se cierran. */
export async function renovarTrasCambio(c: Context<AppEnv>, usuario: Usuario) {
  if (c.get("usuario").id !== usuario.id) return;
  const dispositivo = await leer<CargaDispositivo>(c, COOKIE_DISPOSITIVO);
  if (dispositivo?.u === usuario.id && usuario.rol === "dueno") await autorizarDispositivo(c, usuario, dispositivo.d);
  await iniciarSesion(c, usuario, c.get("dispositivoId"));
}

async function guardarSesion(c: Context<AppEnv>, carga: CargaSesion) {
  await setSignedCookie(c, COOKIE_SESION, JSON.stringify(carga), secreto(c), opcionesCookie(c, carga.exp - Date.now()));
}

/**
 * ¿La sesión se venció por no tocar la tablet? La app manda «x-activo: 1» cuando la persona tocó algo hace poco;
 * los refrescos automáticos (el tablero cada 15 s) no lo mandan, así que no mantienen viva la sesión.
 * Si sigue vigente y hubo actividad, se renueva la marca (a lo mucho cada 30 s).
 */
export async function sesionInactiva(c: Context<AppEnv>, carga: CargaSesion, rol: Rol): Promise<boolean> {
  const ahora = Date.now();
  const ultima = carga.a ?? ahora;
  if (ahora - ultima > INACTIVIDAD_MS[rol] + MARGEN_INACTIVIDAD_MS) return true;
  if (c.req.header("x-activo") === "1" && (carga.a === undefined || ahora - ultima > 30_000)) {
    await guardarSesion(c, { ...carga, a: ahora });
  }
  return false;
}

export function cerrarSesion(c: Context<AppEnv>) {
  deleteCookie(c, COOKIE_SESION, { path: "/" });
}

export function olvidarDispositivo(c: Context<AppEnv>) {
  deleteCookie(c, COOKIE_DISPOSITIVO, { path: "/" });
  deleteCookie(c, COOKIE_SESION, { path: "/" });
}

/** Exige una tablet autorizada (cookie de dispositivo firmada y vigente). */
export const conDispositivo: MiddlewareHandler<AppEnv> = async (c, next) => {
  const dispositivo = await leerDispositivo(c);
  if (!dispositivo) {
    return c.json({ error: "Este dispositivo no está autorizado.", codigo: "sin_dispositivo" }, 401);
  }
  c.set("dispositivoId", dispositivo.d);
  await next();
};

/** Exige tablet autorizada + sesión de usuario activa. Carga el usuario desde la base. */
export const conSesion: MiddlewareHandler<AppEnv> = async (c, next) => {
  const dispositivo = await leerDispositivo(c);
  if (!dispositivo) {
    return c.json({ error: "Este dispositivo no está autorizado.", codigo: "sin_dispositivo" }, 401);
  }
  const sesion = await leerSesion(c, dispositivo);
  if (!sesion) {
    cerrarSesion(c);
    return c.json({ error: "Tu turno terminó. Entra de nuevo con tu PIN.", codigo: "sin_sesion" }, 401);
  }
  const { usuario } = sesion;
  if (await sesionInactiva(c, sesion.carga, usuario.rol)) {
    cerrarSesion(c);
    return c.json({ error: "Se cerró la sesión por inactividad. Entra de nuevo con tu PIN.", codigo: "sin_sesion", motivo: "inactividad" }, 401);
  }
  c.set("dispositivoId", dispositivo.d);
  c.set("usuario", usuario);
  await next();
};

/** Valida el rol en la API (no solo en la interfaz). Usar después de conSesion. */
export function requiere(permiso: Permiso): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const usuario = c.get("usuario");
    if (!usuario || !puede(usuario.rol, permiso)) {
      return c.json({ error: "No tienes permiso para hacer esto.", codigo: "sin_permiso" }, 403);
    }
    await next();
  };
}
