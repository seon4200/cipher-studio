# PIEZAS DE LOS DOS VIDEOS DE REFERENCIA DE JOHN (19-11-2026): el tablero de corcho y el expediente sobre la mesa.
#
# John paso dos videos («de estos videos debes sacar») y pidio unos 40 planos mas. Se miraron enteros, a dos
# fotogramas por segundo, para SACAR REGLAS (docs/DETECTIVE-REGLAS-PLANOS.md): no se copia ninguna imagen, ni
# logotipo, ni texto de esos videos. Lo que salio son PIEZAS que se repiten y se combinan:
#
#   tablero   · la foto del lugar apagada detras (el corcho nunca va desnudo) · hilos en las esquinas · piezas
#               vecinas que asoman por los bordes · banda que cae de golpe (roja, negra, verde, blanca) · placa de
#               maquina de escribir con chincheta · tarjeta con icono en la esquina de la foto · calendario en tira ·
#               escalera con salto · insignia redonda con numero · documentos apilados · tarjeta «?» colgada de un hilo
#   expediente· cabecera con punto rojo · pildoras · foto en blanco y negro con cinta · pie de pantalla · fila de
#               fichas de mes · cartel · tarjeta de entidad
#
# Aqui esta el DIBUJO de cada pieza. Que piezas lleva cada plano lo dice recetas2.py.
# Igual que planos.py: no se importa `motor`; el motor llama a registrar(su modulo).
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops
import planos as P1
import iconos as IC

M = None
ROJO = (200, 26, 32)
TINTA = (28, 26, 30)
PAPEL = (246, 243, 234)
GRIS = (110, 108, 112)
VERDE = (38, 122, 78)
AZUL = (30, 44, 84)
AMARILLO = (255, 222, 70)
ESTILOS_BANDA = {'roja': ((200, 26, 32), (255, 255, 255)), 'negra': ((24, 24, 26), (236, 232, 222)),
                 'verde': ((38, 122, 78), (255, 255, 255)), 'blanca': ((246, 244, 238), (26, 24, 24)),
                 'mostaza': ((222, 178, 60), (26, 24, 24))}
# las capas que llevan una foto: si la foto falta, el motor las quita (quitar_faltantes)
CON_MATERIAL = ('lugar', 'foto-cinta', 'cartel')


def registrar(motor):
    global M
    M = motor
    M.CAPAS.update({'lugar': capa_lugar, 'hilos': capa_hilos, 'vecinos': capa_vecinos, 'banda': capa_banda,
                    'placa': capa_placa, 'pildora': capa_pildora, 'icono-tarjeta': capa_icono_tarjeta,
                    'calendario-tira': capa_calendario_tira, 'ascenso': capa_ascenso, 'insignia': capa_insignia,
                    'pila-docs': capa_pila_docs, 'incognita': capa_incognita, 'cabecera': capa_cabecera,
                    'fichas-mes': capa_fichas_mes, 'cartel': capa_cartel, 'pie': capa_pie, 'entidad': capa_entidad,
                    'foto-cinta': capa_foto_cinta, 'subrayado': capa_subrayado, 'cifra-roja': capa_cifra_roja,
                    'numero-gigante': capa_numero_gigante, 'paneo': capa_paneo})


# ------------------------------------------------------------------ ayudas
def chincheta(im, cx, cy, r=11):
    d = ImageDraw.Draw(im)
    d.ellipse([cx - r + 3, cy - r + 5, cx + r + 3, cy + r + 5], fill=(0, 0, 0, 110))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(200, 26, 30, 255))
    d.ellipse([cx - r * 0.5, cy - r * 0.65, cx + r * 0.1, cy - r * 0.05], fill=(255, 140, 140, 255))


def cinta(w=130, h=36, semilla=1):
    """Un trozo de cinta de carrocero, algo traslucida."""
    rs = np.random.RandomState(semilla)
    a = np.zeros((h, w, 4), np.float32)
    a[..., :3] = np.array([232, 210, 132], np.float32) * (0.94 + 0.1 * rs.rand(h, 1, 1))
    a[..., 3] = 205
    a[:, :3, 3] *= rs.rand(h, 3) > 0.35        # los extremos, cortados a mano
    a[:, -3:, 3] *= rs.rand(h, 3) > 0.35
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')


def poner_cinta(im, cx, cy, rot=-6, w=130, semilla=1):
    c = cinta(w, max(26, int(w * 0.27)), semilla).rotate(rot, expand=True, resample=Image.BICUBIC)
    im.alpha_composite(c, (int(cx - c.width / 2), int(cy - c.height / 2)))


def mono_espaciado(d, x, y, txt, fo, color, esp=0.16, anchor='l'):
    """Texto de maquina con las letras algo separadas (como las etiquetas pequeñas del expediente)."""
    ancho = sum(fo.getlength(ch) + fo.size * esp for ch in txt)
    if anchor == 'm':
        x -= ancho / 2
    elif anchor == 'r':
        x -= ancho
    for ch in txt:
        d.text((x, y), ch, font=fo, fill=color, anchor='lm')
        x += fo.getlength(ch) + fo.size * esp
    return ancho


def ancho_espaciado(txt, fo, esp=0.16):
    return sum(fo.getlength(ch) + fo.size * esp for ch in txt)


def hay(material):
    """La foto esta de verdad en el material (el indice la nombra y se puede abrir)."""
    try:
        return bool(material) and M.imagen(material) is not None
    except Exception:
        return False


# ------------------------------------------------------------------ la foto del lugar, apagada, detras de todo
def capa_lugar(dst, c, t, esc):
    """REGLA (ref. tablero): el corcho nunca va desnudo. Detras de las piezas va una foto grande (el lugar; si la
    escena solo tiene una foto, esa misma ampliada) apagada, tirando al color del corcho y con los bordes fundidos.
    Se acerca muy despacio todo el rato."""
    k = ('lugar', id(c))
    if k not in M._cache:
        x0, y0, x1, y1 = c.get('area', (0, 0, M.W, M.H))
        w, h = int(x1 - x0), int(y1 - y0)
        g = 1.10
        im = M.recortar_a(M.imagen(c['material']), int(w * g), int(h * g), tuple(c.get('foco', (0.5, 0.45))))
        im = ImageEnhance.Color(im).enhance(1 - c.get('desat', 0.4))
        im = ImageEnhance.Brightness(im).enhance(1 - c.get('oscuro', 0.5))
        if c.get('desenfoque', 2.5):
            im = im.filter(ImageFilter.GaussianBlur(c.get('desenfoque', 2.5)))
        im = Image.blend(im, Image.new('RGB', im.size, tuple(c.get('tinte', (92, 58, 28)))), c.get('tinte_fuerza', 0.2))
        mask = Image.new('L', (w, h), 0)
        b = int(min(w, h) * c.get('borde', 0.1))
        ImageDraw.Draw(mask).rectangle([b, b, w - b, h - b], fill=int(255 * c.get('alfa', 0.92)))
        mask = mask.filter(ImageFilter.GaussianBlur(b * 0.6))
        M._cache[k] = (im, mask, (int(x0), int(y0), w, h))
    im, mask, (x0, y0, w, h) = M._cache[k]
    f = 1 + c.get('acerca', 0.07) * M.tramo(t, esc['inicio'], esc['fin'])
    cw, ch = im.width / f, im.height / f
    bx, by = (im.width - cw) / 2, (im.height - ch) / 2
    dst.paste(im.resize((w, h), Image.BILINEAR, box=(bx, by, bx + cw, by + ch)), (x0, y0), mask)


# ------------------------------------------------------------------ paso de camara de una pieza a la de al lado
def capa_paneo(dst, c, t, esc):
    """REGLA (ref. tablero): entre dos fichas hermanas la camara NO corta: se desliza de lado por el mismo tablero,
    y mientras mira a una, la otra asoma por el borde. Las piezas de dentro (`capas`) se colocan en un lienzo mas
    ancho que el cuadro; la vista arranca en x=0 y en `t` barre `dx` pixeles con estela. El corcho se mueve con ellas."""
    dx = int(c['dx'])
    k = ('paneo', id(c))
    if k not in M._cache:
        base = M.piel(c.get('piel', 'corcho')).convert('RGB')
        ancho = M.W + dx
        fondo = Image.new('RGB', (ancho, M.H))
        x, espejo = 0, False
        while x < ancho:                    # el corcho, repetido en espejo para que no se note la junta
            fondo.paste(base.transpose(Image.FLIP_LEFT_RIGHT) if espejo else base, (x, 0))
            x += M.W
            espejo = not espejo
        if hay(c.get('material')):          # y la foto del lugar, apagada, a todo lo ancho
            lug = M.recortar_a(M.imagen(c['material']), ancho, M.H, (0.5, 0.45))
            lug = ImageEnhance.Brightness(ImageEnhance.Color(lug).enhance(0.6)).enhance(0.45).filter(ImageFilter.GaussianBlur(3))
            lug = Image.blend(lug, Image.new('RGB', lug.size, (92, 58, 28)), 0.2)
            m = Image.new('L', (ancho, M.H), 0)
            b = int(M.H * 0.08)
            ImageDraw.Draw(m).rectangle([b, b, ancho - b, M.H - b], fill=235)
            fondo.paste(lug, (0, 0), m.filter(ImageFilter.GaussianBlur(b * 0.6)))
        M._cache[k] = fondo
    u = M.suave(M.tramo(t, c['t'], c['t'] + c.get('dura', 0.34)))
    off = int(dx * u)
    lienzo = M._cache[k].convert('RGBA')
    for h in c['capas']:
        M.CAPAS[h['tipo']](lienzo, h, t, esc)
    vista = lienzo.crop((off, 0, off + M.W, M.H))
    if 0.02 < u < 0.98:                     # la estela del barrido: se emborrona solo a lo ancho
        n = 1 + int(26 * math.sin(math.pi * u))
        vista = vista.resize((max(8, M.W // n), M.H), Image.BILINEAR).resize((M.W, M.H), Image.BILINEAR)
    dst.paste(vista.convert('RGB'), (0, 0))


# ------------------------------------------------------------------ hilos que cruzan las esquinas
def capa_hilos(dst, c, t, esc):
    tramos = c.get('tramos') or [((M.W * 0.56, -20), (M.W + 20, M.H * 0.15)), ((-20, M.H * 0.83), (M.W * 0.3, M.H + 20))]
    d = ImageDraw.Draw(dst, 'RGBA')
    t0 = c.get('t', esc['inicio'] - 1)          # por defecto ya estan tendidos cuando empieza la escena
    for i, ((ax, ay), (bx, by)) in enumerate(tramos):
        u = M.suave(M.tramo(t, t0 + 0.1 * i, t0 + 0.1 * i + c.get('dura', 0.35)))
        if u <= 0:
            continue
        ex, ey = ax + (bx - ax) * u, ay + (by - ay) * u
        d.line([ax + 2, ay + 5, ex + 2, ey + 5], fill=(0, 0, 0, 80), width=5)
        d.line([ax, ay, ex, ey], fill=(196, 22, 28, 255), width=4)


# ------------------------------------------------------------------ las piezas vecinas, que asoman por los bordes
def capa_vecinos(dst, c, t, esc):
    """REGLA (ref. tablero): el video entero es UN tablero y la camara va de una zona a otra, asi que por los
    bordes asoman trozos de las piezas de al lado. Aqui cada escena va suelta: se le ponen vecinas de atrezo
    (hojas, y fotos de otras escenas si las hay), cortadas por el borde y algo apagadas."""
    k = ('vecinos', id(c))
    if k not in M._cache:
        piezas = []
        rnd = random.Random(c.get('semilla', 5))
        for i, v in enumerate(c.get('piezas', [])):
            lado = v.get('lado', 'abajo')
            an = int(v.get('ancho', 300))
            mat = v.get('material')
            if mat and hay(mat):
                foto = M.recortar_a(M.imagen(mat), an, int(an * 0.8)).convert('RGBA')
                p = Image.new('RGBA', (an + 20, int(an * 0.8) + 20), (244, 242, 236, 255))
                p.paste(foto, (10, 10))
            elif v.get('texto'):
                p = imagen_banda(v['texto'], v.get('estilo', 'roja'), v.get('cuerpo', 90), an + 80, 7 + i)
            else:
                p = P1.hoja(an, int(an * 0.72), (244, 241, 232), 6, 50 + i)
                dd = ImageDraw.Draw(p)
                for j in range(5):
                    yy = an * 0.14 + j * an * 0.1
                    dd.line([an * 0.08, yy, an * (0.9 - 0.25 * rnd.random()), yy], fill=(176, 172, 164, 255), width=4)
            p = ImageEnhance.Brightness(p.convert('RGB')).enhance(0.72).convert('RGBA')
            p = M.con_sombra(p, 8, 12, 0.6).rotate(v.get('rot', rnd.uniform(-5, 5)), expand=True, resample=Image.BICUBIC)
            p = p.filter(ImageFilter.GaussianBlur(1.2))
            asoma = v.get('asoma', 110)
            pos = v.get('pos', 0.5)
            if lado == 'abajo':
                xy = (M.W * pos - p.width / 2, M.H - asoma - 40)
            elif lado == 'arriba':
                xy = (M.W * pos - p.width / 2, asoma + 40 - p.height)
            elif lado == 'izq':
                xy = (asoma + 40 - p.width, M.H * pos - p.height / 2)
            else:
                xy = (M.W - asoma - 40, M.H * pos - p.height / 2)
            piezas.append((p, xy))
        M._cache[k] = piezas
    for p, (x, y) in M._cache[k]:
        M.pegar(dst, p, x, y)


# ------------------------------------------------------------------ banda que cae de golpe
def imagen_banda(texto, estilo='roja', cuerpo=120, max_ancho=None, semilla=3, fuente='bebas', clave=None):
    lineas = [l.strip() for l in str(texto).upper().split(chr(10)) if l.strip()] or ['']
    fondo, tinta = ESTILOS_BANDA.get(estilo, ESTILOS_BANDA['roja'])
    max_ancho = max_ancho or (M.ANCHO_TEXTO + 60)
    fo = min((P1.fuente_que_quepa(fuente, l, max_ancho - cuerpo * 0.7, cuerpo, 26) for l in lineas), key=lambda f: f.size)
    cu = fo.size
    anchos = [fo.getlength(l) for l in lineas]
    w, h = int(max(anchos) + cu * 0.7), int(cu * 1.14 * len(lineas) + cu * 0.16)
    p = M.papel_rasgado(w, h, fondo, 11 + semilla, diente=0.05 if estilo == 'blanca' else 0.03, textura=0.05)
    d = ImageDraw.Draw(p)
    claves = set(M.norm(x) for x in (clave or []))
    y = cu * 0.08 + cu * 1.14 / 2
    for l, a in zip(lineas, anchos):
        x = (w - a) / 2
        for palabra in l.split(' '):
            col = tinta
            if M.norm(palabra) in claves:
                col = ROJO if estilo in ('blanca', 'mostaza') else AMARILLO
            d.text((x, y + cu * 0.04), palabra, font=fo, fill=col + (255,), anchor='lm')
            x += fo.getlength(palabra + ' ')
        y += cu * 1.14
    return p


def capa_banda(dst, c, t, esc):
    """Una banda de papel con letra grande que llega de golpe y entera (las tiras de `texto` se escriben palabra
    a palabra; esta es un manotazo). Estilos: roja, negra, verde, blanca, mostaza."""
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('banda', id(c))
    if k not in M._cache:
        im = imagen_banda(c['texto'], c.get('estilo', 'roja'), c.get('cuerpo', 120), c.get('max_ancho'), c.get('semilla', 3),
                          c.get('fuente', 'bebas'), c.get('clave'))
        im = M.con_sombra(im, 8, 12, 0.6)
        if c.get('rot'):
            im = im.rotate(c['rot'], expand=True, resample=Image.BICUBIC)
        M._cache[k] = im
    im = M._cache[k]
    x, y = c['x'], c['y']
    if c.get('alinear') == 'izq':
        x = x + im.width / 2 - 44
    elif c.get('alinear') == 'der':
        x = x - im.width / 2 + 44
    entra = c.get('entra', 'cae')
    u = M.tramo(t, t0, t0 + c.get('dura', 0.16 if entra == 'cae' else 0.28))
    if entra in ('izq', 'der'):
        M.pegar_centro(dst, im, x + (-1 if entra == 'izq' else 1) * (1 - M.sale(u)) * 520, y, M.clamp(u * 2.5))
    else:
        P1.entrar(dst, im, x, y, u, 'cae' if entra == 'cae' else 'pop')


# ------------------------------------------------------------------ placa de maquina de escribir (nombre · cargo)
def capa_placa(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('placa', id(c))
    if k not in M._cache:
        txt = str(c['texto']).upper()
        fo = P1.fuente_que_quepa('maquina', txt, c.get('max_ancho', 620), c.get('cuerpo', 30), 16)
        w, h = int(fo.getlength(txt) + fo.size * 1.4), int(fo.size * 1.8)
        oscura = c.get('estilo', 'oscura') == 'oscura'
        p = M.papel_rasgado(w, h, (40, 37, 36) if oscura else (240, 236, 226), 23, diente=0.04, textura=0.06)
        ImageDraw.Draw(p).text((w / 2, h / 2 + 1), txt, font=fo, fill=((232, 226, 210) if oscura else (40, 36, 34)) + (255,), anchor='mm')
        p = M.con_sombra(p, 5, 7, 0.55)
        if c.get('pin', True):
            chincheta(p, p.width * c.get('pin_x', 0.5), 26 + 3, 9)
        M._cache[k] = p.rotate(c.get('rot', -2), expand=True, resample=Image.BICUBIC)
    im = M._cache[k]
    x = c['x']
    if c.get('alinear') == 'izq':
        x = x + im.width / 2 - 26
    P1.entrar(dst, im, x, c['y'], M.tramo(t, t0, t0 + 0.2), 'pop')


# ------------------------------------------------------------------ pildora (etiqueta pequeña del expediente)
def capa_pildora(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('pildora', id(c))
    if k not in M._cache:
        txt = str(c['texto']).upper()
        cu = c.get('cuerpo', 26)
        fo = M.fuente('maquina', cu)
        tope = c.get('max_ancho', 560)
        while ancho_espaciado(txt, fo) + fo.size * 1.5 > tope and fo.size > 14:
            fo = M.fuente('maquina', fo.size - 1)
        w, h = int(ancho_espaciado(txt, fo) + fo.size * 1.5), int(fo.size * 2.0)
        fondo = {'negra': (26, 26, 28), 'roja': (196, 30, 36), 'blanca': (248, 246, 240)}.get(c.get('estilo', 'negra'), (26, 26, 28))
        im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([0, 0, w - 1, h - 1], 3, fill=fondo + (255,))
        mono_espaciado(d, fo.size * 0.75, h / 2 + 1, txt, fo, ((30, 28, 28) if c.get('estilo') == 'blanca' else (255, 255, 255)) + (255,))
        im = M.con_sombra(im, 3, 4, 0.4)
        if c.get('rot'):
            im = im.rotate(c['rot'], expand=True, resample=Image.BICUBIC)
        M._cache[k] = im
    im = M._cache[k]
    u = M.sale(M.tramo(t, t0, t0 + 0.22))
    x, y = c['x'], c['y']
    al = c.get('alinear', 'izq')
    x0 = x - 15 if al == 'izq' else (x - im.width + 15 if al == 'der' else x - im.width / 2)
    # se despliega de izquierda a derecha, como una etiqueta que se imprime
    trozo = im.crop((0, 0, max(2, int(im.width * u)), im.height))
    M.pegar(dst, trozo, x0, y - im.height / 2)


# ------------------------------------------------------------------ tarjeta con icono (el «logo» de la ficha)
def imagen_icono_tarjeta(nombre, lado=150, color=AZUL, cinta_arriba=False, semilla=41):
    ic = IC.icono(nombre, int(lado * 0.6), tuple(color), 1.9)
    if ic is None:
        return None
    card = P1.hoja(lado, lado, (250, 249, 245), int(lado * 0.12), semilla)
    card.alpha_composite(ic, ((lado - ic.width) // 2, (lado - ic.height) // 2))
    card = M.con_sombra(card, 6, 9, 0.55)
    if cinta_arriba:
        poner_cinta(card, card.width / 2, 33 + 4, -5, int(lado * 0.6), semilla)
    else:
        chincheta(card, card.width / 2, 33 + 12, 9)
    return card


def capa_icono_tarjeta(dst, c, t, esc):
    """REGLA DE JOHN (12-11): el icono acompaña a la foto, no la sustituye. En la referencia cada ficha lleva una
    tarjetita con el logotipo de la institucion clavada en la esquina: aqui va el icono que eligio el director."""
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('icono-tarjeta', id(c))
    if k not in M._cache:
        im = imagen_icono_tarjeta(c.get('icono'), int(c.get('lado', 150)), tuple(c.get('color', AZUL)), bool(c.get('cinta')))
        M._cache[k] = im.rotate(c.get('rot', 5), expand=True, resample=Image.BICUBIC) if im is not None else None
    if M._cache[k] is not None:
        P1.entrar(dst, M._cache[k], c['x'], c['y'], M.tramo(t, t0, t0 + 0.22), 'pop')


# ------------------------------------------------------------------ calendario en tira (del dia de salida al de llegada)
def capa_calendario_tira(dst, c, t, esc):
    t0, t1 = c['t0'], c['t1']
    if t < t0:
        return
    n = max(3, min(16, int(c.get('n', 14)) + 1))       # casillas: del dia de salida al de llegada, los dos incluidos
    d0 = int(c.get('d0', 1))
    an = int(c['ancho'])
    pad = int(an * 0.035)
    celda = (an - 2 * pad) / n
    cab = int(max(40, celda * 0.8)) if c.get('cabecera') else int(pad * 0.6)
    alto = int(cab + celda * 1.9 + pad)
    cyc, hc = cab + celda * 0.95, celda * 0.86          # centro y media altura de las casillas
    k = ('caltira', id(c))
    if k not in M._cache:
        im = P1.hoja(an, alto, PAPEL, 8, 13)
        d = ImageDraw.Draw(im)
        if c.get('cabecera'):
            mono_espaciado(d, pad, cab * 0.55, str(c['cabecera']).upper(), M.fuente('maquina', min(34, int(cab * 0.5))), GRIS + (255,), 0.1)
        fo = M.fuente('bebas', int(celda * 0.82))
        for i in range(n):
            cx, cy = pad + (i + 0.5) * celda, cyc
            caja = [cx - celda * 0.46, cy - hc, cx + celda * 0.46, cy + hc]
            if i == 0:
                d.rectangle(caja, fill=(244, 206, 72, 255))
            if i == n - 1:
                d.rectangle(caja, fill=ROJO + (255,))
            d.text((cx, cy + 3), str((d0 + i - 1) % 31 + 1), font=fo, fill=((255, 255, 255) if i == n - 1 else TINTA) + (255,), anchor='mm')
        M._cache[k] = im
    cuadro = M._cache[k].copy()
    d = ImageDraw.Draw(cuadro)
    medios = n - 2
    for j in range(medios):
        ti = t0 + 0.3 + (t1 - t0 - 0.3) * (j / max(1, medios)) ** 1.15
        u = M.tramo(t, ti, ti + 0.09)
        if u <= 0:
            break
        cx, cy = pad + (j + 1.5) * celda, cyc
        r = celda * 0.36
        g = max(5, int(celda * 0.11))
        d.line([cx - r, cy - hc * 0.8, cx - r + 2 * r * u, cy - hc * 0.8 + 1.6 * hc * u], fill=ROJO + (255,), width=g)
        if u >= 1:
            d.line([cx + r, cy - hc * 0.8, cx - r, cy + hc * 0.8], fill=ROJO + (255,), width=g)
    im = M.con_sombra(cuadro, 9, 14, 0.55)
    if c.get('rot'):
        im = im.rotate(c['rot'], expand=True, resample=Image.BILINEAR)
    P1.entrar(dst, im, c['x'], c['y'], M.tramo(t, t0, t0 + 0.3), 'sube')


# ------------------------------------------------------------------ ascenso: la escalera con la persona que salta de golpe
def capa_ascenso(dst, c, t, esc):
    """REGLA (ref. tablero): un ascenso se cuenta con una escalera y la cara de la persona en un circulo, que
    empieza abajo y salta al ultimo peldaño por un arco de puntos."""
    t0, ts = c['t0'], c['t_salto']
    if t < t0:
        return
    n = int(c.get('n', 5))
    x0, yb, an, al = c['x0'], c['y0'], c['ancho'], c['alto']
    paso = an / n
    d = ImageDraw.Draw(dst, 'RGBA')
    fo = M.fuente('bebas', max(26, int(paso * 0.32)))
    alt = lambda i: al * (0.2 + 0.8 * (i + 1) / n)
    for i in range(n):
        ti = t0 + 0.07 * i
        u = M.sale(M.tramo(t, ti, ti + 0.22))
        if u <= 0:
            continue
        h = alt(i) * u
        ultimo = i == n - 1
        d.rectangle([x0 + i * paso + 6, yb - h + 8, x0 + (i + 1) * paso + 2, yb + 8], fill=(0, 0, 0, 90))
        d.rectangle([x0 + i * paso, yb - h, x0 + (i + 1) * paso - 6, yb], fill=(38, 122, 78, 255) if ultimo else (236, 232, 222, 255),
                    outline=(40, 38, 40, 255), width=2)
        if u > 0.9:
            d.text((x0 + (i + 0.5) * paso - 3, yb - h + fo.size * 0.8), str(i + 1), font=fo,
                   fill=(255, 255, 255, 255) if ultimo else (150, 146, 138, 255), anchor='mm')
    r = int(c.get('radio', paso * 0.44))
    k = ('ascenso-av', id(c))
    if k not in M._cache:
        lado = 2 * r
        av = Image.new('RGBA', (lado + 16, lado + 16), (0, 0, 0, 0))
        da = ImageDraw.Draw(av)
        da.ellipse([0, 0, lado + 15, lado + 15], fill=(250, 248, 242, 255))
        if hay(c.get('material')):
            foto = M.recortar_a(M.imagen(c['material']), lado, lado, tuple(c.get('foco', (0.5, 0.36)))).convert('RGBA')
        else:
            foto = Image.new('RGBA', (lado, lado), (58, 66, 84, 255))
            ic = IC.icono(c.get('icono') or 'user', int(lado * 0.62), (236, 236, 240), 2.0) or IC.icono('user', int(lado * 0.62), (236, 236, 240), 2.0)
            if ic is not None:
                foto.alpha_composite(ic, ((lado - ic.width) // 2, (lado - ic.height) // 2))
        m = Image.new('L', (lado, lado), 0)
        ImageDraw.Draw(m).ellipse([0, 0, lado - 1, lado - 1], fill=255)
        av.paste(foto, (8, 8), m)
        M._cache[k] = M.con_sombra(av, 5, 7, 0.55)
    av = M._cache[k]
    A = (x0 + 0.5 * paso - 3, yb - alt(0) - r * 0.95)
    B = (x0 + (n - 0.5) * paso - 3, yb - alt(n - 1) - r * 0.95)
    ua = M.tramo(t, t0 + 0.3, t0 + 0.52)
    if ua <= 0:
        return
    us = M.suave(M.tramo(t, ts, ts + 0.5))
    arco = c.get('arco', al * 0.42)

    def punto(f):
        return A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f - arco * 4 * f * (1 - f)
    if us > 0:
        N = 40
        for j in range(int(N * us)):
            if j % 2 == 0:
                d.line([punto(j / N), punto((j + 1) / N)], fill=ROJO + (255,), width=7)
    px, py = punto(us)
    P1.entrar(dst, av, px, py, ua, 'pop')


# ------------------------------------------------------------------ insignia redonda con un numero
def capa_insignia(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('insignia', id(c))
    if k not in M._cache:
        r = int(c.get('radio', 150))
        S = 2
        im = Image.new('RGBA', (2 * r * S, 2 * r * S), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        col = tuple(c.get('color', ROJO))
        d.ellipse([0, 0, 2 * r * S - 1, 2 * r * S - 1], fill=col + (255,))
        d.ellipse([r * S * 0.09, r * S * 0.09, 2 * r * S - r * S * 0.09, 2 * r * S - r * S * 0.09], outline=(255, 255, 255, 60), width=max(2, int(r * S * 0.03)))
        txt = str(c['texto'])
        fo = P1.fuente_que_quepa('bebas', txt, r * S * 1.5, r * S * 1.5)
        d.text((r * S, r * S + fo.size * 0.05), txt, font=fo, fill=(255, 255, 255, 255), anchor='mm')
        M._cache[k] = M.con_sombra(im.resize((2 * r, 2 * r), Image.LANCZOS), 8, 12, 0.6)
    P1.entrar(dst, M._cache[k], c['x'], c['y'], M.tramo(t, t0, t0 + 0.18), 'cae')


def capa_numero_gigante(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('numero-gigante', id(c))
    if k not in M._cache:
        txt = str(c['texto'])
        fo = M.fuente(c.get('fuente', 'bold'), c.get('cuerpo', 640))
        w, h = int(fo.getlength(txt) + 60), int(fo.size * 1.1)
        im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((w / 2, h / 2), txt, font=fo, fill=tuple(c.get('color', (244, 240, 230))) + (255,), anchor='mm')
        M._cache[k] = M.con_sombra(im, 16, 24, 0.8)
    P1.entrar(dst, M._cache[k], c['x'], c['y'], M.tramo(t, t0, t0 + 0.2), 'cae')


# ------------------------------------------------------------------ documentos con membrete, apilados
def doc_membrete(w, h, titulo, sub='', icono=None, semilla=5, firma=True):
    p = M.papel_rasgado(w, h, (250, 249, 244), 41 + semilla, diente=0.004, textura=0.03)
    d = ImageDraw.Draw(p)
    m = int(w * 0.075)
    lado = int(w * 0.17)
    ic = IC.icono(icono, lado, (52, 96, 70), 1.8) if icono else None
    if ic is not None:
        p.alpha_composite(ic, (m, m))
    else:                                    # sin icono: un sello redondo de membrete, sin letras
        d.ellipse([m, m, m + lado, m + lado], outline=(52, 96, 70, 255), width=max(3, lado // 14))
        d.ellipse([m + lado * 0.22, m + lado * 0.22, m + lado * 0.78, m + lado * 0.78], outline=(52, 96, 70, 255), width=max(2, lado // 20))
    x = m + lado + int(w * 0.035)
    ft = P1.fuente_que_quepa('bebas', titulo.upper(), w - x - m, w * 0.15)
    d.text((x, m + ft.size * 0.5), titulo.upper(), font=ft, fill=TINTA + (255,), anchor='lm')
    if sub:
        fs = M.fuente('maquina', max(15, int(w * 0.036)))
        for j, l in enumerate(P1.envolver(sub.upper(), fs, w - x - m)[:2]):
            d.text((x, m + ft.size * 1.05 + fs.size * (0.7 + 1.25 * j)), l, font=fs, fill=GRIS + (255,), anchor='lm')
    y = m + lado + w * 0.11
    rnd = random.Random(semilla)
    g = max(3, int(w * 0.009))
    while y < h - m - (h * 0.13 if firma else 0):
        largo = (w - 2 * m) * (1 if rnd.random() > 0.22 else rnd.uniform(0.5, 0.85))
        d.line([m, y, m + largo, y], fill=(172, 168, 160, 255), width=g)
        y += w * 0.055
    if firma:
        pts = [(w * 0.6 + i * w * 0.032, h - m - h * 0.04 + math.sin(i * 1.7) * h * 0.02) for i in range(9)]
        d.line(pts, fill=(40, 60, 150, 255), width=g, joint='curve')
    return p


def capa_pila_docs(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    n = max(1, min(4, int(c.get('n', 2))))
    k = ('pila-docs', id(c))
    if k not in M._cache:
        w, h = int(c['ancho']), int(c.get('alto', c['ancho'] * 1.12))
        piezas = []
        for i in range(n):                      # el primero queda debajo; el ultimo, encima y entero
            p = doc_membrete(w, h, c.get('titulo', 'DOCUMENTO'), c.get('sub', ''), c.get('icono'), semilla=i, firma=c.get('firma', True))
            p = M.con_sombra(p, 9, 14, 0.5)
            if i == n - 1:
                chincheta(p, p.width / 2, 51 + 14, 10)
            atras = n - 1 - i
            p = p.rotate(c.get('rot', -2) + [0, 6, -5, 9][atras], expand=True, resample=Image.BICUBIC)
            piezas.append((p, atras * w * 0.13, -atras * h * 0.045))
        M._cache[k] = piezas
    for i, (p, dx, dy) in enumerate(M._cache[k]):
        ti = t0 + 0.14 * i
        P1.entrar(dst, p, c['x'] + dx, c['y'] + dy, M.tramo(t, ti, ti + 0.3), 'sube')


# ------------------------------------------------------------------ la tarjeta «?» colgada de un hilo
def capa_incognita(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    an = int(c.get('ancho', 420))
    k = ('incognita', id(c))
    if k not in M._cache:
        al = int(an * 1.08)
        p = P1.hoja(an, al, (246, 244, 238), 6, 61, 0.03)
        ImageDraw.Draw(p).text((an / 2, al * 0.52), str(c.get('signo', '?')), font=M.fuente('bold', an * 0.62), fill=(54, 50, 50, 255), anchor='mm')
        p = M.con_sombra(p, 10, 16, 0.65)
        chincheta(p, p.width / 2, 58 + 16, 11)
        M._cache[k] = p.rotate(c.get('rot', -3), expand=True, resample=Image.BICUBIC)
    im = M._cache[k]
    x, y = c['x'], c['y']
    uh = M.suave(M.tramo(t, t0, t0 + 0.22))
    if uh > 0 and c.get('hilo', True):
        d = ImageDraw.Draw(dst, 'RGBA')
        ax, ay = x + an * 0.32, -20
        bx, by = x, y - im.height / 2 + 80
        d.line([ax + 2, ay + 4, ax + (bx - ax) * uh + 2, ay + (by - ay) * uh + 4], fill=(0, 0, 0, 80), width=5)
        d.line([ax, ay, ax + (bx - ax) * uh, ay + (by - ay) * uh], fill=(196, 22, 28, 255), width=4)
    P1.entrar(dst, im, x, y, M.tramo(t, t0 + 0.12, t0 + 0.3), 'cae')


# ------------------------------------------------------------------ cabecera de la lamina del expediente
def capa_cabecera(dst, c, t, esc):
    """REGLA (ref. expediente): todas las laminas llevan arriba la misma linea -- un punto rojo, el asunto en letra
    de maquina y una regla fina --. Es lo que hace que parezcan hojas del mismo archivo."""
    k = ('cabecera', id(c))
    if k not in M._cache:
        x0, x1 = c.get('x0', 90), c.get('x1', M.W - 150)
        w = int(x1 - x0)
        col = (236, 234, 228) if c.get('clara') else (70, 66, 64)
        im = Image.new('RGBA', (w, 64), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.ellipse([2, 14, 16, 28], fill=(206, 34, 40, 255))
        fo = M.fuente('maquina', c.get('cuerpo', 22))
        txt = str(c.get('texto', '')).upper()
        while ancho_espaciado(txt, fo, 0.22) > w - 40 and len(txt) > 8:
            txt = txt[:-2]
        mono_espaciado(d, 30, 22, txt, fo, col + (255,), 0.22)
        d.line([0, 50, w, 50], fill=col + (170,), width=2)
        M._cache[k] = (im, int(x0))
    im, x0 = M._cache[k]
    M.pegar(dst, im, x0, c.get('y', 190))


# ------------------------------------------------------------------ fila de fichas (los meses, los pasos, las partes)
def capa_fichas_mes(dst, c, t, esc):
    items = [str(x) for x in c.get('items', []) if str(x).strip()][:6]
    if not items:
        return
    t0, t1 = c['t0'], c['t1']
    n = len(items)
    an = c['ancho']
    paso = an / n
    cw = int(min(paso * 0.88, c.get('lado', 9999)))
    ch = int(cw * 1.12)
    for i, txt in enumerate(items):
        ti = t0 + (t1 - t0) * i / max(1, n - 1) if n > 1 else t0
        u = M.tramo(t, ti, ti + 0.2)
        if u <= 0:
            continue
        k = ('fichas-mes', id(c), i)
        if k not in M._cache:
            p = P1.hoja(cw, ch, (250, 249, 245), 5, 70 + i)
            d = ImageDraw.Draw(p)
            d.rectangle([0, 0, cw, ch * 0.3], fill=ROJO + (255,))
            d.rounded_rectangle([0, 0, cw - 1, ch - 1], 5, outline=(60, 56, 56, 255), width=3)
            fo = P1.fuente_que_quepa('bebas', txt.upper(), cw * 0.86, ch * 0.24)
            d.text((cw / 2, ch * 0.16), txt.upper(), font=fo, fill=(255, 255, 255, 255), anchor='mm')
            nombre = (c.get('iconos') or [None] * 9)[i] if c.get('iconos') else c.get('icono')
            ic = IC.icono(nombre, int(cw * 0.5), TINTA, 2.0) if nombre else None
            if ic is not None:
                p.alpha_composite(ic, ((cw - ic.width) // 2, int(ch * 0.65 - ic.height / 2)))
            else:
                simbolo = str(c.get('simbolo') or (i + 1 if c.get('numeros') else '$$$'))
                fs = P1.fuente_que_quepa('bold', simbolo, cw * 0.8, ch * 0.3)
                d.text((cw / 2, ch * 0.66), simbolo, font=fs, fill=TINTA + (255,), anchor='mm')
            M._cache[k] = M.con_sombra(p, 5, 8, 0.5)
        P1.entrar(dst, M._cache[k], c['x'] - an / 2 + (i + 0.5) * paso, c['y'], u, 'pop')


# ------------------------------------------------------------------ cartel (una hoja con cabecera, imagen y pie)
def capa_cartel(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('cartel', id(c))
    if k not in M._cache:
        an = int(c['ancho'])
        pad = int(an * 0.075)
        cab, pie, nota = str(c.get('cabecera', '')).upper(), str(c.get('pie', '')).upper(), str(c.get('nota', '')).upper()
        fc = M.fuente('bold', int(an * 0.105))
        while ancho_espaciado(cab, fc, 0.14) > an - 2 * pad and fc.size > 24:
            fc = M.fuente('bold', fc.size - 2)
        hf = int(an * 0.62)
        fp = P1.fuente_que_quepa('bold', pie, an - 2 * pad, an * 0.07) if pie else None
        fn = M.fuente('maquina', max(15, int(an * 0.03)))
        alto = int(pad + fc.size * 1.5 + hf + (fp.size * 1.9 if fp else 0) + (fn.size * 2.2 if nota else 0) + pad * 0.7)
        im = P1.hoja(an, alto, (238, 230, 208), 4, 37, 0.05)
        d = ImageDraw.Draw(im)
        y = pad + fc.size * 0.6
        mono_espaciado(d, an / 2, y, cab, fc, TINTA + (255,), 0.14, 'm')
        y = int(pad + fc.size * 1.5)
        foto = ImageEnhance.Contrast(M.recortar_a(M.imagen(c['material']), an - 2 * pad, hf, tuple(c.get('foco', (0.5, 0.42))))).enhance(1.06)
        im.paste(foto, (pad, y))
        d.rectangle([pad, y, an - pad, y + hf], outline=(60, 54, 48, 255), width=3)
        y += hf
        if fp:
            d.text((an / 2, y + fp.size * 1.0), pie, font=fp, fill=TINTA + (255,), anchor='mm')
            y += fp.size * 1.9
        if nota:
            mono_espaciado(d, an / 2, y + fn.size * 0.9, P1.envolver(nota, fn, (an - 2 * pad) * 0.8)[0], fn, GRIS + (255,), 0.14, 'm')
        im = M.con_sombra(im, 12, 18, 0.6)
        M._cache[k] = im.rotate(c.get('rot', -2), expand=True, resample=Image.BICUBIC)
    P1.entrar(dst, M._cache[k], c['x'], c['y'], M.tramo(t, t0, t0 + 0.2), 'cae')


# ------------------------------------------------------------------ pie de pantalla (quien habla y donde)
def capa_pie(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('pie', id(c))
    if k not in M._cache:
        an = int(c['ancho'])
        titulo, nota = str(c.get('titulo', '')).upper(), str(c.get('nota', '')).upper()
        ft = P1.fuente_que_quepa('bold', titulo, an - 30, c.get('cuerpo', 34))
        fn = M.fuente('maquina', c.get('cuerpo_nota', 19))
        lineas = P1.envolver(nota, fn, (an - 30) / 1.16)[:2] if nota else []
        h = int(ft.size * 1.4 + len(lineas) * fn.size * 1.5 + 10)
        col = (240, 238, 232) if c.get('clara') else TINTA
        gris = (190, 192, 204) if c.get('clara') else GRIS
        im = Image.new('RGBA', (an, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rectangle([0, 4, 6, h - 6], fill=(206, 34, 40, 255))
        d.text((22, ft.size * 0.7), titulo, font=ft, fill=col + (255,), anchor='lm')
        for j, l in enumerate(lineas):
            mono_espaciado(d, 22, ft.size * 1.4 + fn.size * (0.7 + 1.5 * j), l, fn, gris + (255,), 0.16)
        M._cache[k] = im
    u = M.sale(M.tramo(t, t0, t0 + 0.25))
    im = M._cache[k]
    M.pegar(dst, im.crop((0, 0, max(2, int(im.width * u)), im.height)), c['x'], c['y'])


# ------------------------------------------------------------------ tarjeta de entidad (un nombre con su icono)
def capa_entidad(dst, c, t, esc):
    """REGLA (ref. expediente): una empresa, un fondo o una institucion se presentan con su tarjeta pegada con
    cinta. Sin logotipos (no son nuestros): el icono de la escena y el nombre."""
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('entidad', id(c))
    if k not in M._cache:
        an = int(c['ancho'])
        nombre = str(c['nombre'])
        ic = IC.icono(c.get('icono'), int(an * 0.2), AZUL, 1.9) if c.get('icono') else None
        fo = P1.fuente_que_quepa('semi', nombre, an * (0.66 if ic is not None else 0.84), an * 0.13)
        al = int(max(an * 0.36, fo.size * 2.4))
        p = P1.hoja(an, al, (250, 249, 245), 6, 81)
        d = ImageDraw.Draw(p)
        x = an * 0.08
        if ic is not None:
            p.alpha_composite(ic, (int(x), int((al - ic.height) / 2)))
            x += ic.width + an * 0.05
        d.text((x, al * 0.47), nombre, font=fo, fill=AZUL + (255,), anchor='lm')
        w = fo.getlength(nombre)
        d.line([x, al * 0.47 + fo.size * 0.72, x + w * 0.42, al * 0.47 + fo.size * 0.72], fill=(206, 34, 40, 255), width=max(4, int(fo.size * 0.09)))
        p = M.con_sombra(p, 7, 11, 0.5)
        poner_cinta(p, p.width / 2, 40 + 4, -4, int(an * 0.3), 3)
        M._cache[k] = p.rotate(c.get('rot', -1.5), expand=True, resample=Image.BICUBIC)
    im = M._cache[k]
    x = c['x'] + (im.width / 2 - 40 if c.get('alinear') == 'izq' else 0)
    P1.entrar(dst, im, x, c['y'], M.tramo(t, t0, t0 + 0.25), 'pop')


# ------------------------------------------------------------------ foto en blanco y negro pegada con cinta
def capa_foto_cinta(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('foto-cinta', id(c))
    w, h = int(c['ancho']), int(c.get('alto', c['ancho'] * 1.15))
    if k not in M._cache:
        # la foto con sobra, para que se mueva despacio dentro del papel (`M.foto_viva`); lo demas no cambia y se guarda
        foto = M.recortar_a(M.imagen(c['material']), int(round(w * (1 + M.VIVA_MAX))), int(round(h * (1 + M.VIVA_MAX))), tuple(c.get('foco', (0.5, 0.4))))
        if c.get('bn', True):
            foto = ImageEnhance.Contrast(ImageEnhance.Color(foto).enhance(0.0)).enhance(1.12)
        pie = str(c.get('pie', '')).upper()
        bajo = int(max(46, w * 0.16)) if pie else 14
        papel = Image.new('RGBA', (w + 28, h + 14 + bajo), (244, 242, 236, 255))
        if pie:
            fo = M.fuente('maquina', max(14, int(w * 0.055)))
            while ancho_espaciado(pie, fo, 0.12) > w and fo.size > 12:
                fo = M.fuente('maquina', fo.size - 1)
            mono_espaciado(ImageDraw.Draw(papel), papel.width / 2, h + 14 + bajo * 0.5, pie, fo, (70, 66, 64, 255), 0.12, 'm')
        entera = M.con_sombra(papel, 8, 12, 0.55)
        encima = Image.new('RGBA', entera.size, (0, 0, 0, 0))      # la cinta o la chincheta, que van sobre la foto
        if c.get('chincheta'):
            chincheta(encima, encima.width / 2, 44 + 16, 10)
        else:
            poner_cinta(encima, encima.width / 2, 44 + 6, c.get('rot_cinta', -7), int(w * 0.42), 2)
        M._cache[k] = (foto, papel, encima)
    foto, papel, encima = M._cache[k]
    p = papel.copy()
    p.paste(M.foto_viva(foto, w, h, t, t0, tuple(c.get('foco', (0.5, 0.4))), M.sentido_de(c, esc)), (14, 14))
    p = M.con_sombra_fija(('foto-cinta-sombra', id(c)), p, 8, 12, 0.55)
    p.alpha_composite(encima)
    P1.entrar(dst, p.rotate(c.get('rot', 4), expand=True, resample=Image.BILINEAR), c['x'], c['y'], M.tramo(t, t0, t0 + 0.25), c.get('entra', 'pop'))


# ------------------------------------------------------------------ frase a maquina con una parte subrayada
def capa_subrayado(dst, c, t, esc):
    """Una frase en letra de maquina sobre su tarjeta, con las palabras clave pasadas con rotulador amarillo
    cuando la voz las dice (como la linea resaltada de la ficha de registro, pero la frase entera)."""
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('subrayado', id(c))
    if k not in M._cache:
        an = int(c['ancho'])
        pad = int(an * 0.07)
        fo = M.fuente('maquina', c.get('cuerpo', 44))
        lineas = P1.envolver(str(c['texto']), fo, an - 2 * pad)[:6]
        cab = str(c.get('cabecera', '')).upper()
        alto_cab = int(fo.size * 1.3) if cab else 0
        alto = int(pad * 2 + alto_cab + len(lineas) * fo.size * 1.55)
        im = P1.hoja(an, alto, (250, 249, 245), 8, 91)
        d = ImageDraw.Draw(im)
        if cab:
            mono_espaciado(d, pad, pad + fo.size * 0.3, cab, M.fuente('maquina', max(15, int(fo.size * 0.5))), (196, 30, 36, 255), 0.16)
            d.line([pad, pad + alto_cab * 0.8, an - pad, pad + alto_cab * 0.8], fill=(200, 196, 188, 255), width=2)
        d.rectangle([0, 0, 7, alto], fill=(196, 30, 36, 255))
        claves = set(M.norm(x) for x in c.get('clave', []))
        marcas, y = [], pad + alto_cab + fo.size * 0.2
        for l in lineas:
            x = pad
            for w_ in l.split():
                a = fo.getlength(w_)
                if M.norm(w_) in claves:
                    marcas.append((x, y, a))
                x += a + fo.getlength(' ')
            y += fo.size * 1.55
        M._cache[k] = (im, lineas, marcas, fo, pad, alto_cab)
    im, lineas, marcas, fo, pad, alto_cab = M._cache[k]
    cuadro = im.copy()
    d = ImageDraw.Draw(cuadro)
    tm = c.get('t_marca', t0 + 0.5)
    um = M.suave(M.tramo(t, tm, tm + 0.35))
    for (x, y, a) in marcas:
        P1.marcador(d, x - 4, y - 2, x + a + 4, y + fo.size * 1.12, AMARILLO + (255,), um)
    y = pad + alto_cab + fo.size * 0.2
    for l in lineas:
        d.text((pad, y), l, font=fo, fill=TINTA + (255,))
        y += fo.size * 1.55
    im2 = M.con_sombra(cuadro, 9, 14, 0.5)
    if c.get('rot'):
        im2 = im2.rotate(c['rot'], expand=True, resample=Image.BILINEAR)
    P1.entrar(dst, im2, c['x'], c['y'], M.tramo(t, t0, t0 + 0.3), 'sube')


# ------------------------------------------------------------------ cifra roja grande con su leyenda pequeña
def capa_cifra_roja(dst, c, t, esc):
    """REGLA (ref. expediente): la cifra va enorme y roja, con el signo delante y la unidad debajo en letra de
    maquina pequeña. Sube contando hasta su valor en menos de un segundo."""
    t0, t1 = c['t0'], c['t1']
    if t < t0:
        return
    u = 1 - (1 - M.tramo(t, t0, t1)) ** 3
    v = c.get('desde', 0) + (c['hasta'] - c.get('desde', 0)) * u
    if float(c['hasta']) == int(c['hasta']):
        num = f"{int(round(v)):,}".replace(',', '.')
    else:
        num = f"{v:.1f}".replace('.', ',')
    txt = str(c.get('prefijo', '')) + num + str(c.get('sufijo', ''))
    final = str(c.get('prefijo', '')) + (f"{int(c['hasta']):,}".replace(',', '.') if float(c['hasta']) == int(c['hasta']) else f"{c['hasta']:.1f}".replace('.', ',')) + str(c.get('sufijo', ''))
    fo = P1.fuente_que_quepa('bold', final, c.get('max_ancho', 700), c.get('cuerpo', 190))
    col = tuple(c.get('color', (206, 30, 38)))
    k = ('cifra-roja', id(c), txt)
    if k not in M._cache:
        w, h = int(fo.getlength(final) + 40), int(fo.size * 1.3)
        im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((w - 20 if c.get('alinear') == 'der' else 20, h / 2), txt, font=fo, fill=col + (255,),
                                anchor='rm' if c.get('alinear') == 'der' else 'lm')
        M._cache[k] = im
    im = M._cache[k]
    x = c['x'] - (im.width - 20 if c.get('alinear') == 'der' else 20 if c.get('alinear') == 'izq' else im.width / 2)
    M.pegar(dst, im, x, c['y'] - im.height / 2, M.clamp(M.tramo(t, t0, t0 + 0.12) * 1.5))
    ley = str(c.get('leyenda', '')).upper()
    if ley:
        ul = M.tramo(t, t1 - 0.1, t1 + 0.15)
        if ul > 0:
            kk = ('cifra-roja-l', id(c))
            if kk not in M._cache:
                fl = M.fuente('maquina', c.get('cuerpo_leyenda', 28))
                wl = int(ancho_espaciado(ley, fl, 0.2) + 20)
                il = Image.new('RGBA', (wl, int(fl.size * 1.6)), (0, 0, 0, 0))
                mono_espaciado(ImageDraw.Draw(il), 4, il.height / 2, ley, fl, tuple(c.get('color_leyenda', (70, 66, 64))) + (255,), 0.2)
                M._cache[kk] = il
            il = M._cache[kk]
            xl = c['x'] - (il.width if c.get('alinear') == 'der' else 0 if c.get('alinear') == 'izq' else il.width / 2)
            M.pegar(dst, il, xl, c['y'] + fo.size * 0.62, ul)
