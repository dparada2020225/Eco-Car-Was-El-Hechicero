import { and, count, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { auditoria, usuarios } from "../db/schema";
import { MAX_INTENTOS_PIN, minutosBloqueo } from "../shared/pin";
import type { Db } from "./db";

const DIA_MS = 24 * 60 * 60 * 1000;

export type Turno = { permitido: false; bloqueadoHasta: number } | { permitido: true; restantes: number; bloqueadoHasta: number | null };

/**
 * Aparta un intento ANTES de revisar el PIN o la contraseña, en una sola sentencia.
 * Así, muchas peticiones a la vez no se saltan el bloqueo: cada una gasta su intento.
 * Si el intento sale bien, limpiarIntentos lo devuelve todo a cero.
 */
export async function apartarIntento(db: Db, usuarioId: number, ahora: number): Promise<Turno> {
  const [previos] = await db
    .select({ n: count() })
    .from(auditoria)
    .where(and(eq(auditoria.accion, "pin_bloqueado"), gt(auditoria.creadoEn, new Date(ahora - DIA_MS)), eq(auditoria.entidadId, String(usuarioId))));
  const hasta = ahora + minutosBloqueo(previos?.n ?? 0) * 60_000;
  const [fila] = await db
    .update(usuarios)
    .set({
      intentosFallidos: sql`case when ${usuarios.intentosFallidos} + 1 >= ${MAX_INTENTOS_PIN} then 0 else ${usuarios.intentosFallidos} + 1 end`,
      bloqueadoHasta: sql`case when ${usuarios.intentosFallidos} + 1 >= ${MAX_INTENTOS_PIN} then ${hasta} else null end`,
    })
    .where(and(eq(usuarios.id, usuarioId), or(isNull(usuarios.bloqueadoHasta), lte(usuarios.bloqueadoHasta, new Date(ahora)))))
    .returning({ intentos: usuarios.intentosFallidos, hasta: usuarios.bloqueadoHasta });
  if (!fila) {
    const u = await db.query.usuarios.findFirst({ where: eq(usuarios.id, usuarioId) });
    return { permitido: false, bloqueadoHasta: u?.bloqueadoHasta?.getTime() ?? hasta };
  }
  return { permitido: true, restantes: MAX_INTENTOS_PIN - fila.intentos, bloqueadoHasta: fila.hasta?.getTime() ?? null };
}

export async function limpiarIntentos(db: Db, usuarioId: number) {
  await db.update(usuarios).set({ intentosFallidos: 0, bloqueadoHasta: null }).where(eq(usuarios.id, usuarioId));
}
