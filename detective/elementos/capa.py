# -*- coding: utf-8 -*-
"""CAPA DE ELEMENTOS DETECTIVE (27-11-2026, John): va ENCIMA de cualquier fondo (stock, Crear con IA, fotos).

  python3 capa.py --fondo=video.mp4 --transcripcion=audio.json --porcentaje=40 --salida=carpeta [--fotos=carpeta]

1. Parte la narración en frases (segmentos de Whisper).
2. El PORCENTAJE dice cuántas frases llevan elemento; se eligen las que más lo piden
   (cifras, nombres, preguntas, contrastes, listas) y se dejan respiros entre uno y otro.
3. Para cada frase, el director elige la pieza por el TIPO de frase y el grupo de su ficha,
   y la llena (espacios.json dice cuántos textos, fotos e íconos lleva cada pieza).
4. UBICACIÓN: cada pieza sale en su sitio de diseño; si ahí hay una cara o la franja de
   subtítulos, se corre en vertical a la zona libre más cercana (se mide sobre el fondo).
5. Escribe plan.json (qué pieza, cuándo, dónde y por qué) y vista.mp4 (fondo + elementos + voz).
"""
import os, sys, re, json, math, subprocess, random, glob, unicodedata
import numpy as np
from PIL import Image
import cv2

AQ = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQ)
import base
import espacios as ES

W, H, FPS = 1080, 1920, 30
SUB = (1180, 1420)                 # franja de subtítulos de CIPHER: ningún elemento la tapa
T_LLENO = 1.15                     # momento en que la pieza está completa (ver base.T_IN/T_OUT)
ARG = dict(a.lstrip('-').split('=', 1) for a in sys.argv[1:] if '=' in a)

PARADAS = set('el la los las un una unos unas de del al a en y o que con por para es son se lo le les su sus tu tus mi mis '
              'no si ya muy mas más pero como esto esta este eso esa ese hay ha han fue ser estar tiene tienen te me nos '
              'cuando donde porque sobre entre sin hasta desde también tambien solo sólo cada otro otra todo toda todos'.split())
DISENO = {'ANTES', 'DESPUÉS', 'DESPUES', 'VS', 'PERO', 'UMBRAL', 'HOY', 'AYER', 'SÍ', 'NO', 'PRECIO', 'META'}


def norm(s): return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')


# ══ 1. FRASES ═══════════════════════════════════════════════════════════════════════════════════
def frases(path):
    d = json.load(open(path, encoding='utf-8')); out = []
    for s in d['segments']:
        ws = [dict(w=w['word'].strip(), a=w['start'], b=w['end']) for w in s.get('words', []) if w['word'].strip()]
        if ws: out.append(dict(a=ws[0]['a'], b=ws[-1]['b'], texto=s['text'].strip(), palabras=ws))
    return out


# ══ 2. TIPO DE FRASE Y CUÁNTO PIDE UN ELEMENTO ══════════════════════════════════════════════════
def tipo(f):
    t = f['texto']; n = norm(t)
    if re.search(r'\b(1[5-9]\d\d|20\d\d)\b|\banos \d0\b|\bdecada', n): return 'tiempo', 3
    if re.search(r'\d', t): return 'cifra', 3
    nombres = [w['w'] for i, w in enumerate(f['palabras']) if i > 0 and w['w'][:1].isupper() and not f['palabras'][i - 1]['w'].endswith(('.', '?', '!', ':'))
               and not w['w'].startswith(('¿', '¡')) and norm(w['w']).strip('.,;:¿?¡!') not in PARADAS]
    if nombres: return 'nombre', 3
    if '?' in t: return 'pregunta', 2
    if re.search(r'\bpero\b|\bsino\b|\ben cambio\b|\bno es\b|\bmientras\b', n): return 'contraste', 2
    if t.count(',') >= 2: return 'lista', 2
    return 'clave', 1


def palabra_clave(f, maxp=3):
    """Las palabras con más peso de la frase: sin palabras vacías, en orden."""
    ws = [w['w'].strip('.,;:¿?¡!«»"') for w in f['palabras']]
    cont = [(i, w) for i, w in enumerate(ws) if w and norm(w) not in PARADAS and len(w) > 2]
    if not cont: return ' '.join(ws[:maxp])
    # el tramo seguido con más palabras de contenido
    mejor, mi = None, -1
    for i in range(len(ws)):
        tramo = ws[i:i + maxp + 1]; k = sum(1 for w in tramo if w and norm(w) not in PARADAS and len(w) > 2)
        if k > mi: mi, mejor = k, tramo
    while mejor and norm(mejor[0]) in PARADAS: mejor = mejor[1:]
    while mejor and norm(mejor[-1]) in PARADAS: mejor = mejor[:-1]
    return ' '.join(mejor[:maxp]) or cont[0][1]


def numero(f):
    m = re.search(r'(\d[\d.,]*)\s*(%|por ciento|minutos|horas|años|dias|días|millones|mil|personas)?', f['texto'])
    if not m: return None, ''
    return m.group(1), (m.group(2) or '')


# ══ 3. QUÉ PIEZA ════════════════════════════════════════════════════════════════════════════════
INV = {p['nombre']: p for p in json.load(open(os.path.join(AQ, 'espacios.json'), encoding='utf-8'))['piezas']}
FICHAS = {}
for e in json.load(open(os.path.join(AQ, 'elementos.json'), encoding='utf-8'))['elementos']:
    for fo in e['formas']:
        nombre_pieza = ES.PIEZAS[fo['pieza']][1] if isinstance(fo.get('pieza'), int) and fo['pieza'] < len(ES.PIEZAS) else None
        if nombre_pieza: FICHAS[nombre_pieza] = e

# para cada tipo de frase: grupos de ficha que sirven y cuántos textos puede llenar la frase
REGLAS = {
    'cifra':     (('cifras',), 1, 2),
    'tiempo':    (('tiempo', 'cifras'), 1, 2),
    'nombre':    (('personas',), 1, 2),
    'pregunta':  (('texto',), 1, 1),
    'contraste': (('diagramas', 'texto'), 1, 2),
    'lista':     (('documentos', 'pantallas', 'texto'), 2, 4),
    'clave':     (('texto', 'marcas', 'documentos', 'objetos'), 1, 1),
}
PREFIJO = {'pregunta': ('Pregunta', 'pregunta')}


def candidatas(tp, con_fotos):
    grupos, tmin, tmax = REGLAS[tp]; out = []
    for nombre, p in INV.items():
        if p['tipo'] != 'pieza': continue
        fi = FICHAS.get(nombre); g = (fi or {}).get('grupo', p['grupo'].lower())
        if g not in grupos: continue
        nt = len(p['textos'])
        if not (tmin <= nt <= tmax): continue
        if p['fotos'] and not con_fotos: continue
        if p['banderas']: continue
        out.append(nombre)
    if tp in PREFIJO:
        pref = [n for n in out if any(k in n for k in PREFIJO[tp])]
        out = pref or out
    return out


def llenar(nombre, f, tp, fotos):
    p = INV[nombre]; L = []
    clave = palabra_clave(f); num, uni = numero(f)
    partes = [x.strip() for x in re.split(r',| y | o ', f['texto']) if x.strip()]
    for k, muestra in enumerate(p['textos']):
        mayus = muestra.isupper()
        if muestra.strip().upper() in DISENO: L.append(None); continue          # palabra de diseño: se queda
        if tp in ('cifra', 'tiempo') and (muestra.strip().replace('.', '').replace(',', '').isdigit() or k == 0) and num:
            v = num
        elif tp == 'nombre':
            nombres = [w['w'].strip('.,;:') for i, w in enumerate(f['palabras']) if i > 0 and w['w'][:1].isupper()]
            v = ' '.join(nombres[:2]) if k == 0 else palabra_clave(f, 4)
        elif tp == 'lista':
            v = palabra_clave(dict(f, palabras=[dict(w=x) for x in partes[k].split()]), 3) if k < len(partes) else None
        elif tp == 'pregunta':
            v = f['texto'] if len(f['texto']) <= 34 else '¿' + palabra_clave(f, 3) + '?'
        elif tp == 'contraste':
            lados = re.split(r'\bpero\b|\bsino\b|\ben cambio\b', f['texto'], maxsplit=1)
            v = palabra_clave(dict(f, palabras=[dict(w=x) for x in lados[min(k, len(lados) - 1)].split()]), 3)
        elif tp == 'cifra' and uni and k == 1:
            v = uni
        else:
            v = clave if k == 0 else palabra_clave(f, 4)
        if v and mayus: v = v.upper()
        L.append(v)
    fts = [fotos.pop(0) if fotos else None for _ in p['fotos']]
    return dict(textos=L, fotos=fts, iconos=[None] * len(p['iconos']))


# ══ 4. UBICACIÓN SEGÚN EL FONDO ═════════════════════════════════════════════════════════════════
_CARAS = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')


def cuadro_fondo(video, t):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{t:.2f}', '-i', video, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(H, W, 3) if len(raw) == W * H * 3 else np.zeros((H, W, 3), np.uint8)


def zonas_ocupadas(fr):
    g = cv2.cvtColor(fr, cv2.COLOR_RGB2GRAY); peq = cv2.resize(g, (W // 3, H // 3))
    caras = [(x * 3, y * 3, (x + w) * 3, (y + h) * 3) for x, y, w, h in _CARAS.detectMultiScale(peq, 1.1, 5, minSize=(30, 30))]
    return caras + [(0, SUB[0], W, SUB[1])]


def solape(a, b):
    x0, y0, x1, y1 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    return max(0, x1 - x0) * max(0, y1 - y0)


def ubicar(caja, ocupadas):
    """dy para que la pieza no tape caras ni subtítulos; 0 si su sitio de diseño ya está libre."""
    area = max(1, (caja[2] - caja[0]) * (caja[3] - caja[1]))
    def costo(dy):
        c = (caja[0], caja[1] + dy, caja[2], caja[3] + dy)
        if c[1] < 120 or c[3] > H - 120: return 9e9
        return sum(solape(c, o) for o in ocupadas) / area + abs(dy) / 4000
    if costo(0) < 0.05: return 0
    return min(range(-1100, 1101, 40), key=costo)


def caja_de(nombre, cont):
    lienzo = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ES.pintar(nombre, lienzo, T_LLENO, cont)
    return lienzo.getbbox()


# ══ 5. TIEMPO DE LA PIEZA DENTRO DE SU VENTANA ══════════════════════════════════════════════════
def t_pieza(tau, a, b):
    k = tau - a
    if k < T_LLENO: return k                                   # entra como en la muestra
    if tau < b - 0.25: return T_LLENO                          # se queda completa
    return base.T_OUT + (tau - (b - 0.25)) / 0.25 * (base.SALE + 0.01)   # sale


# ══ DIRECTOR (Claude): el guion dice qué frase, qué tipo y qué textos; el código elige y ubica ══
PESO = {'cifra': 3, 'tiempo': 3, 'nombre': 3, 'pregunta': 2, 'contraste': 2, 'lista': 2, 'clave': 1}


def momento(F, palabra, desde=0.0):
    p = norm(palabra)
    for f in F:
        for w in f['palabras']:
            if w['a'] >= desde - 0.01 and norm(w['w']).strip('.,;:¿?¡!«»') .startswith(p): return w['a'], f
    return None, None


def piezas_para(tp, textos, con_fotos):
    grupos = REGLAS[tp][0]; out = []
    for nombre, p in INV.items():
        if p['tipo'] != 'pieza' or p['banderas'] or (p['fotos'] and not con_fotos): continue
        g = FICHAS.get(nombre, {}).get('grupo', p['grupo'].lower())
        if g not in grupos or len(p['textos']) != len(textos): continue
        if any(m.strip().upper() in DISENO for m in p['textos']): continue
        dif = sum(abs(len(m) - len(t)) for m, t in zip(p['textos'], textos))
        out.append((dif, nombre))
    return [n for _, n in sorted(out)]


def plan_director(fondo, trans, dpath, pct, fotos_dir=None, semilla=1):
    rnd = random.Random(semilla); F = frases(trans)
    fotos = sorted(glob.glob(os.path.join(fotos_dir, '**', '*.jpg'), recursive=True)) if fotos_dir else []
    D = json.load(open(dpath, encoding='utf-8'))['elementos']
    n = max(1, round(len(D) * pct / 100))
    orden = sorted(range(len(D)), key=lambda i: -PESO.get(D[i]['tipo'], 1))[:n]
    usadas, out = {}, []
    for i in sorted(orden):
        e = D[i]; a, f = momento(F, e['palabra'], e.get('desde', 0))
        if a is None: print('  sin momento:', e['palabra']); continue
        if e.get('pieza') in INV:
            nombre = e['pieza']
        else:
            cands = piezas_para(e['tipo'], e['textos'], bool(fotos)) or piezas_para('clave', e['textos'][:1], False)
            if not cands: print('  sin pieza:', e); continue
            cands = cands[:8]; rnd.shuffle(cands); cands.sort(key=lambda c: usadas.get(FICHAS.get(c, {}).get('id', c), 0))
            nombre = cands[0]
        fam = FICHAS.get(nombre, {}).get('id', nombre); usadas[fam] = usadas.get(fam, 0) + 1
        p = INV[nombre]
        pf = list(e.get('fotos') or [])
        cont = dict(textos=list(e['textos'])[:len(p['textos'])] + [None] * max(0, len(p['textos']) - len(e['textos'])),
                    fotos=[pf[k] if k < len(pf) else (rnd.choice(fotos) if fotos else None) for k in range(len(p['fotos']))],
                    iconos=list(e.get('iconos') or [])[:len(p['iconos'])] + [None] * max(0, len(p['iconos']) - len(e.get('iconos') or [])))
        if out and a < out[-1]['b'] + 0.1:                       # el anterior se acorta para dejar entrar a este
            out[-1]['b'] = round(max(out[-1]['a'] + 1.5, a - 0.1), 2); a = max(a, out[-1]['b'] + 0.1)
        b = min(max(f['b'], a + 2.0), a + 3.2)
        caja = caja_de(nombre, cont)
        if not caja: continue
        dy = ubicar(caja, zonas_ocupadas(cuadro_fondo(fondo, (a + b) / 2)))
        out.append(dict(a=round(a, 2), b=round(b, 2), pieza=nombre, ficha=fam, tipo=e['tipo'], frase=f['texto'], contenido=cont,
                        caja=list(caja), dy=dy, por=f"director: «{e['palabra']}» ({e['tipo']}) → ficha «{FICHAS.get(nombre, {}).get('nombre', nombre)}»"
                        + (f"; corrida {dy:+d} px para no tapar cara/subtítulos" if dy else '')))
    return out


# ══ PLAN Y VISTA ════════════════════════════════════════════════════════════════════════════════
def plan(fondo, trans, pct, fotos_dir=None, semilla=1):
    rnd = random.Random(semilla); F = frases(trans)
    fotos = sorted(glob.glob(os.path.join(fotos_dir, '**', '*.jpg'), recursive=True)) if fotos_dir else []
    for f in F: f['tipo'], f['peso'] = tipo(f)
    n = max(1, round(len(F) * pct / 100))
    orden = sorted(range(len(F)), key=lambda i: (-F[i]['peso'], F[i]['a']))
    elegidas, fin_ultimo = [], {}
    for i in orden:
        if len(elegidas) >= n: break
        f = F[i]
        if any(abs(f['a'] - F[j]['a']) < 2.2 for j in elegidas): continue   # respiro entre elementos
        elegidas.append(i)
    usadas, out = {}, []
    for i in sorted(elegidas):
        f = F[i]; cands = candidatas(f['tipo'], bool(fotos)) or candidatas('clave', False)
        rnd.shuffle(cands); cands.sort(key=lambda c: usadas.get(FICHAS.get(c, {}).get('id', c), 0))
        nombre = cands[0]; fam = FICHAS.get(nombre, {}).get('id', nombre); usadas[fam] = usadas.get(fam, 0) + 1
        cont = llenar(nombre, f, f['tipo'], list(fotos[rnd.randrange(len(fotos)):][:4]) if fotos else [])
        a = f['a']; b = min(max(f['b'], a + 1.8), a + 3.4)
        if out and a < out[-1]['b'] + 0.15: a = out[-1]['b'] + 0.15
        if b - a < 1.4: continue
        caja = caja_de(nombre, cont)
        if not caja: continue
        dy = ubicar(caja, zonas_ocupadas(cuadro_fondo(fondo, (a + b) / 2)))
        out.append(dict(a=round(a, 2), b=round(b, 2), pieza=nombre, ficha=fam, tipo=f['tipo'], frase=f['texto'],
                        contenido={k: [x if isinstance(x, (str, type(None))) else str(x) for x in v] for k, v in cont.items()},
                        caja=list(caja), dy=dy,
                        por=f"frase de tipo «{f['tipo']}» → ficha «{FICHAS.get(nombre, {}).get('nombre', nombre)}»"
                            + (f"; corrida {dy:+d} px para no tapar cara/subtítulos" if dy else '')))
    return out


def vista(fondo, items, salida, voz=None):
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', fondo], capture_output=True, text=True).stdout)
    dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', fondo, '-vf', f'fps={FPS},scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                            '-i', voz or fondo, '-map', '0:v', '-map', '1:a?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
                            '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', salida], stdin=subprocess.PIPE)
    k = 0
    while True:
        raw = dec.stdout.read(W * H * 3)
        if len(raw) < W * H * 3: break
        tau = k / FPS; k += 1
        act = [it for it in items if it['a'] <= tau <= it['b'] + 0.05]
        if act:
            fr = Image.frombuffer('RGB', (W, H), raw).convert('RGBA')
            for it in act:
                capa = Image.new('RGBA', (W, H), (0, 0, 0, 0))
                ES.pintar(it['pieza'], capa, t_pieza(tau, it['a'], it['b']), it['_cont'])
                if it['dy']:
                    m = Image.new('RGBA', (W, H), (0, 0, 0, 0)); m.alpha_composite(capa, (0, it['dy'])) if it['dy'] > 0 else m.alpha_composite(capa.crop((0, -it['dy'], W, H)), (0, 0)); capa = m
                fr.alpha_composite(capa)
            raw = fr.convert('RGB').tobytes()
        enc.stdin.write(raw)
    enc.stdin.close(); enc.wait(); dec.wait()


def main():
    fondo = ARG['fondo']; trans = ARG['transcripcion']; pct = float(ARG.get('porcentaje', 40))
    sal = ARG.get('salida', 'capa-salida'); os.makedirs(sal, exist_ok=True)
    items = plan_director(fondo, trans, ARG['director'], pct, ARG.get('fotos')) if ARG.get('director') else plan(fondo, trans, pct, ARG.get('fotos'))
    fotos_por_item = []
    for it in items:
        c = dict(it['contenido']); it['_cont'] = c
    json.dump(dict(porcentaje=pct, elementos=[{k: v for k, v in it.items() if not k.startswith('_')} for it in items]),
              open(os.path.join(sal, 'plan.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('elementos', len(items), 'de', len(frases(trans)), 'frases', flush=True)
    for it in items: print(f"  {it['a']:6.2f}-{it['b']:6.2f} {it['tipo']:9s} {it['pieza'][:42]:42s} dy={it['dy']:+5d} | {it['contenido']['textos']}")
    if ARG.get('vista', '1') != '0':
        vista(fondo, items, os.path.join(sal, 'vista.mp4'), ARG.get('voz'))
        print('vista', os.path.join(sal, 'vista.mp4'))


if __name__ == '__main__':
    main()
