// Todo el dinero se maneja en CENTAVOS ENTEROS para evitar errores de redondeo.
// Q 25.50 => 2550

const formateador = new Intl.NumberFormat("es-GT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 2550 => "Q 25.50" ; -500 => "-Q 5.00" */
export function formatearQ(centavos: number): string {
  if (!Number.isInteger(centavos)) throw new Error("Monto inválido: deben ser centavos enteros");
  const signo = centavos < 0 ? "-" : "";
  return `${signo}Q ${formateador.format(Math.abs(centavos) / 100)}`;
}

/**
 * Convierte texto escrito por el usuario a centavos.
 * "25" => 2500, "25.5" => 2550, "Q 1,250.75" => 125075. Devuelve null si no es válido.
 */
export function parsearQ(texto: string): number | null {
  const limpio = texto.replace(/q/gi, "").replace(/[\s,]/g, "").trim();
  if (!/^\d+(\.\d{0,2})?$/.test(limpio)) return null;
  const [enteros, decimales = ""] = limpio.split(".");
  const centavos = Number(enteros) * 100 + Number(decimales.padEnd(2, "0"));
  return Number.isSafeInteger(centavos) ? centavos : null;
}

export function esCentavosValido(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}

/** Suma los precios de los servicios de un lavado. */
export function calcularTotal(items: { precioCentavos: number }[]): number {
  return items.reduce((suma, item) => {
    if (!esCentavosValido(item.precioCentavos)) throw new Error("Precio inválido");
    return suma + item.precioCentavos;
  }, 0);
}

export type ResultadoVuelto =
  | { ok: true; vueltoCentavos: number }
  | { ok: false; faltanCentavos: number };

/** Calcula el vuelto de un pago en efectivo. */
export function calcularVuelto(totalCentavos: number, pagadoConCentavos: number): ResultadoVuelto {
  if (!esCentavosValido(totalCentavos) || !esCentavosValido(pagadoConCentavos)) {
    throw new Error("Montos inválidos");
  }
  const diferencia = pagadoConCentavos - totalCentavos;
  return diferencia >= 0
    ? { ok: true, vueltoCentavos: diferencia }
    : { ok: false, faltanCentavos: -diferencia };
}
