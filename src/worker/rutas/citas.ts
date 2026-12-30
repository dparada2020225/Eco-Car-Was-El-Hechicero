import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { citas, usuarios } from "../../db/schema";
import { diaGuatemala, esDiaValido, sumarDias } from "../../shared/fechas";
import { esPlacaValida, normalizarPlaca } from "../../shared/placa";
import { existe } from "../../shared/existe";
import { conSesion, requiere } from "../auth";
import { auditar } from "../auditoria";
import { clienteDePlaca } from "../cobro";
import { obtenerDb } from "../db";
import type { AppEnv } from "../env";
import { requiereModulo } from "../modulos";
import { idParam, telefono, validacion } from "./util";

export const rutasCitas = new Hono<AppEnv>();
rutasCitas.use("*", conSesion, requiereModulo("citas"), requiere("gestionar_citas"));

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (HH:MM)");
const esquema = z.object({
  dia: z.string().refine(esDiaValido, "Fecha inválida"),
  hora,
  nombre: z.string().trim().min(2).max(80),
  telefono,
  placa: z.string().trim().max(20).nullable().optional(),
  servicio: z.string().trim().max(120).nullable().optional(),
  notas: z.string().trim().max(300).nullable().optional(),
});

rutasCitas.get("/", async (c) => {
  const hoy = diaGuatemala();
  const desde = c.req.query("desde") ?? hoy;
  const hasta = c.req.query("hasta") ?? sumarDias(hoy, 13);
  if (!esDiaValido(desde) || !esDiaValido(hasta)) return c.json({ error: "Fechas inválidas." }, 400);
  const db = obtenerDb(c.env.DB);
  const lista = await db
    .select({ cita: citas, creadoPorNombre: usuarios.nombre })
    .from(citas)
    .leftJoin(usuarios, eq(usuarios.id, citas.creadoPor))
    .where(and(gte(citas.dia, desde), lte(citas.dia, hasta)))
    .orderBy(asc(citas.dia), asc(citas.hora));
  return c.json({ desde, hasta, citas: lista.map((x) => ({ ...x.cita, creadoPorNombre: x.creadoPorNombre })) });
});

rutasCitas.get("/:id", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "No encontrada." }, 404);
  const cita = await obtenerDb(c.env.DB).query.citas.findFirst({ where: eq(citas.id, id) });
  if (!cita) return c.json({ error: "No encontrada." }, 404);
  return c.json({ cita });
});

rutasCitas.post("/", zValidator("json", esquema, validacion), async (c) => {
  const d = c.req.valid("json");
  if (d.dia < diaGuatemala()) return c.json({ error: "La cita debe ser de hoy en adelante." }, 400);
  const placa = d.placa ? normalizarPlaca(d.placa) : null;
  if (placa && !esPlacaValida(placa)) return c.json({ error: "Placa inválida." }, 400);
  const db = obtenerDb(c.env.DB);
  const cliente = placa ? await clienteDePlaca(db, placa) : null;
  const ahora = new Date();
  const [fila] = await db
    .insert(citas)
    .values({
      dia: d.dia,
      hora: d.hora,
      nombre: d.nombre,
      telefono: d.telefono || cliente?.telefono || null,
      placa,
      clienteId: cliente?.id ?? null,
      servicio: d.servicio || null,
      notas: d.notas || null,
      creadoPor: c.get("usuario").id,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    .returning();
  const cita = existe(fila, "la cita nueva");
  await auditar(db, c.get("usuario").id, "crear_cita", "cita", cita.id, { dia: d.dia, hora: d.hora, nombre: d.nombre });
  return c.json({ ok: true, cita }, 201);
});

rutasCitas.patch(
  "/:id",
  zValidator("json", esquema.partial().extend({ estado: z.enum(["pendiente", "cancelada", "no_vino"]).optional() }), validacion),
  async (c) => {
    const id = idParam(c);
    if (!id) return c.json({ error: "No encontrada." }, 404);
    const d = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const actual = await db.query.citas.findFirst({ where: eq(citas.id, id) });
    if (!actual) return c.json({ error: "No encontrada." }, 404);
    if (actual.estado === "llego") return c.json({ error: "Esa cita ya se convirtió en lavado." }, 400);
    const placa = d.placa === undefined ? undefined : d.placa ? normalizarPlaca(d.placa) : null;
    if (placa && !esPlacaValida(placa)) return c.json({ error: "Placa inválida." }, 400);
    await db
      .update(citas)
      .set({
        ...d,
        ...(placa !== undefined && { placa }),
        telefono: d.telefono === undefined ? undefined : d.telefono || null,
        actualizadoEn: new Date(),
      })
      .where(eq(citas.id, id));
    await auditar(db, c.get("usuario").id, "editar_cita", "cita", id, d);
    return c.json({ ok: true });
  },
);
