/**
 * Página pública del negocio (la que se indexa en Google).
 * Es HTML hecho en el servidor, sin JavaScript y SIN ningún enlace ni referencia a la app interna:
 * a la app solo se entra con su propio link.
 *
 * Diseño: rótulo pintado a mano (letra Lilita One con sombra de color) y el banderín de colores
 * que cuelga en el local. Lo único que se mueve solo es la escena del lavado y la galería.
 */
import type { Ajustes } from "../shared/ajustes";
import { numeroWhatsapp } from "../shared/ajustes";
import { formatoQ } from "../shared/dinero";
import { escenaLavado } from "./escena";

export interface ServicioPublico {
  nombre: string;
  tipo: "principal" | "extra";
  /** Precio más bajo entre los tipos de vehículo; null si no se muestran precios */
  desdeCentavos: number | null;
}

export interface DatosPagina {
  origen: string;
  ajustes: Ajustes;
  servicios: ServicioPublico[];
  conCitas: boolean;
}

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ESC[c]);
const enlace = (url: string) => (/^https:\/\//i.test(url.trim()) ? url.trim() : null);
const lineas = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);

/** Lo que hacen, con una foto de su propio trabajo (de su TikTok). */
const ESPECIALIDADES = [
  { titulo: "Lavado con espuma", texto: "Lavado a mano con espuma activa, llantas y rines incluidos.", foto: "espuma-2", alt: "Camioneta cubierta de espuma" },
  { titulo: "Detailing exterior", texto: "Pulido y encerado para que la pintura vuelva a brillar.", foto: "pulido", alt: "Pulidora sobre el capó de un carro negro" },
  { titulo: "Detailing interior", texto: "Asientos, alfombras, tablero y puertas.", foto: "asiento", alt: "Asiento recién lavado fuera del carro" },
  { titulo: "Limpieza profunda", texto: "Extracción de manchas en tapicería y alfombras.", foto: "extraccion", alt: "Extractora limpiando la alfombra" },
  { titulo: "Motos", texto: "También lavamos y detallamos motos.", foto: "moto-1", alt: "Moto naranja con espuma" },
];

const GALERIA: [string, string][] = [
  ["espuma-1", "Carro cubierto de espuma"],
  ["enjuague", "Enjuague a presión"],
  ["tacoma", "Pick-up recién lavado"],
  ["llanta", "Llanta y rin con espuma"],
  ["cera", "Cera lista para aplicar"],
  ["moto-2", "Moto lista para entregar"],
  ["tablero", "Interior limpio"],
  ["espuma-3", "Costado con espuma"],
  ["rin", "Rin con espuma"],
  ["crv", "Camioneta negra brillando"],
  ["motor", "Motor detallado"],
  ["cepillo", "Limpieza de asiento"],
];

const ESTILOS = `
@font-face{font-family:Lilita;src:url(/lilita.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:Nunito;src:url(/nunito.woff2) format("woff2");font-weight:200 1000;font-display:swap}
:root{
  --espuma:#f4f7f9;--blanco:#fff;--carbon:#232529;--texto:#2b2e33;--suave:#5b626b;--borde:#dde5eb;
  --azul:#3d7095;--azul-osc:#2a5476;--agua:#e3eef5;
  --b1:#e0457b;--b2:#f2b632;--b3:#2fa36b;--b4:#3fa2db;
  --salida:cubic-bezier(.16,1,.3,1);--ciclo:9s
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;font-family:Nunito,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--texto);background:var(--espuma);line-height:1.55;font-size:1.0625rem}
a{color:inherit}
img{display:block;max-width:100%}
:focus-visible{outline:3px solid var(--b4);outline-offset:3px;border-radius:6px}
.ancho{max-width:72rem;margin:0 auto;padding-left:1.25rem;padding-right:1.25rem}
.rotulo{font-family:Lilita,Nunito,sans-serif;font-weight:400;letter-spacing:.01em;line-height:1;color:var(--carbon)}

/* Encabezado y banderín */
.cabecera{background:var(--blanco)}
.barra{display:flex;align-items:center;gap:.8rem;padding-top:.7rem;padding-bottom:.7rem}
.barra img{width:2.9rem;height:2.9rem}
.barra .nombre{font-size:1.25rem}
.menu{margin-left:auto;display:flex;align-items:center;gap:1.4rem;font-weight:800}
.menu a{text-decoration:none;color:var(--suave)}
.menu a:hover{color:var(--carbon)}
.banderin{height:30px;background:var(--blanco) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='136' height='30'%3E%3Cpath d='M0 3 Q68 9 136 3' stroke='%23596068' stroke-width='1.5' fill='none'/%3E%3Cpath d='M4 4 L30 5.6 L17 26 Z' fill='%23e0457b'/%3E%3Cpath d='M38 6 L64 7 L51 28 Z' fill='%23f2b632'/%3E%3Cpath d='M72 7 L98 6.6 L85 28 Z' fill='%232fa36b'/%3E%3Cpath d='M106 5.6 L132 4 L119 26 Z' fill='%233fa2db'/%3E%3C/svg%3E") repeat-x 0 0;border-bottom:1px solid var(--borde)}

/* Botones */
.boton{display:inline-flex;align-items:center;justify-content:center;gap:.55rem;min-height:3.25rem;padding:0 1.35rem;border-radius:.9rem;font-weight:900;font-size:1.08rem;text-decoration:none;border:2px solid transparent;transition:transform .16s var(--salida),background-color .15s,border-color .15s}
.boton:active{transform:scale(.97)}
.principal{background:var(--azul);color:#fff}.principal:hover{background:var(--azul-osc)}
.wa{background:#1f8f4e;color:#fff}.wa:hover{background:#187a42}
.linea{background:var(--blanco);border-color:var(--borde);color:var(--carbon)}.linea:hover{border-color:var(--azul)}
.acciones{display:flex;flex-wrap:wrap;gap:.7rem}

/* Portada */
.portada{padding:3rem 0 3.5rem}
.portada .ancho{display:grid;grid-template-columns:1fr 1.08fr;gap:2.5rem;align-items:center}
.portada h1{font-size:clamp(2.7rem,6.4vw,4.9rem);margin:0 0 1.1rem;text-shadow:.045em .045em 0 var(--b4);max-width:11ch}
.portada .bajada{font-size:1.22rem;color:var(--suave);max-width:34rem;margin:0 0 1.6rem}
.portada .direccion{display:flex;gap:.45rem;align-items:center;margin-top:1.4rem;color:var(--suave);font-weight:700}
.lavadero{background:var(--agua);border-radius:1.75rem;padding:1.1rem 1.1rem .9rem;border:1px solid #d3e3ed}
.escena{display:block;width:100%;height:auto}
.pasos{display:flex;justify-content:center;gap:.4rem;margin-top:.5rem}
.paso{padding:.3rem .85rem;border-radius:999px;font-weight:800;font-size:.95rem;color:var(--suave);background:transparent}

/* Secciones */
section{padding:3.5rem 0}
h2{font-size:clamp(2rem,4.2vw,2.8rem);margin:0 0 .6rem;text-shadow:.05em .05em 0 var(--b2)}
.intro{color:var(--suave);font-size:1.12rem;margin:0 0 1.8rem;max-width:40rem}

.servicios{display:grid;gap:1rem;grid-template-columns:repeat(6,1fr)}
.servicio{background:var(--blanco);border:1px solid var(--borde);border-radius:1rem;overflow:hidden;display:flex;flex-direction:column;grid-column:span 2}
.servicio:nth-child(1),.servicio:nth-child(2){grid-column:span 3}
.servicio img{width:100%;height:15rem;object-fit:cover}
.servicio:nth-child(1) img,.servicio:nth-child(2) img{height:19rem}
.servicio div{padding:1rem 1.15rem 1.2rem}
.servicio h3{font-family:Lilita,Nunito,sans-serif;font-weight:400;font-size:1.45rem;margin:0 0 .25rem;color:var(--carbon)}
.servicio p{margin:0;color:var(--suave)}

.precios{margin-top:2rem;background:var(--blanco);border:1px solid var(--borde);border-radius:1rem;padding:1.2rem 1.4rem}
.precios h3{margin:0 0 .6rem;font-size:1.2rem}
.precios ul{list-style:none;margin:0;padding:0;columns:2 16rem;column-gap:2.5rem}
.precios li{display:flex;justify-content:space-between;gap:1rem;padding:.4rem 0;border-bottom:1px solid var(--borde);break-inside:avoid}
.precios .nota{margin:.8rem 0 0;color:var(--suave);font-size:.95rem}

/* Galería que se mueve */
.trabajos{background:var(--carbon);color:#fff;overflow:hidden}
.trabajos h2{color:#fff;text-shadow:.05em .05em 0 var(--b1)}
.trabajos .intro{color:#c5c9cf}
.cinta{display:flex;gap:.9rem;width:max-content;animation:correr 70s linear infinite}
.cinta + .cinta{margin-top:.9rem;animation-direction:reverse;animation-duration:80s}
.galeria:hover .cinta,.galeria:focus-within .cinta{animation-play-state:paused}
.cinta img{width:11.5rem;height:20.4rem;object-fit:cover;border-radius:.85rem;background:#33363b}
@keyframes correr{to{transform:translateX(-50%)}}
.trabajos .acciones{margin-top:2rem}

/* Visítanos */
.visitanos .ancho{display:grid;grid-template-columns:1fr 1.15fr;gap:2rem;align-items:start}
.dato{display:flex;gap:.6rem;align-items:flex-start;margin:0 0 1rem;font-size:1.1rem}
.dato svg{flex-shrink:0;margin-top:.2rem;color:var(--azul)}
.horario p{margin:.1rem 0;font-weight:700}
.redes{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1.4rem}
.redes a{border:1px solid var(--borde);background:var(--blanco);border-radius:.8rem;padding:.6rem 1rem;font-weight:800;text-decoration:none}
.redes a:hover{border-color:var(--azul)}
.mapa{width:100%;height:24rem;border:0;border-radius:1.25rem;background:var(--agua)}
footer{background:var(--carbon);color:#b9bec5;padding:1.8rem 0;font-size:.95rem}
footer .ancho{display:flex;align-items:center;gap:.8rem}
footer img{width:2.4rem;height:2.4rem;background:#fff;border-radius:50%;padding:.15rem}

/* Escena del lavado */
.auto{animation:manejar var(--ciclo) infinite}
@keyframes manejar{
  0%{transform:translateX(-700px);animation-timing-function:var(--salida)}
  11%{transform:translateX(0)}
  86%{transform:translateX(0);animation-timing-function:cubic-bezier(.5,0,.75,.3)}
  97%,100%{transform:translateX(760px)}
}
.rueda{transform-box:fill-box;transform-origin:50% 50%;animation:girar var(--ciclo) infinite}
@keyframes girar{
  0%{transform:rotate(0);animation-timing-function:var(--salida)}
  11%{transform:rotate(420deg)}
  86%{transform:rotate(420deg);animation-timing-function:cubic-bezier(.5,0,.75,.3)}
  97%,100%{transform:rotate(1180deg)}
}
.sucio{animation:limpiar var(--ciclo) linear infinite}
@keyframes limpiar{0%,40%{clip-path:inset(0 0 0 0)}64%,100%{clip-path:inset(0 0 0 100%)}}
.burbuja{transform-box:fill-box;transform-origin:50% 50%;animation:espumar var(--ciclo) infinite both;animation-delay:var(--d)}
@keyframes espumar{
  0%,13%{transform:scale(0);animation-timing-function:cubic-bezier(.34,1.56,.64,1)}
  20%,78%{transform:scale(1)}
  80%,100%{transform:scale(0)}
}
.agua{animation:enjuagar var(--ciclo) linear infinite}
@keyframes enjuagar{
  0%,37%{transform:translateX(100px);opacity:0}
  40%{transform:translateX(100px);opacity:1}
  64%{transform:translateX(512px);opacity:1}
  67%,100%{transform:translateX(512px);opacity:0}
}
.chorro{stroke-dasharray:7 9;animation:caer .45s linear infinite}
@keyframes caer{to{stroke-dashoffset:-16}}
.reflejo{animation:reflejar var(--ciclo) infinite}
@keyframes reflejar{
  0%,65%{transform:translateX(-120px);opacity:0;animation-timing-function:var(--salida)}
  67%{opacity:1}
  80%{transform:translateX(620px);opacity:1}
  81%,100%{transform:translateX(620px);opacity:0}
}
.brillo{transform-box:fill-box;transform-origin:50% 50%;opacity:0;animation:destellar var(--ciclo) infinite both;animation-delay:var(--d)}
@keyframes destellar{
  0%,68%{transform:scale(0) rotate(0);opacity:0}
  72%{transform:scale(1) rotate(45deg);opacity:1}
  78%,100%{transform:scale(0) rotate(90deg);opacity:0}
}
.paso{animation:var(--n) var(--ciclo) infinite}
@keyframes paso1{0%,12%{background:transparent;color:var(--suave)}13%,38%{background:var(--blanco);color:var(--carbon)}39%,100%{background:transparent;color:var(--suave)}}
@keyframes paso2{0%,38%{background:transparent;color:var(--suave)}39%,65%{background:var(--blanco);color:var(--carbon)}66%,100%{background:transparent;color:var(--suave)}}
@keyframes paso3{0%,65%{background:transparent;color:var(--suave)}66%,86%{background:var(--blanco);color:var(--carbon)}87%,100%{background:transparent;color:var(--suave)}}

@media (max-width:56rem){
  .portada .ancho,.visitanos .ancho{grid-template-columns:1fr}
  .portada{padding-top:2rem}
  .servicios{grid-template-columns:1fr 1fr}
  .servicio,.servicio:nth-child(1),.servicio:nth-child(2){grid-column:span 1}
  .servicio:nth-child(1){grid-column:span 2}
  .servicio img,.servicio:nth-child(2) img{height:13rem}
}
@media (max-width:40rem){
  .menu{display:none}
  .servicios{grid-template-columns:1fr}
  .servicio:nth-child(1){grid-column:span 1}
  .servicio img,.servicio:nth-child(1) img{height:14rem}
  .cinta img{width:9rem;height:16rem}
  .mapa{height:18rem}
  section{padding:2.6rem 0}
}
@media (prefers-reduced-motion:reduce){
  html{scroll-behavior:auto}
  .auto,.rueda,.sucio,.agua,.burbuja,.reflejo,.chorro,.paso,.cinta,.boton{animation:none!important;transition:none!important}
  .sucio,.agua,.reflejo{display:none}
  .brillo{opacity:1;transform:none}
  .galeria{overflow-x:auto}
  .cinta + .cinta{display:none}
}
`;

const ICONO = {
  wa: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5 5 16.3A8.5 8.5 0 1 1 8 19.2z"/><path d="M9 9.5c.3 2.6 2.4 4.9 5.2 5.4l1.3-1.4-2-1-1 .8c-.9-.4-1.7-1.2-2.1-2.1l.8-1-1-2z"/></svg>`,
  pin: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`,
  reloj: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
};

function cabeza(titulo: string, descripcion: string, origen: string, indexar: boolean, extra = "") {
  return `<!doctype html>
<html lang="es-GT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
<meta name="robots" content="${indexar ? "index, follow" : "noindex, nofollow"}">
<link rel="canonical" href="${esc(origen)}/">
<meta name="theme-color" content="#ffffff">
<link rel="icon" type="image/svg+xml" href="/logo.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/iconos/favicon-32.png">
<link rel="apple-touch-icon" href="/iconos/apple-touch-icon.png">
<link rel="preload" href="/lilita.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/nunito.woff2" as="font" type="font/woff2" crossorigin>
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(origen)}/">
<meta property="og:image" content="${esc(origen)}/fotos/espuma-2.webp">
<meta property="og:locale" content="es_GT">
<style>${ESTILOS}</style>
${extra}
</head>`;
}

/** Página mientras el módulo está apagado: no se indexa. */
export function paginaProximamente(origen: string, nombre: string) {
  return `${cabeza(nombre, "Muy pronto.", origen, false)}
<body><main style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:2rem">
<img src="/logo.svg" alt="" width="144" height="144" style="width:9rem;height:9rem;margin-bottom:1.5rem">
<h1 class="rotulo" style="margin:0 0 .5rem;font-size:2.4rem">${esc(nombre)}</h1><p style="color:var(--suave);margin:0">Muy pronto.</p></main></body></html>`;
}

/** Dirección que no existe en la página pública. */
export function paginaNoEncontrada(nombre: string) {
  return `<!doctype html><html lang="es-GT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Página no encontrada | ${esc(nombre)}</title></head>
<body style="font-family:system-ui,sans-serif;min-height:100vh;margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;text-align:center;padding:2rem;color:#2b2e33">
<p style="margin:0;font-size:1.3rem;font-weight:700">Esta página no existe.</p><a href="/" style="color:#3d7095;font-weight:700">Ir a ${esc(nombre)}</a></body></html>`;
}

const foto = (nombre: string, alt: string, extra = "") =>
  `<img src="/fotos/${nombre}.webp" alt="${esc(alt)}" width="405" height="720" loading="lazy" decoding="async"${extra}>`;

export function paginaPublica(d: DatosPagina) {
  const a = d.ajustes;
  const nombre = a.negocio_nombre.trim() || "Car Wash";
  const descripcion = a.negocio_descripcion.trim();
  const direccion = a.direccion.trim();
  const wa = numeroWhatsapp(a.whatsapp);
  const textoWa = d.conCitas ? "Hola, quiero reservar un espacio para un detallado." : "Hola, quiero información.";
  const urlWa = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(textoWa)}` : null;
  const mapa = enlace(a.mapa_url);
  const redes: [string, string][] = [];
  for (const [n, u] of [["TikTok", a.tiktok], ["Instagram", a.instagram], ["Facebook", a.facebook]] as const) {
    const url = enlace(u);
    if (url) redes.push([n, url]);
  }
  const tiktok = redes.find((r) => r[0] === "TikTok")?.[1];
  const horario = lineas(a.horario);
  const conPrecios = d.servicios.filter((s) => s.desdeCentavos !== null);
  const mapaEmbebido = direccion ? `https://www.google.com/maps?q=${encodeURIComponent(`${nombre}, ${direccion}`)}&output=embed` : null;

  // Datos estructurados para Google (negocio local)
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "AutoWash",
    name: nombre,
    description: descripcion || undefined,
    url: `${d.origen}/`,
    image: [`${d.origen}/logo.svg`, `${d.origen}/fotos/espuma-2.webp`],
    telephone: wa ? `+${wa}` : undefined,
    address: direccion ? { "@type": "PostalAddress", streetAddress: direccion, addressCountry: "GT" } : undefined,
    hasMap: mapa ?? undefined,
    sameAs: redes.length ? redes.map((r) => r[1]) : undefined,
  };
  const jsonLd = `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`;

  const botonWa = (texto: string) =>
    urlWa ? `<a class="boton wa" href="${esc(urlWa)}" target="_blank" rel="noopener">${ICONO.wa}${esc(texto)}</a>` : "";
  const botonMapa = (clase: string) =>
    mapa ? `<a class="boton ${clase}" href="${esc(mapa)}" target="_blank" rel="noopener">${ICONO.pin}Cómo llegar</a>` : "";
  const accionPrincipal = urlWa ? botonWa(d.conCitas ? "Reservar por WhatsApp" : "Escríbenos por WhatsApp") : botonMapa("principal");

  // La cinta va dos veces seguida para que el movimiento no tenga corte; la copia no la leen los lectores de pantalla
  const cinta = (orden: [string, string][]) => {
    const fotos = orden.map(([n, alt]) => foto(n, alt)).join("");
    const copia = orden.map(([n]) => foto(n, "", ' aria-hidden="true"')).join("");
    return `<div class="cinta">${fotos}${copia}</div>`;
  };

  const titulo = `${nombre}${descripcion ? ` | ${descripcion.split(".")[0]}` : ""}`;
  return `${cabeza(titulo, descripcion || nombre, d.origen, true, jsonLd)}
<body>
<header class="cabecera">
<div class="ancho barra">
<img src="/logo.svg" alt="" width="46" height="46">
<span class="rotulo nombre">${esc(nombre)}</span>
<nav class="menu" aria-label="Secciones"><a href="#servicios">Servicios</a><a href="#trabajos">Trabajos</a><a href="#visitanos">Visítanos</a></nav>
</div>
<div class="banderin" aria-hidden="true"></div>
</header>
<main>
<div class="portada"><div class="ancho">
<div>
<h1 class="rotulo">${esc(nombre)}</h1>
${descripcion ? `<p class="bajada">${esc(descripcion)}</p>` : ""}
<div class="acciones">${accionPrincipal}<a class="boton linea" href="#trabajos">Ver trabajos</a></div>
${direccion ? `<p class="direccion">${ICONO.pin}${esc(direccion)}</p>` : ""}
</div>
<div class="lavadero">
${escenaLavado()}
<div class="pasos" aria-hidden="true"><span class="paso" style="--n:paso1">Espuma</span><span class="paso" style="--n:paso2">Enjuague</span><span class="paso" style="--n:paso3">Brillo</span></div>
</div>
</div></div>

<section id="servicios"><div class="ancho">
<h2 class="rotulo">Lo que hacemos</h2>
<p class="intro">Carros, camionetas y motos, por fuera y por dentro.</p>
<div class="servicios">${ESPECIALIDADES.map(
    (s) => `<article class="servicio">${foto(s.foto, s.alt)}<div><h3>${esc(s.titulo)}</h3><p>${esc(s.texto)}</p></div></article>`,
  ).join("")}</div>
${
  conPrecios.length
    ? `<div class="precios"><h3>Precios</h3><ul>${conPrecios
        .map((s) => `<li><span>${esc(s.nombre)}</span><b>Desde ${esc(formatoQ(s.desdeCentavos!))}</b></li>`)
        .join("")}</ul><p class="nota">El precio depende del tamaño del vehículo.</p></div>`
    : ""
}
</div></section>

<section id="trabajos" class="trabajos">
<div class="ancho">
<h2 class="rotulo">Así quedan</h2>
<p class="intro">Fotos de nuestro trabajo en ${esc(direccion ? "Ciudad Vieja" : "el local")}. Pasa el cursor para detenerlas.</p>
</div>
<div class="galeria" tabindex="0" aria-label="Galería de trabajos">
${cinta(GALERIA.slice(0, 6).concat(GALERIA.slice(6)))}
${cinta(GALERIA.slice(6).concat(GALERIA.slice(0, 6)).reverse())}
</div>
${tiktok ? `<div class="ancho"><div class="acciones"><a class="boton linea" href="${esc(tiktok)}" target="_blank" rel="noopener">Ver más en TikTok</a></div></div>` : ""}
</section>

<section id="visitanos" class="visitanos"><div class="ancho">
<div>
<h2 class="rotulo">Visítanos</h2>
${direccion ? `<p class="dato">${ICONO.pin}<span>${esc(direccion)}</span></p>` : ""}
${horario.length ? `<div class="dato horario">${ICONO.reloj}<div>${horario.map((l) => `<p>${esc(l)}</p>`).join("")}</div></div>` : ""}
<div class="acciones">${botonMapa("principal")}${botonWa("WhatsApp")}</div>
${redes.length ? `<div class="redes">${redes.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join("")}</div>` : ""}
</div>
${mapaEmbebido ? `<iframe class="mapa" src="${esc(mapaEmbebido)}" title="Mapa de ${esc(nombre)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>` : ""}
</div></section>
</main>
<footer><div class="ancho"><img src="/logo.svg" alt="" width="35" height="35"><span>© ${new Date().getFullYear()} ${esc(nombre)}</span></div></footer>
</body></html>`;
}
