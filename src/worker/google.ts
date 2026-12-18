// Acceso a Google Sheets con una cuenta de servicio, solo con WebCrypto y fetch.
import { aBase64Url, deBase64Url } from "./cripto";

export const URL_TOKEN = "https://oauth2.googleapis.com/token";
export const SCOPE_SHEETS = "https://www.googleapis.com/auth/spreadsheets";
const API = "https://sheets.googleapis.com/v4/spreadsheets";

/** Acepta la llave con saltos reales o con "\n" escritos (como viene en el JSON de Google). */
export function pemADer(pem: string): Uint8Array<ArrayBuffer> {
  const limpio = pem
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  if (!limpio) throw new Error("GOOGLE_PRIVATE_KEY vacía o con formato inválido");
  return deBase64Url(limpio.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
}

/** JWT firmado con RS256 para el flujo de cuenta de servicio. */
export async function crearJwtCuentaServicio(correo: string, llavePem: string, ahoraMs = Date.now()): Promise<string> {
  const enc = new TextEncoder();
  const iat = Math.floor(ahoraMs / 1000);
  const encabezado = aBase64Url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const reclamos = aBase64Url(
    enc.encode(JSON.stringify({ iss: correo, scope: SCOPE_SHEETS, aud: URL_TOKEN, iat, exp: iat + 3600 })),
  );
  const llave = await crypto.subtle.importKey(
    "pkcs8",
    pemADer(llavePem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", llave, enc.encode(`${encabezado}.${reclamos}`));
  return `${encabezado}.${reclamos}.${aBase64Url(firma)}`;
}

export async function obtenerTokenAcceso(correo: string, llavePem: string): Promise<string> {
  const jwt = await crearJwtCuentaServicio(correo, llavePem);
  const r = await fetch(URL_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  const datos = (await r.json().catch(() => ({}))) as { access_token?: string; error_description?: string; error?: string };
  if (!r.ok || !datos.access_token) {
    throw new Error(`Google rechazó la cuenta de servicio: ${datos.error_description ?? datos.error ?? r.status}`);
  }
  return datos.access_token;
}

export type Celda = string | number | boolean | null;

/** Cliente mínimo de la API de Sheets. */
export class HojaGoogle {
  constructor(
    private token: string,
    private hojaId: string,
  ) {}

  private async llamar<T>(ruta: string, init: RequestInit = {}): Promise<T> {
    const r = await fetch(`${API}/${encodeURIComponent(this.hojaId)}${ruta}`, {
      ...init,
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json", ...init.headers },
    });
    if (!r.ok) {
      const texto = await r.text();
      let msg = texto.slice(0, 300);
      try {
        msg = (JSON.parse(texto) as { error?: { message?: string } }).error?.message ?? msg;
      } catch {
        /* texto plano */
      }
      if (r.status === 403 || r.status === 404) msg += " (¿compartiste la hoja con la cuenta de servicio?)";
      throw new Error(`Sheets ${r.status}: ${msg}`);
    }
    return (await r.json()) as T;
  }

  private rango = (pestana: string, celdas: string) => encodeURIComponent(`'${pestana}'!${celdas}`);

  async pestanas(): Promise<string[]> {
    const d = await this.llamar<{ sheets?: { properties: { title: string } }[] }>("?fields=sheets.properties.title");
    return (d.sheets ?? []).map((s) => s.properties.title);
  }

  async crearPestanas(nombres: string[]) {
    if (!nombres.length) return;
    await this.llamar(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({ requests: nombres.map((title) => ({ addSheet: { properties: { title } } })) }),
    });
  }

  async columnaA(pestana: string): Promise<string[]> {
    const d = await this.llamar<{ values?: Celda[][] }>(`/values/${this.rango(pestana, "A:A")}?majorDimension=COLUMNS`);
    return (d.values?.[0] ?? []).map((v) => String(v ?? ""));
  }

  async agregar(pestana: string, filas: Celda[][]) {
    if (!filas.length) return;
    await this.llamar(
      `/values/${this.rango(pestana, "A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { method: "POST", body: JSON.stringify({ values: filas }) },
    );
  }

  async reescribir(pestana: string, filas: Celda[][]) {
    await this.llamar(`/values/${this.rango(pestana, "A:ZZ")}:clear`, { method: "POST", body: "{}" });
    await this.llamar(`/values/${this.rango(pestana, "A1")}?valueInputOption=RAW`, {
      method: "PUT",
      body: JSON.stringify({ values: filas }),
    });
  }
}
