# DETECTIVE COMO ESTILO DE MOTION (18-11-2026). De un acta del director de CIPHER a un clip por escena.
#
# Lo que entra es lo mismo que recibe Motion «objetos»: el acta (`visuals-attempt.json`) con el texto, el
# titular, los rotulos y las fotos ya verificadas de cada escena (las de `scenes/<id>.json`, junto al acta).
# Lo que sale es un mp4 por escena, con la duracion EXACTA de su hueco en fotogramas, y `manifiesto-detective.json`.
#
# NO busca nada nuevo ni pregunta a la IA: usa las fotos que CIPHER ya miro y elige la receta por reglas del
# codigo (fotos que hay, cifra o año en la voz, pregunta...). Asi no cuesta dinero y tarda solo lo que se dibuja.
# Cada escena va SUELTA (corte seco a cada lado): la mezcla la coloca entre clips de otras fuentes.
#
#   python motion_detective.py --acta=<visuals-attempt.json> --estado=<project-state.json> --destino=<carpeta>
#                              [--formato=vertical] [--escenas=0,1,2]
import os, sys, json, re, shutil, hashlib, subprocess, unicodedata

CODIGO = os.path.dirname(os.path.abspath(__file__))
arg = lambda n, d='': next((a.split('=', 1)[1] for a in sys.argv if a.startswith(f'--{n}=')), d)
ACTA, ESTADO, DESTINO = arg('acta'), arg('estado'), arg('destino')
FORMATO = arg('formato', 'horizontal')
SOLO = [x for x in arg('escenas').split(',') if x]
if not (ACTA and ESTADO and DESTINO):
    raise SystemExit('ERROR: faltan --acta=, --estado= o --destino=')
os.makedirs(os.path.join(DESTINO, 'material'), exist_ok=True)
os.makedirs(os.path.join(DESTINO, 'revision'), exist_ok=True)
# el director del estilo se importa para usar SUS recetas y sus posiciones (las mismas del Detective entero)
sys.argv += [f'--proyecto={DESTINO}', f'--formato={FORMATO}']
sys.path.insert(0, CODIGO)
import director_auto as D

FPS = 30
SENSIBLE = D.SENSIBLE


def norm(s):
    return D.norm(s)


def avisa(*x):
    print(*x, flush=True)


# ------------------------------------------------------------------ lo que trae CIPHER
acta = json.load(open(ACTA, encoding='utf-8'))
estado = json.load(open(ESTADO, encoding='utf-8'))
dir_acta = os.path.dirname(os.path.abspath(ACTA))
segs = {str(s['id']): s for s in acta.get('segments') or []}
decs = {str(s['id']): s for s in acta.get('decisions') or []}
estr = acta.get('structuredScenes') or []

# las palabras de la voz con su tiempo (las de Whisper al generar la voz): para que el rotulo salga cuando se dice
# (si el proyecto va con el audio original y no hay voz nueva, las de su transcripcion)
def _palabras(clave):
    return [(w.get('word', w.get('text', '')).strip(), float(w['start'])) for sg in estado.get(clave) or []
            for w in (sg.get('words') or []) if 'start' in w]
palabras = _palabras('newAudioSegments') or _palabras('transcriptSegments')
json.dump({'segments': [{'words': [{'word': w, 'start': t, 'end': t + 0.2} for w, t in palabras]}]},
          open(os.path.join(DESTINO, 'transcripcion.json'), 'w', encoding='utf-8'), ensure_ascii=False)


def fotos_de(sid):
    """Las fotos que CIPHER ya puso y verifico en la escena (sin repetir)."""
    ruta = os.path.join(dir_acta, 'scenes', f'{sid}.json')
    if not os.path.exists(ruta):
        return []
    out = []
    for sc in json.load(open(ruta, encoding='utf-8')).get('scenes') or []:
        im = sc.get('images') or {}
        for v in (im.values() if isinstance(im, dict) else im):
            if isinstance(v, str) and v and not v.startswith('assets/'):
                p = os.path.normpath(os.path.join(dir_acta, v))
                if os.path.exists(p) and p not in out:
                    out.append(p)
    return out


indice = {}


def poner_material(clave, ruta):
    """Copia la foto al material del estilo como PNG (algunas llegan en webp/avif con nombre .jpg)."""
    dst = os.path.join(DESTINO, 'material', clave + '.png')
    if not os.path.exists(dst):
        try:
            from PIL import Image
            Image.open(ruta).convert('RGB').save(dst)
        except Exception:
            r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', ruta, '-frames:v', '1', dst])
            if r.returncode != 0 or not os.path.exists(dst):
                return False
    indice[clave] = {'archivo': clave + '.png', 'origen': 'cipher', 'de': ruta}
    return True


# ------------------------------------------------------------------ la receta de cada escena (por reglas)
NUMERO = re.compile(r'(?<![\w.])(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)(\s*%|\s+(?:mil\s+millones|millones|mil|años|por\s+ciento|dólares|personas))?', re.I)


def lineas_de(titulo, texto):
    base = (titulo or '').strip() or ' '.join(texto.split()[:6])
    base = re.sub(r'\s+', ' ', base.replace('\n', ' ')).upper()
    if D.VERTICAL:
        return D.partir_para_vertical([base])
    return D.partir_para_vertical([base], 24, 3)


def clave_de(lineas, etiquetas):
    ws = [w for l in lineas for w in l.split()]
    eti = {norm(x) for e in etiquetas for x in e.split()}
    for w in ws:
        if norm(w) in eti and len(norm(w)) > 3:
            return [w]
    largas = sorted(ws, key=lambda w: -len(norm(w)))
    return largas[:1] if largas and len(norm(largas[0])) >= 5 else []


def decidir(i, sid, texto, dec, fotos, previa):
    titulo = dec.get('onScreenTitle') or ''
    etiquetas = [str(x).upper() for x in (dec.get('onScreenLabels') or []) if str(x).strip()]
    lineas = lineas_de(titulo, texto)
    d = {'lineas': lineas, 'clave': clave_de(lineas, etiquetas), 'recortes': []}
    n = len(fotos)
    num = NUMERO.search(texto)
    anio = re.search(r'\b(1[5-9]\d\d|20\d\d)\b', texto)
    if n >= 2:
        r = 'tablero'
        d['tarjetas'] = [{'en': f'f{k}', 'que': '', 'etiqueta': (etiquetas[k] if k < len(etiquetas) else '')} for k in range(min(n, 4))]
    elif anio and n:
        r = 'anio'
        d['anio'] = anio.group(1)
        d['tarjetas'] = [{'en': 'f0', 'que': ''}]
    elif num and not anio:
        r = 'cifra'
        v = float(num.group(1).replace('.', '').replace(',', '.')) if re.search(r'[.,]\d{3}', num.group(1)) else float(num.group(1).replace(',', '.'))
        suf = (num.group(2) or '').strip().upper()
        suf = {'POR CIENTO': ' %', '%': ' %'}.get(suf, (' ' + suf) if suf else '')
        if v >= 100000 or v <= 0:
            r = 'frase'
        else:
            d['cifra'] = {'valor': v, 'sufijo': suf, 'palabra': num.group(1)}
    elif '?' in texto or '¿' in texto:
        r = 'pregunta' if n else 'tarjeta'
    elif n == 1:
        # con una foto se alternan tres maneras de ponerla de fondo (nunca la misma seguida)
        r = ['frase', 'rotulo', 'pincel'][i % 3]
    else:
        r = 'tiras' if len(lineas) <= 3 and i % 2 else 'tarjeta'
    if r == previa:
        r = {'frase': 'rotulo', 'rotulo': 'frase', 'pincel': 'frase', 'tarjeta': 'tiras', 'tiras': 'tarjeta'}.get(r, r)
    if r == 'tiras' and len(lineas) > 3:
        r = 'tarjeta'
    if r in D.RECETAS_MEDIA:
        d['fondo'] = {'en': 'f0', 'que': ''}
    d['receta'] = r
    return d


# ------------------------------------------------------------------ escenas en el formato del motor
escenas, por_id, previa, sin_foto = [], {}, None, []
mat = {}
for i, sc in enumerate(estr):
    sid = str(sc['id'])
    if SOLO and sid not in SOLO:
        continue
    f0, f1 = int(sc['startFrame']), int(sc['endFrame'])
    if f1 <= f0:
        continue
    seg, dec = segs.get(sid, {}), decs.get(sid, {})
    texto = seg.get('text', '')
    eid = f'M{i:03d}'
    ini, fin = f0 / FPS, f1 / FPS
    e = {'id': eid, 'inicio': ini, 'fin': fin, 'texto': texto,
         'palabras': [(w, t) for w, t in palabras if ini - 0.2 <= t < fin]}
    if not e['palabras']:
        e['palabras'] = [(w, ini + 0.1 + 0.25 * k) for k, w in enumerate(texto.split())]
    fotos = fotos_de(sid)
    # REGLA DE JOHN (12-11): siempre sale imagen. Una escena sin ninguna foto verificada NO se ofrece: su
    # hueco se lo lleva otra fuente (stock, visuales). Mejor que un cartel de texto sobre rojo.
    if not fotos:
        sin_foto.append(sid)
        continue
    d = decidir(i, sid, texto, dec, fotos, previa)
    previa = d['receta']
    piel = 'corcho' if d['receta'] == 'tablero' else ('drama' if SENSIBLE.search(texto) else 'cine')
    esc = D.expandir(e, d, piel, mat)
    # el material que pidio la receta se cubre con las fotos de CIPHER, en orden (fondo y tarjetas)
    claves = [k for k in mat if k.startswith(eid + '_') and k not in indice]
    for k, ruta in zip(sorted(claves, key=lambda k: (not k.endswith('_fondo'), k)), fotos):
        poner_material(k, ruta)
    esc['entrada'] = esc['salida'] = 'corte'
    esc.pop('transicion', None)
    escenas.append(esc)
    por_id[eid] = {'escena': sid, 'frames': f1 - f0, 'receta': d['receta']}

json.dump(indice, open(os.path.join(DESTINO, 'material', 'indice.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
doc = dict(fps=FPS, ancho=D.W, alto=D.H, formato=FORMATO, audio='', duracion=max((e['fin'] for e in escenas), default=0), escenas=escenas)
json.dump(doc, open(os.path.join(DESTINO, 'escenas-MOTION.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
from collections import Counter
avisa('detective:', len(escenas), 'escenas ·', dict(Counter(v['receta'] for v in por_id.values())),
      '·', len(sin_foto), 'sin foto (no se ofrecen; las cubre otra fuente)')

# ------------------------------------------------------------------ dibujar (cada escena suelta) y manifiesto
p = subprocess.run([sys.executable, '-u', os.path.join(CODIGO, 'motor.py'), f'--proyecto={DESTINO}', '--nombre=MOTION',
                    f'--formato={FORMATO}', '--sin-pegar'], cwd=CODIGO)
if p.returncode != 0:
    raise SystemExit(f'ERROR: el motor termino con codigo {p.returncode}')


def sha(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        for t in iter(lambda: f.read(1 << 20), b''):
            h.update(t)
    return h.hexdigest()


def fotogramas(ruta):
    r = subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets',
                        '-of', 'csv=p=0', ruta], capture_output=True, text=True)
    return int(r.stdout.strip() or 0)


clips = []
for e in escenas:
    ruta = os.path.join(DESTINO, 'escenas-MOTION', e['id'] + '.mp4')
    info = por_id[e['id']]
    if not os.path.exists(ruta):
        continue
    nf = fotogramas(ruta)
    if nf != info['frames']:
        avisa(f"  aviso {e['id']}: {nf} fotogramas y el hueco pide {info['frames']} -> fuera")
        continue
    clips.append({'escena': info['escena'], 'maqueta': 'detective-' + info['receta'], 'ruta': os.path.abspath(ruta),
                  'sha256': sha(ruta), 'fotogramas': nf, 'segundos': nf / FPS})
man = {'schemaVersion': 1, 'fps': FPS, 'estilo': 'detective', 'formato': FORMATO, 'clips': clips}
tmp = os.path.join(DESTINO, 'manifiesto-detective.json.tmp')
json.dump(man, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
os.replace(tmp, os.path.join(DESTINO, 'manifiesto-detective.json'))
avisa(json.dumps({'clips': len(clips), 'escenas': len(escenas)}))
