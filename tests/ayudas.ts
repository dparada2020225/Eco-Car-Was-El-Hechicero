// Pruebas contra una base D1 real (en memoria) con Miniflare, el mismo motor que usa wrangler dev.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { afterAll } from "vitest";
import { crearApp } from "../src/worker/app";
import { hashSecreto } from "../src/shared/contrasena";
import type { Env } from "../src/worker/env";

const CARPETA_MIGRACIONES = join(import.meta.dirname, "..", "drizzle");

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
  // Borra todas las tablas (en varias vueltas por las llaves foráneas)
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    const { results } = await DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'",
    ).all<{ name: string }>();
    if (!results.length) break;
    for (const { name } of results) {
      try {
        await DB.prepare(`DROP TABLE IF EXISTS "${name}"`).run();
      } catch {
        // la borra en la siguiente vuelta
      }
    }
  }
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

  async function pedir(ruta: string, init: { method?: string; body?: unknown; sinCookies?: boolean; activo?: boolean } = {}) {
    const headers: Record<string, string> = { "content-type": "application/json", ...(init.activo ? { "x-activo": "1" } : {}) };
    if (!init.sinCookies && cookies.size) {
      headers.cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    }
    const res = await app.request(
      `https://carwash.test${ruta}`,
      { method: init.method ?? "GET", headers, ...(init.body !== undefined && { body: JSON.stringify(init.body) }) },
      env,
    );
    for (const c of res.headers.getSetCookie()) {
      const [par = ""] = c.split(";");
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
