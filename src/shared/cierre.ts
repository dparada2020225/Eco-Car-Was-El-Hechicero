import { sumarCentavos } from "./dinero";

export type MetodoPago = "efectivo" | "tarjeta" | "transferencia";
const METODOS: MetodoPago[] = ["efectivo", "tarjeta", "transferencia"];

export interface LavadoParaCierre {
  totalCentavos: number;
  /** Cortesía (o descuento/promo de antes) */
  descuentoCentavos?: number;
  /** Lo que se pagó por adelantado (cuenta en el cierre del día del anticipo, no aquí) */
  anticipoCentavos?: number;
  /** Método del resto; null si no quedó nada por pagar (cortesía, todo con anticipo) */
  metodoPago: MetodoPago | null;
  lavadorId: number | null;
  lavadorNombre: string | null;
  /** Quién cobró (el que lo entregó) */
  cobradorId?: number | null;
  cobradorNombre?: string | null;
  anulado: boolean;
  estado: string;
}

/** Dinero que entró o salió ese día fuera de los cobros de lavados. */
export interface MovimientosDelDia {
  anticipos?: { centavos: number; metodo: MetodoPago; porId?: number | null; porNombre?: string | null }[];
}

/** Lo que cobró cada persona ese día (cobros + anticipos que recibió): lo que le tiene que entregar al dueño. */
export interface TotalCobrador {
  usuarioId: number | null;
  nombre: string;
  numCobros: number;
  porMetodo: Record<MetodoPago, number>;
}

export interface TotalLavador {
  lavadorId: number | null;
  nombre: string;
  numLavados: number;
  totalCentavos: number;
}

export interface ResumenCierre {
  numLavados: number;
  /** Todo el dinero que entró ese día (cobros + anticipos) */
  totalCentavos: number;
  /** Lo que entró por cada método */
  porMetodo: Record<MetodoPago, number>;
  porLavador: TotalLavador[];
  porCobrador: TotalCobrador[];
  /** Valor de lo entregado ese día (total - descuentos) */
  ventasCentavos: number;
  descuentosCentavos: number;
  anticiposCentavos: number;
  /** Efectivo que debería haber en caja */
  efectivoEsperadoCentavos: number;
  efectivoContadoCentavos: number | null;
  /** contado - esperado. Negativo = falta dinero; positivo = sobra. */
  diferenciaCentavos: number | null;
  numAnulados: number;
}

const vacio = (): Record<MetodoPago, number> => ({ efectivo: 0, tarjeta: 0, transferencia: 0 });

/**
 * Cierre de un día: los lavados ENTREGADOS ese día (solo cuenta lo que faltaba por pagar),
 * más los anticipos que se recibieron ese día.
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
  const cobradores = new Map<string, TotalCobrador>();
  const sumarA = (id: number | null | undefined, nombre: string | null | undefined, metodo: MetodoPago, centavos: number) => {
    const clave = String(id ?? "sin");
    const c = cobradores.get(clave) ?? { usuarioId: id ?? null, nombre: nombre ?? "Sin registrar", numCobros: 0, porMetodo: vacio() };
    c.numCobros += 1;
    c.porMetodo[metodo] += centavos;
    cobradores.set(clave, c);
  };

  for (const l of validos) {
    const descuento = l.descuentoCentavos ?? 0;
    const resto = l.totalCentavos - descuento - (l.anticipoCentavos ?? 0);
    if (resto > 0 && l.metodoPago) {
      porMetodo[l.metodoPago] += resto;
      sumarA(l.cobradorId, l.cobradorNombre, l.metodoPago, resto);
    }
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
  for (const a of movimientos.anticipos ?? []) {
    porMetodo[a.metodo] += a.centavos;
    sumarA(a.porId, a.porNombre, a.metodo, a.centavos);
  }

  const total = sumarCentavos(METODOS.map((m) => porMetodo[m]));
  const efectivoEsperado = porMetodo.efectivo;
  return {
    numLavados: validos.length,
    totalCentavos: total,
    porMetodo,
    porLavador: [...lavadores.values()].sort(
      (a, b) => b.totalCentavos - a.totalCentavos || a.nombre.localeCompare(b.nombre, "es"),
    ),
    porCobrador: [...cobradores.values()].sort(
      (a, b) => b.porMetodo.efectivo - a.porMetodo.efectivo || a.nombre.localeCompare(b.nombre, "es"),
    ),
    ventasCentavos: sumarCentavos(validos.map((l) => l.totalCentavos - (l.descuentoCentavos ?? 0))),
    descuentosCentavos: sumarCentavos(validos.map((l) => l.descuentoCentavos ?? 0)),
    anticiposCentavos: sumarCentavos((movimientos.anticipos ?? []).map((a) => a.centavos)),
    efectivoEsperadoCentavos: efectivoEsperado,
    efectivoContadoCentavos,
    diferenciaCentavos: efectivoContadoCentavos === null ? null : efectivoContadoCentavos - efectivoEsperado,
    numAnulados: lavados.filter((l) => l.anulado).length,
  };
}
