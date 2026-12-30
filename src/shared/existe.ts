/**
 * Para lo que por lógica siempre está (la fila que devuelve un INSERT … RETURNING, por ejemplo).
 * Si algún día no está, falla aquí con un mensaje claro en vez de seguir con datos a medias.
 */
export function existe<T>(valor: T | null | undefined, que: string): T {
  if (valor === undefined || valor === null) throw new Error(`Falta ${que}`);
  return valor;
}
