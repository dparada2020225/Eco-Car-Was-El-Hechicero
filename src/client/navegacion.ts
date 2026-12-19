import type { ComponentType } from "react";
import type { Permiso } from "../shared/permisos";
import type { Modulo } from "../shared/modulos";
import {
  IconoAjustes, IconoCalendario, IconoCierre, IconoClientes, IconoEscudo, IconoEstadisticas, IconoGastos,
  IconoHistorial, IconoInventario, IconoTablero,
} from "./componentes/Iconos";

export interface Seccion {
  ruta: string;
  nombre: string;
  Icono: ComponentType<{ tam?: number }>;
  permiso?: Permiso;
  modulo?: Modulo;
  soloSuperadmin?: boolean;
}

/** Todas las pantallas, en el orden en que aparecen en el menú. */
export const SECCIONES: Seccion[] = [
  { ruta: "/", nombre: "Tablero", Icono: IconoTablero, permiso: "ver_tablero" },
  { ruta: "/historial", nombre: "Historial", Icono: IconoHistorial, permiso: "ver_historial", modulo: "historial" },
  { ruta: "/citas", nombre: "Citas", Icono: IconoCalendario, permiso: "gestionar_citas", modulo: "citas" },
  { ruta: "/cierre", nombre: "Cierre", Icono: IconoCierre, permiso: "hacer_cierre", modulo: "cierre" },
  { ruta: "/clientes", nombre: "Clientes", Icono: IconoClientes, permiso: "ver_clientes", modulo: "clientes" },
  { ruta: "/inventario", nombre: "Inventario", Icono: IconoInventario, permiso: "ver_inventario", modulo: "inventario" },
  { ruta: "/gastos", nombre: "Gastos", Icono: IconoGastos, permiso: "registrar_gasto", modulo: "gastos" },
  { ruta: "/estadisticas", nombre: "Estadísticas", Icono: IconoEstadisticas, permiso: "ver_reportes", modulo: "estadisticas" },
  { ruta: "/ajustes", nombre: "Ajustes", Icono: IconoAjustes, permiso: "editar_catalogo" },
  { ruta: "/superadmin", nombre: "Súper admin", Icono: IconoEscudo, soloSuperadmin: true },
];
