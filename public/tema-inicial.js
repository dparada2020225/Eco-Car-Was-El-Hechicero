// Modo oscuro antes de pintar (la lógica completa está en src/client/tema.ts).
// Va en su propio archivo porque la CSP no deja correr scripts escritos dentro del HTML.
try {
  var t = localStorage.getItem("hechicero_tema");
  if (t === "oscuro" || (t !== "claro" && matchMedia("(prefers-color-scheme: dark)").matches)) document.documentElement.classList.add("oscuro");
} catch (e) {}
