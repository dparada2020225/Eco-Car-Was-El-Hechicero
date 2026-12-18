import type { Rol } from "./tipos";

/**
 * Qué puede hacer cada rol. La API valida esto en cada ruta
 * (la interfaz solo esconde botones, no es la protección real).
 */
export const PERMISOS = {
  "lavado:ver": ["colaborador", "dueno"],
  "lavado:crear": ["colaborador", "dueno"],
  "lavado:estado": ["colaborador", "dueno"],
  "lavado:cobrar": ["colaborador", "dueno"],
  "lavado:anular": ["dueno"],
  /** Regresar un lavado ya entregado (y cobrado) a "Listo" */
  "lavado:revertir-cobro": ["dueno"],
  "historial:ver": ["colaborador", "dueno"],
  "catalogo:editar": ["dueno"],
  "usuarios:editar": ["dueno"],
  "cierre:hacer": ["dueno"],
  "reportes:ver": ["dueno"],
  "respaldo:ejecutar": ["dueno"],
  "dispositivo:administrar": ["dueno"],
} as const satisfies Record<string, readonly Rol[]>;

export type Permiso = keyof typeof PERMISOS;

export function puede(rol: Rol | null | undefined, permiso: Permiso): boolean {
  if (!rol) return false;
  return (PERMISOS[permiso] as readonly Rol[]).includes(rol);
}
