import { and, asc, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import {
  cierres, citas, clientes, clientesPlacas, gastos, inventarioItems, inventarioMovimientos, lavadoItems, lavados,
  paquetesVendidos, precios, respaldos, servicios, tiposVehiculo, usuarios,
} from "../../db/schema";
import { deMilesimas, NOMBRE_ESTADO_HERRAMIENTA } from "../../shared/inventario";
import { NOMBRE_ESTADO, NOMBRE_METODO } from "../../shared/estados";
import { fechaHoraGuatemala } from "../../shared/fechas";
import type { Db } from "../db";
import type { Env } from "../env";
import { ClienteSheets, obtenerTokenGoogle } from "./google";
import { cuenta } from "../../shared/texto";

export const PESTANAS = {
  lavados: "Lavados",
  detalle: "Detalle",
  cierres: "Cierres",
  catalogo: "Catálogo",
} as const;

const ENCABEZADOS = {
  lavados: [
    "ID", "Día", "Hora registro", "Placa", "Tipo de vehículo", "Lavador", "Registró", "Estado", "Total (Q)",
    "Método de pago", "Recibido (Q)", "Vuelto (Q)", "Día cobro", "Hora entrega", "Anulado", "Motivo anulación",
    "Anuló", "Notas", "Entrega prometida", "Descuento (Q)", "Tipo de descuento", "Motivo descuento",
    "Anticipo (Q)", "Método anticipo", "Día anticipo", "ID cliente",
  ],
  detalle: ["ID item", "ID lavado", "Día", "Placa", "Servicio", "Lavado o extra", "Precio (Q)"],
  cierres: [
    "Día", "Lavados", "Total (Q)", "Efectivo (Q)", "Tarjeta (Q)", "Transferencia (Q)", "Efectivo contado (Q)",
    "Diferencia (Q)", "Por lavador", "Notas", "Cerró", "Hora cierre", "Gastos (Q)", "Gastos en efectivo (Q)", "Descuentos (Q)",
  ],
};

const q = (centavos: number | null | undefined) => (centavos === null || centavos === undefined ? "" : centavos / 100);
const rango = (pestana: string, celdas: string) => `'${pestana}'!${celdas}`;

export interface ResultadoRespaldo {
  ok: boolean;
  mensaje: string;
  lavados?: number;
  items?: number;
  cierres?: number;
}

export function respaldoConfigurado(env: Env) {
  return !!(env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_PRIVATE_KEY && env.SHEETS_RESPALDO_ID);
}

/**
 * Inserta o actualiza filas usando la primera columna como llave.
 * Así respaldar dos veces el mismo día no duplica filas: solo las actualiza.
 */
async function upsertPorLlave(hoja: ClienteSheets, pestana: string, filas: unknown[][]) {
  if (!filas.length) return;
  const llaves = await hoja.leer(rango(pestana, "A:A"));
  const filaDeLlave = new Map<string, number>();
  llaves.forEach((f, i) => {
    if (i > 0 && f[0] !== undefined && f[0] !== "") filaDeLlave.set(String(f[0]), i + 1);
  });
  const actualizar: { range: string; values: unknown[][] }[] = [];
  const nuevas: unknown[][] = [];
  for (const fila of filas) {
    const n = filaDeLlave.get(String(fila[0]));
    if (n) actualizar.push({ range: rango(pestana, `A${n}`), values: [fila] });
    else nuevas.push(fila);
  }
  await hoja.escribirVarios(actualizar);
  await hoja.agregar(rango(pestana, "A1"), nuevas);
}

const PENDIENTE_LAVADO = or(isNull(lavados.respaldadoEn), gt(lavados.actualizadoEn, lavados.respaldadoEn));
const PENDIENTE_CIERRE = or(isNull(cierres.respaldadoEn), gt(cierres.creadoEn, cierres.respaldadoEn));
const MAX_LAVADOS_POR_RESPALDO = 2000;

/**
 * Respaldo a Google Sheets. Solo manda lo que cambió desde el último respaldo
 * (lavados nuevos, movidos, cobrados, anulados; cierres nuevos o rehechos) y lo
 * escribe usando el ID como llave: si la fila ya existe la actualiza, si no la agrega.
 * Se puede correr cuantas veces se quiera sin duplicar filas.
 */
export async function respaldar(env: Env, db: Db, origen: "cron" | "manual", usuarioId: number | null = null): Promise<ResultadoRespaldo> {
  const inicio = new Date();
  const [registro] = await db
    .insert(respaldos)
    .values({ origen, usuarioId, iniciadoEn: inicio })
    .returning({ id: respaldos.id });
  let resultado: ResultadoRespaldo;
  try {
    if (!respaldoConfigurado(env)) {
      throw new Error("Faltan los secretos GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY o SHEETS_RESPALDO_ID");
    }
    const token = await obtenerTokenGoogle(env.GOOGLE_SERVICE_ACCOUNT_EMAIL!, env.GOOGLE_PRIVATE_KEY!);
    const hoja = new ClienteSheets(token, env.SHEETS_RESPALDO_ID!);

    // 1. Pestañas y encabezados
    const existentes = await hoja.pestanas();
    const faltan = Object.values(PESTANAS).filter((p) => !existentes.includes(p));
    await hoja.crearPestanas(faltan);
    await hoja.escribirVarios([
      { range: rango(PESTANAS.lavados, "A1"), values: [ENCABEZADOS.lavados] },
      { range: rango(PESTANAS.detalle, "A1"), values: [ENCABEZADOS.detalle] },
      { range: rango(PESTANAS.cierres, "A1"), values: [ENCABEZADOS.cierres] },
    ]);

    // 2. Lo que cambió desde el último respaldo
    const filasLavados = await db
      .select()
      .from(lavados)
      .where(PENDIENTE_LAVADO)
      .orderBy(asc(lavados.id))
      .limit(MAX_LAVADOS_POR_RESPALDO);
    const nombres = new Map((await db.select({ id: usuarios.id, nombre: usuarios.nombre }).from(usuarios)).map((u) => [u.id, u.nombre]));
    const nombre = (id: number | null) => (id ? (nombres.get(id) ?? "") : "");
    const ids = filasLavados.map((l) => l.id);
    const items: (typeof lavadoItems.$inferSelect)[] = [];
    for (let i = 0; i < ids.length; i += 90) {
      items.push(...(await db.select().from(lavadoItems).where(inArray(lavadoItems.lavadoId, ids.slice(i, i + 90)))));
    }
    items.sort((a, b) => a.id - b.id);
    const filasCierres = await db.select().from(cierres).where(PENDIENTE_CIERRE).orderBy(asc(cierres.dia));

    await upsertPorLlave(
      hoja,
      PESTANAS.lavados,
      filasLavados.map((l) => [
        l.id, l.dia, fechaHoraGuatemala(l.creadoEn), l.placa, l.tipoVehiculoNombre, nombre(l.lavadorId),
        nombre(l.registradoPor), NOMBRE_ESTADO[l.estado], q(l.totalCentavos), l.metodoPago ? NOMBRE_METODO[l.metodoPago] : "",
        q(l.montoRecibidoCentavos), q(l.vueltoCentavos), l.diaCobro ?? "", l.entregadoEn ? fechaHoraGuatemala(l.entregadoEn) : "",
        l.anulado ? "SÍ" : "NO", l.anuladoMotivo ?? "", nombre(l.anuladoPor), l.notas ?? "", l.entregaPrometida ?? "",
        q(l.descuentoCentavos || null), l.descuentoTipo ?? "", l.descuentoMotivo ?? "", q(l.anticipoCentavos || null),
        l.anticipoMetodo ? NOMBRE_METODO[l.anticipoMetodo] : "", l.anticipoDia ?? "", l.clienteId ?? "",
      ]),
    );
    const porId = new Map(filasLavados.map((l) => [l.id, l]));
    await upsertPorLlave(
      hoja,
      PESTANAS.detalle,
      items.map((i) => [i.id, i.lavadoId, porId.get(i.lavadoId)?.dia ?? "", porId.get(i.lavadoId)?.placa ?? "", i.nombre, i.tipo === "extra" ? "Extra" : "Lavado", q(i.precioCentavos)]),
    );
    await upsertPorLlave(
      hoja,
      PESTANAS.cierres,
      filasCierres.map((ci) => [
        ci.dia, ci.numLavados, q(ci.totalCentavos), q(ci.efectivoCentavos), q(ci.tarjetaCentavos),
        q(ci.transferenciaCentavos), q(ci.efectivoContadoCentavos), q(ci.diferenciaCentavos),
        (JSON.parse(ci.porLavadorJson) as { nombre: string; numLavados: number; totalCentavos: number }[])
          .map((x) => `${x.nombre}: ${x.numLavados} (Q ${(x.totalCentavos / 100).toFixed(2)})`)
          .join(" · "),
        ci.notas ?? "", nombre(ci.cerradoPor), fechaHoraGuatemala(ci.creadoEn), q(ci.gastosCentavos), q(ci.gastosEfectivoCentavos),
        q(ci.descuentosCentavos),
      ]),
    );

    // 2b. Datos de los módulos (solo se crea la pestaña cuando hay algo que respaldar)
    const extras = await respaldarModulos(hoja, db, existentes, nombre);

    // 3. Catálogo: se reescribe completo
    const tipos = await db.select().from(tiposVehiculo).orderBy(asc(tiposVehiculo.orden));
    const servs = await db.select().from(servicios).orderBy(asc(servicios.orden));
    const listaPrecios = await db.select().from(precios);
    const precio = (s: number, t: number) => listaPrecios.find((p) => p.servicioId === s && p.tipoVehiculoId === t);
    const catalogo: unknown[][] = [
      ["Servicio", "Tipo", "Activo", ...tipos.map((t) => `${t.nombre}${t.activo ? "" : " (inactivo)"} (Q)`)],
      ...servs.map((s) => [
        s.nombre, s.tipo === "extra" ? "Extra" : "Lavado", s.activo ? "SÍ" : "NO",
        ...tipos.map((t) => {
          const p = precio(s.id, t.id);
          return p ? p.precioCentavos / 100 : "";
        }),
      ]),
      [],
      [`Actualizado: ${fechaHoraGuatemala(new Date())}`],
    ];
    await hoja.limpiar(rango(PESTANAS.catalogo, "A:Z"));
    await hoja.escribirVarios([{ range: rango(PESTANAS.catalogo, "A1"), values: catalogo }]);

    // 4. Marcar como respaldado solo lo que no cambió mientras se respaldaba
    for (let i = 0; i < ids.length; i += 90) {
      await db
        .update(lavados)
        .set({ respaldadoEn: inicio })
        .where(and(inArray(lavados.id, ids.slice(i, i + 90)), lte(lavados.actualizadoEn, inicio)));
    }
    if (filasCierres.length) {
      await db
        .update(cierres)
        .set({ respaldadoEn: inicio })
        .where(and(inArray(cierres.id, filasCierres.map((c) => c.id)), lte(cierres.creadoEn, inicio)));
    }

    await extras.marcar(inicio);
    const faltanMas = filasLavados.length === MAX_LAVADOS_POR_RESPALDO;
    resultado = {
      ok: true,
      mensaje:
        filasLavados.length || filasCierres.length || extras.filas
          ? `Respaldo correcto: ${cuenta(filasLavados.length, "lavado", "lavados")}, ${cuenta(items.length, "detalle", "detalles")}, ${cuenta(filasCierres.length, "cierre", "cierres")}${extras.filas ? `, ${cuenta(extras.filas, "fila más", "filas más")} de los módulos` : ""}${faltanMas ? ". Quedan más: vuelve a respaldar" : ""}`
          : "Respaldo correcto: no había cambios nuevos (catálogo actualizado)",
      lavados: filasLavados.length,
      items: items.length,
      cierres: filasCierres.length,
    };
  } catch (e) {
    resultado = { ok: false, mensaje: e instanceof Error ? e.message : String(e) };
  }
  await db
    .update(respaldos)
    .set({
      terminadoEn: new Date(),
      ok: resultado.ok,
      mensaje: resultado.mensaje.slice(0, 500),
      lavados: resultado.lavados ?? 0,
      items: resultado.items ?? 0,
      cierres: resultado.cierres ?? 0,
    })
    .where(eq(respaldos.id, registro.id));
  return resultado;
}

export async function ultimoRespaldo(db: Db) {
  const [ultimo] = await db.select().from(respaldos).orderBy(desc(respaldos.id)).limit(1);
  if (!ultimo) return null;
  const [ultimoOk] = await db
    .select({ terminadoEn: respaldos.terminadoEn })
    .from(respaldos)
    .where(eq(respaldos.ok, true))
    .orderBy(desc(respaldos.id))
    .limit(1);
  const [{ pendientes }] = await db.select({ pendientes: sql<number>`count(*)` }).from(lavados).where(PENDIENTE_LAVADO);
  return {
    fecha: (ultimo.terminadoEn ?? ultimo.iniciadoEn).getTime(),
    origen: ultimo.origen,
    ok: ultimo.ok,
    mensaje: ultimo.mensaje ?? (ultimo.terminadoEn ? "" : "En curso…"),
    lavados: ultimo.lavados,
    ultimoOkFecha: ultimoOk?.terminadoEn?.getTime() ?? null,
    pendientes,
  };
}


/**
 * Inventario, clientes, gastos, paquetes vendidos y citas: igual que los lavados,
 * solo se manda lo que cambió y nunca se borra nada de la hoja.
 */
async function respaldarModulos(hoja: ClienteSheets, db: Db, existentes: string[], nombre: (id: number | null) => string) {
  const metodo = (m: string | null) => (m ? NOMBRE_METODO[m as keyof typeof NOMBRE_METODO] : "");
  const placasPorCliente = new Map<number, string[]>();
  for (const p of await db.select().from(clientesPlacas)) {
    placasPorCliente.set(p.clienteId, [...(placasPorCliente.get(p.clienteId) ?? []), p.placa]);
  }
  const nombreItem = new Map((await db.select({ id: inventarioItems.id, nombre: inventarioItems.nombre }).from(inventarioItems)).map((i) => [i.id, i.nombre]));
  const nombreCliente = new Map((await db.select({ id: clientes.id, nombre: clientes.nombre }).from(clientes)).map((x) => [x.id, x.nombre]));

  const tablas = [
    {
      pestana: "Inventario",
      tabla: inventarioItems,
      encabezados: ["ID", "Tipo", "Nombre", "Categoría", "Cantidad", "Unidad", "Mínimo", "Costo (Q)", "Estado", "Ubicación", "Fecha compra", "Notas", "Activo"],
      fila: (i: typeof inventarioItems.$inferSelect) => [
        i.id, i.tipo === "producto" ? "Producto" : "Herramienta", i.nombre, i.categoria ?? "", deMilesimas(i.cantidadMilesimas), i.unidad,
        i.minimoMilesimas === null ? "" : deMilesimas(i.minimoMilesimas), q(i.costoCentavos), i.estado ? NOMBRE_ESTADO_HERRAMIENTA[i.estado] : "",
        i.ubicacion ?? "", i.fechaCompra ?? "", i.notas ?? "", i.activo ? "SÍ" : "NO",
      ],
    },
    {
      pestana: "Movimientos inventario",
      tabla: inventarioMovimientos,
      encabezados: ["ID", "Día", "Hora", "ID artículo", "Artículo", "Tipo", "Cambio", "Quedan", "Costo (Q)", "Nota", "Quién"],
      fila: (m: typeof inventarioMovimientos.$inferSelect) => [
        m.id, m.dia, fechaHoraGuatemala(m.creadoEn), m.itemId, nombreItem.get(m.itemId) ?? "", m.tipo, deMilesimas(m.cambioMilesimas),
        deMilesimas(m.quedanMilesimas), q(m.costoCentavos), m.nota ?? "", nombre(m.usuarioId),
      ],
    },
    {
      pestana: "Clientes",
      tabla: clientes,
      encabezados: ["ID", "Nombre", "Teléfono", "Placas", "Notas", "Activo", "Creado"],
      fila: (x: typeof clientes.$inferSelect) => [
        x.id, x.nombre, x.telefono ?? "", (placasPorCliente.get(x.id) ?? []).join(", "), x.notas ?? "", x.activo ? "SÍ" : "NO", fechaHoraGuatemala(x.creadoEn),
      ],
    },
    {
      pestana: "Gastos",
      tabla: gastos,
      encabezados: ["ID", "Día", "Categoría", "Descripción", "Monto (Q)", "Método", "Registró", "Anulado", "Motivo anulación", "Hora"],
      fila: (g: typeof gastos.$inferSelect) => [
        g.id, g.dia, g.categoria, g.descripcion, q(g.montoCentavos), metodo(g.metodoPago), nombre(g.usuarioId), g.anulado ? "SÍ" : "NO",
        g.anuladoMotivo ?? "", fechaHoraGuatemala(g.creadoEn),
      ],
    },
    {
      pestana: "Paquetes vendidos",
      tabla: paquetesVendidos,
      encabezados: ["ID", "Día", "Cliente", "Paquete", "Usos", "Quedan", "Precio (Q)", "Método", "Vence", "Vendió", "Anulado", "Motivo anulación"],
      fila: (p: typeof paquetesVendidos.$inferSelect) => [
        p.id, p.dia, nombreCliente.get(p.clienteId) ?? p.clienteId, p.nombre, p.usosTotal, p.usosRestantes, q(p.precioCentavos), metodo(p.metodoPago),
        p.venceDia, nombre(p.vendidoPor), p.anulado ? "SÍ" : "NO", p.anuladoMotivo ?? "",
      ],
    },
    {
      pestana: "Citas",
      tabla: citas,
      encabezados: ["ID", "Día", "Hora", "Nombre", "Teléfono", "Placa", "Servicio", "Notas", "Estado", "ID lavado", "Registró"],
      fila: (x: typeof citas.$inferSelect) => [
        x.id, x.dia, x.hora, x.nombre, x.telefono ?? "", x.placa ?? "", x.servicio ?? "", x.notas ?? "", x.estado, x.lavadoId ?? "", nombre(x.creadoPor),
      ],
    },
  ] as const;

  const porMarcar: { tabla: (typeof tablas)[number]["tabla"]; ids: number[] }[] = [];
  let total = 0;
  for (const t of tablas) {
    const tabla = t.tabla as typeof inventarioItems; // todas tienen id, actualizado_en y respaldado_en
    const pendientes = await db
      .select()
      .from(tabla)
      .where(or(isNull(tabla.respaldadoEn), gt(tabla.actualizadoEn, tabla.respaldadoEn)))
      .orderBy(asc(tabla.id))
      .limit(2000);
    if (!pendientes.length) continue;
    if (!existentes.includes(t.pestana)) await hoja.crearPestanas([t.pestana]);
    await hoja.escribirVarios([{ range: rango(t.pestana, "A1"), values: [t.encabezados as unknown as unknown[]] }]);
    await upsertPorLlave(hoja, t.pestana, pendientes.map((x) => (t.fila as (y: unknown) => unknown[])(x)));
    porMarcar.push({ tabla: t.tabla, ids: pendientes.map((x) => x.id) });
    total += pendientes.length;
  }
  return {
    filas: total,
    async marcar(inicio: Date) {
      for (const m of porMarcar) {
        const tabla = m.tabla as typeof inventarioItems;
        for (let i = 0; i < m.ids.length; i += 90) {
          await db
            .update(tabla)
            .set({ respaldadoEn: inicio })
            .where(and(inArray(tabla.id, m.ids.slice(i, i + 90)), lte(tabla.actualizadoEn, inicio)));
        }
      }
    },
  };
}
