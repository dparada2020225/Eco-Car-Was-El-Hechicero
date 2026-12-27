import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { IconoCerrar } from "./Iconos";

type Variante = "primario" | "secundario" | "claro" | "blanco" | "peligro" | "fantasma";

const VARIANTES: Record<Variante, string> = {
  primario: "bg-azul-600 text-white shadow-sm hover:bg-azul-700 disabled:bg-stone-200 disabled:text-stone-600 disabled:shadow-none",
  secundario: "bg-carbon-700 text-white shadow-sm hover:bg-carbon-800 disabled:bg-stone-200 disabled:text-stone-600 disabled:shadow-none",
  claro: "bg-superficie text-stone-800 ring-2 ring-stone-200 hover:ring-stone-300 disabled:text-stone-400",
  // Sobre barras oscuras (total y registrar)
  blanco: "bg-white text-carbon-950 hover:bg-carbon-100 disabled:bg-carbon-700 disabled:text-carbon-200",
  peligro: "bg-rojo-600 text-white hover:bg-rojo-700 disabled:bg-stone-200 disabled:text-stone-600 disabled:shadow-none",
  fantasma: "bg-transparent text-stone-700 hover:bg-stone-200/60",
};

/** Botón grande (mínimo 48 px de alto) pensado para dedos mojados. */
export function Boton({
  variante = "primario",
  grande = false,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; grande?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`presionable inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 font-bold ${
        grande ? "min-h-16 px-7 text-xl" : "text-lg"
      } ${VARIANTES[variante]} ${className}`}
    >
      {children}
    </button>
  );
}

/** Botón de opción (servicios, tipos de vehículo, métodos de pago). */
export function Opcion({
  activa,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { activa: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      {...props}
      className={`presionable flex min-h-14 flex-col items-center justify-center rounded-2xl px-4 py-2 text-lg font-bold ring-2 ${
        activa
          ? "bg-azul-600 text-white ring-azul-700"
          : "bg-superficie text-stone-800 ring-stone-200 hover:ring-primario-300 disabled:bg-stone-100 disabled:text-stone-400 disabled:ring-stone-200"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Modal({
  titulo,
  alCerrar,
  children,
  ancho = "max-w-2xl",
}: {
  titulo: string;
  alCerrar: () => void;
  children: ReactNode;
  ancho?: string;
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alCerrar]);
  return (
    <div className="fondo-modal fixed inset-0 z-40 flex items-center justify-center bg-black/50 sm:p-4" onClick={alCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={`panel-modal flex h-full w-full flex-col overflow-hidden bg-stone-50 shadow-2xl sm:h-auto sm:max-h-[95vh] sm:rounded-3xl ${ancho}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-stone-200 px-4 py-2 sm:px-6 sm:py-3 [padding-top:max(0.5rem,env(safe-area-inset-top))]">
          <h2 className="truncate text-xl font-extrabold sm:text-2xl">{titulo}</h2>
          <button
            type="button"
            onClick={alCerrar}
            className="presionable flex size-12 shrink-0 items-center justify-center rounded-full text-stone-600 hover:bg-stone-200"
            aria-label="Cerrar"
          >
            <IconoCerrar tam={26} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 p-10 text-xl text-stone-500">
      <span className="size-6 animate-spin rounded-full border-4 border-primario-200 border-t-primario-600" />
      {texto}
    </div>
  );
}

/** Bloques grises con la forma del contenido mientras carga (en vez de un spinner en medio). */
export function Esqueleto({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-2xl bg-stone-200/80 ${className}`} />;
}

export function MensajeError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-lg font-semibold text-red-700 ring-2 ring-red-200">
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

export function Etiqueta({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 text-base font-extrabold text-stone-700">{children}</h3>;
}
