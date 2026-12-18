import { useQuery } from "@tanstack/react-query";
import type { Catalogo, UsuarioSesion } from "../shared/tipos";
import { api } from "./api";

export interface EstadoApp {
  dispositivo: boolean;
  usuario: UsuarioSesion | null;
  usuarios: UsuarioSesion[];
}

export const useEstado = () =>
  useQuery({ queryKey: ["estado"], queryFn: () => api<EstadoApp>("/auth/estado"), staleTime: 60_000 });

/** Usuario en turno (solo usar dentro de la app con sesión). */
export function useUsuario(): UsuarioSesion {
  const { data } = useEstado();
  return data!.usuario!;
}

export type CatalogoConLavadores = Catalogo & { lavadores: { id: number; nombre: string }[] };

export const useCatalogo = () =>
  useQuery({ queryKey: ["catalogo"], queryFn: () => api<CatalogoConLavadores>("/catalogo"), staleTime: 60_000 });
