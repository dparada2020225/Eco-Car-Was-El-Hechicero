import { Hono, type Context } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { usuarios } from "../../db/schema";
import { verificarSecreto } from "../../shared/contrasena";
import { esPinValido } from "../../shared/pin";
import {
  autorizarDispositivo,
  cerrarSesion,
  conDispositivo,
  conSesion,
  iniciarSesion,
  leerDispositivo,
  leerSesion,
  olvidarDispositivo,
  renovarTrasCambio,
  requiere,
  sesionInactiva,
} from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb } from "../db";
import { conGoogle, duenoDeGoogle, identidadDeVuelta, irAGoogle } from "../google";
import { apartarIntento, limpiarIntentos } from "../intentos";
import { confirmarDosPasos, estadoDosPasos, gastarCodigo, iniciarDosPasos, pasoElLimite, quitarDosPasos, siHayTabla } from "../seguridad";
import type { AppEnv } from "../env";
import { HASH_FALSO, usuarioPublico, validacion } from "./util";
import { leerModulos } from "../modulos";

export const acceso = new Hono<AppEnv>();

/** ¿Esta tablet está autorizada? ¿Hay alguien en turno? */
acceso.get("/estado", async (c) => {
  const dispositivo = await leerDispositivo(c);
  if (!dispositivo) return c.json({ dispositivo: false, usuario: null, google: conGoogle(c.env) });
  const sesion = await leerSesion(c, dispositivo);
  if (!sesion) return c.json({ dispositivo: true, usuario: null });
  const { usuario } = sesion;
  if (await sesionInactiva(c, sesion.carga, usuario.rol)) {
    cerrarSesion(c);
    return c.json({ dispositivo: true, usuario: null, motivo: "inactividad" });
  }
  const db = obtenerDb(c.env.DB);
  const modulos = await leerModulos(db, c.env.DB);
  return c.json({ dispositivo: true, usuario: usuarioPublico(usuario), turnoHasta: sesion.carga.exp, modulos, google: conGoogle(c.env) });
});

const DEMASIADOS = "Demasiados intentos. Espera unos minutos y prueba de nuevo.";

/** El dueño autoriza esta tablet con su correo y contraseña, y su código si tiene los dos pasos (cookie de 90 días). */
acceso.post(
  "/autorizar",
  zValidator(
    "json",
    z.object({ correo: z.string().trim().toLowerCase().email(), contrasena: z.string().min(1).max(200), codigo: z.string().trim().max(20).optional() }),
    validacion,
  ),
  async (c) => {
    if (await pasoElLimite(c, "autorizar", 20, 15 * 60_000)) return c.json({ error: DEMASIADOS }, 429);
    const { correo, contrasena, codigo } = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const dueno = await db.query.usuarios.findFirst({
      where: and(eq(usuarios.correo, correo), eq(usuarios.rol, "dueno"), eq(usuarios.activo, true)),
    });
    const error = { error: "Correo o contraseña incorrectos." };
    if (!dueno || !dueno.contrasenaHash) {
      // Igual calculamos un hash para no revelar si el correo existe por el tiempo de respuesta
      await verificarSecreto(contrasena, HASH_FALSO);
      return c.json(error, 401);
    }
    const turno = await apartarIntento(db, dueno.id, Date.now());
    if (!turno.permitido) return c.json({ error: DEMASIADOS, bloqueadoHasta: turno.bloqueadoHasta }, 429);
    const claveBien = await verificarSecreto(contrasena, dueno.contrasenaHash);
    const pideCodigo = claveBien && (await estadoDosPasos(c, dueno.id)).activo;
    if (pideCodigo && !codigo) {
      // El intento queda gastado: si se devolviera aquí, se podrían probar códigos sin límite
      return c.json({ error: "Escribe el código de tu app de verificación.", codigo: "falta_codigo" }, 401);
    }
    if (!claveBien || (pideCodigo && !(await gastarCodigo(c, dueno.id, codigo ?? "")))) {
      await auditar(db, dueno.id, turno.bloqueadoHasta ? "pin_bloqueado" : "autorizar_dispositivo_fallido", "usuario", dueno.id);
      if (turno.bloqueadoHasta) return c.json({ error: DEMASIADOS, bloqueadoHasta: turno.bloqueadoHasta }, 429);
      return c.json(claveBien ? { error: "Ese código no es válido o ya se usó.", codigo: "falta_codigo" } : error, 401);
    }
    await limpiarIntentos(db, dueno.id);
    const dispositivoId = await autorizarDispositivo(c, dueno);
    // El dueño queda autorizado y además ya en turno (no tiene que poner su PIN otra vez)
    await iniciarSesion(c, dueno, dispositivoId);
    await auditar(db, dueno.id, "autorizar_dispositivo", "dispositivo", dispositivoId, {
      agente: c.req.header("user-agent")?.slice(0, 200),
    });
    return c.json({ ok: true, usuario: usuarioPublico(dueno) });
  },
);

// ───────── Entrar con Google ─────────
acceso.get("/google", async (c) => {
  if (await pasoElLimite(c, "google", 30, 15 * 60_000)) return c.redirect("/autorizar?google=espera");
  return c.redirect((await irAGoogle(c)) ?? "/autorizar?google=error");
});

acceso.get("/google/vuelta", async (c) => {
  if (c.req.query("error")) return c.redirect("/autorizar?google=cancelado");
  const quien = await identidadDeVuelta(c);
  if (!quien) return c.redirect("/autorizar?google=error");
  const db = obtenerDb(c.env.DB);
  // Si todavía no se corrió la migración 0007, Google no entra pero la contraseña sigue sirviendo
  const dueno = await siHayTabla(duenoDeGoogle(c, quien), undefined);
  if (dueno === undefined) return c.redirect("/autorizar?google=error");
  if (!dueno) return c.redirect("/autorizar?google=sin_permiso");
  // Ya entró con Google: su contraseña y sus dos pasos sobran, así que se borran (Google pone el segundo paso)
  if (dueno.contrasenaHash) {
    await db.update(usuarios).set({ contrasenaHash: null }).where(eq(usuarios.id, dueno.id));
    await quitarDosPasos(c, dueno.id);
    await auditar(db, dueno.id, "quitar_contrasena", "usuario", dueno.id);
  }
  const actual = { ...dueno, contrasenaHash: null };
  const dispositivoId = await autorizarDispositivo(c, actual);
  await iniciarSesion(c, actual, dispositivoId);
  await auditar(db, dueno.id, "autorizar_dispositivo", "dispositivo", dispositivoId, {
    con: "google",
    agente: c.req.header("user-agent")?.slice(0, 200),
  });
  return c.redirect("/");
});

/** Para una tablet perdida: cierra todas las que autorizó este dueño, menos la que está usando. */
acceso.post("/cerrar-tablets", conSesion, requiere("autorizar_dispositivo"), async (c) => {
  const yo = c.get("usuario");
  await auditar(obtenerDb(c.env.DB), yo.id, "cerrar_tablets", "usuario", yo.id);
  await renovarTrasCambio(c, yo);
  return c.json({ ok: true });
});

// ───────── Verificación en dos pasos (cada dueño la suya) ─────────
acceso.get("/dos-pasos", conSesion, requiere("autorizar_dispositivo"), async (c) => {
  const yo = c.get("usuario");
  // Sin contraseña no hacen falta: entra con Google, que pone los suyos
  return c.json(yo.contrasenaHash ? await estadoDosPasos(c, yo.id) : { disponible: false, activo: false, respaldos: 0 });
});

const conContrasena = z.object({ contrasena: z.string().min(1).max(200) });

/** Vuelve a pedir la contraseña: con solo el PIN en una tablet no se pueden cambiar los dos pasos. */
async function contrasenaCorrecta(c: Context<AppEnv>, contrasena: string) {
  const db = obtenerDb(c.env.DB);
  const yo = c.get("usuario");
  const turno = await apartarIntento(db, yo.id, Date.now());
  if (!turno.permitido || !(await verificarSecreto(contrasena, yo.contrasenaHash))) return false;
  await limpiarIntentos(db, yo.id);
  return true;
}

acceso.post("/dos-pasos/iniciar", conSesion, requiere("autorizar_dispositivo"), zValidator("json", conContrasena, validacion), async (c) => {
  const yo = c.get("usuario");
  if (!(await estadoDosPasos(c, yo.id)).disponible) return c.json({ error: "Falta aplicar la última migración de la base (ver README)." }, 409);
  if (!(await contrasenaCorrecta(c, c.req.valid("json").contrasena))) return c.json({ error: "La contraseña no es correcta." }, 400);
  const r = await iniciarDosPasos(c, yo.id, yo.correo ?? yo.nombre);
  return r ? c.json(r) : c.json({ error: "Los dos pasos ya están activos." }, 409);
});

acceso.post(
  "/dos-pasos/confirmar",
  conSesion,
  requiere("autorizar_dispositivo"),
  zValidator("json", z.object({ codigo: z.string().trim().max(20) }), validacion),
  async (c) => {
    const yo = c.get("usuario");
    if (await pasoElLimite(c, "dos-pasos", 20, 15 * 60_000)) return c.json({ error: DEMASIADOS }, 429);
    const respaldos = await confirmarDosPasos(c, yo.id, c.req.valid("json").codigo);
    if (!respaldos) return c.json({ error: "Ese código no es válido. Revisa que la hora del teléfono sea automática." }, 400);
    await auditar(obtenerDb(c.env.DB), yo.id, "activar_dos_pasos", "usuario", yo.id);
    return c.json({ ok: true, respaldos });
  },
);

acceso.post(
  "/dos-pasos/quitar",
  conSesion,
  requiere("autorizar_dispositivo"),
  zValidator("json", conContrasena.extend({ codigo: z.string().trim().max(20) }), validacion),
  async (c) => {
    const yo = c.get("usuario");
    const d = c.req.valid("json");
    if (await pasoElLimite(c, "dos-pasos", 20, 15 * 60_000)) return c.json({ error: DEMASIADOS }, 429);
    if (!(await contrasenaCorrecta(c, d.contrasena)) || !(await gastarCodigo(c, yo.id, d.codigo))) {
      return c.json({ error: "La contraseña o el código no son correctos." }, 400);
    }
    await quitarDosPasos(c, yo.id);
    await auditar(obtenerDb(c.env.DB), yo.id, "quitar_dos_pasos", "usuario", yo.id);
    return c.json({ ok: true });
  },
);

/** El dueño quita la autorización de esta tablet. */
acceso.post("/desautorizar", conSesion, requiere("autorizar_dispositivo"), async (c) => {
  const db = obtenerDb(c.env.DB);
  await auditar(db, c.get("usuario").id, "desautorizar_dispositivo", "dispositivo", c.get("dispositivoId"));
  olvidarDispositivo(c);
  return c.json({ ok: true });
});

/** Nombres para la pantalla de entrada (solo en una tablet autorizada). */
acceso.get("/usuarios", conDispositivo, async (c) => {
  const db = obtenerDb(c.env.DB);
  const lista = await db.query.usuarios.findMany({
    where: eq(usuarios.activo, true),
    orderBy: [asc(usuarios.nombre)],
  });
  const ahora = Date.now();
  return c.json(
    lista.map((u) => ({
      id: u.id,
      nombre: u.nombre,
      rol: u.rol,
      bloqueadoHasta: u.bloqueadoHasta && u.bloqueadoHasta.getTime() > ahora ? u.bloqueadoHasta.getTime() : null,
    })),
  );
});

/** Entrar con nombre + PIN. 5 intentos fallidos bloquean 5 minutos (15 y 60 si se repite el mismo día). */
acceso.post(
  "/entrar",
  conDispositivo,
  zValidator("json", z.object({ usuarioId: z.number().int().positive(), pin: z.string().max(12) }), validacion),
  async (c) => {
    const { usuarioId, pin } = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const usuario = await db.query.usuarios.findFirst({
      where: and(eq(usuarios.id, usuarioId), eq(usuarios.activo, true)),
    });
    if (!usuario) return c.json({ error: "Usuario no encontrado." }, 404);

    const turno = await apartarIntento(db, usuario.id, Date.now());
    if (!turno.permitido) {
      return c.json({ error: "Usuario bloqueado por intentos fallidos.", bloqueadoHasta: turno.bloqueadoHasta }, 429);
    }
    if (!esPinValido(pin) || !(await verificarSecreto(pin, usuario.pinHash))) {
      if (turno.bloqueadoHasta) {
        await auditar(db, usuario.id, "pin_bloqueado", "usuario", usuario.id);
        const minutos = Math.round((turno.bloqueadoHasta - Date.now()) / 60_000);
        return c.json({ error: `PIN incorrecto. Usuario bloqueado ${minutos} minutos.`, bloqueadoHasta: turno.bloqueadoHasta }, 429);
      }
      return c.json(
        { error: `PIN incorrecto. Te quedan ${turno.restantes} intento${turno.restantes === 1 ? "" : "s"}.`, intentosRestantes: turno.restantes },
        401,
      );
    }
    await limpiarIntentos(db, usuario.id);
    await iniciarSesion(c, usuario, c.get("dispositivoId"));
    await auditar(db, usuario.id, "entrar", "usuario", usuario.id);
    return c.json({ ok: true, usuario: usuarioPublico(usuario) });
  },
);

acceso.post("/salir", async (c) => {
  cerrarSesion(c);
  return c.json({ ok: true });
});
