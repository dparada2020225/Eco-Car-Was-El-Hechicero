import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "../api";
import { useAcceso, useModulo, usePuede } from "../sesion";
import type { Catalogo, Cita, Fidelidad, Sugerencia, UsuarioEntrada } from "../tipos";
import { formatoQ } from "../../shared/dinero";
import { esPlacaValida, normalizarPlaca } from "../../shared/placa";
import { Boton, Cargando, Etiqueta, MensajeError, Opcion } from "../componentes/ui";
import { IconoCheck, IconoMas, IconoRepetir } from "../componentes/Iconos";
import { TecladoPlaca } from "../componentes/Teclados";
import { SelectorEntrega } from "../componentes/SelectorEntrega";
import { diaGuatemala } from "../../shared/fechas";
import { FormCliente, ProgresoFidelidad } from "./Clientes";
import { horaBonita } from "./Citas";

/** Con el módulo Clientes: de quién es la placa y cómo va en la promo. */
function PanelCliente({ placa }: { placa: string }) {
  const puedeAgregar = usePuede("editar_clientes");
  const [agregando, setAgregando] = useState(false);
  const datos = useQuery({
    queryKey: ["clientes", "placa", placa],
    queryFn: () =>
      api<{ cliente: { id: number; nombre: string; telefono: string | null; fidelidad: Fidelidad } | null }>(
        `/clientes/por-placa/${encodeURIComponent(placa)}`,
      ),
    enabled: esPlacaValida(placa),
    staleTime: 30_000,
  });
  if (!esPlacaValida(placa) || datos.isLoading) return null;
  const c = datos.data?.cliente;
  return (
    <div className="mt-3 rounded-2xl bg-stone-50 p-3 ring-2 ring-stone-200">
      {c ? (
        <div className="space-y-2">
          <div className="font-extrabold">
            {c.nombre}
            {c.telefono && <span className="ml-2 font-semibold text-stone-600">{c.telefono}</span>}
          </div>
          <ProgresoFidelidad f={c.fidelidad} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-stone-600">Placa sin cliente.</span>
          {puedeAgregar && (
            <Boton variante="claro" onClick={() => setAgregando(true)}>
              <IconoMas tam={18} /> Agregar cliente
            </Boton>
          )}
        </div>
      )}
      {agregando && <FormCliente placaInicial={placa} alCerrar={() => setAgregando(false)} />}
    </div>
  );
}

function usePlacaDiferida(placa: string, ms = 400) {
  const [valor, setValor] = useState(placa);
  useEffect(() => {
    const id = setTimeout(() => setValor(placa), ms);
    return () => clearTimeout(id);
  }, [placa, ms]);
  return valor;
}

/** Nuevo lavado en un solo paso: placa, tipo, servicio, extras, lavador y total. */
export function NuevoLavado() {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const { data: acceso } = useAcceso();
  const [placa, setPlaca] = useState("");
  const [tipoId, setTipoId] = useState<number | null>(null);
  const [principalId, setPrincipalId] = useState<number | null>(null);
  const [extras, setExtras] = useState<number[]>([]);
  const [lavadorId, setLavadorId] = useState<number | null>(acceso?.usuario?.id ?? null);
  const [sugerenciaUsada, setSugerenciaUsada] = useState<string | null>(null);
  const [entrega, setEntrega] = useState<string | null>(null);
  const hoy = diaGuatemala();
  const conClientes = useModulo("clientes");
  const conCitas = useModulo("citas");
  const [params] = useSearchParams();
  const citaId = conCitas ? Number(params.get("cita")) || null : null;
  const cita = useQuery({
    queryKey: ["citas", "una", citaId],
    queryFn: () => api<{ cita: Cita }>(`/citas/${citaId}`),
    enabled: !!citaId,
  });
  const datosCita = cita.data?.cita.estado === "pendiente" ? cita.data.cita : null;
  useEffect(() => {
    if (datosCita?.placa) setPlaca((p) => p || datosCita.placa!);
  }, [datosCita]);

  const catalogo = useQuery({ queryKey: ["catalogo"], queryFn: () => api<Catalogo>("/catalogo") });
  const lavadores = useQuery({ queryKey: ["usuarios-entrada"], queryFn: () => api<UsuarioEntrada[]>("/acceso/usuarios") });

  const placaNormal = normalizarPlaca(placa);
  const placaDiferida = usePlacaDiferida(placaNormal);
  const sugerencia = useQuery({
    queryKey: ["sugerencia", placaDiferida],
    queryFn: () => api<{ sugerencia: Sugerencia | null }>(`/lavados/sugerencia?placa=${encodeURIComponent(placaDiferida)}`),
    enabled: placaDiferida.length >= 4,
    staleTime: 60_000,
  });
  const sug = placaDiferida === placaNormal ? sugerencia.data?.sugerencia : null;

  const precioDe = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const p of catalogo.data?.precios ?? []) mapa.set(`${p.servicioId}-${p.tipoVehiculoId}`, p.precioCentavos);
    return (servicioId: number) => (tipoId ? mapa.get(`${servicioId}-${tipoId}`) : undefined);
  }, [catalogo.data, tipoId]);

  // Al cambiar el tipo de vehículo, se quitan los servicios que no tienen precio para ese tipo
  useEffect(() => {
    if (!tipoId) return;
    if (principalId && precioDe(principalId) === undefined) setPrincipalId(null);
    setExtras((xs) => xs.filter((x) => precioDe(x) !== undefined));
  }, [tipoId, precioDe, principalId]);

  // Sugerencia: si la placa ya vino y todavía no se ha elegido nada, se precarga su último servicio
  function aplicarSugerencia(s: Sugerencia) {
    const servs = catalogo.data?.servicios ?? [];
    setTipoId(s.tipoVehiculoId);
    setPrincipalId(s.servicioIds.find((id) => servs.find((x) => x.id === id)?.tipo === "principal") ?? null);
    setExtras(s.servicioIds.filter((id) => servs.find((x) => x.id === id)?.tipo === "extra"));
    setSugerenciaUsada(s.placa);
  }
  useEffect(() => {
    if (sug && sugerenciaUsada !== sug.placa && !tipoId && !principalId && extras.length === 0 && catalogo.data) {
      aplicarSugerencia(sug);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sug, catalogo.data]);

  const seleccion = [principalId, ...extras].filter((x): x is number => x !== null);
  const total = seleccion.reduce((s, id) => s + (precioDe(id) ?? 0), 0);
  const listo = placaNormal.length >= 3 && tipoId !== null && seleccion.length > 0;

  const registrar = useMutation({
    mutationFn: () =>
      post("/lavados", {
        placa: placaNormal,
        tipoVehiculoId: tipoId,
        servicioIds: seleccion,
        lavadorId,
        entregaPrometida: entrega,
        ...(datosCita && { citaId: datosCita.id }),
      }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["tablero"] });
      cliente.invalidateQueries({ queryKey: ["citas"] });
      navegar("/", { replace: true });
    },
  });

  if (catalogo.isLoading) return <Cargando />;
  if (catalogo.error) return <div className="p-6"><MensajeError error={catalogo.error} /></div>;
  const cat = catalogo.data!;
  const principales = cat.servicios.filter((s) => s.tipo === "principal");
  const listaExtras = cat.servicios.filter((s) => s.tipo === "extra");

  return (
    <div className="grid gap-4 p-3 sm:p-4 lg:h-full lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Placa */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-black sm:text-3xl">Nuevo lavado</h1>
          <Boton variante="claro" onClick={() => navegar("/")}>
            Cancelar
          </Boton>
        </div>
        {datosCita && (
          <div className="rounded-2xl bg-secundario-50 p-3 font-bold text-secundario-900 ring-2 ring-secundario-200">
            Cita de las {horaBonita(datosCita.hora)}: {datosCita.nombre}
            {datosCita.servicio ? ` · ${datosCita.servicio}` : ""}
            {datosCita.notas && <div className="text-sm font-normal">{datosCita.notas}</div>}
          </div>
        )}
        <div className="rounded-3xl bg-white p-4 shadow-sm ring-2 ring-stone-200">
          <Etiqueta>Placa</Etiqueta>
          <div className="flex min-h-20 items-center justify-center rounded-2xl border-4 border-secundario-800 bg-stone-50 font-mono text-4xl font-black tracking-widest break-all sm:text-5xl">
            {placa || <span className="font-sans text-2xl font-bold tracking-normal text-stone-500">Ej. P-123ABC</span>}
          </div>
          {sug && (
            <div className="mt-3 rounded-2xl bg-secundario-50 p-3 ring-2 ring-secundario-200">
              <div className="font-bold text-secundario-900">
                <IconoRepetir className="mr-1.5 inline-block -translate-y-0.5" />
                Ya vino {sug.visitas} {sug.visitas === 1 ? "vez" : "veces"}. Último: {sug.tipoVehiculoNombre} ·{" "}
                {sug.nombres.join(" + ")} ({formatoQ(sug.totalCentavos)})
              </div>
              {sugerenciaUsada === sug.placa ? (
                <div className="text-sm text-secundario-700">Se cargó su último servicio. Cámbialo si pide otra cosa.</div>
              ) : (
                <Boton variante="secundario" className="mt-2" onClick={() => aplicarSugerencia(sug)}>
                  Repetir último servicio
                </Boton>
              )}
            </div>
          )}
          {conClientes && placaDiferida === placaNormal && <PanelCliente placa={placaNormal} />}
        </div>
        <TecladoPlaca
          alTocar={(t) => setPlaca((p) => (p.length < 12 ? p + t : p))}
          alBorrar={() => setPlaca((p) => p.slice(0, -1).replace(/-$/, ""))}
          alLimpiar={() => setPlaca("")}
          alPrefijo={(pre) => setPlaca(`${pre}-${placa.replace(/^[A-Z]{1,2}-/, "")}`)}
        />
      </section>

      {/* Servicio */}
      <section className="flex flex-col gap-3 pb-2 lg:min-h-0 lg:overflow-y-auto">
        <div>
          <Etiqueta>Tipo de vehículo</Etiqueta>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {cat.tiposVehiculo.map((t) => (
              <Opcion key={t.id} activa={tipoId === t.id} onClick={() => setTipoId(t.id)}>
                {t.nombre}
              </Opcion>
            ))}
          </div>
        </div>
        <div>
          <Etiqueta>Lavado</Etiqueta>
          <div className="grid grid-cols-2 gap-2">
            {principales.map((s) => {
              const precio = precioDe(s.id);
              return (
                <Opcion
                  key={s.id}
                  activa={principalId === s.id}
                  disabled={!tipoId || precio === undefined}
                  onClick={() => setPrincipalId(principalId === s.id ? null : s.id)}
                >
                  {s.nombre}
                  <span className="tabular text-base font-semibold opacity-80">
                    {precio !== undefined ? formatoQ(precio) : tipoId ? "No aplica" : "Elige el vehículo"}
                  </span>
                </Opcion>
              );
            })}
          </div>
        </div>
        {listaExtras.length > 0 && (
          <div>
            <Etiqueta>Extras</Etiqueta>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {listaExtras.map((s) => {
                const precio = precioDe(s.id);
                const activa = extras.includes(s.id);
                return (
                  <Opcion
                    key={s.id}
                    activa={activa}
                    disabled={!tipoId || precio === undefined}
                    onClick={() => setExtras((xs) => (activa ? xs.filter((x) => x !== s.id) : [...xs, s.id]))}
                  >
                    <span className="flex items-center gap-1">
                      {activa ? <IconoCheck /> : <IconoMas tam={18} />}
                      {s.nombre}
                    </span>
                    <span className="tabular text-base font-semibold opacity-80">
                      {precio !== undefined ? formatoQ(precio) : tipoId ? "No aplica" : "—"}
                    </span>
                  </Opcion>
                );
              })}
            </div>
          </div>
        )}
        <div>
          <Etiqueta>¿Para cuándo?</Etiqueta>
          <SelectorEntrega valor={entrega} hoy={hoy} alCambiar={setEntrega} />
        </div>
        <div>
          <Etiqueta>¿Quién lo lava?</Etiqueta>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {lavadores.data?.map((u) => (
              <Opcion key={u.id} activa={lavadorId === u.id} onClick={() => setLavadorId(lavadorId === u.id ? null : u.id)}>
                {u.nombre}
              </Opcion>
            ))}
          </div>
        </div>

        <div className="sticky bottom-0 z-10 mt-auto flex flex-wrap items-center gap-3 rounded-3xl bg-secundario-800 p-3 text-white shadow-lg sm:gap-4 sm:p-4 lg:static lg:shadow-none">
          <div className="flex-1">
            <div className="text-secundario-200">Total</div>
            <div className="tabular text-4xl font-black whitespace-nowrap sm:text-5xl">{formatoQ(total)}</div>
          </div>
          <Boton grande className="w-full sm:w-auto sm:min-w-72" disabled={!listo || registrar.isPending} onClick={() => registrar.mutate()}>
            {registrar.isPending ? "Guardando…" : "Registrar lavado"}
          </Boton>
        </div>
        <MensajeError error={registrar.error} />
      </section>
    </div>
  );
}
