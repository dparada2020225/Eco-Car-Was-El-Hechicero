import { useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { eventosAcceso, post, salida, ultimaActividad } from "./api";
import { INACTIVIDAD_MS } from "../shared/inactividad";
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
import { SuperAdmin } from "./pantallas/SuperAdmin";
import { Inventario } from "./pantallas/Inventario";
import { Clientes } from "./pantallas/Clientes";
import { Citas } from "./pantallas/Citas";
import { Estadisticas } from "./pantallas/Estadisticas";
import { MODULOS, type Modulo } from "../shared/modulos";

/** Decide a dónde mandar según la tablet y el turno. */
function Protegida({
  children,
  permiso,
  modulo,
  superadmin,
}: {
  children: ReactNode;
  permiso?: Permiso;
  modulo?: Modulo;
  superadmin?: boolean;
}) {
  const { data, isLoading, error } = useAcceso();
  const ubicacion = useLocation();
  if (isLoading) return <Cargando />;
  if (error || !data) return <Cargando texto="Sin conexión. Reintentando…" />;
  if (!data.dispositivo) return <Navigate to="/autorizar" replace />;
  if (!data.usuario) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />;
  if (permiso && !puede(data.usuario.rol, permiso)) return <Navigate to="/" replace />;
  if (modulo && !(data.modulos?.[modulo] ?? MODULOS[modulo].porDefecto)) return <Navigate to="/" replace />;
  if (superadmin && !data.usuario.superadmin) return <Navigate to="/" replace />;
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

  // Si nadie toca la tablet un rato, se cierra la sesión de quien estaba (dueño 5 min, lavador 15 min)
  const acceso = useAcceso();
  const rol = acceso.data?.usuario?.rol;
  useEffect(() => {
    if (!rol) return;
    const id = setInterval(async () => {
      if (Date.now() - ultimaActividad < INACTIVIDAD_MS[rol]) return;
      clearInterval(id);
      salida.motivo = "inactividad";
      await post("/acceso/salir").catch(() => {});
      cliente.removeQueries({ predicate: (q) => q.queryKey[0] !== "acceso" && q.queryKey[0] !== "usuarios-entrada" });
      cliente.invalidateQueries({ queryKey: ["acceso"] });
    }, 10_000);
    return () => clearInterval(id);
  }, [rol, cliente]);

  return (
    <Routes>
      <Route path="/autorizar" element={<Autorizar />} />
      <Route path="/entrar" element={<Entrar />} />
      <Route path="/" element={<Protegida permiso="ver_tablero"><TableroDelDia /></Protegida>} />
      <Route path="/nuevo" element={<Protegida permiso="registrar_lavado"><NuevoLavado /></Protegida>} />
      <Route path="/historial" element={<Protegida permiso="ver_historial" modulo="historial"><Historial /></Protegida>} />
      <Route path="/cierre" element={<Protegida permiso="hacer_cierre" modulo="cierre"><CierreDelDia /></Protegida>} />
      <Route path="/ajustes" element={<Protegida permiso="editar_catalogo"><Ajustes /></Protegida>} />
      <Route path="/superadmin" element={<Protegida superadmin><SuperAdmin /></Protegida>} />
      <Route path="/inventario" element={<Protegida permiso="ver_inventario" modulo="inventario"><Inventario /></Protegida>} />
      <Route path="/clientes" element={<Protegida permiso="ver_clientes" modulo="clientes"><Clientes /></Protegida>} />
      <Route path="/citas" element={<Protegida permiso="gestionar_citas" modulo="citas"><Citas /></Protegida>} />
      <Route path="/estadisticas" element={<Protegida permiso="ver_reportes" modulo="estadisticas"><Estadisticas /></Protegida>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
