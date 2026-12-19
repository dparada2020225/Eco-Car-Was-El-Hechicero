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

/** Cómo se ajusta el cobro: normal, con paquete, premio de la promo, descuento o cortesía. */
type Ajuste = { tipo: "ninguno" } | { tipo: "paquete"; id: number } | { tipo: "fidelidad" } | { tipo: "descuento" } | { tipo: "cortesia" };

/** Cobrar al pasar a Entregado: ajustes del cobro, método de pago y, en efectivo, el vuelto. */
export function Cobrar({ lavado, alCerrar, alCobrar }: { lavado: Lavado; alCerrar: () => void; alCobrar?: (mensaje: string) => void }) {
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [texto, setTexto] = useState("");
  const [ajuste, setAjuste] = useState<Ajuste>({ tipo: "ninguno" });
  const [textoDescuento, setTextoDescuento] = useState("");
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
  const principal = o?.principal?.precioCentavos ?? 0;
  const descuento =
    ajuste.tipo === "paquete" || ajuste.tipo === "fidelidad"
      ? Math.min(principal, pendiente)
      : ajuste.tipo === "cortesia"
        ? pendiente
        : ajuste.tipo === "descuento"
          ? (aCentavos(textoDescuento) ?? 0)
          : 0;
  const aPagar = pendiente - descuento;
  const necesitaMotivo = ajuste.tipo === "descuento" || ajuste.tipo === "cortesia";
  const ajusteValido = !necesitaMotivo || (motivo.trim().length >= 3 && descuento > 0 && aPagar >= 0);

  const recibido = texto === "" ? aPagar : aCentavos(texto);
  const vuelto = recibido === null || aPagar < 0 ? null : calcularVuelto(aPagar, recibido);

  const cobrar = useMutation({
    mutationFn: () =>
      post<{ vueltoCentavos: number | null }>(`/lavados/${lavado.id}/cobrar`, {
        metodoPago: aPagar > 0 ? metodo : null,
        montoRecibidoCentavos: aPagar > 0 && metodo === "efectivo" ? recibido : null,
        ...(ajuste.tipo === "paquete" && { paqueteVendidoId: ajuste.id }),
        ...(ajuste.tipo === "fidelidad" && { fidelidad: true }),
        ...(necesitaMotivo && { descuento: { tipo: ajuste.tipo, centavos: descuento, motivo: motivo.trim() } }),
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
  const hayAjustes = !!o && (o.puedeDescontar || o.paquetes.length > 0 || !!o.fidelidad?.elegible);
  const elegir = (a: Ajuste) => {
    setAjuste(a);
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
                    {ajuste.tipo === "paquete" ? "Paquete" : ajuste.tipo === "fidelidad" ? "Promo" : ajuste.tipo === "cortesia" ? "Cortesía" : "Descuento"}
                  </span>
                  <span className="tabular">−{formatoQ(descuento)}</span>
                </li>
              )}
            </ul>
          </div>

          {o?.fidelidad && o.fidelidad.cada > 0 && !o.fidelidad.elegible && (
            <p className="text-base text-stone-600">
              Promo: lleva {o.fidelidad.lleva} de {o.fidelidad.cada}. Con este lavado lleva {o.fidelidad.lleva + 1}.
            </p>
          )}

          {hayAjustes && (
            <div className="space-y-2">
              <Etiqueta>¿Algo especial?</Etiqueta>
              <div className="flex flex-wrap gap-2">
                <Opcion activa={ajuste.tipo === "ninguno"} onClick={() => elegir({ tipo: "ninguno" })}>
                  Cobro normal
                </Opcion>
                {o!.paquetes.map((p) => (
                  <Opcion key={p.id} activa={ajuste.tipo === "paquete" && ajuste.id === p.id} onClick={() => elegir({ tipo: "paquete", id: p.id })}>
                    Usar {p.nombre} (le quedan {p.usosRestantes})
                  </Opcion>
                ))}
                {o!.fidelidad?.elegible && (
                  <Opcion activa={ajuste.tipo === "fidelidad"} onClick={() => elegir({ tipo: "fidelidad" })}>
                    Gratis por la promo
                  </Opcion>
                )}
                {o!.puedeDescontar && (
                  <>
                    <Opcion activa={ajuste.tipo === "descuento"} onClick={() => elegir({ tipo: "descuento" })}>
                      Descuento
                    </Opcion>
                    <Opcion activa={ajuste.tipo === "cortesia"} onClick={() => elegir({ tipo: "cortesia" })}>
                      Cortesía (gratis)
                    </Opcion>
                  </>
                )}
              </div>
              {(ajuste.tipo === "paquete" || ajuste.tipo === "fidelidad") && o?.principal && (
                <p className="text-base text-stone-600">Cubre el {o.principal.nombre.toLowerCase()}. Los extras se cobran aparte.</p>
              )}
              {ajuste.tipo === "descuento" && (
                <input
                  className={campo}
                  inputMode="decimal"
                  placeholder="Cuánto se descuenta (Q)"
                  aria-label="Monto del descuento"
                  value={textoDescuento}
                  onChange={(e) => setTextoDescuento(e.target.value)}
                />
              )}
              {necesitaMotivo && (
                <input
                  className={campo}
                  maxLength={200}
                  placeholder="Motivo (ej. cliente frecuente, se tardó)"
                  aria-label="Motivo"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              )}
              {aPagar < 0 && <p className="font-bold text-red-600">El descuento es mayor de lo que falta por pagar.</p>}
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
