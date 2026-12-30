// Reglas del PIN: 4 a 6 dígitos; 5 intentos fallidos bloquean al usuario.
export const MAX_INTENTOS_PIN = 5;
/** Cada bloqueo en el mismo día dura más: adivinar un PIN probando deja de ser práctico. */
export const MINUTOS_BLOQUEO = [5, 15, 60] as const;

export function esPinValido(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function minutosBloqueo(bloqueosHoy: number): number {
  return MINUTOS_BLOQUEO[Math.min(bloqueosHoy, MINUTOS_BLOQUEO.length - 1)] ?? 60;
}
