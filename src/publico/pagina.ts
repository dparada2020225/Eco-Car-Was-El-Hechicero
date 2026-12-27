/**
 * Página pública del negocio (la que se indexa en Google).
 * Es HTML hecho en el servidor y SIN ningún enlace ni referencia a la app interna:
 * a la app solo se entra con su propio link.
 *
 * Diseño:
 * - Portada: el hechicero del logo sale de la espuma, y la espuma es su barba. El título dice qué hacen y dónde.
 * - Se mueven solo la animación del detallado y el globo; la galería se desliza con el dedo.
 * - Visítanos: horario, cómo llegar, el globo que marca el local y el mapa. En el teléfono, reservar y llegar quedan fijos abajo.
 * - Debajo del detallado, «Lávalo tú» (lavalo.ts): un carro con lodo que se limpia con el dedo.
 * El JavaScript es solo para jugar (letrero que se actualiza, ojos, lavado y globo) y nada usa WebGL; sin él, la página está completa.
 */
import type { Ajustes } from "../shared/ajustes";
import { numeroWhatsapp } from "../shared/ajustes";
import { formatoQ } from "../shared/dinero";
import { leerHorario, proximosEstados } from "../shared/horario";
import { escenaDetallado, pasosDetallado } from "./escena";
import { ESTILOS_LAVALO, guionLavalo, seccionLavalo } from "./lavalo";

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
  { titulo: "Detallado exterior", texto: "Pulido y encerado para que la pintura vuelva a brillar.", foto: "pulido", alt: "Pulidora sobre el capó de un carro negro" },
  { titulo: "Detallado interior", texto: "Asientos, alfombras, tablero y puertas.", foto: "asiento", alt: "Asiento recién lavado fuera del carro" },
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

/** Borde de espuma que se repite a todo lo ancho (una franja de 360 × 80). */
const FRANJA = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="80"><clipPath id="c"><path d="M0 0h360v78H0z"/></clipPath><g clip-path="url(#c)"><g fill="#dcebf4"><circle cx="0" cy="58" r="54"/><circle cx="90" cy="64" r="50"/><circle cx="180" cy="56" r="52"/><circle cx="270" cy="66" r="50"/><circle cx="360" cy="58" r="54"/></g><g fill="#fff"><circle cx="4" cy="66" r="50"/><circle cx="94" cy="71" r="46"/><circle cx="184" cy="63" r="48"/><circle cx="274" cy="73" r="46"/><circle cx="364" cy="66" r="50"/><path d="M0 60h360v18H0z"/></g></g></svg>`,
)}")`;

/** En modo oscuro, el borde de abajo de la espuma, que cuelga sobre la sección oscura. */
const GOTAS = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 35.2" width="80" height="35.2"><clipPath id="c"><path d="M0 2h80v32H0z"/></clipPath><circle cx="40" cy="-20" r="50" fill="#fff" clip-path="url(#c)"/></svg>`,
)}")`;

/** Ciudad Vieja, Sacatepéquez (donde está el local), para el globo. */
const LOCAL = { lat: 14.5263, lon: -90.7604 };

const ESTILOS = `
@font-face{font-family:Lilita;src:url(/lilita.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:Nunito;src:url(/nunito.woff2) format("woff2");font-weight:200 1000;font-display:swap}
:root{
  --fondo:#fff;--espuma:#eef5f9;--blanco:#fff;--tinta:#17181b;--cielo:#a9cbe0;--carbon:#232529;--titulo:#232529;--borde-agua:#d3e3ed;color-scheme:light dark;--franja:${FRANJA};--texto:#2b2e33;--suave:#5b626b;--borde:#dde5eb;
  --azul:#3d7095;--agua:#e3eef5;
  --salida:cubic-bezier(.23,1,.32,1);--en-salida:cubic-bezier(.77,0,.175,1)
}
/* Modo oscuro: sigue al teléfono o compu del visitante. La portada queda igual (la barba es espuma blanca); cambian las demás secciones. */
@media (prefers-color-scheme:dark){:root{--fondo:#0e171d;--espuma:#121f27;--blanco:#16222a;--titulo:#eef3f6;--texto:#d5dee4;--suave:#9aa9b3;--borde:#26343e;--agua:#122a38;--borde-agua:#1f3b4d;--azul:#8fb6d7}
#servicios,#lavalo:not([hidden]) + section{border-top:2px solid #fff;background:var(--fondo) ${GOTAS} 50% -3px/5rem 2.2rem repeat-x padding-box}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;font-family:Nunito,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--texto);background:var(--fondo);line-height:1.55;font-size:1.0625rem}
a{color:inherit}
img{display:block;max-width:100%}
:focus-visible{outline:3px solid currentColor;outline-offset:3px;border-radius:8px}
.ancho{max-width:76rem;margin:0 auto;padding-left:1.25rem;padding-right:1.25rem}
.rotulo{font-family:Lilita,Nunito,sans-serif;font-weight:400;letter-spacing:.01em;line-height:1;color:var(--titulo)}

/* Botones: lleno para lo principal, de línea para lo demás */
.boton{display:inline-flex;align-items:center;justify-content:center;gap:.6rem;min-height:3.5rem;padding:0 1.5rem;border-radius:.9rem;font-weight:800;font-size:1.15rem;text-decoration:none;border:2.5px solid var(--titulo);color:var(--titulo);transition:transform .16s var(--salida),background-color .2s,color .2s}
.boton:active{transform:scale(.97)}
.lleno{background:var(--titulo);color:var(--fondo)}
@media (hover:hover){.lleno:hover{background:#33363c;border-color:#33363c;color:#fff}.linea:hover{background:var(--titulo);color:var(--fondo)}}
.acciones{display:flex;flex-wrap:wrap;gap:.75rem}

/* ───────── Portada: siempre de día, también en modo oscuro ───────── */
.portada{--titulo:var(--tinta);--fondo:#fff;position:relative;background:var(--cielo);color:var(--tinta);overflow:hidden;isolation:isolate;min-height:min(100svh,56rem);display:flex;flex-direction:column}
.portada::after{content:"";position:absolute;left:0;right:0;bottom:-4px;height:5rem;background:var(--franja) 0 0/22.5rem 5rem repeat-x;z-index:-1}
.barra{display:flex;align-items:center;gap:2rem;width:100%;padding-top:1.5rem;padding-bottom:1.5rem}
.barra .nombre{font-size:1.5rem;margin-right:auto}
.menu{display:flex;gap:2rem;font-weight:800;font-size:1.15rem}
.menu a,.menu-tel a{text-decoration:none}
@media (hover:hover){.menu a:hover,.redes a:hover{text-decoration:underline;text-decoration-thickness:.15em;text-underline-offset:.3em}}
.menu-tel{display:none;position:relative;font-weight:800;font-size:1.1rem}
.menu-tel summary{list-style:none;cursor:pointer;min-height:3rem;display:flex;align-items:center;padding:0 .25rem}
.menu-tel summary::-webkit-details-marker{display:none}
.menu-tel nav{position:absolute;right:0;top:100%;z-index:5;background:#fff;border-radius:.9rem;padding:.4rem;min-width:12rem;box-shadow:0 .8rem 2rem rgba(23,24,27,.25)}
.menu-tel nav a{display:flex;align-items:center;min-height:3rem;padding:0 1rem}
.portada-cuerpo{flex:1;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);width:100%;gap:1rem}
.mensaje{align-self:center;padding-bottom:9rem}
.portada h1{font-size:clamp(2.8rem,5.9vw,5.25rem);margin:0 0 1.4rem;line-height:.98;text-wrap:balance}
.bajada{font-size:clamp(1.12rem,1.6vw,1.4rem);line-height:1.38;max-width:29rem;margin:0 0 1.6rem;font-weight:700}
.portada .cuando{margin:1.5rem 0 0;font-weight:800;font-size:1.1rem}
.cuando span{display:block}
/* Letrero de abierto o cerrado, colgado de su clavo */
.letrero{position:relative;display:inline-block;margin:3.4rem 0 0 .5rem;padding:.7rem 1.4rem .8rem;background:#fff;color:var(--tinta);border:4px solid var(--tinta);border-radius:.8rem;transform:rotate(-2deg);transform-origin:50% -2.6rem;animation:mecer 2.8s ease-in-out .4s 1 both}
.letrero::before{content:"";position:absolute;left:50%;top:-2.55rem;width:min(9rem,70%);height:2.4rem;transform:translateX(-50%);background:linear-gradient(to bottom right,transparent calc(50% - 1.6px),var(--tinta) calc(50% - 1.2px) calc(50% + 1.2px),transparent calc(50% + 1.6px)) 0 0/50% 100% no-repeat,linear-gradient(to top right,transparent calc(50% - 1.6px),var(--tinta) calc(50% - 1.2px) calc(50% + 1.2px),transparent calc(50% + 1.6px)) 100% 0/50% 100% no-repeat}
.letrero::after{content:"";position:absolute;left:50%;top:-3.05rem;width:.95rem;height:.95rem;margin-left:-.475rem;border-radius:50%;background:var(--tinta)}
.letrero strong{display:block;font:400 2.1rem/1 Lilita,Nunito,sans-serif;letter-spacing:.01em}
.letrero span{display:block;font-weight:800;font-size:1rem;margin-top:.25rem}
.letrero[data-abierto="0"]{background:var(--tinta);color:#fff}
@keyframes mecer{0%{transform:rotate(9deg)}25%{transform:rotate(-8deg)}48%{transform:rotate(3.5deg)}70%{transform:rotate(-4.5deg)}100%{transform:rotate(-2deg)}}
.mago{position:relative;align-self:end;justify-self:start;width:min(108%,46rem,84svh);aspect-ratio:790/790}
.mago img{position:absolute;left:0;top:0;width:93.7%;height:auto}
.mago svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
/* El hechicero vivo: mira el cursor, parpadea y suelta burbujas si lo tocan */
.mago{cursor:pointer;-webkit-tap-highlight-color:transparent}
.pupila{transition:transform .18s var(--salida)}
.parpado{transform:scaleY(0);transform-box:fill-box;transform-origin:50% 0;animation:parpadeo 5.2s infinite}
@keyframes parpadeo{0%,94%,100%{transform:scaleY(0)}96%,97.5%{transform:scaleY(1)}}
.mago.brinco img,.mago.brinco .ojos{animation:brinco .5s var(--salida)}
@keyframes brinco{35%{transform:translateY(-2.5%) rotate(-1.5deg)}}
.burbuja{position:absolute;width:var(--t);height:var(--t);border-radius:50%;pointer-events:none;border:2px solid #fff;background:radial-gradient(circle at 32% 28%,#fff 0 12%,rgba(255,255,255,.35) 22%,rgba(255,255,255,.12) 60%,rgba(255,255,255,.45));animation:subir var(--d) ease-out forwards}
@keyframes subir{0%{transform:translate(-50%,-50%) scale(.2);opacity:0}12%{opacity:1}85%{opacity:1}100%{transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) scale(1);opacity:0}}

/* ───────── Secciones ───────── */
section{padding:5rem 0;scroll-margin-top:1rem}
.portada{padding:0}
/* Se monta 1 px sobre la portada para que no se asome el celeste */
#servicios,#lavalo:not([hidden]) + section{position:relative;margin-top:-1px}
@media (prefers-color-scheme:light){#servicios,#lavalo + section{background:var(--fondo)}}
h2{font-size:clamp(2.1rem,4.4vw,3rem);margin:0 0 .6rem}
.intro{color:var(--suave);font-size:1.12rem;margin:0 0 1.8rem;max-width:40rem}

.servicios{display:grid;gap:1rem;grid-template-columns:repeat(6,1fr)}
.servicio{background:var(--blanco);border:1px solid var(--borde);border-radius:1.25rem;overflow:hidden;display:flex;flex-direction:column;grid-column:span 2}
.servicio:nth-child(1),.servicio:nth-child(2){grid-column:span 3}
.servicio img{width:100%;height:15rem;object-fit:cover}
.servicio:nth-child(1) img,.servicio:nth-child(2) img{height:19rem}
.servicio div{padding:1rem 1.15rem 1.2rem}
.servicio h3{font-family:Lilita,Nunito,sans-serif;font-weight:400;font-size:1.45rem;margin:0 0 .25rem;color:var(--titulo)}
.servicio p{margin:0;color:var(--suave)}
.precios{margin-top:2rem;background:var(--blanco);border:1px solid var(--borde);border-radius:1rem;padding:1.2rem 1.4rem}
.precios h3{margin:0 0 .6rem;font-size:1.2rem}
.precios ul{list-style:none;margin:0;padding:0;columns:2 16rem;column-gap:2.5rem}
.precios li{display:flex;justify-content:space-between;gap:1rem;padding:.4rem 0;border-bottom:1px solid var(--borde);break-inside:avoid}
.precios .nota{margin:.8rem 0 0;color:var(--suave);font-size:.95rem}

.proceso{background:var(--espuma)}
.proceso .ancho{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:2.5rem;align-items:center}
.lavadero{background:var(--agua);border-radius:1.75rem;padding:1.1rem 1.1rem .9rem;border:1px solid var(--borde-agua)}
.escena{display:block;width:100%;height:auto}
.pasos{display:flex;flex-wrap:wrap;justify-content:center;gap:.3rem;margin-top:.5rem}
.paso{padding:.3rem .85rem;border-radius:999px;font-weight:800;font-size:.95rem;color:var(--suave);background:transparent}

/* Galería: se desliza con el dedo, la rueda o las flechas */
.galeria{display:flex;gap:.9rem;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:thin;scrollbar-color:var(--suave) transparent;padding:.25rem max(1.25rem,calc((100vw - 76rem)/2 + 1.25rem)) 1.2rem;scroll-padding-left:max(1.25rem,calc((100vw - 76rem)/2 + 1.25rem))}
.galeria img{flex:none;width:clamp(11rem,19vw,15.5rem);height:auto;aspect-ratio:9/16;object-fit:cover;border-radius:1rem;background:var(--agua);scroll-snap-align:start}
.trabajos .acciones{margin-top:1rem}

/* ───────── Visítanos ───────── */
.visita{background:var(--espuma)}
.visita .rejilla{display:grid;grid-template-columns:minmax(0,27.5rem) minmax(0,1fr);gap:4rem;align-items:center}
.visita h2{font-size:clamp(2.4rem,4.6vw,3.5rem);line-height:1;margin-bottom:1.5rem;text-wrap:balance}
.donde{margin:0 0 1.2rem;font-weight:700;font-size:1.15rem}
.horario{margin:0 0 1.8rem;font-size:1.15rem}
.horario div{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 1rem;padding:.3rem 0}
.horario dt{color:var(--suave);font-weight:700}
.horario dd{margin:0;font-weight:900;color:var(--titulo)}
.visita .boton{flex:1 1 100%}
.redes{margin:1.6rem 0 0;font-weight:700}
.redes a{font-weight:800;color:var(--azul);display:inline-block;padding:.35rem 0}
.visita .solo{grid-template-columns:minmax(0,27.5rem)}
.globo{position:relative;aspect-ratio:1;width:100%;max-width:36rem;justify-self:center;touch-action:pan-y;cursor:grab}
.globo:active{cursor:grabbing}
.globo canvas{width:100%;height:100%;display:block}
.globo .pista{position:absolute;left:0;right:0;bottom:.4rem;text-align:center;font-size:.95rem;font-weight:700;color:var(--suave)}
.con-mapa{margin-top:3rem}
.mapa,.ilustrado img{display:block;width:100%;border:0;border-radius:1.25rem;background:var(--agua)}
.mapa{height:26rem}
.ilustrado{margin-bottom:0}
.ilustrado a{display:block;position:relative;border-radius:1.25rem}
.ilustrado img{aspect-ratio:760/420;height:auto;object-fit:cover;border:3px solid var(--titulo)}
.ilustrado figcaption{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.25rem 1.5rem;margin-top:.7rem;color:var(--suave);font-size:.95rem}
.ilustrado figcaption a{display:inline;color:inherit}
.fija{display:none}
footer{background:var(--fondo);color:var(--suave);padding:1.6rem 0;font-size:.95rem}
footer .ancho{display:flex;align-items:center;gap:.8rem}
footer img{width:2.3rem;height:2.3rem;background:#fff;border-radius:50%;padding:.15rem}

@media (max-width:60rem){
  .proceso .ancho,.visita .rejilla{grid-template-columns:minmax(0,1fr);gap:2rem}
  .servicios{grid-template-columns:1fr 1fr}
  .servicio,.servicio:nth-child(1),.servicio:nth-child(2){grid-column:span 1}
  .servicio:nth-child(1){grid-column:span 2}
  .servicio img,.servicio:nth-child(2) img{height:13rem}
  .mapa{height:24rem}
  .globo{max-width:28rem}
  .con-mapa{margin-top:2rem}
  .portada{min-height:min(100svh,42rem)}
}
@media (max-width:48rem){
  .portada{min-height:calc(100svh - 5.5rem)}
  .barra{padding-top:.5rem;padding-bottom:.5rem}
  .barra .nombre{font-size:1.3rem}
  .menu,.portada .acciones{display:none}
  .menu-tel{display:block}
  .portada-cuerpo{grid-template-columns:minmax(0,1fr);gap:1.5rem}
  .mensaje{padding:.75rem 0 0;align-self:start}
  .portada h1{font-size:clamp(2.6rem,11.6vw,4rem);margin-bottom:.9rem}
  .bajada{margin-bottom:.8rem}
  .portada .cuando{margin-top:0;font-size:1rem;line-height:1.4}
  .letrero{margin-top:2.7rem;padding:.5rem 1.1rem .6rem;transform-origin:50% -2rem}
  .letrero strong{font-size:1.7rem}.letrero span{font-size:.95rem}
  .letrero::before{top:-2rem;height:1.85rem}.letrero::after{top:-2.45rem}
  .mago{justify-self:center;width:min(100%,27rem);aspect-ratio:790/715}
  .mago svg{height:auto;aspect-ratio:790/790}
  .portada::after{height:3rem;background-size:13.5rem 3rem}
  /* Reservar y llegar siempre a la mano */
  .fija{display:flex;gap:.6rem;position:fixed;left:0;right:0;bottom:0;z-index:10;background:#fff;padding:.75rem 1rem max(.75rem,env(safe-area-inset-bottom));box-shadow:0 -1px 0 rgba(23,24,27,.12);--titulo:var(--tinta);--fondo:#fff}
  .fija .boton{flex:1 1 0;padding:0 .75rem}
  .fija .lleno{flex-grow:1.45}
  body:has(.fija){padding-bottom:5rem}
  section{padding:3.25rem 0}
  .portada{padding:0}
}
@media (max-width:40rem){
  .servicios{grid-template-columns:1fr}
  .servicio:nth-child(1){grid-column:span 1}
  .servicio img,.servicio:nth-child(1) img{height:14rem}
  .mapa{height:18rem}
  .ilustrado img{aspect-ratio:1/1.02}
}
@media (prefers-reduced-motion:reduce){
  html{scroll-behavior:auto}
  .boton{transition:none!important}
  .letrero,.parpado,.mago.brinco img,.mago.brinco .ojos{animation:none!important}
}
${ESTILOS_LAVALO}`;

const ICONO = {
  wa: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5 5 16.3A8.5 8.5 0 1 1 8 19.2z"/><path d="M9 9.5c.3 2.6 2.4 4.9 5.2 5.4l1.3-1.4-2-1-1 .8c-.9-.4-1.7-1.2-2.1-2.1l.8-1-1-2z"/></svg>`,
  pin: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`,
};

/** Pupilas y párpados sobre los ojos del logo, en las medidas de la caja .mago. Los párpados son tinta: se funden con la sombra del sombrero. */
const OJOS = `<g class="ojos"><circle class="pupila" cx="303" cy="440" r="9.500" fill="#17181b"/><circle class="pupila" cx="441" cy="437" r="9.500" fill="#17181b"/><rect class="parpado" x="212" y="408" width="118" height="66" fill="#17181b"/><rect class="parpado" x="414" y="410" width="74" height="54" fill="#17181b"/></g>`;

/** La barba de espuma del hechicero y la que le quedó en el sombrero, en las medidas de la caja .mago (790 × 790). */
function barbaDeEspuma() {
  const barba: [number, number, number][] = [
    [-20, 738, 58], [70, 676, 60], [140, 641, 62], [220, 658, 70], [300, 696, 84], [390, 706, 80], [480, 676, 84],
    [565, 641, 66], [640, 671, 62], [710, 706, 66], [785, 742, 52], [185, 596, 30], [255, 606, 24], [535, 586, 26],
  ];
  const sombrero = [[42, 372, 24], [78, 356, 32], [118, 374, 22], [664, 322, 14], [694, 284, 9]];
  return `<svg viewBox="0 0 790 790" aria-hidden="true">${OJOS}<g fill="#dcebf4">${barba.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g><g fill="#fff">${barba
    .map(([x, y, r]) => `<circle cx="${Math.round(x + r * 0.07)}" cy="${Math.round(y + r * 0.13)}" r="${Math.round(r * 0.93)}"/>`)
    .join("")}<path d="M70 672H710L785 745V800H-20V745Z"/>${sombrero.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g></svg>`;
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
<link rel="preload" href="/hechicero.svg" as="image">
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

/** El letrero cambia solo a la hora de abrir y cerrar; el hechicero sigue el cursor, y al tocarlo suelta burbujas. */
function guionPortada() {
  return `
(() => {
  const letrero = document.querySelector(".letrero");
  if (letrero) {
    const estados = JSON.parse(letrero.dataset.estados);
    const poner = () => {
      const e = estados.find((x) => x.hasta > Date.now());
      if (!e) return letrero.remove();
      letrero.dataset.abierto = e.abierto ? "1" : "0";
      letrero.firstElementChild.textContent = e.abierto ? "Abierto" : "Cerrado";
      letrero.lastElementChild.textContent = e.detalle;
    };
    poner(); setInterval(poner, 20000);
    document.addEventListener("visibilitychange", poner);
  }
  const mago = document.querySelector(".mago");
  if (!mago) return;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pupilas = [...mago.querySelectorAll(".pupila")];
  let ultimo = 0;
  const mirar = (x, y) => pupilas.forEach((p) => { p.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; });
  const hacia = (e) => {
    const c = mago.getBoundingClientRect();
    const dx = e.clientX - (c.left + c.width * 0.47), dy = e.clientY - (c.top + c.height * 0.555), d = Math.hypot(dx, dy) || 1, f = Math.min(1, d / 180);
    ultimo = Date.now(); mirar((dx / d) * 15 * f, Math.max(-5, (dy / d) * 9 * f));
  };
  if (!quieto) {
    addEventListener("pointermove", hacia, { passive: true });
    addEventListener("pointerdown", hacia, { passive: true });
    // Si nadie mueve nada, mira para donde quiere
    setInterval(() => { if (Date.now() - ultimo > 2500 && !document.hidden) mirar((Math.random() - 0.5) * 30, (Math.random() - 0.3) * 9); }, 1900);
  }
  mago.addEventListener("click", (e) => {
    if (quieto) return;
    const c = mago.getBoundingClientRect();
    for (let i = 0; i < 14; i++) {
      const b = document.createElement("i"); b.className = "burbuja";
      b.style.cssText = "left:" + (e.clientX - c.left) + "px;top:" + (e.clientY - c.top) + "px;--t:" + (10 + Math.random() * 38).toFixed(0) + "px;--x:" + ((Math.random() - 0.5) * 300).toFixed(0) + "px;--y:" + (-80 - Math.random() * 300).toFixed(0) + "px;--d:" + (1.2 + Math.random() * 1.6).toFixed(2) + "s";
      b.addEventListener("animationend", () => b.remove()); mago.append(b);
    }
    mago.classList.remove("brinco"); void mago.offsetWidth; mago.classList.add("brinco");
  });
})();`;
}

/**
 * El globo de puntos que se mece y marca el local; se gira arrastrándolo. Con "reducir movimiento" se queda quieto, y si no carga, la sección se entiende igual.
 */
function guionDelGlobo() {
  return `
(() => {
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // ── Globo de puntos ──
  const caja = document.querySelector(".globo");
  if (!caja) return;
  const lienzo = caja.querySelector("canvas");
  const ctx = lienzo.getContext("2d");
  const LOCAL = { lat: ${LOCAL.lat}, lon: ${LOCAL.lon} };
  const rad = Math.PI / 180;
  let lat = [], lon = [], gt = [], listo = false, visible = false, tam = 0, dpr = 1;
  let arrastre = null, vel = 0, extraLon = 0, extraLat = 0, t0 = performance.now();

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
    let g = ctx.createRadialGradient(c, c, R * 0.9, c, c, R * 1.18);
    g.addColorStop(0, "rgba(108,158,196,.35)"); g.addColorStop(1, "rgba(108,158,196,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, R * 1.18, 0, 7); ctx.fill();
    g = ctx.createRadialGradient(c - R * 0.35, c - R * 0.4, R * 0.1, c, c, R);
    g.addColorStop(0, "#2f4a61"); g.addColorStop(1, "#17181b");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, R, 0, 7); ctx.fill();
    // Meridianos y paralelos
    ctx.lineWidth = dpr * 0.6; ctx.strokeStyle = "rgba(169,203,224,.12)";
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
      if (gt[i]) { ctx.fillStyle = "rgba(255,255,255," + (0.55 + 0.45 * z) + ")"; ctx.fillRect(x - pt * 0.8, y - pt * 0.8, pt * 1.6, pt * 1.6); }
      else { ctx.fillStyle = "rgba(143,196,232," + (0.15 + 0.6 * z) + ")"; ctx.fillRect(x - pt / 2, y - pt / 2, pt, pt); }
    }
    // El local: punto con ondas
    const [x, y, z] = proyectar(LOCAL.lat * rad, LOCAL.lon * rad, cLa, cLo, R, c);
    if (z > 0.05) {
      for (let k = 0; k < 2; k++) {
        const f = quieto ? 0.5 : ((t * 0.55 + k * 0.5) % 1);
        ctx.strokeStyle = "rgba(169,203,224," + (0.8 * (1 - f)) + ")"; ctx.lineWidth = dpr * 1.4;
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
})();`;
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

  // Letrero: el servidor manda el estado de ahora y los que siguen (hora de Guatemala)
  const semana = leerHorario(a.horario);
  const estados = semana ? proximosEstados(semana, Date.now()) : [];
  const letrero = estados.length
    ? `<p class="letrero" data-abierto="${estados[0].abierto ? 1 : 0}" data-estados="${esc(JSON.stringify(estados))}"><strong>${estados[0].abierto ? "Abierto" : "Cerrado"}</strong><span>${estados[0].detalle}</span></p>`
    : "";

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

  // Sin enlace de mapa guardado, se busca la dirección
  const urlMapa = mapa ?? (direccion ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${nombre}, ${direccion}`)}` : null);
  const boton = (url: string | null, icono: string, texto: string, clase: string) =>
    url ? `<a class="boton ${clase}" href="${esc(url)}" target="_blank" rel="noopener">${icono}${esc(texto)}</a>` : "";
  const reservar = d.conCitas ? "Reservar" : "Escribir";
  const acciones = (textoWa: string, textoMapa: string) =>
    boton(urlWa, ICONO.wa, textoWa, "lleno") + boton(urlMapa, ICONO.pin, textoMapa, urlWa ? "linea" : "lleno");

  const enCiudadVieja = /Ciudad Vieja/i.test(direccion);
  const queHacen = enCiudadVieja ? "Lavado y detallado en Ciudad Vieja" : "Lavado y detallado de carros y motos";
  const secciones = `<a href="#servicios">Servicios</a><a href="#trabajos">Trabajos</a><a href="#visitanos">Visítanos</a>`;
  // "Lunes a viernes: 8:00 a. m. a 6:00 p. m." -> día y horas en dos columnas
  const horas = (t: string) => esc(t).replace(/(\d) ([ap])\. m\./g, "$1\u00a0$2.\u00a0m.");
  const filaHorario = (l: string) => {
    const m = l.match(/^([^:]*[^:\d]):\s+(.+)$/);
    return m ? `<div><dt>${esc(m[1])}</dt><dd>${horas(m[2])}</dd></div>` : `<div><dd>${horas(l)}</dd></div>`;
  };

  const titulo = `${nombre} | ${queHacen}`;
  return `${cabeza(titulo, `${queHacen}. ${descripcion}`.trim(), d.origen, true, jsonLd, "#a9cbe0")}
<body>
<main>
<section class="portada" aria-label="Portada">
<header class="ancho barra">
<span class="rotulo nombre">${esc(nombre)}</span>
<nav class="menu" aria-label="Secciones">${secciones}</nav>
<details class="menu-tel"><summary>Menú</summary><nav aria-label="Secciones">${secciones}</nav></details>
</header>
<div class="ancho portada-cuerpo">
<div class="mensaje">
<h1 class="rotulo">${queHacen}</h1>
${descripcion ? `<p class="bajada">${esc(descripcion)}</p>` : ""}
<div class="acciones">${acciones(`${reservar} por WhatsApp`, "Cómo llegar") || `<a class="boton lleno" href="#trabajos">Ver trabajos</a>`}</div>
${letrero || (horario.length ? `<p class="cuando">${horario.map((l) => `<span>${horas(l)}</span>`).join("")}</p>` : "")}
</div>
<div class="mago"><img src="/hechicero.svg" alt="El hechicero del logo, con la barba hecha de espuma" width="740" height="634">${barbaDeEspuma()}</div>
</div>
</section>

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

${seccionLavalo(boton(urlWa, ICONO.wa, `${reservar} por WhatsApp`, "lleno"))}
<section id="trabajos" class="trabajos">
<div class="ancho">
<h2 class="rotulo">Así quedan</h2>
<p class="intro">Fotos de nuestro trabajo${enCiudadVieja ? " en Ciudad Vieja" : ""}. Deslízalas para ver más.</p>
</div>
<div class="galeria" tabindex="0" role="region" aria-label="Galería de trabajos">${GALERIA.map(([n, alt]) => foto(n, alt)).join("")}</div>
${tiktok ? `<div class="ancho"><div class="acciones"><a class="boton linea" href="${esc(tiktok)}" target="_blank" rel="noopener">Ver más en TikTok</a></div></div>` : ""}
</section>

<section id="visitanos" class="visita"><div class="ancho rejilla${enCiudadVieja ? "" : " solo"}">
<div>
<h2 class="rotulo">${enCiudadVieja ? "Visítanos en Ciudad Vieja" : "Visítanos"}</h2>
${direccion ? `<p class="donde">${esc(direccion)}</p>` : ""}
${horario.length ? `<dl class="horario">${horario.map(filaHorario).join("")}</dl>` : ""}
<div class="acciones">${boton(urlMapa, ICONO.pin, "Cómo llegar", "lleno")}${boton(urlWa, ICONO.wa, "Escribir por WhatsApp", urlMapa ? "linea" : "lleno")}</div>
${redes.length ? `<p class="redes">Mira más trabajos en ${redes.map(([r, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${r}</a>`).join(", ").replace(/, (?=[^,]*$)/, " y ").replace(" y <a href=\"https://www.instagram", " e <a href=\"https://www.instagram")}</p>` : ""}
</div>
${enCiudadVieja ? `<div class="globo" role="img" aria-label="Globo terráqueo que marca dónde está el local, en Ciudad Vieja, Guatemala"><canvas></canvas><span class="pista" aria-hidden="true">Arrástralo para girarlo</span></div>` : ""}
</div>
${enCiudadVieja ? `<figure class="ancho con-mapa ilustrado"><a href="${esc(urlMapa ?? "#visitanos")}" target="_blank" rel="noopener"><img src="/mapa-ciudad-vieja.svg" alt="Mapa ilustrado de Ciudad Vieja: El Hechicero está entre el río Guacalate y la Ruta Nacional 10, cerca de la iglesia y del campo" width="1520" height="840" loading="lazy"></a><figcaption><span>Toca el mapa para abrirlo en Google Maps.</span><span>Calles: © colaboradores de <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></span></figcaption></figure>` : mapaEmbebido ? `<div class="ancho con-mapa"><iframe class="mapa" src="${esc(mapaEmbebido)}" title="Mapa de ${esc(nombre)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>` : ""}
</section>
</main>
<footer><div class="ancho"><img src="/logo.svg" alt="" width="35" height="35"><span>© ${new Date().getFullYear()} ${esc(nombre)}</span></div></footer>
${urlWa || urlMapa ? `<div class="fija">${acciones(reservar, "Llegar")}</div>` : ""}
<script>${guionPortada()}${guionLavalo()}${enCiudadVieja ? guionDelGlobo() : ""}</script>
</body></html>`;
}
