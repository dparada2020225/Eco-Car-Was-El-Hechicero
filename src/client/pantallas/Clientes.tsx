import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, patch, post } from "../api";
import { useModulo, usePuede } from "../sesion";
import type { Cliente, Fidelidad, Paquete, PaqueteVendido } from "../tipos";
import { aCentavos, formatoQ } from "../../shared/dinero";
import { diaCorto, diaGuatemala } from "../../shared/fechas";
import { METODOS, NOMBRE_METODO } from "../../shared/estados";
import type { MetodoPago } from "../../shared/cierre";
import { normalizarPlaca, esPlacaValida } from "../../shared/placa";
import { numeroWhatsapp } from "../../shared/ajustes";
import { cuenta } from "../../shared/texto";
import { Boton, Cargando, Etiqueta, MensajeError, Modal, Opcion } from "../componentes/ui";
import { Campo, campo, Encabezado, ListaCargando, Vacio } from "../componentes/campos";
import { IconoEditar, IconoMas, IconoWhatsapp, IconoX } from "../componentes/Iconos";

interface DetalleCliente {
  cliente: Cliente;
  lavados: {
    id: number;
    dia: string;
    placa: string;
    estado: string;
    totalCentavos: number;
    descuentoCentavos: number;
    descuentoTipo: string | null;
    anulado: boolean;
  }[];
  paquetes: PaqueteVendido[];
  fidelidad: Fidelidad | null;
}

export function Clientes() {
  const [busca, setBusca] = useState("");
  const [abierto, setAbierto] = useState<number | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const puedeEditar = usePuede("editar_clientes");
  const q = busca.trim();
  const datos = useQuery({
    queryKey: ["clientes", q],
    queryFn: () => api<{ clientes: Cliente[] }>(`/clientes${q ? `?q=${encodeURIComponent(q)}` : ""}`),
    placeholderData: (previo) => previo,
  });

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-4">
      <Encabezado titulo="Clientes">
        {puedeEditar && (
          <Boton onClick={() => setNuevo(true)}>
            <IconoMas /> Nuevo cliente
          </Boton>
        )}
      </Encabezado>
      <input
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por nombre, teléfono o placa…"
        aria-label="Buscar clientes"
        className={campo}
      />
      {datos.isLoading && <ListaCargando />}
      <MensajeError error={datos.error} />
      {datos.data && datos.data.clientes.length === 0 && (
        <Vacio>{q ? "Nadie con ese nombre, teléfono o placa." : "Todavía no hay clientes. Se agregan aquí o al registrar un lavado."}</Vacio>
      )}
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {datos.data?.clientes.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => setAbierto(c.id)}
              className="presionable flex w-full flex-col items-start rounded-3xl bg-white p-4 text-left ring-2 ring-stone-200 hover:ring-primario-300"
            >
              <span className="text-lg font-extrabold">{c.nombre}</span>
              <span className="text-sm text-stone-600">{c.telefono || "Sin teléfono"}</span>
              <span className="mt-1 flex flex-wrap gap-1">
                {c.placas.map((p) => (
                  <span key={p} className="rounded-lg bg-stone-100 px-2 py-0.5 font-mono text-sm font-bold">
                    {p}
                  </span>
                ))}
              </span>
              <span className="mt-1 text-sm text-stone-500">
                {cuenta(c.visitas ?? 0, "visita", "visitas")}
                {c.ultimaVisita ? ` · última ${diaCorto(c.ultimaVisita)}` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {abierto !== null && <DetalleDeCliente id={abierto} alCerrar={() => setAbierto(null)} />}
      {nuevo && <FormCliente alCerrar={() => setNuevo(false)} />}
    </div>
  );
}

/** Barra de avance de la promo "cada N lavados, 1 gratis". */
export function ProgresoFidelidad({ f }: { f: Fidelidad }) {
  if (f.cada <= 0) return null;
  if (f.elegible)
    return (
      <div className="rounded-2xl bg-primario-50 p-3 font-bold text-primario-800 ring-2 ring-primario-200">
        ¡Le toca su lavado gratis! Se aplica al cobrar.
      </div>
    );
  const pct = Math.min(100, Math.round((f.lleva / f.cada) * 100));
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm font-bold text-stone-600">
        <span>Promo: {f.lleva} de {f.cada} lavados</span>
        <span>faltan {f.cada - f.lleva}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-stone-200">
        <div className="h-full rounded-full bg-primario-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function DetalleDeCliente({ id, alCerrar }: { id: number; alCerrar: () => void }) {
  const [editar, setEditar] = useState(false);
  const [vender, setVender] = useState(false);
  const [anular, setAnular] = useState<PaqueteVendido | null>(null);
  const puedeEditar = usePuede("editar_clientes");
  const conPaquetes = useModulo("paquetes");
  const puedeVender = usePuede("vender_paquete");
  const puedeAnular = usePuede("anular_paquete");
  const datos = useQuery({ queryKey: ["clientes", "detalle", id], queryFn: () => api<DetalleCliente>(`/clientes/${id}`) });
  const d = datos.data;

  if (editar && d) return <FormCliente inicial={d.cliente} alCerrar={() => setEditar(false)} />;
  if (vender && d) return <VenderPaquete cliente={d.cliente} alCerrar={() => setVender(false)} />;
  if (anular) return <AnularPaquete vendido={anular} clienteId={id} alCerrar={() => setAnular(null)} />;

  const hoy = diaGuatemala();
  const wa = d?.cliente.telefono ? numeroWhatsapp(d.cliente.telefono) : null;
  return (
    <Modal titulo={d?.cliente.nombre ?? "Cliente"} alCerrar={alCerrar}>
      {datos.isLoading && <Cargando />}
      <MensajeError error={datos.error} />
      {d && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-lg">{d.cliente.telefono || "Sin teléfono"}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {d.cliente.placas.length === 0 && <span className="text-stone-500">Sin placas</span>}
                {d.cliente.placas.map((p) => (
                  <span key={p} className="rounded-lg bg-stone-100 px-2 py-0.5 font-mono font-bold">
                    {p}
                  </span>
                ))}
              </div>
              {d.cliente.notas && <p className="mt-2 text-stone-600">{d.cliente.notas}</p>}
            </div>
            {wa && (
              <a
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noreferrer"
                className="presionable inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#1f8f4e] px-4 font-bold text-white"
              >
                <IconoWhatsapp /> Escribirle
              </a>
            )}
            {puedeEditar && (
              <Boton variante="claro" onClick={() => setEditar(true)}>
                <IconoEditar /> Editar
              </Boton>
            )}
          </div>

          {d.fidelidad && d.fidelidad.cada > 0 && <ProgresoFidelidad f={d.fidelidad} />}

          {conPaquetes && (
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Etiqueta>Paquetes</Etiqueta>
                {puedeVender && (
                  <Boton variante="claro" onClick={() => setVender(true)}>
                    <IconoMas /> Vender paquete
                  </Boton>
                )}
              </div>
              {d.paquetes.length === 0 && <p className="text-stone-500">No tiene paquetes.</p>}
              <ul className="space-y-2">
                {d.paquetes.map((p) => {
                  const vencido = p.venceDia < hoy;
                  const activo = !p.anulado && !vencido && p.usosRestantes > 0;
                  return (
                    <li key={p.id} className={`flex flex-wrap items-center gap-3 rounded-2xl p-3 ring-2 ${activo ? "bg-primario-50 ring-primario-200" : "bg-white ring-stone-200 text-stone-500"}`}>
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold">{p.nombre}</div>
                        <div className="text-sm">
                          {p.anulado
                            ? "Anulado"
                            : `Le quedan ${p.usosRestantes} de ${p.usosTotal} · ${vencido ? "venció" : "vence"} ${diaCorto(p.venceDia)}`}
                          {" · "}
                          {formatoQ(p.precioCentavos)} el {diaCorto(p.dia)}
                        </div>
                      </div>
                      {puedeAnular && !p.anulado && p.usosRestantes === p.usosTotal && (
                        <Boton variante="fantasma" className="text-red-700" onClick={() => setAnular(p)}>
                          Anular
                        </Boton>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section>
            <Etiqueta>Últimos lavados</Etiqueta>
            {d.lavados.length === 0 && <p className="text-stone-500">Todavía ninguno.</p>}
            <ul className="divide-y divide-stone-200 rounded-3xl bg-white ring-2 ring-stone-200">
              {d.lavados.map((l) => (
                <li key={l.id} className={`flex items-center gap-3 px-4 py-3 ${l.anulado ? "text-stone-400 line-through" : ""}`}>
                  <span className="w-24 shrink-0">{diaCorto(l.dia)}</span>
                  <span className="font-mono font-bold">{l.placa}</span>
                  <span className="ml-auto text-right tabular-nums">
                    {formatoQ(l.totalCentavos - l.descuentoCentavos)}
                    {l.descuentoTipo && (
                      <span className="block text-xs font-bold text-primario-700">
                        {l.descuentoTipo === "fidelidad" ? "Gratis por promo" : l.descuentoTipo === "paquete" ? "Con paquete" : l.descuentoTipo === "cortesia" ? "Cortesía" : "Con descuento"}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Modal>
  );
}

/** Crear o editar cliente. Con `placaInicial` se usa desde "Nuevo lavado". */
export function FormCliente({
  inicial,
  placaInicial,
  alCerrar,
  alGuardar,
}: {
  inicial?: Cliente;
  placaInicial?: string;
  alCerrar: () => void;
  alGuardar?: (c: Cliente) => void;
}) {
  const cliente = useQueryClient();
  const [nombre, setNombre] = useState(inicial?.nombre ?? "");
  const [telefono, setTelefono] = useState(inicial?.telefono ?? "");
  const [notas, setNotas] = useState(inicial?.notas ?? "");
  const [placas, setPlacas] = useState<string[]>(inicial?.placas ?? (placaInicial ? [placaInicial] : []));
  const [placa, setPlaca] = useState("");

  const nueva = normalizarPlaca(placa);
  const agregar = () => {
    if (esPlacaValida(nueva) && !placas.includes(nueva)) setPlacas([...placas, nueva]);
    setPlaca("");
  };
  const digitos = telefono.replace(/\D/g, "");
  const valido = nombre.trim().length >= 2 && (digitos.length === 0 || digitos.length >= 8);

  const guardar = useMutation({
    mutationFn: async () => {
      const cuerpo = { nombre: nombre.trim(), telefono: telefono.trim() || null, notas: notas.trim() || null, placas };
      if (inicial) {
        await patch(`/clientes/${inicial.id}`, cuerpo);
        return { ...inicial, ...cuerpo };
      }
      const r = await post<{ cliente: Cliente }>("/clientes", cuerpo);
      return r.cliente;
    },
    onSuccess: (c) => {
      cliente.invalidateQueries({ queryKey: ["clientes"] });
      cliente.invalidateQueries({ queryKey: ["lavados"] });
      alGuardar?.(c);
      alCerrar();
    },
  });
  const quitar = useMutation({
    mutationFn: () => patch(`/clientes/${inicial!.id}`, { activo: false }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["clientes"] });
      alCerrar();
    },
  });

  return (
    <Modal titulo={inicial ? `Editar ${inicial.nombre}` : "Nuevo cliente"} alCerrar={alCerrar}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre">
          <input className={campo} autoFocus maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Campo>
        <Campo etiqueta="Teléfono / WhatsApp (opcional)">
          <input className={campo} inputMode="tel" maxLength={20} value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        </Campo>
        <div className="sm:col-span-2">
          <Etiqueta>Placas de sus carros</Etiqueta>
          <div className="flex flex-wrap items-center gap-2">
            {placas.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlacas(placas.filter((x) => x !== p))}
                className="presionable min-h-12 rounded-2xl bg-stone-100 px-3 font-mono text-lg font-bold ring-2 ring-stone-200"
                aria-label={`Quitar placa ${p}`}
              >
                {p} <IconoX tam={18} className="ml-1 inline-block -translate-y-px" />
              </button>
            ))}
            <input
              className={`${campo} w-40 font-mono uppercase`}
              placeholder="P123ABC"
              maxLength={20}
              value={placa}
              onChange={(e) => setPlaca(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && agregar()}
              aria-label="Placa nueva"
            />
            <Boton variante="claro" disabled={!esPlacaValida(nueva)} onClick={agregar}>
              Agregar placa
            </Boton>
          </div>
          <p className="mt-1 text-sm text-stone-500">Sus lavados anteriores con esas placas se le cuentan para la promo.</p>
        </div>
        <div className="sm:col-span-2">
          <Campo etiqueta="Notas (opcional)">
            <textarea className={`${campo} min-h-20 py-2`} maxLength={300} value={notas} onChange={(e) => setNotas(e.target.value)} />
          </Campo>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <MensajeError error={guardar.error ?? quitar.error} />
          <Boton grande className="w-full" disabled={!valido || guardar.isPending} onClick={() => guardar.mutate()}>
            {guardar.isPending ? "Guardando…" : "Guardar"}
          </Boton>
          {inicial && (
            <Boton variante="fantasma" className="w-full text-red-700" disabled={quitar.isPending} onClick={() => quitar.mutate()}>
              Quitar cliente (sus lavados se quedan)
            </Boton>
          )}
        </div>
      </div>
    </Modal>
  );
}

function VenderPaquete({ cliente: c, alCerrar }: { cliente: Cliente; alCerrar: () => void }) {
  const cliente = useQueryClient();
  const lista = useQuery({ queryKey: ["paquetes"], queryFn: () => api<{ paquetes: Paquete[] }>("/paquetes") });
  const activos = lista.data?.paquetes.filter((p) => p.activo) ?? [];
  const [paqueteId, setPaqueteId] = useState<number | null>(null);
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [recibido, setRecibido] = useState("");
  const elegido = activos.find((p) => p.id === paqueteId);
  const recibidoC = recibido.trim() === "" ? null : aCentavos(recibido);
  const vender = useMutation({
    mutationFn: () =>
      post<{ vueltoCentavos: number | null }>("/paquetes/vender", {
        paqueteId,
        clienteId: c.id,
        metodoPago: metodo,
        montoRecibidoCentavos: metodo === "efectivo" ? recibidoC : null,
      }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["clientes"] });
      cliente.invalidateQueries({ queryKey: ["cierre"] });
    },
  });
  const faltan = elegido && metodo === "efectivo" && recibidoC !== null && recibidoC < elegido.precioCentavos;

  return (
    <Modal titulo={`Vender paquete a ${c.nombre}`} alCerrar={alCerrar}>
      {vender.isSuccess ? (
        <div className="space-y-4 text-center">
          <p className="text-2xl font-black text-primario-700">Paquete vendido</p>
          {vender.data.vueltoCentavos ? <p className="text-3xl font-black">Vuelto: {formatoQ(vender.data.vueltoCentavos)}</p> : null}
          <Boton grande className="w-full" onClick={alCerrar}>
            Listo
          </Boton>
        </div>
      ) : (
        <div className="space-y-4">
          {lista.isLoading && <Cargando />}
          {lista.data && activos.length === 0 && (
            <Vacio>No hay paquetes creados. El dueño los crea en Ajustes, en «Paquetes».</Vacio>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {activos.map((p) => (
              <Opcion key={p.id} activa={paqueteId === p.id} onClick={() => setPaqueteId(p.id)} className="flex-col items-start text-left">
                <span>{p.nombre}</span>
                <span className="text-sm font-semibold opacity-80">
                  {p.usos} × {p.servicioNombre} · {formatoQ(p.precioCentavos)} · {p.vigenciaDias} días
                </span>
              </Opcion>
            ))}
          </div>
          {elegido && (
            <>
              <div>
                <Etiqueta>Cómo paga</Etiqueta>
                <div className="flex flex-wrap gap-2">
                  {METODOS.map((m) => (
                    <Opcion key={m} activa={metodo === m} onClick={() => setMetodo(m)}>
                      {NOMBRE_METODO[m]}
                    </Opcion>
                  ))}
                </div>
              </div>
              {metodo === "efectivo" && (
                <Campo etiqueta="Con cuánto paga (Q, opcional)">
                  <input className={campo} inputMode="decimal" value={recibido} onChange={(e) => setRecibido(e.target.value)} />
                </Campo>
              )}
              {faltan && <p className="font-bold text-red-600">Faltan {formatoQ(elegido.precioCentavos - recibidoC!)}</p>}
              <MensajeError error={vender.error} />
              <Boton grande className="w-full" disabled={vender.isPending || !!faltan} onClick={() => vender.mutate()}>
                {vender.isPending ? "Guardando…" : `Cobrar ${formatoQ(elegido.precioCentavos)}`}
              </Boton>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

function AnularPaquete({ vendido, clienteId, alCerrar }: { vendido: PaqueteVendido; clienteId: number; alCerrar: () => void }) {
  const cliente = useQueryClient();
  const [motivo, setMotivo] = useState("");
  const anular = useMutation({
    mutationFn: () => post(`/paquetes/vendidos/${vendido.id}/anular`, { motivo: motivo.trim() }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["clientes", "detalle", clienteId] });
      cliente.invalidateQueries({ queryKey: ["cierre"] });
      alCerrar();
    },
  });
  return (
    <Modal titulo="Anular paquete" alCerrar={alCerrar} ancho="max-w-lg">
      <div className="space-y-4">
        <p className="text-lg">
          {vendido.nombre} · {formatoQ(vendido.precioCentavos)}. Se quita del cierre del {diaCorto(vendido.dia)} (devuelve el dinero al cliente).
        </p>
        <Campo etiqueta="Motivo">
          <input className={campo} autoFocus maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </Campo>
        <MensajeError error={anular.error} />
        <Boton grande variante="peligro" className="w-full" disabled={motivo.trim().length < 3 || anular.isPending} onClick={() => anular.mutate()}>
          Anular paquete
        </Boton>
      </div>
    </Modal>
  );
}
