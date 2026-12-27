/**
 * "Lávalo tú": un carro lleno de lodo que se limpia pasando el dedo.
 * El carro es SVG; el lodo y la espuma se pintan en un <canvas> 2D (no usa WebGL, así que sale en todos los aparatos).
 * Para quitarlo: borrar este archivo y sus tres usos en pagina.ts (ESTILOS_LAVALO, seccionLavalo y guionLavalo).
 */

/** Silueta completa del carro (800 × 360): ahí se pega el lodo. */
const SILUETA =
  "M46 272L42 214Q44 184 84 176L176 160 256 84Q270 70 292 70L556 70Q592 70 616 96L672 160Q732 168 744 202L752 272Q752 286 736 286L668 286A62 62 0 0 1 544 286L262 286A62 62 0 0 1 138 286L60 286Q46 286 46 272Z";
const LLANTAS = [200, 606];

const llanta = (x: number) =>
  `<circle cx="${x}" cy="286" r="50" fill="#17181b"/><circle cx="${x}" cy="286" r="30" fill="#fff"/>${[0, 72, 144, 216, 288]
    .map((g) => `<path d="M${x - 5} 282L${x - 8} 259h16l-3 23z" fill="#3d7095" transform="rotate(${g} ${x} 286)"/>`)
    .join("")}<circle cx="${x}" cy="286" r="8" fill="#17181b"/>`;

const CARRO = `<svg viewBox="0 0 800 360" aria-hidden="true">
<ellipse cx="398" cy="334" rx="372" ry="12" fill="#17181b" opacity=".14"/>
<path d="${SILUETA}" fill="#3d7095" stroke="#17181b" stroke-width="10" stroke-linejoin="round"/>
<path d="M58 210Q62 192 96 186L190 170 640 168 700 172Q664 184 560 186L250 192 120 206Z" fill="#8fbad6"/>
<path d="M50 254L748 254 749 274Q748 280 736 281L672 281A64 64 0 0 0 540 281L266 281A64 64 0 0 0 134 281L60 281Q50 280 50 270Z" fill="#17181b"/>
<path d="M208 158L272 98Q280 90 294 90L382 90 382 158Z" fill="#dcebf4" stroke="#17181b" stroke-width="7" stroke-linejoin="round"/>
<path d="M402 90L550 90Q576 90 594 110L634 158 402 158Z" fill="#dcebf4" stroke="#17181b" stroke-width="7" stroke-linejoin="round"/>
<path d="M300 92L258 156 290 156 332 92ZM470 92L436 156 456 156 490 92Z" fill="#fff"/>
<path d="M392 160L392 252M270 160L276 214M640 164L650 214" stroke="#17181b" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M330 186h34M536 186h34" stroke="#17181b" stroke-width="9" stroke-linecap="round"/>
<path d="M50 214L88 200 98 222 48 236Z" fill="#fff" stroke="#17181b" stroke-width="6" stroke-linejoin="round"/>
<path d="M746 206L720 206 716 236 750 240Z" fill="#ffb900" stroke="#17181b" stroke-width="6" stroke-linejoin="round"/>
<path d="M300 66L300 54 560 54 560 66" stroke="#17181b" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M196 158L180 134 212 130 222 146Z" fill="#17181b"/>
${LLANTAS.map(llanta).join("")}
</svg>`;

const BRILLOS = [
  [250, 66, 34], [596, 92, 26], [120, 176, 22], [690, 170, 30], [420, 210, 20],
]
  .map(([x, y, t], i) => `<i style="left:${x / 8}%;top:${(y / 3.6).toFixed(1)}%;width:${t / 8}%;animation-delay:${i * 0.12}s"></i>`)
  .join("");

export const ESTILOS_LAVALO = `
/* ───────── Lávalo tú ───────── */
.lavalo{background:var(--cielo);color:var(--tinta);--titulo:var(--tinta);--fondo:#fff;position:relative;overflow:hidden;isolation:isolate;padding-bottom:4.5rem}
.lavalo .intro{color:var(--tinta);font-weight:700;margin-bottom:0}
.lavalo::after{content:"";position:absolute;left:0;right:0;bottom:-4px;height:5rem;background:var(--franja) 0 0/22.5rem 5rem repeat-x;z-index:-1}
.patio{position:relative;width:min(100%,54rem);margin:1rem auto 0;aspect-ratio:800/360}
.patio svg,.patio canvas{position:absolute;inset:0;width:100%;height:100%}
.patio canvas{touch-action:none;cursor:grab}
.patio canvas:active{cursor:grabbing}
.patio .brillos{position:absolute;inset:0;pointer-events:none}
.brillos i{position:absolute;aspect-ratio:1;background:#fff;clip-path:polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%);opacity:0;transform:translate(-50%,-50%) scale(.2)}
.limpio .brillos i{animation:destello 1.1s var(--salida) both}
.limpio .brillos i:nth-child(odd){animation-iteration-count:2}
@keyframes destello{0%{opacity:0;transform:translate(-50%,-50%) scale(.2) rotate(-20deg)}45%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}100%{opacity:0;transform:translate(-50%,-50%) scale(.5) rotate(20deg)}}
.al-lavar{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.75rem 1.25rem;min-height:3.75rem;margin-top:1.25rem;position:relative}
.al-lavar p{margin:0;font-weight:800;font-size:1.2rem}
.avance{width:min(15rem,60vw);height:1rem;border:2.5px solid var(--tinta);border-radius:99px;background:#fff;overflow:hidden}
.avance b{display:block;height:100%;width:0;background:var(--tinta);transition:width .2s}
.ligero{font:inherit;font-weight:800;background:none;border:0;color:inherit;text-decoration:underline;text-underline-offset:.25em;min-height:3rem;padding:0 .5rem;cursor:pointer}
.lavalo:not(.limpio) .fin,.limpio .durante{display:none}
@media (max-width:48rem){.lavalo::after{height:3rem;background-size:13.5rem 3rem}.lavalo{padding-bottom:4rem}.patio{width:calc(100% + 1.5rem);margin-left:-.75rem}}
@media (prefers-reduced-motion:reduce){.limpio .brillos i{animation:none;opacity:1;transform:translate(-50%,-50%) scale(.8)}}
`;

/** Va oculta hasta que carga el JavaScript: sin él no hay nada que lavar. */
export function seccionLavalo(botonWhatsapp: string) {
  return `<section id="lavalo" class="lavalo" hidden><div class="ancho">
<h2 class="rotulo">Lávalo tú</h2>
<p class="intro">Pasa el dedo o el mouse sobre el carro hasta quitarle todo el lodo.</p>
<div class="patio">${CARRO}<canvas role="img" aria-label="Carro lleno de lodo"></canvas><div class="brillos" aria-hidden="true">${BRILLOS}</div></div>
<div class="al-lavar">
<div class="avance durante" role="progressbar" aria-label="Qué tan limpio va" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><b></b></div>
<button type="button" class="ligero durante solo">Que lo lave el hechicero</button>
<p class="fin" role="status"></p>
${botonWhatsapp ? `<span class="fin">${botonWhatsapp}</span>` : ""}
<button type="button" class="ligero fin otra">Ensuciarlo otra vez</button>
</div>
</div></section>`;
}

export function guionLavalo() {
  return `
// ── Lávalo tú ──
(() => {
  const seccion = document.getElementById("lavalo");
  if (!seccion) return;
  const lienzo = seccion.querySelector("canvas"), ctx = lienzo.getContext("2d");
  if (!ctx || !window.Path2D) return;
  seccion.hidden = false;
  const AN = 800, AL = 360, RADIO = 40, CELDA = 20;
  const barra = seccion.querySelector(".avance"), aviso = seccion.querySelector("p.fin");
  const silueta = new Path2D("${SILUETA}");
  for (const x of [${LLANTAS.join(",")}]) { silueta.moveTo(x + 50, 286); silueta.arc(x, 286, 50, 0, 7); }
  const lodo = document.createElement("canvas"), lc = lodo.getContext("2d");
  let k = 1, celdas = [], total = 0, espuma = [], gotas = [], fase = "lavar", previo = null, corriendo = false, inicio = 0, solo = 0;

  // Números "al azar" siempre iguales: el lodo no cambia al girar el teléfono
  let semilla = 7;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;

  function ensuciar() {
    semilla = 7;
    lodo.width = AN * k; lodo.height = AL * k;
    lc.setTransform(k, 0, 0, k, 0, 0);
    lc.save(); lc.clip(silueta);
    lc.fillStyle = "rgba(140,104,66,.95)"; lc.fillRect(0, 0, AN, AL);
    for (let i = 0; i < 150; i++) {
      lc.fillStyle = ["rgba(110,78,46,.75)", "rgba(166,128,86,.7)", "rgba(92,64,38,.7)"][i % 3];
      lc.beginPath(); lc.ellipse(azar() * AN, 60 + azar() * 290, 8 + azar() * 34, 6 + azar() * 17, azar() * 3, 0, 7); lc.fill();
    }
    lc.restore();
    // El contorno queda a la vista para que se reconozca el carro, y unas salpicaduras afuera
    lc.strokeStyle = "#17181b"; lc.lineWidth = 9; lc.lineJoin = "round"; lc.stroke(silueta);
    celdas = []; total = 0;
    for (let y = CELDA / 2; y < AL; y += CELDA) for (let x = CELDA / 2; x < AN; x += CELDA)
      if (ctx.isPointInPath(silueta, x, y)) { celdas.push({ x, y, sucia: true }); total++; }
    espuma = []; gotas = []; fase = "lavar"; previo = null;
    seccion.classList.remove("limpio"); avanzar();
  }
  function avanzar() {
    const p = 1 - celdas.filter((c) => c.sucia).length / total;
    // Al 88 % se da por limpio: nadie quiere buscar la última manchita
    const v = Math.min(100, Math.round((p / 0.88) * 100));
    barra.firstElementChild.style.width = v + "%"; barra.setAttribute("aria-valuenow", v);
    return p;
  }
  function medir() {
    const ancho = lienzo.clientWidth; if (!ancho) return;
    const nuevo = (ancho / AN) * Math.min(2, devicePixelRatio || 1);
    if (Math.abs(nuevo - k) < 0.01 && lienzo.width > 300) return;
    const antes = celdas;
    k = nuevo; lienzo.width = Math.round(AN * k); lienzo.height = Math.round(AL * k);
    if (fase !== "lavar") { ctx.clearRect(0, 0, lienzo.width, lienzo.height); return; }
    ensuciar();
    antes.forEach((c, i) => { if (!c.sucia && celdas[i]) { celdas[i].sucia = false; quitar(c.x, c.y); } });
    avanzar(); pintar();
  }
  function quitar(x, y) {
    lc.save(); lc.globalCompositeOperation = "destination-out";
    const g = lc.createRadialGradient(x, y, RADIO * 0.55, x, y, RADIO);
    g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)");
    lc.fillStyle = g; lc.beginPath(); lc.arc(x, y, RADIO, 0, 7); lc.fill(); lc.restore();
  }
  function frotar(x, y) {
    if (fase !== "lavar") return;
    const a = previo || { x, y }, d = Math.hypot(x - a.x, y - a.y), n = Math.max(1, Math.ceil(d / 14));
    for (let i = 1; i <= n; i++) {
      const px = a.x + ((x - a.x) * i) / n, py = a.y + ((y - a.y) * i) / n;
      quitar(px, py);
      let toco = false;
      for (const c of celdas) if (Math.hypot(c.x - px, c.y - py) < RADIO * 0.85) { toco = true; c.sucia = false; }
      if (toco && espuma.length < 420) for (let j = 0; j < 2; j++)
        espuma.push({ x: px + (Math.random() - 0.5) * RADIO * 1.5, y: py + (Math.random() - 0.5) * RADIO * 1.4, r: 6 + Math.random() * 13, t: performance.now() });
    }
    previo = { x, y };
    if (avanzar() >= 0.88) enjuagar();
    correr();
  }
  function enjuagar() {
    fase = "agua"; inicio = performance.now(); previo = null; solo = 0;
    gotas = Array.from({ length: 90 }, () => ({ x: 20 + Math.random() * 760, y: -Math.random() * 420, l: 14 + Math.random() * 24 }));
  }
  function terminar() {
    fase = "listo"; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    seccion.classList.add("limpio"); aviso.textContent = "¡Quedó como nuevo! Ahora trae el tuyo.";
    lienzo.setAttribute("aria-label", "Carro limpio y brillante");
  }
  function pintar() {
    const ahora = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    const caida = fase === "agua" ? Math.max(0, (ahora - inicio - 250) / 1100) : 0;
    ctx.globalAlpha = Math.max(0, 1 - caida * 1.6); ctx.drawImage(lodo, 0, 0);
    ctx.setTransform(k, 0, 0, k, 0, 0); ctx.globalAlpha = Math.max(0, 1 - caida * caida);
    for (const pasada of [0, 1]) {
      ctx.fillStyle = pasada ? "#fff" : "#c4dcea";
      ctx.beginPath();
      for (const b of espuma) {
        const r = b.r * Math.min(1, 0.3 + (ahora - b.t) / 220), y = b.y + caida * caida * (170 + b.r * 9);
        ctx.moveTo(b.x + r, y); ctx.arc(b.x, y + (pasada ? r * 0.1 : 0), pasada ? r * 0.88 : r, 0, 7);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (fase === "agua") {
      ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath();
      for (const g of gotas) { const y = g.y + (ahora - inicio) * 0.75; if (y < 318) { ctx.moveTo(g.x, y); ctx.lineTo(g.x - 3, y + g.l); } }
      ctx.stroke();
    }
  }
  function cuadro() {
    const ahora = performance.now();
    if (solo && fase === "lavar") {
      // El hechicero lo lava solo: recorre el carro de lado a lado
      const t = (ahora - solo) / 2600, ida = t * 5, f = ida % 1;
      frotar(40 + (Math.floor(ida) % 2 ? 1 - f : f) * 720, 78 + Math.min(1, t) * 235);
    }
    pintar();
    if (fase === "agua" && ahora - inicio > 1500) { terminar(); corriendo = false; return; }
    const ultima = espuma[espuma.length - 1];
    if (fase === "agua" || solo || (ultima && ahora - ultima.t < 300)) requestAnimationFrame(cuadro);
    else corriendo = false;
  }
  function correr() { if (!corriendo) { corriendo = true; requestAnimationFrame(cuadro); } }

  const punto = (e) => { const c = lienzo.getBoundingClientRect(); return [((e.clientX - c.left) / c.width) * AN, ((e.clientY - c.top) / c.height) * AL]; };
  let abajo = false;
  lienzo.addEventListener("pointerdown", (e) => { abajo = true; previo = null; lienzo.setPointerCapture(e.pointerId); frotar(...punto(e)); });
  // Con mouse basta pasar por encima; con el dedo, arrastrar
  lienzo.addEventListener("pointermove", (e) => { if (abajo || e.pointerType === "mouse") frotar(...punto(e)); });
  for (const n of ["pointerup", "pointercancel", "pointerleave"]) lienzo.addEventListener(n, () => { abajo = false; previo = null; });
  seccion.querySelector(".solo").addEventListener("click", () => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return terminar(); previo = null; solo = performance.now(); correr(); });
  seccion.querySelector(".otra").addEventListener("click", () => { aviso.textContent = ""; lienzo.setAttribute("aria-label", "Carro lleno de lodo"); ensuciar(); pintar(); seccion.querySelector(".solo").focus({ preventScroll: true }); });
  addEventListener("resize", medir);
  k = 0; medir();
})();`;
}
