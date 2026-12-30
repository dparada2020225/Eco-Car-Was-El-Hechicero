import type { Usuario } from "../db/schema";

export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  SESSION_SECRET: string;
  /** Entrar con Google. Sin estos dos, el dueño entra con correo y contraseña. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string;
  GOOGLE_PRIVATE_KEY?: string;
  SHEETS_RESPALDO_ID?: string;
}

export interface Variables {
  usuario: Usuario;
  dispositivoId: string;
}

export type AppEnv = { Bindings: Env; Variables: Variables };
