import { describe, expect, it } from "vitest";
import { PERMISOS, puede } from "../src/shared/permisos";
import { olvidarCacheModulos } from "../src/worker/modulos";
import { montarApp } from "./ayudas";

describe("permisos por rol (tabla)", () => {
  it("el colaborador registra, cambia estados, cobra y ve citas; nada más", () => {
    for (const p of ["registrar_lavado", "cambiar_estado", "cobrar", "ver_tablero", "gestionar_citas", "registrar_anticipo"] as const) {
      expect(puede("colaborador", p)).toBe(true);
    }
    for (const p of ["ver_historial", "ver_totales_dia", "ver_clientes", "editar_clientes", "ver_inventario", "mover_inventario", "registrar_gasto", "vender_paquete"] as const) {
      expect(puede("colaborador", p)).toBe(false);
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
      ["GET", "/api/lavados/historial?q=P123"],
    ];
    for (const [method, ruta, body] of prohibidas) {
      const r = await t.pedir(ruta, { method, body });
      expect(r.status, `${method} ${ruta}`).toBe(403);
    }
    // Y nada cambió
    const detalle = await t.pedir(`/api/lavados/${nuevo.json.id}`);
    expect(detalle.json.lavado.anulado).toBe(false);
    // En el tablero ve cuántos carros hay, pero no el dinero del día
    const tablero = (await t.pedir("/api/lavados/tablero")).json;
    expect(tablero.totales).toEqual({ cobradoCentavos: null, porCobrarCentavos: null, totalCentavos: null, numLavados: 1 });
    // Un lavado que ya no está en el tablero (de otro día) no lo puede abrir
    await t.DB.prepare("UPDATE lavados SET estado = 'entregado', dia_cobro = '2020-01-01' WHERE id = ?").bind(nuevo.json.id).run();
    expect((await t.pedir(`/api/lavados/${nuevo.json.id}`)).status).toBe(404);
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

describe("colaborador con todos los módulos prendidos", () => {
  it("solo ve el tablero y las citas; lo demás le da 403", async () => {
    const t = await montarApp();
    for (const m of ["inventario", "clientes", "whatsapp", "cobros_avanzados", "paquetes", "gastos", "citas", "estadisticas", "pagina_publica"])
      await t.DB.prepare("INSERT OR REPLACE INTO modulos (clave, activo) VALUES (?, 1)").bind(m).run();
    olvidarCacheModulos(t.env.DB);
    // Un lavado viejo ya cobrado (no está en el tablero de hoy)
    await t.DB.prepare(
      "INSERT INTO lavados (id, placa, tipo_vehiculo_id, tipo_vehiculo_nombre, registrado_por, estado, total_centavos, dia, dia_cobro, metodo_pago) VALUES (900, 'P111AAA', 1, 'Carro', 1, 'entregado', 6000, '2026-01-05', '2026-01-05', 'efectivo')",
    ).run();
    await t.autorizarTablet();
    expect((await t.entrar(2, "5678")).status).toBe(200);

    // Lo suyo
    const tablero = await t.pedir("/api/lavados/tablero");
    expect(tablero.status).toBe(200);
    expect(tablero.json.totales.cobradoCentavos).toBeNull();
    expect(tablero.json.totales.porCobrarCentavos).toBeNull();
    for (const ruta of ["/api/citas", "/api/catalogo", "/api/acceso/estado"]) { const r = await t.pedir(ruta); expect(r.status, ruta + " " + JSON.stringify(r.json)).toBe(200); }
    const nuevo = await t.pedir("/api/lavados", { method: "POST", body: { placa: "P222BBB", tipoVehiculoId: 1, servicioIds: [1], lavadorId: 2 } });
    expect(nuevo.status).toBe(201);
    expect((await t.pedir(`/api/lavados/${nuevo.json.id}`)).status).toBe(200);

    // Lo del dueño
    for (const ruta of [
      "/api/lavados/historial",
      "/api/lavados/900",
      "/api/cierre/hoy",
      "/api/reportes",
      "/api/estadisticas",
      "/api/clientes",
      "/api/clientes/1",
      "/api/inventario",
      "/api/inventario/alertas",
      "/api/gastos",
      "/api/paquetes",
      "/api/paquetes/vendidos",
      "/api/usuarios",
      "/api/respaldo",
      "/api/superadmin",
    ]) {
      const r = await t.pedir(ruta);
      expect([403, 404], `${ruta} dio ${r.status}`).toContain(r.status);
    }
    for (const [ruta, metodo, body] of [
      ["/api/ajustes", "PUT", { horario: "x" }],
      ["/api/gastos", "POST", { categoria: "Agua", descripcion: "x", montoCentavos: 100, metodoPago: "efectivo" }],
      ["/api/clientes", "POST", { nombre: "Ana" }],
      ["/api/inventario", "POST", { tipo: "producto", nombre: "Cera", unidad: "litro" }],
      ["/api/superadmin/modulos/gastos", "PUT", { activo: false }],
    ] as const) {
      const r = await t.pedir(ruta, { method: metodo, body });
      expect(r.status, `${metodo} ${ruta}`).toBe(403);
    }
  });
});
