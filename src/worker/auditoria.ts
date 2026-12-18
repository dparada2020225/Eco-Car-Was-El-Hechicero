import { auditoria } from "../db/schema";
import type { Db } from "./db";

export function registroAuditoria(
  usuarioId: number | null,
  accion: string,
  entidad: string | null,
  entidadId: string | number | null,
  detalle?: unknown,
) {
  return {
    usuarioId,
    accion,
    entidad,
    entidadId: entidadId === null ? null : String(entidadId),
    detalleJson: detalle === undefined ? null : JSON.stringify(detalle),
    creadoEn: new Date(),
  } satisfies typeof auditoria.$inferInsert;
}

export async function auditar(
  db: Db,
  usuarioId: number | null,
  accion: string,
  entidad: string | null,
  entidadId: string | number | null,
  detalle?: unknown,
) {
  await db.insert(auditoria).values(registroAuditoria(usuarioId, accion, entidad, entidadId, detalle));
}
