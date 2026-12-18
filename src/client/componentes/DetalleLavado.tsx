import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatearQ } from "../../shared/dinero";
import { fechaHoraGT } from "../../shared/fechas";
import { puede } from "../../shared/permisos";
import { estadoAnterior, NOMBRE_ESTADO, NOMBRE_METODO, type Lavado } from "../../shared/tipos";
import { api, mensajeError } from "../api";
import { useUsuario } from "../datos";
import { useAviso } from "./Aviso";
import { Modal } from "./Modal";

export const COLOR_ESTADO = {
  en_espera: "bg-espera",
  lavando: "bg-lavando",
  listo: "bg-listo",
  entregado: "bg-entregado",
} as const;

export function DetalleLavado({ lavado, onCerrar }: { lavado: Lavado; onCerrar: () => void }) {
  const usuario = useUsuario();
  const qc = useQueryClient();
  const aviso = useAviso();
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const anterior = estadoAnterior(lavado.estado);
  const puedeRegresar =
    !lavado.anulado && anterior && (lavado.estado !== "entregado" || puede(usuario.rol, "lavado:revertir-cobro"));

  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ["tablero"] });
    qc.invalidateQueries({ queryKey: ["historial"] });
  };

  const regresar = useMutation({
    mutationFn: () => api(`/lavados/${lavado.id}/estado`, { cuerpo: { estado: anterior, desde: lavado.estado } }),
    onSuccess: () => {
      refrescar();
      aviso({ tipo: "ok", texto: `${lavado.placa} regresó a ${NOMBRE_ESTADO[anterior!]}` });
      onCerrar();
    },
  });
  const anular = useMutation({
    mutationFn: () => api(`/lavados/${lavado.id}/anular`, { cuerpo: { motivo } }),
    onSuccess: () => {
      refrescar();
      aviso({ tipo: "ok", texto: `Lavado de ${lavado.placa} anulado` });
      onCerrar();
    },
  });

  const fila = (etiqueta: string, valor: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-b border-slate-100 py-2 text-lg">
      <span className="text-slate-500">{etiqueta}</span>
      <span className="text-right font-semibold">{valor}</span>
    </div>
  );

  return (
    <Modal titulo={`Lavado ${lavado.placa}`} onCerrar={onCerrar}>
      <div className="grid grid-cols-2 gap-6">
        <div className="tarjeta">
          <div className="mb-3 flex items-center gap-3">
            <span className="font-mono text-3xl font-black">{lavado.placa}</span>
            {lavado.anulado ? (
              <span className="rounded-full bg-red-600 px-3 py-1 font-bold text-white">ANULADO</span>
            ) : (
              <span className={`rounded-full px-3 py-1 font-bold text-white ${COLOR_ESTADO[lavado.estado]}`}>
                {NOMBRE_ESTADO[lavado.estado]}
              </span>
            )}
          </div>
          {fila("Vehículo", lavado.tipoVehiculo)}
          {fila("Lavador", lavado.lavador)}
          {fila("Registrado", fechaHoraGT(lavado.creadoEn))}
          {lavado.entregadoEn && fila("Entregado", fechaHoraGT(lavado.entregadoEn))}
          {lavado.metodoPago && fila("Pago", NOMBRE_METODO[lavado.metodoPago])}
          {lavado.metodoPago === "efectivo" &&
            fila("Pagó con / vuelto", `${formatearQ(lavado.pagadoConCentavos ?? 0)} / ${formatearQ(lavado.vueltoCentavos ?? 0)}`)}
          {lavado.notas && fila("Notas", lavado.notas)}
          {lavado.anulado && (
            <div className="mt-3 rounded-2xl bg-red-50 p-3 text-red-800">
              <b>Anulado por {lavado.anuladoPor}</b> el {fechaHoraGT(lavado.anuladoEn!)}
              <br />
              Motivo: {lavado.anuladoMotivo}
            </div>
          )}
        </div>
        <div className="space-y-4">
          <div className="tarjeta">
            {lavado.items.map((i) => (
              <div key={i.id} className="flex justify-between py-1 text-lg">
                <span>
                  {i.nombre} {i.esExtra && <span className="text-sm text-slate-500">(extra)</span>}
                </span>
                <span>{formatearQ(i.precioCentavos)}</span>
              </div>
            ))}
            <div className="mt-2 flex justify-between border-t-2 border-slate-200 pt-2 text-2xl font-black">
              <span>Total</span>
              <span>{formatearQ(lavado.totalCentavos)}</span>
            </div>
          </div>
          {!lavado.anulado && (
            <div className="space-y-3">
              {puedeRegresar && (
                <button className="btn-secundario w-full" disabled={regresar.isPending} onClick={() => regresar.mutate()}>
                  ↩ Regresar a {NOMBRE_ESTADO[anterior!]}
                </button>
              )}
              {puede(usuario.rol, "lavado:anular") &&
                (anulando ? (
                  <div className="space-y-3 rounded-2xl bg-red-50 p-4">
                    <label className="block">
                      <span className="etiqueta text-red-800">Motivo de la anulación</span>
                      <input
                        className="campo"
                        autoFocus
                        value={motivo}
                        maxLength={200}
                        onChange={(e) => setMotivo(e.target.value)}
                        placeholder="Ej.: se registró dos veces"
                      />
                    </label>
                    <div className="flex gap-3">
                      <button className="btn-secundario flex-1" onClick={() => setAnulando(false)}>
                        Cancelar
                      </button>
                      <button
                        className="btn-peligro flex-1"
                        disabled={motivo.trim().length < 3 || anular.isPending}
                        onClick={() => anular.mutate()}
                      >
                        Anular lavado
                      </button>
                    </div>
                  </div>
                ) : (
                  <button className="btn-secundario w-full border-red-300 text-red-700" onClick={() => setAnulando(true)}>
                    Anular lavado…
                  </button>
                ))}
              {(regresar.error || anular.error) && (
                <p className="rounded-xl bg-red-50 p-3 font-semibold text-red-700">
                  {mensajeError(regresar.error ?? anular.error)}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
