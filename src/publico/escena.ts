/**
 * Animación del encabezado de la página pública: un detallado completo.
 * El carro entra sucio por dentro y por fuera, se abren las puertas, sacan los asientos,
 * se aspiran los asientos y la alfombra con la manguera que cuelga del riel, vuelven a meter
 * los asientos, se lava por fuera (espuma y enjuague), queda brillando y se va.
 *
 * Es SVG con animaciones CSS (ESTILO_ESCENA), sin JavaScript. Con "reducir movimiento"
 * se ve el carro limpio, armado y quieto.
 *
 * El carro se dibuja en sus propias coordenadas (las de siempre) y se escala a 0.8 para que
 * a la izquierda quede piso donde poner los asientos.
 */

const CICLO = 22; // segundos

/** Tiempos de cada parte, en % del ciclo. */
const T = {
  entra: [0, 8],
  abre: [9, 12],
  saleTras: [13, 17],
  saleDel: [15, 19],
  aspTras: [22, 28],
  aspDel: [30, 35],
  aspPiso: [38, 45],
  entraDel: [47, 51],
  entraTras: [49, 53],
  cierra: [54, 57],
  espuma: [58, 62],
  enjuague: [63, 73],
  brillo: [74, 84],
  sale: [84, 95],
} as const;

/** Lo que recorre el enjuague (coordenadas del carro). */
const ENJ_X = [100, 512] as const;

// Dónde va cada asiento: dentro del carro y en el piso (esquina inferior izquierda del asiento)
const TRAS = { dentro: [243, 246], piso: [-150, 282] } as const;
const DEL = { dentro: [340, 246], piso: [-20, 282] } as const;
// Lo que ocupa la mugre de cada asiento (x relativa al asiento) y de la alfombra
const ANCHO_TRAS: [number, number] = [2, 82];
const ANCHO_DEL: [number, number] = [2, 60];
const PISO_X: [number, number] = [214, 436];

// Números pseudoaleatorios con semilla, para que la escena salga igual siempre
function azar(semilla: number) {
  let s = semilla;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number) => `${r1(n)}%`;

/** Altura aproximada del techo del carro en cada x (para poner espuma y lodo encima de la carrocería). */
function techo(x: number) {
  if (x < 200) return 201;
  if (x < 300) return 192 - ((x - 200) / 100) * 45;
  if (x < 362) return 147;
  if (x < 452) return 147 + ((x - 362) / 90) * 42;
  return 192 + ((x - 452) / 48) * 6;
}

/** ¿Este punto cae en una puerta o su vidrio? (ahí el lodo va pegado a la puerta, que se abre) */
function enPuerta(x: number) {
  return x > 206 && x < 442;
}

function mancha(rnd: () => number, x: number, y: number, rx: number, ry: number) {
  return `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}" transform="rotate(${Math.round(rnd() * 60 - 30)} ${r1(x)} ${r1(y)})"/>`;
}

/** Barrido de izquierda a derecha de un grupo que ocupa [a, b], mientras algo pasa de x0 a x1 entre t0% y t1%. */
function barrido(nombre: string, [a, b]: [number, number], [x0, x1]: readonly [number, number], [t0, t1]: readonly [number, number]) {
  const t = (x: number) => t0 + ((x - x0) / (x1 - x0)) * (t1 - t0);
  return `@keyframes ${nombre}{0%,${pct(t(a))}{clip-path:inset(0 0 0 0)}${pct(t(b))},100%{clip-path:inset(0 0 0 100%)}}`;
}

/** Lodo de una puerta: manchas dentro de su rectángulo, y la caja que ocupan (para el barrido). */
function lodoPuerta(rnd: () => number, x0: number, x1: number, n: number) {
  const manchas: string[] = [];
  let a = Infinity;
  let b = -Infinity;
  for (let i = 0; i < n; i++) {
    const rx = 4 + rnd() * 8;
    const x = x0 + rx + rnd() * (x1 - x0 - 2 * rx);
    const y = 200 + rnd() * 40;
    manchas.push(mancha(rnd, x, y, rx, 2.5 + rnd() * 4.5));
    a = Math.min(a, x - rx);
    b = Math.max(b, x + rx);
  }
  return { svg: manchas.join(""), caja: [Math.floor(a), Math.ceil(b)] as [number, number] };
}

/** Un asiento visto de lado (el carro mira a la derecha). Origen: esquina inferior izquierda. */
function asiento(tipo: "tras" | "del", claseMugre: string, rnd: () => number) {
  const tras = tipo === "tras";
  const tela = "#5f6670";
  const claro = "#77808b";
  const ancho = tras ? 80 : 56;
  const respaldo = tras ? "9,-14 24,-16 19,-60 7,-61" : "11,-14 25,-16 21,-64 9,-65";
  const cabecera = tras ? { x: 5, y: -75, w: 14 } : { x: 7, y: -79, w: 14 };
  const [m0, m1] = tras ? ANCHO_TRAS : ANCHO_DEL;

  // Mugre: manchas en el cojín y el respaldo, y migajas encima
  const manchas: string[] = [];
  for (let i = 0; i < (tras ? 7 : 5); i++) {
    manchas.push(mancha(rnd, 14 + rnd() * (ancho - 20), -14 + rnd() * 9, 4 + rnd() * 6, 2 + rnd() * 3));
  }
  for (let i = 0; i < 3; i++) {
    const y = -56 + rnd() * 36;
    manchas.push(mancha(rnd, 12 + rnd() * 8 - (y + 14) * 0.12, y, 3 + rnd() * 3, 4 + rnd() * 5));
  }
  const migajas: string[] = [];
  for (let i = 0; i < (tras ? 14 : 10); i++) {
    migajas.push(`<circle cx="${r1(12 + rnd() * (ancho - 14))}" cy="${r1(-19 - rnd() * 3)}" r="${r1(0.9 + rnd() * 1.4)}"/>`);
  }

  return `
    ${tras ? "" : `<rect x="16" y="0" width="34" height="4" rx="1.5" fill="#3a3f46"/>`}
    <polygon points="${respaldo}" fill="${tela}" stroke="${tela}" stroke-width="7" stroke-linejoin="round"/>
    <rect x="10" y="-18" width="${ancho - 2}" height="18" rx="7" fill="${tela}"/>
    <path d="M15 -15 H${ancho - 2}" stroke="${claro}" stroke-width="2" stroke-linecap="round"/>
    <path d="M${tras ? 16 : 18} -20 L${tras ? 12 : 14} -56" stroke="${claro}" stroke-width="2" stroke-linecap="round"/>
    <rect x="${cabecera.x}" y="${cabecera.y}" width="${cabecera.w}" height="11" rx="4" fill="${tela}"/>
    <g class="${claseMugre}">
      <rect x="${m0}" y="-86" width="${m1 - m0}" height="88" fill="none"/>
      <g fill="#8a6a45" opacity=".6">${manchas.join("")}</g>
      <g fill="#d9c79c">${migajas.join("")}</g>
    </g>`;
}

export function escenaDetallado() {
  const rnd = azar(7);

  // Lodo fijo en la carrocería (fuera de las puertas)
  const lodo: string[] = [];
  while (lodo.length < 18) {
    const x = 128 + rnd() * 365;
    const arriba = techo(x) + 6;
    const y = arriba + rnd() * (246 - arriba);
    if (enPuerta(x)) continue;
    lodo.push(mancha(rnd, x, y, 5 + rnd() * 12, 3 + rnd() * 6));
  }
  for (const cx of [180, 420]) {
    for (let i = 0; i < 5; i++) {
      lodo.push(`<circle cx="${r1(cx - 46 + rnd() * 92)}" cy="${r1(238 + rnd() * 12)}" r="${r1(2 + rnd() * 4)}"/>`);
    }
  }
  const lodoTras = lodoPuerta(rnd, 216, 328, 6);
  const lodoDel = lodoPuerta(rnd, 340, 390, 4);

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

  // Basura en la alfombra
  const basura: string[] = [];
  for (let i = 0; i < 26; i++) {
    basura.push(`<circle cx="${r1(220 + rnd() * 210)}" cy="${r1(236 + rnd() * 8)}" r="${r1(0.9 + rnd() * 1.5)}" fill="#d9c79c"/>`);
  }
  for (let i = 0; i < 6; i++) {
    basura.push(`<ellipse cx="${r1(222 + rnd() * 200)}" cy="${r1(240 + rnd() * 4)}" rx="${r1(6 + rnd() * 8)}" ry="2.5" fill="#6b5235" opacity=".7"/>`);
  }
  for (const [x, y, g] of [
    [262, 239, 20],
    [404, 241, -35],
    [318, 242, 70],
  ]) {
    basura.push(`<ellipse cx="${x}" cy="${y}" rx="4" ry="2" fill="#7a8a3a" transform="rotate(${g} ${x} ${y})"/>`);
  }
  basura.push(`<polygon points="284,243 288,234 296,232 301,237 298,244 290,245" fill="#e9e4d8" stroke="#c9c2b2" stroke-width="1"/>`);
  basura.push(
    `<g transform="rotate(-12 370 240)"><rect x="360" y="235" width="20" height="9" rx="2" fill="#c0392b"/><rect x="378" y="235" width="3" height="9" rx="1" fill="#c9ced4"/></g>`,
  );

  // Chorros del enjuague (abanico desde la boquilla)
  const chorros: string[] = [];
  for (let i = 0; i < 9; i++) {
    const fin = -46 + i * 11.5;
    chorros.push(`<path class="chorro" style="animation-delay:-${(i * 0.07).toFixed(2)}s" d="M0 104 Q ${r1(fin * 0.4)} 190 ${r1(fin)} 286"/>`);
  }

  // Partículas que se van hacia la boquilla de la aspiradora
  const particulas = [
    [-12, 9, 0],
    [9, 11, 0.15],
    [-4, 13, 0.3],
    [13, 7, 0.45],
    [-15, 5, 0.1],
    [4, 10, 0.38],
  ]
    .map(([x, y, d]) => `<circle class="part" style="--px:${x}px;--py:${y}px;animation-delay:-${d}s" cx="0" cy="0" r="1.6"/>`)
    .join("");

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
  const ventanaTras = "M222 192 C240 172 262 158 300 156 L330 156 L330 192 Z";
  const ventanaDel = "M338 156 L360 156 C388 157 408 170 430 190 L338 192 Z";
  const puertaTras = "M214 192 L330 192 L330 246 L214 246 Z";
  const puertaDel = "M338 192 L434 192 L434 210 Q426 244 392 246 L338 246 Z";

  const pos = ([x, y]: readonly [number, number]) => `translate(${x} ${y})`;

  const estilo = estiloEscena(lodoTras.caja, lodoDel.caja);

  return `<svg class="escena" viewBox="70 64 560 248" role="img" aria-label="Animación de un detallado: el carro llega sucio, le sacan los asientos, los aspiran junto con la alfombra, los vuelven a poner, lo lavan con espuma y sale brillando">
<style>${estilo}</style>
<defs>
  <linearGradient id="pintura" gradientUnits="userSpaceOnUse" x1="0" y1="146" x2="0" y2="252">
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
  <clipPath id="cabina"><path d="${ventanaTras}"/><path d="${ventanaDel}"/><path d="${puertaTras}"/><path d="${puertaDel}"/></clipPath>
</defs>

<!-- Piso -->
<rect x="0" y="262" width="640" height="50" fill="#dbe7ee"/>
<rect x="290" y="263" width="340" height="5" rx="2.5" fill="url(#charco)"/>
<g stroke="#c4d6e1" stroke-width="2">
  <line x1="0" y1="284" x2="640" y2="284"/><line x1="110" y1="262" x2="90" y2="312"/><line x1="300" y1="262" x2="300" y2="312"/><line x1="500" y1="262" x2="522" y2="312"/>
</g>

<g transform="translate(220 36.4) scale(.8)">
<g class="auto">
  <ellipse cx="306" cy="285" rx="205" ry="7" fill="#1d2a36" opacity=".16"/>
  <path d="${silueta}" fill="url(#pintura)"/>

  <!-- Por dentro: se ve por los vidrios y al abrir las puertas -->
  <g clip-path="url(#cabina)">
    <rect x="210" y="150" width="230" height="100" fill="#353c44"/>
    <rect x="210" y="150" width="230" height="22" fill="#424a53"/>
    <path d="M404 186 L436 190 L436 210 L400 206 Z" fill="#23282e"/>
    <ellipse cx="402" cy="188" rx="3.5" ry="13" fill="none" stroke="#1a1e22" stroke-width="3" transform="rotate(-18 402 188)"/>
    <rect x="210" y="230" width="230" height="18" fill="#4a4e55"/>
    <g class="mugre-piso">
      <rect x="${PISO_X[0]}" y="226" width="${PISO_X[1] - PISO_X[0]}" height="22" fill="none"/>
      ${basura.join("")}
    </g>
    <g transform="${pos(TRAS.dentro)}"><g class="dentro-tras">${asiento("tras", "mugre-dentro", azar(31))}</g></g>
    <g transform="${pos(DEL.dentro)}"><g class="dentro-del">${asiento("del", "mugre-dentro", azar(47))}</g></g>
  </g>

  <!-- Puertas: se abren hacia afuera (bisagra adelante) -->
  <g class="puerta">
    <path d="${ventanaTras}" fill="url(#vidrio)" opacity=".8"/>
    <path d="${puertaTras}" fill="url(#pintura)"/>
    <path d="M216 214 L330 214" stroke="#244a68" stroke-width="2" opacity=".55"/>
    <rect x="300" y="203" width="18" height="5" rx="2.5" fill="#d4dae1"/>
    <g class="lodo-tras" fill="#8a6a45" opacity=".6">${lodoTras.svg}</g>
  </g>
  <g class="puerta">
    <path d="${ventanaDel}" fill="url(#vidrio)" opacity=".8"/>
    <path d="${puertaDel}" fill="url(#pintura)"/>
    <path d="M338 214 L434 214" stroke="#244a68" stroke-width="2" opacity=".55"/>
    <rect x="402" y="203" width="18" height="5" rx="2.5" fill="#d4dae1"/>
    <g class="lodo-del" fill="#8a6a45" opacity=".6">${lodoDel.svg}</g>
  </g>

  <path d="M118 214 L214 214 M434 214 L496 214" stroke="#244a68" stroke-width="2" opacity=".55"/>
  <path d="M232 186 C246 172 262 164 288 161" stroke="#fff" stroke-opacity=".22" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M432 186 l14 -2 l2 9 l-14 1 z" fill="#2a5476"/>
  <path d="M486 203 C494 204 499 209 499 215 L482 215 Z" fill="#fff4c4"/>
  <path d="M113 212 L113 224 L126 223 L126 211 Z" fill="#c94b3a"/>
  <g class="reflejo-caja" clip-path="url(#carroceria)">
    <g transform="skewX(-22)"><rect class="reflejo" x="0" y="120" width="70" height="150" fill="url(#destello)"/></g>
  </g>
  ${rueda(180)}
  ${rueda(420)}

  <!-- Lo sucio de afuera: se limpia de izquierda a derecha al pasar el enjuague -->
  <g class="sucio">
    <rect x="${ENJ_X[0]}" y="120" width="${ENJ_X[1] - ENJ_X[0]}" height="168" fill="none"/>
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

  <!-- Los asientos cuando salen del carro (van encima de todo) -->
  <g transform="${pos(TRAS.dentro)}"><g class="fuera-tras">${asiento("tras", "mugre-tras", azar(31))}</g></g>
  <g transform="${pos(DEL.dentro)}"><g class="fuera-del">${asiento("del", "mugre-del", azar(47))}</g></g>
</g>

<!-- Aspiradora: cuelga de un riel y baja a aspirar -->
<g class="asp-x"><g class="asp-y">
  <path d="M0 -30 V-700" stroke="#2f3540" stroke-width="8" stroke-linecap="round"/>
  <path d="M-2 -34 V-700" stroke="#4c5561" stroke-width="2"/>
  <rect x="-3.5" y="-32" width="7" height="27" rx="2" fill="#a9b2bc"/>
  <rect x="-15" y="-7" width="30" height="7" rx="2.5" fill="#39424c"/>
  <g class="succion" fill="#d9c79c">${particulas}</g>
</g></g>
</g>

<rect x="0" y="64" width="640" height="9" fill="#8794a1"/>
<rect x="0" y="71" width="640" height="2" fill="#6c7986"/>
<g transform="translate(220 36.4) scale(.8)"><g class="asp-x">
  <rect x="-13" y="40" width="26" height="12" rx="3" fill="#4a5560"/>
  <circle cx="-7" cy="40" r="3.5" fill="#2f3540"/><circle cx="7" cy="40" r="3.5" fill="#2f3540"/>
</g></g>
</svg>`;
}

/** Los nombres de los pasos que se van marcando debajo de la escena. */
const PASOS: [string, readonly [number, number]][] = [
  ["Desarmado", [T.abre[0], T.saleDel[1]]],
  ["Aspirado", [T.saleDel[1] + 1, T.aspPiso[1] + 1]],
  ["Armado", [T.entraDel[0], T.cierra[1]]],
  ["Lavado", [T.espuma[0], T.enjuague[1]]],
  ["Brillo", [T.brillo[0], T.brillo[1]]],
];

export function pasosDetallado() {
  return `<div class="pasos" aria-hidden="true">${PASOS.map((_, i) => `<span class="paso" style="--n:paso${i + 1}">${PASOS[i][0]}</span>`).join("")}</div>`;
}

/** Ocultar algo de golpe en un rango (y mostrarlo el resto del ciclo). */
function visibleFuera(nombre: string, desde: number, hasta: number) {
  return `@keyframes ${nombre}{0%,${pct(desde - 0.1)}{opacity:1}${pct(desde)},${pct(hasta - 0.1)}{opacity:0}${pct(hasta)},100%{opacity:1}}`;
}
/** Sacar un asiento al piso y volverlo a meter. */
function sacar(nombre: string, d: { dentro: readonly [number, number]; piso: readonly [number, number] }, [s0, s1]: readonly [number, number], [e0, e1]: readonly [number, number]) {
  const dx = d.piso[0] - d.dentro[0];
  const dy = d.piso[1] - d.dentro[1];
  const medio = s0 + (s1 - s0) * 0.35;
  const medioVuelta = e0 + (e1 - e0) * 0.65;
  const fuera = `translate(-20px,30px)`;
  return `@keyframes ${nombre}{
0%,${pct(s0)}{transform:translate(0,0);opacity:0}
${pct(s0 + 0.1)}{opacity:1;animation-timing-function:ease-out}
${pct(medio)}{transform:${fuera};animation-timing-function:ease-in-out}
${pct(s1)},${pct(e0)}{transform:translate(${dx}px,${dy}px);opacity:1;animation-timing-function:ease-in-out}
${pct(medioVuelta)}{transform:${fuera};animation-timing-function:ease-in}
${pct(e1 - 0.1)}{opacity:1}
${pct(e1)},100%{transform:translate(0,0);opacity:0}}`;
}

function estiloEscena(cajaTras: [number, number], cajaDel: [number, number]) {
  const ciclo = `${CICLO}s`;
  const a = (clase: string, nombre: string, extra = "") => `.escena .${clase}{animation:${nombre} ${ciclo} infinite ${extra}}`;

  // Aspiradora: x y y de la punta (coordenadas del carro), por tramos
  const xT = [TRAS.piso[0] + ANCHO_TRAS[0], TRAS.piso[0] + ANCHO_TRAS[1]];
  const xD = [DEL.piso[0] + ANCHO_DEL[0], DEL.piso[0] + ANCHO_DEL[1]];
  const yAsiento = 263;
  const yPiso = 238;
  const arriba = 78;
  const parqueo = -165;
  const recorrido: [number, number, number][] = [
    [0, parqueo, arriba],
    [T.aspTras[0] - 2, parqueo, arriba],
    [T.aspTras[0] - 0.8, xT[0], 225],
    [T.aspTras[0], xT[0], yAsiento],
    [T.aspTras[1], xT[1], yAsiento],
    [T.aspTras[1] + 0.8, xT[1] + 20, 232],
    [T.aspDel[0] - 0.8, xD[0], 232],
    [T.aspDel[0], xD[0], yAsiento],
    [T.aspDel[1], xD[1], yAsiento],
    [T.aspDel[1] + 1, xD[1] + 40, 200],
    [T.aspPiso[0] - 1, PISO_X[0], 205],
    [T.aspPiso[0], PISO_X[0], yPiso],
    [T.aspPiso[1], PISO_X[1], yPiso],
    [T.aspPiso[1] + 1, PISO_X[1], 170],
    [T.aspPiso[1] + 3, parqueo, arriba],
    [100, parqueo, arriba],
  ];
  const kfX = recorrido.map(([t, x]) => `${pct(t)}{transform:translateX(${x}px)}`).join("");
  const kfY = recorrido.map(([t, , y]) => `${pct(t)}{transform:translateY(${y}px)}`).join("");
  const activo = [T.aspTras, T.aspDel, T.aspPiso];
  const kfSuccion = `0%{opacity:0}${activo.map(([i, f]) => `${pct(i - 0.1)}{opacity:0}${pct(i)},${pct(f)}{opacity:1}${pct(f + 0.1)}{opacity:0}`).join("")}100%{opacity:0}`;

  const pasos = PASOS.map(
    ([, [i, f]], n) =>
      `@keyframes paso${n + 1}{0%,${pct(i - 0.1)}{background:transparent;color:var(--suave)}${pct(i)},${pct(f)}{background:var(--blanco);color:var(--carbon)}${pct(f + 0.1)},100%{background:transparent;color:var(--suave)}}`,
  ).join("\n");

  return `
.escena .auto{animation:manejar ${ciclo} infinite}
@keyframes manejar{
  0%{transform:translateX(-800px);animation-timing-function:cubic-bezier(.16,1,.3,1)}
  ${pct(T.entra[1])},${pct(T.sale[0])}{transform:translateX(0);animation-timing-function:cubic-bezier(.5,0,.75,.3)}
  ${pct(T.sale[1])},100%{transform:translateX(450px)}
}
.escena .rueda{transform-box:fill-box;transform-origin:50% 50%;animation:girar ${ciclo} infinite}
@keyframes girar{
  0%{transform:rotate(0);animation-timing-function:cubic-bezier(.16,1,.3,1)}
  ${pct(T.entra[1])},${pct(T.sale[0])}{transform:rotate(1530deg);animation-timing-function:cubic-bezier(.5,0,.75,.3)}
  ${pct(T.sale[1])},100%{transform:rotate(2390deg)}
}
.escena .puerta{transform-box:fill-box;transform-origin:100% 50%;animation:abrir ${ciclo} infinite ease-in-out}
@keyframes abrir{0%,${pct(T.abre[0])}{transform:scaleX(1)}${pct(T.abre[1])},${pct(T.cierra[0])}{transform:scaleX(.06)}${pct(T.cierra[1])},100%{transform:scaleX(1)}}
${a("dentro-tras", "dentroTras")}
${visibleFuera("dentroTras", T.saleTras[0], T.entraTras[1])}
${a("dentro-del", "dentroDel")}
${visibleFuera("dentroDel", T.saleDel[0], T.entraDel[1])}
${a("fuera-tras", "fueraTras")}
${sacar("fueraTras", TRAS, T.saleTras, T.entraTras)}
${a("fuera-del", "fueraDel")}
${sacar("fueraDel", DEL, T.saleDel, T.entraDel)}
.escena .fuera-tras,.escena .fuera-del{opacity:0}
${a("mugre-dentro", "mugreDentro")}
@keyframes mugreDentro{0%,${pct(T.aspTras[0])}{opacity:1}${pct(T.aspTras[0] + 0.1)},100%{opacity:0}}
${a("mugre-tras", "mugreTras", "linear")}
${barrido("mugreTras", ANCHO_TRAS, [ANCHO_TRAS[0], ANCHO_TRAS[1]], T.aspTras)}
${a("mugre-del", "mugreDel", "linear")}
${barrido("mugreDel", ANCHO_DEL, [ANCHO_DEL[0], ANCHO_DEL[1]], T.aspDel)}
${a("mugre-piso", "mugrePiso", "linear")}
${barrido("mugrePiso", PISO_X, PISO_X, T.aspPiso)}
.escena .asp-x{transform:translateX(${parqueo}px);animation:aspX ${ciclo} infinite linear}
.escena .asp-y{transform:translateY(${arriba}px);animation:aspY ${ciclo} infinite linear}
@keyframes aspX{${kfX}}
@keyframes aspY{${kfY}}
.escena .succion{opacity:0;animation:succion ${ciclo} infinite}
@keyframes succion{${kfSuccion}}
.escena .part{animation:chupar .6s linear infinite}
@keyframes chupar{0%{transform:translate(var(--px),var(--py));opacity:0}30%{opacity:1}100%{transform:translate(0,-2px);opacity:0}}
${a("sucio", "limpiar", "linear")}
${barrido("limpiar", [ENJ_X[0], ENJ_X[1]], ENJ_X, T.enjuague)}
${a("lodo-tras", "lodoTras", "linear")}
${barrido("lodoTras", cajaTras, ENJ_X, T.enjuague)}
${a("lodo-del", "lodoDel", "linear")}
${barrido("lodoDel", cajaDel, ENJ_X, T.enjuague)}
.escena .burbuja{transform-box:fill-box;transform-origin:50% 50%;animation:espumar ${ciclo} infinite both;animation-delay:var(--d)}
@keyframes espumar{
  0%,${pct(T.espuma[0])}{transform:scale(0);animation-timing-function:cubic-bezier(.34,1.56,.64,1)}
  ${pct(T.espuma[1])},${pct(T.enjuague[1] - 1)}{transform:scale(1)}
  ${pct(T.enjuague[1] + 1)},100%{transform:scale(0)}
}
.escena .agua{animation:enjuagar ${ciclo} infinite linear}
@keyframes enjuagar{
  0%,${pct(T.enjuague[0] - 1)}{transform:translateX(${ENJ_X[0]}px);opacity:0}
  ${pct(T.enjuague[0])}{transform:translateX(${ENJ_X[0]}px);opacity:1}
  ${pct(T.enjuague[1])}{transform:translateX(${ENJ_X[1]}px);opacity:1}
  ${pct(T.enjuague[1] + 1)},100%{transform:translateX(${ENJ_X[1]}px);opacity:0}
}
.escena .chorro{stroke-dasharray:7 9;animation:caer .45s linear infinite}
@keyframes caer{to{stroke-dashoffset:-16}}
.escena .reflejo{animation:reflejar ${ciclo} infinite}
@keyframes reflejar{
  0%,${pct(T.brillo[0])}{transform:translateX(-120px);opacity:0;animation-timing-function:cubic-bezier(.16,1,.3,1)}
  ${pct(T.brillo[0] + 1)}{opacity:1}
  ${pct(T.brillo[1] - 1)}{transform:translateX(620px);opacity:1}
  ${pct(T.brillo[1])},100%{transform:translateX(620px);opacity:0}
}
.escena .brillo{transform-box:fill-box;transform-origin:50% 50%;opacity:0;animation:destellar ${ciclo} infinite both;animation-delay:var(--d)}
@keyframes destellar{
  0%,${pct(T.brillo[0] + 1)}{transform:scale(0) rotate(0);opacity:0}
  ${pct(T.brillo[0] + 4)}{transform:scale(1) rotate(45deg);opacity:1}
  ${pct(T.brillo[1] - 1)},100%{transform:scale(0) rotate(90deg);opacity:0}
}
.paso{animation:var(--n) ${ciclo} infinite}
${pasos}
@media (prefers-reduced-motion:reduce){
  .escena *{animation:none!important}
  .escena .sucio,.escena .agua,.escena .reflejo,.escena .mugre-dentro,.escena .mugre-piso,.escena .lodo-tras,.escena .lodo-del,.escena .succion{display:none}
  .escena .brillo{opacity:1;transform:none}
  .paso{animation:none!important}
}`;
}
