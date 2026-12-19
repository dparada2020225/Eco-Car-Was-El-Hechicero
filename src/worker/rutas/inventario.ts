import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { gastos, inventarioItems, inventarioMovimientos, usuarios } from "../../db/schema";
import { aMilesimas } from "../../shared/inventario";
import { diaGuatemala } from "../../shared/fechas";
import { conSesion, requiere } from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb } from "../db";
import type { AppEnv } from "../env";
import { leerModulos, requiereModulo } from "../modulos";
import { idParam, validacion } from "./util";

export const rutasInventario = new Hono<AppEnv>();
rutasInventario.use("*", conSesion, requiereModulo("inventario"), requiere("ver_inventario"));

const cantidad = z.number().min(0).max(1_000_000);
const esquemaItem = z.object({
  tipo: z.enum(["producto", "herramienta"]),
  nombre: z.string().trim().min(2).max(80),
  categoria: z.string().trim().max(40).nullable().optional(),
  unidad: z.string().trim().min(1).max(20).default("unidad"),
  cantidad: cantidad.default(0),
  minimo: cantidad.nullable().optional(),
  costoCentavos: z.number().int().min(0).max(100_000_000).nullable().optional(),
  estado: z.enum(["bueno", "reparacion", "danada", "baja"]).nullable().optional(),
  ubicacion: z.string().trim().max(80).nullable().optional(),
  fechaCompra: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notas: z.string().trim().max(300).nullable().optional(),
});

rutasInventario.get("/", async (c) => {
  const db = obtenerDb(c.env.DB);
  const todos = c.req.query("todos") === "1";
  const items = await db
    .select()
    .from(inventarioItems)
    .where(todos ? undefined : eq(inventarioItems.activo, true))
    .orderBy(asc(inventarioItems.tipo), asc(inventarioItems.nombre));
  return c.json({
    items: items.map((i) => ({
      ...i,
      bajo: i.tipo === "producto" && i.activo && i.minimoMilesimas !== null && i.cantidadMilesimas <= i.minimoMilesimas,
    })),
  });
});

/** Cuántos productos están en su mínimo o menos (para el aviso del tablero). */
rutasInventario.get("/alertas", async (c) => {
  const db = obtenerDb(c.env.DB);
  const bajos = await db
    .select({ id: inventarioItems.id, nombre: inventarioItems.nombre })
    .from(inventarioItems)
    .where(
      and(
        eq(inventarioItems.activo, true),
        eq(inventarioItems.tipo, "producto"),
        sql`${inventarioItems.minimoMilesimas} is not null and ${inventarioItems.cantidadMilesimas} <= ${inventarioItems.minimoMilesimas}`,
      ),
    );
  return c.json({ bajos });
});

rutasInventario.post("/", requiere("editar_inventario"), zValidator("json", esquemaItem, validacion), async (c) => {
  const d = c.req.valid("json");
  const db = obtenerDb(c.env.DB);
  const usuario = c.get("usuario");
  const ahora = new Date();
  const [item] = await db
    .insert(inventarioItems)
    .values({
      tipo: d.tipo,
      nombre: d.nombre,
      categoria: d.categoria || null,
      unidad: d.unidad,
      cantidadMilesimas: aMilesimas(d.cantidad),
      minimoMilesimas: d.minimo === null || d.minimo === undefined ? null : aMilesimas(d.minimo),
      costoCentavos: d.costoCentavos ?? null,
      estado: d.tipo === "herramienta" ? (d.estado ?? "bueno") : null,
      ubicacion: d.ubicacion || null,
      fechaCompra: d.fechaCompra || null,
      notas: d.notas || null,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    .returning();
  if (item.cantidadMilesimas > 0) {
    await db.insert(inventarioMovimientos).values({
      itemId: item.id,
      tipo: "entrada",
      cambioMilesimas: item.cantidadMilesimas,
      quedanMilesimas: item.cantidadMilesimas,
      nota: "Cantidad inicial",
      usuarioId: usuario.id,
      dia: diaGuatemala(ahora),
      creadoEn: ahora,
      actualizadoEn: ahora,
    });
  }
  await auditar(db, usuario.id, "crear_inventario", "inventario", item.id, { nombre: item.nombre, tipo: item.tipo });
  return c.json({ ok: true, item }, 201);
});

rutasInventario.patch(
  "/:id",
  requiere("editar_inventario"),
  zValidator("json", esquemaItem.omit({ tipo: true, cantidad: true }).partial().extend({ activo: z.boolean().optional() }), validacion),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "No encontrado." }, 404);
    const d = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const cambios: Partial<typeof inventarioItems.$inferInsert> = { actualizadoEn: new Date() };
    if (d.nombre !== undefined) cambios.nombre = d.nombre;
    if (d.categoria !== undefined) cambios.categoria = d.categoria || null;
    if (d.unidad !== undefined) cambios.unidad = d.unidad;
    if (d.minimo !== undefined) cambios.minimoMilesimas = d.minimo === null ? null : aMilesimas(d.minimo);
    if (d.costoCentavos !== undefined) cambios.costoCentavos = d.costoCentavos;
    if (d.estado !== undefined) cambios.estado = d.estado;
    if (d.ubicacion !== undefined) cambios.ubicacion = d.ubicacion || null;
    if (d.fechaCompra !== undefined) cambios.fechaCompra = d.fechaCompra || null;
    if (d.notas !== undefined) cambios.notas = d.notas || null;
    if (d.activo !== undefined) cambios.activo = d.activo;
    const r = await db.update(inventarioItems).set(cambios).where(eq(inventarioItems.id, id)).returning();
    if (!r.length) return c.json({ error: "No encontrado." }, 404);
    await auditar(db, c.get("usuario").id, "editar_inventario", "inventario", id, d);
    return c.json({ ok: true, item: r[0] });
  },
);

/** Entrada (compra), salida (uso) o ajuste (conteo: la cantidad queda en lo que se escribe). */
rutasInventario.post(
  "/:id/movimiento",
  requiere("mover_inventario"),
  zValidator(
    "json",
    z.object({
      tipo: z.enum(["entrada", "salida", "ajuste"]),
      cantidad: cantidad,
      costoCentavos: z.number().int().min(0).max(100_000_000).nullable().optional(),
      nota: z.string().trim().max(200).optional(),
      // Compra pagada con dinero del negocio: se registra también como gasto (módulo Gastos)
      gastoMetodo: z.enum(["efectivo", "tarjeta", "transferencia"]).optional(),
    }),
    validacion,
  ),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "No encontrado." }, 404);
    const d = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const usuario = c.get("usuario");
    const item = await db.query.inventarioItems.findFirst({ where: eq(inventarioItems.id, id) });
    if (!item || !item.activo) return c.json({ error: "No encontrado." }, 404);
    const x = aMilesimas(d.cantidad);
    if (d.tipo !== "ajuste" && x === 0) return c.json({ error: "Escribe una cantidad mayor que cero." }, 400);

    let actualizado;
    if (d.tipo === "ajuste") {
      actualizado = await db
        .update(inventarioItems)
        .set({ cantidadMilesimas: x, actualizadoEn: new Date() })
        .where(eq(inventarioItems.id, id))
        .returning();
    } else if (d.tipo === "entrada") {
      actualizado = await db
        .update(inventarioItems)
        .set({ cantidadMilesimas: sql`${inventarioItems.cantidadMilesimas} + ${x}`, actualizadoEn: new Date() })
        .where(eq(inventarioItems.id, id))
        .returning();
    } else {
      actualizado = await db
        .update(inventarioItems)
        .set({ cantidadMilesimas: sql`${inventarioItems.cantidadMilesimas} - ${x}`, actualizadoEn: new Date() })
        .where(and(eq(inventarioItems.id, id), sql`${inventarioItems.cantidadMilesimas} >= ${x}`))
        .returning();
      if (!actualizado.length) return c.json({ error: "No hay tanto: revisa la cantidad o haz un ajuste." }, 400);
    }
    const quedan = actualizado[0].cantidadMilesimas;
    const cambio = d.tipo === "ajuste" ? x - item.cantidadMilesimas : d.tipo === "entrada" ? x : -x;
    const ahora = new Date();
    const [mov] = await db
      .insert(inventarioMovimientos)
      .values({
        itemId: id,
        tipo: d.tipo,
        cambioMilesimas: cambio,
        quedanMilesimas: quedan,
        costoCentavos: d.costoCentavos ?? null,
        nota: d.nota || null,
        usuarioId: usuario.id,
        dia: diaGuatemala(ahora),
        creadoEn: ahora,
        actualizadoEn: ahora,
      })
      .returning();
    let gastoId: number | null = null;
    if (d.tipo === "entrada" && d.gastoMetodo && d.costoCentavos) {
      const modulos = await leerModulos(db, c.env.DB);
      if (modulos.gastos) {
        const [g] = await db
          .insert(gastos)
          .values({
            dia: diaGuatemala(ahora),
            categoria: item.tipo === "herramienta" ? "Herramientas" : "Insumos",
            descripcion: `Compra: ${item.nombre}`,
            montoCentavos: d.costoCentavos,
            metodoPago: d.gastoMetodo,
            usuarioId: usuario.id,
            inventarioMovimientoId: mov.id,
            creadoEn: ahora,
            actualizadoEn: ahora,
          })
          .returning({ id: gastos.id });
        gastoId = g.id;
      }
    }
    await auditar(db, usuario.id, "mover_inventario", "inventario", id, { tipo: d.tipo, cambio, quedan, gastoId });
    return c.json({ ok: true, quedanMilesimas: quedan, gastoId });
  },
);

rutasInventario.get("/:id/movimientos", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "No encontrado." }, 404);
  const db = obtenerDb(c.env.DB);
  const movs = await db
    .select({
      id: inventarioMovimientos.id,
      tipo: inventarioMovimientos.tipo,
      cambioMilesimas: inventarioMovimientos.cambioMilesimas,
      quedanMilesimas: inventarioMovimientos.quedanMilesimas,
      costoCentavos: inventarioMovimientos.costoCentavos,
      nota: inventarioMovimientos.nota,
      usuarioNombre: usuarios.nombre,
      creadoEn: inventarioMovimientos.creadoEn,
    })
    .from(inventarioMovimientos)
    .leftJoin(usuarios, eq(usuarios.id, inventarioMovimientos.usuarioId))
    .where(eq(inventarioMovimientos.itemId, id))
    .orderBy(desc(inventarioMovimientos.id))
    .limit(100);
  return c.json({ movimientos: movs });
});
