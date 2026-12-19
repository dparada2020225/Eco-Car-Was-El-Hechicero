import { and, eq, gt, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { clientes, clientesPlacas, lavadoItems, lavados, paquetesVendidos, type Lavado } from "../db/schema";
import type { Db } from "./db";

/** Cliente dueño de una placa (o null). */
export async function clienteDePlaca(db: Db, placa: string) {
  const fila = await db
    .select({ id: clientes.id, nombre: clientes.nombre, telefono: clientes.telefono })
    .from(clientesPlacas)
    .innerJoin(clientes, eq(clientes.id, clientesPlacas.clienteId))
    .where(and(eq(clientesPlacas.placa, placa), eq(clientes.activo, true)));
  return fila[0] ?? null;
}

/**
 * Promo de fidelidad: cada `cada` lavados pagados, el siguiente es gratis.
 * Cuentan los entregados y no anulados del cliente que se pagaron (no cortesías, premios ni paquetes).
 */
export async function fidelidadDe(db: Db, clienteId: number, cada: number) {
  if (!cada) return { cada: 0, pagados: 0, premios: 0, lleva: 0, elegible: false };
  const [fila] = await db
    .select({
      pagados: sql<number>`coalesce(sum(case when ${lavados.descuentoTipo} is null or ${lavados.descuentoTipo} = 'descuento' then 1 else 0 end), 0)`,
      premios: sql<number>`coalesce(sum(case when ${lavados.descuentoTipo} = 'fidelidad' then 1 else 0 end), 0)`,
    })
    .from(lavados)
    .where(and(eq(lavados.clienteId, clienteId), eq(lavados.estado, "entregado"), eq(lavados.anulado, false)));
  const pagados = Number(fila?.pagados ?? 0);
  const premios = Number(fila?.premios ?? 0);
  const ganados = Math.floor(pagados / cada);
  return { cada, pagados, premios, lleva: pagados - premios * cada, elegible: ganados > premios };
}

/** Servicio principal de un lavado (lo que cubre un paquete o un premio de fidelidad). */
export async function principalDe(db: Db, lavadoId: number) {
  const items = await db
    .select()
    .from(lavadoItems)
    .where(and(eq(lavadoItems.lavadoId, lavadoId), eq(lavadoItems.tipo, "principal")));
  return items[0] ?? null;
}

/** Paquetes del cliente que sirven para este lavado: mismo servicio principal, tipo de vehículo, con usos y vigentes. */
export async function paquetesUsables(db: Db, lavado: Lavado, hoy: string) {
  if (!lavado.clienteId) return [];
  const principal = await principalDe(db, lavado.id);
  if (!principal?.servicioId) return [];
  return db
    .select()
    .from(paquetesVendidos)
    .where(
      and(
        eq(paquetesVendidos.clienteId, lavado.clienteId),
        eq(paquetesVendidos.servicioId, principal.servicioId),
        or(isNull(paquetesVendidos.tipoVehiculoId), eq(paquetesVendidos.tipoVehiculoId, lavado.tipoVehiculoId)),
        gt(paquetesVendidos.usosRestantes, 0),
        gte(paquetesVendidos.venceDia, hoy),
        eq(paquetesVendidos.anulado, false),
      ),
    );
}

/** Nombre y teléfono de los clientes de varios lavados. */
export async function clientesDe(db: Db, ids: number[]) {
  const mapa = new Map<number, { nombre: string; telefono: string | null }>();
  if (!ids.length) return mapa;
  const filas = await db
    .select({ id: clientes.id, nombre: clientes.nombre, telefono: clientes.telefono })
    .from(clientes)
    .where(inArray(clientes.id, ids));
  for (const f of filas) mapa.set(f.id, { nombre: f.nombre, telefono: f.telefono });
  return mapa;
}
