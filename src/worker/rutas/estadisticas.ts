import { Hono } from "hono";
import { sql } from "drizzle-orm";
import { calcularCierre } from "../../shared/cierre";
import { diaGuatemala, sumarDias } from "../../shared/fechas";
import { conSesion, requiere } from "../auth";
import { obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { requiereModulo } from "../modulos";
import { datosCierre } from "./cierre";

export const rutasEstadisticas = new Hono<AppEnv>();
rutasEstadisticas.use("*", conSesion, requiereModulo("estadisticas"), requiere("ver_reportes"));

async function resumenPeriodo(db: Db, desde: string, hasta: string) {
  const datos = await datosCierre(db, desde, hasta);
  const dias: { dia: string; ingresosCentavos: number; gastosCentavos: number; numLavados: number }[] = [];
  let ingresos = 0;
  let gastos = 0;
  let ventas = 0;
  let lavados = 0;
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) {
    const x = datos.get(d);
    const r = calcularCierre(x?.lavados ?? [], null, x?.movimientos ?? {});
    dias.push({ dia: d, ingresosCentavos: r.totalCentavos, gastosCentavos: r.gastosCentavos, numLavados: r.numLavados });
    ingresos += r.totalCentavos;
    gastos += r.gastosCentavos;
    ventas += r.ventasCentavos;
    lavados += r.numLavados;
  }
  return {
    dias,
    ingresosCentavos: ingresos,
    gastosCentavos: gastos,
    numLavados: lavados,
    ticketPromedioCentavos: lavados ? Math.round(ventas / lavados) : 0,
  };
}

rutasEstadisticas.get("/", async (c) => {
  const n = Math.min(Math.max(Number(c.req.query("dias") ?? 30) || 30, 7), 365);
  const hasta = diaGuatemala();
  const desde = sumarDias(hasta, -(n - 1));
  const antesHasta = sumarDias(desde, -1);
  const antesDesde = sumarDias(antesHasta, -(n - 1));
  const db = obtenerDb(c.env.DB);
  // Hora y día de la semana en Guatemala (UTC-6, sin horario de verano)
  const [actual, anterior, servicios, horas, semana, vehiculos] = await Promise.all([
    resumenPeriodo(db, desde, hasta),
    resumenPeriodo(db, antesDesde, antesHasta),
    db.all<{ nombre: string; cantidad: number; totalCentavos: number }>(sql`
      select i.nombre as nombre, count(*) as cantidad, sum(i.precio_centavos) as totalCentavos
      from lavado_items i join lavados l on l.id = i.lavado_id
      where l.anulado = 0 and l.estado = 'entregado' and l.dia_cobro between ${desde} and ${hasta}
      group by i.nombre order by cantidad desc, totalCentavos desc limit 12`),
    db.all<{ hora: number; cantidad: number }>(sql`
      select cast(strftime('%H', creado_en / 1000 - 21600, 'unixepoch') as integer) as hora, count(*) as cantidad
      from lavados where anulado = 0 and dia between ${desde} and ${hasta} group by hora order by hora`),
    db.all<{ diaSemana: number; cantidad: number }>(sql`
      select cast(strftime('%w', creado_en / 1000 - 21600, 'unixepoch') as integer) as diaSemana, count(*) as cantidad
      from lavados where anulado = 0 and dia between ${desde} and ${hasta} group by diaSemana order by diaSemana`),
    db.all<{ nombre: string; cantidad: number }>(sql`
      select tipo_vehiculo_nombre as nombre, count(*) as cantidad
      from lavados where anulado = 0 and dia between ${desde} and ${hasta} group by nombre order by cantidad desc`),
  ]);
  return c.json({
    desde,
    hasta,
    actual,
    anterior: { ...anterior, dias: undefined, desde: antesDesde, hasta: antesHasta },
    servicios,
    horas,
    semana,
    vehiculos,
  });
});
