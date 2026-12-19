import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "../api";
import type { Lavado, OpcionesCobro } from "../tipos";
import { aCentavos, calcularVuelto, formatoQ, sugerenciasDePago } from "../../shared/dinero";
import { METODOS, NOMBRE_METODO } from "../../shared/estados";
import type { MetodoPago } from "../../shared/cierre";
import { diaCorto } from "../../shared/fechas";
import { Boton, Etiqueta, MensajeError, Modal, Opcion } from "./ui";
import { agregarAMonto, TecladoNumerico } from "./Teclados";
import { campo } from "./campos";
import { IconoEfectivo, IconoTarjeta, IconoTransferencia } from "./Iconos";

const ICONO_METODO: Record<MetodoPago, typeof IconoEfectivo> = {
  efectivo: IconoEfectivo,
  tarjeta: IconoTarjeta,
  transferencia: IconoTransferencia,
};


/** Cobrar al pasar a Entregado: cortesía (si aplica), método de pago y, en efectivo, el vuelto. */
export function Cobrar({ lavado, alCerrar, alCobrar }: { lavado: Lavado; alCerrar: () => void; alCobrar?: (mensaje: string) => void }) {
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [texto, setTexto] = useState("");
  const [cortesia, setCortesia] = useState(false);
  const [motivo, setMotivo] = useState("");
  const cliente = useQueryClient();
  const opciones = useQuery({
    queryKey: ["opciones-cobro", lavado.id],
    queryFn: () => api<OpcionesCobro>(`/lavados/${lavado.id}/opciones-cobro`),
    staleTime: 0,
  });
  const o = opciones.data;

  const anticipo = lavado.anticipoCentavos;
  const pendiente = lavado.totalCentavos - anticipo;
  const descuento = cortesia ? pendiente : 0;
  const aPagar = pendiente - descuento;
  const ajusteValido = !cortesia || motivo.trim().length >= 3;

  const recibido = texto === "" ? aPagar : aCentavos(texto);
  const vuelto = recibido === null || aPagar < 0 ? null : calcularVuelto(aPagar, recibido);

  const cobrar = useMutation({
    mutationFn: () =>
      post<{ vueltoCentavos: number | null }>(`/lavados/${lavado.id}/cobrar`, {
        metodoPago: aPagar > 0 ? metodo : null,
        montoRecibidoCentavos: aPagar > 0 && metodo === "efectivo" ? recibido : null,
        ...(cortesia && { cortesia: { motivo: motivo.trim() } }),
      }),
    onSuccess: (r) => {
      cliente.invalidateQueries({ queryKey: ["tablero"] });
      cliente.invalidateQueries({ queryKey: ["historial"] });
      cliente.invalidateQueries({ queryKey: ["clientes"] });
      alCobrar?.(`${lavado.placa} entregado${r.vueltoCentavos ? ` · Vuelto ${formatoQ(r.vueltoCentavos)}` : ""}`);
      alCerrar();
    },
  });

  const puedeCobrar = ajusteValido && aPagar >= 0 && (aPagar === 0 || metodo !== "efectivo" || (vuelto?.ok ?? false));
  const elegir = (c: boolean) => {
    setCortesia(c);
    setTexto("");
  };

  return (
    <Modal titulo={`Cobrar ${lavado.placa}`} alCerrar={alCerrar} ancho="max-w-4xl">
      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <div className="space-y-4">
          <div className="rounded-3xl bg-secundario-800 p-5 text-white">
            <div className="text-lg text-secundario-200">{aPagar === lavado.totalCentavos ? "Total a cobrar" : "Falta cobrar"}</div>
            <div className="tabular text-4xl font-black sm:text-5xl">{formatoQ(Math.max(0, aPagar))}</div>
            <ul className="mt-2 text-secundario-100">
              {lavado.items.map((i) => (
                <li key={i.id} className="flex justify-between">
                  <span>{i.nombre}</span>
                  <span className="tabular">{formatoQ(i.precioCentavos)}</span>
                </li>
              ))}
              {anticipo > 0 && (
                <li className="flex justify-between font-bold text-white">
                  <span>Anticipo ({lavado.anticipoDia ? diaCorto(lavado.anticipoDia) : "ya pagado"})</span>
                  <span className="tabular">−{formatoQ(anticipo)}</span>
                </li>
              )}
              {descuento > 0 && (
                <li className="flex justify-between font-bold text-white">
                  <span>
                    Cortesía
                  </span>
                  <span className="tabular">−{formatoQ(descuento)}</span>
                </li>
              )}
            </ul>
          </div>

          {o?.puedeCortesia && pendiente > 0 && (
            <div className="space-y-2">
              <Etiqueta>¿Cortesía?</Etiqueta>
              <div className="flex flex-wrap gap-2">
                <Opcion activa={!cortesia} onClick={() => elegir(false)}>
                  Cobro normal
                </Opcion>
                <Opcion activa={cortesia} onClick={() => elegir(true)}>
                  Cortesía (gratis)
                </Opcion>
              </div>
              {cortesia && (
                <input
                  className={campo}
                  maxLength={200}
                  placeholder="Motivo (ej. se tardó, cliente de confianza)"
                  aria-label="Motivo"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              )}
            </div>
          )}

          {aPagar > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {METODOS.map((m) => {
                const Icono = ICONO_METODO[m];
                return (
                  <Opcion key={m} activa={metodo === m} onClick={() => setMetodo(m)} className="min-h-16 gap-1 px-1 text-base sm:min-h-20 sm:text-lg">
                    <Icono />
                    {NOMBRE_METODO[m]}
                  </Opcion>
                );
              })}
            </div>
          )}
          {aPagar > 0 && metodo === "efectivo" && (
            <div className={`rounded-3xl p-5 ring-2 ${vuelto?.ok ? "bg-primario-50 ring-primario-200" : "bg-red-50 ring-red-200"}`}>
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-bold text-stone-700">Pagó con</span>
                <span className="tabular text-3xl font-black">{recibido === null ? "—" : formatoQ(recibido)}</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg font-bold text-stone-700">{vuelto?.ok ? "Vuelto" : "Falta"}</span>
                <span className={`tabular text-4xl font-black sm:text-5xl ${vuelto?.ok ? "text-primario-700" : "text-red-600"}`}>
                  {vuelto === null ? "—" : formatoQ(vuelto.ok ? vuelto.vueltoCentavos : vuelto.faltanCentavos)}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {aPagar <= 0 ? (
            <p className="rounded-3xl bg-primario-50 p-6 text-xl text-primario-900 ring-2 ring-primario-200">
              No hay nada que cobrar: solo entrega el carro.
            </p>
          ) : metodo === "efectivo" ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {sugerenciasDePago(aPagar).map((s) => (
                  <Boton key={s} variante="claro" onClick={() => setTexto((s / 100).toString())} className="tabular px-2 text-base whitespace-nowrap sm:text-lg">
                    {s === aPagar ? "Exacto" : formatoQ(s)}
                  </Boton>
                ))}
              </div>
              <TecladoNumerico
                conPunto
                compacto
                alTocar={(t) => setTexto((a) => agregarAMonto(a, t))}
                alBorrar={() => setTexto((a) => a.slice(0, -1))}
              />
            </>
          ) : (
            <p className="rounded-3xl bg-white p-6 text-xl text-stone-600 ring-2 ring-stone-200">
              {metodo === "tarjeta"
                ? "Pasa la tarjeta en el POS y confirma que salió aprobada antes de entregar."
                : "Revisa que la transferencia ya aparezca en la cuenta antes de entregar."}
            </p>
          )}
          <MensajeError error={cobrar.error} />
          <Boton
            grande
            className="w-full max-md:sticky max-md:bottom-0 max-md:shadow-lg"
            disabled={!puedeCobrar || cobrar.isPending}
            onClick={() => cobrar.mutate()}
          >
            {cobrar.isPending ? "Cobrando…" : aPagar <= 0 ? "Entregar" : `Cobrar y entregar · ${NOMBRE_METODO[metodo]}`}
          </Boton>
        </div>
      </div>
    </Modal>
  );
}
