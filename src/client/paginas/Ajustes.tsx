import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatearQ, parsearQ } from "../../shared/dinero";
import { fechaHoraGT } from "../../shared/fechas";
import { NOMBRE_CATEGORIA, type CategoriaServicio, type Rol } from "../../shared/tipos";
import { api, mensajeError } from "../api";
import { useAviso } from "../componentes/Aviso";
import { Modal } from "../componentes/Modal";
import { Teclado, teclaMonto } from "../componentes/Teclado";
import { useCatalogo, useUsuario } from "../datos";
import { Cargando } from "../App";

const PESTANAS = [
  ["precios", "Precios"],
  ["servicios", "Servicios"],
  ["tipos", "Tipos de vehículo"],
  ["usuarios", "Colaboradores y PIN"],
  ["respaldo", "Respaldo"],
  ["tablet", "Esta tablet"],
] as const;
type Pestana = (typeof PESTANAS)[number][0];

export function Ajustes() {
  const [pestana, setPestana] = useState<Pestana>("precios");
  return (
    <div className="flex h-full">
      <nav className="w-64 shrink-0 space-y-2 border-r border-slate-200 bg-white p-3">
        {PESTANAS.map(([id, nombre]) => (
          <button
            key={id}
            className={`flex min-h-14 w-full items-center rounded-2xl px-4 text-left text-lg font-semibold ${
              pestana === id ? "bg-agua-600 text-white" : "active:bg-slate-100"
            }`}
            onClick={() => setPestana(id)}
          >
            {nombre}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto p-5">
        {pestana === "precios" && <Precios />}
        {pestana === "servicios" && <Servicios />}
        {pestana === "tipos" && <Tipos />}
        {pestana === "usuarios" && <Usuarios />}
        {pestana === "respaldo" && <Respaldo />}
        {pestana === "tablet" && <Tablet />}
      </div>
    </div>
  );
}

function useGuardar<T>(fn: (v: T) => Promise<unknown>, mensaje: string, claves: string[][] = [["catalogo"]]) {
  const qc = useQueryClient();
  const aviso = useAviso();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      claves.forEach((queryKey) => qc.invalidateQueries({ queryKey }));
      aviso({ tipo: "ok", texto: mensaje });
    },
    onError: (e) => {
      claves.forEach((queryKey) => qc.invalidateQueries({ queryKey }));
      aviso({ tipo: "error", texto: mensajeError(e) });
    },
  });
}

// ---------------- Precios ----------------
function Precios() {
  const { data: cat, isPending } = useCatalogo();
  const [editando, setEditando] = useState<{ servicioId: number; tipoId: number } | null>(null);
  if (isPending || !cat) return <Cargando />;
  const tipos = cat.tipos.filter((t) => t.activo);
  const servs = cat.servicios.filter((s) => s.activo);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Precios por tipo de vehículo</h1>
      <p className="text-slate-600">
        Toca un precio para cambiarlo. Los precios nuevos solo aplican a lavados nuevos; los lavados ya registrados guardan su precio.
      </p>
      <div className="tarjeta overflow-x-auto p-0">
        <table className="w-full text-lg">
          <thead>
            <tr className="bg-slate-50 text-left">
              <th className="p-4">Servicio</th>
              {tipos.map((t) => (
                <th key={t.id} className="p-4 text-center">
                  {t.nombre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {servs.map((s) => (
              <tr key={s.id} className="border-t border-slate-100">
                <td className="p-4 font-semibold">
                  {s.nombre}
                  <span className="block text-sm font-normal text-slate-500">{NOMBRE_CATEGORIA[s.categoria]}</span>
                </td>
                {tipos.map((t) => {
                  const p = cat.precios[s.id]?.[t.id];
                  return (
                    <td key={t.id} className="p-2 text-center">
                      <button
                        className={`min-h-14 w-full rounded-2xl border-2 text-xl font-bold active:scale-95 ${
                          p === undefined ? "border-dashed border-slate-300 text-slate-400" : "border-slate-200 bg-slate-50"
                        }`}
                        onClick={() => setEditando({ servicioId: s.id, tipoId: t.id })}
                      >
                        {p === undefined ? "No aplica" : formatearQ(p)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editando && (
        <EditarPrecio
          titulo={`${cat.servicios.find((s) => s.id === editando.servicioId)?.nombre} · ${cat.tipos.find((t) => t.id === editando.tipoId)?.nombre}`}
          actual={cat.precios[editando.servicioId]?.[editando.tipoId]}
          servicioId={editando.servicioId}
          tipoId={editando.tipoId}
          onCerrar={() => setEditando(null)}
        />
      )}
    </div>
  );
}

function EditarPrecio(props: { titulo: string; actual?: number; servicioId: number; tipoId: number; onCerrar: () => void }) {
  const [texto, setTexto] = useState(props.actual !== undefined ? String(props.actual / 100) : "");
  const valor = parsearQ(texto);
  const guardar = useGuardar(
    (precioCentavos: number | null) =>
      api("/catalogo/precios", { metodo: "PUT", cuerpo: { servicioId: props.servicioId, tipoVehiculoId: props.tipoId, precioCentavos } }),
    "Precio guardado",
  );
  const hacer = (p: number | null) => guardar.mutate(p, { onSuccess: props.onCerrar });

  return (
    <Modal titulo={props.titulo} onCerrar={props.onCerrar} ancho="max-w-md">
      <div className="space-y-4">
        <div className="rounded-2xl bg-white p-4 text-center text-5xl font-black">{texto ? `Q ${texto}` : "Q —"}</div>
        <Teclado extra="." onTecla={(t) => setTexto((x) => teclaMonto(x, t))} />
        <button className="btn-primario h-16 w-full text-xl" disabled={valor === null || guardar.isPending} onClick={() => hacer(valor)}>
          Guardar precio
        </button>
        {props.actual !== undefined && (
          <button className="btn-secundario w-full" disabled={guardar.isPending} onClick={() => hacer(null)}>
            Quitar precio (no se ofrece para este vehículo)
          </button>
        )}
      </div>
    </Modal>
  );
}

// ---------------- Servicios y tipos ----------------
function FilaEditable(props: {
  nombre: string;
  activo: boolean;
  detalle?: React.ReactNode;
  onRenombrar: (nombre: string) => void;
  onActivo: (activo: boolean) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(props.nombre);
  return (
    <div className={`flex items-center gap-3 border-b border-slate-100 py-3 ${props.activo ? "" : "opacity-60"}`}>
      {editando ? (
        <>
          <input className="campo flex-1" value={nombre} autoFocus maxLength={60} onChange={(e) => setNombre(e.target.value)} />
          <button
            className="btn-primario"
            disabled={!nombre.trim()}
            onClick={() => {
              props.onRenombrar(nombre.trim());
              setEditando(false);
            }}
          >
            Guardar
          </button>
          <button className="btn-secundario" onClick={() => setEditando(false)}>
            Cancelar
          </button>
        </>
      ) : (
        <>
          <div className="flex-1 text-xl font-semibold">
            {props.nombre} {!props.activo && <span className="text-base text-slate-500">(oculto)</span>}
            {props.detalle}
          </div>
          <button className="btn-secundario" onClick={() => setEditando(true)}>
            Renombrar
          </button>
          <button className="btn-secundario min-w-32" onClick={() => props.onActivo(!props.activo)}>
            {props.activo ? "Ocultar" : "Mostrar"}
          </button>
        </>
      )}
    </div>
  );
}

function Servicios() {
  const { data: cat, isPending } = useCatalogo();
  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] = useState<CategoriaServicio>("extra");
  const crear = useGuardar(() => api("/catalogo/servicios", { cuerpo: { nombre, categoria } }), "Servicio creado");
  const editar = useGuardar(
    ({ id, ...cambios }: { id: number; nombre?: string; activo?: boolean; categoria?: CategoriaServicio }) =>
      api(`/catalogo/servicios/${id}`, { metodo: "PATCH", cuerpo: cambios }),
    "Servicio actualizado",
  );
  if (isPending || !cat) return <Cargando />;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Servicios</h1>
      <p className="text-slate-600">
        <b>Principal</b>: se escoge uno por lavado (sencillo, completo…). <b>Extra</b>: se pueden agregar varios. Los servicios no se borran,
        se ocultan para no perder el historial. Después de crear uno, ponle precio en la pestaña Precios.
      </p>
      <div className="tarjeta flex items-end gap-3">
        <label className="flex-1">
          <span className="etiqueta">Nuevo servicio</span>
          <input className="campo" value={nombre} maxLength={60} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Pulido de faros" />
        </label>
        {(["principal", "extra"] as const).map((c) => (
          <button key={c} className="opcion min-h-14 px-5" aria-pressed={categoria === c} onClick={() => setCategoria(c)}>
            {NOMBRE_CATEGORIA[c]}
          </button>
        ))}
        <button
          className="btn-primario min-h-14"
          disabled={!nombre.trim() || crear.isPending}
          onClick={() => crear.mutate(undefined, { onSuccess: () => setNombre("") })}
        >
          Agregar
        </button>
      </div>
      <div className="tarjeta py-1">
        {cat.servicios.map((s) => (
          <FilaEditable
            key={s.id}
            nombre={s.nombre}
            activo={s.activo}
            detalle={
              <button
                className="ml-3 rounded-xl bg-slate-100 px-3 py-1 text-base font-normal"
                onClick={() => editar.mutate({ id: s.id, categoria: s.categoria === "principal" ? "extra" : "principal" })}
              >
                {NOMBRE_CATEGORIA[s.categoria]} ⇄
              </button>
            }
            onRenombrar={(n) => editar.mutate({ id: s.id, nombre: n })}
            onActivo={(a) => editar.mutate({ id: s.id, activo: a })}
          />
        ))}
      </div>
    </div>
  );
}

function Tipos() {
  const { data: cat, isPending } = useCatalogo();
  const [nombre, setNombre] = useState("");
  const crear = useGuardar(() => api("/catalogo/tipos", { cuerpo: { nombre } }), "Tipo creado");
  const editar = useGuardar(
    ({ id, ...cambios }: { id: number; nombre?: string; activo?: boolean }) =>
      api(`/catalogo/tipos/${id}`, { metodo: "PATCH", cuerpo: cambios }),
    "Tipo actualizado",
  );
  if (isPending || !cat) return <Cargando />;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Tipos de vehículo</h1>
      <div className="tarjeta flex items-end gap-3">
        <label className="flex-1">
          <span className="etiqueta">Nuevo tipo</span>
          <input className="campo" value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Microbús" />
        </label>
        <button
          className="btn-primario min-h-14"
          disabled={!nombre.trim() || crear.isPending}
          onClick={() => crear.mutate(undefined, { onSuccess: () => setNombre("") })}
        >
          Agregar
        </button>
      </div>
      <div className="tarjeta py-1">
        {cat.tipos.map((t) => (
          <FilaEditable
            key={t.id}
            nombre={t.nombre}
            activo={t.activo}
            onRenombrar={(n) => editar.mutate({ id: t.id, nombre: n })}
            onActivo={(a) => editar.mutate({ id: t.id, activo: a })}
          />
        ))}
      </div>
    </div>
  );
}

// ---------------- Usuarios ----------------
interface UsuarioAdmin {
  id: number;
  nombre: string;
  rol: Rol;
  correo: string | null;
  activo: boolean;
  tienePin: boolean;
  bloqueado: boolean;
}

function Usuarios() {
  const yo = useUsuario();
  const { data, isPending } = useQuery({ queryKey: ["usuarios"], queryFn: () => api<{ usuarios: UsuarioAdmin[] }>("/admin/usuarios") });
  const [nuevo, setNuevo] = useState(false);
  const [pinDe, setPinDe] = useState<UsuarioAdmin | null>(null);
  const claves = [["usuarios"], ["catalogo"], ["estado"]];
  const editar = useGuardar(
    ({ id, ...cambios }: { id: number; rol?: Rol; activo?: boolean; desbloquear?: boolean; nombre?: string }) =>
      api(`/admin/usuarios/${id}`, { metodo: "PATCH", cuerpo: cambios }),
    "Usuario actualizado",
    claves,
  );
  if (isPending || !data) return <Cargando />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Colaboradores y PIN</h1>
        <button className="btn-primario" onClick={() => setNuevo(true)}>
          + Agregar persona
        </button>
      </div>
      <p className="text-slate-600">
        Desactiva a quien ya no trabaja aquí (no se borra para no perder el historial). Al desactivarlo, su sesión se cierra de inmediato.
      </p>
      <div className="tarjeta py-1">
        {data.usuarios.map((u) => (
          <div key={u.id} className={`flex flex-wrap items-center gap-3 border-b border-slate-100 py-3 ${u.activo ? "" : "opacity-60"}`}>
            <div className="min-w-48 flex-1">
              <div className="text-xl font-semibold">
                {u.nombre} {u.id === yo.id && <span className="text-base text-slate-500">(tú)</span>}
              </div>
              <div className="text-slate-500">
                {u.rol === "dueno" ? "Dueño" : "Colaborador"}
                {u.correo && ` · ${u.correo}`}
                {!u.tienePin && " · sin PIN"}
                {!u.activo && " · desactivado"}
              </div>
            </div>
            {u.bloqueado && (
              <button className="btn bg-amber-500 text-white" onClick={() => editar.mutate({ id: u.id, desbloquear: true })}>
                🔒 Desbloquear
              </button>
            )}
            <button className="btn-secundario" onClick={() => setPinDe(u)}>
              Cambiar PIN
            </button>
            <button
              className="btn-secundario"
              onClick={() => editar.mutate({ id: u.id, rol: u.rol === "dueno" ? "colaborador" : "dueno" })}
            >
              Hacer {u.rol === "dueno" ? "colaborador" : "dueño"}
            </button>
            <button className="btn-secundario min-w-32" onClick={() => editar.mutate({ id: u.id, activo: !u.activo })}>
              {u.activo ? "Desactivar" : "Activar"}
            </button>
          </div>
        ))}
      </div>
      {nuevo && <NuevoUsuario onCerrar={() => setNuevo(false)} />}
      {pinDe && <CambiarPin usuario={pinDe} onCerrar={() => setPinDe(null)} />}
    </div>
  );
}

function PadPinNuevo({ pin, setPin }: { pin: string; setPin: (p: string) => void }) {
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-white p-3 text-center font-mono text-4xl font-black tracking-[0.5em]">{pin || "····"}</div>
      <Teclado onTecla={(t) => setPin(t === "borrar" ? pin.slice(0, -1) : pin.length < 6 ? pin + t : pin)} />
      <p className="text-center text-slate-500">De 4 a 6 dígitos</p>
    </div>
  );
}

function NuevoUsuario({ onCerrar }: { onCerrar: () => void }) {
  const [nombre, setNombre] = useState("");
  const [rol, setRol] = useState<Rol>("colaborador");
  const [pin, setPin] = useState("");
  const crear = useGuardar(() => api("/admin/usuarios", { cuerpo: { nombre, rol, pin } }), "Persona agregada", [
    ["usuarios"],
    ["catalogo"],
    ["estado"],
  ]);
  return (
    <Modal titulo="Agregar persona" onCerrar={onCerrar}>
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <label className="block">
            <span className="etiqueta">Nombre</span>
            <input className="campo" value={nombre} autoFocus maxLength={40} onChange={(e) => setNombre(e.target.value)} />
          </label>
          <div>
            <span className="etiqueta">Rol</span>
            <div className="grid grid-cols-2 gap-3">
              <button className="opcion" aria-pressed={rol === "colaborador"} onClick={() => setRol("colaborador")}>
                Colaborador
              </button>
              <button className="opcion" aria-pressed={rol === "dueno"} onClick={() => setRol("dueno")}>
                Dueño
              </button>
            </div>
          </div>
          <button
            className="btn-primario h-16 w-full text-xl"
            disabled={!nombre.trim() || pin.length < 4 || crear.isPending}
            onClick={() => crear.mutate(undefined, { onSuccess: onCerrar })}
          >
            Guardar
          </button>
        </div>
        <PadPinNuevo pin={pin} setPin={setPin} />
      </div>
    </Modal>
  );
}

function CambiarPin({ usuario, onCerrar }: { usuario: UsuarioAdmin; onCerrar: () => void }) {
  const [pin, setPin] = useState("");
  const guardar = useGuardar(
    () => api(`/admin/usuarios/${usuario.id}`, { metodo: "PATCH", cuerpo: { pin } }),
    `PIN de ${usuario.nombre} cambiado`,
    [["usuarios"], ["estado"]],
  );
  return (
    <Modal titulo={`Nuevo PIN para ${usuario.nombre}`} onCerrar={onCerrar} ancho="max-w-md">
      <div className="space-y-4">
        <PadPinNuevo pin={pin} setPin={setPin} />
        <button
          className="btn-primario h-16 w-full text-xl"
          disabled={pin.length < 4 || guardar.isPending}
          onClick={() => guardar.mutate(undefined, { onSuccess: onCerrar })}
        >
          Guardar PIN
        </button>
      </div>
    </Modal>
  );
}

// ---------------- Respaldo ----------------
interface RegistroRespaldo {
  id: number;
  origen: "cron" | "manual";
  iniciadoEn: string;
  terminadoEn: string | null;
  ok: boolean;
  mensaje: string | null;
}

function Respaldo() {
  const { data, isPending } = useQuery({
    queryKey: ["respaldo"],
    queryFn: () => api<{ configurado: boolean; ultimo: RegistroRespaldo | null; ultimoExitoso: RegistroRespaldo | null }>("/admin/respaldo"),
  });
  const respaldar = useGuardar(() => api("/admin/respaldo", { cuerpo: {} }), "Respaldo terminado", [["respaldo"]]);
  if (isPending || !data) return <Cargando />;
  const u = data.ultimo;

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Respaldo en Google Sheets</h1>
      <p className="text-lg text-slate-600">
        Todas las noches a las 11:00 p.m. se copian los lavados, el detalle y los cierres a la hoja de Google, y se actualiza el catálogo.
      </p>
      {!data.configurado && (
        <p className="rounded-2xl bg-amber-50 p-4 text-lg text-amber-900">
          El respaldo todavía no está configurado. Faltan los secretos de Google (ver README).
        </p>
      )}
      <div className="tarjeta space-y-2 text-lg">
        <div className="flex justify-between">
          <span className="text-slate-500">Último intento</span>
          <b>{u ? `${fechaHoraGT(u.iniciadoEn)} (${u.origen === "cron" ? "automático" : "manual"})` : "Nunca"}</b>
        </div>
        {u && (
          <div className={`rounded-2xl p-3 ${u.ok ? "bg-green-50 text-green-900" : "bg-red-50 text-red-800"}`}>
            {u.ok ? "✔ " : "✖ "}
            {u.mensaje ?? (u.terminadoEn ? "" : "En proceso…")}
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-slate-500">Último respaldo exitoso</span>
          <b>{data.ultimoExitoso ? fechaHoraGT(data.ultimoExitoso.iniciadoEn) : "Ninguno"}</b>
        </div>
      </div>
      <button className="btn-primario h-16 w-full text-xl" disabled={respaldar.isPending} onClick={() => respaldar.mutate(undefined)}>
        {respaldar.isPending ? "Respaldando…" : "Respaldar ahora"}
      </button>
    </div>
  );
}

// ---------------- Tablet ----------------
function Tablet() {
  const qc = useQueryClient();
  const [confirmar, setConfirmar] = useState(false);
  const quitar = useMutation({
    mutationFn: () => api("/auth/desautorizar", { cuerpo: {} }),
    onSuccess: () => {
      qc.clear();
      qc.invalidateQueries({ queryKey: ["estado"] });
    },
  });
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Esta tablet</h1>
      <p className="text-lg text-slate-600">
        La tablet queda autorizada por 90 días. Si se pierde o la cambias, quítale la autorización desde aquí. Para quitarle la autorización a
        todas las tablets a la vez, cambia el secreto SESSION_SECRET (ver README).
      </p>
      {confirmar ? (
        <div className="flex gap-3">
          <button className="btn-secundario flex-1" onClick={() => setConfirmar(false)}>
            Cancelar
          </button>
          <button className="btn-peligro flex-1" disabled={quitar.isPending} onClick={() => quitar.mutate()}>
            Sí, quitar autorización
          </button>
        </div>
      ) : (
        <button className="btn-secundario w-full border-red-300 text-red-700" onClick={() => setConfirmar(true)}>
          Quitar autorización a esta tablet
        </button>
      )}
      {quitar.error && <p className="text-red-700">{mensajeError(quitar.error)}</p>}
    </div>
  );
}
