/**
 * Animación del encabezado de la página pública: un detallado completo.
 * El carro entra sucio por dentro y por fuera, se abren las puertas, sacan los asientos,
 * se aspiran los asientos y la alfombra con la manguera que cuelga del riel, vuelven a meter
 * los asientos, se lava por fuera (espuma y enjuague), queda brillando y se va.
 *
 * Es SVG con animaciones CSS (ESTILO_ESCENA), sin JavaScript. Con "reducir movimiento"
 * se ve el carro limpio, armado y quieto.
 *
 * El carro se dibuja en sus propias coordenadas y se escala a 0.8 para que a la izquierda
 * quede piso donde poner los asientos.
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
const ANCHO_TRAS: [number, number] = [4, 84];
const ANCHO_DEL: [number, number] = [5, 61];
const PISO_X: [number, number] = [214, 436];
// Puertas (x de cada una; la bisagra es el borde derecho)
const P_TRAS: [number, number] = [214, 330];
const P_DEL: [number, number] = [338, 434];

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

/** ¿Este x cae en una puerta o su vidrio? (ahí el lodo va pegado a la puerta, que se abre) */
const enPuerta = (x: number) => x > 206 && x < 442;

/** Mancha irregular y suave (para lodo y manchas). */
function mancha(rnd: () => number, cx: number, cy: number, rx: number, ry: number) {
  const n = 7;
  const p: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const f = 0.62 + rnd() * 0.6;
    p.push([cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f]);
  }
  const m = (i: number) => {
    const [a, b] = [p[i % n], p[(i + 1) % n]];
    return `${r1((a[0] + b[0]) / 2)} ${r1((a[1] + b[1]) / 2)}`;
  };
  let d = `M${m(0)}`;
  for (let i = 1; i <= n; i++) d += ` Q${r1(p[i % n][0])} ${r1(p[i % n][1])} ${m(i)}`;
  return `<path d="${d}Z"/>`;
}

/** Salpicadura de lodo: una mancha con gotitas alrededor. */
function salpicadura(rnd: () => number, x: number, y: number, tam: number) {
  let s = mancha(rnd, x, y, tam, tam * (0.55 + rnd() * 0.3));
  for (let i = 0; i < 3; i++) {
    const a = rnd() * Math.PI * 2;
    const d = tam * (1.2 + rnd() * 0.7);
    s += `<circle cx="${r1(x + Math.cos(a) * d)}" cy="${r1(y + Math.sin(a) * d * 0.6)}" r="${r1(0.8 + rnd() * 1.6)}"/>`;
  }
  return s;
}

/** Barrido de izquierda a derecha de un grupo que ocupa [a, b], mientras algo pasa de x0 a x1 entre t0% y t1%. */
function barrido(nombre: string, [a, b]: [number, number], [x0, x1]: readonly [number, number], [t0, t1]: readonly [number, number]) {
  const t = (x: number) => t0 + ((x - x0) / (x1 - x0)) * (t1 - t0);
  return `@keyframes ${nombre}{0%,${pct(t(a))}{clip-path:inset(0 0 0 0)}${pct(t(b))},100%{clip-path:inset(0 0 0 100%)}}`;
}

// ───────────── Asientos ─────────────

const FORMA = {
  del: {
    cojin: "M12 -12 C11 -19 15 -22 22 -22 L50 -21 C57 -21 60 -18 59 -14 C58 -11 55 -10 52 -10 L15 -10 C13 -10 12 -11 12 -12 Z",
    respaldo: "M13 -14 C9 -32 7 -50 9 -62 C10 -66 14 -67 19 -67 C23 -67 26 -65 26 -61 C27 -48 29 -30 30 -17 C30 -14 27 -12 24 -12 L16 -12 C14 -12 13 -13 13 -14 Z",
    cabecera: "M8 -71 C7 -78 9 -81 15 -81 C21 -81 24 -79 24 -75 C24 -72 22 -70 18 -70 L11 -70 C9 -70 8 -70.5 8 -71 Z",
    costuraCojin: "M18 -19.6 L52 -19",
    costuraRespaldo: "M16 -18 C14 -34 13 -48 14 -60",
    lumbar: "M24 -20 C25 -34 24 -48 23 -58",
    postes: [13, 19, -66, -71],
    ancho: 60,
  },
  tras: {
    cojin: "M10 -11 C9 -18 13 -21 20 -21 L76 -20 C82 -20 85 -17 84 -13 C83 -10 80 -9 77 -9 L13 -9 C11 -9 10 -10 10 -11 Z",
    respaldo: "M11 -13 C8 -30 6 -46 8 -56 C9 -60 13 -61 18 -61 C22 -61 25 -59 25 -55 C26 -43 28 -28 29 -15 C29 -12 26 -11 23 -11 L14 -11 C12 -11 11 -12 11 -13 Z",
    cabecera: "M7 -64 C6 -71 8 -74 13 -74 C19 -74 22 -72 22 -68 C22 -65 20 -63 16 -63 L10 -63 C8 -63 7 -63.5 7 -64 Z",
    costuraCojin: "M16 -18.6 L78 -18",
    costuraRespaldo: "M15 -17 C13 -32 12 -44 13 -54",
    lumbar: "M22 -18 C23 -30 23 -42 22 -52",
    postes: [12, 18, -60, -64],
    ancho: 84,
  },
};

/** Un asiento visto de lado (el carro mira a la derecha). Origen: esquina inferior izquierda. */
function asiento(tipo: "tras" | "del", claseMugre: string, rnd: () => number) {
  const f = FORMA[tipo];
  const [m0, m1] = tipo === "tras" ? ANCHO_TRAS : ANCHO_DEL;
  const costura = `fill="none" stroke="#959da7" stroke-width="1" stroke-dasharray="1.6 1.4" stroke-linecap="round"`;
  const [pa, pb, py0, py1] = f.postes;

  const base =
    tipo === "del"
      ? `<rect x="16" y="-3" width="36" height="3" rx="1" fill="#5c626a"/>
    <rect x="16" y="-1.6" width="36" height=".8" fill="#8c939b"/>
    <path d="M13 -3 L13 -11 Q13 -13 15 -13 L54 -13 Q57 -13 57 -10 L56 -3 Z" fill="#2a2e34"/>
    <rect x="44" y="-7.5" width="11" height="2.6" rx="1.2" fill="#3d434a"/>`
      : `<path d="M10 -2 L10 -9 L84 -9 L84 -2 Z" fill="#2a2e34"/>
    <rect x="12" y="-2" width="70" height="2" fill="#41474e"/>`;

  // Mugre: polvo sobre la tela, manchas, migajas y pelos
  const manchas: string[] = [];
  for (let i = 0; i < (tipo === "tras" ? 7 : 5); i++) {
    manchas.push(mancha(rnd, 16 + rnd() * (f.ancho - 26), -17 + rnd() * 6, 3 + rnd() * 5, 1.6 + rnd() * 2));
  }
  for (let i = 0; i < 3; i++) {
    const y = -54 + rnd() * 34;
    manchas.push(mancha(rnd, 17 + rnd() * 6 - (y + 14) * 0.12, y, 2.5 + rnd() * 2.5, 3 + rnd() * 5));
  }
  const migajas: string[] = [];
  for (let i = 0; i < (tipo === "tras" ? 18 : 13); i++) {
    migajas.push(`<circle cx="${r1(14 + rnd() * (f.ancho - 18))}" cy="${r1(-21 - rnd() * 2.5)}" r="${r1(0.7 + rnd() * 1.3)}"/>`);
  }
  const pelos: string[] = [];
  for (let i = 0; i < 5; i++) {
    const x = 16 + rnd() * (f.ancho - 24);
    const y = -19 + rnd() * 6;
    pelos.push(`<path d="M${r1(x)} ${r1(y)} q3 ${r1(-2 + rnd() * 4)} 7 ${r1(-1 + rnd() * 2)}"/>`);
  }

  return `
    ${base}
    <path d="${f.respaldo}" fill="url(#telaH)"/>
    <path d="${f.costuraRespaldo}" ${costura}/>
    <path d="${f.lumbar}" fill="none" stroke="#454b53" stroke-width="2.2" opacity=".55" stroke-linecap="round"/>
    <path d="${f.cojin}" fill="url(#telaV)"/>
    <path d="${f.costuraCojin}" ${costura}/>
    ${tipo === "tras" ? `<path d="M48 -20.4 L48 -10" stroke="#454b53" stroke-width="1"/><rect x="27" y="-27" width="4" height="9" rx="1" fill="#1c1f23"/><rect x="27.6" y="-26" width="2.8" height="2.2" rx=".6" fill="#c0392b"/>` : ""}
    <path d="M${pa} ${py0} L${pa} ${py1} M${pb} ${py0} L${pb} ${py1}" stroke="#c9d0d6" stroke-width="1.6"/>
    <path d="${f.cabecera}" fill="url(#telaH)"/>
    <g class="${claseMugre}">
      <rect x="${m0}" y="-86" width="${m1 - m0}" height="88" fill="none"/>
      <g fill="#9a7a4e" opacity=".3"><path d="${f.respaldo}"/><path d="${f.cojin}"/><path d="${f.cabecera}"/></g>
      <g fill="#7d5d38" opacity=".6">${manchas.join("")}</g>
      <g fill="#ddcb9f">${migajas.join("")}</g>
      <g fill="none" stroke="#2b2b2b" stroke-width=".5" opacity=".7">${pelos.join("")}</g>
    </g>`;
}

// ───────────── Escena ─────────────

export function escenaDetallado() {
  const rnd = azar(7);

  // Lodo fijo en la carrocería (fuera de las puertas)
  const lodo: string[] = [];
  while (lodo.length < 16) {
    const x = 122 + rnd() * 372;
    const arriba = techo(x) + 8;
    const y = arriba + rnd() * (246 - arriba);
    if (enPuerta(x)) continue;
    lodo.push(salpicadura(rnd, x, y, 3 + rnd() * 8));
  }
  for (const cx of [180, 420]) {
    for (let i = 0; i < 5; i++) {
      const x = cx - 44 + rnd() * 88;
      if (enPuerta(x)) continue;
      lodo.push(`<circle cx="${r1(x)}" cy="${r1(236 + rnd() * 12)}" r="${r1(1.5 + rnd() * 3.5)}"/>`);
    }
  }
  const lodoDe = ([x0, x1]: [number, number], n: number) => {
    const s: string[] = [];
    for (let i = 0; i < n; i++) s.push(salpicadura(rnd, x0 + 10 + rnd() * (x1 - x0 - 20), 200 + rnd() * 40, 3 + rnd() * 6));
    return s.join("");
  };
  const lodoTras = lodoDe(P_TRAS, 6);
  const lodoDel = lodoDe(P_DEL, 4);

  // Espuma: burbujas encima y a los lados; aparecen de izquierda a derecha
  const espuma: string[] = [];
  for (let i = 0; i < 125; i++) {
    const x = 116 + rnd() * 382;
    const encima = rnd() < 0.5;
    const t = techo(x);
    const y = encima ? t - 4 + rnd() * 14 : t + 10 + rnd() * (244 - t - 10);
    const r = encima ? 7 + rnd() * 10 : 5 + rnd() * 9;
    const d = ((x - 116) / 382) * 1.1;
    espuma.push(`<circle class="burbuja" style="--d:${d.toFixed(2)}s" cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}"/>`);
  }
  for (let i = 0; i < 18; i++) {
    const x = 124 + rnd() * 370;
    const d = ((x - 116) / 382) * 1.1 + 0.3;
    espuma.push(`<rect class="burbuja" style="--d:${d.toFixed(2)}s" x="${r1(x)}" y="${r1(222 + rnd() * 10)}" width="${r1(2.5 + rnd() * 2)}" height="${r1(8 + rnd() * 14)}" rx="1.6"/>`);
  }

  // Gotas que quedan después del enjuague y se secan
  const gotas: string[] = [];
  for (let i = 0; i < 34; i++) {
    const x = 120 + rnd() * 376;
    const y = techo(x) + 6 + rnd() * (244 - techo(x) - 8);
    gotas.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(0.9 + rnd() * 1.4)}"/>`);
  }

  // Basura en la alfombra
  const basura: string[] = [];
  for (let i = 0; i < 60; i++) {
    basura.push(`<circle cx="${r1(218 + rnd() * 214)}" cy="${r1(234 + rnd() * 11)}" r="${r1(0.5 + rnd() * 0.9)}" fill="#c9b58a"/>`);
  }
  for (let i = 0; i < 7; i++) {
    basura.push(`<g fill="#6b5235" opacity=".6">${mancha(rnd, 222 + rnd() * 204, 240 + rnd() * 4, 5 + rnd() * 8, 2 + rnd() * 1.5)}</g>`);
  }
  for (let i = 0; i < 18; i++) {
    basura.push(`<circle cx="${r1(222 + rnd() * 206)}" cy="${r1(238 + rnd() * 7)}" r="${r1(1 + rnd() * 1.3)}" fill="#e2d1a6"/>`);
  }
  for (const [x, y, g, c] of [
    [262, 239, 20, "#7a8a3a"],
    [404, 241, -35, "#8f7a2e"],
    [318, 242, 70, "#6d7f36"],
    [236, 243, -60, "#9a6a2a"],
  ] as const) {
    basura.push(
      `<g transform="rotate(${g} ${x} ${y})"><path d="M${x - 5} ${y} Q${x} ${y - 3.5} ${x + 5} ${y} Q${x} ${y + 3.5} ${x - 5} ${y} Z" fill="${c}"/><path d="M${x - 5} ${y} L${x + 5} ${y}" stroke="#4d5a22" stroke-width=".6"/></g>`,
    );
  }
  basura.push(`<polygon points="283,243 287,234 295,231 301,236 299,244 290,246" fill="#ece7db" stroke="#c9c2b2" stroke-width=".8"/>
    <path d="M288 236 L294 241 M292 233 L297 240" stroke="#c9c2b2" stroke-width=".7"/>`);
  basura.push(`<g transform="rotate(-12 370 240)">
      <rect x="360" y="235" width="20" height="9" rx="2" fill="url(#lata)"/>
      <rect x="378.5" y="235" width="3" height="9" rx="1" fill="#c9ced4"/>
      <rect x="364" y="237.5" width="9" height="1.6" rx=".8" fill="#fff" opacity=".7"/>
    </g>`);
  basura.push(`<path d="M336 244 l4 -4 l6 1 l2 4 l-5 2 Z" fill="#e8b23a"/><path d="M338 243 l7 0" stroke="#c4402f" stroke-width="1"/>`);

  // Chorros del enjuague (abanico desde las boquillas) y gotas
  const chorros: string[] = [];
  for (const bx of [-22, 0, 22]) {
    for (let i = 0; i < 4; i++) {
      const fin = bx - 30 + i * 20;
      chorros.push(`<path class="chorro" style="animation-delay:-${(rnd() * 0.4).toFixed(2)}s" d="M${bx} 104 Q ${r1(bx + (fin - bx) * 0.4)} 190 ${r1(fin)} 286"/>`);
    }
  }
  const rocio: string[] = [];
  for (let i = 0; i < 26; i++) {
    rocio.push(`<circle class="rocio" style="animation-delay:-${(rnd() * 0.5).toFixed(2)}s" cx="${r1(-50 + rnd() * 100)}" cy="${r1(120 + rnd() * 140)}" r="${r1(0.8 + rnd() * 1.2)}"/>`);
  }

  // Partículas que se van hacia la boquilla de la aspiradora
  const particulas = [
    [-14, 9, 0],
    [9, 11, 0.12],
    [-5, 14, 0.28],
    [14, 7, 0.4],
    [-17, 5, 0.08],
    [4, 10, 0.34],
    [-9, 6, 0.2],
    [11, 14, 0.5],
  ]
    .map(([x, y, d]) => `<circle class="part" style="--px:${x}px;--py:${y}px;animation-delay:-${d}s" cx="0" cy="0" r="${1.1 + (Math.abs(x) % 3) * 0.3}"/>`)
    .join("");

  const brillos = [
    [300, 140, 0],
    [462, 192, 0.18],
    [160, 198, 0.32],
    [372, 214, 0.46],
    [230, 172, 0.6],
  ]
    .map(
      ([x, y, d]) =>
        `<path class="brillo" style="--d:${d}s" d="M${x} ${y - 14} L${x + 3.2} ${y - 3.2} L${x + 14} ${y} L${x + 3.2} ${y + 3.2} L${x} ${y + 14} L${x - 3.2} ${y + 3.2} L${x - 14} ${y} L${x - 3.2} ${y - 3.2} Z"/>`,
    )
    .join("");

  // Rin de aluminio de 5 rayos, con disco y caliper
  const rueda = (cx: number) => {
    const rayo = (a: number) =>
      `<path d="M${cx - 2.2} ${252 - 5} L${cx - 4.2} ${252 - 18.5} Q${cx} ${252 - 19.6} ${cx + 4.2} ${252 - 18.5} L${cx + 2.2} ${252 - 5} Z" transform="rotate(${a} ${cx} 252)"/>`;
    const hoyos = [0, 40, 80, 120, 160, 200, 240, 280, 320]
      .map((a) => `<circle cx="${cx}" cy="${252 - 12}" r="1" transform="rotate(${a} ${cx} 252)"/>`)
      .join("");
    const tuercas = [36, 108, 180, 252, 324].map((a) => `<circle cx="${cx}" cy="${252 - 6.6}" r="1.1" transform="rotate(${a} ${cx} 252)"/>`).join("");
    return `
    <circle cx="${cx}" cy="252" r="30" fill="url(#llanta)"/>
    <circle cx="${cx}" cy="252" r="26.5" fill="none" stroke="#2c2f34" stroke-width="1"/>
    <circle cx="${cx}" cy="252" r="20.5" fill="#2d3238"/>
    <g class="rueda"><circle cx="${cx}" cy="252" r="15.5" fill="#7d848c"/><circle cx="${cx}" cy="252" r="9" fill="#5f666e"/><g fill="#4a5057">${hoyos}</g></g>
    <path d="M${cx - 13} ${252 - 9} A15.5 15.5 0 0 1 ${cx + 2} ${252 - 15.4} L${cx + 1} ${252 - 10.5} A10.6 10.6 0 0 0 ${cx - 8.6} ${252 - 6} Z" fill="#c23a2c"/>
    <g class="rueda">
      <circle cx="${cx}" cy="252" r="20" fill="none" stroke="url(#rin)" stroke-width="2.6"/>
      <g fill="url(#rin)">${[0, 72, 144, 216, 288].map(rayo).join("")}</g>
      <circle cx="${cx}" cy="252" r="6" fill="url(#rin)"/>
      <g fill="#7c858e">${tuercas}</g>
      <circle cx="${cx}" cy="252" r="2.6" fill="#59616a"/>
    </g>`;
  };

  const silueta =
    "M112 240 L112 222 C112 210 120 203 135 200 L200 192 C222 170 250 150 300 147 L360 146 C395 147 420 162 450 188 L478 194 C492 197 500 207 500 220 L500 240 C500 247 495 252 488 252 L452 252 A32 32 0 0 0 388 252 L212 252 A32 32 0 0 0 148 252 L122 252 C116 252 112 248 112 240 Z";
  const ventanaTras = "M222 192 C240 172 262 158 300 156 L330 156 L330 192 Z";
  const ventanaDel = "M338 156 L360 156 C388 157 408 170 430 190 L338 192 Z";
  const puertaTras = "M214 192 L330 192 L330 246 L214 246 Z";
  const puertaDel = "M338 192 L434 192 L434 210 Q426 244 392 246 L338 246 Z";

  const pos = ([x, y]: readonly [number, number]) => `translate(${x} ${y})`;

  /** Una puerta: vidrio con su moldura, lámina con reflejos, manija, lodo y el lado de adentro (al abrir). */
  const puerta = (vidrio: string, lamina: string, [x0, x1]: [number, number], manija: number, lodoSvg: string, claseLodo: string, clip: string) => `
  <g class="puerta">
    <path d="${vidrio}" fill="url(#vidrio)" opacity=".82"/>
    <g clip-path="url(#v-${clip})"><path d="M${x0 + 10} 200 L${x0 + 34} 150 L${x0 + 46} 150 L${x0 + 22} 200 Z M${x0 + 30} 200 L${x0 + 54} 150 L${x0 + 58} 150 L${x0 + 34} 200 Z" fill="#fff" opacity=".1"/></g>
    <path d="${vidrio}" fill="none" stroke="#cfd7de" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="${lamina}" fill="url(#pintura)"/>
    <path d="${lamina}" fill="url(#lustre)"/>
    <path d="M${x0 + 2} 206 L${x1 - 1} 206" stroke="#a8d0ea" stroke-width="1.2" opacity=".45"/>
    <path d="M${x0 + 2} 208 L${x1 - 1} 208" stroke="#1f4260" stroke-width="1" opacity=".5"/>
    <path d="${lamina}" fill="none" stroke="#1d3d58" stroke-width="1.1"/>
    <rect x="${manija}" y="211" width="19" height="5" rx="2.5" fill="#1d3a52" opacity=".55"/>
    <rect x="${manija}" y="210" width="19" height="4.6" rx="2.3" fill="url(#cromo)"/>
    <g class="${claseLodo}">
      <rect x="${x0}" y="190" width="${x1 - x0}" height="58" fill="none"/>
      <rect x="${x0}" y="222" width="${x1 - x0}" height="26" fill="url(#polvo)" clip-path="url(#p-${clip})"/>
      <g fill="url(#lodo)" opacity=".85">${lodoSvg}</g>
    </g>
    <g class="lado-interior">
      <path d="${lamina}" fill="#343a41"/>
      <path d="M${x0 + 6} 214 L${x1 - 6} 214 L${x1 - 8} 220 L${x0 + 8} 220 Z" fill="#2a2f35"/>
      <circle cx="${x0 + 26}" cy="234" r="7" fill="#262b30"/><circle cx="${x0 + 26}" cy="234" r="4" fill="none" stroke="#3e454d" stroke-width="1"/>
      <path d="${vidrio}" fill="#3a434c" opacity=".6"/>
    </g>
  </g>`;

  const estilo = estiloEscena([P_TRAS[0], P_TRAS[1]], [P_DEL[0], P_DEL[1]]);

  return `<svg class="escena" viewBox="70 64 560 248" role="img" aria-label="Animación de un detallado: el carro llega sucio, le sacan los asientos, los aspiran junto con la alfombra, los vuelven a poner, lo lavan con espuma y sale brillando">
<style>${estilo}</style>
<defs>
  <linearGradient id="pintura" gradientUnits="userSpaceOnUse" x1="0" y1="146" x2="0" y2="252">
    <stop offset="0" stop-color="#78afd3"/><stop offset=".2" stop-color="#5590b9"/><stop offset=".55" stop-color="#3a6f97"/>
    <stop offset=".57" stop-color="#4a82ab"/><stop offset=".8" stop-color="#2f6087"/><stop offset="1" stop-color="#1d4260"/>
  </linearGradient>
  <linearGradient id="lustre" gradientUnits="userSpaceOnUse" x1="100" y1="0" x2="512" y2="0">
    <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".22" stop-color="#fff" stop-opacity=".1"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/>
    <stop offset=".58" stop-color="#fff" stop-opacity=".07"/><stop offset=".66" stop-color="#fff" stop-opacity="0"/><stop offset=".88" stop-color="#fff" stop-opacity=".09"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="vidrio" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#4a6074"/><stop offset=".6" stop-color="#22303d"/><stop offset="1" stop-color="#141c24"/>
  </linearGradient>
  <linearGradient id="cromo" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f4f7f9"/><stop offset=".5" stop-color="#aab4bd"/><stop offset="1" stop-color="#dfe5ea"/>
  </linearGradient>
  <radialGradient id="llanta"><stop offset=".6" stop-color="#26282c"/><stop offset=".92" stop-color="#151619"/><stop offset="1" stop-color="#0c0d0f"/></radialGradient>
  <linearGradient id="rin" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f0f3f6"/><stop offset=".5" stop-color="#b5bec7"/><stop offset="1" stop-color="#8a949e"/>
  </linearGradient>
  <linearGradient id="faro" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfd9e2"/><stop offset="1" stop-color="#fff8d6"/></linearGradient>
  <linearGradient id="stop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ef6a55"/><stop offset=".6" stop-color="#b8301f"/><stop offset="1" stop-color="#7d1d12"/></linearGradient>
  <linearGradient id="telaV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7e8690"/><stop offset="1" stop-color="#555b63"/></linearGradient>
  <linearGradient id="telaH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#555b63"/><stop offset=".7" stop-color="#717983"/><stop offset="1" stop-color="#838b95"/></linearGradient>
  <linearGradient id="cabinaFondo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#48515a"/><stop offset=".25" stop-color="#3b434c"/><stop offset="1" stop-color="#262b31"/></linearGradient>
  <linearGradient id="polvo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f7048" stop-opacity="0"/><stop offset="1" stop-color="#8f7048" stop-opacity=".55"/></linearGradient>
  <linearGradient id="lodo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9b7a50"/><stop offset="1" stop-color="#6e5132"/></linearGradient>
  <linearGradient id="lata" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0574a"/><stop offset=".5" stop-color="#b8261b"/><stop offset="1" stop-color="#7d160f"/></linearGradient>
  <linearGradient id="tubo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b949d"/><stop offset=".45" stop-color="#eef2f5"/><stop offset="1" stop-color="#8f99a3"/></linearGradient>
  <linearGradient id="riel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9eabb7"/><stop offset=".5" stop-color="#7d8a97"/><stop offset="1" stop-color="#5f6b77"/></linearGradient>
  <linearGradient id="pared" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#edf3f7"/><stop offset="1" stop-color="#dbe6ed"/></linearGradient>
  <linearGradient id="pisoG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfdce5"/><stop offset="1" stop-color="#e4edf2"/></linearGradient>
  <radialGradient id="sombra"><stop offset="0" stop-color="#0d1a26" stop-opacity=".42"/><stop offset=".7" stop-color="#0d1a26" stop-opacity=".16"/><stop offset="1" stop-color="#0d1a26" stop-opacity="0"/></radialGradient>
  <radialGradient id="burbujaG" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".75" stop-color="#f1f6f9"/><stop offset="1" stop-color="#d4e3ec"/></radialGradient>
  <linearGradient id="charco" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#9fc7e2" stop-opacity="0"/><stop offset=".5" stop-color="#9fc7e2" stop-opacity=".55"/><stop offset="1" stop-color="#9fc7e2" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="destello" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <pattern id="alfombraP" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#464a51"/><circle cx="1" cy="1" r=".6" fill="#3c4046"/></pattern>
  <clipPath id="carroceria"><path d="${silueta}"/></clipPath>
  <clipPath id="cabina"><path d="${ventanaTras}"/><path d="${ventanaDel}"/><path d="${puertaTras}"/><path d="${puertaDel}"/></clipPath>
  <clipPath id="v-tras"><path d="${ventanaTras}"/></clipPath>
  <clipPath id="v-del"><path d="${ventanaDel}"/></clipPath>
  <clipPath id="p-tras"><path d="${puertaTras}"/></clipPath>
  <clipPath id="p-del"><path d="${puertaDel}"/></clipPath>
</defs>

<!-- Pared del local -->
<rect x="60" y="60" width="580" height="204" fill="url(#pared)"/>
<g stroke="#d3dfe7" stroke-width="1">${[96, 128, 160, 192, 224].map((y) => `<line x1="60" y1="${y}" x2="640" y2="${y}"/>`).join("")}</g>
<rect x="60" y="250" width="580" height="13" fill="#c8d6df"/>
<rect x="60" y="250" width="580" height="1.5" fill="#b6c6d1"/>

<!-- Piso -->
<rect x="60" y="262" width="580" height="50" fill="url(#pisoG)"/>
<g stroke="#c2d3de" stroke-width="1.6">
  <line x1="60" y1="284" x2="640" y2="284"/><line x1="110" y1="262" x2="90" y2="312"/><line x1="300" y1="262" x2="300" y2="312"/><line x1="500" y1="262" x2="522" y2="312"/>
</g>
<rect x="290" y="263" width="340" height="5" rx="2.5" fill="url(#charco)"/>
<g transform="translate(560 294)"><rect x="-22" y="-4" width="44" height="8" rx="1.5" fill="#9aaab6"/>${[-18, -12, -6, 0, 6, 12, 18].map((x) => `<rect x="${x - 1.2}" y="-2.6" width="2.4" height="5.2" rx="1" fill="#6f808d"/>`).join("")}</g>

<g transform="translate(220 36.4) scale(.8)">
<g class="auto">
  <ellipse cx="306" cy="284" rx="218" ry="11" fill="url(#sombra)"/>
  <ellipse cx="180" cy="282" rx="30" ry="3.5" fill="#0d1a26" opacity=".3"/>
  <ellipse cx="420" cy="282" rx="30" ry="3.5" fill="#0d1a26" opacity=".3"/>
  <path d="${silueta}" fill="url(#pintura)"/>
  <path d="${silueta}" fill="url(#lustre)"/>
  <path d="M147 252 A33 33 0 0 1 213 252 Z M387 252 A33 33 0 0 1 453 252 Z" fill="#0f1317"/>

  <!-- Por dentro: se ve por los vidrios y al abrir las puertas -->
  <g clip-path="url(#cabina)">
    <rect x="210" y="150" width="230" height="100" fill="url(#cabinaFondo)"/>
    <rect x="210" y="150" width="230" height="16" fill="#4f5861"/>
    <path d="M214 186 L238 186 L236 193 L214 193 Z" fill="#262b31"/>
    <path d="M222 190 L258 236" stroke="#20242a" stroke-width="2.6"/>
    <path d="M333 166 L352 236" stroke="#20242a" stroke-width="3"/>
    <rect x="333" y="170" width="4" height="7" rx="1" fill="#6b737c"/>
    <path d="M398 184 C410 182 424 186 436 192 L436 214 L404 210 C400 204 398 196 398 184 Z" fill="#1f2429"/>
    <path d="M400 186 C403 179 412 179 417 184 Z" fill="#15191d"/>
    <rect x="418" y="196" width="10" height="3" rx="1" fill="#2c3238"/>
    <path d="M408 202 L394 188" stroke="#1a1e22" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="393" cy="185" rx="4" ry="15" fill="none" stroke="#14171b" stroke-width="3.4" transform="rotate(-20 393 185)"/>
    <ellipse cx="393" cy="185" rx="1.6" ry="5" fill="#2b3036" transform="rotate(-20 393 185)"/>
    <rect x="390" y="163" width="13" height="5" rx="2" fill="#1b1f24"/><path d="M396 163 L398 158" stroke="#1b1f24" stroke-width="1.5"/>
    <path d="M376 248 L383 222 L404 219 L411 248 Z" fill="#23282e"/>
    <path d="M393 221 L390 211" stroke="#16191d" stroke-width="2"/><circle cx="390" cy="210" r="3" fill="#111417"/>
    <rect x="210" y="230" width="230" height="18" fill="url(#alfombraP)"/>
    <path d="M254 238 L320 238 L322 246 L252 246 Z M352 238 L402 238 L404 246 L350 246 Z" fill="#2c3035"/>
    <path d="M254 238 L320 238 M352 238 L402 238" stroke="#575d65" stroke-width="1"/>
    <rect x="210" y="244" width="230" height="4" fill="#5d636b"/>
    <g class="mugre-piso">
      <rect x="${PISO_X[0]}" y="226" width="${PISO_X[1] - PISO_X[0]}" height="22" fill="none"/>
      ${basura.join("")}
    </g>
    <g transform="${pos(TRAS.dentro)}"><g class="dentro-tras">${asiento("tras", "mugre-dentro", azar(31))}</g></g>
    <g transform="${pos(DEL.dentro)}"><g class="dentro-del">${asiento("del", "mugre-dentro", azar(47))}</g></g>
  </g>
  <rect x="330" y="156" width="8" height="36" fill="#141a20"/>

  ${puerta(ventanaTras, puertaTras, P_TRAS, 300, lodoTras, "lodo-tras", "tras")}
  ${puerta(ventanaDel, puertaDel, P_DEL, 402, lodoDel, "lodo-del", "del")}

  <!-- Detalles fijos de la carrocería -->
  <path d="M120 206 L214 206 M434 206 L494 206" stroke="#a8d0ea" stroke-width="1.2" opacity=".45"/>
  <path d="M120 208 L214 208 M434 208 L494 208" stroke="#1f4260" stroke-width="1" opacity=".5"/>
  <path d="M232 186 C246 172 262 164 288 161" stroke="#fff" stroke-opacity=".2" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M205 190 C226 166 254 152 300 149 L360 148 C392 149 414 162 442 186" stroke="#9cc8e6" stroke-width="1.4" fill="none" opacity=".5"/>
  <path d="M114 226 L150 226 M466 228 L500 228" stroke="#1d3d58" stroke-width="1"/>
  <path d="M212 248 L388 248" stroke="#173550" stroke-width="5" opacity=".45"/>
  <rect x="170" y="198" width="14" height="10" rx="3" fill="none" stroke="#1d3d58" stroke-width="1"/>
  <rect x="462" y="216" width="8" height="3.2" rx="1.4" fill="#f0a63a"/>
  <path d="M488 226 L500 226 L500 236 L486 236 Z" fill="#1a1f24"/>
  <path d="M489 229 L499 229 M489 232 L499 232" stroke="#3a4148" stroke-width=".8"/>
  <circle cx="491" cy="241" r="2.6" fill="#e9eef2"/>
  <path d="M482 200 C492 201 499 207 499 215 L480 215 C479 209 480 203 482 200 Z" fill="url(#faro)"/>
  <circle cx="490" cy="208" r="3.2" fill="#fff" opacity=".9"/><path d="M482 200 C492 201 499 207 499 215" fill="none" stroke="#9fb0bf" stroke-width="1"/>
  <path d="M113 210 L113 225 L128 224 L128 209 Z" fill="url(#stop)"/>
  <path d="M114 213 L127 212.5 M114 219 L127 218.5" stroke="#ffb0a3" stroke-width=".9" opacity=".7"/>
  <path d="M428 186 C432 179 444 179 450 183 L452 192 C446 194 434 194 430 192 Z" fill="url(#pintura)"/>
  <path d="M430 191 C436 193 446 193 452 191" stroke="#141a20" stroke-width="1.6" fill="none"/>
  <path d="M432 183 C437 181 444 181 448 183" stroke="#cfe5f3" stroke-width="1" fill="none" opacity=".7"/>

  <!-- Lo sucio de afuera: se limpia de izquierda a derecha al pasar el enjuague -->
  <g class="sucio">
    <rect x="${ENJ_X[0]}" y="120" width="${ENJ_X[1] - ENJ_X[0]}" height="168" fill="none"/>
    <g clip-path="url(#carroceria)"><rect x="100" y="222" width="114" height="32" fill="url(#polvo)"/><rect x="434" y="222" width="80" height="32" fill="url(#polvo)"/></g>
    <g fill="url(#lodo)" opacity=".85">${lodo.join("")}</g>
    <g fill="url(#burbujaG)" stroke="#cddce6" stroke-width=".8">${espuma.join("")}</g>
  </g>
  <g class="reflejo-caja" clip-path="url(#carroceria)">
    <g transform="skewX(-22)"><rect class="reflejo" x="0" y="120" width="70" height="150" fill="url(#destello)"/></g>
  </g>
  <g class="gotas" fill="#fff" opacity=".75">${gotas.join("")}</g>
  ${rueda(180)}
  ${rueda(420)}

  <!-- Enjuague: barra con boquillas que cuelga del riel -->
  <g class="agua">
    <rect x="-3" y="44" width="6" height="50" fill="url(#tubo)"/>
    <rect x="-12" y="41" width="24" height="10" rx="3" fill="#4a5560"/>
    <rect x="-34" y="92" width="68" height="11" rx="5.5" fill="url(#tubo)"/>
    <g fill="#39424c">${[-22, 0, 22].map((x) => `<rect x="${x - 3}" y="101" width="6" height="5" rx="1.5"/>`).join("")}</g>
    <g fill="none" stroke="#86c6ec" stroke-width="2.6" stroke-linecap="round" opacity=".85">${chorros.join("")}</g>
    <g fill="#bfe3f7">${rocio.join("")}</g>
  </g>

  <g fill="#fff" stroke="#bfe2f7" stroke-width="1">${brillos}</g>

  <!-- Los asientos cuando salen del carro (van encima de todo) -->
  <g transform="${pos(TRAS.dentro)}"><g class="fuera-tras">${asiento("tras", "mugre-tras", azar(31))}</g></g>
  <g transform="${pos(DEL.dentro)}"><g class="fuera-del">${asiento("del", "mugre-del", azar(47))}</g></g>
</g>

<!-- Aspiradora: manguera corrugada que cuelga del riel, con boquilla de tapicería -->
<g class="asp-x"><g class="asp-y">
  <path d="M0 -36 V-700" stroke="#262b31" stroke-width="9"/>
  <path d="M0 -36 V-700" stroke="#3b434c" stroke-width="9" stroke-dasharray="1.4 2.4"/>
  <path d="M-2.6 -36 V-700" stroke="#59626c" stroke-width="1.2"/>
  <rect x="-5.5" y="-40" width="11" height="7" rx="2" fill="#1f2328"/>
  <rect x="-3" y="-34" width="6" height="26" fill="url(#tubo)"/>
  <path d="M-4.5 -9 L4.5 -9 L13 -3.5 L-13 -3.5 Z" fill="#30363d"/>
  <rect x="-15" y="-4" width="30" height="3.4" rx="1.2" fill="#22272c"/>
  <path d="M-13 -9 L13 -9" stroke="#4b535c" stroke-width="1"/>
  <g stroke="#b9a27a" stroke-width=".8">${Array.from({ length: 13 }, (_, i) => `<line x1="${r1(-13.5 + i * 2.25)}" y1="-.6" x2="${r1(-13.5 + i * 2.25)}" y2="1.6"/>`).join("")}</g>
  <g class="succion" fill="#d9c79c">${particulas}<path class="polvito" d="M-10 6 q10 -6 20 0" fill="none" stroke="#c8b48a" stroke-width="1.2" opacity=".6"/></g>
</g></g>
</g>

<!-- Riel del techo -->
<g>${[120, 300, 480].map((x) => `<rect x="${x - 3}" y="60" width="6" height="6" fill="#6f7c88"/>`).join("")}</g>
<rect x="60" y="64" width="580" height="4" fill="#9fadb9"/>
<rect x="60" y="67" width="580" height="3" fill="#6f7c88"/>
<rect x="60" y="70" width="580" height="4" fill="url(#riel)"/>
<g transform="translate(220 36.4) scale(.8)"><g class="asp-x">
  <circle cx="-7" cy="41" r="4" fill="#2f3540"/><circle cx="7" cy="41" r="4" fill="#2f3540"/>
  <circle cx="-7" cy="41" r="1.4" fill="#9aa4ae"/><circle cx="7" cy="41" r="1.4" fill="#9aa4ae"/>
  <rect x="-13" y="43" width="26" height="9" rx="2.5" fill="#4a5560"/>
  <rect x="-6" y="50" width="12" height="6" rx="1.5" fill="#39424c"/>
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
  return `<div class="pasos" aria-hidden="true">${PASOS.map(([nombre], i) => `<span class="paso" style="--n:paso${i + 1}">${nombre}</span>`).join("")}</div>`;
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
  const yAsiento = 261;
  const yPiso = 237;
  const arriba = 80;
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
@keyframes abrir{0%,${pct(T.abre[0])}{transform:scaleX(1)}${pct(T.abre[1])},${pct(T.cierra[0])}{transform:scaleX(.07)}${pct(T.cierra[1])},100%{transform:scaleX(1)}}
.escena .lado-interior{opacity:0;animation:ladoInterior ${ciclo} infinite}
@keyframes ladoInterior{0%,${pct(T.abre[0] + 0.8)}{opacity:0}${pct(T.abre[1] - 0.6)},${pct(T.cierra[0] + 0.6)}{opacity:1}${pct(T.cierra[1] - 0.8)},100%{opacity:0}}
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
.escena .part{animation:chupar .55s linear infinite}
@keyframes chupar{0%{transform:translate(var(--px),var(--py));opacity:0}30%{opacity:1}100%{transform:translate(0,-2px);opacity:0}}
.escena .polvito{animation:temblar .3s ease-in-out infinite alternate}
@keyframes temblar{to{transform:translateY(-1.5px)}}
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
.escena .gotas{opacity:0;animation:gotas ${ciclo} infinite}
@keyframes gotas{0%,${pct(T.enjuague[0] + 3)}{opacity:0}${pct(T.enjuague[1])},${pct(T.brillo[0] + 3)}{opacity:.75}${pct(T.brillo[1] - 1)},100%{opacity:0}}
.escena .agua{animation:enjuagar ${ciclo} infinite linear}
@keyframes enjuagar{
  0%,${pct(T.enjuague[0] - 1)}{transform:translateX(${ENJ_X[0]}px);opacity:0}
  ${pct(T.enjuague[0])}{transform:translateX(${ENJ_X[0]}px);opacity:1}
  ${pct(T.enjuague[1])}{transform:translateX(${ENJ_X[1]}px);opacity:1}
  ${pct(T.enjuague[1] + 1)},100%{transform:translateX(${ENJ_X[1]}px);opacity:0}
}
.escena .chorro{stroke-dasharray:7 9;animation:caer .45s linear infinite}
@keyframes caer{to{stroke-dashoffset:-16}}
.escena .rocio{animation:rocio .5s linear infinite}
@keyframes rocio{from{transform:translateY(-12px);opacity:0}40%{opacity:1}to{transform:translateY(14px);opacity:0}}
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
  .escena .sucio,.escena .agua,.escena .reflejo,.escena .mugre-dentro,.escena .mugre-piso,.escena .lodo-tras,.escena .lodo-del,.escena .succion,.escena .gotas{display:none}
  .escena .brillo{opacity:1;transform:none}
  .paso{animation:none!important}
}`;
}
