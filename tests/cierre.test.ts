import { afterEach, describe, expect, it } from "vitest";
import { calcularCierre, type LavadoParaCierre } from "../src/shared/cierre";
import { entornoConUsuarios } from "./ayuda";

const l = (p: Partial<LavadoParaCierre>): LavadoParaCierre => ({
  totalCentavos: 5000,
  estado: "entregado",
  metodoPago: "efectivo",
  lavadorId: 1,
  lavador: "Luis",
  anulado: false,
  ...p,
});

describe("cierre del día (cálculo)", () => {
  it("suma por método y por lavador, y calcula la diferencia del efectivo", () => {
    const r = calcularCierre(
      [
        l({ totalCentavos: 7500 }),
        l({ totalCentavos: 3500, metodoPago: "tarjeta" }),
        l({ totalCentavos: 6000, lavadorId: 2, lavador: "Ana" }),
        l({ totalCentavos: 4000, metodoPago: "transferencia", lavadorId: 2, lavador: "Ana" }),
        l({ totalCentavos: 9999, anulado: true }),
        l({ totalCentavos: 3000, estado: "lavando", metodoPago: null }),
      ],
      13000,
    );
    expect(r.cantidadLavados).toBe(4);
    expect(r.totalCentavos).toBe(21000);
    expect(r.porMetodo).toEqual({ efectivo: 13500, tarjeta: 3500, transferencia: 4000 });
    expect(r.efectivoEsperadoCentavos).toBe(13500);
    expect(r.diferenciaCentavos).toBe(-500); // faltan Q5
    expect(r.anulados).toBe(1);
    expect(r.pendientes).toBe(1);
    expect(r.porLavador).toEqual([
      { lavadorId: 1, lavador: "Luis", cantidad: 2, totalCentavos: 11000 },
      { lavadorId: 2, lavador: "Ana", cantidad: 2, totalCentavos: 10000 },
    ]);
  });

  it("un día sin lavados da ceros", () => {
    const r = calcularCierre([], 0);
    expect(r).toMatchObject({ cantidadLavados: 0, totalCentavos: 0, efectivoEsperadoCentavos: 0, diferenciaCentavos: 0 });
  });

  it("sin efectivo contado la diferencia queda pendiente", () => {
    expect(calcularCierre([l({})]).diferenciaCentavos).toBeNull();
  });
});

describe("cierre del día (API)", () => {
  let mf: { dispose(): Promise<void> } | undefined;
  afterEach(async () => mf?.dispose());

  it("guarda el cierre con lo cobrado hoy, ignorando anulados y pendientes", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const c = e.colaborador;
    const crear = async (placa: string, servicioIds: number[], tipo = 1) =>
      (await c.post("/lavados", { placa, tipoVehiculoId: tipo, servicioIds, lavadorId: e.colaboradorId })).json.lavado;
    const entregar = async (id: number, pago: object) => {
      for (const estado of ["lavando", "listo"]) await c.post(`/lavados/${id}/estado`, { estado });
      const r = await c.post(`/lavados/${id}/estado`, { estado: "entregado", pago });
      expect(r.status).toBe(200);
    };

    const a = await crear("P111AAA", [2]); // Q60 completo carro
    const b = await crear("P222BBB", [1, 4], 2); // Q45 + Q50 camioneta
    const d = await crear("P444DDD", [1]); // Q35, se anula
    await crear("P555EEE", [1]); // sigue en espera
    await entregar(a.id, { metodo: "efectivo", pagadoConCentavos: 10000 });
    await entregar(b.id, { metodo: "tarjeta" });
    await entregar(d.id, { metodo: "efectivo", pagadoConCentavos: 3500 });
    await e.dueno.post(`/lavados/${d.id}/anular`, { motivo: "Cliente no pagó" });

    // Efectivo insuficiente se rechaza
    const f = await crear("P666FFF", [1]);
    for (const estado of ["lavando", "listo"]) await c.post(`/lavados/${f.id}/estado`, { estado });
    const corto = await c.post(`/lavados/${f.id}/estado`, { estado: "entregado", pago: { metodo: "efectivo", pagadoConCentavos: 2000 } });
    expect(corto.status).toBe(400);

    const vista = await e.dueno.get("/caja/cierre");
    expect(vista.status).toBe(200);
    expect(vista.json.resumen).toMatchObject({
      cantidadLavados: 2,
      totalCentavos: 6000 + 9500,
      porMetodo: { efectivo: 6000, tarjeta: 9500, transferencia: 0 },
      anulados: 1,
      pendientes: 2,
    });

    const guardar = await e.dueno.post("/caja/cierre", { efectivoContadoCentavos: 6500, notas: "Sobró un billete" });
    expect(guardar.status).toBe(200);
    expect(guardar.json.cierre).toMatchObject({ efectivoCentavos: 6000, efectivoContadoCentavos: 6500, diferenciaCentavos: 500 });

    // Rehacer el cierre actualiza el mismo día
    await e.dueno.post("/caja/cierre", { efectivoContadoCentavos: 6000 });
    const filas = await e.DB.prepare("SELECT diferencia_centavos AS d FROM cierres").all<{ d: number }>();
    expect(filas.results).toEqual([{ d: 0 }]);

    const tablero = await c.get("/lavados/tablero");
    expect(tablero.json.cobradoHoyCentavos).toBe(15500);

    const reportes = await e.dueno.get("/caja/reportes");
    expect(reportes.json.dias.at(-1)).toMatchObject({ cantidad: 2, totalCentavos: 15500, cerrado: true });
  });

  it("calcula los precios en el servidor según el tipo de vehículo", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    // Una moto no tiene precio de aspirado en la semilla
    const r = await e.colaborador.post("/lavados", { placa: "M123", tipoVehiculoId: 4, servicioIds: [1, 3], lavadorId: e.colaboradorId });
    expect(r.status).toBe(400);
    // Dos servicios principales no se permiten
    const r2 = await e.colaborador.post("/lavados", { placa: "M123", tipoVehiculoId: 4, servicioIds: [1, 2], lavadorId: e.colaboradorId });
    expect(r2.status).toBe(400);
    const r3 = await e.colaborador.post("/lavados", { placa: "m-123", tipoVehiculoId: 4, servicioIds: [2, 4], lavadorId: e.colaboradorId });
    expect(r3.json.lavado.totalCentavos).toBe(3000 + 2500);
    // Sugerencia por placa
    const s = await e.colaborador.get("/lavados/placa/M 123");
    expect(s.json.visitas).toBe(1);
    expect(s.json.ultimo.items.map((i: { servicioId: number }) => i.servicioId)).toEqual([2, 4]);
  });
});
