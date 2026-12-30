/** Normaliza la placa: mayúsculas, sin guiones, espacios ni puntos. "p-123 abc" -> "P123ABC" */
export function normalizarPlaca(placa: string): string {
  return placa
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function esPlacaValida(placa: string): boolean {
  const p = normalizarPlaca(placa);
  return p.length >= 3 && p.length <= 12;
}

/** ¿Tiene la forma de una placa de Guatemala? (tipo + 3 números + 3 letras). Las de otro país no, pero se aceptan confirmando. */
export function esPlacaDeGuatemala(placa: string): boolean {
  return /^(TC|CD|[PMCAOU])\d{3}[A-Z]{3}$/.test(normalizarPlaca(placa));
}

/** Prefijos comunes de placas en Guatemala, para botones rápidos */
export const PREFIJOS_PLACA = ["P", "M", "C", "A", "O", "U", "TC", "CD"];

/**
 * Separa el tipo ("P", "TC"…) del número, para dibujar la placa: "P123ABC" -> P + 123ABC.
 * Con guion el tipo cuenta aunque falte el número (mientras se escribe). Si no es de Guatemala, todo queda en `numero`.
 */
export function partesPlaca(placa: string): { prefijo: string; numero: string } {
  const [antes = "", ...resto] = placa.toUpperCase().split("-");
  if (resto.length && PREFIJOS_PLACA.includes(antes)) return { prefijo: antes, numero: normalizarPlaca(resto.join("")) };
  const p = normalizarPlaca(placa);
  const m = p.match(/^(TC|CD|[PMCAOU])(\d.*)$/);
  return m ? { prefijo: m[1] ?? "", numero: m[2] ?? "" } : { prefijo: "", numero: p };
}
