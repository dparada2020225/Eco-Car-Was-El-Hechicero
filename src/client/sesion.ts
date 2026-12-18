import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { EstadoAcceso } from "./tipos";
import { puede, type Permiso } from "../shared/permisos";

export function useAcceso() {
  return useQuery({
    queryKey: ["acceso"],
    queryFn: () => api<EstadoAcceso>("/acceso/estado"),
    staleTime: 60_000,
  });
}

export function usePuede(permiso: Permiso) {
  const { data } = useAcceso();
  return puede(data?.usuario?.rol, permiso);
}
