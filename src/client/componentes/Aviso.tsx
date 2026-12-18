import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

interface Aviso {
  id: number;
  texto: string;
  tipo: "ok" | "error";
  accion?: { texto: string; hacer: () => void };
}

const Contexto = createContext<(a: Omit<Aviso, "id">) => void>(() => {});

export const useAviso = () => useContext(Contexto);

/** Avisos cortos abajo de la pantalla (con botón opcional, como "Deshacer"). */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const siguiente = useRef(1);

  const mostrar = useCallback((a: Omit<Aviso, "id">) => {
    const id = siguiente.current++;
    // Solo uno a la vez: el nuevo reemplaza al anterior
    setAvisos([{ ...a, id }]);
    setTimeout(() => setAvisos((lista) => lista.filter((x) => x.id !== id)), a.accion ? 6000 : 3500);
  }, []);

  return (
    <Contexto.Provider value={mostrar}>
      {children}
      <div className="pointer-events-none fixed bottom-4 left-4 z-50 flex max-w-[45vw] flex-col items-start gap-2">
        {avisos.map((a) => (
          <div
            key={a.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-4 rounded-2xl px-5 py-3 text-lg font-semibold text-white shadow-xl ${
              a.tipo === "error" ? "bg-red-600" : "bg-slate-900"
            }`}
          >
            <span>{a.texto}</span>
            {a.accion && (
              <button
                type="button"
                className="min-h-12 rounded-xl bg-white/20 px-4 font-bold active:bg-white/30"
                onClick={() => {
                  a.accion!.hacer();
                  setAvisos((lista) => lista.filter((x) => x.id !== a.id));
                }}
              >
                {a.accion.texto}
              </button>
            )}
          </div>
        ))}
      </div>
    </Contexto.Provider>
  );
}
