import type { Rol } from "../shared/tipos";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SESSION_SECRET: string;
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string;
  GOOGLE_PRIVATE_KEY?: string;
  SHEETS_RESPALDO_ID?: string;
}

export interface UsuarioActual {
  id: number;
  nombre: string;
  rol: Rol;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    usuario: UsuarioActual;
  };
};
