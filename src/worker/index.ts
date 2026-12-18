import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { AppEnv, Env } from "./env";
import { ejecutarRespaldo } from "./respaldo";
import { rutasAdmin } from "./rutas/admin";
import { rutasAuth } from "./rutas/auth";
import { rutasCatalogo } from "./rutas/catalogo";
import { rutasCierre } from "./rutas/cierre";
import { rutasLavados } from "./rutas/lavados";
import { ErrorApi } from "./util";

export const app = new Hono<AppEnv>().basePath("/api");

app.use(secureHeaders());
app.use(async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

// Protección CSRF simple: las peticiones que cambian algo deben venir de la misma página.
app.use(async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origen = c.req.header("origin");
    if (origen && origen !== new URL(c.req.url).origin) {
      return c.json({ error: "Origen no permitido" }, 403);
    }
  }
  await next();
});

app.route("/auth", rutasAuth);
app.route("/lavados", rutasLavados);
app.route("/caja", rutasCierre);
app.route("/catalogo", rutasCatalogo);
app.route("/admin", rutasAdmin);

app.notFound((c) => c.json({ error: "No encontrado" }, 404));
app.onError((err, c) => {
  if (err instanceof ErrorApi) return c.json({ error: err.message, ...err.extra }, err.status);
  console.error(err);
  return c.json({ error: "Ocurrió un error. Intenta de nuevo." }, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_evento: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(ejecutarRespaldo(env, "cron"));
  },
} satisfies ExportedHandler<Env>;
