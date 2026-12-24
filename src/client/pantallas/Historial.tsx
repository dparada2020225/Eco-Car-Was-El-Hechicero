import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import type { Lavado } from "../tipos";
import { formatoQ } from "../../shared/dinero";
import { diaCorto, diaGuatemala, diaLargo, horaGuatemala } from "../../shared/fechas";
import { NOMBRE_ESTADO, NOMBRE_METODO } from "../../shared/estados";
import { normalizarPlaca } from "../../shared/placa";
import { Boton, Cargando, MensajeError, Opcion } from "../componentes/ui";
import { IconoBuscar, IconoPersona } from "../componentes/Iconos";
import { cuenta } from "../../shared/texto";
import { DetalleLavado } from "../componentes/DetalleLavado";
import { Cobrar } from "../componentes/Cobrar";

type FiltroAnulados = "incluir" | "excluir" | "solo";

/** Historial: buscar por placa o por fecha, ver detalle y anulados. */
export function Historial() {
  const [placa, setPlaca] = useState("");
  const [dia, setDia] = useState(diaGuatemala());
  const [anulados, setAnulados] = useState<FiltroAnulados>("incluir");
  const [busqueda, setBusqueda] = useState({ placa: "", dia: diaGuatemala(), anulados: "incluir" as FiltroAnulados });
  const [detalle, setDetalle] = useState<Lavado | null>(null);
  const [cobrando, setCobrando] = useState<Lavado | null>(null);

  const parametros = new URLSearchParams();
  if (busqueda.placa) parametros.set("placa", busqueda.placa);
  if (busqueda.dia) parametros.set("dia", busqueda.dia);
  parametros.set("anulados", busqueda.anulados);

  const historial = useQuery({
    queryKey: ["historial", busqueda],
    queryFn: () => api<{ lavados: Lavado[] }>(`/lavados/historial?${parametros}`),
  });

  function buscar(cambios: Partial<typeof busqueda> = {}) {
    setBusqueda({ placa: normalizarPlaca(placa), dia, anulados, ...cambios });
  }

  const lista = historial.data?.lavados ?? [];
  const totalValido = lista.filter((l) => !l.anulado).reduce((s, l) => s + l.totalCentavos, 0);

  return (
    <div className="space-y-4 p-3 sm:p-4">
      <h1 className="text-2xl font-black sm:text-3xl">Historial</h1>
      <form
        className="flex flex-wrap items-end gap-3 rounded-3xl bg-superficie p-3 shadow-sm ring-2 ring-stone-200 sm:p-4"
        onSubmit={(e) => {
          e.preventDefault();
          buscar();
        }}
      >
        <label className="block w-full sm:w-auto">
          <span className="mb-1 block font-bold text-stone-600">Placa</span>
          <input
            value={placa}
            onChange={(e) => setPlaca(e.target.value.toUpperCase())}
            placeholder="P123ABC"
            autoCapitalize="characters"
            className="min-h-14 w-full rounded-2xl border-2 sm:w-56 border-stone-300 px-4 font-mono text-2xl font-bold focus:border-primario-500 focus:outline-none"
          />
        </label>
        <label className="block flex-1 sm:flex-none">
          <span className="mb-1 block font-bold text-stone-600">Fecha</span>
          <input
            type="date"
            value={dia}
            max={diaGuatemala()}
            onChange={(e) => setDia(e.target.value)}
            className="min-h-14 w-full rounded-2xl border-2 border-stone-300 px-4 text-xl focus:border-primario-500 focus:outline-none"
          />
        </label>
        <Boton variante="claro" onClick={() => setDia("")} disabled={!dia}>
          Cualquier fecha
        </Boton>
        <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto">
          {(["incluir", "excluir", "solo"] as const).map((a) => (
            <Opcion key={a} activa={anulados === a} onClick={() => { setAnulados(a); buscar({ anulados: a }); }} className="min-h-14 px-2 text-sm sm:px-4 sm:text-base">
              {a === "incluir" ? "Todos" : a === "excluir" ? "Sin anulados" : "Solo anulados"}
            </Opcion>
          ))}
        </div>
        <Boton type="submit" grande className="w-full sm:ml-auto sm:w-auto">
          <IconoBuscar />
          Buscar
        </Boton>
      </form>

      <div className="text-base text-stone-600 sm:text-lg">
        {busqueda.dia ? diaLargo(busqueda.dia) : "Todas las fechas"}
        {busqueda.placa && <> · placa con “{busqueda.placa}”</>} · {cuenta(lista.length, "lavado", "lavados")}
        {lista.length > 0 && <> · <b className="tabular">{formatoQ(totalValido)}</b> sin contar anulados</>}
        {lista.length === 200 && " (se muestran los 200 más recientes)"}
      </div>

      {historial.isLoading && <Cargando />}
      <MensajeError error={historial.error} />

      {/* Teléfono: tarjetas */}
      <div className="space-y-2 md:hidden">
        {lista.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => setDetalle(l)}
            className={`presionable block w-full rounded-2xl bg-superficie p-3 text-left shadow-sm ring-2 ring-stone-200 ${l.anulado ? "bg-red-50 text-stone-500" : ""}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`font-mono text-xl font-black ${l.anulado ? "line-through" : ""}`}>{l.placa}</span>
              <span className="tabular text-lg font-black whitespace-nowrap">{formatoQ(l.totalCentavos)}</span>
            </div>
            <div className="text-sm text-stone-600">
              {l.tipoVehiculoNombre} · {l.items.map((i) => i.nombre).join(" + ")}
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-sm text-stone-600">
              <span className="flex items-center gap-1">
                {!busqueda.dia && `${l.dia} · `}
                {busqueda.dia ? "" : `${diaCorto(l.dia)}, `}{horaGuatemala(l.creadoEn)} ·
                <IconoPersona tam={15} />
                {l.lavadorNombre ?? "—"}
              </span>
              {l.anulado ? (
                <span className="rounded-full bg-red-100 px-2 font-bold text-red-700">Anulado</span>
              ) : (
                <span className="font-bold">
                  {NOMBRE_ESTADO[l.estado]}
                  {l.metodoPago && ` · ${NOMBRE_METODO[l.metodoPago]}`}
                </span>
              )}
            </div>
          </button>
        ))}
        {!historial.isLoading && lista.length === 0 && (
          <p className="rounded-2xl bg-superficie p-8 text-center text-stone-600 ring-2 ring-stone-200">
            {busqueda.dia ? "No hay lavados con esa búsqueda. Prueba con otra fecha o con Cualquier fecha." : "No hay lavados con esa búsqueda."}
          </p>
        )}
      </div>

      {/* Tablet y PC: tabla */}
      <div className="hidden overflow-x-auto rounded-3xl bg-superficie shadow-sm ring-2 ring-stone-200 md:block">
        <table className="w-full text-left text-lg">
          <thead className="bg-stone-100 text-base text-stone-600">
            <tr>
              <th className="px-4 py-3">{busqueda.dia ? "Hora" : "Día y hora"}</th>
              <th className="px-4 py-3">Placa</th>
              <th className="px-4 py-3">Vehículo y servicio</th>
              <th className="px-4 py-3">Lavador</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((l) => (
              <tr
                key={l.id}
                onClick={() => setDetalle(l)}
                className={`cursor-pointer border-t border-stone-100 hover:bg-primario-50 ${l.anulado ? "bg-red-50/60 text-stone-500" : ""}`}
              >
                <td className="px-4 py-3 whitespace-nowrap">
                  {!busqueda.dia && <span className="block text-sm">{l.dia}</span>}
                  {busqueda.dia ? "" : `${diaCorto(l.dia)}, `}{horaGuatemala(l.creadoEn)}
                </td>
                <td className={`px-4 py-3 font-mono font-black ${l.anulado ? "line-through" : ""}`}>{l.placa}</td>
                <td className="px-4 py-3">
                  {l.tipoVehiculoNombre} · {l.items.map((i) => i.nombre).join(" + ")}
                </td>
                <td className="px-4 py-3">{l.lavadorNombre ?? "—"}</td>
                <td className="px-4 py-3">
                  {l.anulado ? (
                    <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-bold text-red-700">Anulado</span>
                  ) : (
                    <>
                      {NOMBRE_ESTADO[l.estado]}
                      {l.metodoPago && <span className="block text-sm text-stone-600">{NOMBRE_METODO[l.metodoPago]}</span>}
                    </>
                  )}
                </td>
                <td className="tabular px-4 py-3 text-right font-bold">{formatoQ(l.totalCentavos)}</td>
              </tr>
            ))}
            {!historial.isLoading && lista.length === 0 && (
              <tr>
                <td colSpan={6} className="p-10 text-center text-stone-600">
                  {busqueda.dia ? "No hay lavados con esa búsqueda. Prueba con otra fecha o con Cualquier fecha." : "No hay lavados con esa búsqueda."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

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
      {cobrando && <Cobrar lavado={cobrando} alCerrar={() => setCobrando(null)} />}
    </div>
  );
}
