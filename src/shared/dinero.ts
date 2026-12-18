// Todo el dinero se maneja en centavos enteros para evitar errores de redondeo.

const formato = new Intl.NumberFormat("es-GT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 123450 -> "Q 1,234.50" */
export function formatoQ(centavos: number): string {
  const signo = centavos < 0 ? "-" : "";
  return `${signo}Q ${formato.format(Math.abs(centavos) / 100)}`;
}

/**
 * Convierte texto en quetzales a centavos. "50" -> 5000, "50.5" -> 5050, "1,234.75" -> 123475.
 * Devuelve null si no es un monto válido (negativo, más de 2 decimales, letras).
 */
export function aCentavos(texto: string): number | null {
  const limpio = texto.replace(/[Q\s,]/gi, "");
  if (!/^\d+(\.\d{0,2})?$/.test(limpio)) return null;
  const [enteros, decimales = ""] = limpio.split(".");
  const centavos = Number(enteros) * 100 + Number(decimales.padEnd(2, "0") || "0");
  return Number.isSafeInteger(centavos) ? centavos : null;
}

/** 5050 -> "50.50" (para mostrar en un campo de texto) */
export function aTextoQuetzales(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

export function esCentavosValido(valor: number): boolean {
  return Number.isSafeInteger(valor) && valor >= 0;
}

export function sumarCentavos(montos: number[]): number {
  return montos.reduce((total, m) => total + m, 0);
}

export interface ItemCobrable {
  precioCentavos: number;
}

export function calcularTotal(items: ItemCobrable[]): number {
  for (const item of items) {
    if (!esCentavosValido(item.precioCentavos)) {
      throw new Error("Precio inválido");
    }
  }
  return sumarCentavos(items.map((i) => i.precioCentavos));
}

export type ResultadoVuelto =
  | { ok: true; vueltoCentavos: number }
  | { ok: false; faltanCentavos: number };

/** Vuelto de un pago en efectivo. Si pagó de menos, dice cuánto falta. */
export function calcularVuelto(totalCentavos: number, recibidoCentavos: number): ResultadoVuelto {
  if (!esCentavosValido(totalCentavos) || !esCentavosValido(recibidoCentavos)) {
    throw new Error("Monto inválido");
  }
  if (recibidoCentavos < totalCentavos) {
    return { ok: false, faltanCentavos: totalCentavos - recibidoCentavos };
  }
  return { ok: true, vueltoCentavos: recibidoCentavos - totalCentavos };
}

/** Billetes de Guatemala para los botones rápidos "pagó con...". */
export const BILLETES_CENTAVOS = [500, 1000, 2000, 5000, 10000, 20000];

/** Sugerencias de pago: el monto exacto y montos redondos que alcanzan a cubrir el total. */
export function sugerenciasDePago(totalCentavos: number): number[] {
  const sugerencias = new Set<number>([totalCentavos]);
  for (const billete of [1000, 5000, 10000, 20000]) {
    const redondeado = Math.ceil(totalCentavos / billete) * billete;
    if (redondeado > totalCentavos) sugerencias.add(redondeado);
  }
  return [...sugerencias].sort((a, b) => a - b).slice(0, 5);
}
