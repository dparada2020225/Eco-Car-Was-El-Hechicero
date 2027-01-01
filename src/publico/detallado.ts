/**
 * "Así es un detallado": el vehículo se desarma, se aspira, se arma, se lava (con todo y llantas) y queda brillando.
 *
 * Son escenas 3D (lodo, espuma, agua, piso mojado y luces de estudio) ya hechas video con Blender:
 * así se ven igual en todos los aparatos, sin WebGL ni gastar batería. Se generan con scripts/detallado-3d.py.
 * Los modelos son CC BY 4.0: su crédito al pie del video no se quita. Van repintados y sin logos de marcas.
 */
interface Vehiculo {
  clave: string;
  nombre: string;
  /** Qué le sacan, para quien usa lector de pantalla */
  asientos: string;
  modelo: string;
  autor: string;
  url: string;
}

const VEHICULOS: Vehiculo[] = [
  { clave: "sedan", nombre: "Sedán", asientos: "los cuatro asientos", modelo: "Ford Focus Sedan", autor: "BHP3D", url: "https://sketchfab.com/3d-models/ford-focus-sedan-9bc5e9e5edd5487f97d8501a22c3c8b5" },
  { clave: "pickup", nombre: "Pickup", asientos: "los dos asientos", modelo: "American pickup truck", autor: "local.yany", url: "https://sketchfab.com/3d-models/american-pickup-truck-2a3afc6780614a819fb575fee959b3ab" },
  { clave: "moto", nombre: "Moto", asientos: "el asiento", modelo: "Motorcycle", autor: "eriklys", url: "https://sketchfab.com/3d-models/motorcycle-135b505f55bb4da0b82b8987a34443b2" },
  { clave: "deportivo", nombre: "Deportivo", asientos: "los cuatro asientos", modelo: "Car Concept", autor: "Khronos", url: "https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" },
];

/** Cada paso con su momento en el video (segundos). Son los tiempos `T` de scripts/detallado-3d.py menos 0.5 s, que se usan para el fundido del ciclo. */
const PASOS: [string, number][] = [
  ["Desarmado", 0],
  ["Aspirado", 3.1],
  ["Armado", 5.6],
  ["Lavado", 8.1],
  ["Llantas", 9.5],
  ["Enjuague", 11.4],
  ["Brillo", 13.2],
];
const DURA = 15.4;
/** Súbelo al cambiar un video: los navegadores guardan el anterior un día. */
const VERSION = 5;

export const ESTILOS_DETALLADO = `
.taller{margin:0;color:var(--suave)}
.taller video{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:1.25rem;background:#25313c}
.vehiculos{display:flex;flex-wrap:wrap;gap:.25rem;margin-bottom:.8rem;padding:.3rem;border-radius:1.1rem;background:color-mix(in srgb,var(--titulo) 9%,transparent)}
.vehiculo,.paso{font:inherit;font-weight:800;color:var(--suave);background:none;border:0;border-radius:.8rem;min-height:2.75rem;cursor:pointer;transition:background-color .25s,color .25s}
.vehiculo{flex:1 1 auto;font-size:1.05rem;padding:0 .3rem}
.pasos{display:flex;flex-wrap:wrap;gap:.35rem;margin-top:.9rem}
.paso{font-size:1rem;border-radius:.7rem;padding:0 .95rem}
.vehiculo[aria-pressed=true],.paso[aria-current]{background:var(--titulo);color:var(--fondo)}
@media (hover:hover){.vehiculo[aria-pressed=false]:hover,.paso:not([aria-current]):hover{color:var(--titulo)}}
.taller small{display:block;margin-top:.6rem;font-size:.85rem}
@media (max-width:40rem){.vehiculo{font-size:.95rem}.pasos{gap:.15rem}.paso{padding:0 .6rem;font-size:.95rem}}
`;

const describir = (v: Vehiculo) => `${v.nombre} con lodo: le sacan ${v.asientos}, sigue el aspirado, el armado, el lavado con espuma y el cepillado de las llantas, hasta que queda brillando`;

export function videoDetallado() {
  const v = VEHICULOS[0]!;
  const botones = VEHICULOS.map(
    (x, i) => `<button type="button" class="vehiculo" aria-pressed="${i === 0}" data-v="${x.clave}" data-que="${describir(x)}">${x.nombre}</button>`,
  ).join("");
  return `<figure class="taller">
${VEHICULOS.length > 1 ? `<div class="vehiculos" role="group" aria-label="Escoge el vehículo">${botones}</div>` : ""}
<video width="800" height="450" src="/detallado/${v.clave}.mp4?v=${VERSION}" poster="/detallado/${v.clave}.webp" muted loop playsinline preload="none" aria-label="${describir(v)}"></video>
<div class="pasos">${PASOS.map(([nombre, t]) => `<button type="button" class="paso" data-t="${t}">${nombre}</button>`).join("")}</div>
<small>Animación hecha con modelos 3D CC BY 4.0: ${VEHICULOS.map((x) => `<a href="${x.url}" target="_blank" rel="noopener">${x.modelo}</a> de ${x.autor}`).join(", ")}. Se cambiaron los colores y se quitaron los logos de marcas.</small>
</figure>`;
}

/** Se reproduce solo cuando está a la vista; tocar un paso lleva a ese momento y tocar un vehículo cambia el video. */
export function guionDetallado() {
  return `
(() => {
  const video = document.querySelector(".taller video");
  if (!video) return;
  const pasos = [...document.querySelectorAll(".paso")], tiempos = pasos.map((p) => Number(p.dataset.t));
  const vehiculos = [...document.querySelectorAll(".vehiculo")];
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let pausado = false;
  const fila = document.querySelector(".pasos");
  let actual = -1;
  const marcar = () => {
    let i = 0; if (video.currentTime < ${DURA} - 0.5) tiempos.forEach((t, k) => { if (video.currentTime >= t) i = k; });
    pasos.forEach((p, k) => (k === i ? p.setAttribute("aria-current", "step") : p.removeAttribute("aria-current")));
    // En el teléfono la fila se desliza: el paso de ahora siempre queda a la vista
    if (i !== actual) { actual = i; fila.scrollTo({ left: pasos[i].offsetLeft - fila.offsetLeft - (fila.clientWidth - pasos[i].offsetWidth) / 2, behavior: quieto ? "auto" : "smooth" }); }
  };
  const andar = () => { const p = video.play(); if (p) p.catch((e) => { if (e.name !== "AbortError") video.controls = true; }); };
  video.addEventListener("timeupdate", marcar);
  pasos.forEach((p, k) => p.addEventListener("click", () => {
    const ir = () => { video.currentTime = Math.min(${DURA} - 0.1, tiempos[k] + 0.05); marcar(); };
    if (video.readyState) ir(); else video.addEventListener("loadedmetadata", ir, { once: true });
    pausado = false; andar();
  }));
  vehiculos.forEach((b) => b.addEventListener("click", () => {
    if (b.getAttribute("aria-pressed") === "true") return;
    vehiculos.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    video.poster = "/detallado/" + b.dataset.v + ".webp";
    video.src = "/detallado/" + b.dataset.v + ".mp4?v=${VERSION}";
    video.setAttribute("aria-label", b.dataset.que);
    pausado = false; marcar(); andar();
  }));
  video.addEventListener("click", () => { if (video.controls) return; pausado = !video.paused; if (pausado) video.pause(); else andar(); });
  if (quieto) video.controls = true;
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !pausado) andar(); else video.pause(); }, { threshold: 0.35 }).observe(video);
  marcar();
})();`;
}
