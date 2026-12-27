import { telefono } from "../src/worker/rutas/util";
import { describe, expect, it } from "vitest";
import { esPlacaDeGuatemala, partesPlaca } from "../src/shared/placa";

describe("partes de la placa", () => {
  it("separa el tipo del número", () => {
    expect(partesPlaca("P123ABC")).toEqual({ prefijo: "P", numero: "123ABC" });
    expect(partesPlaca("TC-45BC")).toEqual({ prefijo: "TC", numero: "45BC" });
    expect(partesPlaca("M-")).toEqual({ prefijo: "M", numero: "" });
  });
  it("lo que no es de Guatemala queda completo", () => {
    expect(partesPlaca("ABC1234")).toEqual({ prefijo: "", numero: "ABC1234" });
    expect(partesPlaca("123ABC")).toEqual({ prefijo: "", numero: "123ABC" });
    expect(partesPlaca("")).toEqual({ prefijo: "", numero: "" });
  });

  it("reconoce la forma de las placas de Guatemala", () => {
    for (const p of ["P123ABC", "p-123 abc", "M044JRT", "TC123ABC"]) expect(esPlacaDeGuatemala(p)).toBe(true);
    for (const p of ["478DEF", "P097RT", "145SNV567800", "P1234BC", ""]) expect(esPlacaDeGuatemala(p)).toBe(false);
  });
});

describe("teléfono de clientes y citas", () => {
  it("vacío o con 8 dígitos o más, sin letras", () => {
    for (const t of ["", null, "5555-5555", "+502 5555 5555"]) expect(telefono.safeParse(t).success).toBe(true);
    for (const t of ["abcxyz", "5555", "55555555 ext a"]) expect(telefono.safeParse(t).success).toBe(false);
  });
});
