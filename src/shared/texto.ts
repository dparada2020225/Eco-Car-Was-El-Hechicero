const reglas = new Intl.PluralRules("es-GT");

/** "1 lavado", "3 lavados": evita textos como "3 lavado(s)". */
export function cuenta(n: number, singular: string, plural: string) {
  return `${n} ${reglas.select(n) === "one" ? singular : plural}`;
}
