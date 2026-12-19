import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { ajustes } from "../../db/schema";
import { AJUSTES, ajustesCompletos, esClaveAjuste } from "../../shared/ajustes";
import { conSesion, requiere } from "../auth";
import { auditar } from "../auditoria";
import { obtenerDb, type Db } from "../db";
import type { AppEnv } from "../env";
import { validacion } from "./util";

export async function leerAjustes(db: Db) {
  return ajustesCompletos(await db.select({ clave: ajustes.clave, valor: ajustes.valor }).from(ajustes));
}

export const rutasAjustes = new Hono<AppEnv>();
rutasAjustes.use("*", conSesion);

rutasAjustes.get("/", async (c) => c.json(await leerAjustes(obtenerDb(c.env.DB))));

rutasAjustes.put(
  "/",
  requiere("editar_negocio"),
  zValidator("json", z.record(z.string(), z.string()), validacion),
  async (c) => {
    const cambios = c.req.valid("json");
    const db = obtenerDb(c.env.DB);
    const filas: { clave: string; valor: string; actualizadoEn: Date }[] = [];
    for (const [clave, valorCrudo] of Object.entries(cambios)) {
      if (!esClaveAjuste(clave)) return c.json({ error: `Ajuste desconocido: ${clave}` }, 400);
      const valor = valorCrudo.trim();
      if (valor.length > AJUSTES[clave].max) return c.json({ error: `"${clave}" es demasiado largo.` }, 400);
      if (clave === "mostrar_precios" && !["0", "1"].includes(valor)) return c.json({ error: "mostrar_precios debe ser 0 o 1." }, 400);
      if (clave === "fidelidad_cada" && !/^\d{1,3}$/.test(valor)) return c.json({ error: "La promo debe ser un número (0 = sin promo)." }, 400);
      if (["mapa_url", "instagram", "tiktok", "facebook"].includes(clave) && valor && !/^https:\/\/\S+$/.test(valor)) {
        return c.json({ error: `"${clave}" debe ser un enlace que empiece con https://` }, 400);
      }
      filas.push({ clave, valor, actualizadoEn: new Date() });
    }
    for (const f of filas) {
      await db.insert(ajustes).values(f).onConflictDoUpdate({ target: ajustes.clave, set: { valor: f.valor, actualizadoEn: f.actualizadoEn } });
    }
    await auditar(db, c.get("usuario").id, "editar_ajustes", "ajustes", null, Object.keys(cambios));
    return c.json(await leerAjustes(db));
  },
);
