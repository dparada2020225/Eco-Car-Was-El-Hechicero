import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, desc, eq, gte, inArray, isNotNull, lte, ne, sql } from "drizzle-orm";
import { cierres, lavados, usuarios } from "../../db/schema";
import { calcularCierre, type MetodoPago } from "../../shared/cierre";
import { diaGuatemala, esDiaValido, sumarDias } from "../../shared/fechas";
import { conSesion, requiere } from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { validacion } from "./util";

export const rutasCierre = new Hono<AppEnv>();
rutasCierre.use("*", conSesion);

/** Lavados cobrados en un día (y los anulados de ese día), listos para calcular el cierre. */
export async function lavadosDelCierre(db: Db, dia: string) {
  const filas = await db
    .select({
      totalCentavos: lavados.totalCentavos,
      metodoPago: lavados.metodoPago,
      lavadorId: lavados.lavadorId,
      lavadorNombre: usuarios.nombre,
      anulado: lavados.anulado,
      estado: lavados.estado,
    })
    .from(lavados)
    .leftJoin(usuarios, eq(usuarios.id, lavados.lavadorId))
    .where(eq(lavados.diaCobro, dia));
  return filas.map((f) => ({ ...f, metodoPago: f.metodoPago as MetodoPago | null }));
}

rutasCierre.get("/:dia", requiere("hacer_cierre"), async (c) => {
  const dia = c.req.param("dia") === "hoy" ? diaGuatemala() : c.req.param("dia");
  if (!esDiaValido(dia)) return c.json({ error: "Fecha inválida." }, 400);
  const db = obtenerDb(c.env.DB);
  const [filas, existente, pendientes] = await Promise.all([
    lavadosDelCierre(db, dia),
    db.query.cierres.findFirst({ where: eq(cierres.dia, dia) }),
    db
      .select({ id: lavados.id, placa: lavados.placa, estado: lavados.estado, totalCentavos: lavados.totalCentavos })
      .from(lavados)
      .where(and(eq(lavados.dia, dia), ne(lavados.estado, "entregado"), eq(lavados.anulado, false))),
  ]);
  const anulados = await db
    .select({ id: lavados.id })
    .from(lavados)
    .where(and(eq(lavados.dia, dia), eq(lavados.anulado, true)));
  const resumen = calcularCierre(filas, existente?.efectivoContadoCentavos ?? null);
  let cerradoPorNombre: string | null = null;
  if (existente) {
    const u = await db.query.usuarios.findFirst({ where: eq(usuarios.id, existente.cerradoPor) });
    cerradoPorNombre = u?.nombre ?? null;
  }
  return c.json({
    dia,
    resumen: { ...resumen, numAnulados: anulados.length },
    cierre: existente ? { ...existente, cerradoPorNombre } : null,
    pendientes,
  });
});

rutasCierre.post(
  "/",
  requiere("hacer_cierre"),
  zValidator(
    "json",
    z.object({
      dia: z.string().refine(esDiaValido, "Fecha inválida"),
      efectivoContadoCentavos: z.number().int().min(0).max(100_000_000),
      notas: z.string().trim().max(500).optional(),
    }),
    validacion,
  ),
  async (c) => {
    const { dia, efectivoContadoCentavos, notas } = c.req.valid("json");
    if (dia > diaGuatemala()) return c.json({ error: "No se puede cerrar un día que no ha llegado." }, 400);
    const db = obtenerDb(c.env.DB);
    const resumen = calcularCierre(await lavadosDelCierre(db, dia), efectivoContadoCentavos);
    const valores = {
      dia,
      numLavados: resumen.numLavados,
      totalCentavos: resumen.totalCentavos,
      efectivoCentavos: resumen.porMetodo.efectivo,
      tarjetaCentavos: resumen.porMetodo.tarjeta,
      transferenciaCentavos: resumen.porMetodo.transferencia,
      efectivoContadoCentavos,
      diferenciaCentavos: resumen.diferenciaCentavos!,
      porLavadorJson: JSON.stringify(resumen.porLavador),
      notas: notas || null,
      cerradoPor: c.get("usuario").id,
      creadoEn: new Date(),
    };
    const anterior = await db.query.cierres.findFirst({ where: eq(cierres.dia, dia) });
    await db.insert(cierres).values(valores).onConflictDoUpdate({ target: cierres.dia, set: valores });
    await auditar(db, c.get("usuario").id, anterior ? "rehacer_cierre" : "cierre", "cierre", dia, {
      total: resumen.totalCentavos,
      efectivoContadoCentavos,
      diferencia: resumen.diferenciaCentavos,
      anterior: anterior ? { total: anterior.totalCentavos, diferencia: anterior.diferenciaCentavos } : undefined,
    });
    return c.json({ ok: true, resumen });
  },
);

/** Reporte de los últimos días (solo dueño): totales por día cobrado y por servicio. */
export const rutasReportes = new Hono<AppEnv>();
rutasReportes.use("*", conSesion, requiere("ver_reportes"));

rutasReportes.get("/", async (c) => {
  const dias = Math.min(Math.max(Number(c.req.query("dias") ?? 14) || 14, 1), 90);
  const hasta = diaGuatemala();
  const desde = sumarDias(hasta, -(dias - 1));
  const db = obtenerDb(c.env.DB);
  const porDia = await db
    .select({
      dia: lavados.diaCobro,
      numLavados: sql<number>`count(*)`,
      totalCentavos: sql<number>`sum(${lavados.totalCentavos})`,
      efectivoCentavos: sql<number>`coalesce(sum(case when ${lavados.metodoPago} = 'efectivo' then ${lavados.totalCentavos} end), 0)`,
      tarjetaCentavos: sql<number>`coalesce(sum(case when ${lavados.metodoPago} = 'tarjeta' then ${lavados.totalCentavos} end), 0)`,
      transferenciaCentavos: sql<number>`coalesce(sum(case when ${lavados.metodoPago} = 'transferencia' then ${lavados.totalCentavos} end), 0)`,
    })
    .from(lavados)
    .where(
      and(
        isNotNull(lavados.diaCobro),
        gte(lavados.diaCobro, desde),
        lte(lavados.diaCobro, hasta),
        eq(lavados.anulado, false),
        eq(lavados.estado, "entregado"),
      ),
    )
    .groupBy(lavados.diaCobro)
    .orderBy(desc(lavados.diaCobro));
  const cierresRango = porDia.length
    ? await db
        .select({ dia: cierres.dia, diferenciaCentavos: cierres.diferenciaCentavos })
        .from(cierres)
        .where(inArray(cierres.dia, porDia.map((d) => d.dia!)))
    : [];
  const difPorDia = new Map(cierresRango.map((x) => [x.dia, x.diferenciaCentavos]));
  const porServicio = await db.all<{ nombre: string; cantidad: number; totalCentavos: number }>(sql`
    select i.nombre as nombre, count(*) as cantidad, sum(i.precio_centavos) as totalCentavos
    from lavado_items i join lavados l on l.id = i.lavado_id
    where l.anulado = 0 and l.estado = 'entregado' and l.dia_cobro between ${desde} and ${hasta}
    group by i.nombre order by totalCentavos desc`);
  return c.json({
    desde,
    hasta,
    porDia: porDia.map((d) => ({ ...d, cerrado: difPorDia.has(d.dia!), diferenciaCentavos: difPorDia.get(d.dia!) ?? null })),
    porServicio,
  });
});
