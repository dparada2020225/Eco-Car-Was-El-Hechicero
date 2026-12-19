import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// Convenciones:
// - Dinero en centavos enteros (Q 50.00 = 5000).
// - Fechas en UTC como milisegundos (timestamp_ms).
// - "dia" = fecha YYYY-MM-DD calculada en America/Guatemala.

const ahora = sql`(unixepoch('subsec') * 1000)`;

export const usuarios = sqliteTable(
  "usuarios",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    nombre: text("nombre").notNull(),
    rol: text("rol", { enum: ["dueno", "colaborador"] }).notNull(),
    // Solo el dueño tiene correo y contraseña (para autorizar tablets)
    correo: text("correo"),
    contrasenaHash: text("contrasena_hash"),
    pinHash: text("pin_hash").notNull(),
    activo: integer("activo", { mode: "boolean" }).notNull().default(true),
    intentosFallidos: integer("intentos_fallidos").notNull().default(0),
    bloqueadoHasta: integer("bloqueado_hasta", { mode: "timestamp_ms" }),
    // Cuenta protegida: solo esa misma persona puede cambiarla (nombre, rol, correo, contraseña, PIN, activa).
    // Otro dueño no la puede tocar desde la app. Se pone o se quita solo desde la base (ver README).
    protegido: integer("protegido", { mode: "boolean" }).notNull().default(false),
    creadoEn: integer("creado_en", { mode: "timestamp_ms" }).notNull().default(ahora),
  },
  (t) => [uniqueIndex("usuarios_correo_unico").on(t.correo)],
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
  // principal = lavado sencillo/completo (se elige uno); extra = se pueden sumar varios
  tipo: text("tipo", { enum: ["principal", "extra"] }).notNull(),
  orden: integer("orden").notNull().default(0),
  activo: integer("activo", { mode: "boolean" }).notNull().default(true),
});

export const precios = sqliteTable(
  "precios",
  {
    servicioId: integer("servicio_id")
      .notNull()
      .references(() => servicios.id),
    tipoVehiculoId: integer("tipo_vehiculo_id")
      .notNull()
      .references(() => tiposVehiculo.id),
    precioCentavos: integer("precio_centavos").notNull(),
    // true = precio de la semilla de ejemplo; se apaga cuando el dueño lo edita
    esEjemplo: integer("es_ejemplo", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.servicioId, t.tipoVehiculoId] })],
);

export const ESTADOS_LAVADO = ["en_espera", "lavando", "listo", "entregado"] as const;
export const METODOS_PAGO = ["efectivo", "tarjeta", "transferencia"] as const;

export const lavados = sqliteTable(
  "lavados",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // Placa normalizada: mayúsculas, sin guiones ni espacios
    placa: text("placa").notNull(),
    tipoVehiculoId: integer("tipo_vehiculo_id")
      .notNull()
      .references(() => tiposVehiculo.id),
    tipoVehiculoNombre: text("tipo_vehiculo_nombre").notNull(),
    lavadorId: integer("lavador_id").references(() => usuarios.id),
    registradoPor: integer("registrado_por")
      .notNull()
      .references(() => usuarios.id),
    estado: text("estado", { enum: ESTADOS_LAVADO }).notNull().default("en_espera"),
    totalCentavos: integer("total_centavos").notNull(),
    notas: text("notas"),
    // Para trabajos de varios días (detallados): día prometido al cliente, "YYYY-MM-DD" en hora de Guatemala.
    // Vacío = se entrega el mismo día.
    entregaPrometida: text("entrega_prometida"),
    // Día (Guatemala) en que se registró
    dia: text("dia").notNull(),
    creadoEn: integer("creado_en", { mode: "timestamp_ms" }).notNull().default(ahora),
    lavandoEn: integer("lavando_en", { mode: "timestamp_ms" }),
    listoEn: integer("listo_en", { mode: "timestamp_ms" }),
    // Cobro (al pasar a entregado)
    entregadoEn: integer("entregado_en", { mode: "timestamp_ms" }),
    entregadoPor: integer("entregado_por").references(() => usuarios.id),
    diaCobro: text("dia_cobro"),
    metodoPago: text("metodo_pago", { enum: METODOS_PAGO }),
    montoRecibidoCentavos: integer("monto_recibido_centavos"),
    vueltoCentavos: integer("vuelto_centavos"),
    // Anulación (los lavados nunca se borran)
    anulado: integer("anulado", { mode: "boolean" }).notNull().default(false),
    anuladoMotivo: text("anulado_motivo"),
    anuladoPor: integer("anulado_por").references(() => usuarios.id),
    anuladoEn: integer("anulado_en", { mode: "timestamp_ms" }),
    // Para el respaldo: si actualizado_en > respaldado_en (o no se ha respaldado), va a Google Sheets
    actualizadoEn: integer("actualizado_en", { mode: "timestamp_ms" }).notNull().default(ahora),
    respaldadoEn: integer("respaldado_en", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("lavados_placa_idx").on(t.placa),
    index("lavados_respaldo_idx").on(t.respaldadoEn),
    index("lavados_dia_idx").on(t.dia),
    index("lavados_dia_cobro_idx").on(t.diaCobro),
    index("lavados_estado_idx").on(t.estado),
  ],
);

export const lavadoItems = sqliteTable(
  "lavado_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    lavadoId: integer("lavado_id")
      .notNull()
      .references(() => lavados.id),
    servicioId: integer("servicio_id").references(() => servicios.id),
    // Copias del catálogo al momento del lavado (si cambian los precios, el historial no cambia)
    nombre: text("nombre").notNull(),
    tipo: text("tipo", { enum: ["principal", "extra"] }).notNull(),
    precioCentavos: integer("precio_centavos").notNull(),
  },
  (t) => [index("lavado_items_lavado_idx").on(t.lavadoId)],
);

export const cierres = sqliteTable(
  "cierres",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    dia: text("dia").notNull(),
    numLavados: integer("num_lavados").notNull(),
    totalCentavos: integer("total_centavos").notNull(),
    efectivoCentavos: integer("efectivo_centavos").notNull(),
    tarjetaCentavos: integer("tarjeta_centavos").notNull(),
    transferenciaCentavos: integer("transferencia_centavos").notNull(),
    efectivoContadoCentavos: integer("efectivo_contado_centavos").notNull(),
    diferenciaCentavos: integer("diferencia_centavos").notNull(),
    // [{ lavadorId, nombre, numLavados, totalCentavos }]
    porLavadorJson: text("por_lavador_json").notNull(),
    notas: text("notas"),
    cerradoPor: integer("cerrado_por")
      .notNull()
      .references(() => usuarios.id),
    creadoEn: integer("creado_en", { mode: "timestamp_ms" }).notNull().default(ahora),
    // Para el respaldo: si creado_en (se renueva al rehacer) > respaldado_en, va a Google Sheets
    respaldadoEn: integer("respaldado_en", { mode: "timestamp_ms" }),
  },
  (t) => [uniqueIndex("cierres_dia_unico").on(t.dia)],
);

export const auditoria = sqliteTable(
  "auditoria",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    accion: text("accion").notNull(),
    entidad: text("entidad"),
    entidadId: text("entidad_id"),
    detalleJson: text("detalle_json"),
    creadoEn: integer("creado_en", { mode: "timestamp_ms" }).notNull().default(ahora),
  },
  (t) => [index("auditoria_accion_idx").on(t.accion, t.creadoEn)],
);

/** Resultado de cada respaldo a Google Sheets (automático o manual) */
export const respaldos = sqliteTable(
  "respaldos",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    origen: text("origen", { enum: ["cron", "manual"] }).notNull(),
    usuarioId: integer("usuario_id").references(() => usuarios.id),
    iniciadoEn: integer("iniciado_en", { mode: "timestamp_ms" }).notNull(),
    terminadoEn: integer("terminado_en", { mode: "timestamp_ms" }),
    ok: integer("ok", { mode: "boolean" }).notNull().default(false),
    mensaje: text("mensaje"),
    lavados: integer("lavados").notNull().default(0),
    items: integer("items").notNull().default(0),
    cierres: integer("cierres").notNull().default(0),
  },
  (t) => [index("respaldos_ok_idx").on(t.ok, t.id)],
);

export type Usuario = typeof usuarios.$inferSelect;
export type Lavado = typeof lavados.$inferSelect;
export type LavadoItem = typeof lavadoItems.$inferSelect;
export type Cierre = typeof cierres.$inferSelect;
