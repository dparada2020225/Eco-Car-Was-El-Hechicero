import { describe, expect, it } from "vitest";
import { diaGuatemala, diaRelativo, diasEntre, sumarDias, tiempoTranscurrido } from "../src/shared/fechas";
import { montarApp } from "./ayudas";

describe("fechas para trabajos largos", () => {
  it("cuenta días y los nombra", () => {
    expect(diasEntre("2026-12-18", "2026-12-24")).toBe(6);
    expect(diasEntre("2026-12-31", "2027-01-01")).toBe(1);
    expect(diasEntre("2026-12-18", "2026-12-17")).toBe(-1);
    expect(diaRelativo("2026-12-18", "2026-12-18")).toBe("hoy");
    expect(diaRelativo("2026-12-19", "2026-12-18")).toBe("mañana");
    expect(diaRelativo("2026-12-20", "2026-12-18")).toBe("pasado mañana");
    expect(diaRelativo("2026-12-17", "2026-12-18")).toBe("ayer");
    expect(diaRelativo("2026-12-24", "2026-12-18")).toMatch(/^el Jue 24 dic/);
  });

  it("muestra el tiempo en días cuando pasa de 24 horas", () => {
    const min = 60_000;
    expect(tiempoTranscurrido(0, 30 * 1000)).toBe("ahora");
    expect(tiempoTranscurrido(0, 25 * min)).toBe("25 min");
    expect(tiempoTranscurrido(0, 190 * min)).toBe("3 h 10 min");
    expect(tiempoTranscurrido(0, 30 * 60 * min)).toBe("1 día");
    expect(tiempoTranscurrido(0, 4 * 24 * 60 * min + 5 * min)).toBe("4 días");
  });
});

describe("fecha de entrega prometida", () => {
  const nuevo = (extra: Record<string, unknown> = {}) => ({
    placa: "P123ABC",
    tipoVehiculoId: 1,
    servicioIds: [2],
    lavadorId: null,
    ...extra,
  });

  it("se guarda al registrar, se cambia mientras no se entrega y va al tablero", async () => {
    const { DB, pedir, autorizarTablet, entrar } = await montarApp();
    await autorizarTablet();
    await entrar(2, "5678"); // un colaborador también puede
    const hoy = diaGuatemala();

    const creado = await pedir("/api/lavados", { method: "POST", body: nuevo({ entregaPrometida: sumarDias(hoy, 3) }) });
    expect(creado.status).toBe(201);
    const id = creado.json.id as number;
    let tablero = await pedir("/api/lavados/tablero");
    expect(tablero.json.lavados.find((l: { id: number }) => l.id === id).entregaPrometida).toBe(sumarDias(hoy, 3));

    // Cambiarla
    const cambio = await pedir(`/api/lavados/${id}/entrega`, { method: "POST", body: { entregaPrometida: sumarDias(hoy, 5) } });
    expect(cambio.status).toBe(200);
    // Elegir "hoy" es lo mismo que no prometer fecha
    await pedir(`/api/lavados/${id}/entrega`, { method: "POST", body: { entregaPrometida: hoy } });
    tablero = await pedir("/api/lavados/tablero");
    expect(tablero.json.lavados.find((l: { id: number }) => l.id === id).entregaPrometida).toBeNull();

    // El cambio marca el lavado para el próximo respaldo
    const fila = await DB.prepare("SELECT actualizado_en > COALESCE(respaldado_en, 0) AS sucio FROM lavados WHERE id = ?").bind(id).first();
    expect(fila?.sucio).toBe(1);

    // Ya entregado, no se puede cambiar
    for (const a of ["lavando", "listo"]) {
      const de = a === "lavando" ? "en_espera" : "lavando";
      expect((await pedir(`/api/lavados/${id}/estado`, { method: "POST", body: { de, a } })).status).toBe(200);
    }
    expect((await pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { metodoPago: "tarjeta" } })).status).toBe(200);
    const tarde = await pedir(`/api/lavados/${id}/entrega`, { method: "POST", body: { entregaPrometida: sumarDias(hoy, 2) } });
    expect(tarde.status).toBe(400);
  });

  it("no acepta fechas pasadas, inválidas ni muy lejanas", async () => {
    const { pedir, autorizarTablet, entrar } = await montarApp();
    await autorizarTablet();
    await entrar(1, "1234");
    const hoy = diaGuatemala();
    for (const entregaPrometida of [sumarDias(hoy, -1), sumarDias(hoy, 61), "2026-02-30", "mañana"]) {
      const r = await pedir("/api/lavados", { method: "POST", body: nuevo({ entregaPrometida }) });
      expect(r.status).toBe(400);
    }
    expect((await pedir("/api/lavados", { method: "POST", body: nuevo({ entregaPrometida: sumarDias(hoy, 60) }) })).status).toBe(201);
    expect((await pedir("/api/lavados", { method: "POST", body: nuevo() })).status).toBe(201);
  });
});

describe("historial", () => {
  it("con «Cualquier fecha» trae lavados de otros días, no solo los de hoy", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.entrar(1, "1234");
    const r = await t.pedir("/api/lavados", { method: "POST", body: { placa: "P900AAA", tipoVehiculoId: 1, servicioIds: [2], lavadorId: 2 } });
    expect(r.status).toBe(201);
    // Lo pasamos a una semana atrás, como si fuera de otro día
    await t.DB.prepare("UPDATE lavados SET dia = '2026-01-05' WHERE id = ?").bind(r.json.id).run();
    const todos = await t.pedir("/api/lavados/historial");
    expect(todos.json.lavados.map((l: { placa: string }) => l.placa)).toContain("P900AAA");
    const hoy = await t.pedir("/api/lavados/historial?dia=2026-01-06");
    expect(hoy.json.lavados).toHaveLength(0);
  });
});
