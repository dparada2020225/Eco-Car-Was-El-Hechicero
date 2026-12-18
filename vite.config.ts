import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// En desarrollo, Vite sirve la interfaz y manda /api al Worker (wrangler dev en el puerto 8787).
// `npm run build:demo` (modo "demo") arma una versión SIN servidor para GitHub Pages:
// la API corre dentro del navegador con SQLite (ver src/demo). La app real no usa nada de esto.
const RUTA_GITHUB_PAGES = "/Eco-Car-Was-El-Hechicero/";

export default defineConfig(({ mode }) => ({
  base: mode === "demo" ? RUTA_GITHUB_PAGES : "/",
  plugins: [react(), tailwindcss()],
  // Constante fija al compilar: en la app real es false y todo el código de la demo se elimina
  define: { __DEMO__: JSON.stringify(mode === "demo") },
  resolve: {
    alias: mode === "demo" ? [{ find: /^hono\/cookie$/, replacement: fileURLToPath(new URL("./src/demo/cookie-demo.ts", import.meta.url)) }] : [],
  },
  build: {
    outDir: mode === "demo" ? "dist/demo" : "dist/client",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      "/api": { target: "http://localhost:8787", changeOrigin: false },
    },
  },
}));
