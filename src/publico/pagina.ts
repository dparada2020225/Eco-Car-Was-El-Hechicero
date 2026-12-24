/**
 * Página pública del negocio (la que se indexa en Google).
 * Es HTML hecho en el servidor y SIN ningún enlace ni referencia a la app interna:
 * a la app solo se entra con su propio link.
 *
 * Diseño:
 * - Portada: carrusel de servicios. El fondo cambia al color de cada servicio (los del banderín
 *   del local) y la foto principal se hunde en la espuma mientras la siguiente pasa al frente.
 * - "Cada carro tiene su historia": sección oscura con un globo de puntos que gira y marca el local.
 * - El detallado animado, los servicios, la galería que se mueve y el mapa.
 * Sin JavaScript se ve igual de completa (primer servicio fijo, globo sin dibujar).
 */
import type { Ajustes } from "../shared/ajustes";
import { numeroWhatsapp } from "../shared/ajustes";
import { formatoQ } from "../shared/dinero";
import { escenaDetallado, pasosDetallado } from "./escena";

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

/** Lo que hacen, con una foto de su propio trabajo (de su TikTok) y el color de su portada. */
const ESPECIALIDADES = [
  { titulo: "Lavado con espuma", texto: "Lavado a mano con espuma activa, llantas y rines incluidos.", foto: "espuma-2", alt: "Camioneta cubierta de espuma", color: "#2775b0" },
  { titulo: "Detailing exterior", texto: "Pulido y encerado para que la pintura vuelva a brillar.", foto: "pulido", alt: "Pulidora sobre el capó de un carro negro", color: "#4b47b3" },
  { titulo: "Detailing interior", texto: "Asientos, alfombras, tablero y puertas.", foto: "asiento", alt: "Asiento recién lavado fuera del carro", color: "#21845a" },
  { titulo: "Limpieza profunda", texto: "Extracción de manchas en tapicería y alfombras.", foto: "extraccion", alt: "Extractora limpiando la alfombra", color: "#b5307a" },
  { titulo: "Motos", texto: "También lavamos y detallamos motos.", foto: "moto-1", alt: "Moto naranja con espuma", color: "#a8600f" },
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

/** Ciudad Vieja, Sacatepéquez (donde está el local), para el globo. */
const LOCAL = { lat: 14.524, lon: -90.765 };

const ESTILOS = `
@font-face{font-family:Lilita;src:url(/lilita.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:Nunito;src:url(/nunito.woff2) format("woff2");font-weight:200 1000;font-display:swap}
@font-face{font-family:Instrument;src:url(/instrument.woff2) format("woff2");font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:Instrument;src:url(/instrument-italica.woff2) format("woff2");font-weight:400;font-style:italic;font-display:swap}
:root{
  --espuma:#f4f7f9;--blanco:#fff;--carbon:#232529;--titulo:#232529;--borde-agua:#d3e3ed;color-scheme:light dark;--texto:#2b2e33;--suave:#5b626b;--borde:#dde5eb;
  --azul:#2775b0;--azul-osc:#1f5f8f;--agua:#e3eef5;
  --noche:#07131b;--noche-2:#0c1d28;--turquesa:#5fe0cf;--niebla:#9fb4bf;
  --salida:cubic-bezier(.23,1,.32,1);--en-salida:cubic-bezier(.77,0,.175,1)
}
/* Modo oscuro: sigue al teléfono o compu del visitante. La portada de color y la sección de noche ya son oscuras; aquí solo cambian las secciones claras. */
@media (prefers-color-scheme:dark){:root{--espuma:#0e171d;--blanco:#16222a;--titulo:#eef3f6;--texto:#d5dee4;--suave:#9aa9b3;--borde:#26343e;--agua:#122a38;--borde-agua:#1f3b4d}
.ola i{background:radial-gradient(circle at 35% 30%,#dfe9ef 0 30%,#9db3c1 70%)}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;font-family:Nunito,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--texto);background:var(--espuma);line-height:1.55;font-size:1.0625rem}
a{color:inherit}
img{display:block;max-width:100%}
:focus-visible{outline:3px solid #fff;outline-offset:3px;border-radius:8px;box-shadow:0 0 0 6px rgba(0,0,0,.35)}
.ancho{max-width:76rem;margin:0 auto;padding-left:1.25rem;padding-right:1.25rem}
.rotulo{font-family:Lilita,Nunito,sans-serif;font-weight:400;letter-spacing:.01em;line-height:1;color:var(--titulo)}

/* Botones */
.boton{display:inline-flex;align-items:center;justify-content:center;gap:.55rem;min-height:3.25rem;padding:0 1.35rem;border-radius:999px;font-weight:900;font-size:1.05rem;text-decoration:none;border:2px solid transparent;transition:transform .16s var(--salida),background-color .2s,border-color .2s,color .2s;cursor:pointer;font-family:inherit}
.boton:active{transform:scale(.97)}
.principal{background:var(--azul);color:#fff}
.wa{background:#1f8f4e;color:#fff}
.linea{background:var(--blanco);border-color:var(--borde);color:var(--titulo)}
@media (hover:hover){.principal:hover{background:var(--azul-osc)}.wa:hover{background:#187a42}.linea:hover{border-color:var(--azul)}}
.acciones{display:flex;flex-wrap:wrap;gap:.7rem}

/* ───────── Portada: carrusel con cambio de color ───────── */
.portada{--fondo:${ESPECIALIDADES[0].color};position:relative;background-color:var(--fondo);color:#fff;overflow:hidden;transition:background-color .9s var(--salida);isolation:isolate}
.portada::before{content:"";position:absolute;inset:0;background:radial-gradient(60rem 34rem at 72% 58%,rgba(255,255,255,.22),transparent 62%),radial-gradient(40rem 30rem at 0% 0%,rgba(0,0,0,.18),transparent 70%);z-index:-1;pointer-events:none}
.barra{display:flex;align-items:center;gap:.8rem;padding-top:1rem;padding-bottom:1rem;position:relative;z-index:8}
.barra img{width:2.9rem;height:2.9rem;background:#fff;border-radius:50%;padding:.12rem}
.barra .nombre{font-size:1.2rem;color:#fff}
.menu{margin-left:auto;display:flex;align-items:center;gap:.2rem;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.28);padding:.3rem;border-radius:999px;font-weight:800;font-size:.98rem;backdrop-filter:blur(6px)}
.menu a{text-decoration:none;color:#fff;padding:.4rem .9rem;border-radius:999px;transition:background-color .2s,color .2s}
.menu a:first-child{background:#fff;color:var(--carbon)}
@media (hover:hover){.menu a:not(:first-child):hover{background:rgba(255,255,255,.18)}}
.portada-cuerpo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:2rem;align-items:center;min-height:36rem;padding-top:1rem;padding-bottom:7.5rem;position:relative;z-index:3}
.portada h1{color:#fff;font-size:clamp(3rem,6.6vw,5.6rem);margin:0 0 1.1rem;text-shadow:0 .06em 0 rgba(0,0,0,.22),0 .3em .6em rgba(0,0,0,.12);max-width:10ch;line-height:.95}
.portada .bajada{font-size:1.2rem;max-width:30rem;margin:0 0 1.6rem;color:#fff;font-weight:600}
.portada .wa,.portada .principal{background:#fff;color:var(--carbon)}
.portada .wa svg{color:#1f8f4e}
.portada .linea{background:transparent;border-color:rgba(255,255,255,.7);color:#fff}
@media (hover:hover){.portada .wa:hover,.portada .principal:hover{background:#f1f4f6}.portada .linea:hover{border-color:#fff;background:rgba(255,255,255,.12)}}
.portada .direccion{display:flex;gap:.45rem;align-items:center;margin:1.3rem 0 0;font-weight:700;color:#fff}
.elegir{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:1.6rem}
.elegir button{font:inherit;font-weight:800;font-size:.92rem;color:#fff;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:.38rem .85rem;cursor:pointer;transition:background-color .2s,color .2s,transform .16s var(--salida)}
.elegir button:active{transform:scale(.97)}
.elegir button[aria-pressed="true"]{background:#fff;color:var(--carbon);border-color:#fff}
@media (hover:hover){.elegir button[aria-pressed="false"]:hover{background:rgba(255,255,255,.22)}}

.escaparate{position:relative;align-self:stretch;min-height:30rem;container-type:inline-size}
.tarjeta{position:absolute;left:0;bottom:-7rem;width:42cqw;margin:0;transform-origin:50% 100%;transition:transform .85s var(--salida),opacity .6s var(--salida),filter .6s;will-change:transform}
.tarjeta img{width:100%;aspect-ratio:9/16;height:auto;object-fit:cover;border-radius:1.6rem;box-shadow:0 1.6rem 3rem rgba(0,0,0,.28),0 0 0 .35rem rgba(255,255,255,.9)}
.tarjeta figcaption{white-space:nowrap;position:absolute;left:1rem;top:1rem;background:#fff;color:var(--carbon);font-weight:900;font-size:.95rem;padding:.35rem .8rem;border-radius:999px;box-shadow:0 .4rem 1rem rgba(0,0,0,.15);opacity:0;transform:translateY(-.4rem);transition:opacity .3s var(--salida),transform .3s var(--salida)}
.tarjeta[data-pos="0"]{transform:translate(3cqw,0) rotate(-3deg);z-index:4}
.tarjeta[data-pos="0"] figcaption{opacity:1;transform:none;transition-delay:.35s}
.tarjeta[data-pos="1"]{transform:translate(40cqw,-9cqw) rotate(4deg) scale(.66);z-index:3;filter:saturate(.9)}
.tarjeta[data-pos="2"]{transform:translate(63cqw,-17cqw) rotate(-3deg) scale(.45);z-index:2;filter:saturate(.8) brightness(.95)}
.tarjeta[data-pos="3"]{transform:translate(92cqw,-20cqw) rotate(2deg) scale(.36);z-index:1;opacity:0}
.tarjeta[data-pos="4"]{transform:translate(1cqw,46cqw) rotate(-7deg) scale(.94);z-index:5;opacity:0}
.mandos{position:absolute;right:0;top:.4rem;display:flex;gap:.45rem;z-index:6}
.mandos button{width:2.75rem;height:2.75rem;border-radius:50%;border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.14);color:#fff;display:grid;place-items:center;cursor:pointer;transition:background-color .2s,transform .16s var(--salida)}
.mandos button:active{transform:scale(.94)}
@media (hover:hover){.mandos button:hover{background:rgba(255,255,255,.28)}}
.mandos .reanudar,.pausado .mandos .detener{display:none}
.pausado .mandos .reanudar{display:grid}
.ola{position:absolute;left:0;right:0;bottom:-1px;height:8.5rem;z-index:6;pointer-events:none}
.ola svg{position:absolute;inset:0;width:100%;height:100%}
.ola i{position:absolute;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff 0 30%,var(--espuma) 70%);box-shadow:inset 0 -2px 4px rgba(39,117,176,.12)}

/* ───────── Secciones ───────── */
section{padding:4rem 0}
.portada{padding:0}
h2{font-size:clamp(2.1rem,4.4vw,3rem);margin:0 0 .6rem}
.intro{color:var(--suave);font-size:1.12rem;margin:0 0 1.8rem;max-width:40rem}

.servicios{display:grid;gap:1rem;grid-template-columns:repeat(6,1fr)}
.servicio{background:var(--blanco);border:1px solid var(--borde);border-radius:1.25rem;overflow:hidden;display:flex;flex-direction:column;grid-column:span 2}
.servicio:nth-child(1),.servicio:nth-child(2){grid-column:span 3}
.servicio img{width:100%;height:15rem;object-fit:cover}
.servicio:nth-child(1) img,.servicio:nth-child(2) img{height:19rem}
.servicio div{padding:1rem 1.15rem 1.2rem;border-top:.35rem solid var(--c)}
.servicio h3{font-family:Lilita,Nunito,sans-serif;font-weight:400;font-size:1.45rem;margin:0 0 .25rem;color:var(--titulo)}
.servicio p{margin:0;color:var(--suave)}
.precios{margin-top:2rem;background:var(--blanco);border:1px solid var(--borde);border-radius:1rem;padding:1.2rem 1.4rem}
.precios h3{margin:0 0 .6rem;font-size:1.2rem}
.precios ul{list-style:none;margin:0;padding:0;columns:2 16rem;column-gap:2.5rem}
.precios li{display:flex;justify-content:space-between;gap:1rem;padding:.4rem 0;border-bottom:1px solid var(--borde);break-inside:avoid}
.precios .nota{margin:.8rem 0 0;color:var(--suave);font-size:.95rem}

.proceso{background:var(--blanco)}
.proceso .ancho{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:2.5rem;align-items:center}
.lavadero{background:var(--agua);border-radius:1.75rem;padding:1.1rem 1.1rem .9rem;border:1px solid var(--borde-agua)}
.escena{display:block;width:100%;height:auto}
.pasos{display:flex;flex-wrap:wrap;justify-content:center;gap:.3rem;margin-top:.5rem}
.paso{padding:.3rem .85rem;border-radius:999px;font-weight:800;font-size:.95rem;color:var(--suave);background:transparent}

/* Galería que se mueve */
.trabajos{overflow:hidden}
.cinta{display:flex;gap:.9rem;width:max-content;animation:correr 70s linear infinite}
.cinta + .cinta{margin-top:.9rem;animation-direction:reverse;animation-duration:80s}
.galeria:hover .cinta,.galeria:focus-within .cinta{animation-play-state:paused}
.cinta img{width:11.5rem;height:20.4rem;object-fit:cover;border-radius:1rem;background:var(--agua)}
@keyframes correr{to{transform:translateX(-50%)}}
.trabajos .acciones{margin-top:2rem}

/* ───────── Cada carro tiene su historia (globo) ───────── */
.historia{background:radial-gradient(70rem 40rem at 78% 30%,#0f2a35,transparent 70%),var(--noche);color:#dbe6ea;padding:5rem 0 4rem}
.historia .rejilla{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:2.5rem;align-items:center}
.serif{font-family:Instrument,Georgia,serif;font-weight:400;letter-spacing:-.01em;line-height:1.02;color:#f3f7f8;font-size:clamp(2.8rem,5.6vw,4.6rem);margin:0 0 1.2rem}
.serif em{color:var(--turquesa);font-style:italic}
.historia .texto{color:var(--niebla);font-size:1.15rem;max-width:30rem;margin:0 0 2rem}
.cifras{display:flex;gap:2.4rem;margin:0 0 2.2rem;padding:0}
.cifras div{display:flex;flex-direction:column}
.cifras dt{font-family:Instrument,Georgia,serif;font-size:3.1rem;line-height:1;color:var(--turquesa)}
.cifras dd{margin:.35rem 0 0;color:var(--niebla);font-size:.92rem;max-width:8.5rem;line-height:1.3}
.historia .dato{display:flex;gap:.6rem;align-items:flex-start;margin:0 0 .9rem;font-size:1.05rem;color:#e6eef1}
.historia .dato svg{flex-shrink:0;margin-top:.2rem;color:var(--turquesa)}
.horario p{margin:.1rem 0;font-weight:700}
.historia .acciones{margin-top:1.5rem}
.historia .principal{background:var(--turquesa);color:#06221f}
@media (hover:hover){.historia .principal:hover{background:#86ecdf}}
.historia .linea{background:transparent;color:#e6eef1;border-color:rgba(159,180,191,.45)}
@media (hover:hover){.historia .linea:hover{border-color:var(--turquesa)}}
.redes{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1.2rem}
.redes a{border:1px solid rgba(159,180,191,.35);border-radius:999px;padding:.45rem .95rem;font-weight:800;text-decoration:none;color:#e6eef1;font-size:.95rem;transition:border-color .2s}
@media (hover:hover){.redes a:hover{border-color:var(--turquesa)}}
.globo{position:relative;aspect-ratio:1;width:100%;max-width:36rem;justify-self:center;touch-action:pan-y;cursor:grab}
.globo:active{cursor:grabbing}
.globo canvas{width:100%;height:100%;display:block}
.globo .pista{position:absolute;left:50%;bottom:.2rem;transform:translateX(-50%);font-size:.85rem;color:#6f8793;white-space:nowrap}
.mapa{display:block;width:100%;height:22rem;border:0;border-radius:1.25rem;margin-top:3rem;background:var(--noche-2);filter:grayscale(.2)}
footer{background:#040b10;color:#8297a1;padding:1.6rem 0;font-size:.95rem}
footer .ancho{display:flex;align-items:center;gap:.8rem}
footer img{width:2.3rem;height:2.3rem;background:#fff;border-radius:50%;padding:.15rem}

@media (max-width:56rem){
  .portada-cuerpo,.proceso .ancho,.historia .rejilla{grid-template-columns:1fr}
  .portada-cuerpo{min-height:0;padding-bottom:6rem}
  .escaparate{min-height:0;height:min(88cqw,26rem);margin-top:1rem}
  .servicios{grid-template-columns:1fr 1fr}
  .servicio,.servicio:nth-child(1),.servicio:nth-child(2){grid-column:span 1}
  .servicio:nth-child(1){grid-column:span 2}
  .servicio img,.servicio:nth-child(2) img{height:13rem}
  .globo{max-width:28rem}
}
@media (max-width:40rem){
  .menu,.elegir{display:none}
  .portada-cuerpo{padding-bottom:3.5rem}
  .escaparate{height:84vw;margin-top:0}
  .tarjeta{width:50cqw;bottom:-3.2rem}
  .tarjeta figcaption{font-size:.82rem;left:.7rem;top:.7rem}
  .mandos{top:0;right:0}
  .ola{height:5rem}
  .ola i{transform:scale(.6)}
  .servicios{grid-template-columns:1fr}
  .servicio:nth-child(1){grid-column:span 1}
  .servicio img,.servicio:nth-child(1) img{height:14rem}
  .cinta img{width:9rem;height:16rem}
  .cifras{gap:1.4rem}
  .cifras dt{font-size:2.5rem}
  .mapa{height:18rem}
  section{padding:3rem 0}
}
@media (prefers-reduced-motion:reduce){
  html{scroll-behavior:auto}
  .portada,.tarjeta,.tarjeta figcaption{transition:none!important}
  .cinta,.boton,.ola i{animation:none!important;transition:none!important}
  .galeria{overflow-x:auto}
  .cinta + .cinta{display:none}
}
`;

const ICONO = {
  wa: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5 5 16.3A8.5 8.5 0 1 1 8 19.2z"/><path d="M9 9.5c.3 2.6 2.4 4.9 5.2 5.4l1.3-1.4-2-1-1 .8c-.9-.4-1.7-1.2-2.1-2.1l.8-1-1-2z"/></svg>`,
  pin: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`,
  reloj: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  antes: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`,
  despues: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`,
  pausa: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`,
  play: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>`,
};

/** Borde de espuma al pie de la portada: una ola con burbujas. */
function olaEspuma() {
  const burbujas = [
    [3, 52, 2.6], [9, 40, 1.7], [14, 58, 2.2], [21, 30, 1.4], [27, 46, 2.8], [33, 22, 1.6], [38, 50, 2.1],
    [45, 34, 3], [51, 18, 1.5], [56, 44, 2.4], [62, 28, 1.8], [68, 50, 2.9], [74, 24, 1.6], [80, 42, 2.2],
    [86, 30, 1.5], [91, 48, 2.6], [97, 34, 1.9],
  ];
  return `<div class="ola" aria-hidden="true">
<svg viewBox="0 0 1440 136" preserveAspectRatio="none"><path style="fill:var(--espuma)" d="M0 70 C60 40 110 34 170 52 C230 70 270 96 340 82 C410 68 430 30 500 28 C570 26 600 70 670 74 C740 78 770 40 840 36 C910 32 950 74 1020 78 C1090 82 1120 46 1190 40 C1260 34 1300 62 1360 64 C1400 65 1420 58 1440 52 L1440 136 L0 136 Z"/></svg>
${burbujas.map(([x, y, r]) => `<i style="left:${x}%;top:${y}%;width:${r}rem;height:${r}rem"></i>`).join("")}
</div>`;
}

function cabeza(titulo: string, descripcion: string, origen: string, indexar: boolean, extra = "", color = "#ffffff") {
  return `<!doctype html>
<html lang="es-GT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
<meta name="robots" content="${indexar ? "index, follow" : "noindex, nofollow"}">
<link rel="canonical" href="${esc(origen)}/">
<meta name="theme-color" content="${color}">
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
<p style="margin:0;font-size:1.3rem;font-weight:700">Esta página no existe.</p><a href="/" style="color:#2775b0;font-weight:700">Ir a ${esc(nombre)}</a></body></html>`;
}

const foto = (nombre: string, alt: string, extra = "") =>
  `<img src="/fotos/${nombre}.webp" alt="${esc(alt)}" width="405" height="720" loading="lazy" decoding="async"${extra}>`;

/**
 * Lo poco que mueve la página: el carrusel de la portada y el globo.
 * Movimientos cortos y que frenan suave; con "reducir movimiento" no hay autoplay ni giro.
 */
function script() {
  return `<script>
(() => {
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ── Carrusel de la portada ──
  const portada = document.querySelector("[data-carrusel]");
  if (portada) {
    const tarjetas = [...portada.querySelectorAll(".tarjeta")];
    const botones = [...portada.querySelectorAll(".elegir button")];
    const colores = tarjetas.map((t) => t.dataset.color);
    const n = tarjetas.length;
    let actual = 0, pausado = quieto, encima = false, reloj = 0;
    const mostrar = (i) => {
      actual = (i + n) % n;
      tarjetas.forEach((t, k) => {
        const pos = (k - actual + n) % n;
        t.dataset.pos = pos;
        t.setAttribute("aria-hidden", pos === 0 ? "false" : "true");
      });
      botones.forEach((b, k) => b.setAttribute("aria-pressed", k === actual ? "true" : "false"));
      portada.style.setProperty("--fondo", colores[actual]);
    };
    const programar = () => {
      clearTimeout(reloj);
      if (!pausado && !encima && !document.hidden) reloj = setTimeout(() => { mostrar(actual + 1); programar(); }, 4800);
    };
    portada.querySelector(".despues").addEventListener("click", () => { mostrar(actual + 1); programar(); });
    portada.querySelector(".antes").addEventListener("click", () => { mostrar(actual - 1); programar(); });
    botones.forEach((b, k) => b.addEventListener("click", () => { mostrar(k); programar(); }));
    const cambiarPausa = (p) => { pausado = p; portada.classList.toggle("pausado", p); programar(); };
    portada.querySelector(".detener").addEventListener("click", () => { cambiarPausa(true); portada.querySelector(".reanudar").focus(); });
    portada.querySelector(".reanudar").addEventListener("click", () => { encima = false; cambiarPausa(false); portada.querySelector(".detener").focus(); });
    const escaparate = portada.querySelector(".escaparate");
    escaparate.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { encima = true; programar(); } });
    escaparate.addEventListener("pointerleave", () => { encima = false; programar(); });
    // Solo se detiene con el foco del teclado (no al tocar los botones)
    portada.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible") && !e.target.closest(".mandos")) { encima = true; programar(); } });
    portada.addEventListener("focusout", () => { encima = false; programar(); });
    document.addEventListener("visibilitychange", programar);
    // Deslizar con el dedo
    let x0 = null;
    escaparate.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    escaparate.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { mostrar(actual + (dx < 0 ? 1 : -1)); programar(); }
    });
    if (quieto) portada.classList.add("pausado");
    mostrar(0);
    programar();
  }

  // ── Globo de puntos ──
  const caja = document.querySelector(".globo");
  if (!caja) return;
  const lienzo = caja.querySelector("canvas");
  const ctx = lienzo.getContext("2d");
  const LOCAL = { lat: ${LOCAL.lat}, lon: ${LOCAL.lon} };
  const rad = Math.PI / 180;
  let lat = [], lon = [], gt = [], listo = false, visible = false, tam = 0, dpr = 1;
  let centroLon = LOCAL.lon + 28, centroLat = 12, arrastre = null, vel = 0, extraLon = 0, extraLat = 0, t0 = performance.now();

  fetch("/tierra.bin").then((r) => r.arrayBuffer()).then((b) => {
    const d = new Int16Array(b);
    for (let i = 0; i < d.length; i += 2) {
      lat.push((d[i] / 100) * rad);
      lon.push(((d[i + 1] >> 1) / 50) * rad);
      gt.push(d[i + 1] & 1);
    }
    listo = true;
    medir();
    if (quieto) dibujar(performance.now());
    else pedir();
  }).catch(() => {});

  function medir() {
    dpr = Math.min(2, devicePixelRatio || 1);
    tam = caja.clientWidth;
    lienzo.width = Math.round(tam * dpr);
    lienzo.height = Math.round(tam * dpr);
  }
  addEventListener("resize", () => { if (listo) { medir(); dibujar(performance.now()); } });

  function proyectar(la, lo, cLa, cLo, R, c) {
    const cosLa = Math.cos(la), d = lo - cLo;
    const z = Math.sin(cLa) * Math.sin(la) + Math.cos(cLa) * cosLa * Math.cos(d);
    return [c + R * cosLa * Math.sin(d), c - R * (Math.cos(cLa) * Math.sin(la) - Math.sin(cLa) * cosLa * Math.cos(d)), z];
  }

  function dibujar(ahora) {
    const s = tam * dpr, c = s / 2, R = s * 0.42;
    const t = (ahora - t0) / 1000;
    // Se mece alrededor de Guatemala; al arrastrar se suma lo que la persona movió
    const baseLon = quieto ? LOCAL.lon : LOCAL.lon + 24 * Math.sin(t * 0.22);
    const cLo = (baseLon + extraLon) * rad, cLa = Math.max(-60, Math.min(60, 16 + extraLat)) * rad;
    ctx.clearRect(0, 0, s, s);
    // Brillo alrededor (atmósfera) y esfera
    let g = ctx.createRadialGradient(c, c, R * 0.9, c, c, R * 1.22);
    g.addColorStop(0, "rgba(95,224,207,.22)"); g.addColorStop(1, "rgba(95,224,207,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, R * 1.22, 0, 7); ctx.fill();
    g = ctx.createRadialGradient(c - R * 0.35, c - R * 0.4, R * 0.1, c, c, R);
    g.addColorStop(0, "#12313d"); g.addColorStop(1, "#06121a");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, R, 0, 7); ctx.fill();
    // Meridianos y paralelos
    ctx.lineWidth = dpr * 0.6; ctx.strokeStyle = "rgba(95,224,207,.10)";
    for (let m = -180; m < 180; m += 20) {
      ctx.beginPath(); let a = false;
      for (let p = -90; p <= 90; p += 4) {
        const [x, y, z] = proyectar(p * rad, m * rad, cLa, cLo, R, c);
        if (z > 0) { a ? ctx.lineTo(x, y) : ctx.moveTo(x, y); a = true; } else a = false;
      }
      ctx.stroke();
    }
    for (let p = -60; p <= 60; p += 20) {
      ctx.beginPath(); let a = false;
      for (let m = -180; m <= 180; m += 4) {
        const [x, y, z] = proyectar(p * rad, m * rad, cLa, cLo, R, c);
        if (z > 0) { a ? ctx.lineTo(x, y) : ctx.moveTo(x, y); a = true; } else a = false;
      }
      ctx.stroke();
    }
    // Tierra en puntos (más brillantes al frente) y Guatemala resaltada
    const sinC = Math.sin(cLa), cosC = Math.cos(cLa), pt = dpr * 1.5;
    for (let i = 0; i < lat.length; i++) {
      const la = lat[i], d = lon[i] - cLo, cl = Math.cos(la), cd = Math.cos(d);
      const z = sinC * Math.sin(la) + cosC * cl * cd;
      if (z <= 0.02) continue;
      const x = c + R * cl * Math.sin(d), y = c - R * (cosC * Math.sin(la) - sinC * cl * cd);
      if (gt[i]) { ctx.fillStyle = "rgba(220,255,250," + (0.55 + 0.45 * z) + ")"; ctx.fillRect(x - pt * 0.8, y - pt * 0.8, pt * 1.6, pt * 1.6); }
      else { ctx.fillStyle = "rgba(95,224,207," + (0.12 + 0.6 * z) + ")"; ctx.fillRect(x - pt / 2, y - pt / 2, pt, pt); }
    }
    // El local: punto con ondas
    const [x, y, z] = proyectar(LOCAL.lat * rad, LOCAL.lon * rad, cLa, cLo, R, c);
    if (z > 0.05) {
      for (let k = 0; k < 2; k++) {
        const f = quieto ? 0.5 : ((t * 0.55 + k * 0.5) % 1);
        ctx.strokeStyle = "rgba(95,224,207," + (0.7 * (1 - f)) + ")"; ctx.lineWidth = dpr * 1.4;
        ctx.beginPath(); ctx.arc(x, y, dpr * (5 + f * 26), 0, 7); ctx.stroke();
      }
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, dpr * 3.6, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = dpr; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dpr * 34, y - dpr * 30); ctx.lineTo(x + dpr * 44, y - dpr * 30); ctx.stroke();
      ctx.font = "800 " + 13 * dpr + "px Nunito, system-ui, sans-serif"; ctx.fillStyle = "#f3f7f8"; ctx.textBaseline = "middle";
      ctx.fillText("Ciudad Vieja", x + dpr * 48, y - dpr * 30);
    }
  }

  function cuadro(ahora) {
    if (!visible) return;
    if (!arrastre && !quieto) {
      // Después de soltar, sigue un poco por inercia y regresa despacio
      extraLon += vel; vel *= 0.94;
      if (Math.abs(vel) < 0.01) { extraLon *= 0.985; extraLat *= 0.985; }
    }
    dibujar(ahora);
    requestAnimationFrame(cuadro);
  }
  function pedir() { if (visible) requestAnimationFrame(cuadro); }
  new IntersectionObserver(([e]) => {
    const antes = visible; visible = e.isIntersecting;
    if (listo && visible && !antes) { if (quieto) dibujar(performance.now()); else pedir(); }
  }).observe(caja);

  // Arrastrar para girar
  caja.addEventListener("pointerdown", (e) => {
    arrastre = { x: e.clientX, y: e.clientY, lon: extraLon, lat: extraLat, ult: e.clientX };
    caja.setPointerCapture(e.pointerId);
  });
  caja.addEventListener("pointermove", (e) => {
    if (!arrastre) return;
    const k = 180 / (tam * 0.42 * Math.PI);
    extraLon = arrastre.lon - (e.clientX - arrastre.x) * k;
    extraLat = arrastre.lat + (e.clientY - arrastre.y) * k * (e.pointerType === "touch" ? 0 : 1);
    vel = -(e.clientX - arrastre.ult) * k * 0.6; arrastre.ult = e.clientX;
    if (quieto) dibujar(performance.now());
  });
  const soltar = () => { arrastre = null; };
  caja.addEventListener("pointerup", soltar);
  caja.addEventListener("pointercancel", soltar);
})();
</script>`;
}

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

  // Tarjetas del carrusel: sin JavaScript queda fijo el primer servicio
  const n = ESPECIALIDADES.length;
  const tarjetas = ESPECIALIDADES.map(
    (s, i) =>
      `<figure class="tarjeta" data-pos="${i}" data-color="${s.color}"${i ? ' aria-hidden="true"' : ""}><img src="/fotos/${s.foto}.webp" alt="${esc(s.alt)}" width="405" height="720"${i < 3 ? "" : ' loading="lazy"'} decoding="async"><figcaption>${esc(s.titulo)}</figcaption></figure>`,
  ).join("");
  const elegir = ESPECIALIDADES.map((s, i) => `<button type="button" aria-pressed="${i === 0}">${esc(s.titulo)}</button>`).join("");
  const localEn = direccion.match(/Ciudad Vieja/i) ? "Ciudad Vieja" : "el local";

  const titulo = `${nombre}${descripcion ? ` | ${descripcion.split(".")[0]}` : ""}`;
  return `${cabeza(titulo, descripcion || nombre, d.origen, true, jsonLd, ESPECIALIDADES[0].color)}
<body>
<main>
<section class="portada" data-carrusel aria-label="Portada">
<header class="ancho barra">
<img src="/logo.svg" alt="" width="46" height="46">
<span class="rotulo nombre">${esc(nombre)}</span>
<nav class="menu" aria-label="Secciones"><a href="#servicios">Servicios</a><a href="#detallado">Detallado</a><a href="#trabajos">Trabajos</a><a href="#visitanos">Visítanos</a></nav>
</header>
<div class="ancho portada-cuerpo">
<div>
<h1 class="rotulo">${esc(nombre)}</h1>
${descripcion ? `<p class="bajada">${esc(descripcion)}</p>` : ""}
<div class="acciones">${accionPrincipal}<a class="boton linea" href="#trabajos">Ver trabajos</a></div>
${direccion ? `<p class="direccion">${ICONO.pin}${esc(direccion)}</p>` : ""}
<div class="elegir" role="group" aria-label="Ver servicio">${elegir}</div>
</div>
<div class="escaparate" aria-roledescription="carrusel" aria-label="Nuestros servicios">
<div class="mandos">
<button type="button" class="antes" aria-label="Servicio anterior">${ICONO.antes}</button>
<button type="button" class="detener" aria-label="Detener el carrusel">${ICONO.pausa}</button>
<button type="button" class="reanudar" aria-label="Seguir el carrusel">${ICONO.play}</button>
<button type="button" class="despues" aria-label="Servicio siguiente">${ICONO.despues}</button>
</div>
${tarjetas}
</div>
</div>
${olaEspuma()}
</section>

<section id="servicios"><div class="ancho">
<h2 class="rotulo">Lo que hacemos</h2>
<p class="intro">Carros, camionetas y motos, por fuera y por dentro.</p>
<div class="servicios">${ESPECIALIDADES.map(
    (s) => `<article class="servicio" style="--c:${s.color}">${foto(s.foto, s.alt)}<div><h3>${esc(s.titulo)}</h3><p>${esc(s.texto)}</p></div></article>`,
  ).join("")}</div>
${
  conPrecios.length
    ? `<div class="precios"><h3>Precios</h3><ul>${conPrecios
        .map((s) => `<li><span>${esc(s.nombre)}</span><b>Desde ${esc(formatoQ(s.desdeCentavos!))}</b></li>`)
        .join("")}</ul><p class="nota">El precio depende del tamaño del vehículo.</p></div>`
    : ""
}
</div></section>

<section id="detallado" class="proceso"><div class="ancho">
<div>
<h2 class="rotulo">Así es un detallado</h2>
<p class="intro">Sacamos los asientos, aspiramos todo, lavamos a mano y lo entregamos brillando.</p>
</div>
<div class="lavadero">
${escenaDetallado()}
${pasosDetallado()}
</div>
</div></section>

<section id="trabajos" class="trabajos">
<div class="ancho">
<h2 class="rotulo">Así quedan</h2>
<p class="intro">Fotos de nuestro trabajo en ${esc(localEn)}. Tócalas o pasa el cursor para detenerlas.</p>
</div>
<div class="galeria" tabindex="0" aria-label="Galería de trabajos">
${cinta(GALERIA.slice(0, 6).concat(GALERIA.slice(6)))}
${cinta(GALERIA.slice(6).concat(GALERIA.slice(0, 6)).reverse())}
</div>
${tiktok ? `<div class="ancho"><div class="acciones"><a class="boton linea" href="${esc(tiktok)}" target="_blank" rel="noopener">Ver más en TikTok</a></div></div>` : ""}
</section>

<section id="visitanos" class="historia"><div class="ancho rejilla">
<div>
<h2 class="serif">Cada carro tiene <em>su historia.</em></h2>
<p class="texto">Llega con el polvo del camino y se va como nuevo. Te esperamos en ${esc(localEn === "Ciudad Vieja" ? "Ciudad Vieja, Sacatepéquez" : "el local")}.</p>
<dl class="cifras">
<div><dt>${n}</dt><dd>servicios de lavado y detallado</dd></div>
<div><dt>3</dt><dd>tipos de vehículo: carros, camionetas y motos</dd></div>
</dl>
${direccion ? `<p class="dato">${ICONO.pin}<span>${esc(direccion)}</span></p>` : ""}
${horario.length ? `<div class="dato horario">${ICONO.reloj}<div>${horario.map((l) => `<p>${esc(l).replace(/(\d) ([ap])\. m\./g, "$1\u00a0$2.\u00a0m.")}</p>`).join("")}</div></div>` : ""}
<div class="acciones">${botonMapa("principal")}${urlWa ? `<a class="boton linea" href="${esc(urlWa)}" target="_blank" rel="noopener">${ICONO.wa}WhatsApp</a>` : ""}</div>
${redes.length ? `<div class="redes">${redes.map(([r, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${r}</a>`).join("")}</div>` : ""}
</div>
<div class="globo" role="img" aria-label="Globo terráqueo que marca dónde está el local, en Ciudad Vieja, Guatemala"><canvas></canvas><span class="pista" aria-hidden="true">Arrástralo para girarlo</span></div>
</div>
${mapaEmbebido ? `<div class="ancho"><iframe class="mapa" src="${esc(mapaEmbebido)}" title="Mapa de ${esc(nombre)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>` : ""}
</section>
</main>
<footer><div class="ancho"><img src="/logo.svg" alt="" width="35" height="35"><span>© ${new Date().getFullYear()} ${esc(nombre)}</span></div></footer>
${script()}
</body></html>`;
}
