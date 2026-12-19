/**
 * Página pública del negocio (la que se indexa en Google).
 * Es HTML hecho en el servidor, sin JavaScript y SIN ningún enlace ni referencia a la app interna:
 * a la app solo se entra con su propio link.
 */
import type { Ajustes } from "../shared/ajustes";
import { numeroWhatsapp } from "../shared/ajustes";
import { formatoQ } from "../shared/dinero";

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

const ESTILOS = `
@font-face{font-family:Nunito;src:url(/nunito.woff2) format("woff2");font-weight:200 1000;font-display:swap}
:root{--azul:#3d7095;--azul-osc:#2d4b65;--azul-claro:#e2edf5;--carbon:#25272b;--texto:#2b2d31;--suave:#5d626b;--fondo:#f7f8f9;--borde:#e3e5e8}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:Nunito,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--texto);background:var(--fondo);line-height:1.55;font-size:1.0625rem}
a{color:inherit}
img{display:block;max-width:100%}
.ancho{max-width:68rem;margin:0 auto;padding:0 1.25rem}
header{background:var(--carbon);color:#fff}
.barra{display:flex;align-items:center;gap:.9rem;padding-top:.8rem;padding-bottom:.8rem}
.barra img{width:3rem;height:3rem;border-radius:.8rem;background:#fff;padding:.15rem}
.marca{font-weight:900;font-size:1.15rem;line-height:1.1}
.marca small{display:block;font-weight:700;font-size:.8rem;color:#b3b7bd;letter-spacing:.02em}
nav{margin-left:auto;display:flex;gap:1.1rem;font-weight:700}
nav a{text-decoration:none;color:#d4d6da}
nav a:hover{color:#fff}
.heroe{background:linear-gradient(180deg,var(--carbon) 0%,#30333a 100%);color:#fff;padding:3.2rem 0 3.6rem}
.heroe .ancho{display:flex;align-items:center;gap:2rem}.heroe .texto{flex:1;min-width:0}.heroe .sello{width:15rem;height:15rem;border-radius:2.5rem;background:#fff;padding:.6rem;flex-shrink:0}
.heroe h1{font-size:clamp(2rem,5.5vw,3.4rem);line-height:1.05;margin:0 0 .9rem;font-weight:900;letter-spacing:-.01em;max-width:18ch}
.heroe p{font-size:1.2rem;color:#d4d6da;max-width:40rem;margin:0 0 1.8rem}
.boton{display:inline-flex;align-items:center;gap:.55rem;min-height:3.25rem;padding:0 1.4rem;border-radius:1rem;font-weight:900;font-size:1.1rem;text-decoration:none;transition:transform .12s ease-out,background-color .15s}
.boton:active{transform:scale(.97)}
.wa{background:#1f8f4e;color:#fff}.wa:hover{background:#187a42}
.claro{background:#fff;color:var(--carbon)}
.acciones{display:flex;flex-wrap:wrap;gap:.75rem}
section{padding:3rem 0}
h2{font-size:1.75rem;font-weight:900;margin:0 0 1.2rem;color:var(--carbon)}
.rejilla{display:grid;gap:.8rem;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))}
.tarjeta{background:#fff;border:2px solid var(--borde);border-radius:1.2rem;padding:1.1rem 1.2rem}
.tarjeta b{display:block;font-size:1.15rem;font-weight:900;color:var(--carbon)}
.precio{color:var(--azul-osc);font-weight:800}
.extras{margin-top:1.4rem;color:var(--suave)}
.extras b{color:var(--texto)}
.dos{display:grid;gap:1.2rem;grid-template-columns:repeat(auto-fit,minmax(17rem,1fr))}
.horario p{margin:.2rem 0;font-weight:700}
.redes{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem}
.redes a{border:2px solid var(--borde);background:#fff;border-radius:.9rem;padding:.55rem 1rem;font-weight:800;text-decoration:none}
.redes a:hover{border-color:var(--azul)}
footer{background:var(--carbon);color:#b3b7bd;padding:1.6rem 0;font-size:.95rem}
.pronto{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:2rem;background:var(--carbon);color:#fff}
.pronto img{width:9rem;height:9rem;border-radius:2rem;background:#fff;padding:.4rem;margin-bottom:1.5rem}
.pronto h1{margin:0 0 .5rem;font-size:2rem;font-weight:900}
.pronto p{color:#d4d6da;margin:0}
@media (max-width:52rem){.heroe .sello{display:none}}
@media (max-width:40rem){nav{display:none}.heroe{padding:2.2rem 0 2.6rem}section{padding:2.2rem 0}}
@media (prefers-reduced-motion:reduce){.boton{transition:none}}
`;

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
<meta name="theme-color" content="#25272b">
<link rel="icon" type="image/svg+xml" href="/logo.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/iconos/favicon-32.png">
<link rel="apple-touch-icon" href="/iconos/apple-touch-icon.png">
<link rel="preload" href="/nunito.woff2" as="font" type="font/woff2" crossorigin>
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(origen)}/">
<meta property="og:image" content="${esc(origen)}/iconos/apple-touch-icon.png">
<meta property="og:locale" content="es_GT">
<style>${ESTILOS}</style>
${extra}
</head>`;
}

/** Página mientras el módulo está apagado: no se indexa. */
export function paginaProximamente(origen: string, nombre: string) {
  return `${cabeza(nombre, "Muy pronto.", origen, false)}
<body><main class="pronto"><img src="/logo.svg" alt="" width="144" height="144"><h1>${esc(nombre)}</h1><p>Muy pronto.</p></main></body></html>`;
}

const ICONO_WA = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5 5 16.3A8.5 8.5 0 1 1 8 19.2z"/><path d="M9 9.5c.3 2.6 2.4 4.9 5.2 5.4l1.3-1.4-2-1-1 .8c-.9-.4-1.7-1.2-2.1-2.1l.8-1-1-2z"/></svg>`;

export function paginaPublica(d: DatosPagina) {
  const a = d.ajustes;
  const nombre = a.negocio_nombre.trim() || "Car Wash";
  const descripcion = a.negocio_descripcion.trim();
  const wa = numeroWhatsapp(a.whatsapp);
  const textoWa = d.conCitas ? "Hola, quiero reservar un espacio para un detallado." : "Hola, quiero información.";
  const urlWa = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(textoWa)}` : null;
  const mapa = enlace(a.mapa_url);
  const redes: [string, string][] = [];
  for (const [n, u] of [["Instagram", a.instagram], ["TikTok", a.tiktok], ["Facebook", a.facebook]] as const) {
    const url = enlace(u);
    if (url) redes.push([n, url]);
  }
  const principales = d.servicios.filter((s) => s.tipo === "principal");
  const extras = d.servicios.filter((s) => s.tipo === "extra");
  const horario = lineas(a.horario);
  const conPrecios = d.servicios.some((s) => s.desdeCentavos !== null);

  // Datos estructurados para Google (negocio local)
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "AutoWash",
    name: nombre,
    description: descripcion || undefined,
    url: `${d.origen}/`,
    image: `${d.origen}/logo.svg`,
    telephone: wa ? `+${wa}` : undefined,
    address: a.direccion.trim() ? { "@type": "PostalAddress", streetAddress: a.direccion.trim(), addressCountry: "GT" } : undefined,
    hasMap: mapa ?? undefined,
    sameAs: redes.length ? redes.map((r) => r[1]) : undefined,
  };
  const jsonLd = `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`;

  const botonWa = (clase: string, texto: string) =>
    urlWa ? `<a class="boton wa ${clase}" href="${esc(urlWa)}" target="_blank" rel="noopener">${ICONO_WA}${esc(texto)}</a>` : "";

  return `${cabeza(`${nombre}${descripcion ? ` | ${descripcion.split(".")[0]}` : ""}`, descripcion || nombre, d.origen, true, jsonLd)}
<body>
<header><div class="ancho barra">
<img src="/logo.svg" alt="Logo de ${esc(nombre)}" width="48" height="48">
<div class="marca">${esc(nombre)}</div>
<nav aria-label="Secciones"><a href="#servicios">Servicios</a><a href="#visitanos">Horario y ubicación</a></nav>
</div></header>
<main>
<div class="heroe"><div class="ancho"><div class="texto">
<h1>${esc(nombre)}</h1>
${descripcion ? `<p>${esc(descripcion)}</p>` : ""}
<div class="acciones">${botonWa("", d.conCitas ? "Reservar por WhatsApp" : "Escríbenos por WhatsApp")}${mapa ? `<a class="boton claro" href="${esc(mapa)}" target="_blank" rel="noopener">Cómo llegar</a>` : ""}</div>
</div><img class="sello" src="/logo.svg" alt="" width="240" height="240"></div></div>
${
  principales.length || extras.length
    ? `<section id="servicios"><div class="ancho">
<h2>Servicios</h2>
<div class="rejilla">${principales
        .map(
          (s) =>
            `<div class="tarjeta"><b>${esc(s.nombre)}</b>${s.desdeCentavos !== null ? `<span class="precio">Desde ${esc(formatoQ(s.desdeCentavos))}</span>` : ""}</div>`,
        )
        .join("")}</div>
${
  extras.length
    ? `<p class="extras"><b>También:</b> ${extras
        .map((s) => esc(s.nombre) + (s.desdeCentavos !== null ? ` (desde ${esc(formatoQ(s.desdeCentavos))})` : ""))
        .join(" · ")}</p>`
    : ""
}
${conPrecios ? `<p class="extras">El precio depende del tamaño del vehículo.</p>` : ""}
</div></section>`
    : ""
}
<section id="visitanos" style="background:#fff;border-top:2px solid var(--borde)"><div class="ancho dos">
${horario.length ? `<div class="horario"><h2>Horario</h2>${horario.map((l) => `<p>${esc(l)}</p>`).join("")}</div>` : ""}
<div><h2>Visítanos</h2>
${a.direccion.trim() ? `<p>${esc(a.direccion.trim())}</p>` : ""}
<div class="acciones">${mapa ? `<a class="boton claro" style="border:2px solid var(--borde)" href="${esc(mapa)}" target="_blank" rel="noopener">Abrir en Google Maps</a>` : ""}${botonWa("", "WhatsApp")}</div>
${redes.length ? `<div class="redes">${redes.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join("")}</div>` : ""}
</div>
</div></section>
</main>
<footer><div class="ancho">© ${new Date().getFullYear()} ${esc(nombre)}</div></footer>
</body></html>`;
}
