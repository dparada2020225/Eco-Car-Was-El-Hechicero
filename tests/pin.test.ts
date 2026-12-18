import { describe, expect, it } from "vitest";
import { esPinValido, MAX_INTENTOS_PIN, MS_BLOQUEO_PIN, registrarIntentoPin } from "../src/shared/pin";
import { montarApp } from "./ayudas";

describe("bloqueo de PIN (reglas)", () => {
  const limpio = { intentosFallidos: 0, bloqueadoHasta: null };
  const ahora = 1_800_000_000_000;

  it("el PIN tiene de 4 a 6 dígitos", () => {
    expect(esPinValido("1234")).toBe(true);
    expect(esPinValido("123456")).toBe(true);
    expect(esPinValido("123")).toBe(false);
    expect(esPinValido("1234567")).toBe(false);
    expect(esPinValido("12a4")).toBe(false);
  });

  it("cuenta los intentos fallidos y avisa cuántos quedan", () => {
    const r = registrarIntentoPin(limpio, false, ahora);
    expect(r).toMatchObject({ resultado: "incorrecto", intentosRestantes: 4 });
  });

  it("al quinto fallo bloquea 5 minutos", () => {
    let estado: { intentosFallidos: number; bloqueadoHasta: number | null } = limpio;
    let r = registrarIntentoPin(estado, false, ahora);
    for (let i = 1; i < MAX_INTENTOS_PIN; i++) {
      estado = r.nuevoEstado;
      r = registrarIntentoPin(estado, false, ahora);
    }
    expect(r.resultado).toBe("bloqueado");
    expect(r.nuevoEstado.bloqueadoHasta).toBe(ahora + 5 * 60 * 1000);
  });

  it("mientras está bloqueado, ni el PIN correcto entra", () => {
    const bloqueado = { intentosFallidos: 0, bloqueadoHasta: ahora + MS_BLOQUEO_PIN };
    expect(registrarIntentoPin(bloqueado, true, ahora + 1000).resultado).toBe("bloqueado");
  });

  it("pasados los 5 minutos vuelve a entrar y se limpian los intentos", () => {
    const bloqueado = { intentosFallidos: 0, bloqueadoHasta: ahora + MS_BLOQUEO_PIN };
    const r = registrarIntentoPin(bloqueado, true, ahora + MS_BLOQUEO_PIN + 1);
    expect(r).toEqual({ resultado: "ok", nuevoEstado: { intentosFallidos: 0, bloqueadoHasta: null } });
  });

  it("un PIN correcto reinicia el contador", () => {
    const r = registrarIntentoPin({ intentosFallidos: 3, bloqueadoHasta: null }, true, ahora);
    expect(r.nuevoEstado.intentosFallidos).toBe(0);
  });
});

describe("bloqueo de PIN en la API", () => {
  it("5 PIN malos bloquean al usuario; el dueño lo puede desbloquear", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    for (let i = 1; i <= 4; i++) {
      const r = await t.entrar(2, "0000");
      expect(r.status).toBe(401);
      expect(r.json.intentosRestantes).toBe(5 - i);
    }
    const quinto = await t.entrar(2, "0000");
    expect(quinto.status).toBe(429);
    expect(quinto.json.bloqueadoHasta).toBeGreaterThan(Date.now() + 4 * 60 * 1000);

    // Bloqueado: ni con el PIN correcto
    expect((await t.entrar(2, "5678")).status).toBe(429);
    const lista = await t.pedir("/api/acceso/usuarios");
    expect(lista.json.find((u: any) => u.id === 2).bloqueadoHasta).not.toBeNull();

    // Otro usuario no se ve afectado
    expect((await t.entrar(1, "1234")).status).toBe(200);
    expect((await t.pedir("/api/usuarios/2/desbloquear", { method: "POST" })).status).toBe(200);
    expect((await t.entrar(2, "5678")).status).toBe(200);
  });

  it("pasados los 5 minutos puede volver a entrar", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.DB.prepare("UPDATE usuarios SET bloqueado_hasta = ? WHERE id = 2").bind(Date.now() - 1000).run();
    expect((await t.entrar(2, "5678")).status).toBe(200);
  });

  it("la sesión dura el turno (12 h) y la tablet 90 días", async () => {
    const t = await montarApp();
    const r = await t.app.request(
      "https://carwash.test/api/acceso/autorizar",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ correo: "dueno@ejemplo.com", contrasena: "contrasena-segura" }) },
      t.env,
    );
    const cookieTablet = r.headers.getSetCookie()[0];
    expect(cookieTablet).toMatch(/Max-Age=7776000/);
    expect(cookieTablet).toMatch(/HttpOnly/);
    expect(cookieTablet).toMatch(/SameSite=Strict/);
    await t.autorizarTablet();
    const cookieDispositivo = [...t.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    const s = await t.app.request(
      "https://carwash.test/api/acceso/entrar",
      { method: "POST", headers: { "content-type": "application/json", cookie: cookieDispositivo }, body: JSON.stringify({ usuarioId: 2, pin: "5678" }) },
      t.env,
    );
    expect(s.headers.getSetCookie()[0]).toMatch(/Max-Age=43200/);
  });
});
