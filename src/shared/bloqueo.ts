// Bloqueo de PIN: 5 intentos fallidos bloquean al usuario 5 minutos.
export const MAX_INTENTOS = 5;
export const MINUTOS_BLOQUEO = 5;
export const MS_BLOQUEO = MINUTOS_BLOQUEO * 60 * 1000;

export interface EstadoBloqueo {
  intentosFallidos: number;
  /** epoch en milisegundos, o null si no está bloqueado */
  bloqueadoHasta: number | null;
}

export function estaBloqueado(estado: EstadoBloqueo, ahora: number): boolean {
  return estado.bloqueadoHasta !== null && estado.bloqueadoHasta > ahora;
}

export function segundosRestantes(estado: EstadoBloqueo, ahora: number): number {
  if (!estaBloqueado(estado, ahora)) return 0;
  return Math.ceil((estado.bloqueadoHasta! - ahora) / 1000);
}

/** Nuevo estado después de un intento de PIN (correcto o no). */
export function registrarIntento(
  estado: EstadoBloqueo,
  correcto: boolean,
  ahora: number,
): EstadoBloqueo & { recienBloqueado: boolean; intentosRestantes: number } {
  if (correcto) {
    return { intentosFallidos: 0, bloqueadoHasta: null, recienBloqueado: false, intentosRestantes: MAX_INTENTOS };
  }
  // Si un bloqueo anterior ya venció, se empieza a contar de nuevo.
  const previos =
    estado.bloqueadoHasta !== null && estado.bloqueadoHasta <= ahora ? 0 : estado.intentosFallidos;
  const intentos = previos + 1;
  if (intentos >= MAX_INTENTOS) {
    return { intentosFallidos: 0, bloqueadoHasta: ahora + MS_BLOQUEO, recienBloqueado: true, intentosRestantes: 0 };
  }
  return {
    intentosFallidos: intentos,
    bloqueadoHasta: null,
    recienBloqueado: false,
    intentosRestantes: MAX_INTENTOS - intentos,
  };
}

export function esPinValido(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4,6}$/.test(pin);
}
