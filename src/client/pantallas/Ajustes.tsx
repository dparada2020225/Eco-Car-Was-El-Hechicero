import { Fragment, useState } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, patch, post, put } from "../api";
import { useAcceso, useModulo, usePuede } from "../sesion";
import { DosPasos } from "./DosPasos";
import { AjustesNegocio, AjustesWhatsapp } from "./AjustesModulos";
import type { Catalogo, EstadoRespaldo, Servicio, TipoVehiculo, UsuarioAdmin } from "../tipos";
import { aCentavos, formatoQ } from "../../shared/dinero";
import { fechaHoraGuatemala } from "../../shared/fechas";
import { NOMBRE_ROL, type Rol } from "../../shared/permisos";
import { Boton, Cargando, Etiqueta, MensajeError, Modal, Opcion } from "../componentes/ui";
import { agregarAMonto, TecladoNumerico } from "../componentes/Teclados";
import { IconoCandado, IconoCheck, IconoX } from "../componentes/Iconos";
import { cuenta } from "../../shared/texto";

type Pestana = "catalogo" | "tipos" | "usuarios" | "negocio" | "whatsapp" | "respaldo" | "tablet";

const campo =
  "min-h-12 w-full rounded-2xl border-2 border-stone-300 bg-superficie px-4 text-lg focus:border-primario-500 focus:outline-none";

export function Ajustes() {
  const [pestana, setPestana] = useState<Pestana>("catalogo");
  const editarNegocio = usePuede("editar_negocio");
  const conWhatsapp = useModulo("whatsapp");
  const conRespaldo = useModulo("respaldo");
  const PESTANAS: [Pestana, string][] = [
    ["catalogo", "Catálogo y precios"],
    ["tipos", "Tipos de vehículo"],
    ["usuarios", "Colaboradores y PIN"],
    ...(editarNegocio ? [["negocio", "Negocio y página"] as [Pestana, string]] : []),
    ...(editarNegocio && conWhatsapp ? [["whatsapp", "Mensaje de WhatsApp"] as [Pestana, string]] : []),
    ...(conRespaldo ? [["respaldo", "Respaldo"] as [Pestana, string]] : []),
    ["tablet", "Esta tablet"],
  ];
  const visible = PESTANAS.some(([id]) => id === pestana) ? pestana : "catalogo";
  return (
    <div className="flex flex-col lg:h-full lg:flex-row">
      <nav className="flex shrink-0 gap-2 overflow-x-auto border-b border-stone-200 bg-superficie p-2 lg:w-64 lg:flex-col lg:overflow-visible lg:border-r lg:border-b-0 lg:p-3">
        <h1 className="hidden px-2 py-1 text-2xl font-black lg:block">Ajustes</h1>
        {PESTANAS.map(([id, nombre]) => (
          <button
            key={id}
            type="button"
            onClick={() => setPestana(id)}
            className={`presionable min-h-12 shrink-0 rounded-2xl px-4 text-left text-base font-bold whitespace-nowrap lg:min-h-14 lg:text-lg ${
              visible === id ? "bg-carbon-700 text-white" : "text-stone-700 hover:bg-stone-100"
            }`}
          >
            {nombre}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 p-3 sm:p-4 lg:overflow-y-auto">
        {visible === "catalogo" && <CatalogoPrecios />}
        {visible === "tipos" && <TiposVehiculo />}
        {visible === "usuarios" && <Usuarios />}
        {visible === "negocio" && <AjustesNegocio />}
        {visible === "whatsapp" && <AjustesWhatsapp />}
        {visible === "respaldo" && <Respaldo />}
        {visible === "tablet" && <EstaTablet />}
      </div>
    </div>
  );
}

function useCatalogoCompleto() {
  return useQuery({ queryKey: ["catalogo", "todos"], queryFn: () => api<Catalogo>("/catalogo?todos=1") });
}

function useRefrescarCatalogo() {
  const cliente = useQueryClient();
  return () => cliente.invalidateQueries({ queryKey: ["catalogo"] });
}

/* ---------------- Catálogo y precios ---------------- */

function CatalogoPrecios() {
  const catalogo = useCatalogoCompleto();
  const refrescar = useRefrescarCatalogo();
  const [editando, setEditando] = useState<{ servicio: Servicio; tipo: TipoVehiculo; actual: number | undefined } | null>(null);
  const [nuevo, setNuevo] = useState<{ nombre: string; tipo: "principal" | "extra" } | null>(null);

  const cambiarServicio = useMutation({
    mutationFn: ({ id, ...datos }: Partial<Servicio> & { id: number }) => patch(`/catalogo/servicios/${id}`, datos),
    onSuccess: refrescar,
  });
  const crearServicio = useMutation({
    mutationFn: () => post("/catalogo/servicios", nuevo),
    onSuccess: () => {
      refrescar();
      setNuevo(null);
    },
  });
  const confirmarEjemplo = useMutation({ mutationFn: () => post("/catalogo/precios/confirmar-ejemplo"), onSuccess: refrescar });

  if (catalogo.isLoading) return <Cargando />;
  if (catalogo.error) return <MensajeError error={catalogo.error} />;
  const { servicios, tiposVehiculo, precios } = catalogo.data!;
  const tipos = tiposVehiculo.filter((t) => t.activo);
  const precio = (s: number, t: number) => precios.find((p) => p.servicioId === s && p.tipoVehiculoId === t);
  const hayEjemplo = precios.some((p) => p.esEjemplo);

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-black">Catálogo y precios</h2>
      {hayEjemplo && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 text-base text-amber-900 ring-2 ring-amber-200 sm:gap-4 sm:text-lg">
          <span className="min-w-60 flex-1">
            Los precios marcados con <b>“ejemplo”</b> son de muestra. Toca cada uno para poner el precio real, o confírmalos
            todos si ya están bien.
          </span>
          <Boton variante="claro" className="max-sm:w-full" onClick={() => confirmarEjemplo.mutate()} disabled={confirmarEjemplo.isPending}>
            Ya están bien
          </Boton>
        </div>
      )}
      <p className="text-stone-600">Toca un precio para cambiarlo. Si un servicio no aplica a un tipo de vehículo, déjalo vacío.</p>
      <div className="overflow-x-auto rounded-3xl bg-superficie ring-2 ring-stone-200">
        <table className="w-full text-lg">
          <thead className="bg-stone-100 text-left text-base text-stone-600">
            <tr>
              <th className="px-4 py-3">Servicio</th>
              {tipos.map((t) => (
                <th key={t.id} className="px-2 py-3 text-center">
                  {t.nombre}
                </th>
              ))}
              <th className="px-4 py-3">Activo</th>
            </tr>
          </thead>
          <tbody>
            {(["principal", "extra"] as const).map((grupo) => (
              <Fragment key={grupo}>
                <tr className="bg-secundario-50">
                  <td colSpan={tipos.length + 2} className="px-4 py-2 font-extrabold text-secundario-900">
                    {grupo === "principal" ? "Lavados (se elige uno)" : "Extras (se pueden sumar)"}
                  </td>
                </tr>
                {servicios
                  .filter((s) => s.tipo === grupo)
                  .map((s) => (
                    <tr key={s.id} className={`border-t border-stone-100 ${s.activo ? "" : "text-stone-400"}`}>
                      <td className="px-4 py-2 font-bold">{s.nombre}</td>
                      {tipos.map((t) => {
                        const p = precio(s.id, t.id);
                        return (
                          <td key={t.id} className="px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => setEditando({ servicio: s, tipo: t, actual: p?.precioCentavos })}
                              className={`presionable tabular min-h-12 w-full min-w-24 rounded-xl px-2 font-bold whitespace-nowrap ring-2 ${
                                p ? (p.esEjemplo ? "bg-amber-50 ring-amber-300" : "bg-superficie ring-stone-200") : "bg-stone-50 text-stone-400 ring-stone-100"
                              }`}
                            >
                              {p ? formatoQ(p.precioCentavos) : "—"}
                              {p?.esEjemplo && <span className="block text-xs font-extrabold text-amber-700">ejemplo</span>}
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-4 py-2">
                        <Opcion
                          activa={s.activo}
                          className="min-h-12 text-base"
                          onClick={() => cambiarServicio.mutate({ id: s.id, activo: !s.activo })}
                        >
                          {s.activo ? "Sí" : "No"}
                        </Opcion>
                      </td>
                    </tr>
                  ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <MensajeError error={cambiarServicio.error} />

      {nuevo ? (
        <div className="flex flex-wrap items-end gap-3 rounded-3xl bg-superficie p-4 ring-2 ring-stone-200">
          <label className="min-w-72 flex-1">
            <span className="mb-1 block font-bold">Nombre del servicio</span>
            <input className={campo} value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} autoFocus />
          </label>
          <Opcion activa={nuevo.tipo === "principal"} onClick={() => setNuevo({ ...nuevo, tipo: "principal" })}>Lavado</Opcion>
          <Opcion activa={nuevo.tipo === "extra"} onClick={() => setNuevo({ ...nuevo, tipo: "extra" })}>Extra</Opcion>
          <Boton disabled={!nuevo.nombre.trim() || crearServicio.isPending} onClick={() => crearServicio.mutate()}>Agregar</Boton>
          <Boton variante="claro" onClick={() => setNuevo(null)}>Cancelar</Boton>
          <div className="w-full"><MensajeError error={crearServicio.error} /></div>
        </div>
      ) : (
        <Boton variante="claro" onClick={() => setNuevo({ nombre: "", tipo: "extra" })}>+ Agregar servicio</Boton>
      )}

      {editando && <EditarPrecio {...editando} alCerrar={() => setEditando(null)} />}
    </div>
  );
}

function EditarPrecio({ servicio, tipo, actual, alCerrar }: { servicio: Servicio; tipo: TipoVehiculo; actual: number | undefined; alCerrar: () => void }) {
  const [texto, setTexto] = useState(actual !== undefined ? (actual / 100).toString() : "");
  const refrescar = useRefrescarCatalogo();
  const centavos = texto === "" ? null : aCentavos(texto);
  const guardar = useMutation({
    mutationFn: (precioCentavos: number | null) => put("/catalogo/precios", { servicioId: servicio.id, tipoVehiculoId: tipo.id, precioCentavos }),
    onSuccess: () => {
      refrescar();
      alCerrar();
    },
  });
  return (
    <Modal titulo={`${servicio.nombre} · ${tipo.nombre}`} alCerrar={alCerrar} ancho="max-w-md">
      <div className="space-y-4">
        <div className="rounded-2xl bg-stone-100 p-4 text-center">
          <div className="text-stone-600">Precio</div>
          <div className="tabular text-5xl font-black">{centavos === null ? "Q —" : formatoQ(centavos)}</div>
        </div>
        <TecladoNumerico conPunto alTocar={(t) => setTexto((a) => agregarAMonto(a, t))} alBorrar={() => setTexto((a) => a.slice(0, -1))} />
        <MensajeError error={guardar.error} />
        <div className="flex gap-3">
          <Boton grande className="flex-1" disabled={centavos === null || guardar.isPending} onClick={() => guardar.mutate(centavos)}>
            Guardar
          </Boton>
          {actual !== undefined && (
            <Boton variante="claro" grande onClick={() => guardar.mutate(null)} disabled={guardar.isPending}>
              No aplica
            </Boton>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- Tipos de vehículo ---------------- */

function TiposVehiculo() {
  const catalogo = useCatalogoCompleto();
  const refrescar = useRefrescarCatalogo();
  const [nombre, setNombre] = useState("");
  const [renombrar, setRenombrar] = useState<{ id: number; nombre: string } | null>(null);

  const cambiar = useMutation({
    mutationFn: ({ id, ...datos }: Partial<TipoVehiculo> & { id: number }) => patch(`/catalogo/tipos/${id}`, datos),
    onSuccess: () => {
      refrescar();
      setRenombrar(null);
    },
  });
  const crear = useMutation({
    mutationFn: () => post("/catalogo/tipos", { nombre }),
    onSuccess: () => {
      refrescar();
      setNombre("");
    },
  });

  if (catalogo.isLoading) return <Cargando />;
  const tipos = catalogo.data?.tiposVehiculo ?? [];
  return (
    <div className="max-w-3xl space-y-4">
      <h2 className="text-2xl font-black">Tipos de vehículo</h2>
      <p className="text-stone-600">
        El orden es el de los botones en “Nuevo lavado”. Al agregar un tipo, ponle precios en “Catálogo y precios”.
      </p>
      <div className="space-y-2">
        {tipos.map((t, i) => (
          <div key={t.id} className={`flex flex-wrap items-center gap-2 rounded-2xl bg-superficie p-3 ring-2 ring-stone-200 sm:gap-3 ${t.activo ? "" : "opacity-60"}`}>
            {renombrar?.id === t.id ? (
              <>
                <input className={campo} value={renombrar.nombre} onChange={(e) => setRenombrar({ ...renombrar, nombre: e.target.value })} autoFocus />
                <Boton onClick={() => cambiar.mutate({ id: t.id, nombre: renombrar.nombre })} disabled={!renombrar.nombre.trim()}>Guardar</Boton>
                <Boton variante="claro" onClick={() => setRenombrar(null)}>Cancelar</Boton>
              </>
            ) : (
              <>
                <span className="flex-1 text-xl font-bold max-sm:basis-full">{t.nombre}</span>
                <Boton variante="claro" aria-label="Subir" disabled={i === 0} onClick={() => {
                  const otro = tipos[i - 1];
                  if (!otro) return;
                  cambiar.mutate({ id: t.id, orden: i - 1 });
                  cambiar.mutate({ id: otro.id, orden: i });
                }}>↑</Boton>
                <Boton variante="claro" aria-label="Bajar" disabled={i === tipos.length - 1} onClick={() => {
                  const otro = tipos[i + 1];
                  if (!otro) return;
                  cambiar.mutate({ id: t.id, orden: i + 1 });
                  cambiar.mutate({ id: otro.id, orden: i });
                }}>↓</Boton>
                <Boton variante="claro" onClick={() => setRenombrar({ id: t.id, nombre: t.nombre })}>Renombrar</Boton>
                <Opcion activa={t.activo} className="min-h-12 text-base" onClick={() => cambiar.mutate({ id: t.id, activo: !t.activo })}>
                  {t.activo ? "Activo" : "Inactivo"}
                </Opcion>
              </>
            )}
          </div>
        ))}
      </div>
      <MensajeError error={cambiar.error} />
      <div className="flex gap-3">
        <input className={campo} placeholder="Nuevo tipo (ej.: Microbús)" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Boton disabled={!nombre.trim() || crear.isPending} onClick={() => crear.mutate()}>Agregar</Boton>
      </div>
      <MensajeError error={crear.error} />
    </div>
  );
}

/* ---------------- Colaboradores y PIN ---------------- */

interface FormUsuario {
  id?: number;
  nombre: string;
  rol: Rol;
  correo: string;
  contrasena: string;
  pin: string;
  activo: boolean;
}

function Usuarios() {
  const usuarios = useQuery({ queryKey: ["usuarios"], queryFn: () => api<UsuarioAdmin[]>("/usuarios") });
  const yo = useAcceso().data?.usuario?.id;
  const cliente = useQueryClient();
  const [form, setForm] = useState<FormUsuario | null>(null);
  const refrescar = () => {
    cliente.invalidateQueries({ queryKey: ["usuarios"] });
    cliente.invalidateQueries({ queryKey: ["usuarios-entrada"] });
  };
  const desbloquear = useMutation({ mutationFn: (id: number) => post(`/usuarios/${id}/desbloquear`), onSuccess: refrescar });

  if (usuarios.isLoading) return <Cargando />;
  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-black">Colaboradores y PIN</h2>
        <Boton onClick={() => setForm({ nombre: "", rol: "colaborador", correo: "", contrasena: "", pin: "", activo: true })}>
          + Agregar persona
        </Boton>
      </div>
      <MensajeError error={usuarios.error} />
      <div className="space-y-2">
        {usuarios.data?.map((u) => (
          <div key={u.id} className={`flex flex-wrap items-center gap-2 rounded-2xl bg-superficie p-3 ring-2 ring-stone-200 sm:gap-3 ${u.activo ? "" : "opacity-60"}`}>
            <span className="flex size-12 items-center justify-center rounded-full bg-secundario-100 text-xl font-black text-secundario-800">
              {u.nombre.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xl font-bold">
                {u.nombre} {!u.activo && <span className="text-base text-stone-600">(inactivo)</span>}
              </div>
              <div className="text-stone-600">
                {NOMBRE_ROL[u.rol]}
                {u.correo && ` · ${u.correo}`}
              </div>
              {u.protegido && (
                <div className="mt-1 flex items-center gap-1 text-sm font-bold text-secundario-700">
                  <IconoCandado tam={16} />
                  {u.id === yo ? "Cuenta protegida: solo tú la puedes cambiar" : `Cuenta protegida: solo ${u.nombre} la puede cambiar`}
                </div>
              )}
            </div>
            {u.bloqueadoHasta && (
              <Boton variante="claro" onClick={() => desbloquear.mutate(u.id)}>
                <IconoCandado />
                Desbloquear
              </Boton>
            )}
            {(!u.protegido || u.id === yo) && (
              <Boton
                variante="claro"
                onClick={() => setForm({ id: u.id, nombre: u.nombre, rol: u.rol, correo: u.correo ?? "", contrasena: "", pin: "", activo: u.activo })}
              >
                Editar
              </Boton>
            )}
          </div>
        ))}
      </div>
      {form && <EditarUsuario inicial={form} alCerrar={() => setForm(null)} alGuardar={refrescar} />}
    </div>
  );
}

function EditarUsuario({ inicial, alCerrar, alGuardar }: { inicial: FormUsuario; alCerrar: () => void; alGuardar: () => void }) {
  const google = useAcceso().data?.google;
  const [f, setF] = useState(inicial);
  const nuevo = !f.id;
  const guardar = useMutation({
    mutationFn: () => {
      const datos: Record<string, unknown> = { nombre: f.nombre, rol: f.rol };
      if (f.pin) datos.pin = f.pin;
      if (f.rol === "dueno") {
        datos.correo = f.correo;
        if (f.contrasena) datos.contrasena = f.contrasena;
      }
      if (nuevo) return post("/usuarios", datos);
      return patch(`/usuarios/${f.id}`, { ...datos, activo: f.activo });
    },
    onSuccess: () => {
      alGuardar();
      alCerrar();
    },
  });
  const pinValido = f.pin === "" ? !nuevo : /^\d{4,6}$/.test(f.pin);

  return (
    <Modal titulo={nuevo ? "Agregar persona" : `Editar a ${inicial.nombre}`} alCerrar={alCerrar} ancho="max-w-4xl">
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1 block font-bold">Nombre (como sale en la tablet)</span>
            <input className={campo} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
          </label>
          <div>
            <Etiqueta>Rol</Etiqueta>
            <div className="grid grid-cols-2 gap-2">
              {(["colaborador", "dueno"] as const).map((r) => (
                <Opcion key={r} activa={f.rol === r} onClick={() => setF({ ...f, rol: r })}>
                  {NOMBRE_ROL[r]}
                </Opcion>
              ))}
            </div>
            <p className="mt-2 text-sm text-stone-600">
              {f.rol === "dueno"
                ? "El dueño además edita catálogo, precios y personas, anula lavados, hace el cierre y ve reportes."
                : "El colaborador registra lavados, cambia estados y cobra."}
            </p>
          </div>
          {f.rol === "dueno" && (
            <>
              <label className="block">
                <span className="mb-1 block font-bold">{google ? "Correo de su cuenta de Google" : "Correo (para autorizar tablets)"}</span>
                <input className={campo} type="email" value={f.correo} onChange={(e) => setF({ ...f, correo: e.target.value })} />
              </label>
              {google ? (
                <p className="text-sm text-stone-600">Autoriza tablets con esa cuenta de Google. Si cambias el correo, se cierran las tablets que autorizó.</p>
              ) : (
                <label className="block">
                  <span className="mb-1 block font-bold">{nuevo || !inicial.correo ? "Contraseña" : "Nueva contraseña (vacío = no cambiar)"}</span>
                  <input className={campo} type="password" autoComplete="new-password" value={f.contrasena} onChange={(e) => setF({ ...f, contrasena: e.target.value })} />
                </label>
              )}
            </>
          )}
          {!nuevo && (
            <Opcion activa={f.activo} onClick={() => setF({ ...f, activo: !f.activo })} className="w-full">
              {f.activo ? "Activo (aparece en la tablet)" : "Inactivo (no puede entrar)"}
            </Opcion>
          )}
        </div>
        <div className="space-y-3">
          <Etiqueta>{nuevo ? "PIN (4 a 6 dígitos)" : "Nuevo PIN (vacío = no cambiar)"}</Etiqueta>
          <div className="flex h-14 items-center justify-center rounded-2xl bg-stone-100 font-mono text-4xl font-black tracking-[0.5em]">
            {f.pin ? "•".repeat(f.pin.length) : <span className="text-xl tracking-normal text-stone-500">—</span>}
          </div>
          <TecladoNumerico
            compacto
            alTocar={(t) => setF((x) => ({ ...x, pin: x.pin.length < 6 ? x.pin + t : x.pin }))}
            alBorrar={() => setF((x) => ({ ...x, pin: x.pin.slice(0, -1) }))}
            alLimpiar={() => setF((x) => ({ ...x, pin: "" }))}
          />
          <MensajeError error={guardar.error} />
          <Boton grande className="w-full" disabled={!f.nombre.trim() || !pinValido || guardar.isPending} onClick={() => guardar.mutate()}>
            {guardar.isPending ? "Guardando…" : "Guardar"}
          </Boton>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- Respaldo ---------------- */

function Respaldo() {
  const cliente = useQueryClient();
  const estado = useQuery({ queryKey: ["respaldo"], queryFn: () => api<EstadoRespaldo>("/respaldo/estado") });
  const respaldar = useMutation({
    mutationFn: () => post<{ ok: boolean; mensaje: string }>("/respaldo/ahora"),
    onSettled: () => cliente.invalidateQueries({ queryKey: ["respaldo"] }),
  });
  const u = estado.data?.ultimo;
  return (
    <div className="max-w-3xl space-y-4">
      <h2 className="text-2xl font-black">Respaldo en Google Sheets</h2>
      <p className="text-lg text-stone-600">
        Cada noche a las 11:00 p.m. se copian los lavados, el detalle, el cierre y lo de los módulos (inventario, clientes, citas) de ayer y hoy a la hoja de respaldo, y se
        reescribe la pestaña Catálogo. Respaldar varias veces no duplica filas.
      </p>
      {estado.isLoading && <Cargando />}
      <MensajeError error={estado.error} />
      {estado.data && !estado.data.configurado && (
        <p className="rounded-2xl bg-amber-50 p-4 text-lg text-amber-900 ring-2 ring-amber-200">
          Falta configurar los secretos de Google (ver README). Mientras tanto no se puede respaldar.
        </p>
      )}
      {estado.data && (
        <div className={`rounded-3xl p-5 text-lg ring-2 ${!u ? "bg-superficie ring-stone-200" : u.ok ? "bg-primario-50 ring-primario-200" : "bg-red-50 ring-red-200"}`}>
          <Etiqueta>Último respaldo</Etiqueta>
          {u ? (
            <>
              <div className="flex items-center gap-2 text-2xl font-black">
                {u.ok ? <IconoCheck tam={24} className="text-primario-700" /> : <IconoX tam={24} className="text-red-600" />}
                {u.ok ? "Correcto" : "Falló"} · {fechaHoraGuatemala(u.fecha)}
              </div>
              <div className="text-stone-700">
                {u.origen === "cron" ? "Automático" : "Manual"} · {u.mensaje}
                {u.lavados !== null && ` · ${cuenta(u.lavados, "lavado", "lavados")}`}
              </div>
              {!u.ok && u.ultimoOkFecha && <div className="mt-1 text-stone-600">Último correcto: {fechaHoraGuatemala(u.ultimoOkFecha)}</div>}
              <div className="mt-1 text-stone-600">
                {u.pendientes === 0 ? "Todo está respaldado." : u.pendientes === 1
                    ? "1 lavado con cambios espera el próximo respaldo."
                    : `${u.pendientes} lavados con cambios esperan el próximo respaldo.`}
              </div>
            </>
          ) : (
            <div className="text-stone-600">Todavía no se ha hecho ningún respaldo.</div>
          )}
        </div>
      )}
      {respaldar.data && <p className="text-lg font-bold text-primario-700">{respaldar.data.mensaje}</p>}
      <MensajeError error={respaldar.error} />
      <Boton grande disabled={respaldar.isPending || !estado.data?.configurado} onClick={() => respaldar.mutate()}>
        {respaldar.isPending ? "Respaldando…" : "Respaldar ahora"}
      </Boton>
    </div>
  );
}

/* ---------------- Esta tablet ---------------- */

function EstaTablet() {
  const { data } = useAcceso();
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const [confirmar, setConfirmar] = useState(false);
  const desautorizar = useMutation({
    mutationFn: () => post("/acceso/desautorizar"),
    onSuccess: () => {
      cliente.clear();
      navegar("/autorizar", { replace: true });
    },
  });
  const cerrarOtras = useMutation({ mutationFn: () => post("/acceso/cerrar-tablets") });
  return (
    <div className="max-w-2xl space-y-4">
      <h2 className="text-2xl font-black">Esta tablet</h2>
      <p className="text-lg text-stone-600">
        Esta tablet está autorizada por 90 días desde que el dueño la autorizó. Los turnos duran 12 horas;
        después hay que volver a poner el PIN.
      </p>
      {data?.turnoHasta && <p className="text-lg">Tu turno vence: <b>{fechaHoraGuatemala(data.turnoHasta)}</b></p>}
      {!confirmar ? (
        <Boton variante="claro" onClick={() => setConfirmar(true)}>Quitar autorización de esta tablet…</Boton>
      ) : (
        <div className="space-y-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-200">
          <p className="text-lg text-red-900">Nadie podrá entrar con PIN en esta tablet hasta que el dueño la vuelva a autorizar.</p>
          <div className="flex gap-3">
            <Boton variante="peligro" onClick={() => desautorizar.mutate()} disabled={desautorizar.isPending}>Sí, quitar autorización</Boton>
            <Boton variante="claro" onClick={() => setConfirmar(false)}>Cancelar</Boton>
          </div>
        </div>
      )}
      <DosPasos />
      <section className="space-y-3 rounded-3xl bg-superficie p-4 ring-2 ring-stone-200 sm:p-5">
        <h3 className="text-xl font-black">¿Se perdió o robaron una tablet?</h3>
        <p className="text-stone-600">Cierra al momento todas las tablets que tú autorizaste, menos esta. Después autorizas de nuevo las que sí son del local.</p>
        {cerrarOtras.isSuccess ? (
          <p role="status" className="font-bold text-primario-700">Listo: solo queda autorizada esta.</p>
        ) : (
          <Boton variante="claro" onClick={() => cerrarOtras.mutate()} disabled={cerrarOtras.isPending}>Cerrar las demás tablets</Boton>
        )}
        <MensajeError error={cerrarOtras.error} />
      </section>
    </div>
  );
}
