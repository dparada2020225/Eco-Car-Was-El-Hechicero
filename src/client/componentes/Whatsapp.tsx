import { useState } from "react";
import { useAjustes } from "../sesion";
import type { Lavado } from "../tipos";
import { formatoQ } from "../../shared/dinero";
import { llenarMensaje, numeroWhatsapp } from "../../shared/ajustes";
import { Boton } from "./ui";
import { campo } from "./campos";
import { IconoWhatsapp } from "./Iconos";

/** Abre WhatsApp con el mensaje de "ya está listo". Si no hay teléfono, lo pide. */
export function AvisarWhatsapp({ lavado, compacto }: { lavado: Lavado; compacto?: boolean }) {
  const ajustes = useAjustes();
  const [pidiendo, setPidiendo] = useState(false);
  const [telefono, setTelefono] = useState("");
  const aPagar = lavado.totalCentavos - lavado.anticipoCentavos;

  function abrir(numero: string) {
    const texto = llenarMensaje(ajustes.data?.mensaje_listo ?? "Tu vehículo placa {placa} ya está listo.", {
      nombre: lavado.clienteNombre,
      placa: lavado.placa,
      vehiculo: lavado.tipoVehiculoNombre,
      total: formatoQ(aPagar),
    });
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
    setPidiendo(false);
  }

  const guardado = numeroWhatsapp(lavado.clienteTelefono);
  const escrito = numeroWhatsapp(telefono);
  if (pidiendo)
    return (
      <div className="flex w-full flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <input
          className={`${campo} w-48 flex-1`}
          inputMode="tel"
          autoFocus
          placeholder="Teléfono del cliente"
          aria-label="Teléfono del cliente"
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && escrito && abrir(escrito)}
        />
        <Boton disabled={!escrito} onClick={() => escrito && abrir(escrito)} className="bg-[#1f8f4e] hover:bg-[#187a42]">
          Abrir WhatsApp
        </Boton>
        <Boton variante="fantasma" onClick={() => setPidiendo(false)}>
          Cancelar
        </Boton>
      </div>
    );
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (guardado) abrir(guardado);
        else setPidiendo(true);
      }}
      aria-label={`Avisar por WhatsApp que ${lavado.placa} está listo`}
      className={`presionable inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#1f8f4e] font-bold text-white hover:bg-[#187a42] ${
        compacto ? "w-12 px-0" : "px-4 text-lg"
      }`}
    >
      <IconoWhatsapp />
      {!compacto && "Avisar"}
    </button>
  );
}
