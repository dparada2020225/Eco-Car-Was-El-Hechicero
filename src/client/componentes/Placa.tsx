import { partesPlaca } from "../../shared/placa";

/**
 * La placa del carro, dibujada como placa guatemalteca: así se reconoce de un vistazo en toda la app.
 * Las medidas van en `em`: el tamaño se cambia con la clase de letra (text-xl, text-6xl…).
 * Las placas que no son de Guatemala salen sin el país. Siempre es blanca, también en modo oscuro.
 */
export function Placa({ placa, className = "", ejemplo = false }: { placa: string; className?: string; ejemplo?: boolean }) {
  const { prefijo, numero } = partesPlaca(placa);
  return (
    <span
      className={`inline-flex max-w-full flex-col items-center rounded-[0.24em] border-[max(2px,0.07em)] bg-white px-[0.36em] pt-[0.1em] pb-[0.08em] font-placa leading-none font-bold text-carbon-950 ${
        ejemplo ? "border-stone-400" : "border-carbon-950"
      } ${className}`}
    >
      {prefijo && (
        <span aria-hidden className="mb-[0.3em] text-[0.3em] tracking-[0.14em] text-azul-600">
          GUATEMALA
        </span>
      )}
      <span className={`flex max-w-full items-center gap-[0.2em] ${ejemplo ? "opacity-40" : ""}`}>
        {prefijo && <span className="text-[0.7em] text-azul-600">{prefijo}</span>}
        <span className="min-h-[1em] truncate tracking-[0.03em]">{numero}</span>
      </span>
    </span>
  );
}
