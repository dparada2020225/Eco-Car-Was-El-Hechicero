import { describe, expect, it } from "vitest";
import { diaGuatemala } from "../src/shared/fechas";
import { montarApp } from "./ayudas";

type App = Awaited<ReturnType<typeof montarApp>>;

/** Dueño súper admin en turno, con los módulos pedidos prendidos. */
async function conModulos(t: App, ...modulos: string[]) {
  await t.DB.prepare("UPDATE usuarios SET superadmin = 1 WHERE id = 1").run();
  await t.autorizarTablet();
  await t.entrar(1, "1234");
  for (const m of modulos) {
    const r = await t.pedir(`/api/superadmin/modulos/${m}`, { method: "PUT", body: { activo: true } });
    expect(r.status, `prender ${m}: ${JSON.stringify(r.json)}`).toBe(200);
  }
}

async function cambiarA(t: App, usuarioId: number, pin: string) {
  await t.pedir("/api/acceso/salir", { method: "POST" });
  expect((await t.entrar(usuarioId, pin)).status).toBe(200);
}

/** Registra un lavado (carro, lavado completo = Q60 + aspirado Q15 si extra) y lo deja listo. */
async function lavadoListo(t: App, placa: string, extras: number[] = []) {
  const r = await t.pedir("/api/lavados", { method: "POST", body: { placa, tipoVehiculoId: 1, servicioIds: [2, ...extras], lavadorId: 2 } });
  expect(r.status).toBe(201);
  const id = r.json.id as number;
  await t.pedir(`/api/lavados/${id}/estado`, { method: "POST", body: { de: "en_espera", a: "lavando" } });
  await t.pedir(`/api/lavados/${id}/estado`, { method: "POST", body: { de: "lavando", a: "listo" } });
  return { id, total: r.json.totalCentavos as number };
}

const cierreHoy = async (t: App) => (await t.pedir("/api/cierre/hoy")).json.resumen;

describe("panel de súper admin", () => {
  it("solo el súper admin cambia módulos, y se respetan las dependencias", async () => {
    const t = await montarApp();
    await t.autorizarTablet();
    await t.entrar(1, "1234");
    // Dueño sin súper admin: no entra al panel
    expect((await t.pedir("/api/superadmin")).status).toBe(403);
    // Los módulos nuevos empiezan apagados, los de siempre prendidos
    let estado = (await t.pedir("/api/acceso/estado")).json;
    expect(estado.modulos.inventario).toBe(false);
    expect(estado.modulos.cobros).toBe(true);
    expect(estado.usuario.superadmin).toBe(false);
    expect((await t.pedir("/api/inventario")).status).toBe(403);

    await t.DB.prepare("UPDATE usuarios SET superadmin = 1 WHERE id = 1").run();
    const panel = await t.pedir("/api/superadmin");
    expect(panel.status).toBe(200);
    expect(panel.json.modulos.length).toBeGreaterThan(10);
    // Cobros avanzados necesita Cobros
    const prender = (m: string, activo: boolean) => t.pedir(`/api/superadmin/modulos/${m}`, { method: "PUT", body: { activo } });
    expect((await prender("cierre", false)).status).toBe(200);
    expect((await prender("cobros", false)).status).toBe(200);
    const sinCobros = await prender("cobros_avanzados", true);
    expect(sinCobros.status).toBe(400);
    expect(sinCobros.json.error).toMatch(/Cobros/);
    expect((await prender("cobros", true)).status).toBe(200);
    expect((await prender("cierre", true)).status).toBe(200);
    // Cobros no se apaga mientras Cierre esté prendido
    const conCierre = await t.pedir("/api/superadmin/modulos/cobros", { method: "PUT", body: { activo: false } });
    expect(conCierre.status).toBe(400);
    expect((await t.pedir("/api/superadmin/modulos/inventario", { method: "PUT", body: { activo: true } })).status).toBe(200);
    expect((await t.pedir("/api/inventario")).status).toBe(200);
    estado = (await t.pedir("/api/acceso/estado")).json;
    expect(estado.modulos.inventario).toBe(true);
    expect(estado.usuario.superadmin).toBe(true);
    // Un colaborador no entra al panel
    await cambiarA(t, 2, "5678");
    expect((await t.pedir("/api/superadmin")).status).toBe(403);
  });

  it("con Cobros apagado se entrega sin cobrar", async () => {
    const t = await montarApp();
    await conModulos(t);
    await t.pedir("/api/superadmin/modulos/estadisticas", { method: "PUT", body: { activo: false } });
    expect((await t.pedir("/api/superadmin/modulos/cierre", { method: "PUT", body: { activo: false } })).status).toBe(200);
    expect((await t.pedir("/api/superadmin/modulos/cobros", { method: "PUT", body: { activo: false } })).status).toBe(200);
    const { id } = await lavadoListo(t, "P100AAA");
    expect((await t.pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { metodoPago: "efectivo" } })).status).toBe(403);
    expect((await t.pedir(`/api/lavados/${id}/entregar`, { method: "POST" })).status).toBe(200);
    expect((await t.pedir("/api/cierre/hoy")).status).toBe(403);
  });
});

describe("inventario", () => {
  it("lleva existencias, avisa del stock bajo y registra compras", async () => {
    const t = await montarApp();
    await conModulos(t, "inventario");
    const creado = await t.pedir("/api/inventario", {
      method: "POST",
      body: { tipo: "producto", nombre: "Shampoo", unidad: "galón", cantidad: 2.5, minimo: 1, costoCentavos: 12000 },
    });
    expect(creado.status).toBe(201);
    const id = creado.json.item.id as number;
    await t.pedir("/api/inventario", { method: "POST", body: { tipo: "herramienta", nombre: "Hidrolavadora", cantidad: 1, estado: "bueno" } });

    // El colaborador no ve el inventario
    await cambiarA(t, 2, "5678");
    expect((await t.pedir("/api/inventario")).status).toBe(403);
    expect((await t.pedir(`/api/inventario/${id}/movimiento`, { method: "POST", body: { tipo: "salida", cantidad: 1 } })).status).toBe(403);
    await cambiarA(t, 1, "1234");
    expect((await t.pedir(`/api/inventario/${id}/movimiento`, { method: "POST", body: { tipo: "salida", cantidad: 5 } })).status).toBe(400);
    const salida = await t.pedir(`/api/inventario/${id}/movimiento`, { method: "POST", body: { tipo: "salida", cantidad: 1.75 } });
    expect(salida.status).toBe(200);
    expect(salida.json.quedanMilesimas).toBe(750);
    expect((await t.pedir("/api/inventario/alertas")).json.bajos.map((b: { nombre: string }) => b.nombre)).toEqual(["Shampoo"]);

    // El dueño compra 4 galones: sube la existencia y no toca el cierre
    const compra = await t.pedir(`/api/inventario/${id}/movimiento`, {
      method: "POST",
      body: { tipo: "entrada", cantidad: 4, costoCentavos: 30000 },
    });
    expect(compra.json.quedanMilesimas).toBe(4750);
    expect((await cierreHoy(t)).efectivoEsperadoCentavos).toBe(0);
    // Ajuste por conteo
    const ajuste = await t.pedir(`/api/inventario/${id}/movimiento`, { method: "POST", body: { tipo: "ajuste", cantidad: 4 } });
    expect(ajuste.json.quedanMilesimas).toBe(4000);
    const movs = (await t.pedir(`/api/inventario/${id}/movimientos`)).json.movimientos;
    expect(movs.map((m: { tipo: string }) => m.tipo)).toEqual(["ajuste", "entrada", "salida", "entrada"]);
  });
});

describe("cobros avanzados", () => {
  it("anticipo cuenta hoy, cortesía solo del dueño, y el cierre cuadra", async () => {
    const t = await montarApp();
    await conModulos(t, "cobros_avanzados");
    const { id, total } = await lavadoListo(t, "P200BBB", [3]); // 60 + 15 = Q75
    expect(total).toBe(7500);
    await cambiarA(t, 2, "5678");
    expect((await t.pedir(`/api/lavados/${id}/anticipo`, { method: "POST", body: { centavos: 7500, metodoPago: "efectivo" } })).status).toBe(400);
    expect((await t.pedir(`/api/lavados/${id}/anticipo`, { method: "POST", body: { centavos: 2000, metodoPago: "transferencia" } })).status).toBe(200);
    // El colaborador no puede dar cortesía
    expect((await t.pedir(`/api/lavados/${id}/opciones-cobro`)).json.puedeCortesia).toBe(false);
    const sinPermiso = await t.pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { cortesia: { motivo: "Reclamo del cliente" } } });
    expect(sinPermiso.status).toBe(403);
    // Anular con anticipo no se puede
    await cambiarA(t, 1, "1234");
    expect((await t.pedir(`/api/lavados/${id}/anular`, { method: "POST", body: { motivo: "prueba" } })).status).toBe(400);
    const opciones = (await t.pedir(`/api/lavados/${id}/opciones-cobro`)).json;
    expect(opciones).toEqual({ totalCentavos: 7500, anticipoCentavos: 2000, puedeCortesia: true });
    // Falta 75 - 20 = Q55, paga con Q100
    const cobro = await t.pedir(`/api/lavados/${id}/cobrar`, {
      method: "POST",
      body: { metodoPago: "efectivo", montoRecibidoCentavos: 10000, descuento: { tipo: "descuento", centavos: 500, motivo: "x" } },
    });
    expect(cobro.status).toBe(200);
    expect(cobro.json.aPagarCentavos).toBe(5500);
    expect(cobro.json.vueltoCentavos).toBe(4500);
    let r = await cierreHoy(t);
    expect(r.porMetodo).toEqual({ efectivo: 5500, tarjeta: 0, transferencia: 2000 });
    expect(r.totalCentavos).toBe(7500);
    expect(r.descuentosCentavos).toBe(0);

    // Cortesía: no pide método de pago y necesita motivo
    const otro = await lavadoListo(t, "P201BBB");
    expect((await t.pedir(`/api/lavados/${otro.id}/cobrar`, { method: "POST", body: { cortesia: { motivo: "" } } })).status).toBe(400);
    const cortesia = await t.pedir(`/api/lavados/${otro.id}/cobrar`, { method: "POST", body: { cortesia: { motivo: "Reclamo del cliente" } } });
    expect(cortesia.status).toBe(200);
    expect(cortesia.json.aPagarCentavos).toBe(0);
    r = await cierreHoy(t);
    expect(r.numLavados).toBe(2);
    expect(r.totalCentavos).toBe(7500);
    expect(r.descuentosCentavos).toBe(6000);
    // Revertir el cobro quita la cortesía
    expect((await t.pedir(`/api/lavados/${otro.id}/revertir-cobro`, { method: "POST" })).status).toBe(200);
    const detalle = (await t.pedir(`/api/lavados/${otro.id}`)).json.lavado;
    expect(detalle.descuentoCentavos).toBe(0);
    expect(detalle.descuentoTipo).toBeNull();
  });

  it("sin el módulo no hay cortesía", async () => {
    const t = await montarApp();
    await conModulos(t);
    expect((await t.pedir("/api/superadmin/modulos/cobros_avanzados", { method: "PUT", body: { activo: false } })).status).toBe(200);
    const { id } = await lavadoListo(t, "P202BBB");
    expect((await t.pedir(`/api/lavados/${id}/opciones-cobro`)).json.puedeCortesia).toBe(false);
    expect((await t.pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { cortesia: { motivo: "Reclamo" } } })).status).toBe(403);
  });
});

describe("clientes", () => {
  it("liga placas al cliente y no deja repetirlas", async () => {
    const t = await montarApp();
    await conModulos(t, "clientes");
    const cli = await t.pedir("/api/clientes", { method: "POST", body: { nombre: "Ana López", telefono: "5555-1234", placas: ["p-300ccc"] } });
    expect(cli.status).toBe(201);
    // Otra persona no puede tener la misma placa
    expect((await t.pedir("/api/clientes", { method: "POST", body: { nombre: "Otro", placas: ["P300CCC"] } })).status).toBe(400);
    const { id } = await lavadoListo(t, "P300CCC");
    expect((await t.pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { metodoPago: "tarjeta" } })).status).toBe(200);
    const porPlaca = (await t.pedir("/api/clientes/por-placa/P300CCC")).json.cliente;
    expect(porPlaca).toEqual({ id: cli.json.cliente.id, nombre: "Ana López", telefono: expect.any(String) });
    const detalle = (await t.pedir(`/api/clientes/${cli.json.cliente.id}`)).json;
    expect(detalle.lavados).toHaveLength(1);
    expect(detalle.fidelidad).toBeUndefined();
    // La promo ya no existe como ajuste
    expect((await t.pedir("/api/ajustes", { method: "PUT", body: { fidelidad_cada: "2" } })).status).toBe(400);
  });
});

describe("citas y estadísticas", () => {
  it("una cita se convierte en lavado", async () => {
    const t = await montarApp();
    await conModulos(t, "citas");
    const hoy = diaGuatemala();
    expect((await t.pedir("/api/citas", { method: "POST", body: { dia: "2020-01-01", hora: "09:00", nombre: "X" } })).status).toBe(400);
    const cita = await t.pedir("/api/citas", { method: "POST", body: { dia: hoy, hora: "10:30", nombre: "Carlos Pérez", placa: "P500EEE", servicio: "Detallado" } });
    expect(cita.status).toBe(201);
    const citaId = cita.json.cita.id as number;
    const lav = await t.pedir("/api/lavados", { method: "POST", body: { placa: "P500EEE", tipoVehiculoId: 1, servicioIds: [2], lavadorId: null, citaId } });
    expect(lav.status).toBe(201);
    const citas = (await t.pedir("/api/citas")).json.citas;
    expect(citas[0]).toMatchObject({ estado: "llego", lavadoId: lav.json.id });
    // No se puede usar dos veces
    expect((await t.pedir("/api/lavados", { method: "POST", body: { placa: "P500EEE", tipoVehiculoId: 1, servicioIds: [2], lavadorId: null, citaId } })).status).toBe(400);
  });

  it("estadísticas del periodo", async () => {
    const t = await montarApp();
    await conModulos(t, "estadisticas");
    const { id } = await lavadoListo(t, "P600FFF");
    await t.pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { metodoPago: "efectivo" } });
    const e = await t.pedir("/api/estadisticas?dias=7");
    expect(e.status).toBe(200);
    expect(e.json.actual.dias).toHaveLength(7);
    expect(e.json.actual.ingresosCentavos).toBe(6000);
    expect(e.json.actual.ticketPromedioCentavos).toBe(6000);
    expect(e.json.servicios[0]).toMatchObject({ nombre: "Lavado completo", cantidad: 1 });
  });
});
