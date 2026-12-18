import { Hono } from "hono";
import { and, asc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { cierres, lavados, usuarios } from "../../db/schema";
import { calcularCierre, type LavadoParaCierre } from "../../shared/cierre";
import { esCentavosValido } from "../../shared/dinero";
import { diaGuatemala, esDiaValido, sumarDias } from "../../shared/fechas";
import type { MetodoPago } from "../../shared/tipos";
import { auditar, obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { conSesion, requiere } from "../sesion";
import { ahoraIso, ErrorApi, leerJson, textoOpcional } from "../util";

/**
 * Lavados que cuentan para el cierre de un día:
 * los cobrados ese día + los registrados ese día (para contar pendientes y anulados).
 */
export async function lavadosDelDia(db: Db, dia: string): Promise<LavadoParaCierre[]> {
  const lavador = alias(usuarios, "lavador");
  const filas = await db
    .select({
      totalCentavos: lavados.totalCentavos,
      estado: lavados.estado,
      metodoPago: lavados.metodoPago,
      lavadorId: lavados.lavadorId,
      lavador: lavador.nombre,
      anulado: lavados.anulado,
      diaCobro: lavados.diaCobro,
      diaNegocio: lavados.diaNegocio,
    })
    .from(lavados)
    .innerJoin(lavador, eq(lavador.id, lavados.lavadorId))
    .where(sql`${lavados.diaCobro} = ${dia} OR ${lavados.diaNegocio} = ${dia}`);
  return filas
    .map((f) => {
      // Un lavado registrado este día pero cobrado otro día no cuenta aquí como cobrado
      const cobradoEsteDia = f.diaCobro === dia;
      return {
        totalCentavos: f.totalCentavos,
        estado: cobradoEsteDia ? f.estado : f.estado === "entregado" ? "otro_dia" : f.estado,
        metodoPago: cobradoEsteDia ? (f.metodoPago as MetodoPago | null) : null,
        lavadorId: f.lavadorId,
        lavador: f.lavador,
        anulado: f.anulado,
      };
    })
    .filter((f) => f.estado !== "otro_dia");
}

export const rutasCierre = new Hono<AppEnv>()
  .use(conSesion)

  /** Vista previa del cierre de un día y el cierre guardado (si existe). */
  .get("/cierre", requiere("cierre:hacer"), async (c) => {
    const dia = c.req.query("dia") || diaGuatemala();
    if (!esDiaValido(dia)) throw new ErrorApi(400, "Fecha inválida");
    const db = obtenerDb(c.env);
    const [guardado] = await db
      .select({ c: cierres, cerradoPor: usuarios.nombre })
      .from(cierres)
      .innerJoin(usuarios, eq(usuarios.id, cierres.cerradoPor))
      .where(eq(cierres.diaNegocio, dia));
    const resumen = calcularCierre(await lavadosDelDia(db, dia));
    return c.json({
      dia,
      resumen,
      cierre: guardado ? { ...guardado.c, porLavador: JSON.parse(guardado.c.porLavador), cerradoPorNombre: guardado.cerradoPor } : null,
    });
  })

  /** Guardar (o rehacer) el cierre con el efectivo contado. */
  .post("/cierre", requiere("cierre:hacer"), async (c) => {
    const cuerpo = await leerJson<{ dia?: string; efectivoContadoCentavos?: number; notas?: string }>(c);
    const dia = cuerpo.dia ?? diaGuatemala();
    if (!esDiaValido(dia)) throw new ErrorApi(400, "Fecha inválida");
    if (dia > diaGuatemala()) throw new ErrorApi(400, "No se puede cerrar un día que no ha llegado");
    if (!esCentavosValido(cuerpo.efectivoContadoCentavos)) throw new ErrorApi(400, "Escribe el efectivo contado");
    const notas = textoOpcional(cuerpo.notas);
    const db = obtenerDb(c.env);
    const usuario = c.get("usuario");
    const r = calcularCierre(await lavadosDelDia(db, dia), cuerpo.efectivoContadoCentavos);
    const valores = {
      diaNegocio: dia,
      cantidadLavados: r.cantidadLavados,
      totalCentavos: r.totalCentavos,
      efectivoCentavos: r.porMetodo.efectivo,
      tarjetaCentavos: r.porMetodo.tarjeta,
      transferenciaCentavos: r.porMetodo.transferencia,
      efectivoContadoCentavos: r.efectivoContadoCentavos!,
      diferenciaCentavos: r.diferenciaCentavos!,
      porLavador: JSON.stringify(r.porLavador),
      notas,
      cerradoPor: usuario.id,
      actualizadoEn: ahoraIso(),
      respaldadoEn: null,
    };
    const [guardado] = await db
      .insert(cierres)
      .values(valores)
      .onConflictDoUpdate({ target: cierres.diaNegocio, set: valores })
      .returning();
    await auditar(db, usuario.id, "cierre_guardado", "cierre", guardado.id, {
      dia,
      total: r.totalCentavos,
      contado: r.efectivoContadoCentavos,
      diferencia: r.diferenciaCentavos,
    });
    return c.json({ resumen: r, cierre: { ...guardado, porLavador: r.porLavador } });
  })

  /** Totales cobrados por día en un rango (por defecto, últimos 14 días). */
  .get("/reportes", requiere("reportes:ver"), async (c) => {
    const hasta = c.req.query("hasta") || diaGuatemala();
    const desde = c.req.query("desde") || sumarDias(hasta, -13);
    if (!esDiaValido(desde) || !esDiaValido(hasta) || desde > hasta) throw new ErrorApi(400, "Rango inválido");
    const db = obtenerDb(c.env);
    const filas = await db
      .select({
        dia: lavados.diaCobro,
        cantidad: sql<number>`count(*)`,
        totalCentavos: sql<number>`coalesce(sum(${lavados.totalCentavos}), 0)`,
        efectivo: sql<number>`coalesce(sum(case when ${lavados.metodoPago} = 'efectivo' then ${lavados.totalCentavos} end), 0)`,
        tarjeta: sql<number>`coalesce(sum(case when ${lavados.metodoPago} = 'tarjeta' then ${lavados.totalCentavos} end), 0)`,
        transferencia: sql<number>`coalesce(sum(case when ${lavados.metodoPago} = 'transferencia' then ${lavados.totalCentavos} end), 0)`,
      })
      .from(lavados)
      .where(
        and(
          eq(lavados.anulado, false),
          isNotNull(lavados.diaCobro),
          gte(lavados.diaCobro, desde),
          lte(lavados.diaCobro, hasta),
        ),
      )
      .groupBy(lavados.diaCobro)
      .orderBy(asc(lavados.diaCobro));
    const cerrados = await db
      .select({ dia: cierres.diaNegocio, diferencia: cierres.diferenciaCentavos })
      .from(cierres)
      .where(and(gte(cierres.diaNegocio, desde), lte(cierres.diaNegocio, hasta)));
    const mapaCierres = new Map(cerrados.map((x) => [x.dia, x.diferencia]));
    return c.json({
      desde,
      hasta,
      dias: filas.map((f) => ({ ...f, cerrado: mapaCierres.has(f.dia!), diferenciaCentavos: mapaCierres.get(f.dia!) ?? null })),
    });
  });
