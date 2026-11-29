import os
# -*- coding: utf-8 -*-
"""DETECTIVE 2 · MARCA (27-11-2026, John): un solo diseño para todo el video.
Letras: Poppins (subtítulos y rótulos), Lora (nombres y títulos con serifa), Bebas (cifras).
Paleta fija; fondo desenfocado con luces para las escenas de código; subtítulos arriba,
palabra por palabra, con la palabra clave en cajita azul. Todo es 1080x1920 RGBA."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
FU = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'fuentes') + os.sep   # detective/fuentes
GF = '/usr/share/fonts/truetype/google-fonts/'


def _f(path, s, var=None):
    f = ImageFont.truetype(path, s)
    if var:
        try: f.set_variation_by_name(var)
        except Exception: pass
    return f
POP = lambda s: _f(FU + 'Poppins-Regular.ttf', s)
POPB = lambda s: _f(FU + 'Poppins-Bold.ttf', s)
POPS = lambda s: _f(FU + 'Poppins-SemiBold.ttf', s)
LORA = lambda s: _f(GF + 'Lora-Variable.ttf', s, 'Bold')
LORAI = lambda s: _f(GF + 'Lora-Italic-Variable.ttf', s, 'Bold Italic')
BEBAS = lambda s: _f(FU + 'BebasNeue-Regular.ttf', s)

# ── paleta de marca ──
AZUL = (44, 92, 170); AZUL_CL = (120, 165, 230)
TERRA = (214, 104, 70); TEAL = (70, 150, 150)
DORADO = (236, 196, 110); CREMA = (244, 236, 218); PAPEL = (250, 246, 236)
ROJO = (200, 50, 58); TINTA = (34, 36, 44); GRIS = (150, 152, 160); BLANCO = (255, 255, 255)
TONOS = {'azul': ((18, 24, 46), (40, 58, 104)), 'ambar': ((30, 18, 12), (110, 62, 30)), 'rojo': ((34, 12, 14), (110, 32, 30))}


def ease(x): x = max(0.0, min(1.0, x)); return 1 - (1 - x) ** 3
def rebote(x):
    x = max(0.0, min(1.0, x))
    return 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2 if x < 1 else 1.0
def tramo(t, a, b): return max(0.0, min(1.0, (t - a) / (b - a)))


# ══ FONDO DESENFOCADO CON LUCES (las escenas de código siempre van sobre esto) ═══════════════════
_FB = {}
def fondo(tono='azul', t=0.0, semilla=3):
    k = (tono, semilla)
    if k not in _FB:
        c0, c1 = TONOS[tono]; rnd = random.Random(semilla)
        y = np.linspace(0, 1, H)[:, None]; g = (np.array(c0) * (1 - y[..., None]) + np.array(c1) * y[..., None])
        base = Image.fromarray(np.repeat(g, W, axis=1).astype(np.uint8)).convert('RGBA')
        luces = [(rnd.random() * W, rnd.random() * H, 40 + rnd.random() * 120, rnd.random()) for _ in range(26)]
        _FB[k] = (base, luces)
    base, luces = _FB[k]
    im = base.copy(); capa = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(capa)
    c1 = TONOS[tono][1]
    for x, y, r, s in luces:
        xx = x + 30 * math.sin(t * 0.3 + s * 6); yy = y - 12 * t * (0.3 + s)
        col = tuple(min(255, int(v * 1.6 + 40)) for v in c1) + (int(40 + 50 * s),)
        d.ellipse((xx - r, yy % H - r, xx + r, yy % H + r), fill=col)
    im.alpha_composite(capa.filter(ImageFilter.GaussianBlur(28)))
    v = Image.new('L', (W, H), 0); ImageDraw.Draw(v).ellipse((-260, -200, W + 260, H + 200), fill=255)
    oscuro = Image.new('RGBA', (W, H), (0, 0, 0, 150)); oscuro.putalpha(Image.eval(v.filter(ImageFilter.GaussianBlur(200)), lambda a: 150 - a * 150 // 255))
    im.alpha_composite(oscuro)
    return im


def sombra(im, r=22, op=150, dy=14):
    a = im.split()[3]; s = Image.new('RGBA', (im.width + 4 * r, im.height + 4 * r), (0, 0, 0, 0))
    m = Image.new('L', s.size, 0); m.paste(a, (2 * r, 2 * r)); m = m.filter(ImageFilter.GaussianBlur(r)).point(lambda v: v * op // 255)
    s.putalpha(m); out = Image.new('RGBA', s.size, (0, 0, 0, 0)); out.alpha_composite(s, (0, dy)); out.alpha_composite(im, (2 * r, 2 * r))
    return out


def poner(dst, im, cx, cy, esc=1.0, alfa=1.0, giro=0.0):
    if giro: im = im.rotate(giro, resample=Image.BICUBIC, expand=True)
    if esc != 1.0: im = im.resize((max(1, int(im.width * esc)), max(1, int(im.height * esc))), Image.BILINEAR)
    if alfa < 1.0:
        a = np.array(im); a[..., 3] = (a[..., 3] * max(0.0, alfa)).astype(np.uint8); im = Image.fromarray(a)
    dst.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))


def chip(txt, f, col_txt, fondo_col, pad=(18, 8), radio=12):
    b = ImageDraw.Draw(Image.new('L', (1, 1))).textbbox((0, 0), txt, font=f)
    im = Image.new('RGBA', (b[2] - b[0] + 2 * pad[0], b[3] - b[1] + 2 * pad[1]), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, im.width - 1, im.height - 1), radio, fill=fondo_col)
    d.text((pad[0] - b[0], pad[1] - b[1]), txt, font=f, fill=col_txt); return im


def brillo(im, col=DORADO, r=14, op=0.7):
    g = Image.new('RGBA', im.size, col + (0,)); g.putalpha(im.split()[3].filter(ImageFilter.GaussianBlur(r)).point(lambda v: int(v * op)))
    out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.alpha_composite(g); out.alpha_composite(im); return out


# ══ SUBTÍTULOS DE MARCA: arriba, palabra por palabra, la clave en cajita azul ════════════════════
def subtitulos(dst, palabras, t, claves=(), y=250, maxw=900):
    """palabras: [{'w','a','b'}] de la frase actual. Las ya dichas en blanco; las que vienen, gris tenue."""
    f = POPB(54); fk = POPB(54); esp = 16; d0 = ImageDraw.Draw(Image.new('L', (1, 1)))
    lineas, linea, ancho = [], [], 0
    for w in palabras:
        ww = d0.textlength(w['w'], font=f) + (24 if w['w'].strip('.,¿?¡!«»').lower() in claves else 0)
        if linea and ancho + esp + ww > maxw: lineas.append((linea, ancho)); linea, ancho = [], 0
        linea.append((w, ww)); ancho += (esp if ancho else 0) + ww
    if linea: lineas.append((linea, ancho))
    for i, (linea, ancho) in enumerate(lineas[-2:]):
        x = (W - ancho) / 2; yy = y + i * 78
        for w, ww in linea:
            dicha = t >= w['a']; es_clave = w['w'].strip('.,¿?¡!«»').lower() in claves
            if es_clave and dicha:
                c = chip(w['w'], fk, BLANCO, AZUL + (235,), pad=(12, 6), radio=10)
                c2 = Image.new('RGBA', c.size, (0, 0, 0, 0)); ImageDraw.Draw(c2).rounded_rectangle((0, 0, c.width - 1, c.height - 1), 10, outline=AZUL_CL + (255,), width=3)
                c.alpha_composite(c2); dst.alpha_composite(sombra(c, 10, 120, 6), (int(x) - 20, int(yy) - 26))
            else:
                col = BLANCO + (255,) if dicha else (255, 255, 255, 95)
                capa = Image.new('RGBA', (int(ww) + 20, 90), (0, 0, 0, 0)); ImageDraw.Draw(capa).text((4, 4), w['w'], font=f, fill=col)
                dst.alpha_composite(sombra(capa, 8, 160, 3) if dicha else capa, (int(x) - (16 if dicha else 0), int(yy) - (16 if dicha else 0)))
            x += ww + esp


# ══ ESCENAS DE CÓDIGO (clips de 2-4 s) ═══════════════════════════════════════════════════════════
def _papel(w, h, radio=18, col=PAPEL):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radio, fill=col + (255,))
    ruido = (np.random.RandomState(w + h).rand(h, w) * 14).astype(np.uint8)
    a = np.array(im); a[..., :3] = np.clip(a[..., :3].astype(int) - ruido[..., None], 0, 255); return Image.fromarray(a)


def sello(txt, col=ROJO, giro=-12, s=78):
    f = POPB(s); b = ImageDraw.Draw(Image.new('L', (1, 1))).textbbox((0, 0), txt, font=f)
    w, h = b[2] - b[0] + 60, b[3] - b[1] + 44
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((4, 4, w - 5, h - 5), 14, outline=col + (235,), width=7)
    d.text((30 - b[0], 22 - b[1]), txt, font=f, fill=col + (235,))
    m = (np.random.RandomState(7).rand(h, w) > 0.12).astype(np.uint8) * 255
    a = np.array(im); a[..., 3] = (a[..., 3] * (m / 255)).astype(np.uint8)
    return Image.fromarray(a).rotate(giro, resample=Image.BICUBIC, expand=True)


def escena_ficha(t, titulo, campos, marca=None, foto=None, tono='azul', etiqueta=None):
    """Documento en papel crema que sube, campos que se escriben y un sello que cae."""
    im = fondo(tono, t); u = ease(tramo(t, 0.1, 0.7))
    pw, ph = 760, 900; p = _papel(pw, ph); d = ImageDraw.Draw(p)
    d.rounded_rectangle((0, 0, pw - 1, 96), 18, fill=AZUL + (255,)); d.rectangle((0, 60, pw - 1, 96), fill=AZUL + (255,))
    d.text((40, 26), titulo.upper(), font=POPB(36), fill=BLANCO)
    y0 = 140
    if foto:
        fi = Image.open(foto).convert('RGB'); fi = fi.resize((240, int(240 * fi.height / fi.width)))
        fi = fi.crop((0, 0, 240, min(300, fi.height))); p.paste(fi, (40, y0)); d.rectangle((40, y0, 280, y0 + fi.height), outline=TINTA + (255,), width=3)
        x0 = 320
    else: x0 = 40
    for i, (k, v) in enumerate(campos):
        yy = y0 + i * 96; vis = tramo(t, 0.7 + i * 0.25, 1.1 + i * 0.25)
        d.text((x0, yy), k, font=POP(30), fill=GRIS + (255,))
        n = int(len(v) * vis); d.text((x0, yy + 36), v[:n], font=LORAI(40), fill=TINTA + (255,))
        d.line((x0, yy + 86, pw - 40, yy + 86), fill=(210, 200, 180, 255), width=2)
    for k in range(4):
        yy = 600 + k * 52; d.line((40, yy, pw - 40 - (k % 2) * 160, yy), fill=(215, 205, 185, 255), width=10)
    poner(im, sombra(p), W / 2, 1060 + (1 - u) * 600, 1.0, u, -2 * (1 - u))
    if marca:
        s = tramo(t, 0.7 + len(campos) * 0.25 + 0.2, 0.9 + len(campos) * 0.25 + 0.4)
        if s > 0: poner(im, sello(marca), W / 2 + 130, 1260, 1.6 - 0.6 * ease(s), min(1, s * 3))
    if etiqueta: poner(im, chip(etiqueta, POPS(30), BLANCO, (0, 0, 0, 150), pad=(16, 8)), 220, 620, 1, u)
    return im


def escena_nombre(t, nombre, detalle=None, foto=None, anio=None, tono='ambar'):
    """Foto en marco dorado, nombre en Lora dorada con brillo y año en chip blanco."""
    im = fondo(tono, t); u = rebote(tramo(t, 0.1, 0.6))
    if foto:
        fi = Image.open(foto).convert('RGB'); s = 560 / min(fi.size); fi = fi.resize((int(fi.width * s), int(fi.height * s)))
        fi = fi.crop(((fi.width - 520) // 2, 0, (fi.width - 520) // 2 + 520, 620)).convert('RGBA')
        marco = Image.new('RGBA', (560, 660), DORADO + (255,)); marco.alpha_composite(fi, (20, 20))
        ImageDraw.Draw(marco).rectangle((8, 8, 551, 651), outline=(180, 140, 60, 255), width=4)
        poner(im, sombra(marco, 26, 170, 18), W / 2, 1000, 0.6 + 0.4 * u, min(1, u * 1.5), -3 + 3 * u)
    if anio:
        a = tramo(t, 0.35, 0.65); poner(im, sombra(chip(str(anio), POPB(58), TINTA, BLANCO + (255,), pad=(26, 10)), 10, 140, 6), W / 2, 590, 0.7 + 0.3 * rebote(a), a)
    v = tramo(t, 0.55, 1.1)
    if v > 0:
        f = LORA(118); b = ImageDraw.Draw(Image.new('L', (1, 1))).textbbox((0, 0), nombre, font=f)
        cap = Image.new('RGBA', (b[2] - b[0] + 80, b[3] - b[1] + 80), (0, 0, 0, 0)); ImageDraw.Draw(cap).text((40 - b[0], 40 - b[1]), nombre, font=f, fill=DORADO + (255,))
        poner(im, brillo(cap, (255, 214, 140), 18, 0.8), W / 2, 1420, 0.85 + 0.15 * ease(v), ease(v))
    if detalle:
        dd = tramo(t, 0.9, 1.3); poner(im, chip(detalle, POPS(36), BLANCO, (0, 0, 0, 140), pad=(20, 10)), W / 2, 1545, 1, dd)
    return im


def _figura(col, alto=300):
    w = int(alto * 0.42); im = Image.new('RGBA', (w + 20, alto + 20), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    r = w * 0.32; cx = (w + 20) / 2
    d.ellipse((cx - r, 10, cx + r, 10 + 2 * r), fill=col + (255,))
    d.rounded_rectangle((cx - w / 2, 10 + 2 * r + 12, cx + w / 2, alto * 0.72), int(w * 0.3), fill=col + (255,))
    d.rounded_rectangle((cx - w * 0.38, alto * 0.62, cx - w * 0.06, alto + 8), int(w * 0.15), fill=col + (255,))
    d.rounded_rectangle((cx + w * 0.06, alto * 0.62, cx + w * 0.38, alto + 8), int(w * 0.15), fill=col + (255,))
    hi = Image.new('RGBA', im.size, (255, 255, 255, 0)); ImageDraw.Draw(hi).ellipse((cx - r * 0.6, 18, cx - r * 0.05, 10 + r), fill=(255, 255, 255, 70))
    im.alpha_composite(hi); return im


def escena_figuras(t, n=5, apagadas=0, titulo=None, tono='rojo'):
    """Figuras simples sin cara (para temas fuertes): aparecen una a una; 'apagadas' se vuelven grises."""
    im = fondo(tono, t); cols = [TERRA, TERRA, TEAL, TERRA, TERRA, TEAL, TERRA]
    for i in range(n):
        a = rebote(tramo(t, 0.1 + i * 0.12, 0.5 + i * 0.12))
        if a <= 0: continue
        alto = 360 if i % 3 != 2 else 260
        col = cols[i % len(cols)]
        if i >= n - apagadas and t > 1.3: col = tuple(int(c * 0.35 + 60) for c in col)
        fig = sombra(_figura(col, alto), 16, 120, 10)
        poner(im, fig, W / 2 + (i - (n - 1) / 2) * 175, 1200 - alto / 2 + (1 - a) * 80, 0.8 + 0.2 * a, min(1, a * 2))
    if titulo:
        v = ease(tramo(t, 0.6, 1.1)); f = LORA(104); b = ImageDraw.Draw(Image.new('L', (1, 1))).textbbox((0, 0), titulo, font=f)
        cap = Image.new('RGBA', (b[2] - b[0] + 80, b[3] - b[1] + 80), (0, 0, 0, 0)); ImageDraw.Draw(cap).text((40 - b[0], 40 - b[1]), titulo, font=f, fill=DORADO + (255,))
        poner(im, brillo(cap, (255, 214, 140), 18, 0.8), W / 2, 760, 1, v)
    return im


def escena_papeles(t, cifra, rotulo, n=9, tono='azul'):
    """Papeles con círculo rojo que caen y se apilan; chip con la cifra."""
    im = fondo(tono, t); rnd = random.Random(4)
    for i in range(n):
        a = ease(tramo(t, 0.1 + i * 0.09, 0.45 + i * 0.09))
        if a <= 0: continue
        p = _papel(300, 380, 10); d = ImageDraw.Draw(p)
        for k in range(6): d.line((30, 50 + k * 40, 270 - (k % 3) * 40, 50 + k * 40), fill=(200, 190, 170, 255), width=8)
        d.ellipse((190, 270, 260, 340), outline=ROJO + (255,), width=6)
        x = W / 2 + rnd.uniform(-180, 180); y = 1080 - i * 22 + rnd.uniform(-20, 20); g = rnd.uniform(-14, 14)
        poner(im, sombra(p, 12, 120, 8), x, y - (1 - a) * 900, 1.0, a, g)
    c = rebote(tramo(t, 0.9, 1.3))
    if c > 0:
        ch = chip(cifra, BEBAS(110), BLANCO, (0, 0, 0, 170), pad=(28, 6)); poner(im, ch, W / 2 - 130, 640, 0.6 + 0.4 * c, min(1, c * 2))
        poner(im, chip(rotulo, POPS(36), BLANCO, (0, 0, 0, 0), pad=(4, 4)), W / 2 + 120, 660, 1, min(1, c * 2))
    return im


def etiqueta_recreacion(dst):
    """Toda imagen hecha con IA lleva esta marca abajo a la izquierda."""
    poner(dst, chip('Recreación', POP(26), (240, 240, 240), (0, 0, 0, 110), pad=(14, 6), radio=8), 110, H - 300)


def escena_palabra(t, palabra, tono='rojo', col=None):
    """Ruptura de patrón: una sola palabra enorme, entra de golpe."""
    im = fondo(tono, t); u = rebote(tramo(t, 0.0, 0.25))
    f = BEBAS(260); b = ImageDraw.Draw(Image.new('L', (1, 1))).textbbox((0, 0), palabra, font=f)
    while b[2] - b[0] > 940 and f.size > 120:
        f = BEBAS(f.size - 20); b = ImageDraw.Draw(Image.new('L', (1, 1))).textbbox((0, 0), palabra, font=f)
    cap = Image.new('RGBA', (b[2] - b[0] + 60, b[3] - b[1] + 60), (0, 0, 0, 0))
    ImageDraw.Draw(cap).text((30 - b[0], 30 - b[1]), palabra, font=f, fill=(col or BLANCO) + (255,))
    poner(im, sombra(cap, 20, 180, 10), W / 2, 960, 1.25 - 0.25 * u, min(1, u * 2))
    return im


def texto_gancho(dst, txt, t, a=0.0, b=3.0, y=860):
    """Gancho en pantalla (3-6 palabras), grande y al centro, aparte de los subtítulos."""
    if not (a <= t <= b + 0.2): return
    u = rebote(tramo(t, a, a + 0.25)); v = 1 - tramo(t, b, b + 0.2)
    f = POPB(92); lineas, linea = [], ''
    for w in txt.split():
        prueba = (linea + ' ' + w).strip()
        if ImageDraw.Draw(Image.new('L', (1, 1))).textlength(prueba, font=f) > 900 and linea: lineas.append(linea); linea = w
        else: linea = prueba
    lineas.append(linea)
    for i, l in enumerate(lineas):
        c = chip(l, f, TINTA, (255, 255, 255, 245), pad=(26, 10), radio=16)
        poner(dst, sombra(c, 14, 150, 8), W / 2, y + i * 132, 0.8 + 0.2 * u, min(1, u * 2) * v, -1.5 if i % 2 else 1.0)


def promesa(dst, txt, t, a, b, y=1560):
    if not (a <= t <= b + 0.2): return
    u = ease(tramo(t, a, a + 0.35)); v = 1 - tramo(t, b, b + 0.2)
    c = chip(txt, POPS(44), BLANCO, AZUL + (235,), pad=(24, 12), radio=14)
    poner(dst, sombra(c, 12, 140, 6), W / 2, y + (1 - u) * 40, 1, u * v)


def capitulo(dst, txt, t, a, dur=1.4, y=1700):
    if not (a <= t <= a + dur): return
    u = ease(tramo(t, a, a + 0.3)); v = 1 - tramo(t, a + dur - 0.3, a + dur)
    c = chip(txt.upper(), POPB(40), TINTA, DORADO + (250,), pad=(22, 10), radio=10)
    poner(dst, sombra(c, 10, 140, 6), W / 2, y, 1, u * v)


# ══ ESCENAS NUEVAS (video «hombres», 27-11-2026) ══════════════════════════════════════════════════
def _ventana(w, h, barra='www.••••••.xxx'):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), 26, fill=(22, 22, 28, 250))
    d.rounded_rectangle((0, 0, w - 1, 96), 26, fill=(44, 44, 54, 255)); d.rectangle((0, 70, w - 1, 96), fill=(44, 44, 54, 255))
    for i, c in enumerate([(236, 90, 80), (236, 190, 70), (90, 190, 100)]): d.ellipse((30 + i * 40, 34, 56 + i * 40, 60), fill=c + (255,))
    d.rounded_rectangle((170, 22, w - 40, 74), 18, fill=(24, 24, 30, 255))
    d.text((200, 30), barra, font=POPS(30), fill=(200, 200, 205, 255))
    return im


def _mini_borrosa(w, h, semilla):
    """Miniatura sin contenido: manchas de color difuminadas y pixeladas (nunca una imagen real)."""
    r = np.random.RandomState(semilla); base = np.zeros((h // 8, w // 8, 3))
    for _ in range(5):
        cx, cy, rr = r.rand() * base.shape[1], r.rand() * base.shape[0], 3 + r.rand() * 9
        col = np.array([170 + r.rand() * 70, 90 + r.rand() * 70, 80 + r.rand() * 60])
        yy, xx = np.mgrid[:base.shape[0], :base.shape[1]]; m = np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * rr ** 2))
        base = base * (1 - m[..., None]) + col * m[..., None]
    base += 40
    return Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).resize((w // 18, h // 18), Image.BILINEAR).resize((w, h), Image.NEAREST).convert('RGBA')


def escena_censura(t, barra='www.••••••.xxx', rotulo='CENSURADO', tono='rojo', vistas=True):
    """Navegador de una página para adultos, TODO censurado: miniaturas pixeladas sin contenido real,
    barras negras y sello. Hace scroll para que nunca esté quieta."""
    im = fondo(tono, t); u = ease(tramo(t, 0.0, 0.45))
    vw, vh = 940, 1240; v = _ventana(vw, vh, barra); rnd = random.Random(9)
    tw, th = 420, 250; scroll = 160 * t
    hoja = Image.new('RGBA', (vw, 2400), (0, 0, 0, 0)); d = ImageDraw.Draw(hoja)
    for k in range(14):
        x = 40 + (k % 2) * (tw + 20); y = 30 + (k // 2) * (th + 110)
        hoja.alpha_composite(_mini_borrosa(tw, th, k + 3), (x, y))
        d.rectangle((x, y + th // 2 - 28, x + tw, y + th // 2 + 28), fill=(0, 0, 0, 255))
        d.text((x + tw // 2, y + th // 2), rotulo, font=POPB(30), fill=(255, 255, 255, 255), anchor='mm')
        d.rounded_rectangle((x + 10, y + 10, x + 74, y + 46), 8, fill=ROJO + (255,)); d.text((x + 42, y + 28), '18+', font=POPB(24), fill=BLANCO + (255,), anchor='mm')
        d.rounded_rectangle((x, y + th + 18, x + tw - rnd.randint(60, 160), y + th + 40), 8, fill=(70, 70, 80, 255))
        if vistas: d.text((x, y + th + 52), f'{rnd.randint(2, 98)}M vistas', font=POP(24), fill=(150, 150, 160, 255))
    v.alpha_composite(hoja.crop((0, int(scroll), vw, int(scroll) + vh - 110)), (0, 106))
    poner(im, sombra(v, 26, 170, 14), W / 2, 1010 + (1 - u) * 120, 0.94 + 0.06 * u, u)
    s = rebote(tramo(t, 0.5, 0.85))
    if s > 0: poner(im, sello(rotulo, ROJO, -10, 96), W / 2 + 60, 1010, 1.4 - 0.4 * s, min(1, s * 2))
    return im


def escena_caida(t, desde, hasta, cifra, rotulo, tono='rojo'):
    """Gráfica que se dibuja cayendo, punto rojo al final y la cifra grande."""
    im = fondo(tono, t); d = ImageDraw.Draw(im)
    x0, x1, y0, y1 = 140, 940, 760, 1330
    a = ease(tramo(t, 0.0, 0.3))
    d.line((x0, y1, x1, y1), fill=(255, 255, 255, int(160 * a)), width=4); d.line((x0, y0 - 40, x0, y1), fill=(255, 255, 255, int(160 * a)), width=4)
    d.text((x0, y1 + 24), desde, font=POPB(42), fill=(230, 230, 235, int(255 * a))); d.text((x1, y1 + 24), hasta, font=POPB(42), fill=(230, 230, 235, int(255 * a)), anchor='ra')
    p = ease(tramo(t, 0.2, 1.4)); rnd = random.Random(2); pts = []
    for i in range(41):
        f = i / 40
        if f > p: break
        pts.append((x0 + f * (x1 - x0), y0 + (y1 - 120 - y0) * (f ** 1.25) + rnd.uniform(-22, 22) * (0 < i < 40)))
    if len(pts) > 1:
        capa = Image.new('RGBA', (W, H), (0, 0, 0, 0)); dc = ImageDraw.Draw(capa)
        dc.line(pts, fill=ROJO + (255,), width=12, joint='curve'); im.alpha_composite(brillo(capa, (255, 90, 90), 12, 0.8))
        ex, ey = pts[-1]; ImageDraw.Draw(im).ellipse((ex - 18, ey - 18, ex + 18, ey + 18), fill=BLANCO + (255,), outline=ROJO + (255,), width=6)
    c = rebote(tramo(t, 1.2, 1.55))
    if c > 0:
        poner(im, sombra(chip(cifra, BEBAS(200), BLANCO, ROJO + (240,), pad=(36, 4), radio=20), 18, 160, 10), W / 2 + 120, 640, 0.6 + 0.4 * c, min(1, c * 2), -3)
        poner(im, chip(rotulo, POPS(40), BLANCO, (0, 0, 0, 150), pad=(20, 10)), W / 2, 1500, 1, min(1, c * 2))
    return im


def escena_conversion(t, pares, titulo=None, tono='azul'):
    """Filas «A → B»: lo tuyo (papel crema) se convierte en dinero de otro (rojo con $)."""
    im = fondo(tono, t)
    if titulo:
        v = ease(tramo(t, 0.0, 0.35)); f = LORA(80)
        cap = Image.new('RGBA', (1000, 140), (0, 0, 0, 0)); ImageDraw.Draw(cap).text((500, 70), titulo, font=f, fill=DORADO + (255,), anchor='mm')
        poner(im, brillo(cap, (255, 214, 140), 16, 0.7), W / 2, 640, 1, v)
    for i, (a_, b_) in enumerate(pares):
        u = rebote(tramo(t, 0.25 + i * 0.45, 0.6 + i * 0.45))
        if u <= 0: continue
        y = 860 + i * 190
        izq = sombra(chip(a_, POPB(46), TINTA, PAPEL + (255,), pad=(24, 14)), 10, 130, 6)
        der = sombra(chip('$ ' + b_, POPB(46), BLANCO, ROJO + (245,), pad=(24, 14)), 10, 130, 6)
        poner(im, izq, 300, y, 0.85 + 0.15 * u, min(1, u * 2))
        fl = ease(tramo(t, 0.45 + i * 0.45, 0.75 + i * 0.45))
        if fl > 0:
            d = ImageDraw.Draw(im); xa, xb = 500, 500 + 110 * fl
            d.line((xa, y, xb, y), fill=DORADO + (255,), width=8)
            if fl > 0.9: d.polygon([(xb + 4, y), (xb - 22, y - 18), (xb - 22, y + 18)], fill=DORADO + (255,))
            poner(im, der, 800, y, 0.7 + 0.3 * fl, fl)
    return im


def escena_titular(t, medio, titular, anio=None, tono='azul'):
    """Recorte de prensa (redibujado por nosotros, no una captura): medio, titular y subrayado rojo."""
    im = fondo(tono, t); u = ease(tramo(t, 0.0, 0.5))
    p = _papel(900, 620, 12); d = ImageDraw.Draw(p)
    fm = LORA(54)
    while d.textlength(medio.upper(), font=fm) > (640 if anio else 790) and fm.size > 26: fm = LORA(fm.size - 2)
    d.text((50, 80), medio.upper(), font=fm, fill=TINTA + (255,), anchor='ls'); d.line((50, 120, 850, 120), fill=TINTA + (255,), width=3)
    if anio: d.text((850, 80), anio, font=POPS(32), fill=GRIS + (255,), anchor='rs')
    f = LORA(62); y = 160; linea = ''; lineas = []
    for w in titular.split():
        pr = (linea + ' ' + w).strip()
        if d.textlength(pr, font=f) > 790 and linea: lineas.append(linea); linea = w
        else: linea = pr
    lineas.append(linea)
    for i, l in enumerate(lineas[:4]): d.text((50, y + i * 86), l, font=f, fill=TINTA + (255,))
    for k in range(4): d.line((50, 520 + k * 26, 850 - (k % 2) * 140, 520 + k * 26), fill=(200, 190, 170, 255), width=8)
    s = ease(tramo(t, 0.8, 1.4))
    if s > 0 and lineas:
        yl = y + (len(lineas[:4]) - 1) * 86 + 76; d.line((50, yl, 50 + (d.textlength(lineas[min(3, len(lineas) - 1)], font=f)) * s, yl), fill=ROJO + (255,), width=9)
    poner(im, sombra(p, 22, 160, 14), W / 2, 1000 + (1 - u) * 160, 1.0, u, -2 + 2 * u)
    return im
