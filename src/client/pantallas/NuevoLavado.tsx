import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "../api";
import { useAcceso, useModulo, usePuede } from "../sesion";
import type { Catalogo, Cita, Sugerencia, UsuarioEntrada } from "../tipos";
import { formatoQ } from "../../shared/dinero";
import { esPlacaDeGuatemala, esPlacaValida, normalizarPlaca, partesPlaca } from "../../shared/placa";
import { Placa } from "../componentes/Placa";
import { Boton, Cargando, Etiqueta, MensajeError, Opcion } from "../componentes/ui";
import { IconoCheck, IconoMas, IconoRepetir } from "../componentes/Iconos";
import { TecladoPlaca } from "../componentes/Teclados";
import { SelectorEntrega } from "../componentes/SelectorEntrega";
import { diaGuatemala } from "../../shared/fechas";
import { FormCliente } from "./Clientes";
import { horaBonita } from "./Citas";

/** Con el módulo Clientes: de quién es la placa. */
function PanelCliente({ placa }: { placa: string }) {
  const puedeAgregar = usePuede("editar_clientes");
  const [agregando, setAgregando] = useState(false);
  const datos = useQuery({
    queryKey: ["clientes", "placa", placa],
    queryFn: () =>
      api<{ cliente: { id: number; nombre: string; telefono: string | null } | null }>(
        `/clientes/por-placa/${encodeURIComponent(placa)}`,
      ),
    enabled: esPlacaValida(placa),
    staleTime: 30_000,
  });
  if (!esPlacaValida(placa) || datos.isLoading) return null;
  const c = datos.data?.cliente;
  return (
    <div className="rounded-2xl bg-stone-50 p-3 ring-2 ring-stone-200">
      {c ? (
        <div className="font-extrabold">
          {c.nombre}
          {c.telefono && <span className="ml-2 font-semibold text-stone-600">{c.telefono}</span>}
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
  const faltan = [placaNormal.length < 3 && "placa", tipoId === null && "vehículo", seleccion.length === 0 && "lavado"].filter(Boolean);
  const listo = faltan.length === 0;
  // Una placa que no parece de Guatemala casi siempre es un dedazo: se pregunta una vez, por si es de otro país
  const [placaConfirmada, setPlacaConfirmada] = useState("");
  const preguntarPlaca = listo && !esPlacaDeGuatemala(placaNormal) && placaConfirmada !== placaNormal;

  const registrar = useMutation({
    mutationFn: () =>
      post<{ id: number }>("/lavados", {
        placa: placaNormal,
        tipoVehiculoId: tipoId,
        servicioIds: seleccion,
        lavadorId,
        entregaPrometida: entrega,
        ...(datosCita && { citaId: datosCita.id }),
      }),
    onSuccess: (r) => {
      cliente.invalidateQueries({ queryKey: ["tablero"] });
      cliente.invalidateQueries({ queryKey: ["citas"] });
      // El tablero lo busca y lo resalta para que se vea dónde quedó
      navegar("/", { replace: true, state: { recien: r.id } });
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
      <section className="flex flex-col gap-3 lg:-m-1 lg:min-h-0 lg:overflow-y-auto lg:p-1">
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
        <div>
          <div className="flex min-h-28 items-center justify-center py-1 lg:min-h-34" role="status" aria-label={placa ? `Placa ${placa}` : "Escribe la placa"}>
            <Placa placa={placa || "P-123ABC"} ejemplo={!placa} className="text-6xl lg:text-7xl" />
          </div>
        </div>
        <TecladoPlaca
          alTocar={(t) => setPlaca((p) => (normalizarPlaca(p).length < 9 ? p + t : p))}
          alBorrar={() => setPlaca((p) => p.slice(0, -1).replace(/-$/, ""))}
          alLimpiar={() => setPlaca("")}
          prefijo={partesPlaca(placa).prefijo}
          alPrefijo={(pre) => {
            setPlaca(`${pre}-${placa.replace(/^[A-Z]{1,2}-/, "")}`);
            const moto = pre === "M" && cat.tiposVehiculo.find((t) => /moto/i.test(t.nombre));
            if (moto && !tipoId) setTipoId(moto.id);
          }}
        />
      </section>

      {/* Servicio */}
      {/* El margen negativo deja lugar a los bordes de los botones: sin él se cortan al hacer scroll */}
      <section className="flex flex-col gap-3 lg:-mx-1 lg:-mt-1 lg:min-h-0 lg:overflow-y-auto lg:px-1 lg:pt-1">
        {/* Lo que se sabe de la placa va aquí, no sobre el teclado: ahí movía las teclas mientras se escribe */}
          {sug && (
            <div className="rounded-2xl bg-secundario-50 p-3 ring-2 ring-secundario-200">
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
          <Etiqueta>¿Quién lo lava?</Etiqueta>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {lavadores.data?.map((u) => (
              <Opcion key={u.id} activa={lavadorId === u.id} onClick={() => setLavadorId(lavadorId === u.id ? null : u.id)}>
                {u.nombre}
              </Opcion>
            ))}
          </div>
        </div>
        <div>
          <Etiqueta>¿Para cuándo?</Etiqueta>
          <SelectorEntrega valor={entrega} hoy={hoy} alCambiar={setEntrega} />
        </div>

        <MensajeError error={registrar.error} />
        {/* En el teléfono es una barra delgada pegada abajo, para no tapar el formulario */}
        <div className="sticky bottom-0 z-10 mt-auto space-y-2">
        {preguntarPlaca && (
          <p role="status" className="rounded-2xl bg-amber-50 p-3 text-base font-bold text-amber-900 ring-2 ring-amber-200">
            La placa {placaNormal} no tiene la forma de las de Guatemala (P 123ABC). Revísala; si está bien, toca «Sí, registrar».
          </p>
        )}
        <div className="flex items-center gap-3 bg-carbon-800 px-4 pt-2.5 text-white max-sm:-mx-3 max-sm:-mb-3 [padding-bottom:max(0.625rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:px-5 sm:py-3">
          <div className="flex-1 sm:flex sm:items-baseline sm:gap-3">
            <div className="text-sm font-bold text-carbon-200 sm:text-lg">{listo ? "Total" : `Falta: ${faltan.join(", ")}`}</div>
            {(listo || total > 0) && <div className="tabular text-2xl leading-tight font-black whitespace-nowrap sm:text-4xl">{formatoQ(total)}</div>}
          </div>
          <Boton variante="blanco" className="min-h-14 font-black sm:text-xl" disabled={!listo || registrar.isPending} onClick={() => { setPlacaConfirmada(placaNormal); registrar.mutate(); }}>
            {registrar.isPending ? "Guardando…" : preguntarPlaca ? "Sí, registrar" : <span>Registrar<span className="max-sm:hidden"> lavado</span></span>}
          </Boton>
        </div>
        </div>
      </section>
    </div>
  );
}
