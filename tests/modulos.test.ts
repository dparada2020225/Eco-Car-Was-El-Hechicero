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
    // Paquetes necesita Clientes
    const sinClientes = await t.pedir("/api/superadmin/modulos/paquetes", { method: "PUT", body: { activo: true } });
    expect(sinClientes.status).toBe(400);
    expect(sinClientes.json.error).toMatch(/Clientes/);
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
  it("lleva existencias, avisa del stock bajo y una compra puede ir como gasto", async () => {
    const t = await montarApp();
    await conModulos(t, "inventario", "gastos");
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

    // El dueño compra 4 galones con efectivo de la caja: va como gasto y baja el efectivo esperado
    await cambiarA(t, 1, "1234");
    const compra = await t.pedir(`/api/inventario/${id}/movimiento`, {
      method: "POST",
      body: { tipo: "entrada", cantidad: 4, costoCentavos: 30000, gastoMetodo: "efectivo" },
    });
    expect(compra.json.quedanMilesimas).toBe(4750);
    expect(compra.json.gastoId).toBeTruthy();
    const r = await cierreHoy(t);
    expect(r.gastosCentavos).toBe(30000);
    expect(r.efectivoEsperadoCentavos).toBe(-30000);
    // Ajuste por conteo
    const ajuste = await t.pedir(`/api/inventario/${id}/movimiento`, { method: "POST", body: { tipo: "ajuste", cantidad: 4 } });
    expect(ajuste.json.quedanMilesimas).toBe(4000);
    const movs = (await t.pedir(`/api/inventario/${id}/movimientos`)).json.movimientos;
    expect(movs.map((m: { tipo: string }) => m.tipo)).toEqual(["ajuste", "entrada", "salida", "entrada"]);
  });
});

describe("cobros avanzados", () => {
  it("anticipo cuenta hoy, descuento solo del dueño, y el cierre cuadra", async () => {
    const t = await montarApp();
    await conModulos(t, "cobros_avanzados");
    const { id, total } = await lavadoListo(t, "P200BBB", [3]); // 60 + 15 = Q75
    expect(total).toBe(7500);
    await cambiarA(t, 2, "5678");
    expect((await t.pedir(`/api/lavados/${id}/anticipo`, { method: "POST", body: { centavos: 7500, metodoPago: "efectivo" } })).status).toBe(400);
    expect((await t.pedir(`/api/lavados/${id}/anticipo`, { method: "POST", body: { centavos: 2000, metodoPago: "transferencia" } })).status).toBe(200);
    // El colaborador no puede dar descuento
    const sinPermiso = await t.pedir(`/api/lavados/${id}/cobrar`, {
      method: "POST",
      body: { metodoPago: "efectivo", descuento: { tipo: "descuento", centavos: 500, motivo: "Cliente frecuente" } },
    });
    expect(sinPermiso.status).toBe(403);
    // Anular con anticipo no se puede
    await cambiarA(t, 1, "1234");
    expect((await t.pedir(`/api/lavados/${id}/anular`, { method: "POST", body: { motivo: "prueba" } })).status).toBe(400);
    const opciones = (await t.pedir(`/api/lavados/${id}/opciones-cobro`)).json;
    expect(opciones.anticipoCentavos).toBe(2000);
    expect(opciones.puedeDescontar).toBe(true);
    // Dueño: Q5 de descuento; falta 75 - 20 - 5 = Q50, paga con Q100
    const cobro = await t.pedir(`/api/lavados/${id}/cobrar`, {
      method: "POST",
      body: { metodoPago: "efectivo", montoRecibidoCentavos: 10000, descuento: { tipo: "descuento", centavos: 500, motivo: "Cliente frecuente" } },
    });
    expect(cobro.status).toBe(200);
    expect(cobro.json.aPagarCentavos).toBe(5000);
    expect(cobro.json.vueltoCentavos).toBe(5000);
    let r = await cierreHoy(t);
    expect(r.porMetodo).toEqual({ efectivo: 5000, tarjeta: 0, transferencia: 2000 });
    expect(r.totalCentavos).toBe(7000);
    expect(r.descuentosCentavos).toBe(500);
    expect(r.ventasCentavos).toBe(7000);

    // Cortesía total: no pide método de pago
    const otro = await lavadoListo(t, "P201BBB");
    const cortesia = await t.pedir(`/api/lavados/${otro.id}/cobrar`, {
      method: "POST",
      body: { descuento: { tipo: "cortesia", centavos: 6000, motivo: "Reclamo del cliente" } },
    });
    expect(cortesia.status).toBe(200);
    r = await cierreHoy(t);
    expect(r.numLavados).toBe(2);
    expect(r.totalCentavos).toBe(7000);
    // Revertir el cobro quita el descuento
    expect((await t.pedir(`/api/lavados/${id}/revertir-cobro`, { method: "POST" })).status).toBe(200);
    const detalle = (await t.pedir(`/api/lavados/${id}`)).json.lavado;
    expect(detalle.descuentoCentavos).toBe(0);
    expect(detalle.anticipoCentavos).toBe(2000);
  });
});

describe("clientes, fidelidad y paquetes", () => {
  it("cada N lavados el siguiente es gratis; los paquetes se venden y se usan", async () => {
    const t = await montarApp();
    await conModulos(t, "clientes", "paquetes");
    await t.pedir("/api/ajustes", { method: "PUT", body: { fidelidad_cada: "2" } });
    const cli = await t.pedir("/api/clientes", { method: "POST", body: { nombre: "Ana López", telefono: "5555-1234", placas: ["p-300ccc"] } });
    expect(cli.status).toBe(201);
    const clienteId = cli.json.cliente.id as number;
    // Otra persona no puede tener la misma placa
    expect((await t.pedir("/api/clientes", { method: "POST", body: { nombre: "Otro", placas: ["P300CCC"] } })).status).toBe(400);

    for (let i = 0; i < 2; i++) {
      const { id } = await lavadoListo(t, "P300CCC");
      expect((await t.pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { metodoPago: "tarjeta" } })).status).toBe(200);
    }
    let porPlaca = (await t.pedir("/api/clientes/por-placa/P300CCC")).json.cliente;
    expect(porPlaca.fidelidad).toMatchObject({ cada: 2, lleva: 2, elegible: true });
    const premio = await lavadoListo(t, "P300CCC", [3]);
    const cobroPremio = await t.pedir(`/api/lavados/${premio.id}/cobrar`, { method: "POST", body: { fidelidad: true, metodoPago: "efectivo" } });
    expect(cobroPremio.status).toBe(200);
    expect(cobroPremio.json.aPagarCentavos).toBe(1500); // solo el aspirado
    porPlaca = (await t.pedir("/api/clientes/por-placa/P300CCC")).json.cliente;
    expect(porPlaca.fidelidad).toMatchObject({ lleva: 0, elegible: false });
    const sinPremio = await lavadoListo(t, "P300CCC");
    expect((await t.pedir(`/api/lavados/${sinPremio.id}/cobrar`, { method: "POST", body: { fidelidad: true } })).status).toBe(400);

    // Paquete de 2 lavados completos por Q100, 30 días
    const paq = await t.pedir("/api/paquetes", {
      method: "POST",
      body: { nombre: "2 completos", servicioId: 2, tipoVehiculoId: null, usos: 2, precioCentavos: 10000, vigenciaDias: 30 },
    });
    expect(paq.status).toBe(201);
    const venta = await t.pedir("/api/paquetes/vender", {
      method: "POST",
      body: { paqueteId: paq.json.paquete.id, clienteId, metodoPago: "efectivo", montoRecibidoCentavos: 10000 },
    });
    expect(venta.status).toBe(201);
    const vendidoId = venta.json.vendido.id as number;
    const opciones = (await t.pedir(`/api/lavados/${sinPremio.id}/opciones-cobro`)).json;
    expect(opciones.paquetes).toEqual([expect.objectContaining({ id: vendidoId, usosRestantes: 2 })]);
    const uso = await t.pedir(`/api/lavados/${sinPremio.id}/cobrar`, { method: "POST", body: { paqueteVendidoId: vendidoId } });
    expect(uso.status).toBe(200);
    expect(uso.json.aPagarCentavos).toBe(0);
    let vendidos = (await t.pedir(`/api/paquetes/vendidos?clienteId=${clienteId}`)).json.vendidos;
    expect(vendidos[0].usosRestantes).toBe(1);
    // Ya usado, no se puede anular la venta
    expect((await t.pedir(`/api/paquetes/vendidos/${vendidoId}/anular`, { method: "POST", body: { motivo: "error" } })).status).toBe(400);
    // Revertir el cobro devuelve el uso
    await t.pedir(`/api/lavados/${sinPremio.id}/revertir-cobro`, { method: "POST" });
    vendidos = (await t.pedir(`/api/paquetes/vendidos?clienteId=${clienteId}`)).json.vendidos;
    expect(vendidos[0].usosRestantes).toBe(2);

    // Cierre: 2 cobros con tarjeta (Q60 c/u) + premio (Q15 efectivo) + paquete vendido (Q100 efectivo)
    const r = await cierreHoy(t);
    expect(r.porMetodo).toEqual({ efectivo: 11500, tarjeta: 12000, transferencia: 0 });
    expect(r.paquetesCentavos).toBe(10000);
  });
});

describe("paquete con anticipo", () => {
  it("el paquete cubre solo lo que falta si ya dejó anticipo", async () => {
    const t = await montarApp();
    await conModulos(t, "clientes", "paquetes", "cobros_avanzados");
    const cli = await t.pedir("/api/clientes", { method: "POST", body: { nombre: "Beto", placas: ["P400DDD"] } });
    const paq = await t.pedir("/api/paquetes", {
      method: "POST",
      body: { nombre: "3 completos", servicioId: 2, tipoVehiculoId: null, usos: 3, precioCentavos: 15000, vigenciaDias: 60 },
    });
    const venta = await t.pedir("/api/paquetes/vender", {
      method: "POST",
      body: { paqueteId: paq.json.paquete.id, clienteId: cli.json.cliente.id, metodoPago: "tarjeta" },
    });
    const { id } = await lavadoListo(t, "P400DDD");
    expect((await t.pedir(`/api/lavados/${id}/anticipo`, { method: "POST", body: { centavos: 2000, metodoPago: "efectivo" } })).status).toBe(200);
    const uso = await t.pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { paqueteVendidoId: venta.json.vendido.id } });
    expect(uso.status, JSON.stringify(uso.json)).toBe(200);
    expect(uso.json.aPagarCentavos).toBe(0);
    const detalle = (await t.pedir(`/api/lavados/${id}`)).json;
    expect((detalle.lavado ?? detalle).descuentoCentavos).toBe(4000);
  });
});

describe("gastos y citas", () => {
  it("los gastos en efectivo bajan el efectivo esperado; solo el dueño los anula", async () => {
    const t = await montarApp();
    await conModulos(t, "gastos");
    const { id } = await lavadoListo(t, "P400DDD");
    await t.pedir(`/api/lavados/${id}/cobrar`, { method: "POST", body: { metodoPago: "efectivo" } });
    // El colaborador no ve ni anota gastos
    await cambiarA(t, 2, "5678");
    expect((await t.pedir("/api/gastos")).status).toBe(403);
    expect((await t.pedir("/api/gastos", { method: "POST", body: { categoria: "Agua", descripcion: "x", montoCentavos: 100, metodoPago: "efectivo" } })).status).toBe(403);
    await cambiarA(t, 1, "1234");
    const g = await t.pedir("/api/gastos", { method: "POST", body: { categoria: "Agua", descripcion: "Garrafones", montoCentavos: 2500, metodoPago: "efectivo" } });
    expect(g.status).toBe(201);
    const lista = (await t.pedir("/api/gastos")).json;
    expect(lista.ganancia).toEqual({ ingresosCentavos: 6000, gastosCentavos: 2500, gananciaCentavos: 3500 });
    expect((await cierreHoy(t)).efectivoEsperadoCentavos).toBe(3500);
    // Cerrar el día guarda los gastos
    const cierre = await t.pedir("/api/cierre", { method: "POST", body: { dia: diaGuatemala(), efectivoContadoCentavos: 3500 } });
    expect(cierre.json.resumen.diferenciaCentavos).toBe(0);
    expect((await t.pedir(`/api/gastos/${g.json.gasto.id}/anular`, { method: "POST", body: { motivo: "Se registró dos veces" } })).status).toBe(200);
    expect((await cierreHoy(t)).efectivoEsperadoCentavos).toBe(6000);
  });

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
