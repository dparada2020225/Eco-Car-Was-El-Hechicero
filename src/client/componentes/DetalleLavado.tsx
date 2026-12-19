import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { post } from "../api";
import { useModulo, usePuede } from "../sesion";
import type { Lavado } from "../tipos";
import { aCentavos, calcularVuelto, formatoQ } from "../../shared/dinero";
import { diaGuatemala, diaLargo, fechaHoraGuatemala, horaGuatemala } from "../../shared/fechas";
import { estadoAnterior, METODOS, NOMBRE_ESTADO, NOMBRE_METODO } from "../../shared/estados";
import type { MetodoPago } from "../../shared/cierre";
import { Boton, Etiqueta, MensajeError, Modal, Opcion } from "./ui";
import { campo } from "./campos";
import { AvisarWhatsapp } from "./Whatsapp";
import { IconoAnterior, IconoCalendario, IconoEfectivo } from "./Iconos";
import { SelectorEntrega } from "./SelectorEntrega";

export function DetalleLavado({
  lavado,
  alCerrar,
  alCobrar,
}: {
  lavado: Lavado;
  alCerrar: () => void;
  alCobrar?: () => void;
}) {
  const cliente = useQueryClient();
  const puedeAnular = usePuede("anular_lavado");
  const puedeRevertir = usePuede("revertir_cobro");
  const puedeCambiarEntrega = usePuede("registrar_lavado");
  const conCobros = useModulo("cobros");
  const conWhatsapp = useModulo("whatsapp");
  const conAnticipos = useModulo("cobros_avanzados");
  const puedeAnticipo = usePuede("registrar_anticipo");
  const puedeEntregar = usePuede("cambiar_estado");
  const [anticipando, setAnticipando] = useState(false);
  const hoy = diaGuatemala();
  const [cambiandoEntrega, setCambiandoEntrega] = useState(false);
  const pendiente = !lavado.anulado && lavado.estado !== "entregado";
  // Si el trabajo es de otro día, la hora sola no basta
  const cuando = (f: string) => (lavado.dia === hoy ? horaGuatemala(f) : fechaHoraGuatemala(f));
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const anterior = estadoAnterior(lavado.estado);

  const refrescar = () => {
    cliente.invalidateQueries({ queryKey: ["tablero"] });
    cliente.invalidateQueries({ queryKey: ["historial"] });
  };
  const regresar = useMutation({
    mutationFn: () => post(`/lavados/${lavado.id}/estado`, { de: lavado.estado, a: anterior }),
    onSuccess: () => {
      refrescar();
      alCerrar();
    },
  });
  const revertir = useMutation({
    mutationFn: () => post(`/lavados/${lavado.id}/revertir-cobro`),
    onSuccess: () => {
      refrescar();
      cliente.invalidateQueries({ queryKey: ["cierre"] });
      alCerrar();
    },
  });
  const cambiarEntrega = useMutation({
    mutationFn: (dia: string | null) => post(`/lavados/${lavado.id}/entrega`, { entregaPrometida: dia }),
    onSuccess: () => {
      refrescar();
      alCerrar();
    },
  });
  const entregar = useMutation({
    mutationFn: () => post(`/lavados/${lavado.id}/entregar`),
    onSuccess: () => {
      refrescar();
      alCerrar();
    },
  });
  const quitarAnticipo = useMutation({
    mutationFn: () => post(`/lavados/${lavado.id}/anticipo/quitar`),
    onSuccess: () => {
      refrescar();
      cliente.invalidateQueries({ queryKey: ["cierre"] });
      alCerrar();
    },
  });
  const anular = useMutation({
    mutationFn: () => post(`/lavados/${lavado.id}/anular`, { motivo }),
    onSuccess: () => {
      refrescar();
      alCerrar();
    },
  });

  const fila = (titulo: string, valor: ReactNode, clave?: number) => (
    <div key={clave ?? titulo} className="flex justify-between gap-4 border-b border-stone-200 py-2 text-lg">
      <span className="text-stone-600">{titulo}</span>
      <span className="text-right font-bold">{valor}</span>
    </div>
  );

  return (
    <Modal titulo={`Lavado ${lavado.placa}`} alCerrar={alCerrar}>
      {lavado.anulado && (
        <div className="mb-4 rounded-2xl bg-red-50 p-4 text-lg text-red-800 ring-2 ring-red-200">
          <b>ANULADO</b> por {lavado.anuladoPorNombre ?? "—"}
          {lavado.anuladoEn && ` el ${fechaHoraGuatemala(lavado.anuladoEn)}`}. Motivo: {lavado.anuladoMotivo}
        </div>
      )}
      <div className="grid gap-x-8 md:grid-cols-2">
        <div>
          {fila("Estado", NOMBRE_ESTADO[lavado.estado])}
          {lavado.clienteNombre && fila("Cliente", `${lavado.clienteNombre}${lavado.clienteTelefono ? ` · ${lavado.clienteTelefono}` : ""}`)}
          {fila("Vehículo", lavado.tipoVehiculoNombre)}
          {fila("Lavador", lavado.lavadorNombre ?? "—")}
          {fila("Registró", `${lavado.registradoPorNombre ?? "—"} · ${cuando(lavado.creadoEn)}`)}
          {fila("Entrega", lavado.entregaPrometida ? diaLargo(lavado.entregaPrometida) : "El mismo día")}
          {lavado.lavandoEn && fila("Empezó a lavarse", cuando(lavado.lavandoEn))}
          {lavado.listoEn && fila("Quedó listo", cuando(lavado.listoEn))}
          {lavado.entregadoEn && fila("Entregado", `${lavado.entregadoPorNombre ?? "—"} · ${fechaHoraGuatemala(lavado.entregadoEn)}`)}
          {lavado.notas && fila("Notas", lavado.notas)}
        </div>
        <div>
          {lavado.items.map((i) => fila(i.nombre, <span className="tabular">{formatoQ(i.precioCentavos)}</span>, i.id))}
          {fila("Total", <span className="tabular text-2xl">{formatoQ(lavado.totalCentavos)}</span>)}
          {lavado.anticipoCentavos > 0 &&
            fila(
              "Anticipo",
              `${formatoQ(lavado.anticipoCentavos)} · ${lavado.anticipoMetodo ? NOMBRE_METODO[lavado.anticipoMetodo] : ""}${lavado.anticipoDia ? ` · ${diaLargo(lavado.anticipoDia)}` : ""}`,
            )}
          {lavado.descuentoCentavos > 0 &&
            fila(
              lavado.descuentoTipo === "paquete" ? "Paquete" : lavado.descuentoTipo === "fidelidad" ? "Promo" : lavado.descuentoTipo === "cortesia" ? "Cortesía" : "Descuento",
              <span>
                −{formatoQ(lavado.descuentoCentavos)}
                {lavado.descuentoMotivo && <span className="block text-sm font-normal text-stone-600">{lavado.descuentoMotivo}</span>}
              </span>,
            )}
          {pendiente && lavado.anticipoCentavos > 0 && fila("Falta cobrar", <span className="tabular">{formatoQ(lavado.totalCentavos - lavado.anticipoCentavos)}</span>)}
          {lavado.metodoPago && fila("Pago", NOMBRE_METODO[lavado.metodoPago])}
          {lavado.montoRecibidoCentavos !== null && fila("Pagó con", formatoQ(lavado.montoRecibidoCentavos))}
          {lavado.vueltoCentavos !== null && fila("Vuelto", formatoQ(lavado.vueltoCentavos))}
        </div>
      </div>

      {pendiente && puedeCambiarEntrega && cambiandoEntrega && (
        <div className="mt-6 space-y-2 rounded-2xl bg-white p-4 ring-2 ring-stone-200">
          <div className="text-lg font-extrabold">¿Para cuándo queda?</div>
          <SelectorEntrega valor={lavado.entregaPrometida} hoy={hoy} alCambiar={(dia) => cambiarEntrega.mutate(dia)} />
          <MensajeError error={cambiarEntrega.error} />
        </div>
      )}

      {pendiente && anticipando && <FormAnticipo lavado={lavado} alCerrar={() => setAnticipando(false)} alGuardar={() => { refrescar(); alCerrar(); }} />}

      {!lavado.anulado && (
        <div className="mt-6 flex flex-wrap gap-3">
          {conWhatsapp && lavado.estado === "listo" && <AvisarWhatsapp lavado={lavado} />}
          {pendiente && conCobros && conAnticipos && puedeAnticipo && lavado.anticipoCentavos === 0 && !anticipando && (
            <Boton variante="claro" onClick={() => setAnticipando(true)}>
              Recibir anticipo
            </Boton>
          )}
          {pendiente && lavado.anticipoCentavos > 0 && puedeRevertir && (
            <Boton variante="claro" disabled={quitarAnticipo.isPending} onClick={() => quitarAnticipo.mutate()}>
              Quitar anticipo
            </Boton>
          )}
          {pendiente && puedeCambiarEntrega && !cambiandoEntrega && (
            <Boton variante="claro" onClick={() => setCambiandoEntrega(true)}>
              <IconoCalendario tam={22} />
              Cambiar fecha de entrega
            </Boton>
          )}
          {anterior && (
            <Boton variante="claro" disabled={regresar.isPending} onClick={() => regresar.mutate()}>
              <IconoAnterior tam={22} />
              Regresar a «{NOMBRE_ESTADO[anterior]}»
            </Boton>
          )}
          {lavado.estado !== "entregado" && conCobros && alCobrar && (
            <Boton onClick={alCobrar}>
              <IconoEfectivo tam={24} />
              Cobrar y entregar
            </Boton>
          )}
          {lavado.estado !== "entregado" && !conCobros && puedeEntregar && (
            <Boton disabled={entregar.isPending} onClick={() => entregar.mutate()}>
              Entregar
            </Boton>
          )}
          {lavado.estado === "entregado" && puedeRevertir && conCobros && (
            <Boton variante="claro" disabled={revertir.isPending} onClick={() => revertir.mutate()}>
              ↩ Deshacer cobro (regresa a «Listo»)
            </Boton>
          )}
          {puedeAnular && !anulando && (
            <Boton variante="fantasma" className="ml-auto text-red-700" onClick={() => setAnulando(true)}>
              Anular lavado
            </Boton>
          )}
        </div>
      )}
      <MensajeError error={regresar.error ?? revertir.error ?? entregar.error ?? quitarAnticipo.error} />

      {anulando && (
        <div className="mt-4 space-y-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-200">
          <label className="block">
            <span className="mb-1 block font-bold text-red-800">Motivo de la anulación (queda guardado)</span>
            <textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={2}
              className="w-full rounded-xl border-2 border-red-200 p-3 text-lg focus:border-red-400 focus:outline-none"
              placeholder="Ej.: se registró dos veces"
            />
          </label>
          <MensajeError error={anular.error} />
          <div className="flex gap-3">
            <Boton variante="peligro" disabled={motivo.trim().length < 3 || anular.isPending} onClick={() => anular.mutate()}>
              Confirmar anulación
            </Boton>
            <Boton variante="claro" onClick={() => setAnulando(false)}>
              Cancelar
            </Boton>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Anticipo de un trabajo largo: entra al cierre del día en que se recibe. */
function FormAnticipo({ lavado, alCerrar, alGuardar }: { lavado: Lavado; alCerrar: () => void; alGuardar: () => void }) {
  const [texto, setTexto] = useState("");
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [recibido, setRecibido] = useState("");
  const monto = aCentavos(texto);
  const recibidoC = recibido.trim() === "" ? monto : aCentavos(recibido);
  const vuelto = monto && recibidoC !== null ? calcularVuelto(monto, recibidoC) : null;
  const valido = !!monto && monto < lavado.totalCentavos && (metodo !== "efectivo" || (vuelto?.ok ?? false));
  const guardar = useMutation({
    mutationFn: () =>
      post(`/lavados/${lavado.id}/anticipo`, {
        centavos: monto,
        metodoPago: metodo,
        montoRecibidoCentavos: metodo === "efectivo" ? recibidoC : null,
      }),
    onSuccess: alGuardar,
  });
  return (
    <div className="mt-6 space-y-3 rounded-2xl bg-white p-4 ring-2 ring-stone-200">
      <Etiqueta>Anticipo (el total es {formatoQ(lavado.totalCentavos)})</Etiqueta>
      <input className={campo} inputMode="decimal" autoFocus placeholder="Cuánto deja (Q)" aria-label="Monto del anticipo" value={texto} onChange={(e) => setTexto(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {METODOS.map((m) => (
          <Opcion key={m} activa={metodo === m} onClick={() => setMetodo(m)}>
            {NOMBRE_METODO[m]}
          </Opcion>
        ))}
      </div>
      {metodo === "efectivo" && (
        <input className={campo} inputMode="decimal" placeholder="Con cuánto paga (opcional)" aria-label="Con cuánto paga" value={recibido} onChange={(e) => setRecibido(e.target.value)} />
      )}
      {metodo === "efectivo" && vuelto && (
        <p className={`text-lg font-bold ${vuelto.ok ? "text-primario-700" : "text-red-600"}`}>
          {vuelto.ok ? `Vuelto: ${formatoQ(vuelto.vueltoCentavos)}` : `Faltan ${formatoQ(vuelto.faltanCentavos)}`}
        </p>
      )}
      {monto !== null && monto >= lavado.totalCentavos && <p className="font-bold text-red-600">El anticipo debe ser menor que el total.</p>}
      <MensajeError error={guardar.error} />
      <div className="flex gap-2">
        <Boton disabled={!valido || guardar.isPending} onClick={() => guardar.mutate()}>
          {guardar.isPending ? "Guardando…" : "Guardar anticipo"}
        </Boton>
        <Boton variante="fantasma" onClick={alCerrar}>
          Cancelar
        </Boton>
      </div>
    </div>
  );
}
