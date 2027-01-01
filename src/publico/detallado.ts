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
/* Pastilla que marca el botón escogido: la orilla que va adelante llega antes que la de atrás, y por eso se estira */
.vehiculos,.pasos{position:relative}
.gota{position:absolute;z-index:-1;border-radius:99rem;background:var(--titulo);pointer-events:none;--rapida:.28s cubic-bezier(.3,.7,.2,1);--lenta:.44s cubic-bezier(.4,0,.15,1)}
.gota.derecha{transition:right var(--rapida),left var(--lenta)}
.gota.izquierda{transition:left var(--rapida),right var(--lenta)}
.con-gota .vehiculo[aria-pressed=true],.con-gota .paso[aria-current]{background:none}
/* Último cuadro de lo que se veía: se desvanece cuando lo nuevo ya está listo */
.taller canvas{width:100%;height:100%;border-radius:1.9rem;opacity:0;pointer-events:none}
.taller canvas.yendose{transition:opacity .5s ease}
@media (prefers-reduced-motion:reduce){.gota.derecha,.gota.izquierda{transition:none}}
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

  // ── Pastilla que se estira de un botón a otro ──
  const pastilla = (grupo, botones, escogido) => {
    const gota = document.createElement("i"); gota.className = "gota"; gota.setAttribute("aria-hidden", "true");
    grupo.prepend(gota); grupo.classList.add("con-gota");
    let antes = null;
    const poner = (animar) => {
      const b = escogido(); if (!b) return;
      const x = b.offsetLeft;
      gota.className = "gota" + (animar && antes !== null && x !== antes ? (x > antes ? " derecha" : " izquierda") : "");
      gota.style.cssText = "left:" + x + "px;right:" + (grupo.clientWidth - x - b.offsetWidth) + "px;top:" + b.offsetTop + "px;height:" + b.offsetHeight + "px";
      if (animar && !quieto && x !== antes) gota.animate([{ transform: "none" }, { transform: "scaleY(.82)", offset: 0.4 }, { transform: "none" }], { duration: 440, easing: "ease-out" });
      antes = x;
    };
    // Al cargar la letra o girar el teléfono cambian los anchos: se acomoda sin animar
    const medidas = new ResizeObserver(() => poner(false));
    [grupo, ...botones].forEach((e) => medidas.observe(e));
    return () => poner(true);
  };
  const moverPaso = pastilla(fila, pasos, () => fila.querySelector("[aria-current]"));
  const moverVehiculo = vehiculos.length ? pastilla(vehiculos[0].parentElement, vehiculos, () => vehiculos.find((b) => b.getAttribute("aria-pressed") === "true")) : () => {};

  // ── Fundido: se congela lo que se ve y se desvanece sobre lo nuevo ──
  const tapa = document.createElement("canvas"), pincel = tapa.getContext("2d");
  tapa.width = 800; tapa.height = 450; tapa.setAttribute("aria-hidden", "true"); video.after(tapa);
  let portada = null, turno = 0;
  const congelar = () => {
    const quedaba = Number(getComputedStyle(tapa).opacity);
    const fuente = video.readyState >= 2 ? video : portada && portada.complete && portada.naturalWidth ? portada : null;
    // Si tocan otra vez a medio fundido, se junta con lo que aún se veía para que no salte
    if (fuente) { pincel.globalAlpha = 1 - quedaba; pincel.drawImage(fuente, 0, 0, tapa.width, tapa.height); }
    tapa.classList.remove("yendose"); tapa.style.opacity = fuente || quedaba ? 1 : 0;
    const mio = ++turno;
    const soltar = () => { if (mio !== turno) return; void tapa.offsetWidth; tapa.classList.add("yendose"); tapa.style.opacity = 0; };
    setTimeout(soltar, 4000); // Por si lo nuevo no llega
    return soltar;
  };

  let actual = -1;
  const marcar = () => {
    let i = 0; if (video.currentTime < ${DURA} - 0.5) tiempos.forEach((t, k) => { if (video.currentTime >= t) i = k; });
    pasos.forEach((p, k) => (k === i ? p.setAttribute("aria-current", "step") : p.removeAttribute("aria-current")));
    // En el teléfono la fila se desliza: el paso de ahora siempre queda a la vista
    if (i !== actual) { actual = i; moverPaso(); fila.scrollTo({ left: pasos[i].offsetLeft - (fila.clientWidth - pasos[i].offsetWidth) / 2, behavior: quieto ? "auto" : "smooth" }); }
  };
  const andar = () => { const p = video.play(); if (p) p.catch((e) => { if (e.name !== "AbortError") video.controls = true; }); };
  video.addEventListener("timeupdate", marcar);
  pasos.forEach((p, k) => p.addEventListener("click", () => {
    const ir = () => { video.addEventListener("seeked", congelar(), { once: true }); video.currentTime = Math.min(${DURA} - 0.1, tiempos[k] + 0.05); marcar(); };
    if (video.readyState) ir(); else video.addEventListener("loadedmetadata", ir, { once: true });
    pausado = false; andar();
  }));
  vehiculos.forEach((b) => b.addEventListener("click", () => {
    if (b.getAttribute("aria-pressed") === "true") return;
    vehiculos.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    moverVehiculo();
    const soltar = congelar();
    portada = new Image(); portada.onload = soltar; portada.src = "/detallado/" + b.dataset.v + ".webp";
    video.addEventListener("loadeddata", soltar, { once: true });
    video.poster = portada.src;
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
