import { and, eq, inArray } from "drizzle-orm";
import { clientes, clientesPlacas } from "../db/schema";
import { enTrozos } from "./trozos";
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

/** Nombre y teléfono de los clientes de varios lavados. */
export async function clientesDe(db: Db, ids: number[]) {
  const mapa = new Map<number, { nombre: string; telefono: string | null }>();
  if (!ids.length) return mapa;
  const filas = await enTrozos(ids, (t) =>
    db.select({ id: clientes.id, nombre: clientes.nombre, telefono: clientes.telefono }).from(clientes).where(inArray(clientes.id, t)),
  );
  for (const f of filas) mapa.set(f.id, { nombre: f.nombre, telefono: f.telefono });
  return mapa;
}
