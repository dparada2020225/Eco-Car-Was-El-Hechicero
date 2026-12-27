import { PREFIJOS_PLACA } from "../../shared/placa";
import { IconoBorrar } from "./Iconos";

const tecla =
  "presionable flex min-h-14 items-center justify-center rounded-2xl bg-superficie text-2xl font-bold text-stone-800 shadow-sm ring-2 ring-stone-200 active:bg-stone-100";

/** Teclado numérico propio (PIN y montos). No abre el teclado del sistema. */
export function TecladoNumerico({
  alTocar,
  alBorrar,
  alLimpiar,
  conPunto = false,
  compacto = false,
}: {
  alTocar: (t: string) => void;
  alBorrar: () => void;
  alLimpiar?: () => void;
  conPunto?: boolean;
  compacto?: boolean;
}) {
  const alto = compacto ? "min-h-14" : "min-h-16";
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
        <button key={n} type="button" className={`${tecla} ${alto} tabular`} onClick={() => alTocar(n)}>
          {n}
        </button>
      ))}
      {conPunto ? (
        <button type="button" className={`${tecla} ${alto}`} onClick={() => alTocar(".")}>
          .
        </button>
      ) : alLimpiar ? (
        <button type="button" className={`${tecla} ${alto} text-base text-stone-600`} onClick={alLimpiar}>
          Borrar todo
        </button>
      ) : (
        <span />
      )}
      <button type="button" className={`${tecla} ${alto}`} onClick={() => alTocar("0")}>
        0
      </button>
      <button type="button" className={`${tecla} ${alto} text-stone-700`} onClick={alBorrar} aria-label="Borrar">
        <IconoBorrar tam={28} />
      </button>
    </div>
  );
}

const FILAS_PLACA = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["Z", "X", "C", "V", "B", "N", "M"],
];

/** Teclado de placa: números + letras grandes y prefijos rápidos de Guatemala. */
export function TecladoPlaca({
  alTocar,
  alBorrar,
  alLimpiar,
  alPrefijo,
  prefijo,
}: {
  alTocar: (t: string) => void;
  alBorrar: () => void;
  alLimpiar: () => void;
  alPrefijo: (p: string) => void;
  /** El tipo de placa que está puesto, para marcarlo */
  prefijo?: string;
}) {
  // En tablet y PC las teclas crecen para usar todo el alto que queda
  return (
    <div className="flex flex-col gap-1.5 lg:min-h-0 lg:flex-1">
      <div className="flex gap-1 sm:gap-1.5 lg:max-h-16 lg:flex-1">
        {PREFIJOS_PLACA.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => alPrefijo(p)}
            aria-label={`Placa tipo ${p}`}
            aria-pressed={prefijo === p}
            className={`presionable min-h-12 min-w-0 flex-1 rounded-lg text-lg font-extrabold sm:rounded-xl sm:text-xl ${
              prefijo === p ? "bg-azul-600 text-white" : "bg-secundario-200 text-secundario-900"
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      {FILAS_PLACA.map((fila, i) => (
        <div key={i} className="flex justify-center gap-1 sm:gap-1.5 lg:max-h-[4.75rem] lg:flex-1">
          {fila.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => alTocar(t)}
              className="presionable flex min-h-12 min-w-0 flex-1 items-center justify-center rounded-lg bg-superficie text-lg font-extrabold text-stone-900 ring-1 ring-stone-300 ring-inset active:bg-stone-100 sm:rounded-xl sm:text-xl"
            >
              {t}
            </button>
          ))}
          {i === 3 && (
            <>
              <button
                type="button"
                onClick={alBorrar}
                className="presionable flex min-h-12 min-w-0 flex-[1.5] items-center justify-center rounded-lg bg-stone-200 text-xl font-bold sm:rounded-xl"
                aria-label="Borrar"
              >
                <IconoBorrar />
              </button>
              <button
                type="button"
                onClick={alLimpiar}
                className="presionable flex min-h-12 min-w-0 flex-[1.5] items-center justify-center rounded-lg bg-stone-200 text-xs font-bold sm:rounded-xl sm:text-base"
              >
                Limpiar
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

/** Campo de monto en quetzales que se llena con el TecladoNumerico. Guarda el texto ("50.5"). */
export function agregarAMonto(actual: string, t: string): string {
  if (t === ".") return actual.includes(".") ? actual : (actual || "0") + ".";
  const [, decimales] = actual.split(".");
  if (decimales !== undefined && decimales.length >= 2) return actual;
  if (actual === "0") return t;
  if (actual.replace(".", "").length >= 8) return actual;
  return actual + t;
}
