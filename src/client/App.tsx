import { useMutation, useQueryClient } from "@tanstack/react-query";
import { NavLink, Navigate, Route, Routes } from "react-router";
import { puede } from "../shared/permisos";
import { api } from "./api";
import { useEstado, useUsuario } from "./datos";
import { Ajustes } from "./paginas/Ajustes";
import { Cierre } from "./paginas/Cierre";
import { EntrarDueno, EntrarPin } from "./paginas/Entrar";
import { Historial } from "./paginas/Historial";
import { NuevoLavado } from "./paginas/NuevoLavado";
import { Tablero } from "./paginas/Tablero";

export function App() {
  const { data, isPending, error, refetch } = useEstado();

  if (isPending) return <Cargando />;
  if (error || !data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="text-2xl font-semibold">No se pudo conectar.</p>
        <p className="text-slate-600">{error?.message}</p>
        <button className="btn-primario" onClick={() => refetch()}>
          Intentar de nuevo
        </button>
      </div>
    );
  }
  if (!data.dispositivo) return <EntrarDueno />;
  if (!data.usuario) return <EntrarPin usuarios={data.usuarios} />;
  return <ConSesion />;
}

export function Cargando() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="h-14 w-14 animate-spin rounded-full border-4 border-agua-200 border-t-agua-600" />
    </div>
  );
}

function ConSesion() {
  const usuario = useUsuario();
  const qc = useQueryClient();
  const salir = useMutation({
    mutationFn: () => api("/auth/salir", { cuerpo: {} }),
    onSettled: () => {
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "estado" });
      qc.invalidateQueries({ queryKey: ["estado"] });
    },
  });
  const esDueno = puede(usuario.rol, "cierre:hacer");

  const enlace = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-12 items-center rounded-2xl px-4 text-lg font-semibold transition ${
      isActive ? "bg-white text-agua-900" : "text-white/90 active:bg-white/10"
    }`;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 bg-agua-900 px-4 py-2 text-white">
        <div className="mr-3 flex items-center gap-2 text-xl font-black tracking-tight">
          <img src="/iconos/icono.svg" alt="" className="h-9 w-9" />
          Car Wash
        </div>
        <nav className="flex flex-1 gap-1">
          <NavLink to="/" end className={enlace}>
            Tablero
          </NavLink>
          <NavLink to="/historial" className={enlace}>
            Historial
          </NavLink>
          {esDueno && (
            <>
              <NavLink to="/cierre" className={enlace}>
                Cierre
              </NavLink>
              <NavLink to="/ajustes" className={enlace}>
                Ajustes
              </NavLink>
            </>
          )}
        </nav>
        <div className="text-right leading-tight">
          <div className="text-lg font-bold">{usuario.nombre}</div>
          <div className="text-xs text-white/70">{usuario.rol === "dueno" ? "Dueño" : "Colaborador"}</div>
        </div>
        <button
          className="ml-2 min-h-12 rounded-2xl bg-white/15 px-4 text-lg font-semibold active:bg-white/25"
          onClick={() => salir.mutate()}
          disabled={salir.isPending}
        >
          Cambiar usuario
        </button>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <Routes>
          <Route path="/" element={<Tablero />} />
          <Route path="/nuevo" element={<NuevoLavado />} />
          <Route path="/historial" element={<Historial />} />
          <Route path="/cierre" element={esDueno ? <Cierre /> : <Navigate to="/" replace />} />
          <Route path="/ajustes" element={esDueno ? <Ajustes /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
