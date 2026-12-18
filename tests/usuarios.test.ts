import { describe, expect, it } from "vitest";
import { montarApp } from "./ayudas";

describe("cuenta protegida", () => {
  it("otro dueño no la puede cambiar; la misma persona sí", async () => {
    const { DB, pedir, autorizarTablet, entrar } = await montarApp();
    await DB.prepare("UPDATE usuarios SET protegido = 1 WHERE id = 1").run();

    // El dueño protegido crea un segundo dueño (el amigo que prueba la app)
    expect((await autorizarTablet()).status).toBe(200);
    expect((await entrar(1, "1234")).status).toBe(200);
    const creado = await pedir("/api/usuarios", {
      method: "POST",
      body: { nombre: "Amigo", rol: "dueno", pin: "4321", correo: "amigo@ejemplo.com", contrasena: "otra-contrasena-segura" },
    });
    expect(creado.status).toBe(201);
    const idAmigo = creado.json.id as number;

    // La lista avisa cuál está protegida
    const lista = await pedir("/api/usuarios");
    expect(lista.json.find((u: { id: number }) => u.id === 1).protegido).toBe(true);
    expect(lista.json.find((u: { id: number }) => u.id === idAmigo).protegido).toBe(false);

    // Entra el amigo
    await pedir("/api/acceso/salir", { method: "POST" });
    expect((await entrar(idAmigo, "4321")).status).toBe(200);

    // No puede cambiar nada de la cuenta protegida
    for (const cambio of [
      { pin: "0000" },
      { contrasena: "contrasena-del-amigo-123" },
      { correo: "amigo2@ejemplo.com" },
      { nombre: "Otro" },
      { rol: "colaborador" },
      { activo: false },
    ]) {
      const r = await pedir("/api/usuarios/1", { method: "PATCH", body: cambio });
      expect(r.status).toBe(403);
      expect(r.json.error).toMatch(/protegida/);
    }
    // ...pero sí a los demás
    expect((await pedir("/api/usuarios/2", { method: "PATCH", body: { nombre: "Lavador renombrado" } })).status).toBe(200);

    // El PIN del protegido sigue sirviendo
    await pedir("/api/acceso/salir", { method: "POST" });
    expect((await entrar(1, "1234")).status).toBe(200);

    // Y él sí puede cambiar su propia cuenta
    expect((await pedir("/api/usuarios/1", { method: "PATCH", body: { pin: "9876" } })).status).toBe(200);
    await pedir("/api/acceso/salir", { method: "POST" });
    expect((await entrar(1, "9876")).status).toBe(200);
  });
});
