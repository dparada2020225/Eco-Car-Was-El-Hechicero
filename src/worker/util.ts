import type { Context } from "hono";

export class ErrorApi extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 423 | 500 | 502,
    mensaje: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(mensaje);
  }
}

export async function leerJson<T = Record<string, unknown>>(c: Context): Promise<T> {
  try {
    const datos = await c.req.json();
    if (!datos || typeof datos !== "object") throw new Error();
    return datos as T;
  } catch {
    throw new ErrorApi(400, "Solicitud inválida");
  }
}

export function idDeRuta(c: Context, nombre = "id"): number {
  const id = Number(c.req.param(nombre));
  if (!Number.isSafeInteger(id) || id <= 0) throw new ErrorApi(400, "ID inválido");
  return id;
}

export function textoRequerido(v: unknown, campo: string, max = 80): string {
  if (typeof v !== "string" || !v.trim()) throw new ErrorApi(400, `Falta ${campo}`);
  const t = v.trim();
  if (t.length > max) throw new ErrorApi(400, `${campo} es demasiado largo`);
  return t;
}

export function textoOpcional(v: unknown, max = 300): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new ErrorApi(400, "Texto inválido");
  const t = v.trim();
  if (t.length > max) throw new ErrorApi(400, "Texto demasiado largo");
  return t || null;
}

export const ahoraIso = () => new Date().toISOString();
