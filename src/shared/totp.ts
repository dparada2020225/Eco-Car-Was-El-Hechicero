// Códigos de 6 dígitos de Google Authenticator y similares (TOTP, RFC 6238: SHA-1, 30 segundos).
const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const PASO_MS = 30_000;

export function aBase32(bytes: Uint8Array): string {
  let bits = 0;
  let valor = 0;
  let texto = "";
  for (const b of bytes) {
    valor = (valor << 8) | b;
    bits += 8;
    while (bits >= 5) {
      texto += ALFABETO[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
    valor &= (1 << bits) - 1;
  }
  return bits ? texto + ALFABETO[(valor << (5 - bits)) & 31] : texto;
}

export function deBase32(texto: string): Uint8Array {
  const salida: number[] = [];
  let bits = 0;
  let valor = 0;
  for (const letra of texto.toUpperCase().replace(/[\s=]/g, "")) {
    const i = ALFABETO.indexOf(letra);
    if (i < 0) throw new Error("Base32 inválido");
    valor = (valor << 5) | i;
    bits += 5;
    if (bits >= 8) {
      salida.push((valor >>> (bits - 8)) & 255);
      bits -= 8;
    }
    valor &= (1 << bits) - 1;
  }
  return new Uint8Array(salida);
}

export async function codigoDelPaso(secreto: string, paso: number): Promise<string> {
  const llave = await crypto.subtle.importKey("raw", deBase32(secreto) as BufferSource, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const contador = new DataView(new ArrayBuffer(8));
  contador.setUint32(0, Math.floor(paso / 2 ** 32));
  contador.setUint32(4, paso >>> 0);
  const firma = new DataView(await crypto.subtle.sign("HMAC", llave, contador.buffer));
  const inicio = firma.getUint8(19) & 15;
  return String((firma.getUint32(inicio) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** El paso al que corresponde el código (se acepta uno antes o después), o null si no es válido o ya se usó. */
export async function pasoValido(secreto: string, codigo: string, ultimoPaso: number, ahora: number): Promise<number | null> {
  const actual = Math.floor(ahora / PASO_MS);
  let hallado: number | null = null;
  for (const paso of [actual - 1, actual, actual + 1]) {
    if (paso > ultimoPaso && (await codigoDelPaso(secreto, paso)) === codigo) hallado = paso;
  }
  return hallado;
}
