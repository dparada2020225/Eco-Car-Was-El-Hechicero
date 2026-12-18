// Mismo formato que src/worker/cripto.ts (pbkdf2-sha256$iteraciones$sal$hash).
// Una prueba en tests/ verifica que ambos sean compatibles.
const ITERACIONES = 100_000;

const aBase64Url = (bytes) => Buffer.from(bytes).toString("base64url");

export async function hashSecreto(secreto, iteraciones = ITERACIONES) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const llave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), "PBKDF2", false, ["deriveBits"]);
  const hash = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteraciones }, llave, 256);
  return `pbkdf2-sha256$${iteraciones}$${aBase64Url(sal)}$${aBase64Url(new Uint8Array(hash))}`;
}
