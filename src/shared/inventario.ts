/** Cantidades de inventario se guardan en milésimas (1.5 galones = 1500) para no perder decimales. */
export const aMilesimas = (n: number) => Math.round(n * 1000);
export const deMilesimas = (m: number) => m / 1000;

const PLURALES: Record<string, string> = { unidad: "unidades", "galón": "galones", litro: "litros", caja: "cajas", rollo: "rollos", paquete: "paquetes" };

export function formatoCantidad(milesimas: number, unidad: string) {
  const n = deMilesimas(milesimas);
  const texto = Number.isInteger(n) ? String(n) : n.toLocaleString("es-GT", { maximumFractionDigits: 3 });
  return `${texto} ${n === 1 ? unidad : (PLURALES[unidad] ?? unidad)}`;
}

export const UNIDADES = ["unidad", "galón", "litro", "ml", "caja", "rollo", "paquete", "kg"] as const;

export const NOMBRE_ESTADO_HERRAMIENTA = {
  bueno: "Buena",
  reparacion: "En reparación",
  danada: "Dañada",
  baja: "De baja",
} as const;

export const CATEGORIAS_GASTO = ["Agua", "Luz", "Insumos", "Herramientas", "Sueldos", "Alquiler", "Mantenimiento", "Otros"] as const;
