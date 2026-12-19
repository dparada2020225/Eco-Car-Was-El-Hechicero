import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, desc, eq, inArray, like, ne, or, sql, type SQL } from "drizzle-orm";
import { ajustes, auditoria, citas, lavadoItems, lavados, paquetesVendidos, precios, servicios, tiposVehiculo, usuarios, type Lavado } from "../../db/schema";
import { calcularTotal, calcularVuelto, formatoQ } from "../../shared/dinero";
import { diaGuatemala, esDiaValido, sumarDias } from "../../shared/fechas";
import { esPlacaValida, normalizarPlaca } from "../../shared/placa";
import { estadoAnterior, siguienteEstado, type EstadoLavado } from "../../shared/estados";
import { conSesion, requiere } from "../auth";
import { auditar, registroAuditoria } from "../auditoria";
import { obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { idParam, validacion } from "./util";
import { leerModulos, requiereModulo } from "../modulos";
import { clienteDePlaca, clientesDe, fidelidadDe, paquetesUsables, principalDe } from "../cobro";
import { puede } from "../../shared/permisos";

export const rutasLavados = new Hono<AppEnv>();
rutasLavados.use("*", conSesion);

/** Lavados con nombre del lavador y sus items. */
async function conDetalle(db: Db, filas: Lavado[]) {
  if (filas.length === 0) return [];
  const ids = filas.map((l) => l.id);
  const items = await db.select().from(lavadoItems).where(inArray(lavadoItems.lavadoId, ids));
  const idsUsuarios = [
    ...new Set(
      filas.flatMap((l) => [l.lavadorId, l.registradoPor, l.entregadoPor, l.anuladoPor]).filter((x): x is number => !!x),
    ),
  ];
  const nombres = new Map<number, string>();
  if (idsUsuarios.length) {
    const us = await db
      .select({ id: usuarios.id, nombre: usuarios.nombre })
      .from(usuarios)
      .where(inArray(usuarios.id, idsUsuarios));
    for (const u of us) nombres.set(u.id, u.nombre);
  }
  const clientesMapa = await clientesDe(db, [...new Set(filas.map((l) => l.clienteId).filter((x): x is number => !!x))]);
  return filas.map((l) => ({
    ...l,
    clienteNombre: l.clienteId ? (clientesMapa.get(l.clienteId)?.nombre ?? null) : null,
    clienteTelefono: l.clienteId ? (clientesMapa.get(l.clienteId)?.telefono ?? null) : null,
    lavadorNombre: l.lavadorId ? (nombres.get(l.lavadorId) ?? null) : null,
    registradoPorNombre: nombres.get(l.registradoPor) ?? null,
    entregadoPorNombre: l.entregadoPor ? (nombres.get(l.entregadoPor) ?? null) : null,
    anuladoPorNombre: l.anuladoPor ? (nombres.get(l.anuladoPor) ?? null) : null,
    items: items
      .filter((i) => i.lavadoId === l.id)
      .sort((a, b) => (a.tipo === b.tipo ? a.id - b.id : a.tipo === "principal" ? -1 : 1)),
  }));
}

const PENDIENTES: EstadoLavado[] = ["en_espera", "lavando", "listo"];

/** Tablero del día: lo pendiente (de cualquier día) + lo entregado hoy. */
rutasLavados.get("/tablero", requiere("ver_tablero"), async (c) => {
  const db = obtenerDb(c.env.DB);
  const hoy = diaGuatemala();
  const filas = await db
    .select()
    .from(lavados)
    .where(
      // "estado IN (...)" en vez de "estado <> 'entregado'": así SQLite usa los índices de estado y
      // dia_cobro en lugar de leer la tabla completa en cada refresco (cuenta para el límite diario de D1).
      and(eq(lavados.anulado, false), or(inArray(lavados.estado, PENDIENTES), eq(lavados.diaCobro, hoy))),
    )
    .orderBy(lavados.creadoEn);
  const detalle = await conDetalle(db, filas);
  // Cobrado: lo que pagaron los entregados (sin descuentos). Por cobrar: lo que falta de los pendientes (sin anticipos).
  const cobrado = filas.filter((l) => l.estado === "entregado").reduce((s, l) => s + l.totalCentavos - l.descuentoCentavos, 0);
  const porCobrar = filas.filter((l) => l.estado !== "entregado").reduce((s, l) => s + l.totalCentavos - l.anticipoCentavos, 0);
  // El dinero del día solo lo ve el dueño; el colaborador ve cuántos vehículos van
  const conDinero = puede(c.get("usuario").rol, "ver_totales_dia");
  return c.json({
    dia: hoy,
    lavados: detalle,
    totales: {
      cobradoCentavos: conDinero ? cobrado : null,
      porCobrarCentavos: conDinero ? porCobrar : null,
      totalCentavos: conDinero ? cobrado + porCobrar : null,
      numLavados: filas.length,
    },
  });
});

/** Si la placa ya vino antes, sugiere su último servicio. */
rutasLavados.get("/sugerencia", requiere("registrar_lavado"), async (c) => {
  const placa = normalizarPlaca(c.req.query("placa") ?? "");
  if (placa.length < 3) return c.json({ sugerencia: null });
  const db = obtenerDb(c.env.DB);
  const ultimo = await db.query.lavados.findFirst({
    where: and(eq(lavados.placa, placa), eq(lavados.anulado, false)),
    orderBy: [desc(lavados.creadoEn)],
  });
  if (!ultimo) return c.json({ sugerencia: null });
  const [{ visitas }] = await db
    .select({ visitas: sql<number>`count(*)` })
    .from(lavados)
    .where(and(eq(lavados.placa, placa), eq(lavados.anulado, false)));
  const items = await db.select().from(lavadoItems).where(eq(lavadoItems.lavadoId, ultimo.id));
  return c.json({
    sugerencia: {
      placa,
      visitas,
      dia: ultimo.dia,
      tipoVehiculoId: ultimo.tipoVehiculoId,
      tipoVehiculoNombre: ultimo.tipoVehiculoNombre,
      servicioIds: items.map((i) => i.servicioId).filter((x): x is number => !!x),
      nombres: items.map((i) => i.nombre),
      totalCentavos: ultimo.totalCentavos,
      lavadorId: ultimo.lavadorId,
    },
  });
});

const esquemaNuevo = z.object({
  placa: z.string().trim().min(1).max(20),
  tipoVehiculoId: z.number().int().positive(),
  servicioIds: z.array(z.number().int().positive()).min(1).max(20),
  lavadorId: z.number().int().positive().nullable(),
  notas: z.string().trim().max(300).optional(),
  entregaPrometida: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de entrega inválida").nullable().optional(),
  // Si viene de una cita (módulo Citas), la cita queda como "llegó"
  citaId: z.number().int().positive().nullable().optional(),
});

/** La entrega prometida no puede quedar antes de hoy ni a más de 60 días. */
function entregaValida(dia: string | null | undefined, hoy: string) {
  if (!dia) return true;
  return esDiaValido(dia) && dia >= hoy && dia <= sumarDias(hoy, 60);
}

/** Registrar un lavado nuevo. Los precios se toman del catálogo en el servidor (no del cliente). */
rutasLavados.post("/", requiere("registrar_lavado"), zValidator("json", esquemaNuevo, validacion), async (c) => {
  const datos = c.req.valid("json");
  const usuario = c.get("usuario");
  const db = obtenerDb(c.env.DB);

  if (!esPlacaValida(datos.placa)) return c.json({ error: "La placa debe tener entre 3 y 12 letras o números." }, 400);
  const hoy = diaGuatemala();
  if (!entregaValida(datos.entregaPrometida, hoy)) {
    return c.json({ error: "La fecha de entrega debe ser de hoy en adelante (máximo 60 días)." }, 400);
  }
  const placa = normalizarPlaca(datos.placa);
  const servicioIds = [...new Set(datos.servicioIds)];

  const tipo = await db.query.tiposVehiculo.findFirst({
    where: and(eq(tiposVehiculo.id, datos.tipoVehiculoId), eq(tiposVehiculo.activo, true)),
  });
  if (!tipo) return c.json({ error: "Tipo de vehículo no válido." }, 400);

  const filas = await db
    .select({
      id: servicios.id,
      nombre: servicios.nombre,
      tipo: servicios.tipo,
      precioCentavos: precios.precioCentavos,
    })
    .from(servicios)
    .innerJoin(precios, and(eq(precios.servicioId, servicios.id), eq(precios.tipoVehiculoId, tipo.id)))
    .where(and(inArray(servicios.id, servicioIds), eq(servicios.activo, true)));

  if (filas.length !== servicioIds.length) {
    return c.json({ error: `Algún servicio no tiene precio para ${tipo.nombre} o ya no está activo.` }, 400);
  }
  if (filas.filter((f) => f.tipo === "principal").length > 1) {
    return c.json({ error: "Elige solo un tipo de lavado (sencillo o completo)." }, 400);
  }
  if (datos.lavadorId) {
    const l = await db.query.usuarios.findFirst({
      where: and(eq(usuarios.id, datos.lavadorId), eq(usuarios.activo, true)),
    });
    if (!l) return c.json({ error: "Lavador no válido." }, 400);
  }

  const total = calcularTotal(filas);
  const ahora = new Date();
  const cliente = await clienteDePlaca(db, placa);
  if (datos.citaId) {
    const cita = await db.query.citas.findFirst({ where: eq(citas.id, datos.citaId) });
    if (!cita || cita.estado !== "pendiente") return c.json({ error: "Esa cita ya no está pendiente." }, 400);
  }
  const ordenados = [...filas].sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === "principal" ? -1 : 1));
  // En un batch de D1 todo corre en una transacción: el lavado y sus items se guardan juntos.
  const idLavado = sql`(select max(id) from lavados)`;
  const [insertado] = await db.batch([
    db
      .insert(lavados)
      .values({
        placa,
        tipoVehiculoId: tipo.id,
        tipoVehiculoNombre: tipo.nombre,
        lavadorId: datos.lavadorId,
        registradoPor: usuario.id,
        estado: "en_espera",
        totalCentavos: total,
        notas: datos.notas || null,
        // Prometido para hoy es lo mismo que no prometer fecha
        entregaPrometida: datos.entregaPrometida && datos.entregaPrometida !== hoy ? datos.entregaPrometida : null,
        dia: diaGuatemala(ahora),
        clienteId: cliente?.id ?? null,
        citaId: datos.citaId ?? null,
        creadoEn: ahora,
        actualizadoEn: ahora,
      })
      .returning({ id: lavados.id }),
    db.insert(lavadoItems).values(
      ordenados.map((f) => ({
        lavadoId: idLavado as unknown as number,
        servicioId: f.id,
        nombre: f.nombre,
        tipo: f.tipo,
        precioCentavos: f.precioCentavos,
      })),
    ),
    db.insert(auditoria).values(
      registroAuditoria(usuario.id, "crear_lavado", "lavado", null, { placa, total, servicios: servicioIds }),
    ),
  ]);
  if (datos.citaId) {
    await db
      .update(citas)
      .set({ estado: "llego", lavadoId: insertado[0].id, actualizadoEn: new Date() })
      .where(and(eq(citas.id, datos.citaId), eq(citas.estado, "pendiente")));
  }
  return c.json({ ok: true, id: insertado[0].id, totalCentavos: total }, 201);
});

/** Avanzar o regresar el estado (sin cobrar). "de" evita dobles toques desde dos tablets. */
rutasLavados.post(
  "/:id/estado",
  requiere("cambiar_estado"),
  zValidator(
    "json",
    z.object({
      de: z.enum(["en_espera", "lavando", "listo"]),
      a: z.enum(["en_espera", "lavando", "listo"]),
    }),
    validacion,
  ),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
    const { de, a } = c.req.valid("json");
    const permitido = siguienteEstado(de as EstadoLavado) === a || estadoAnterior(de as EstadoLavado) === a;
    if (!permitido) return c.json({ error: "Cambio de estado no permitido." }, 400);

    const db = obtenerDb(c.env.DB);
    const ahora = new Date();
    const marcas: Partial<Lavado> = {};
    if (a === "lavando" && de === "en_espera") marcas.lavandoEn = ahora;
    if (a === "listo") marcas.listoEn = ahora;
    if (a === "en_espera") marcas.lavandoEn = null;
    if (a === "lavando" && de === "listo") marcas.listoEn = null;

    const actualizados = await db
      .update(lavados)
      .set({ estado: a, ...marcas, actualizadoEn: ahora })
      .where(and(eq(lavados.id, id), eq(lavados.estado, de), eq(lavados.anulado, false)))
      .returning({ id: lavados.id });
    if (actualizados.length === 0) {
      return c.json({ error: "Este lavado ya cambió en otra pantalla. Actualizando…", codigo: "conflicto" }, 409);
    }
    await auditar(db, c.get("usuario").id, "cambiar_estado", "lavado", id, { de, a });
    return c.json({ ok: true });
  },
);

/** Lo que hace falta para cobrar: anticipo, descuentos posibles, paquetes y fidelidad del cliente. */
rutasLavados.get("/:id/opciones-cobro", requiere("cobrar"), requiereModulo("cobros"), async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
  const db = obtenerDb(c.env.DB);
  const lavado = await db.query.lavados.findFirst({ where: eq(lavados.id, id) });
  if (!lavado || lavado.anulado) return c.json({ error: "Lavado no encontrado o anulado." }, 404);
  const modulos = await leerModulos(db, c.env.DB);
  const hoy = diaGuatemala();
  const principal = await principalDe(db, id);
  const fila = await db.query.ajustes.findFirst({ where: eq(ajustes.clave, "fidelidad_cada") });
  const cada = Number(fila?.valor ?? 0) || 0;
  const fidelidad = modulos.clientes && lavado.clienteId ? await fidelidadDe(db, lavado.clienteId, cada) : null;
  const paquetes = modulos.paquetes ? await paquetesUsables(db, lavado, hoy) : [];
  return c.json({
    totalCentavos: lavado.totalCentavos,
    anticipoCentavos: lavado.anticipoCentavos,
    principal: principal ? { nombre: principal.nombre, precioCentavos: principal.precioCentavos } : null,
    puedeDescontar: modulos.cobros_avanzados && puede(c.get("usuario").rol, "dar_descuento"),
    fidelidad,
    paquetes: paquetes.map((p) => ({ id: p.id, nombre: p.nombre, usosRestantes: p.usosRestantes, venceDia: p.venceDia })),
  });
});

/**
 * Cobrar y pasar a Entregado. En efectivo calcula el vuelto.
 * Se cobra: total - descuento - anticipo. Si no queda nada por pagar, no hace falta método.
 */
rutasLavados.post(
  "/:id/cobrar",
  requiere("cobrar"),
  requiereModulo("cobros"),
  zValidator(
    "json",
    z.object({
      metodoPago: z.enum(["efectivo", "tarjeta", "transferencia"]).nullable().optional(),
      montoRecibidoCentavos: z.number().int().min(0).max(10_000_000).nullable().optional(),
      descuento: z
        .object({
          tipo: z.enum(["descuento", "cortesia"]),
          centavos: z.number().int().min(1).max(10_000_000),
          motivo: z.string().trim().min(3, "Escribe el motivo").max(200),
        })
        .optional(),
      paqueteVendidoId: z.number().int().positive().optional(),
      fidelidad: z.boolean().optional(),
    }),
    validacion,
  ),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
    const datos = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const usuario = c.get("usuario");
    const lavado = await db.query.lavados.findFirst({ where: eq(lavados.id, id) });
    if (!lavado) return c.json({ error: "Lavado no encontrado." }, 404);
    if (lavado.anulado) return c.json({ error: "Este lavado está anulado." }, 400);
    if (lavado.estado === "entregado") {
      return c.json({ error: "Este lavado ya se cobró.", codigo: "conflicto" }, 409);
    }
    const formas = [datos.descuento, datos.paqueteVendidoId, datos.fidelidad].filter(Boolean).length;
    if (formas > 1) return c.json({ error: "Elige solo una: descuento, paquete o premio de fidelidad." }, 400);
    const modulos = await leerModulos(db, c.env.DB);
    const hoy = diaGuatemala();

    // Descuento (si hay)
    let descuento = 0;
    let descuentoTipo: Lavado["descuentoTipo"] = null;
    let descuentoMotivo: string | null = null;
    let paqueteId: number | null = null;
    if (datos.descuento) {
      if (!modulos.cobros_avanzados) return c.json({ error: "El módulo «Cobros avanzados» está apagado." }, 403);
      if (!puede(usuario.rol, "dar_descuento")) return c.json({ error: "Solo el dueño puede dar descuentos o cortesías." }, 403);
      descuento = datos.descuento.centavos;
      descuentoTipo = datos.descuento.tipo;
      descuentoMotivo = datos.descuento.motivo;
    } else if (datos.paqueteVendidoId || datos.fidelidad) {
      const principal = await principalDe(db, id);
      if (!principal) return c.json({ error: "Este lavado no tiene servicio principal." }, 400);
      // Cubre el servicio principal (sin pasarse de lo que falta, si ya dejó anticipo)
      descuento = Math.min(principal.precioCentavos, lavado.totalCentavos - lavado.anticipoCentavos);
      if (datos.paqueteVendidoId) {
        if (!modulos.paquetes) return c.json({ error: "El módulo «Paquetes» está apagado." }, 403);
        const usables = await paquetesUsables(db, lavado, hoy);
        const pv = usables.find((p) => p.id === datos.paqueteVendidoId);
        if (!pv) return c.json({ error: "Ese paquete no sirve para este lavado (vencido, sin usos o de otro servicio)." }, 400);
        descuentoTipo = "paquete";
        descuentoMotivo = `Paquete «${pv.nombre}» #${pv.id}`;
        paqueteId = pv.id;
      } else {
        if (!modulos.clientes || !lavado.clienteId) return c.json({ error: "Este lavado no tiene cliente." }, 400);
        const fila = await db.query.ajustes.findFirst({ where: eq(ajustes.clave, "fidelidad_cada") });
        const f = await fidelidadDe(db, lavado.clienteId, Number(fila?.valor ?? 0) || 0);
        if (!f.elegible) return c.json({ error: "Este cliente todavía no tiene lavado gratis." }, 400);
        descuentoTipo = "fidelidad";
        descuentoMotivo = `Premio de fidelidad (cada ${f.cada} lavados)`;
      }
    }
    const aPagar = lavado.totalCentavos - lavado.anticipoCentavos - descuento;
    if (aPagar < 0) return c.json({ error: "El descuento es mayor de lo que falta por pagar." }, 400);
    const metodoPago = aPagar > 0 ? datos.metodoPago : null;
    if (aPagar > 0 && !metodoPago) return c.json({ error: "Elige cómo pagó." }, 400);

    let recibido: number | null = null;
    let vuelto: number | null = null;
    if (metodoPago === "efectivo") {
      recibido = datos.montoRecibidoCentavos ?? aPagar;
      const v = calcularVuelto(aPagar, recibido);
      if (!v.ok) return c.json({ error: `Faltan ${formatoQ(v.faltanCentavos)}.` }, 400);
      vuelto = v.vueltoCentavos;
    }

    // El uso del paquete se descuenta primero (con condición), y se devuelve si el cobro choca
    if (paqueteId) {
      const usado = await db
        .update(paquetesVendidos)
        .set({ usosRestantes: sql`${paquetesVendidos.usosRestantes} - 1`, actualizadoEn: new Date() })
        .where(and(eq(paquetesVendidos.id, paqueteId), sql`${paquetesVendidos.usosRestantes} > 0`))
        .returning({ id: paquetesVendidos.id });
      if (!usado.length) return c.json({ error: "Ese paquete ya no tiene usos." }, 400);
    }
    const ahora = new Date();
    const actualizados = await db
      .update(lavados)
      .set({
        estado: "entregado",
        listoEn: lavado.listoEn ?? ahora,
        entregadoEn: ahora,
        entregadoPor: usuario.id,
        diaCobro: diaGuatemala(ahora),
        metodoPago,
        montoRecibidoCentavos: recibido,
        vueltoCentavos: vuelto,
        descuentoCentavos: descuento,
        descuentoTipo,
        descuentoMotivo,
        paqueteVendidoId: paqueteId,
        actualizadoEn: ahora,
      })
      .where(and(eq(lavados.id, id), ne(lavados.estado, "entregado"), eq(lavados.anulado, false)))
      .returning({ id: lavados.id });
    if (actualizados.length === 0) {
      if (paqueteId) {
        await db
          .update(paquetesVendidos)
          .set({ usosRestantes: sql`${paquetesVendidos.usosRestantes} + 1`, actualizadoEn: new Date() })
          .where(eq(paquetesVendidos.id, paqueteId));
      }
      return c.json({ error: "Este lavado ya se cobró.", codigo: "conflicto" }, 409);
    }
    await auditar(db, usuario.id, "cobrar", "lavado", id, {
      metodoPago,
      total: lavado.totalCentavos,
      anticipo: lavado.anticipoCentavos,
      descuento,
      descuentoTipo,
      aPagar,
      recibido,
      vuelto,
    });
    return c.json({
      ok: true,
      vueltoCentavos: vuelto,
      montoRecibidoCentavos: recibido,
      totalCentavos: lavado.totalCentavos,
      aPagarCentavos: aPagar,
    });
  },
);

/** Con el módulo Cobros apagado: entregar sin cobrar. */
rutasLavados.post("/:id/entregar", requiere("cambiar_estado"), async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
  const db = obtenerDb(c.env.DB);
  const modulos = await leerModulos(db, c.env.DB);
  if (modulos.cobros) return c.json({ error: "Con Cobros prendido, entrega cobrando." }, 400);
  const ahora = new Date();
  const actualizados = await db
    .update(lavados)
    .set({ estado: "entregado", listoEn: sql`coalesce(${lavados.listoEn}, ${ahora.getTime()})`, entregadoEn: ahora, entregadoPor: c.get("usuario").id, diaCobro: diaGuatemala(ahora), actualizadoEn: ahora })
    .where(and(eq(lavados.id, id), ne(lavados.estado, "entregado"), eq(lavados.anulado, false)))
    .returning({ id: lavados.id });
  if (!actualizados.length) return c.json({ error: "Este lavado ya se entregó o fue anulado.", codigo: "conflicto" }, 409);
  await auditar(db, c.get("usuario").id, "entregar_sin_cobro", "lavado", id);
  return c.json({ ok: true });
});

/** Anticipo (módulo Cobros avanzados): dinero que se recibe antes de entregar. Cuenta en el cierre de hoy. */
rutasLavados.post(
  "/:id/anticipo",
  requiere("registrar_anticipo"),
  requiereModulo("cobros_avanzados"),
  zValidator(
    "json",
    z.object({
      centavos: z.number().int().min(1).max(10_000_000),
      metodoPago: z.enum(["efectivo", "tarjeta", "transferencia"]),
    }),
    validacion,
  ),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
    const { centavos, metodoPago } = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const lavado = await db.query.lavados.findFirst({ where: eq(lavados.id, id) });
    if (!lavado || lavado.anulado || lavado.estado === "entregado") return c.json({ error: "Solo a trabajos pendientes." }, 400);
    if (lavado.anticipoCentavos > 0) return c.json({ error: "Ya tiene un anticipo. Quítalo primero para cambiarlo." }, 400);
    if (centavos >= lavado.totalCentavos) return c.json({ error: "El anticipo debe ser menor que el total." }, 400);
    const ahora = new Date();
    const actualizados = await db
      .update(lavados)
      .set({ anticipoCentavos: centavos, anticipoMetodo: metodoPago, anticipoDia: diaGuatemala(ahora), anticipoEn: ahora, anticipoPor: c.get("usuario").id, actualizadoEn: ahora })
      .where(and(eq(lavados.id, id), eq(lavados.anticipoCentavos, 0), ne(lavados.estado, "entregado"), eq(lavados.anulado, false)))
      .returning({ id: lavados.id });
    if (!actualizados.length) return c.json({ error: "Este lavado ya cambió en otra pantalla.", codigo: "conflicto" }, 409);
    await auditar(db, c.get("usuario").id, "anticipo", "lavado", id, { centavos, metodoPago });
    return c.json({ ok: true });
  },
);

/** Quitar el anticipo (solo dueño, cuando se devolvió el dinero). */
rutasLavados.post("/:id/anticipo/quitar", requiere("revertir_cobro"), async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
  const db = obtenerDb(c.env.DB);
  const lavado = await db.query.lavados.findFirst({ where: eq(lavados.id, id) });
  if (!lavado || lavado.estado === "entregado" || lavado.anticipoCentavos === 0) return c.json({ error: "No hay anticipo que quitar." }, 400);
  await db
    .update(lavados)
    .set({ anticipoCentavos: 0, anticipoMetodo: null, anticipoDia: null, anticipoEn: null, anticipoPor: null, actualizadoEn: new Date() })
    .where(eq(lavados.id, id));
  await auditar(db, c.get("usuario").id, "quitar_anticipo", "lavado", id, {
    centavos: lavado.anticipoCentavos,
    metodo: lavado.anticipoMetodo,
    dia: lavado.anticipoDia,
  });
  return c.json({ ok: true, diaAnticipo: lavado.anticipoDia });
});

/** Deshacer un cobro (solo dueño): de Entregado regresa a Listo y se borra el pago. */
rutasLavados.post("/:id/revertir-cobro", requiere("revertir_cobro"), requiereModulo("cobros"), async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
  const db = obtenerDb(c.env.DB);
  const lavado = await db.query.lavados.findFirst({ where: eq(lavados.id, id) });
  if (!lavado || lavado.anulado) return c.json({ error: "Lavado no encontrado o anulado." }, 404);
  if (lavado.estado !== "entregado") return c.json({ error: "Este lavado no se ha cobrado.", codigo: "conflicto" }, 409);
  const actualizados = await db
    .update(lavados)
    .set({
      estado: "listo",
      entregadoEn: null,
      entregadoPor: null,
      diaCobro: null,
      metodoPago: null,
      montoRecibidoCentavos: null,
      vueltoCentavos: null,
      descuentoCentavos: 0,
      descuentoTipo: null,
      descuentoMotivo: null,
      paqueteVendidoId: null,
      actualizadoEn: new Date(),
    })
    .where(and(eq(lavados.id, id), eq(lavados.estado, "entregado"), eq(lavados.anulado, false)))
    .returning({ id: lavados.id });
  if (actualizados.length === 0) return c.json({ error: "Este lavado ya cambió en otra pantalla.", codigo: "conflicto" }, 409);
  if (lavado.paqueteVendidoId) {
    await db
      .update(paquetesVendidos)
      .set({ usosRestantes: sql`${paquetesVendidos.usosRestantes} + 1`, actualizadoEn: new Date() })
      .where(eq(paquetesVendidos.id, lavado.paqueteVendidoId));
  }
  await auditar(db, c.get("usuario").id, "revertir_cobro", "lavado", id, {
    metodoPago: lavado.metodoPago,
    total: lavado.totalCentavos,
    diaCobro: lavado.diaCobro,
  });
  return c.json({ ok: true });
});

/** Anular (solo dueño). Nunca se borra: queda con motivo y usuario. */
rutasLavados.post(
  "/:id/anular",
  requiere("anular_lavado"),
  zValidator("json", z.object({ motivo: z.string().trim().min(3, "Escribe el motivo").max(300) }), validacion),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
    const { motivo } = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const usuario = c.get("usuario");
    const antes = await db.query.lavados.findFirst({ where: eq(lavados.id, id) });
    if (antes && antes.anticipoCentavos > 0 && antes.estado !== "entregado") {
      return c.json({ error: "Tiene un anticipo: primero quítalo (devuelve el dinero) y luego anula." }, 400);
    }
    const actualizados = await db
      .update(lavados)
      .set({ anulado: true, anuladoMotivo: motivo, anuladoPor: usuario.id, anuladoEn: new Date(), actualizadoEn: new Date() })
      .where(and(eq(lavados.id, id), eq(lavados.anulado, false)))
      .returning();
    if (actualizados.length === 0) return c.json({ error: "No existe o ya estaba anulado." }, 400);
    // Si había usado un paquete, el uso se le devuelve al cliente
    if (actualizados[0].paqueteVendidoId) {
      await db
        .update(paquetesVendidos)
        .set({ usosRestantes: sql`${paquetesVendidos.usosRestantes} + 1`, actualizadoEn: new Date() })
        .where(eq(paquetesVendidos.id, actualizados[0].paqueteVendidoId));
    }
    await auditar(db, usuario.id, "anular_lavado", "lavado", id, {
      motivo,
      total: actualizados[0].totalCentavos,
      estado: actualizados[0].estado,
    });
    return c.json({ ok: true });
  },
);

/** Cambiar la fecha de entrega prometida (null = hoy) de un trabajo que aún no se entrega. */
rutasLavados.post(
  "/:id/entrega",
  requiere("registrar_lavado"),
  zValidator(
    "json",
    z.object({ entregaPrometida: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de entrega inválida").nullable() }),
    validacion,
  ),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
    const { entregaPrometida } = c.req.valid("json");
    const hoy = diaGuatemala();
    if (!entregaValida(entregaPrometida, hoy)) {
      return c.json({ error: "La fecha de entrega debe ser de hoy en adelante (máximo 60 días)." }, 400);
    }
    const db = obtenerDb(c.env.DB);
    const usuario = c.get("usuario");
    const nueva = entregaPrometida && entregaPrometida !== hoy ? entregaPrometida : null;
    const actualizados = await db
      .update(lavados)
      .set({ entregaPrometida: nueva, actualizadoEn: new Date() })
      .where(and(eq(lavados.id, id), eq(lavados.anulado, false), inArray(lavados.estado, PENDIENTES)))
      .returning({ id: lavados.id });
    if (actualizados.length === 0) return c.json({ error: "Ese trabajo ya se entregó o fue anulado." }, 400);
    await auditar(db, usuario.id, "cambiar_entrega", "lavado", id, { entregaPrometida: nueva });
    return c.json({ ok: true, entregaPrometida: nueva });
  },
);

/** Historial: buscar por placa (o parte) y/o por fecha. */
rutasLavados.get("/historial", requiere("ver_historial"), requiereModulo("historial"), async (c) => {
  const placa = normalizarPlaca(c.req.query("placa") ?? "");
  const dia = c.req.query("dia") ?? "";
  const anulados = c.req.query("anulados") ?? "incluir"; // incluir | solo | excluir
  const condiciones: (SQL | undefined)[] = [];
  if (placa) condiciones.push(like(lavados.placa, `%${placa}%`));
  if (dia) {
    if (!esDiaValido(dia)) return c.json({ error: "Fecha inválida." }, 400);
    condiciones.push(or(eq(lavados.dia, dia), eq(lavados.diaCobro, dia)));
  }
  if (anulados === "solo") condiciones.push(eq(lavados.anulado, true));
  if (anulados === "excluir") condiciones.push(eq(lavados.anulado, false));
  if (!placa && !dia && anulados !== "solo") condiciones.push(eq(lavados.dia, diaGuatemala()));

  const db = obtenerDb(c.env.DB);
  const filas = await db
    .select()
    .from(lavados)
    .where(and(...condiciones))
    .orderBy(desc(lavados.creadoEn))
    .limit(200);
  return c.json({ lavados: await conDetalle(db, filas) });
});

rutasLavados.get("/:id", requiere("ver_tablero"), async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "Lavado no encontrado." }, 404);
  const db = obtenerDb(c.env.DB);
  const filas = await db.select().from(lavados).where(eq(lavados.id, id));
  if (filas.length === 0) return c.json({ error: "Lavado no encontrado." }, 404);
  // Sin historial (colaborador): solo los que están en el tablero de hoy
  const l = filas[0];
  const enTablero = (PENDIENTES as readonly string[]).includes(l.estado) || l.diaCobro === diaGuatemala();
  if (!puede(c.get("usuario").rol, "ver_historial") && !enTablero) return c.json({ error: "Lavado no encontrado." }, 404);
  const [detalle] = await conDetalle(db, filas);
  return c.json({ lavado: detalle });
});
