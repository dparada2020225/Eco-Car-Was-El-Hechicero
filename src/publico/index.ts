/**
 * Worker de la página pública. Va aparte de la app a propósito:
 * aquí no hay rutas de la API, ni sesión, ni enlaces a la app interna.
 * Solo lee (nunca escribe) la misma base D1.
 */
import { ajustesCompletos } from "../shared/ajustes";
import { paginaNoEncontrada, paginaProximamente, paginaPublica, type ServicioPublico } from "./pagina";

export interface EnvPublico {
  DB: D1Database;
  ASSETS: Fetcher;
}

// La página se arma en cada visita (son pocas lecturas a la base), para que prender o apagar
// el módulo o cambiar un ajuste se vea al instante. robots.txt y sitemap sí se guardan un rato.
const CACHE_SEGUNDOS = 300;
const SIN_CACHE = "no-cache";

async function moduloPrendido(db: D1Database, clave: string) {
  const fila = await db.prepare("select activo from modulos where clave = ?").bind(clave).first<{ activo: number }>();
  return fila?.activo === 1;
}

export async function armarRespuesta(url: URL, env: EnvPublico): Promise<Response> {
  const origen = url.origin;
  const encabezados = { "content-type": "text/html; charset=utf-8", "cache-control": SIN_CACHE };
  const [prendida, conCitas, filasAjustes] = await Promise.all([
    moduloPrendido(env.DB, "pagina_publica"),
    moduloPrendido(env.DB, "citas"),
    env.DB.prepare("select clave, valor from ajustes").all<{ clave: string; valor: string }>(),
  ]);
  const ajustes = ajustesCompletos(filasAjustes.results);

  if (url.pathname === "/robots.txt") {
    const texto = prendida ? `User-agent: *\nAllow: /\n\nSitemap: ${origen}/sitemap.xml\n` : "User-agent: *\nDisallow: /\n";
    return new Response(texto, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": `public, max-age=${CACHE_SEGUNDOS}` } });
  }
  if (url.pathname === "/sitemap.xml") {
    if (!prendida) return new Response("No encontrado", { status: 404 });
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origen}/</loc></url></urlset>\n`,
      { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": `public, max-age=${CACHE_SEGUNDOS}` } },
    );
  }
  // Cualquier otra dirección: 404 (no 301, que el navegador guarda para siempre)
  if (url.pathname !== "/")
    return new Response(paginaNoEncontrada(ajustes.negocio_nombre), {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": SIN_CACHE, "x-robots-tag": "noindex" },
    });

  if (!prendida) {
    return new Response(paginaProximamente(origen, ajustes.negocio_nombre), {
      headers: { ...encabezados, "x-robots-tag": "noindex, nofollow" },
    });
  }

  let servicios: ServicioPublico[] = [];
  const conPrecios = ajustes.mostrar_precios === "1";
  const filas = await env.DB.prepare(
    `select s.nombre as nombre, s.tipo as tipo, min(p.precio_centavos) as desde
     from servicios s
     left join precios p on p.servicio_id = s.id
       and p.tipo_vehiculo_id in (select id from tipos_vehiculo where activo = 1)
     where s.activo = 1
     group by s.id order by s.tipo = 'extra', s.orden, s.id`,
  ).all<{ nombre: string; tipo: "principal" | "extra"; desde: number | null }>();
  servicios = filas.results.map((f) => ({ nombre: f.nombre, tipo: f.tipo, desdeCentavos: conPrecios ? f.desde : null }));

  return new Response(paginaPublica({ origen, ajustes, servicios, conCitas }), { headers: encabezados });
}

/** Entrega un archivo completo o solo el pedazo que pide el navegador (encabezado Range), como necesitan los videos. */
export async function porPartes(req: Request, archivo: Response): Promise<Response> {
  if (!archivo.ok) return archivo;
  const encabezados = new Headers({ "content-type": archivo.headers.get("content-type") ?? "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=86400" });
  const etag = archivo.headers.get("etag");
  if (etag) encabezados.set("etag", etag);
  const datos = await archivo.arrayBuffer();
  const total = datos.byteLength;
  const cuerpo = (b: ArrayBuffer) => (req.method === "HEAD" ? null : b);
  const m = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) {
    encabezados.set("content-length", String(total));
    return new Response(cuerpo(datos), { headers: encabezados });
  }
  // "bytes=-500" son los últimos 500
  const desde = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
  const hasta = m[1] && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
  if (desde > hasta) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
  encabezados.set("content-range", `bytes ${desde}-${hasta}/${total}`);
  encabezados.set("content-length", String(hasta - desde + 1));
  return new Response(cuerpo(datos.slice(desde, hasta + 1)), { status: 206, headers: encabezados });
}

export default {
  async fetch(req: Request, env: EnvPublico): Promise<Response> {
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Método no permitido", { status: 405 });
    if (/^\/detallado\/\w+\.mp4$/.test(new URL(req.url).pathname)) return porPartes(req, await env.ASSETS.fetch(new Request(req.url)));
    // Archivos (logo, íconos, letra) los sirve Cloudflare antes de llegar aquí.
    return armarRespuesta(new URL(req.url), env);
  },
} satisfies ExportedHandler<EnvPublico>;
