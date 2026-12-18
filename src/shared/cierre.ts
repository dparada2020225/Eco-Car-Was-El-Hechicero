import { sumarCentavos } from "./dinero";

export type MetodoPago = "efectivo" | "tarjeta" | "transferencia";

export interface LavadoParaCierre {
  totalCentavos: number;
  metodoPago: MetodoPago | null;
  lavadorId: number | null;
  lavadorNombre: string | null;
  anulado: boolean;
  estado: string;
}

export interface TotalLavador {
  lavadorId: number | null;
  nombre: string;
  numLavados: number;
  totalCentavos: number;
}

export interface ResumenCierre {
  numLavados: number;
  totalCentavos: number;
  porMetodo: Record<MetodoPago, number>;
  porLavador: TotalLavador[];
  efectivoEsperadoCentavos: number;
  efectivoContadoCentavos: number | null;
  /** contado - esperado. Negativo = falta dinero; positivo = sobra. */
  diferenciaCentavos: number | null;
  numAnulados: number;
}

/**
 * Calcula el cierre de un día a partir de los lavados COBRADOS ese día.
 * Los anulados no suman (se cuentan aparte).
 */
export function calcularCierre(
  lavados: LavadoParaCierre[],
  efectivoContadoCentavos: number | null = null,
): ResumenCierre {
  const validos = lavados.filter((l) => !l.anulado && l.estado === "entregado" && l.metodoPago);
  const porMetodo: Record<MetodoPago, number> = { efectivo: 0, tarjeta: 0, transferencia: 0 };
  const lavadores = new Map<string, TotalLavador>();

  for (const l of validos) {
    porMetodo[l.metodoPago!] += l.totalCentavos;
    const clave = String(l.lavadorId ?? "sin");
    const actual = lavadores.get(clave) ?? {
      lavadorId: l.lavadorId,
      nombre: l.lavadorNombre ?? "Sin lavador",
      numLavados: 0,
      totalCentavos: 0,
    };
    actual.numLavados += 1;
    actual.totalCentavos += l.totalCentavos;
    lavadores.set(clave, actual);
  }

  const efectivoEsperado = porMetodo.efectivo;
  return {
    numLavados: validos.length,
    totalCentavos: sumarCentavos(validos.map((l) => l.totalCentavos)),
    porMetodo,
    porLavador: [...lavadores.values()].sort(
      (a, b) => b.totalCentavos - a.totalCentavos || a.nombre.localeCompare(b.nombre, "es"),
    ),
    efectivoEsperadoCentavos: efectivoEsperado,
    efectivoContadoCentavos,
    diferenciaCentavos:
      efectivoContadoCentavos === null ? null : efectivoContadoCentavos - efectivoEsperado,
    numAnulados: lavados.filter((l) => l.anulado).length,
  };
}
