import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ResumenCierre } from "../../shared/cierre";
import { formatearQ, parsearQ } from "../../shared/dinero";
import { diaGuatemala, diaLargo, fechaHoraGT, sumarDias } from "../../shared/fechas";
import { METODOS_PAGO, NOMBRE_METODO } from "../../shared/tipos";
import { api, mensajeError } from "../api";
import { useAviso } from "../componentes/Aviso";
import { Teclado, teclaMonto } from "../componentes/Teclado";
import { Cargando } from "../App";

interface CierreGuardado {
  efectivoContadoCentavos: number;
  diferenciaCentavos: number;
  notas: string | null;
  cerradoPorNombre?: string;
  actualizadoEn: string;
}

interface DiaReporte {
  dia: string;
  cantidad: number;
  totalCentavos: number;
  efectivo: number;
  tarjeta: number;
  transferencia: number;
  cerrado: boolean;
  diferenciaCentavos: number | null;
}

function Diferencia({ centavos }: { centavos: number }) {
  if (centavos === 0) return <span className="text-green-700">Cuadra exacto</span>;
  return centavos > 0 ? (
    <span className="text-amber-700">Sobran {formatearQ(centavos)}</span>
  ) : (
    <span className="text-red-700">Faltan {formatearQ(-centavos)}</span>
  );
}

export function Cierre() {
  const qc = useQueryClient();
  const aviso = useAviso();
  const hoy = diaGuatemala();
  const [dia, setDia] = useState(hoy);
  const [texto, setTexto] = useState("");
  const [notas, setNotas] = useState("");

  const { data, isPending, error } = useQuery({
    queryKey: ["cierre", dia],
    queryFn: () => api<{ dia: string; resumen: ResumenCierre; cierre: CierreGuardado | null }>(`/caja/cierre?dia=${dia}`),
    refetchInterval: 30_000,
  });
  const reportes = useQuery({
    queryKey: ["reportes"],
    queryFn: () => api<{ dias: DiaReporte[] }>("/caja/reportes"),
  });

  useEffect(() => {
    setTexto("");
    setNotas("");
  }, [dia]);

  const contado = parsearQ(texto);
  const guardar = useMutation({
    mutationFn: () => api("/caja/cierre", { cuerpo: { dia, efectivoContadoCentavos: contado, notas: notas || undefined } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cierre", dia] });
      qc.invalidateQueries({ queryKey: ["reportes"] });
      aviso({ tipo: "ok", texto: "Cierre guardado" });
      setTexto("");
    },
  });

  if (isPending) return <Cargando />;
  if (error) return <p className="p-8 text-xl text-red-700">{mensajeError(error)}</p>;
  const r = data.resumen;

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-3">
        <button className="btn-secundario" onClick={() => setDia(sumarDias(dia, -1))}>
          ← Día anterior
        </button>
        <h1 className="flex-1 text-center text-2xl font-bold first-letter:uppercase">{diaLargo(dia)}</h1>
        <input type="date" className="campo w-56" value={dia} max={hoy} onChange={(e) => e.target.value && setDia(e.target.value)} />
        <button className="btn-secundario" disabled={dia >= hoy} onClick={() => setDia(sumarDias(dia, 1))}>
          Siguiente →
        </button>
      </div>

      <div className="grid grid-cols-[1fr_24rem] gap-4">
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-4">
            <div className="tarjeta col-span-2 bg-agua-900 text-white">
              <div className="text-white/80">Total cobrado</div>
              <div className="text-5xl font-black">{formatearQ(r.totalCentavos)}</div>
              <div className="text-white/80">{r.cantidadLavados} lavados</div>
            </div>
            <div className="tarjeta">
              <div className="text-slate-500">Pendientes</div>
              <div className="text-4xl font-black">{r.pendientes}</div>
              <div className="text-sm text-slate-500">sin cobrar</div>
            </div>
            <div className="tarjeta">
              <div className="text-slate-500">Anulados</div>
              <div className="text-4xl font-black">{r.anulados}</div>
            </div>
          </div>
          {r.pendientes > 0 && (
            <p className="rounded-2xl bg-amber-50 p-4 text-lg text-amber-900">
              Hay {r.pendientes} lavado(s) de este día que todavía no se han cobrado. No cuentan en el cierre.
            </p>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div className="tarjeta">
              <h2 className="mb-2 text-xl font-bold">Por método de pago</h2>
              {METODOS_PAGO.map((m) => (
                <div key={m} className="flex justify-between border-b border-slate-100 py-2 text-lg">
                  <span>{NOMBRE_METODO[m]}</span>
                  <span className="font-bold">{formatearQ(r.porMetodo[m])}</span>
                </div>
              ))}
            </div>
            <div className="tarjeta">
              <h2 className="mb-2 text-xl font-bold">Por lavador</h2>
              {r.porLavador.length === 0 && <p className="text-slate-500">Sin lavados cobrados.</p>}
              {r.porLavador.map((l) => (
                <div key={l.lavadorId} className="flex justify-between border-b border-slate-100 py-2 text-lg">
                  <span>
                    {l.lavador} <span className="text-slate-500">({l.cantidad})</span>
                  </span>
                  <span className="font-bold">{formatearQ(l.totalCentavos)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="tarjeta">
            <h2 className="mb-2 text-xl font-bold">Últimos 14 días</h2>
            <table className="w-full text-left text-lg">
              <thead className="text-sm text-slate-500 uppercase">
                <tr>
                  <th className="py-1">Día</th>
                  <th>Lavados</th>
                  <th className="text-right">Efectivo</th>
                  <th className="text-right">Tarjeta</th>
                  <th className="text-right">Transf.</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Cierre</th>
                </tr>
              </thead>
              <tbody>
                {reportes.data?.dias
                  .slice()
                  .reverse()
                  .map((d) => (
                    <tr key={d.dia} className="cursor-pointer border-t border-slate-100 active:bg-agua-50" onClick={() => setDia(d.dia)}>
                      <td className="py-2">{d.dia.split("-").reverse().join("/")}</td>
                      <td>{d.cantidad}</td>
                      <td className="text-right">{formatearQ(d.efectivo)}</td>
                      <td className="text-right">{formatearQ(d.tarjeta)}</td>
                      <td className="text-right">{formatearQ(d.transferencia)}</td>
                      <td className="text-right font-bold">{formatearQ(d.totalCentavos)}</td>
                      <td className="text-right text-base">
                        {d.cerrado ? <Diferencia centavos={d.diferenciaCentavos ?? 0} /> : <span className="text-slate-400">Sin cierre</span>}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {reportes.data?.dias.length === 0 && <p className="text-slate-500">Todavía no hay cobros.</p>}
          </div>
        </div>

        <aside className="tarjeta space-y-3 self-start">
          <h2 className="text-xl font-bold">Cuadrar efectivo</h2>
          {data.cierre && (
            <div className="rounded-2xl bg-green-50 p-3 text-green-900">
              <b>Cerrado</b> por {data.cierre.cerradoPorNombre} · {fechaHoraGT(data.cierre.actualizadoEn)}
              <br />
              Contado {formatearQ(data.cierre.efectivoContadoCentavos)} · <Diferencia centavos={data.cierre.diferenciaCentavos} />
              {data.cierre.notas && <div className="text-sm">Notas: {data.cierre.notas}</div>}
            </div>
          )}
          <div className="flex justify-between text-lg">
            <span>Efectivo esperado</span>
            <b>{formatearQ(r.efectivoEsperadoCentavos)}</b>
          </div>
          <div className="flex items-center justify-between rounded-2xl bg-slate-100 p-3">
            <span className="font-semibold text-slate-600">Contado</span>
            <span className="text-3xl font-black">{texto ? `Q ${texto}` : "Q —"}</span>
          </div>
          <div className="text-center text-xl font-bold">
            {contado !== null ? <Diferencia centavos={contado - r.efectivoEsperadoCentavos} /> : <span className="text-slate-400">Cuenta el efectivo de la caja</span>}
          </div>
          <Teclado extra="." onTecla={(t) => setTexto((x) => teclaMonto(x, t))} />
          <input className="campo" placeholder="Notas (opcional)" value={notas} maxLength={300} onChange={(e) => setNotas(e.target.value)} />
          {guardar.error && <p className="rounded-xl bg-red-50 p-3 font-semibold text-red-700">{mensajeError(guardar.error)}</p>}
          <button className="btn-primario h-16 w-full text-xl" disabled={contado === null || guardar.isPending} onClick={() => guardar.mutate()}>
            {data.cierre ? "Rehacer cierre" : "Guardar cierre"}
          </button>
        </aside>
      </div>
    </div>
  );
}
