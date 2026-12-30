import { afterEach, describe, expect, it, vi } from "vitest";
import { retoDe } from "../src/shared/google-oauth";
import { montarApp } from "./ayudas";

afterEach(() => vi.unstubAllGlobals());

const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64url");
type Cambios = Record<string, unknown>;

async function montar() {
  const t = await montarApp();
  Object.assign(t.env, { GOOGLE_CLIENT_ID: "cliente", GOOGLE_CLIENT_SECRET: "secreto" });
  /** Va a Google y vuelve. `token` cambia lo que dice Google; `vuelta` cambia los parámetros de regreso. */
  async function google(token: Cambios = {}, vuelta: Record<string, string> = {}, sinCookie = false) {
    const ida = await t.app.request("https://carwash.test/api/acceso/google", {}, t.env);
    const url = new URL(ida.headers.get("location") ?? "");
    const cookie = (ida.headers.getSetCookie()[0] ?? "").split(";")[0] ?? "";
    vi.stubGlobal("fetch", async (_u: string, init: { body: URLSearchParams }) => {
      // Google revisa el PKCE: el verificador tiene que ser el del reto
      if ((await retoDe(init.body.get("code_verifier") ?? "")) !== url.searchParams.get("code_challenge")) return Response.json({ error: "invalid_grant" }, { status: 400 });
      const datos = { iss: "https://accounts.google.com", aud: "cliente", exp: Date.now() / 1000 + 600, nonce: url.searchParams.get("nonce"), sub: "g-1", email: "Dueno@ejemplo.com", email_verified: true, ...token };
      return Response.json({ id_token: `${b64({ alg: "RS256" })}.${b64(datos)}.firma` });
    });
    const q = new URLSearchParams({ code: "abc", state: url.searchParams.get("state") ?? "", ...vuelta });
    const r = await t.app.request(`https://carwash.test/api/acceso/google/vuelta?${q}`, { headers: sinCookie ? {} : { cookie } }, t.env);
    const sesion = r.headers.getSetCookie().filter((x) => !/max-age=0/i.test(x)).map((x) => x.split(";")[0]).join("; ");
    return { url, ida, destino: r.headers.get("location"), sesion };
  }
  const con = (cookie: string, ruta: string, method = "GET", body?: object) =>
    t.app.request(`https://carwash.test${ruta}`, { method, headers: { cookie, "content-type": "application/json" }, ...(body && { body: JSON.stringify(body) }) }, t.env);
  return { t, google, con };
}

describe("entrar con Google", () => {
  it("autoriza la tablet, borra la contraseña y manda la cookie de ida protegida", async () => {
    const { t, google, con } = await montar();
    const r = await google();
    expect(r.url.origin).toBe("https://accounts.google.com");
    expect(r.url.searchParams.get("redirect_uri")).toBe("https://carwash.test/api/acceso/google/vuelta");
    expect(r.ida.headers.getSetCookie()[0]).toMatch(/HttpOnly.*Secure.*SameSite=Lax/);
    expect(r.destino).toBe("/");
    expect((await con(r.sesion, "/api/usuarios")).status).toBe(200);
    expect((await t.autorizarTablet()).status).toBe(401);
    expect(await t.DB.prepare("SELECT contrasena_hash AS h FROM usuarios WHERE id = 1").first()).toEqual({ h: null });
  });

  it.each([
    ["otra aplicación", { aud: "otra" }],
    ["otro emisor", { iss: "https://malo.ejemplo" }],
    ["vencido", { exp: 1 }],
    ["nonce de otra solicitud", { nonce: "x" }],
    ["correo sin verificar", { email_verified: false }],
  ])("rechaza un id_token: %s", async (_n, cambio) => {
    const { google } = await montar();
    const r = await google(cambio);
    expect([r.destino, r.sesion]).toEqual(["/autorizar?google=error", ""]);
  });

  it("rechaza la vuelta con otro state, sin cookie o cancelada", async () => {
    const { google } = await montar();
    expect((await google({}, { state: "otro" })).destino).toBe("/autorizar?google=error");
    expect((await google({}, {}, true)).destino).toBe("/autorizar?google=error");
    expect((await google({}, { error: "access_denied" })).destino).toBe("/autorizar?google=cancelado");
  });

  it("solo entran dueños activos, y siempre la misma cuenta de Google", async () => {
    const { t, google } = await montar();
    expect((await google({ email: "nadie@ejemplo.com", sub: "g-9" })).destino).toBe("/autorizar?google=sin_permiso");
    expect((await google()).destino).toBe("/");
    expect((await google({ sub: "g-2" })).destino).toBe("/autorizar?google=sin_permiso");
    expect((await google({ email: "correo-nuevo@ejemplo.com" })).destino).toBe("/");
    await t.DB.prepare("UPDATE usuarios SET activo = 0 WHERE id = 1").run();
    expect((await google()).destino).toBe("/autorizar?google=sin_permiso");
  });

  it("cerrar las demás tablets y cambiar el correo cierran las sesiones viejas", async () => {
    const { google, con } = await montar();
    const [a, b] = [await google(), await google()];
    await new Promise((r) => setTimeout(r, 5));
    const r = await con(b.sesion, "/api/acceso/cerrar-tablets", "POST", {});
    const nueva = r.headers.getSetCookie().map((x) => x.split(";")[0]).join("; ");
    expect((await con(a.sesion, "/api/usuarios")).status).toBe(401);
    expect((await con(nueva, "/api/usuarios")).status).toBe(200);
    await new Promise((x) => setTimeout(x, 5));
    expect((await con(nueva, "/api/usuarios/1", "PATCH", { correo: "otro@ejemplo.com" })).status).toBe(200);
    expect((await con(nueva, "/api/usuarios")).status).toBe(401);
    expect((await google()).destino).toBe("/autorizar?google=sin_permiso");
    expect((await google({ email: "otro@ejemplo.com", sub: "g-3" })).destino).toBe("/");
  });

  it("con Google, un dueño nuevo no necesita contraseña; sin Google sí", async () => {
    const { t, google, con } = await montar();
    const { sesion } = await google();
    const datos = { nombre: "Otro", rol: "dueno", pin: "4321", correo: "socio@ejemplo.com" };
    expect((await con(sesion, "/api/usuarios", "POST", datos)).status).toBe(201);
    delete t.env.GOOGLE_CLIENT_ID;
    expect((await con(sesion, "/api/usuarios", "POST", { ...datos, correo: "socio2@ejemplo.com" })).status).toBe(400);
  });

  it("si falta la migración, Google no entra pero la contraseña sigue sirviendo", async () => {
    const { t, google } = await montar();
    await t.DB.prepare("DROP TABLE cuentas_google").run();
    expect((await google()).destino).toBe("/autorizar?google=error");
    expect((await t.autorizarTablet()).status).toBe(200);
  });
});
