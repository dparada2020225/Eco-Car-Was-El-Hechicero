import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ErrorApi, post } from "../api";
import type { Cita, Lavado, Tablero } from "../tipos";
import { useModulo, usePuede } from "../sesion";
import { AvisarWhatsapp } from "../componentes/Whatsapp";
import { horaBonita } from "./Citas";
import { formatoQ } from "../../shared/dinero";
import { diaLargo, diaRelativo, tiempoTranscurrido } from "../../shared/fechas";
import { ESTADOS, NOMBRE_ESTADO, NOMBRE_METODO, siguienteEstado, type EstadoLavado } from "../../shared/estados";
import { Esqueleto, MensajeError } from "../componentes/ui";
import { IconoAviso, IconoCalendario, IconoMas, IconoOpciones, IconoPersona, IconoReloj, IconoSiguiente } from "../componentes/Iconos";
import { Cobrar } from "../componentes/Cobrar";
import { DetalleLavado } from "../componentes/DetalleLavado";

const COLUMNAS: Record<EstadoLavado, { fondo: string; titulo: string; tarjeta: string; accion: string; vacio: string }> = {
  en_espera: {
    fondo: "bg-amber-50",
    titulo: "bg-amber-400 text-carbon-950",
    tarjeta: "ring-amber-300",
    accion: "Empezar a lavar",
    vacio: "Nadie esperando. Toca Nuevo lavado para registrar el siguiente carro.",
  },
  lavando: {
    fondo: "bg-agua-100",
    titulo: "bg-agua-500 text-white",
    tarjeta: "ring-agua-500/40",
    accion: "Marcar listo",
    vacio: "Ningún carro en lavado. Toca uno en espera para empezar.",
  },
  listo: {
    fondo: "bg-listo-50",
    titulo: "bg-verde-600 text-white",
    tarjeta: "ring-listo-300",
    accion: "Cobrar y entregar",
    vacio: "Aquí llegan los carros terminados, listos para cobrar.",
  },
  entregado: {
    fondo: "bg-secundario-50",
    titulo: "bg-carbon-700 text-white",
    tarjeta: "ring-secundario-200",
    accion: "Ver detalle",
    vacio: "Los carros cobrados y entregados hoy aparecen aquí.",
  },
};

function cuantoLleva(fecha: string | null, ahora: number) {
  return fecha ? tiempoTranscurrido(new Date(fecha).getTime(), ahora) : null;
}

/** Día en que se debe entregar: el prometido, o el mismo día en que se registró. */
export function diaObjetivo(l: Lavado) {
  return l.entregaPrometida ?? l.dia;
}

/** Atrasados y los de hoy primero; los detallados de otros días, después. */
export function ordenarPorEntrega(a: Lavado, b: Lavado) {
  const da = diaObjetivo(a);
  const db = diaObjetivo(b);
  return da === db ? a.creadoEn.localeCompare(b.creadoEn) : da.localeCompare(db);
}

function AvisoEntrega({ lavado, hoy }: { lavado: Lavado; hoy: string }) {
  if (lavado.estado === "entregado") return null;
  const objetivo = diaObjetivo(lavado);
  if (objetivo < hoy) {
    return (
      <div className="mb-1 inline-flex items-center gap-1 rounded-lg bg-red-100 px-2 text-sm font-bold text-red-800">
        <IconoAviso tam={15} />
        Atrasado · era para {diaRelativo(objetivo, hoy)}
      </div>
    );
  }
  if (!lavado.entregaPrometida) return null;
  if (objetivo === hoy) {
    return (
      <div className="mb-1 inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 text-sm font-bold text-amber-900">
        <IconoCalendario tam={15} />
        Se entrega hoy
      </div>
    );
  }
  return (
    <div className="mb-1 inline-flex items-center gap-1 rounded-lg bg-primario-50 px-2 text-sm font-bold text-primario-800">
      <IconoCalendario tam={15} />
      Entrega {diaRelativo(objetivo, hoy)}
    </div>
  );
}

function Tarjeta({
  lavado,
  hoy,
  ahora,
  alTocar,
  alDetalle,
  ocupada,
  sinCobros,
  conWhatsapp,
  destacada,
}: {
  lavado: Lavado;
  hoy: string;
  ahora: number;
  alTocar: () => void;
  alDetalle: () => void;
  ocupada: boolean;
  sinCobros: boolean;
  conWhatsapp: boolean;
  destacada: boolean;
}) {
  const col = COLUMNAS[lavado.estado];
  const caja = useRef<HTMLDivElement>(null);
  // La que se acaba de mover o registrar: se lleva a la vista dentro de su columna y se resalta un momento
  useEffect(() => {
    if (!destacada) return;
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    caja.current?.scrollIntoView({ block: "nearest", behavior: quieto ? "auto" : "smooth" });
  }, [destacada]);
  const desde =
    lavado.estado === "en_espera" ? lavado.creadoEn : lavado.estado === "lavando" ? lavado.lavandoEn : lavado.estado === "listo" ? lavado.listoEn : lavado.entregadoEn;
  const principal = lavado.items.find((i) => i.tipo === "principal");
  const extras = lavado.items.filter((i) => i.tipo === "extra");
  const accion =
    lavado.estado === "entregado"
      ? lavado.metodoPago
        ? NOMBRE_METODO[lavado.metodoPago]
        : lavado.descuentoTipo
          ? "Sin cobro"
          : col.accion
      : lavado.estado === "listo" && sinCobros
        ? "Entregar"
        : col.accion;
  return (
    <div
      ref={caja}
      className={`aparece relative scroll-my-2 rounded-2xl bg-superficie shadow-sm ring-2 transition-shadow duration-500 ${col.tarjeta} ${ocupada ? "opacity-60" : ""} ${
        destacada ? "ring-4 ring-primario-500 shadow-[0_0_0_6px_rgb(76_130_173/0.25)]" : ""
      }`}
    >
      <button type="button" onClick={alTocar} disabled={ocupada} className="presionable block w-full p-2.5 text-left">
        <div className="flex min-h-9 items-center pr-11">
          <span className="truncate font-mono text-xl font-black tracking-wide">{lavado.placa}</span>
        </div>
        <AvisoEntrega lavado={lavado} hoy={hoy} />
        <div className="truncate text-sm font-bold text-stone-700">
          {lavado.clienteNombre && <span className="text-secundario-900">{lavado.clienteNombre} · </span>}
          {lavado.tipoVehiculoNombre} · {principal?.nombre ?? "Solo extras"}
        </div>
        {extras.length > 0 && <div className="truncate text-sm text-stone-600">+ {extras.map((e) => e.nombre).join(", ")}</div>}
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 text-sm text-stone-600">
          <span className="flex min-w-0 items-center gap-1">
            <IconoPersona tam={14} />
            <span className="truncate">{lavado.lavadorNombre ?? "Sin lavador"}</span>
          </span>
          <span className="tabular ml-auto flex items-center gap-1 whitespace-nowrap">
            <IconoReloj tam={14} />
            {cuantoLleva(desde, ahora)}
            {lavado.estado !== "entregado" && lavado.dia !== hoy && ` · llegó ${diaRelativo(lavado.dia, hoy)}`}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2">
          <span className="tabular text-lg font-black whitespace-nowrap">
            {formatoQ(lavado.totalCentavos - lavado.descuentoCentavos)}
            {lavado.anticipoCentavos > 0 && lavado.estado !== "entregado" && (
              <span className="ml-1 text-sm font-bold text-primario-700">dejó {formatoQ(lavado.anticipoCentavos)}</span>
            )}
          </span>
          <span className="ml-auto text-sm font-extrabold whitespace-nowrap text-stone-600">{accion}</span>
        </div>
      </button>
      <button
        type="button"
        onClick={alDetalle}
        aria-label={`Detalle de ${lavado.placa}`}
        className="presionable absolute top-1 right-1 flex size-11 items-center justify-center rounded-xl bg-stone-100 text-stone-600 hover:bg-stone-200"
      >
        <IconoOpciones />
      </button>
      {conWhatsapp && lavado.estado === "listo" && (
        <div className="flex px-2.5 pb-2.5">
          <AvisarWhatsapp lavado={lavado} />
        </div>
      )}
    </div>
  );
}

/** Avisos arriba del tablero: productos por acabarse y citas de hoy. */
function AvisosDelDia({ hoy }: { hoy: string }) {
  const navegar = useNavigate();
  const conInventario = useModulo("inventario");
  const verInventario = usePuede("ver_inventario");
  const conCitas = useModulo("citas");
  const verCitas = usePuede("gestionar_citas");
  const alertas = useQuery({
    queryKey: ["inventario", "alertas"],
    queryFn: () => api<{ bajos: { id: number; nombre: string }[] }>("/inventario/alertas"),
    enabled: conInventario && verInventario,
    refetchInterval: 5 * 60_000,
  });
  const citas = useQuery({
    queryKey: ["citas", hoy, hoy],
    queryFn: () => api<{ citas: Cita[] }>(`/citas?desde=${hoy}&hasta=${hoy}`),
    enabled: conCitas && verCitas,
    refetchInterval: 60_000,
  });
  const bajos = conInventario && verInventario ? (alertas.data?.bajos ?? []) : [];
  const deHoy = conCitas && verCitas ? (citas.data?.citas ?? []).filter((c) => c.estado === "pendiente") : [];
  if (!bajos.length && !deHoy.length) return null;
  return (
    <div className="flex flex-wrap gap-2 lg:contents">
      {deHoy.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => navegar(`/nuevo?cita=${c.id}`)}
          className="presionable flex min-h-12 items-center gap-2 rounded-2xl bg-superficie px-4 text-left ring-2 ring-secundario-200 hover:ring-secundario-400 lg:self-center"
        >
          <IconoCalendario tam={18} className="text-secundario-700" />
          <span className="font-black tabular-nums">{horaBonita(c.hora)}</span>
          <span className="font-bold">{c.nombre}</span>
          {c.servicio && <span className="text-stone-600">· {c.servicio}</span>}
          <span className="flex items-center text-sm font-extrabold text-primario-700">
            Llegó <IconoSiguiente tam={16} />
          </span>
        </button>
      ))}
      {bajos.length > 0 && (
        <Link
          to="/inventario"
          className="presionable flex min-h-12 items-center gap-2 rounded-2xl bg-red-50 px-4 font-bold text-red-800 ring-2 ring-red-200 lg:self-center"
        >
          <IconoAviso tam={18} />
          {bajos.length === 1 ? `Se está acabando: ${bajos[0].nombre}` : `${bajos.length} productos por acabarse`}
        </Link>
      )}
    </div>
  );
}

export function TableroDelDia() {
  const cliente = useQueryClient();
  const [ahora, setAhora] = useState(Date.now());
  const [cobrando, setCobrando] = useState<Lavado | null>(null);
  const [detalle, setDetalle] = useState<Lavado | null>(null);
  // En el teléfono se ve una columna a la vez (pestañas); en tablet y PC, todas
  const [columnaMovil, setColumnaMovil] = useState<EstadoLavado>("en_espera");
  const [aviso, setAviso] = useState<{ texto: string; tipo: "ok" | "error"; deshacer?: () => void } | null>(null);
  // El carro que se acaba de mover o registrar (se resalta unos segundos)
  const ubicacion = useLocation();
  const [recien, setRecien] = useState<number | null>((ubicacion.state as { recien?: number } | null)?.recien ?? null);
  useEffect(() => {
    if (recien === null) return;
    const id = setTimeout(() => setRecien(null), 2500);
    return () => clearTimeout(id);
  }, [recien]);
  const conCobros = useModulo("cobros");
  const conWhatsapp = useModulo("whatsapp");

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
      setRecien(lavado.id);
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

  const entregar = useMutation({
    mutationFn: (lavado: Lavado) => post(`/lavados/${lavado.id}/entregar`),
    onSuccess: (_r, lavado) => setAviso({ texto: `${lavado.placa} entregado`, tipo: "ok" }),
    onError: (e) => setAviso({ texto: e instanceof ErrorApi ? e.message : "No se pudo entregar", tipo: "error" }),
    onSettled: () => cliente.invalidateQueries({ queryKey: ["tablero"] }),
  });

  function tocar(lavado: Lavado) {
    if (lavado.estado === "listo") return conCobros ? setCobrando(lavado) : entregar.mutate(lavado);
    if (lavado.estado === "entregado") return setDetalle(lavado);
    const a = siguienteEstado(lavado.estado);
    if (a) avanzar.mutate({ lavado, a });
  }

  const datos = tablero.data;
  return (
    <div className="flex flex-col gap-3 p-3 lg:h-full">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-stretch lg:flex-nowrap">
        <div className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-2 rounded-3xl bg-superficie px-4 py-2 shadow-sm ring-2 ring-stone-200 sm:px-5">
          <div>
            <div className="text-sm font-bold text-stone-600">{datos ? diaLargo(datos.dia) : "Hoy"}</div>
            {datos && datos.totales.totalCentavos === null ? (
              <>
                <div className="text-sm text-stone-600">Vehículos</div>
                <div className="tabular text-3xl leading-none font-black text-secundario-900 sm:text-4xl">{datos.totales.numLavados}</div>
              </>
            ) : (
              <>
                <div className="text-sm text-stone-600">Total del día</div>
                <div className="tabular text-3xl leading-none font-black whitespace-nowrap text-secundario-900 sm:text-4xl">
                  {datos ? formatoQ(datos.totales.totalCentavos ?? 0) : "—"}
                </div>
              </>
            )}
          </div>
          {datos && datos.totales.totalCentavos !== null && (
            <div className="flex gap-4 text-base sm:gap-6 sm:text-lg">
              {conCobros && (
              <>
              <div>
                <div className="text-sm text-stone-600">Cobrado</div>
                <div className="tabular font-extrabold whitespace-nowrap text-listo-700">{formatoQ(datos.totales.cobradoCentavos ?? 0)}</div>
              </div>
              <div>
                <div className="text-sm text-stone-600">Por cobrar</div>
                <div className="tabular font-extrabold whitespace-nowrap text-amber-700">{formatoQ(datos.totales.porCobrarCentavos ?? 0)}</div>
              </div>
              </>
              )}
              <div>
                <div className="text-sm text-stone-600">Vehículos</div>
                <div className="tabular font-extrabold">{datos.totales.numLavados}</div>
              </div>
            </div>
          )}
          {datos && datos.totales.totalCentavos === null && datos.totales.miEfectivoCentavos > 0 && (
            <div>
              <div className="text-sm text-stone-600">Tu efectivo de hoy</div>
              <div className="tabular font-extrabold whitespace-nowrap text-listo-700">{formatoQ(datos.totales.miEfectivoCentavos)}</div>
              <div className="text-xs text-stone-500">Entrégaselo al dueño</div>
            </div>
          )}
          {tablero.isFetching && <span className="ml-auto size-3 animate-pulse rounded-full bg-primario-400" title="Actualizando" />}
        </div>
        {datos && <AvisosDelDia hoy={datos.dia} />}
        <Link
          to="/nuevo"
          className="presionable flex min-h-16 items-center justify-center gap-2 rounded-3xl bg-azul-600 px-6 text-2xl font-black whitespace-nowrap text-white shadow-md hover:bg-azul-700 sm:px-8 lg:text-2xl"
        >
          <IconoMas tam={30} strokeWidth={2.75} />
          Nuevo lavado
        </Link>
      </div>

      {tablero.isLoading && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4" aria-label="Cargando el tablero">
          {ESTADOS.map((e) => (
            <div key={e} className={`space-y-2 rounded-3xl p-2 ${COLUMNAS[e].fondo} ${e === "en_espera" ? "" : "max-md:hidden"}`}>
              <Esqueleto className="h-10 rounded-2xl" />
              <Esqueleto className="h-32" />
              <Esqueleto className="h-32 opacity-60" />
            </div>
          ))}
        </div>
      )}
      {tablero.error && <MensajeError error={tablero.error} />}

      {datos && (
        <>
          {/* Teléfono: pestañas para escoger la columna */}
          <div className="grid grid-cols-4 gap-1 rounded-2xl bg-superficie p-1 ring-2 ring-stone-200 md:hidden" role="tablist">
            {ESTADOS.map((estado) => {
              const n = datos.lavados.filter((l) => l.estado === estado).length;
              const activa = columnaMovil === estado;
              return (
                <button
                  key={estado}
                  type="button"
                  role="tab"
                  aria-selected={activa}
                  onClick={() => setColumnaMovil(estado)}
                  className={`presionable flex min-h-14 flex-col items-center justify-center rounded-xl px-1 text-xs leading-tight font-extrabold ${
                    activa ? COLUMNAS[estado].titulo : "text-stone-600"
                  }`}
                >
                  <span className="tabular text-lg leading-none">{n}</span>
                  {NOMBRE_ESTADO[estado]}
                </button>
              );
            })}
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:min-h-0 lg:flex-1 lg:grid-cols-4">
            {ESTADOS.map((estado) => {
              const lista = datos.lavados.filter((l) => l.estado === estado);
              if (estado !== "entregado") lista.sort(ordenarPorEntrega);
              const col = COLUMNAS[estado];
              return (
                <section
                  key={estado}
                  className={`flex flex-col rounded-3xl lg:min-h-0 ${col.fondo} ${columnaMovil === estado ? "" : "max-md:hidden"}`}
                >
                  <h2 className={`flex items-center justify-between rounded-t-3xl px-4 py-2 text-xl font-black max-md:hidden ${col.titulo}`}>
                    {NOMBRE_ESTADO[estado]}
                    <span className="tabular rounded-full bg-black/15 px-3 text-lg">{lista.length}</span>
                  </h2>
                  <div className="space-y-2 p-2 max-md:rounded-3xl lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                    {(estado === "entregado" ? [...lista].reverse() : lista).map((l) => (
                      <Tarjeta
                        key={l.id}
                        lavado={l}
                        hoy={datos.dia}
                        ahora={ahora}
                        ocupada={(avanzar.isPending && avanzar.variables?.lavado.id === l.id) || (entregar.isPending && entregar.variables?.id === l.id)}
                        sinCobros={!conCobros}
                        conWhatsapp={conWhatsapp}
                        alTocar={() => tocar(l)}
                        alDetalle={() => setDetalle(l)}
                        destacada={recien === l.id}
                      />
                    ))}
                    {lista.length === 0 && <p className="mx-auto max-w-64 px-3 py-6 text-center text-base text-stone-600">{col.vacio}</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </>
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
      {aviso && !cobrando && !detalle && (
        <div
          key={aviso.texto}
          role="status"
          className={`aviso fixed inset-x-3 bottom-20 z-50 mx-auto flex w-max max-w-[calc(100vw-1.5rem)] items-center gap-3 rounded-2xl px-4 py-2 text-lg font-bold text-white shadow-[0_8px_24px_-6px_rgb(0_0_0/0.35)] sm:px-6 sm:py-3 sm:text-xl md:bottom-4 md:left-auto md:right-4 md:mx-0 ${
            aviso.tipo === "ok" ? "bg-azul-700" : "bg-rojo-600"
          }`}
        >
          {aviso.texto}
          {aviso.deshacer && (
            <button
              type="button"
              onClick={aviso.deshacer}
              className="presionable ml-auto min-h-12 shrink-0 rounded-xl bg-white/20 px-4 text-lg font-extrabold underline-offset-4 hover:bg-white/30"
            >
              Deshacer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
