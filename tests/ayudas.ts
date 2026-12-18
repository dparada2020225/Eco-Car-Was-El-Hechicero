// Pruebas contra una base D1 real (en memoria) con Miniflare, el mismo motor que usa wrangler dev.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { afterAll } from "vitest";
import { crearApp } from "../src/worker/app";
import { hashSecreto } from "../src/shared/contrasena";
import type { Env } from "../src/worker/env";

const CARPETA_MIGRACIONES = join(import.meta.dirname, "..", "drizzle");
const TABLAS = ["lavado_items", "lavados", "cierres", "auditoria", "respaldos", "precios", "servicios", "tipos_vehiculo", "usuarios"];

let mf: Miniflare | null = null;
afterAll(async () => {
  await mf?.dispose();
  mf = null;
});

/** Una sola Miniflare por archivo de pruebas; cada prueba empieza con la base vacía y migrada. */
async function baseNueva(): Promise<D1Database> {
  mf ??= new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default { fetch() { return new Response('ok') } }",
      compatibilityDate: "2026-12-01",
      d1Databases: ["DB"],
    }),
  );
  const DB = (await mf.getD1Database("DB")) as unknown as D1Database;
  for (const t of TABLAS) await DB.prepare(`DROP TABLE IF EXISTS ${t}`).run();
  for (const archivo of readdirSync(CARPETA_MIGRACIONES).filter((f) => f.endsWith(".sql")).sort()) {
    const sentencias = readFileSync(join(CARPETA_MIGRACIONES, archivo), "utf8")
      .split("--> statement-breakpoint")
      .map((x) => x.trim())
      .filter(Boolean);
    for (const sentencia of sentencias) await DB.prepare(sentencia).run();
  }
  return DB;
}

export const SECRETO_PRUEBA = "secreto-de-prueba-con-mas-de-32-caracteres-123";

/** App + base en memoria con la semilla, un dueño (PIN 1234) y un colaborador (PIN 5678). */
export async function montarApp() {
  const DB = await baseNueva();
  const env = { DB, SESSION_SECRET: SECRETO_PRUEBA } as Env;
  // Iteraciones bajas solo en pruebas, para que corran rápido
  const pinDueno = await hashSecreto("1234", 1000);
  const pinColab = await hashSecreto("5678", 1000);
  const contrasena = await hashSecreto("contrasena-segura", 1000);
  await DB.prepare(
    "INSERT INTO usuarios (id, nombre, rol, correo, contrasena_hash, pin_hash) VALUES (1, 'Dueño de prueba', 'dueno', 'dueno@ejemplo.com', ?, ?)",
  )
    .bind(contrasena, pinDueno)
    .run();
  await DB.prepare("INSERT INTO usuarios (id, nombre, rol, pin_hash) VALUES (2, 'Lavador de prueba', 'colaborador', ?)")
    .bind(pinColab)
    .run();

  const app = crearApp();
  const cookies = new Map<string, string>();

  async function pedir(ruta: string, init: { method?: string; body?: unknown; sinCookies?: boolean } = {}) {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (!init.sinCookies && cookies.size) {
      headers.cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    }
    const res = await app.request(
      `https://carwash.test${ruta}`,
      { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) },
      env,
    );
    for (const c of res.headers.getSetCookie()) {
      const [par] = c.split(";");
      const i = par.indexOf("=");
      const nombre = par.slice(0, i);
      const valor = par.slice(i + 1);
      if (valor === "" || /max-age=0/i.test(c)) cookies.delete(nombre);
      else cookies.set(nombre, valor);
    }
    const json = (await res.json().catch(() => null)) as any;
    return { status: res.status, json };
  }

  async function autorizarTablet() {
    return pedir("/api/acceso/autorizar", { method: "POST", body: { correo: "dueno@ejemplo.com", contrasena: "contrasena-segura" } });
  }
  async function entrar(usuarioId: number, pin: string) {
    return pedir("/api/acceso/entrar", { method: "POST", body: { usuarioId, pin } });
  }
  return { app, env, DB, cookies, pedir, autorizarTablet, entrar };
}
