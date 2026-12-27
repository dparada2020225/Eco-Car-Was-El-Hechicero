import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { post } from "../api";
import { useAcceso } from "../sesion";
import { puede } from "../../shared/permisos";
import { MODULOS } from "../../shared/modulos";
import { publico } from "../demo";
import { SECCIONES, type Seccion } from "../navegacion";
import { IconoCambiar, IconoCerrar, IconoLuna, IconoMenu, IconoSol, IconoTemaAuto } from "./Iconos";
import { useTema, type Tema } from "../tema";

const enlace = ({ isActive }: { isActive: boolean }) =>
  `presionable flex min-h-12 items-center rounded-2xl px-4 text-lg font-bold whitespace-nowrap ${
    isActive ? "bg-white text-carbon-800" : "text-carbon-50 hover:bg-carbon-700"
  }`;

const enlaceMovil = ({ isActive }: { isActive: boolean }) =>
  `presionable flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-bold ${
    isActive ? "text-primario-700" : "text-stone-600"
  }`;

/** Secciones que este usuario puede ver con los módulos que están prendidos. */
export function useSecciones(): Seccion[] {
  const { data } = useAcceso();
  const usuario = data?.usuario;
  return SECCIONES.filter((s) => {
    if (s.soloSuperadmin) return !!usuario?.superadmin;
    if (s.permiso && !puede(usuario?.rol, s.permiso)) return false;
    if (s.modulo && !(data?.modulos?.[s.modulo] ?? MODULOS[s.modulo].porDefecto)) return false;
    return true;
  });
}

/** Panel con todas las secciones (botón "Más"). */
function MenuMas({ secciones, alCerrar }: { secciones: Seccion[]; alCerrar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alCerrar]);
  return (
    <div className="fondo-modal fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-start md:justify-end md:p-3 md:pt-16" onClick={alCerrar}>
      <div
        role="dialog"
        aria-label="Todas las secciones"
        className="panel-modal w-full rounded-t-3xl bg-superficie p-4 shadow-2xl md:w-96 md:rounded-3xl [padding-bottom:max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xl font-black">Secciones</span>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="presionable flex size-12 items-center justify-center rounded-full text-stone-600 hover:bg-stone-100">
            <IconoCerrar />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {secciones.map(({ ruta, nombre, Icono }) => (
            <NavLink
              key={ruta}
              to={ruta}
              end={ruta === "/"}
              onClick={alCerrar}
              className={({ isActive }) =>
                `presionable flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-center text-sm font-bold ring-2 ${
                  isActive ? "bg-azul-600 text-white ring-azul-700" : "bg-stone-50 text-stone-800 ring-stone-200 hover:ring-primario-300"
                }`
              }
            >
              <Icono />
              {nombre}
            </NavLink>
          ))}
        </div>
      </div>
    </div>
  );
}

const SIGUIENTE: Record<Tema, Tema> = { auto: "claro", claro: "oscuro", oscuro: "auto" };
const NOMBRE_TEMA: Record<Tema, string> = { auto: "automático (como la tablet)", claro: "claro", oscuro: "oscuro" };

/** Botón que va pasando entre automático → claro → oscuro. */
function BotonTema() {
  const [tema, elegir] = useTema();
  const Icono = tema === "claro" ? IconoSol : tema === "oscuro" ? IconoLuna : IconoTemaAuto;
  return (
    <button
      type="button"
      onClick={() => elegir(SIGUIENTE[tema])}
      aria-label={`Modo ${NOMBRE_TEMA[tema]}. Tocar para cambiar a ${NOMBRE_TEMA[SIGUIENTE[tema]]}`}
      title={`Modo ${NOMBRE_TEMA[tema]}`}
      className="presionable flex size-12 shrink-0 items-center justify-center rounded-2xl bg-carbon-950/40 hover:bg-carbon-950/60"
    >
      <Icono tam={22} />
    </button>
  );
}

/**
 * Marco de todas las pantallas con sesión.
 * - Tablet y PC: barra superior; si hay muchas secciones, las demás van en "Más".
 * - Teléfono: navegación abajo (a la mano del pulgar), con "Más" cuando no caben.
 */
export function Marco({ children }: { children: ReactNode }) {
  const { data } = useAcceso();
  const usuario = data?.usuario;
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const secciones = useSecciones();
  const [menu, setMenu] = useState(false);

  // Barra de arriba: en tablet vertical caben 3 + "Más"; en pantallas anchas, 4 (o 5 si no hay más).
  // En el teléfono, abajo: 3 + "Más".
  const barra = secciones.length <= 5 ? secciones : secciones.slice(0, 4);
  const masEnTablet = secciones.length > 3;
  const abajo = secciones.length <= 4 ? secciones : secciones.slice(0, 3);
  const enMas = (lista: Seccion[]) => secciones.some((s) => !lista.includes(s) && (s.ruta === "/" ? ubicacion.pathname === "/" : ubicacion.pathname.startsWith(s.ruta)));

  async function salir() {
    await post("/acceso/salir").catch(() => {});
    cliente.clear();
    navegar("/entrar", { replace: true });
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 bg-carbon-800 px-3 py-2 text-white shadow-md sm:gap-3 sm:px-4 [padding-top:max(0.5rem,env(safe-area-inset-top))]">
        <img src={publico("logo.svg")} alt="" className="size-10 shrink-0 rounded-xl bg-white p-0.5 sm:size-11 sm:p-1" />
        <div className="mr-1 min-w-0 leading-tight sm:mr-2">
          <div className="truncate text-base font-black sm:text-lg">El Hechicero</div>
          <div className="truncate text-xs font-semibold text-carbon-200">Eco Car Wash</div>
        </div>
        <nav className="hidden flex-1 gap-1 md:flex">
          {barra.map((s, i) => (
            <NavLink
              key={s.ruta}
              to={s.ruta}
              end={s.ruta === "/"}
              className={(e) => `${enlace(e)} ${i >= 3 && masEnTablet ? "max-lg:hidden" : ""}`}
            >
              {s.nombre}
            </NavLink>
          ))}
          {masEnTablet && (
            <button
              type="button"
              onClick={() => setMenu(true)}
              className={`presionable flex min-h-12 items-center gap-2 rounded-2xl px-4 text-lg font-bold ${
                barra.length === secciones.length ? "lg:hidden" : ""
              } ${
                enMas(barra) ? "bg-white text-carbon-800" : "text-carbon-50 hover:bg-carbon-700"
              }`}
            >
              <IconoMenu tam={20} />
              Más
            </button>
          )}
        </nav>
        {usuario && (
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <div className="min-w-0 text-right leading-tight">
              <div className="max-w-32 truncate text-sm font-bold sm:max-w-48 sm:text-base">{usuario.nombre}</div>
              <div className="text-xs text-carbon-200">{usuario.rol === "dueno" ? "Dueño" : "Colaborador"}</div>
            </div>
            <BotonTema />
            <button
              type="button"
              onClick={salir}
              aria-label="Cambiar usuario"
              className="presionable flex min-h-12 items-center gap-2 rounded-2xl bg-carbon-950/40 px-3 text-lg font-bold hover:bg-carbon-950/60 lg:px-4"
            >
              <IconoCambiar />
              <span className="hidden lg:inline">Cambiar usuario</span>
            </button>
          </div>
        )}
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      {/* Al registrar un lavado, abajo va la barra del total: el menú se esconde (se sale con Cancelar) */}
      <nav
        className={`border-t border-stone-200 bg-superficie md:hidden [padding-bottom:env(safe-area-inset-bottom)] ${
          ubicacion.pathname.startsWith("/nuevo") ? "hidden" : "flex"
        }`}
      >
        {abajo.map(({ ruta, nombre, Icono }) => (
          <NavLink key={ruta} to={ruta} end={ruta === "/"} className={enlaceMovil}>
            <Icono />
            {nombre}
          </NavLink>
        ))}
        {abajo.length < secciones.length && (
          <button type="button" onClick={() => setMenu(true)} className={enlaceMovil({ isActive: enMas(abajo) })}>
            <IconoMenu />
            Más
          </button>
        )}
      </nav>
      {menu && <MenuMas secciones={secciones} alCerrar={() => setMenu(false)} />}
    </div>
  );
}
