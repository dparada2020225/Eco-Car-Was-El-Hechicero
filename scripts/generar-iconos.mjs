// Genera los íconos PNG de la PWA a partir de public/logo.svg.
// Uso: npm run iconos   (vuelve a correrlo cada vez que cambies el logo)
import sharp from "sharp";
import { mkdirSync, readFileSync } from "node:fs";

const logo = readFileSync("public/logo.svg");
const FONDO = "#ffffff"; // fondo de los íconos (cámbialo si el logo oficial lo pide)
mkdirSync("public/iconos", { recursive: true });

async function icono(tamano, archivo, margen) {
  const interior = Math.round(tamano * (1 - margen * 2));
  const imagen = await sharp(logo, { density: 384 }).resize(interior, interior).png().toBuffer();
  await sharp({ create: { width: tamano, height: tamano, channels: 4, background: FONDO } })
    .composite([{ input: imagen, gravity: "center" }])
    .png()
    .toFile(`public/iconos/${archivo}`);
  console.log(`✓ public/iconos/${archivo}`);
}

await icono(192, "icono-192.png", 0.06);
await icono(512, "icono-512.png", 0.06);
// "maskable": Android recorta en círculo, así que el logo va más al centro
await icono(512, "icono-maskable-512.png", 0.16);
await icono(180, "apple-touch-icon.png", 0.08);
await icono(32, "favicon-32.png", 0.02);
