import { describe, expect, it } from "vitest";
import { responder } from "../src/publico/index";
import { codigoDelPaso, PASO_MS } from "../src/shared/totp";
import { montarApp } from "./ayudas";

type T = Awaited<ReturnType<typeof montarApp>>;
const cookiesDe = (t: T) => [...t.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
const con = (t: T, cookie: string, ruta: string, body?: unknown) =>
  t.app.request(
    `https://carwash.test${ruta}`,
    { method: body ? "POST" : "GET", headers: { cookie, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) },
    t.env,
  );

describe("cookies viejas", () => {
  it("cambiar la contraseña cierra las demás tablets, no la propia", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    const robada = cookiesDe(t);
    expect((await con(t, robada, "/api/usuarios")).status).toBe(200);
    expect((await t.pedir("/api/usuarios/1", { method: "PATCH", body: { contrasena: "otra-contrasena-1" } })).status).toBe(200);
    expect((await con(t, robada, "/api/usuarios")).status).toBe(401);
    expect((await con(t, robada, "/api/acceso/usuarios")).status).toBe(401);
    expect((await t.pedir("/api/usuarios")).status).toBe(200);
  });

  it("cambiar el PIN cierra las otras sesiones de esa persona", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.entrar(2, "5678");
    const vieja = cookiesDe(t);
    expect((await con(t, vieja, "/api/lavados/tablero")).status).toBe(200);
    await t.entrar(1, "1234");
    await t.pedir("/api/usuarios/2", { method: "PATCH", body: { pin: "9999" } });
    expect((await con(t, vieja, "/api/lavados/tablero")).status).toBe(401);
  });

  it("quitar la autorización sirve aunque alguien haya copiado las cookies", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    const copiadas = cookiesDe(t);
    await t.pedir("/api/acceso/desautorizar", { method: "POST" });
    expect((await con(t, copiadas, "/api/usuarios")).status).toBe(401);
    expect((await con(t, copiadas, "/api/acceso/entrar", { usuarioId: 1, pin: "1234" })).status).toBe(401);
  });
});

describe("adivinar", () => {
  it("60 PIN a la vez no se saltan el bloqueo", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.entrar(2, "5678");
    const ck = cookiesDe(t);
    const rs = await Promise.all(Array.from({ length: 60 }, (_, i) => con(t, ck, "/api/acceso/entrar", { usuarioId: 1, pin: String(2000 + i) })));
    expect(rs.filter((r) => r.status === 401)).toHaveLength(4);
    expect(rs.filter((r) => r.status === 429)).toHaveLength(56);
    expect((await con(t, ck, "/api/acceso/entrar", { usuarioId: 1, pin: "1234" })).status).toBe(429);
  });

  it("autorizar tablets se frena por conexión", async () => {
    const t = await montarApp();
    const probar = () => t.pedir("/api/acceso/autorizar", { method: "POST", body: { correo: "nadie@ejemplo.com", contrasena: "x" } });
    for (let i = 0; i < 20; i++) expect((await probar()).status).toBe(401);
    expect((await probar()).status).toBe(429);
  });
});

describe("dos pasos", () => {
  const paso = () => Math.floor(Date.now() / PASO_MS);

  it("coincide con el ejemplo del RFC 6238", async () => {
    expect(await codigoDelPaso("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 1)).toBe("287082");
  });

  it("se activa, se pide al autorizar, no repite códigos y el respaldo sirve una vez", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    expect((await t.pedir("/api/acceso/dos-pasos/iniciar", { method: "POST", body: { contrasena: "mala" } })).status).toBe(400);
    const { clave } = (await t.pedir("/api/acceso/dos-pasos/iniciar", { method: "POST", body: { contrasena: "contrasena-segura" } })).json;
    const guardado = await t.DB.prepare("SELECT secreto_cifrado AS s FROM segundo_factor").first<{ s: string }>();
    expect(guardado?.s).not.toContain(clave);
    const primero = await codigoDelPaso(clave, paso() - 1);
    const r = await t.pedir("/api/acceso/dos-pasos/confirmar", { method: "POST", body: { codigo: primero } });
    expect(r.json.respaldos).toHaveLength(8);

    const entrar = (codigo?: string) =>
      t.pedir("/api/acceso/autorizar", { method: "POST", body: { correo: "dueno@ejemplo.com", contrasena: "contrasena-segura", ...(codigo && { codigo }) } });
    const sin = await entrar();
    expect([sin.status, sin.json.codigo]).toEqual([401, "falta_codigo"]);
    expect((await entrar(primero)).status).toBe(401);
    expect((await entrar(await codigoDelPaso(clave, paso() + 1))).status).toBe(200);
    expect((await entrar(r.json.respaldos[0])).status).toBe(200);
    expect((await entrar(r.json.respaldos[0])).status).toBe(401);
  });

  it("si la migración no está aplicada, la app sigue funcionando", async () => {
    const t = await montarApp();
    await t.DB.prepare("DROP TABLE segundo_factor").run();
    await t.DB.prepare("DROP TABLE limites").run();
    expect((await t.autorizarTablet()).status).toBe(200);
    expect((await t.pedir("/api/acceso/dos-pasos")).json.disponible).toBe(false);
    expect((await t.pedir("/api/acceso/dos-pasos/iniciar", { method: "POST", body: { contrasena: "contrasena-segura" } })).status).toBe(409);
  });
});

describe("página pública", () => {
  it("manda CSP con el hash de su script y no consulta la base en cada visita", async () => {
    const t = await montarApp();
    await t.DB.prepare("INSERT INTO modulos (clave, activo) VALUES ('pagina_publica', 1) ON CONFLICT(clave) DO UPDATE SET activo = 1").run();
    let consultas = 0;
    const DB = { prepare: (q: string) => (consultas++, t.DB.prepare(q)) } as unknown as D1Database;
    const env = { DB, ASSETS: {} as Fetcher };
    const url = new URL("https://copia.ejemplo/");
    const r = await responder(url, env);
    expect(r.headers.get("content-security-policy")).toMatch(/script-src 'self' 'sha256-[^']+';/);
    expect(r.headers.get("strict-transport-security")).toContain("max-age");
    const antes = consultas;
    await responder(url, env);
    expect(consultas).toBe(antes);
    await responder(url, env, Date.now() + 31_000);
    expect(consultas).toBeGreaterThan(antes);
    expect((await responder(new URL("https://copia.ejemplo/entrar"), env)).status).toBe(404);
  });
});
