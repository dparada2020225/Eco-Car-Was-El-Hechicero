import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, asc, desc, eq, inArray, isNull, like, ne, or, sql } from "drizzle-orm";
import { ajustes, clientes, clientesPlacas, lavados, paquetesVendidos } from "../../db/schema";
import { esPlacaValida, normalizarPlaca } from "../../shared/placa";
import { conSesion, requiere } from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { fidelidadDe } from "../cobro";
import { requiereModulo } from "../modulos";
import { idParam, validacion } from "./util";

export const rutasClientes = new Hono<AppEnv>();
rutasClientes.use("*", conSesion, requiereModulo("clientes"));

const telefono = z
  .string()
  .trim()
  .max(20)
  .refine((t) => t === "" || t.replace(/\D/g, "").length >= 8, "El teléfono debe tener al menos 8 dígitos")
  .nullable()
  .optional();
const esquema = z.object({
  nombre: z.string().trim().min(2).max(80),
  telefono,
  notas: z.string().trim().max(300).nullable().optional(),
  placas: z.array(z.string().trim().min(1).max(20)).max(10).default([]),
});

async function fidelidadCada(db: Db) {
  const f = await db.query.ajustes.findFirst({ where: eq(ajustes.clave, "fidelidad_cada") });
  return Number(f?.valor ?? 0) || 0;
}

/** Revisa que las placas sean válidas y no sean de otro cliente. */
async function validarPlacas(db: Db, crudas: string[], clienteId: number | null) {
  const placas = [...new Set(crudas.map(normalizarPlaca))];
  for (const p of placas) if (!esPlacaValida(p)) return { error: `Placa inválida: ${p}` } as const;
  if (placas.length) {
    const ocupadas = await db
      .select({ placa: clientesPlacas.placa, clienteId: clientesPlacas.clienteId, nombre: clientes.nombre })
      .from(clientesPlacas)
      .innerJoin(clientes, eq(clientes.id, clientesPlacas.clienteId))
      .where(inArray(clientesPlacas.placa, placas));
    const ajena = ocupadas.find((o) => o.clienteId !== clienteId);
    if (ajena) return { error: `La placa ${ajena.placa} ya es de ${ajena.nombre}.` } as const;
  }
  return { placas } as const;
}

/** Liga las placas al cliente y le asigna sus lavados anteriores (así cuentan para la fidelidad). */
async function guardarPlacas(db: Db, clienteId: number, placas: string[]) {
  await db.delete(clientesPlacas).where(eq(clientesPlacas.clienteId, clienteId));
  if (placas.length) {
    await db.insert(clientesPlacas).values(placas.map((placa) => ({ placa, clienteId })));
    await db
      .update(lavados)
      .set({ clienteId, actualizadoEn: new Date() })
      .where(and(inArray(lavados.placa, placas), or(isNull(lavados.clienteId), ne(lavados.clienteId, clienteId))));
  }
}

rutasClientes.get("/", requiere("ver_clientes"), async (c) => {
  const db = obtenerDb(c.env.DB);
  const q = (c.req.query("q") ?? "").trim();
  const filtro = q
    ? or(
        like(clientes.nombre, `%${q}%`),
        like(clientes.telefono, `%${q.replace(/\D/g, "") || q}%`),
        sql`${clientes.id} in (select cliente_id from clientes_placas where placa like ${`%${normalizarPlaca(q)}%`})`,
      )
    : undefined;
  const lista = await db
    .select()
    .from(clientes)
    .where(and(eq(clientes.activo, true), filtro))
    .orderBy(asc(clientes.nombre))
    .limit(200);
  const ids = lista.map((x) => x.id);
  const placas = ids.length ? await db.select().from(clientesPlacas).where(inArray(clientesPlacas.clienteId, ids)) : [];
  const visitas = ids.length
    ? await db
        .select({ clienteId: lavados.clienteId, n: sql<number>`count(*)`, ultimo: sql<string>`max(${lavados.dia})` })
        .from(lavados)
        .where(and(inArray(lavados.clienteId, ids), eq(lavados.anulado, false)))
        .groupBy(lavados.clienteId)
    : [];
  return c.json({
    clientes: lista.map((x) => ({
      ...x,
      placas: placas.filter((p) => p.clienteId === x.id).map((p) => p.placa),
      visitas: Number(visitas.find((v) => v.clienteId === x.id)?.n ?? 0),
      ultimaVisita: visitas.find((v) => v.clienteId === x.id)?.ultimo ?? null,
    })),
  });
});

// También para el colaborador: al registrar un lavado ve de quién es la placa y cómo va en la promo
rutasClientes.get("/por-placa/:placa", requiere("registrar_lavado"), async (c) => {
  const placa = normalizarPlaca(c.req.param("placa"));
  const db = obtenerDb(c.env.DB);
  const fila = await db
    .select({ id: clientes.id, nombre: clientes.nombre, telefono: clientes.telefono })
    .from(clientesPlacas)
    .innerJoin(clientes, eq(clientes.id, clientesPlacas.clienteId))
    .where(and(eq(clientesPlacas.placa, placa), eq(clientes.activo, true)));
  if (!fila.length) return c.json({ cliente: null });
  const fidelidad = await fidelidadDe(db, fila[0].id, await fidelidadCada(db));
  return c.json({ cliente: { ...fila[0], fidelidad } });
});

rutasClientes.get("/:id", requiere("ver_clientes"), async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "No encontrado." }, 404);
  const db = obtenerDb(c.env.DB);
  const cliente = await db.query.clientes.findFirst({ where: eq(clientes.id, id) });
  if (!cliente) return c.json({ error: "No encontrado." }, 404);
  const [placas, ultimos, paquetes, fidelidad] = await Promise.all([
    db.select().from(clientesPlacas).where(eq(clientesPlacas.clienteId, id)),
    db
      .select({
        id: lavados.id,
        dia: lavados.dia,
        placa: lavados.placa,
        estado: lavados.estado,
        totalCentavos: lavados.totalCentavos,
        descuentoCentavos: lavados.descuentoCentavos,
        descuentoTipo: lavados.descuentoTipo,
        anulado: lavados.anulado,
      })
      .from(lavados)
      .where(eq(lavados.clienteId, id))
      .orderBy(desc(lavados.id))
      .limit(30),
    db.select().from(paquetesVendidos).where(eq(paquetesVendidos.clienteId, id)).orderBy(desc(paquetesVendidos.id)),
    fidelidadCada(db).then((cada) => fidelidadDe(db, id, cada)),
  ]);
  return c.json({ cliente: { ...cliente, placas: placas.map((p) => p.placa) }, lavados: ultimos, paquetes, fidelidad });
});

rutasClientes.post("/", requiere("editar_clientes"), zValidator("json", esquema, validacion), async (c) => {
  const d = c.req.valid("json");
  const db = obtenerDb(c.env.DB);
  const v = await validarPlacas(db, d.placas, null);
  if ("error" in v) return c.json({ error: v.error }, 400);
  const ahora = new Date();
  const [nuevo] = await db
    .insert(clientes)
    .values({ nombre: d.nombre, telefono: d.telefono || null, notas: d.notas || null, creadoEn: ahora, actualizadoEn: ahora })
    .returning();
  await guardarPlacas(db, nuevo.id, v.placas);
  await auditar(db, c.get("usuario").id, "crear_cliente", "cliente", nuevo.id, { nombre: d.nombre, placas: v.placas });
  return c.json({ ok: true, cliente: { ...nuevo, placas: v.placas } }, 201);
});

rutasClientes.patch(
  "/:id",
  requiere("editar_clientes"),
  zValidator("json", esquema.partial().extend({ activo: z.boolean().optional() }), validacion),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "No encontrado." }, 404);
    const d = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const actual = await db.query.clientes.findFirst({ where: eq(clientes.id, id) });
    if (!actual) return c.json({ error: "No encontrado." }, 404);
    let placas: string[] | null = null;
    if (d.placas) {
      const v = await validarPlacas(db, d.placas, id);
      if ("error" in v) return c.json({ error: v.error }, 400);
      placas = [...v.placas];
    }
    await db
      .update(clientes)
      .set({
        ...(d.nombre !== undefined && { nombre: d.nombre }),
        ...(d.telefono !== undefined && { telefono: d.telefono || null }),
        ...(d.notas !== undefined && { notas: d.notas || null }),
        ...(d.activo !== undefined && { activo: d.activo }),
        actualizadoEn: new Date(),
      })
      .where(eq(clientes.id, id));
    if (placas) await guardarPlacas(db, id, placas);
    if (d.activo === false) await db.delete(clientesPlacas).where(eq(clientesPlacas.clienteId, id));
    await auditar(db, c.get("usuario").id, "editar_cliente", "cliente", id, d);
    return c.json({ ok: true });
  },
);
