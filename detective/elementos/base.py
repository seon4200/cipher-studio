# -*- coding: utf-8 -*-
# Base comun de las piezas: fuentes, curvas, dibujo de tarjetas y la animacion de entrar / salir.
import os, sys, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance, ImageOps

AQ = os.path.dirname(os.path.abspath(__file__))
FUENTES = os.path.join(os.path.dirname(AQ), 'fuentes')   # detective/fuentes
A = AQ                                                    # iconos.py, iconos.json, us.png
sys.path.insert(0, A)
import iconos  # el dibujante de iconos del Detective (lucide)

W, H, FPS = 1080, 1920, 30
CX = 497
DUR = 1.8                      # cada pieza dura 1,8 s en el video de muestra
T_IN, T_OUT = 0.12, 1.45       # entra en 0,12 s; empieza a salir en 1,45 s
ENTRA, SALE = 0.16, 0.14

NARANJA = (232, 103, 58)
ROJO = (205, 38, 46)
ROJO_OSC = (150, 20, 28)
AMARILLO = (250, 204, 21)
VERDE = (60, 190, 110)
AZUL = (40, 90, 200)
CREMA = (244, 238, 224)
PAPEL = (236, 228, 210)
OSCURO = (24, 22, 20)
BLANCO = (255, 255, 255)
GRIS = (150, 150, 150)

_F = {}
def F(n, s):
    k = (n, s)
    if k not in _F: _F[k] = ImageFont.truetype(os.path.join(FUENTES, n), s)
    return _F[k]
BEBAS = lambda s: F('BebasNeue-Regular.ttf', s)
BOLD = lambda s: F('Poppins-Bold.ttf', s)
SEMI = lambda s: F('Poppins-SemiBold.ttf', s)
REG = lambda s: F('Poppins-Regular.ttf', s)
MANO = lambda s: F('Caveat[wght].ttf', s)
SERIF = lambda s: F('DejaVuSerif.ttf', s)
SERIF_I = lambda s: F('DejaVuSerif-Italic.ttf', s)
MONO = lambda s: F('DejaVuSansMono-Bold.ttf', s)


def clamp(v, a=0.0, b=1.0): return max(a, min(b, v))
def tramo(t, a, b): return clamp((t - a) / max(1e-6, b - a))
def rebote(u):
    u = clamp(u); return 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2
def sale(u):
    u = clamp(u); return 1 - (1 - u) ** 3
def acelera(u):
    u = clamp(u); return u ** 3


def nuevo(w, h, c=(0, 0, 0, 0)): return Image.new('RGBA', (int(w), int(h)), c)


def sombra(im, r=14, op=150, dy=8):
    a = im.split()[-1].point(lambda v: v * op // 255)
    s = nuevo(im.width + 4 * r, im.height + 4 * r + dy)
    sh = nuevo(im.width, im.height, (0, 0, 0, 255)); sh.putalpha(a)
    s.alpha_composite(sh, (2 * r, 2 * r + dy)); s = s.filter(ImageFilter.GaussianBlur(r))
    s.alpha_composite(im, (2 * r, 2 * r)); return s


def brillo(im, color, r=22, fuerza=2):
    a = im.split()[-1]
    g = nuevo(im.width + 4 * r, im.height + 4 * r)
    c = nuevo(im.width, im.height, color + (255,)); c.putalpha(a)
    g.alpha_composite(c, (2 * r, 2 * r)); g = g.filter(ImageFilter.GaussianBlur(r))
    for _ in range(fuerza - 1): g.alpha_composite(g.copy())
    g.alpha_composite(im, (2 * r, 2 * r)); return g


# ══ CONTENIDO DE CADA VIDEO (espacios para llenar) ══════════════════════════════════════════
# Detective llama a usar_contenido({'textos': [...], 'fotos': [...]}) antes de pintar una pieza.
# Cada llamada a texto() y foto() dentro de la pieza toma el siguiente espacio, en orden.
# Si un espacio viene vacío (None o falta), se queda el contenido de muestra.
CONTENIDO = None
_CUENTA = {'t': 0, 'f': 0}
REGISTRO = None          # si es una lista, anota cada espacio usado (para el inventario)


def usar_contenido(c):
    """Activa (o apaga con None) el contenido y reinicia la cuenta de espacios."""
    global CONTENIDO
    if c is not None and '_id' not in c:
        c = dict(c); c['_id'] = repr((c.get('textos'), [str(x) if not hasattr(x, 'size') else id(x) for x in c.get('fotos', [])], c.get('iconos'), c.get('banderas')))
    CONTENIDO = c
    for k in _CUENTA: _CUENTA[k] = 0


def reiniciar_cuenta():
    for k in _CUENTA: _CUENTA[k] = 0


def _espacio_texto(txt):
    k = _CUENTA['t']; _CUENTA['t'] += 1
    if REGISTRO is not None: REGISTRO.append(('texto', k, txt))
    if CONTENIDO:
        L = CONTENIDO.get('textos') or []
        if k < len(L) and L[k] is not None: return str(L[k])
    return txt


def _espacio_foto(i, w, h, bn):
    k = _CUENTA['f']; _CUENTA['f'] += 1
    if REGISTRO is not None: REGISTRO.append(('foto', k, (w, h, bn)))
    if CONTENIDO:
        L = CONTENIDO.get('fotos') or []
        if k < len(L) and L[k] is not None:
            src = L[k]
            im = src.convert('RGB') if hasattr(src, 'size') else Image.open(src).convert('RGB')
            im = ImageOps.fit(im, (w, h), Image.BILINEAR, centering=(0.5, 0.35))
            if bn: im = ImageOps.grayscale(im).convert('RGB')
            return im.convert('RGBA')
    return None



_CUENTA.update({'iconos': 0, 'banderas': 0})
_EN_TEXTO = [0]


def _espacio_otro(tipo, valor):
    k = _CUENTA.get(tipo, 0); _CUENTA[tipo] = k + 1
    if REGISTRO is not None: REGISTRO.append((tipo, k, valor))
    if CONTENIDO:
        L = CONTENIDO.get(tipo) or []
        if k < len(L) and L[k] is not None: return L[k]
    return valor


# texto escrito directo con ImageDraw (cifras, citas, calendarios): también es un espacio de texto
_texto_original = ImageDraw.ImageDraw.text
def _texto_con_espacio(self, xy, text, *a, **k):
    if not _EN_TEXTO[0] and (CONTENIDO or REGISTRO is not None) and isinstance(text, str) and text.strip():
        nuevo = _espacio_texto(text)
        if nuevo != text and 'font' in k: k['font'] = _ajustar(text, nuevo, k['font'])
        text = nuevo
    return _texto_original(self, xy, text, *a, **k)
ImageDraw.ImageDraw.text = _texto_con_espacio

def medir(txt, f):
    d = ImageDraw.Draw(nuevo(1, 1)); return d.textbbox((0, 0), txt, font=f)


def _ajustar(orig, nuevo, f):
    """Letra más chica si el texto nuevo no cabe en el ancho que tenía el de muestra."""
    if nuevo == orig or not hasattr(f, 'font_variant'): return f
    wo = ImageDraw.Draw(Image.new('L', (1, 1))).textlength(orig, font=f)
    wn = ImageDraw.Draw(Image.new('L', (1, 1))).textlength(nuevo, font=f)
    if wn <= wo * 1.08 or wo <= 0: return f
    return f.font_variant(size=max(int(f.size * 0.55), int(f.size * wo * 1.08 / wn)))


def texto(txt, f, color=BLANCO, pad=0, fondo=None, radio=0, borde=None, ancho_borde=6, padx=None):
    _o = txt; txt = _espacio_texto(txt); f = _ajustar(_o, txt, f)
    x0, y0, x1, y1 = medir(txt, f)
    px = pad if padx is None else padx
    im = nuevo(x1 - x0 + 2 * px, y1 - y0 + 2 * pad)
    d = ImageDraw.Draw(im)
    if fondo or borde:
        d.rounded_rectangle((0, 0, im.width - 1, im.height - 1), radio, fill=fondo, outline=borde, width=ancho_borde if borde else 0)
    _EN_TEXTO[0] += 1
    try: d.text((px - x0, pad - y0), txt, font=f, fill=color)
    finally: _EN_TEXTO[0] -= 1
    return im


def lineas(txts, f, color=BLANCO, esp=8, centro=False):
    ims = [texto(t, f, color) for t in txts]
    w = max(i.width for i in ims); h = sum(i.height for i in ims) + esp * (len(ims) - 1)
    out = nuevo(w, h); y = 0
    for i in ims: out.alpha_composite(i, ((w - i.width) // 2 if centro else 0, y)); y += i.height + esp
    return out


def pila(ims, esp=10, centro=True):
    w = max(i.width for i in ims); h = sum(i.height for i in ims) + esp * (len(ims) - 1)
    out = nuevo(w, h); y = 0
    for i in ims: out.alpha_composite(i, ((w - i.width) // 2 if centro else 0, y)); y += i.height + esp
    return out


def fila(ims, esp=20):
    h = max(i.height for i in ims); w = sum(i.width for i in ims) + esp * (len(ims) - 1)
    out = nuevo(w, h); x = 0
    for i in ims: out.alpha_composite(i, (x, (h - i.height) // 2)); x += i.width + esp
    return out


def icono(n, lado=120, color=OSCURO, grosor=2.2):
    n = _espacio_otro('iconos', n)
    im = iconos.icono(n, lado, color, grosor)
    if im is None and CONTENIDO: im = iconos.icono('circle', lado, color, grosor)
    return im if im is not None else nuevo(lado, lado)


# ── siluetas rellenas (persona, soldado) dibujadas a mano ───────────────────────────────────
def persona(alto=120, color=BLANCO, contorno=False, casco=False):
    w = int(alto * 0.62); im = nuevo(w, alto); d = ImageDraw.Draw(im)
    r = int(alto * 0.2); cx = w // 2
    kw = dict(outline=color + (255,), width=max(3, alto // 22)) if contorno else dict(fill=color + (255,))
    d.ellipse((cx - r, 2, cx + r, 2 + 2 * r), **kw)
    d.rounded_rectangle((4, int(alto * 0.47), w - 4, alto - 2), int(alto * 0.2), **kw)
    if casco:
        d.chord((cx - r - 6, -2, cx + r + 6, 2 * r + 6), 180, 360, fill=color + (255,))
        d.rectangle((cx - r - 10, r + 1, cx + r + 10, r + 7), fill=color + (255,))
    return im


def bandera(cod, w=200):
    cod = _espacio_otro('banderas', cod)
    h = int(w * 0.62); im = nuevo(w, h); d = ImageDraw.Draw(im)
    if cod == 'lb':   # Libia
        h = int(w * 0.5); im = nuevo(w, h); d = ImageDraw.Draw(im)
        d.rectangle((0, 0, w, h // 4), fill=(231, 0, 19)); d.rectangle((0, h // 4, w, h * 3 // 4), fill=(0, 0, 0))
        d.rectangle((0, h * 3 // 4, w, h), fill=(35, 158, 70))
        r = h // 5; cx, cy = w // 2 - r // 4, h // 2
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill='white'); d.ellipse((cx - r + r // 3, cy - r + r // 6, cx + r + r // 4, cy + r - r // 6), fill='black')
        sx, sy, sr = cx + r * 0.95, cy, r * 0.5
        d.polygon([(sx + (sr if i % 2 == 0 else sr * 0.4) * math.cos(i * math.pi / 5 - math.pi / 2),
                    sy + (sr if i % 2 == 0 else sr * 0.4) * math.sin(i * math.pi / 5 - math.pi / 2)) for i in range(10)], fill='white')
    elif cod == 'fr':
        for i, c in enumerate([(0, 38, 84), (255, 255, 255), (206, 17, 38)]): d.rectangle((i * w // 3, 0, (i + 1) * w // 3, h), fill=c)
    elif cod == 'it':
        for i, c in enumerate([(0, 140, 69), (255, 255, 255), (205, 33, 42)]): d.rectangle((i * w // 3, 0, (i + 1) * w // 3, h), fill=c)
    elif cod == 'de':
        for i, c in enumerate([(0, 0, 0), (221, 0, 0), (255, 206, 0)]): d.rectangle((0, i * h // 3, w, (i + 1) * h // 3), fill=c)
    elif cod == 'co':
        d.rectangle((0, 0, w, h // 2), fill=(252, 209, 22)); d.rectangle((0, h // 2, w, h * 3 // 4), fill=(0, 56, 147)); d.rectangle((0, h * 3 // 4, w, h), fill=(206, 17, 38))
    elif cod == 'ua':
        d.rectangle((0, 0, w, h // 2), fill=(0, 87, 183)); d.rectangle((0, h // 2, w, h), fill=(255, 215, 0))
    elif cod == 'ru':
        for i, c in enumerate([(255, 255, 255), (0, 57, 166), (213, 43, 30)]): d.rectangle((0, i * h // 3, w, (i + 1) * h // 3), fill=c)
    elif cod == 'jp':
        d.rectangle((0, 0, w, h), fill='white'); r = h * 0.3; d.ellipse((w / 2 - r, h / 2 - r, w / 2 + r, h / 2 + r), fill=(188, 0, 45))
    elif cod == 'sv':  # El Salvador simplificada
        d.rectangle((0, 0, w, h), fill='white'); d.rectangle((0, 0, w, h // 3), fill=(0, 71, 171)); d.rectangle((0, h * 2 // 3, w, h), fill=(0, 71, 171))
    elif cod == 'us':
        u = Image.open(os.path.join(A, 'us.png')).convert('RGBA').resize((w, h)); im = u
    elif cod == 'blanca':
        d.rectangle((0, 0, w, h), fill=(248, 248, 244))
    return im


def bandera_circulo(cod, lado=130, nombre=None):
    b = bandera(cod, lado * 2).resize((int(lado * 1.6), lado))
    m = nuevo(lado, lado); mk = Image.new('L', (lado, lado), 0); ImageDraw.Draw(mk).ellipse((0, 0, lado - 1, lado - 1), fill=255)
    m.paste(b.crop(((b.width - lado) // 2, 0, (b.width - lado) // 2 + lado, lado)), (0, 0), mk)
    ImageDraw.Draw(m).ellipse((0, 0, lado - 1, lado - 1), outline=(255, 255, 255, 255), width=5)
    m = sombra(m, 8, 160, 4)
    if nombre: m = pila([m, texto(nombre.upper(), BOLD(22), (230, 230, 230))], 2)
    return m


# ── fotos (recortes de los fondos de stock, para no usar caras reales) ──────────────────────
FONDOS = sorted([os.path.join(AQ, 'muestras', 'fondos', f) for f in os.listdir(os.path.join(AQ, 'muestras', 'fondos'))])
_FOTOS = {}
def foto(i, w=360, h=260, caja=None, bn=False):
    propia = _espacio_foto(i, w, h, bn)
    if propia is not None: return propia
    k = (i, w, h, caja, bn)
    if k not in _FOTOS:
        im = Image.open(FONDOS[i % len(FONDOS)]).convert('RGB')
        if caja: im = im.crop(caja)
        im = ImageOps.fit(im, (w, h), Image.BILINEAR, centering=(0.5, 0.35))
        if bn: im = ImageOps.grayscale(im).convert('RGB')
        _FOTOS[k] = im.convert('RGBA')
    return _FOTOS[k]


def polaroid(im, borde=14, pie=None, giro=0, cinta=False, chincheta=False, abajo=0):
    ab = abajo or (borde * 4 if pie else borde)
    m = nuevo(im.width + 2 * borde, im.height + borde + ab, (250, 248, 240, 255)); m.alpha_composite(im, (borde, borde))
    if pie:
        t = texto(pie, MANO(40), (40, 40, 40)); m.alpha_composite(t, ((m.width - t.width) // 2, im.height + borde + 4))
    if cinta:
        c = nuevo(120, 40, (235, 225, 190, 200)); c = c.rotate(-8, expand=True)
        z = nuevo(m.width, m.height + 30); z.alpha_composite(m, (0, 30)); z.alpha_composite(c, ((m.width - c.width) // 2, 8)); m = z
    if chincheta:
        z = nuevo(m.width, m.height + 24); z.alpha_composite(m, (0, 24)); d = ImageDraw.Draw(z)
        d.ellipse((m.width // 2 - 16, 4, m.width // 2 + 16, 36), fill=ROJO + (255,)); d.ellipse((m.width // 2 - 7, 10, m.width // 2 + 1, 18), fill=(255, 160, 160, 255)); m = z
    if giro: m = m.rotate(giro, Image.BICUBIC, expand=True)
    return sombra(m)


def tarjeta(w, h, fondo=CREMA, radio=18):
    im = nuevo(w, h); ImageDraw.Draw(im).rounded_rectangle((0, 0, w - 1, h - 1), radio, fill=fondo + (255,)); return im


def poner(dst, im, cx, cy, s=1.0, alfa=1.0, giro=0.0):
    if im is None or alfa <= 0.01 or s <= 0.02: return
    if abs(s - 1) > 0.01: im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.BILINEAR)
    if giro: im = im.rotate(giro, Image.BILINEAR, expand=True)
    if alfa < 0.99:
        a = im.split()[-1].point(lambda v: int(v * alfa)); im = im.copy(); im.putalpha(a)
    dst.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))


def E(dst, im, t, cx, cy, modo='pop', d=0.0, giro=0.0, fin=None):
    """Entra en su momento (T_IN + d) y sale en T_OUT. Rapido y con rebote."""
    t0 = T_IN + d; t1 = T_OUT if fin is None else fin
    if t < t0 or t > t1 + SALE: return
    u = tramo(t, t0, t0 + ENTRA); v = acelera(tramo(t, t1, t1 + SALE))
    s, dx, dy, al = 1.0, 0, 0, 1.0
    if modo == 'pop': s = 0.35 + 0.65 * rebote(u); al = clamp(u * 4)
    elif modo == 'cae': s = 1.9 - 0.9 * sale(u); al = clamp(u * 3)
    elif modo == 'izq': dx = -(1 - sale(u)) * 1000
    elif modo == 'der': dx = (1 - sale(u)) * 1000
    elif modo == 'sube': dy = (1 - rebote(u)) * 240; al = clamp(u * 3)
    elif modo == 'baja': dy = -(1 - rebote(u)) * 240; al = clamp(u * 3)
    elif modo == 'golpe': s = 1.0 + 0.5 * (1 - sale(u)); al = clamp(u * 5)
    elif modo == 'flash': al = clamp(u * 6)
    s *= (1 - 0.7 * v); al *= (1 - v)
    poner(dst, im, cx + dx, cy + dy, s, al, giro)


def progreso(t, d=0.0, dur=0.45):
    """De 0 a 1 tras entrar: para lo que se dibuja (circulos, barras, cuentas)."""
    return sale(tramo(t, T_IN + d, T_IN + d + dur))


def vis(t, d=0.0):
    """Alfa de salida comun (para lo que se dibuja directo en el cuadro)."""
    if t < T_IN + d: return 0.0
    return 1 - acelera(tramo(t, T_OUT, T_OUT + SALE))


def capa_directa(dst, f, t, d=0.0):
    """Dibuja con ImageDraw en una capa aparte y la funde con la salida comun."""
    a = vis(t, d)
    if a <= 0: return
    c = nuevo(W, H); f(c, ImageDraw.Draw(c))
    if a < 0.99:
        al = c.split()[-1].point(lambda v: int(v * a)); c.putalpha(al)
    dst.alpha_composite(c)


_C = {}
def C(k, f):
    if CONTENIDO: k = (k, CONTENIDO['_id'])
    if k not in _C: _C[k] = f()
    return _C[k]
