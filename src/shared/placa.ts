/** "p-123 abc" => "P123ABC". Solo letras y números, en mayúsculas. */
export function normalizarPlaca(placa: string): string {
  return placa
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9Ñ]/g, "");
}

export function esPlacaValida(placa: string): boolean {
  const p = normalizarPlaca(placa);
  return p.length >= 3 && p.length <= 10;
}
