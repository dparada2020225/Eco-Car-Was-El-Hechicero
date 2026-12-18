#!/usr/bin/env node
// Crea (o actualiza) la cuenta del dueño en la base D1.
//
//   npm run crear-dueno            -> base LOCAL (wrangler dev)
//   npm run crear-dueno -- --remote -> base REMOTA en Cloudflare
//
// Si el correo ya existe, actualiza su nombre, contraseña y PIN (sirve para recuperar acceso).
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { hashSecreto } from "./hash-secreto.mjs";

const remoto = process.argv.includes("--remote");
const BASE = "car-wash";

// Una sola interfaz para todas las preguntas (si no, se pierden líneas al pegar o redirigir)
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
let silencio = false;
const escribirOriginal = rl._writeToOutput?.bind(rl);
// Al escribir contraseñas y PIN no se muestra lo que se teclea
rl._writeToOutput = (s) => {
  if (!silencio || s.includes("\n")) escribirOriginal?.(s);
};
const lineas = rl[Symbol.asyncIterator]();

async function preguntar(texto, { oculto = false } = {}) {
  process.stdout.write(texto);
  silencio = oculto;
  const { value = "" } = await lineas.next();
  silencio = false;
  if (oculto || !process.stdin.isTTY) process.stdout.write("\n");
  return String(value).trim();
}

const sqlTexto = (v) => `'${String(v).replace(/'/g, "''")}'`;

async function main() {
  console.log(`\nCrear dueño en la base ${remoto ? "REMOTA (Cloudflare)" : "LOCAL"}\n`);
  const nombre = await preguntar("Nombre (como aparecerá en la tablet): ");
  const correo = (await preguntar("Correo: ")).toLowerCase();
  const contrasena = await preguntar("Contraseña (mínimo 10 caracteres): ", { oculto: true });
  const confirmar = await preguntar("Repite la contraseña: ", { oculto: true });
  const pin = await preguntar("PIN para la tablet (4 a 6 dígitos): ", { oculto: true });

  const errores = [];
  if (!nombre || nombre.length > 40) errores.push("El nombre es obligatorio (máx. 40 caracteres).");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) errores.push("El correo no es válido.");
  if (contrasena.length < 10) errores.push("La contraseña debe tener al menos 10 caracteres.");
  if (contrasena !== confirmar) errores.push("Las contraseñas no coinciden.");
  if (!/^\d{4,6}$/.test(pin)) errores.push("El PIN debe tener de 4 a 6 dígitos.");
  if (errores.length) {
    console.error("\n" + errores.join("\n"));
    process.exit(1);
  }

  rl.close();
  const [hashContrasena, hashPin] = await Promise.all([hashSecreto(contrasena), hashSecreto(pin)]);
  const sql =
    `INSERT INTO usuarios (nombre, rol, correo, password_hash, pin_hash, activo) VALUES ` +
    `(${sqlTexto(nombre)}, 'dueno', ${sqlTexto(correo)}, ${sqlTexto(hashContrasena)}, ${sqlTexto(hashPin)}, 1) ` +
    `ON CONFLICT(correo) DO UPDATE SET nombre = excluded.nombre, rol = 'dueno', password_hash = excluded.password_hash, ` +
    `pin_hash = excluded.pin_hash, activo = 1, intentos_fallidos = 0, bloqueado_hasta = NULL;`;

  // El SQL va en un archivo temporal (fuera del repo) para evitar problemas de comillas en Windows
  const carpeta = mkdtempSync(join(tmpdir(), "car-wash-"));
  const archivo = join(carpeta, "dueno.sql");
  writeFileSync(archivo, sql, "utf8");
  try {
    const r = spawnSync(
      "npx",
      ["wrangler", "d1", "execute", BASE, remoto ? "--remote" : "--local", `--file=${archivo}`],
      { stdio: "inherit", shell: process.platform === "win32" },
    );
    if (r.status !== 0) {
      console.error("\nNo se pudo guardar. ¿Ya aplicaste las migraciones? (npm run db:migrate:local)");
      process.exit(r.status ?? 1);
    }
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
  console.log(`\nListo. ${nombre} ya puede entrar con ${correo}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
