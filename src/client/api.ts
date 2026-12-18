export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    public status: number,
    public datos: Record<string, unknown> = {},
  ) {
    super(mensaje);
  }
  get codigo() {
    return this.datos.codigo as string | undefined;
  }
}

/** Avisos globales cuando se pierde la tablet o el turno (los escucha App). */
export const eventosAcceso = new EventTarget();

export async function api<T>(ruta: string, opciones: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${ruta}`, {
      method: opciones.method ?? "GET",
      headers: opciones.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ErrorApi("Sin conexión a internet. Revisa el Wi-Fi e intenta de nuevo.", 0);
  }
  const datos = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const error = new ErrorApi((datos.error as string) ?? `Error ${res.status}`, res.status, datos);
    if (res.status === 401 && (error.codigo === "sin_sesion" || error.codigo === "sin_dispositivo")) {
      eventosAcceso.dispatchEvent(new Event("acceso-perdido"));
    }
    throw error;
  }
  return datos as T;
}

export const post = <T>(ruta: string, body?: unknown) => api<T>(ruta, { method: "POST", body: body ?? {} });
export const patch = <T>(ruta: string, body: unknown) => api<T>(ruta, { method: "PATCH", body });
export const put = <T>(ruta: string, body: unknown) => api<T>(ruta, { method: "PUT", body });
