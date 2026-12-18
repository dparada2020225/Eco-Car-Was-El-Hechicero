import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Convenciones:
// - Dinero en centavos enteros (columnas *_centavos).
// - Fechas en texto ISO UTC (columnas *_en).
// - dia_negocio = día YYYY-MM-DD calculado en America/Guatemala.

const ahoraIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const usuarios = sqliteTable(
  "usuarios",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    nombre: text("nombre").notNull(),
    rol: text("rol", { enum: ["colaborador", "dueno"] }).notNull().default("colaborador"),
    /** Solo el dueño entra con correo y contraseña */
    correo: text("correo"),
    passwordHash: text("password_hash"),
    pinHash: text("pin_hash"),
    activo: integer("activo", { mode: "boolean" }).notNull().default(true),
    intentosFallidos: integer("intentos_fallidos").notNull().default(0),
    /** epoch en milisegundos */
    bloqueadoHasta: integer("bloqueado_hasta"),
    creadoEn: text("creado_en").notNull().default(ahoraIso),
  },
  (t) => [uniqueIndex("usuarios_correo_idx").on(t.correo)],
);

export const tiposVehiculo = sqliteTable("tipos_vehiculo", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nombre: text("nombre").notNull(),
  orden: integer("orden").notNull().default(0),
  activo: integer("activo", { mode: "boolean" }).notNull().default(true),
});

export const servicios = sqliteTable("servicios", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nombre: text("nombre").notNull(),
  categoria: text("categoria", { enum: ["principal", "extra"] }).notNull().default("principal"),
  orden: integer("orden").notNull().default(0),
  activo: integer("activo", { mode: "boolean" }).notNull().default(true),
});

export const precios = sqliteTable(
  "precios",
  {
    servicioId: integer("servicio_id").notNull().references(() => servicios.id),
    tipoVehiculoId: integer("tipo_vehiculo_id").notNull().references(() => tiposVehiculo.id),
    precioCentavos: integer("precio_centavos").notNull(),
  },
  (t) => [primaryKey({ columns: [t.servicioId, t.tipoVehiculoId] })],
);

export const lavados = sqliteTable(
  "lavados",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** Normalizada: mayúsculas, sin guiones ni espacios */
    placa: text("placa").notNull(),
    tipoVehiculoId: integer("tipo_vehiculo_id").notNull().references(() => tiposVehiculo.id),
    lavadorId: integer("lavador_id").notNull().references(() => usuarios.id),
    registradoPor: integer("registrado_por").notNull().references(() => usuarios.id),
    estado: text("estado", { enum: ["en_espera", "lavando", "listo", "entregado"] }).notNull().default("en_espera"),
    totalCentavos: integer("total_centavos").notNull(),
    metodoPago: text("metodo_pago", { enum: ["efectivo", "tarjeta", "transferencia"] }),
    pagadoConCentavos: integer("pagado_con_centavos"),
    vueltoCentavos: integer("vuelto_centavos"),
    cobradoPor: integer("cobrado_por").references(() => usuarios.id),
    /** Día (Guatemala) en que se registró el lavado */
    diaNegocio: text("dia_negocio").notNull(),
    /** Día (Guatemala) en que se cobró; es el que cuenta para el cierre */
    diaCobro: text("dia_cobro"),
    creadoEn: text("creado_en").notNull().default(ahoraIso),
    actualizadoEn: text("actualizado_en").notNull().default(ahoraIso),
    entregadoEn: text("entregado_en"),
    notas: text("notas"),
    anulado: integer("anulado", { mode: "boolean" }).notNull().default(false),
    anuladoMotivo: text("anulado_motivo"),
    anuladoPor: integer("anulado_por").references(() => usuarios.id),
    anuladoEn: text("anulado_en"),
    respaldadoEn: text("respaldado_en"),
  },
  (t) => [
    index("lavados_placa_idx").on(t.placa),
    index("lavados_dia_idx").on(t.diaNegocio),
    index("lavados_cobro_idx").on(t.diaCobro),
    index("lavados_respaldo_idx").on(t.respaldadoEn),
  ],
);

export const lavadoItems = sqliteTable(
  "lavado_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    lavadoId: integer("lavado_id").notNull().references(() => lavados.id),
    servicioId: integer("servicio_id").references(() => servicios.id),
    /** Copia del nombre y precio al momento del lavado */
    nombre: text("nombre").notNull(),
    precioCentavos: integer("precio_centavos").notNull(),
    esExtra: integer("es_extra", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [index("lavado_items_lavado_idx").on(t.lavadoId)],
);

export const cierres = sqliteTable("cierres", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  diaNegocio: text("dia_negocio").notNull().unique(),
  cantidadLavados: integer("cantidad_lavados").notNull(),
  totalCentavos: integer("total_centavos").notNull(),
  efectivoCentavos: integer("efectivo_centavos").notNull(),
  tarjetaCentavos: integer("tarjeta_centavos").notNull(),
  transferenciaCentavos: integer("transferencia_centavos").notNull(),
  efectivoContadoCentavos: integer("efectivo_contado_centavos").notNull(),
  diferenciaCentavos: integer("diferencia_centavos").notNull(),
  /** JSON con el total por lavador */
  porLavador: text("por_lavador").notNull(),
  notas: text("notas"),
  cerradoPor: integer("cerrado_por").notNull().references(() => usuarios.id),
  creadoEn: text("creado_en").notNull().default(ahoraIso),
  /** Cambia si el dueño rehace el cierre */
  actualizadoEn: text("actualizado_en").notNull().default(ahoraIso),
  respaldadoEn: text("respaldado_en"),
});

export const auditoria = sqliteTable(
  "auditoria",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    accion: text("accion").notNull(),
    entidad: text("entidad"),
    entidadId: integer("entidad_id"),
    /** JSON con detalles */
    detalle: text("detalle"),
    creadoEn: text("creado_en").notNull().default(ahoraIso),
  },
  (t) => [index("auditoria_fecha_idx").on(t.creadoEn)],
);

/** Resultado de cada respaldo a Google Sheets */
export const respaldos = sqliteTable("respaldos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  origen: text("origen", { enum: ["cron", "manual"] }).notNull(),
  iniciadoEn: text("iniciado_en").notNull(),
  terminadoEn: text("terminado_en"),
  ok: integer("ok", { mode: "boolean" }).notNull().default(false),
  mensaje: text("mensaje"),
  lavados: integer("lavados").notNull().default(0),
  detalles: integer("detalles").notNull().default(0),
  cierres: integer("cierres").notNull().default(0),
});
