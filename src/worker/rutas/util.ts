import { z } from "zod";
import type { Context } from "hono";
import type { Usuario } from "../../db/schema";
import { ITERACIONES_PBKDF2 } from "../../shared/contrasena";
import type { AppEnv } from "../env";

/** Hash con formato válido que nunca coincide; se usa para que el tiempo de respuesta no delate si un correo existe. */
export const HASH_FALSO = `pbkdf2$${ITERACIONES_PBKDF2}$${"A".repeat(22)}==$${"A".repeat(43)}=`;

export function usuarioPublico(u: Usuario) {
  return { id: u.id, nombre: u.nombre, rol: u.rol, correo: u.correo, superadmin: u.superadmin };
}

/** Hook de zValidator: errores de validación en español y con status 400. */
export function validacion(
  resultado: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } },
  c: Context,
) {
  if (!resultado.success) {
    const primero = resultado.error?.issues[0];
    const campo = primero?.path.map(String).join(".");
    return c.json(
      { error: `Datos inválidos${campo ? ` en "${campo}"` : ""}: ${primero?.message ?? "revisa el formulario"}` },
      400,
    );
  }
}

export function idParam(c: Context<AppEnv>): number | null {
  const id = Number(c.req.param("id"));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Teléfono opcional: vacío o con 8 dígitos o más, sin letras. */
export const telefono = z
  .string()
  .trim()
  .max(20)
  .refine((t) => t === "" || (!/[^\d\s()+.-]/.test(t) && t.replace(/\D/g, "").length >= 8), "El teléfono debe tener al menos 8 dígitos, sin letras")
  .nullable()
  .optional();
