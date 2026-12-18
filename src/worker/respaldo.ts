import { and, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { cierres, lavados, respaldos, usuarios } from "../db/schema";
import { diaGuatemala, fechaHoraGT } from "../shared/fechas";
import { NOMBRE_CATEGORIA, NOMBRE_ESTADO, NOMBRE_METODO, type Estado, type MetodoPago } from "../shared/tipos";
import { cargarLavados } from "./consultas";
import { obtenerDb, type Db } from "./db";
import type { Env } from "./env";
import { HojaGoogle, obtenerTokenAcceso, type Celda } from "./google";
import { leerCatalogo } from "./rutas/catalogo";

export const PESTANAS = {
  lavados: "Lavados",
  detalle: "Detalle",
  cierres: "Cierres",
  catalogo: "Catálogo",
} as const;

const ENCABEZADOS = {
  lavados: ["Clave", "ID", "Día", "Registrado", "Placa", "Tipo", "Servicios", "Lavador", "Estado", "Total (Q)", "Método de pago", "Pagó con (Q)", "Vuelto (Q)", "Entregado", "Anulado", "Motivo anulación", "Anulado por", "Notas"],
  detalle: ["Clave", "Lavado ID", "Día", "Placa", "Servicio", "Extra", "Precio (Q)"],
  cierres: ["Clave", "Día", "Lavados", "Total (Q)", "Efectivo (Q)", "Tarjeta (Q)", "Transferencia (Q)", "Efectivo contado (Q)", "Diferencia (Q)", "Por lavador", "Cerrado por", "Fecha del cierre", "Notas"],
};

const q = (centavos: number | null | undefined) => (centavos === null || centavos === undefined ? null : centavos / 100);

export function respaldoConfigurado(env: Env): boolean {
  return Boolean(env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_PRIVATE_KEY && env.SHEETS_RESPALDO_ID);
}

/**
 * Lavados pendientes de respaldar: ya terminados (entregados o anulados) o de días anteriores.
 * Los que siguen en proceso esperan al siguiente respaldo.
 */
async function lavadosPendientes(db: Db, hoy: string) {
  return cargarLavados(
    db,
    and(
      isNull(lavados.respaldadoEn),
      or(eq(lavados.estado, "entregado"), eq(lavados.anulado, true), lt(lavados.diaNegocio, hoy)),
    ),
    2000,
  );
}

export async function ejecutarRespaldo(env: Env, origen: "cron" | "manual") {
  const db = obtenerDb(env);
  const iniciadoEn = new Date().toISOString();
  const [registro] = await db.insert(respaldos).values({ origen, iniciadoEn }).returning({ id: respaldos.id });
  const resultado = { id: registro.id, ok: false, mensaje: "", lavados: 0, detalles: 0, cierres: 0, terminadoEn: "" };

  try {
    if (!respaldoConfigurado(env)) {
      throw new Error("Faltan los secretos de Google (GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, SHEETS_RESPALDO_ID)");
    }
    const token = await obtenerTokenAcceso(env.GOOGLE_SERVICE_ACCOUNT_EMAIL!, env.GOOGLE_PRIVATE_KEY!);
    const hoja = new HojaGoogle(token, env.SHEETS_RESPALDO_ID!);

    const existentes = await hoja.pestanas();
    await hoja.crearPestanas(Object.values(PESTANAS).filter((p) => !existentes.includes(p)));

    const hoy = diaGuatemala();
    const ahoraIso = new Date().toISOString();

    // ---- Lavados y Detalle (se agregan; la columna Clave evita duplicados) ----
    const pendientes = await lavadosPendientes(db, hoy);
    const [clavesLav, clavesDet] = await Promise.all([hoja.columnaA(PESTANAS.lavados), hoja.columnaA(PESTANAS.detalle)]);
    const yaLav = new Set(clavesLav);
    const yaDet = new Set(clavesDet);

    const filasLav: Celda[][] = [];
    const filasDet: Celda[][] = [];
    for (const l of [...pendientes].sort((x, y) => x.id - y.id)) {
      // Si se anula después de respaldado, se agrega otra fila con la clave "<id>-A"
      const clave = l.anulado ? `${l.id}-A` : String(l.id);
      if (!yaLav.has(clave)) {
        filasLav.push([
          clave, l.id, l.diaNegocio, fechaHoraGT(l.creadoEn), l.placa, l.tipoVehiculo,
          l.items.map((i) => i.nombre).join(", "), l.lavador, NOMBRE_ESTADO[l.estado as Estado],
          q(l.totalCentavos), l.metodoPago ? NOMBRE_METODO[l.metodoPago as MetodoPago] : null,
          q(l.pagadoConCentavos), q(l.vueltoCentavos), l.entregadoEn ? fechaHoraGT(l.entregadoEn) : null,
          l.anulado ? "Sí" : "No", l.anuladoMotivo, l.anuladoPor, l.notas,
        ]);
      }
      for (const i of l.items) {
        const claveItem = String(i.id);
        if (!yaDet.has(claveItem)) {
          filasDet.push([claveItem, l.id, l.diaNegocio, l.placa, i.nombre, i.esExtra ? "Sí" : "No", q(i.precioCentavos)]);
          yaDet.add(claveItem);
        }
      }
    }
    if (!clavesLav.length) filasLav.unshift(ENCABEZADOS.lavados);
    if (!clavesDet.length) filasDet.unshift(ENCABEZADOS.detalle);
    await hoja.agregar(PESTANAS.lavados, filasLav);
    await hoja.agregar(PESTANAS.detalle, filasDet);
    if (pendientes.length) {
      const ids = pendientes.map((l) => l.id);
      for (let i = 0; i < ids.length; i += 90) {
        await db.update(lavados).set({ respaldadoEn: ahoraIso }).where(inArray(lavados.id, ids.slice(i, i + 90)));
      }
    }

    // ---- Cierres (se agregan; si se rehace un cierre, entra como fila nueva) ----
    const cierresPend = await db
      .select({ c: cierres, cerradoPor: usuarios.nombre })
      .from(cierres)
      .innerJoin(usuarios, eq(usuarios.id, cierres.cerradoPor))
      .where(isNull(cierres.respaldadoEn))
      .orderBy(cierres.diaNegocio);
    const clavesCie = await hoja.columnaA(PESTANAS.cierres);
    const yaCie = new Set(clavesCie);
    const filasCie: Celda[][] = [];
    for (const { c, cerradoPor } of cierresPend) {
      const clave = `${c.diaNegocio}@${c.actualizadoEn}`;
      if (yaCie.has(clave)) continue;
      const porLavador = (JSON.parse(c.porLavador) as { lavador: string; cantidad: number; totalCentavos: number }[])
        .map((x) => `${x.lavador}: ${x.cantidad} (Q${(x.totalCentavos / 100).toFixed(2)})`)
        .join("; ");
      filasCie.push([
        clave, c.diaNegocio, c.cantidadLavados, q(c.totalCentavos), q(c.efectivoCentavos), q(c.tarjetaCentavos),
        q(c.transferenciaCentavos), q(c.efectivoContadoCentavos), q(c.diferenciaCentavos), porLavador, cerradoPor,
        fechaHoraGT(c.actualizadoEn), c.notas,
      ]);
    }
    if (!clavesCie.length) filasCie.unshift(ENCABEZADOS.cierres);
    await hoja.agregar(PESTANAS.cierres, filasCie);
    if (cierresPend.length) {
      await db
        .update(cierres)
        .set({ respaldadoEn: ahoraIso })
        .where(inArray(cierres.id, cierresPend.map((x) => x.c.id)));
    }

    // ---- Catálogo (se reescribe completo) ----
    const cat = await leerCatalogo(db);
    const filasCat: Celda[][] = [["Servicio", "Categoría", "Activo", ...cat.tipos.map((t) => `${t.nombre} (Q)${t.activo ? "" : " [inactivo]"}`)]];
    for (const s of cat.servicios) {
      filasCat.push([s.nombre, NOMBRE_CATEGORIA[s.categoria], s.activo ? "Sí" : "No", ...cat.tipos.map((t) => q(cat.precios[s.id]?.[t.id]))]);
    }
    filasCat.push([], [`Actualizado: ${fechaHoraGT(ahoraIso)}`]);
    await hoja.reescribir(PESTANAS.catalogo, filasCat);

    resultado.ok = true;
    resultado.lavados = filasLav.length - (clavesLav.length ? 0 : 1);
    resultado.detalles = filasDet.length - (clavesDet.length ? 0 : 1);
    resultado.cierres = filasCie.length - (clavesCie.length ? 0 : 1);
    resultado.mensaje = `Respaldo completo: ${resultado.lavados} lavados, ${resultado.detalles} detalles, ${resultado.cierres} cierres`;
  } catch (e) {
    resultado.mensaje = e instanceof Error ? e.message : String(e);
    console.error("Respaldo falló:", resultado.mensaje);
  }

  resultado.terminadoEn = new Date().toISOString();
  await db
    .update(respaldos)
    .set({
      ok: resultado.ok,
      mensaje: resultado.mensaje.slice(0, 500),
      terminadoEn: resultado.terminadoEn,
      lavados: resultado.lavados,
      detalles: resultado.detalles,
      cierres: resultado.cierres,
    })
    .where(eq(respaldos.id, registro.id));
  return resultado;
}

