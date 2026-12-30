// Hash de contraseñas y PINs con PBKDF2-SHA256 usando WebCrypto
// (funciona igual en Cloudflare Workers y en Node 20+ para el script de crear dueño).
// Formato guardado: pbkdf2$<iteraciones>$<sal base64>$<hash base64>

// Cloudflare Workers permite hasta 100,000 iteraciones de PBKDF2.
export const ITERACIONES_PBKDF2 = 100_000;

function aBase64(bytes: Uint8Array): string {
  let binario = "";
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario);
}

function deBase64(texto: string): Uint8Array {
  const binario = atob(texto);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

async function derivar(secreto: string, sal: Uint8Array, iteraciones: number): Promise<Uint8Array> {
  const llave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secreto),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: sal as BufferSource, iterations: iteraciones },
    llave,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashSecreto(
  secreto: string,
  iteraciones: number = ITERACIONES_PBKDF2,
): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivar(secreto, sal, iteraciones);
  return `pbkdf2$${iteraciones}$${aBase64(sal)}$${aBase64(hash)}`;
}

/** Comparación en tiempo constante */
function iguales(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diferencia = 0;
  a.forEach((x, i) => (diferencia |= x ^ (b[i] ?? 0)));
  return diferencia === 0;
}

export async function verificarSecreto(secreto: string, guardado: string | null): Promise<boolean> {
  if (!guardado) return false;
  const [tipo, vueltas, sal, hash, ...sobra] = guardado.split("$");
  if (tipo !== "pbkdf2" || !sal || !hash || sobra.length) return false;
  const iteraciones = Number(vueltas);
  if (!Number.isInteger(iteraciones) || iteraciones < 1) return false;
  const esperado = deBase64(hash);
  const calculado = await derivar(secreto, deBase64(sal), iteraciones);
  return iguales(esperado, calculado);
}
