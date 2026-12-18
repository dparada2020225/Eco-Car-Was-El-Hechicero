import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: "dist/client", emptyOutDir: true },
  server: {
    port: 5173,
    host: true,
    // En desarrollo, la API la atiende `wrangler dev` en el puerto 8787
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
        // El Worker rechaza peticiones de otro origen; en desarrollo el proxy se presenta como el Worker
        configure: (proxy) => {
          proxy.on("proxyReq", (req) => {
            if (req.getHeader("origin")) req.setHeader("origin", "http://localhost:8787");
          });
        },
      },
    },
  },
});
