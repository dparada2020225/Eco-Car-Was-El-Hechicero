import type { ReactNode } from "react";
import { Esqueleto } from "./ui";

export const campo =
  "min-h-12 w-full rounded-2xl border-2 border-stone-300 bg-superficie px-4 text-lg focus:border-primario-500 focus:outline-none";

/** Título de pantalla con acciones a la derecha. */
export function Encabezado({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="mr-auto text-2xl font-black sm:text-3xl">{titulo}</h1>
      {children}
    </div>
  );
}

/** Campo con etiqueta arriba. */
export function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: ReactNode; ayuda?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-base font-extrabold text-stone-700">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-sm text-stone-500">{ayuda}</span>}
    </label>
  );
}

/** Interruptor grande de encendido / apagado. */
export function Interruptor({
  activo,
  alCambiar,
  deshabilitado,
  etiqueta,
}: {
  activo: boolean;
  alCambiar: (v: boolean) => void;
  deshabilitado?: boolean;
  etiqueta: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={deshabilitado}
      onClick={() => alCambiar(!activo)}
      className={`presionable relative h-10 w-18 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
        activo ? "bg-azul-600" : "bg-stone-300"
      }`}
    >
      <span
        className={`absolute top-1 left-1 size-8 rounded-full bg-superficie shadow transition-transform duration-200 ease-out ${
          activo ? "translate-x-8" : ""
        }`}
      />
    </button>
  );
}

/** Mensaje cuando una lista está vacía. */
export function Vacio({ children }: { children: ReactNode }) {
  return <p className="rounded-3xl bg-superficie p-6 text-center text-lg text-stone-500 ring-2 ring-stone-200">{children}</p>;
}

/** Bloques grises con la forma de una lista mientras carga. */
export function ListaCargando() {
  return (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-label="Cargando">
      <Esqueleto className="h-24" />
      <Esqueleto className="h-24" />
      <Esqueleto className="h-24 opacity-60 max-sm:hidden" />
    </div>
  );
}
