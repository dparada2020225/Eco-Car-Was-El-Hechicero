// Reglas del PIN: 4 a 6 dígitos; 5 intentos fallidos bloquean al usuario 5 minutos.
export const MAX_INTENTOS_PIN = 5;
export const MINUTOS_BLOQUEO_PIN = 5;
export const MS_BLOQUEO_PIN = MINUTOS_BLOQUEO_PIN * 60 * 1000;

export function esPinValido(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export interface EstadoIntentos {
  intentosFallidos: number;
  bloqueadoHasta: number | null; // ms UTC
}

export function estaBloqueado(estado: EstadoIntentos, ahora: number): boolean {
  return estado.bloqueadoHasta !== null && estado.bloqueadoHasta > ahora;
}

export type ResultadoIntento =
  | { resultado: "ok"; nuevoEstado: EstadoIntentos }
  | { resultado: "bloqueado"; nuevoEstado: EstadoIntentos; bloqueadoHasta: number }
  | { resultado: "incorrecto"; nuevoEstado: EstadoIntentos; intentosRestantes: number };

/**
 * Decide qué pasa con un intento de PIN.
 * - Si el usuario está bloqueado, ni se revisa el PIN.
 * - Un PIN correcto limpia los intentos.
 * - Al quinto fallo se bloquea 5 minutos y el contador vuelve a 0.
 */
export function registrarIntentoPin(
  estado: EstadoIntentos,
  pinCorrecto: boolean,
  ahora: number,
): ResultadoIntento {
  if (estaBloqueado(estado, ahora)) {
    return { resultado: "bloqueado", nuevoEstado: estado, bloqueadoHasta: estado.bloqueadoHasta! };
  }
  if (pinCorrecto) {
    return { resultado: "ok", nuevoEstado: { intentosFallidos: 0, bloqueadoHasta: null } };
  }
  const intentos = estado.intentosFallidos + 1;
  if (intentos >= MAX_INTENTOS_PIN) {
    const bloqueadoHasta = ahora + MS_BLOQUEO_PIN;
    return {
      resultado: "bloqueado",
      nuevoEstado: { intentosFallidos: 0, bloqueadoHasta },
      bloqueadoHasta,
    };
  }
  return {
    resultado: "incorrecto",
    nuevoEstado: { intentosFallidos: intentos, bloqueadoHasta: null },
    intentosRestantes: MAX_INTENTOS_PIN - intentos,
  };
}
