import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { post } from "../api";
import { useAcceso } from "../sesion";
import { puede } from "../../shared/permisos";
import { publico } from "../demo";
import { IconoAjustes, IconoCambiar, IconoCierre, IconoHistorial, IconoTablero } from "./Iconos";

const enlace = ({ isActive }: { isActive: boolean }) =>
  `presionable flex min-h-12 items-center rounded-2xl px-4 text-lg font-bold whitespace-nowrap ${
    isActive ? "bg-white text-secundario-800" : "text-secundario-50 hover:bg-secundario-700"
  }`;

const enlaceMovil = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-bold ${
    isActive ? "text-primario-700" : "text-stone-600"
  }`;

/**
 * Marco de todas las pantallas con sesión.
 * - Tablet y PC: barra superior con la navegación.
 * - Teléfono: barra superior compacta y navegación abajo (a la mano del pulgar).
 */
export function Marco({ children }: { children: ReactNode }) {
  const { data } = useAcceso();
  const usuario = data?.usuario;
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const verCierre = puede(usuario?.rol, "hacer_cierre");
  const verAjustes = puede(usuario?.rol, "editar_catalogo");

  async function salir() {
    await post("/acceso/salir").catch(() => {});
    cliente.clear();
    navegar("/entrar", { replace: true });
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 bg-secundario-800 px-3 py-2 text-white shadow-md sm:gap-3 sm:px-4 [padding-top:max(0.5rem,env(safe-area-inset-top))]">
        <img src={publico("logo.svg")} alt="" className="size-10 shrink-0 rounded-xl bg-white p-0.5 sm:size-11 sm:p-1" />
        <div className="mr-1 min-w-0 leading-tight sm:mr-2">
          <div className="truncate text-base font-black sm:text-lg">El Hechicero</div>
          <div className="truncate text-xs font-semibold text-secundario-200">Eco Car Wash</div>
        </div>
        <nav className="hidden flex-1 gap-1 md:flex">
          <NavLink to="/" end className={enlace}>
            Tablero
          </NavLink>
          <NavLink to="/historial" className={enlace}>
            Historial
          </NavLink>
          {verCierre && (
            <NavLink to="/cierre" className={enlace}>
              Cierre
            </NavLink>
          )}
          {verAjustes && (
            <NavLink to="/ajustes" className={enlace}>
              Ajustes
            </NavLink>
          )}
        </nav>
        {usuario && (
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <div className="min-w-0 text-right leading-tight">
              <div className="max-w-32 truncate text-sm font-bold sm:max-w-48 sm:text-base">{usuario.nombre}</div>
              <div className="text-xs text-secundario-200">{usuario.rol === "dueno" ? "Dueño" : "Colaborador"}</div>
            </div>
            <button
              type="button"
              onClick={salir}
              aria-label="Cambiar usuario"
              className="presionable flex min-h-12 items-center gap-2 rounded-2xl bg-secundario-950/40 px-3 text-lg font-bold hover:bg-secundario-950/60 lg:px-4"
            >
              <IconoCambiar />
              <span className="hidden lg:inline">Cambiar usuario</span>
            </button>
          </div>
        )}
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      <nav className="flex border-t border-stone-200 bg-white md:hidden [padding-bottom:env(safe-area-inset-bottom)]">
        <NavLink to="/" end className={enlaceMovil}>
          <IconoTablero />
          Tablero
        </NavLink>
        <NavLink to="/historial" className={enlaceMovil}>
          <IconoHistorial />
          Historial
        </NavLink>
        {verCierre && (
          <NavLink to="/cierre" className={enlaceMovil}>
            <IconoCierre />
            Cierre
          </NavLink>
        )}
        {verAjustes && (
          <NavLink to="/ajustes" className={enlaceMovil}>
            <IconoAjustes />
            Ajustes
          </NavLink>
        )}
      </nav>
    </div>
  );
}
