/**
 * Módulos de la app. El súper admin los prende y apaga desde su panel.
 * - Apagar un módulo lo esconde del menú y la API deja de aceptar sus rutas,
 *   pero sus datos NO se borran: al prenderlo otra vez todo sigue ahí.
 * - El dinero que ya entró o salió (anticipos, paquetes vendidos, gastos) siempre
 *   cuenta en el cierre de caja, aunque el módulo se apague después.
 */
export const MODULOS = {
  cobros: {
    nombre: "Cobros",
    descripcion: "Cobrar al entregar: efectivo con vuelto, tarjeta o transferencia. Apagado, los carros se entregan sin cobro.",
    porDefecto: true,
    requiere: [],
  },
  historial: {
    nombre: "Historial",
    descripcion: "Buscar lavados anteriores por placa o por fecha.",
    porDefecto: true,
    requiere: [],
  },
  cierre: {
    nombre: "Cierre de caja",
    descripcion: "Cuadrar el efectivo al final del día y ver reportes de los últimos días.",
    porDefecto: true,
    requiere: ["cobros"],
  },
  respaldo: {
    nombre: "Respaldo en Google Sheets",
    descripcion: "Copia nocturna (y manual) de todo a la hoja de Google.",
    porDefecto: true,
    requiere: [],
  },
  inventario: {
    nombre: "Inventario",
    descripcion: "Productos (shampoo, cera, microfibras…) con aviso de stock bajo, y herramientas con su estado.",
    porDefecto: false,
    requiere: [],
  },
  clientes: {
    nombre: "Clientes y fidelidad",
    descripcion: "Nombre y teléfono ligados a la placa, historial del cliente y promo de lavado gratis cada cierto número.",
    porDefecto: false,
    requiere: [],
  },
  whatsapp: {
    nombre: "Aviso por WhatsApp",
    descripcion: "Botón para avisarle al cliente que su carro está listo, con el mensaje ya escrito (gratis, abre WhatsApp).",
    porDefecto: false,
    requiere: [],
  },
  cobros_avanzados: {
    nombre: "Cobros avanzados",
    descripcion: "Anticipos, descuentos y cortesías, siempre con motivo.",
    porDefecto: false,
    requiere: ["cobros"],
  },
  paquetes: {
    nombre: "Paquetes y membresías",
    descripcion: "Vender lavados por adelantado (ej. 4 al mes) y llevar cuántos le quedan a cada cliente.",
    porDefecto: false,
    requiere: ["cobros", "clientes"],
  },
  gastos: {
    nombre: "Gastos y ganancia",
    descripcion: "Registrar gastos (agua, luz, insumos) y ver la ganancia real; el cierre resta los gastos en efectivo.",
    porDefecto: false,
    requiere: [],
  },
  citas: {
    nombre: "Citas",
    descripcion: "Agenda para detallados: día, hora y cliente. Al llegar, se convierte en lavado.",
    porDefecto: false,
    requiere: [],
  },
  estadisticas: {
    nombre: "Estadísticas",
    descripcion: "Ingresos por día, servicios más vendidos, horas pico y ticket promedio.",
    porDefecto: false,
    requiere: ["cobros"],
  },
  pagina_publica: {
    nombre: "Página pública",
    descripcion: "Sitio para Google con servicios, horario, ubicación y botón de WhatsApp. Es un sitio aparte: no lleva a la app.",
    porDefecto: false,
    requiere: [],
  },
} as const satisfies Record<string, { nombre: string; descripcion: string; porDefecto: boolean; requiere: readonly string[] }>;

export type Modulo = keyof typeof MODULOS;
export const LISTA_MODULOS = Object.keys(MODULOS) as Modulo[];

export function esModulo(x: string): x is Modulo {
  return x in MODULOS;
}

/** Estado completo (lo guardado en la base encima de los valores por defecto). */
export function estadoModulos(guardados: { clave: string; activo: boolean }[]): Record<Modulo, boolean> {
  const estado = Object.fromEntries(LISTA_MODULOS.map((m) => [m, MODULOS[m].porDefecto])) as Record<Modulo, boolean>;
  for (const g of guardados) if (esModulo(g.clave)) estado[g.clave] = g.activo;
  return estado;
}

/** Módulos prendidos que dependen de este (no se puede apagar mientras alguno esté prendido). */
export function dependientes(modulo: Modulo, estado: Record<Modulo, boolean>): Modulo[] {
  return LISTA_MODULOS.filter((m) => estado[m] && (MODULOS[m].requiere as readonly string[]).includes(modulo));
}

/** Módulos apagados que este necesita (no se puede prender hasta prenderlos). */
export function faltantes(modulo: Modulo, estado: Record<Modulo, boolean>): Modulo[] {
  return (MODULOS[modulo].requiere as readonly Modulo[]).filter((m) => !estado[m]);
}
