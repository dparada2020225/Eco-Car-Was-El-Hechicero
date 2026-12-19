import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { AppEnv } from "./env";
import { acceso } from "./rutas/acceso";
import { rutasCatalogo } from "./rutas/catalogo";
import { rutasCierre, rutasReportes } from "./rutas/cierre";
import { rutasLavados } from "./rutas/lavados";
import { rutasRespaldo } from "./rutas/respaldo";
import { rutasUsuarios } from "./rutas/usuarios";
import { rutasSuperadmin } from "./rutas/superadmin";
import { rutasAjustes } from "./rutas/ajustes";
import { rutasInventario } from "./rutas/inventario";
import { rutasClientes } from "./rutas/clientes";
import { rutasGastos } from "./rutas/gastos";
import { rutasPaquetes } from "./rutas/paquetes";
import { rutasCitas } from "./rutas/citas";
import { rutasEstadisticas } from "./rutas/estadisticas";

export function crearApp() {
  const app = new Hono<AppEnv>();

  app.use("/api/*", secureHeaders());
  app.use("/api/*", async (c, next) => {
    await next();
    c.header("cache-control", "no-store");
    // La app interna nunca debe salir en Google
    c.header("x-robots-tag", "noindex, nofollow");
  });
  // Protección CSRF: lo que cambia datos solo se acepta desde la misma página
  // (además de las cookies SameSite=Strict).
  app.use("/api/*", async (c, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      const origen = c.req.header("origin");
      if (origen && origen !== new URL(c.req.url).origin) {
        return c.json({ error: "Origen no permitido." }, 403);
      }
    }
    await next();
  });

  const api = app.basePath("/api");
  api.get("/salud", (c) => c.json({ ok: true }));
  api.route("/acceso", acceso);
  api.route("/lavados", rutasLavados);
  api.route("/catalogo", rutasCatalogo);
  api.route("/usuarios", rutasUsuarios);
  api.route("/cierre", rutasCierre);
  api.route("/reportes", rutasReportes);
  api.route("/respaldo", rutasRespaldo);
  api.route("/superadmin", rutasSuperadmin);
  api.route("/ajustes", rutasAjustes);
  api.route("/inventario", rutasInventario);
  api.route("/clientes", rutasClientes);
  api.route("/gastos", rutasGastos);
  api.route("/paquetes", rutasPaquetes);
  api.route("/citas", rutasCitas);
  api.route("/estadisticas", rutasEstadisticas);

  api.notFound((c) => c.json({ error: "Ruta no encontrada." }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "Algo salió mal en el servidor. Intenta de nuevo." }, 500);
  });

  // Todo lo que no es /api lo sirven los assets (SPA). Esto es solo por si acaso.
  app.all("*", async (c) => (c.env.ASSETS ? c.env.ASSETS.fetch(c.req.raw) : c.notFound()));
  return app;
}
