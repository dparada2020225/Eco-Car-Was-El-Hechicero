import { expect, it } from "vitest";
import { montarApp } from "./ayudas";
// Simula que otra tablet cambia el lavado entre que esta lo lee y lo guarda.
type T = Awaited<ReturnType<typeof montarApp>>;
async function preparar(anticipo: number) {
  const t = await montarApp();
  await t.autorizarTablet();
  await t.DB.prepare("INSERT INTO modulos (clave, activo, actualizado_en) VALUES ('cobros',1,0),('cobros_avanzados',1,0) ON CONFLICT(clave) DO UPDATE SET activo=1").run();
  const cat = (await t.pedir("/api/catalogo")).json;
  const tipo = cat.tiposVehiculo[0].id;
  const s = cat.servicios.find((x: any) => x.tipo === "principal" && cat.precios.some((p: { servicioId: number; tipoVehiculoId: number }) => p.servicioId === x.id && p.tipoVehiculoId === tipo)).id;
  const { id } = (await t.pedir("/api/lavados", { method: "POST", body: { placa: "P123ABC", tipoVehiculoId: tipo, servicioIds: [s], lavadorId: null } })).json;
  if (anticipo) await t.pedir(`/api/lavados/${id}/anticipo`, { method: "POST", body: { centavos: anticipo, metodoPago: "efectivo" } });
  return { t, id };
}
function alGuardar(t: T, sql: string) {
  const real = t.env.DB; let hecho = false;
  const DB = new Proxy(real, { get(o, k) {
    if (k === "prepare") return (q: string) => { const st = o.prepare(q);
      if (hecho || !/^update "lavados"/i.test(q)) return st;
      return new Proxy(st, { get(s, kk) { const v = (s as any)[kk]; if (kk !== "bind") return typeof v === "function" ? v.bind(s) : v;
        return (...a: unknown[]) => { const b = s.bind(...a); const env = (f: "run" | "all" | "raw") => async (...x: any[]) => { if (!hecho) { hecho = true; await real.prepare(sql).run(); } return (b as any)[f](...x); };
          return { run: env("run"), all: env("all"), raw: env("raw") }; }; } }); };
    const v = (o as any)[k]; return typeof v === "function" ? v.bind(o) : v; } });
  (t.env as any).DB = DB;
}
it("si otra tablet anota un anticipo mientras se cobra, no cobra de más", async () => {
  const { t, id } = await preparar(0);
  alGuardar(t, `UPDATE lavados SET anticipo_centavos = 1000, anticipo_metodo='efectivo', anticipo_dia='2026-12-30' WHERE id = ${id}`);
  const r = await t.pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { metodoPago: "tarjeta" } });
  expect(r.status).toBe(409);
});
it("no quita el anticipo de un lavado que se acaba de cobrar", async () => {
  const { t, id } = await preparar(1000);
  alGuardar(t, `UPDATE lavados SET estado='entregado', metodo_pago='efectivo' WHERE id = ${id}`);
  const r = await t.pedir(`/api/lavados/${id}/anticipo/quitar`, { method: "POST", body: {} });
  const f = await t.DB.prepare("SELECT estado, anticipo_centavos FROM lavados WHERE id=?").bind(id).first();
  expect(r.status).toBe(409); expect(f).toEqual({ estado: "entregado", anticipo_centavos: 1000 });
});
