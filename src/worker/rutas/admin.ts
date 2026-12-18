import { Hono } from "hono";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { respaldos, usuarios } from "../../db/schema";
import { esPinValido } from "../../shared/bloqueo";
import { ROLES, type Rol } from "../../shared/tipos";
import { hashSecreto } from "../cripto";
import { auditar, obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { ejecutarRespaldo, respaldoConfigurado } from "../respaldo";
import { conSesion, requiere } from "../sesion";
import { ErrorApi, idDeRuta, leerJson, textoRequerido } from "../util";

async function otrosDuenosActivos(db: Db, excepto: number) {
  const r = await db
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(and(eq(usuarios.rol, "dueno"), eq(usuarios.activo, true), ne(usuarios.id, excepto)));
  return r.length;
}

export const rutasAdmin = new Hono<AppEnv>()
  .use(conSesion)

  .get("/usuarios", requiere("usuarios:editar"), async (c) => {
    const lista = await obtenerDb(c.env).select().from(usuarios).orderBy(desc(usuarios.activo), asc(usuarios.nombre));
    const ahora = Date.now();
    return c.json({
      usuarios: lista.map((u) => ({
        id: u.id,
        nombre: u.nombre,
        rol: u.rol,
        correo: u.correo,
        activo: u.activo,
        tienePin: Boolean(u.pinHash),
        bloqueado: u.bloqueadoHasta !== null && u.bloqueadoHasta > ahora,
      })),
    });
  })

  .post("/usuarios", requiere("usuarios:editar"), async (c) => {
    const b = await leerJson<{ nombre?: string; rol?: Rol; pin?: string }>(c);
    const nombre = textoRequerido(b.nombre, "el nombre", 40);
    const rol = b.rol ?? "colaborador";
    if (!ROLES.includes(rol)) throw new ErrorApi(400, "Rol inválido");
    if (!esPinValido(b.pin)) throw new ErrorApi(400, "El PIN debe tener de 4 a 6 dígitos");
    const db = obtenerDb(c.env);
    const [u] = await db
      .insert(usuarios)
      .values({ nombre, rol, pinHash: await hashSecreto(b.pin) })
      .returning({ id: usuarios.id });
    await auditar(db, c.get("usuario").id, "usuario_creado", "usuario", u.id, { nombre, rol });
    return c.json({ id: u.id }, 201);
  })

  .patch("/usuarios/:id", requiere("usuarios:editar"), async (c) => {
    const id = idDeRuta(c);
    const b = await leerJson<{ nombre?: string; rol?: Rol; activo?: boolean; pin?: string; desbloquear?: boolean }>(c);
    const db = obtenerDb(c.env);
    const [u] = await db.select().from(usuarios).where(eq(usuarios.id, id));
    if (!u) throw new ErrorApi(404, "Usuario no encontrado");
    const cambios: Partial<typeof usuarios.$inferInsert> = {};
    if (b.nombre !== undefined) cambios.nombre = textoRequerido(b.nombre, "el nombre", 40);
    if (b.rol !== undefined) {
      if (!ROLES.includes(b.rol)) throw new ErrorApi(400, "Rol inválido");
      cambios.rol = b.rol;
    }
    if (b.activo !== undefined) cambios.activo = Boolean(b.activo);
    const dejaDeSerDueno = u.rol === "dueno" && u.activo && (cambios.rol === "colaborador" || cambios.activo === false);
    if (dejaDeSerDueno && (await otrosDuenosActivos(db, id)) === 0) {
      throw new ErrorApi(400, "Debe quedar al menos un dueño activo");
    }
    if (b.pin !== undefined) {
      if (!esPinValido(b.pin)) throw new ErrorApi(400, "El PIN debe tener de 4 a 6 dígitos");
      cambios.pinHash = await hashSecreto(b.pin);
    }
    if (b.desbloquear || b.pin !== undefined) {
      cambios.intentosFallidos = 0;
      cambios.bloqueadoHasta = null;
    }
    if (!Object.keys(cambios).length) throw new ErrorApi(400, "Nada que cambiar");
    await db.update(usuarios).set(cambios).where(eq(usuarios.id, id));
    const { pinHash, ...visible } = cambios;
    await auditar(db, c.get("usuario").id, "usuario_editado", "usuario", id, { ...visible, pinCambiado: Boolean(pinHash) });
    return c.json({ ok: true });
  })

  .get("/respaldo", requiere("respaldo:ejecutar"), async (c) => {
    const db = obtenerDb(c.env);
    const [ultimo] = await db.select().from(respaldos).orderBy(desc(respaldos.id)).limit(1);
    const [ultimoOk] = await db.select().from(respaldos).where(eq(respaldos.ok, true)).orderBy(desc(respaldos.id)).limit(1);
    return c.json({ configurado: respaldoConfigurado(c.env), ultimo: ultimo ?? null, ultimoExitoso: ultimoOk ?? null });
  })

  .post("/respaldo", requiere("respaldo:ejecutar"), async (c) => {
    const resultado = await ejecutarRespaldo(c.env, "manual");
    await auditar(obtenerDb(c.env), c.get("usuario").id, "respaldo_manual", "respaldo", resultado.id, { ok: resultado.ok });
    return resultado.ok
      ? c.json({ respaldo: resultado })
      : c.json({ error: `El respaldo falló: ${resultado.mensaje}`, respaldo: resultado }, 502);
  });
