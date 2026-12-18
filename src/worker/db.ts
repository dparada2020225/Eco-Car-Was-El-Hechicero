import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import type { Env } from "./env";

export const obtenerDb = (env: Pick<Env, "DB">) => drizzle(env.DB, { schema });
export type Db = ReturnType<typeof obtenerDb>;

export async function auditar(
  db: Db,
  usuarioId: number | null,
  accion: string,
  entidad?: string,
  entidadId?: number,
  detalle?: unknown,
) {
  await db.insert(schema.auditoria).values({
    usuarioId,
    accion,
    entidad: entidad ?? null,
    entidadId: entidadId ?? null,
    detalle: detalle === undefined ? null : JSON.stringify(detalle),
  });
}
