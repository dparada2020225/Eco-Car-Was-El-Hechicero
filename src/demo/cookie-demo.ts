// Solo para la DEMO de GitHub Pages: reemplaza a "hono/cookie".
// En el navegador, una Response creada por JavaScript no puede llevar Set-Cookie
// y una Request no puede llevar Cookie, así que la demo usa encabezados propios
// (x-demo-cookie / x-demo-set-cookie-<nombre>) y guarda las cookies en localStorage.
import type { Context } from "hono";
import { parseSigned, serialize, serializeSigned, type CookieOptions } from "hono/utils/cookie";

export const ENCABEZADO_COOKIE = "x-demo-cookie";
export const PREFIJO_SET_COOKIE = "x-demo-set-cookie-";

export async function getSignedCookie(c: Context, secret: string, key: string) {
  const cookie = c.req.header(ENCABEZADO_COOKIE);
  if (!cookie) return undefined;
  return (await parseSigned(cookie, secret, key))[key];
}

export async function setSignedCookie(c: Context, name: string, value: string, secret: string, opt?: CookieOptions) {
  c.header(PREFIJO_SET_COOKIE + name, await serializeSigned(name, value, secret, { path: "/", ...opt }));
}

export function deleteCookie(c: Context, name: string, opt?: CookieOptions) {
  c.header(PREFIJO_SET_COOKIE + name, serialize(name, "", { path: "/", ...opt, maxAge: 0 }));
}
