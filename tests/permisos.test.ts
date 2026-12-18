import { describe, expect, it } from "vitest";
import { PERMISOS, puede } from "../src/shared/permisos";
import { montarApp } from "./ayudas";

describe("permisos por rol (tabla)", () => {
  it("el colaborador registra, cambia estados y cobra", () => {
    for (const p of ["registrar_lavado", "cambiar_estado", "cobrar", "ver_tablero", "ver_historial"] as const) {
      expect(puede("colaborador", p)).toBe(true);
    }
  });

  it("solo el dueño edita catálogo, usuarios, anula, cierra, ve reportes y respalda", () => {
    for (const p of ["anular_lavado", "editar_catalogo", "editar_usuarios", "hacer_cierre", "ver_reportes", "respaldar"] as const) {
      expect(puede("colaborador", p)).toBe(false);
      expect(puede("dueno", p)).toBe(true);
    }
  });

  it("el dueño puede todo; sin rol no se puede nada", () => {
    for (const p of Object.keys(PERMISOS) as (keyof typeof PERMISOS)[]) {
      expect(puede("dueno", p)).toBe(true);
      expect(puede(null, p)).toBe(false);
    }
  });
});

describe("permisos validados en la API", () => {
  it("sin tablet autorizada no hay pantalla de PIN ni API", async () => {
    const t = await montarApp();
    expect((await t.pedir("/api/acceso/usuarios")).status).toBe(401);
    expect((await t.pedir("/api/acceso/entrar", { method: "POST", body: { usuarioId: 2, pin: "5678" } })).status).toBe(401);
    expect((await t.pedir("/api/lavados/tablero")).status).toBe(401);
    expect((await t.pedir("/api/acceso/estado")).json).toEqual({ dispositivo: false, usuario: null });
  });

  it("una cookie de dispositivo alterada no sirve", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    const original = t.cookies.get("hechicero_dispositivo")!;
    t.cookies.set("hechicero_dispositivo", original.replace(/^.{5}/, "AAAAA"));
    expect((await t.pedir("/api/acceso/usuarios")).status).toBe(401);
  });

  it("contraseña incorrecta no autoriza la tablet", async () => {
    const t = await montarApp();
    const r = await t.pedir("/api/acceso/autorizar", { method: "POST", body: { correo: "dueno@ejemplo.com", contrasena: "otra" } });
    expect(r.status).toBe(401);
    expect(t.cookies.has("hechicero_dispositivo")).toBe(false);
  });

  it("el dueño autoriza la tablet y queda en turno", async () => {
    const t = await montarApp();
    const r = await t.autorizarTablet();
    expect(r.json.usuario).toMatchObject({ id: 1, rol: "dueno" });
    expect((await t.pedir("/api/acceso/estado")).json).toMatchObject({ dispositivo: true, usuario: { id: 1 } });
    expect((await t.pedir("/api/lavados/tablero")).status).toBe(200);
  });

  it("tablet autorizada pero sin PIN: solo ve la lista de nombres", async () => {
    const t = await montarApp();
    expect((await t.autorizarTablet()).status).toBe(200);
    await t.pedir("/api/acceso/salir", { method: "POST" });
    const lista = await t.pedir("/api/acceso/usuarios");
    expect(lista.status).toBe(200);
    expect(lista.json.map((u: any) => u.nombre)).toEqual(["Dueño de prueba", "Lavador de prueba"]);
    expect(JSON.stringify(lista.json)).not.toContain("pin");
    expect((await t.pedir("/api/lavados/tablero")).status).toBe(401);
  });

  it("el colaborador recibe 403 en lo que es solo del dueño", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.entrar(2, "5678");
    const nuevo = await t.pedir("/api/lavados", { method: "POST", body: { placa: "P123ABC", tipoVehiculoId: 1, servicioIds: [1], lavadorId: 2 } });
    expect(nuevo.status).toBe(201);

    const prohibidas: [string, string, unknown?][] = [
      ["POST", `/api/lavados/${nuevo.json.id}/anular`, { motivo: "prueba" }],
      ["PUT", "/api/catalogo/precios", { servicioId: 1, tipoVehiculoId: 1, precioCentavos: 1 }],
      ["POST", "/api/catalogo/servicios", { nombre: "Gratis", tipo: "extra" }],
      ["PATCH", "/api/catalogo/tipos/1", { activo: false }],
      ["GET", "/api/usuarios"],
      ["POST", "/api/usuarios", { nombre: "Nuevo", rol: "dueno", pin: "1111", correo: "x@y.com", contrasena: "1234567890" }],
      ["PATCH", "/api/usuarios/2", { rol: "dueno" }],
      ["GET", "/api/cierre/hoy"],
      ["POST", "/api/cierre", { dia: "2026-01-01", efectivoContadoCentavos: 0 }],
      ["GET", "/api/reportes"],
      ["GET", "/api/respaldo/estado"],
      ["POST", `/api/lavados/${nuevo.json.id}/revertir-cobro`],
      ["POST", "/api/respaldo/ahora"],
    ];
    for (const [method, ruta, body] of prohibidas) {
      const r = await t.pedir(ruta, { method, body });
      expect(r.status, `${method} ${ruta}`).toBe(403);
    }
    // Y nada cambió
    const detalle = await t.pedir(`/api/lavados/${nuevo.json.id}`);
    expect(detalle.json.lavado.anulado).toBe(false);
  });

  it("el dueño sí puede anular (con motivo) y el lavado no se borra", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.entrar(1, "1234");
    const nuevo = await t.pedir("/api/lavados", { method: "POST", body: { placa: "P123ABC", tipoVehiculoId: 1, servicioIds: [1], lavadorId: 2 } });
    expect((await t.pedir(`/api/lavados/${nuevo.json.id}/anular`, { method: "POST", body: { motivo: "" } })).status).toBe(400);
    expect((await t.pedir(`/api/lavados/${nuevo.json.id}/anular`, { method: "POST", body: { motivo: "Registrado dos veces" } })).status).toBe(200);
    const detalle = await t.pedir(`/api/lavados/${nuevo.json.id}`);
    expect(detalle.json.lavado).toMatchObject({ anulado: true, anuladoMotivo: "Registrado dos veces", anuladoPorNombre: "Dueño de prueba" });
    const tablero = await t.pedir("/api/lavados/tablero");
    expect(tablero.json.lavados).toHaveLength(0);
  });

  it("rechaza cambios que vienen de otra página (CSRF)", async () => {
    const t = await montarApp();
    const r = await t.app.request(
      "https://carwash.test/api/acceso/autorizar",
      {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://sitio-malo.test" },
        body: JSON.stringify({ correo: "dueno@ejemplo.com", contrasena: "contrasena-segura" }),
      },
      t.env,
    );
    expect(r.status).toBe(403);
  });

  it("el dueño puede deshacer un cobro; el lavado regresa a Listo y sale del cierre", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    const nuevo = await t.pedir("/api/lavados", { method: "POST", body: { placa: "P123ABC", tipoVehiculoId: 1, servicioIds: [1], lavadorId: 2 } });
    await t.pedir(`/api/lavados/${nuevo.json.id}/cobrar`, { method: "POST", body: { metodoPago: "tarjeta" } });
    expect((await t.pedir("/api/cierre/hoy")).json.resumen.totalCentavos).toBe(3500);
    expect((await t.pedir(`/api/lavados/${nuevo.json.id}/revertir-cobro`, { method: "POST" })).status).toBe(200);
    const detalle = await t.pedir(`/api/lavados/${nuevo.json.id}`);
    expect(detalle.json.lavado).toMatchObject({ estado: "listo", metodoPago: null, diaCobro: null });
    expect((await t.pedir("/api/cierre/hoy")).json.resumen.totalCentavos).toBe(0);
    // Ya no está cobrado: no se puede deshacer otra vez
    expect((await t.pedir(`/api/lavados/${nuevo.json.id}/revertir-cobro`, { method: "POST" })).status).toBe(409);
  });

  it("si desactivan a un colaborador, su sesión deja de servir", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.entrar(2, "5678");
    await t.DB.prepare("UPDATE usuarios SET activo = 0 WHERE id = 2").run();
    expect((await t.pedir("/api/lavados/tablero")).status).toBe(401);
  });

  it("no deja al negocio sin dueño activo", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.entrar(1, "1234");
    const r = await t.pedir("/api/usuarios/1", { method: "PATCH", body: { rol: "colaborador" } });
    expect(r.status).toBe(400);
  });
});
