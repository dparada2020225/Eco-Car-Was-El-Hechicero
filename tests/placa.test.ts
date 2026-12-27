import { describe, expect, it } from "vitest";
import { partesPlaca } from "../src/shared/placa";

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
});
