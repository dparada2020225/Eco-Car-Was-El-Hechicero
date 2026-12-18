import { Hono } from "hono";
import { and, asc, eq } from "drizzle-orm";
import { usuarios } from "../../db/schema";
import { estaBloqueado, esPinValido, registrarIntento, segundosRestantes } from "../../shared/bloqueo";
import type { Rol } from "../../shared/tipos";
import { verificarSecreto } from "../cripto";
import { auditar, obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import {
  autorizarDispositivo,
  cerrarSesion,
  conSesion,
  iniciarSesion,
  leerDispositivo,
  olvidarDispositivo,
  requiere,
  usuarioDeSesion,
} from "../sesion";
import { ErrorApi, leerJson } from "../util";

type FilaUsuario = typeof usuarios.$inferSelect;

/** Verifica un secreto aplicando el bloqueo de 5 intentos / 5 minutos. */
async function verificarConBloqueo(db: Db, u: FilaUsuario, correcto: () => Promise<boolean>) {
  const ahora = Date.now();
  const estado = { intentosFallidos: u.intentosFallidos, bloqueadoHasta: u.bloqueadoHasta };
  if (estaBloqueado(estado, ahora)) {
    const seg = segundosRestantes(estado, ahora);
    throw new ErrorApi(423, `Bloqueado por demasiados intentos. Espera ${Math.ceil(seg / 60)} min.`, { segundos: seg });
  }
  const ok = await correcto();
  const nuevo = registrarIntento(estado, ok, ahora);
  await db
    .update(usuarios)
    .set({ intentosFallidos: nuevo.intentosFallidos, bloqueadoHasta: nuevo.bloqueadoHasta })
    .where(eq(usuarios.id, u.id));
  if (!ok) {
    if (nuevo.recienBloqueado) {
      await auditar(db, u.id, "usuario_bloqueado", "usuario", u.id);
      throw new ErrorApi(423, "Demasiados intentos. Usuario bloqueado 5 minutos.", { segundos: 300 });
    }
    throw new ErrorApi(401, `Incorrecto. Te quedan ${nuevo.intentosRestantes} intentos.`, {
      intentosRestantes: nuevo.intentosRestantes,
    });
  }
}

export const rutasAuth = new Hono<AppEnv>()
  /** Estado inicial de la app: ¿tablet autorizada? ¿quién está en turno? */
  .get("/estado", async (c) => {
    const disp = await leerDispositivo(c);
    if (!disp) return c.json({ dispositivo: false, usuario: null, usuarios: [] });
    const db = obtenerDb(c.env);
    const lista = await db
      .select({ id: usuarios.id, nombre: usuarios.nombre, rol: usuarios.rol, pinHash: usuarios.pinHash })
      .from(usuarios)
      .where(eq(usuarios.activo, true))
      .orderBy(asc(usuarios.nombre));
    return c.json({
      dispositivo: true,
      usuario: await usuarioDeSesion(c),
      usuarios: lista.filter((u) => u.pinHash).map((u) => ({ id: u.id, nombre: u.nombre, rol: u.rol })),
    });
  })

  /** El dueño entra con correo y contraseña: autoriza esta tablet y abre su sesión. */
  .post("/dueno", async (c) => {
    const { correo, contrasena } = await leerJson<{ correo?: string; contrasena?: string }>(c);
    if (typeof correo !== "string" || typeof contrasena !== "string" || !correo || !contrasena) {
      throw new ErrorApi(400, "Escribe tu correo y contraseña");
    }
    const db = obtenerDb(c.env);
    const [u] = await db
      .select()
      .from(usuarios)
      .where(and(eq(usuarios.correo, correo.trim().toLowerCase()), eq(usuarios.rol, "dueno"), eq(usuarios.activo, true)));
    if (!u || !u.passwordHash) {
      // Igual calculamos un hash para no revelar si el correo existe por el tiempo de respuesta
      await verificarSecreto(contrasena, "pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
      throw new ErrorApi(401, "Correo o contraseña incorrectos");
    }
    await verificarConBloqueo(db, u, () => verificarSecreto(contrasena, u.passwordHash)).catch((e) => {
      if (e instanceof ErrorApi && e.status === 401) throw new ErrorApi(401, "Correo o contraseña incorrectos", e.extra);
      throw e;
    });
    const dispositivoId = await autorizarDispositivo(c, u.id);
    await iniciarSesion(c, u.id, dispositivoId);
    await auditar(db, u.id, "dispositivo_autorizado", "usuario", u.id, { dispositivo: dispositivoId });
    return c.json({ usuario: { id: u.id, nombre: u.nombre, rol: u.rol as Rol } });
  })

  /** Entrar con nombre + PIN (solo en tablet autorizada). */
  .post("/pin", async (c) => {
    const disp = await leerDispositivo(c);
    if (!disp) throw new ErrorApi(401, "Esta tablet no está autorizada", { codigo: "SIN_DISPOSITIVO" });
    const { usuarioId, pin } = await leerJson<{ usuarioId?: number; pin?: string }>(c);
    if (!Number.isSafeInteger(usuarioId) || !esPinValido(pin)) throw new ErrorApi(400, "PIN de 4 a 6 dígitos");
    const db = obtenerDb(c.env);
    const [u] = await db.select().from(usuarios).where(and(eq(usuarios.id, usuarioId!), eq(usuarios.activo, true)));
    if (!u || !u.pinHash) throw new ErrorApi(404, "Usuario no encontrado");
    await verificarConBloqueo(db, u, () => verificarSecreto(pin, u.pinHash));
    await iniciarSesion(c, u.id, disp.id);
    await auditar(db, u.id, "entrada_pin", "usuario", u.id);
    return c.json({ usuario: { id: u.id, nombre: u.nombre, rol: u.rol as Rol } });
  })

  .post("/salir", async (c) => {
    cerrarSesion(c);
    return c.json({ ok: true });
  })

  /** El dueño quita la autorización de esta tablet. */
  .post("/desautorizar", conSesion, requiere("dispositivo:administrar"), async (c) => {
    await auditar(obtenerDb(c.env), c.get("usuario").id, "dispositivo_desautorizado");
    olvidarDispositivo(c);
    return c.json({ ok: true });
  });
