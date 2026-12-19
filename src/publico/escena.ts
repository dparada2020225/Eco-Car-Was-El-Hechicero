/**
 * Animación del encabezado de la página pública: un carro entra sucio, se le echa espuma,
 * pasa el enjuague, queda brillando y se va. Es SVG con animaciones CSS (estilos en pagina.ts),
 * sin JavaScript. Con "reducir movimiento" se ve el carro limpio y quieto.
 */

// Números pseudoaleatorios con semilla, para que la escena salga igual siempre
function azar(semilla: number) {
  let s = semilla;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Altura aproximada del techo del carro en cada x (para poner espuma y lodo encima de la carrocería). */
function techo(x: number) {
  if (x < 200) return 201;
  if (x < 300) return 192 - ((x - 200) / 100) * 45;
  if (x < 362) return 147;
  if (x < 452) return 147 + ((x - 362) / 90) * 42;
  return 192 + ((x - 452) / 48) * 6;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function escenaLavado() {
  const rnd = azar(7);

  // Lodo: manchas en la carrocería
  const lodo: string[] = [];
  for (let i = 0; i < 26; i++) {
    const x = 128 + rnd() * 365;
    const arriba = techo(x) + 6;
    const y = arriba + rnd() * (246 - arriba);
    const rx = 5 + rnd() * 12;
    const ry = 3 + rnd() * 6;
    lodo.push(
      `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}" transform="rotate(${Math.round(rnd() * 60 - 30)} ${r1(x)} ${r1(y)})"/>`,
    );
  }
  // Salpicaduras bajas cerca de las llantas
  for (const cx of [180, 420]) {
    for (let i = 0; i < 5; i++) {
      const x = cx - 46 + rnd() * 92;
      lodo.push(`<circle cx="${r1(x)}" cy="${r1(238 + rnd() * 12)}" r="${r1(2 + rnd() * 4)}"/>`);
    }
  }

  // Espuma: burbujas encima y a los lados; aparecen de izquierda a derecha
  const espuma: string[] = [];
  for (let i = 0; i < 115; i++) {
    const x = 116 + rnd() * 382;
    const encima = rnd() < 0.55;
    const t = techo(x);
    const y = encima ? t - 4 + rnd() * 14 : t + 10 + rnd() * (244 - t - 10);
    const r = encima ? 8 + rnd() * 10 : 6 + rnd() * 9;
    const d = ((x - 116) / 382) * 1.1;
    espuma.push(`<circle class="burbuja" style="--d:${d.toFixed(2)}s" cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}"/>`);
  }

  // Chorros del enjuague (abanico desde la boquilla)
  const chorros: string[] = [];
  for (let i = 0; i < 9; i++) {
    const fin = -46 + i * 11.5;
    chorros.push(`<path class="chorro" style="animation-delay:-${(i * 0.07).toFixed(2)}s" d="M0 104 Q ${r1(fin * 0.4)} 190 ${r1(fin)} 286"/>`);
  }

  const brillos = [
    [300, 140, 0],
    [462, 190, 0.18],
    [160, 196, 0.32],
    [372, 214, 0.46],
  ]
    .map(
      ([x, y, d]) =>
        `<path class="brillo" style="--d:${d}s" d="M${x} ${y - 14} L${x + 3.2} ${y - 3.2} L${x + 14} ${y} L${x + 3.2} ${y + 3.2} L${x} ${y + 14} L${x - 3.2} ${y + 3.2} L${x - 14} ${y} L${x - 3.2} ${y - 3.2} Z"/>`,
    )
    .join("");

  const rueda = (cx: number) => `
    <g class="rueda">
      <circle cx="${cx}" cy="252" r="30" fill="#1d1e21"/>
      <circle cx="${cx}" cy="252" r="19" fill="#d4dae1"/>
      <circle cx="${cx}" cy="252" r="19" fill="none" stroke="#a9b2bc" stroke-width="2"/>
      ${[0, 72, 144, 216, 288]
        .map((a) => `<rect x="${cx - 2.5}" y="235" width="5" height="15" rx="2" fill="#9aa4ae" transform="rotate(${a} ${cx} 252)"/>`)
        .join("")}
      <circle cx="${cx}" cy="252" r="5" fill="#6d7783"/>
    </g>`;

  const silueta =
    "M112 240 L112 222 C112 210 120 203 135 200 L200 192 C222 170 250 150 300 147 L360 146 C395 147 420 162 450 188 L478 194 C492 197 500 207 500 220 L500 240 C500 247 495 252 488 252 L452 252 A32 32 0 0 0 388 252 L212 252 A32 32 0 0 0 148 252 L122 252 C116 252 112 248 112 240 Z";

  return `<svg class="escena" viewBox="70 58 500 256" role="img" aria-label="Animación: un carro sucio entra, se cubre de espuma, se enjuaga y sale brillando">
<defs>
  <linearGradient id="pintura" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#5a92b9"/><stop offset=".55" stop-color="#3d7095"/><stop offset="1" stop-color="#2a5476"/>
  </linearGradient>
  <linearGradient id="vidrio" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#3a4d5e"/><stop offset="1" stop-color="#18222c"/>
  </linearGradient>
  <linearGradient id="charco" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#9fc7e2" stop-opacity="0"/><stop offset=".5" stop-color="#9fc7e2" stop-opacity=".55"/><stop offset="1" stop-color="#9fc7e2" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="destello" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <clipPath id="carroceria"><path d="${silueta}"/></clipPath>
</defs>

<!-- Piso mojado -->
<rect x="0" y="282" width="640" height="48" fill="#dbe7ee"/>
<rect x="60" y="283" width="520" height="6" rx="3" fill="url(#charco)"/>
<g stroke="#c4d6e1" stroke-width="2">
  <line x1="0" y1="306" x2="640" y2="306"/><line x1="120" y1="282" x2="96" y2="330"/><line x1="320" y1="282" x2="320" y2="330"/><line x1="520" y1="282" x2="544" y2="330"/>
</g>

<g transform="translate(14 0)">
<g class="auto">
  <ellipse cx="306" cy="285" rx="205" ry="7" fill="#1d2a36" opacity=".16"/>
  <path d="${silueta}" fill="url(#pintura)"/>
  <path d="M222 192 C240 172 262 158 300 156 L330 156 L330 192 Z" fill="url(#vidrio)"/>
  <path d="M338 156 L360 156 C388 157 408 170 430 190 L338 192 Z" fill="url(#vidrio)"/>
  <path d="M232 186 C246 172 262 164 288 161" stroke="#fff" stroke-opacity=".22" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M118 214 L496 214" stroke="#244a68" stroke-width="2" opacity=".55"/>
  <path d="M334 196 L334 250" stroke="#244a68" stroke-width="2" opacity=".6"/>
  <rect x="300" y="203" width="18" height="5" rx="2.5" fill="#d4dae1"/>
  <rect x="402" y="203" width="18" height="5" rx="2.5" fill="#d4dae1"/>
  <path d="M432 186 l14 -2 l2 9 l-14 1 z" fill="#2a5476"/>
  <path d="M486 203 C494 204 499 209 499 215 L482 215 Z" fill="#fff4c4"/>
  <path d="M113 212 L113 224 L126 223 L126 211 Z" fill="#c94b3a"/>
  <g class="reflejo-caja" clip-path="url(#carroceria)">
    <g transform="skewX(-22)"><rect class="reflejo" x="0" y="120" width="70" height="150" fill="url(#destello)"/></g>
  </g>
  ${rueda(180)}
  ${rueda(420)}

  <!-- Lo sucio: se limpia de izquierda a derecha al pasar el enjuague -->
  <g class="sucio">
    <rect x="100" y="120" width="412" height="168" fill="none"/>
    <g fill="#8a6a45" opacity=".6">${lodo.join("")}</g>
    <g fill="#fff" stroke="#d6e4ec" stroke-width="1.2">${espuma.join("")}</g>
  </g>

  <!-- Enjuague -->
  <g class="agua">
    <rect x="-34" y="92" width="68" height="12" rx="6" fill="#4a5560"/>
    <rect x="-6" y="70" width="12" height="26" fill="#4a5560"/>
    <g fill="none" stroke="#7cc0ea" stroke-width="3" stroke-linecap="round">${chorros.join("")}</g>
  </g>

  <g fill="#fff" stroke="#bfe2f7" stroke-width="1">${brillos}</g>
</g>
</g>
</svg>`;
}
