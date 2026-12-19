import { Hono } from "hono";
import { conSesion, requiere } from "../auth";
import { obtenerDb } from "../db";
import type { AppEnv } from "../env";
import { respaldar, respaldoConfigurado, ultimoRespaldo } from "../respaldo/respaldo";
import { requiereModulo } from "../modulos";

export const rutasRespaldo = new Hono<AppEnv>();
rutasRespaldo.use("*", conSesion, requiere("respaldar"), requiereModulo("respaldo"));

rutasRespaldo.get("/estado", async (c) => {
  const db = obtenerDb(c.env.DB);
  return c.json({ configurado: respaldoConfigurado(c.env), ultimo: await ultimoRespaldo(db) });
});

rutasRespaldo.post("/ahora", async (c) => {
  const db = obtenerDb(c.env.DB);
  const resultado = await respaldar(c.env, db, "manual", c.get("usuario").id);
  return c.json(resultado, resultado.ok ? 200 : 502);
});
