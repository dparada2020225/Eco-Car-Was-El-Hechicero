import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UsuarioSesion } from "../../shared/tipos";
import { api, ErrorApi, mensajeError } from "../api";
import { Teclado } from "../componentes/Teclado";

function Logo() {
  return (
    <div className="mb-6 flex items-center justify-center gap-3 text-4xl font-black text-agua-900">
      <img src="/iconos/icono.svg" alt="" className="h-14 w-14" />
      Car Wash
    </div>
  );
}

/** El dueño entra con correo y contraseña para autorizar esta tablet. */
export function EntrarDueno() {
  const qc = useQueryClient();
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const entrar = useMutation({
    mutationFn: () => api("/auth/dueno", { cuerpo: { correo, contrasena } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["estado"] }),
  });

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    entrar.mutate();
  };

  return (
    <div className="flex min-h-full items-center justify-center bg-agua-50 p-6">
      <form onSubmit={enviar} className="tarjeta w-full max-w-lg space-y-5 p-8">
        <Logo />
        <div className="rounded-2xl bg-amber-50 p-4 text-amber-900">
          <p className="font-bold">Esta tablet no está autorizada.</p>
          <p>El dueño debe entrar con su correo y contraseña para autorizarla por 90 días.</p>
        </div>
        <label className="block">
          <span className="etiqueta">Correo</span>
          <input
            className="campo"
            type="email"
            autoComplete="username"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            required
          />
        </label>
        <label className="block">
          <span className="etiqueta">Contraseña</span>
          <input
            className="campo"
            type="password"
            autoComplete="current-password"
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
            required
          />
        </label>
        {entrar.error && <p className="rounded-xl bg-red-50 p-3 font-semibold text-red-700">{mensajeError(entrar.error)}</p>}
        <button className="btn-primario w-full text-xl" disabled={entrar.isPending}>
          {entrar.isPending ? "Entrando…" : "Autorizar tablet y entrar"}
        </button>
      </form>
    </div>
  );
}

/** Cada usuario toca su nombre y pone su PIN. */
export function EntrarPin({ usuarios }: { usuarios: UsuarioSesion[] }) {
  const [elegido, setElegido] = useState<UsuarioSesion | null>(null);

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-agua-50 p-6">
      <Logo />
      {elegido ? (
        <PadPin usuario={elegido} onVolver={() => setElegido(null)} />
      ) : (
        <div className="w-full max-w-4xl">
          <h1 className="mb-6 text-center text-3xl font-bold text-slate-800">¿Quién eres?</h1>
          {usuarios.length === 0 ? (
            <p className="tarjeta text-center text-lg">
              No hay usuarios con PIN. El dueño debe crearlos desde Ajustes.
            </p>
          ) : (
            <div className="flex flex-wrap justify-center gap-4">
              {usuarios.map((u) => (
                <button
                  key={u.id}
                  onClick={() => setElegido(u)}
                  className="flex min-h-32 w-52 flex-col items-center justify-center gap-2 rounded-3xl bg-white p-4 shadow-sm transition active:scale-95 active:bg-agua-100"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-agua-600 text-2xl font-black text-white">
                    {u.nombre.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="text-xl font-bold">{u.nombre}</span>
                  {u.rol === "dueno" && <span className="text-sm text-slate-500">Dueño</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PadPin({ usuario, onVolver }: { usuario: UsuarioSesion; onVolver: () => void }) {
  const qc = useQueryClient();
  const [pin, setPin] = useState("");
  const [bloqueoHasta, setBloqueoHasta] = useState<number | null>(null);
  const [ahora, setAhora] = useState(Date.now());

  const entrar = useMutation({
    mutationFn: (p: string) => api("/auth/pin", { cuerpo: { usuarioId: usuario.id, pin: p } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["estado"] }),
    onError: (e) => {
      setPin("");
      if (e instanceof ErrorApi && e.status === 423) {
        setBloqueoHasta(Date.now() + Number(e.datos.segundos ?? 300) * 1000);
      }
    },
  });

  useEffect(() => {
    if (!bloqueoHasta) return;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [bloqueoHasta]);

  const segundos = bloqueoHasta ? Math.max(0, Math.ceil((bloqueoHasta - ahora) / 1000)) : 0;
  const bloqueado = segundos > 0;

  const tecla = (t: string) => {
    entrar.reset();
    if (t === "borrar") setPin((p) => p.slice(0, -1));
    else if (pin.length < 6) setPin(pin + t);
  };

  return (
    <div className="flex w-full max-w-4xl items-center justify-center gap-10">
      <div className="flex w-72 flex-col items-center gap-5">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-agua-600 text-4xl font-black text-white">
          {usuario.nombre.trim().charAt(0).toUpperCase()}
        </span>
        <div className="text-center text-3xl font-bold">{usuario.nombre}</div>
        <div className="flex h-8 gap-3" aria-label={`${pin.length} dígitos escritos`}>
          {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
            <span
              key={i}
              className={`h-6 w-6 rounded-full border-2 ${i < pin.length ? "border-agua-600 bg-agua-600" : "border-slate-400"}`}
            />
          ))}
        </div>
        <div className="min-h-14 text-center text-lg font-semibold text-red-700" role="alert">
          {bloqueado
            ? `Bloqueado. Espera ${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`
            : entrar.error && mensajeError(entrar.error)}
        </div>
        <button className="btn-secundario w-full" onClick={onVolver}>
          ← No soy yo
        </button>
      </div>
      <div className="w-80 space-y-3">
        <Teclado onTecla={tecla} deshabilitado={bloqueado || entrar.isPending} />
        <button
          className="btn-primario h-16 w-full text-2xl"
          disabled={pin.length < 4 || bloqueado || entrar.isPending}
          onClick={() => entrar.mutate(pin)}
        >
          {entrar.isPending ? "Revisando…" : "Entrar"}
        </button>
      </div>
    </div>
  );
}
