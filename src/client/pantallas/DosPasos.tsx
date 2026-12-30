import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { encode } from "uqr";
import { api, post } from "../api";
import { Boton, MensajeError } from "../componentes/ui";
import { Campo, campo } from "../componentes/campos";

interface Estado {
  disponible: boolean;
  activo: boolean;
  respaldos: number;
}

function Qr({ texto }: { texto: string }) {
  const { data, size } = encode(texto, { border: 2 });
  const trazo = data.flatMap((fila, y) => fila.map((lleno, x) => (lleno ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="size-56 rounded-2xl" role="img" aria-label="Código QR para tu app de verificación" shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={trazo} fill="#000" />
    </svg>
  );
}

/** Verificación en dos pasos del dueño que está en turno: se pide al autorizar una tablet. */
export function DosPasos() {
  const cliente = useQueryClient();
  const estado = useQuery({ queryKey: ["dos-pasos"], queryFn: () => api<Estado>("/acceso/dos-pasos") });
  const [abierto, setAbierto] = useState(false);
  const [contrasena, setContrasena] = useState("");
  const [codigo, setCodigo] = useState("");
  const refrescar = () => cliente.invalidateQueries({ queryKey: ["dos-pasos"] });
  const limpiar = () => {
    setContrasena("");
    setCodigo("");
  };
  const iniciar = useMutation({ mutationFn: () => post<{ clave: string; enlace: string }>("/acceso/dos-pasos/iniciar", { contrasena }), onSuccess: limpiar });
  const confirmar = useMutation({
    mutationFn: () => post<{ respaldos: string[] }>("/acceso/dos-pasos/confirmar", { codigo }),
    onSuccess: () => {
      limpiar();
      refrescar();
    },
  });
  const quitar = useMutation({
    mutationFn: () => post("/acceso/dos-pasos/quitar", { contrasena, codigo }),
    onSuccess: () => {
      limpiar();
      setAbierto(false);
      iniciar.reset();
      confirmar.reset();
      refrescar();
    },
  });

  if (!estado.data?.disponible) return <MensajeError error={estado.error} />;
  const { activo, respaldos } = estado.data;
  const pedirContrasena = (
    <Campo etiqueta="Tu contraseña">
      <input className={campo} type="password" autoComplete="current-password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
    </Campo>
  );
  const pedirCodigo = (
    <Campo etiqueta="Código de la app">
      <input className={`${campo} tabular`} autoComplete="one-time-code" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
    </Campo>
  );

  return (
    <section className="space-y-3 rounded-3xl bg-superficie p-4 ring-2 ring-stone-200 sm:p-5">
      <h3 className="text-xl font-black">Verificación en dos pasos: {activo ? "activa" : "apagada"}</h3>
      <p className="text-stone-600">
        Para autorizar una tablet se pide, además de tu contraseña, un código de tu teléfono (Google Authenticator o similar).
        {activo && ` Te quedan ${respaldos} códigos de respaldo.`}
      </p>
      {confirmar.data ? (
        <div className="space-y-3 rounded-2xl bg-amber-50 p-4 text-amber-900 ring-2 ring-amber-200">
          <p className="font-bold">Guarda estos códigos de respaldo fuera de la tablet. Cada uno sirve una vez, por si pierdes el teléfono. No se vuelven a mostrar.</p>
          <ul className="tabular grid grid-cols-2 gap-2 text-lg font-bold">{confirmar.data.respaldos.map((r) => <li key={r}>{r}</li>)}</ul>
          <Boton onClick={() => confirmar.reset()}>Ya los guardé</Boton>
        </div>
      ) : !abierto ? (
        <Boton variante="claro" onClick={() => setAbierto(true)}>{activo ? "Quitar…" : "Activar…"}</Boton>
      ) : activo ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); quitar.mutate(); }}>
          {pedirContrasena}
          {pedirCodigo}
          <MensajeError error={quitar.error} />
          <Boton type="submit" variante="peligro" disabled={!contrasena || !codigo || quitar.isPending}>Quitar</Boton>
        </form>
      ) : iniciar.data ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); confirmar.mutate(); }}>
          <p>Escanea este código con la app de tu teléfono y escribe los 6 números que aparecen.</p>
          <Qr texto={iniciar.data.enlace} />
          <p className="break-all text-stone-600">Si no puedes escanearlo, escribe esta clave: <b className="tabular">{iniciar.data.clave}</b></p>
          {pedirCodigo}
          <MensajeError error={confirmar.error} />
          <Boton type="submit" disabled={!codigo || confirmar.isPending}>Activar</Boton>
        </form>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); iniciar.mutate(); }}>
          {pedirContrasena}
          <MensajeError error={iniciar.error} />
          <Boton type="submit" disabled={!contrasena || iniciar.isPending}>Seguir</Boton>
        </form>
      )}
    </section>
  );
}
