// Genera los PNG de la PWA a partir de public/iconos/icono.svg (usa Playwright/Chromium).
//   npm i -D playwright && npx playwright install chromium && npm run iconos
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const carpeta = join(import.meta.dirname, "..", "public", "iconos");
const svg = readFileSync(join(carpeta, "icono.svg"), "utf8");
const tamanos = [
  ["icono-192.png", 192, false],
  ["icono-512.png", 512, false],
  ["icono-maskable-512.png", 512, true],
  ["apple-touch-icon.png", 180, true],
];

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const [nombre, tam, completo] of tamanos) {
  // "maskable": fondo completo y el dibujo dentro de la zona segura (80 %)
  const html = completo
    ? `<body style="margin:0;background:#0b3a5b"><div style="width:${tam}px;height:${tam}px;display:flex;align-items:center;justify-content:center">
         <div style="width:${tam * 0.8}px;height:${tam * 0.8}px">${svg.replace("<svg ", '<svg width="100%" height="100%" ')}</div></div></body>`
    : `<body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${tam}" height="${tam}" `)}</body>`;
  await pagina.setViewportSize({ width: tam, height: tam });
  await pagina.setContent(html);
  await pagina.screenshot({ path: join(carpeta, nombre), omitBackground: !completo, clip: { x: 0, y: 0, width: tam, height: tam } });
  console.log("✔", nombre);
}
await navegador.close();
