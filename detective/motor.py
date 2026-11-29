# MOTOR DE ESCENAS POR CAPAS (prueba fuera de CIPHER, 13-11-2026).
# Lee escenas.json (formato F0: cada escena es una lista de capas con sus tiempos) y dibuja cada
# escena en su propio .mp4; luego las pega y pone el audio. Cambiar una capa = volver a dibujar
# solo esa escena:   python motor.py            (todas)
#                    python motor.py E07 E12    (solo esas, y vuelve a pegar)
#                    python motor.py --hoja     (hoja de revision del video final)
import os, sys, json, math, random, subprocess, unicodedata, re, copy
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance, ImageChops

AQUI = os.path.dirname(os.path.abspath(__file__))
AQUI = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--proyecto=')), AQUI)   # otra carpeta de proyecto
MAT = os.path.join(AQUI, 'material')
SAL = os.path.join(AQUI, 'escenas')
CODIGO = os.path.dirname(os.path.abspath(__file__))   # tipografias y pieles viajan con el codigo, no con el proyecto
FU = os.path.join(CODIGO, 'fuentes')
# FORMATO (18-11-2026): --formato=vertical dibuja en 1080x1920. Se lee al importar porque W y H se usan en
# todo el modulo (y los procesos del Pool lo vuelven a importar con los mismos argumentos).
VERTICAL = '--formato=vertical' in sys.argv
W, H, FPS = (1080, 1920, 30) if VERTICAL else (1920, 1080, 30)
CX = 497 if VERTICAL else W / 2          # centro de composicion (en vertical, lejos de los botones de la app)
ANCHO_TEXTO = 800 if VERTICAL else W - 240   # ningun rotulo pasa de aqui: si no cabe, se encoge
# MOVIMIENTO DE CAMARA DE TODA ESCENA (20-11-2026; la regla esta en `cuadro` y en `plan_de_empuje`): cuanto se
# acerca como mucho, en cuantos segundos lleva dos tercios de eso y por debajo de cuanto no merece la pena.
EMPUJE_MAX, EMPUJE_TAU, EMPUJE_MIN = 0.04, 3.2, 0.006
# LO QUE LA APP DEJA VER (izquierda, arriba, derecha, abajo). En vertical son los margenes medidos sobre capturas
# (cabecera 170, pie 420, botones 150, izquierda 65), y la columna de botones empieza al 39 % de la altura. En
# horizontal no hay franjas: basta con que nada se salga del cuadro.
SEGURA = (65, 170, 930, 1500) if VERTICAL else (8, 8, W - 8, H - 8)
BOTONES_DESDE = 0.39 * H
ASOMA = 48        # hasta cuantos puntos por fuera de un margen se trata una pieza como «pegada al margen»
MAS_FUERA = 8     # ...y cuantos puntos mas, como mucho, la puede sacar el acercamiento
# El punto que la camara deja quieto si nada lo impide: el centro de lo que la app deja ver, no el del lienzo.
EMPUJE_PUNTO = (float(CX), (SEGURA[1] + SEGURA[3]) / 2)
LISO = (255, 0, 255, 255)        # un color que no usa ninguna pieza: sobre el se ve lo que pinta cada una
# Y CADA FOTO se acerca (o se aleja) despacio DENTRO de su marco: cuanto como mucho y a que ritmo (ver `foto_viva`).
VIVA_MAX, VIVA_TAU = 0.07, 3.0
ROJO = (226, 24, 36)
AMARILLO = (255, 214, 40)
FUENTES = {
    'bebas': os.path.join(FU, 'BebasNeue-Regular.ttf'),
    'fino': os.path.join(FU, 'Poppins-Light.ttf'),
    'normal': os.path.join(FU, 'Poppins-Regular.ttf'),
    'semi': os.path.join(FU, 'Poppins-SemiBold.ttf'),
    'bold': os.path.join(FU, 'Poppins-Bold.ttf'),
    'cursiva': os.path.join(FU, 'Poppins-BoldItalic.ttf'),
    'guion': os.path.join(FU, 'GreatVibes-Regular.ttf'),
    'times': 'C:/Windows/Fonts/times.ttf',
    'mano': os.path.join(FU, 'Caveat[wght].ttf'),
}
_fuentes = {}


def fuente(clave, cuerpo):
    k = (clave, int(round(cuerpo)))
    if k not in _fuentes:
        _fuentes[k] = ImageFont.truetype(FUENTES.get(clave, clave), k[1])
    return _fuentes[k]


def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v


def suave(u):
    u = clamp(u)
    return u * u * (3 - 2 * u)


def sale(u):
    u = clamp(u)
    return 1 - (1 - u) ** 3


def rebote(u):
    u = clamp(u)
    return 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2


def tramo(t, a, b):
    return clamp((t - a) / max(1e-6, b - a))


def con_alfa(im, a):
    if a >= 0.999:
        return im
    o = im.copy()
    o.putalpha(o.getchannel('A').point(lambda v: int(v * a)))
    return o


def pegar(dst, im, x, y, alfa=1.0):
    """Pega `im` con su esquina en (x, y), recortando lo que se salga."""
    if alfa <= 0.003:
        return
    if alfa < 0.999:
        im = con_alfa(im, alfa)
    x, y = int(round(x)), int(round(y))
    x0, y0 = max(x, 0), max(y, 0)
    x1, y1 = min(x + im.width, dst.width), min(y + im.height, dst.height)
    if x1 > x0 and y1 > y0:
        dst.alpha_composite(im, (x0, y0), (x0 - x, y0 - y, x1 - x, y1 - y))


def pegar_centro(dst, im, cx, cy, alfa=1.0):
    pegar(dst, im, cx - im.width / 2, cy - im.height / 2, alfa)


# ------------------------------------------------------------------ atrezzo
def papel_rasgado(w, h, color, semilla, diente=0.05, textura=0.08):
    rnd = random.Random(semilla)
    w, h = max(8, int(w)), max(8, int(h))
    k = 2
    m = Image.new('L', (w * k, h * k), 0)
    d = h * diente * k
    pts = []
    n = max(8, w // 20)
    nv = max(4, h // 20)
    for i in range(n + 1):
        pts.append((i / n * w * k, d + rnd.uniform(-d, d) * 0.9))
    for i in range(1, nv):
        pts.append((w * k - d * 0.5 + rnd.uniform(-d, d) * 0.5, i / nv * h * k))
    for i in range(n, -1, -1):
        pts.append((i / n * w * k, h * k - d + rnd.uniform(-d, d) * 0.9))
    for i in range(nv - 1, 0, -1):
        pts.append((d * 0.5 + rnd.uniform(-d, d) * 0.5, i / nv * h * k))
    ImageDraw.Draw(m).polygon(pts, fill=255)
    m = m.resize((w, h), Image.LANCZOS)
    rs = np.random.RandomState(semilla)
    ru = np.asarray(Image.fromarray((rs.rand(h // 6 + 2, w // 6 + 2) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
    base = np.zeros((h, w, 3), np.float32) + np.array(color, np.float32)
    base *= (1 - textura + 2 * textura * ru)[..., None]
    o = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).convert('RGBA')
    o.putalpha(m)
    return o


def con_sombra(im, desplaz=10, blur=14, fuerza=0.55):
    m = int(blur * 3 + desplaz)
    o = Image.new('RGBA', (im.width + 2 * m, im.height + 2 * m), (0, 0, 0, 0))
    a = Image.new('L', o.size, 0)
    a.paste(im.getchannel('A').point(lambda v: int(v * fuerza)), (m + desplaz // 3, m + desplaz))
    s = Image.new('RGBA', o.size, (0, 0, 0, 0))
    s.putalpha(a.filter(ImageFilter.GaussianBlur(blur)))
    o = Image.alpha_composite(o, s)
    o.alpha_composite(im, (m, m))
    return o


def esquinas_redondas(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    o = im.convert('RGBA')
    o.putalpha(ImageChops.multiply(o.getchannel('A'), m))
    return o


def marco_pincel(im, borde=16, semilla=3):
    rnd = random.Random(semilla)
    w, h = im.width + 2 * borde, im.height + 2 * borde
    o = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(o)
    for _ in range(4):
        j = lambda: rnd.uniform(-borde * 0.45, borde * 0.45)
        d.polygon([(borde / 2 + j(), borde / 2 + j()), (w - borde / 2 + j(), borde / 2 + j()),
                   (w - borde / 2 + j(), h - borde / 2 + j()), (borde / 2 + j(), h - borde / 2 + j())],
                  outline=(255, 255, 255, 255), width=max(3, borde // 3))
    o.alpha_composite(im.convert('RGBA'), (borde, borde))
    return o


def recortar_a(im, w, h, foco=(0.5, 0.42)):
    im = im.convert('RGB')
    k = max(w / im.width, h / im.height)
    r = im.resize((max(w, int(im.width * k + 0.999)), max(h, int(im.height * k + 0.999))), Image.LANCZOS)
    x = int(clamp(foco[0] * r.width - w / 2, 0, r.width - w))
    y = int(clamp(foco[1] * r.height - h / 2, 0, r.height - h))
    return r.crop((x, y, x + w, y + h))


def niebla(semilla, w, h, color=(232, 232, 236)):
    rs = np.random.RandomState(semilla)
    a = np.zeros((h, w), np.float32)
    for celdas, peso in ((5, 0.55), (12, 0.3), (30, 0.15)):
        r = rs.rand(celdas, max(2, celdas * w // h))
        a += peso * np.asarray(Image.fromarray((r * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
    a = np.clip((a - 0.3) * 2.0, 0, 1)
    o = Image.new('RGBA', (w, h), color + (255,))
    o.putalpha(Image.fromarray((a * 255).astype(np.uint8)))
    return o


# ------------------------------------------------------------------ material
_img = {}


def imagen(clave, recorte=False):
    k = (clave, recorte)
    if k in _img:
        return _img[k]
    ix = json.load(open(os.path.join(MAT, 'indice.json'), encoding='utf-8'))
    ruta = os.path.join(MAT, clave + '_rec.png') if recorte else os.path.join(MAT, ix[clave]['archivo'])
    if ruta.endswith('.mp4'):
        p = subprocess.run(['ffmpeg', '-v', 'error', '-ss', '2', '-i', ruta, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'],
                           capture_output=True)
        import io
        im = Image.open(io.BytesIO(p.stdout)).convert('RGBA')
    else:
        im = Image.open(ruta).convert('RGBA')
    _img[k] = im
    return im


class Video:
    def __init__(self, clave, desde=1.0):
        ix = json.load(open(os.path.join(MAT, 'indice.json'), encoding='utf-8'))
        ruta = os.path.join(MAT, ix[clave]['archivo'])
        self.p = subprocess.Popen(
            ['ffmpeg', '-v', 'error', '-stream_loop', '-1', '-ss', str(desde), '-i', ruta, '-vf',
             f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS}',
             '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
        self.ultimo = Image.new('RGB', (W, H))

    def siguiente(self):
        b = self.p.stdout.read(W * H * 3)
        if len(b) == W * H * 3:
            self.ultimo = Image.frombuffer('RGB', (W, H), b).copy()
        return self.ultimo

    def cerrar(self):
        try:
            self.p.stdout.close()
            self.p.kill()
        except Exception:
            pass


def zoom_centro(im, z, foco=(0.5, 0.5)):
    if abs(z - 1) < 0.002:
        return im
    bw, bh = im.width / z, im.height / z
    x0 = clamp(foco[0] * im.width - bw / 2, 0, im.width - bw)
    y0 = clamp(foco[1] * im.height - bh / 2, 0, im.height - bh)
    return im.resize((im.width, im.height), Image.BILINEAR, box=(x0, y0, x0 + bw, y0 + bh))


def zoom_fijo(im, z, punto):
    """Acerca la imagen z veces dejando `punto` (en puntos de la imagen) exactamente donde estaba."""
    if z <= 1:
        return im
    x0, y0 = punto[0] * (1 - 1 / z), punto[1] * (1 - 1 / z)
    return im.resize((im.width, im.height), Image.BILINEAR, box=(x0, y0, x0 + im.width / z, y0 + im.height / z))


# ------------------------------------------------------------------ pieles
_piel = {}
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
_r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
VINETA = np.clip(1.10 - 0.46 * _r ** 2.2, 0.22, 1.0)[..., None].astype(np.float32)


def piel(nombre):
    if nombre in _piel:
        return _piel[nombre]
    rs = np.random.RandomState(7)
    ruido = np.asarray(Image.fromarray((rs.rand(H // 3, W // 3) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32) / 255
    if nombre == 'pizarra':
        g = np.clip(1 - _r * 0.55, 0, 1)
        v = 30 + 34 * g + (ruido - 0.5) * 5
        arr = np.stack([v, v, v + 1], -1)
    elif nombre == 'crema':
        arr = np.zeros((H, W, 3), np.float32) + np.array([239, 231, 213], np.float32)
        arr *= (0.97 + 0.06 * ruido)[..., None]
        g = np.clip(1 - _r * 0.5, 0, 1)[..., None]
        arr = arr * (0.9 + 0.1 * g)
    elif nombre == 'drama':
        g = np.exp(-(((xx - W / 2) / (W * 0.55)) ** 2 + ((yy - H * 0.58) / (H * 0.65)) ** 2))
        arr = np.stack([10 + 58 * g ** 1.5, 6 + 4 * g, 8 + 5 * g], -1) + (ruido[..., None] - 0.5) * 6
    elif nombre == 'corcho':
        # tablero de detective: corcho oscuro con una lampara arriba (como la replica de Wikileaks)
        ruta = os.path.join(CODIGO, 'pieles', 'corcho.png')
        c = recortar_a(Image.open(ruta), W, H)
        c = ImageEnhance.Brightness(ImageEnhance.Color(c).enhance(0.75)).enhance(0.45)
        luz = np.exp(-(((xx - W / 2) / (W * 0.45)) ** 2 + ((yy - H * 0.05) / (H * 0.8)) ** 2))
        arr = np.asarray(c).astype(np.float32) * (0.35 + 1.45 * luz[..., None]) * np.array([1.12, 0.9, 0.7], np.float32)
    elif nombre.startswith('expediente'):
        # EXPEDIENTE (18-11-2026): una hoja sobre una mesa de madera. Aquí la mesa: vetas a lo largo y luz desde arriba.
        veta = np.asarray(Image.fromarray((rs.rand(H // 4, 5) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32) / 255
        luz = np.clip(1.18 - _r * 0.5, 0.5, 1.2)
        arr = (np.array([106, 68, 40], np.float32) * (0.74 + 0.48 * veta)[..., None] + (ruido[..., None] - 0.5) * 10) * luz[..., None]
    else:  # cine-rojo
        g = np.exp(-(((xx - W / 2) / (W * 0.6)) ** 2 + ((yy - H * 0.5) / (H * 0.7)) ** 2))
        arr = np.stack([40 + 120 * g, 8 + 10 * g, 12 + 12 * g], -1) + (ruido[..., None] - 0.5) * 8
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert('RGBA')
    if nombre == 'crema':
        d = ImageDraw.Draw(im, 'RGBA')
        for x in range(0, W, 48):
            d.line([x, 0, x, H], fill=(150, 120, 100, 22), width=1)
        for y in range(0, H, 48):
            d.line([0, y, W, y], fill=(150, 120, 100, 22), width=1)
        for (x, y, w, h, s, r) in ((-60, -40, 520, 150, 3, -6), (W - 420, H - 100, 560, 160, 5, 4), (W - 300, -50, 420, 120, 8, 8)):
            p = papel_rasgado(w, h, (28, 26, 26), s, diente=0.18, textura=0.12).rotate(r, expand=True, resample=Image.BICUBIC)
            im.alpha_composite(p, (x, y))
        d.rectangle([0, H - 46, 46, H], fill=(196, 58, 58, 255))
    if nombre.startswith('expediente'):
        # la hoja: blanca cuadriculada, o de otro color para «pasar de hoja» (azul, cartón, mostaza)
        papel, raya = {'expediente': ((244, 241, 232), (214, 222, 234)), 'expediente-azul': ((30, 42, 78), (46, 60, 100)),
                       'expediente-carton': ((202, 166, 114), (186, 150, 100)), 'expediente-mostaza': ((218, 174, 66), (200, 158, 54))}.get(nombre, ((244, 241, 232), (214, 222, 234)))
        mx, arriba = int(W * 0.035), int(H * 0.045)
        hoja = papel_rasgado(W - 2 * mx, H - arriba + 80, papel, 19, diente=0.0, textura=0.03)
        d = ImageDraw.Draw(hoja)
        for x in range(54, hoja.width, 54):
            d.line([x, 0, x, hoja.height], fill=raya + (255,), width=1)
        for y in range(54, hoja.height, 54):
            d.line([0, y, hoja.width, y], fill=raya + (255,), width=1)
        con = con_sombra(hoja, 10, 18, 0.6)
        margen = (con.width - hoja.width) // 2
        pegar(im, con, mx - margen, arriba - margen)
    _piel[nombre] = im
    return im


def ascuas(dst, t, alfa=1.0, n=50, color=(255, 110, 40)):
    d = ImageDraw.Draw(dst, 'RGBA')
    for i in range(n):
        r = random.Random(i * 7 + 1)
        x, y, v, rad, f = r.random(), r.random(), 0.02 + r.random() * 0.05, 1.5 + r.random() * 3, r.random() * 6.28
        py = ((y - v * t) % 1.0) * H
        px = x * W + math.sin(t * 0.9 + f) * 24
        a = int(190 * alfa * (0.5 + 0.5 * math.sin(t * 2.3 + f)))
        d.ellipse([px - rad, py - rad, px + rad, py + rad], fill=color + (a,))


# ------------------------------------------------------------------ tiempos de palabra
def norm(s):
    s = unicodedata.normalize('NFD', s.lower())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9%]', '', s)


_trans = None


def palabras_audio():
    global _trans
    if _trans is None:
        j = json.load(open(os.path.join(AQUI, 'transcripcion.json'), encoding='utf-8'))
        _trans = [(norm(w['word']), float(w['start'])) for s in j['segments'] for w in s['words']]
    return _trans


def tiempos(palabras, a, b):
    """Para cada palabra del rotulo, el segundo en que la voz la dice (dentro de [a, b])."""
    tr = palabras_audio()
    idx = [i for i, (_, t) in enumerate(tr) if a - 0.4 <= t <= b + 0.2]
    out, ptr, ultimo = [], (idx[0] if idx else 0), a + 0.05
    for p in palabras:
        n = norm(p)
        hallado = None
        for i in idx:
            if i >= ptr and n and (tr[i][0] == n or (len(n) > 3 and tr[i][0].startswith(n[:5]))):
                hallado = i
                break
        if hallado is not None:
            ultimo = tr[hallado][1]
            ptr = hallado + 1
        else:
            ultimo = ultimo + 0.12
        out.append(ultimo)
    return out


# ------------------------------------------------------------------ capas
_cache = {}


def capa_texto(dst, c, t, esc):
    lineas = c['lineas']
    clave = set(norm(x) for x in c.get('clave', []))
    cuerpos = c.get('cuerpos') or [c.get('cuerpo', 90)] * len(lineas)
    fuentes = c.get('fuentes') or [c.get('fuente', 'bebas')] * len(lineas)
    colores = c.get('colores') or [c.get('color', [255, 255, 255])] * len(lineas)
    if '_t' not in c:
        todas = [w for ln in lineas for w in ln.split()]
        ts = c.get('t_palabras') or tiempos(todas, esc['inicio'], esc['fin'])
        if c.get('t'):
            ts = [max(x, c['t']) for x in ts]
        c['_t'] = ts
    ts = c['_t']
    t_out = c.get('t_out')
    salida = 1.0 if not t_out else 1 - tramo(t, t_out, t_out + 0.18)
    if salida <= 0:
        return
    estado = []
    k = 0
    for ln in lineas:
        for _ in ln.split():
            estado.append(int(clamp((t - (ts[k] - 0.10)) / 0.14) * 8))
            k += 1
    if not any(estado):
        return
    key = (id(c), tuple(estado))
    if key not in _cache:
        _cache[key] = dibujar_texto(c, lineas, clave, cuerpos, fuentes, colores, estado)
    im, (ox, oy) = _cache[key]
    pegar(dst, im, ox, oy, salida)


def dibujar_texto(c, lineas, clave, cuerpos, fuentes, colores, estado):
    caja = c.get('caja')
    color_clave = tuple(c.get('color_clave', ROJO))
    inter = c.get('interlinea', 1.12)
    def medir(cuerpos):
        m = []
        for ln, cu, fu in zip(lineas, cuerpos, fuentes):
            fo = fuente(fu, cu)
            ws = ln.split()
            an = [fo.getlength(w) for w in ws]
            esp = fo.getlength(' ') * (1.0 if fu != 'bebas' else 0.9)
            m.append((fo, ws, an, esp, sum(an) + esp * (len(ws) - 1), cu))
        return m
    medidas = medir(cuerpos)
    # REGLA: un rotulo no se sale del cuadro. Si la linea mas larga no cabe, se encogen todas por igual.
    tope = c.get('max_ancho', ANCHO_TEXTO)
    # ...NI POR UN LADO (19-11, revision con videos reales). Un rotulo que no va en el centro del cuadro tiene menos
    # sitio: el que hay hasta el borde mas cercano. El contador junto al monton («90 MILLONES DE PERSONAS», en
    # horizontal) se salia por la derecha.
    if not c.get('rot'):
        cx0 = c.get('x', CX)
        sitio = (W - 30 - cx0) if c.get('alinear', 'centro') == 'izq' else 2 * min(cx0 - 30, W - 30 - cx0)
        if sitio > 160:
            tope = min(tope, sitio)
    if max(x[4] for x in medidas) > tope:
        f = tope / max(x[4] for x in medidas)
        cuerpos = [max(20, int(cu * f)) for cu in cuerpos]
        medidas = medir(cuerpos)
    alto = sum(cu * inter for (_, _, _, _, _, cu) in medidas)
    ancho = max(m[4] for m in medidas)
    pad = int(max(cuerpos) * 0.9)
    lw, lh = int(ancho + 2 * pad), int(alto + 2 * pad)
    capa = Image.new('RGBA', (lw, lh), (0, 0, 0, 0))
    fondo = Image.new('RGBA', (lw, lh), (0, 0, 0, 0))
    glow = Image.new('RGBA', (lw, lh), (0, 0, 0, 0))
    d, dg, df = ImageDraw.Draw(capa), ImageDraw.Draw(glow), ImageDraw.Draw(fondo)
    alin = c.get('alinear', 'centro')
    y = pad
    k = 0
    for li, (fo, ws, an, esp, tot, cu) in enumerate(medidas):
        x = pad + ((ancho - tot) / 2 if alin == 'centro' else 0)
        xs, visibles = [], []
        for w_, a_ in zip(ws, an):
            xs.append(x)
            visibles.append(estado[k] / 8)
            k += 1
            x += a_ + esp
        yc = y + cu * inter / 2
        vis_idx = [i for i, v in enumerate(visibles) if v > 0]
        if caja in ('roja', 'blanca', 'negra') and vis_idx:
            x0, x1 = xs[0] - cu * 0.28, xs[vis_idx[-1]] + an[vis_idx[-1]] + cu * 0.28
            h_ = cu * 1.18
            col = {'roja': ROJO, 'blanca': (248, 246, 240), 'negra': (14, 14, 14)}[caja]
            p = papel_rasgado(x1 - x0, h_, col, 11 + li, diente=0.06 if caja == 'blanca' else 0.02, textura=0.04)
            fondo.alpha_composite(p, (int(x0), int(yc - h_ / 2)))
        for i, (w_, a_) in enumerate(zip(ws, an)):
            v = visibles[i]
            if v <= 0:
                continue
            es_clave = norm(w_) in clave
            col = color_clave if es_clave else tuple(colores[li])
            if caja == 'roja':
                col = (255, 255, 255) if not es_clave else (255, 236, 120)
            if caja == 'blanca':
                col = color_clave if es_clave else (30, 26, 26)
            if caja == 'negra':
                col = AMARILLO if not es_clave else (255, 255, 255)
            dy = (1 - v) ** 2 * cu * 0.25
            if caja == 'pincel' and es_clave:
                p = papel_rasgado((a_ + cu * 0.4) * v + 4, cu * 1.15, (12, 10, 10), 31 + i, diente=0.16, textura=0.1)
                fondo.alpha_composite(p, (int(xs[i] - cu * 0.2), int(yc - cu * 0.58)))
            al = int(255 * v)
            d.text((xs[i], yc + dy), w_, font=fo, fill=col + (al,), anchor='lm')
            if c.get('brillo') and es_clave:
                dg.text((xs[i], yc + dy), w_, font=fo, fill=(col[0], int(col[1] * 0.5), int(col[2] * 0.5), al), anchor='lm')
        y += cu * inter
    base = fondo
    if caja in ('roja', 'blanca', 'negra'):
        # la tira de papel lleva sombra: sin ella, una tira blanca sobre papel crema no se ve
        s = Image.new('RGBA', fondo.size, (0, 0, 0, 0))
        s.putalpha(ImageChops.offset(fondo.getchannel('A'), 4, 8).filter(ImageFilter.GaussianBlur(9)).point(lambda v: int(v * 0.55)))
        base = Image.alpha_composite(s, fondo)
    if c.get('brillo'):
        g = glow.filter(ImageFilter.GaussianBlur(max(cuerpos) * 0.22))
        base = Image.alpha_composite(base, g)
        base = Image.alpha_composite(base, g)
    if c.get('sombra', caja is None):
        s = Image.new('RGBA', capa.size, (0, 0, 0, 0))
        s.putalpha(ImageChops.offset(capa.getchannel('A'), 3, 5).filter(ImageFilter.GaussianBlur(7)).point(lambda v: int(v * 0.8)))
        base = Image.alpha_composite(s, base)
    capa = Image.alpha_composite(base, capa)
    if c.get('rot'):
        capa = capa.rotate(c['rot'], expand=True, resample=Image.BICUBIC)
    cx = c.get('x', CX)
    cy = c.get('y', H / 2)
    if alin == 'izq':
        return capa, (cx - pad, cy - capa.height / 2)
    return capa, (cx - capa.width / 2, cy - capa.height / 2)


# LAS FOTOS NO SE QUEDAN QUIETAS (20-11-2026, John: «las imagenes deben tener algo de movimiento ligero, que no se
# queden quietas»). Cada foto clavada o pegada se acerca -o se aleja, una si y otra no- muy despacio DENTRO de su
# marco: el marco, la chincheta y los rotulos no se mueven de su sitio, asi que nada se sale de los margenes.
def foto_viva(grande, w, h, t, t0, foco=(0.5, 0.42), sentido=1):
    """`grande` (la foto con un (1 + VIVA_MAX) de sobra) a tamaño (w, h) en el segundo t. Como la camara: mas al
    principio y cada vez mas lento. La caja va en decimales, no a saltos de un punto: no tiembla."""
    k = VIVA_MAX * (1 - math.exp(-max(0.0, t - t0) / VIVA_TAU))
    f = 1 + (k if sentido > 0 else VIVA_MAX - k)
    bw, bh = grande.width / f, grande.height / f
    bx = clamp(foco[0] * grande.width - bw / 2, 0, grande.width - bw)
    by = clamp(foco[1] * grande.height - bh / 2, 0, grande.height - bh)
    return grande.resize((w, h), Image.BILINEAR, box=(bx, by, bx + bw, by + bh))


def sentido_de(c, esc):
    """Una foto se acerca y la siguiente de la escena se aleja: todas a la vez y al mismo lado parecia un efecto."""
    if '_sentido' not in c:
        esc['_vivas'] = esc.get('_vivas', 0) + 1
        c['_sentido'] = 1 if esc['_vivas'] % 2 else -1
    return c['_sentido']


def con_sombra_fija(clave, im, desplaz=10, blur=14, fuerza=0.55):
    """Como `con_sombra`, para una pieza que se arma en cada fotograma: la sombra solo depende de la silueta, que no
    cambia, y se calcula una vez (el desenfoque es lo caro)."""
    m = int(blur * 3 + desplaz)
    if clave not in _cache:
        a = Image.new('L', (im.width + 2 * m, im.height + 2 * m), 0)
        a.paste(im.getchannel('A').point(lambda v: int(v * fuerza)), (m + desplaz // 3, m + desplaz))
        s = Image.new('RGBA', a.size, (0, 0, 0, 0))
        s.putalpha(a.filter(ImageFilter.GaussianBlur(blur)))
        _cache[clave] = s
    o = _cache[clave].copy()
    o.alpha_composite(im, (m, m))
    return o


def foto_de_tarjeta(c):
    """La foto de una tarjeta con sobra por los cuatro lados (el mismo encuadre, con mas puntos) y ya con su tinte o
    en blanco y negro: es la que se mueve dentro del marco."""
    k = ('tarjeta-foto', id(c))
    if k not in _cache:
        w, h = int(c['ancho']), int(c.get('alto', c['ancho'] * 0.66))
        im = recortar_a(imagen(c['material']), int(round(w * (1 + VIVA_MAX))), int(round(h * (1 + VIVA_MAX))), tuple(c.get('foco', (0.5, 0.42))))
        if c.get('tinte'):
            im = Image.blend(im, Image.new('RGB', im.size, tuple(c['tinte'])), c.get('tinte_fuerza', 0.3))
        if c.get('bn'):
            im = ImageEnhance.Color(im).enhance(0.0)
        _cache[k] = im
    return _cache[k]


def preparar_tarjeta(c, foto=None):
    """La tarjeta entera (foto, marco, sombra, chincheta y giro). Con `foto` -la de ESTE fotograma, ya a su tamaño-
    se arma cada vez; sin ella, la de siempre, que se guarda."""
    k = ('tarjeta', id(c))
    if foto is None and k in _cache:
        return _cache[k]
    w, h = int(c['ancho']), int(c.get('alto', c['ancho'] * 0.66))
    if foto is None:
        im = recortar_a(imagen(c['material']), w, h, tuple(c.get('foco', (0.5, 0.42))))
        if c.get('tinte'):
            im = Image.blend(im, Image.new('RGB', im.size, tuple(c['tinte'])), c.get('tinte_fuerza', 0.3))
        if c.get('bn'):
            im = ImageEnhance.Color(im).enhance(0.0)
    else:
        im = foto
    im = im.convert('RGBA')
    b = c.get('borde', 'redonda')
    if b == 'redonda':
        im = esquinas_redondas(im, 18)
    elif b == 'blanca':
        o = Image.new('RGBA', (w + 20, h + 20), (246, 244, 238, 255))
        o.paste(im, (10, 10))
        im = o
    elif b == 'polaroid':
        o = Image.new('RGBA', (w + 28, h + 84), (240, 236, 226, 255))
        o.paste(im, (14, 14))
        im = o
    elif b == 'pincel':
        im = marco_pincel(im, 16)
    elif b == 'roja':
        o = Image.new('RGBA', (w + 12, h + 12), ROJO + (255,))
        o.paste(im, (6, 6))
        im = o
    im = con_sombra(im, 10, 16, 0.6) if foto is None else con_sombra_fija(('tarjeta-sombra', id(c)), im, 10, 16, 0.6)
    if c.get('chincheta'):   # estilo detective: la foto esta clavada al corcho
        d = ImageDraw.Draw(im)
        cx, cy = im.width / 2, 58 + 14
        d.ellipse([cx - 13 + 3, cy - 13 + 5, cx + 13 + 3, cy + 13 + 5], fill=(0, 0, 0, 110))
        d.ellipse([cx - 13, cy - 13, cx + 13, cy + 13], fill=(200, 26, 30, 255))
        d.ellipse([cx - 6, cy - 8, cx + 1, cy - 1], fill=(255, 140, 140, 255))
    if c.get('rot'):
        # la que se arma en cada fotograma se gira con BILINEAR: tarda la mitad (8,7 ms frente a 18,4) y no se nota
        im = im.rotate(c['rot'], expand=True, resample=Image.BICUBIC if foto is None else Image.BILINEAR)
    if foto is None:
        _cache[k] = im
    return im


def capa_tarjeta(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0 - 0.01:
        return
    u = tramo(t, t0, t0 + 0.35)
    salida = 1.0 if not c.get('t_out') else 1 - tramo(t, c['t_out'], c['t_out'] + 0.2)
    if salida <= 0:
        return
    if c.get('viva', True):
        w, h = int(c['ancho']), int(c.get('alto', c['ancho'] * 0.66))
        im = preparar_tarjeta(c, foto_viva(foto_de_tarjeta(c), w, h, t, t0, tuple(c.get('foco', (0.5, 0.42))), sentido_de(c, esc)))
    else:
        im = preparar_tarjeta(c)
    entra = c.get('entra', 'escala')
    deriva = (t - t0) * c.get('deriva', 0.0)
    x, y = c['x'] + deriva, c['y']
    if entra == 'escala':
        s = 0.55 + 0.45 * rebote(u)
        if abs(s - 1) > 0.01:
            im = im.resize((max(2, int(im.width * s)), max(2, int(im.height * s))), Image.BILINEAR)
        pegar_centro(dst, im, x, y, clamp(u * 3) * salida)
    elif entra == 'abajo':
        pegar_centro(dst, im, x, y + (1 - sale(u)) * 260, clamp(u * 2) * salida)
    elif entra == 'izq':
        pegar_centro(dst, im, x - (1 - sale(u)) * 500, y, clamp(u * 2) * salida)
    elif entra == 'der':
        pegar_centro(dst, im, x + (1 - sale(u)) * 500, y, clamp(u * 2) * salida)
    else:
        pegar_centro(dst, im, x, y, u * salida)
    if c.get('etiqueta'):
        e = c['etiqueta']
        sub = {'lineas': [e], 'x': x, 'y': y + im.height / 2 - 18, 'cuerpo': c.get('cuerpo_etiqueta', 40),
               'fuente': c.get('fuente_etiqueta', 'semi'), 'color': c.get('color_etiqueta', [235, 235, 235]),
               'caja': c.get('caja_etiqueta'), 't_palabras': [t0 + 0.15] * len(e.split()), 'sombra': True}
        c.setdefault('_sub', sub)
        capa_texto(dst, c['_sub'], t, esc)


def caja_texto(c):
    """Caja que ocupa un rotulo con todas sus palabras puestas."""
    k = ('cajatexto', id(c))
    if k not in _cache:
        lineas = c['lineas']
        clave = set(norm(x) for x in c.get('clave', []))
        cuerpos = c.get('cuerpos') or [c.get('cuerpo', 90)] * len(lineas)
        fuentes = c.get('fuentes') or [c.get('fuente', 'bebas')] * len(lineas)
        colores = c.get('colores') or [c.get('color', [255, 255, 255])] * len(lineas)
        im, (ox, oy) = dibujar_texto(c, lineas, clave, cuerpos, fuentes, colores, [8] * sum(len(l.split()) for l in lineas))
        bb = im.getchannel('A').getbbox() or (0, 0, 0, 0)
        _cache[k] = (ox + bb[0], oy + bb[1], ox + bb[2], oy + bb[3])
    return _cache[k]


def _choca(a, b, margen=20):
    return not (a[2] + margen <= b[0] or b[2] + margen <= a[0] or a[3] + margen <= b[1] or b[3] + margen <= a[1])


def sitio_sin_tapar(c, esc, proporcion):
    """REGLA P2: un recorte nunca tapa un rotulo. Primero se encoge (hasta la mitad) manteniendo su base;
    si aun choca, se aparta hacia el borde contrario al rotulo y se vuelve a probar. Devuelve (x, ancho)."""
    textos = [caja_texto(t) for t in esc['capas'] if t['tipo'] == 'texto']
    if not textos:
        return c['x'], c['ancho']
    cx_txt = sum((b[0] + b[2]) / 2 for b in textos) / len(textos)
    sentido = 1 if c['x'] >= cx_txt else -1
    def caja(x, w):
        h = w * proporcion
        if c.get('ancla', 'b') == 'b':
            return (x - w / 2, c['y'] - h, x + w / 2, min(c['y'], H))
        return (x - w / 2, c['y'] - h / 2, x + w / 2, min(c['y'] + h / 2, H))
    for paso in range(0, 9):
        for k in range(8):
            w = c['ancho'] * 0.9 ** k
            x = c['x'] + sentido * paso * 120
            x = clamp(x, w * 0.3, W - w * 0.3)       # puede salirse un poco del cuadro, nunca del todo
            if not any(_choca(caja(x, w), tb) for tb in textos):
                return x, w
    print(f"  aviso {esc['id']}: el recorte {c['material']} no cabe sin tocar un rotulo", flush=True)
    return c['x'], c['ancho'] * 0.5


def capa_recorte(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    if t < t0 - 0.01:
        return
    k = ('recorte', id(c))
    if k not in _cache:
        im = imagen(c['material'], recorte=True)
        if c.get('apartar', True):
            c['_x'], w = sitio_sin_tapar(c, esc, im.height / im.width)
            w = int(w)
        else:
            w = int(c['ancho'])
        im = im.resize((w, int(w * im.height / im.width)), Image.LANCZOS)
        if c.get('espejo'):
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        if c.get('oscuro'):
            r = ImageEnhance.Brightness(im.convert('RGB')).enhance(1 - c['oscuro']).convert('RGBA')
            r.putalpha(im.getchannel('A'))
            im = r
        if c.get('desenfoque'):   # profundidad: lo que esta delante o muy detras va desenfocado
            im = im.filter(ImageFilter.GaussianBlur(c['desenfoque']))
        _cache[k] = con_sombra(im, 14, 22, 0.6)
    im = _cache[k]
    u = sale(tramo(t, t0, t0 + 0.6))
    dx = (t - t0) * c.get('deriva', 0)
    x, y = c.get('_x', c['x']) + dx, c['y']
    entra = c.get('entra', 'abajo')
    off = {'abajo': (0, 380), 'izq': (-700, 0), 'der': (700, 0)}.get(entra, (0, 0))
    bx = x - im.width / 2 + off[0] * (1 - u)
    by = (y - im.height if c.get('ancla', 'b') == 'b' else y - im.height / 2) + off[1] * (1 - u)
    pegar(dst, im, bx, by, (clamp(u * 2) if entra != 'fundido' else u) * c.get('alfa', 1.0))


def capa_numero(dst, c, t, esc):
    t0 = c.get('t', esc['inicio'])
    u = tramo(t, t0, t0 + 0.5)
    if u <= 0:
        return
    k = ('numero', id(c))
    if k not in _cache:
        fo = fuente(c.get('fuente', 'bebas'), c.get('cuerpo', 600))
        tw = fo.getlength(c['texto'])
        im = Image.new('RGBA', (int(tw + 80), int(c.get('cuerpo', 600) * 1.3)), (0, 0, 0, 0))
        col = tuple(c.get('color', [255, 255, 255]))
        if c.get('contorno'):
            ImageDraw.Draw(im).text((40, im.height / 2), c['texto'], font=fo, fill=(0, 0, 0, 0), anchor='lm', stroke_width=4, stroke_fill=col + (255,))
        else:
            ImageDraw.Draw(im).text((40, im.height / 2), c['texto'], font=fo, fill=col + (255,), anchor='lm')
        _cache[k] = im
    im = _cache[k]
    s = 1 + 0.04 * (t - t0)
    im2 = im.resize((int(im.width * s), int(im.height * s)), Image.BILINEAR)
    pegar_centro(dst, im2, c['x'], c['y'], c.get('alfa', 1.0) * suave(u))


def capa_contador(dst, c, t, esc):
    t0, t1 = c['t0'], c['t1']
    if t < t0 - 0.01:
        return
    u = 1 - (1 - tramo(t, t0, t1)) ** 3
    v = c['desde'] + (c['hasta'] - c['desde']) * u
    # REGLA (19-11, revision con videos reales): UNA CIFRA CON DECIMALES SE ENSEÑA CON SUS DECIMALES. «99,8 %» salia
    # como «100 %» y «magnitud 9,5» como «10»: el contador redondeaba siempre a enteros.
    if float(c['hasta']) != int(c['hasta']):
        txt = f"{v:.1f}".replace('.', ',')
    else:
        txt = f"{int(round(v)):,}".replace(',', '.')
    txt = c.get('prefijo', '') + txt + c.get('sufijo', '')
    sub = {'lineas': [txt], 'x': c['x'], 'y': c['y'], 'cuerpo': c.get('cuerpo', 200), 'fuente': c.get('fuente', 'bebas'),
           'color': c.get('color', [255, 255, 255]), 't_palabras': [t0] * len(txt.split()), 'sombra': True, 'brillo': c.get('brillo', False),
           'clave': txt.split() if c.get('brillo') else [], 'color_clave': c.get('color', [255, 255, 255])}
    key = ('cont', id(c), txt)
    if key not in _cache:
        _cache[key] = sub
    capa_texto(dst, _cache[key], max(t, t0 + 0.2), esc)


def capa_linea_tiempo(dst, c, t, esc):
    u = suave(tramo(t, c['t0'], c['t1']))
    if u <= 0:
        return
    d = ImageDraw.Draw(dst, 'RGBA')
    col = tuple(c.get('color', [255, 255, 255]))
    x0, x1, y = c['x0'], c['x1'], c['y']
    d.line([x0, y, x0 + (x1 - x0) * u, y], fill=col + (255,), width=c.get('grosor', 5))
    for m in c.get('marcas', []):
        if t >= m['t']:
            a = tramo(t, m['t'], m['t'] + 0.25)
            r = 13 * a
            mc = tuple(m.get('color', ROJO))
            d.ellipse([m['x'] - r, y - r, m['x'] + r, y + r], fill=mc + (255,))
            sub = m.setdefault('_sub', {'lineas': [m['texto']], 'x': m['x'], 'y': y - m.get('alto', 90), 'cuerpo': m.get('cuerpo', 96),
                                        'fuente': m.get('fuente', 'bebas'), 'color': list(mc), 't_palabras': [m['t']] * len(m['texto'].split())})
            capa_texto(dst, sub, t, esc)


def capa_tachado(dst, c, t, esc):
    t0 = c['t']
    if t < t0:
        return
    d = ImageDraw.Draw(dst, 'RGBA')
    x, y, w, h = c['x'], c['y'], c['ancho'], c['alto']
    col = tuple(c.get('color', ROJO)) + (255,)
    g = c.get('grosor', 22)
    u1, u2 = suave(tramo(t, t0, t0 + 0.22)), suave(tramo(t, t0 + 0.18, t0 + 0.4))
    if c.get('raya'):
        d.line([x - w / 2, y + h / 2, x - w / 2 + w * u1, y + h / 2 - h * u1], fill=col, width=g)
        return
    d.line([x - w / 2, y - h / 2, x - w / 2 + w * u1, y - h / 2 + h * u1], fill=col, width=g)
    if u2 > 0:
        d.line([x + w / 2, y - h / 2, x + w / 2 - w * u2, y - h / 2 + h * u2], fill=col, width=g)


def capa_interrogacion(dst, c, t, esc):
    u = tramo(t, c['t'], c['t'] + 0.3)
    if u <= 0:
        return
    k = ('preg', id(c))
    if k not in _cache:
        fo = fuente('bold', c.get('cuerpo', 520))
        im = Image.new('RGBA', (int(c.get('cuerpo', 520) * 0.9), int(c.get('cuerpo', 520) * 1.3)), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((im.width / 2, im.height / 2), '?', font=fo, fill=(255, 255, 255, 255), anchor='mm')
        _cache[k] = con_sombra(im, 8, 18, 0.7)
    im = _cache[k]
    s = 0.6 + 0.4 * rebote(u)
    pegar_centro(dst, im.resize((int(im.width * s), int(im.height * s)), Image.BILINEAR), c['x'], c['y'], clamp(u * 3))


def capa_cadena(dst, c, t, esc):
    items = c['items']
    n = len(items)
    aw = c.get('ancho_tarjeta', 380)
    if c.get('pos'):     # posiciones sueltas (vertical): se usan tantas como piezas queden
        pos = [tuple(p) for p in c['pos'][:n]]
    else:
        pos = [(c.get('x0', 260) + i * (c.get('x1', W - 260) - c.get('x0', 260)) / max(1, n - 1), c['y']) for i in range(n)]
    d = ImageDraw.Draw(dst, 'RGBA')
    for i in range(n - 1):
        a, b = items[i]['t'], items[i + 1]['t']
        u = tramo(t, a + 0.2, b)
        if u <= 0:
            continue
        (x0, y0), (x1, y1) = pos[i], pos[i + 1]
        largo = math.hypot(x1 - x0, y1 - y0) or 1
        ux, uy = (x1 - x0) / largo, (y1 - y0) / largo
        # el trazo sale del borde de la foto, no de su centro (a lo ancho: medio ancho; en diagonal, algo menos)
        r = min(aw / 2 / max(abs(ux), 1e-3), aw * 0.35 / max(abs(uy), 1e-3)) + 10
        if largo <= 2 * r:
            continue
        s0, s1 = r, largo - r
        se = s0 + (s1 - s0) * u
        s = s0
        while s < se:
            e_ = min(s + 14, se)
            d.line([x0 + ux * s, y0 + uy * s, x0 + ux * e_, y0 + uy * e_], fill=tuple(c.get('color', [220, 220, 220])) + (255,), width=4)
            s += 26
    for i, it in enumerate(items):
        sub = it.setdefault('_tar', {'material': it['material'], 'x': pos[i][0], 'y': pos[i][1], 'ancho': aw * it.get('escala', 1.0),
                                     'alto': aw * 0.7 * it.get('escala', 1.0), 't': it['t'], 'borde': c.get('borde', 'redonda'),
                                     'etiqueta': it.get('etiqueta'), 'color_etiqueta': c.get('color_etiqueta', [230, 230, 230]),
                                     'cuerpo_etiqueta': c.get('cuerpo_etiqueta', 54), 'fuente_etiqueta': c.get('fuente_etiqueta', 'bebas'),
                                     'tinte': it.get('tinte'), 'tinte_fuerza': it.get('tinte_fuerza', 0.3)})
        capa_tarjeta(dst, sub, t, esc)


def capa_rejilla(dst, c, t, esc):
    x0, y0, x1, y1 = c['area']
    fil, col = c['filas'], c['cols']
    cw, ch = (x1 - x0) / col, (y1 - y0) / fil
    k = ('rej', id(c))
    if k not in _cache:
        im = recortar_a(imagen(c['material']), int(cw - 14), int(ch - 14))
        if c.get('bn'):
            im = ImageEnhance.Color(im).enhance(0.15)
        _cache[k] = esquinas_redondas(im.convert('RGBA'), 8)
        celdas = [(i, j) for i in range(fil) for j in range(col)]
        cx, cy = (fil - 1) / 2, (col - 1) / 2
        celdas.sort(key=lambda p: (p[0] - cx) ** 2 + (p[1] - cy) ** 2 + random.Random(p[0] * 31 + p[1]).random() * 1.5)
        _cache[k + ('orden',)] = celdas
    im = _cache[k]
    celdas = _cache[k + ('orden',)]
    for n, (i, j) in enumerate(celdas):
        tn = c['t0'] + (c['t1'] - c['t0']) * (n / len(celdas)) ** 1.6
        u = tramo(t, tn, tn + 0.25)
        if u <= 0:
            continue
        s = 0.5 + 0.5 * sale(u)
        r = im.resize((max(2, int(im.width * s)), max(2, int(im.height * s))), Image.BILINEAR)
        pegar_centro(dst, r, x0 + (j + 0.5) * cw, y0 + (i + 0.5) * ch, u * c.get('alfa', 1.0))


def capa_barras(dst, c, t, esc):
    d = ImageDraw.Draw(dst, 'RGBA')
    x0, y0, x1, y1 = c['area']
    n, rojas = c['n'], c['rojas']
    alto = (y1 - y0) / n
    for i in range(n):
        tn = c['t0'] + i * c.get('paso', 0.12)
        u = sale(tramo(t, tn, tn + 0.3))
        if u <= 0:
            continue
        largo = (x1 - x0) * (0.55 + 0.45 * random.Random(i).random())
        col = ROJO if i < rojas else (150, 150, 150)
        d.rounded_rectangle([x0, y0 + i * alto + alto * 0.2, x0 + largo * u, y0 + (i + 1) * alto - alto * 0.2], 8, fill=col + (255,))


def capa_documento(dst, c, t, esc):
    t0 = c['t']
    if t < t0:
        return
    k = ('doc', id(c))
    if k not in _cache:
        w, h = int(c['ancho']), int(c['alto'])
        p = papel_rasgado(w, h, (250, 248, 242), 41, diente=0.004, textura=0.03)
        d = ImageDraw.Draw(p)
        d.text((50, 60), c['titulo'], font=fuente('times', 44), fill=(20, 20, 20, 255), anchor='lm')
        d.line([50, 100, w - 50, 100], fill=(30, 30, 30, 255), width=2)
        rnd = random.Random(5)
        y = 140
        lineas = 0
        while y < h - 60:
            largo = w - 100 - (rnd.uniform(0, w * 0.4) if rnd.random() < 0.2 else 0)
            if lineas == c.get('linea_resaltada', 6):
                d.rectangle([44, y - 14, w - 50, y + 14], fill=(255, 226, 90, 255))
            d.line([50, y, 50 + largo, y], fill=(120, 116, 110, 255), width=4)
            y += 34
            lineas += 1
        _cache[k] = con_sombra(p.rotate(c.get('rot', -3), expand=True, resample=Image.BICUBIC), 12, 18, 0.5)
    u = sale(tramo(t, t0, t0 + 0.5))
    pegar_centro(dst, _cache[k], c['x'], c['y'] + (1 - u) * 300, clamp(u * 2))


def capa_mancha(dst, c, t, esc):
    u = sale(tramo(t, c['t'], c['t'] + c.get('dura', 0.5)))
    if u <= 0:
        return
    k = ('mancha', id(c))
    if k not in _cache:
        rs = np.random.RandomState(3)
        r = np.asarray(Image.fromarray((rs.rand(30, 54) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32) / 255
        dist = np.sqrt((xx - c['x']) ** 2 + (yy - c['y']) ** 2) / c.get('radio', 700)
        _cache[k] = dist + (r - 0.5) * 0.5
    campo = _cache[k]
    m = (campo < u).astype(np.uint8) * 230
    capa = Image.new('RGBA', (W, H), tuple(c.get('color', [170, 10, 18])) + (0,))
    capa.putalpha(Image.fromarray(m).filter(ImageFilter.GaussianBlur(2)))
    dst.alpha_composite(capa)


def capa_fondo_media(dst, c, t, esc, estado):
    t0 = esc['inicio']
    u = tramo(t, esc['inicio'], esc['fin'])
    z0, z1 = c.get('zoom', [1.04, 1.12])
    z = z0 + (z1 - z0) * u
    clave = c['material']
    if clave.startswith('v_'):
        if 'video' not in estado:
            # el video arranca donde le toca aunque la escena se empiece a dibujar antes de su inicio
            estado['video'] = Video(clave, max(0.0, c.get('desde', 1.0) + (t - esc['inicio'])))
        fr = estado['video'].siguiente()
    else:
        k = ('fondo', clave)
        if k not in _cache:
            _cache[k] = recortar_a(imagen(clave), W, H, tuple(c.get('foco', (0.5, 0.45))))
        fr = _cache[k]
    fr = zoom_centro(fr, z, tuple(c.get('foco', (0.5, 0.5))))
    if c.get('pixelar'):
        p = c['pixelar']
        q = suave(tramo(t, p['t0'], p['t1']))
        if q > 0:
            n = int(1 + q * p.get('max', 40))
            fr = fr.resize((max(4, W // n), max(4, H // n)), Image.BILINEAR).resize((W, H), Image.NEAREST)
    if c.get('desenfoque'):
        fr = fr.filter(ImageFilter.GaussianBlur(c['desenfoque']))
    if c.get('bn'):
        fr = ImageEnhance.Color(fr).enhance(1 - c['bn'])
    if c.get('tinte'):
        fr = Image.blend(fr, Image.new('RGB', fr.size, tuple(c['tinte'])), c.get('tinte_fuerza', 0.3))
    if c.get('oscuro'):
        fr = ImageEnhance.Brightness(fr).enhance(1 - c['oscuro'])
    fr = ImageEnhance.Contrast(ImageEnhance.Color(fr).enhance(1.12)).enhance(1.08)
    dst.alpha_composite(fr.convert('RGBA'))


def capa_color(dst, c, t, esc):
    k = ('color', id(c))
    if k not in _cache:
        im = Image.new('RGBA', (W, H), tuple(c['color']) + (255,))
        if c.get('nubes'):
            n = niebla(5, W + 400, H, (255, 255, 255))
            _cache[k + ('n',)] = con_alfa(n, 0.28)
        _cache[k] = im
    dst.alpha_composite(_cache[k])
    if k + ('n',) in _cache:
        pegar(dst, _cache[k + ('n',)], -200 + (t - esc['inicio']) * 30, 0)


class VideoAlfa:
    """Lee un recorte de video con canal alfa (material/<clave>_alfa.mov). Al acabar, se queda en el ultimo cuadro."""
    def __init__(self, clave, desde, ancho):
        ruta = os.path.join(MAT, clave + '_alfa.mov')
        p = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', ruta],
                           capture_output=True, text=True)
        w0, h0 = map(int, p.stdout.strip().split(','))
        self.w, self.h = int(ancho), int(round(ancho * h0 / w0))
        self.p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(max(0.0, desde)), '-i', ruta, '-vf', f'scale={self.w}:{self.h},fps={FPS}',
                                   '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], stdout=subprocess.PIPE)
        self.ultimo = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))

    def siguiente(self):
        b = self.p.stdout.read(self.w * self.h * 4)
        if len(b) == self.w * self.h * 4:
            self.ultimo = Image.frombuffer('RGBA', (self.w, self.h), b).copy()
        return self.ultimo

    def cerrar(self):
        try:
            self.p.stdout.close()
            self.p.kill()
        except Exception:
            pass


def capa_recorte_video(dst, c, t, esc, estado):
    """Persona u objeto en movimiento sin fondo (video de stock con fondo verde, recortado antes)."""
    t0 = c.get('t', esc['inicio'])
    if t < t0 - 0.01:
        return
    k = ('rv', id(c))
    if k not in estado:
        estado[k] = VideoAlfa(c['material'], c.get('desde', 0.0) + (t - t0), c['ancho'])
    im = estado[k].siguiente()
    u = sale(tramo(t, t0, t0 + 0.5))
    entra = c.get('entra', 'der')
    off = {'abajo': (0, 380), 'izq': (-700, 0), 'der': (700, 0)}.get(entra, (0, 0))
    x = c['x'] - im.width / 2 + off[0] * (1 - u)
    y = c['y'] - im.height + off[1] * (1 - u)
    sombra = Image.new('RGBA', im.size, (0, 0, 0, 0))
    sombra.putalpha(im.getchannel('A').filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * 0.5)))
    pegar(dst, sombra, x + 8, y + 14, clamp(u * 2))
    pegar(dst, im, x, y, clamp(u * 2))


def capa_video_pantalla(dst, c, t, esc, estado):
    """Video sobre fondo negro (chispas, humo, explosion) mezclado en modo pantalla: lo negro no tapa."""
    t0 = c.get('t', esc['inicio'])
    if t < t0:
        return
    k = ('vp', id(c))
    if k not in estado:
        estado[k] = Video(c['material'], c.get('desde', 0.0) + (t - t0))
    fr = np.asarray(estado[k].siguiente()).astype(np.float32) / 255
    a = c.get('alfa', 1.0) * suave(tramo(t, t0, t0 + 0.3))
    base = np.asarray(dst.convert('RGB')).astype(np.float32) / 255
    out = 1 - (1 - base) * (1 - fr * a)
    dst.paste(Image.fromarray((out * 255).astype(np.uint8)).convert('RGBA'))


def capa_hilo(dst, c, t, esc):
    """Hilo rojo de una pieza a otra, que se tiende poco a poco y cuelga un poco."""
    u = suave(tramo(t, c['t'], c['t'] + c.get('dura', 0.5)))
    if u <= 0:
        return
    (x0, y0), (x1, y1) = c['de'], c['a']
    caida = c.get('caida', 40)
    pts = []
    n = 30
    for i in range(int(n * u) + 1):
        f = i / n
        pts.append((x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + caida * 4 * f * (1 - f)))
    if len(pts) > 1:
        d = ImageDraw.Draw(dst, 'RGBA')
        d.line([(x + 2, y + 4) for x, y in pts], fill=(0, 0, 0, 90), width=5)
        d.line(pts, fill=(196, 22, 28, 255), width=4)


def capa_nota(dst, c, t, esc):
    """Nota de papel escrita a mano, clavada al corcho."""
    t0 = c['t']
    if t < t0:
        return
    k = ('nota', id(c))
    if k not in _cache:
        w, h = int(c.get('ancho', 380)), int(c.get('alto', 170))
        p = papel_rasgado(w, h, tuple(c.get('color', (244, 226, 150))), 51, diente=0.01, textura=0.06)
        d = ImageDraw.Draw(p)
        lineas = c['texto'].split(chr(10))
        cu = c.get('cuerpo', 46)
        fo = fuente('mano', cu)
        # REGLA (19-11, revision con videos reales): LA PALABRA CABE EN SU NOTA. Una palabra larga («ESPERMATOZOIDE»)
        # era mas ancha que el papel y salia cortada por los dos lados.
        while cu > 24 and max(fo.getlength(ln) for ln in lineas) > w - 40:
            cu -= 2
            fo = fuente('mano', cu)
        y = h / 2 - (len(lineas) - 1) * cu * 0.55
        for ln in lineas:
            d.text((w / 2, y), ln, font=fo, fill=(36, 30, 28, 255), anchor='mm')
            y += cu * 1.1
        p = con_sombra(p, 8, 10, 0.6)
        dd = ImageDraw.Draw(p)
        dd.ellipse([p.width / 2 - 10, 34, p.width / 2 + 10, 54], fill=(200, 26, 30, 255))
        _cache[k] = p.rotate(c.get('rot', 3), expand=True, resample=Image.BICUBIC)
    u = tramo(t, t0, t0 + 0.3)
    s = 0.6 + 0.4 * rebote(u)
    im = _cache[k]
    pegar_centro(dst, im.resize((max(2, int(im.width * s)), max(2, int(im.height * s))), Image.BILINEAR), c['x'], c['y'], clamp(u * 3))


CAPAS_VIDEO = {'recorte-video': capa_recorte_video, 'video-pantalla': capa_video_pantalla}


CAPAS = {'texto': capa_texto, 'tarjeta': capa_tarjeta, 'recorte': capa_recorte, 'numero': capa_numero,
         'contador': capa_contador, 'linea-tiempo': capa_linea_tiempo, 'tachado': capa_tachado,
         'interrogacion': capa_interrogacion, 'cadena': capa_cadena, 'rejilla': capa_rejilla, 'barras': capa_barras,
         'documento': capa_documento, 'mancha': capa_mancha, 'color': capa_color, 'hilo': capa_hilo, 'nota': capa_nota}
# LOS PLANOS NUEVOS (18-11-2026) viven en planos.py: sello, círculo, mensaje, escalera, calendario, carpeta,
# collage, registro, casillas, tele, cita y montón. Se le pasa ESTE módulo (no se importa a sí mismo dos veces).
import planos
planos.registrar(sys.modules[__name__])
# LAS PIEZAS DE LOS DOS VIDEOS DE REFERENCIA (19-11-2026) viven en planos2.py: fondo de lugar, hilos, vecinos, banda,
# placa, pildora, tarjeta de icono, calendario en tira, ascenso, insignia, documentos apilados, cartel...
import planos2
planos2.registrar(sys.modules[__name__])


def ordenar_relevos(esc):
    """Dos rotulos en el mismo sitio no se pisan: el que llega espera a que el anterior se vaya."""
    textos = [c for c in esc['capas'] if c['tipo'] == 'texto']
    for i, a in enumerate(textos):
        if not a.get('t_out'):
            continue
        for b in textos[i + 1:]:
            if abs(b.get('y', H / 2) - a.get('y', H / 2)) < 90 and abs(b.get('x', W / 2) - a.get('x', W / 2)) < 250:
                b['t'] = max(b.get('t', 0), a['t_out'] + 0.2)


def pintar_capas(dst, capas, t, esc, estado):
    """Pinta las capas, en orden, sobre dst. Devuelve si alguna era un video o una foto de fondo."""
    hay_media = False
    for c in capas:
        tipo = c['tipo']
        if tipo == 'fondo-piel':
            dst.alpha_composite(piel(c['piel']))
            if c['piel'] in ('drama', 'cine-rojo'):
                ascuas(dst, t, 0.9)
        elif tipo == 'fondo-media':
            capa_fondo_media(dst, c, t, esc, estado)
            hay_media = True
        elif tipo == 'ascuas':
            ascuas(dst, t, c.get('alfa', 0.8))
        elif tipo in ('recorte-video', 'video-pantalla'):
            CAPAS_VIDEO[tipo](dst, c, t, esc, estado)
        else:
            CAPAS[tipo](dst, c, t, esc)
    return hay_media


def cajas_de_capas(esc, t):
    """La caja (x0, y0, x1, y1) de lo que pinta cada capa en el segundo t, con la camara quieta. Se pinta cada una
    sola sobre un lienzo liso -copias, para no tocar la escena de verdad- y se mira que puntos cambia."""
    capas = [c for c in copy.deepcopy(esc['capas']) if not str(c['tipo']).startswith('fondo') and c['tipo'] != 'ascuas']
    falsa = dict(esc, capas=capas)
    ya = set(_cache)
    estado, cajas = {}, []
    try:
        for c in capas:
            # cada una SOLA sobre su lienzo: encima de otra pieza, su sombra parecia parte de ella
            dst = Image.new('RGBA', (W, H), LISO)
            pintar_capas(dst, [c], t, falsa, estado)
            ahora = np.asarray(dst)[::2, ::2, :3].astype(np.int16)
            m = (ahora[..., 0] < 215) | (ahora[..., 1] > 40) | (ahora[..., 2] < 215)
            # UNA SOMBRA NO ES UNA PIEZA: sobre el lienzo liso es ese mismo color mas oscuro (sin verde, rojo = azul).
            # Sin esto la sombra de una foto pegada al margen lo «cruzaba» y la foto se quedaba sin proteger.
            m &= ~((ahora[..., 1] <= 8) & (np.abs(ahora[..., 0] - ahora[..., 2]) <= 8) & (ahora[..., 0] >= 70))
            if m.any():
                ys, xs = np.flatnonzero(m.any(axis=1)), np.flatnonzero(m.any(axis=0))
                cajas.append((int(xs[0]) * 2, int(ys[0]) * 2, int(xs[-1]) * 2 + 2, int(ys[-1]) * 2 + 2))
    finally:
        for v in estado.values():
            if hasattr(v, 'cerrar'):
                v.cerrar()
        for k in set(_cache) - ya:          # lo que dibujaron las copias no vale para la escena de verdad
            del _cache[k]
    return cajas


def plan_de_empuje(esc, hay_media=False):
    """(cuanto se acerca la camara como mucho, punto que deja quieto) para ESTA escena.
    REGLA (20-11-2026): EL ACERCAMIENTO NO SACA NADA DE LOS MARGENES DE LA APP. Acercar agranda todo desde un punto:
    lo que esta a su derecha se va a la derecha, lo de arriba sube. Asi que se mira donde acaba cada pieza (a media
    escena y al final) y se elige el punto y el tanto por ciento con los que ninguna pieza que este DENTRO de los
    margenes los cruza. Si no cabe el 4 %, se acerca menos; si no cabe nada, la camara se queda quieta (las fotos
    siguen moviendose dentro de su marco). La pieza que YA asoma un poco por un margen (la esquina de una banda
    girada: hasta ASOMA puntos) se mueve como mucho MAS_FUERA puntos mas: con las dos fotos de un careo pegadas a
    los dos margenes, «ni un punto» dejaba la camara quieta en una de cada seis escenas. La que lo
    cruza de sobra y a proposito (un hilo que se sale del tablero, una hoja mas grande que la pantalla, la tarjeta
    que cuelga desde arriba) no cuenta para ese lado."""
    tope = EMPUJE_MAX * (0.5 if hay_media else 1.0)
    if tope < EMPUJE_MIN:
        return 0.0, EMPUJE_PUNTO
    ini, fin = esc['inicio'], esc['fin']
    try:
        cajas = cajas_de_capas(esc, ini + (fin - ini) * 0.55) + cajas_de_capas(esc, fin - 0.05)
    except Exception as ex:
        print(f"  {esc.get('id')}: no se pudo medir donde acaba cada pieza ({ex}) -> camara quieta", flush=True)
        return 0.0, EMPUJE_PUNTO
    x_a, y_a, x_b, y_b = SEGURA

    def hueco(k):
        """Entre que puntos puede estar el punto quieto para acercarse un k sin sacar nada."""
        lo_x, hi_x, lo_y, hi_y = 0.0, float(W), 0.0, float(H)
        for x0, y0, x1, y1 in cajas:
            der = x_b if (not VERTICAL or y1 > BOTONES_DESDE) else W - 8
            if x0 >= x_a - ASOMA:
                hi_x = min(hi_x, x0 + (max(0.0, x0 - x_a - 1) if x0 >= x_a else MAS_FUERA) / k)
            if x1 <= der + ASOMA:
                lo_x = max(lo_x, x1 - (max(0.0, der - x1 - 1) if x1 <= der else MAS_FUERA) / k)
            if y0 >= y_a - ASOMA:
                hi_y = min(hi_y, y0 + (max(0.0, y0 - y_a - 1) if y0 >= y_a else MAS_FUERA) / k)
            if y1 <= y_b + ASOMA:
                lo_y = max(lo_y, y1 - (max(0.0, y_b - y1 - 1) if y1 <= y_b else MAS_FUERA) / k)
        return lo_x, hi_x, lo_y, hi_y

    cabe = lambda h: h[0] <= h[1] and h[2] <= h[3]
    k = tope
    if not cabe(hueco(k)):
        a, b = 0.0, tope
        for _ in range(18):
            m = (a + b) / 2
            a, b = (m, b) if cabe(hueco(m)) else (a, m)
        k = a
    if k < EMPUJE_MIN:
        return 0.0, EMPUJE_PUNTO
    lo_x, hi_x, lo_y, hi_y = hueco(k)
    return round(k, 5), (round(clamp(EMPUJE_PUNTO[0], lo_x, hi_x), 2), round(clamp(EMPUJE_PUNTO[1], lo_y, hi_y), 2))


def cuadro(esc, t, estado, sin_entrada=False, sin_salida=False):
    if not esc.get('_relevos'):
        ordenar_relevos(esc)
        esc['_relevos'] = True
    dst = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    hay_media = pintar_capas(dst, esc['capas'], t, esc, estado)
    # NADA SE QUEDA QUIETO (20-11-2026, John: «las imagenes deben tener algo de movimiento ligero, que no se queden
    # quietas»). TODA escena se acerca despacio. Es una camara, no un efecto: mas deprisa al principio -lo que el
    # montaje enseña de un clip de Motion son sus 2 primeros segundos- y cada vez mas lenta, sin pararse del todo.
    # A 1 s lleva un 1,1 %, a 2 s un 1,9 %, a 5 s un 3,2 %, y nunca pasa del 4 %. Con video o foto de fondo, que ya
    # se mueve, la mitad. Y NUNCA SACA NADA DE LOS MARGENES DE LA APP: cuanto se acerca y que punto deja quieto lo
    # decide `plan_de_empuje` mirando donde acaba cada pieza de ESTA escena. El resto del movimiento lo pone cada
    # foto dentro de su marco (`foto_viva`), que no mueve nada de sitio. Una escena lo quita con `empuje: 0`.
    dst = dst.convert('RGB')        # ya sin transparencia: el acercamiento mueve tres canales en vez de cuatro
    if esc.get('empuje', 1):
        if '_empuje' not in esc:
            esc['_empuje'] = plan_de_empuje(esc, hay_media)
        tope, punto = esc['_empuje']
        if tope:
            dst = zoom_fijo(dst, 1 + tope * (1 - math.exp(-max(0.0, t - esc['inicio']) / EMPUJE_TAU)), punto)
    x = np.asarray(dst).astype(np.float32)
    if esc.get('vineta', True):
        piel_clara = esc.get('piel') == 'crema' or str(esc.get('piel', '')).startswith('expediente')
        x *= VINETA if hay_media or not piel_clara else (0.55 + 0.45 * VINETA)
    # fundidos propios de la escena (no se aplican en el lado que tiene transicion de camara)
    a, b = esc['inicio'], esc['fin']
    lados = []
    if not sin_entrada:
        lados.append((esc.get('entrada', 'corte'), t - a))
    if not sin_salida:
        lados.append((esc.get('salida', 'corte'), b - t))
    for tipo, d in lados:
        if tipo == 'negro' and d < 0.25:
            x *= clamp(d / 0.25)
        elif tipo == 'destello' and d < 0.22:
            k = (1 - d / 0.22) ** 2
            x = x + (np.array([255, 205, 140], np.float32) - x) * k * 0.95
        elif tipo == 'largo' and d < 0.8:
            x *= clamp(d / 0.8)
    return np.clip(x, 0, 255).astype(np.uint8)


# ------------------------------------------------------------------ transiciones de camara
# Cada una recibe el cuadro de la escena que se va (A) y el de la que llega (B), los dos dibujados
# en el mismo instante, y u de 0 a 1 a lo largo de la transicion.
_tr = {}


def _mover(arr, dx, dy):
    o = np.zeros_like(arr)
    dx, dy = int(round(dx)), int(round(dy))
    xs0, xs1 = max(0, -dx), min(W, W - dx)
    ys0, ys1 = max(0, -dy), min(H, H - dy)
    if xs1 > xs0 and ys1 > ys0:
        o[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx] = arr[ys0:ys1, xs0:xs1]
    return o


def _estela(arr, vx, vy):
    """Desenfoque de movimiento barato: media de 4 copias desplazadas en la direccion del barrido."""
    if abs(vx) + abs(vy) < 2:
        return arr
    # sin np.roll: roll da la vuelta y lo de abajo aparecia arriba (texto repetido en la bajada)
    acc = np.zeros_like(arr, dtype=np.float32)
    for k in range(4):
        acc += _mover(arr, vx * k / 3, vy * k / 3)
    return acc / 4


def _zoom(arr, z, fx, fy):
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    bw, bh = W / z, H / z
    x0 = fx - bw / 2
    y0 = fy - bh / 2
    return np.asarray(im.transform((W, H), Image.AFFINE, (1 / z, 0, x0, 0, 1 / z, y0), resample=Image.BILINEAR)).astype(np.float32)


def tr_barrido(A, B, u, p):
    e = suave(u)
    v = math.sin(math.pi * u) * 90
    sx = 1 if p.get('sentido', 'izq') == 'izq' else -1
    a = _mover(A, -sx * W * e, 0)
    b = _mover(B, sx * W * (1 - e), 0)
    return _estela(a + b, sx * v, 0)


def nube_banda(w, h, semilla=8):
    """Banda de nubes organica: ruido de tres escalas suavizado con desenfoque gaussiano (el ruido
    escalado de niebla() dejaba bloques cuadrados)."""
    rs = np.random.RandomState(semilla)
    n = np.zeros((h, w), np.float32)
    for escala, peso in ((24, 0.55), (10, 0.3), (4, 0.15)):
        peq = (rs.rand(max(2, h // escala), max(2, w // escala)) * 255).astype(np.uint8)
        im = Image.fromarray(peq).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(escala * 1.6))
        n += peso * np.asarray(im).astype(np.float32) / 255
    n = (n - n.min()) / (n.max() - n.min() + 1e-6)
    sobre = np.sin(np.linspace(0, np.pi, h))[:, None] ** 0.8
    alfa = np.clip((n - 0.32) * 2.6, 0, 1) * sobre
    rgb = 200 + 40 * n[..., None]
    return np.concatenate([np.repeat(rgb, 3, axis=2), (alfa * 255)[..., None]], axis=2).astype(np.float32)


def tr_bajada(A, B, u, p):
    e = suave(u)
    a = _mover(A, 0, -H * e)
    b = _mover(B, 0, H * (1 - e))
    out = _estela(a + b, 0, math.sin(math.pi * u) * 70)
    if 'nube' not in _tr:
        # nube suave y gris: con el borde duro de niebla() se veia como un tablero de ajedrez
        _tr['nube'] = nube_banda(W + 600, 900)
    n = _tr['nube']
    y = int(H * (1 - e) - 450)
    al = (n[..., 3:4] / 255) * math.sin(math.pi * u) ** 0.7
    ox = int(300 - 200 * u)
    y0, y1 = max(0, y), min(H, y + 900)
    if y1 > y0:
        sub = n[y0 - y:y1 - y, ox:ox + W, :3]
        a_ = al[y0 - y:y1 - y, ox:ox + W]
        out[y0:y1] = out[y0:y1] * (1 - a_) + sub * a_
    return out


def tr_entrar(A, B, u, p):
    fx, fy = p.get('foco', (W / 2, H / 2))
    za = 1 + 2.4 * suave(u) ** 2
    zb = 1.35 - 0.35 * suave(u)
    a = _zoom(A, za, fx, fy)
    b = _zoom(B, zb, W / 2, H / 2)
    k = suave((u - 0.35) / 0.5)
    out = a * (1 - k) + b * k
    return out * (1 + 0.35 * math.sin(math.pi * u))


def tr_alejar(A, B, u, p):
    e = suave(u)
    b = _zoom(B, 1.15 - 0.15 * e, W / 2, H / 2)
    s = 1 - 0.68 * e
    tx, ty = p.get('destino', (W * 0.78, H * 0.3))
    cx, cy = W / 2 + (tx - W / 2) * e, H / 2 + (ty - H / 2) * e
    im = Image.fromarray(np.clip(A, 0, 255).astype(np.uint8))
    w_, h_ = max(4, int(W * s)), max(4, int(H * s))
    tarj = im.resize((w_, h_), Image.BILINEAR)
    borde = max(2, int(16 * e))
    marco = Image.new('RGBA', (w_ + 2 * borde, h_ + 2 * borde), (244, 242, 236, 255))
    marco.paste(tarj, (borde, borde))
    marco = con_sombra(marco, int(6 + 8 * e), int(8 + 10 * e), 0.6 * e)
    rot = -6 * e
    if abs(rot) > 0.1:
        marco = marco.rotate(rot, expand=True, resample=Image.BICUBIC)
    lienzo = Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).convert('RGBA')
    pegar_centro(lienzo, marco, cx, cy, 1 - suave((u - 0.8) / 0.2))
    return np.asarray(lienzo.convert('RGB')).astype(np.float32)


def tr_papel(A, B, u, p):
    col = tuple(p.get('color', (236, 228, 210)))
    if ('papel', col) not in _tr:
        hoja = papel_rasgado(420, H + 80, col, 61, diente=0.0, textura=0.1)
        m = Image.new('L', hoja.size, 0)
        rnd = random.Random(3)
        pts_i = [(rnd.uniform(0, 26), y) for y in range(0, hoja.height + 20, 20)]
        pts_d = [(hoja.width - rnd.uniform(0, 26), y) for y in range(hoja.height, -20, -20)]
        ImageDraw.Draw(m).polygon(pts_i + pts_d, fill=255)
        hoja.putalpha(ImageChops.multiply(hoja.getchannel('A'), m))
        _tr[('papel', col)] = con_sombra(hoja, 0, 22, 0.7)
    hoja = _tr[('papel', col)]
    e = suave(u)
    x = -hoja.width + (W + 2 * hoja.width) * e
    mezcla = np.where(np.arange(W)[None, :, None] < x + hoja.width / 2, B, A)
    lienzo = Image.fromarray(np.clip(mezcla, 0, 255).astype(np.uint8)).convert('RGBA')
    pegar(lienzo, hoja, x, -40)
    return np.asarray(lienzo.convert('RGB')).astype(np.float32)


def tr_quemado(A, B, u, p):
    if 'quemado' not in _tr:
        rs = np.random.RandomState(5)
        ru = np.asarray(Image.fromarray((rs.rand(54, 96) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32)
        ox, oy = p.get('origen', (W * 0.82, -60))
        _tr['quemado'] = np.sqrt((xx - ox) ** 2 + (yy - oy) ** 2) + (ru - 128) * 2.4
    dist = _tr['quemado']
    R = suave(u) * 2600
    dentro = np.clip((R - dist) / 30, 0, 1)[..., None]
    borde = np.clip(1 - np.abs(R - dist) / 45, 0, 1)[..., None] * (1.0 if 0.05 < u < 0.97 else 0.0)
    out = A * (1 - dentro) + B * dentro
    brasa = np.array([255, 120, 30], np.float32)
    return out * (1 - borde) + (brasa * 0.9 + 20) * borde


def tr_iris(A, B, u, p):
    cierre = suave(u / 0.5) if u < 0.5 else 1 - suave((u - 0.5) / 0.5)
    base = A if u < 0.5 else B
    m = Image.new('L', (W, H), 0)
    a = 1 - cierre
    ax, ay = W / 2 * (0.25 + 1.4 * a), H / 2 * 1.6 * a
    cx, cy = W / 2, H / 2
    ImageDraw.Draw(m).polygon([(cx - ax - ay * 0.6, cy), (cx - ax * 0.55, cy - ay), (cx + ax * 0.55, cy - ay),
                               (cx + ax + ay * 0.6, cy), (cx + ax * 0.55, cy + ay), (cx - ax * 0.55, cy + ay)], fill=255)
    k = (np.asarray(m.filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255)[..., None]
    return base * k


def tr_tinta(A, B, u, p):
    cx, cy = p.get('origen', (W * 0.5, H * 0.55))
    if 'tinta' not in _tr:
        rs = np.random.RandomState(9)
        ru = np.asarray(Image.fromarray((rs.rand(30, 54) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32) / 255
        _tr['tinta'] = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / 1300 + (ru - 0.5) * 0.35
    campo = _tr['tinta']
    rojo = np.array([150, 8, 16], np.float32)
    if u < 0.55:
        k = np.clip((sale(u / 0.55) * 1.25 - campo) * 12, 0, 1)[..., None]
        return A * (1 - k) + rojo * k
    k = np.clip((sale((u - 0.55) / 0.45) * 1.25 - campo) * 12, 0, 1)[..., None]
    return rojo * (1 - k) + B * k


def tr_destello(A, B, u, p):
    base = A if u < 0.5 else B
    k = (1 - abs(u - 0.5) * 2) ** 2
    return base + (np.array([255, 210, 150], np.float32) - base) * k * 0.95


TRANSICIONES = {'barrido': tr_barrido, 'bajada': tr_bajada, 'entrar': tr_entrar, 'alejar': tr_alejar, 'papel': tr_papel,
                'quemado': tr_quemado, 'iris': tr_iris, 'tinta': tr_tinta, 'destello': tr_destello}


def mitad(tr):
    """Media duracion de una transicion de camara (0 si es corte seco)."""
    if not tr or tr.get('tipo', 'corte') == 'corte':
        return 0.0
    return tr.get('dura', 0.6) / 2


def quitar_faltantes(esc):
    """REGLA P3: lo que no se encontro no rompe el video. Un fondo sin video pasa al fondo de la piel;
    una tarjeta, recorte o rejilla sin foto se quita; una cadena se queda con las piezas que tenga."""
    if esc.get('_limpia'):
        return esc
    try:
        ix = json.load(open(os.path.join(MAT, 'indice.json'), encoding='utf-8'))
    except Exception:
        ix = {}
    hay = lambda m: m in ix and (not m.startswith(('r_',)) or True)
    capas = []
    quitada = False   # en un tablero, la nota va detras de su foto: si la foto falta, su nota tambien
    for c in esc['capas']:
        m = c.get('material')
        if c['tipo'] == 'tarjeta':
            quitada = bool(m) and m not in ix
        if c['tipo'] == 'nota' and quitada:
            print(f"  {esc['id']}: nota «{c.get('texto')}» sin su foto -> fuera", flush=True)
            quitada = False
            continue
        if c.get('acompana') and quitada:      # lo que va pegado a una foto (el cargo de una ficha) se va con ella
            continue
        if c['tipo'] == 'fondo-media' and m not in ix:
            capas.append({'tipo': 'fondo-piel', 'piel': {'cine': 'cine-rojo'}.get(esc.get('piel'), esc.get('piel', 'drama'))})
            print(f"  {esc['id']}: sin video de fondo ({m}) -> fondo de la piel", flush=True)
        elif c['tipo'] in ('tarjeta', 'rejilla', 'recorte', 'recorte-video', 'video-pantalla', 'tele') + planos2.CON_MATERIAL and m and m not in ix:
            print(f"  {esc['id']}: sin {c['tipo']} ({m}) -> fuera", flush=True)
        elif c['tipo'] == 'recorte' and m in ix and not os.path.exists(os.path.join(MAT, m + '_rec.png')):
            print(f"  {esc['id']}: recorte sin fondo quitado ({m}) -> fuera", flush=True)
        elif c['tipo'] == 'cadena':
            c['items'] = [it for it in c['items'] if it['material'] in ix]
            if c['items']:
                capas.append(c)
        else:
            capas.append(c)
    # RESPALDO (19-11): un plano nuevo que pierde una foto NECESARIA no se queda cojo: pasa al plano sin foto que
    # su receta dejo preparado para ese caso (recetas2.py).
    planas = [h for c in esc['capas'] for h in [c] + list(c.get('capas') or [])]      # con las piezas de dentro de un paneo
    if esc.get('respaldo') and any(c.get('necesaria') and c.get('material') and c['material'] not in ix for c in planas):
        print(f"  {esc['id']}: falta su foto -> plano de respaldo", flush=True)
        capas = [dict(c) for c in esc['respaldo']]
        esc['piel'] = esc.get('piel_respaldo', esc.get('piel'))
    # REGLA (CEO): sobre corcho el texto suelto no se lee (la textura se lo come) -> va en tira de papel blanca
    if any(c['tipo'] == 'fondo-piel' and c.get('piel') == 'corcho' for c in capas):
        for c in capas:
            if c['tipo'] == 'texto' and not c.get('caja'):
                c['caja'] = 'blanca'
    # REGLA (18-11): sobre una piel CLARA (papel crema, hoja de expediente) un texto claro y suelto no se lee.
    # Pasa cuando falta el video de fondo y la escena cae a la piel: ese texto va en tira negra.
    CLARAS = ('crema', 'expediente', 'expediente-carton', 'expediente-mostaza')
    if any(c['tipo'] == 'fondo-piel' and c.get('piel') in CLARAS for c in capas) and not any(c['tipo'] == 'fondo-media' for c in capas):
        for c in capas:
            if c['tipo'] == 'texto' and not c.get('caja') and min(c.get('color', [255, 255, 255])) > 170:
                c['caja'] = 'negra'
    # 4 · sobre una piel clara sin video, el contador amarillo con brillo no se lee: va en rojo oscuro
    if any(c['tipo'] == 'fondo-piel' and c.get('piel') in CLARAS for c in capas) and not any(c['tipo'] == 'fondo-media' for c in capas):
        for c in capas:
            if c['tipo'] == 'contador':
                c['color'], c['brillo'] = [176, 22, 28], False
    # REGLA (19-11, «huecos»): UNA ESCENA NO SE QUEDA VACIA. Si se le cayeron todas las imagenes y solo le queda el
    # fondo y el rotulo (una ficha sin su foto era un corcho con una tira de papel perdida), pasa a ser una frase
    # fuerte: el rotulo grande y centrado sobre fondo oscuro. Es lo que haria la receta «tarjeta».
    decorado = ('fondo-piel', 'fondo-media', 'texto', 'ascuas', 'color', 'hilos', 'vecinos', 'cabecera')
    if len(capas) < len(esc['capas']) and not any(c['tipo'] not in decorado for c in capas) and not any(c['tipo'] == 'fondo-media' for c in capas):
        textos = [c for c in capas if c['tipo'] == 'texto']
        if textos:
            principal = max(textos, key=lambda c: sum(len(l) for l in c['lineas']))
            capas[:] = [c for c in capas if c['tipo'] != 'texto' or c is principal]
            for c in capas:
                if c['tipo'] == 'fondo-piel':
                    c['piel'] = 'drama'
            n = len(principal['lineas'])
            principal.pop('caja', None)
            principal.pop('cuerpo', None)
            principal.update(x=CX, y=H * 0.44, alinear='centro', color=[255, 255, 255], color_clave=[226, 24, 36], brillo=True, sombra=True, fuente='bebas',
                             cuerpos=[(150 if VERTICAL else 170) if i == n - 1 else (96 if VERTICAL else 110) for i in range(n)])
            principal.pop('rot', None)
            esc['piel'] = 'drama'
            print(f"  {esc['id']}: se quedo sin imagenes -> frase grande", flush=True)
    # REGLA (CEO): un tablero no deja el corcho vacio esperando a que la voz diga la etiqueta:
    # la primera foto entra al empezar y entre foto y foto nunca pasa mas de 1 s.
    fotos = [c for c in capas if c['tipo'] == 'tarjeta' and c.get('chincheta') and 't' in c]
    if len(fotos) >= 2:
        nuevo = {}
        for i, c in enumerate(sorted(fotos, key=lambda c: c['t'])):
            t = round(min(c['t'], esc['inicio'] + 0.3 + 1.0 * i), 2)
            nuevo[id(c)] = t - c['t']
            c['t'] = t
        delta = 0
        for c in capas:
            if id(c) in nuevo:
                delta = nuevo[id(c)]
            elif c['tipo'] == 'nota' and 't' in c:
                c['t'] = round(c['t'] + delta, 2)
        orden = sorted(fotos, key=lambda c: c['t'])
        hilos = [x for x in capas if x['tipo'] == 'hilo']
        for j, c in enumerate(hilos):
            if j + 1 < len(orden):
                c['t'] = round(orden[j + 1]['t'] - 0.2, 2)
                c['de'] = [orden[j]['x'], orden[j]['y'] - 175]
                c['a'] = [orden[j + 1]['x'], orden[j + 1]['y'] - 175]
        sobran = [id(c) for c in hilos[max(0, len(orden) - 1):]]   # un hilo une dos fotos que esten
        capas[:] = [c for c in capas if id(c) not in sobran]
    esc['capas'] = capas
    esc['_limpia'] = True
    return esc


def dibujar_escena(trabajo):
    """Dibuja la escena desde la mitad de su transicion de entrada hasta la mitad de la de salida.
    El tramo de salida lo dibuja ESTE proceso con las dos escenas a la vez."""
    esc, sig, h_prev = trabajo
    quitar_faltantes(esc)
    if sig:
        quitar_faltantes(sig)
    tr = esc.get('transicion')
    h_next = mitad(tr) if sig else 0.0
    f0 = int(round((esc['inicio'] + h_prev) * FPS))
    f1 = int(round((esc['fin'] + h_next) * FPS))
    t_tr = esc['fin'] - h_next
    salida = os.path.join(SAL, esc['id'] + '.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                           '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', salida],
                          stdin=subprocess.PIPE)
    estado, estado_sig = {}, {}
    for f in range(f0, f1):
        t = f / FPS
        if h_next > 0 and t >= t_tr:
            A = cuadro(esc, t, estado, sin_entrada=h_prev > 0, sin_salida=True).astype(np.float32)
            B = cuadro(sig, t, estado_sig, sin_entrada=True).astype(np.float32)
            u = (t - t_tr) / (2 * h_next)
            out = TRANSICIONES[tr['tipo']](A, B, u, tr)
            ff.stdin.write(np.clip(out, 0, 255).astype(np.uint8).tobytes())
        else:
            ff.stdin.write(cuadro(esc, t, estado, sin_entrada=h_prev > 0, sin_salida=h_next > 0).tobytes())
    ff.stdin.close()
    ff.wait()
    for st in (estado, estado_sig):
        for v in st.values():
            if hasattr(v, 'cerrar'):
                v.cerrar()
    _cache.clear()
    _tr.clear()
    return esc['id'], f1 - f0


NOMBRE = 'estilo'
for _a in sys.argv:
    if _a.startswith('--nombre='):
        NOMBRE = _a.split('=', 1)[1]
if NOMBRE != 'estilo':
    SAL = os.path.join(AQUI, 'escenas-' + NOMBRE)


def pegar_todo(doc):
    lista = os.path.join(SAL, 'lista.txt')
    with open(lista, 'w', encoding='utf-8') as fh:
        for e in doc['escenas']:
            fh.write(f"file '{e['id']}.mp4'\n")
    final = os.path.join(AQUI, f'video-{NOMBRE}.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lista, '-i', os.path.join(AQUI, doc['audio']),
                    '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', final], check=True)
    return final


def hoja():
    final = os.path.join(AQUI, f'video-{NOMBRE}.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', final, '-vf',
                    f"fps=1,scale={W // 6}:{H // 6},drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='%{{pts\\:hms}}':x=4:y=4:fontsize=15:fontcolor=yellow:box=1:boxcolor=black@0.7,tile={'10x4' if VERTICAL else '6x7'}",
                    '-q:v', '4', os.path.join(AQUI, 'revision', f'{NOMBRE}_%02d.jpg')], check=True)


def main():
    if '--hoja' in sys.argv:
        hoja()
        return
    os.makedirs(SAL, exist_ok=True)
    doc_nombre = 'escenas.json' if NOMBRE == 'estilo' else f'escenas-{NOMBRE}.json'
    doc = json.load(open(os.path.join(AQUI, doc_nombre), encoding='utf-8'))
    if (doc.get('ancho', 1920), doc.get('alto', 1080)) != (W, H):
        raise SystemExit(f"ERROR: las escenas son de {doc.get('ancho')}x{doc.get('alto')} y el motor dibuja {W}x{H}: "
                         f"falta o sobra --formato=vertical")
    lista = doc['escenas']
    trabajo_todo = []
    for i, e in enumerate(lista):
        sig = lista[i + 1] if i + 1 < len(lista) else None
        h_prev = mitad(lista[i - 1].get('transicion')) if i > 0 else 0.0
        trabajo_todo.append((e, sig, h_prev))
    pedidas = [a for a in sys.argv[1:] if not a.startswith('--')]
    trabajo = [x for x in trabajo_todo if not pedidas or x[0]['id'] in pedidas]
    from multiprocessing import Pool
    n = max(1, min(len(trabajo), (os.cpu_count() or 4) - 1, 8))
    with Pool(n) as pool:
        for ident, nf in pool.imap_unordered(dibujar_escena, trabajo):
            print('escena', ident, nf, 'fotogramas', flush=True)
    if '--sin-pegar' in sys.argv:   # Motion: cada escena va suelta a la mezcla, no hay video entero
        return
    print('final', pegar_todo(doc))


if __name__ == '__main__':
    main()
