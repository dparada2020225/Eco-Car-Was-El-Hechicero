import { sumarCentavos } from "./dinero";

export type MetodoPago = "efectivo" | "tarjeta" | "transferencia";
const METODOS: MetodoPago[] = ["efectivo", "tarjeta", "transferencia"];

export interface LavadoParaCierre {
  totalCentavos: number;
  /** Descuento, cortesía, premio de fidelidad o uso de paquete */
  descuentoCentavos?: number;
  /** Lo que se pagó por adelantado (cuenta en el cierre del día del anticipo, no aquí) */
  anticipoCentavos?: number;
  /** Método del resto; null si no quedó nada por pagar (cortesía, paquete, todo con anticipo) */
  metodoPago: MetodoPago | null;
  lavadorId: number | null;
  lavadorNombre: string | null;
  anulado: boolean;
  estado: string;
}

/** Dinero que entró o salió ese día fuera de los cobros de lavados. */
export interface MovimientosDelDia {
  anticipos?: { centavos: number; metodo: MetodoPago }[];
  paquetes?: { centavos: number; metodo: MetodoPago }[];
  gastos?: { centavos: number; metodo: MetodoPago }[];
}

export interface TotalLavador {
  lavadorId: number | null;
  nombre: string;
  numLavados: number;
  totalCentavos: number;
}

export interface ResumenCierre {
  numLavados: number;
  /** Todo el dinero que entró ese día (cobros + anticipos + paquetes vendidos), antes de gastos */
  totalCentavos: number;
  /** Lo que entró por cada método */
  porMetodo: Record<MetodoPago, number>;
  porLavador: TotalLavador[];
  /** Valor de lo entregado ese día (total - descuentos) */
  ventasCentavos: number;
  descuentosCentavos: number;
  anticiposCentavos: number;
  paquetesCentavos: number;
  gastosCentavos: number;
  gastosPorMetodo: Record<MetodoPago, number>;
  /** Entró - gastos del día */
  gananciaCentavos: number;
  /** Efectivo que debería haber en caja: efectivo que entró - gastos pagados en efectivo */
  efectivoEsperadoCentavos: number;
  efectivoContadoCentavos: number | null;
  /** contado - esperado. Negativo = falta dinero; positivo = sobra. */
  diferenciaCentavos: number | null;
  numAnulados: number;
}

const vacio = (): Record<MetodoPago, number> => ({ efectivo: 0, tarjeta: 0, transferencia: 0 });

/**
 * Cierre de un día: los lavados ENTREGADOS ese día (solo cuenta lo que faltaba por pagar),
 * más los anticipos y paquetes que se cobraron ese día, menos los gastos.
 * Los anulados no suman (se cuentan aparte).
 */
export function calcularCierre(
  lavados: LavadoParaCierre[],
  efectivoContadoCentavos: number | null = null,
  movimientos: MovimientosDelDia = {},
): ResumenCierre {
  const validos = lavados.filter((l) => !l.anulado && l.estado === "entregado");
  const porMetodo = vacio();
  const lavadores = new Map<string, TotalLavador>();

  for (const l of validos) {
    const descuento = l.descuentoCentavos ?? 0;
    const resto = l.totalCentavos - descuento - (l.anticipoCentavos ?? 0);
    if (resto > 0 && l.metodoPago) porMetodo[l.metodoPago] += resto;
    const clave = String(l.lavadorId ?? "sin");
    const actual = lavadores.get(clave) ?? {
      lavadorId: l.lavadorId,
      nombre: l.lavadorNombre ?? "Sin lavador",
      numLavados: 0,
      totalCentavos: 0,
    };
    actual.numLavados += 1;
    actual.totalCentavos += l.totalCentavos - descuento;
    lavadores.set(clave, actual);
  }
  for (const a of movimientos.anticipos ?? []) porMetodo[a.metodo] += a.centavos;
  for (const p of movimientos.paquetes ?? []) porMetodo[p.metodo] += p.centavos;
  const gastosPorMetodo = vacio();
  for (const g of movimientos.gastos ?? []) gastosPorMetodo[g.metodo] += g.centavos;

  const total = sumarCentavos(METODOS.map((m) => porMetodo[m]));
  const gastos = sumarCentavos(METODOS.map((m) => gastosPorMetodo[m]));
  const efectivoEsperado = porMetodo.efectivo - gastosPorMetodo.efectivo;
  return {
    numLavados: validos.length,
    totalCentavos: total,
    porMetodo,
    porLavador: [...lavadores.values()].sort(
      (a, b) => b.totalCentavos - a.totalCentavos || a.nombre.localeCompare(b.nombre, "es"),
    ),
    ventasCentavos: sumarCentavos(validos.map((l) => l.totalCentavos - (l.descuentoCentavos ?? 0))),
    descuentosCentavos: sumarCentavos(validos.map((l) => l.descuentoCentavos ?? 0)),
    anticiposCentavos: sumarCentavos((movimientos.anticipos ?? []).map((a) => a.centavos)),
    paquetesCentavos: sumarCentavos((movimientos.paquetes ?? []).map((p) => p.centavos)),
    gastosCentavos: gastos,
    gastosPorMetodo,
    gananciaCentavos: total - gastos,
    efectivoEsperadoCentavos: efectivoEsperado,
    efectivoContadoCentavos,
    diferenciaCentavos: efectivoContadoCentavos === null ? null : efectivoContadoCentavos - efectivoEsperado,
    numAnulados: lavados.filter((l) => l.anulado).length,
  };
}
