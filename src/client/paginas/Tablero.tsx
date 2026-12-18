import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { formatearQ } from "../../shared/dinero";
import { diaLargo, horaGT, ZONA_GT } from "../../shared/fechas";
import { ESTADOS, NOMBRE_ESTADO, siguienteEstado, type Estado, type Lavado } from "../../shared/tipos";
import { api, mensajeError } from "../api";
import { useAviso } from "../componentes/Aviso";
import { Cobro } from "../componentes/Cobro";
import { COLOR_ESTADO, DetalleLavado } from "../componentes/DetalleLavado";
import { Cargando } from "../App";

interface DatosTablero {
  dia: string;
  lavados: Lavado[];
  cobradoHoyCentavos: number;
  entregadosHoy: number;
  porCobrarCentavos: number;
}

export function Tablero() {
  const navegar = useNavigate();
  const qc = useQueryClient();
  const aviso = useAviso();
  const [cobrando, setCobrando] = useState<Lavado | null>(null);
  const [viendo, setViendo] = useState<Lavado | null>(null);

  const { data, isPending, error, dataUpdatedAt } = useQuery({
    queryKey: ["tablero"],
    queryFn: () => api<DatosTablero>("/lavados/tablero"),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  const mover = useMutation({
    mutationFn: ({ l, a }: { l: Lavado; a: Estado; deshacer?: boolean }) =>
      api(`/lavados/${l.id}/estado`, { cuerpo: { estado: a, desde: l.estado } }),
    onSuccess: (_r, { l, a, deshacer }) => {
      qc.invalidateQueries({ queryKey: ["tablero"] });
      if (deshacer) return;
      aviso({
        tipo: "ok",
        texto: `${l.placa} → ${NOMBRE_ESTADO[a]}`,
        accion: {
          texto: "Deshacer",
          hacer: () => mover.mutate({ l: { ...l, estado: a }, a: l.estado, deshacer: true }),
        },
      });
    },
    onError: (e) => {
      aviso({ tipo: "error", texto: mensajeError(e) });
      qc.invalidateQueries({ queryKey: ["tablero"] });
    },
  });

  const tocar = (l: Lavado) => {
    const sig = siguienteEstado(l.estado);
    if (!sig) return setViendo(l);
    if (sig === "entregado") return setCobrando(l);
    mover.mutate({ l, a: sig });
  };

  if (isPending) return <Cargando />;
  if (error) return <p className="p-8 text-xl text-red-700">{mensajeError(error)}</p>;

  // Lo más antiguo primero (es lo que hay que atender antes); entregados, lo más reciente primero
  const porEstado = (e: Estado) => {
    const lista = data.lavados.filter((l) => l.estado === e);
    return e === "entregado" ? lista : [...lista].reverse();
  };

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <div className="flex items-stretch gap-4">
        <div className="tarjeta flex flex-1 items-center gap-8 py-3">
          <div>
            <div className="text-sm font-bold text-slate-500 uppercase first-letter:uppercase">{diaLargo(data.dia)}</div>
            <div className="text-4xl font-black text-agua-900">{formatearQ(data.cobradoHoyCentavos)}</div>
            <div className="text-slate-500">cobrado hoy · {data.entregadosHoy} entregados</div>
          </div>
          <div className="border-l-2 border-slate-100 pl-8">
            <div className="text-2xl font-bold text-slate-700">{formatearQ(data.porCobrarCentavos)}</div>
            <div className="text-slate-500">por cobrar</div>
          </div>
          <div className="ml-auto self-end text-xs text-slate-400">
            Actualizado {new Date(dataUpdatedAt).toLocaleTimeString("es-GT", { timeZone: ZONA_GT, hour: "numeric", minute: "2-digit", second: "2-digit" })}
          </div>
        </div>
        <button className="btn-primario min-w-72 rounded-3xl text-3xl" onClick={() => navegar("/nuevo")}>
          + Nuevo lavado
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-4 gap-3">
        {ESTADOS.map((e) => {
          const lista = porEstado(e);
          return (
            <section key={e} className="flex min-h-0 flex-col rounded-3xl bg-slate-200/70">
              <h2 className={`flex items-center justify-between rounded-t-3xl px-4 py-3 text-xl font-bold text-white ${COLOR_ESTADO[e]}`}>
                {NOMBRE_ESTADO[e]}
                <span className="rounded-full bg-white/25 px-3 text-lg">{lista.length}</span>
              </h2>
              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {lista.map((l) => (
                  <Tarjeta key={l.id} l={l} hoy={data.dia} onTocar={() => tocar(l)} onDetalle={() => setViendo(l)} />
                ))}
                {!lista.length && <p className="p-4 text-center text-slate-400">—</p>}
              </div>
            </section>
          );
        })}
      </div>

      {cobrando && <Cobro lavado={cobrando} onCerrar={() => setCobrando(null)} />}
      {viendo && <DetalleLavado lavado={viendo} onCerrar={() => setViendo(null)} />}
    </div>
  );
}

function Tarjeta({ l, hoy, onTocar, onDetalle }: { l: Lavado; hoy: string; onTocar: () => void; onDetalle: () => void }) {
  const sig = siguienteEstado(l.estado);
  return (
    <div className="relative rounded-2xl bg-white shadow-sm">
      <button className="block w-full rounded-2xl p-4 pr-14 text-left transition active:scale-[0.98] active:bg-agua-50" onClick={onTocar}>
        <div className="font-mono text-2xl font-black tracking-wide">{l.placa}</div>
        <div className="text-base font-semibold text-slate-600">
          {l.tipoVehiculo} · {l.lavador}
        </div>
        <div className="mt-1 text-sm leading-snug text-slate-500">{l.items.map((i) => i.nombre).join(" + ")}</div>
        <div className="mt-2 flex items-end justify-between">
          <span className="text-xl font-black">{formatearQ(l.totalCentavos)}</span>
          <span className="text-sm text-slate-400">
            {l.diaNegocio !== hoy && "⚠ día anterior · "}
            {horaGT(l.creadoEn)}
          </span>
        </div>
        {sig && (
          <div className={`mt-2 rounded-xl py-1 text-center text-sm font-bold text-white ${COLOR_ESTADO[sig]}`}>
            Tocar → {sig === "entregado" ? "Cobrar" : NOMBRE_ESTADO[sig]}
          </div>
        )}
      </button>
      <button
        className="absolute top-2 right-2 flex h-12 w-12 items-center justify-center rounded-xl text-2xl text-slate-400 active:bg-slate-100"
        onClick={onDetalle}
        aria-label={`Ver detalle de ${l.placa}`}
      >
        ⋯
      </button>
    </div>
  );
}
