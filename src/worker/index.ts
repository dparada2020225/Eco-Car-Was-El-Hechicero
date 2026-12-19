import { crearApp } from "./app";
import { obtenerDb } from "./db";
import type { Env } from "./env";
import { respaldar } from "./respaldo/respaldo";
import { leerModulos } from "./modulos";

const app = crearApp();

export default {
  fetch: app.fetch,
  // Cron Trigger "0 5 * * *" = 11:00 p.m. en Guatemala: respaldo diario a Google Sheets
  async scheduled(_evento, env, ctx) {
    const db = obtenerDb(env.DB);
    ctx.waitUntil(
      leerModulos(db, env.DB).then(async (modulos) => {
        if (!modulos.respaldo) return console.log("Respaldo apagado desde el panel: no se respalda.");
        const r = await respaldar(env, db, "cron");
        if (!r.ok) console.error("Respaldo falló:", r.mensaje);
        else console.log(r.mensaje);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
