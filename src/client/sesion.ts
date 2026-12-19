import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { EstadoAcceso } from "./tipos";
import { puede, type Permiso } from "../shared/permisos";
import { MODULOS, type Modulo } from "../shared/modulos";
import type { Ajustes } from "../shared/ajustes";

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

/** ¿El módulo está prendido? (mientras carga, usa el valor por defecto) */
export function useModulo(modulo: Modulo) {
  const { data } = useAcceso();
  return data?.modulos?.[modulo] ?? MODULOS[modulo].porDefecto;
}

/** Ajustes del negocio (nombre, horario, mensaje de WhatsApp, promo…). */
export function useAjustes() {
  return useQuery({ queryKey: ["ajustes"], queryFn: () => api<Ajustes>("/ajustes"), staleTime: 5 * 60_000 });
}
