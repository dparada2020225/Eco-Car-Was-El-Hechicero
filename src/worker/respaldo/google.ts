// Autenticación con una cuenta de servicio de Google desde un Worker, sin librerías de Node:
// se firma un JWT RS256 con WebCrypto y se cambia por un access token en oauth2.googleapis.com.

export const URL_TOKEN = "https://oauth2.googleapis.com/token";
export const SCOPE_SHEETS = "https://www.googleapis.com/auth/spreadsheets";

function base64Url(datos: Uint8Array | string): string {
  const bytes = typeof datos === "string" ? new TextEncoder().encode(datos) : datos;
  let binario = "";
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Convierte la llave PEM (PKCS#8) a bytes. Acepta "\n" escritos literalmente (como quedan en los secretos). */
export function pemABytes(pem: string): Uint8Array {
  const limpio = pem
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  if (!limpio) throw new Error("GOOGLE_PRIVATE_KEY está vacía o no es una llave PKCS#8");
  const binario = atob(limpio);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

export async function firmarJwt(correo: string, llavePem: string, ahoraSeg = Math.floor(Date.now() / 1000)) {
  const encabezado = { alg: "RS256", typ: "JWT" };
  const carga = {
    iss: correo,
    scope: SCOPE_SHEETS,
    aud: URL_TOKEN,
    iat: ahoraSeg,
    exp: ahoraSeg + 3600,
  };
  const sinFirma = `${base64Url(JSON.stringify(encabezado))}.${base64Url(JSON.stringify(carga))}`;
  const llave = await crypto.subtle.importKey(
    "pkcs8",
    pemABytes(llavePem) as BufferSource,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", llave, new TextEncoder().encode(sinFirma));
  return `${sinFirma}.${base64Url(new Uint8Array(firma))}`;
}

export async function obtenerTokenGoogle(correo: string, llavePem: string): Promise<string> {
  const jwt = await firmarJwt(correo, llavePem);
  const respuesta = await fetch(URL_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  const json = (await respuesta.json().catch(() => ({}))) as { access_token?: string; error_description?: string; error?: string };
  if (!respuesta.ok || !json.access_token) {
    throw new Error(`Google no dio el token: ${json.error_description ?? json.error ?? respuesta.status}`);
  }
  return json.access_token;
}

/** Cliente mínimo de la API de Google Sheets v4. */
export class ClienteSheets {
  constructor(
    private token: string,
    private hojaId: string,
  ) {}

  private async llamar<T>(ruta: string, init: RequestInit = {}): Promise<T> {
    const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.hojaId}${ruta}`, {
      ...init,
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json", ...init.headers },
    });
    if (!r.ok) {
      const texto = await r.text();
      if (r.status === 403 || r.status === 404) {
        throw new Error(
          `Sin acceso a la hoja (${r.status}). ¿Compartiste la hoja con la cuenta de servicio como Editor? ${texto.slice(0, 200)}`,
        );
      }
      throw new Error(`Google Sheets respondió ${r.status}: ${texto.slice(0, 300)}`);
    }
    return (await r.json()) as T;
  }

  async pestanas(): Promise<string[]> {
    const r = await this.llamar<{ sheets: { properties: { title: string } }[] }>("?fields=sheets.properties.title");
    return r.sheets.map((s) => s.properties.title);
  }

  async crearPestanas(titulos: string[]) {
    if (!titulos.length) return;
    await this.llamar(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({ requests: titulos.map((title) => ({ addSheet: { properties: { title } } })) }),
    });
  }

  async leer(rango: string): Promise<unknown[][]> {
    const r = await this.llamar<{ values?: unknown[][] }>(`/values/${encodeURIComponent(rango)}`);
    return r.values ?? [];
  }

  async escribirVarios(datos: { range: string; values: unknown[][] }[]) {
    if (!datos.length) return;
    await this.llamar("/values:batchUpdate", {
      method: "POST",
      body: JSON.stringify({ valueInputOption: "RAW", data: datos }),
    });
  }

  async agregar(rango: string, filas: unknown[][]) {
    if (!filas.length) return;
    await this.llamar(`/values/${encodeURIComponent(rango)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: "POST",
      body: JSON.stringify({ values: filas }),
    });
  }

  async limpiar(rango: string) {
    await this.llamar(`/values/${encodeURIComponent(rango)}:clear`, { method: "POST", body: "{}" });
  }
}
