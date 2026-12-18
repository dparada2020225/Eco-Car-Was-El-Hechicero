// GitHub Pages no sabe de rutas de React: si abren /historial directo, sirve 404.html.
// Copiamos index.html como 404.html para que la app cargue igual.
import { copyFileSync, writeFileSync } from "node:fs";
copyFileSync("dist/demo/index.html", "dist/demo/404.html");
writeFileSync("dist/demo/.nojekyll", "");
console.log("✓ dist/demo/404.html");
