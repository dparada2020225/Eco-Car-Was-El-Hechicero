import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { formatearQ } from "../../shared/dinero";
import { fechaHoraGT } from "../../shared/fechas";
import { esPlacaValida, normalizarPlaca } from "../../shared/placa";
import type { Lavado } from "../../shared/tipos";
import { api, mensajeError } from "../api";
import { useAviso } from "../componentes/Aviso";
import { useCatalogo, useUsuario } from "../datos";
import { Cargando } from "../App";

// Prefijos comunes de placas en Guatemala
const PREFIJOS = ["P", "M", "C", "A", "U", "O", "TC"];

export function NuevoLavado() {
  const navegar = useNavigate();
  const qc = useQueryClient();
  const aviso = useAviso();
  const usuario = useUsuario();
  const { data: cat, isPending } = useCatalogo();

  const [placa, setPlaca] = useState("");
  const [tipoId, setTipoId] = useState<number | null>(null);
  const [principalId, setPrincipalId] = useState<number | null>(null);
  const [extras, setExtras] = useState<number[]>([]);
  const [lavadorId, setLavadorId] = useState<number>(usuario.id);
  const [notas, setNotas] = useState("");
  const [sugerenciaUsada, setSugerenciaUsada] = useState(false);

  const placaNorm = normalizarPlaca(placa);
  const [placaBuscar, setPlacaBuscar] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setPlacaBuscar(placaNorm), 400);
    return () => clearTimeout(t);
  }, [placaNorm]);

  const { data: historialPlaca } = useQuery({
    queryKey: ["placa", placaBuscar],
    queryFn: () => api<{ ultimo: Lavado | null; visitas: number }>(`/lavados/placa/${encodeURIComponent(placaBuscar)}`),
    enabled: esPlacaValida(placaBuscar),
  });

  useEffect(() => setSugerenciaUsada(false), [placaBuscar]);

  const tipos = cat?.tipos.filter((t) => t.activo) ?? [];
  const principales = cat?.servicios.filter((s) => s.activo && s.categoria === "principal") ?? [];
  const adicionales = cat?.servicios.filter((s) => s.activo && s.categoria === "extra") ?? [];
  const precio = (servicioId: number) => (tipoId ? cat?.precios[servicioId]?.[tipoId] : undefined);

  // Si cambia el tipo y un servicio ya no tiene precio, se quita
  useEffect(() => {
    if (!tipoId || !cat) return;
    if (principalId && precio(principalId) === undefined) setPrincipalId(null);
    setExtras((x) => x.filter((id) => precio(id) !== undefined));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoId]);

  const seleccion = [principalId, ...extras].filter((x): x is number => x !== null);
  const total = useMemo(
    () => seleccion.reduce((s, id) => s + (precio(id) ?? 0), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seleccion.join(","), tipoId, cat],
  );

  const usarSugerencia = (l: Lavado) => {
    const activos = new Set(cat?.servicios.filter((s) => s.activo).map((s) => s.id));
    if (tipos.some((t) => t.id === l.tipoVehiculoId)) setTipoId(l.tipoVehiculoId);
    const ids = l.items.map((i) => i.servicioId).filter((id): id is number => id !== null && activos.has(id));
    setPrincipalId(ids.find((id) => principales.some((p) => p.id === id)) ?? null);
    setExtras(ids.filter((id) => adicionales.some((a) => a.id === id)));
    setSugerenciaUsada(true);
  };

  const registrar = useMutation({
    mutationFn: () =>
      api<{ lavado: Lavado }>("/lavados", {
        cuerpo: { placa: placaNorm, tipoVehiculoId: tipoId, servicioIds: seleccion, lavadorId, notas: notas || undefined },
      }),
    onSuccess: ({ lavado }) => {
      qc.invalidateQueries({ queryKey: ["tablero"] });
      aviso({ tipo: "ok", texto: `${lavado.placa} registrado · ${formatearQ(lavado.totalCentavos)}` });
      navegar("/");
    },
  });

  if (isPending || !cat) return <Cargando />;

  const listo = esPlacaValida(placaNorm) && tipoId !== null && seleccion.length > 0 && lavadorId;
  const ultimo = historialPlaca?.ultimo;

  return (
    <div className="grid h-full grid-cols-[1fr_22rem] gap-4 p-4">
      <div className="min-h-0 space-y-5 overflow-y-auto pb-6">
        <section className="tarjeta">
          <span className="etiqueta">Placa</span>
          <div className="flex gap-3">
            <input
              className="campo h-16 flex-1 font-mono text-3xl font-black tracking-widest uppercase"
              value={placa}
              onChange={(e) => setPlaca(e.target.value.toUpperCase())}
              placeholder="P123ABC"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={14}
              autoFocus
            />
            {placa && (
              <button className="btn-secundario h-16" onClick={() => setPlaca("")}>
                Borrar
              </button>
            )}
          </div>
          {!placa && (
            <div className="mt-3 flex flex-wrap gap-2">
              {PREFIJOS.map((p) => (
                <button key={p} className="btn-secundario min-w-16 font-mono" onClick={() => setPlaca(p)}>
                  {p}
                </button>
              ))}
            </div>
          )}
          {ultimo && !sugerenciaUsada && (
            <div className="mt-3 flex items-center gap-4 rounded-2xl bg-agua-50 p-4">
              <div className="flex-1">
                <div className="font-bold text-agua-900">
                  Ya vino {historialPlaca!.visitas} {historialPlaca!.visitas === 1 ? "vez" : "veces"}. Último:
                </div>
                <div className="text-lg">
                  {ultimo.tipoVehiculo} · {ultimo.items.map((i) => i.nombre).join(" + ")}
                </div>
                <div className="text-sm text-slate-500">{fechaHoraGT(ultimo.creadoEn)}</div>
              </div>
              <button className="btn-primario" onClick={() => usarSugerencia(ultimo)}>
                Usar lo mismo
              </button>
            </div>
          )}
        </section>

        <section className="tarjeta">
          <span className="etiqueta">Tipo de vehículo</span>
          <div className="grid grid-cols-4 gap-3">
            {tipos.map((t) => (
              <button key={t.id} className="opcion" aria-pressed={tipoId === t.id} onClick={() => setTipoId(t.id)}>
                {t.nombre}
              </button>
            ))}
          </div>
        </section>

        <section className="tarjeta">
          <span className="etiqueta">Servicio</span>
          <div className="grid grid-cols-3 gap-3">
            {principales.map((s) => {
              const p = precio(s.id);
              return (
                <button
                  key={s.id}
                  className="opcion min-h-20"
                  aria-pressed={principalId === s.id}
                  disabled={!tipoId || p === undefined}
                  onClick={() => setPrincipalId(principalId === s.id ? null : s.id)}
                >
                  {s.nombre}
                  <span className="text-base font-normal opacity-80">{p !== undefined ? formatearQ(p) : tipoId ? "Sin precio" : "—"}</span>
                </button>
              );
            })}
          </div>
          <span className="etiqueta mt-5">Extras</span>
          <div className="grid grid-cols-3 gap-3">
            {adicionales.map((s) => {
              const p = precio(s.id);
              const marcado = extras.includes(s.id);
              return (
                <button
                  key={s.id}
                  className="opcion"
                  aria-pressed={marcado}
                  disabled={!tipoId || p === undefined}
                  onClick={() => setExtras(marcado ? extras.filter((x) => x !== s.id) : [...extras, s.id])}
                >
                  {marcado ? "✓ " : "+ "}
                  {s.nombre}
                  <span className="text-base font-normal opacity-80">{p !== undefined ? formatearQ(p) : tipoId ? "Sin precio" : "—"}</span>
                </button>
              );
            })}
          </div>
          {!tipoId && <p className="mt-3 text-slate-500">Primero escoge el tipo de vehículo para ver los precios.</p>}
        </section>

        <section className="tarjeta">
          <span className="etiqueta">¿Quién lo lava?</span>
          <div className="grid grid-cols-4 gap-3">
            {cat.lavadores.map((u) => (
              <button key={u.id} className="opcion" aria-pressed={lavadorId === u.id} onClick={() => setLavadorId(u.id)}>
                {u.nombre}
              </button>
            ))}
          </div>
          <label className="mt-5 block">
            <span className="etiqueta">Notas (opcional)</span>
            <input
              className="campo"
              value={notas}
              maxLength={300}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej.: rayón en la puerta, cliente espera"
            />
          </label>
        </section>
      </div>

      <aside className="tarjeta flex flex-col gap-4">
        <h2 className="text-2xl font-bold">Resumen</h2>
        <div className="font-mono text-3xl font-black">{placaNorm || "—"}</div>
        <div className="text-lg text-slate-600">{tipos.find((t) => t.id === tipoId)?.nombre ?? "Sin tipo"}</div>
        <ul className="flex-1 space-y-1 text-lg">
          {seleccion.map((id) => (
            <li key={id} className="flex justify-between">
              <span>{cat.servicios.find((s) => s.id === id)?.nombre}</span>
              <span>{formatearQ(precio(id) ?? 0)}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-end justify-between border-t-2 border-slate-200 pt-3">
          <span className="text-xl font-semibold">Total</span>
          <span className="text-5xl font-black text-agua-900">{formatearQ(total)}</span>
        </div>
        {registrar.error && <p className="rounded-xl bg-red-50 p-3 font-semibold text-red-700">{mensajeError(registrar.error)}</p>}
        <button className="btn-primario h-20 text-2xl" disabled={!listo || registrar.isPending} onClick={() => registrar.mutate()}>
          {registrar.isPending ? "Guardando…" : "Registrar lavado"}
        </button>
        <button className="btn-secundario" onClick={() => navegar("/")}>
          Cancelar
        </button>
      </aside>
    </div>
  );
}
