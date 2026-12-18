export const ESTADOS = ["en_espera", "lavando", "listo", "entregado"] as const;
export type EstadoLavado = (typeof ESTADOS)[number];

export const NOMBRE_ESTADO: Record<EstadoLavado, string> = {
  en_espera: "En espera",
  lavando: "Lavando",
  listo: "Listo",
  entregado: "Entregado",
};

/** Siguiente estado al tocar la tarjeta. De "listo" a "entregado" se pasa cobrando. */
export function siguienteEstado(estado: EstadoLavado): EstadoLavado | null {
  const i = ESTADOS.indexOf(estado);
  return i >= 0 && i < ESTADOS.length - 1 ? ESTADOS[i + 1] : null;
}

/** Estado anterior (para corregir un toque equivocado). No se regresa desde "entregado". */
export function estadoAnterior(estado: EstadoLavado): EstadoLavado | null {
  if (estado === "entregado") return null;
  const i = ESTADOS.indexOf(estado);
  return i > 0 ? ESTADOS[i - 1] : null;
}

export const METODOS = ["efectivo", "tarjeta", "transferencia"] as const;
export const NOMBRE_METODO: Record<(typeof METODOS)[number], string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};
