import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, asc, eq, ne } from "drizzle-orm";
import { usuarios } from "../../db/schema";
import { hashSecreto } from "../../shared/contrasena";
import { existe } from "../../shared/existe";
import { conSesion, renovarTrasCambio, requiere } from "../auth";
import { auditar } from "../auditoria";
import { conGoogle, desligarGoogle } from "../google";
import { obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { idParam, validacion } from "./util";

export const rutasUsuarios = new Hono<AppEnv>();
rutasUsuarios.use("*", conSesion, requiere("editar_usuarios"));

const pin = z.string().regex(/^\d{4,6}$/, "El PIN debe tener de 4 a 6 dígitos");
const contrasena = z.string().min(10, "La contraseña debe tener al menos 10 caracteres").max(200);
const correo = z.string().trim().toLowerCase().email("Correo inválido");

rutasUsuarios.get("/", async (c) => {
  const db = obtenerDb(c.env.DB);
  const lista = await db.select().from(usuarios).orderBy(asc(usuarios.nombre));
  const ahora = Date.now();
  return c.json(
    lista.map((u) => ({
      id: u.id,
      nombre: u.nombre,
      rol: u.rol,
      correo: u.correo,
      activo: u.activo,
      tieneContrasena: !!u.contrasenaHash,
      bloqueadoHasta: u.bloqueadoHasta && u.bloqueadoHasta.getTime() > ahora ? u.bloqueadoHasta.getTime() : null,
      protegido: u.protegido,
    })),
  );
});

async function correoOcupado(db: Db, correoNuevo: string, exceptoId?: number) {
  const otro = await db.query.usuarios.findFirst({
    where: exceptoId ? and(eq(usuarios.correo, correoNuevo), ne(usuarios.id, exceptoId)) : eq(usuarios.correo, correoNuevo),
  });
  return !!otro;
}

rutasUsuarios.post(
  "/",
  zValidator(
    "json",
    z
      .object({
        nombre: z.string().trim().min(1, "Escribe el nombre").max(40),
        rol: z.enum(["dueno", "colaborador"]),
        pin,
        correo: correo.optional(),
        contrasena: contrasena.optional(),
      })
      .refine((d) => d.rol === "colaborador" || d.correo, { message: "Un dueño necesita correo", path: ["correo"] }),
    validacion,
  ),
  async (c) => {
    const d = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const esDueno = d.rol === "dueno";
    if (esDueno && !d.contrasena && !conGoogle(c.env)) return c.json({ error: "Un dueño necesita contraseña." }, 400);
    if (d.correo && esDueno && (await correoOcupado(db, d.correo))) return c.json({ error: "Ese correo ya está en uso." }, 400);
    const [fila] = await db
      .insert(usuarios)
      .values({
        nombre: d.nombre,
        rol: d.rol,
        pinHash: await hashSecreto(d.pin),
        correo: esDueno ? (d.correo ?? null) : null,
        contrasenaHash: esDueno && d.contrasena ? await hashSecreto(d.contrasena) : null,
      })
      .returning({ id: usuarios.id });
    const nuevo = existe(fila, "el usuario nuevo");
    await auditar(db, c.get("usuario").id, "crear_usuario", "usuario", nuevo.id, { nombre: d.nombre, rol: d.rol });
    return c.json({ ok: true, id: nuevo.id }, 201);
  },
);

rutasUsuarios.patch(
  "/:id",
  zValidator(
    "json",
    z.object({
      nombre: z.string().trim().min(1).max(40).optional(),
      rol: z.enum(["dueno", "colaborador"]).optional(),
      activo: z.boolean().optional(),
      pin: pin.optional(),
      correo: correo.optional(),
      contrasena: contrasena.optional(),
    }),
    validacion,
  ),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "Usuario no encontrado." }, 404);
    const d = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const actual = await db.query.usuarios.findFirst({ where: eq(usuarios.id, id) });
    if (!actual) return c.json({ error: "Usuario no encontrado." }, 404);
    if (actual.protegido && actual.id !== c.get("usuario").id) {
      return c.json({ error: `La cuenta de ${actual.nombre} está protegida: solo ${actual.nombre} la puede cambiar.` }, 403);
    }

    const rolFinal = d.rol ?? actual.rol;
    const activoFinal = d.activo ?? actual.activo;
    // Nunca dejar el negocio sin un dueño activo
    if (actual.rol === "dueno" && actual.activo && (rolFinal !== "dueno" || !activoFinal)) {
      const duenos = await db
        .select({ id: usuarios.id })
        .from(usuarios)
        .where(and(eq(usuarios.rol, "dueno"), eq(usuarios.activo, true)));
      if (duenos.length <= 1) return c.json({ error: "Debe quedar al menos un dueño activo." }, 400);
    }
    const correoFinal = rolFinal === "dueno" ? (d.correo ?? actual.correo) : null;
    if (rolFinal === "dueno") {
      if (!correoFinal) return c.json({ error: "Un dueño necesita correo." }, 400);
      if (!d.contrasena && !actual.contrasenaHash && !conGoogle(c.env)) return c.json({ error: "Un dueño necesita contraseña." }, 400);
      if (await correoOcupado(db, correoFinal, id)) return c.json({ error: "Ese correo ya está en uso." }, 400);
    }

    const cambios: Partial<typeof usuarios.$inferInsert> = {
      ...(d.nombre !== undefined && { nombre: d.nombre }),
      ...(d.rol !== undefined && { rol: d.rol }),
      ...(d.activo !== undefined && { activo: d.activo }),
      correo: correoFinal,
      contrasenaHash:
        rolFinal === "dueno" ? (d.contrasena ? await hashSecreto(d.contrasena) : actual.contrasenaHash) : null,
    };
    if (d.pin) {
      cambios.pinHash = await hashSecreto(d.pin);
      cambios.intentosFallidos = 0;
      cambios.bloqueadoHasta = null;
    }
    const [guardado] = await db.update(usuarios).set(cambios).where(eq(usuarios.id, id)).returning();
    const cambioCorreo = correoFinal !== actual.correo;
    if (cambioCorreo) {
      // Otro correo es otra cuenta de Google: las tablets que autorizó con la anterior se cierran
      await desligarGoogle(c, id);
      await auditar(db, c.get("usuario").id, "cerrar_tablets", "usuario", id);
    }
    if (guardado && (d.pin || d.contrasena || cambioCorreo)) await renovarTrasCambio(c, guardado);
    await auditar(db, c.get("usuario").id, "editar_usuario", "usuario", id, {
      nombre: d.nombre,
      rol: d.rol,
      activo: d.activo,
      cambioPin: !!d.pin,
      cambioContrasena: !!d.contrasena,
    });
    return c.json({ ok: true });
  },
);

rutasUsuarios.post("/:id/desbloquear", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "Usuario no encontrado." }, 404);
  const db = obtenerDb(c.env.DB);
  await db.update(usuarios).set({ intentosFallidos: 0, bloqueadoHasta: null }).where(eq(usuarios.id, id));
  await auditar(db, c.get("usuario").id, "desbloquear_usuario", "usuario", id);
  return c.json({ ok: true });
});
