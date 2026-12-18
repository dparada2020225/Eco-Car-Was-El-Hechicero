// Ayudas para probar la API contra una base D1 real (en memoria) usando Miniflare.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { app } from "../src/worker/index";
import { hashSecreto } from "../src/worker/cripto";
import type { Env } from "../src/worker/env";

const CARPETA_MIGRACIONES = join(__dirname, "..", "drizzle");

export async function crearEntorno() {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default { fetch() { return new Response('ok') } }",
      compatibilityDate: "2026-12-01",
      d1Databases: ["DB"],
    }),
  );
  const DB = (await mf.getD1Database("DB")) as unknown as D1Database;
  for (const archivo of readdirSync(CARPETA_MIGRACIONES).filter((f) => f.endsWith(".sql")).sort()) {
    const sentencias = readFileSync(join(CARPETA_MIGRACIONES, archivo), "utf8")
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const s of sentencias) await DB.prepare(s).run();
  }
  const env = { DB, SESSION_SECRET: "secreto-de-pruebas-1234567890" } as unknown as Env;
  return { mf, DB, env };
}

/** Inserta un usuario (con pocas iteraciones de PBKDF2 para que las pruebas sean rápidas). */
export async function crearUsuario(
  DB: D1Database,
  datos: { nombre: string; rol: "dueno" | "colaborador"; pin: string; correo?: string; contrasena?: string },
): Promise<number> {
  const pinHash = await hashSecreto(datos.pin, 1000);
  const passHash = datos.contrasena ? await hashSecreto(datos.contrasena, 1000) : null;
  const r = await DB.prepare(
    "INSERT INTO usuarios (nombre, rol, correo, password_hash, pin_hash) VALUES (?, ?, ?, ?, ?) RETURNING id",
  )
    .bind(datos.nombre, datos.rol, datos.correo ?? null, passHash, pinHash)
    .first<{ id: number }>();
  return r!.id;
}

/** Cliente con "frasco" de cookies, como un navegador. */
export class Cliente {
  cookies = new Map<string, string>();
  constructor(private env: Env) {}

  async pedir(metodo: string, ruta: string, cuerpo?: unknown) {
    const headers: Record<string, string> = {};
    if (cuerpo !== undefined) headers["content-type"] = "application/json";
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await app.request(
      `http://localhost/api${ruta}`,
      { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) },
      this.env,
    );
    for (const sc of res.headers.getSetCookie()) {
      const [par] = sc.split(";");
      const i = par.indexOf("=");
      const nombre = par.slice(0, i);
      const valor = par.slice(i + 1);
      if (!valor || /max-age=0/i.test(sc)) this.cookies.delete(nombre);
      else this.cookies.set(nombre, valor);
    }
    const json = (await res.json().catch(() => null)) as any;
    return { status: res.status, json };
  }

  get = (ruta: string) => this.pedir("GET", ruta);
  post = (ruta: string, cuerpo: unknown = {}) => this.pedir("POST", ruta, cuerpo);
  put = (ruta: string, cuerpo: unknown) => this.pedir("PUT", ruta, cuerpo);
  patch = (ruta: string, cuerpo: unknown) => this.pedir("PATCH", ruta, cuerpo);
}

/** Entorno con un dueño y un colaborador, y la tablet ya autorizada. */
export async function entornoConUsuarios() {
  const base = await crearEntorno();
  const duenoId = await crearUsuario(base.DB, {
    nombre: "Don Carlos",
    rol: "dueno",
    pin: "1234",
    correo: "dueno@ejemplo.com",
    contrasena: "contrasena-segura",
  });
  const colaboradorId = await crearUsuario(base.DB, { nombre: "Luis", rol: "colaborador", pin: "5678" });
  const dueno = new Cliente(base.env);
  const r = await dueno.post("/auth/dueno", { correo: "dueno@ejemplo.com", contrasena: "contrasena-segura" });
  if (r.status !== 200) throw new Error("No se pudo entrar como dueño: " + JSON.stringify(r.json));
  // El colaborador usa la misma tablet (misma cookie de dispositivo)
  const colaborador = new Cliente(base.env);
  colaborador.cookies.set("cw_disp", dueno.cookies.get("cw_disp")!);
  const r2 = await colaborador.post("/auth/pin", { usuarioId: colaboradorId, pin: "5678" });
  if (r2.status !== 200) throw new Error("No se pudo entrar como colaborador: " + JSON.stringify(r2.json));
  return { ...base, duenoId, colaboradorId, dueno, colaborador };
}
