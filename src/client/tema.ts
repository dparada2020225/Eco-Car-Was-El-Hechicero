// Modo claro / oscuro de la app interna.
// "auto" sigue al teléfono o tablet; la elección se guarda en este aparato.
// index.html aplica la clase antes de pintar (para que no parpadee); esto la mantiene al día.
import { useEffect, useState } from "react";

export type Tema = "auto" | "claro" | "oscuro";
const CLAVE = "hechicero_tema";
const consulta = matchMedia("(prefers-color-scheme: dark)");

export function temaGuardado(): Tema {
  try {
    const t = localStorage.getItem(CLAVE);
    return t === "claro" || t === "oscuro" ? t : "auto";
  } catch {
    return "auto";
  }
}

function aplicar(t: Tema) {
  const oscuro = t === "oscuro" || (t === "auto" && consulta.matches);
  document.documentElement.classList.toggle("oscuro", oscuro);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", oscuro ? "#17181b" : "#25272b");
}

export function useTema() {
  const [tema, setTema] = useState<Tema>(temaGuardado);
  useEffect(() => {
    aplicar(tema);
    if (tema !== "auto") return;
    const cambio = () => aplicar("auto");
    consulta.addEventListener("change", cambio);
    return () => consulta.removeEventListener("change", cambio);
  }, [tema]);
  function elegir(t: Tema) {
    try {
      if (t === "auto") localStorage.removeItem(CLAVE);
      else localStorage.setItem(CLAVE, t);
    } catch {
      /* sin almacenamiento: dura mientras esté abierta */
    }
    setTema(t);
  }
  return [tema, elegir] as const;
}
