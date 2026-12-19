import type { MiddlewareHandler } from "hono";
import { modulos } from "../db/schema";
import { estadoModulos, MODULOS, type Modulo } from "../shared/modulos";
import type { Db } from "./db";
import type { AppEnv } from "./env";
import { obtenerDb } from "./db";

// Caché corta por base (WeakMap: cada base de pruebas tiene la suya). Se borra al cambiar un módulo.
const cache = new WeakMap<object, { estado: Record<Modulo, boolean>; hasta: number }>();
const TTL_MS = 10_000;

export async function leerModulos(db: Db, llave: object): Promise<Record<Modulo, boolean>> {
  const guardado = cache.get(llave);
  if (guardado && guardado.hasta > Date.now()) return guardado.estado;
  const filas = await db.select({ clave: modulos.clave, activo: modulos.activo }).from(modulos);
  const estado = estadoModulos(filas);
  cache.set(llave, { estado, hasta: Date.now() + TTL_MS });
  return estado;
}

export function olvidarCacheModulos(llave: object) {
  cache.delete(llave);
}

/** La ruta solo funciona con el módulo prendido. */
export function requiereModulo(modulo: Modulo): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const estado = await leerModulos(obtenerDb(c.env.DB), c.env.DB);
    if (!estado[modulo]) {
      return c.json({ error: `El módulo «${MODULOS[modulo].nombre}» está apagado.`, codigo: "modulo_apagado" }, 403);
    }
    await next();
  };
}

/** Solo el súper admin (usar después de conSesion). */
export const soloSuperadmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get("usuario")?.superadmin) return c.json({ error: "Solo el súper admin puede hacer esto.", codigo: "sin_permiso" }, 403);
  await next();
};
