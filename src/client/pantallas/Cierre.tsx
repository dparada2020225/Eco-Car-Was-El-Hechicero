import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "../api";
import type { Reporte, VistaCierre } from "../tipos";
import { aCentavos, formatoQ } from "../../shared/dinero";
import { diaCorto, diaGuatemala, diaLargo, fechaHoraGuatemala, sumarDias } from "../../shared/fechas";
import { NOMBRE_ESTADO, NOMBRE_METODO, METODOS } from "../../shared/estados";
import { Boton, Cargando, Etiqueta, MensajeError, Opcion } from "../componentes/ui";
import { agregarAMonto, TecladoNumerico } from "../componentes/Teclados";
import { IconoAnterior, IconoAviso, IconoCheck, IconoSiguiente } from "../componentes/Iconos";
import { cuenta } from "../../shared/texto";

function Diferencia({ centavos }: { centavos: number }) {
  if (centavos === 0)
    return (
      <span className="inline-flex items-center gap-1 text-listo-700">
        Cuadra exacto <IconoCheck />
      </span>
    );
  return centavos < 0 ? (
    <span className="text-red-600">Faltan {formatoQ(-centavos)}</span>
  ) : (
    <span className="text-amber-700">Sobran {formatoQ(centavos)}</span>
  );
}

/** Cierre del día y resumen de los últimos días (solo dueño). */
export function CierreDelDia() {
  const hoy = diaGuatemala();
  const [dia, setDia] = useState(hoy);
  const [vista, setVista] = useState<"cierre" | "reporte">("cierre");
  const [texto, setTexto] = useState("");
  const [notas, setNotas] = useState("");
  const cliente = useQueryClient();

  const datos = useQuery({ queryKey: ["cierre", dia], queryFn: () => api<VistaCierre>(`/cierre/${dia}`) });
  const reporte = useQuery({
    queryKey: ["reporte"],
    queryFn: () => api<Reporte>("/reportes?dias=14"),
    enabled: vista === "reporte",
  });

  useEffect(() => {
    const c = datos.data?.cierre;
    setTexto(c ? (c.efectivoContadoCentavos / 100).toString() : "");
    setNotas(c?.notas ?? "");
  }, [datos.data?.cierre, dia]);

  const contado = texto === "" ? null : aCentavos(texto);
  const guardar = useMutation({
    mutationFn: () => post("/cierre", { dia, efectivoContadoCentavos: contado, notas }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["cierre", dia] });
      cliente.invalidateQueries({ queryKey: ["reporte"] });
    },
  });

  const r = datos.data?.resumen;
  const diferencia = r && contado !== null ? contado - r.efectivoEsperadoCentavos : null;

  return (
    <div className="space-y-4 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-4 w-full text-2xl font-black sm:w-auto sm:text-3xl">Cierre del día</h1>
        <Opcion activa={vista === "cierre"} onClick={() => setVista("cierre")}>Cierre</Opcion>
        <Opcion activa={vista === "reporte"} onClick={() => setVista("reporte")}>Últimos 14 días</Opcion>
      </div>

      {vista === "reporte" ? (
        <ReporteDias reporte={reporte.data} cargando={reporte.isLoading} error={reporte.error} alElegir={(d) => { setDia(d); setVista("cierre"); }} />
      ) : (
        <>
          <div className="flex items-center gap-2 sm:gap-3">
            <Boton variante="claro" onClick={() => setDia(sumarDias(dia, -1))} aria-label="Día anterior">
              <IconoAnterior />
              <span className="hidden sm:inline">Anterior</span>
            </Boton>
            <div className="flex-1 text-center text-lg font-extrabold sm:text-2xl md:flex-none md:min-w-80">
              {dia === hoy ? `Hoy · ${diaLargo(dia).toLowerCase()}` : diaLargo(dia)}
            </div>
            <Boton variante="claro" onClick={() => setDia(sumarDias(dia, 1))} disabled={dia >= hoy} aria-label="Día siguiente">
              <span className="hidden sm:inline">Siguiente</span>
              <IconoSiguiente />
            </Boton>
          </div>

          {datos.isLoading && <Cargando />}
          <MensajeError error={datos.error} />

          {r && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <div className="space-y-4">
                {datos.data!.pendientes.length > 0 && (
                  <div className="flex gap-3 rounded-2xl bg-amber-50 p-4 text-base text-amber-900 ring-2 ring-amber-200 sm:text-lg">
                    <IconoAviso tam={22} className="mt-0.5 shrink-0 text-amber-700" />
                    <p>
                      {datos.data!.pendientes.length === 1
                        ? "Hay 1 vehículo de este día sin cobrar: "
                        : `Hay ${datos.data!.pendientes.length} vehículos de este día sin cobrar: `}
                      {datos.data!.pendientes.map((p) => `${p.placa} (${NOMBRE_ESTADO[p.estado]})`).join(", ")}. No entran en el cierre
                      hasta que se cobren.
                    </p>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <div className="rounded-3xl bg-secundario-800 p-4 text-white">
                    <div className="text-secundario-200">{r.anticiposCentavos || r.paquetesCentavos ? "Total que entró" : "Total cobrado"}</div>
                    <div className="tabular text-2xl font-black whitespace-nowrap sm:text-3xl">{formatoQ(r.totalCentavos)}</div>
                    <div className="text-secundario-200">
                      {cuenta(r.numLavados, "lavado", "lavados")}
                      {r.numAnulados > 0 && ` · ${cuenta(r.numAnulados, "anulado", "anulados")}`}
                    </div>
                  </div>
                  {METODOS.map((m) => (
                    <div key={m} className="rounded-3xl bg-white p-4 ring-2 ring-stone-200">
                      <div className="text-stone-600">{NOMBRE_METODO[m]}</div>
                      <div className="tabular text-2xl font-black whitespace-nowrap sm:text-3xl">{formatoQ(r.porMetodo[m])}</div>
                    </div>
                  ))}
                </div>

                {(r.anticiposCentavos > 0 || r.paquetesCentavos > 0 || r.descuentosCentavos > 0 || r.gastosCentavos > 0) && (
                  <div className="rounded-3xl bg-white p-4 ring-2 ring-stone-200">
                    <Etiqueta>Además de los lavados</Etiqueta>
                    <table className="w-full text-lg">
                      <tbody>
                        {r.anticiposCentavos > 0 && (
                          <tr className="border-t border-stone-100">
                            <td className="py-2">Anticipos recibidos (trabajos que se entregan otro día)</td>
                            <td className="tabular py-2 text-right font-extrabold text-primario-700">+{formatoQ(r.anticiposCentavos)}</td>
                          </tr>
                        )}
                        {r.paquetesCentavos > 0 && (
                          <tr className="border-t border-stone-100">
                            <td className="py-2">Paquetes vendidos</td>
                            <td className="tabular py-2 text-right font-extrabold text-primario-700">+{formatoQ(r.paquetesCentavos)}</td>
                          </tr>
                        )}
                        {r.descuentosCentavos > 0 && (
                          <tr className="border-t border-stone-100">
                            <td className="py-2">Descuentos, cortesías, promos y paquetes usados (no entró dinero)</td>
                            <td className="tabular py-2 text-right font-extrabold text-stone-600">{formatoQ(r.descuentosCentavos)}</td>
                          </tr>
                        )}
                        {r.gastosCentavos > 0 && (
                          <tr className="border-t border-stone-100">
                            <td className="py-2">
                              Gastos del día
                              {r.gastosPorMetodo.efectivo > 0 && (
                                <span className="block text-base text-stone-600">{formatoQ(r.gastosPorMetodo.efectivo)} salieron de la caja</span>
                              )}
                            </td>
                            <td className="tabular py-2 text-right font-extrabold text-red-600">−{formatoQ(r.gastosCentavos)}</td>
                          </tr>
                        )}
                        {r.gastosCentavos > 0 && (
                          <tr className="border-t-2 border-stone-200">
                            <td className="py-2 font-bold">Ganancia del día</td>
                            <td className={`tabular py-2 text-right font-black ${r.gananciaCentavos >= 0 ? "text-primario-800" : "text-red-700"}`}>
                              {formatoQ(r.gananciaCentavos)}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="rounded-3xl bg-white p-4 ring-2 ring-stone-200">
                  <Etiqueta>Por lavador</Etiqueta>
                  <table className="w-full text-lg">
                    <tbody>
                      {r.porLavador.map((l) => (
                        <tr key={String(l.lavadorId)} className="border-t border-stone-100">
                          <td className="py-2 font-bold">{l.nombre}</td>
                          <td className="py-2 text-stone-600">{cuenta(l.numLavados, "lavado", "lavados")}</td>
                          <td className="tabular py-2 text-right font-extrabold">{formatoQ(l.totalCentavos)}</td>
                        </tr>
                      ))}
                      {r.porLavador.length === 0 && (
                        <tr>
                          <td className="py-4 text-stone-600">Todavía no hay lavados cobrados este día.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {datos.data!.cierre && (
                  <p className="rounded-2xl bg-primario-50 p-4 text-base text-primario-900 ring-2 ring-primario-200 sm:text-lg">
                    <IconoCheck className="mr-1 inline-block -translate-y-px" />
                    Cerrado por {datos.data!.cierre.cerradoPorNombre ?? "—"} el {fechaHoraGuatemala(datos.data!.cierre.creadoEn)}. Contó{" "}
                    {formatoQ(datos.data!.cierre.efectivoContadoCentavos)} · <Diferencia centavos={datos.data!.cierre.diferenciaCentavos} />.
                    Si cobraron algo después, puedes rehacer el cierre.
                  </p>
                )}
              </div>

              <div className="space-y-3 rounded-3xl bg-white p-4 ring-2 ring-stone-200">
                <div className="flex justify-between text-lg">
                  <span className="text-stone-600">Efectivo esperado</span>
                  <span className="tabular font-extrabold">{formatoQ(r.efectivoEsperadoCentavos)}</span>
                </div>
                {r.gastosPorMetodo.efectivo > 0 && (
                  <p className="-mt-2 text-base text-stone-600">
                    Entraron {formatoQ(r.porMetodo.efectivo)} en efectivo y salieron {formatoQ(r.gastosPorMetodo.efectivo)} en gastos.
                  </p>
                )}
                <div className="rounded-2xl bg-stone-50 p-3 ring-2 ring-stone-200">
                  <div className="text-stone-600">Efectivo contado en caja</div>
                  <div className="tabular text-4xl font-black">{contado === null ? "Q —" : formatoQ(contado)}</div>
                  <div className="text-2xl font-extrabold">{diferencia !== null && <Diferencia centavos={diferencia} />}</div>
                </div>
                <TecladoNumerico
                  conPunto
                  compacto
                  alTocar={(t) => setTexto((a) => agregarAMonto(a, t))}
                  alBorrar={() => setTexto((a) => a.slice(0, -1))}
                />
                <input
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  placeholder="Notas (opcional)"
                  className="min-h-12 w-full rounded-2xl border-2 border-stone-300 px-4 text-lg focus:border-primario-500 focus:outline-none"
                />
                <MensajeError error={guardar.error} />
                {guardar.isSuccess && !guardar.isPending && <p className="font-bold text-primario-700">Cierre guardado.</p>}
                <Boton grande className="w-full" disabled={contado === null || guardar.isPending} onClick={() => guardar.mutate()}>
                  {guardar.isPending ? "Guardando…" : datos.data!.cierre ? "Rehacer cierre" : "Guardar cierre"}
                </Boton>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ReporteDias({
  reporte,
  cargando,
  error,
  alElegir,
}: {
  reporte?: Reporte;
  cargando: boolean;
  error: unknown;
  alElegir: (dia: string) => void;
}) {
  if (cargando) return <Cargando />;
  if (error) return <MensajeError error={error} />;
  if (!reporte) return null;
  const total = reporte.porDia.reduce((s, d) => s + d.totalCentavos, 0);
  const num = reporte.porDia.reduce((s, d) => s + d.numLavados, 0);
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
      <div className="overflow-x-auto rounded-3xl bg-white ring-2 ring-stone-200">
        <table className="w-full text-lg whitespace-nowrap">
          <thead className="bg-stone-100 text-left text-base text-stone-600">
            <tr>
              <th className="px-4 py-3">Día</th>
              <th className="px-4 py-3 text-right">Lavados</th>
              <th className="px-3 py-3 text-right">Efectivo</th>
              <th className="px-3 py-3 text-right">Tarjeta</th>
              <th className="px-3 py-3 text-right">Transf.</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3">Cierre</th>
            </tr>
          </thead>
          <tbody>
            {reporte.porDia.map((d) => (
              <tr key={d.dia} onClick={() => alElegir(d.dia)} className="cursor-pointer border-t border-stone-100 hover:bg-primario-50">
                <td className="px-4 py-3 whitespace-nowrap">{diaCorto(d.dia)}</td>
                <td className="tabular px-4 py-3 text-right">{d.numLavados}</td>
                <td className="tabular px-3 py-3 text-right text-base text-stone-600">{formatoQ(d.efectivoCentavos)}</td>
                <td className="tabular px-3 py-3 text-right text-base text-stone-600">{formatoQ(d.tarjetaCentavos)}</td>
                <td className="tabular px-3 py-3 text-right text-base text-stone-600">{formatoQ(d.transferenciaCentavos)}</td>
                <td className="tabular px-4 py-3 text-right font-bold">{formatoQ(d.totalCentavos)}</td>
                <td className="px-4 py-3 text-base">
                  {d.cerrado ? <Diferencia centavos={d.diferenciaCentavos ?? 0} /> : <span className="text-stone-600">Sin cerrar</span>}
                </td>
              </tr>
            ))}
            {reporte.porDia.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-stone-600">Sin lavados cobrados en estos días.</td>
              </tr>
            )}
          </tbody>
          <tfoot className="bg-secundario-50 font-extrabold">
            <tr>
              <td className="px-4 py-3">Total 14 días</td>
              <td className="tabular px-4 py-3 text-right">{num}</td>
              <td className="tabular px-3 py-3 text-right">{formatoQ(reporte.porDia.reduce((s, d) => s + d.efectivoCentavos, 0))}</td>
              <td className="tabular px-3 py-3 text-right">{formatoQ(reporte.porDia.reduce((s, d) => s + d.tarjetaCentavos, 0))}</td>
              <td className="tabular px-3 py-3 text-right">{formatoQ(reporte.porDia.reduce((s, d) => s + d.transferenciaCentavos, 0))}</td>
              <td className="tabular px-4 py-3 text-right">{formatoQ(total)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="rounded-3xl bg-white p-4 ring-2 ring-stone-200">
        <Etiqueta>Por servicio</Etiqueta>
        <table className="w-full text-lg">
          <tbody>
            {reporte.porServicio.map((s) => (
              <tr key={s.nombre} className="border-t border-stone-100">
                <td className="py-2 font-bold">{s.nombre}</td>
                <td className="tabular py-2 text-right text-stone-600">{s.cantidad}</td>
                <td className="tabular py-2 text-right font-extrabold">{formatoQ(s.totalCentavos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
