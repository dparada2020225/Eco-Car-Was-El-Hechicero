import { QueryClient } from "@tanstack/react-query";

export class ErrorApi extends Error {
  constructor(
    public status: number,
    mensaje: string,
    public datos: Record<string, unknown> = {},
  ) {
    super(mensaje);
  }
}

export const clienteQuery = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (n, e) => !(e instanceof ErrorApi && e.status < 500) && n < 2,
      refetchOnWindowFocus: true,
      staleTime: 5_000,
    },
  },
});

export async function api<T = unknown>(ruta: string, opciones: { metodo?: string; cuerpo?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${ruta}`, {
      method: opciones.metodo ?? (opciones.cuerpo === undefined ? "GET" : "POST"),
      headers: opciones.cuerpo === undefined ? {} : { "content-type": "application/json" },
      body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
      credentials: "same-origin",
    });
  } catch {
    throw new ErrorApi(0, "Sin conexión a internet. Revisa el Wi-Fi e intenta de nuevo.");
  }
  const datos = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    // Si se venció el turno o la tablet ya no está autorizada, volver a la pantalla de entrada
    if (res.status === 401 && (datos.codigo === "SIN_SESION" || datos.codigo === "SIN_DISPOSITIVO")) {
      clienteQuery.invalidateQueries({ queryKey: ["estado"] });
    }
    throw new ErrorApi(res.status, String(datos.error ?? "Ocurrió un error"), datos);
  }
  return datos as T;
}

export const mensajeError = (e: unknown) => (e instanceof Error ? e.message : "Ocurrió un error");
