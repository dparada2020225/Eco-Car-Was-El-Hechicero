import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { calcularVuelto, formatearQ, parsearQ } from "../../shared/dinero";
import { METODOS_PAGO, NOMBRE_METODO, type Lavado, type MetodoPago } from "../../shared/tipos";
import { api, mensajeError } from "../api";
import { useAviso } from "./Aviso";
import { Modal } from "./Modal";
import { Teclado, teclaMonto } from "./Teclado";

const ICONO: Record<MetodoPago, string> = { efectivo: "💵", tarjeta: "💳", transferencia: "📲" };
const BILLETES = [5000, 10000, 20000];

/** Cobrar al pasar a "Entregado". */
export function Cobro({ lavado, onCerrar }: { lavado: Lavado; onCerrar: () => void }) {
  const qc = useQueryClient();
  const aviso = useAviso();
  const [metodo, setMetodo] = useState<MetodoPago | null>(null);
  const [texto, setTexto] = useState("");
  const pagadoCon = parsearQ(texto);
  const vuelto = metodo === "efectivo" && pagadoCon !== null ? calcularVuelto(lavado.totalCentavos, pagadoCon) : null;
  const listo = metodo !== null && (metodo !== "efectivo" || vuelto?.ok === true);

  const cobrar = useMutation({
    mutationFn: () =>
      api("/lavados/" + lavado.id + "/estado", {
        cuerpo: {
          estado: "entregado",
          desde: lavado.estado,
          pago: { metodo, pagadoConCentavos: metodo === "efectivo" ? pagadoCon : undefined },
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tablero"] });
      aviso({
        tipo: "ok",
        texto:
          metodo === "efectivo" && vuelto?.ok
            ? `${lavado.placa} entregado. Vuelto: ${formatearQ(vuelto.vueltoCentavos)}`
            : `${lavado.placa} entregado y cobrado`,
      });
      onCerrar();
    },
  });

  return (
    <Modal titulo={`Cobrar ${lavado.placa}`} onCerrar={onCerrar} ancho="max-w-4xl">
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-5">
          <div className="rounded-3xl bg-agua-900 p-5 text-white">
            <div className="text-lg text-white/80">Total a cobrar</div>
            <div className="text-5xl font-black">{formatearQ(lavado.totalCentavos)}</div>
            <div className="mt-2 text-white/80">{lavado.items.map((i) => i.nombre).join(" + ")}</div>
          </div>
          <div>
            <span className="etiqueta">Método de pago</span>
            <div className="grid grid-cols-3 gap-3">
              {METODOS_PAGO.map((m) => (
                <button key={m} className="opcion min-h-24" aria-pressed={metodo === m} onClick={() => setMetodo(m)}>
                  <span className="text-3xl">{ICONO[m]}</span>
                  {NOMBRE_METODO[m]}
                </button>
              ))}
            </div>
          </div>
          {metodo === "efectivo" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-2xl bg-white p-4">
                <span className="text-lg font-semibold text-slate-600">Pagó con</span>
                <span className="text-4xl font-black">{texto ? `Q ${texto}` : "Q —"}</span>
              </div>
              <div
                className={`rounded-2xl p-4 text-center text-2xl font-black ${
                  !vuelto ? "bg-slate-200 text-slate-500" : vuelto.ok ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700"
                }`}
              >
                {!vuelto
                  ? "Escribe con cuánto pagó"
                  : vuelto.ok
                    ? `Vuelto: ${formatearQ(vuelto.vueltoCentavos)}`
                    : `Faltan ${formatearQ(vuelto.faltanCentavos)}`}
              </div>
            </div>
          )}
        </div>
        <div className="space-y-3">
          {metodo === "efectivo" ? (
            <>
              <div className="grid grid-cols-4 gap-2">
                <button className="btn-secundario px-2" onClick={() => setTexto((lavado.totalCentavos / 100).toString())}>
                  Exacto
                </button>
                {BILLETES.map((b) => (
                  <button key={b} className="btn-secundario px-2" onClick={() => setTexto(String(b / 100))}>
                    Q{b / 100}
                  </button>
                ))}
              </div>
              <Teclado extra="." onTecla={(t) => setTexto((x) => teclaMonto(x, t))} />
            </>
          ) : (
            <div className="flex h-full min-h-60 items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 p-6 text-center text-xl text-slate-500">
              {metodo ? `Confirma que el pago con ${NOMBRE_METODO[metodo].toLowerCase()} se recibió.` : "Escoge cómo pagó el cliente."}
            </div>
          )}
          {cobrar.error && <p className="rounded-xl bg-red-50 p-3 font-semibold text-red-700">{mensajeError(cobrar.error)}</p>}
          <button className="btn-exito h-20 w-full text-2xl" disabled={!listo || cobrar.isPending} onClick={() => cobrar.mutate()}>
            {cobrar.isPending ? "Guardando…" : "Cobrar y entregar"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
