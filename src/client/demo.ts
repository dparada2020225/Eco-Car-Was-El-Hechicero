// Datos de la DEMO de GitHub Pages (solo existen cuando la app se compila con `npm run build:demo`).
export interface InfoDemo {
  correo: string;
  contrasena: string;
  pinDueno: string;
  colaboradores: { nombre: string; pin: string }[];
  reiniciar: () => void;
}

export const ES_DEMO = __DEMO__;
let info: InfoDemo | null = null;

export function ponerInfoDemo(i: InfoDemo) {
  info = i;
}
export function infoDemo() {
  return info;
}

/** Ruta de un archivo de public/ respetando la base (en GitHub Pages la app vive en una subcarpeta). */
export const publico = (archivo: string) => `${import.meta.env.BASE_URL}${archivo}`;
