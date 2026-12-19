/** Datos del negocio y opciones que el dueño cambia en Ajustes. Todo se guarda como texto. */
export const AJUSTES = {
  negocio_nombre: { porDefecto: "Eco Car Wash El Hechicero", max: 80 },
  negocio_descripcion: {
    porDefecto: "Detailing profesional interior y exterior, car wash y limpieza profunda.",
    max: 400,
  },
  horario: {
    porDefecto: "Lunes a viernes: 8:00 a. m. a 6:00 p. m.\nSábado y domingo: 7:00 a. m. a 6:00 p. m.",
    max: 300,
  },
  direccion: { porDefecto: "", max: 200 },
  mapa_url: { porDefecto: "", max: 500 },
  // Número de WhatsApp del negocio (8 dígitos de Guatemala, sin +502)
  whatsapp: { porDefecto: "", max: 20 },
  instagram: { porDefecto: "https://www.instagram.com/eco_carwash_el_hechicero/", max: 200 },
  tiktok: { porDefecto: "", max: 200 },
  facebook: { porDefecto: "", max: 200 },
  // "1" = la página pública muestra precios del catálogo
  mostrar_precios: { porDefecto: "0", max: 1 },
  // Mensaje de WhatsApp cuando el carro está listo. Se reemplazan {nombre}, {placa}, {vehiculo}, {total}.
  mensaje_listo: {
    porDefecto:
      "Hola {nombre} 👋, tu {vehiculo} placa {placa} ya está listo en Eco Car Wash El Hechicero. Total: {total}. ¡Te esperamos!",
    max: 500,
  },
  // Fidelidad: cada cuántos lavados pagados el siguiente es gratis. "0" = sin promo.
  fidelidad_cada: { porDefecto: "0", max: 3 },
} as const satisfies Record<string, { porDefecto: string; max: number }>;

export type ClaveAjuste = keyof typeof AJUSTES;
export type Ajustes = Record<ClaveAjuste, string>;
export const CLAVES_AJUSTES = Object.keys(AJUSTES) as ClaveAjuste[];

export function esClaveAjuste(x: string): x is ClaveAjuste {
  return x in AJUSTES;
}

export function ajustesCompletos(guardados: { clave: string; valor: string }[]): Ajustes {
  const a = Object.fromEntries(CLAVES_AJUSTES.map((k) => [k, AJUSTES[k].porDefecto])) as Ajustes;
  for (const g of guardados) if (esClaveAjuste(g.clave)) a[g.clave] = g.valor;
  return a;
}

/** Deja solo dígitos; acepta 8 dígitos (Guatemala) o 11 con 502. Devuelve el número para wa.me o null. */
export function numeroWhatsapp(telefono: string | null | undefined): string | null {
  const d = (telefono ?? "").replace(/\D/g, "");
  if (d.length === 8) return `502${d}`;
  if (d.length === 11 && d.startsWith("502")) return d;
  if (d.length >= 10 && d.length <= 15) return d;
  return null;
}

/** Llena el mensaje de "listo" con los datos del lavado. */
export function llenarMensaje(plantilla: string, datos: { nombre?: string | null; placa: string; vehiculo: string; total: string }) {
  return plantilla
    .replaceAll("{nombre}", datos.nombre?.trim() || "")
    .replaceAll("{placa}", datos.placa)
    .replaceAll("{vehiculo}", datos.vehiculo.toLowerCase())
    .replaceAll("{total}", datos.total)
    .replace(/\s+,/g, ",")
    .replace(/ {2,}/g, " ")
    .trim();
}
