/**
 * «Entrar con Google» (OpenID Connect con código y PKCE). Sin librerías y sin scripts de Google en la página:
 * el navegador va a Google y vuelve con un código que solo este servidor puede cambiar por la identidad.
 */
export interface SolicitudGoogle {
  estado: string;
  nonce: string;
  verificador: string;
}

export interface IdentidadGoogle {
  /** Identificador fijo de la cuenta; el correo puede cambiar, esto no. */
  sub: string;
  correo: string;
  nombre: string;
}

const base64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const alAzar = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

/** Reto PKCE (S256) de un verificador. */
export async function retoDe(verificador: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verificador))));
}

/** Dirección de Google a la que hay que ir, y lo que se guarda en la cookie para revisar la vuelta. */
export async function crearSolicitud(clienteId: string, vuelta: string): Promise<{ url: string; solicitud: SolicitudGoogle }> {
  const solicitud = { estado: alAzar(), nonce: alAzar(), verificador: alAzar() };
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clienteId,
    redirect_uri: vuelta,
    response_type: "code",
    scope: "openid email profile",
    state: solicitud.estado,
    nonce: solicitud.nonce,
    code_challenge: await retoDe(solicitud.verificador),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), solicitud };
}

function leerIdToken(token: string): Record<string, unknown> {
  const cuerpo = token.split(".")[1] ?? "";
  const bytes = Uint8Array.from(atob(cuerpo.replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

/**
 * Cambia el código por la identidad. Lanza si algo no cuadra.
 * El id_token llega directo de Google por HTTPS en esta misma llamada: por eso OpenID Connect (3.1.3.7) permite
 * confiar en la conexión en vez de revisar la firma. Nunca se acepta un id_token que venga del navegador.
 */
export async function canjearCodigo(d: {
  clienteId: string;
  clienteSecreto: string;
  vuelta: string;
  codigo: string;
  solicitud: SolicitudGoogle;
}): Promise<IdentidadGoogle> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: d.clienteId,
      client_secret: d.clienteSecreto,
      redirect_uri: d.vuelta,
      grant_type: "authorization_code",
      code: d.codigo,
      code_verifier: d.solicitud.verificador,
    }),
  });
  const json = (await r.json().catch(() => ({}))) as { id_token?: unknown; error?: unknown };
  if (!r.ok || typeof json.id_token !== "string") throw new Error(`Google no aceptó el código (${r.status} ${String(json.error ?? "")})`);
  const t = leerIdToken(json.id_token);
  if (t.iss !== "https://accounts.google.com" && t.iss !== "accounts.google.com") throw new Error("id_token: emisor inesperado");
  if (t.aud !== d.clienteId) throw new Error("id_token: es para otra aplicación");
  if (typeof t.exp !== "number" || t.exp * 1000 < Date.now()) throw new Error("id_token: vencido");
  if (t.nonce !== d.solicitud.nonce) throw new Error("id_token: nonce distinto");
  if (typeof t.sub !== "string" || !t.sub || typeof t.email !== "string") throw new Error("id_token: sin cuenta");
  if (t.email_verified !== true) throw new Error("id_token: correo sin verificar");
  return { sub: t.sub, correo: t.email.toLowerCase(), nombre: typeof t.name === "string" ? t.name : "" };
}
