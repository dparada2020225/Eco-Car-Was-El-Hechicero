import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { cierres, gastos, lavados, paquetesVendidos, usuarios } from "../../db/schema";
import { calcularCierre, type LavadoParaCierre, type MetodoPago, type MovimientosDelDia } from "../../shared/cierre";
import { diaGuatemala, esDiaValido, sumarDias } from "../../shared/fechas";
import { conSesion, requiere } from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { validacion } from "./util";
import { requiereModulo } from "../modulos";

export const rutasCierre = new Hono<AppEnv>();
rutasCierre.use("*", conSesion, requiereModulo("cierre"));

interface DatosDelDia {
  lavados: LavadoParaCierre[];
  movimientos: Required<MovimientosDelDia>;
}

/**
 * Todo lo que mueve dinero entre dos días (incluidos): lavados entregados, anticipos,
 * paquetes vendidos y gastos. Siempre cuenta todo, aunque algún módulo esté apagado.
 */
export async function datosCierre(db: Db, desde: string, hasta: string): Promise<Map<string, DatosDelDia>> {
  const [cobrados, anticipos, paquetes, listaGastos] = await Promise.all([
    db
      .select({
        dia: lavados.diaCobro,
        totalCentavos: lavados.totalCentavos,
        descuentoCentavos: lavados.descuentoCentavos,
        anticipoCentavos: lavados.anticipoCentavos,
        metodoPago: lavados.metodoPago,
        lavadorId: lavados.lavadorId,
        lavadorNombre: usuarios.nombre,
        anulado: lavados.anulado,
        estado: lavados.estado,
      })
      .from(lavados)
      .leftJoin(usuarios, eq(usuarios.id, lavados.lavadorId))
      .where(and(gte(lavados.diaCobro, desde), lte(lavados.diaCobro, hasta))),
    db
      .select({ dia: lavados.anticipoDia, centavos: lavados.anticipoCentavos, metodo: lavados.anticipoMetodo })
      .from(lavados)
      .where(and(gte(lavados.anticipoDia, desde), lte(lavados.anticipoDia, hasta), eq(lavados.anulado, false))),
    db
      .select({ dia: paquetesVendidos.dia, centavos: paquetesVendidos.precioCentavos, metodo: paquetesVendidos.metodoPago })
      .from(paquetesVendidos)
      .where(and(gte(paquetesVendidos.dia, desde), lte(paquetesVendidos.dia, hasta), eq(paquetesVendidos.anulado, false))),
    db
      .select({ dia: gastos.dia, centavos: gastos.montoCentavos, metodo: gastos.metodoPago })
      .from(gastos)
      .where(and(gte(gastos.dia, desde), lte(gastos.dia, hasta), eq(gastos.anulado, false))),
  ]);
  const porDia = new Map<string, DatosDelDia>();
  const del = (dia: string) => {
    let d = porDia.get(dia);
    if (!d) {
      d = { lavados: [], movimientos: { anticipos: [], paquetes: [], gastos: [] } };
      porDia.set(dia, d);
    }
    return d;
  };
  for (const l of cobrados) del(l.dia!).lavados.push({ ...l, metodoPago: l.metodoPago as MetodoPago | null });
  for (const a of anticipos) if (a.centavos > 0 && a.metodo) del(a.dia!).movimientos.anticipos.push({ centavos: a.centavos, metodo: a.metodo });
  for (const p of paquetes) del(p.dia).movimientos.paquetes.push({ centavos: p.centavos, metodo: p.metodo });
  for (const g of listaGastos) del(g.dia).movimientos.gastos.push({ centavos: g.centavos, metodo: g.metodo });
  return porDia;
}

export async function resumenDelDia(db: Db, dia: string, contado: number | null) {
  const d = (await datosCierre(db, dia, dia)).get(dia);
  return calcularCierre(d?.lavados ?? [], contado, d?.movimientos ?? {});
}

rutasCierre.get("/:dia", requiere("hacer_cierre"), async (c) => {
  const dia = c.req.param("dia") === "hoy" ? diaGuatemala() : c.req.param("dia");
  if (!esDiaValido(dia)) return c.json({ error: "Fecha inválida." }, 400);
  const db = obtenerDb(c.env.DB);
  const [datos, existente, pendientes] = await Promise.all([
    datosCierre(db, dia, dia),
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
  const d = datos.get(dia);
  const resumen = calcularCierre(d?.lavados ?? [], existente?.efectivoContadoCentavos ?? null, d?.movimientos ?? {});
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
    const resumen = await resumenDelDia(db, dia, efectivoContadoCentavos);
    const valores = {
      dia,
      numLavados: resumen.numLavados,
      totalCentavos: resumen.totalCentavos,
      efectivoCentavos: resumen.porMetodo.efectivo,
      tarjetaCentavos: resumen.porMetodo.tarjeta,
      transferenciaCentavos: resumen.porMetodo.transferencia,
      efectivoContadoCentavos,
      diferenciaCentavos: resumen.diferenciaCentavos!,
      gastosCentavos: resumen.gastosCentavos,
      gastosEfectivoCentavos: resumen.gastosPorMetodo.efectivo,
      descuentosCentavos: resumen.descuentosCentavos,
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
rutasReportes.use("*", conSesion, requiere("ver_reportes"), requiereModulo("cierre"));

rutasReportes.get("/", async (c) => {
  const dias = Math.min(Math.max(Number(c.req.query("dias") ?? 14) || 14, 1), 90);
  const hasta = diaGuatemala();
  const desde = sumarDias(hasta, -(dias - 1));
  const db = obtenerDb(c.env.DB);
  const datos = await datosCierre(db, desde, hasta);
  const porDia = [...datos.entries()]
    .map(([dia, d]) => {
      const r = calcularCierre(d.lavados, null, d.movimientos);
      return {
        dia,
        numLavados: r.numLavados,
        totalCentavos: r.totalCentavos,
        efectivoCentavos: r.porMetodo.efectivo,
        tarjetaCentavos: r.porMetodo.tarjeta,
        transferenciaCentavos: r.porMetodo.transferencia,
        gastosCentavos: r.gastosCentavos,
        gananciaCentavos: r.gananciaCentavos,
      };
    })
    .filter((d) => d.numLavados > 0 || d.totalCentavos > 0 || d.gastosCentavos > 0)
    .sort((a, b) => b.dia.localeCompare(a.dia));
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
