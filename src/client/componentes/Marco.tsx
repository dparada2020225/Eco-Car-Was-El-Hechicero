import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { post } from "../api";
import { useAcceso } from "../sesion";
import { puede } from "../../shared/permisos";
import { publico } from "../demo";

const enlace = ({ isActive }: { isActive: boolean }) =>
  `presionable flex min-h-12 items-center rounded-2xl px-4 text-lg font-bold ${
    isActive ? "bg-white text-secundario-800" : "text-secundario-50 hover:bg-secundario-700"
  }`;

/** Barra superior con la marca, navegación y quién está en turno. */
export function Marco({ children }: { children: ReactNode }) {
  const { data } = useAcceso();
  const usuario = data?.usuario;
  const cliente = useQueryClient();
  const navegar = useNavigate();

  async function salir() {
    await post("/acceso/salir").catch(() => {});
    cliente.clear();
    navegar("/entrar", { replace: true });
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 bg-secundario-800 px-4 py-2 text-white shadow-md">
        <img src={publico("logo.svg")} alt="" className="size-11 rounded-xl bg-white p-1" />
        <div className="mr-2 leading-tight">
          <div className="text-lg font-black">El Hechicero</div>
          <div className="text-xs font-semibold text-secundario-200">Eco Car Wash</div>
        </div>
        <nav className="flex flex-1 flex-wrap gap-1">
          <NavLink to="/" end className={enlace}>
            Tablero
          </NavLink>
          <NavLink to="/historial" className={enlace}>
            Historial
          </NavLink>
          {puede(usuario?.rol, "hacer_cierre") && (
            <NavLink to="/cierre" className={enlace}>
              Cierre
            </NavLink>
          )}
          {puede(usuario?.rol, "editar_catalogo") && (
            <NavLink to="/ajustes" className={enlace}>
              Ajustes
            </NavLink>
          )}
        </nav>
        {usuario && (
          <div className="flex items-center gap-3">
            <div className="text-right leading-tight">
              <div className="font-bold">{usuario.nombre}</div>
              <div className="text-xs text-secundario-200">{usuario.rol === "dueno" ? "Dueño" : "Colaborador"}</div>
            </div>
            <button
              type="button"
              onClick={salir}
              className="presionable min-h-12 rounded-2xl bg-secundario-950/40 px-4 text-lg font-bold hover:bg-secundario-950/60"
            >
              Cambiar usuario
            </button>
          </div>
        )}
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
