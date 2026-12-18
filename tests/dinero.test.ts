import { describe, expect, it } from "vitest";
import { calcularTotal, calcularVuelto, formatearQ, parsearQ } from "../src/shared/dinero";
import { normalizarPlaca } from "../src/shared/placa";
import { diaGuatemala, sumarDias } from "../src/shared/fechas";

describe("dinero en centavos", () => {
  it("formatea en quetzales", () => {
    expect(formatearQ(2550)).toBe("Q 25.50");
    expect(formatearQ(0)).toBe("Q 0.00");
    expect(formatearQ(125075)).toBe("Q 1,250.75");
    expect(formatearQ(-500)).toBe("-Q 5.00");
    expect(() => formatearQ(10.5)).toThrow();
  });

  it("convierte texto a centavos sin errores de punto flotante", () => {
    expect(parsearQ("25")).toBe(2500);
    expect(parsearQ("25.5")).toBe(2550);
    expect(parsearQ("0.29")).toBe(29);
    expect(parsearQ("Q 1,250.75")).toBe(125075);
    expect(parsearQ("19.99")).toBe(1999);
    expect(parsearQ("1.005")).toBeNull();
    expect(parsearQ("abc")).toBeNull();
    expect(parsearQ("-5")).toBeNull();
    expect(parsearQ("")).toBeNull();
  });

  it("suma el total de los servicios", () => {
    expect(calcularTotal([{ precioCentavos: 6000 }, { precioCentavos: 1500 }, { precioCentavos: 4000 }])).toBe(11500);
    expect(calcularTotal([])).toBe(0);
    // 0.1 + 0.2 en centavos no tiene problema
    expect(calcularTotal([{ precioCentavos: 10 }, { precioCentavos: 20 }])).toBe(30);
    expect(() => calcularTotal([{ precioCentavos: 10.5 }])).toThrow();
    expect(() => calcularTotal([{ precioCentavos: -100 }])).toThrow();
  });

  it("calcula el vuelto", () => {
    expect(calcularVuelto(7500, 10000)).toEqual({ ok: true, vueltoCentavos: 2500 });
    expect(calcularVuelto(7500, 7500)).toEqual({ ok: true, vueltoCentavos: 0 });
    expect(calcularVuelto(7500, 5000)).toEqual({ ok: false, faltanCentavos: 2500 });
    expect(() => calcularVuelto(7500, -1)).toThrow();
  });
});

describe("placas y fechas", () => {
  it("normaliza placas", () => {
    expect(normalizarPlaca("p-123 abc")).toBe("P123ABC");
    expect(normalizarPlaca(" M 456-DEF ")).toBe("M456DEF");
  });

  it("calcula el día en Guatemala (UTC-6)", () => {
    // 18 dic 23:30 en Guatemala = 19 dic 05:30 UTC
    expect(diaGuatemala(new Date("2026-12-19T05:30:00Z"))).toBe("2026-12-18");
    expect(diaGuatemala(new Date("2026-12-19T06:00:00Z"))).toBe("2026-12-19");
    // El cron de las 05:00 UTC cae todavía en el día anterior en Guatemala
    expect(diaGuatemala(new Date("2026-12-19T05:00:00Z"))).toBe("2026-12-18");
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
  });
});
