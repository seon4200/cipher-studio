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
# Tampoco «Subtítulo (centrado mayúsculas)»: dibuja la sombra como un 4º texto y duplica los subtítulos de CIPHER.
SIN_FOTO_NO = ('silueta', 'sobre una cara', 'Recorte de persona', 'Subtítulo (centrado mayúsculas)')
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
    # Usar TODOS los segmentos (no filtrar solo los que traen `words`, porque en vídeos mixtos
    # con fragmento de YouTube solo el gancho/cierre traen `words` de Whisper y se perdería el resto).
    segs = (estado.get('newAudioSegments') or []) or (estado.get('transcriptSegments') or [])
    con_palabras = []
    for s in segs:
        if s.get('words'):
            con_palabras.append(s)
            continue
        ini = float(s.get('start') or s.get('startSeconds') or 0)
        fin = float(s.get('end') or (ini + float(s.get('durationSeconds') or 0)) or ini)
        ws = str(s.get('text') or '').strip().split()
        if not ws or fin <= ini: continue
        paso = (fin - ini) / len(ws)
        con_palabras.append(dict(s, words=[dict(word=w, start=round(ini + k * paso, 3), end=round(ini + (k + 1) * paso, 3)) for k, w in enumerate(ws)]))
    tmp = os.path.join(destino, '_voz.json')
    json.dump({'segments': con_palabras}, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
    return K.frases(tmp)


# ═══ 1b. cifras escritas en palabras y textos del mapa de Motion ════════════════════════════════
_NUM_PAL = {
    'cero': 0, 'un': 1, 'uno': 1, 'una': 1, 'dos': 2, 'tres': 3, 'cuatro': 4, 'cinco': 5,
    'seis': 6, 'siete': 7, 'ocho': 8, 'nueve': 9, 'diez': 10, 'once': 11, 'doce': 12,
    'trece': 13, 'catorce': 14, 'quince': 15, 'dieciseis': 16, 'diecisiete': 17,
    'dieciocho': 18, 'diecinueve': 19, 'veinte': 20, 'veintiun': 21, 'veintiuno': 21,
    'veintiuna': 21, 'veintidos': 22, 'veintitres': 23, 'veinticuatro': 24, 'veinticinco': 25,
    'veintiseis': 26, 'veintisiete': 27, 'veintiocho': 28, 'veintinueve': 29,
    'treinta': 30, 'cuarenta': 40, 'cincuenta': 50, 'sesenta': 60, 'setenta': 70,
    'ochenta': 80, 'noventa': 90, 'cien': 100, 'ciento': 100, 'doscientos': 200,
    'doscientas': 200, 'trescientos': 300, 'trescientas': 300, 'cuatrocientos': 400,
    'cuatrocientas': 400, 'quinientos': 500, 'quinientas': 500, 'seiscientos': 600,
    'seiscientas': 600, 'setecientos': 700, 'setecientas': 700, 'ochocientos': 800,
    'ochocientas': 800, 'novecientos': 900, 'novecientas': 900,
    'primero': 1, 'primera': 1, 'primer': 1, 'segundo': 2, 'segunda': 2, 'tercero': 3,
    'tercera': 3, 'tercer': 3, 'cuarto': 4, 'cuarta': 4, 'quinto': 5, 'quinta': 5,
    'sexto': 6, 'sexta': 6, 'septimo': 7, 'septima': 7, 'octavo': 8, 'octava': 8,
    'noveno': 9, 'novena': 9, 'decimo': 10, 'decima': 10, 'ambos': 2, 'ambas': 2,
    'par': 2, 'docena': 12, 'media': 50, 'mitad': 50,
}
_MULT_PAL = {'mil': 1000, 'millon': 1000000, 'millones': 1000000, 'billon': 1000000000, 'billones': 1000000000}


def numeros_en_voz(texto):
    """Devuelve el conjunto de cadenas numéricas presentes en `texto`, tanto en dígitos como escritas en palabras."""
    v = norm(texto)
    limpio = re.sub(r'[.,]', '', v)
    hallados = set(re.findall(r'\d+', limpio)) | set(re.findall(r'\d+', v))
    tokens = [w.strip('.,;:¿?¡!«»"()[]') for w in v.split()]
    for w in tokens:
        if w in _NUM_PAL: hallados.add(str(_NUM_PAL[w]))
        if w in _MULT_PAL: hallados.add(str(_MULT_PAL[w]))
    i = 0
    while i < len(tokens):
        w = tokens[i]
        if w not in _NUM_PAL and w not in _MULT_PAL:
            i += 1
            continue
        total = 0
        grupo = 0
        j = i
        while j < len(tokens):
            tk = tokens[j]
            if tk == 'y' and j + 1 < len(tokens) and tokens[j + 1] in _NUM_PAL:
                j += 1
                continue
            if tk in _NUM_PAL:
                grupo += _NUM_PAL[tk]
                j += 1
            elif tk in _MULT_PAL:
                mult = _MULT_PAL[tk]
                grupo = (grupo if grupo > 0 else 1) * mult
                if mult >= 1000000:
                    total += grupo
                    grupo = 0
                j += 1
            else:
                break
        val = total + grupo
        if val > 0:
            hallados.add(str(val))
            if grupo > 0: hallados.add(str(grupo))
        i = max(i + 1, j)
    return hallados


def cifra_en_voz(num_str, texto_voz):
    v = norm(texto_voz)
    if num_str in re.sub(r'[.,]', '', v) or num_str in v: return True
    nums = numeros_en_voz(texto_voz)
    if num_str in nums: return True
    return any(num_str in n for n in nums)


def textos_mapa_de_tramo(tramo, estado_path=None):
    """Textos que ya muestra un clip de Motion mapa, para no repetirlos encima."""
    if not tramo: return []
    c = tramo.get('clip') or {}
    if not (c.get('category') == 'motion' and str(c.get('resourceId', '')).startswith('motion:mapa')):
        return []
    textos = []
    for k in ('label', 'name', 'text'):
        val = str(c.get(k) or '').strip()
        if val: textos.append(val)
    if estado_path:
        proy = os.path.dirname(os.path.abspath(estado_path))
        sid = str(c.get('sceneId') or '')
        for rel in (('motion', 'mapa', 'manifiesto-mapa.json'), ('motion', 'manifiesto.json')):
            p = os.path.join(proy, *rel)
            if not os.path.exists(p): continue
            try:
                man = json.load(open(p, encoding='utf-8'))
                for mc in man.get('clips') or []:
                    if sid and str(mc.get('escena') or mc.get('sceneId') or '') != sid: continue
                    for campo in ('rotulo', 'titular', 'lugar', 'pais', 'texto', 'etiqueta', 'sitio', 'label'):
                        v = mc.get(campo)
                        if isinstance(v, str) and v.strip(): textos.append(v.strip())
                        elif isinstance(v, list): textos.extend(str(x).strip() for x in v if str(x).strip())
            except Exception:
                pass
    return textos


def repite_texto_mapa(textos_el, textos_mapa):
    if not textos_mapa: return False
    joined_mapa = ' '.join(norm(x) for x in textos_mapa)
    palabras_mapa = {w.strip('.,;:¿?¡!«»"()') for w in joined_mapa.split() if len(w.strip('.,;:¿?¡!«»"()')) > 3 and w not in K.PARADAS}
    if not palabras_mapa: return False
    for t in textos_el:
        nt = norm(t).strip()
        if not nt: continue
        pals = [w.strip('.,;:¿?¡!«»"()') for w in nt.split() if len(w.strip('.,;:¿?¡!«»"()')) > 3 and w not in K.PARADAS]
        if pals and all(w in palabras_mapa for w in pals):
            return True
    return False


# ═══ 2. el director ═════════════════════════════════════════════════════════════════════════════
def catalogo_texto():
    filas = []
    for n in PIEZAS_OK:
        p = K.INV[n]; fi = K.FICHAS.get(n, {})
        filas.append(f"{n} | {p['grupo']} | textos de ejemplo: {json.dumps(p['textos'], ensure_ascii=False)}"
                     + (f" | {fi.get('cuando')}" if fi.get('cuando') else ''))
    return '\n'.join(filas)


def _buscar_agy():
    cands = []
    if os.environ.get('CIPHER_AGY'):
        cands.append(os.environ['CIPHER_AGY'])
    local = os.environ.get('LOCALAPPDATA') or (os.path.join(os.environ.get('USERPROFILE', ''), 'AppData', 'Local') if os.environ.get('USERPROFILE') else '')
    if local:
        for n in ('agy.exe', 'agy.cmd', 'agy.bat'):
            cands.append(os.path.join(local, 'agy', 'bin', n))
    w = shutil.which('agy')
    if w:
        cands.append(w)
    for c in cands:
        if c and os.path.isfile(c):
            return c
    return None


def _llamar_agy(sistema, pedido, modelo_agy='gemini-4-hydrogen-medium', timeout_s=300, _reintentado=False):
    binario = _buscar_agy()
    if not binario:
        raise RuntimeError('No se encontró agy.exe (Antigravity)')
    tmp_dir = tempfile.mkdtemp(prefix='det-agy-')
    try:
        mins = max(1, (timeout_s + 59) // 60)
        args = [
            binario,
            '--input-format', 'stream-json',
            '--output-format', 'stream-json',
            '--model', modelo_agy,
            '--mode', 'accept-edits',
            '--sandbox',
            '--disable-slash-commands',
            '--print-timeout', f'{mins}m',
        ]
        entrada = json.dumps({'event': 'user', 'message': {'content': sistema + '\n\n' + pedido}}, ensure_ascii=False) + '\n'
        r = subprocess.run(args, input=entrada, capture_output=True, text=True, encoding='utf-8',
                           errors='replace', timeout=timeout_s, cwd=tmp_dir)
        texto = ''
        detalle_err = ''
        for linea in (r.stdout or '').splitlines():
            t = linea.strip()
            if not t:
                continue
            try:
                ev = json.loads(t)
            except Exception:
                continue
            if isinstance(ev, dict):
                if ev.get('event') == 'result' and isinstance(ev.get('result'), dict):
                    res = ev['result']
                    if res.get('status') == 'SUCCESS' and res.get('response'):
                        texto = str(res['response'])
                    elif res.get('error'):
                        detalle_err = str(res['error'])
                elif 'status' in ev and ev.get('status') == 'SUCCESS' and ev.get('response'):
                    texto = str(ev['response'])
        if not texto.strip():
            msg = (detalle_err + ' ' + (r.stderr or r.stdout)).lower()
            if not _reintentado and any(k in msg for k in ('invalid model', 'not recognized', 'not available', 'available models')):
                respaldo = 'gemini-3.8-flash-medium' if modelo_agy == 'gemini-4-hydrogen-medium' else 'gemini-4-hydrogen-medium'
                return _llamar_agy(sistema, pedido, modelo_agy=respaldo, timeout_s=timeout_s, _reintentado=True)
            raise RuntimeError(f'Antigravity no devolvió respuesta ({(detalle_err or r.stderr or r.stdout)[:160]})')
        return texto
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _llamar_ia_detective(sistema, pedido, modelo, esfuerzo, timeout_s=300):
    # Si se pidió Antigravity o si Claude falla (p. ej. sin créditos), usa agy.exe automáticamente
    director_arg = str(ARG.get('director', 'claude')).lower()
    if director_arg == 'antigravity':
        modelo_agy = modelo if ('-' in str(modelo) and not str(modelo).startswith('claude-haiku')) else 'gemini-4-hydrogen-medium'
        return _llamar_agy(sistema, pedido, modelo_agy=modelo_agy, timeout_s=timeout_s)
    exe = shutil.which('claude') or 'claude'
    env = dict(os.environ)
    env['CLAUDE_CODE_SAFE_MODE'] = '1'
    args = [exe, '-p', '--model', modelo, '--effort', esfuerzo, '--output-format', 'json',
            '--disable-slash-commands', '--strict-mcp-config', '--tools=']
    try:
        r = subprocess.run(args, input=sistema + '\n\n' + pedido, capture_output=True, text=True, encoding='utf-8',
                           errors='replace', timeout=timeout_s, cwd=tempfile.gettempdir(), env=env)
        datos = json.loads(r.stdout)
        if datos.get('is_error'):
            raise RuntimeError(str(datos.get('result'))[:200])
        return datos.get('result') or ''
    except Exception as err_claude:
        if _buscar_agy():
            avisa('Claude no disponible; usando Antigravity (agy) para Detective…')
            return _llamar_agy(sistema, pedido, modelo_agy='gemini-4-hydrogen-medium', timeout_s=timeout_s)
        raise err_claude


def _llamar_claude_bloque(bloque_frases, n_bloque, instrucciones, modelo, esfuerzo, hay_mapa, cat_txt, extra_reglas=''):
    sistema = ("Eres el director de los elementos gráficos «Detective» de un vídeo vertical en español. Los elementos van ENCIMA del "
               "vídeo (nombres, lugares, cifras, fechas, conceptos, fuentes, listas, preguntas), sin fondos. Respondes SOLO un JSON.")
    aviso_mapa = ("\n- AVISO DEL MAPA: en las frases con \"fondo\": \"motion:mapa\", el vídeo de fondo ya es un mapa animado que muestra "
                  "el lugar o rótulo en pantalla. SÍ puedes poner elementos en esas frases, pero NO repitas el país o lugar que el mapa "
                  "ya muestra; destaca un dato distinto (cifra, fecha, concepto o persona que el mapa no tenga).") if hay_mapa else ""
    pedido = f"""CATÁLOGO (nombre exacto | grupo | textos de ejemplo — tu lista de textos debe tener EL MISMO número que el ejemplo):
{cat_txt}

FRASES ELEGIBLES DE LA VOZ (todas caen sobre clips permitidos; usa el índice «i» exacto en el campo «frase»):
{json.dumps(bloque_frases, ensure_ascii=False)}

REGLAS:
- Elige EXACTAMENTE unas {n_bloque} frases de esta lista (las que más piden un elemento: cifras, nombres, lugares, fechas, contrastes, preguntas, listas). No te quedes corto.
- Una pieza por frase. «pieza» tiene que ser un nombre EXACTO del catálogo.
- «palabra» es la palabra de la frase donde entra el elemento (tal cual se oye).
- «textos»: cortos (máx. 4 palabras cada uno), en español neutro, sacados de lo que dice la frase. No inventes cifras, nombres,
  fechas ni fuentes que la voz no diga (las cifras dichas en palabras en la voz, como «doscientas mil», sí puedes ponerlas en número). Mismo número de textos que el ejemplo de la pieza.
- Varía las piezas todo lo posible.{aviso_mapa}{extra_reglas}
{('INSTRUCCIONES DE JOHN (mandan sobre lo anterior si chocan):' + chr(10) + instrucciones) if instrucciones.strip() else ''}

Formato: {{"elementos":[{{"frase":0,"palabra":"...","pieza":"...","textos":["..."],"por":"motivo corto"}}]}}"""
    sys.path.insert(0, AQ)
    texto = _llamar_ia_detective(sistema, pedido, modelo, esfuerzo, timeout_s=420)
    m = re.search(r'\{[\s\S]*\}', texto)
    if not m: raise RuntimeError('El motor no devolvió JSON')
    return json.loads(m.group(0)).get('elementos') or []


def unidades_por_clip(F, tramos):
    """
    Construye 1 unidad candidata por CADA clip permitido (original, stock, motion:mapa),
    sacando las palabras exactas de la voz que suenan dentro de ese clip (y contexto ±2s).
    Así nunca se pierden clips de Stock/Motion por quedar entre dos frases largas.
    """
    todas_palabras = []
    for f in F:
        for w in f.get('palabras') or []:
            todas_palabras.append(w)
    todas_palabras.sort(key=lambda w: float(w.get('a', 0)))
    unidades = []
    for tr in tramos:
        ta, tb = float(tr['a']), float(tr['b'])
        if tb - ta < 0.75:
            continue
        pals = [w for w in todas_palabras if float(w['b']) > ta + 0.05 and float(w['a']) < tb - 0.05]
        ctx_pals = [w for w in todas_palabras if float(w['b']) > ta - 2.0 and float(w['a']) < tb + 2.0]
        if not pals:
            pals = ctx_pals[:6]
        if not pals:
            continue
        texto = ' '.join(w['w'] for w in pals).strip()
        texto_ctx = ' '.join(w['w'] for w in ctx_pals).strip() or texto
        unidades.append(dict(
            a=ta, b=tb, texto=texto, texto_ctx=texto_ctx,
            palabras=pals, tramo=tr,
        ))
    return unidades


def pedir_a_claude(U, pct, instrucciones, modelo, esfuerzo, tramos=None, estado_path=None, mult=1, extra_reglas=''):
    elegibles = []
    for i, f in enumerate(U):
        tr = f.get('tramo') or ((clip_en(tramos, (f['a'] + f['b']) / 2) or clip_en(tramos, f['a'] + 0.05)) if tramos else None)
        if tramos and not tr:
            continue
        item = dict(i=i, desde=round(f['a'], 2), hasta=round(f['b'], 2), texto=f['texto'])
        if tr:
            cat = tr['clip'].get('category')
            es_mapa = cat == 'motion' and str(tr['clip'].get('resourceId', '')).startswith('motion:mapa')
            item['fondo'] = 'motion:mapa' if es_mapa else cat
            if es_mapa:
                tm = textos_mapa_de_tramo(tr, estado_path)
                if tm: item['mapa_muestra'] = tm
        elegibles.append(item)
    if not elegibles:
        return []
    cat_txt = catalogo_texto()
    tam_bloque = 30
    bloques = [elegibles[k:k + tam_bloque] for k in range(0, len(elegibles), tam_bloque)]
    todos = []
    for idx_b, b in enumerate(bloques):
        if len(bloques) > 1:
            avisa(f'Claude elige elementos (bloque {idx_b + 1}/{len(bloques)})…')
        n_b = max(1, min(len(b) * max(1, mult), round(len(b) * pct / 100) * max(1, mult)))
        hay_mapa = any(x.get('fondo') == 'motion:mapa' for x in b)
        todos.extend(_llamar_claude_bloque(b, n_b, instrucciones, modelo, esfuerzo, hay_mapa, cat_txt, extra_reglas))
    return todos


def validar(e, U, tramos=None, estado_path=None):
    """None si el elemento es válido; si no, el motivo. Corrige lo que se puede (recorta textos sobrantes)."""
    if e.get('pieza') not in PIEZAS_OK: return 'pieza fuera del catálogo'
    try: f = U[int(e.get('frase'))]
    except Exception: return 'frase inexistente'
    p = K.INV[e['pieza']]; textos = [str(t) for t in (e.get('textos') or [])][:len(p['textos'])]
    if len(textos) < len(p['textos']): return 'faltan textos'
    voz_check = f.get('texto_ctx') or f['texto']
    for t in textos:
        for num in re.findall(r'\d+', t):
            if not cifra_en_voz(num, voz_check): return f'cifra «{num}» que la voz no dice'
        if len(t.split()) > 6: return 'texto demasiado largo'
    e['textos'] = textos
    pal = norm(e.get('palabra') or '').strip('.,;:¿?¡!«»"')
    w = next((w for w in f['palabras'] if pal and norm(w['w']).strip('.,;:¿?¡!«»"').startswith(pal)), None)
    # Arranca al principio del clip o en la palabra (nunca tan tarde que no quepa el elemento)
    a_pal = (w or f['palabras'][0])['a']
    e['a'] = max(f['a'], min(a_pal, max(f['a'], f['b'] - 1.2)))
    e['fin_frase'] = f['b']; e['frase_texto'] = f['texto']
    if tramos:
        tr = f.get('tramo') or clip_en(tramos, e['a'] + 0.05)
        if tr and repite_texto_mapa(textos, textos_mapa_de_tramo(tr, estado_path)):
            return 'repite texto que el mapa de Motion ya muestra'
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
    """Tiempos dentro de un solo tramo permitido, respiros entre elementos y tope por porcentaje."""
    dur_elegible = sum(max(0.0, t['b'] - t['a']) for t in tramos)
    tope = dur_elegible * (pct / 100.0) if pct < 95 else dur_elegible + 5.0
    respiro = 0.05 if pct >= 85 else (0.20 if pct >= 60 else RESPIRO)
    dur_min_ef = 0.85 if pct >= 70 else DUR_MIN
    max_ficha = max(4, round(len(elementos) / 8)) if pct >= 70 else max(MAX_POR_FICHA, round(len(elementos) / 12))
    usado = 0.0; out = []; por_ficha = {}
    for e in sorted(elementos, key=lambda x: x['a']):
        x = clip_en(tramos, e['a'] + 0.05)
        if not x: continue                                         # cae en Visuales o Motion objetos: no va
        a = max(e['a'], x['a'])
        if out and a < out[-1]['fin'] + respiro:
            a = round(out[-1]['fin'] + respiro, 2)
        b = min(x['b'], max(e['fin_frase'], a + dur_min_ef), a + DUR_MAX)
        if b - a < dur_min_ef - 0.02:
            # Si el elemento empezó tarde dentro del clip, arrancarlo al inicio del clip para que quepa
            a2 = max(x['a'], (out[-1]['fin'] + respiro) if out else x['a'])
            b2 = min(x['b'], a2 + DUR_MAX)
            if b2 - a2 >= dur_min_ef - 0.02:
                a, b = a2, b2
        if b - a < dur_min_ef - 0.02 or usado + (b - a) > tope + 1.0: continue
        fam = K.FICHAS.get(e['pieza'], {}).get('id', e['pieza'])
        if por_ficha.get(fam, 0) >= max_ficha: continue
        por_ficha[fam] = por_ficha.get(fam, 0) + 1
        usado += b - a
        out.append(dict(id=f"el-{len(out) + 1:03d}", pieza=e['pieza'], textos=e['textos'], inicio=round(a, 2), fin=round(b, 2),
                        dy=0, frase=e['frase_texto'], por=e.get('por', ''), sobre=x['clip'].get('category')))
    return out, usado


def _espacio_libre(out, a, tramo, respiro):
    """Primer sitio libre desde `a` dentro del clip `tramo`: (inicio, límite) o None. Nunca pisa a otro elemento."""
    s = max(a, tramo['a'])
    for _ in range(len(out) + 2):
        mov = False
        for el in out:
            if el['inicio'] - respiro < s < el['fin'] + respiro:
                s = el['fin'] + respiro; mov = True
        if not mov: break
    if s >= tramo['b'] - 0.05: return None
    sig = [el['inicio'] for el in out if el['inicio'] >= s - 0.001]
    return s, min(tramo['b'], (min(sig) - respiro) if sig else tramo['b'])


def completar(out, cand, tramos, objetivo, respiro=0.05, dur_min=0.85):
    """Mete elementos candidatos SOLO en los huecos libres, sin tocar los que ya hay, hasta llegar al objetivo (segundos)."""
    usado = sum(el['fin'] - el['inicio'] for el in out); nuevos = []
    fam_n = {}
    for el in out:
        f = K.FICHAS.get(el['pieza'], {}).get('id', el['pieza']); fam_n[f] = fam_n.get(f, 0) + 1
    tope_ficha = max(5, round((len(out) + len(cand)) / 6))
    for e in sorted(cand, key=lambda x: x['a']):
        if usado >= objetivo: break
        x = clip_en(tramos, e['a'] + 0.05)
        if not x: continue
        sitio = _espacio_libre(out + nuevos, e['a'], x, respiro)
        if not sitio: continue
        a, lim = sitio
        if lim - a < dur_min: continue
        fam = K.FICHAS.get(e['pieza'], {}).get('id', e['pieza'])
        if fam_n.get(fam, 0) >= tope_ficha: continue
        b = min(lim, a + DUR_MAX, max(e['fin_frase'], a + dur_min))
        if b - a < dur_min - 0.02: continue
        fam_n[fam] = fam_n.get(fam, 0) + 1; usado += b - a
        nuevos.append(dict(id='', pieza=e['pieza'], textos=e['textos'], inicio=round(a, 2), fin=round(b, 2),
                           dy=0, frase=e['frase_texto'], por=e.get('por', ''), sobre=x['clip'].get('category')))
    return nuevos


def estirar(out, tramos, objetivo, max_dur=6.0, respiro=0.05):
    """Alarga cada elemento hacia el hueco siguiente (sin pisar a nadie ni salirse del clip) hasta llegar al objetivo (segundos)."""
    usado = sum(el['fin'] - el['inicio'] for el in out)
    ordenados = sorted(out, key=lambda x: x['inicio'])
    for i, el in enumerate(ordenados):
        if usado >= objetivo: break
        x = clip_en(tramos, el['inicio'] + 0.05)
        if not x: continue
        sig = ordenados[i + 1]['inicio'] - respiro if i + 1 < len(ordenados) else x['b']
        lim = min(x['b'], sig, el['inicio'] + max_dur)
        add = min(lim - el['fin'], objetivo - usado)
        if add > 0.05:
            el['fin'] = round(el['fin'] + add, 2); usado += add
    return usado


def objetivo_segundos(tramos, total, pct):
    """La barra Detective % es % del TIEMPO del vídeo. Si no hay tantos clips permitidos, tope = 97 % de lo que sí se puede cubrir."""
    elegible = sum(max(0.0, t['b'] - t['a']) for t in tramos)
    return min(total * pct / 100.0, elegible * 0.97)


def renumerar(elementos):
    for i, el in enumerate(sorted(elementos, key=lambda x: x['inicio'])):
        el['id'] = f"el-{i + 1:03d}"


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
    U = unidades_por_clip(F, tramos) or F
    total = max(f['b'] for f in F)
    instrucciones = open(ARG['instrucciones'], encoding='utf-8').read() if ARG.get('instrucciones') and os.path.exists(ARG['instrucciones']) else ''
    avisa(f'{len(U)} clips elegibles (de {len(tramos)} permitidos), porcentaje {pct} %')

    director = ARG.get('director', 'claude'); propuestos = []; quien = 'reglas'
    if director in ('claude', 'antigravity'):
        try:
            avisa('Antigravity elige los elementos…' if director == 'antigravity' else 'Claude elige los elementos…')
            # Se pide más de la cuenta: la validación y el tope del porcentaje recortan.
            propuestos = pedir_a_claude(U, min(100, pct + 15), instrucciones, ARG.get('modelo', 'claude-haiku-5-5'), ARG.get('esfuerzo', 'medium'),
                                        tramos=tramos, estado_path=estado_p)
            quien = director
        except Exception as e:
            avisa(f'{director} no respondió ({str(e)[:160]}); uso las reglas')
    if not propuestos: propuestos = por_reglas(U, min(100, pct + 15)); quien = 'reglas'
    validos, rechazados = [], []
    for e in propuestos:
        motivo = validar(e, U, tramos=tramos, estado_path=estado_p)
        (rechazados.append(dict(e, rechazo=motivo)) if motivo else validos.append(e))
    if quien in ('claude', 'antigravity') and len(validos) < max(1, round(len(U) * pct / 100 * 0.6)):
        avisa('completando huecos restantes con reglas…')
        extra = [e for e in por_reglas(U, pct) if validar(e, U, tramos=tramos, estado_path=estado_p) is None]
        validos += [e for e in extra if all(abs(e['a'] - v['a']) > 1.0 for v in validos)]
    elementos, usado = colocar(validos, tramos, total, pct)
    # La barra es % del TIEMPO del vídeo: si faltan segundos, primero se llenan huecos con más elementos y luego se alargan los que hay.
    objetivo = objetivo_segundos(tramos, total, pct)
    if pct > 0 and usado < objetivo - 0.5:
        avisa(f'cobertura {usado:.0f} s de {objetivo:.0f} s pedidos: completando huecos…')
        usadas = {v.get('frase') for v in validos}
        rel = [e for e in por_reglas(U, 100) if e.get('frase') not in usadas and validar(e, U, tramos=tramos, estado_path=estado_p) is None]
        elementos += completar(elementos, rel, tramos, objetivo)
        usado = estirar(elementos, tramos, objetivo)
    renumerar(elementos)
    elementos = [el for el in elementos if ubicar(el, tramos)]
    usado = sum(el['fin'] - el['inicio'] for el in elementos)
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


def instruir():
    destino = ARG.get('destino')
    ruta = os.path.join(destino or '', 'manifiesto.json')
    if not os.path.exists(ruta): resultado(False, 'no hay manifiesto para editar')
    instrucciones = open(ARG['instrucciones'], encoding='utf-8').read().strip() if ARG.get('instrucciones') and os.path.exists(ARG['instrucciones']) else ''
    if not instrucciones: resultado(False, 'escribe una instrucción para Claude')
    man = json.load(open(ruta, encoding='utf-8'))
    actuales = [
        dict(numero=i + 1, id=el['id'], pieza=el['pieza'], textos=el.get('textos') or [],
             inicio=el.get('inicio', 0), fin=el.get('fin', 2), dy=el.get('dy', 0), frase=el.get('frase', ''))
        for i, el in enumerate(man.get('elementos') or [])
    ]
    sistema = ("Eres el editor de los elementos gráficos «Detective» de un vídeo en español. "
               "Recibes la lista actual de elementos, el catálogo de piezas permitidas y una instrucción de John "
               "(por ejemplo: «cambia el color del elemento 3 a rojo», «pon un sello en el minuto 0:12», «borra el 2»). "
               "Devuelves SOLO un JSON con la lista completa actualizada de elementos.")
    pedido = f"""CATÁLOGO DE PIEZAS PERMITIDAS (nombre exacto | grupo | textos de ejemplo):
{catalogo_texto()}

ELEMENTOS ACTUALES EN EL VÍDEO (numerados 1..{len(actuales)}):
{json.dumps(actuales, ensure_ascii=False)}

INSTRUCCIÓN DE JOHN:
{instrucciones}

REGLAS:
- Devuelve la lista completa «elementos» aplicando exactamente lo que pide John y dejando los demás elementos IGUALES (con su mismo id, pieza, textos, inicio, fin, dy, frase).
- Si John pide cambiar color o forma de un elemento, busca en el CATÁLOGO la variante del color/forma pedido (p. ej. «Nombre con rayita (roja)») y mantén sus textos.
- Si John pide agregar un elemento nuevo en un minuto/segundo (p. ej. «0:12» = 12.0), ponle un id nuevo como «el-901», inicio=12.0, fin=14.2, dy=0, una «pieza» EXACTA del catálogo y «textos» con la misma cantidad de textos que el ejemplo de esa pieza.
- Si John pide borrar uno, quítalo de la lista.
- NUNCA solapes dos elementos en el mismo segundo: el «fin» de un elemento SIEMPRE debe ser menor o igual al «inicio» del siguiente.
- NUNCA elijas piezas con objetos ajenos al tema real de la frase (por ejemplo, nada de aviones o coches si la frase habla de satélites).
- Responde SOLO con JSON: {{"elementos":[{{"id":"el-001","pieza":"...","textos":["..."],"inicio":1.2,"fin":3.4,"dy":0,"frase":"..."}}]}}"""
    avisa('Aplicando la instrucción sobre los elementos de Detective…')
    modelo = ARG.get('modelo', 'claude-haiku-5-5')
    esfuerzo = ARG.get('esfuerzo', 'medium')
    try:
        texto = _llamar_ia_detective(sistema, pedido, modelo, esfuerzo, timeout_s=300)
        m = re.search(r'\{[\s\S]*\}', texto)
        if not m: raise RuntimeError('El motor no devolvió JSON')
        nuevos_raw = json.loads(m.group(0)).get('elementos')
        if not isinstance(nuevos_raw, list): raise RuntimeError('JSON sin lista de elementos')
    except Exception as e:
        resultado(False, f'No se pudo aplicar la instrucción: {str(e)[:180]}')

    viejos_por_id = {el['id']: el for el in man.get('elementos') or []}
    nuevos = []
    cambiados = []
    for k, item in enumerate(nuevos_raw):
        pieza = item.get('pieza')
        if pieza not in PIEZAS_OK: continue
        p = K.INV[pieza]
        eid = str(item.get('id') or f'el-{len(viejos_por_id) + k + 1:03d}')
        prev = viejos_por_id.get(eid, {})
        textos = [str(t) for t in (item.get('textos') or prev.get('textos') or p['textos'])][:len(p['textos'])]
        while len(textos) < len(p['textos']):
            textos.append(str(p['textos'][len(textos)]))
        ini = round(max(0.0, float(item.get('inicio', prev.get('inicio', 0.0)))), 2)
        fin = round(max(ini + 0.8, float(item.get('fin', prev.get('fin', ini + 2.2)))), 2)
        dy = int(item.get('dy', prev.get('dy', 0)) or 0)
        el_nuevo = dict(
            prev,
            id=eid, pieza=pieza, textos=textos, inicio=ini, fin=fin, dy=dy,
            frase=str(item.get('frase', prev.get('frase', ''))),
            por=str(item.get('por', prev.get('por', 'instrucción de John'))),
        )
        if (not prev or prev.get('pieza') != pieza or prev.get('textos') != textos
                or round(float(prev.get('fin', 0)) - float(prev.get('inicio', 0)), 2) != round(fin - ini, 2)
                or int(prev.get('dy') or 0) != dy
                or not os.path.exists(os.path.join(destino, eid + '.webm'))):
            cambiados.append(el_nuevo)
        nuevos.append(el_nuevo)

    # Garantizar que ningún elemento se solape con el siguiente (en la pista solo se ve uno a la vez)
    nuevos.sort(key=lambda x: (float(x.get('inicio', 0)), float(x.get('fin', 0))))
    cambiados_ids = {el['id'] for el in cambiados}
    sin_solape = []
    for el in nuevos:
        if sin_solape:
            ant = sin_solape[-1]
            if float(el['inicio']) < float(ant['fin']) + 0.05:
                nuevo_fin_ant = round(float(el['inicio']) - 0.05, 2)
                if nuevo_fin_ant - float(ant['inicio']) >= 0.65:
                    ant['fin'] = nuevo_fin_ant
                    if ant['id'] not in cambiados_ids:
                        cambiados.append(ant)
                        cambiados_ids.add(ant['id'])
                else:
                    # No cabe antes sin romper duración mínima: desplazar este justo después del anterior
                    dur_el = max(0.8, round(float(el['fin']) - float(el['inicio']), 2))
                    el['inicio'] = round(float(ant['fin']) + 0.05, 2)
                    el['fin'] = round(el['inicio'] + dur_el, 2)
                    if el['id'] not in cambiados_ids:
                        cambiados.append(el)
                        cambiados_ids.add(el['id'])
        sin_solape.append(el)
    nuevos = sin_solape

    for i, el in enumerate(cambiados):
        avisa(f'redibujando {i + 1}/{len(cambiados)}: {el["pieza"]}')
        dibujar(el, destino)
    man['elementos'] = nuevos
    man['instrucciones'] = instrucciones
    json.dump(man, open(ruta, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    resultado(True, f'instrucción aplicada ({len(cambiados)} redibujados, {len(nuevos)} en total)',
              elementos=len(nuevos), redibujados=len(cambiados))


_NUMS_TXT = {'un': 1, 'uno': 1, 'una': 1, 'dos': 2, 'tres': 3, 'cuatro': 4, 'cinco': 5}


def _por_clip(instr):
    """«3 por clip», «dos elementos por click»… → 3, 2. Sin pedido claro, 1."""
    m = re.search(r'(\d+|un|uno|una|dos|tres|cuatro|cinco)\s+(?:elementos?\s+|cosas\s+|pegatinas\s+)?por\s+(?:cada\s+)?(?:clip|clic|click|frase|escena)', norm(instr))
    if not m: return 1
    v = m.group(1)
    return max(1, min(5, int(v) if v.isdigit() else _NUMS_TXT.get(v, 1)))


def agregar():
    """SOLO SUMA: respeta todos los elementos que ya hay (ni los borra ni los mueve) y llena los huecos libres según la instrucción de John."""
    estado_p, destino = ARG.get('estado'), ARG.get('destino')
    if not (estado_p and destino): resultado(False, 'faltan --estado= o --destino=')
    ruta = os.path.join(destino, 'manifiesto.json')
    if not os.path.exists(ruta): resultado(False, 'aún no hay elementos Detective; usa «Generar» primero')
    man = json.load(open(ruta, encoding='utf-8'))
    estado = json.load(open(estado_p, encoding='utf-8'))
    instrucciones = open(ARG['instrucciones'], encoding='utf-8').read().strip() if ARG.get('instrucciones') and os.path.exists(ARG['instrucciones']) else ''
    tramos = tramos_permitidos(estado)
    if not tramos: resultado(False, 'el montaje no tiene original, stock ni Motion mapa donde poner elementos')
    F = frases_del_estado(estado, destino)
    if not F: resultado(False, 'no hay palabras con tiempo de la voz')
    U = unidades_por_clip(F, tramos) or F
    total = max(f['b'] for f in F)
    actuales = [dict(el) for el in (man.get('elementos') or [])]
    ocupado = sorted((float(el['inicio']), float(el['fin'])) for el in actuales)
    mult = _por_clip(instrucciones)

    # Unidades = el trozo libre más largo de cada clip (≥ 0.85 s)
    Ulibre = []
    for u in U:
        huecos, cur = [], u['a']
        for (i0, f0) in ocupado:
            if f0 <= cur or i0 >= u['b']: continue
            if i0 - cur >= 0.85: huecos.append((cur, i0 - 0.05))
            cur = max(cur, f0 + 0.05)
        if u['b'] - cur >= 0.85: huecos.append((cur, u['b']))
        if not huecos: continue
        a, b = max(huecos, key=lambda h: h[1] - h[0])
        pals = [w for w in u['palabras'] if float(w['a']) >= a - 0.05 and float(w['a']) < b - 0.3] or u['palabras']
        Ulibre.append(dict(u, a=a, b=b, palabras=pals))
    if not Ulibre: resultado(False, 'no quedan huecos libres para agregar elementos (todo el vídeo ya tiene algo encima)')
    libre_total = sum(u['b'] - u['a'] for u in Ulibre)
    usado_antes = sum(b - a for a, b in ocupado)
    pct_pedido = ARG.get('pct')
    objetivo = (objetivo_segundos(tramos, total, int(float(pct_pedido))) - usado_antes) if pct_pedido else libre_total * 0.8
    avisa(f'{len(Ulibre)} huecos libres ({libre_total:.0f} s); agregando {mult} por clip como máximo…')

    ya_textos = sorted({t for el in actuales for t in (el.get('textos') or [])})[:60]
    extra = ("\n- MODO AGREGAR: el vídeo YA tiene elementos. La lista de frases trae SOLO los tramos libres. Tu trabajo es SUMAR elementos nuevos, "
             "no repetir los que ya hay. Textos ya usados (no los repitas): " + json.dumps(ya_textos, ensure_ascii=False) +
             ("\n- John pide hasta " + str(mult) + " elementos por clip: puedes repetir el índice «frase» con palabras distintas." if mult > 1 else '') +
             "\n- Si John pide un tipo (más íconos, más texto, más listas, más cifras), elige piezas de ESE tipo del catálogo.")
    director = ARG.get('director', 'claude'); propuestos = []; quien = 'reglas'
    try:
        avisa('Claude elige los elementos nuevos…')
        propuestos = pedir_a_claude(Ulibre, 100, instrucciones, ARG.get('modelo', 'claude-haiku-5-5'), ARG.get('esfuerzo', 'medium'),
                                    tramos=tramos, estado_path=estado_p, mult=mult, extra_reglas=extra)
        quien = director
    except Exception as e:
        avisa(f'Claude no respondió ({str(e)[:160]}); uso las reglas')
    if not propuestos: propuestos = por_reglas(Ulibre, 100); quien = 'reglas'
    validos = [e for e in propuestos if validar(e, Ulibre, tramos=tramos, estado_path=estado_p) is None]
    nuevos = completar(actuales, validos, tramos, max(objetivo, 0.9))
    if not nuevos: resultado(False, 'no se pudo colocar ningún elemento nuevo en los huecos libres')
    maxid = max([int(m.group(1)) for el in actuales for m in [re.match(r'el-(\d+)$', str(el.get('id')))] if m] or [0])
    nuevos = [el for el in nuevos if ubicar(el, tramos)]
    for k, el in enumerate(nuevos):
        el['id'] = f'el-{maxid + k + 1:03d}'; el['agregado'] = True
        dibujar(el, destino); avisa(f'dibujado nuevo {k + 1}/{len(nuevos)}: {el["pieza"]}')
    man['elementos'] = sorted((man.get('elementos') or []) + nuevos, key=lambda x: float(x['inicio']))
    man['instrucciones'] = instrucciones
    json.dump(man, open(ruta, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    cobertura = round(100 * sum(float(el['fin']) - float(el['inicio']) for el in man['elementos']) / total)
    resultado(True, f'{len(nuevos)} elementos nuevos agregados (ahora {len(man["elementos"])}; {cobertura} % del vídeo)',
              elementos=len(man['elementos']), agregados=len(nuevos))


if __name__ == '__main__':
    orden = sys.argv[1] if len(sys.argv) > 1 else ''
    if orden == 'crear': crear()
    elif orden == 'dibujar': redibujar()
    elif orden == 'instruir': instruir()
    elif orden == 'agregar': agregar()
    else: resultado(False, 'orden desconocida: usa crear, dibujar, instruir o agregar')
