import { useState } from "react";
import { infoDemo } from "../demo";

/** Etiqueta flotante de la demo: datos de acceso y botón para empezar de cero. */
export function AvisoDemo() {
  const [abierto, setAbierto] = useState(false);
  const info = infoDemo();
  if (!info) return null;
  return (
    <div className="fixed bottom-3 left-3 z-[60] max-w-sm text-sm">
      {abierto ? (
        <div className="space-y-2 rounded-2xl bg-stone-900/95 p-4 text-white shadow-2xl">
          <div className="text-base font-extrabold">Demo · los datos solo existen en este teléfono</div>
          <div>
            Dueño: <b>{info.correo}</b> / <b>{info.contrasena}</b> · PIN <b>{info.pinDueno}</b>
          </div>
          <div>
            Colaboradores:{" "}
            {info.colaboradores.map((c) => (
              <span key={c.nombre} className="mr-2">
                {c.nombre} <b>{c.pin}</b>
              </span>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={info.reiniciar} className="min-h-12 rounded-xl bg-red-600 px-4 font-bold">
              Reiniciar demo
            </button>
            <button type="button" onClick={() => setAbierto(false)} className="min-h-12 rounded-xl bg-white/20 px-4 font-bold">
              Cerrar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="min-h-12 rounded-full bg-amber-400 px-4 font-extrabold text-amber-950 shadow-lg"
        >
          DEMO · ver accesos
        </button>
      )}
    </div>
  );
}
