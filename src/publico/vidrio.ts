/**
 * Vidrio ("Liquid Glass") de la página pública: lo que flota (menú, botones, letrero, textos sobre fotos,
 * controles del video y datos de Visítanos) deja ver lo de atrás desenfocado, con brillo en el filo.
 *
 * Solo usa `backdrop-filter`, que funciona igual en Chrome, Safari y Firefox: la refracción de verdad
 * (filtros SVG) no sirve en iPhone. Reglas para no estropearlo:
 * - El vidrio va sobre algo con color o foto; sobre blanco liso no se nota.
 * - Un vidrio dentro de otro no lleva su propio desenfoque (cuesta batería y no se ve).
 * - El texto manda: si el fondo puede ser oscuro o moverse, el vidrio es más opaco.
 */

/** Pompas de jabón de la portada: izquierda %, arriba %, tamaño en rem. Las de `false` no salen en el teléfono (taparían el texto). */
const POMPAS: [number, number, number, boolean][] = [
  [1, 30, 5, false], [39, 66, 8.5, false], [46, 22, 3.2, false], [36, 10, 4.2, false], [92, 16, 5.5, true],
  [54, 9, 10, false], [2, 72, 4, true], [90, 52, 2.6, true], [33, 84, 2.2, false], [80, 8, 2.4, true],
];

export const pompas = () =>
  POMPAS.map(([x, y, t, tel]) => `<i class="pompa${tel ? "" : " solo-pc"}" aria-hidden="true" style="left:${x}%;top:${y}%;width:${t}rem;height:${t}rem"></i>`).join("");

const desenfoque = (px: number) => `-webkit-backdrop-filter:blur(${px}px) saturate(135%) brightness(1.05);backdrop-filter:blur(${px}px) saturate(135%) brightness(1.05)`;

export const ESTILOS_VIDRIO = `
:root{
  --vidrio:linear-gradient(155deg,rgba(255,255,255,.58),rgba(255,255,255,.2) 48%,rgba(255,255,255,.38));
  --vidrio-foto:linear-gradient(155deg,rgba(255,255,255,.82),rgba(255,255,255,.66));
  --filo:rgba(255,255,255,.65);
  --brillo:inset 0 1.5px 1px rgba(255,255,255,.95),inset 1.5px 0 1px rgba(255,255,255,.45),inset 0 -1.5px 2px rgba(255,255,255,.4),0 12px 30px -12px rgba(20,48,70,.4)
}
@media (prefers-color-scheme:dark){:root{--vidrio-foto:linear-gradient(155deg,rgba(24,38,48,.8),rgba(14,23,29,.7))}}
.barra,.letrero,.portada .linea,.servicio div,.vehiculos,.pasos,.ficha,.fija{${desenfoque(13)};background:var(--vidrio);border:1px solid var(--filo);box-shadow:var(--brillo)}

/* Portada */
.portada{background:radial-gradient(60rem 34rem at 78% 30%,#d9ecf7,transparent 70%),linear-gradient(168deg,#4f8fba,#86b9d8 42%,#b9d8ea)}
.pompa{position:absolute;z-index:-1;border-radius:50%;border:1px solid rgba(255,255,255,.75);background:radial-gradient(circle at 30% 24%,rgba(255,255,255,.95) 0 5%,rgba(255,255,255,.28) 13%,transparent 34%),radial-gradient(circle at 70% 80%,rgba(255,255,255,.55),transparent 32%),radial-gradient(circle,transparent 56%,rgba(255,255,255,.5));box-shadow:0 12px 30px -12px rgba(20,48,70,.3)}
.barra{position:relative;z-index:4;width:calc(100% - 2.5rem);max-width:73.5rem;margin:1.1rem auto 0;padding:.55rem .6rem .55rem 1.6rem;border-radius:99rem}
.menu{gap:.3rem}
.menu a{padding:.6rem 1.2rem;border-radius:99rem;transition:background-color .2s}
@media (hover:hover){.menu a:hover{text-decoration:none;background:rgba(255,255,255,.55)}}
.boton{border-width:1px;border-radius:99rem;padding:0 1.7rem}
.portada .linea{border-color:var(--filo)}
.portada .lleno,.fija .lleno{color:#fff;background:linear-gradient(160deg,rgba(45,49,56,.88),rgba(18,20,24,.94));border-color:rgba(255,255,255,.35);box-shadow:inset 0 1.5px 1px rgba(255,255,255,.5),inset 0 -8px 14px -8px rgba(140,190,222,.55),0 12px 26px -10px rgba(15,25,35,.6)}
@media (hover:hover){.portada .linea:hover{background:rgba(255,255,255,.75);color:var(--tinta)}.portada .lleno:hover{background:#33363c}}
.portada .letrero{padding:.8rem 1.6rem .9rem;border-radius:1.6rem;color:var(--tinta);background:var(--vidrio)}
.letrero strong::before{content:"";display:inline-block;width:.6em;height:.6em;margin-right:.4em;border-radius:50%;background:#0c8a56;box-shadow:0 0 0 .18em rgba(12,138,86,.22)}
.letrero[data-abierto="0"] strong::before{background:#b3302b;box-shadow:0 0 0 .18em rgba(179,48,43,.2)}

/* Lo que hacemos: la foto llena la tarjeta y el texto va encima */
.servicio,.servicio:nth-child(n){position:relative;height:23rem;border:0;border-radius:1.9rem;background:#25313c}
.servicio img,.servicio:nth-child(n) img{position:absolute;inset:0;height:100%}
.servicio div{position:relative;margin:auto .8rem .8rem;padding:.9rem 1.2rem 1rem;border-radius:1.35rem;background:var(--vidrio-foto)}
.servicio p{color:var(--texto);font-weight:600}
@media (prefers-color-scheme:dark){.servicio div,.vehiculos,.pasos{--filo:rgba(255,255,255,.22);--brillo:inset 0 1.5px 1px rgba(255,255,255,.35),0 12px 30px -12px rgba(0,0,0,.6)}}

/* Así es un detallado: los controles van sobre el video */
.taller{display:grid;grid-template-columns:minmax(0,1fr)}
.taller video,.taller canvas,.vehiculos,.pasos{grid-area:1/1}
.taller video{border-radius:1.9rem}
.vehiculos,.pasos{z-index:1;flex-wrap:nowrap;gap:.1rem;margin:1rem;padding:.35rem;border-radius:99rem;background:var(--vidrio-foto)}
.vehiculos{align-self:start;justify-self:end;width:min(25rem,100% - 2rem)}
.pasos{align-self:end;overflow-x:auto;scrollbar-width:none}
.pasos::-webkit-scrollbar{display:none}
.vehiculo,.paso{border-radius:99rem;color:var(--titulo)}
.paso{flex:1 0 auto;padding:0 .7rem}
/* Con los controles del navegador a la vista, los pasos bajan para no taparlos */
.taller:has(video[controls]) .pasos{grid-area:2/1;margin:.8rem 0 0}

/* Visítanos: los datos en vidrio, montados sobre el globo */
.visita{--titulo:#fff;--texto:#fff;--suave:#dcebf4;--azul:#fff;overflow:hidden;color:#fff;background:radial-gradient(44rem 34rem at 74% 30rem,#4a82a9,transparent),linear-gradient(160deg,#2d4b65,#1b2938)}
.visita .rejilla:not(.solo){gap:0;grid-template-columns:minmax(0,31rem) minmax(0,1fr)}
.ficha{position:relative;z-index:2;padding:2.2rem;border-radius:2.2rem;--filo:rgba(255,255,255,.35);background:linear-gradient(155deg,rgba(70,104,132,.6),rgba(27,48,66,.62) 50%,rgba(50,82,108,.6));box-shadow:inset 0 1.5px 1px rgba(255,255,255,.65),inset 0 -1px 1px rgba(255,255,255,.3),0 24px 60px -18px rgba(0,0,0,.6)}
.visita .globo{max-width:none;width:calc(100% + 9rem);margin-left:-9rem}
.visita .lleno{background:rgba(255,255,255,.94);border-color:#fff;color:#17181b}
.visita .linea,.bajo-mapa button{background:rgba(14,26,36,.4);border:1px solid rgba(255,255,255,.45);box-shadow:inset 0 1.5px 1px rgba(255,255,255,.45);color:#fff}
.bajo-mapa button{border-radius:99rem}
@media (hover:hover){.visita .lleno:hover{background:#dcebf4;color:#17181b}.visita .linea:hover,.visita .bajo-mapa button:hover{background:rgba(255,255,255,.94);color:#17181b}}
.mapa-vivo{border:1px solid rgba(255,255,255,.5);border-radius:1.9rem}

@media (max-width:60rem){
  .pompa.solo-pc{display:none}
  .mensaje{padding-top:1.5rem}
  .visita .rejilla:not(.solo){grid-template-columns:minmax(0,1fr)}
  .visita .globo{width:min(100%,34rem);margin:-6rem auto 0}
}
@media (max-width:48rem){
  .barra{width:calc(100% - 1.5rem);margin-top:.7rem;padding:.15rem 1.1rem}
  .barra .nombre{font-size:1.12rem}
  .servicio,.servicio:nth-child(n){height:19rem}
  /* Sobre el video, sin desenfoque: recalcularlo en cada cuadro traba los teléfonos sencillos */
  .vehiculos{width:auto;justify-self:stretch;margin:.6rem;-webkit-backdrop-filter:none;backdrop-filter:none;background:rgba(255,255,255,.86)}
  .pasos,.taller:has(video[controls]) .pasos{grid-area:2/1;margin:.8rem 0 0}
  .ficha{padding:1.6rem 1.25rem}
  .ficha .boton{padding:0 .75rem;font-size:1.08rem}
  .horario{font-size:1rem}
  .horario div{gap:0 .5rem}
  .fija{left:.7rem;right:.7rem;bottom:max(.8rem,env(safe-area-inset-bottom));padding:.45rem;border-radius:99rem;background:linear-gradient(155deg,rgba(255,255,255,.55),rgba(255,255,255,.28))}
  .fija .linea{background:rgba(255,255,255,.84);border-color:#fff}
  body:has(.fija){padding-bottom:5.8rem}
}
@media (max-width:48rem) and (prefers-color-scheme:dark){.vehiculos{background:rgba(20,32,41,.88)}}

/* Sin desenfoque en el navegador, o si la persona pidió menos transparencia: fondos casi sólidos */
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){:root{--vidrio:rgba(255,255,255,.86)}.ficha{background:#2d4b65}.fija{background:rgba(255,255,255,.95)}}
@media (prefers-reduced-transparency:reduce){:root{--vidrio:#f3f8fb;--vidrio-foto:var(--blanco)}.ficha{background:#2d4b65}.fija,.fija .linea{background:#fff}.portada .lleno,.fija .lleno{background:#17181b}}
`;
