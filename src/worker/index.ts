import { crearApp } from "./app";
import { obtenerDb } from "./db";
import type { Env } from "./env";
import { respaldar } from "./respaldo/respaldo";

const app = crearApp();

export default {
  fetch: app.fetch,
  // Cron Trigger "0 5 * * *" = 11:00 p.m. en Guatemala: respaldo diario a Google Sheets
  async scheduled(_evento, env, ctx) {
    ctx.waitUntil(
      respaldar(env, obtenerDb(env.DB), "cron").then((r) => {
        if (!r.ok) console.error("Respaldo falló:", r.mensaje);
        else console.log(r.mensaje);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
