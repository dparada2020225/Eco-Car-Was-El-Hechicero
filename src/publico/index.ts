/**
 * Worker de la página pública. Va aparte de la app a propósito:
 * aquí no hay rutas de la API, ni sesión, ni enlaces a la app interna.
 * Solo lee (nunca escribe) la misma base D1.
 */
import { ajustesCompletos } from "../shared/ajustes";
import { paginaProximamente, paginaPublica, type ServicioPublico } from "./pagina";

export interface EnvPublico {
  DB: D1Database;
  ASSETS: Fetcher;
}

const CACHE_SEGUNDOS = 300;

async function moduloPrendido(db: D1Database, clave: string) {
  const fila = await db.prepare("select activo from modulos where clave = ?").bind(clave).first<{ activo: number }>();
  return fila?.activo === 1;
}

export async function armarRespuesta(url: URL, env: EnvPublico): Promise<Response> {
  const origen = url.origin;
  const encabezados = { "content-type": "text/html; charset=utf-8", "cache-control": `public, max-age=${CACHE_SEGUNDOS}` };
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
  if (url.pathname !== "/") return Response.redirect(`${origen}/`, 301);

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

export default {
  async fetch(req: Request, env: EnvPublico, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Método no permitido", { status: 405 });
    // Archivos (logo, íconos, letra) los sirve Cloudflare antes de llegar aquí.
    // Caché de 5 minutos para no leer la base en cada visita.
    const cache = caches.default;
    const llave = new Request(`${url.origin}${url.pathname}`, { method: "GET" });
    const guardada = await cache.match(llave);
    if (guardada) return guardada;
    const r = await armarRespuesta(url, env);
    if (r.status === 200) ctx.waitUntil(cache.put(llave, r.clone()));
    return r;
  },
} satisfies ExportedHandler<EnvPublico>;
