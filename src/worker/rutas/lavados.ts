import { Hono } from "hono";
import { and, asc, count, eq, inArray, like, ne, or } from "drizzle-orm";
import { auditoria, lavadoItems, lavados, precios, servicios, tiposVehiculo, usuarios } from "../../db/schema";
import { calcularTotal, calcularVuelto, esCentavosValido, formatearQ } from "../../shared/dinero";
import { diaGuatemala, esDiaValido } from "../../shared/fechas";
import { puede } from "../../shared/permisos";
import { esPlacaValida, normalizarPlaca } from "../../shared/placa";
import { ESTADOS, estadoAnterior, METODOS_PAGO, siguienteEstado, type Estado, type MetodoPago } from "../../shared/tipos";
import { cargarLavado, cargarLavados } from "../consultas";
import { auditar, obtenerDb } from "../db";
import type { AppEnv } from "../env";
import { conSesion, requiere } from "../sesion";
import { ahoraIso, ErrorApi, idDeRuta, leerJson, textoOpcional, textoRequerido } from "../util";

export const rutasLavados = new Hono<AppEnv>()
  .use(conSesion)

  /** Tablero: lo que sigue en proceso + lo entregado hoy. */
  .get("/tablero", requiere("lavado:ver"), async (c) => {
    const db = obtenerDb(c.env);
    const hoy = diaGuatemala();
    const lista = await cargarLavados(
      db,
      and(eq(lavados.anulado, false), or(ne(lavados.estado, "entregado"), eq(lavados.diaCobro, hoy))),
    );
    const entregados = lista.filter((l) => l.estado === "entregado");
    const pendientes = lista.filter((l) => l.estado !== "entregado");
    return c.json({
      dia: hoy,
      lavados: lista,
      cobradoHoyCentavos: entregados.reduce((s, l) => s + l.totalCentavos, 0),
      entregadosHoy: entregados.length,
      porCobrarCentavos: pendientes.reduce((s, l) => s + l.totalCentavos, 0),
    });
  })

  /** Historial: por placa (parcial) o por día. Incluye anulados. */
  .get("/historial", requiere("historial:ver"), async (c) => {
    const placa = normalizarPlaca(c.req.query("placa") ?? "");
    const dia = c.req.query("dia") ?? "";
    if (!placa && !dia) throw new ErrorApi(400, "Busca por placa o por fecha");
    if (dia && !esDiaValido(dia)) throw new ErrorApi(400, "Fecha inválida");
    const filtros = [];
    if (placa) filtros.push(like(lavados.placa, `%${placa}%`));
    if (dia) filtros.push(or(eq(lavados.diaNegocio, dia), eq(lavados.diaCobro, dia)));
    const lista = await cargarLavados(obtenerDb(c.env), and(...filtros), 200);
    return c.json({ lavados: lista });
  })

  /** Último lavado de una placa, para sugerir el servicio. */
  .get("/placa/:placa", requiere("lavado:ver"), async (c) => {
    const placa = normalizarPlaca(c.req.param("placa"));
    if (!esPlacaValida(placa)) return c.json({ ultimo: null, visitas: 0 });
    const db = obtenerDb(c.env);
    const [ultimo] = await cargarLavados(db, and(eq(lavados.placa, placa), eq(lavados.anulado, false)), 1);
    const [{ n }] = await db
      .select({ n: count() })
      .from(lavados)
      .where(and(eq(lavados.placa, placa), eq(lavados.anulado, false)));
    return c.json({ ultimo: ultimo ?? null, visitas: n });
  })

  .get("/:id", requiere("lavado:ver"), async (c) => {
    const l = await cargarLavado(obtenerDb(c.env), idDeRuta(c));
    if (!l) throw new ErrorApi(404, "Lavado no encontrado");
    return c.json({ lavado: l });
  })

  /** Registrar un lavado nuevo. Los precios se toman del catálogo en el servidor. */
  .post("/", requiere("lavado:crear"), async (c) => {
    const cuerpo = await leerJson<{
      placa?: string;
      tipoVehiculoId?: number;
      servicioIds?: number[];
      lavadorId?: number;
      notas?: string;
    }>(c);
    const placa = normalizarPlaca(textoRequerido(cuerpo.placa, "la placa", 20));
    if (!esPlacaValida(placa)) throw new ErrorApi(400, "Placa inválida");
    const tipoId = Number(cuerpo.tipoVehiculoId);
    const lavadorId = Number(cuerpo.lavadorId);
    const ids = Array.isArray(cuerpo.servicioIds) ? [...new Set(cuerpo.servicioIds.map(Number))] : [];
    if (!ids.length) throw new ErrorApi(400, "Escoge al menos un servicio");
    const notas = textoOpcional(cuerpo.notas);
    const db = obtenerDb(c.env);

    const [tipo] = await db
      .select()
      .from(tiposVehiculo)
      .where(and(eq(tiposVehiculo.id, tipoId), eq(tiposVehiculo.activo, true)));
    if (!tipo) throw new ErrorApi(400, "Escoge el tipo de vehículo");

    const [lav] = await db
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(and(eq(usuarios.id, lavadorId), eq(usuarios.activo, true)));
    if (!lav) throw new ErrorApi(400, "Escoge quién lo lava");

    const filas = await db
      .select({
        id: servicios.id,
        nombre: servicios.nombre,
        categoria: servicios.categoria,
        orden: servicios.orden,
        precio: precios.precioCentavos,
      })
      .from(servicios)
      .leftJoin(precios, and(eq(precios.servicioId, servicios.id), eq(precios.tipoVehiculoId, tipoId)))
      .where(and(inArray(servicios.id, ids), eq(servicios.activo, true)))
      .orderBy(asc(servicios.orden));
    if (filas.length !== ids.length) throw new ErrorApi(400, "Hay un servicio que ya no existe");
    if (filas.filter((f) => f.categoria === "principal").length > 1) {
      throw new ErrorApi(400, "Escoge solo un servicio principal");
    }
    const sinPrecio = filas.find((f) => f.precio === null);
    if (sinPrecio) throw new ErrorApi(400, `"${sinPrecio.nombre}" no tiene precio para ${tipo.nombre}`);

    const items = filas.map((f) => ({
      servicioId: f.id,
      nombre: f.nombre,
      precioCentavos: f.precio!,
      esExtra: f.categoria === "extra",
    }));
    const total = calcularTotal(items);
    const usuario = c.get("usuario");

    const [nuevo] = await db
      .insert(lavados)
      .values({
        placa,
        tipoVehiculoId: tipoId,
        lavadorId,
        registradoPor: usuario.id,
        estado: "en_espera",
        totalCentavos: total,
        diaNegocio: diaGuatemala(),
        notas,
      })
      .returning({ id: lavados.id });
    await db.batch([
      db.insert(lavadoItems).values(items.map((i) => ({ ...i, lavadoId: nuevo.id }))),
      db.insert(auditoria).values({
        usuarioId: usuario.id,
        accion: "lavado_creado",
        entidad: "lavado",
        entidadId: nuevo.id,
        detalle: JSON.stringify({ placa, total }),
      }),
    ]);
    return c.json({ lavado: await cargarLavado(db, nuevo.id) }, 201);
  })

  /**
   * Cambiar estado: solo un paso adelante o atrás.
   * Para pasar a "entregado" hay que cobrar (método de pago y, si es efectivo, con cuánto pagó).
   */
  .post("/:id/estado", requiere("lavado:estado"), async (c) => {
    const id = idDeRuta(c);
    const cuerpo = await leerJson<{
      estado?: Estado;
      desde?: Estado;
      pago?: { metodo?: MetodoPago; pagadoConCentavos?: number };
    }>(c);
    const destino = cuerpo.estado;
    if (!destino || !ESTADOS.includes(destino)) throw new ErrorApi(400, "Estado inválido");
    const db = obtenerDb(c.env);
    const usuario = c.get("usuario");
    const [l] = await db.select().from(lavados).where(eq(lavados.id, id));
    if (!l) throw new ErrorApi(404, "Lavado no encontrado");
    if (l.anulado) throw new ErrorApi(409, "Este lavado está anulado");
    const actual = l.estado as Estado;
    // Si dos personas tocan la misma tarjeta, la segunda recibe un aviso en vez de saltarse un estado.
    if (cuerpo.desde && cuerpo.desde !== actual) throw new ErrorApi(409, "Alguien más ya movió este lavado");

    const avanza = siguienteEstado(actual) === destino;
    const regresa = estadoAnterior(actual) === destino;
    if (!avanza && !regresa) throw new ErrorApi(400, "Solo se puede mover un paso a la vez");

    let cambios: Partial<typeof lavados.$inferInsert> = { estado: destino, actualizadoEn: ahoraIso() };
    let detalle: Record<string, unknown> = { de: actual, a: destino };

    if (destino === "entregado") {
      if (!puede(usuario.rol, "lavado:cobrar")) throw new ErrorApi(403, "No tienes permiso para cobrar");
      const metodo = cuerpo.pago?.metodo;
      if (!metodo || !METODOS_PAGO.includes(metodo)) throw new ErrorApi(400, "Escoge el método de pago");
      let pagadoCon = l.totalCentavos;
      let vuelto = 0;
      if (metodo === "efectivo") {
        const p = cuerpo.pago?.pagadoConCentavos;
        if (!esCentavosValido(p)) throw new ErrorApi(400, "Escribe con cuánto pagó");
        const r = calcularVuelto(l.totalCentavos, p);
        if (!r.ok) throw new ErrorApi(400, `Faltan ${formatearQ(r.faltanCentavos)}`);
        pagadoCon = p;
        vuelto = r.vueltoCentavos;
      }
      const ahora = new Date();
      cambios = {
        ...cambios,
        metodoPago: metodo,
        pagadoConCentavos: pagadoCon,
        vueltoCentavos: vuelto,
        cobradoPor: usuario.id,
        entregadoEn: ahora.toISOString(),
        diaCobro: diaGuatemala(ahora),
      };
      detalle = { ...detalle, metodo, total: l.totalCentavos, pagadoCon, vuelto };
    } else if (actual === "entregado") {
      // Deshacer un cobro solo lo puede hacer el dueño
      if (!puede(usuario.rol, "lavado:revertir-cobro")) {
        throw new ErrorApi(403, "Solo el dueño puede regresar un lavado ya cobrado");
      }
      cambios = {
        ...cambios,
        metodoPago: null,
        pagadoConCentavos: null,
        vueltoCentavos: null,
        cobradoPor: null,
        entregadoEn: null,
        diaCobro: null,
      };
      detalle = { ...detalle, cobroRevertido: { metodo: l.metodoPago, total: l.totalCentavos } };
    }

    const res = await db
      .update(lavados)
      .set(cambios)
      .where(and(eq(lavados.id, id), eq(lavados.estado, actual), eq(lavados.anulado, false)))
      .returning({ id: lavados.id });
    if (!res.length) throw new ErrorApi(409, "Alguien más ya movió este lavado");
    await auditar(db, usuario.id, "lavado_estado", "lavado", id, detalle);
    return c.json({ lavado: await cargarLavado(db, id) });
  })

  /** Anular (no se borra nunca). Solo el dueño. */
  .post("/:id/anular", requiere("lavado:anular"), async (c) => {
    const id = idDeRuta(c);
    const { motivo } = await leerJson<{ motivo?: string }>(c);
    const texto = textoRequerido(motivo, "el motivo", 200);
    if (texto.length < 3) throw new ErrorApi(400, "Escribe un motivo más claro");
    const db = obtenerDb(c.env);
    const usuario = c.get("usuario");
    const res = await db
      .update(lavados)
      .set({
        anulado: true,
        anuladoMotivo: texto,
        anuladoPor: usuario.id,
        anuladoEn: ahoraIso(),
        actualizadoEn: ahoraIso(),
        // Para que el respaldo agregue la fila con la anulación
        respaldadoEn: null,
      })
      .where(and(eq(lavados.id, id), eq(lavados.anulado, false)))
      .returning({ id: lavados.id });
    if (!res.length) throw new ErrorApi(404, "Lavado no encontrado o ya anulado");
    await auditar(db, usuario.id, "lavado_anulado", "lavado", id, { motivo: texto });
    return c.json({ lavado: await cargarLavado(db, id) });
  });
