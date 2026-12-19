import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { put } from "../api";
import { useAjustes, useModulo } from "../sesion";
import { llenarMensaje, type Ajustes, type ClaveAjuste } from "../../shared/ajustes";
import { Boton, Cargando, Etiqueta, MensajeError, Opcion } from "../componentes/ui";
import { Campo, campo, Interruptor } from "../componentes/campos";
import { IconoCheck } from "../componentes/Iconos";

/** Formulario de varios ajustes que se guardan juntos. */
function useFormAjustes(claves: ClaveAjuste[]) {
  const cliente = useQueryClient();
  const ajustes = useAjustes();
  const [valores, setValores] = useState<Partial<Ajustes>>({});
  useEffect(() => {
    if (ajustes.data) setValores(Object.fromEntries(claves.map((k) => [k, ajustes.data[k]])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ajustes.data]);
  const cambiados = Object.fromEntries(claves.filter((k) => ajustes.data && valores[k] !== ajustes.data[k]).map((k) => [k, valores[k] ?? ""]));
  const guardar = useMutation({
    mutationFn: () => put<Ajustes>("/ajustes", cambiados),
    onSuccess: (a) => cliente.setQueryData(["ajustes"], a),
  });
  const campoDe = (k: ClaveAjuste) => ({
    value: valores[k] ?? "",
    onChange: (e: { target: { value: string } }) => {
      guardar.reset();
      setValores((v) => ({ ...v, [k]: e.target.value }));
    },
  });
  return { ajustes, valores, setValores, campoDe, guardar, hayCambios: Object.keys(cambiados).length > 0 };
}

function BotonGuardar({ f }: { f: ReturnType<typeof useFormAjustes> }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Boton grande disabled={!f.hayCambios || f.guardar.isPending} onClick={() => f.guardar.mutate()}>
        {f.guardar.isPending ? "Guardando…" : "Guardar cambios"}
      </Boton>
      {f.guardar.isSuccess && !f.hayCambios && (
        <span className="flex items-center gap-1 text-lg font-bold text-primario-700">
          <IconoCheck /> Guardado
        </span>
      )}
      <MensajeError error={f.guardar.error} />
    </div>
  );
}

/* ---------------- Negocio y página pública ---------------- */

export function AjustesNegocio() {
  const conPagina = useModulo("pagina_publica");
  const f = useFormAjustes([
    "negocio_nombre",
    "negocio_descripcion",
    "horario",
    "direccion",
    "mapa_url",
    "whatsapp",
    "instagram",
    "tiktok",
    "facebook",
    "mostrar_precios",
  ]);
  if (f.ajustes.isLoading) return <Cargando />;
  return (
    <div className="max-w-3xl space-y-4">
      <h2 className="text-2xl font-black">Negocio y página pública</h2>
      <p className="text-lg text-stone-600">
        {conPagina
          ? "Esto es lo que aparece en la página pública del negocio (la que sale en Google)."
          : "Estos datos se usan en la página pública cuando se prenda ese módulo. Mientras tanto, la página dice «Próximamente»."}
      </p>
      <MensajeError error={f.ajustes.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Campo etiqueta="Nombre del negocio">
            <input className={campo} maxLength={80} {...f.campoDe("negocio_nombre")} />
          </Campo>
        </div>
        <div className="sm:col-span-2">
          <Campo etiqueta="Descripción corta">
            <textarea className={`${campo} min-h-20 py-2`} maxLength={300} {...f.campoDe("negocio_descripcion")} />
          </Campo>
        </div>
        <div className="sm:col-span-2">
          <Campo etiqueta="Horario (una línea por grupo de días)">
            <textarea className={`${campo} min-h-24 py-2`} maxLength={300} {...f.campoDe("horario")} />
          </Campo>
        </div>
        <div className="sm:col-span-2">
          <Campo etiqueta="Dirección">
            <input className={campo} maxLength={200} {...f.campoDe("direccion")} />
          </Campo>
        </div>
        <div className="sm:col-span-2">
          <Campo etiqueta="Enlace de Google Maps" ayuda="En Google Maps: Compartir → Copiar vínculo. Debe empezar con https://">
            <input className={campo} maxLength={300} inputMode="url" {...f.campoDe("mapa_url")} />
          </Campo>
        </div>
        <Campo etiqueta="WhatsApp del negocio" ayuda="Para el botón «Reservar por WhatsApp».">
          <input className={campo} inputMode="tel" maxLength={20} {...f.campoDe("whatsapp")} />
        </Campo>
        <Campo etiqueta="Instagram">
          <input className={campo} inputMode="url" maxLength={300} {...f.campoDe("instagram")} />
        </Campo>
        <Campo etiqueta="TikTok">
          <input className={campo} inputMode="url" maxLength={300} {...f.campoDe("tiktok")} />
        </Campo>
        <Campo etiqueta="Facebook">
          <input className={campo} inputMode="url" maxLength={300} {...f.campoDe("facebook")} />
        </Campo>
      </div>
      <div className="flex items-center gap-4 rounded-3xl bg-white p-4 ring-2 ring-stone-200">
        <div className="flex-1">
          <div className="text-lg font-extrabold">Mostrar precios en la página</div>
          <div className="text-base text-stone-600">Déjalo apagado mientras haya precios de ejemplo en el catálogo.</div>
        </div>
        <Interruptor
          etiqueta="Mostrar precios en la página"
          activo={f.valores.mostrar_precios === "1"}
          alCambiar={(v) => f.setValores((x) => ({ ...x, mostrar_precios: v ? "1" : "0" }))}
        />
      </div>
      <BotonGuardar f={f} />
    </div>
  );
}

/* ---------------- Promo y mensaje de WhatsApp ---------------- */

export function AjustesClientes() {
  const conClientes = useModulo("clientes");
  const conWhatsapp = useModulo("whatsapp");
  const f = useFormAjustes(["fidelidad_cada", "mensaje_listo"]);
  if (f.ajustes.isLoading) return <Cargando />;
  const cada = Number(f.valores.fidelidad_cada ?? 0) || 0;
  const ejemplo = llenarMensaje(f.valores.mensaje_listo ?? "", { nombre: "Ana", placa: "P123ABC", vehiculo: "Carro", total: "Q 60.00" });
  return (
    <div className="max-w-3xl space-y-6">
      {conClientes && (
        <section className="space-y-3">
          <h2 className="text-2xl font-black">Promo de cliente frecuente</h2>
          <p className="text-lg text-stone-600">Cada cierto número de lavados pagados, el siguiente le sale gratis (el lavado, no los extras).</p>
          <div className="flex flex-wrap gap-2">
            {[0, 5, 6, 8, 10].map((n) => (
              <Opcion key={n} activa={cada === n} onClick={() => f.setValores((v) => ({ ...v, fidelidad_cada: String(n) }))}>
                {n === 0 ? "Sin promo" : `Cada ${n}, 1 gratis`}
              </Opcion>
            ))}
          </div>
        </section>
      )}
      {conWhatsapp && (
        <section className="space-y-3">
          <h2 className="text-2xl font-black">Mensaje de «ya está listo»</h2>
          <p className="text-lg text-stone-600">
            Se abre en WhatsApp ya escrito; el lavador solo le da enviar. Puedes usar {"{nombre}"}, {"{placa}"}, {"{vehiculo}"} y {"{total}"}.
          </p>
          <textarea className={`${campo} min-h-28 py-2`} maxLength={500} aria-label="Mensaje de ya está listo" {...f.campoDe("mensaje_listo")} />
          <div className="rounded-2xl bg-[#e7f6ec] p-4 text-lg text-stone-800 ring-2 ring-[#bfe3cb]">
            <Etiqueta>Así se ve</Etiqueta>
            {ejemplo}
          </div>
        </section>
      )}
      <BotonGuardar f={f} />
    </div>
  );
}
