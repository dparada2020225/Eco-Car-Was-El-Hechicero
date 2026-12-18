import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ErrorApi, post } from "../api";
import type { Lavado, Tablero } from "../tipos";
import { formatoQ } from "../../shared/dinero";
import { diaLargo } from "../../shared/fechas";
import { ESTADOS, NOMBRE_ESTADO, NOMBRE_METODO, siguienteEstado, type EstadoLavado } from "../../shared/estados";
import { Cargando, MensajeError } from "../componentes/ui";
import { Cobrar } from "../componentes/Cobrar";
import { DetalleLavado } from "../componentes/DetalleLavado";

const COLUMNAS: Record<EstadoLavado, { fondo: string; titulo: string; tarjeta: string; accion: string }> = {
  en_espera: { fondo: "bg-amber-50", titulo: "bg-amber-400 text-amber-950", tarjeta: "ring-amber-300", accion: "Empezar a lavar →" },
  lavando: { fondo: "bg-agua-100", titulo: "bg-agua-500 text-white", tarjeta: "ring-agua-500/40", accion: "Marcar listo →" },
  listo: { fondo: "bg-primario-50", titulo: "bg-primario-600 text-white", tarjeta: "ring-primario-300", accion: "Cobrar y entregar →" },
  entregado: { fondo: "bg-secundario-50", titulo: "bg-secundario-700 text-white", tarjeta: "ring-secundario-200", accion: "Ver detalle" },
};

function minutosDesde(fecha: string | null, ahora: number) {
  if (!fecha) return null;
  const min = Math.floor((ahora - new Date(fecha).getTime()) / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

function Tarjeta({
  lavado,
  hoy,
  ahora,
  alTocar,
  alDetalle,
  ocupada,
}: {
  lavado: Lavado;
  hoy: string;
  ahora: number;
  alTocar: () => void;
  alDetalle: () => void;
  ocupada: boolean;
}) {
  const col = COLUMNAS[lavado.estado];
  const desde =
    lavado.estado === "en_espera" ? lavado.creadoEn : lavado.estado === "lavando" ? lavado.lavandoEn : lavado.estado === "listo" ? lavado.listoEn : lavado.entregadoEn;
  const principal = lavado.items.find((i) => i.tipo === "principal");
  const extras = lavado.items.filter((i) => i.tipo === "extra");
  return (
    <div className={`relative rounded-2xl bg-white shadow-sm ring-2 ${col.tarjeta} ${ocupada ? "opacity-60" : ""}`}>
      <button type="button" onClick={alTocar} disabled={ocupada} className="presionable block w-full p-3 pr-14 text-left">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-black tracking-wide">{lavado.placa}</span>
        </div>
        {lavado.estado !== "entregado" && lavado.dia !== hoy && (
          <div className="mb-1 inline-block rounded-lg bg-amber-100 px-2 text-sm font-bold text-amber-800">⚠ Es de un día anterior</div>
        )}
        <div className="text-base font-bold text-stone-600">
          {lavado.tipoVehiculoNombre} · {principal?.nombre ?? "Solo extras"}
        </div>
        {extras.length > 0 && <div className="text-sm text-stone-600">+ {extras.map((e) => e.nombre).join(", ")}</div>}
        <div className="mt-1 flex items-center justify-between text-sm text-stone-500">
          <span>🧽 {lavado.lavadorNombre ?? "Sin lavador"}</span>
          <span>⏱ {minutosDesde(desde, ahora)}</span>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span className="tabular text-xl font-black">{formatoQ(lavado.totalCentavos)}</span>
          <span className="text-sm font-extrabold text-stone-500">
            {lavado.estado === "entregado" && lavado.metodoPago ? NOMBRE_METODO[lavado.metodoPago] : col.accion}
          </span>
        </div>
      </button>
      <button
        type="button"
        onClick={alDetalle}
        aria-label={`Detalle de ${lavado.placa}`}
        className="presionable absolute top-2 right-2 flex size-12 items-center justify-center rounded-xl bg-stone-100 text-2xl font-black text-stone-600"
      >
        ⋯
      </button>
    </div>
  );
}

export function TableroDelDia() {
  const cliente = useQueryClient();
  const [ahora, setAhora] = useState(Date.now());
  const [cobrando, setCobrando] = useState<Lavado | null>(null);
  const [detalle, setDetalle] = useState<Lavado | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; tipo: "ok" | "error"; deshacer?: () => void } | null>(null);

  // Refresca cada 15 segundos
  const tablero = useQuery({
    queryKey: ["tablero"],
    queryFn: () => api<Tablero>("/lavados/tablero"),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), aviso.deshacer ? 6000 : 4000);
    return () => clearTimeout(id);
  }, [aviso]);

  const avanzar = useMutation({
    mutationFn: ({ lavado, a }: { lavado: Lavado; a: EstadoLavado; deshaciendo?: boolean }) =>
      post(`/lavados/${lavado.id}/estado`, { de: lavado.estado, a }),
    onSuccess: (_r, { lavado, a, deshaciendo }) => {
      if (deshaciendo) return setAviso(null);
      // Por si fue un toque equivocado: se puede deshacer unos segundos
      setAviso({
        texto: `${lavado.placa} → ${NOMBRE_ESTADO[a]}`,
        tipo: "ok",
        deshacer: () => avanzar.mutate({ lavado: { ...lavado, estado: a }, a: lavado.estado, deshaciendo: true }),
      });
    },
    onMutate: async ({ lavado, a }) => {
      // Se mueve al instante en pantalla; si falla, se vuelve a cargar
      await cliente.cancelQueries({ queryKey: ["tablero"] });
      cliente.setQueryData<Tablero>(["tablero"], (t) =>
        t && { ...t, lavados: t.lavados.map((l) => (l.id === lavado.id ? { ...l, estado: a, [a === "lavando" ? "lavandoEn" : "listoEn"]: new Date().toISOString() } : l)) },
      );
    },
    onError: (e) =>
      setAviso({ texto: e instanceof ErrorApi ? e.message : "No se pudo cambiar el estado", tipo: "error" }),
    onSettled: () => cliente.invalidateQueries({ queryKey: ["tablero"] }),
  });

  function tocar(lavado: Lavado) {
    if (lavado.estado === "listo") return setCobrando(lavado);
    if (lavado.estado === "entregado") return setDetalle(lavado);
    const a = siguienteEstado(lavado.estado);
    if (a) avanzar.mutate({ lavado, a });
  }

  const datos = tablero.data;
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex items-stretch gap-3">
        <div className="flex flex-1 items-center gap-6 rounded-3xl bg-white px-5 py-2 shadow-sm ring-2 ring-stone-200">
          <div>
            <div className="text-sm font-bold text-stone-500">{datos ? diaLargo(datos.dia) : "Hoy"}</div>
            <div className="text-sm text-stone-500">Total del día</div>
            <div className="tabular text-4xl leading-none font-black text-secundario-900">
              {datos ? formatoQ(datos.totales.totalCentavos) : "—"}
            </div>
          </div>
          {datos && (
            <div className="flex gap-6 text-lg">
              <div>
                <div className="text-sm text-stone-500">Cobrado</div>
                <div className="tabular font-extrabold text-primario-700">{formatoQ(datos.totales.cobradoCentavos)}</div>
              </div>
              <div>
                <div className="text-sm text-stone-500">Por cobrar</div>
                <div className="tabular font-extrabold text-amber-700">{formatoQ(datos.totales.porCobrarCentavos)}</div>
              </div>
              <div>
                <div className="text-sm text-stone-500">Vehículos</div>
                <div className="tabular font-extrabold">{datos.totales.numLavados}</div>
              </div>
            </div>
          )}
          {tablero.isFetching && <span className="ml-auto size-3 animate-pulse rounded-full bg-primario-400" title="Actualizando" />}
        </div>
        <Link
          to="/nuevo"
          className="presionable flex min-h-20 items-center rounded-3xl bg-primario-600 px-8 text-3xl font-black text-white shadow-md hover:bg-primario-700"
        >
          + Nuevo lavado
        </Link>
      </div>

      {tablero.isLoading && <Cargando />}
      {tablero.error && <MensajeError error={tablero.error} />}

      {datos && (
        <div className="grid min-h-0 flex-1 grid-cols-4 gap-3">
          {ESTADOS.map((estado) => {
            const lista = datos.lavados.filter((l) => l.estado === estado);
            const col = COLUMNAS[estado];
            return (
              <section key={estado} className={`flex min-h-0 flex-col rounded-3xl ${col.fondo}`}>
                <h2 className={`flex items-center justify-between rounded-t-3xl px-4 py-2 text-xl font-black ${col.titulo}`}>
                  {NOMBRE_ESTADO[estado]}
                  <span className="tabular rounded-full bg-black/15 px-3 text-lg">{lista.length}</span>
                </h2>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
                  {(estado === "entregado" ? [...lista].reverse() : lista).map((l) => (
                    <Tarjeta
                      key={l.id}
                      lavado={l}
                      hoy={datos.dia}
                      ahora={ahora}
                      ocupada={avanzar.isPending && avanzar.variables?.lavado.id === l.id}
                      alTocar={() => tocar(l)}
                      alDetalle={() => setDetalle(l)}
                    />
                  ))}
                  {lista.length === 0 && <p className="p-4 text-center text-stone-400">Nada aquí</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {cobrando && (
        <Cobrar lavado={cobrando} alCerrar={() => setCobrando(null)} alCobrar={(texto) => setAviso({ texto, tipo: "ok" })} />
      )}
      {detalle && (
        <DetalleLavado
          lavado={detalle}
          alCerrar={() => setDetalle(null)}
          alCobrar={() => {
            setCobrando(detalle);
            setDetalle(null);
          }}
        />
      )}
      {aviso && (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center rounded-2xl px-6 py-3 text-xl font-bold text-white shadow-xl ${
            aviso.tipo === "ok" ? "bg-primario-700" : "bg-red-600"
          }`}
        >
          {aviso.texto}
          {aviso.deshacer && (
            <button
              type="button"
              onClick={aviso.deshacer}
              className="presionable ml-4 min-h-12 rounded-xl bg-white/20 px-4 text-lg font-extrabold underline-offset-4 hover:bg-white/30"
            >
              Deshacer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
