import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { lavadoItems, lavados, tiposVehiculo, usuarios } from "../db/schema";
import type { Estado, Lavado, MetodoPago } from "../shared/tipos";
import type { Db } from "./db";

const lavador = alias(usuarios, "lavador");
const anulador = alias(usuarios, "anulador");

/** Carga lavados con nombres de tipo, lavador, anulador y sus servicios. */
export async function cargarLavados(db: Db, where: SQL | undefined, limite = 500): Promise<Lavado[]> {
  const filas = await db
    .select({
      l: lavados,
      tipoVehiculo: tiposVehiculo.nombre,
      lavador: lavador.nombre,
      anuladoPor: anulador.nombre,
    })
    .from(lavados)
    .innerJoin(tiposVehiculo, eq(tiposVehiculo.id, lavados.tipoVehiculoId))
    .innerJoin(lavador, eq(lavador.id, lavados.lavadorId))
    .leftJoin(anulador, eq(anulador.id, lavados.anuladoPor))
    .where(where)
    .orderBy(desc(lavados.creadoEn), desc(lavados.id))
    .limit(limite);

  const ids = filas.map((f) => f.l.id);
  const items = ids.length
    ? await db.select().from(lavadoItems).where(inArray(lavadoItems.lavadoId, ids)).orderBy(lavadoItems.id)
    : [];

  return filas.map(({ l, tipoVehiculo, lavador, anuladoPor }) => ({
    id: l.id,
    placa: l.placa,
    tipoVehiculoId: l.tipoVehiculoId,
    tipoVehiculo,
    lavadorId: l.lavadorId,
    lavador,
    estado: l.estado as Estado,
    totalCentavos: l.totalCentavos,
    metodoPago: (l.metodoPago as MetodoPago | null) ?? null,
    pagadoConCentavos: l.pagadoConCentavos,
    vueltoCentavos: l.vueltoCentavos,
    diaNegocio: l.diaNegocio,
    creadoEn: l.creadoEn,
    entregadoEn: l.entregadoEn,
    notas: l.notas,
    anulado: l.anulado,
    anuladoMotivo: l.anuladoMotivo,
    anuladoPor: anuladoPor ?? null,
    anuladoEn: l.anuladoEn,
    items: items
      .filter((i) => i.lavadoId === l.id)
      .map((i) => ({ id: i.id, servicioId: i.servicioId, nombre: i.nombre, precioCentavos: i.precioCentavos, esExtra: i.esExtra })),
  }));
}

export async function cargarLavado(db: Db, id: number): Promise<Lavado | null> {
  const [l] = await cargarLavados(db, and(eq(lavados.id, id)), 1);
  return l ?? null;
}
