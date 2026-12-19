import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { desc, sql } from "drizzle-orm";
import { modulos, respaldos } from "../../db/schema";
import { dependientes, esModulo, faltantes, MODULOS, LISTA_MODULOS } from "../../shared/modulos";
import { conSesion } from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb } from "../db";
import type { AppEnv } from "../env";
import { leerModulos, olvidarCacheModulos, soloSuperadmin } from "../modulos";
import { validacion } from "./util";

export const rutasSuperadmin = new Hono<AppEnv>();
rutasSuperadmin.use("*", conSesion, soloSuperadmin);

/** Estado de los módulos y un resumen del sistema. */
rutasSuperadmin.get("/", async (c) => {
  const db = obtenerDb(c.env.DB);
  const estado = await leerModulos(db, c.env.DB);
  const [conteos] = await db.all<Record<string, number>>(sql`
    select (select count(*) from lavados) as lavados,
           (select count(*) from usuarios where activo = 1) as usuarios,
           (select count(*) from inventario_items where activo = 1) as inventario,
           (select count(*) from clientes where activo = 1) as clientes,
           (select count(*) from citas) as citas,
           (select count(*) from gastos where anulado = 0) as gastos`);
  const ultimoRespaldo = await db.select().from(respaldos).orderBy(desc(respaldos.id)).limit(1);
  return c.json({
    modulos: LISTA_MODULOS.map((m) => ({
      clave: m,
      nombre: MODULOS[m].nombre,
      descripcion: MODULOS[m].descripcion,
      requiere: MODULOS[m].requiere,
      activo: estado[m],
    })),
    sistema: { conteos, ultimoRespaldo: ultimoRespaldo[0] ?? null },
  });
});

rutasSuperadmin.put(
  "/modulos/:clave",
  zValidator("json", z.object({ activo: z.boolean() }), validacion),
  async (c) => {
    const clave = c.req.param("clave");
    if (!esModulo(clave)) return c.json({ error: "Ese módulo no existe." }, 404);
    const { activo } = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    olvidarCacheModulos(c.env.DB);
    const estado = await leerModulos(db, c.env.DB);
    if (activo) {
      const faltan = faltantes(clave, estado);
      if (faltan.length) {
        return c.json({ error: `Primero prende: ${faltan.map((m) => MODULOS[m].nombre).join(", ")}.` }, 400);
      }
    } else {
      const usan = dependientes(clave, estado);
      if (usan.length) {
        return c.json({ error: `Primero apaga: ${usan.map((m) => MODULOS[m].nombre).join(", ")} (lo necesitan).` }, 400);
      }
    }
    const usuario = c.get("usuario");
    await db
      .insert(modulos)
      .values({ clave, activo, actualizadoEn: new Date(), actualizadoPor: usuario.id })
      .onConflictDoUpdate({ target: modulos.clave, set: { activo, actualizadoEn: new Date(), actualizadoPor: usuario.id } });
    olvidarCacheModulos(c.env.DB);
    await auditar(db, usuario.id, activo ? "prender_modulo" : "apagar_modulo", "modulo", clave);
    return c.json({ ok: true, clave, activo });
  },
);
