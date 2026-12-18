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

/** Prefijos comunes de placas en Guatemala, para botones rápidos */
export const PREFIJOS_PLACA = ["P", "M", "C", "A", "O", "U", "TC", "CD"];
