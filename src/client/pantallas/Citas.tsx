import { useState } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, patch, post } from "../api";
import type { Cita } from "../tipos";
import { diaGuatemala, diaLargo, diaRelativo, sumarDias } from "../../shared/fechas";
import { esPlacaValida, normalizarPlaca } from "../../shared/placa";
import { numeroWhatsapp } from "../../shared/ajustes";
import { cuenta } from "../../shared/texto";
import { Boton, MensajeError, Modal, Opcion } from "../componentes/ui";
import { Campo, campo, Encabezado, ListaCargando, Vacio } from "../componentes/campos";
import { IconoEditar, IconoMas, IconoWhatsapp } from "../componentes/Iconos";

const NOMBRE_ESTADO_CITA: Record<Cita["estado"], string> = {
  pendiente: "Pendiente",
  llego: "Llegó",
  cancelada: "Cancelada",
  no_vino: "No vino",
};

/** "14:30" -> "2:30 p. m." */
export function horaBonita(hora: string) {
  const [h = 0, m = 0] = hora.split(":").map(Number);
  const sufijo = h < 12 ? "a. m." : "p. m.";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${sufijo}`;
}

export function Citas() {
  const hoy = diaGuatemala();
  const [verPasadas, setVerPasadas] = useState(false);
  const [form, setForm] = useState<Cita | "nueva" | null>(null);
  const desde = verPasadas ? sumarDias(hoy, -14) : hoy;
  const hasta = verPasadas ? sumarDias(hoy, -1) : sumarDias(hoy, 30);
  const datos = useQuery({
    queryKey: ["citas", desde, hasta],
    queryFn: () => api<{ citas: Cita[] }>(`/citas?desde=${desde}&hasta=${hasta}`),
  });

  const porDia = new Map<string, Cita[]>();
  for (const c of datos.data?.citas ?? []) porDia.set(c.dia, [...(porDia.get(c.dia) ?? []), c]);
  const dias = [...porDia.keys()].sort((a, b) => (verPasadas ? b.localeCompare(a) : a.localeCompare(b)));

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-3 sm:p-4">
      <Encabezado titulo="Citas">
        <Boton onClick={() => setForm("nueva")}>
          <IconoMas /> Nueva cita
        </Boton>
      </Encabezado>
      <div className="flex gap-2">
        <Opcion activa={!verPasadas} onClick={() => setVerPasadas(false)}>
          Próximas
        </Opcion>
        <Opcion activa={verPasadas} onClick={() => setVerPasadas(true)}>
          Pasadas
        </Opcion>
      </div>
      {datos.isLoading && <ListaCargando />}
      <MensajeError error={datos.error} />
      {datos.data && dias.length === 0 && (
        <Vacio>{verPasadas ? "No hubo citas en las últimas dos semanas." : "No hay citas próximas. Los detallados que el cliente aparta van aquí."}</Vacio>
      )}
      {dias.map((dia) => (
        <section key={dia} className="space-y-2">
          <h2 className="text-xl font-black">
            {diaRelativo(dia, hoy)} <span className="text-base font-bold text-stone-500">· {diaLargo(dia)} · {cuenta(porDia.get(dia)!.length, "cita", "citas")}</span>
          </h2>
          <ul className="space-y-2">
            {porDia.get(dia)!.map((c) => (
              <TarjetaCita key={c.id} cita={c} hoy={hoy} alEditar={() => setForm(c)} />
            ))}
          </ul>
        </section>
      ))}
      {form && <FormCita inicial={form === "nueva" ? undefined : form} alCerrar={() => setForm(null)} />}
    </div>
  );
}

export function TarjetaCita({ cita: c, hoy, alEditar }: { cita: Cita; hoy: string; alEditar?: () => void }) {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const cambiar = useMutation({
    mutationFn: (estado: Cita["estado"]) => patch(`/citas/${c.id}`, { estado }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["citas"] }),
  });
  const wa = numeroWhatsapp(c.telefono);
  const pendiente = c.estado === "pendiente";
  // Cancelar pide confirmación ahí mismo (está junto a «Cambiar» y es fácil tocarlo sin querer)
  const [confirmando, setConfirmando] = useState(false);
  return (
    <li className={`rounded-3xl bg-superficie p-4 ring-2 ${pendiente ? "ring-secundario-200" : "ring-stone-200 opacity-75"}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="shrink-0 text-xl font-black whitespace-nowrap tabular-nums text-secundario-800">{horaBonita(c.hora)}</div>
        <div className="min-w-0 flex-1">
          <div className="text-lg font-extrabold">
            {c.nombre}
            {c.placa && <span className="ml-2 rounded-lg bg-stone-100 px-2 py-0.5 font-placa text-base">{c.placa}</span>}
          </div>
          {c.servicio && <div className="text-base text-stone-700">{c.servicio}</div>}
          <div className="text-sm text-stone-500">
            {c.telefono || "Sin teléfono"}
            {c.notas ? ` · ${c.notas}` : ""}
            {!pendiente && ` · ${NOMBRE_ESTADO_CITA[c.estado]}`}
          </div>
        </div>
        {wa && (
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`WhatsApp a ${c.nombre}`}
            className="presionable flex size-12 items-center justify-center rounded-2xl bg-[#1f8f4e] text-white"
          >
            <IconoWhatsapp />
          </a>
        )}
      </div>
      {pendiente && confirmando && (
        <div role="alertdialog" aria-label="Confirmar cancelación" className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-red-50 p-3 ring-2 ring-red-200">
          <span className="mr-auto text-base font-bold text-red-900">¿Cancelar la cita de {c.nombre}?</span>
          <Boton variante="claro" onClick={() => setConfirmando(false)}>
            No, dejarla
          </Boton>
          <Boton
            variante="peligro"
            disabled={cambiar.isPending}
            onClick={() => cambiar.mutate("cancelada", { onSuccess: () => setConfirmando(false) })}
          >
            Sí, cancelar
          </Boton>
        </div>
      )}
      {pendiente && !confirmando && (
        <div className="mt-3 flex flex-wrap gap-2">
          {c.dia <= hoy && (
            <Boton onClick={() => navegar(`/nuevo?cita=${c.id}`)}>Llegó: registrar lavado</Boton>
          )}
          {alEditar && (
            <Boton variante="claro" onClick={alEditar}>
              <IconoEditar /> Cambiar
            </Boton>
          )}
          {c.dia <= hoy && (
            <Boton variante="fantasma" disabled={cambiar.isPending} onClick={() => cambiar.mutate("no_vino")}>
              No vino
            </Boton>
          )}
          <Boton variante="fantasma" className="text-red-700" disabled={cambiar.isPending} onClick={() => setConfirmando(true)}>
            Cancelar cita
          </Boton>
        </div>
      )}
      {(c.estado === "cancelada" || c.estado === "no_vino") && c.dia >= hoy && (
        <div className="mt-3">
          <Boton variante="fantasma" disabled={cambiar.isPending} onClick={() => cambiar.mutate("pendiente")}>
            Volver a pendiente
          </Boton>
        </div>
      )}
      <MensajeError error={cambiar.error} />
    </li>
  );
}

function FormCita({ inicial, alCerrar }: { inicial: Cita | undefined; alCerrar: () => void }) {
  const cliente = useQueryClient();
  const hoy = diaGuatemala();
  const [dia, setDia] = useState(inicial?.dia ?? hoy);
  const [hora, setHora] = useState(inicial?.hora ?? "09:00");
  const [nombre, setNombre] = useState(inicial?.nombre ?? "");
  const [telefono, setTelefono] = useState(inicial?.telefono ?? "");
  const [placa, setPlaca] = useState(inicial?.placa ?? "");
  const [servicio, setServicio] = useState(inicial?.servicio ?? "");
  const [notas, setNotas] = useState(inicial?.notas ?? "");
  const placaN = normalizarPlaca(placa);
  const digitos = telefono.replace(/\D/g, "").length;
  // Qué falta para poder guardar (se dice junto al botón apagado)
  const falta =
    nombre.trim().length < 2
      ? "Escribe el nombre del cliente."
      : dia < hoy
        ? "Elige un día de hoy en adelante."
        : !/^\d{2}:\d{2}$/.test(hora)
          ? "Elige la hora."
          : digitos > 0 && digitos < 8
            ? "Al teléfono le faltan números: son 8."
            : placa.trim() !== "" && !esPlacaValida(placaN)
              ? "Revisa la placa."
              : null;

  const guardar = useMutation({
    mutationFn: () => {
      const cuerpo = {
        dia,
        hora,
        nombre: nombre.trim(),
        telefono: telefono.trim() || null,
        placa: placa.trim() ? placaN : null,
        servicio: servicio.trim() || null,
        notas: notas.trim() || null,
      };
      return inicial ? patch(`/citas/${inicial.id}`, cuerpo) : post("/citas", cuerpo);
    },
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["citas"] });
      alCerrar();
    },
  });

  return (
    <Modal titulo={inicial ? "Cambiar cita" : "Nueva cita"} alCerrar={alCerrar}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Día">
          <input className={campo} type="date" min={hoy} value={dia} onChange={(e) => setDia(e.target.value || hoy)} />
        </Campo>
        <Campo etiqueta="Hora">
          <input className={campo} type="time" step={900} value={hora} onChange={(e) => setHora(e.target.value)} />
        </Campo>
        <Campo etiqueta="Nombre del cliente">
          <input className={campo} autoFocus maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Campo>
        <Campo etiqueta="Teléfono / WhatsApp (opcional)">
          <input className={campo} inputMode="tel" maxLength={20} value={telefono} onChange={(e) => setTelefono(e.target.value.replace(/[^\d\s()+.-]/g, ""))} />
        </Campo>
        <Campo etiqueta="Placa (opcional)">
          <input className={`${campo} font-placa uppercase`} maxLength={20} value={placa} onChange={(e) => setPlaca(e.target.value)} />
        </Campo>
        <Campo etiqueta="Qué se va a hacer (opcional)">
          <input className={campo} maxLength={120} value={servicio} onChange={(e) => setServicio(e.target.value)} placeholder="Ej. Detallado interior" />
        </Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="Notas (opcional)">
            <textarea className={`${campo} min-h-20 py-2`} maxLength={300} value={notas} onChange={(e) => setNotas(e.target.value)} />
          </Campo>
        </div>
        <div className="sm:col-span-2">
          <MensajeError error={guardar.error} />
          <Boton grande className="w-full" disabled={!!falta || guardar.isPending} onClick={() => guardar.mutate()}>
            {guardar.isPending ? "Guardando…" : "Guardar cita"}
          </Boton>
          {falta && <p className="mt-2 text-center text-base text-stone-600">{falta}</p>}
        </div>
      </div>
    </Modal>
  );
}
