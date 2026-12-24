import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ErrorApi, post, salida } from "../api";
import { useAcceso } from "../sesion";
import type { UsuarioEntrada } from "../tipos";
import { Boton, Cargando, MensajeError } from "../componentes/ui";
import { TecladoNumerico } from "../componentes/Teclados";
import { IconoAnterior, IconoCandado } from "../componentes/Iconos";
import { infoDemo, publico } from "../demo";

function useAhora(cadaMs = 1000) {
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), cadaMs);
    return () => clearInterval(id);
  }, [cadaMs]);
  return ahora;
}

function restante(hasta: number, ahora: number) {
  const s = Math.max(0, Math.ceil((hasta - ahora) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Pantalla de entrada: tocar tu nombre y poner tu PIN. */
export function Entrar() {
  const acceso = useAcceso();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const cliente = useQueryClient();
  const ahora = useAhora();
  const [elegido, setElegido] = useState<UsuarioEntrada | null>(null);
  const [pin, setPin] = useState("");
  const [bloqueadoHasta, setBloqueadoHasta] = useState<number | null>(null);
  // Cada PIN equivocado sacude los puntos una vez (aviso que se siente sin leer)
  const [fallos, setFallos] = useState(0);

  const usuarios = useQuery({
    queryKey: ["usuarios-entrada"],
    queryFn: () => api<UsuarioEntrada[]>("/acceso/usuarios"),
    enabled: !!acceso.data?.dispositivo,
    refetchInterval: 30_000,
  });

  const entrar = useMutation({
    mutationFn: () => post("/acceso/entrar", { usuarioId: elegido!.id, pin }),
    onSuccess: async () => {
      salida.motivo = null;
      await cliente.invalidateQueries({ queryKey: ["acceso"] });
      const desde = (ubicacion.state as { desde?: string } | null)?.desde;
      navegar(desde && desde !== "/entrar" ? desde : "/", { replace: true });
    },
    onError: (e) => {
      setPin("");
      setFallos((n) => n + 1);
      if (e instanceof ErrorApi && typeof e.datos.bloqueadoHasta === "number") {
        setBloqueadoHasta(e.datos.bloqueadoHasta);
        usuarios.refetch();
      }
    },
  });

  if (acceso.isLoading) return <Cargando />;
  if (acceso.data && !acceso.data.dispositivo) return <Navigate to="/autorizar" replace />;
  if (acceso.data?.usuario) return <Navigate to="/" replace />;

  const bloqueo = bloqueadoHasta && bloqueadoHasta > ahora ? bloqueadoHasta : null;

  function elegir(u: UsuarioEntrada) {
    setElegido(u);
    setPin("");
    setBloqueadoHasta(u.bloqueadoHasta);
    entrar.reset();
  }

  return (
    <div className="flex min-h-full flex-col bg-gradient-to-br from-carbon-900 via-carbon-800 to-azul-800 md:h-full md:flex-row">
      <section className={`flex flex-col p-4 sm:p-6 md:w-1/2 ${elegido ? "max-md:hidden" : ""}`}>
        <div className="mb-4 flex items-center gap-3 text-white sm:mb-6 sm:gap-4">
          <img src={publico("logo.svg")} alt="" className="size-14 shrink-0 rounded-2xl bg-superficie p-1 sm:size-16 sm:p-1.5" />
          <div className="min-w-0">
            <h1 className="text-2xl font-black sm:text-3xl">Eco Car Wash El Hechicero</h1>
            <p className="text-base text-carbon-200 sm:text-lg">¿Quién está en turno? Toca tu nombre.</p>
            {(salida.motivo === "inactividad" || acceso.data?.motivo === "inactividad") && (
              <p role="status" className="mt-1 inline-block rounded-xl bg-white/15 px-3 py-1 text-base font-bold text-white">
                Se cerró la sesión porque nadie tocó la tablet un rato.
              </p>
            )}
            {infoDemo() && (
              <p className="text-sm text-amber-200">
                Demo: PIN del dueño {infoDemo()!.pinDueno} · {infoDemo()!.colaboradores.map((c) => `${c.nombre} ${c.pin}`).join(" · ")}
              </p>
            )}
          </div>
        </div>
        {usuarios.isLoading ? (
          <Cargando />
        ) : (
          <div className="grid flex-1 auto-rows-min grid-cols-1 gap-3 p-1 pb-4 sm:grid-cols-2 md:grid-cols-1 md:overflow-y-auto xl:grid-cols-2">
            {usuarios.data?.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => elegir(u)}
                className={`presionable flex min-h-16 items-center gap-3 rounded-3xl px-4 text-left text-xl font-extrabold shadow-md sm:min-h-20 sm:px-5 sm:text-2xl ${
                  elegido?.id === u.id ? "bg-azul-500 text-white ring-4 ring-white" : "bg-superficie text-stone-800"
                }`}
              >
                <span
                  className={`flex size-12 shrink-0 items-center justify-center rounded-full text-xl ${
                    elegido?.id === u.id ? "bg-white/25" : "bg-secundario-100 text-secundario-800"
                  }`}
                >
                  {u.nombre.trim().charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{u.nombre}</span>
                {u.bloqueadoHasta && u.bloqueadoHasta > ahora && (
                  <span className="ml-auto" aria-label="Bloqueado">
                    <IconoCandado tam={24} />
                  </span>
                )}
              </button>
            ))}
            {usuarios.data?.length === 0 && (
              <p className="col-span-2 rounded-2xl bg-white/90 p-4 text-lg">
                No hay usuarios. Crea el primer dueño con <code>npm run crear-dueno</code>.
              </p>
            )}
          </div>
        )}
      </section>

      <section className={`flex items-center justify-center p-4 sm:p-6 md:w-1/2 md:overflow-y-auto ${elegido ? "" : "max-md:hidden"}`}>
        <div className="w-full max-w-sm rounded-3xl bg-stone-50 p-5 shadow-2xl sm:p-6">
          {!elegido ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center text-stone-600">
              <span className="flex size-14 items-center justify-center rounded-full bg-secundario-100 text-secundario-800">
                <IconoCandado tam={28} />
              </span>
              <p className="text-2xl font-bold text-stone-800">Toca tu nombre</p>
              <p className="text-lg">y aquí escribes tu PIN.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setElegido(null)}
                className="presionable flex min-h-12 items-center gap-1 rounded-xl px-2 text-lg font-bold text-primario-700 md:hidden"
              >
                <IconoAnterior tam={20} />
                Cambiar de persona
              </button>
              <div className="text-center">
                <div className="text-lg text-stone-600">PIN de</div>
                <div className="text-3xl font-black">{elegido.nombre}</div>
              </div>
              <div
                key={fallos}
                className={`flex h-14 items-center justify-center gap-3 ${fallos > 0 ? "sacudida" : ""}`}
                aria-label={`${pin.length} dígitos`}
              >
                {Array.from({ length: 6 }, (_, i) => (
                  <span
                    key={i}
                    className={`size-5 rounded-full ${
                      i < pin.length ? "bg-secundario-700" : i < 4 ? "bg-stone-300" : "bg-stone-200 ring-2 ring-stone-300 ring-inset"
                    }`}
                  />
                ))}
              </div>
              {bloqueo ? (
                <p className="rounded-2xl bg-amber-50 p-4 text-center text-lg font-bold text-amber-800 ring-2 ring-amber-200">
                  <IconoCandado className="mr-1 inline-block -translate-y-0.5" />
                  Bloqueado por intentos fallidos.
                  <br />
                  Espera {restante(bloqueo, ahora)} o pide al dueño que te desbloquee.
                </p>
              ) : (
                <MensajeError error={entrar.error} />
              )}
              <TecladoNumerico
                alTocar={(t) => setPin((p) => (p.length < 6 ? p + t : p))}
                alBorrar={() => setPin((p) => p.slice(0, -1))}
                alLimpiar={() => setPin("")}
              />
              <Boton
                grande
                className="w-full"
                disabled={pin.length < 4 || entrar.isPending || !!bloqueo}
                onClick={() => entrar.mutate()}
              >
                {entrar.isPending ? "Entrando…" : "Entrar"}
              </Boton>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
