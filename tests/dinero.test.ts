import { describe, expect, it } from "vitest";
import { aCentavos, calcularTotal, calcularVuelto, formatoQ, sugerenciasDePago } from "../src/shared/dinero";
import { normalizarPlaca } from "../src/shared/placa";
import { diaCorto, diaGuatemala, diaLargo, sumarDias } from "../src/shared/fechas";

describe("dinero en centavos", () => {
  it("convierte texto en quetzales a centavos sin errores de punto flotante", () => {
    expect(aCentavos("50")).toBe(5000);
    expect(aCentavos("50.5")).toBe(5050);
    expect(aCentavos("0.10")).toBe(10);
    expect(aCentavos("Q 1,234.75")).toBe(123475);
    expect(aCentavos("19.99")).toBe(1999); // 19.99 * 100 = 1998.9999… en flotante
  });

  it("rechaza montos inválidos", () => {
    expect(aCentavos("")).toBeNull();
    expect(aCentavos("-5")).toBeNull();
    expect(aCentavos("12.345")).toBeNull();
    expect(aCentavos("abc")).toBeNull();
  });

  it("da formato de quetzales", () => {
    expect(formatoQ(123450)).toBe("Q 1,234.50");
    expect(formatoQ(0)).toBe("Q 0.00");
    expect(formatoQ(-2500)).toBe("-Q 25.00");
  });

  it("suma el total de servicio + extras", () => {
    expect(calcularTotal([{ precioCentavos: 6000 }, { precioCentavos: 1500 }, { precioCentavos: 4000 }])).toBe(11500);
    expect(calcularTotal([])).toBe(0);
    expect(() => calcularTotal([{ precioCentavos: 10.5 }])).toThrow();
    expect(() => calcularTotal([{ precioCentavos: -100 }])).toThrow();
  });

  it("calcula el vuelto o lo que falta", () => {
    expect(calcularVuelto(7500, 10000)).toEqual({ ok: true, vueltoCentavos: 2500 });
    expect(calcularVuelto(7500, 7500)).toEqual({ ok: true, vueltoCentavos: 0 });
    expect(calcularVuelto(7500, 5000)).toEqual({ ok: false, faltanCentavos: 2500 });
  });

  it("sugiere billetes que alcanzan para pagar", () => {
    expect(sugerenciasDePago(7500)).toEqual([7500, 8000, 10000, 20000]);
    expect(sugerenciasDePago(5000)).toEqual([5000, 10000, 20000]);
  });
});

describe("placa y fechas", () => {
  it("normaliza la placa a mayúsculas sin guiones ni espacios", () => {
    expect(normalizarPlaca("p-123 abc")).toBe("P123ABC");
    expect(normalizarPlaca(" M 456-def ")).toBe("M456DEF");
  });

  it("calcula el día en Guatemala (UTC-6), no en UTC", () => {
    // 17 dic 2026 a las 11:30 p.m. en Guatemala = 18 dic 05:30 UTC
    expect(diaGuatemala(new Date("2026-12-18T05:30:00Z"))).toBe("2026-12-17");
    expect(diaGuatemala(new Date("2026-12-18T06:00:00Z"))).toBe("2026-12-18");
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
    expect(diaLargo("2026-12-17")).toBe("Jueves, 17 de diciembre de 2026");
    expect(diaCorto("2026-12-17")).toMatch(/^Jue 17 dic/);
  });
});
