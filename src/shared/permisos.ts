export type Rol = "dueno" | "colaborador";

/**
 * Qué puede hacer cada rol. La API valida cada ruta con esta tabla
 * (la interfaz solo la usa para esconder botones).
 */
export const PERMISOS = {
  // Colaborador y dueño
  ver_tablero: ["dueno", "colaborador"],
  registrar_lavado: ["dueno", "colaborador"],
  cambiar_estado: ["dueno", "colaborador"],
  cobrar: ["dueno", "colaborador"],
  ver_historial: ["dueno", "colaborador"],
  // Solo dueño
  anular_lavado: ["dueno"],
  // Regresar un lavado ya cobrado a "Listo" (deshace el cobro)
  revertir_cobro: ["dueno"],
  editar_catalogo: ["dueno"],
  editar_usuarios: ["dueno"],
  hacer_cierre: ["dueno"],
  ver_reportes: ["dueno"],
  respaldar: ["dueno"],
  autorizar_dispositivo: ["dueno"],
  editar_negocio: ["dueno"],
  // Inventario
  ver_inventario: ["dueno", "colaborador"],
  mover_inventario: ["dueno", "colaborador"],
  editar_inventario: ["dueno"],
  // Clientes
  ver_clientes: ["dueno", "colaborador"],
  editar_clientes: ["dueno", "colaborador"],
  // Cobros avanzados
  registrar_anticipo: ["dueno", "colaborador"],
  dar_descuento: ["dueno"],
  // Paquetes
  vender_paquete: ["dueno", "colaborador"],
  editar_paquetes: ["dueno"],
  anular_paquete: ["dueno"],
  // Gastos
  registrar_gasto: ["dueno", "colaborador"],
  anular_gasto: ["dueno"],
  ver_ganancia: ["dueno"],
  // Citas
  gestionar_citas: ["dueno", "colaborador"],
} as const satisfies Record<string, readonly Rol[]>;

export type Permiso = keyof typeof PERMISOS;

export function puede(rol: Rol | null | undefined, permiso: Permiso): boolean {
  if (!rol) return false;
  return (PERMISOS[permiso] as readonly Rol[]).includes(rol);
}

export const NOMBRE_ROL: Record<Rol, string> = {
  dueno: "Dueño",
  colaborador: "Colaborador",
};
