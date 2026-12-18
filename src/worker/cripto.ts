// Criptografía solo con WebCrypto (funciona igual en Workers y en Node 20+).
// Este archivo no importa nada para poder reutilizarlo desde cualquier lado.

const enc = new TextEncoder();

export function aBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function deBase64Url(texto: string): Uint8Array<ArrayBuffer> {
  const b64 = texto.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(texto.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---------------- PBKDF2 (contraseñas y PINes) ----------------
// Formato guardado: pbkdf2-sha256$<iteraciones>$<sal>$<hash>
// 100,000 es el máximo de iteraciones que acepta WebCrypto en Cloudflare Workers.
export const ITERACIONES_PBKDF2 = 100_000;

async function derivar(secreto: string, sal: Uint8Array<ArrayBuffer>, iteraciones: number): Promise<ArrayBuffer> {
  const llave = await crypto.subtle.importKey("raw", enc.encode(secreto), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteraciones }, llave, 256);
}

export async function hashSecreto(secreto: string, iteraciones = ITERACIONES_PBKDF2): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivar(secreto, sal, iteraciones);
  return `pbkdf2-sha256$${iteraciones}$${aBase64Url(sal)}$${aBase64Url(hash)}`;
}

export async function verificarSecreto(secreto: string, guardado: string | null | undefined): Promise<boolean> {
  if (!guardado) return false;
  const partes = guardado.split("$");
  if (partes.length !== 4 || partes[0] !== "pbkdf2-sha256") return false;
  const iteraciones = Number(partes[1]);
  if (!Number.isInteger(iteraciones) || iteraciones < 1 || iteraciones > ITERACIONES_PBKDF2) return false;
  const esperado = deBase64Url(partes[3]);
  const calculado = new Uint8Array(await derivar(secreto, deBase64Url(partes[2]), iteraciones));
  return compararTiempoConstante(esperado, calculado);
}

function compararTiempoConstante(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i] ^ b[i];
  return dif === 0;
}

// ---------------- Tokens firmados (cookies) ----------------
// Formato: base64url(JSON).base64url(HMAC-SHA256)

async function llaveHmac(secreto: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function firmarToken(datos: Record<string, unknown>, secreto: string): Promise<string> {
  const cuerpo = aBase64Url(enc.encode(JSON.stringify(datos)));
  const firma = await crypto.subtle.sign("HMAC", await llaveHmac(secreto), enc.encode(cuerpo));
  return `${cuerpo}.${aBase64Url(firma)}`;
}

/** Devuelve los datos si la firma es válida y no ha vencido (campo exp en ms). */
export async function leerToken<T extends { exp: number }>(
  token: string | undefined,
  secreto: string,
  ahora = Date.now(),
): Promise<T | null> {
  if (!token) return null;
  const [cuerpo, firma, ...resto] = token.split(".");
  if (!cuerpo || !firma || resto.length) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await llaveHmac(secreto), deBase64Url(firma), enc.encode(cuerpo));
    if (!ok) return null;
    const datos = JSON.parse(new TextDecoder().decode(deBase64Url(cuerpo))) as T;
    if (typeof datos.exp !== "number" || datos.exp <= ahora) return null;
    return datos;
  } catch {
    return null;
  }
}

export function idAleatorio(): string {
  return aBase64Url(crypto.getRandomValues(new Uint8Array(12)));
}
