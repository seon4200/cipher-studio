# PLANOS NUEVOS DEL ESTILO DETECTIVE (18-11-2026): doce capas más para el motor.
#
# John pasó tres vídeos de referencia y pidió «20 o 40 planos más». Se miraron para sacar REGLAS, no para
# copiar (C:\graphify\prueba-vertical\referencias\REGLAS-PLANOS.md): un tablero con más tipos de pieza
# (sello, carpeta, calendario, escalera, mensaje) y un expediente sobre mesa (ficha de registro, casillas,
# televisión, cita, montón que crece). Aquí está el DIBUJO de cada pieza; cuándo se usa cada una lo decide
# el director (director_auto.py) y en Motion las reglas de motion_detective.py.
#
# Todas siguen la regla del tablero del 12-11: la pieza está ENTERA en medio segundo.
# No se importa `motor` (se ejecuta como programa y saldría una segunda copia con su propia caché):
# el motor llama a `registrar(su modulo)` al cargarse.
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops

M = None
ROJO = (200, 26, 32)
TINTA = (28, 26, 30)
PAPEL = (246, 243, 234)
GRIS = (110, 108, 112)
AMARILLO = (255, 222, 70)


def registrar(motor):
    """El motor entrega su módulo: de él salen las tipografías, la caché y el pegado."""
    global M
    M = motor
    M.FUENTES.setdefault('maquina', 'C:/Windows/Fonts/courbd.ttf')
    M.FUENTES.setdefault('serif-cursiva', 'C:/Windows/Fonts/timesi.ttf')
    M.FUENTES.setdefault('serif-negra', 'C:/Windows/Fonts/timesbd.ttf')
    M.CAPAS.update({'sello': capa_sello, 'circulo': capa_circulo, 'mensaje': capa_mensaje, 'escalera': capa_escalera,
                    'calendario': capa_calendario, 'carpeta': capa_carpeta, 'collage': capa_collage, 'registro': capa_registro,
                    'casillas': capa_casillas, 'tele': capa_tele, 'cita': capa_cita, 'monton': capa_monton})


# ------------------------------------------------------------------ ayudas
def fuente_que_quepa(clave, texto, ancho, cuerpo, minimo=18):
    """La tipografía más grande (hasta `cuerpo`) con la que `texto` cabe en `ancho`."""
    fo = M.fuente(clave, cuerpo)
    w = fo.getlength(texto) or 1
    if w > ancho:
        fo = M.fuente(clave, max(minimo, int(cuerpo * ancho / w)))
    return fo


def envolver(texto, fo, ancho):
    """Parte `texto` en líneas que quepan en `ancho` con la tipografía `fo`."""
    lineas, actual = [], ''
    for w in str(texto).split():
        prueba = (actual + ' ' + w).strip()
        if actual and fo.getlength(prueba) > ancho:
            lineas.append(actual)
            actual = w
        else:
            actual = prueba
    if actual:
        lineas.append(actual)
    return lineas or ['']


def hoja(w, h, color=PAPEL, radio=14, semilla=7, textura=0.035):
    """Una tarjeta de papel con esquinas redondas y un grano muy leve."""
    w, h = max(8, int(w)), max(8, int(h))
    rs = np.random.RandomState(semilla)
    ru = np.asarray(Image.fromarray((rs.rand(h // 8 + 2, w // 8 + 2) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
    base = (np.zeros((h, w, 3), np.float32) + np.array(color, np.float32)) * (1 - textura + 2 * textura * ru)[..., None]
    return M.esquinas_redondas(Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)), radio)


def entrar(dst, im, x, y, u, modo='sube', alfa=1.0):
    """Pega `im` centrada en (x, y) con su entrada: 'sube' (desde abajo), 'pop' (crece) o 'cae' (un sello)."""
    if u <= 0:
        return
    if modo == 'pop':
        s = 0.6 + 0.4 * M.rebote(u)
        if abs(s - 1) > 0.01:
            im = im.resize((max(2, int(im.width * s)), max(2, int(im.height * s))), Image.BILINEAR)
        M.pegar_centro(dst, im, x, y, M.clamp(u * 3) * alfa)
    elif modo == 'cae':
        s = 1 + 1.3 * (1 - M.sale(u))
        if abs(s - 1) > 0.01:
            im = im.resize((max(2, int(im.width * s)), max(2, int(im.height * s))), Image.BILINEAR)
        M.pegar_centro(dst, im, x, y, M.clamp(u * 2.2) * alfa)
    else:
        M.pegar_centro(dst, im, x, y + (1 - M.sale(u)) * 70, M.clamp(u * 2.4) * alfa)


def marcador(d, x0, y0, x1, y1, color, u=1.0):
    """Una pasada de rotulador (rectángulo algo irregular) de izquierda a derecha."""
    if u <= 0:
        return
    xe = x0 + (x1 - x0) * u
    d.polygon([(x0 - 4, y0 + 3), (xe + 3, y0), (xe + 5, y1 - 2), (x0 - 2, y1)], fill=color)


# ------------------------------------------------------------------ sello
def imagen_sello(texto, ancho, color=ROJO, semilla=5, papel=False):
    lineas = [l for l in str(texto).upper().split('\n') if l.strip()][:2] or ['']
    cuerpo = int(ancho * (0.2 if len(lineas) == 1 else 0.16))
    fo = min((fuente_que_quepa('bebas', l, ancho * 0.84, cuerpo) for l in lineas), key=lambda f: f.size)
    alto = int(fo.size * 1.12 * len(lineas) + ancho * 0.12)
    im = Image.new('RGBA', (int(ancho), alto), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    g = max(5, int(ancho * 0.02))
    d.rounded_rectangle([g, g, ancho - g, alto - g], int(ancho * 0.03), outline=color + (255,), width=g)
    d.rounded_rectangle([g * 2.6, g * 2.6, ancho - g * 2.6, alto - g * 2.6], int(ancho * 0.02), outline=color + (255,), width=max(2, g // 3))
    y = alto / 2 - fo.size * 1.12 * (len(lineas) - 1) / 2
    for l in lineas:
        d.text((ancho / 2, y), l, font=fo, fill=color + (255,), anchor='mm')
        y += fo.size * 1.12
    # la tinta no agarra igual en todo el papel: se le quita un poco aquí y allá
    rs = np.random.RandomState(semilla)
    ru = np.asarray(Image.fromarray((rs.rand(alto // 5 + 2, int(ancho) // 5 + 2) * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC)).astype(np.float32) / 255
    a = np.asarray(im.getchannel('A')).astype(np.float32) * np.clip(0.55 + ru * 0.75, 0, 1)
    im.putalpha(Image.fromarray(a.astype(np.uint8)))
    if papel:
        # sobre una foto el sello va en su papel (como una etiqueta pegada): el rojo se lee siempre
        base = Image.new('RGBA', im.size, (0, 0, 0, 0))
        base.alpha_composite(hoja(im.width - 2, im.height - 2, PAPEL, int(ancho * 0.03), 31), (1, 1))
        base.alpha_composite(im)
        return base
    return im


def capa_sello(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('sello', id(c))
    if k not in M._cache:
        im = imagen_sello(c['texto'], c.get('ancho', 480), tuple(c.get('color', ROJO)), papel=bool(c.get('papel')))
        if c.get('papel'):
            im = M.con_sombra(im, 6, 10, 0.5)
        M._cache[k] = im.rotate(c.get('rot', -11), expand=True, resample=Image.BICUBIC)
    entrar(dst, M._cache[k], c['x'], c['y'], M.tramo(t, t0, t0 + 0.18), 'cae', c.get('alfa', 0.94))


# ------------------------------------------------------------------ círculo de rotulador
def capa_circulo(dst, c, t, esc):
    t0 = c['t']
    u = M.suave(M.tramo(t, t0, t0 + c.get('dura', 0.45)))
    if u <= 0:
        return
    x, y, rx, ry = c['x'], c['y'], c['ancho'] / 2, c.get('alto', c['ancho'] * 0.5) / 2
    rnd = random.Random(int(x + y))
    f0 = rnd.uniform(2.6, 3.4)
    n = 64
    pts = []
    for i in range(int(n * 1.08 * u) + 1):          # da algo más de una vuelta, como a mano
        a = f0 + 2 * math.pi * i / n
        r = 1 + 0.035 * math.sin(a * 3 + 1.3) + 0.02 * i / n
        pts.append((x + math.cos(a) * rx * r, y + math.sin(a) * ry * r))
    if len(pts) > 1:
        ImageDraw.Draw(dst, 'RGBA').line(pts, fill=tuple(c.get('color', ROJO)) + (255,), width=c.get('grosor', 10), joint='curve')


# ------------------------------------------------------------------ mensaje (tarjeta oscura, como una red social)
def capa_mensaje(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('mensaje', id(c))
    if k not in M._cache:
        an = int(c['ancho'])
        pad = int(an * 0.06)
        fo = M.fuente('normal', c.get('cuerpo', 44))
        lineas = envolver(' '.join(c['lineas']), fo, an - 2 * pad)[:6]
        cab = int(fo.size * 2.3)
        alto = pad * 2 + cab + int(len(lineas) * fo.size * 1.42)
        im = Image.new('RGBA', (an, alto), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([0, 0, an - 1, alto - 1], 26, fill=(21, 24, 32, 255), outline=(70, 76, 92, 255), width=2)
        r = int(fo.size * 0.82)
        d.ellipse([pad, pad, pad + 2 * r, pad + 2 * r], fill=(86, 94, 112, 255))
        d.ellipse([pad + r * 0.62, pad + r * 0.4, pad + r * 1.38, pad + r * 1.16], fill=(196, 202, 214, 255))
        d.pieslice([pad + r * 0.3, pad + r * 1.25, pad + r * 1.7, pad + r * 2.7], 180, 360, fill=(196, 202, 214, 255))
        autor = (c.get('autor') or '').strip()
        if autor:
            d.text((pad + 2 * r + 18, pad + r * 0.55), autor, font=fuente_que_quepa('bold', autor, an - 3 * pad - 2 * r, fo.size * 0.8), fill=(240, 242, 246, 255), anchor='lm')
            d.text((pad + 2 * r + 18, pad + r * 1.5), 'publicado', font=M.fuente('fino', fo.size * 0.56), fill=(140, 148, 164, 255), anchor='lm')
        else:
            d.rounded_rectangle([pad + 2 * r + 18, pad + r * 0.4, pad + 2 * r + 18 + an * 0.3, pad + r * 0.9], 6, fill=(86, 94, 112, 255))
            d.rounded_rectangle([pad + 2 * r + 18, pad + r * 1.3, pad + 2 * r + 18 + an * 0.18, pad + r * 1.7], 6, fill=(56, 62, 76, 255))
        # dónde cae cada palabra, para subrayar después las que son clave
        clave = set(M.norm(x) for x in c.get('clave', []))
        marcas, y = [], pad + cab
        esp = fo.getlength(' ')
        for l in lineas:
            x = pad
            for w in l.split():
                a = fo.getlength(w)
                if M.norm(w) in clave:
                    marcas.append((x, y, a))
                x += a + esp
            y += fo.size * 1.42
        M._cache[k] = (im, lineas, marcas, fo, pad, cab)
    im, lineas, marcas, fo, pad, cab = M._cache[k]
    u = M.tramo(t, t0, t0 + 0.4)
    um = M.suave(M.tramo(t, t0 + 0.55, t0 + 0.95))
    cuadro = im.copy()
    d = ImageDraw.Draw(cuadro)
    for (x, y, a) in marcas:
        marcador(d, x, y - 2, x + a, y + fo.size * 1.18, AMARILLO + (255,), um)
    y = pad + cab
    for l in lineas:
        x = pad
        for w in l.split():
            en_marca = um > 0.5 and any(abs(x - mx) < 1 and abs(y - my) < 1 for mx, my, _ in marcas)
            d.text((x, y), w, font=fo, fill=(20, 22, 28, 255) if en_marca else (236, 238, 242, 255))
            x += fo.getlength(w) + fo.getlength(' ')
        y += fo.size * 1.42
    entrar(dst, M.con_sombra(cuadro, 12, 20, 0.6), c['x'], c['y'], u, 'sube')


# ------------------------------------------------------------------ escalera (un ascenso, de un peldaño a otro)
def capa_escalera(dst, c, t, esc):
    t0, t1 = c['t0'], c['t1']
    if t < t0:
        return
    n = int(c.get('n', 5))
    x0, yb, an, al = c['x0'], c['y0'], c['ancho'], c['alto']
    paso = an / n
    d = ImageDraw.Draw(dst, 'RGBA')
    fo = M.fuente('bebas', max(26, int(paso * 0.3)))
    for i in range(n):
        ti = t0 + (t1 - t0) * i / n
        u = M.sale(M.tramo(t, ti, ti + 0.28))
        if u <= 0:
            continue
        h = al * (0.22 + 0.78 * (i + 1) / n) * u
        ultimo = i == n - 1
        col = (52, 150, 96, 255) if ultimo else (236, 232, 222, 255)
        d.rectangle([x0 + i * paso + 5, yb - h + 8, x0 + (i + 1) * paso + 1, yb + 8], fill=(0, 0, 0, 90))
        d.rectangle([x0 + i * paso, yb - h, x0 + (i + 1) * paso - 5, yb], fill=col, outline=(40, 38, 40, 255), width=2)
        if u > 0.9:
            d.text((x0 + (i + 0.5) * paso - 2, yb - h + fo.size * 0.75), str(i + 1), font=fo, fill=(255, 255, 255, 255) if ultimo else (120, 116, 110, 255), anchor='mm')
    # las dos marcas: de dónde sale y adónde llega
    marcas = c.get('marcas', [])
    for j, (texto, i) in enumerate(zip(marcas[:2], (0, n - 1))):
        tm = t0 + 0.1 if j == 0 else t1 + 0.05
        um = M.tramo(t, tm, tm + 0.3)
        if um <= 0 or not texto:
            continue
        kk = ('escalera-m', id(c), j)
        if kk not in M._cache:
            fm = fuente_que_quepa('bebas', texto.upper(), an * 0.62, c.get('cuerpo', 76))
            w, h = int(fm.getlength(texto.upper()) + fm.size * 0.7), int(fm.size * 1.25)
            p = M.papel_rasgado(w, h, ROJO if j == 0 else (38, 122, 78), 13 + j, diente=0.03, textura=0.05)
            ImageDraw.Draw(p).text((w / 2, h / 2 + 2), texto.upper(), font=fm, fill=(255, 255, 255, 255), anchor='mm')
            M._cache[kk] = M.con_sombra(p, 6, 10, 0.55)
        im = M._cache[kk]
        hi = al * (0.22 + 0.78 * (i + 1) / n)
        cx = x0 + (i + 0.5) * paso + (im.width * 0.25 if j == 0 else -im.width * 0.25)
        cx = M.clamp(cx, im.width / 2 + 20, M.W - im.width / 2 - 20)
        entrar(dst, im, cx, yb - hi - im.height * 0.62, um, 'pop')
    # el punto rojo que sube de peldaño en peldaño
    f = M.clamp((t - t0) / max(0.1, t1 - t0)) * (n - 1)
    i, fr = int(f), f - int(f)
    alt = lambda j: al * (0.22 + 0.78 * (min(j, n - 1) + 1) / n)
    px = x0 + (min(f, n - 1) + 0.5) * paso - 2
    py = yb - (alt(i) + (alt(i + 1) - alt(i)) * fr) - 26 - 46 * math.sin(math.pi * fr)
    d.ellipse([px - 17, py - 17, px + 17, py + 17], fill=ROJO + (255,), outline=(255, 255, 255, 255), width=4)


# ------------------------------------------------------------------ calendario (días que se tachan)
def capa_calendario(dst, c, t, esc):
    t0, t1 = c['t0'], c['t1']
    if t < t0:
        return
    n = max(1, min(31, int(c.get('dias', 14))))
    cols = 7 if n > 7 else n
    filas = (n + cols - 1) // cols
    an = c['ancho']
    celda = an / cols
    alto = int(celda * filas + celda * 0.62)
    k = ('calendario', id(c))
    if k not in M._cache:
        im = hoja(an, alto, PAPEL, 12, 9)
        d = ImageDraw.Draw(im)
        d.rectangle([0, 0, an, celda * 0.5], fill=ROJO + (255,))
        d.rounded_rectangle([0, 0, an - 1, alto - 1], 12, outline=(60, 56, 56, 255), width=3)
        cab = (c.get('cabecera') or '').upper()
        if cab:
            d.text((an / 2, celda * 0.26), cab, font=fuente_que_quepa('bebas', cab, an * 0.9, celda * 0.38), fill=(255, 255, 255, 255), anchor='mm')
        fo = M.fuente('bebas', int(celda * 0.44))
        for i in range(n):
            cx, cy = (i % cols + 0.5) * celda, celda * 0.62 + (i // cols + 0.5) * celda
            d.rectangle([cx - celda * 0.44, cy - celda * 0.44, cx + celda * 0.44, cy + celda * 0.44], outline=(190, 184, 172, 255), width=2)
            d.text((cx, cy + 2), str(i + 1), font=fo, fill=TINTA + (255,), anchor='mm')
        M._cache[k] = im
    cuadro = M._cache[k].copy()
    d = ImageDraw.Draw(cuadro)
    hechos = int(c.get('tachados', n))
    for i in range(min(hechos, n)):
        ti = t0 + 0.25 + (t1 - t0 - 0.25) * (i / max(1, hechos)) ** 1.25
        u = M.tramo(t, ti, ti + 0.1)
        if u <= 0:
            break
        cx, cy = (i % cols + 0.5) * celda, celda * 0.62 + (i // cols + 0.5) * celda
        r = celda * 0.3
        d.line([cx - r, cy - r, cx - r + 2 * r * u, cy - r + 2 * r * u], fill=ROJO + (255,), width=max(5, int(celda * 0.09)))
        if u >= 1:
            d.line([cx + r, cy - r, cx - r, cy + r], fill=ROJO + (255,), width=max(5, int(celda * 0.09)))
    entrar(dst, M.con_sombra(cuadro, 10, 16, 0.55), c['x'], c['y'], M.tramo(t, t0, t0 + 0.35), 'sube')


# ------------------------------------------------------------------ carpeta de expediente
def capa_carpeta(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('carpeta', id(c))
    if k not in M._cache:
        an = int(c['ancho'])
        al = int(an * 0.74)
        pest = int(al * 0.13)
        im = Image.new('RGBA', (an, al + pest), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        kraft, oscuro = (206, 170, 112), (150, 116, 68)
        # unas hojas que asoman, la pestaña y el cuerpo
        d.rectangle([an * 0.07, pest * 0.55, an * 0.93, al * 0.4], fill=(244, 240, 230, 255))
        d.rounded_rectangle([an * 0.04, 0, an * 0.42, pest * 2.2], 12, fill=kraft + (255,), outline=oscuro + (255,), width=3)
        d.rounded_rectangle([0, pest, an - 1, al + pest - 1], 14, fill=kraft + (255,), outline=oscuro + (255,), width=3)
        cab = (c.get('cabecera') or '').upper()
        if cab:
            d.text((an * 0.07, pest * 0.62), cab, font=fuente_que_quepa('maquina', cab, an * 0.32, pest * 0.6), fill=(70, 50, 28, 255), anchor='lm')
        lineas = [l for l in str(c.get('texto', '')).upper().split('\n') if l.strip()][:3]
        if lineas:
            cu = int(al * (0.3 if len(lineas) == 1 else 0.22 if len(lineas) == 2 else 0.17))
            fo = min((fuente_que_quepa('bebas', l, an * 0.82, cu) for l in lineas), key=lambda f: f.size)
            y = pest + al / 2 - fo.size * 1.08 * (len(lineas) - 1) / 2
            for l in lineas:
                d.text((an / 2, y), l, font=fo, fill=(52, 34, 18, 255), anchor='mm')
                y += fo.size * 1.08
        rs = np.random.RandomState(4)
        ru = np.asarray(Image.fromarray((rs.rand(im.height // 7 + 2, an // 7 + 2) * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC)).astype(np.float32) / 255
        rgb = np.asarray(im.convert('RGB')).astype(np.float32) * (0.93 + 0.14 * ru)[..., None]
        o = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).convert('RGBA')
        o.putalpha(im.getchannel('A'))
        M._cache[k] = M.con_sombra(o.rotate(c.get('rot', -3), expand=True, resample=Image.BICUBIC), 12, 20, 0.6)
    entrar(dst, M._cache[k], c['x'], c['y'], M.tramo(t, t0, t0 + 0.4), 'sube')


# ------------------------------------------------------------------ collage (el tablero entero, visto de lejos)
def capa_collage(dst, c, t, esc):
    t0, t1 = c['t0'], c['t1']
    if t < t0:
        return
    k = ('collage', id(c))
    if k not in M._cache:
        try:
            import json, os
            ix = json.load(open(os.path.join(M.MAT, 'indice.json'), encoding='utf-8'))
        except Exception:
            ix = {}
        claves = [m for m in c.get('materiales', []) if m in ix and not str(ix[m].get('archivo', '')).endswith('.mp4')][:9]
        x0, y0, x1, y1 = c['area']
        n = max(1, len(claves))
        cols = 2 if n <= 4 else 3
        filas = (n + cols - 1) // cols
        cw, ch = (x1 - x0) / cols, (y1 - y0) / filas
        lado = int(min(cw, ch) * 0.78)
        rnd = random.Random(21)
        piezas = []
        for i, m in enumerate(claves):
            foto = M.recortar_a(M.imagen(m), lado, int(lado * 0.82)).convert('RGBA')
            marco = Image.new('RGBA', (lado + 22, int(lado * 0.82) + 60), (240, 236, 226, 255))
            marco.paste(foto, (11, 11))
            dd = ImageDraw.Draw(marco)
            dd.ellipse([marco.width / 2 - 11, 20, marco.width / 2 + 11, 42], fill=(200, 26, 30, 255))
            im = M.con_sombra(marco.rotate(rnd.uniform(-7, 7), expand=True, resample=Image.BICUBIC), 8, 12, 0.6)
            cx = x0 + (i % cols + 0.5) * cw + rnd.uniform(-cw * 0.08, cw * 0.08)
            cy = y0 + (i // cols + 0.5) * ch + rnd.uniform(-ch * 0.08, ch * 0.08)
            piezas.append((im, cx, cy))
        M._cache[k] = piezas
    piezas = M._cache[k]
    for i, (im, cx, cy) in enumerate(piezas):
        ti = t0 + (t1 - t0) * 0.7 * i / max(1, len(piezas))
        entrar(dst, im, cx, cy, M.tramo(t, ti, ti + 0.22), 'pop')
    if len(piezas) >= 2:
        # el hilo que las une todas, de chincheta a chincheta
        uh = M.suave(M.tramo(t, t0 + (t1 - t0) * 0.5, t1))
        if uh > 0:
            d = ImageDraw.Draw(dst, 'RGBA')
            pts = [(cx, cy - im.height * 0.34) for im, cx, cy in piezas]
            total = int((len(pts) - 1) * 20 * uh)
            linea = []
            for j in range(total + 1):
                s, f = divmod(j, 20)
                if s >= len(pts) - 1:
                    break
                (ax, ay), (bx, by) = pts[s], pts[s + 1]
                linea.append((ax + (bx - ax) * f / 20, ay + (by - ay) * f / 20 + 30 * 4 * (f / 20) * (1 - f / 20)))
            if len(linea) > 1:
                d.line(linea, fill=(196, 22, 28, 255), width=4)
    # la ficha del que falta, en el centro
    uq = M.tramo(t, t1, t1 + 0.3)
    if uq > 0 and c.get('pregunta', True):
        kq = ('collage-q', id(c))
        if kq not in M._cache:
            x0, y0, x1, y1 = c['area']
            lado = int(min(x1 - x0, y1 - y0) * 0.26)
            p = Image.new('RGBA', (lado, int(lado * 1.18)), (250, 248, 242, 255))
            ImageDraw.Draw(p).text((lado / 2, lado * 0.56), '?', font=M.fuente('bold', lado * 0.7), fill=(60, 56, 56, 255), anchor='mm')
            M._cache[kq] = M.con_sombra(p.rotate(-4, expand=True, resample=Image.BICUBIC), 10, 16, 0.7)
        x0, y0, x1, y1 = c['area']
        entrar(dst, M._cache[kq], (x0 + x1) / 2, (y0 + y1) / 2, uq, 'pop')


# ------------------------------------------------------------------ ficha de registro
def capa_registro(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    campos = [str(x) for x in c.get('campos', []) if str(x).strip()][:5]
    an = int(c['ancho'])
    pad = int(an * 0.06)
    fo = M.fuente('semi', c.get('cuerpo', 46))
    paso = int(fo.size * 2.0)
    cab = int(fo.size * 1.5)
    alto = pad * 2 + cab + paso * max(1, len(campos))
    k = ('registro', id(c))
    if k not in M._cache:
        im = hoja(an, alto, (250, 248, 242), 10, 17)
        d = ImageDraw.Draw(im)
        titulo = (c.get('titulo') or 'REGISTRO').upper()
        d.text((pad, pad + cab * 0.3), titulo, font=fuente_que_quepa('maquina', titulo, an - 2 * pad, fo.size * 0.6), fill=GRIS + (255,), anchor='lm')
        d.line([pad, pad + cab * 0.72, an - pad, pad + cab * 0.72], fill=(60, 56, 56, 255), width=3)
        M._cache[k] = im
    cuadro = M._cache[k].copy()
    d = ImageDraw.Draw(cuadro)
    ts = c.get('t_campos') or [t0 + 0.3 + 0.35 * i for i in range(len(campos))]
    resaltar, rojo = c.get('resaltar', 0), c.get('rojo', -1)
    for i, txt in enumerate(campos):
        u = M.tramo(t, ts[i] - 0.05, ts[i] + 0.2)
        y = pad + cab + paso * i
        d.line([pad, y + paso - 6, an - pad, y + paso - 6], fill=(206, 200, 188, 255), width=2)
        if u <= 0:
            continue
        f2 = fuente_que_quepa('semi', txt.upper(), an - 2 * pad - 10, fo.size)
        w = f2.getlength(txt.upper())
        if i == resaltar:
            marcador(d, pad, y + paso * 0.2, pad + w + 10, y + paso * 0.2 + f2.size * 1.15, AMARILLO + (255,), M.suave(M.tramo(t, ts[i] + 0.15, ts[i] + 0.5)))
        # entra aclarándose desde el color del papel (con alfa, la letra dejaría ver el fondo a través de la ficha)
        col = ROJO if i == rojo else TINTA
        col = tuple(int(250 + (v - 250) * u) for v in col)
        d.text((pad + 4, y + paso * 0.2 + f2.size * 0.58), txt.upper(), font=f2, fill=col + (255,), anchor='lm')
    entrar(dst, M.con_sombra(cuadro, 10, 16, 0.55), c['x'], c['y'], M.tramo(t, t0, t0 + 0.35), 'sube')


# ------------------------------------------------------------------ lista de casillas
def capa_casillas(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    items = [str(x) for x in c.get('items', []) if str(x).strip()][:5]
    an = int(c['ancho'])
    pad = int(an * 0.06)
    fo = M.fuente('bebas', c.get('cuerpo', 62))
    paso = int(fo.size * 1.5)
    titulo = (c.get('titulo') or '').upper()
    cab = int(fo.size * 1.1) if titulo else 0
    alto = pad * 2 + cab + paso * max(1, len(items))
    k = ('casillas', id(c))
    if k not in M._cache:
        im = hoja(an, alto, (250, 248, 242), 10, 23)
        d = ImageDraw.Draw(im)
        if titulo:
            d.text((pad, pad + cab * 0.36), titulo, font=fuente_que_quepa('maquina', titulo, an - 2 * pad, fo.size * 0.5), fill=GRIS + (255,), anchor='lm')
            d.line([pad, pad + cab * 0.82, an - pad, pad + cab * 0.82], fill=(60, 56, 56, 255), width=3)
        lado = int(fo.size * 0.78)
        for i, txt in enumerate(items):
            y = pad + cab + paso * i + paso / 2
            d.rectangle([pad, y - lado / 2, pad + lado, y + lado / 2], outline=TINTA + (255,), width=4)
            d.text((pad + lado + fo.size * 0.4, y + 3), txt.upper(), font=fuente_que_quepa('bebas', txt.upper(), an - 2 * pad - lado - fo.size * 0.5, fo.size), fill=TINTA + (255,), anchor='lm')
        M._cache[k] = im
    cuadro = M._cache[k].copy()
    d = ImageDraw.Draw(cuadro)
    ts = c.get('t_items') or [t0 + 0.4 + 0.45 * i for i in range(len(items))]
    lado = int(fo.size * 0.78)
    for i in range(len(items)):
        u = M.tramo(t, ts[i], ts[i] + 0.16)
        if u <= 0:
            continue
        y = pad + cab + paso * i + paso / 2
        a, b, e = (pad + lado * 0.16, y), (pad + lado * 0.42, y + lado * 0.3), (pad + lado * 1.12, y - lado * 0.55)
        if u < 0.45:
            f = u / 0.45
            d.line([a, (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)], fill=ROJO + (255,), width=max(6, lado // 6))
        else:
            f = (u - 0.45) / 0.55
            d.line([a, b, (b[0] + (e[0] - b[0]) * f, b[1] + (e[1] - b[1]) * f)], fill=ROJO + (255,), width=max(6, lado // 6), joint='curve')
    entrar(dst, M.con_sombra(cuadro, 10, 16, 0.55), c['x'], c['y'], M.tramo(t, t0, t0 + 0.35), 'sube')


# ------------------------------------------------------------------ pantalla de televisión
def capa_tele(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    an, al = int(c['ancho']), int(c.get('alto', c['ancho'] * 0.6))
    marco = max(14, int(an * 0.025))
    k = ('tele', id(c))
    if k not in M._cache:
        # la imagen algo mayor que la pantalla, para poder acercarla despacio sin que se vea el borde
        base = M.recortar_a(M.imagen(c['material']), int((an - 2 * marco) * 1.12), int((al - 2 * marco) * 1.12), tuple(c.get('foco', (0.5, 0.42))))
        rotulo = None
        txt = (c.get('rotulo') or '').upper()
        if txt:
            fo = fuente_que_quepa('bebas', txt, (an - 2 * marco) * 0.8, al * 0.085)
            rotulo = Image.new('RGBA', (int(fo.getlength(txt) + fo.size * 0.9), int(fo.size * 1.35)), ROJO + (255,))
            ImageDraw.Draw(rotulo).text((rotulo.width / 2, rotulo.height / 2 + 2), txt, font=fo, fill=(255, 255, 255, 255), anchor='mm')
        # las líneas del tubo y un brillo en diagonal: lo que hace que parezca una pantalla
        rayas = Image.new('RGBA', (an - 2 * marco, al - 2 * marco), (0, 0, 0, 0))
        dr = ImageDraw.Draw(rayas)
        for y in range(0, rayas.height, 4):
            dr.line([0, y, rayas.width, y], fill=(0, 0, 0, 34), width=1)
        dr.polygon([(rayas.width * 0.55, 0), (rayas.width * 0.78, 0), (rayas.width * 0.42, rayas.height), (rayas.width * 0.19, rayas.height)], fill=(255, 255, 255, 16))
        M._cache[k] = (base, rotulo, rayas)
    base, rotulo, rayas = M._cache[k]
    z = 1 + 0.1 * M.tramo(t, esc['inicio'], esc['fin'])
    w, h = an - 2 * marco, al - 2 * marco
    rw, rh = int(w * 1.12 / z), int(h * 1.12 / z)
    x0, y0 = (base.width - rw) // 2, (base.height - rh) // 2
    pantalla = base.crop((x0, y0, x0 + rw, y0 + rh)).resize((w, h), Image.BILINEAR).convert('RGBA')
    pantalla.alpha_composite(rayas)
    if rotulo is not None:
        ur = M.sale(M.tramo(t, t0 + 0.35, t0 + 0.65))
        if ur > 0:
            pantalla.alpha_composite(rotulo, (int(-rotulo.width * (1 - ur)), h - rotulo.height - int(h * 0.07)))
    caja = Image.new('RGBA', (an, al), (0, 0, 0, 0))
    ImageDraw.Draw(caja).rounded_rectangle([0, 0, an - 1, al - 1], marco * 1.4, fill=(18, 18, 22, 255), outline=(64, 64, 72, 255), width=3)
    caja.alpha_composite(M.esquinas_redondas(pantalla, int(marco * 0.7)), (marco, marco))
    entrar(dst, M.con_sombra(caja, 14, 22, 0.65), c['x'], c['y'], M.tramo(t, t0, t0 + 0.4), 'pop')


# ------------------------------------------------------------------ cita entre comillas
def capa_cita(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('cita', id(c))
    if k not in M._cache:
        an = int(c['ancho'])
        pad = int(an * 0.07)
        fo = M.fuente('serif-cursiva', c.get('cuerpo', 58))
        lineas = envolver(' '.join(c['lineas']), fo, an - 2 * pad - int(fo.size * 0.6))[:6]
        autor = (c.get('autor') or '').upper()
        pie = int(fo.size * 1.3) if autor else 0
        alto = pad * 2 + int(fo.size * 0.9) + int(len(lineas) * fo.size * 1.3) + pie
        im = hoja(an, alto, (250, 247, 238), 10, 29)
        d = ImageDraw.Draw(im)
        d.text((pad * 0.7, pad * 0.2), '“', font=M.fuente('serif-negra', fo.size * 2.6), fill=ROJO + (255,))
        y = pad + fo.size * 0.9
        for l in lineas:
            d.text((pad + fo.size * 0.5, y), l, font=fo, fill=TINTA + (255,))
            y += fo.size * 1.3
        if autor:
            d.line([pad + fo.size * 0.5, y + fo.size * 0.25, pad + fo.size * 2.2, y + fo.size * 0.25], fill=ROJO + (255,), width=4)
            d.text((pad + fo.size * 0.5, y + fo.size * 0.78), autor, font=fuente_que_quepa('bebas', autor, an - 2 * pad, fo.size * 0.74), fill=GRIS + (255,), anchor='lm')
        M._cache[k] = M.con_sombra(im.rotate(c.get('rot', -1.5), expand=True, resample=Image.BICUBIC), 10, 18, 0.55)
    entrar(dst, M._cache[k], c['x'], c['y'], M.tramo(t, t0, t0 + 0.4), 'sube')


# ------------------------------------------------------------------ montón que crece con la cifra
def capa_monton(dst, c, t, esc):
    t0, t1 = c['t0'], c['t1']
    if t < t0:
        return
    an, al = int(c['ancho']), int(c['alto'])
    k = ('monton', id(c))
    if k not in M._cache:
        bw, bh = max(40, an // 5), max(16, an // 12)
        cols, filas = an // bw, al // bh
        im = Image.new('RGBA', (cols * bw, filas * bh), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        rnd = random.Random(8)
        c1, c2 = tuple(c.get('color', (176, 158, 204))), (226, 218, 238)
        for j in range(filas):
            for i in range(cols):
                x, y = i * bw + rnd.randint(-2, 2), j * bh
                d.rectangle([x + 1, y + 1, x + bw - 2, y + bh - 1], fill=c1 + (255,), outline=(96, 84, 122, 255), width=1)
                d.rectangle([x + bw * 0.14, y + bh * 0.26, x + bw * 0.86, y + bh * 0.76], outline=c2 + (255,), width=1)
                d.ellipse([x + bw * 0.42, y + bh * 0.22, x + bw * 0.58, y + bh * 0.8], fill=c2 + (255,))
        # la luz viene de arriba: el montón se oscurece hacia abajo
        som = np.linspace(1.0, 0.62, im.height, dtype=np.float32)[:, None, None]
        rgb = np.asarray(im.convert('RGB')).astype(np.float32) * som
        o = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).convert('RGBA')
        o.putalpha(im.getchannel('A'))
        M._cache[k] = (o, bh)
    im, bh = M._cache[k]
    u = 1 - (1 - M.tramo(t, t0, t1)) ** 2
    filas = max(1, int(round(im.height / bh * (0.08 + 0.92 * u))))
    trozo = im.crop((0, im.height - filas * bh, im.width, im.height))
    x, yb = c['x'], c['y']
    ImageDraw.Draw(dst, 'RGBA').ellipse([x - im.width * 0.62, yb - 18, x + im.width * 0.62, yb + 26], fill=(0, 0, 0, 110))
    M.pegar(dst, trozo, x - im.width / 2, yb - trozo.height, M.clamp(M.tramo(t, t0, t0 + 0.2) * 2))
