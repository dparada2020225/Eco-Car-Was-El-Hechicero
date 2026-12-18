import { afterEach, describe, expect, it } from "vitest";
import { MAX_INTENTOS, MS_BLOQUEO, esPinValido, estaBloqueado, registrarIntento } from "../src/shared/bloqueo";
import { Cliente, entornoConUsuarios } from "./ayuda";

describe("bloqueo de PIN (lógica)", () => {
  const t0 = 1_000_000;

  it("bloquea 5 minutos al quinto intento fallido", () => {
    let e = { intentosFallidos: 0, bloqueadoHasta: null as number | null };
    for (let i = 1; i < MAX_INTENTOS; i++) {
      const r = registrarIntento(e, false, t0);
      expect(r.recienBloqueado).toBe(false);
      expect(r.intentosRestantes).toBe(MAX_INTENTOS - i);
      e = r;
    }
    const r = registrarIntento(e, false, t0);
    expect(r.recienBloqueado).toBe(true);
    expect(r.bloqueadoHasta).toBe(t0 + MS_BLOQUEO);
    expect(estaBloqueado(r, t0 + MS_BLOQUEO - 1)).toBe(true);
    expect(estaBloqueado(r, t0 + MS_BLOQUEO)).toBe(false);
  });

  it("un acierto reinicia el contador", () => {
    const e = registrarIntento({ intentosFallidos: 3, bloqueadoHasta: null }, true, t0);
    expect(e).toMatchObject({ intentosFallidos: 0, bloqueadoHasta: null });
  });

  it("al vencer el bloqueo se vuelve a contar desde cero", () => {
    const vencido = { intentosFallidos: 0, bloqueadoHasta: t0 - 1 };
    const r = registrarIntento(vencido, false, t0);
    expect(r).toMatchObject({ intentosFallidos: 1, bloqueadoHasta: null, intentosRestantes: 4 });
  });

  it("valida el formato del PIN", () => {
    expect(esPinValido("1234")).toBe(true);
    expect(esPinValido("123456")).toBe(true);
    expect(esPinValido("123")).toBe(false);
    expect(esPinValido("1234567")).toBe(false);
    expect(esPinValido("12a4")).toBe(false);
    expect(esPinValido(1234)).toBe(false);
  });
});

describe("bloqueo de PIN (API)", () => {
  let mf: { dispose(): Promise<void> } | undefined;
  afterEach(async () => mf?.dispose());

  it("bloquea al usuario tras 5 PIN incorrectos, aunque luego ponga el correcto", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const tablet = new Cliente(e.env);
    tablet.cookies.set("cw_disp", e.dueno.cookies.get("cw_disp")!);

    for (let i = 1; i <= 4; i++) {
      const r = await tablet.post("/auth/pin", { usuarioId: e.colaboradorId, pin: "0000" });
      expect(r.status).toBe(401);
      expect(r.json.intentosRestantes).toBe(5 - i);
    }
    const quinto = await tablet.post("/auth/pin", { usuarioId: e.colaboradorId, pin: "0000" });
    expect(quinto.status).toBe(423);

    const correctoPeroBloqueado = await tablet.post("/auth/pin", { usuarioId: e.colaboradorId, pin: "5678" });
    expect(correctoPeroBloqueado.status).toBe(423);
    expect(tablet.cookies.has("cw_ses")).toBe(false);

    // Simulamos que pasaron los 5 minutos
    await e.DB.prepare("UPDATE usuarios SET bloqueado_hasta = ? WHERE id = ?").bind(Date.now() - 1, e.colaboradorId).run();
    const despues = await tablet.post("/auth/pin", { usuarioId: e.colaboradorId, pin: "5678" });
    expect(despues.status).toBe(200);
    expect(tablet.cookies.has("cw_ses")).toBe(true);
  });

  it("el dueño puede desbloquear a un colaborador", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const tablet = new Cliente(e.env);
    tablet.cookies.set("cw_disp", e.dueno.cookies.get("cw_disp")!);
    for (let i = 0; i < 5; i++) await tablet.post("/auth/pin", { usuarioId: e.colaboradorId, pin: "9999" });
    expect((await tablet.post("/auth/pin", { usuarioId: e.colaboradorId, pin: "5678" })).status).toBe(423);
    expect((await e.dueno.patch(`/admin/usuarios/${e.colaboradorId}`, { desbloquear: true })).status).toBe(200);
    expect((await tablet.post("/auth/pin", { usuarioId: e.colaboradorId, pin: "5678" })).status).toBe(200);
  });

  it("sin tablet autorizada no se puede entrar con PIN", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const extrana = new Cliente(e.env);
    const r = await extrana.post("/auth/pin", { usuarioId: e.colaboradorId, pin: "5678" });
    expect(r.status).toBe(401);
    const estado = await extrana.get("/auth/estado");
    expect(estado.json).toMatchObject({ dispositivo: false, usuarios: [] });
  });
});
