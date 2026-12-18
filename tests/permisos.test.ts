import { afterEach, describe, expect, it } from "vitest";
import { PERMISOS, puede } from "../src/shared/permisos";
import { Cliente, entornoConUsuarios } from "./ayuda";

describe("permisos por rol (matriz)", () => {
  it("el colaborador registra y mueve lavados, pero no administra", () => {
    expect(puede("colaborador", "lavado:crear")).toBe(true);
    expect(puede("colaborador", "lavado:estado")).toBe(true);
    expect(puede("colaborador", "lavado:cobrar")).toBe(true);
    for (const p of ["lavado:anular", "catalogo:editar", "usuarios:editar", "cierre:hacer", "reportes:ver", "respaldo:ejecutar"] as const) {
      expect(puede("colaborador", p)).toBe(false);
    }
  });

  it("el dueño puede todo", () => {
    for (const p of Object.keys(PERMISOS) as (keyof typeof PERMISOS)[]) expect(puede("dueno", p)).toBe(true);
  });

  it("sin rol no puede nada", () => {
    expect(puede(null, "lavado:ver")).toBe(false);
    expect(puede(undefined, "lavado:crear")).toBe(false);
  });
});

describe("permisos por rol (la API los valida)", () => {
  let mf: { dispose(): Promise<void> } | undefined;
  afterEach(async () => mf?.dispose());

  async function crearLavado(c: Cliente, lavadorId: number) {
    const r = await c.post("/lavados", { placa: "p-123abc", tipoVehiculoId: 1, servicioIds: [2, 3], lavadorId });
    expect(r.status).toBe(201);
    return r.json.lavado;
  }

  it("el colaborador recibe 403 en todas las rutas del dueño", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const l = await crearLavado(e.colaborador, e.colaboradorId);
    const c = e.colaborador;
    const prohibidas = [
      await c.post(`/lavados/${l.id}/anular`, { motivo: "error de registro" }),
      await c.get("/caja/cierre"),
      await c.post("/caja/cierre", { efectivoContadoCentavos: 0 }),
      await c.get("/caja/reportes"),
      await c.post("/catalogo/tipos", { nombre: "Bus" }),
      await c.patch("/catalogo/tipos/1", { nombre: "Auto" }),
      await c.post("/catalogo/servicios", { nombre: "Pulido", categoria: "extra" }),
      await c.put("/catalogo/precios", { servicioId: 1, tipoVehiculoId: 1, precioCentavos: 1 }),
      await c.get("/admin/usuarios"),
      await c.post("/admin/usuarios", { nombre: "Nuevo", rol: "dueno", pin: "1111" }),
      await c.patch(`/admin/usuarios/${e.colaboradorId}`, { rol: "dueno" }),
      await c.get("/admin/respaldo"),
      await c.post("/admin/respaldo"),
      await c.post("/auth/desautorizar"),
    ];
    for (const r of prohibidas) expect(r.status).toBe(403);

    // El precio no cambió y el colaborador sigue siendo colaborador
    const cat = await c.get("/catalogo");
    expect(cat.json.precios[1][1]).toBe(3500);
    const rol = await e.DB.prepare("SELECT rol FROM usuarios WHERE id = ?").bind(e.colaboradorId).first<{ rol: string }>();
    expect(rol?.rol).toBe("colaborador");
  });

  it("el colaborador sí registra, avanza y cobra; el dueño anula", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const l = await crearLavado(e.colaborador, e.colaboradorId);
    expect(l.placa).toBe("P123ABC");
    expect(l.totalCentavos).toBe(6000 + 1500);
    expect((await e.colaborador.post(`/lavados/${l.id}/estado`, { estado: "lavando" })).status).toBe(200);
    expect((await e.colaborador.post(`/lavados/${l.id}/estado`, { estado: "listo" })).status).toBe(200);
    const cobro = await e.colaborador.post(`/lavados/${l.id}/estado`, {
      estado: "entregado",
      pago: { metodo: "efectivo", pagadoConCentavos: 10000 },
    });
    expect(cobro.status).toBe(200);
    expect(cobro.json.lavado.vueltoCentavos).toBe(2500);

    // Regresar un lavado cobrado: solo el dueño
    expect((await e.colaborador.post(`/lavados/${l.id}/estado`, { estado: "listo" })).status).toBe(403);
    expect((await e.dueno.post(`/lavados/${l.id}/estado`, { estado: "listo" })).status).toBe(200);

    const anular = await e.dueno.post(`/lavados/${l.id}/anular`, { motivo: "Se registró dos veces" });
    expect(anular.status).toBe(200);
    expect(anular.json.lavado).toMatchObject({ anulado: true, anuladoPor: "Don Carlos" });
    // Sigue existiendo en el historial
    const hist = await e.colaborador.get("/lavados/historial?placa=123");
    expect(hist.json.lavados).toHaveLength(1);
  });

  it("sin sesión responde 401", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const anonimo = new Cliente(e.env);
    expect((await anonimo.get("/lavados/tablero")).status).toBe(401);
    expect((await anonimo.get("/catalogo")).status).toBe(401);
    // Con tablet autorizada pero sin PIN, tampoco
    anonimo.cookies.set("cw_disp", e.dueno.cookies.get("cw_disp")!);
    expect((await anonimo.get("/lavados/tablero")).status).toBe(401);
  });

  it("una cookie de sesión alterada no sirve", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const ses = e.colaborador.cookies.get("cw_ses")!;
    const [cuerpo, firma] = ses.split(".");
    const datos = JSON.parse(Buffer.from(cuerpo, "base64url").toString());
    datos.uid = e.duenoId; // intenta hacerse pasar por el dueño
    const falso = `${Buffer.from(JSON.stringify(datos)).toString("base64url")}.${firma}`;
    e.colaborador.cookies.set("cw_ses", falso);
    expect((await e.colaborador.get("/admin/usuarios")).status).toBe(401);
  });

  it("un usuario desactivado pierde la sesión de inmediato", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    expect((await e.colaborador.get("/lavados/tablero")).status).toBe(200);
    await e.dueno.patch(`/admin/usuarios/${e.colaboradorId}`, { activo: false });
    expect((await e.colaborador.get("/lavados/tablero")).status).toBe(401);
  });

  it("no deja quitar al último dueño", async () => {
    const e = await entornoConUsuarios();
    mf = e.mf;
    const r = await e.dueno.patch(`/admin/usuarios/${e.duenoId}`, { rol: "colaborador" });
    expect(r.status).toBe(400);
  });
});
