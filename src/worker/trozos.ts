/**
 * D1 acepta hasta 100 valores por consulta. Para buscar por una lista de ids larga
 * se pide en trozos de 90 y se juntan los resultados.
 */
export async function enTrozos<T, R>(valores: T[], consulta: (trozo: T[]) => Promise<R[]>, tam = 90): Promise<R[]> {
  const salida: R[] = [];
  for (let i = 0; i < valores.length; i += tam) salida.push(...(await consulta(valores.slice(i, i + tam))));
  return salida;
}
