import { METODOS_PAGO, type MetodoPago } from "./tipos";

export interface LavadoParaCierre {
  totalCentavos: number;
  estado: string;
  metodoPago: MetodoPago | null;
  lavadorId: number;
  lavador: string;
  anulado: boolean;
}

export interface ResumenCierre {
  /** Lavados entregados y cobrados (no anulados) */
  cantidadLavados: number;
  totalCentavos: number;
  porMetodo: Record<MetodoPago, number>;
  porLavador: { lavadorId: number; lavador: string; cantidad: number; totalCentavos: number }[];
  /** Lavados que siguen en el tablero sin cobrar */
  pendientes: number;
  anulados: number;
  efectivoEsperadoCentavos: number;
  efectivoContadoCentavos: number | null;
  /** contado - esperado: positivo sobra, negativo falta */
  diferenciaCentavos: number | null;
}

export function calcularCierre(
  lavados: LavadoParaCierre[],
  efectivoContadoCentavos: number | null = null,
): ResumenCierre {
  const porMetodo = Object.fromEntries(METODOS_PAGO.map((m) => [m, 0])) as Record<MetodoPago, number>;
  const lavadores = new Map<number, { lavadorId: number; lavador: string; cantidad: number; totalCentavos: number }>();
  let cantidad = 0;
  let total = 0;
  let pendientes = 0;
  let anulados = 0;

  for (const l of lavados) {
    if (l.anulado) {
      anulados++;
      continue;
    }
    if (l.estado !== "entregado" || !l.metodoPago) {
      pendientes++;
      continue;
    }
    cantidad++;
    total += l.totalCentavos;
    porMetodo[l.metodoPago] += l.totalCentavos;
    const actual = lavadores.get(l.lavadorId) ?? { lavadorId: l.lavadorId, lavador: l.lavador, cantidad: 0, totalCentavos: 0 };
    actual.cantidad++;
    actual.totalCentavos += l.totalCentavos;
    lavadores.set(l.lavadorId, actual);
  }

  const esperado = porMetodo.efectivo;
  return {
    cantidadLavados: cantidad,
    totalCentavos: total,
    porMetodo,
    porLavador: [...lavadores.values()].sort((a, b) => b.totalCentavos - a.totalCentavos || a.lavador.localeCompare(b.lavador)),
    pendientes,
    anulados,
    efectivoEsperadoCentavos: esperado,
    efectivoContadoCentavos,
    diferenciaCentavos: efectivoContadoCentavos === null ? null : efectivoContadoCentavos - esperado,
  };
}
