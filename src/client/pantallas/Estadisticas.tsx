import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { formatoQ } from "../../shared/dinero";
import { diaCorto } from "../../shared/fechas";
import { Cargando, Etiqueta, MensajeError, Opcion } from "../componentes/ui";
import { Encabezado, Vacio } from "../componentes/campos";

interface Periodo {
  ingresosCentavos: number;
  numLavados: number;
  ticketPromedioCentavos: number;
}
interface VistaEstadisticas {
  desde: string;
  hasta: string;
  actual: Periodo & { dias: { dia: string; ingresosCentavos: number; numLavados: number }[] };
  anterior: Periodo & { desde: string; hasta: string };
  servicios: { nombre: string; cantidad: number; totalCentavos: number }[];
  horas: { hora: number; cantidad: number }[];
  semana: { diaSemana: number; cantidad: number }[];
  vehiculos: { nombre: string; cantidad: number }[];
}

const DIAS_SEMANA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/** Cambio contra el periodo anterior: "+12 %" en verde, "−5 %" en rojo. */
function Cambio({ actual, anterior, alReves }: { actual: number; anterior: number; alReves?: boolean }) {
  if (anterior === 0) return <span className="text-sm text-stone-500">sin datos antes</span>;
  const pct = Math.round(((actual - anterior) / anterior) * 100);
  const bueno = alReves ? pct <= 0 : pct >= 0;
  return (
    <span className={`text-sm font-bold ${pct === 0 ? "text-stone-500" : bueno ? "text-primario-700" : "text-red-600"}`}>
      {pct > 0 ? "+" : pct < 0 ? "−" : ""}
      {Math.abs(pct)} % que antes
    </span>
  );
}

function Tarjeta({ titulo, valor, children }: { titulo: string; valor: string; children?: ReactNode }) {
  return (
    <div className="rounded-3xl bg-superficie p-4 ring-2 ring-stone-200">
      <div className="text-sm font-bold text-stone-500">{titulo}</div>
      <div className="text-2xl font-black whitespace-nowrap tabular-nums sm:text-3xl">{valor}</div>
      {children}
    </div>
  );
}

/**
 * Columnas verticales de una sola serie: barra delgada con punta redondeada,
 * tooltip al pasar o tocar, y etiqueta del eje abajo (solo algunas si son muchas).
 */
function Columnas({
  datos,
  formato,
  cadaEtiqueta = 1,
  alto = 160,
}: {
  /** etiqueta: la del globo; eje: la de abajo (más corta), si no es la misma */
  datos: { etiqueta: string; eje?: string; valor: number; detalle?: string }[];
  formato: (n: number) => string;
  cadaEtiqueta?: number;
  alto?: number;
}) {
  const [activo, setActivo] = useState<number | null>(null);
  const max = Math.max(1, ...datos.map((d) => d.valor));
  return (
    <div>
      <div className="relative flex items-end gap-0.5 border-b border-stone-300" style={{ height: alto }} onMouseLeave={() => setActivo(null)}>
        {datos.map((d, i) => (
          <button
            key={i}
            type="button"
            aria-label={`${d.etiqueta}: ${formato(d.valor)}`}
            onMouseEnter={() => setActivo(i)}
            onFocus={() => setActivo(i)}
            onClick={() => setActivo(i)}
            className="group relative flex h-full min-w-0 flex-1 items-end justify-center"
          >
            <span
              className={`block w-full max-w-7 rounded-t transition-colors ${activo === i ? "bg-primario-700" : "bg-primario-500"}`}
              style={{ height: d.valor ? `${Math.max(2, (d.valor / max) * 100)}%` : 0 }}
            />
          </button>
        ))}
        {activo !== null && datos[activo] && (
          <div
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-carbon-900 px-3 py-1.5 text-center text-sm whitespace-nowrap text-white shadow-lg"
            style={{ left: `${((activo + 0.5) / datos.length) * 100}%` }}
          >
            <div className="font-bold">{datos[activo].etiqueta}</div>
            <div className="tabular-nums">{formato(datos[activo].valor)}</div>
            {datos[activo].detalle && <div className="text-xs text-stone-300">{datos[activo].detalle}</div>}
          </div>
        )}
      </div>
      <div className="mt-1 flex h-4 gap-0.5" aria-hidden="true">
        {datos.map((d, i) => (
          <span key={i} className="relative min-w-0 flex-1">
            {i % cadaEtiqueta === 0 && (
              <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-xs text-stone-500">{d.eje ?? d.etiqueta}</span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Lista de barras horizontales con nombre y número (sirve también de tabla). */
function Barras({ datos }: { datos: { nombre: string; valor: number; texto: string }[] }) {
  const max = Math.max(1, ...datos.map((d) => d.valor));
  return (
    <ul className="space-y-2">
      {datos.map((d) => (
        <li key={d.nombre}>
          <div className="flex justify-between gap-2 text-base">
            <span className="truncate font-bold">{d.nombre}</span>
            <span className="shrink-0 tabular-nums text-stone-700">{d.texto}</span>
          </div>
          <div className="h-2.5 rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-secundario-500" style={{ width: `${Math.max(2, (d.valor / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Estadisticas() {
  const [dias, setDias] = useState(30);
  const datos = useQuery({
    queryKey: ["estadisticas", dias],
    queryFn: () => api<VistaEstadisticas>(`/estadisticas?dias=${dias}`),
    placeholderData: (p) => p,
  });
  const d = datos.data;
  // De 6 a. m. a 6 p. m., y más si hubo carros antes o después: ninguno se queda fuera
  const conCarros = (d?.horas ?? []).filter((x) => x.cantidad > 0).map((x) => x.hora);
  const primera = Math.min(6, ...conCarros);
  const ultima = Math.max(18, ...conCarros);
  const horasCompletas = Array.from({ length: ultima - primera + 1 }, (_, i) => i + primera).map((h) => ({
    etiqueta: `${h % 12 || 12}${h < 12 ? "a" : "p"}`,
    valor: d?.horas.find((x) => x.hora === h)?.cantidad ?? 0,
  }));
  const semana = [1, 2, 3, 4, 5, 6, 0].map((n) => ({ etiqueta: DIAS_SEMANA[n] ?? "", valor: d?.semana.find((x) => x.diaSemana === n)?.cantidad ?? 0 }));

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-4">
      <Encabezado titulo="Estadísticas">
        <div className="flex gap-2">
          {[7, 30, 90].map((n) => (
            <Opcion key={n} activa={dias === n} onClick={() => setDias(n)}>
              {n} días
            </Opcion>
          ))}
        </div>
      </Encabezado>
      {datos.isLoading && <Cargando />}
      <MensajeError error={datos.error} />
      {d && (
        <>
          <p className="text-base text-stone-600">
            Del {diaCorto(d.desde)} al {diaCorto(d.hasta)}, comparado con los {dias} días anteriores.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Tarjeta titulo="Entró" valor={formatoQ(d.actual.ingresosCentavos)}>
              <Cambio actual={d.actual.ingresosCentavos} anterior={d.anterior.ingresosCentavos} />
            </Tarjeta>
            <Tarjeta titulo="Lavados" valor={String(d.actual.numLavados)}>
              <Cambio actual={d.actual.numLavados} anterior={d.anterior.numLavados} />
            </Tarjeta>
            <Tarjeta titulo="Promedio por lavado" valor={formatoQ(d.actual.ticketPromedioCentavos)}>
              <Cambio actual={d.actual.ticketPromedioCentavos} anterior={d.anterior.ticketPromedioCentavos} />
            </Tarjeta>
          </div>

          {d.actual.numLavados === 0 ? (
            <Vacio>Todavía no hay lavados cobrados en estos días.</Vacio>
          ) : (
            <>
              <section className="rounded-3xl bg-superficie p-4 ring-2 ring-stone-200">
                <Etiqueta>Lo que entró cada día</Etiqueta>
                <Columnas
                  datos={d.actual.dias.map((x) => ({
                    etiqueta: diaCorto(x.dia),
                    eje: dias <= 7 ? diaCorto(x.dia).split(" ").slice(0, 2).join(" ") : String(Number(x.dia.slice(8))),
                    valor: x.ingresosCentavos,
                    detalle: `${x.numLavados} lavados`,
                  }))}
                  formato={formatoQ}
                  cadaEtiqueta={dias <= 7 ? 1 : dias <= 30 ? 5 : 15}
                />
              </section>
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-3xl bg-superficie p-4 ring-2 ring-stone-200">
                  <Etiqueta>A qué hora llegan</Etiqueta>
                  <Columnas datos={horasCompletas} formato={(n) => `${n} carros`} cadaEtiqueta={2} alto={130} />
                </section>
                <section className="rounded-3xl bg-superficie p-4 ring-2 ring-stone-200">
                  <Etiqueta>Qué días hay más trabajo</Etiqueta>
                  <Columnas datos={semana} formato={(n) => `${n} carros`} alto={130} />
                </section>
                <section className="rounded-3xl bg-superficie p-4 ring-2 ring-stone-200">
                  <Etiqueta>Lo que más se vende</Etiqueta>
                  <Barras datos={d.servicios.map((s) => ({ nombre: s.nombre, valor: s.cantidad, texto: `${s.cantidad} · ${formatoQ(s.totalCentavos)}` }))} />
                </section>
                <section className="rounded-3xl bg-superficie p-4 ring-2 ring-stone-200">
                  <Etiqueta>Tipos de vehículo</Etiqueta>
                  <Barras datos={d.vehiculos.map((v) => ({ nombre: v.nombre, valor: v.cantidad, texto: String(v.cantidad) }))} />
                </section>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
