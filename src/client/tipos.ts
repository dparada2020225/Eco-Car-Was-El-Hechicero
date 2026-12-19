import type { EstadoLavado } from "../shared/estados";
import type { Rol } from "../shared/permisos";
import type { MetodoPago, ResumenCierre, TotalLavador } from "../shared/cierre";
import type { Modulo } from "../shared/modulos";

export interface UsuarioSesion {
  id: number;
  nombre: string;
  rol: Rol;
  correo: string | null;
  superadmin: boolean;
}

export interface EstadoAcceso {
  dispositivo: boolean;
  usuario: UsuarioSesion | null;
  turnoHasta?: number;
  modulos?: Record<Modulo, boolean>;
}

export interface UsuarioEntrada {
  id: number;
  nombre: string;
  rol: Rol;
  bloqueadoHasta: number | null;
}

export interface TipoVehiculo {
  id: number;
  nombre: string;
  orden: number;
  activo: boolean;
}

export interface Servicio {
  id: number;
  nombre: string;
  tipo: "principal" | "extra";
  orden: number;
  activo: boolean;
}

export interface Precio {
  servicioId: number;
  tipoVehiculoId: number;
  precioCentavos: number;
  esEjemplo: boolean;
}

export interface Catalogo {
  tiposVehiculo: TipoVehiculo[];
  servicios: Servicio[];
  precios: Precio[];
}

export interface ItemLavado {
  id: number;
  servicioId: number | null;
  nombre: string;
  tipo: "principal" | "extra";
  precioCentavos: number;
}

export interface Lavado {
  id: number;
  placa: string;
  tipoVehiculoId: number;
  tipoVehiculoNombre: string;
  lavadorId: number | null;
  lavadorNombre: string | null;
  registradoPor: number;
  registradoPorNombre: string | null;
  estado: EstadoLavado;
  totalCentavos: number;
  notas: string | null;
  /** Día prometido al cliente ("YYYY-MM-DD"); null = el mismo día */
  entregaPrometida: string | null;
  descuentoCentavos: number;
  descuentoTipo: "descuento" | "cortesia" | "fidelidad" | "paquete" | null;
  descuentoMotivo: string | null;
  anticipoCentavos: number;
  anticipoMetodo: MetodoPago | null;
  anticipoDia: string | null;
  clienteId: number | null;
  clienteNombre: string | null;
  clienteTelefono: string | null;
  citaId: number | null;
  dia: string;
  creadoEn: string;
  lavandoEn: string | null;
  listoEn: string | null;
  entregadoEn: string | null;
  entregadoPorNombre: string | null;
  diaCobro: string | null;
  metodoPago: MetodoPago | null;
  montoRecibidoCentavos: number | null;
  vueltoCentavos: number | null;
  anulado: boolean;
  anuladoMotivo: string | null;
  anuladoPorNombre: string | null;
  anuladoEn: string | null;
  items: ItemLavado[];
}

export interface Tablero {
  dia: string;
  lavados: Lavado[];
  /** El dinero viene en null para el colaborador (solo el dueño lo ve) */
  totales: { cobradoCentavos: number | null; porCobrarCentavos: number | null; totalCentavos: number | null; numLavados: number };
}

export interface Sugerencia {
  placa: string;
  visitas: number;
  dia: string;
  tipoVehiculoId: number;
  tipoVehiculoNombre: string;
  servicioIds: number[];
  nombres: string[];
  totalCentavos: number;
  lavadorId: number | null;
}

export interface CierreGuardado {
  id: number;
  dia: string;
  efectivoContadoCentavos: number;
  diferenciaCentavos: number;
  notas: string | null;
  cerradoPorNombre: string | null;
  creadoEn: string;
}

export interface VistaCierre {
  dia: string;
  resumen: ResumenCierre;
  cierre: CierreGuardado | null;
  pendientes: { id: number; placa: string; estado: EstadoLavado; totalCentavos: number }[];
}

export interface Reporte {
  desde: string;
  hasta: string;
  porDia: {
    dia: string;
    numLavados: number;
    totalCentavos: number;
    efectivoCentavos: number;
    tarjetaCentavos: number;
    transferenciaCentavos: number;
    cerrado: boolean;
    diferenciaCentavos: number | null;
  }[];
  porServicio: { nombre: string; cantidad: number; totalCentavos: number }[];
}

export interface UsuarioAdmin {
  id: number;
  nombre: string;
  rol: Rol;
  correo: string | null;
  activo: boolean;
  tieneContrasena: boolean;
  bloqueadoHasta: number | null;
  /** Solo esa misma persona puede editar la cuenta */
  protegido: boolean;
}

export interface EstadoRespaldo {
  configurado: boolean;
  ultimo: {
    fecha: number;
    origen: string | null;
    ok: boolean;
    mensaje: string;
    lavados: number | null;
    ultimoOkFecha: number | null;
    pendientes: number;
  } | null;
}

export type { TotalLavador };

export interface Fidelidad {
  cada: number;
  pagados: number;
  premios: number;
  lleva: number;
  elegible: boolean;
}

export interface OpcionesCobro {
  totalCentavos: number;
  anticipoCentavos: number;
  principal: { nombre: string; precioCentavos: number } | null;
  puedeDescontar: boolean;
  fidelidad: Fidelidad | null;
  paquetes: { id: number; nombre: string; usosRestantes: number; venceDia: string }[];
}

export interface ItemInventario {
  id: number;
  tipo: "producto" | "herramienta";
  nombre: string;
  categoria: string | null;
  unidad: string;
  cantidadMilesimas: number;
  minimoMilesimas: number | null;
  costoCentavos: number | null;
  estado: "bueno" | "reparacion" | "danada" | "baja" | null;
  ubicacion: string | null;
  fechaCompra: string | null;
  notas: string | null;
  activo: boolean;
  bajo: boolean;
}

export interface MovimientoInventario {
  id: number;
  tipo: "entrada" | "salida" | "ajuste";
  cambioMilesimas: number;
  quedanMilesimas: number;
  costoCentavos: number | null;
  nota: string | null;
  usuarioNombre: string | null;
  creadoEn: string;
}

export interface Cliente {
  id: number;
  nombre: string;
  telefono: string | null;
  notas: string | null;
  activo: boolean;
  placas: string[];
  visitas?: number;
  ultimaVisita?: string | null;
}

export interface PaqueteVendido {
  id: number;
  paqueteId: number;
  clienteId: number;
  clienteNombre?: string;
  nombre: string;
  usosTotal: number;
  usosRestantes: number;
  precioCentavos: number;
  metodoPago: MetodoPago;
  dia: string;
  venceDia: string;
  anulado: boolean;
}

export interface Paquete {
  id: number;
  nombre: string;
  servicioId: number;
  servicioNombre: string;
  tipoVehiculoId: number | null;
  usos: number;
  precioCentavos: number;
  vigenciaDias: number;
  activo: boolean;
}

export interface Gasto {
  id: number;
  dia: string;
  categoria: string;
  descripcion: string;
  montoCentavos: number;
  metodoPago: MetodoPago;
  anulado: boolean;
  anuladoMotivo: string | null;
  usuarioNombre: string | null;
  creadoEn: string;
}

export interface Cita {
  id: number;
  dia: string;
  hora: string;
  nombre: string;
  telefono: string | null;
  placa: string | null;
  clienteId: number | null;
  servicio: string | null;
  notas: string | null;
  estado: "pendiente" | "llego" | "cancelada" | "no_vino";
  lavadoId: number | null;
  creadoPorNombre: string | null;
}
