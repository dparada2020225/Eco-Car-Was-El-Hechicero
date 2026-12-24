import { useState } from "react";
import { diaCorto, sumarDias } from "../../shared/fechas";
import { Opcion } from "./ui";

/**
 * "¿Para cuándo?": hoy (null), mañana, pasado mañana u otra fecha.
 * Para lavados del día no hace falta tocarlo; sirve para detallados que tardan varios días.
 */
export function SelectorEntrega({ valor, hoy, alCambiar }: { valor: string | null; hoy: string; alCambiar: (dia: string | null) => void }) {
  const manana = sumarDias(hoy, 1);
  const pasado = sumarDias(hoy, 2);
  const esOtra = valor !== null && valor !== manana && valor !== pasado;
  const [abrirOtra, setAbrirOtra] = useState(esOtra);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Opcion activa={valor === null && !abrirOtra} onClick={() => (setAbrirOtra(false), alCambiar(null))}>
          Hoy
        </Opcion>
        <Opcion activa={valor === manana && !abrirOtra} onClick={() => (setAbrirOtra(false), alCambiar(manana))}>
          Mañana
          <span className="text-sm font-semibold opacity-80">{diaCorto(manana)}</span>
        </Opcion>
        <Opcion activa={valor === pasado && !abrirOtra} onClick={() => (setAbrirOtra(false), alCambiar(pasado))}>
          Pasado mañana
          <span className="text-sm font-semibold opacity-80">{diaCorto(pasado)}</span>
        </Opcion>
        <Opcion activa={abrirOtra} onClick={() => setAbrirOtra(true)}>
          Otra fecha
          {esOtra && <span className="text-sm font-semibold opacity-80">{diaCorto(valor!)}</span>}
        </Opcion>
      </div>
      {abrirOtra && (
        <input
          type="date"
          aria-label="Fecha de entrega"
          className="min-h-14 w-full rounded-2xl border-2 border-stone-300 bg-superficie px-4 text-xl font-bold focus:border-primario-500 sm:w-auto"
          min={sumarDias(hoy, 1)}
          max={sumarDias(hoy, 60)}
          value={valor ?? ""}
          onChange={(e) => alCambiar(e.target.value || null)}
        />
      )}
    </div>
  );
}
