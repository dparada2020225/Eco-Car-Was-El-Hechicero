import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatearQ } from "../../shared/dinero";
import { diaGuatemala, fechaHoraGT } from "../../shared/fechas";
import { normalizarPlaca } from "../../shared/placa";
import { NOMBRE_ESTADO, NOMBRE_METODO, type Lavado } from "../../shared/tipos";
import { api, mensajeError } from "../api";
import { COLOR_ESTADO, DetalleLavado } from "../componentes/DetalleLavado";

export function Historial() {
  const [modo, setModo] = useState<"placa" | "dia">("placa");
  const [placa, setPlaca] = useState("");
  const [dia, setDia] = useState(diaGuatemala());
  const [busqueda, setBusqueda] = useState("");
  const [verAnulados, setVerAnulados] = useState(true);
  const [viendo, setViendo] = useState<Lavado | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setBusqueda(normalizarPlaca(placa)), 400);
    return () => clearTimeout(t);
  }, [placa]);

  const parametro = modo === "placa" ? (busqueda.length >= 2 ? `placa=${encodeURIComponent(busqueda)}` : "") : `dia=${dia}`;
  const { data, isFetching, error } = useQuery({
    queryKey: ["historial", parametro],
    queryFn: () => api<{ lavados: Lavado[] }>(`/lavados/historial?${parametro}`),
    enabled: Boolean(parametro),
  });

  const lista = (data?.lavados ?? []).filter((l) => verAnulados || !l.anulado);
  const total = lista.filter((l) => !l.anulado && l.estado === "entregado").reduce((s, l) => s + l.totalCentavos, 0);

  return (
    <div className="space-y-4 p-4">
      <div className="tarjeta flex flex-wrap items-center gap-3">
        <div className="flex rounded-2xl bg-slate-100 p-1">
          {(["placa", "dia"] as const).map((m) => (
            <button
              key={m}
              className={`min-h-12 rounded-xl px-5 text-lg font-semibold ${modo === m ? "bg-white shadow-sm" : "text-slate-500"}`}
              onClick={() => setModo(m)}
            >
              Por {m === "placa" ? "placa" : "fecha"}
            </button>
          ))}
        </div>
        {modo === "placa" ? (
          <input
            className="campo w-80 font-mono text-2xl font-bold uppercase"
            placeholder="Placa"
            value={placa}
            autoFocus
            autoCapitalize="characters"
            autoComplete="off"
            onChange={(e) => setPlaca(e.target.value.toUpperCase())}
          />
        ) : (
          <input type="date" className="campo w-64" value={dia} max={diaGuatemala()} onChange={(e) => e.target.value && setDia(e.target.value)} />
        )}
        <label className="ml-auto flex min-h-12 items-center gap-3 text-lg">
          <input type="checkbox" className="h-7 w-7" checked={verAnulados} onChange={(e) => setVerAnulados(e.target.checked)} />
          Mostrar anulados
        </label>
      </div>

      {error && <p className="text-lg text-red-700">{mensajeError(error)}</p>}
      {!parametro && <p className="p-6 text-center text-xl text-slate-500">Escribe al menos 2 caracteres de la placa.</p>}
      {parametro && data && (
        <div className="tarjeta p-0">
          <div className="flex justify-between border-b border-slate-100 px-5 py-3 text-lg">
            <span>
              {lista.length} resultado(s){isFetching && " · buscando…"}
              {data.lavados.length >= 200 && " (se muestran los 200 más recientes)"}
            </span>
            <span>
              Cobrado: <b>{formatearQ(total)}</b>
            </span>
          </div>
          {lista.map((l) => (
            <button
              key={l.id}
              className={`grid w-full grid-cols-[9rem_12.5rem_1fr_9rem_8rem] items-center gap-3 border-b border-slate-100 px-5 py-3 text-left text-lg active:bg-agua-50 ${
                l.anulado ? "bg-red-50/60 text-slate-500" : ""
              }`}
              onClick={() => setViendo(l)}
            >
              <span className={`font-mono text-xl font-black ${l.anulado ? "line-through" : ""}`}>{l.placa}</span>
              <span className="text-base whitespace-nowrap">{fechaHoraGT(l.creadoEn)}</span>
              <span className="truncate">
                {l.tipoVehiculo} · {l.items.map((i) => i.nombre).join(" + ")} · {l.lavador}
              </span>
              <span className="text-right font-bold">
                {formatearQ(l.totalCentavos)}
                {l.metodoPago && <span className="block text-sm font-normal">{NOMBRE_METODO[l.metodoPago]}</span>}
              </span>
              <span className="text-right">
                {l.anulado ? (
                  <span className="rounded-full bg-red-600 px-3 py-1 text-sm font-bold text-white">Anulado</span>
                ) : (
                  <span className={`rounded-full px-3 py-1 text-sm font-bold text-white ${COLOR_ESTADO[l.estado]}`}>
                    {NOMBRE_ESTADO[l.estado]}
                  </span>
                )}
              </span>
            </button>
          ))}
          {!lista.length && <p className="p-6 text-center text-lg text-slate-500">Sin resultados.</p>}
        </div>
      )}
      {viendo && <DetalleLavado lavado={viendo} onCerrar={() => setViendo(null)} />}
    </div>
  );
}
