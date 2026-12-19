import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { clientes, paquetes, paquetesVendidos, servicios, usuarios } from "../../db/schema";
import { calcularVuelto, formatoQ } from "../../shared/dinero";
import { diaGuatemala, sumarDias } from "../../shared/fechas";
import { conSesion, requiere } from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb } from "../db";
import type { AppEnv } from "../env";
import { requiereModulo } from "../modulos";
import { idParam, validacion } from "./util";

export const rutasPaquetes = new Hono<AppEnv>();
rutasPaquetes.use("*", conSesion, requiereModulo("paquetes"), requiere("vender_paquete"));

const esquema = z.object({
  nombre: z.string().trim().min(2).max(60),
  servicioId: z.number().int().positive(),
  tipoVehiculoId: z.number().int().positive().nullable(),
  usos: z.number().int().min(1).max(100),
  precioCentavos: z.number().int().min(1).max(100_000_000),
  vigenciaDias: z.number().int().min(1).max(730),
});

rutasPaquetes.get("/", async (c) => {
  const db = obtenerDb(c.env.DB);
  const lista = await db
    .select({ paquete: paquetes, servicioNombre: servicios.nombre })
    .from(paquetes)
    .innerJoin(servicios, eq(servicios.id, paquetes.servicioId))
    .orderBy(asc(paquetes.nombre));
  return c.json({ paquetes: lista.map((x) => ({ ...x.paquete, servicioNombre: x.servicioNombre })) });
});

rutasPaquetes.post("/", requiere("editar_paquetes"), zValidator("json", esquema, validacion), async (c) => {
  const d = c.req.valid("json");
  const db = obtenerDb(c.env.DB);
  const s = await db.query.servicios.findFirst({ where: eq(servicios.id, d.servicioId) });
  if (!s || s.tipo !== "principal") return c.json({ error: "El paquete debe cubrir un tipo de lavado (no un extra)." }, 400);
  const ahora = new Date();
  const [p] = await db.insert(paquetes).values({ ...d, creadoEn: ahora, actualizadoEn: ahora }).returning();
  await auditar(db, c.get("usuario").id, "crear_paquete", "paquete", p.id, d);
  return c.json({ ok: true, paquete: p }, 201);
});

rutasPaquetes.patch(
  "/:id",
  requiere("editar_paquetes"),
  zValidator("json", esquema.partial().extend({ activo: z.boolean().optional() }), validacion),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "No encontrado." }, 404);
    const db = obtenerDb(c.env.DB);
    const r = await db
      .update(paquetes)
      .set({ ...c.req.valid("json"), actualizadoEn: new Date() })
      .where(eq(paquetes.id, id))
      .returning();
    if (!r.length) return c.json({ error: "No encontrado." }, 404);
    await auditar(db, c.get("usuario").id, "editar_paquete", "paquete", id, c.req.valid("json"));
    return c.json({ ok: true, paquete: r[0] });
  },
);

rutasPaquetes.get("/vendidos", async (c) => {
  const db = obtenerDb(c.env.DB);
  const clienteId = Number(c.req.query("clienteId")) || null;
  const lista = await db
    .select({ vendido: paquetesVendidos, clienteNombre: clientes.nombre, vendedor: usuarios.nombre })
    .from(paquetesVendidos)
    .innerJoin(clientes, eq(clientes.id, paquetesVendidos.clienteId))
    .leftJoin(usuarios, eq(usuarios.id, paquetesVendidos.vendidoPor))
    .where(clienteId ? eq(paquetesVendidos.clienteId, clienteId) : undefined)
    .orderBy(desc(paquetesVendidos.id))
    .limit(200);
  return c.json({ vendidos: lista.map((x) => ({ ...x.vendido, clienteNombre: x.clienteNombre, vendedorNombre: x.vendedor })) });
});

/** Vender un paquete a un cliente: el dinero entra hoy (cuenta en el cierre de hoy). */
rutasPaquetes.post(
  "/vender",
  zValidator(
    "json",
    z.object({
      paqueteId: z.number().int().positive(),
      clienteId: z.number().int().positive(),
      metodoPago: z.enum(["efectivo", "tarjeta", "transferencia"]),
      montoRecibidoCentavos: z.number().int().min(0).max(100_000_000).nullable().optional(),
    }),
    validacion,
  ),
  async (c) => {
    const d = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const [p, cliente] = await Promise.all([
      db.query.paquetes.findFirst({ where: and(eq(paquetes.id, d.paqueteId), eq(paquetes.activo, true)) }),
      db.query.clientes.findFirst({ where: and(eq(clientes.id, d.clienteId), eq(clientes.activo, true)) }),
    ]);
    if (!p) return c.json({ error: "Paquete no disponible." }, 400);
    if (!cliente) return c.json({ error: "Cliente no encontrado." }, 400);
    let vuelto: number | null = null;
    if (d.metodoPago === "efectivo") {
      const v = calcularVuelto(p.precioCentavos, d.montoRecibidoCentavos ?? p.precioCentavos);
      if (!v.ok) return c.json({ error: `Faltan ${formatoQ(v.faltanCentavos)}.` }, 400);
      vuelto = v.vueltoCentavos;
    }
    const hoy = diaGuatemala();
    const ahora = new Date();
    const [v] = await db
      .insert(paquetesVendidos)
      .values({
        paqueteId: p.id,
        clienteId: cliente.id,
        nombre: p.nombre,
        servicioId: p.servicioId,
        tipoVehiculoId: p.tipoVehiculoId,
        usosTotal: p.usos,
        usosRestantes: p.usos,
        precioCentavos: p.precioCentavos,
        metodoPago: d.metodoPago,
        dia: hoy,
        venceDia: sumarDias(hoy, p.vigenciaDias),
        vendidoPor: c.get("usuario").id,
        creadoEn: ahora,
        actualizadoEn: ahora,
      })
      .returning();
    await auditar(db, c.get("usuario").id, "vender_paquete", "paquete_vendido", v.id, { paquete: p.nombre, cliente: cliente.nombre, precio: p.precioCentavos, metodo: d.metodoPago });
    return c.json({ ok: true, vendido: v, vueltoCentavos: vuelto }, 201);
  },
);

/** Anular una venta (solo dueño y solo si no se ha usado). El dinero sale del cierre del día de la venta. */
rutasPaquetes.post(
  "/vendidos/:id/anular",
  requiere("anular_paquete"),
  zValidator("json", z.object({ motivo: z.string().trim().min(3, "Escribe el motivo").max(200) }), validacion),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "No encontrado." }, 404);
    const db = obtenerDb(c.env.DB);
    const r = await db
      .update(paquetesVendidos)
      .set({ anulado: true, anuladoMotivo: c.req.valid("json").motivo, actualizadoEn: new Date() })
      .where(and(eq(paquetesVendidos.id, id), eq(paquetesVendidos.anulado, false), sql`${paquetesVendidos.usosRestantes} = ${paquetesVendidos.usosTotal}`))
      .returning({ id: paquetesVendidos.id, dia: paquetesVendidos.dia });
    if (!r.length) return c.json({ error: "No se puede anular: ya se usó o ya estaba anulado." }, 400);
    await auditar(db, c.get("usuario").id, "anular_paquete", "paquete_vendido", id, c.req.valid("json"));
    return c.json({ ok: true, dia: r[0].dia });
  },
);
