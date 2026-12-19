// DEMO para GitHub Pages: la misma API (Hono + Drizzle) corre DENTRO del navegador,
// con una base SQLite (sql.js) guardada en este teléfono/navegador. No hay servidor
// ni datos reales: sirve solo para ver y probar la app.
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import urlWasm from "sql.js/dist/sql-wasm.wasm?url";
import { crearApp } from "../worker/app";
import type { Env } from "../worker/env";
import { hashSecreto } from "../shared/contrasena";
import { diaGuatemala, sumarDias } from "../shared/fechas";
import { LISTA_MODULOS } from "../shared/modulos";
import { D1SqlJs } from "./d1-sqljs";
import { ENCABEZADO_COOKIE, PREFIJO_SET_COOKIE } from "./cookie-demo";

const LLAVE_DB = "hechicero-demo-db-v4"; // subir el número cuando cambie el esquema
const LLAVE_COOKIES = "hechicero-demo-cookies-v1";
const SECRETO_DEMO = "demo-solo-para-github-pages-no-es-un-secreto-real";

export const CREDENCIALES_DEMO = {
  correo: "demo@elhechicero.test",
  contrasena: "hechicero123",
  pinDueno: "1234",
  colaboradores: [
    { nombre: "Carlos", pin: "1111" },
    { nombre: "Luis", pin: "2222" },
  ],
};

const migraciones = import.meta.glob("../../drizzle/*.sql", { query: "?raw", import: "default", eager: true }) as Record<
  string,
  string
>;

// ---------- persistencia en localStorage ----------
function aBase64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function deBase64(texto: string) {
  const bin = atob(texto);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

type Frasco = Record<string, { valor: string; vence: number }>;

function leerFrasco(): Frasco {
  try {
    const f = JSON.parse(localStorage.getItem(LLAVE_COOKIES) ?? "{}") as Frasco;
    const ahora = Date.now();
    return Object.fromEntries(Object.entries(f).filter(([, c]) => c.vence > ahora));
  } catch {
    return {};
  }
}

function guardar(db: Database) {
  try {
    localStorage.setItem(LLAVE_DB, aBase64(db.export()));
  } catch {
    /* sin espacio: la demo sigue funcionando en memoria */
  }
}

// ---------- llamadas a la API dentro del navegador ----------
type App = ReturnType<typeof crearApp>;

async function llamar(app: App, env: Env, frasco: Frasco, url: string, init: RequestInit = {}) {
  const req = new Request(new URL(url, location.origin), init);
  // El navegador no deja poner "Cookie" en una Request: se manda en un encabezado propio
  const headers = new Headers(req.headers);
  const cookies = Object.entries(frasco).map(([k, c]) => `${k}=${c.valor}`).join("; ");
  if (cookies) headers.set(ENCABEZADO_COOKIE, cookies);
  headers.set("origin", location.origin);
  Object.defineProperty(req, "headers", { value: headers });

  const res = await app.fetch(req, env);
  const limpios = new Headers();
  res.headers.forEach((valor, nombre) => {
    if (!nombre.startsWith(PREFIJO_SET_COOKIE)) return limpios.set(nombre, valor);
    const [par, ...atributos] = valor.split(";").map((x) => x.trim());
    const i = par.indexOf("=");
    const clave = par.slice(0, i);
    const maxAge = Number(atributos.find((a) => /^max-age=/i.test(a))?.split("=")[1] ?? "0");
    if (maxAge > 0) frasco[clave] = { valor: par.slice(i + 1), vence: Date.now() + maxAge * 1000 };
    else delete frasco[clave];
  });
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: limpios });
}

// ---------- base nueva con datos de ejemplo ----------
async function crearBase(SQL: SqlJsStatic) {
  const db = new SQL.Database();
  for (const archivo of Object.keys(migraciones).sort()) {
    for (const sentencia of migraciones[archivo].split("--> statement-breakpoint")) {
      if (sentencia.trim()) db.run(sentencia);
    }
  }
  const c = CREDENCIALES_DEMO;
  // En la demo el dueño también es súper admin, para poder probar el panel de módulos
  db.run("INSERT INTO usuarios (nombre, rol, correo, contrasena_hash, pin_hash, superadmin) VALUES (?, 'dueno', ?, ?, ?, 1)", [
    "Dueño (demo)",
    c.correo,
    await hashSecreto(c.contrasena),
    await hashSecreto(c.pinDueno),
  ]);
  for (const col of c.colaboradores) {
    db.run("INSERT INTO usuarios (nombre, rol, pin_hash) VALUES (?, 'colaborador', ?)", [col.nombre, await hashSecreto(col.pin)]);
  }
  // Todos los módulos prendidos (menos la página pública, que es otro sitio)
  for (const m of LISTA_MODULOS) {
    if (m !== "pagina_publica") db.run("INSERT INTO modulos (clave, activo) VALUES (?, 1)", [m]);
  }
  db.run("INSERT INTO ajustes (clave, valor) VALUES ('fidelidad_cada', '5'), ('whatsapp', '55551234')");
  return db;
}

/** Unos lavados de ejemplo para que el tablero no esté vacío. */
async function sembrarLavados(app: App, env: Env) {
  const frasco: Frasco = {};
  const json = (method: string, body?: unknown): RequestInit => ({
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const c = CREDENCIALES_DEMO;
  await llamar(app, env, frasco, "/api/acceso/autorizar", json("POST", { correo: c.correo, contrasena: c.contrasena }));
  await llamar(app, env, frasco, "/api/acceso/entrar", json("POST", { usuarioId: 1, pin: c.pinDueno }));
  const enviar = (ruta: string, body: unknown, method = "POST") => llamar(app, env, frasco, ruta, json(method, body));

  // Clientes (con placas de los lavados de abajo) e inventario de ejemplo
  await enviar("/api/clientes", { nombre: "Ana López", telefono: "5555-1234", placas: ["P512HKD"] });
  await enviar("/api/clientes", { nombre: "Roberto Pérez", telefono: "4444-9876", placas: ["P781BCF", "P903GGA"] });
  const inventario = [
    { tipo: "producto", nombre: "Shampoo para carro", categoria: "Químicos", unidad: "galón", cantidad: 3, minimo: 1, costoCentavos: 9500 },
    { tipo: "producto", nombre: "Cera líquida", categoria: "Químicos", unidad: "litro", cantidad: 1, minimo: 2, costoCentavos: 12000 },
    { tipo: "producto", nombre: "Aromatizantes", categoria: "Aromatizantes", unidad: "unidad", cantidad: 24, minimo: 10, costoCentavos: 800 },
    { tipo: "producto", nombre: "Toallas de microfibra", categoria: "Toallas", unidad: "unidad", cantidad: 18, minimo: 8 },
    { tipo: "herramienta", nombre: "Hidrolavadora", categoria: "Eléctricas", unidad: "unidad", cantidad: 1, costoCentavos: 250000 },
    { tipo: "herramienta", nombre: "Aspiradora industrial", categoria: "Eléctricas", unidad: "unidad", cantidad: 2 },
    { tipo: "herramienta", nombre: "Pulidora", categoria: "Eléctricas", unidad: "unidad", cantidad: 1, estado: "reparacion" },
  ];
  for (const i of inventario) await enviar("/api/inventario", i);
  await enviar("/api/gastos", { categoria: "Agua", descripcion: "Garrafones de agua", montoCentavos: 3000, metodoPago: "efectivo" });
  await enviar("/api/paquetes", { nombre: "5 lavados completos", servicioId: 2, tipoVehiculoId: null, usos: 5, precioCentavos: 25000, vigenciaDias: 90 });
  const hoy = diaGuatemala();
  await enviar("/api/citas", { dia: hoy, hora: "15:00", nombre: "Marta Díaz", telefono: "3333-2222", placa: "P330MDZ", servicio: "Detailing interior" });
  await enviar("/api/citas", { dia: sumarDias(hoy, 1), hora: "09:00", nombre: "José Ramírez", telefono: "5656-7878", servicio: "Limpieza profunda" });
  const ejemplos = [
    { placa: "P512HKD", tipoVehiculoId: 1, servicioIds: [2, 3], lavadorId: 2, pasos: ["lavando", "listo", "cobrar"] },
    { placa: "P781BCF", tipoVehiculoId: 3, servicioIds: [1, 4], lavadorId: 3, pasos: ["lavando", "listo"] },
    { placa: "M044JRT", tipoVehiculoId: 4, servicioIds: [1], lavadorId: 2, pasos: ["lavando"] },
    { placa: "P903GGA", tipoVehiculoId: 2, servicioIds: [2], lavadorId: 3, pasos: [] },
    // Detallado de varios días, prometido para dentro de 3 días
    {
      placa: "P220DTL",
      tipoVehiculoId: 2,
      servicioIds: [2, 4, 5],
      lavadorId: 2,
      pasos: ["lavando"],
      entregaPrometida: sumarDias(diaGuatemala(), 3),
    },
    // Uno que se atrasó: llegó hace 3 días y era para ayer (se ajusta abajo)
    { placa: "P118RTZ", tipoVehiculoId: 1, servicioIds: [2, 4], lavadorId: 3, pasos: ["lavando", "listo"], atrasado: true },
  ];
  for (const e of ejemplos) {
    const r = await enviar("/api/lavados", e);
    const { id } = (await r.json()) as { id: number };
    if ("atrasado" in e) {
      const hoy = diaGuatemala();
      const hace3 = Date.now() - 3 * 86_400_000;
      await env.DB.prepare("UPDATE lavados SET dia = ?, creado_en = ?, entrega_prometida = ? WHERE id = ?")
        .bind(sumarDias(hoy, -3), hace3, sumarDias(hoy, -1), id)
        .run();
    }
    let de = "en_espera";
    for (const paso of e.pasos) {
      if (paso === "cobrar") {
        await llamar(app, env, frasco, `/api/lavados/${id}/cobrar`, json("POST", { metodoPago: "efectivo", montoRecibidoCentavos: 10000 }));
      } else {
        await llamar(app, env, frasco, `/api/lavados/${id}/estado`, json("POST", { de, a: paso }));
        de = paso;
      }
    }
  }
}

export function reiniciarDemo() {
  localStorage.removeItem(LLAVE_DB);
  localStorage.removeItem(LLAVE_COOKIES);
  location.href = import.meta.env.BASE_URL;
}

export async function instalarDemo() {
  const SQL = await initSqlJs({ locateFile: () => urlWasm });
  const guardada = localStorage.getItem(LLAVE_DB);
  let db: Database;
  let nueva = false;
  try {
    db = guardada ? new SQL.Database(deBase64(guardada)) : await crearBase(SQL);
    nueva = !guardada;
  } catch {
    db = await crearBase(SQL);
    nueva = true;
  }
  const env = { DB: new D1SqlJs(db) as unknown as D1Database, SESSION_SECRET: SECRETO_DEMO } as Env;
  const app = crearApp();
  if (nueva) {
    await sembrarLavados(app, env);
    localStorage.removeItem(LLAVE_COOKIES);
    guardar(db);
  }

  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const ruta = url.startsWith(location.origin) ? url.slice(location.origin.length) : url;
    if (!ruta.startsWith("/api/")) return fetchOriginal(entrada, init);
    const frasco = leerFrasco();
    const res = await llamar(app, env, frasco, ruta, init);
    localStorage.setItem(LLAVE_COOKIES, JSON.stringify(frasco));
    if ((init?.method ?? "GET") !== "GET") guardar(db);
    return res;
  };
}
