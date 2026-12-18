import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { post } from "../api";
import { useAcceso } from "../sesion";
import { Boton, Cargando, MensajeError } from "../componentes/ui";

/** El dueño autoriza esta tablet con su correo y contraseña (queda autorizada 90 días). */
export function Autorizar() {
  const { data, isLoading } = useAcceso();
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const autorizar = useMutation({
    mutationFn: () => post("/acceso/autorizar", { correo, contrasena }),
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: ["acceso"] });
      navegar("/", { replace: true });
    },
  });

  if (isLoading) return <Cargando />;
  if (data?.dispositivo && !autorizar.isPending && !autorizar.isSuccess) return <Navigate to={data.usuario ? "/" : "/entrar"} replace />;

  function enviar(e: FormEvent) {
    e.preventDefault();
    autorizar.mutate();
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-secundario-900 via-secundario-800 to-primario-800 p-6">
      <form onSubmit={enviar} className="w-full max-w-lg space-y-5 rounded-3xl bg-white p-8 shadow-2xl">
        <div className="flex items-center gap-4">
          <img src="/logo.svg" alt="" className="size-20" />
          <div>
            <h1 className="text-3xl font-black text-secundario-900">Eco Car Wash El Hechicero</h1>
            <p className="text-lg text-stone-600">Autorizar esta tablet</p>
          </div>
        </div>
        <p className="rounded-2xl bg-secundario-50 p-4 text-stone-700">
          Solo el dueño puede autorizar una tablet. Queda autorizada por 90 días y tú entras de una vez; después,
          cada colaborador entra tocando su nombre y poniendo su PIN.
        </p>
        <label className="block">
          <span className="mb-1 block font-bold text-stone-700">Correo del dueño</span>
          <input
            type="email"
            autoComplete="username"
            inputMode="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            className="min-h-14 w-full rounded-2xl border-2 border-stone-300 px-4 text-xl focus:border-primario-500 focus:outline-none"
            required
          />
        </label>
        <label className="block">
          <span className="mb-1 block font-bold text-stone-700">Contraseña</span>
          <input
            type="password"
            autoComplete="current-password"
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
            className="min-h-14 w-full rounded-2xl border-2 border-stone-300 px-4 text-xl focus:border-primario-500 focus:outline-none"
            required
          />
        </label>
        <MensajeError error={autorizar.error} />
        <Boton type="submit" grande className="w-full" disabled={autorizar.isPending || !correo || !contrasena}>
          {autorizar.isPending ? "Revisando…" : "Autorizar tablet"}
        </Boton>
      </form>
    </div>
  );
}
