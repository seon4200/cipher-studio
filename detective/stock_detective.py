# -*- coding: utf-8 -*-
"""STOCK CON DETECTIVE (20-11-2026). John: «Motion Detective se une a videos de stock, para que no queden tan vacios»;
«cuando hay varias imagenes va un fondo y las cosas mas calmadas, pero cuando hay fondo y poco texto se coloca video»;
«las cosas encima de los videos de stock… ahi si serviria ese estilo tipo difuminado viejo».

Para cada clip de STOCK del montaje ya hecho deja un video que CIPHER pone ENCIMA como capa (el montaje de abajo no se
toca: ni el reparto ni la descarga del stock):
- el plano del Detective de esa frase con DOS o MAS fotos (tablero, firma, registro...): tal cual, calmado;
- el plano de fondo y POCO TEXTO (bandas, golpe, nudo, frase, rotulo, pincel...): con el VIDEO de stock detras en vez del
  corcho o de la foto quieta, con acabado viejo y las cosas de las esquinas encima;
- los planos de papel con letra oscura (hoja, portada, apunte, cuenta...): el stock con las cosas encima, en dos tomas.
Las COSAS (nombre y cargo, banderas, cifras, iconos, la X, calendarios, fuentes) las marca el director (una llamada a
DeepSeek) en la palabra exacta, y el codigo comprueba que no se invente nada.

Uso: python stock_detective.py --acta=<visuals-attempt.json> --estado=<project-state.json> --destino=<carpeta>
       [--env=<.env de CIPHER>] [--mapa=<carpeta del mapamundi>] [--node=node]
Escribe <destino>/manifiesto.json y termina con una linea «RESULTADO {...}»."""
import os, sys, json, re, math, subprocess, unicodedata, difflib, urllib.request, io, contextlib, runpy, shutil, glob

CODIGO = os.path.dirname(os.path.abspath(__file__))
arg = lambda n, d='': next((a.split('=', 1)[1] for a in sys.argv if a.startswith(f'--{n}=')), d)
ACTA, ESTADO, DESTINO, ENV = arg('acta'), arg('estado'), arg('destino'), arg('env')
MAPA, NODE = arg('mapa', os.environ.get('MAPA_DIR', '')), arg('node', 'node')
if not (ACTA and ESTADO and DESTINO):
    raise SystemExit('ERROR: faltan --acta=, --estado= o --destino=')
sys.path.insert(0, CODIGO)
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
import iconos as IC

W, H, FPS = 1080, 1920, 30
CX = 497
NAR, BL = (226, 101, 44), (255, 255, 255)
DET = os.path.join(DESTINO, 'det')
F = lambda n, s: ImageFont.truetype(os.path.join(CODIGO, 'fuentes', f'Poppins-{n}.ttf'), int(s))


def avisa(m):
    print('stock-detective: ' + m, flush=True)


def resultado(ok, motivo, capas=()):
    print('RESULTADO ' + json.dumps({'ok': ok, 'motivo': motivo, 'capas': len(capas)}, ensure_ascii=False), flush=True)
    sys.exit(0)


def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v


def tramo(t, a, b):
    return clamp((t - a) / max(1e-6, b - a))


def sale(u):
    u = clamp(u); c = 1.7
    return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2


def norm(s):
    s = unicodedata.normalize('NFD', str(s).lower())
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn' and (c.isalnum() or c == ' ')).strip()


# ================================================================== 1. el proyecto
estado = json.load(open(ESTADO, encoding='utf-8'))
if str(estado.get('aspectRatio') or '9:16') not in ('9:16', 'vertical'):
    resultado(False, 'por ahora el Detective con stock es solo vertical (los planos nuevos no estan adaptados al horizontal)')
STOCK = [c for c in (estado.get('timelineVideoClips') or []) if c.get('category') == 'stock' and c.get('path') and os.path.exists(c['path'])
         and float(c.get('durationSeconds') or 0) > 0.3]
if not STOCK:
    resultado(False, 'el montaje no tiene clips de stock')
segs = [s for s in (estado.get('newAudioSegments') or []) if s.get('words')] or (estado.get('transcriptSegments') or [])
PAL = []
for s in segs:
    for w in s.get('words') or []:
        if w.get('start') is not None:
            PAL.append(dict(p=str(w.get('word') or w.get('text') or '').strip(), t=round(float(w['start']), 2), f=round(float(w.get('end') or w['start']), 2)))
os.makedirs(DESTINO, exist_ok=True)
avisa(f'{len(STOCK)} clips de stock y {len(PAL)} palabras con tiempo')

# ================================================================== 2. los planos del Detective de todas las frases
real_run = subprocess.run


class _R:
    returncode, stdout, stderr = 0, '', ''


def _sin_motor(cmd, *x, **k):          # se preparan los planos sin dibujarlos: se dibujan abajo, solo los que hacen falta
    if isinstance(cmd, (list, tuple)) and any(str(c).replace(chr(92), '/').endswith('motor.py') for c in cmd):
        return _R()
    return real_run(cmd, *x, **k)


shutil.rmtree(DET, ignore_errors=True)
argv0 = sys.argv[:]
subprocess.run = _sin_motor
sys.argv = ['motion_detective.py', f'--acta={ACTA}', f'--estado={ESTADO}', f'--destino={DET}', '--formato=vertical', '--todas']
try:
    with contextlib.redirect_stdout(io.StringIO()):
        runpy.run_path(os.path.join(CODIGO, 'motion_detective.py'), run_name='__main__')
except SystemExit as e:
    if not os.path.exists(os.path.join(DET, 'escenas-MOTION.json')):
        subprocess.run = real_run; sys.argv = argv0
        resultado(False, 'el Detective no pudo preparar sus planos: ' + str(e)[:200])
finally:
    subprocess.run = real_run; sys.argv = argv0
doc = json.load(open(os.path.join(DET, 'escenas-MOTION.json'), encoding='utf-8'))
ix_ruta = os.path.join(DET, 'material', 'indice.json')
ix = json.load(open(ix_ruta, encoding='utf-8'))
avisa(f"{len(doc['escenas'])} planos del Detective preparados")

# ================================================================== 3. las cosas (el director marca cada una en su palabra)
TIPOS = ('persona', 'lugar', 'bandera', 'fecha', 'cifra', 'icono', 'no', 'lista', 'fuente', 'plazo')
BANDERAS = sorted(os.path.splitext(f)[0] for f in os.listdir(os.path.join(MAPA, 'banderas')) if f.endswith('.svg')) if MAPA and os.path.isdir(os.path.join(MAPA, 'banderas')) else []
DE_PROGRAMA = {'table', 'table-2', 'table-properties', 'layout', 'layout-grid', 'grid', 'grid-2x2', 'list', 'menu', 'file', 'files',
               'folder', 'app-window', 'panel-left', 'columns', 'rows', 'sheet', 'spreadsheet'}
NUMEROS = {'cero': 0, 'uno': 1, 'una': 1, 'un': 1, 'dos': 2, 'tres': 3, 'cuatro': 4, 'cinco': 5, 'seis': 6, 'siete': 7, 'ocho': 8, 'nueve': 9,
           'diez': 10, 'once': 11, 'doce': 12, 'quince': 15, 'veinte': 20, 'veinticuatro': 24, 'treinta': 30, 'cuarenta': 40, 'cincuenta': 50,
           'cien': 100, 'ciento': 100, 'mil': 1000, 'millon': 1e6, 'millones': 1e6}
VOZ = [norm(x['p']) for x in PAL]


def claves():
    K = {}
    if ENV and os.path.exists(ENV):
        for l in open(ENV, encoding='utf-8', errors='ignore'):
            if '=' in l and not l.startswith('#'):
                a, b = l.strip().split('=', 1)
                K[a] = b.strip().strip('"')
    return K


def cerca(i, radio=3):
    return VOZ[max(0, i - radio): i + radio + 1]


def en_voz(txt, i, radio=4):
    ws = [x for x in norm(txt).split() if x]
    return bool(ws) and all(any(w == v or w in v for v in cerca(i, radio)) for w in ws)


def numero_en_voz(valor, i):
    for v in cerca(i, 2):
        d = v.replace('.', '').replace(',', '')
        if d.isdigit() and abs(float(d) - float(valor)) < 1e-6:
            return True
        if NUMEROS.get(v) == float(valor):
            return True
    return False


def nombrada(nombre, i):
    ws = [w for w in norm(nombre).split() if len(w) > 1]
    return bool(ws) and any(difflib.SequenceMatcher(None, w, v).ratio() >= 0.75 for w in ws for v in cerca(i, 2))


def marcar():
    K = claves()
    if not K.get('DEEPSEEK_API_KEY') or not PAL:
        avisa('sin clave de DeepSeek o sin palabras: van los planos, sin cosas encima')
        return []
    lista = ' '.join(f"{i}:{x['p']}" for i, x in enumerate(PAL))
    prompt = f"""Eres el director de un video VERTICAL de noticias con ritmo muy rapido. En pantalla, mientras habla la voz, van
apareciendo COSAS que acompañan a lo que se dice: cada una es un DATO de la palabra que suena y aparece JUSTO en esa palabra.
No repiten la frase: la acompañan.

Tipos de cosa:
- persona: se nombra a una persona. "texto" = su nombre bien escrito; "detalle" = su cargo actual, corto ("presidente de China"):
  siempre en jefes de estado y personas muy conocidas, y en las demas SOLO si lo sabes con seguridad; "pais" = ISO-2 de su pais.
- lugar: un pais, una ciudad o un edificio concreto. "texto" = el nombre; "pais" = ISO-2 en minusculas; "detalle" = que es, corto.
- bandera: un pais que ACTUA en la frase ("Ucrania no la tiene", "soldados salvadoreños"). "pais" = ISO-2.
- fecha: un dia, una fecha, un año o "mañana"/"hoy". "texto" = como lo dice la voz. NO inventes la fecha exacta.
- cifra: un numero que dice la voz. "valor" = el numero; "unidad" = corto; "detalle" = que cuenta, corto.
- icono: una cosa concreta que se ve (guerra, silla, edificio, red, chip, bomba, dinero...). "icono" = nombre de un icono lucide en
  ingles ("swords", "armchair", "building-2", "network", "cpu", "bomb", "banknote", "lock"); "texto" = la palabra. Solo objetos que
  el icono DIBUJA de verdad: "table" es una hoja de calculo, no una mesa; si no hay icono que sea ese objeto, no lo pongas.
- no: una negacion ("no", "sin", "nunca", "ningun", "nadie", "nada"). "sobre" = numero (posicion en tu lista, desde 0) de lo negado, o -1.
- lista: la voz enumera de 2 a 5 cosas seguidas (tambien personas o paises). "elementos" = [{{"palabra": n, "texto": "", "detalle": "",
  "pais": "", "icono": ""}}], cada uno en SU palabra.
- fuente: quien lo dice ("segun la cadena CNN", "lo dice NBC"). "texto" = el medio o la persona.
- plazo: un tiempo que encuadra todo el video ("en las ultimas 24 horas", "faltan 3 dias"). "texto" = corto ("ULTIMAS 24 H").

Reglas: "palabra" es el NUMERO de la palabra de la voz donde aparece; nada inventado (cifras, fechas, fuentes y nombres salen de la voz;
cargo y pais, solo si son seguros); mas o menos una cosa por segundo; una persona o un pais nombrados varias veces: la primera vez
persona/lugar, luego bandera o nada.

VOZ (numero:palabra):
{lista}

Responde SOLO con JSON: {{"cosas": [{{"tipo": "...", "palabra": 0, "texto": "", "detalle": "", "pais": "", "valor": 0, "unidad": "",
"icono": "", "sobre": -1, "elementos": []}}]}}"""
    cuerpo = {'model': 'deepseek-chat', 'max_tokens': 6000, 'temperature': 0.4, 'messages': [{'role': 'user', 'content': prompt}],
              'response_format': {'type': 'json_object'}}
    try:
        req = urllib.request.Request('https://api.deepseek.com/chat/completions', data=json.dumps(cuerpo).encode(),
                                     headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + K['DEEPSEEK_API_KEY']})
        r = json.loads(urllib.request.urlopen(req, timeout=240).read())
        texto = re.sub(r'^```(json)?|```$', '', r['choices'][0]['message']['content'].strip(), flags=re.M).strip()
        open(os.path.join(DESTINO, 'director-respuesta.json'), 'w', encoding='utf-8').write(texto)
        avisa(f"director: {r.get('usage', {}).get('total_tokens', '?')} tokens de DeepSeek")
        bruto = json.loads(texto).get('cosas') or []
    except Exception as e:
        avisa('el director no contesto (' + str(e)[:120] + '): van los planos, sin cosas encima')
        return []
    buenas = []
    for k, c in enumerate(bruto):
        t, i = c.get('tipo'), c.get('palabra')
        ok = t in TIPOS and isinstance(i, int) and 0 <= i < len(PAL)
        if ok and c.get('pais') and c['pais'].lower() not in BANDERAS:
            c['pais'] = ''
        if ok and t in ('fecha', 'fuente') and not en_voz(c.get('texto', ''), i):
            ok = False
        if ok and t == 'cifra' and not numero_en_voz(c.get('valor', -1), i):
            ok = False
        if ok and t == 'bandera' and not c.get('pais'):
            ok = False
        if ok and t == 'icono' and (not IC.existe(c.get('icono', '')) or c.get('icono') in DE_PROGRAMA):
            ok = False
        if ok and t == 'persona' and not nombrada(c.get('texto', ''), i):
            ok = False
        if ok and t == 'lista':
            els = [e for e in c.get('elementos') or [] if isinstance(e.get('palabra'), int) and 0 <= e['palabra'] < len(PAL)]
            for e in els:
                if e.get('pais') and e['pais'].lower() not in BANDERAS:
                    e['pais'] = ''
            c['elementos'] = els
            ok = len(els) >= 2
        if ok:
            c['t'] = PAL[i]['t']; c['_k'] = k
        buenas.append(c if ok else None)
    nuevo = {k: n for n, k in enumerate(k for k, c in enumerate(buenas) if c is not None)}
    final = [c for c in buenas if c is not None]
    for c in final:
        if c['tipo'] == 'no':
            c['sobre'] = nuevo.get(c.get('sobre', -1), -1)
    avisa(f'{len(final)} cosas marcadas ({len(bruto) - len(final)} descartadas por no estar en la voz o no existir)')
    return final


COSAS = marcar()

# ================================================================== 4. que va en cada clip de stock (la regla de John)
FOTOS = ('tarjeta', 'foto-cinta', 'collage', 'tele', 'cartel', 'registro')
FONDO = ('fondo-piel', 'lugar', 'vecinos', 'hilos', 'fondo-media', 'ascuas')


ORIGINALES = list(doc['escenas'])          # las copias que se añaden abajo (SD...) no cuentan al buscar la escena de un clip


def escena_de(a, b):
    m = (a + b) / 2
    e = next((x for x in ORIGINALES if abs(x['inicio'] - a) < 0.06), None)
    return e or next((x for x in ORIGINALES if x['inicio'] - 0.01 <= m < x['fin']), None)


def es_papel(e):
    return str(e.get('piel', '')).startswith('expediente') or any(
        x.get('tipo') == 'texto' and not x.get('caja') and tuple(x.get('color') or (255, 255, 255))[:3] < (120, 120, 120) for x in e['capas'])


def textos_de(e):
    out = []
    for x in e['capas']:
        for k in ('lineas', 'texto', 'etiqueta', 'titulo', 'nombre'):
            v = x.get(k)
            if isinstance(v, str):
                out.append(v)
            elif isinstance(v, list):
                out += [str(s) for s in v if isinstance(s, (str, int, float))]
    return norm(' '.join(out))


for e in doc['escenas']:
    e['transicion'] = None                 # cortes secos: el video encaja al fotograma con su hueco del montaje
    e.pop('entrada', None); e.pop('salida', None)
TRABAJO, pedidas = [], []
for n, c in enumerate(sorted(STOCK, key=lambda c: float(c['startSeconds']))):
    a = float(c['startSeconds']); b = a + float(c['durationSeconds'])
    e = escena_de(a, b)
    item = dict(clip=c, a=a, b=b, id=f'SD{n:03d}', escena=e['id'] if e else None)
    if e is None:
        item['tipo'] = 'stock'
    else:
        n_fotos = sum(1 for x in e['capas'] if x.get('tipo') in FOTOS)
        if n_fotos >= 2:
            item['tipo'] = 'detective'
        elif es_papel(e):
            item['tipo'] = 'stock'
        else:
            item['tipo'] = 'detective-stock'
            clave = 'v_' + item['id'] + '_stock'
            ix[clave] = {'archivo': c['path'], 'origen': 'stock-cipher'}
            e['capas'] = [dict(tipo='fondo-media', material=clave, desde=float(c.get('sourceStart') or 0.0), zoom=[1.0, 1.07], oscuro=0.3,
                               bn=0.25, tinte=[255, 176, 120], tinte_fuerza=0.08)] + [x for x in e['capas'] if x.get('tipo') not in FONDO]
            e['piel'] = 'cine'
        if item['tipo'] != 'stock':
            # el plano se dibuja justo en el hueco del clip de stock (sus piezas siguen en sus segundos)
            ec = json.loads(json.dumps(e)); ec['id'] = item['id']; ec['inicio'], ec['fin'] = a, b
            doc['escenas'].append(ec); pedidas.append(item['id'])
        item['textos'] = textos_de(e)
    TRABAJO.append(item)
json.dump(ix, open(ix_ruta, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(doc, open(os.path.join(DET, 'escenas-STOCK.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
cuenta = {t: sum(1 for x in TRABAJO if x['tipo'] == t) for t in ('detective-stock', 'detective', 'stock')}
avisa(f"reparto: {cuenta['detective-stock']} con el video detras, {cuenta['detective']} tablero calmado, {cuenta['stock']} stock con cosas")
if pedidas:
    avisa('dibujando ' + str(len(pedidas)) + ' planos del Detective')
    p = real_run([sys.executable, '-u', os.path.join(CODIGO, 'motor.py'), f'--proyecto={DET}', '--nombre=STOCK', '--formato=vertical',
                  '--sin-pegar'] + pedidas, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if p.returncode != 0:
        avisa('el motor del Detective fallo: ' + (p.stderr or '')[-300:])

# ================================================================== 5. las piezas de las cosas
def con_sombra(im, r=10, fuerza=150, dy=6):
    m = r * 3
    s = Image.new('RGBA', (im.width + 2 * m, im.height + 2 * m), (0, 0, 0, 0))
    a = Image.new('L', s.size, 0)
    a.paste(im.getchannel('A'), (m, m + dy))
    s.putalpha(a.filter(ImageFilter.GaussianBlur(r)).point(lambda v: v * fuerza // 255))
    s.alpha_composite(im, (m, m))
    return s


def texto_img(txt, fuente, color=BL, esp=0, sombra=True):
    w = int(sum(fuente.getlength(ch) + esp for ch in txt) - esp + 4)
    asc, desc = fuente.getmetrics()
    im = Image.new('RGBA', (max(4, w), asc + desc + 6), (0, 0, 0, 0))
    d = ImageDraw.Draw(im); x = 2
    for ch in txt:
        d.text((x, 2), ch, font=fuente, fill=tuple(color) + (255,)); x += fuente.getlength(ch) + esp
    return con_sombra(im, 6, 170, 3) if sombra else im


def pegar(dst, im, cx, cy, alfa=1.0, escala=1.0):
    if im is None or alfa <= 0.01:
        return
    if abs(escala - 1) > 0.01:
        im = im.resize((max(1, int(im.width * escala)), max(1, int(im.height * escala))), Image.BILINEAR)
    if alfa < 0.99:
        im = im.copy(); im.putalpha(im.getchannel('A').point(lambda v: int(v * alfa)))
    dst.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))


_ban = {}


def bandera(pais, ancho=150):
    """Las banderas del mapamundi (OpenMoji, CC BY-SA 4.0: el video que las enseñe lleva su credito), pasadas a PNG una vez."""
    pais = (pais or '').lower()
    if not pais or not MAPA:
        return None
    cache = os.path.join(CODIGO, 'banderas-png')
    ruta = os.path.join(cache, pais + '.png')
    if not os.path.exists(ruta) and pais not in _ban:
        _ban[pais] = True
        script = os.path.join(CODIGO, 'banderas_png.js')
        if os.path.exists(script):
            real_run([NODE, script, cache, pais, MAPA], capture_output=True, timeout=120)
    if not os.path.exists(ruta):
        return None
    USADAS.add(pais)
    im = Image.open(ruta).convert('RGBA')
    caja = im.getbbox()
    im = im.crop(caja) if caja else im
    return im.resize((ancho, int(ancho * im.height / im.width)), Image.LANCZOS)


USADAS = set()


def etiqueta(nombre, detalle='', pais='', icono=None):
    a = texto_img(nombre.upper(), F('Bold', 42), esp=2, sombra=False)
    b = texto_img(detalle, F('Regular', 30), (225, 222, 215), sombra=False) if detalle else None
    ban = bandera(pais, 64) if pais else None
    ico = IC.icono(icono, 52, NAR, 2.4) if icono else None
    izq = (ban.width + 16) if ban else ((ico.width + 12) if ico else 0)
    w = izq + max(a.width, b.width if b else 0) + 34
    h = a.height + (b.height if b else 0) + 22
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, w - 1, h - 1], 10, fill=(16, 15, 14, 205)); d.rectangle([0, 0, 7, h - 1], fill=NAR + (255,))
    x = 20
    if ban:
        im.paste(ban, (x, (h - ban.height) // 2), ban); x += ban.width + 14
    elif ico:
        im.alpha_composite(ico, (x - 6, (h - ico.height) // 2)); x += ico.width + 6
    im.alpha_composite(a, (x, 8))
    if b:
        im.alpha_composite(b, (x, 8 + a.height - 4))
    return con_sombra(im, 10, 140, 5)


def ficha_persona(nombre, detalle, pais):
    ban = bandera(pais, 180)
    a = texto_img(nombre.upper(), F('Bold', 42), esp=1)
    fc = F('Regular', 27); lineas, ln = [], ''
    for w_ in (detalle or '').split():
        if ln and fc.getlength(ln + ' ' + w_) > 230:
            lineas.append(ln); ln = w_
        else:
            ln = (ln + ' ' + w_).strip()
    if ln:
        lineas.append(ln)
    bs = [texto_img(x, fc, (228, 224, 216)) for x in lineas[:2]]
    w = max([ban.width if ban else 0, a.width, 250] + [x.width for x in bs]) + 20
    h = (ban.height + 16 if ban else 0) + a.height + sum(x.height - 10 for x in bs) + 10
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); y = 0
    if ban:
        fb = con_sombra(ban, 8, 160, 4); im.alpha_composite(fb, ((w - fb.width) // 2, -18)); y = ban.height + 16
    im.alpha_composite(a, ((w - a.width) // 2, y)); y += a.height - 8
    for x in bs:
        im.alpha_composite(x, ((w - x.width) // 2, y)); y += x.height - 12
    return im


def calendario(txt):
    w, h = 200, 210
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, w - 1, h - 1], 14, fill=(242, 238, 230, 255))
    d.rounded_rectangle([0, 0, w - 1, 62], 14, fill=NAR + (255,)); d.rectangle([0, 40, w - 1, 62], fill=NAR + (255,))
    t = texto_img(txt.upper(), F('Bold', 34 if len(txt) <= 7 else 26), esp=2, sombra=False)
    im.alpha_composite(t, ((w - t.width) // 2, 31 - t.height // 2 + 2))
    ic = IC.icono('calendar-days', 110, (40, 38, 36), 2.2)
    if ic:
        im.alpha_composite(ic, ((w - ic.width) // 2, 78))
    return con_sombra(im.rotate(-4, expand=True, resample=Image.BICUBIC), 10, 160, 6)


def icono_suelto(nombre):
    ic = IC.icono(nombre, 150, BL, 2.6)
    if ic is None:
        return None
    L = 250
    im = Image.new('RGBA', (L, L), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse([0, 0, L - 1, L - 1], fill=(20, 19, 18, 225), outline=NAR + (255,), width=6)
    im.alpha_composite(ic, ((L - ic.width) // 2, (L - ic.height) // 2))
    return con_sombra(im, 12, 190, 6)


def fuente_pildora(txt):
    a = texto_img('FUENTE', F('Regular', 26), (200, 196, 190), esp=3, sombra=False)
    b = texto_img(txt.upper(), F('Bold', 34), esp=2, sombra=False)
    w, h = a.width + b.width + 46, max(a.height, b.height) + 16
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, w - 1, h - 1], h // 2, fill=(16, 15, 14, 215), outline=NAR + (255,), width=3)
    im.alpha_composite(a, (18, (h - a.height) // 2 + 2)); im.alpha_composite(b, (a.width + 30, (h - b.height) // 2))
    return con_sombra(im, 8, 130, 4)


def cifra_img(valor, unidad, detalle):
    v = texto_img(f'{valor:,}'.replace(',', '.'), F('Bold', 230), esp=2)
    s = texto_img(' '.join(x for x in (unidad, detalle) if x).upper()[:28], F('SemiBold', 34), esp=4)
    im = Image.new('RGBA', (max(v.width, s.width), v.height + s.height - 30), (0, 0, 0, 0))
    im.alpha_composite(v, ((im.width - v.width) // 2, 0)); im.alpha_composite(s, ((im.width - s.width) // 2, v.height - 34))
    return im


# ================================================================== 6. cuando y donde se ve cada cosa (en el tiempo del video)
def clip_de(t):
    return next((x for x in TRABAJO if x['a'] - 1e-3 <= t < x['b']), None)


OBJ = []
for c in COSAS:
    o = dict(c=c, t0=c['t'], zona='', anim='', img=None)
    tp = c['tipo']
    if tp == 'persona':
        o.update(img=etiqueta(c.get('texto', ''), c.get('detalle', ''), c.get('pais', '')), anim='desliza', zona='arriba-izq')
    elif tp == 'lugar':
        o.update(img=etiqueta(c.get('texto', ''), c.get('detalle', ''), icono='map-pin'), anim='desliza', zona='arriba-izq')
    elif tp == 'bandera':
        b = bandera(c.get('pais'), 220)
        o.update(img=con_sombra(b, 10, 170, 6) if b else None, anim='pop', zona='arriba-der')
    elif tp == 'fecha':
        o.update(img=calendario(c.get('texto', '')), anim='pop', zona='arriba-der')
    elif tp == 'cifra':
        o.update(anim='cuenta', zona='arriba-centro')
    elif tp == 'icono':
        o.update(img=icono_suelto(c.get('icono')), anim='cae', zona='centro')
    elif tp == 'fuente':
        o.update(img=fuente_pildora(c.get('texto', '')), anim='desliza', zona='abajo-izq')
    elif tp == 'plazo':
        o.update(anim='plazo', zona='plazo')
    elif tp == 'no':
        o.update(anim='x')
    elif tp == 'lista':
        o.update(anim='lista', zona='centro',
                 fichas=[(PAL[e['palabra']]['t'], ficha_persona(e.get('texto', ''), e.get('detalle', ''), e.get('pais', ''))) for e in c['elementos']])
    cl = clip_de(c['t'])
    # REGLA: una cosa se ve al menos 0,9 s (hasta el final de su clip si llega antes); el plazo, todo el video
    o['t1'] = (TRABAJO[-1]['b'] + 1) if tp == 'plazo' else max(c['t'] + 0.9, cl['b'] if cl else c['t'] + 0.9)
    if tp == 'lista':
        o['t1'] = max(o['t1'], max(PAL[e['palabra']]['t'] for e in c['elementos']) + 1.0)
    OBJ.append(o)
for zona in ('arriba-izq', 'abajo-izq', 'arriba-centro'):          # en un sitio de uno, la nueva releva a la anterior
    g = sorted((o for o in OBJ if o['zona'] == zona), key=lambda o: o['t0'])
    for a_, b_ in zip(g, g[1:]):
        if b_['t0'] < a_['t1']:
            a_['t1'] = b_['t0']
for o in OBJ:                                                       # la X y lo que niega, juntas
    if o['anim'] == 'x' and 0 <= o['c'].get('sobre', -1) < len(OBJ):
        tg = OBJ[o['c']['sobre']]; tg['t1'] = max(tg['t1'], o['t0'] + 0.9); o['t1'] = tg['t1']
for zona, paso in (('centro', 270), ('arriba-der', 230)):           # las que coinciden, en fila
    g = sorted((o for o in OBJ if o['zona'] == zona and o['anim'] != 'lista'), key=lambda o: o['t0'])
    bloques, actual, fin = [], [], -1.0
    for o in g:
        if actual and o['t0'] >= fin:
            bloques.append(actual); actual = []; fin = -1.0
        actual.append(o); fin = max(fin, o['t1'])
    if actual:
        bloques.append(actual)
    for bl in bloques:
        for j, o in enumerate(bl):
            o['fila'] = (j, len(bl), paso)


def lugar_de(o):
    z = o['zona']
    if z == 'arriba-izq':
        return (80 + o['img'].width / 2, 250)
    if z == 'arriba-der':
        j, n, paso = o.get('fila', (0, 1, 0)); return (850 - (n - 1 - j) * paso, 330)
    if z == 'arriba-centro':
        return (CX, 400)
    if z == 'abajo-izq':
        return (80 + o['img'].width / 2, 1020)
    j, n, paso = o.get('fila', (0, 1, 0))
    return (CX + (j - (n - 1) / 2) * paso, 720)


def caja_de(o):
    if o.get('img') is None:
        return (CX - 150, 570, CX + 150, 870)
    x, y = lugar_de(o)
    return (x - o['img'].width / 2, y - o['img'].height / 2, x + o['img'].width / 2, y + o['img'].height / 2)


def pintar_x(dst, caja, u):
    x0, y0, x1, y1 = caja; m = 0.12 * (x1 - x0)
    x0, y0, x1, y1 = x0 + m, y0 + m, x1 - m, y1 - m
    d = ImageDraw.Draw(dst, 'RGBA'); g = int(max(18, (x1 - x0) * 0.11))
    for k, (a, b) in enumerate((((x0, y0), (x1, y1)), ((x1, y0), (x0, y1)))):
        v = tramo(u, k * 0.5, k * 0.5 + 0.5)
        if v <= 0:
            continue
        e = (a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v)
        for s in range(3):
            of = (s - 1) * g * 0.18
            d.line([(a[0] + of, a[1] - of), (e[0] + of, e[1] - of)], fill=NAR + (235,), width=int(g * (1 - abs(s - 1) * 0.35)))


_cache = {}
FIN_VIDEO = max(x['b'] for x in TRABAJO)


def pintar_plazo(dst, t, o):
    u = tramo(t, o['t0'], o['t0'] + 0.3)
    if ('plazo', id(o)) not in _cache:
        _cache[('plazo', id(o))] = (IC.icono('clock', 40, BL, 2.4), texto_img(o['c'].get('texto', '').upper(), F('Bold', 30), esp=3, sombra=False))
    ic, tx = _cache[('plazo', id(o))]
    x0, y0, x1 = 90, 1345, 905
    d = ImageDraw.Draw(dst, 'RGBA'); a = int(220 * clamp(u * 2))
    d.rounded_rectangle([x0, y0, x1, y0 + 50], 25, fill=(16, 15, 14, a))
    d.rounded_rectangle([x0 + 4, y0 + 4, x0 + 4 + (x1 - x0 - 8) * clamp(t / FIN_VIDEO), y0 + 46], 21, fill=NAR + (int(a * 0.9),))
    if u > 0.3 and ic is not None:
        dst.alpha_composite(ic, (x0 + 14, y0 + 5)); dst.alpha_composite(tx, (x0 + 64, y0 + 25 - tx.height // 2))


ESQUINAS = ('arriba-izq', 'arriba-der', 'abajo-izq')


def pintar_cosas(dst, t, item):
    vivas = [o for o in OBJ if o['t0'] <= t < o['t1']]
    if item['tipo'] == 'detective-stock':
        # sobre un plano del Detective: solo las esquinas de arriba y la fuente, y nunca lo que el plano ya escribe
        vivas = [o for o in vivas if o['zona'] in ESQUINAS and not (norm(o['c'].get('texto', '')) and norm(o['c'].get('texto', '')) in item['textos'])]
    n = 0
    for o in vivas:
        u = tramo(t, o['t0'], o['t0'] + 0.22); a = o['anim']
        if a in ('desliza', 'pop', 'cae') and o.get('img') is None:
            continue
        n += a != 'plazo'
        if a == 'desliza':
            x, y = lugar_de(o); pegar(dst, o['img'], x - 60 * (1 - sale(u)), y, alfa=clamp(u * 2))
        elif a == 'pop':
            x, y = lugar_de(o); pegar(dst, o['img'], x, y, alfa=clamp(u * 3), escala=0.55 + 0.45 * sale(u))
        elif a == 'cae':
            x, y = lugar_de(o); pegar(dst, o['img'], x, y - 140 * (1 - sale(u)), alfa=clamp(u * 3))
        elif a == 'cuenta':
            c = o['c']; v = float(c.get('valor', 0)); k = sale(tramo(t, o['t0'], o['t0'] + 0.5))
            num = int(round(v * k)) if v >= 1 else v
            clave = ('cifra', id(o), num)
            if clave not in _cache:
                _cache[clave] = cifra_img(num, c.get('unidad', ''), c.get('detalle', ''))
            pegar(dst, _cache[clave], CX, 400, alfa=clamp(u * 3), escala=0.8 + 0.2 * sale(u))
        elif a == 'lista':
            fichas = o['fichas']; nf = len(fichas); paso = min(300, 820 / nf)
            for j, (tj, im) in enumerate(fichas):
                if t >= tj:
                    v = tramo(t, tj, tj + 0.2)
                    pegar(dst, im, CX + (j - (nf - 1) / 2) * paso, 935, alfa=clamp(v * 3), escala=0.6 + 0.4 * sale(v))
        elif a == 'x':
            # REGLA (20-11-2026): la X solo tacha una cosa que esta a la vista (un icono, una bandera...). Sin ella, en el
            # centro de un video de stock caia sobre la cara de una persona cualquiera: eso no se dibuja nunca.
            obj = OBJ[o['c'].get('sobre', -1)] if 0 <= o['c'].get('sobre', -1) < len(OBJ) else None
            if obj is not None and obj['t0'] <= t < obj['t1'] and obj.get('img') is not None:
                pintar_x(dst, caja_de(obj), tramo(t, o['t0'], o['t0'] + 0.28))
            else:
                n -= 1
        elif a == 'plazo':
            pintar_plazo(dst, t, o)
    return n


# ================================================================== 7. el acabado viejo y la pasada que lo pega todo
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
VIN = np.clip(1.08 - 0.55 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) ** 1.1, 0.35, 1.0)[..., None]
GRANO = [np.random.default_rng(k).normal(0, 6.5, (H // 2, W // 2, 1)).astype(np.float32) for k in range(6)]


class Lector:
    def __init__(self, ruta, desde=0.0):
        self.p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', f'{max(0.0, desde):.3f}', '-i', ruta, '-vf',
                                   f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS}',
                                   '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        self.k, self.ultimo = -1, np.zeros((H, W, 3), np.uint8)

    def en(self, k):
        while self.k < k:
            b = self.p.stdout.read(W * H * 3)
            if len(b) < W * H * 3:
                break
            self.ultimo = np.frombuffer(b, np.uint8).reshape(H, W, 3); self.k += 1
        return self.ultimo

    def cerrar(self):
        try:
            self.p.stdout.close(); self.p.kill()
        except Exception:
            pass


def gradear(x):
    x = x.astype(np.float32); g = x.mean(axis=2, keepdims=True)
    x = g + (x - g) * 0.8
    x = (x - 128) * 1.08 + 128
    x = x * 0.94 + np.array([255, 176, 120], np.float32) * 0.06
    return np.clip(x, 0, 255).astype(np.uint8)


def mitad_en_palabra(a, b):
    m = a + (b - a) / 2
    cerca_ = [w['t'] for w in PAL if a + 0.6 <= w['t'] <= b - 0.6]
    return min(cerca_, key=lambda x: abs(x - m)) if cerca_ else m


def componer(item):
    """El video final de la capa: el plano dibujado (o el stock) + las cosas + el acabado."""
    a, b, tipo = item['a'], item['b'], item['tipo']
    nf = max(1, int(round((b - a) * FPS)))
    salida = os.path.join(DESTINO, item['id'] + '.mp4')
    if tipo == 'stock':
        fuente = item['clip']['path']
        partido = (b - a) >= 1.4
        m = mitad_en_palabra(a, b) if partido else b
    else:
        fuente = os.path.join(DET, 'escenas-STOCK', item['id'] + '.mp4')
        if not os.path.exists(fuente):
            return None
        m = b
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-an', salida], stdin=subprocess.PIPE)
    lect = Lector(fuente)
    try:
        for f in range(nf):
            t = a + f / FPS
            fr = lect.en(f)
            if tipo == 'detective':                     # el tablero calmado: tal cual
                ff.stdin.write(np.ascontiguousarray(fr).tobytes()); continue
            if tipo == 'stock':
                fr = gradear(fr)
                segunda = t >= m
                z = (1.3 if segunda else 1.0) + 0.05 * tramo(t, m if segunda else a, (b if segunda else m) + 0.6)
                foco = (0.42, 0.4) if segunda else (0.5, 0.45)
                bw, bh = W / z, H / z
                x0 = clamp(foco[0] * W - bw / 2, 0, W - bw); y0 = clamp(foco[1] * H - bh / 2, 0, H - bh)
                im = Image.fromarray(fr).resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + bw, y0 + bh)).convert('RGBA')
            else:
                im = Image.fromarray(fr).convert('RGBA')
            capa = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            n = pintar_cosas(capa, t, item)
            if tipo == 'stock' and n >= 2:                  # con dos o mas cosas, la imagen se apaga un poco
                im = Image.blend(im, Image.new('RGBA', (W, H), (0, 0, 0, 255)), 0.28 * clamp((n - 1) / 1.5))
            im.alpha_composite(capa)
            x = np.asarray(im.convert('RGB')).astype(np.float32) * VIN
            x += np.repeat(np.repeat(GRANO[f % len(GRANO)], 2, axis=0), 2, axis=1)
            if tipo == 'stock' and m < b and 0 <= t - m < 3 / FPS:   # la segunda toma entra con un destello calido
                k = [0.55, 0.3, 0.12][min(2, int((t - m) * FPS))]
                x = x + (np.array([255, 214, 170], np.float32) - x) * k
            ff.stdin.write(np.clip(x, 0, 255).astype(np.uint8).tobytes())
    finally:
        lect.cerrar(); ff.stdin.close(); ff.wait()
    return salida if os.path.exists(salida) else None


capas = []
for n, item in enumerate(TRABAJO, 1):
    avisa(f"capa {n} de {len(TRABAJO)} ({item['tipo']}, {item['a']:.1f}-{item['b']:.1f} s)")
    ruta = componer(item)
    if not ruta:
        avisa(f"capa {n}: no salio el video, se deja el stock de abajo tal cual"); continue
    capas.append(dict(sceneId=str(item['clip'].get('sceneId', '')), clipId=str(item['clip'].get('id', '')), inicio=round(item['a'], 4),
                      duracion=round(item['b'] - item['a'], 4), ruta=ruta, tipo=item['tipo'],
                      # sobre un plano del Detective no van subtitulos: ya lleva su titulo
                      sinSubtitulos=item['tipo'] in ('detective', 'detective-stock')))
man = dict(version=1, creado=__import__('datetime').datetime.now().isoformat(timespec='seconds'), capas=capas,
           cosas=len(COSAS), banderas=sorted(USADAS),
           credito='Banderas: OpenMoji, CC BY-SA 4.0' if USADAS else '')
tmp = os.path.join(DESTINO, 'manifiesto.json.tmp')
json.dump(man, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
os.replace(tmp, os.path.join(DESTINO, 'manifiesto.json'))
shutil.rmtree(DET, ignore_errors=True)
resultado(True, f"{len(capas)} capas: " + ', '.join(f"{v} {k}" for k, v in cuenta.items() if v), capas)
