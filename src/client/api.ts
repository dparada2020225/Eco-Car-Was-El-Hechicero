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

/**
 * Última vez que alguien tocó la tablet. Lo usa el cierre por inactividad, y se avisa al servidor
 * («x-activo») para que los refrescos automáticos no mantengan viva la sesión por sí solos.
 */
export let ultimaActividad = Date.now();
if (typeof window !== "undefined") {
  const marcar = () => (ultimaActividad = Date.now());
  for (const evento of ["pointerdown", "keydown", "wheel", "touchstart"]) window.addEventListener(evento, marcar, { passive: true, capture: true });
}
/** Por qué se cerró la sesión la última vez (para avisarlo en la pantalla de entrar). */
export const salida = { motivo: null as null | "inactividad" };

export async function api<T>(ruta: string, opciones: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${ruta}`, {
      method: opciones.method ?? "GET",
      headers: {
        ...(opciones.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(Date.now() - ultimaActividad < 60_000 ? { "x-activo": "1" } : {}),
      },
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
      if (datos.motivo === "inactividad") salida.motivo = "inactividad";
      eventosAcceso.dispatchEvent(new Event("acceso-perdido"));
    }
    throw error;
  }
  return datos as T;
}

export const post = <T>(ruta: string, body?: unknown) => api<T>(ruta, { method: "POST", body: body ?? {} });
export const patch = <T>(ruta: string, body: unknown) => api<T>(ruta, { method: "PATCH", body });
export const put = <T>(ruta: string, body: unknown) => api<T>(ruta, { method: "PUT", body });
