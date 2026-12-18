export const ROLES = ["colaborador", "dueno"] as const;
export type Rol = (typeof ROLES)[number];

export const ESTADOS = ["en_espera", "lavando", "listo", "entregado"] as const;
export type Estado = (typeof ESTADOS)[number];

export const NOMBRE_ESTADO: Record<Estado, string> = {
  en_espera: "En espera",
  lavando: "Lavando",
  listo: "Listo",
  entregado: "Entregado",
};

export const METODOS_PAGO = ["efectivo", "tarjeta", "transferencia"] as const;
export type MetodoPago = (typeof METODOS_PAGO)[number];

export const NOMBRE_METODO: Record<MetodoPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

export const CATEGORIAS_SERVICIO = ["principal", "extra"] as const;
export type CategoriaServicio = (typeof CATEGORIAS_SERVICIO)[number];

/** Siguiente estado al tocar la tarjeta (null si ya está entregado). */
export function siguienteEstado(estado: Estado): Estado | null {
  const i = ESTADOS.indexOf(estado);
  return i >= 0 && i < ESTADOS.length - 1 ? ESTADOS[i + 1] : null;
}

export function estadoAnterior(estado: Estado): Estado | null {
  const i = ESTADOS.indexOf(estado);
  return i > 0 ? ESTADOS[i - 1] : null;
}

// ---- Formas de datos que viajan entre la API y la interfaz ----

export interface UsuarioSesion {
  id: number;
  nombre: string;
  rol: Rol;
}

export interface ItemLavado {
  id: number;
  servicioId: number | null;
  nombre: string;
  precioCentavos: number;
  esExtra: boolean;
}

export interface Lavado {
  id: number;
  placa: string;
  tipoVehiculoId: number;
  tipoVehiculo: string;
  lavadorId: number;
  lavador: string;
  estado: Estado;
  totalCentavos: number;
  metodoPago: MetodoPago | null;
  pagadoConCentavos: number | null;
  vueltoCentavos: number | null;
  diaNegocio: string;
  creadoEn: string;
  entregadoEn: string | null;
  notas: string | null;
  anulado: boolean;
  anuladoMotivo: string | null;
  anuladoPor: string | null;
  anuladoEn: string | null;
  items: ItemLavado[];
}

export interface Catalogo {
  tipos: { id: number; nombre: string; orden: number; activo: boolean }[];
  servicios: {
    id: number;
    nombre: string;
    categoria: CategoriaServicio;
    orden: number;
    activo: boolean;
  }[];
  /** precios[servicioId][tipoVehiculoId] = centavos */
  precios: Record<number, Record<number, number>>;
}

export const NOMBRE_CATEGORIA: Record<CategoriaServicio, string> = {
  principal: "Principal",
  extra: "Extra",
};
