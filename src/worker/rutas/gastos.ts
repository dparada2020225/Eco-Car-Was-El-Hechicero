import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { gastos, usuarios } from "../../db/schema";
import { calcularCierre } from "../../shared/cierre";
import { diaGuatemala, esDiaValido, sumarDias } from "../../shared/fechas";
import { puede } from "../../shared/permisos";
import { conSesion, requiere } from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb } from "../db";
import type { AppEnv } from "../env";
import { requiereModulo } from "../modulos";
import { datosCierre } from "./cierre";
import { idParam, validacion } from "./util";

export const rutasGastos = new Hono<AppEnv>();
rutasGastos.use("*", conSesion, requiereModulo("gastos"), requiere("registrar_gasto"));

/** Gastos entre dos días (por defecto, este mes) y, para el dueño, la ganancia del periodo. */
rutasGastos.get("/", async (c) => {
  const hoy = diaGuatemala();
  const desde = c.req.query("desde") ?? `${hoy.slice(0, 7)}-01`;
  const hasta = c.req.query("hasta") ?? hoy;
  if (!esDiaValido(desde) || !esDiaValido(hasta) || desde > hasta) return c.json({ error: "Fechas inválidas." }, 400);
  if (hasta > sumarDias(desde, 400)) return c.json({ error: "El rango máximo es de un año." }, 400);
  const db = obtenerDb(c.env.DB);
  const lista = await db
    .select({
      id: gastos.id,
      dia: gastos.dia,
      categoria: gastos.categoria,
      descripcion: gastos.descripcion,
      montoCentavos: gastos.montoCentavos,
      metodoPago: gastos.metodoPago,
      anulado: gastos.anulado,
      anuladoMotivo: gastos.anuladoMotivo,
      usuarioNombre: usuarios.nombre,
      creadoEn: gastos.creadoEn,
    })
    .from(gastos)
    .leftJoin(usuarios, eq(usuarios.id, gastos.usuarioId))
    .where(and(gte(gastos.dia, desde), lte(gastos.dia, hasta)))
    .orderBy(desc(gastos.dia), desc(gastos.id))
    .limit(1000);
  const porCategoria: Record<string, number> = {};
  for (const g of lista) if (!g.anulado) porCategoria[g.categoria] = (porCategoria[g.categoria] ?? 0) + g.montoCentavos;
  let ganancia: { ingresosCentavos: number; gastosCentavos: number; gananciaCentavos: number } | null = null;
  if (puede(c.get("usuario").rol, "ver_ganancia")) {
    let ingresos = 0;
    let egresos = 0;
    for (const d of (await datosCierre(db, desde, hasta)).values()) {
      const r = calcularCierre(d.lavados, null, d.movimientos);
      ingresos += r.totalCentavos;
      egresos += r.gastosCentavos;
    }
    ganancia = { ingresosCentavos: ingresos, gastosCentavos: egresos, gananciaCentavos: ingresos - egresos };
  }
  return c.json({ desde, hasta, gastos: lista, porCategoria, ganancia });
});

rutasGastos.post(
  "/",
  zValidator(
    "json",
    z.object({
      dia: z.string().refine(esDiaValido, "Fecha inválida").optional(),
      categoria: z.string().trim().min(2).max(40),
      descripcion: z.string().trim().min(2).max(200),
      montoCentavos: z.number().int().min(1).max(100_000_000),
      metodoPago: z.enum(["efectivo", "tarjeta", "transferencia"]),
    }),
    validacion,
  ),
  async (c) => {
    const d = c.req.valid("json");
    const usuario = c.get("usuario");
    const hoy = diaGuatemala();
    const dia = d.dia ?? hoy;
    if (dia > hoy) return c.json({ error: "No se puede registrar un gasto de un día que no ha llegado." }, 400);
    // Solo el dueño registra gastos de días anteriores (cambian cierres pasados)
    if (dia !== hoy && !puede(usuario.rol, "anular_gasto")) return c.json({ error: "Solo el dueño registra gastos de otros días." }, 403);
    const db = obtenerDb(c.env.DB);
    const ahora = new Date();
    const [g] = await db
      .insert(gastos)
      .values({ ...d, dia, usuarioId: usuario.id, creadoEn: ahora, actualizadoEn: ahora })
      .returning();
    await auditar(db, usuario.id, "registrar_gasto", "gasto", g.id, d);
    return c.json({ ok: true, gasto: g }, 201);
  },
);

rutasGastos.post(
  "/:id/anular",
  requiere("anular_gasto"),
  zValidator("json", z.object({ motivo: z.string().trim().min(3, "Escribe el motivo").max(200) }), validacion),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "No encontrado." }, 404);
    const db = obtenerDb(c.env.DB);
    const r = await db
      .update(gastos)
      .set({ anulado: true, anuladoMotivo: c.req.valid("json").motivo, actualizadoEn: new Date() })
      .where(and(eq(gastos.id, id), eq(gastos.anulado, false)))
      .returning({ id: gastos.id, dia: gastos.dia });
    if (!r.length) return c.json({ error: "No existe o ya estaba anulado." }, 400);
    await auditar(db, c.get("usuario").id, "anular_gasto", "gasto", id, c.req.valid("json"));
    return c.json({ ok: true, dia: r[0].dia });
  },
);
