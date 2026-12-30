/**
 * Crea el primer dueño (o un dueño más) desde la terminal.
 * También sirve para volver a entrar si falla Google: deja contraseña otra vez.
 * Si el correo ya existe, le pone la nueva contraseña y PIN y lo desbloquea
 * (sirve para recuperar el acceso si el dueño olvidó su contraseña).
 *
 *   npm run crear-dueno               -> base D1 local (la de wrangler dev)
 *   npm run crear-dueno -- --remoto   -> base D1 en Cloudflare
 *
 * Pide nombre, correo, contraseña y PIN. Nada de eso queda guardado en archivos del repo:
 * se genera un .sql temporal fuera del proyecto y se borra al terminar.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { hashSecreto } from "../src/shared/contrasena";
import { esPinValido } from "../src/shared/pin";

const remoto = process.argv.includes("--remoto") || process.argv.includes("--remote");
const BASE = "car-wash";

// Una sola interfaz para todas las preguntas (así también funciona con la entrada redirigida)
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
let ocultar = false;
let preguntaActual = "";
const rlInterna = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream; line: string };
const escribirOriginal = rlInterna._writeToOutput.bind(rl);
// Para contraseña y PIN: se muestran asteriscos en vez de lo que se escribe
rlInterna._writeToOutput = (s: string) => {
  if (!ocultar || s === "\r\n" || s === "\n") return escribirOriginal(s);
  if (preguntaActual && s.includes(preguntaActual)) {
    const linea = rlInterna.line ?? "";
    return escribirOriginal(linea ? s.replace(linea, "*".repeat(linea.length)) : s);
  }
  rlInterna.output.write("*".repeat(s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").length));
};

const lineas: string[] = [];
const esperando: ((linea: string) => void)[] = [];
rl.on("line", (linea) => {
  const siguiente = esperando.shift();
  if (siguiente) siguiente(linea);
  else lineas.push(linea);
});

function preguntar(texto: string, oculto = false): Promise<string> {
  preguntaActual = texto;
  rl.setPrompt(texto);
  rl.prompt();
  ocultar = oculto;
  return new Promise((resolve) => {
    const responder = (linea: string) => {
      ocultar = false;
      if (!process.stdin.isTTY) process.stdout.write("\n");
      resolve(linea.trim());
    };
    const lista = lineas.shift();
    if (lista !== undefined) responder(lista);
    else esperando.push(responder);
  });
}

const sqlTexto = (valor: string) => `'${valor.replace(/'/g, "''")}'`;

async function main() {
  console.log(`\nCrear dueño de Eco Car Wash El Hechicero (base ${remoto ? "REMOTA en Cloudflare" : "local"})\n`);

  const nombre = await preguntar("Nombre (como aparecerá en la tablet): ");
  if (!nombre) throw new Error("El nombre es obligatorio.");

  const correo = (await preguntar("Correo: ")).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) throw new Error("Correo inválido.");

  const contrasena = await preguntar("Contraseña (mínimo 10 caracteres): ", true);
  if (contrasena.length < 10) throw new Error("La contraseña debe tener al menos 10 caracteres.");
  if ((await preguntar("Repite la contraseña: ", true)) !== contrasena) throw new Error("Las contraseñas no coinciden.");

  const pin = await preguntar("PIN de 4 a 6 dígitos (para entrar en la tablet): ", true);
  if (!esPinValido(pin)) throw new Error("El PIN debe tener de 4 a 6 dígitos.");

  console.log("\nCalculando hashes…");
  const contrasenaHash = await hashSecreto(contrasena);
  const pinHash = await hashSecreto(pin);

  const sql = `INSERT INTO usuarios (nombre, rol, correo, contrasena_hash, pin_hash, activo, intentos_fallidos, creado_en)
VALUES (${sqlTexto(nombre)}, 'dueno', ${sqlTexto(correo)}, ${sqlTexto(contrasenaHash)}, ${sqlTexto(pinHash)}, 1, 0, ${Date.now()})
ON CONFLICT (correo) DO UPDATE SET nombre = excluded.nombre, rol = 'dueno', contrasena_hash = excluded.contrasena_hash,
  pin_hash = excluded.pin_hash, activo = 1, intentos_fallidos = 0, bloqueado_hasta = NULL;`;

  const carpeta = mkdtempSync(join(tmpdir(), "car-wash-"));
  const archivo = join(carpeta, "crear-dueno.sql");
  writeFileSync(archivo, sql, "utf8");
  try {
    const args = ["wrangler", "d1", "execute", BASE, remoto ? "--remote" : "--local", `--file=${archivo}`, "--yes"];
    // En Windows npx es un .cmd y necesita la consola: se manda como un solo comando con comillas
    const r =
      process.platform === "win32"
        ? spawnSync(`npx ${args.map((a) => `"${a}"`).join(" ")}`, { stdio: "inherit", shell: true })
        : spawnSync("npx", args, { stdio: "inherit" });
    if (r.status !== 0) {
      throw new Error(
        "wrangler no pudo guardar el dueño. ¿Ya aplicaste las migraciones (npm run db:migrar:local)?",
      );
    }
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
  console.log(`\nListo: ${nombre} (${correo}) ya puede autorizar tablets con su correo y contraseña.`);
  console.log("Si ese correo ya existía, se actualizaron su nombre, contraseña y PIN.\n");
}

main()
  .then(() => rl.close())
  .catch((e) => {
    rl.close();
    console.error(`\nError: ${e instanceof Error ? e.message : e}\n`);
    process.exit(1);
  });
