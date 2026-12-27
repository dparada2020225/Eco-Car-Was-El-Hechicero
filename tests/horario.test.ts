import { describe, expect, it } from "vitest";
import { AJUSTES } from "../src/shared/ajustes";
import { estadoEn, leerHorario, proximosEstados } from "../src/shared/horario";

const semana = leerHorario(AJUSTES.horario.porDefecto)!;
/** Hora de Guatemala; 2026-12-26 es sábado */
const gt = (dia: number, h: number, m = 0) => Date.UTC(2026, 11, dia, h + 6, m);

describe("letrero de abierto o cerrado", () => {
  it("entiende el horario de fábrica", () => {
    expect(semana[1]).toEqual({ abre: 480, cierra: 1080 });
    expect(semana[5]).toEqual({ abre: 480, cierra: 1080 });
    expect(semana[6]).toEqual({ abre: 420, cierra: 1080 });
    expect(semana[0]).toEqual({ abre: 420, cierra: 1080 });
  });
  it("entiende otras formas de escribirlo", () => {
    expect(leerHorario("Todos los días de 7am a 5:30pm")![3]).toEqual({ abre: 420, cierra: 1050 });
    const s = leerHorario("Lunes a sábado: 08:00 a 18:00\nDomingo: cerrado")!;
    expect(s[6]).toEqual({ abre: 480, cierra: 1080 });
    expect(s[0]).toBeNull();
    expect(leerHorario("Miércoles: 9 a. m. a 12 p. m.")![3]).toEqual({ abre: 540, cierra: 720 });
  });
  it("si no se entiende, no inventa", () => {
    for (const t of ["", "Llámanos", "Lunes a viernes: con cita", "Lunes: 8 a 12 y 2 a 6", "Lunes: 6 p. m. a 8 a. m."]) expect(leerHorario(t)).toBeNull();
  });
  it("dice si está abierto y cuándo cambia, en hora de Guatemala", () => {
    expect(estadoEn(semana, gt(26, 10))).toEqual({ abierto: true, detalle: "Cierra a las 6:00 p. m.", hasta: gt(26, 18) });
    expect(estadoEn(semana, gt(26, 6, 59))).toMatchObject({ abierto: false, detalle: "Abre hoy a las 7:00 a. m." });
    expect(estadoEn(semana, gt(26, 18))).toMatchObject({ abierto: false, detalle: "Abre mañana a las 7:00 a. m.", hasta: gt(27, 0) });
    expect(estadoEn(leerHorario("Lunes a viernes: 8:00 a. m. a 6:00 p. m.")!, gt(26, 12)).detalle).toBe("Abre el lunes a las 8:00 a. m.");
  });
  it("la lista de lo que sigue va en orden", () => {
    const l = proximosEstados(semana, gt(26, 21), 4);
    expect(l.map((e) => e.detalle)).toEqual(["Abre mañana a las 7:00 a. m.", "Abre hoy a las 7:00 a. m.", "Cierra a las 6:00 p. m.", "Abre mañana a las 8:00 a. m."]);
  });
});
