import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { ErrorApi } from "./api";
import { existe } from "../shared/existe";
import { ES_DEMO, ponerInfoDemo } from "./demo";
import { AvisoDemo } from "./componentes/AvisoDemo";
import "./estilos.css";

const clienteQuery = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: true,
      retry: (intentos, error) => !(error instanceof ErrorApi && error.status >= 400 && error.status < 500) && intentos < 2,
    },
  },
});

async function arrancar() {
  if (__DEMO__) {
    // Demo de GitHub Pages: la API corre dentro del navegador (ver src/demo)
    const modulos = import.meta.glob("../demo/servidor.ts");
    const demo = (await existe(modulos["../demo/servidor.ts"], "la demo")()) as typeof import("../demo/servidor-tipos");
    await demo.instalarDemo();
    ponerInfoDemo({ ...demo.CREDENCIALES_DEMO, reiniciar: demo.reiniciarDemo });
  }
  createRoot(document.getElementById("raiz")!).render(
    <StrictMode>
      <QueryClientProvider client={clienteQuery}>
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "") || "/"}>
          <App />
          {ES_DEMO && <AvisoDemo />}
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
}
arrancar();

if ("serviceWorker" in navigator && import.meta.env.PROD && !ES_DEMO) {
  window.addEventListener("load", () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}
