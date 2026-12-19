import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "../api";
import { usePuede } from "../sesion";
import type { Gasto } from "../tipos";
import { aCentavos, formatoQ } from "../../shared/dinero";
import { diaCorto, diaGuatemala, sumarDias } from "../../shared/fechas";
import { METODOS, NOMBRE_METODO } from "../../shared/estados";
import type { MetodoPago } from "../../shared/cierre";
import { CATEGORIAS_GASTO } from "../../shared/inventario";
import { Boton, Etiqueta, MensajeError, Modal, Opcion } from "../componentes/ui";
import { Campo, campo, Encabezado, ListaCargando, Vacio } from "../componentes/campos";
import { IconoMas } from "../componentes/Iconos";

interface VistaGastos {
  desde: string;
  hasta: string;
  gastos: Gasto[];
  porCategoria: Record<string, number>;
  ganancia: { ingresosCentavos: number; gastosCentavos: number; gananciaCentavos: number } | null;
}

type Periodo = "hoy" | "semana" | "mes" | "mesPasado";

function rango(p: Periodo, hoy: string): [string, string] {
  if (p === "hoy") return [hoy, hoy];
  if (p === "semana") return [sumarDias(hoy, -6), hoy];
  const inicioMes = `${hoy.slice(0, 7)}-01`;
  if (p === "mes") return [inicioMes, hoy];
  const finPasado = sumarDias(inicioMes, -1);
  return [`${finPasado.slice(0, 7)}-01`, finPasado];
}

const NOMBRE_PERIODO: Record<Periodo, string> = { hoy: "Hoy", semana: "7 días", mes: "Este mes", mesPasado: "Mes pasado" };

export function Gastos() {
  const hoy = diaGuatemala();
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [nuevo, setNuevo] = useState(false);
  const [anular, setAnular] = useState<Gasto | null>(null);
  const puedeAnular = usePuede("anular_gasto");
  const [desde, hasta] = rango(periodo, hoy);
  const datos = useQuery({
    queryKey: ["gastos", desde, hasta],
    queryFn: () => api<VistaGastos>(`/gastos?desde=${desde}&hasta=${hasta}`),
    placeholderData: (p) => p,
  });
  const d = datos.data;
  const total = d ? Object.values(d.porCategoria).reduce((a, b) => a + b, 0) : 0;
  const categorias = d ? Object.entries(d.porCategoria).sort((a, b) => b[1] - a[1]) : [];

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-4">
      <Encabezado titulo="Gastos">
        <Boton onClick={() => setNuevo(true)}>
          <IconoMas /> Anotar gasto
        </Boton>
      </Encabezado>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(NOMBRE_PERIODO) as Periodo[]).map((p) => (
          <Opcion key={p} activa={periodo === p} onClick={() => setPeriodo(p)}>
            {NOMBRE_PERIODO[p]}
          </Opcion>
        ))}
      </div>
      {datos.isLoading && <ListaCargando />}
      <MensajeError error={datos.error} />

      {d && (
        <>
          <div className={`grid gap-2 ${d.ganancia ? "sm:grid-cols-3" : ""}`}>
            {d.ganancia && (
              <div className="rounded-3xl bg-white p-4 ring-2 ring-stone-200">
                <div className="text-sm font-bold text-stone-500">Entró</div>
                <div className="text-2xl font-black tabular-nums">{formatoQ(d.ganancia.ingresosCentavos)}</div>
              </div>
            )}
            <div className="rounded-3xl bg-white p-4 ring-2 ring-stone-200">
              <div className="text-sm font-bold text-stone-500">Se gastó</div>
              <div className="text-2xl font-black text-red-600 tabular-nums">{formatoQ(total)}</div>
            </div>
            {d.ganancia && (
              <div className={`rounded-3xl p-4 ring-2 ${d.ganancia.gananciaCentavos >= 0 ? "bg-primario-50 ring-primario-200" : "bg-red-50 ring-red-200"}`}>
                <div className="text-sm font-bold text-stone-600">Ganancia</div>
                <div className={`text-2xl font-black tabular-nums ${d.ganancia.gananciaCentavos >= 0 ? "text-primario-800" : "text-red-700"}`}>
                  {formatoQ(d.ganancia.gananciaCentavos)}
                </div>
              </div>
            )}
          </div>

          {categorias.length > 0 && (
            <section className="rounded-3xl bg-white p-4 ring-2 ring-stone-200">
              <Etiqueta>En qué se fue</Etiqueta>
              <ul className="space-y-2">
                {categorias.map(([cat, monto]) => (
                  <li key={cat}>
                    <div className="flex justify-between text-base font-bold">
                      <span>{cat}</span>
                      <span className="tabular-nums">{formatoQ(monto)}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-stone-100">
                      <div className="h-full rounded-full bg-secundario-500" style={{ width: `${Math.max(2, (monto / total) * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {d.gastos.length === 0 ? (
            <Vacio>No hay gastos anotados en estos días.</Vacio>
          ) : (
            <ul className="divide-y divide-stone-200 overflow-hidden rounded-3xl bg-white ring-2 ring-stone-200">
              {d.gastos.map((g) => (
                <li key={g.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${g.anulado ? "text-stone-400" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className={`font-bold ${g.anulado ? "line-through" : ""}`}>{g.descripcion}</div>
                    <div className="text-sm text-stone-500">
                      {diaCorto(g.dia)} · {g.categoria} · {NOMBRE_METODO[g.metodoPago]}
                      {g.usuarioNombre ? ` · ${g.usuarioNombre}` : ""}
                      {g.anulado && g.anuladoMotivo ? ` · Anulado: ${g.anuladoMotivo}` : ""}
                    </div>
                  </div>
                  <div className={`text-lg font-black tabular-nums ${g.anulado ? "line-through" : ""}`}>{formatoQ(g.montoCentavos)}</div>
                  {puedeAnular && !g.anulado && (
                    <Boton variante="fantasma" className="text-red-700" onClick={() => setAnular(g)}>
                      Anular
                    </Boton>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {nuevo && <NuevoGasto alCerrar={() => setNuevo(false)} />}
      {anular && <AnularGasto gasto={anular} alCerrar={() => setAnular(null)} />}
    </div>
  );
}

function NuevoGasto({ alCerrar }: { alCerrar: () => void }) {
  const cliente = useQueryClient();
  const hoy = diaGuatemala();
  const esDueno = usePuede("anular_gasto");
  const [categoria, setCategoria] = useState<string>("");
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [dia, setDia] = useState(hoy);
  const montoC = aCentavos(monto);
  const valido = categoria !== "" && descripcion.trim().length >= 2 && !!montoC && montoC > 0;
  const guardar = useMutation({
    mutationFn: () => post("/gastos", { dia, categoria, descripcion: descripcion.trim(), montoCentavos: montoC, metodoPago: metodo }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["gastos"] });
      cliente.invalidateQueries({ queryKey: ["cierre"] });
      alCerrar();
    },
  });
  return (
    <Modal titulo="Anotar gasto" alCerrar={alCerrar}>
      <div className="space-y-4">
        <div>
          <Etiqueta>Qué fue</Etiqueta>
          <div className="flex flex-wrap gap-2">
            {CATEGORIAS_GASTO.map((c) => (
              <Opcion key={c} activa={categoria === c} onClick={() => setCategoria(c)}>
                {c}
              </Opcion>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Campo etiqueta="Descripción">
              <input className={campo} maxLength={200} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Ej. Recibo de agua de diciembre" />
            </Campo>
          </div>
          <Campo etiqueta="Monto (Q)">
            <input className={campo} inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} />
          </Campo>
          {esDueno && (
            <Campo etiqueta="Día">
              <input className={campo} type="date" max={hoy} value={dia} onChange={(e) => setDia(e.target.value || hoy)} />
            </Campo>
          )}
        </div>
        <div>
          <Etiqueta>Cómo se pagó</Etiqueta>
          <div className="flex flex-wrap gap-2">
            {METODOS.map((m) => (
              <Opcion key={m} activa={metodo === m} onClick={() => setMetodo(m)}>
                {NOMBRE_METODO[m]}
              </Opcion>
            ))}
          </div>
          {metodo === "efectivo" && <p className="mt-1 text-sm text-stone-500">Sale de la caja: se resta del efectivo esperado en el cierre.</p>}
        </div>
        <MensajeError error={guardar.error} />
        <Boton grande className="w-full" disabled={!valido || guardar.isPending} onClick={() => guardar.mutate()}>
          {guardar.isPending ? "Guardando…" : montoC ? `Guardar ${formatoQ(montoC)}` : "Guardar"}
        </Boton>
      </div>
    </Modal>
  );
}

function AnularGasto({ gasto, alCerrar }: { gasto: Gasto; alCerrar: () => void }) {
  const cliente = useQueryClient();
  const [motivo, setMotivo] = useState("");
  const anular = useMutation({
    mutationFn: () => post(`/gastos/${gasto.id}/anular`, { motivo: motivo.trim() }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["gastos"] });
      cliente.invalidateQueries({ queryKey: ["cierre"] });
      alCerrar();
    },
  });
  return (
    <Modal titulo="Anular gasto" alCerrar={alCerrar} ancho="max-w-lg">
      <div className="space-y-4">
        <p className="text-lg">
          {gasto.descripcion} · {formatoQ(gasto.montoCentavos)} ({diaCorto(gasto.dia)})
        </p>
        <Campo etiqueta="Motivo">
          <input className={campo} autoFocus maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </Campo>
        <MensajeError error={anular.error} />
        <Boton grande variante="peligro" className="w-full" disabled={motivo.trim().length < 3 || anular.isPending} onClick={() => anular.mutate()}>
          Anular gasto
        </Boton>
      </div>
    </Modal>
  );
}
