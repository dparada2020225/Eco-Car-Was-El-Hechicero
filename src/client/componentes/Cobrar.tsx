import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { post } from "../api";
import type { Lavado } from "../tipos";
import { aCentavos, calcularVuelto, formatoQ, sugerenciasDePago } from "../../shared/dinero";
import { METODOS, NOMBRE_METODO } from "../../shared/estados";
import type { MetodoPago } from "../../shared/cierre";
import { Boton, MensajeError, Modal, Opcion } from "./ui";
import { agregarAMonto, TecladoNumerico } from "./Teclados";
import { IconoEfectivo, IconoTarjeta, IconoTransferencia } from "./Iconos";

const ICONO_METODO: Record<MetodoPago, typeof IconoEfectivo> = {
  efectivo: IconoEfectivo,
  tarjeta: IconoTarjeta,
  transferencia: IconoTransferencia,
};

/** Cobrar al pasar a Entregado: método de pago y, en efectivo, con cuánto pagó y el vuelto. */
export function Cobrar({ lavado, alCerrar, alCobrar }: { lavado: Lavado; alCerrar: () => void; alCobrar?: (mensaje: string) => void }) {
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [texto, setTexto] = useState("");
  const cliente = useQueryClient();
  const recibido = texto === "" ? lavado.totalCentavos : aCentavos(texto);
  const vuelto = recibido === null ? null : calcularVuelto(lavado.totalCentavos, recibido);

  const cobrar = useMutation({
    mutationFn: () =>
      post<{ vueltoCentavos: number | null }>(`/lavados/${lavado.id}/cobrar`, {
        metodoPago: metodo,
        montoRecibidoCentavos: metodo === "efectivo" ? recibido : null,
      }),
    onSuccess: (r) => {
      cliente.invalidateQueries({ queryKey: ["tablero"] });
      cliente.invalidateQueries({ queryKey: ["historial"] });
      alCobrar?.(`${lavado.placa} entregado${r.vueltoCentavos ? ` · Vuelto ${formatoQ(r.vueltoCentavos)}` : ""}`);
      alCerrar();
    },
  });

  const puedeCobrar = metodo !== "efectivo" || (vuelto?.ok ?? false);

  return (
    <Modal titulo={`Cobrar ${lavado.placa}`} alCerrar={alCerrar} ancho="max-w-4xl">
      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <div className="space-y-4">
          <div className="rounded-3xl bg-secundario-800 p-5 text-white">
            <div className="text-lg text-secundario-200">Total a cobrar</div>
            <div className="tabular text-4xl font-black sm:text-5xl">{formatoQ(lavado.totalCentavos)}</div>
            <ul className="mt-2 text-secundario-100">
              {lavado.items.map((i) => (
                <li key={i.id} className="flex justify-between">
                  <span>{i.nombre}</span>
                  <span className="tabular">{formatoQ(i.precioCentavos)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {METODOS.map((m) => {
              const Icono = ICONO_METODO[m];
              return (
                <Opcion
                  key={m}
                  activa={metodo === m}
                  onClick={() => setMetodo(m)}
                  className="min-h-16 gap-1 px-1 text-base sm:min-h-20 sm:text-lg"
                >
                  <Icono />
                  {NOMBRE_METODO[m]}
                </Opcion>
              );
            })}
          </div>
          {metodo === "efectivo" && (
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
          {metodo === "efectivo" ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {sugerenciasDePago(lavado.totalCentavos).map((s) => (
                  <Boton
                    key={s}
                    variante="claro"
                    onClick={() => setTexto((s / 100).toString())}
                    className="tabular px-2 text-base whitespace-nowrap sm:text-lg"
                  >
                    {s === lavado.totalCentavos ? "Exacto" : formatoQ(s)}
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
            {cobrar.isPending ? "Cobrando…" : `Cobrar y entregar · ${NOMBRE_METODO[metodo]}`}
          </Boton>
        </div>
      </div>
    </Modal>
  );
}
