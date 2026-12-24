import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { usuarios } from "../../db/schema";
import { verificarSecreto } from "../../shared/contrasena";
import { estaBloqueado, registrarIntentoPin, MINUTOS_BLOQUEO_PIN } from "../../shared/pin";
import {
  autorizarDispositivo,
  cerrarSesion,
  conDispositivo,
  conSesion,
  iniciarSesion,
  leerDispositivo,
  leerSesion,
  olvidarDispositivo,
  requiere,
  sesionInactiva,
} from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb } from "../db";
import type { AppEnv } from "../env";
import { HASH_FALSO, usuarioPublico, validacion } from "./util";
import { leerModulos } from "../modulos";

export const acceso = new Hono<AppEnv>();

/** ¿Esta tablet está autorizada? ¿Hay alguien en turno? */
acceso.get("/estado", async (c) => {
  const dispositivo = await leerDispositivo(c);
  if (!dispositivo) return c.json({ dispositivo: false, usuario: null });
  const sesion = await leerSesion(c);
  if (!sesion || sesion.d !== dispositivo.d) return c.json({ dispositivo: true, usuario: null });
  const db = obtenerDb(c.env.DB);
  const usuario = await db.query.usuarios.findFirst({ where: eq(usuarios.id, sesion.u) });
  if (!usuario || !usuario.activo) return c.json({ dispositivo: true, usuario: null });
  if (await sesionInactiva(c, sesion, usuario.rol)) {
    cerrarSesion(c);
    return c.json({ dispositivo: true, usuario: null, motivo: "inactividad" });
  }
  const modulos = await leerModulos(db, c.env.DB);
  return c.json({ dispositivo: true, usuario: usuarioPublico(usuario), turnoHasta: sesion.exp, modulos });
});

/** El dueño autoriza esta tablet con su correo y contraseña (cookie de 90 días). */
acceso.post(
  "/autorizar",
  zValidator(
    "json",
    z.object({ correo: z.string().trim().toLowerCase().email(), contrasena: z.string().min(1).max(200) }),
    validacion,
  ),
  async (c) => {
    const { correo, contrasena } = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const dueno = await db.query.usuarios.findFirst({
      where: and(eq(usuarios.correo, correo), eq(usuarios.rol, "dueno"), eq(usuarios.activo, true)),
    });
    const ahora = Date.now();
    const error = { error: "Correo o contraseña incorrectos." };
    if (!dueno || !dueno.contrasenaHash) {
      // Igual calculamos un hash para no revelar si el correo existe por el tiempo de respuesta
      await verificarSecreto(contrasena, HASH_FALSO);
      return c.json(error, 401);
    }
    const estado = { intentosFallidos: dueno.intentosFallidos, bloqueadoHasta: dueno.bloqueadoHasta?.getTime() ?? null };
    if (estaBloqueado(estado, ahora)) {
      return c.json({ error: `Demasiados intentos. Espera ${MINUTOS_BLOQUEO_PIN} minutos.`, bloqueadoHasta: estado.bloqueadoHasta }, 429);
    }
    const ok = await verificarSecreto(contrasena, dueno.contrasenaHash);
    const intento = registrarIntentoPin(estado, ok, ahora);
    await db
      .update(usuarios)
      .set({
        intentosFallidos: intento.nuevoEstado.intentosFallidos,
        bloqueadoHasta: intento.nuevoEstado.bloqueadoHasta ? new Date(intento.nuevoEstado.bloqueadoHasta) : null,
      })
      .where(eq(usuarios.id, dueno.id));
    if (intento.resultado !== "ok") {
      await auditar(db, dueno.id, "autorizar_dispositivo_fallido", "usuario", dueno.id);
      if (intento.resultado === "bloqueado") {
        return c.json({ error: `Demasiados intentos. Espera ${MINUTOS_BLOQUEO_PIN} minutos.`, bloqueadoHasta: intento.bloqueadoHasta }, 429);
      }
      return c.json(error, 401);
    }
    const dispositivoId = await autorizarDispositivo(c, dueno.id);
    // El dueño queda autorizado y además ya en turno (no tiene que poner su PIN otra vez)
    await iniciarSesion(c, dueno.id, dispositivoId);
    await auditar(db, dueno.id, "autorizar_dispositivo", "dispositivo", dispositivoId, {
      agente: c.req.header("user-agent")?.slice(0, 200),
    });
    return c.json({ ok: true, usuario: usuarioPublico(dueno) });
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

/** Entrar con nombre + PIN. 5 intentos fallidos bloquean 5 minutos. */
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

    const ahora = Date.now();
    const estado = {
      intentosFallidos: usuario.intentosFallidos,
      bloqueadoHasta: usuario.bloqueadoHasta?.getTime() ?? null,
    };
    if (estaBloqueado(estado, ahora)) {
      return c.json(
        { error: "Usuario bloqueado por intentos fallidos.", bloqueadoHasta: estado.bloqueadoHasta },
        429,
      );
    }
    const correcto = /^\d{4,6}$/.test(pin) && (await verificarSecreto(pin, usuario.pinHash));
    const intento = registrarIntentoPin(estado, correcto, ahora);
    await db
      .update(usuarios)
      .set({
        intentosFallidos: intento.nuevoEstado.intentosFallidos,
        bloqueadoHasta: intento.nuevoEstado.bloqueadoHasta ? new Date(intento.nuevoEstado.bloqueadoHasta) : null,
      })
      .where(eq(usuarios.id, usuario.id));

    if (intento.resultado === "bloqueado") {
      await auditar(db, usuario.id, "pin_bloqueado", "usuario", usuario.id);
      return c.json(
        {
          error: `PIN incorrecto. Usuario bloqueado ${MINUTOS_BLOQUEO_PIN} minutos.`,
          bloqueadoHasta: intento.bloqueadoHasta,
        },
        429,
      );
    }
    if (intento.resultado === "incorrecto") {
      return c.json(
        {
          error: `PIN incorrecto. Te quedan ${intento.intentosRestantes} intento${intento.intentosRestantes === 1 ? "" : "s"}.`,
          intentosRestantes: intento.intentosRestantes,
        },
        401,
      );
    }
    await iniciarSesion(c, usuario.id, c.get("dispositivoId"));
    await auditar(db, usuario.id, "entrar", "usuario", usuario.id);
    return c.json({ ok: true, usuario: usuarioPublico(usuario) });
  },
);

acceso.post("/salir", async (c) => {
  cerrarSesion(c);
  return c.json({ ok: true });
});
