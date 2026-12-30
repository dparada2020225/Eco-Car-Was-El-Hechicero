import { useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ErrorApi, post } from "../api";
import { useAcceso } from "../sesion";
import { Boton, Cargando, MensajeError } from "../componentes/ui";
import { infoDemo, publico } from "../demo";

const AVISOS_GOOGLE: Record<string, string> = {
  cancelado: "No se terminó de entrar con Google. Prueba de nuevo.",
  sin_permiso: "Esa cuenta de Google no es de un dueño. Entra con la cuenta del correo que está registrado.",
  espera: "Demasiados intentos. Espera unos minutos y prueba de nuevo.",
  error: "No se pudo entrar con Google. Prueba de nuevo.",
};

/** El dueño autoriza esta tablet con su correo y contraseña (queda autorizada 90 días). */
export function Autorizar() {
  const { data, isLoading } = useAcceso();
  const demo = infoDemo();
  const [parametros] = useSearchParams();
  const avisoGoogle = parametros.get("google");
  const [correo, setCorreo] = useState(demo?.correo ?? "");
  const [contrasena, setContrasena] = useState(demo?.contrasena ?? "");
  const [codigo, setCodigo] = useState("");
  const [conContrasena, setConContrasena] = useState(false);
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const autorizar = useMutation({
    mutationFn: () => post("/acceso/autorizar", { correo, contrasena, ...(codigo && { codigo }) }),
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: ["acceso"] });
      navegar("/", { replace: true });
    },
  });

  const pideCodigo = codigo !== "" || (autorizar.error instanceof ErrorApi && autorizar.error.codigo === "falta_codigo");

  if (isLoading) return <Cargando />;
  if (data?.dispositivo && !autorizar.isPending && !autorizar.isSuccess) return <Navigate to={data.usuario ? "/" : "/entrar"} replace />;

  function enviar(e: FormEvent) {
    e.preventDefault();
    autorizar.mutate();
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-carbon-900 via-carbon-800 to-azul-800 p-3 sm:p-6">
      <form onSubmit={enviar} className="w-full max-w-lg space-y-5 rounded-3xl bg-superficie p-5 shadow-2xl sm:p-8">
        <div className="flex items-center gap-4">
          <img src={publico("logo.svg")} alt="" className="size-20 shrink-0 rounded-2xl bg-white p-1 sm:size-24" />
          <div>
            <h1 className="text-2xl font-black text-secundario-900 sm:text-3xl">Eco Car Wash El Hechicero</h1>
            <p className="text-lg text-stone-600">Autorizar esta tablet</p>
          </div>
        </div>
        {data?.google && (
          <>
            {avisoGoogle && <p role="alert" className="rounded-2xl bg-red-50 p-4 font-bold text-red-800 ring-2 ring-red-200">{AVISOS_GOOGLE[avisoGoogle] ?? AVISOS_GOOGLE.error}</p>}
            <a
              href="/api/acceso/google"
              className="presionable flex min-h-16 w-full items-center justify-center rounded-2xl bg-primario-600 px-6 text-xl font-extrabold text-white"
            >
              Entrar con Google
            </a>
          </>
        )}
        <p className="rounded-2xl bg-secundario-50 p-4 text-stone-700">
          Solo el dueño puede autorizar una tablet. Queda autorizada por 90 días y tú entras de una vez; después,
          cada colaborador entra tocando su nombre y poniendo su PIN.
        </p>
        {data?.google && !conContrasena ? (
          <button type="button" className="min-h-12 w-full font-bold text-stone-600 underline" onClick={() => setConContrasena(true)}>
            Entrar con correo y contraseña
          </button>
        ) : (
          <>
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
            {pideCodigo && (
              <label className="block">
                <span className="mb-1 block font-bold text-stone-700">Código de verificación</span>
                <input
                  autoComplete="one-time-code"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  className="tabular min-h-14 w-full rounded-2xl border-2 border-stone-300 px-4 text-xl focus:border-primario-500 focus:outline-none"
                  autoFocus
                />
                <span className="mt-1 block text-stone-600">Los 6 números de tu app, o un código de respaldo.</span>
              </label>
            )}
            {demo && (
              <p className="rounded-2xl bg-amber-50 p-4 text-amber-900 ring-2 ring-amber-200">
                <b>Demo:</b> ya están puestos el correo y la contraseña de prueba. Toca “Autorizar tablet”.
              </p>
            )}
            <MensajeError error={autorizar.error} />
            <Boton type="submit" grande className="w-full" disabled={autorizar.isPending || !correo || !contrasena}>
              {autorizar.isPending ? "Revisando…" : "Autorizar tablet"}
            </Boton>
          </>
        )}
      </form>
    </div>
  );
}
