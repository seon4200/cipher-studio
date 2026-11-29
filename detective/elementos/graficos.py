# -*- coding: utf-8 -*-
"""DETECTIVE GRÁFICOS (28-11-2026, John): SOLO ELEMENTOS ENCIMA del montaje ya hecho, sin fondos ni tablero.

  python graficos.py crear    --estado=<project-state.json> --destino=<carpeta> --pct=40 [--instrucciones=<txt>]
                              [--director=claude|reglas] [--modelo=claude-haiku-5-5] [--esfuerzo=medium]
  python graficos.py dibujar  --destino=<carpeta> [--solo=el-003,el-007]     (vuelve a dibujar desde el manifiesto)

Reglas de John:
- Van encima del ORIGINAL, del STOCK y de MOTION MAPA. Nunca encima de Visuales ni de Motion objetos.
- El porcentaje dice cuánto del vídeo lleva elementos (sobre el total; solo puede usar los tramos permitidos).
- Claude (el comando `claude` de la PC, sin API) elige la pieza y sus textos por frase; el código valida todo.
  Si Claude no responde o se inventa algo, se usa el director por reglas de `capa.py`.
- Cada elemento queda en el manifiesto con todo lo que hace falta para editarlo solo (pieza = forma/color,
  textos, inicio, fin, dy) y redibujarlo sin tocar los demás.

Salida: <destino>/manifiesto.json y, por elemento, <destino>/<id>/%04d.png (RGBA, 30 fps) y <destino>/<id>.webm
(VP9 con transparencia, para la vista previa). Termina con «RESULTADO {...}».
"""
import os, sys, re, json, shutil, subprocess, random, unicodedata, tempfile

AQ = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQ)
import numpy as np
from PIL import Image
import capa as K
import espacios as ES

W, H, FPS = K.W, K.H, K.FPS
ARG = dict(a.lstrip('-').split('=', 1) for a in sys.argv[2:] if '=' in a)
PERMITIDAS = ('original', 'stock')                     # + motion solo si es mapa (ver permitido())
DUR_MIN, DUR_MAX, RESPIRO = 1.6, 3.2, 0.6
MAX_POR_FICHA = 3                                      # la misma ficha no más de 3 veces en un vídeo


def avisa(m):
    print('detective-graficos: ' + m, flush=True)


def resultado(ok, motivo, **extra):
    print('RESULTADO ' + json.dumps(dict(ok=ok, motivo=motivo, **extra), ensure_ascii=False), flush=True)
    sys.exit(0)


def norm(s):
    s = unicodedata.normalize('NFD', str(s).lower())
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn')


# ═══ 1. qué se puede usar ═══════════════════════════════════════════════════════════════════════
# Sin fotos ni banderas (solo elementos), y sin las que dibujan una silueta o cara de muestra: sin foto quedan vacías.
SIN_FOTO_NO = ('silueta', 'sobre una cara', 'Recorte de persona')
PIEZAS_OK = [n for n, p in K.INV.items() if p['tipo'] == 'pieza' and not p['fotos'] and not p['banderas']
             and not any(x in n for x in SIN_FOTO_NO)]


def permitido(c):
    cat = c.get('category')
    if cat in PERMITIDAS: return True
    return cat == 'motion' and str(c.get('resourceId', '')).startswith('motion:mapa')


def tramos_permitidos(estado):
    out = []
    for c in estado.get('timelineVideoClips') or []:
        if c.get('type') in ('audio', 'graphic') or not permitido(c): continue
        a = float(c.get('startSeconds') or 0); d = float(c.get('durationSeconds') or 0)
        if d > 0.3: out.append(dict(a=a, b=a + d, clip=c))
    return sorted(out, key=lambda x: x['a'])


def clip_en(tramos, t):
    for x in tramos:
        if x['a'] <= t < x['b']: return x
    return None


def frases_del_estado(estado, destino):
    segs = [s for s in (estado.get('newAudioSegments') or []) if s.get('words')] or (estado.get('transcriptSegments') or [])
    tmp = os.path.join(destino, '_voz.json')
    json.dump({'segments': segs}, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
    return K.frases(tmp)


# ═══ 2. el director ═════════════════════════════════════════════════════════════════════════════
def catalogo_texto():
    filas = []
    for n in PIEZAS_OK:
        p = K.INV[n]; fi = K.FICHAS.get(n, {})
        filas.append(f"{n} | {p['grupo']} | textos de ejemplo: {json.dumps(p['textos'], ensure_ascii=False)}"
                     + (f" | {fi.get('cuando')}" if fi.get('cuando') else ''))
    return '\n'.join(filas)


def pedir_a_claude(F, pct, instrucciones, modelo, esfuerzo):
    frases = [dict(i=i, desde=round(f['a'], 2), hasta=round(f['b'], 2), texto=f['texto']) for i, f in enumerate(F)]
    n = max(1, round(len(F) * pct / 100))
    sistema = ("Eres el director de los elementos gráficos «Detective» de un vídeo vertical en español. Los elementos van ENCIMA del "
               "vídeo (nombres, lugares, cifras, fechas, conceptos, fuentes, listas, preguntas), sin fondos. Respondes SOLO un JSON.")
    pedido = f"""CATÁLOGO (nombre exacto | grupo | textos de ejemplo — tu lista de textos debe tener EL MISMO número que el ejemplo):
{catalogo_texto()}

FRASES DE LA VOZ:
{json.dumps(frases, ensure_ascii=False)}

REGLAS:
- Elige unas {n} frases (las que más piden un elemento: cifras, nombres, lugares, fechas, contrastes, preguntas, listas).
- Una pieza por frase. «pieza» tiene que ser un nombre EXACTO del catálogo.
- «palabra» es la palabra de la frase donde entra el elemento (tal cual se oye).
- «textos»: cortos (máx. 4 palabras cada uno), en español neutro, sacados de lo que dice la frase. No inventes cifras, nombres,
  fechas ni fuentes que la voz no diga. Mismo número de textos que el ejemplo de la pieza.
- Varía: no repitas la misma pieza más de 2 veces.
{('INSTRUCCIONES DE JOHN (mandan sobre lo anterior si chocan):' + chr(10) + instrucciones) if instrucciones.strip() else ''}

Formato: {{"elementos":[{{"frase":0,"palabra":"...","pieza":"...","textos":["..."],"por":"motivo corto"}}]}}"""
    sys.path.insert(0, AQ)
    # Sin herramientas (--tools ""): solo tiene que contestar. Con herramientas, `claude` es un agente y se pone a leer
    # archivos o buscar, y un pedido de un minuto se vuelve de diez.
    exe = shutil.which('claude') or 'claude'
    args = [exe, '-p', '--model', modelo, '--effort', esfuerzo, '--output-format', 'json', '--tools', '']
    r = subprocess.run(args, input=sistema + '\n\n' + pedido, capture_output=True, text=True, encoding='utf-8',
                       errors='replace', timeout=420, cwd=tempfile.gettempdir())
    datos = json.loads(r.stdout)
    if datos.get('is_error'): raise RuntimeError(str(datos.get('result'))[:200])
    texto = datos.get('result') or ''
    m = re.search(r'\{[\s\S]*\}', texto)
    if not m: raise RuntimeError('Claude no devolvió JSON')
    return json.loads(m.group(0)).get('elementos') or []


def validar(e, F):
    """None si el elemento es válido; si no, el motivo. Corrige lo que se puede (recorta textos sobrantes)."""
    if e.get('pieza') not in PIEZAS_OK: return 'pieza fuera del catálogo'
    try: f = F[int(e.get('frase'))]
    except Exception: return 'frase inexistente'
    p = K.INV[e['pieza']]; textos = [str(t) for t in (e.get('textos') or [])][:len(p['textos'])]
    if len(textos) < len(p['textos']): return 'faltan textos'
    voz = norm(f['texto'])
    for t in textos:
        for num in re.findall(r'\d+', t):
            if num not in re.sub(r'[.,]', '', voz) and num not in voz: return f'cifra «{num}» que la voz no dice'
        if len(t.split()) > 6: return 'texto demasiado largo'
    e['textos'] = textos
    pal = norm(e.get('palabra') or '').strip('.,;:¿?¡!«»"')
    w = next((w for w in f['palabras'] if pal and norm(w['w']).strip('.,;:¿?¡!«»"').startswith(pal)), None)
    e['a'] = (w or f['palabras'][0])['a']; e['fin_frase'] = f['b']; e['frase_texto'] = f['texto']
    return None


def por_reglas(F, pct):
    out = []
    for i, f in enumerate(F):
        f['tipo'], f['peso'] = K.tipo(f)
    n = max(1, round(len(F) * pct / 100))
    for i in sorted(sorted(range(len(F)), key=lambda i: (-F[i]['peso'], F[i]['a']))[:n]):
        f = F[i]; cands = [c for c in (K.candidatas(f['tipo'], False) or K.candidatas('clave', False)) if c in PIEZAS_OK]
        if not cands: continue
        nombre = random.Random(i).choice(cands[:8]); cont = K.llenar(nombre, f, f['tipo'], [])
        muestra = K.INV[nombre]['textos']
        # None = palabra de diseño (ANTES, VS…) que se queda; cualquier otro hueco sin llenar descarta el elemento:
        # nunca se rellena con el texto de ejemplo del catálogo.
        if any(t is None and m.strip().upper() not in K.DISENO for t, m in zip(cont['textos'], muestra)): continue
        textos = [t if t is not None else m for t, m in zip(cont['textos'], muestra)]
        out.append(dict(frase=i, palabra=f['palabras'][0]['w'], pieza=nombre, textos=textos, por=f"reglas: frase de tipo {f['tipo']}"))
    return out


# ═══ 3. tiempos y sitio ═════════════════════════════════════════════════════════════════════════
def cuadro_de(tramos, t):
    x = clip_en(tramos, t)
    if not x or not os.path.exists(x['clip'].get('path', '')): return np.zeros((H, W, 3), np.uint8)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f"{max(0, t - x['a']):.2f}", '-i', x['clip']['path'], '-frames:v', '1',
                          '-vf', f'scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(H, W, 3) if len(raw) == W * H * 3 else np.zeros((H, W, 3), np.uint8)


def colocar(elementos, tramos, total, pct):
    """Tiempos dentro de un solo tramo permitido, respiros entre elementos y tope por porcentaje del vídeo."""
    tope = total * pct / 100; usado = 0.0; out = []; por_ficha = {}
    for e in sorted(elementos, key=lambda x: x['a']):
        x = clip_en(tramos, e['a'] + 0.05)
        if not x: continue                                         # cae en Visuales o Motion objetos: no va
        a = max(e['a'], x['a']); b = min(x['b'], max(e['fin_frase'], a + DUR_MIN), a + DUR_MAX)
        # un tramo permitido seguido del mismo tipo puede continuar el elemento
        # Con margen por el redondeo de decimales y tope de vueltas: sin eso, b = a + DUR_MIN daba b - a = 1.5999…
        # y el bucle no terminaba nunca (se trabó así en el PC de John, 28-11-2026).
        for _ in range(20):
            if b - a >= DUR_MIN - 1e-6: break
            y = clip_en(tramos, b + 0.02)
            if not y: break
            nb = min(y['b'], a + DUR_MIN)
            if nb <= b + 1e-6: break
            b = nb
        if out and a < out[-1]['fin'] + RESPIRO: continue
        if b - a < DUR_MIN - 0.02 or usado + (b - a) > tope + 0.5: continue
        fam = K.FICHAS.get(e['pieza'], {}).get('id', e['pieza'])
        if por_ficha.get(fam, 0) >= MAX_POR_FICHA: continue
        por_ficha[fam] = por_ficha.get(fam, 0) + 1
        usado += b - a
        out.append(dict(id=f"el-{len(out) + 1:03d}", pieza=e['pieza'], textos=e['textos'], inicio=round(a, 2), fin=round(b, 2),
                        dy=0, frase=e['frase_texto'], por=e.get('por', ''), sobre=x['clip'].get('category')))
    return out, usado


def contenido(el):
    p = K.INV[el['pieza']]
    return dict(textos=list(el['textos']) + [None] * max(0, len(p['textos']) - len(el['textos'])), fotos=[],
                iconos=list(el.get('iconos') or [])[:len(p['iconos'])] + [None] * max(0, len(p['iconos']) - len(el.get('iconos') or [])))


def ubicar(el, tramos):
    caja = K.caja_de(el['pieza'], contenido(el))
    if not caja: return False
    el['dy'] = int(K.ubicar(caja, K.zonas_ocupadas(cuadro_de(tramos, (el['inicio'] + el['fin']) / 2))))
    return True


# ═══ 4. dibujo (un elemento = PNG transparentes + webm para la vista previa) ═════════════════════
def dibujar(el, destino):
    carpeta = os.path.join(destino, el['id']); shutil.rmtree(carpeta, ignore_errors=True); os.makedirs(carpeta)
    dur = el['fin'] - el['inicio']; n = max(1, round(dur * FPS)); cont = contenido(el); dy = int(el.get('dy') or 0)
    for k in range(n):
        tau = k / FPS
        lienzo = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        ES.pintar(el['pieza'], lienzo, K.t_pieza(tau, 0, dur), cont)
        if dy:
            m = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            m.alpha_composite(lienzo.crop((0, max(0, -dy), W, H - max(0, dy))), (0, max(0, dy))); lienzo = m
        lienzo.save(os.path.join(carpeta, f'{k:04d}.png'), compress_level=1)
    webm = os.path.join(destino, el['id'] + '.webm')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', os.path.join(carpeta, '%04d.png'),
                    '-vf', 'scale=540:960', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '34',
                    '-deadline', 'realtime', '-cpu-used', '8', '-auto-alt-ref', '0', webm], check=True)
    el['frames'] = n; el['carpeta'] = carpeta; el['webm'] = webm


# ═══ 5. órdenes ═════════════════════════════════════════════════════════════════════════════════
def crear():
    estado_p, destino = ARG.get('estado'), ARG.get('destino')
    if not (estado_p and destino): resultado(False, 'faltan --estado= o --destino=')
    pct = max(0, min(100, int(float(ARG.get('pct', '40')))))
    estado = json.load(open(estado_p, encoding='utf-8'))
    if str(estado.get('aspectRatio') or 'vertical') not in ('vertical', '9:16'):
        resultado(False, 'por ahora Detective gráficos es solo vertical')
    os.makedirs(destino, exist_ok=True)
    tramos = tramos_permitidos(estado)
    if not tramos: resultado(False, 'el montaje no tiene original, stock ni Motion mapa donde poner elementos')
    F = frases_del_estado(estado, destino)
    if not F: resultado(False, 'no hay palabras con tiempo de la voz')
    total = max(f['b'] for f in F)
    instrucciones = open(ARG['instrucciones'], encoding='utf-8').read() if ARG.get('instrucciones') and os.path.exists(ARG['instrucciones']) else ''
    avisa(f'{len(F)} frases, {len(tramos)} clips donde pueden ir elementos, porcentaje {pct} %')

    director = ARG.get('director', 'claude'); propuestos = []; quien = 'reglas'
    if director == 'claude':
        try:
            avisa('Claude elige los elementos…')
            # Se pide más de la cuenta: la validación y el tope del porcentaje recortan.
            propuestos = pedir_a_claude(F, min(100, pct + 20), instrucciones, ARG.get('modelo', 'claude-haiku-5-5'), ARG.get('esfuerzo', 'medium'))
            quien = 'claude'
        except Exception as e:
            avisa(f'Claude no respondió ({str(e)[:160]}); uso las reglas')
    if not propuestos: propuestos = por_reglas(F, min(100, pct + 20)); quien = 'reglas'
    validos, rechazados = [], []
    for e in propuestos:
        motivo = validar(e, F)
        (rechazados.append(dict(e, rechazo=motivo)) if motivo else validos.append(e))
    if quien == 'claude' and len(validos) < max(1, len(propuestos) // 3):
        avisa('demasiados elementos de Claude no pasaron la revisión; completo con las reglas')
        extra = [e for e in por_reglas(F, pct) if validar(e, F) is None]
        validos += [e for e in extra if all(abs(e['a'] - v['a']) > 1 for v in validos)]
    elementos, usado = colocar(validos, tramos, total, pct)
    elementos = [el for el in elementos if ubicar(el, tramos)]
    avisa(f'{len(elementos)} elementos ({usado:.1f} s de {total:.1f} s), {len(rechazados)} rechazados; dibujando…')
    for i, el in enumerate(elementos):
        dibujar(el, destino); avisa(f'dibujado {i + 1}/{len(elementos)}: {el["pieza"]}')
    man = dict(version=1, director=quien, pct=pct, instrucciones=instrucciones, total=round(total, 2), cuadro=dict(w=W, h=H),
               elementos=elementos, rechazados=rechazados)
    json.dump(man, open(os.path.join(destino, 'manifiesto.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    resultado(True, f'{len(elementos)} elementos encima ({round(100 * usado / total)} % del vídeo) — director: {quien}',
              elementos=len(elementos), director=quien)


def redibujar():
    destino = ARG.get('destino')
    ruta = os.path.join(destino or '', 'manifiesto.json')
    if not os.path.exists(ruta): resultado(False, 'no hay manifiesto')
    man = json.load(open(ruta, encoding='utf-8'))
    solo = set(filter(None, ARG.get('solo', '').split(',')))
    hechos = 0
    for el in man['elementos']:
        if solo and el['id'] not in solo: continue
        if el['pieza'] not in PIEZAS_OK: resultado(False, f"pieza desconocida en {el['id']}")
        dibujar(el, destino); hechos += 1
    json.dump(man, open(ruta, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    resultado(True, f'{hechos} elementos redibujados', elementos=hechos)


if __name__ == '__main__':
    orden = sys.argv[1] if len(sys.argv) > 1 else ''
    if orden == 'crear': crear()
    elif orden == 'dibujar': redibujar()
    else: resultado(False, 'orden desconocida: usa crear o dibujar')
