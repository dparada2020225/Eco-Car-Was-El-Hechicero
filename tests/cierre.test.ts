import { describe, expect, it } from "vitest";
import { calcularCierre, type LavadoParaCierre } from "../src/shared/cierre";
import { montarApp } from "./ayudas";

const lavado = (p: Partial<LavadoParaCierre>): LavadoParaCierre => ({
  totalCentavos: 5000,
  metodoPago: "efectivo",
  lavadorId: 1,
  lavadorNombre: "Ana",
  anulado: false,
  estado: "entregado",
  ...p,
});

describe("cierre del día (cálculo)", () => {
  const lavados = [
    lavado({ totalCentavos: 6000, metodoPago: "efectivo", lavadorId: 1, lavadorNombre: "Ana" }),
    lavado({ totalCentavos: 7500, metodoPago: "tarjeta", lavadorId: 2, lavadorNombre: "Luis" }),
    lavado({ totalCentavos: 3500, metodoPago: "efectivo", lavadorId: 2, lavadorNombre: "Luis" }),
    lavado({ totalCentavos: 9000, metodoPago: "transferencia", lavadorId: 1, lavadorNombre: "Ana" }),
    lavado({ totalCentavos: 4000, metodoPago: "efectivo", anulado: true }),
    lavado({ totalCentavos: 2000, metodoPago: null, estado: "lavando" }),
  ];

  it("suma por método de pago sin contar anulados ni pendientes", () => {
    const r = calcularCierre(lavados);
    expect(r.numLavados).toBe(4);
    expect(r.totalCentavos).toBe(26000);
    expect(r.porMetodo).toEqual({ efectivo: 9500, tarjeta: 7500, transferencia: 9000 });
    expect(r.numAnulados).toBe(1);
  });

  it("suma por lavador, de mayor a menor", () => {
    const r = calcularCierre(lavados);
    expect(r.porLavador).toEqual([
      { lavadorId: 1, nombre: "Ana", numLavados: 2, totalCentavos: 15000 },
      { lavadorId: 2, nombre: "Luis", numLavados: 2, totalCentavos: 11000 },
    ]);
  });

  it("calcula la diferencia del efectivo contado (negativo = falta)", () => {
    expect(calcularCierre(lavados, 9500).diferenciaCentavos).toBe(0);
    expect(calcularCierre(lavados, 9000).diferenciaCentavos).toBe(-500);
    expect(calcularCierre(lavados, 10000).diferenciaCentavos).toBe(500);
    expect(calcularCierre(lavados).diferenciaCentavos).toBeNull();
  });

  it("un día sin lavados da todo en cero", () => {
    const r = calcularCierre([], 0);
    expect(r.totalCentavos).toBe(0);
    expect(r.diferenciaCentavos).toBe(0);
    expect(r.porLavador).toEqual([]);
  });
});

describe("flujo completo por la API: registrar, cobrar y cerrar", () => {
  it("cobra con el precio del catálogo (no el del cliente), da vuelto y cuadra el cierre", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    expect((await t.entrar(2, "5678")).status).toBe(200);

    // Carro (1) + lavado completo (2: Q60) + aspirado (3: Q15) = Q75
    const nuevo = await t.pedir("/api/lavados", {
      method: "POST",
      body: { placa: "p-123 abc", tipoVehiculoId: 1, servicioIds: [2, 3], lavadorId: 2, totalCentavos: 1 },
    });
    expect(nuevo.status).toBe(201);
    expect(nuevo.json.totalCentavos).toBe(7500);

    const detalle = await t.pedir(`/api/lavados/${nuevo.json.id}`);
    expect(detalle.json.lavado.placa).toBe("P123ABC");
    expect(detalle.json.lavado.items.map((i: any) => i.nombre)).toEqual(["Lavado completo", "Aspirado"]);

    // Avanza: en espera -> lavando -> listo
    expect((await t.pedir(`/api/lavados/${nuevo.json.id}/estado`, { method: "POST", body: { de: "en_espera", a: "lavando" } })).status).toBe(200);
    // Doble toque desde otra tablet: conflicto
    expect((await t.pedir(`/api/lavados/${nuevo.json.id}/estado`, { method: "POST", body: { de: "en_espera", a: "lavando" } })).status).toBe(409);
    expect((await t.pedir(`/api/lavados/${nuevo.json.id}/estado`, { method: "POST", body: { de: "lavando", a: "listo" } })).status).toBe(200);

    // Pagó con Q50: no alcanza
    const corto = await t.pedir(`/api/lavados/${nuevo.json.id}/cobrar`, { method: "POST", body: { metodoPago: "efectivo", montoRecibidoCentavos: 5000 } });
    expect(corto.status).toBe(400);
    expect(corto.json.error).toContain("Q 25.00");

    // Pagó con Q100: vuelto Q25
    const cobro = await t.pedir(`/api/lavados/${nuevo.json.id}/cobrar`, { method: "POST", body: { metodoPago: "efectivo", montoRecibidoCentavos: 10000 } });
    expect(cobro.status).toBe(200);
    expect(cobro.json.vueltoCentavos).toBe(2500);

    // Segundo lavado con tarjeta (moto, sencillo Q20)
    const moto = await t.pedir("/api/lavados", { method: "POST", body: { placa: "M456DEF", tipoVehiculoId: 4, servicioIds: [1], lavadorId: 1 } });
    await t.pedir(`/api/lavados/${moto.json.id}/cobrar`, { method: "POST", body: { metodoPago: "tarjeta" } });

    // La placa ya vino: sugiere su último servicio
    const sug = await t.pedir("/api/lavados/sugerencia?placa=P-123ABC");
    expect(sug.json.sugerencia.servicioIds).toEqual([2, 3]);

    // El dueño hace el cierre
    await t.pedir("/api/acceso/salir", { method: "POST" });
    await t.entrar(1, "1234");
    const vista = await t.pedir("/api/cierre/hoy");
    expect(vista.json.resumen.porMetodo).toEqual({ efectivo: 7500, tarjeta: 2000, transferencia: 0 });
    expect(vista.json.resumen.numLavados).toBe(2);

    const cierre = await t.pedir("/api/cierre", { method: "POST", body: { dia: vista.json.dia, efectivoContadoCentavos: 7000 } });
    expect(cierre.status).toBe(200);
    expect(cierre.json.resumen.diferenciaCentavos).toBe(-500);
    expect(cierre.json.resumen.porLavador).toEqual([
      { lavadorId: 2, nombre: "Lavador de prueba", numLavados: 1, totalCentavos: 7500 },
      { lavadorId: 1, nombre: "Dueño de prueba", numLavados: 1, totalCentavos: 2000 },
    ]);
  });

  it("no acepta servicios sin precio para ese tipo de vehículo ni dos lavados principales", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.entrar(2, "5678");
    // Moto (4) no tiene aspirado (3) en la semilla
    const sinPrecio = await t.pedir("/api/lavados", { method: "POST", body: { placa: "M111AAA", tipoVehiculoId: 4, servicioIds: [3], lavadorId: null } });
    expect(sinPrecio.status).toBe(400);
    const dos = await t.pedir("/api/lavados", { method: "POST", body: { placa: "P111AAA", tipoVehiculoId: 1, servicioIds: [1, 2], lavadorId: null } });
    expect(dos.status).toBe(400);
  });
});
