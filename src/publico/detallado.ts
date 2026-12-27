/**
 * "Así es un detallado": el carro se desarma, se aspira, se arma, se lava y queda brillando.
 *
 * Es una escena 3D (lodo, espuma, agua, piso mojado y luces de estudio) ya hecha video con Blender:
 * así se ve igual en todos los aparatos, sin WebGL ni gastar batería. Se genera con scripts/detallado-3d.py.
 * Carro: "Car Concept" de Khronos Group, CC BY 4.0 (crédito al pie del video), repintado y sin sus logos.
 */
const DURA = 13.4;

/** Cada paso con su momento en el video (segundos). Son los tiempos `T` de scripts/detallado-3d.py menos 0.5 s, que se usan para el fundido del ciclo. */
const PASOS: [string, number][] = [
  ["Desarmado", 0],
  ["Aspirado", 2.1],
  ["Armado", 4.6],
  ["Lavado", 6.7],
  ["Brillo", 10.6],
];

export const ESTILOS_DETALLADO = `
.taller{margin:0;color:var(--suave)}
.taller video{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:1.25rem;background:#25313c}
.pasos{display:flex;flex-wrap:wrap;gap:.35rem;margin-top:.9rem}
.paso{font:inherit;font-weight:800;font-size:1rem;color:var(--suave);background:none;border:0;border-radius:.7rem;min-height:2.75rem;padding:0 .95rem;cursor:pointer;transition:background-color .25s,color .25s}
.paso[aria-current]{background:var(--titulo);color:var(--fondo)}
@media (hover:hover){.paso:not([aria-current]):hover{color:var(--titulo)}}
.taller small{display:block;margin-top:.6rem;font-size:.85rem}
@media (max-width:40rem){.pasos{gap:.15rem}.paso{padding:0 .6rem;font-size:.95rem}}
`;

export function videoDetallado() {
  return `<figure class="taller">
<video width="800" height="450" poster="/detallado.webp" muted loop playsinline preload="none" aria-label="Un carro lleno de lodo: le sacan el asiento, lo aspiran, lo arman, lo lavan con espuma y queda brillando"><source src="/detallado.mp4" type="video/mp4"></video>
<div class="pasos">${PASOS.map(([nombre, t]) => `<button type="button" class="paso" data-t="${t}">${nombre}</button>`).join("")}</div>
<small>Animación hecha con el modelo <a href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" target="_blank" rel="noopener">Car Concept</a> de Khronos (CC BY 4.0).</small>
</figure>`;
}

/** Se reproduce solo cuando está a la vista; tocar un paso lleva a ese momento. */
export function guionDetallado() {
  return `
(() => {
  const video = document.querySelector(".taller video");
  if (!video) return;
  const pasos = [...document.querySelectorAll(".paso")], tiempos = pasos.map((p) => Number(p.dataset.t));
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let pausado = false;
  const marcar = () => {
    let i = 0; tiempos.forEach((t, k) => { if (video.currentTime >= t) i = k; });
    pasos.forEach((p, k) => (k === i ? p.setAttribute("aria-current", "step") : p.removeAttribute("aria-current")));
  };
  const andar = () => { const p = video.play(); if (p) p.catch(() => { video.controls = true; }); };
  video.addEventListener("timeupdate", marcar);
  pasos.forEach((p, k) => p.addEventListener("click", () => {
    const ir = () => { video.currentTime = Math.min(${DURA} - 0.1, tiempos[k] + 0.05); marcar(); };
    if (video.readyState) ir(); else video.addEventListener("loadedmetadata", ir, { once: true });
    pausado = false; andar();
  }));
  video.addEventListener("click", () => { if (video.controls) return; pausado = !video.paused; if (pausado) video.pause(); else andar(); });
  if (quieto) video.controls = true;
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !pausado) andar(); else video.pause(); }, { threshold: 0.35 }).observe(video);
  marcar();
})();`;
}
