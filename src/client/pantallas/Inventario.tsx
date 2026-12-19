import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, patch, post } from "../api";
import { usePuede, useModulo } from "../sesion";
import type { ItemInventario, MovimientoInventario } from "../tipos";
import { aCentavos, aTextoQuetzales, formatoQ } from "../../shared/dinero";
import { fechaHoraGuatemala } from "../../shared/fechas";
import { METODOS, NOMBRE_METODO } from "../../shared/estados";
import type { MetodoPago } from "../../shared/cierre";
import { deMilesimas, formatoCantidad, NOMBRE_ESTADO_HERRAMIENTA, UNIDADES } from "../../shared/inventario";
import { Boton, Cargando, Etiqueta, MensajeError, Modal, Opcion } from "../componentes/ui";
import { Campo, campo, Encabezado, ListaCargando, Vacio } from "../componentes/campos";
import { IconoAviso, IconoEditar, IconoMas } from "../componentes/Iconos";

type Tipo = ItemInventario["tipo"];
type EstadoHerramienta = NonNullable<ItemInventario["estado"]>;

const COLOR_ESTADO: Record<EstadoHerramienta, string> = {
  bueno: "bg-primario-100 text-primario-800",
  reparacion: "bg-amber-100 text-amber-800",
  danada: "bg-red-100 text-red-700",
  baja: "bg-stone-200 text-stone-600",
};

/** Convierte "1.5" o "1,5" en número; null si no es una cantidad. */
function aNumero(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
  return Number(t);
}

export function Inventario() {
  const [tipo, setTipo] = useState<Tipo>("producto");
  const [busca, setBusca] = useState("");
  const [abierto, setAbierto] = useState<ItemInventario | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const puedeEditar = usePuede("editar_inventario");
  const datos = useQuery({ queryKey: ["inventario"], queryFn: () => api<{ items: ItemInventario[] }>("/inventario") });

  const todos = datos.data?.items ?? [];
  const texto = busca.trim().toLowerCase();
  const lista = todos
    .filter((i) => i.tipo === tipo)
    .filter((i) => !texto || `${i.nombre} ${i.categoria ?? ""} ${i.ubicacion ?? ""}`.toLowerCase().includes(texto))
    .sort((a, b) => Number(b.bajo) - Number(a.bajo) || a.nombre.localeCompare(b.nombre, "es"));
  const bajos = todos.filter((i) => i.bajo).length;
  const actual = abierto ? (todos.find((i) => i.id === abierto.id) ?? abierto) : null;

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-4">
      <Encabezado titulo="Inventario">
        {puedeEditar && (
          <Boton onClick={() => setNuevo(true)}>
            <IconoMas /> Agregar
          </Boton>
        )}
      </Encabezado>
      <div className="flex flex-wrap items-center gap-2">
        <Opcion activa={tipo === "producto"} onClick={() => setTipo("producto")} className="flex-row gap-2">
          Productos
          {bajos > 0 && <span className="rounded-full bg-red-600 px-2 text-sm text-white">{bajos}</span>}
        </Opcion>
        <Opcion activa={tipo === "herramienta"} onClick={() => setTipo("herramienta")}>
          Herramientas
        </Opcion>
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar…"
          aria-label="Buscar en inventario"
          className={`${campo} sm:ml-auto sm:w-72`}
        />
      </div>

      {datos.isLoading && <ListaCargando />}
      <MensajeError error={datos.error} />
      {datos.data && lista.length === 0 && (
        <Vacio>
          {texto
            ? "No hay nada con ese nombre."
            : tipo === "producto"
              ? "Todavía no hay productos. Agrega el shampoo, la cera, los aromatizantes…"
              : "Todavía no hay herramientas. Agrega la hidrolavadora, la aspiradora, las pulidoras…"}
        </Vacio>
      )}

      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              onClick={() => setAbierto(i)}
              className={`presionable flex w-full items-center gap-3 rounded-3xl bg-white p-4 text-left ring-2 ${
                i.bajo ? "ring-red-300" : "ring-stone-200 hover:ring-primario-300"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-lg font-extrabold">{i.nombre}</div>
                <div className="truncate text-sm text-stone-500">
                  {[i.categoria, i.ubicacion].filter(Boolean).join(" · ") || (i.tipo === "producto" ? "Producto" : "Herramienta")}
                </div>
                {i.bajo && (
                  <div className="mt-1 flex items-center gap-1 text-sm font-bold text-red-600">
                    <IconoAviso tam={16} /> Queda poco: comprar
                  </div>
                )}
              </div>
              <div className="shrink-0 text-right">
                <div className={`text-xl font-black tabular-nums ${i.bajo ? "text-red-600" : ""}`}>
                  {formatoCantidad(i.cantidadMilesimas, i.unidad)}
                </div>
                {i.tipo === "herramienta" && i.estado && (
                  <span className={`rounded-full px-2 py-0.5 text-sm font-bold ${COLOR_ESTADO[i.estado]}`}>
                    {NOMBRE_ESTADO_HERRAMIENTA[i.estado]}
                  </span>
                )}
              </div>
            </button>
          </li>
        ))}
      </ul>

      {actual && <DetalleItem item={actual} alCerrar={() => setAbierto(null)} />}
      {nuevo && <FormItem tipo={tipo} alCerrar={() => setNuevo(false)} />}
    </div>
  );
}

/* ---------------- Detalle y movimientos ---------------- */

type TipoMov = "entrada" | "salida" | "ajuste";
const NOMBRE_MOV: Record<TipoMov, string> = { entrada: "Compré / llegó", salida: "Se usó", ajuste: "Conté y hay" };

function DetalleItem({ item, alCerrar }: { item: ItemInventario; alCerrar: () => void }) {
  const cliente = useQueryClient();
  const puedeEditar = usePuede("editar_inventario");
  const moduloGastos = useModulo("gastos");
  const puedeGasto = usePuede("registrar_gasto");
  const conGastos = moduloGastos && puedeGasto;
  const [mov, setMov] = useState<TipoMov | null>(null);
  const [cantidad, setCantidad] = useState("");
  const [costo, setCosto] = useState("");
  const [nota, setNota] = useState("");
  const [pagado, setPagado] = useState<MetodoPago | null>(null);
  const [editar, setEditar] = useState(false);

  const movs = useQuery({
    queryKey: ["inventario", item.id, "movimientos"],
    queryFn: () => api<{ movimientos: MovimientoInventario[] }>(`/inventario/${item.id}/movimientos`),
  });

  const n = aNumero(cantidad);
  const costoC = costo.trim() === "" ? null : aCentavos(costo);
  const guardar = useMutation({
    mutationFn: () =>
      post(`/inventario/${item.id}/movimiento`, {
        tipo: mov,
        cantidad: n,
        costoCentavos: mov === "entrada" ? costoC : null,
        nota: nota.trim() || undefined,
        gastoMetodo: mov === "entrada" && costoC && pagado ? pagado : undefined,
      }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["inventario"] });
      cliente.invalidateQueries({ queryKey: ["gastos"] });
      setMov(null);
      setCantidad("");
      setCosto("");
      setNota("");
      setPagado(null);
    },
  });
  const cambiarEstado = useMutation({
    mutationFn: (estado: EstadoHerramienta) => patch(`/inventario/${item.id}`, { estado }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["inventario"] }),
  });

  const valido = n !== null && (mov === "ajuste" || n > 0) && (costo.trim() === "" || costoC !== null);

  if (editar) return <FormItem tipo={item.tipo} inicial={item} alCerrar={() => setEditar(false)} />;

  return (
    <Modal titulo={item.nombre} alCerrar={alCerrar}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-stone-500">Hay</div>
            <div className={`text-4xl font-black tabular-nums ${item.bajo ? "text-red-600" : ""}`}>
              {formatoCantidad(item.cantidadMilesimas, item.unidad)}
            </div>
            {item.minimoMilesimas !== null && (
              <div className="text-base text-stone-600">Avisar cuando queden {formatoCantidad(item.minimoMilesimas, item.unidad)}</div>
            )}
          </div>
          {puedeEditar && (
            <Boton variante="claro" onClick={() => setEditar(true)}>
              <IconoEditar /> Editar
            </Boton>
          )}
        </div>

        {item.tipo === "herramienta" && (
          <div>
            <Etiqueta>Cómo está</Etiqueta>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(NOMBRE_ESTADO_HERRAMIENTA) as EstadoHerramienta[]).map((e) => (
                <Opcion
                  key={e}
                  activa={item.estado === e}
                  disabled={!puedeEditar || cambiarEstado.isPending}
                  onClick={() => cambiarEstado.mutate(e)}
                >
                  {NOMBRE_ESTADO_HERRAMIENTA[e]}
                </Opcion>
              ))}
            </div>
            <MensajeError error={cambiarEstado.error} />
          </div>
        )}

        <div className="space-y-3 rounded-3xl bg-white p-4 ring-2 ring-stone-200">
          <Etiqueta>Anotar un movimiento</Etiqueta>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(NOMBRE_MOV) as TipoMov[]).map((t) => (
              <Opcion key={t} activa={mov === t} onClick={() => setMov(t)}>
                {NOMBRE_MOV[t]}
              </Opcion>
            ))}
          </div>
          {mov && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta={mov === "ajuste" ? `Cuántos ${item.unidad} hay ahora` : `Cuántos (${item.unidad})`}>
                <input className={campo} inputMode="decimal" autoFocus value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
              </Campo>
              {mov === "entrada" && (
                <Campo etiqueta="Cuánto costó (Q, opcional)">
                  <input className={campo} inputMode="decimal" value={costo} onChange={(e) => setCosto(e.target.value)} />
                </Campo>
              )}
              <div className="sm:col-span-2">
                <Campo etiqueta="Nota (opcional)">
                  <input className={campo} maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} />
                </Campo>
              </div>
              {mov === "entrada" && conGastos && costoC ? (
                <div className="sm:col-span-2">
                  <Etiqueta>¿Se pagó con dinero del negocio? (se anota como gasto)</Etiqueta>
                  <div className="flex flex-wrap gap-2">
                    <Opcion activa={pagado === null} onClick={() => setPagado(null)}>
                      No
                    </Opcion>
                    {METODOS.map((m) => (
                      <Opcion key={m} activa={pagado === m} onClick={() => setPagado(m)}>
                        Sí, {NOMBRE_METODO[m].toLowerCase()}
                      </Opcion>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="sm:col-span-2">
                <MensajeError error={guardar.error} />
                <Boton grande className="w-full" disabled={!valido || guardar.isPending} onClick={() => guardar.mutate()}>
                  {guardar.isPending ? "Guardando…" : "Guardar"}
                </Boton>
              </div>
            </div>
          )}
        </div>

        <div>
          <Etiqueta>Últimos movimientos</Etiqueta>
          {movs.isLoading && <Cargando />}
          {movs.data && movs.data.movimientos.length === 0 && <p className="text-stone-500">Ninguno todavía.</p>}
          <ul className="divide-y divide-stone-200 rounded-3xl bg-white ring-2 ring-stone-200">
            {movs.data?.movimientos.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-bold">
                    {m.tipo === "ajuste" ? "Conteo" : m.tipo === "entrada" ? "Entrada" : "Salida"}
                    {m.costoCentavos ? ` · ${formatoQ(m.costoCentavos)}` : ""}
                  </div>
                  <div className="truncate text-sm text-stone-500">
                    {fechaHoraGuatemala(m.creadoEn)}
                    {m.usuarioNombre ? ` · ${m.usuarioNombre}` : ""}
                    {m.nota ? ` · ${m.nota}` : ""}
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className={`font-black ${m.cambioMilesimas < 0 ? "text-red-600" : "text-primario-700"}`}>
                    {m.cambioMilesimas > 0 ? "+" : ""}
                    {deMilesimas(m.cambioMilesimas).toLocaleString("es-GT")}
                  </div>
                  <div className="text-sm text-stone-500">quedan {deMilesimas(m.quedanMilesimas).toLocaleString("es-GT")}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- Crear / editar ---------------- */

function FormItem({ tipo, inicial, alCerrar }: { tipo: Tipo; inicial?: ItemInventario; alCerrar: () => void }) {
  const cliente = useQueryClient();
  const [nombre, setNombre] = useState(inicial?.nombre ?? "");
  const [categoria, setCategoria] = useState(inicial?.categoria ?? "");
  const [unidad, setUnidad] = useState(inicial?.unidad ?? "unidad");
  const [cantidad, setCantidad] = useState("");
  const [minimo, setMinimo] = useState(inicial?.minimoMilesimas != null ? String(deMilesimas(inicial.minimoMilesimas)) : "");
  const [costo, setCosto] = useState(inicial?.costoCentavos != null ? aTextoQuetzales(inicial.costoCentavos) : "");
  const [ubicacion, setUbicacion] = useState(inicial?.ubicacion ?? "");
  const [fechaCompra, setFechaCompra] = useState(inicial?.fechaCompra ?? "");
  const [notas, setNotas] = useState(inicial?.notas ?? "");

  const nCantidad = cantidad.trim() === "" ? 0 : aNumero(cantidad);
  const nMinimo = minimo.trim() === "" ? null : aNumero(minimo);
  const cCosto = costo.trim() === "" ? null : aCentavos(costo);
  const valido =
    nombre.trim().length >= 2 &&
    nCantidad !== null &&
    (minimo.trim() === "" || nMinimo !== null) &&
    (costo.trim() === "" || cCosto !== null);

  const guardar = useMutation({
    mutationFn: () => {
      const base = {
        nombre: nombre.trim(),
        categoria: categoria.trim() || null,
        unidad,
        minimo: tipo === "producto" ? nMinimo : null,
        costoCentavos: cCosto,
        ubicacion: ubicacion.trim() || null,
        fechaCompra: fechaCompra || null,
        notas: notas.trim() || null,
      };
      return inicial ? patch(`/inventario/${inicial.id}`, base) : post("/inventario", { ...base, tipo, cantidad: nCantidad });
    },
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["inventario"] });
      alCerrar();
    },
  });
  const quitar = useMutation({
    mutationFn: () => patch(`/inventario/${inicial!.id}`, { activo: false }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["inventario"] });
      alCerrar();
    },
  });

  const esProducto = tipo === "producto";
  return (
    <Modal titulo={inicial ? `Editar ${inicial.nombre}` : esProducto ? "Nuevo producto" : "Nueva herramienta"} alCerrar={alCerrar}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Campo etiqueta="Nombre">
            <input className={campo} autoFocus maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </Campo>
        </div>
        <Campo etiqueta="Categoría (opcional)" ayuda={esProducto ? "Ej. Químicos, Aromatizantes, Toallas" : "Ej. Eléctricas, Manuales"}>
          <input className={campo} maxLength={40} value={categoria} onChange={(e) => setCategoria(e.target.value)} />
        </Campo>
        <Campo etiqueta="Se cuenta en">
          <select className={campo} value={unidad} onChange={(e) => setUnidad(e.target.value)}>
            {UNIDADES.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </Campo>
        {!inicial && (
          <Campo etiqueta="Cuántos hay ahora">
            <input className={campo} inputMode="decimal" value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="0" />
          </Campo>
        )}
        {esProducto && (
          <Campo etiqueta="Avisar cuando queden (opcional)" ayuda="Sale en rojo y en el tablero cuando llegue a esa cantidad.">
            <input className={campo} inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} />
          </Campo>
        )}
        <Campo etiqueta={esProducto ? "Costo por unidad (Q, opcional)" : "Lo que costó (Q, opcional)"}>
          <input className={campo} inputMode="decimal" value={costo} onChange={(e) => setCosto(e.target.value)} />
        </Campo>
        <Campo etiqueta="Dónde se guarda (opcional)">
          <input className={campo} maxLength={80} value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} />
        </Campo>
        {!esProducto && (
          <Campo etiqueta="Fecha de compra (opcional)">
            <input className={campo} type="date" value={fechaCompra} onChange={(e) => setFechaCompra(e.target.value)} />
          </Campo>
        )}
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
              Quitar del inventario (se guarda su historial)
            </Boton>
          )}
        </div>
      </div>
    </Modal>
  );
}

