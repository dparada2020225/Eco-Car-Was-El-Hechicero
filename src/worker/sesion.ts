import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { eq } from "drizzle-orm";
import { usuarios } from "../db/schema";
import { puede, type Permiso } from "../shared/permisos";
import type { Rol } from "../shared/tipos";
import { firmarToken, idAleatorio, leerToken } from "./cripto";
import { obtenerDb } from "./db";
import type { AppEnv } from "./env";

export const COOKIE_DISPOSITIVO = "cw_disp";
export const COOKIE_SESION = "cw_ses";
export const MS_DISPOSITIVO = 90 * 24 * 60 * 60 * 1000; // 90 días
export const MS_SESION = 12 * 60 * 60 * 1000; // un turno: 12 horas

interface TokenDispositivo {
  t: "disp";
  id: string;
  autorizadoPor: number;
  exp: number;
}
interface TokenSesion {
  t: "ses";
  uid: number;
  disp: string;
  exp: number;
}

function secreto(c: Context<AppEnv>): string {
  const s = c.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("Falta SESSION_SECRET (mínimo 16 caracteres)");
  return s;
}

function opcionesCookie(c: Context<AppEnv>, maxAgeMs: number) {
  return {
    path: "/",
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Strict" as const,
    maxAge: Math.floor(maxAgeMs / 1000),
  };
}

export async function autorizarDispositivo(c: Context<AppEnv>, usuarioId: number): Promise<string> {
  const datos: TokenDispositivo = { t: "disp", id: idAleatorio(), autorizadoPor: usuarioId, exp: Date.now() + MS_DISPOSITIVO };
  setCookie(c, COOKIE_DISPOSITIVO, await firmarToken({ ...datos }, secreto(c)), opcionesCookie(c, MS_DISPOSITIVO));
  return datos.id;
}

export async function leerDispositivo(c: Context<AppEnv>): Promise<TokenDispositivo | null> {
  const d = await leerToken<TokenDispositivo>(getCookie(c, COOKIE_DISPOSITIVO), secreto(c));
  return d?.t === "disp" ? d : null;
}

export async function iniciarSesion(c: Context<AppEnv>, usuarioId: number, dispositivoId: string): Promise<void> {
  const datos: TokenSesion = { t: "ses", uid: usuarioId, disp: dispositivoId, exp: Date.now() + MS_SESION };
  setCookie(c, COOKIE_SESION, await firmarToken({ ...datos }, secreto(c)), opcionesCookie(c, MS_SESION));
}

export function cerrarSesion(c: Context<AppEnv>) {
  deleteCookie(c, COOKIE_SESION, { path: "/" });
}

export function olvidarDispositivo(c: Context<AppEnv>) {
  deleteCookie(c, COOKIE_DISPOSITIVO, { path: "/" });
  deleteCookie(c, COOKIE_SESION, { path: "/" });
}

/** Lee la sesión y vuelve a cargar el usuario (rol y estado activo) desde la base. */
export async function usuarioDeSesion(c: Context<AppEnv>) {
  const disp = await leerDispositivo(c);
  if (!disp) return null;
  const ses = await leerToken<TokenSesion>(getCookie(c, COOKIE_SESION), secreto(c));
  if (!ses || ses.t !== "ses" || ses.disp !== disp.id) return null;
  const [u] = await obtenerDb(c.env)
    .select({ id: usuarios.id, nombre: usuarios.nombre, rol: usuarios.rol, activo: usuarios.activo })
    .from(usuarios)
    .where(eq(usuarios.id, ses.uid));
  if (!u || !u.activo) return null;
  return { id: u.id, nombre: u.nombre, rol: u.rol as Rol };
}

/** Exige tablet autorizada + sesión de usuario válida. */
export const conSesion = createMiddleware<AppEnv>(async (c, next) => {
  if (!(await leerDispositivo(c))) {
    return c.json({ error: "Esta tablet no está autorizada", codigo: "SIN_DISPOSITIVO" }, 401);
  }
  const usuario = await usuarioDeSesion(c);
  if (!usuario) return c.json({ error: "Tu turno terminó. Vuelve a entrar con tu PIN.", codigo: "SIN_SESION" }, 401);
  c.set("usuario", usuario);
  await next();
});

/** Exige que el rol del usuario tenga el permiso. Usar después de conSesion. */
export const requiere = (permiso: Permiso) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const usuario = c.get("usuario");
    if (!puede(usuario?.rol, permiso)) {
      return c.json({ error: "No tienes permiso para hacer esto", codigo: "SIN_PERMISO" }, 403);
    }
    await next();
  });
