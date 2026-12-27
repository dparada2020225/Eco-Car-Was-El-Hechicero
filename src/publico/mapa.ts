/**
 * El mapa interactivo de Visítanos: se mueve, se acerca y dice qué tan lejos está la persona.
 * Leaflet (BSD-2, publico-estatico/mapa) con las imágenes de OpenStreetMap: no usa WebGL, así que sale en todos los aparatos.
 * Se carga hasta que la persona llega a esa parte. Si algo falla, queda el mapa de Google.
 */
export const LOCAL = { lat: 14.526271, lon: -90.760359 };

export const ESTILOS_MAPA = `
.mapa-vivo{position:relative;height:30rem;border-radius:1.25rem;overflow:hidden;background:#dbe8f0;border:3px solid var(--titulo);isolation:isolate}
.mapa-vivo iframe{width:100%;height:100%;border:0;display:block}
.mapa-vivo .leaflet-container{position:absolute;inset:0;background:#dbe8f0;font:inherit}
.mapa-vivo .leaflet-control-attribution{font-size:.75rem;background:rgba(255,255,255,.85);color:#33363c}
.mapa-vivo .leaflet-bar{border:0;box-shadow:none;display:grid;gap:.4rem}
.mapa-vivo .leaflet-bar a{width:3rem;height:3rem;line-height:3rem;font:400 1.7rem/3rem Lilita,Nunito,sans-serif;border-radius:.8rem!important;border:0;background:#17181b;color:#fff}
.mapa-vivo .leaflet-bar a:hover{background:#33363c;color:#fff}
.mapa-vivo .leaflet-bar a.leaflet-disabled{background:#6e737d;color:#fff}
.pin-local{background:none;border:0}
.pin-local .onda{position:absolute;left:50%;bottom:-.7rem;width:5rem;height:1.8rem;margin-left:-2.5rem;border:3px solid #3d7095;border-radius:50%;animation:onda-pin 2.4s ease-out infinite}
@keyframes onda-pin{from{transform:scale(.3);opacity:.9}to{transform:scale(1.7);opacity:0}}
.pin-local .gota{position:absolute;left:0;bottom:0;width:5.5rem;height:6.6rem;transform-origin:50% 100%;animation:caer .7s var(--salida) both}
@keyframes caer{0%{transform:translateY(-9rem);opacity:0}60%{transform:translateY(0) scale(1.06,.9);opacity:1}100%{transform:none}}
.pin-local:hover .gota{animation:none;transform:scale(1.08)}
.pin-local .disco{position:absolute;left:0;top:0;width:5.5rem;height:5.5rem;border-radius:50%;background:#fff;border:5px solid #17181b;overflow:hidden}
.pin-local .disco img{position:absolute;left:9%;top:12%;width:82%;height:auto}
.pin-local .gota::after{content:"";position:absolute;left:50%;bottom:0;margin-left:-.8rem;border:.8rem solid transparent;border-top:1.3rem solid #17181b;border-bottom:0}
.mapa-vivo .leaflet-popup-content-wrapper{border-radius:1rem;background:#fff;color:#17181b;border:3px solid #17181b;box-shadow:none}
.mapa-vivo .leaflet-popup-tip{background:#17181b;box-shadow:none}
.mapa-vivo .leaflet-popup-content{margin:1rem 1.2rem;font-size:1rem;line-height:1.4}
.mapa-vivo .leaflet-popup-content b{display:block;font:400 1.35rem/1.1 Lilita,Nunito,sans-serif;margin-bottom:.3rem}
.mapa-vivo .leaflet-popup-content a{color:#33597a;font-weight:800}
.mapa-vivo a.leaflet-popup-close-button{color:#17181b;width:2rem;height:2rem;font-size:1.4rem;line-height:2rem}
.punto-yo{width:1.3rem;height:1.3rem;border-radius:50%;background:#2775b0;border:4px solid #fff;box-shadow:0 0 0 3px #17181b}
.bajo-mapa{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem 1.2rem;margin-top:1rem}
.bajo-mapa button{font:inherit;font-weight:800;min-height:3.25rem;padding:0 1.3rem;border-radius:.9rem;border:2.5px solid var(--titulo);background:none;color:var(--titulo);cursor:pointer}
@media (hover:hover){.bajo-mapa button:hover{background:var(--titulo);color:var(--fondo)}}
.bajo-mapa p{margin:0;font-weight:700}
.toca-mapa{position:absolute;inset:0;z-index:1000;display:none;align-items:flex-end;justify-content:center;padding-bottom:2.4rem;pointer-events:none}
.toca-mapa span{font-size:.95rem;background:#17181b;color:#fff;font-weight:800;padding:.6rem 1.1rem;border-radius:.8rem}
@media (pointer:coarse){.mapa-vivo:not(.despierto) .toca-mapa{display:flex}}
@media (max-width:40rem){.mapa-vivo{height:27rem}.mapa-vivo .leaflet-bottom .leaflet-bar{margin-bottom:.7rem}.mapa-vivo:not(.despierto) .toca-mapa{padding:0 4.6rem 2.6rem .8rem}.toca-mapa span{text-align:center}.bajo-mapa{gap:.6rem}.bajo-mapa button{flex:1 1 auto;padding:0 .7rem}.bajo-mapa p{flex-basis:100%}}
@media (prefers-color-scheme:dark){.mapa-vivo,.mapa-vivo .leaflet-container{background:#1b2f3c}.mapa-vivo .leaflet-bar a,.mapa-vivo .leaflet-bar a:hover{background:#fff;color:#17181b}.pin-local .disco{border-color:#fff}.pin-local .gota::after{border-top-color:#fff}.pin-local .onda{border-color:#8fbad6}}
@media (prefers-reduced-motion:reduce){.pin-local .gota,.pin-local .onda{animation:none}}
`;

export function mapaVivo(google: string, titulo: string) {
  const iframe = `<iframe src="${google}" title="${titulo}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;
  return `<div class="ancho con-mapa"><div class="mapa-vivo" data-google="${google}"><noscript>${iframe}</noscript></div>
<div class="bajo-mapa" hidden><button type="button" class="lejos">¿Qué tan lejos estoy?</button><button type="button" class="volver">Volver al local</button><p role="status"></p></div></div>`;
}

/** `ficha`: lo que dice el globito del local (ya escapado). */
export function guionMapa(ficha: { nombre: string; direccion: string; url: string | null }) {
  const texto = JSON.stringify(`<b>${ficha.nombre}</b>${ficha.direccion}${ficha.url ? `<br><a href="${ficha.url}" target="_blank" rel="noopener">Abrir en Google Maps</a>` : ""}`).replace(/</g, "\\u003c");
  return `
(() => {
  const caja = document.querySelector(".mapa-vivo");
  if (!caja) return;
  const abajo = document.querySelector(".bajo-mapa"), aviso = abajo.querySelector("p");
  const LOCAL = [${LOCAL.lat}, ${LOCAL.lon}], CERCA = 17;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const google = () => {
    abajo.hidden = true; caja.textContent = "";
    const f = document.createElement("iframe"); f.src = caja.dataset.google; f.title = "Mapa"; caja.append(f);
  };
  const cargar = () => {
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "/mapa/leaflet.css"; document.head.prepend(css);
    const js = document.createElement("script"); js.src = "/mapa/leaflet.js"; js.onerror = google;
    js.onload = () => { try { armar(window.L); } catch (e) { google(); } };
    document.head.append(js);
  };
  function armar(L) {
    const tactil = matchMedia("(pointer: coarse)").matches;
    const lienzo = document.createElement("div"); caja.append(lienzo);
    const mapa = L.map(lienzo, { center: LOCAL, zoom: 14, minZoom: 6, maxZoom: 19, scrollWheelZoom: false, wheelPxPerZoomLevel: 90, touchZoom: true, bounceAtZoomLimits: false, dragging: !tactil, zoomControl: false, zoomAnimation: !quieto });
    mapa.attributionControl.setPrefix(false);
    const angosto = lienzo.clientWidth < 520;
    // En el teléfono los botones van abajo: arriba taparían el globito con la dirección
    L.control.zoom({ position: angosto ? "bottomright" : "topright", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(mapa);
    // El local queda un poco abajo del centro, para que el globito con la dirección quepa completo
    const centro = (z) => { const alto = mapa.getSize().y; return mapa.unproject(mapa.project(LOCAL, z).subtract([0, Math.min(alto / 2 - 40, Math.max(0, 290 - alto / 2))]), z); };
    if (quieto) mapa.setView(centro(CERCA), CERCA, { animate: false });
    let buenas = 0, malas = 0, vivo = true;
    // Cada cuadro de OpenStreetMap se repinta con los colores de la marca: de lo oscuro (letras) a lo claro (tierra y calles)
    const oscuro = matchMedia("(prefers-color-scheme: dark)").matches;
    const tonos = oscuro
      ? [[0, 238, 243, 246], [90, 190, 208, 220], [170, 96, 130, 152], [215, 52, 80, 98], [240, 27, 47, 60], [250, 74, 100, 117], [255, 96, 124, 142]]
      : [[0, 23, 24, 27], [90, 45, 75, 101], [170, 96, 152, 190], [215, 150, 192, 217], [240, 207, 227, 239], [250, 244, 249, 252], [255, 255, 255, 255]];
    const tabla = new Uint8ClampedArray(768);
    for (let v = 0, t = 0; v < 256; v++) {
      while (v > tonos[t + 1][0]) t++;
      const a = tonos[t], b = tonos[t + 1], f = (v - a[0]) / (b[0] - a[0]);
      for (let c = 0; c < 3; c++) tabla[v * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f;
    }
    const Calles = L.GridLayer.extend({
      createTile(z, listo) {
        const c = document.createElement("canvas"), img = new Image(); c.width = c.height = 256;
        img.crossOrigin = "anonymous";
        img.onload = () => {
          buenas++;
          const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, 256, 256);
          try {
            const d = x.getImageData(0, 0, 256, 256), p = d.data;
            for (let i = 0; i < p.length; i += 4) { const g = ((p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8) * 3; p[i] = tabla[g]; p[i + 1] = tabla[g + 1]; p[i + 2] = tabla[g + 2]; }
            x.putImageData(d, 0, 0);
          } catch (e) { /* se queda con los colores originales */ }
          listo(null, c);
        };
        img.onerror = () => { listo(new Error("mosaico"), c); if (++malas > 5 && !buenas) { malas = -1e9; vivo = false; mapa.stop(); google(); /* sin remove(): una animación a medias daría error */ } };
        img.src = "https://tile.openstreetmap.org/" + z.z + "/" + z.x + "/" + z.y + ".png";
        return c;
      },
    });
    new Calles({ maxZoom: 19, attribution: '© colaboradores de <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(mapa);
    const pin = L.marker(LOCAL, { alt: "El Hechicero", title: "El Hechicero", icon: L.divIcon({ className: "pin-local", iconSize: [88, 106], iconAnchor: [44, 106], popupAnchor: [0, -104], html: '<i class="onda"></i><div class="gota"><div class="disco"><img src="/hechicero.svg" alt=""></div></div>' }) }).addTo(mapa).bindPopup(${texto}, { maxWidth: Math.min(230, lienzo.clientWidth - 76), autoPanPaddingTopLeft: [12, 12], autoPanPaddingBottomRight: [angosto ? 12 : 72, 12] });
    // La rueda acerca en cuanto la persona mueve el mouse sobre el mapa. Si solo pasó por ahí al bajar por la página, no la atrapa
    lienzo.addEventListener("mousemove", (e) => { if (e.movementX || e.movementY) mapa.scrollWheelZoom.enable(); });
    lienzo.addEventListener("mouseleave", () => mapa.scrollWheelZoom.disable());
    if (tactil) {
      // Pellizcar funciona siempre; con un dedo se baja por la página hasta que tocan el mapa
      const pista = document.createElement("div"); pista.className = "toca-mapa"; pista.innerHTML = "<span>Pellizca para acercar, toca para mover</span>";
      caja.append(pista);
      const despertar = () => { caja.classList.add("despierto"); mapa.dragging.enable(); };
      mapa.on("click", despertar);
      lienzo.addEventListener("touchstart", (e) => { if (e.touches.length > 1) caja.classList.add("despierto"); }, { passive: true });
      new IntersectionObserver(([e]) => { if (!e.isIntersecting) { caja.classList.remove("despierto"); mapa.dragging.disable(); } }).observe(caja);
    }
    // Llega volando desde más arriba
    if (!quieto) setTimeout(() => vivo && mapa.flyTo(centro(CERCA), CERCA, { duration: 2.2 }), 500);
    abajo.hidden = false;
    let yo = null, linea = null;
    const volar = () => (quieto ? mapa.setView(centro(CERCA), CERCA) : mapa.flyTo(centro(CERCA), CERCA, { duration: 1.4 }));
    abajo.querySelector(".volver").addEventListener("click", () => { mapa.closePopup(); mapa.once("moveend", () => pin.openPopup()); volar(); });
    abajo.querySelector(".lejos").addEventListener("click", () => {
      if (!navigator.geolocation) { aviso.textContent = "Tu navegador no puede decir dónde estás."; return; }
      aviso.textContent = "Buscándote…";
      navigator.geolocation.getCurrentPosition((p) => {
        const aqui = [p.coords.latitude, p.coords.longitude], m = mapa.distance(aqui, LOCAL);
        if (yo) { yo.remove(); linea.remove(); }
        linea = L.polyline([aqui, LOCAL], { color: oscuro ? "#fff" : "#17181b", weight: 4, dashArray: "2 11", lineCap: "round" }).addTo(mapa);
        yo = L.marker(aqui, { alt: "Tú", icon: L.divIcon({ className: "", iconSize: [21, 21], html: '<div class="punto-yo"></div>' }) }).addTo(mapa);
        mapa.closePopup(); mapa.stop();
        mapa.fitBounds([aqui, LOCAL], { paddingTopLeft: [50, 125], paddingBottomRight: [70, 45], maxZoom: CERCA, animate: !quieto });
        aviso.textContent = m < 150 ? "¡Ya estás aquí! Pasa adelante." : "Estás a " + (m < 1000 ? Math.round(m / 10) * 10 + " metros" : (m / 1000).toFixed(m < 20000 ? 1 : 0) + " km") + " en línea recta.";
      }, () => { aviso.textContent = "No pude ver tu ubicación. Revisa el permiso del navegador."; }, { timeout: 12000, maximumAge: 60000 });
    });
  }
  const ojo = new IntersectionObserver(([e]) => { if (e.isIntersecting) { ojo.disconnect(); cargar(); } }, { rootMargin: "300px" });
  ojo.observe(caja);
})();`;
}
