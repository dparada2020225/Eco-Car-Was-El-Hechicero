import { afterEach, describe, expect, it, vi } from "vitest";
import { ejecutarRespaldo } from "../src/worker/respaldo";
import { entornoConUsuarios } from "./ayuda";

/** Google simulado: guarda las pestañas en memoria. */
function googleFalso() {
  const hojas = new Map<string, unknown[][]>();
  const llamadas: string[] = [];
  const pestana = (rango: string) => decodeURIComponent(rango).split("!")[0].replace(/^'|'$/g, "");
  const fetchFalso = vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const metodo = init?.method ?? "GET";
    llamadas.push(`${metodo} ${url.hostname}${decodeURIComponent(url.pathname)}`);
    const json = (d: unknown) => new Response(JSON.stringify(d), { headers: { "content-type": "application/json" } });
    if (url.hostname === "oauth2.googleapis.com") {
      const cuerpo = new URLSearchParams(String(init?.body));
      expect(cuerpo.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
      return json({ access_token: "token-falso" });
    }
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer token-falso");
    const [, rango, accion] = url.pathname.match(/\/values\/([^:]+)(?::(\w+))?$/) ?? [];
    if (url.pathname.endsWith(":batchUpdate")) {
      for (const r of JSON.parse(String(init?.body)).requests) hojas.set(r.addSheet.properties.title, []);
      return json({});
    }
    if (!rango) return json({ sheets: [...hojas.keys()].map((title) => ({ properties: { title } })) });
    const p = pestana(rango);
    if (accion === "append") {
      hojas.get(p)!.push(...JSON.parse(String(init?.body)).values);
      return json({});
    }
    if (accion === "clear") {
      hojas.set(p, []);
      return json({});
    }
    if (metodo === "PUT") {
      hojas.set(p, JSON.parse(String(init?.body)).values);
      return json({});
    }
    const filas = hojas.get(p) ?? [];
    return json(filas.length ? { values: [filas.map((f) => f[0])] } : {});
  });
  return { hojas, llamadas, fetchFalso };
}

describe("respaldo a Google Sheets", () => {
  let mf: { dispose(): Promise<void> } | undefined;
  afterEach(async () => {
    vi.unstubAllGlobals();
    await mf?.dispose();
  });

  it("sin secretos registra el fallo", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const r = await ejecutarRespaldo(e.env, "manual");
    expect(r.ok).toBe(false);
    expect(r.mensaje).toMatch(/Faltan los secretos/);
    const fila = await e.DB.prepare("SELECT ok, mensaje FROM respaldos").first<{ ok: number; mensaje: string }>();
    expect(fila?.ok).toBe(0);
  });

  it("agrega lavados, detalle y cierre sin duplicar, y reescribe el catálogo", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    // Llave RSA de prueba
    const par = (await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", par.privateKey)).toString("base64");
    const env = {
      ...e.env,
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "respaldo@ejemplo.iam.gserviceaccount.com",
      GOOGLE_PRIVATE_KEY: `-----BEGIN PRIVATE KEY-----\\n${pkcs8}\\n-----END PRIVATE KEY-----\\n`,
      SHEETS_RESPALDO_ID: "hoja-de-prueba",
    };

    const c = e.colaborador;
    const nuevo = async (placa: string) =>
      (await c.post("/lavados", { placa, tipoVehiculoId: 1, servicioIds: [2, 3], lavadorId: e.colaboradorId })).json.lavado;
    const a = await nuevo("P111AAA");
    const b = await nuevo("P222BBB"); // sigue en espera: no se respalda todavía
    for (const estado of ["lavando", "listo"]) await c.post(`/lavados/${a.id}/estado`, { estado });
    await c.post(`/lavados/${a.id}/estado`, { estado: "entregado", pago: { metodo: "tarjeta" } });
    await e.dueno.post("/caja/cierre", { efectivoContadoCentavos: 0 });

    const g = googleFalso();
    vi.stubGlobal("fetch", g.fetchFalso);

    const r1 = await ejecutarRespaldo(env, "cron");
    expect(r1).toMatchObject({ ok: true, lavados: 1, detalles: 2, cierres: 1 });
    expect([...g.hojas.keys()].sort()).toEqual(["Catálogo", "Cierres", "Detalle", "Lavados"]);
    const lav = g.hojas.get("Lavados")!;
    expect(lav[0][0]).toBe("Clave");
    expect(lav[1]).toEqual(expect.arrayContaining([String(a.id), "P111AAA", "Entregado", 75, "Tarjeta"]));
    expect(g.hojas.get("Catálogo")![0]).toEqual(["Servicio", "Categoría", "Activo", "Carro (Q)", "Camioneta (Q)", "Pick-up (Q)", "Moto (Q)"]);
    // Solo el scope de Sheets y solo hosts de Google
    expect(g.llamadas.every((l) => /oauth2\.googleapis\.com|sheets\.googleapis\.com/.test(l))).toBe(true);

    // Segundo respaldo sin cambios: no duplica
    const r2 = await ejecutarRespaldo(env, "manual");
    expect(r2).toMatchObject({ ok: true, lavados: 0, detalles: 0, cierres: 0 });
    expect(g.hojas.get("Lavados")).toHaveLength(2);

    // Anular uno ya respaldado agrega una fila con clave "<id>-A"; el otro se entrega y entra
    await e.dueno.post(`/lavados/${a.id}/anular`, { motivo: "Prueba de anulación" });
    for (const estado of ["lavando", "listo"]) await c.post(`/lavados/${b.id}/estado`, { estado });
    await c.post(`/lavados/${b.id}/estado`, { estado: "entregado", pago: { metodo: "efectivo", pagadoConCentavos: 7500 } });
    const r3 = await ejecutarRespaldo(env, "manual");
    expect(r3).toMatchObject({ ok: true, lavados: 2, detalles: 2 });
    expect(g.hojas.get("Lavados")!.map((f) => f[0])).toEqual(["Clave", String(a.id), `${a.id}-A`, String(b.id)]);
    expect(g.hojas.get("Detalle")).toHaveLength(5);
  });
});
