import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { precios, servicios, tiposVehiculo } from "../../db/schema";
import { puede } from "../../shared/permisos";
import { existe } from "../../shared/existe";
import { conSesion, requiere } from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb } from "../db";
import type { AppEnv } from "../env";
import { idParam, validacion } from "./util";

export const rutasCatalogo = new Hono<AppEnv>();
rutasCatalogo.use("*", conSesion);

/** Catálogo completo. Con ?todos=1 (solo dueño) incluye lo desactivado. */
rutasCatalogo.get("/", async (c) => {
  const db = obtenerDb(c.env.DB);
  const todos = c.req.query("todos") === "1" && puede(c.get("usuario").rol, "editar_catalogo");
  const [tipos, servs, listaPrecios] = await Promise.all([
    db.select().from(tiposVehiculo).where(todos ? undefined : eq(tiposVehiculo.activo, true)).orderBy(asc(tiposVehiculo.orden), asc(tiposVehiculo.id)),
    db.select().from(servicios).where(todos ? undefined : eq(servicios.activo, true)).orderBy(asc(servicios.orden), asc(servicios.id)),
    db.select().from(precios),
  ]);
  return c.json({ tiposVehiculo: tipos, servicios: servs, precios: listaPrecios });
});

const nombre = z.string().trim().min(1, "Escribe un nombre").max(60);

rutasCatalogo.post(
  "/tipos",
  requiere("editar_catalogo"),
  zValidator("json", z.object({ nombre, orden: z.number().int().min(0).max(999).optional() }), validacion),
  async (c) => {
    const datos = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const [fila] = await db.insert(tiposVehiculo).values({ nombre: datos.nombre, orden: datos.orden ?? 99 }).returning();
    const nuevo = existe(fila, "la fila nueva");
    await auditar(db, c.get("usuario").id, "crear_tipo_vehiculo", "tipo_vehiculo", nuevo.id, datos);
    return c.json(nuevo, 201);
  },
);

rutasCatalogo.patch(
  "/tipos/:id",
  requiere("editar_catalogo"),
  zValidator(
    "json",
    z.object({ nombre: nombre.optional(), orden: z.number().int().min(0).max(999).optional(), activo: z.boolean().optional() }),
    validacion,
  ),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "No encontrado." }, 404);
    const datos = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const [act] = await db.update(tiposVehiculo).set(datos).where(eq(tiposVehiculo.id, id)).returning();
    if (!act) return c.json({ error: "No encontrado." }, 404);
    await auditar(db, c.get("usuario").id, "editar_tipo_vehiculo", "tipo_vehiculo", id, datos);
    return c.json(act);
  },
);

rutasCatalogo.post(
  "/servicios",
  requiere("editar_catalogo"),
  zValidator(
    "json",
    z.object({ nombre, tipo: z.enum(["principal", "extra"]), orden: z.number().int().min(0).max(999).optional() }),
    validacion,
  ),
  async (c) => {
    const datos = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const [fila] = await db
      .insert(servicios)
      .values({ nombre: datos.nombre, tipo: datos.tipo, orden: datos.orden ?? 99 })
      .returning();
    const nuevo = existe(fila, "la fila nueva");
    await auditar(db, c.get("usuario").id, "crear_servicio", "servicio", nuevo.id, datos);
    return c.json(nuevo, 201);
  },
);

rutasCatalogo.patch(
  "/servicios/:id",
  requiere("editar_catalogo"),
  zValidator(
    "json",
    z.object({
      nombre: nombre.optional(),
      tipo: z.enum(["principal", "extra"]).optional(),
      orden: z.number().int().min(0).max(999).optional(),
      activo: z.boolean().optional(),
    }),
    validacion,
  ),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "No encontrado." }, 404);
    const datos = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const [act] = await db.update(servicios).set(datos).where(eq(servicios.id, id)).returning();
    if (!act) return c.json({ error: "No encontrado." }, 404);
    await auditar(db, c.get("usuario").id, "editar_servicio", "servicio", id, datos);
    return c.json(act);
  },
);

/** Fija el precio de un servicio para un tipo de vehículo. null = no se ofrece para ese tipo. */
rutasCatalogo.put(
  "/precios",
  requiere("editar_catalogo"),
  zValidator(
    "json",
    z.object({
      servicioId: z.number().int().positive(),
      tipoVehiculoId: z.number().int().positive(),
      precioCentavos: z.number().int().min(0).max(10_000_000).nullable(),
    }),
    validacion,
  ),
  async (c) => {
    const { servicioId, tipoVehiculoId, precioCentavos } = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const anterior = await db.query.precios.findFirst({
      where: and(eq(precios.servicioId, servicioId), eq(precios.tipoVehiculoId, tipoVehiculoId)),
    });
    if (precioCentavos === null) {
      await db
        .delete(precios)
        .where(and(eq(precios.servicioId, servicioId), eq(precios.tipoVehiculoId, tipoVehiculoId)));
    } else {
      const existe = await db.query.servicios.findFirst({ where: eq(servicios.id, servicioId) });
      const existeTipo = await db.query.tiposVehiculo.findFirst({ where: eq(tiposVehiculo.id, tipoVehiculoId) });
      if (!existe || !existeTipo) return c.json({ error: "Servicio o tipo de vehículo no existe." }, 400);
      await db
        .insert(precios)
        .values({ servicioId, tipoVehiculoId, precioCentavos, esEjemplo: false })
        .onConflictDoUpdate({
          target: [precios.servicioId, precios.tipoVehiculoId],
          set: { precioCentavos, esEjemplo: false },
        });
    }
    await auditar(db, c.get("usuario").id, "editar_precio", "precio", `${servicioId}-${tipoVehiculoId}`, {
      antes: anterior?.precioCentavos ?? null,
      despues: precioCentavos,
    });
    return c.json({ ok: true });
  },
);

/** Confirma todos los precios de ejemplo tal como están (les quita la marca "de ejemplo"). */
rutasCatalogo.post("/precios/confirmar-ejemplo", requiere("editar_catalogo"), async (c) => {
  const db = obtenerDb(c.env.DB);
  await db.update(precios).set({ esEjemplo: false }).where(eq(precios.esEjemplo, true));
  await auditar(db, c.get("usuario").id, "confirmar_precios_ejemplo", "precio", null);
  return c.json({ ok: true });
});
