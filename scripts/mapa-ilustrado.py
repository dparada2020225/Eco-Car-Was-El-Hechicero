"""Dibuja publico-estatico/mapa-ciudad-vieja.svg, el mapa ilustrado de Visítanos.

Las calles están trazadas sobre OpenStreetMap (© colaboradores de OpenStreetMap, ODbL): el crédito
va al pie del mapa en la página. Las casas, los árboles y el volcán son adorno.

Correr:  pip install fonttools brotli shapely && python scripts/mapa-ilustrado.py
"""
import random
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

RAIZ = Path(__file__).resolve().parent.parent / "publico-estatico"
random.seed(1473)
X0, Y0, W, H = 152, 100, 760, 420
LOCAL = (532, 310)

# ── Calles ──
PRINCIPALES = [
    [(960, 34), (830, 72), (722, 105), (700, 125), (660, 172), (610, 197), (520, 220), (530, 270)],
    [(530, 270), (540, 330), (553, 408)],
    [(530, 270), (400, 300), (205, 338), (120, 356)],
    [(120, 503), (240, 472), (360, 445), (470, 425), (553, 408), (680, 382), (800, 360), (960, 324)],
]
CALLES = [
    [(404, 348), (310, 365), (210, 382), (110, 440)], [(393, 303), (404, 348)], [(205, 338), (213, 382)],
    [(120, 452), (210, 430), (420, 385), (545, 358)], [(545, 358), (680, 340), (800, 302), (960, 270)],
    [(120, 550), (300, 510), (430, 487), (563, 465), (700, 440), (870, 413)],
    [(553, 408), (570, 480), (580, 540)], [(712, 60), (725, 95), (745, 220), (800, 365), (835, 460), (850, 540)],
    [(740, 202), (960, 160)], [(588, 290), (600, 370), (613, 455), (626, 540)], [(655, 320), (680, 385), (700, 460), (716, 540)],
    [(445, 293), (458, 376), (470, 425), (495, 540)], [(318, 316), (345, 450), (366, 540)], [(213, 382), (236, 472), (256, 540)],
    [(160, 348), (188, 485), (200, 540)], [(270, 326), (292, 460), (312, 540)], [(404, 392), (422, 487), (434, 540)],
    [(745, 220), (870, 196)], [(588, 290), (700, 262), (752, 246)], [(510, 418), (522, 470), (540, 540)],
]
RIO = [(120, 262), (150, 280), (165, 270), (180, 246), (250, 232), (330, 222), (440, 186), (560, 158), (620, 130), (662, 95), (664, 60)]
BRAZO = [(662, 95), (700, 62), (722, 20)]


def suave(p):
    """Curva que pasa por los puntos (Catmull-Rom a Bézier)."""
    d = f"M{p[0][0]} {p[0][1]}"
    for i in range(len(p) - 1):
        a, b, c, e = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        k = 0.11
        d += f"C{b[0]+(c[0]-a[0])*k:.0f} {b[1]+(c[1]-a[1])*k:.0f} {c[0]-(e[0]-b[0])*k:.0f} {c[1]-(e[1]-b[1])*k:.0f} {c[0]} {c[1]}"
    return d


letra = TTFont(RAIZ / "lilita.woff2")
glifos, cmap = letra.getGlyphSet(), letra.getBestCmap()
upm = letra["head"].unitsPerEm


def texto(t, x, y, tam, giro=0, clase="t"):
    """Texto convertido a trazos: dentro de un <img> no se pueden usar las letras de la página."""
    k, lapiz, ancho = tam / upm, SVGPathPen(glifos, ntos=lambda n: f"{n:.1f}".rstrip("0").rstrip(".")), 0
    for ch in t:
        g = glifos[cmap[ord(ch)]]
        g.draw(TransformPen(lapiz, (k, 0, 0, -k, ancho, 0)))
        ancho += g.width * k + tam * 0.02
    return f'<path class="{clase}" transform="translate({x} {y}) rotate({giro}) translate({-ancho/2:.1f} 0)" d="{lapiz.getCommands()}"/>', ancho


# ── Lo que no se puede tapar con casas ──
IGLESIA, CAMPO, VOLCAN = (432, 352), box(617, 402, 652, 456), Polygon([(690, 540), (800, 424), (845, 424), (960, 540)])
libres = unary_union(
    [LineString(c).buffer(13) for c in PRINCIPALES] + [LineString(c).buffer(9) for c in CALLES]
    + [LineString(RIO).buffer(22), LineString(BRAZO).buffer(18), Point(LOCAL[0], LOCAL[1] - 28).buffer(66), Point(IGLESIA).buffer(30), CAMPO.buffer(8), VOLCAN.buffer(6)]
)
norte = Polygon([(100, 60), (720, 40), (662, 95), (620, 130), (560, 158), (440, 186), (330, 222), (180, 246), (150, 275), (100, 262)])
etiquetas = [box(300, 226, 440, 262), box(708, 366, 900, 394), box(740, 104, 920, 150)]
tapado = unary_union([libres, norte] + etiquetas)

casas, puestas = [], []
for _ in range(9000):
    x, y = random.uniform(X0, X0 + W), random.uniform(228, Y0 + H + 6)
    if len(casas) > 165:
        break
    w = random.choice([13, 15, 17])
    c = box(x - w / 2 - 2, y - 15, x + w / 2 + 2, y + 2)
    if c.intersects(tapado) or any(c.intersects(o) for o in puestas):
        continue
    puestas.append(c)
    casas.append((y, x, w, random.random()))
arboles = []
for _ in range(4000):
    x, y = random.uniform(X0, X0 + W), random.uniform(Y0, Y0 + H)
    p = Point(x, y)
    en_norte = norte.contains(p)
    if len(arboles) > 120:
        break
    if p.buffer(11).intersects(libres) or any(p.distance(Point(a[1], a[0])) < (19 if en_norte else 30) for a in arboles) or any(o.intersects(p.buffer(9)) for o in puestas + etiquetas):
        continue
    if en_norte or random.random() < 0.35:
        arboles.append((y, x, random.uniform(6.5, 9.5)))

dibujos = []
for y, x, w, r in casas:
    techo = "a" if r < 0.45 else "b" if r < 0.8 else "c"
    dibujos.append((y, f'<path class="m" d="M{x-w/2:.0f} {y:.0f}v-7h{w}v7z"/><path class="{techo}" d="M{x-w/2-2:.0f} {y-7:.0f}l{w/2+2:.1f}-7 {w/2+2:.1f} 7z"/>'))
for y, x, r in arboles:
    dibujos.append((y, f'<path class="l" d="M{x:.0f} {y+r+4:.0f}v-6"/><circle class="h" cx="{x:.0f}" cy="{y:.0f}" r="{r:.1f}"/>'))
dibujos.sort()

ix, iy = IGLESIA
iglesia = (
    f'<g class="g"><path class="m" d="M{ix-22} {iy+14}v-24h44v24z"/><path class="m" d="M{ix-22} {iy+14}v-38h11v38zM{ix+11} {iy+14}v-38h11v38z"/>'
    f'<path class="a" d="M{ix-24} {iy-24}l7.500-11 7.500 11zM{ix+9} {iy-24}l7.500-11 7.500 11z"/><path class="m" d="M{ix-11} {iy-10}q11-18 22 0z"/>'
    f'<path class="l" d="M{ix} {iy-19}v-12M{ix-4} {iy-27}h8"/><path class="n" d="M{ix-5} {iy+14}v-9q5-7 10 0v9z"/></g>'
)
campo = '<g class="g" transform="rotate(-8 634 429)"><rect class="h" x="617" y="402" width="35" height="54" rx="3"/><path class="r" d="M617 429h35M628 402v7h13v-7M628 456v-7h13v7"/><circle class="r" cx="634.500" cy="429" r="6"/></g>'
volcan = (
    '<g class="g"><path class="v" d="M668 540Q760 500 803 428q18-10 38 0Q880 500 980 540z"/>'
    '<path class="b" d="M803 428q18-10 38 0 7 14 15 27l-14-9-8 14-12-15-10 13-6-10-17 14q9-17 14-34z"/></g>'
)
mago = (RAIZ / "hechicero.svg").read_text()
mago = mago[mago.index("<path") : mago.index("</svg>")].replace('fill="#fff"', 'class="fijo"')
lx, ly = LOCAL
k = 0.29
pin = (
    f'<g class="ondas"><ellipse cx="{lx}" cy="{ly+16}" rx="34" ry="12"/><ellipse class="o2" cx="{lx}" cy="{ly+16}" rx="34" ry="12"/></g>'
    f'<path class="n" d="M{lx-13} {ly-2}h26l-13 20z"/>'
    f'<g transform="translate({lx-334*k/2:.1f} {ly-98}) scale({k}) translate(-250 -118)">{mago}</g>'
    + "".join(f'<circle class="{c}" cx="{lx+x}" cy="{ly+y}" r="{r}"/>' for c, dy in (("e1", 0), ("e2", 1.6)) for x, y, r0 in ((-44, -8, 9), (-31, -12, 12), (-14, -9, 13), (5, -7, 13), (23, -11, 13), (38, -8, 10), (48, -5, 6)) for r in ([r0] if c == "e1" else [r0 - 1.6]))
)
R = [texto("Río Guacalate", 372, 232 - 14, 15, -16, "tr"), texto("Ruta Nacional 10", 800, 384, 14, -13), texto("A Antigua", 838, 100 + 30, 17, -16), texto("Volcán de Agua", 838, 510, 15, 0, "tv"), texto("Iglesia", ix, iy + 29, 12), texto("Campo", 640, 474, 12)]
nombre, an = texto("El Hechicero", lx, ly + 47, 21, 0, "tn")
cartel = f'<rect class="n" x="{lx-an/2-11:.0f}" y="{ly+26}" width="{an+22:.0f}" height="30" rx="8"/>{nombre}'
flecha = '<path class="fl" d="M884 113l22-6M898 100l9 7-6 10"/>'

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{X0} {Y0} {W} {H}" width="{W*2}" height="{H*2}">
<!-- Mapa ilustrado de Ciudad Vieja. Generado con scripts/mapa-ilustrado.py. Calles: © colaboradores de OpenStreetMap (ODbL) -->
<style>
svg{{--tierra:#cfe3ef;--campo:#bfe0cf;--tinta:#17181b;--calle:#fff;--muro:#fff;--azul:#3d7095;--claro:#8fbad6;--agua:#5aa9d6;--hoja:#5fae86;--letra:#17181b;--halo:#fff}}
@media (prefers-color-scheme:dark){{svg{{--tierra:#1b2f3c;--campo:#1d3a35;--calle:#5b7382;--muro:#c3d3dd;--claro:#6d9dbd;--agua:#2f7fae;--hoja:#3f7f63;--letra:#eef3f6;--halo:#132029}}}}
path,circle,rect,ellipse{{stroke-linejoin:round;stroke-linecap:round}}
.m,.a,.b,.c,.h,.v,.f{{stroke:var(--tinta);stroke-width:1.500}}.g>*{{stroke-width:2}}
.m,.f{{fill:var(--muro)}}.a{{fill:var(--azul)}}.b{{fill:var(--claro)}}.c,.n{{fill:var(--tinta)}}.h{{fill:var(--hoja)}}.v{{fill:var(--azul)}}
.l{{stroke:var(--tinta);stroke-width:2;fill:none}}.r{{stroke:#fff;stroke-width:1.500;fill:none}}
.borde{{fill:none;stroke:var(--tinta)}}.via{{fill:none;stroke:var(--calle)}}.rio{{fill:none;stroke:var(--agua)}}
.t,.tr,.tv{{fill:var(--letra);stroke:var(--halo);stroke-width:4;paint-order:stroke}}.tr{{fill:#fff;stroke:#1f6d9b}}.tv{{fill:#fff;stroke:var(--tinta)}}.tn,.fijo{{fill:#fff}}
.fl{{fill:none;stroke:var(--letra);stroke-width:3.500}}
.e1{{fill:#dcebf4}}.e2{{fill:#fff;transform:translateY(1.600px)}}
.ondas ellipse{{fill:none;stroke:var(--tinta);stroke-width:2;transform-origin:{lx}px {ly+16}px;animation:onda 3s ease-out infinite}}.ondas .o2{{animation-delay:1.500s}}
@keyframes onda{{from{{transform:scale(.4);opacity:.7}}to{{transform:scale(2);opacity:0}}}}
@media (prefers-reduced-motion:reduce){{.ondas ellipse{{animation:none;opacity:.35}}}}
</style>
<rect x="{X0}" y="{Y0}" width="{W}" height="{H}" fill="var(--tierra)"/>
<path fill="var(--campo)" d="M100 60L720 40 662 95 620 130 560 158 440 186 330 222 180 246 150 275 100 262z"/>
<path class="borde" stroke-width="19" d="{suave(RIO)}"/><path class="borde" stroke-width="14" d="{suave(BRAZO)}"/>
<path class="rio" stroke-width="15" d="{suave(RIO)}"/><path class="rio" stroke-width="10" d="{suave(BRAZO)}"/>
<path class="borde" stroke-width="12" d="{"".join(map(suave, CALLES))}"/>
<path class="borde" stroke-width="19" d="{"".join(map(suave, PRINCIPALES))}"/>
<path class="via" stroke-width="8.500" d="{"".join(map(suave, CALLES))}"/>
<path class="via" stroke-width="15" d="{"".join(map(suave, PRINCIPALES))}"/>
{volcan}
{"".join(d for _, d in dibujos)}
{iglesia}{campo}
{"".join(t for t, _ in R)}{flecha}
{pin}{cartel}
</svg>
'''
(RAIZ / "mapa-ciudad-vieja.svg").write_text(svg)
print(len(svg), len(casas), len(arboles))
