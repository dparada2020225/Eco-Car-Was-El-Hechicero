import { afterEach, describe, expect, it, vi } from "vitest";
import { montarApp } from "./ayudas";
import { calcularCierre } from "../src/shared/cierre";

const MIN = 60_000;

describe("sesión por inactividad", () => {
  afterEach(() => vi.restoreAllMocks());

  it("al dueño se le cierra a los 5 minutos sin tocar; tocando, sigue", async () => {
    const t = await montarApp();
    let ahora = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => ahora);
    await t.autorizarTablet();
    expect((await t.entrar(1, "1234")).status).toBe(200);
    // Toca la tablet cada 4 minutos: no se cierra
    for (let i = 0; i < 3; i++) {
      ahora += 4 * MIN;
      expect((await t.pedir("/api/lavados/tablero", { activo: true })).status).toBe(200);
    }
    // El tablero se refresca solo (sin tocar): eso no cuenta como actividad
    ahora += 4 * MIN;
    expect((await t.pedir("/api/lavados/tablero")).status).toBe(200);
    ahora += 3 * MIN;
    const r = await t.pedir("/api/lavados/tablero");
    expect(r.status).toBe(401);
    expect(r.json.motivo).toBe("inactividad");
    expect((await t.pedir("/api/acceso/estado")).json.usuario).toBeNull();
  });

  it("al lavador le da 15 minutos", async () => {
    const t = await montarApp();
    let ahora = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => ahora);
    await t.autorizarTablet();
    await t.pedir("/api/acceso/salir", { method: "POST" });
    expect((await t.entrar(2, "5678")).status).toBe(200);
    ahora += 12 * MIN;
    expect((await t.pedir("/api/lavados/tablero")).status).toBe(200);
    ahora += 5 * MIN;
    expect((await t.pedir("/api/lavados/tablero")).status).toBe(401);
  });
});

describe("lo que cobró cada uno", () => {
  it("suma por quien cobró, con los anticipos de quien los recibió", () => {
    const base = { anulado: false, estado: "entregado", lavadorId: 3, lavadorNombre: "Luis" };
    const r = calcularCierre(
      [
        { ...base, totalCentavos: 6000, metodoPago: "efectivo", cobradorId: 2, cobradorNombre: "Carlos" },
        { ...base, totalCentavos: 3500, metodoPago: "tarjeta", cobradorId: 2, cobradorNombre: "Carlos" },
        { ...base, totalCentavos: 9000, anticipoCentavos: 4000, metodoPago: "efectivo", cobradorId: 1, cobradorNombre: "Gerardo" },
      ],
      null,
      { anticipos: [{ centavos: 2000, metodo: "efectivo", porId: 2, porNombre: "Carlos" }] },
    );
    const carlos = r.porCobrador.find((c) => c.nombre === "Carlos")!;
    expect(carlos.porMetodo).toEqual({ efectivo: 8000, tarjeta: 3500, transferencia: 0 });
    expect(r.porCobrador.find((c) => c.nombre === "Gerardo")!.porMetodo.efectivo).toBe(5000);
    expect(r.efectivoEsperadoCentavos).toBe(13000);
  });
});
