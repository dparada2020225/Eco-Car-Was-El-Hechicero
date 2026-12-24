import type { Rol } from "./permisos";

/**
 * Tiempo sin tocar la tablet para que se cierre la sesión de la persona (vuelve a «¿Quién está en turno?»).
 * El dueño ve el dinero y los ajustes: 5 minutos. Los lavadores se pasan la tablet entre ellos: 15 minutos.
 * La tablet sigue autorizada; solo hay que poner el PIN otra vez.
 */
export const INACTIVIDAD_MS: Record<Rol, number> = {
  dueno: 5 * 60_000,
  colaborador: 15 * 60_000,
};

/** El servidor da un minuto más de margen (por si el reloj de la tablet va un poco distinto). */
export const MARGEN_INACTIVIDAD_MS = 60_000;
