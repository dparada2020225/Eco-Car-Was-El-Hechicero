import { afterEach, describe, expect, it, vi } from "vitest";
import { respaldar, ultimoRespaldo } from "../src/worker/respaldo/respaldo";
import { obtenerDb } from "../src/worker/db";
import { montarApp } from "./ayudas";

/** Hoja de Google falsa en memoria: entiende solo las llamadas que hace el respaldo. */
function hojaFalsa() {
  const pestanas = new Map<string, unknown[][]>([["Hoja 1", []]]);
  const partir = (rango: string) => {
    const m = /^'(.+)'!([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/.exec(rango)!;
    return { pestana: m[1], fila: m[3] ? Number(m[3]) : 1 };
  };
  const fetchFalso = vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    if (u.hostname === "oauth2.googleapis.com") return Response.json({ access_token: "token-falso" });
    const ruta = decodeURIComponent(u.pathname.replace(/^\/v4\/spreadsheets\/[^/:]+/, ""));
    const cuerpo = init?.body ? JSON.parse(String(init.body)) : {};
    if (ruta === "" ) return Response.json({ sheets: [...pestanas.keys()].map((title) => ({ properties: { title } })) });
    if (ruta === ":batchUpdate") {
      for (const r of cuerpo.requests) pestanas.set(r.addSheet.properties.title, []);
      return Response.json({});
    }
    if (ruta === "/values:batchUpdate") {
      for (const d of cuerpo.data) {
        const { pestana, fila } = partir(d.range);
        const hoja = pestanas.get(pestana)!;
        d.values.forEach((v: unknown[], i: number) => (hoja[fila - 1 + i] = v));
      }
      return Response.json({});
    }
    const valores = /^\/values\/(.+?)(:append|:clear)?$/.exec(ruta);
    if (valores) {
      const { pestana } = partir(valores[1]);
      const hoja = pestanas.get(pestana)!;
      if (valores[2] === ":append") hoja.push(...cuerpo.values);
      else if (valores[2] === ":clear") hoja.length = 0;
      else return Response.json({ values: hoja.map((f) => [f?.[0]]) });
      return Response.json({});
    }
    return new Response("no", { status: 400 });
  });
  return { pestanas, fetchFalso };
}

afterEach(() => vi.unstubAllGlobals());

describe("respaldo a Google Sheets", () => {
  it("crea las pestañas, agrega lavados/detalle/cierre y no duplica al repetir", async () => {
    const t = await montarApp();
    const { pestanas, fetchFalso } = hojaFalsa();
    await t.autorizarTablet();
    await t.entrar(1, "1234");
    const a = await t.pedir("/api/lavados", { method: "POST", body: { placa: "P123ABC", tipoVehiculoId: 1, servicioIds: [2, 3], lavadorId: 2 } });
    await t.pedir(`/api/lavados/${a.json.id}/cobrar`, { method: "POST", body: { metodoPago: "tarjeta" } });
    const vista = await t.pedir("/api/cierre/hoy");
    await t.pedir("/api/cierre", { method: "POST", body: { dia: vista.json.dia, efectivoContadoCentavos: 0 } });

    // Llave generada al vuelo (solo para firmar el JWT; el token lo da el fetch falso)
    const par = (await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign"],
    )) as CryptoKeyPair;
    const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", par.privateKey)).toString("base64");
    const env = {
      ...t.env,
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "respaldo@ejemplo.iam.gserviceaccount.com",
      GOOGLE_PRIVATE_KEY: `-----BEGIN PRIVATE KEY-----\\n${pkcs8}\\n-----END PRIVATE KEY-----`,
      SHEETS_RESPALDO_ID: "hoja-falsa",
    };
    vi.stubGlobal("fetch", fetchFalso);
    const db = obtenerDb(t.env.DB);

    const r1 = await respaldar(env, db, "manual", 1);
    expect(r1).toMatchObject({ ok: true, lavados: 1, items: 2, cierres: 1 });
    expect([...pestanas.keys()]).toEqual(["Hoja 1", "Lavados", "Detalle", "Cierres", "Catálogo"]);
    expect(pestanas.get("Lavados")).toHaveLength(2); // encabezado + 1
    expect(pestanas.get("Lavados")![1].slice(0, 9)).toEqual([a.json.id, vista.json.dia, expect.any(String), "P123ABC", "Carro", "Lavador de prueba", "Dueño de prueba", "Entregado", 75]);
    expect(pestanas.get("Detalle")).toHaveLength(3);
    expect(pestanas.get("Cierres")![1][2]).toBe(75);
    expect(pestanas.get("Catálogo")![0]).toEqual(["Servicio", "Tipo", "Activo", "Carro (Q)", "Camioneta (Q)", "Pick-up (Q)", "Moto (Q)"]);

    // Lo anulan después y se vuelve a respaldar: se actualiza la fila, no se duplica
    await t.pedir(`/api/lavados/${a.json.id}/anular`, { method: "POST", body: { motivo: "Prueba de respaldo" } });
    const r2 = await respaldar(env, db, "cron");
    expect(r2.ok).toBe(true);
    expect(pestanas.get("Lavados")).toHaveLength(2);
    expect(pestanas.get("Detalle")).toHaveLength(3);
    expect(pestanas.get("Lavados")![1][14]).toBe("SÍ");

    expect(r2).toMatchObject({ ok: true, lavados: 1, cierres: 0 });

    // Sin cambios nuevos: no manda filas, solo el catálogo
    const r3 = await respaldar(env, db, "manual", 1);
    expect(r3).toMatchObject({ ok: true, lavados: 0, items: 0, cierres: 0 });

    // Un lavado de días anteriores que se cobra después también se actualiza en la hoja
    const b = await t.pedir("/api/lavados", { method: "POST", body: { placa: "M456DEF", tipoVehiculoId: 4, servicioIds: [1], lavadorId: 1 } });
    await respaldar(env, db, "manual", 1);
    expect(pestanas.get("Lavados")![2][7]).toBe("En espera");
    await t.pedir(`/api/lavados/${b.json.id}/cobrar`, { method: "POST", body: { metodoPago: "efectivo", montoRecibidoCentavos: 2000 } });
    const r4 = await respaldar(env, db, "cron");
    expect(r4).toMatchObject({ ok: true, lavados: 1 });
    expect(pestanas.get("Lavados")).toHaveLength(3);
    expect(pestanas.get("Lavados")![2][7]).toBe("Entregado");

    const ultimo = await ultimoRespaldo(db);
    expect(ultimo).toMatchObject({ ok: true, origen: "cron", pendientes: 0 });
  });

  it("respalda inventario, clientes y gastos en sus pestañas, sin duplicar", async () => {
    const t = await montarApp();
    const { pestanas, fetchFalso } = hojaFalsa();
    await t.DB.prepare("UPDATE usuarios SET superadmin = 1 WHERE id = 1").run();
    await t.autorizarTablet();
    await t.entrar(1, "1234");
    for (const m of ["inventario", "clientes", "gastos"]) {
      await t.pedir(`/api/superadmin/modulos/${m}`, { method: "PUT", body: { activo: true } });
    }
    const item = await t.pedir("/api/inventario", { method: "POST", body: { tipo: "producto", nombre: "Cera", unidad: "litro", cantidad: 3 } });
    await t.pedir("/api/clientes", { method: "POST", body: { nombre: "Ana", telefono: "55551234", placas: ["P123ABC"] } });
    await t.pedir("/api/gastos", { method: "POST", body: { categoria: "Agua", descripcion: "Garrafones", montoCentavos: 2500, metodoPago: "efectivo" } });

    const par = (await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign"],
    )) as CryptoKeyPair;
    const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", par.privateKey)).toString("base64");
    const env = {
      ...t.env,
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "respaldo@ejemplo.iam.gserviceaccount.com",
      GOOGLE_PRIVATE_KEY: `-----BEGIN PRIVATE KEY-----\\n${pkcs8}\\n-----END PRIVATE KEY-----`,
      SHEETS_RESPALDO_ID: "hoja-falsa",
    };
    vi.stubGlobal("fetch", fetchFalso);
    const db = obtenerDb(t.env.DB);
    const r1 = await respaldar(env, db, "manual", 1);
    expect(r1.ok).toBe(true);
    expect(r1.mensaje).toMatch(/filas más de los módulos/);
    expect(pestanas.get("Inventario")?.[1]?.slice(0, 6)).toEqual([item.json.item.id, "Producto", "Cera", "", 3, "litro"]);
    expect(pestanas.get("Movimientos inventario")).toHaveLength(2);
    expect(pestanas.get("Clientes")?.[1]?.slice(1, 4)).toEqual(["Ana", "55551234", "P123ABC"]);
    expect(pestanas.get("Gastos")?.[1]?.[4]).toBe(25);
    // Sin pestañas vacías de módulos sin datos
    expect(pestanas.has("Citas")).toBe(false);

    // Se usa producto: se actualiza su fila y se agrega el movimiento
    await t.pedir(`/api/inventario/${item.json.item.id}/movimiento`, { method: "POST", body: { tipo: "salida", cantidad: 1 } });
    await respaldar(env, db, "cron");
    expect(pestanas.get("Inventario")).toHaveLength(2);
    expect(pestanas.get("Inventario")![1][4]).toBe(2);
    expect(pestanas.get("Movimientos inventario")).toHaveLength(3);
  });

  it("guarda el error si Google rechaza (p. ej. hoja no compartida)", async () => {
    const t = await montarApp();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "invalid_grant", error_description: "Invalid JWT" }, { status: 400 })));
    const env = { ...t.env, GOOGLE_SERVICE_ACCOUNT_EMAIL: "x@y.com", GOOGLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nAAAA\\n-----END PRIVATE KEY-----", SHEETS_RESPALDO_ID: "x" };
    const db = obtenerDb(t.env.DB);
    const r = await respaldar(env, db, "manual", 1);
    expect(r.ok).toBe(false);
    const ultimo = await ultimoRespaldo(db);
    expect(ultimo).toMatchObject({ ok: false, origen: "manual" });
  });
});
