interface Props {
  onTecla: (tecla: string) => void;
  /** Tecla extra a la izquierda del 0 (por ejemplo "." para montos). */
  extra?: string;
  deshabilitado?: boolean;
}

/** Teclado numérico grande, propio (no depende del teclado del sistema). */
export function Teclado({ onTecla, extra, deshabilitado }: Props) {
  const teclas = ["1", "2", "3", "4", "5", "6", "7", "8", "9", extra ?? "", "0", "borrar"];
  return (
    <div className="grid grid-cols-3 gap-3">
      {teclas.map((t, i) =>
        t === "" ? (
          <div key={i} />
        ) : (
          <button
            key={i}
            type="button"
            disabled={deshabilitado}
            onClick={() => onTecla(t)}
            aria-label={t === "borrar" ? "Borrar" : t}
            className={`flex h-16 items-center justify-center rounded-2xl text-3xl font-bold shadow-sm transition active:scale-95 disabled:opacity-40 ${
              t === "borrar" ? "bg-slate-200 text-slate-700 active:bg-slate-300" : "bg-white text-slate-900 active:bg-agua-100"
            }`}
          >
            {t === "borrar" ? "⌫" : t}
          </button>
        ),
      )}
    </div>
  );
}

/** Aplica una tecla a un texto de monto en quetzales ("125.5"). Máximo 2 decimales. */
export function teclaMonto(actual: string, tecla: string): string {
  if (tecla === "borrar") return actual.slice(0, -1);
  if (tecla === ".") return actual.includes(".") ? actual : (actual || "0") + ".";
  const [, dec] = actual.split(".");
  if (dec !== undefined && dec.length >= 2) return actual;
  if (actual.replace(".", "").length >= 7) return actual;
  if (actual === "0") return tecla;
  return actual + tecla;
}
