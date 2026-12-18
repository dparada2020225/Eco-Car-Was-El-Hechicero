import { useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { eventosAcceso } from "./api";
import { useAcceso } from "./sesion";
import { puede, type Permiso } from "../shared/permisos";
import { Cargando } from "./componentes/ui";
import { Marco } from "./componentes/Marco";
import { Autorizar } from "./pantallas/Autorizar";
import { Entrar } from "./pantallas/Entrar";
import { TableroDelDia } from "./pantallas/Tablero";
import { NuevoLavado } from "./pantallas/NuevoLavado";
import { Historial } from "./pantallas/Historial";
import { CierreDelDia } from "./pantallas/Cierre";
import { Ajustes } from "./pantallas/Ajustes";

/** Decide a dónde mandar según la tablet y el turno. */
function Protegida({ children, permiso }: { children: ReactNode; permiso?: Permiso }) {
  const { data, isLoading, error } = useAcceso();
  const ubicacion = useLocation();
  if (isLoading) return <Cargando />;
  if (error || !data) return <Cargando texto="Sin conexión. Reintentando…" />;
  if (!data.dispositivo) return <Navigate to="/autorizar" replace />;
  if (!data.usuario) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />;
  if (permiso && !puede(data.usuario.rol, permiso)) return <Navigate to="/" replace />;
  return <Marco>{children}</Marco>;
}

export function App() {
  const cliente = useQueryClient();
  // Si la API dice que se perdió el turno o la tablet, se vuelve a preguntar el estado
  useEffect(() => {
    const alPerder = () => cliente.invalidateQueries({ queryKey: ["acceso"] });
    eventosAcceso.addEventListener("acceso-perdido", alPerder);
    return () => eventosAcceso.removeEventListener("acceso-perdido", alPerder);
  }, [cliente]);

  return (
    <Routes>
      <Route path="/autorizar" element={<Autorizar />} />
      <Route path="/entrar" element={<Entrar />} />
      <Route path="/" element={<Protegida permiso="ver_tablero"><TableroDelDia /></Protegida>} />
      <Route path="/nuevo" element={<Protegida permiso="registrar_lavado"><NuevoLavado /></Protegida>} />
      <Route path="/historial" element={<Protegida permiso="ver_historial"><Historial /></Protegida>} />
      <Route path="/cierre" element={<Protegida permiso="hacer_cierre"><CierreDelDia /></Protegida>} />
      <Route path="/ajustes" element={<Protegida permiso="editar_catalogo"><Ajustes /></Protegida>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
