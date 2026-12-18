import { Hono } from "hono";
import { and, asc, eq } from "drizzle-orm";
import { precios, servicios, tiposVehiculo, usuarios } from "../../db/schema";
import { esCentavosValido } from "../../shared/dinero";
import { CATEGORIAS_SERVICIO, type Catalogo, type CategoriaServicio } from "../../shared/tipos";
import { auditar, obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { conSesion, requiere } from "../sesion";
import { ErrorApi, idDeRuta, leerJson, textoRequerido } from "../util";

export async function leerCatalogo(db: Db): Promise<Catalogo> {
  const [tipos, servs, ps] = await Promise.all([
    db.select().from(tiposVehiculo).orderBy(asc(tiposVehiculo.orden), asc(tiposVehiculo.id)),
    db.select().from(servicios).orderBy(asc(servicios.orden), asc(servicios.id)),
    db.select().from(precios),
  ]);
  const mapa: Catalogo["precios"] = {};
  for (const p of ps) (mapa[p.servicioId] ??= {})[p.tipoVehiculoId] = p.precioCentavos;
  return {
    tipos,
    servicios: servs.map((s) => ({ ...s, categoria: s.categoria as CategoriaServicio })),
    precios: mapa,
  };
}

function ordenValido(v: unknown): number | undefined {
  if (v === undefined) return undefined;
  if (!Number.isSafeInteger(v) || (v as number) < 0) throw new ErrorApi(400, "Orden inválido");
  return v as number;
}

export const rutasCatalogo = new Hono<AppEnv>()
  .use(conSesion)

  /** Catálogo y lista de lavadores (para registrar lavados). */
  .get("/", async (c) => {
    const db = obtenerDb(c.env);
    const lavadores = await db
      .select({ id: usuarios.id, nombre: usuarios.nombre })
      .from(usuarios)
      .where(eq(usuarios.activo, true))
      .orderBy(asc(usuarios.nombre));
    return c.json({ ...(await leerCatalogo(db)), lavadores });
  })

  // ---------- Solo dueño ----------
  .post("/tipos", requiere("catalogo:editar"), async (c) => {
    const b = await leerJson<{ nombre?: string; orden?: number }>(c);
    const db = obtenerDb(c.env);
    const [t] = await db
      .insert(tiposVehiculo)
      .values({ nombre: textoRequerido(b.nombre, "el nombre", 40), orden: ordenValido(b.orden) ?? 99 })
      .returning();
    await auditar(db, c.get("usuario").id, "tipo_creado", "tipo_vehiculo", t.id, { nombre: t.nombre });
    return c.json({ tipo: t }, 201);
  })

  .patch("/tipos/:id", requiere("catalogo:editar"), async (c) => {
    const id = idDeRuta(c);
    const b = await leerJson<{ nombre?: string; orden?: number; activo?: boolean }>(c);
    const cambios: Partial<typeof tiposVehiculo.$inferInsert> = {};
    if (b.nombre !== undefined) cambios.nombre = textoRequerido(b.nombre, "el nombre", 40);
    if (b.orden !== undefined) cambios.orden = ordenValido(b.orden);
    if (b.activo !== undefined) cambios.activo = Boolean(b.activo);
    if (!Object.keys(cambios).length) throw new ErrorApi(400, "Nada que cambiar");
    const db = obtenerDb(c.env);
    const [t] = await db.update(tiposVehiculo).set(cambios).where(eq(tiposVehiculo.id, id)).returning();
    if (!t) throw new ErrorApi(404, "No encontrado");
    await auditar(db, c.get("usuario").id, "tipo_editado", "tipo_vehiculo", id, cambios);
    return c.json({ tipo: t });
  })

  .post("/servicios", requiere("catalogo:editar"), async (c) => {
    const b = await leerJson<{ nombre?: string; categoria?: CategoriaServicio; orden?: number }>(c);
    if (!b.categoria || !CATEGORIAS_SERVICIO.includes(b.categoria)) throw new ErrorApi(400, "Categoría inválida");
    const db = obtenerDb(c.env);
    const [s] = await db
      .insert(servicios)
      .values({ nombre: textoRequerido(b.nombre, "el nombre", 60), categoria: b.categoria, orden: ordenValido(b.orden) ?? 99 })
      .returning();
    await auditar(db, c.get("usuario").id, "servicio_creado", "servicio", s.id, { nombre: s.nombre });
    return c.json({ servicio: s }, 201);
  })

  .patch("/servicios/:id", requiere("catalogo:editar"), async (c) => {
    const id = idDeRuta(c);
    const b = await leerJson<{ nombre?: string; categoria?: CategoriaServicio; orden?: number; activo?: boolean }>(c);
    const cambios: Partial<typeof servicios.$inferInsert> = {};
    if (b.nombre !== undefined) cambios.nombre = textoRequerido(b.nombre, "el nombre", 60);
    if (b.categoria !== undefined) {
      if (!CATEGORIAS_SERVICIO.includes(b.categoria)) throw new ErrorApi(400, "Categoría inválida");
      cambios.categoria = b.categoria;
    }
    if (b.orden !== undefined) cambios.orden = ordenValido(b.orden);
    if (b.activo !== undefined) cambios.activo = Boolean(b.activo);
    if (!Object.keys(cambios).length) throw new ErrorApi(400, "Nada que cambiar");
    const db = obtenerDb(c.env);
    const [s] = await db.update(servicios).set(cambios).where(eq(servicios.id, id)).returning();
    if (!s) throw new ErrorApi(404, "No encontrado");
    await auditar(db, c.get("usuario").id, "servicio_editado", "servicio", id, cambios);
    return c.json({ servicio: s });
  })

  /** Poner o quitar (precioCentavos = null) el precio de un servicio para un tipo de vehículo. */
  .put("/precios", requiere("catalogo:editar"), async (c) => {
    const b = await leerJson<{ servicioId?: number; tipoVehiculoId?: number; precioCentavos?: number | null }>(c);
    const servicioId = Number(b.servicioId);
    const tipoVehiculoId = Number(b.tipoVehiculoId);
    if (!Number.isSafeInteger(servicioId) || !Number.isSafeInteger(tipoVehiculoId)) throw new ErrorApi(400, "Datos inválidos");
    const db = obtenerDb(c.env);
    const [s] = await db.select({ id: servicios.id }).from(servicios).where(eq(servicios.id, servicioId));
    const [t] = await db.select({ id: tiposVehiculo.id }).from(tiposVehiculo).where(eq(tiposVehiculo.id, tipoVehiculoId));
    if (!s || !t) throw new ErrorApi(404, "Servicio o tipo no encontrado");
    const donde = and(eq(precios.servicioId, servicioId), eq(precios.tipoVehiculoId, tipoVehiculoId));
    const [anterior] = await db.select().from(precios).where(donde);
    if (b.precioCentavos === null) {
      await db.delete(precios).where(donde);
    } else {
      if (!esCentavosValido(b.precioCentavos) || b.precioCentavos > 10_000_000) throw new ErrorApi(400, "Precio inválido");
      await db
        .insert(precios)
        .values({ servicioId, tipoVehiculoId, precioCentavos: b.precioCentavos })
        .onConflictDoUpdate({ target: [precios.servicioId, precios.tipoVehiculoId], set: { precioCentavos: b.precioCentavos } });
    }
    await auditar(db, c.get("usuario").id, "precio_editado", "servicio", servicioId, {
      tipoVehiculoId,
      antes: anterior?.precioCentavos ?? null,
      despues: b.precioCentavos ?? null,
    });
    return c.json({ ok: true });
  });
