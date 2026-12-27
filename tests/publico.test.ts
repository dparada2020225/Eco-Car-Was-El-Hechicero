import { describe, expect, it } from "vitest";
import { armarRespuesta, porPartes } from "../src/publico/index";
import { montarApp } from "./ayudas";

const pedir = async (env: { DB: D1Database }, ruta: string) => {
  const r = await armarRespuesta(new URL(`https://hechicero.ejemplo${ruta}`), { DB: env.DB, ASSETS: {} as Fetcher });
  return { status: r.status, texto: await r.text(), r };
};

describe("página pública", () => {
  it("apagada: dice «Muy pronto» y no se indexa", async () => {
    const t = await montarApp();
    const p = await pedir(t.env, "/");
    expect(p.status).toBe(200);
    expect(p.texto).toContain("Muy pronto");
    expect(p.r.headers.get("x-robots-tag")).toContain("noindex");
    expect((await pedir(t.env, "/robots.txt")).texto).toContain("Disallow: /");
    expect((await pedir(t.env, "/sitemap.xml")).status).toBe(404);
  });

  it("prendida: muestra el negocio, nunca enlaza a la app y los precios solo si se piden", async () => {
    const t = await montarApp();
    await t.DB.prepare("UPDATE usuarios SET superadmin = 1 WHERE id = 1").run();
    await t.autorizarTablet();
    await t.entrar(1, "1234");
    expect((await t.pedir("/api/superadmin/modulos/pagina_publica", { method: "PUT", body: { activo: true } })).status).toBe(200);
    const aj = await t.pedir("/api/ajustes", {
      method: "PUT",
      body: { whatsapp: "5555-1234", direccion: "Calle <b>Real</b> 1", mapa_url: "https://maps.app.goo.gl/abc" },
    });
    expect(aj.status).toBe(200);

    let p = await pedir(t.env, "/");
    expect(p.texto).toContain("Eco Car Wash El Hechicero");
    expect(p.texto).toContain('content="index, follow"');
    expect(p.texto).toContain("https://wa.me/50255551234");
    expect(p.texto).toContain("Calle &lt;b&gt;Real&lt;/b&gt; 1");
    expect(p.texto).toContain("Lavado con espuma");
    expect(p.texto).toContain("/fotos/");
    expect(p.texto).not.toContain("Precios</h3>");
    expect(p.texto).not.toMatch(/Desde Q/);
    expect(p.texto).toMatch(/class="letrero" data-abierto="[01]"/);
    // Sin dirección de Ciudad Vieja no salen el globo ni el mapa interactivo, sino el de Google
    expect(p.texto).not.toContain('class="mapa-vivo"');
    // Nada que lleve a la app interna
    for (const prohibido of ["/entrar", "/autorizar", "/api", "car-wash.", "workers.dev", "PIN"]) expect(p.texto).not.toContain(prohibido);
    expect(p.r.headers.get("x-robots-tag")).toBeNull();

    await t.pedir("/api/ajustes", { method: "PUT", body: { mostrar_precios: "1" } });
    p = await pedir(t.env, "/");
    expect(p.texto).toMatch(/Desde Q/);
    expect(p.texto).toContain("Lavado completo");

    expect((await pedir(t.env, "/robots.txt")).texto).toContain("Sitemap: https://hechicero.ejemplo/sitemap.xml");
    expect((await pedir(t.env, "/sitemap.xml")).texto).toContain("<loc>https://hechicero.ejemplo/</loc>");
    expect((await pedir(t.env, "/entrar")).status).toBe(404);
  });

  it("cada vehículo del detallado tiene su video y su crédito", async () => {
    const { videoDetallado } = await import("../src/publico/detallado");
    const html = videoDetallado();
    const claves = [...html.matchAll(/data-v="(\w+)"/g)].map((m) => m[1]);
    expect(html).toContain("CC BY 4.0");
    expect(html.match(/<a href="https:/g)?.length).toBe(Math.max(1, claves.length));
    expect(html).toContain(">Llantas</button>");
  });

  it("entrega el video por partes", async () => {
    const pedazo = async (range?: string) => {
      const r = await porPartes(new Request("https://x.ejemplo/detallado/moto.mp4", { headers: range ? { range } : {} }), new Response("0123456789"));
      return [r.status, r.headers.get("content-range"), await r.text()];
    };
    expect(await pedazo()).toEqual([200, null, "0123456789"]);
    expect(await pedazo("bytes=0-1")).toEqual([206, "bytes 0-1/10", "01"]);
    expect(await pedazo("bytes=7-")).toEqual([206, "bytes 7-9/10", "789"]);
    expect(await pedazo("bytes=-3")).toEqual([206, "bytes 7-9/10", "789"]);
    expect(await pedazo("bytes=5-99")).toEqual([206, "bytes 5-9/10", "56789"]);
    expect((await pedazo("bytes=50-"))[0]).toBe(416);
  });
});
