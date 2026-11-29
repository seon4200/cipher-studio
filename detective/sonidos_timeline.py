# SONIDOS PARA CUALQUIER VIDEO DE CIPHER (18-11-2026). John: «los sonidos deben estar en todo, normal, como los subtitulos».
#
# El estilo Detective ya ponia sonidos con reglas (sonidos_reglas.py), pero solo en SU video. Esto hace lo mismo con el
# TIMELINE de un proyecto cualquiera: lee `project-state.json` y saca los momentos donde algo cambia:
#   - el arranque del video (un golpe) y el cierre;
#   - cada cambio de clip: con transicion de CIPHER -> barrido; sin ella -> un corte suave;
#   - cada clip de Visuales (una plantilla que entra) -> un toque suave;
#   - cada clip de Motion en estilo Detective -> SUS sonidos de siempre (foto clavada, hilo, nota, tachado, contador...),
#     leidos de `motion/detective/escenas-MOTION.json`.
# Cada sonido se mide contra la voz que pisa (mismas cifras que el Detective: -11 / -15 / -19 dB, tope +12 dB) y debajo
# va una cama que baja cuando se habla. Si el proyecto ya lleva musica, no se pone cama.
#
#   python sonidos_timeline.py --estado=<project-state.json> --destino=<carpeta> [--voz=<audio>] [--sin-cama]
#                              [--video=<mp4 ya exportado> --salida=<mp4 con sonidos>] [--raiz=<carpeta del proyecto>]
# El export de CIPHER no pasa el project-state del disco (el autoguardado va 2 s por detras): escribe los clips que
# exporta en un JSON aparte y dice con --raiz= donde esta el proyecto.
#   -> <destino>/efectos.wav, <destino>/plan-sonidos.json y <destino>/mezcla.m4a (voz + efectos + cama)
import os, sys, json, copy, subprocess, wave

CODIGO = os.path.dirname(os.path.abspath(__file__))
arg = lambda n, d='': next((a.split('=', 1)[1] for a in sys.argv if a.startswith(f'--{n}=')), d)
ESTADO, DESTINO = arg('estado'), arg('destino')
if not (ESTADO and DESTINO):
    raise SystemExit('ERROR: faltan --estado= o --destino=')
PROYECTO = arg('raiz') or os.path.dirname(os.path.abspath(ESTADO))
os.makedirs(os.path.join(DESTINO, 'revision'), exist_ok=True)
DET = os.path.join(PROYECTO, 'motion', 'detective')          # las escenas Detective de Motion, si las hay
VERTICAL = False
try:
    VERTICAL = json.load(open(os.path.join(DET, 'escenas-MOTION.json'), encoding='utf-8')).get('formato') == 'vertical'
except Exception:
    pass
# el motor se importa para reutilizar sus calculos; mira el material y las palabras de las escenas Detective
sys.argv += [f'--proyecto={DET if os.path.isdir(DET) else DESTINO}'] + (['--formato=vertical'] if VERTICAL else [])
sys.path.insert(0, CODIGO)
import numpy as np
import sonidos_reglas as sr
import poner_sonidos as ps
import recetas2 as R2      # solo para saber que campos de una pieza son horas (`_recorrer`)

SR = sr.SR
R = sr.R
# reglas propias del video normal, sin tocar las del Detective: un corte entre clips suena, pero flojo
R['reglas'].setdefault('corte-normal', dict(R['reglas']['corte'], peso='suave'))
R['reglas'].setdefault('plantilla', dict(R['reglas']['texto-grande'], peso='suave'))


def avisa(*x):
    print(*x, flush=True)


def leer_estado():
    d = json.load(open(ESTADO, encoding='utf-8'))
    clips = sorted([c for c in d.get('timelineVideoClips') or [] if c.get('type') == 'video' and c.get('path')],
                   key=lambda c: float(c['startSeconds']))
    audios = [c for c in d.get('timelineVideoClips') or [] if c.get('type') == 'audio' and c.get('path')]
    return d, clips, audios


def escenas_detective():
    try:
        doc = json.load(open(os.path.join(DET, 'escenas-MOTION.json'), encoding='utf-8'))
        return doc['escenas']
    except Exception:
        return []


def escena_del_clip(c, t0, det, por_sid):
    """La escena Detective que se ve en este clip del timeline. Se busca por su numero de escena (el clip puede
    haberse movido a mano) y, si no se sabe, por la escena dentro de la que cae el arranque del clip."""
    rid = str(c.get('resourceId', ''))
    sid = str(c.get('sceneId') if c.get('sceneId') is not None else (rid.rsplit('@', 1)[-1] if '@' in rid else ''))
    e = next((x for x in det if x['id'] == por_sid.get(sid)), None)
    return e or next((x for x in det if x['inicio'] - 0.06 <= t0 < x['fin'] - 0.06), None)


def llevar_al_hueco(e, t0, dur):
    """REGLA (19-11, montaje real de «ssss»): EL MONTAJE ENSEÑA EL PRINCIPIO DEL CLIP DE MOTION, PERO LO COLOCA DONDE LE
    TOCA DENTRO DE SU ESCENA, a menudo en la segunda mitad (primero el original, luego Motion). Las horas de la
    escena (sus piezas, su rotulo) se llevan a donde de verdad se ve, y la escena acaba donde acaba el hueco."""
    e = copy.deepcopy(e)
    delta = t0 - e['inicio']
    mover = lambda t: round(t + delta, 3)
    for grupo in [e.get('capas') or []] + ([e['respaldo']] if e.get('respaldo') else []):
        for c in grupo:
            R2._recorrer(c, mover)
    e['palabras'] = [[w, mover(t)] for w, t in e.get('palabras') or []]
    e['inicio'], e['fin'] = t0, min(mover(e['fin']), t0 + dur)
    return e


def eventos_del_timeline(d, clips):
    ev = []
    trans = d.get('assignedTransitions') or {}
    det = escenas_detective()
    por_sid, huecos = {}, []
    try:
        for x in json.load(open(os.path.join(DET, 'manifiesto-detective.json'), encoding='utf-8')).get('clips') or []:
            por_sid[str(x['escena'])] = os.path.splitext(os.path.basename(x['ruta']))[0]
    except Exception:
        pass
    fin = max(float(c['startSeconds']) + float(c['durationSeconds']) for c in clips)
    ev.append({'regla': 'apertura', 't': 0.05, 'motivo': 'arranque del video'})
    if fin > 6:
        ev.append({'regla': 'cierre', 't': round(fin - 1.6, 3), 'motivo': 'final del video'})
    doc_det = {'escenas': []}
    for i, c in enumerate(clips):
        t0 = float(c['startSeconds'])
        if i > 0:
            con_trans = trans.get(f"{clips[i - 1]['id']}->{c['id']}")
            ev.append({'regla': 'trans-barrido' if con_trans else 'corte-normal', 't': round(t0, 3),
                       'motivo': f"cambio de clip ({con_trans or 'corte'}) a {c.get('category')}"})
        cat = c.get('category')
        if cat == 'visuals' and float(c['durationSeconds']) >= 1.0:
            ev.append({'regla': 'plantilla', 't': round(t0 + 0.25, 3), 'motivo': 'entra la plantilla de Visuales'})
        if cat == 'motion' and 'detective' in str(c.get('resourceId', '')):
            e = escena_del_clip(c, t0, det, por_sid)
            if e:
                doc_det['escenas'].append(llevar_al_hueco(e, t0, float(c['durationSeconds'])))
                huecos.append((t0, t0 + float(c['durationSeconds'])))
    if doc_det['escenas']:
        # los sonidos propios del Detective, con sus tiempos (los de `entra` se quitan: el cambio de clip ya suena)
        for x in sr.eventos(doc_det):
            if x['motivo'].endswith(' entra'):
                continue
            if not any(a - 0.02 <= x['t'] < b - 0.1 for a, b in huecos):      # lo que cae fuera del hueco no se ve: no suena
                continue
            ev.append(x)
    return sorted(ev, key=lambda x: x['t']), fin


def decodificar(ruta, canales=1):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', ruta, '-vn', '-ac', str(canales), '-ar', str(SR), '-f', 'f32le', '-'],
                       capture_output=True)
    return np.frombuffer(p.stdout, np.float32)


ALIAS_SONIDOS = {
    'whoosh': 'whoosh-fast-medium',
    'barrido': 'whoosh-medium-soft',
    'swish': 'swish-medium',
    'swipe': 'swipe-fast-soft',
    'impacto': 'impact-heavy-hard',
    'impacto-suave': 'impact-medium-firm',
    'golpe': 'fab-golpe-grave',
    'doble-golpe': 'fab-doble-golpe',
    'subida': 'fab-subida-y-golpe',
    'riser': 'riser-1s-soft',
    'glitch': 'digital-glitch-subtle',
    'zoom': 'move-zoom-in',
    'zoom-out': 'move-zoom-out',
    'pop': 'pop-large-in',
    'camara': 'mechanical-shutter-light',
    'foto': 'mechanical-shutter-light',
    'teclado': 'keyboard-letter-soft',
    'pagina': 'props-page-turn',
    'papel': 'foley-card-slide',
    'brillo': 'shimmer-short-bright',
    'ding': 'tone-ding-mid',
    'contador': 'data-countup-short',
    'corte': 'click-clip-soft',
    # Emocionales / narrativos
    'positivo': 'emo-positivo-acorde',
    'comodo': 'emo-positivo-acorde',
    'alivio': 'emo-positivo-acorde',
    'bueno': 'emo-positivo-acorde',
    'acierto': 'emo-acierto-brillo',
    'logro': 'emo-acierto-brillo',
    'retro': 'emo-retro-alegre',
    'alegre': 'emo-retro-alegre',
    'arcade': 'emo-retro-alegre',
    'divertido': 'emo-retro-alegre',
    'oscuro': 'emo-giro-oscuro',
    'giro-oscuro': 'emo-giro-oscuro',
    'alerta': 'emo-giro-oscuro',
    'malo': 'emo-giro-oscuro',
    'incomodo': 'emo-incomodo-tension',
    'tension': 'emo-incomodo-tension',
    'inquietante': 'emo-incomodo-tension',
    'negativo': 'emo-negativo-caida',
    'error': 'emo-negativo-caida',
    'caida': 'emo-negativo-caida',
    'latido': 'emo-latido',
    'suspense': 'emo-latido',
    'tictac': 'emo-tictac',
    'reloj': 'emo-tictac',
    'urgencia': 'emo-tictac',
    'impacto-cine': 'emo-impacto-cine',
    'accion': 'emo-impacto-cine',
    'epico': 'emo-epico-percusion',
    'taiko': 'emo-epico-percusion',
    'conflicto': 'emo-epico-percusion',
    'misterio-arpegio': 'emo-misterio-arpegio',
    'descubrimiento': 'emo-misterio-arpegio',
    'marimba-misterio': 'emo-misterio-arpegio',
}


def aplicar_personalizados(plan, bib, proyecto):
    """Aplica ediciones manuales/Editor IA guardadas en <proyecto>/sonidos/personalizados.json."""
    ruta_p = os.path.join(proyecto, 'sonidos', 'personalizados.json')
    cama_override = None
    tramos_cama = []
    if not os.path.exists(ruta_p):
        return plan, cama_override, tramos_cama
    try:
        pers = json.load(open(ruta_p, encoding='utf-8'))
    except Exception:
        return plan, cama_override, tramos_cama

    quitar = pers.get('quitar') or []
    if quitar:
        filtrado = []
        for a in plan:
            t = float(a.get('t', 0))
            if any(float(q.get('desde', 0)) - 0.05 <= t <= float(q.get('hasta', 0)) + 0.05 for q in quitar):
                continue
            filtrado.append(a)
        plan = filtrado

    # Ráfagas rítmicas sincronizadas con collages o ráfagas de imágenes
    for raf in pers.get('rafagas') or []:
        desde = max(0.0, float(raf.get('desde', 0)))
        hasta = max(desde, float(raf.get('hasta', desde)))
        paso = max(0.18, min(1.0, float(raf.get('paso') or 0.28)))
        tipo = str(raf.get('tipo') or 'collage').lower()
        paleta = (
            ['mechanical-shutter-light', 'foley-card-slide', 'pop-medium-in']
            if tipo == 'collage'
            else ['swipe-fast-soft', 'whoosh-fast-soft', 'click-clip-soft']
        )
        paleta = [x for x in paleta if x in bib] or ['whoosh-fast-soft']
        t_cur = desde + 0.02
        idx = 0
        while t_cur < hasta - 0.05 and idx < 28:
            plan.append({
                't': round(t_cur, 3),
                'id': paleta[idx % len(paleta)],
                'regla': 'rafaga-collage',
                'peso': 'suave',
                'sincronia': 'inicio',
                'motivo': f'rafaga-{tipo}',
            })
            t_cur += paso
            idx += 1

    for item in pers.get('agregar') or []:
        t = max(0.0, float(item.get('t', 0)))
        ef = str(item.get('efecto') or 'whoosh').strip().lower()
        sid = ef if ef in bib else ALIAS_SONIDOS.get(ef)
        if not sid or sid not in bib:
            sid = next((k for k in bib.keys() if ef in k), 'whoosh-fast-medium')
        if sid not in bib:
            continue
        peso = str(item.get('peso') or 'fuerte')
        if peso not in ('fuerte', 'medio', 'suave'):
            peso = 'medio'
        plan.append({
            't': round(t, 3),
            'id': sid,
            'regla': 'personalizado',
            'peso': peso,
            'sincronia': 'inicio',
            'motivo': f'editor-ia: {ef}',
        })

    if isinstance(pers.get('cama'), str) and pers['cama'].strip():
        cama_override = pers['cama'].strip().lower()
    if isinstance(pers.get('tramosCama'), list):
        tramos_cama = pers['tramosCama']

    plan.sort(key=lambda x: float(x.get('t', 0)))
    return plan, cama_override, tramos_cama


def construir_cama_compuesta(dur, cama_base, tramos_cama, destino):
    """Construye una cama estéreo que cambia de emoción por tramo (incluyendo `silencio` dramático)."""
    n_total = max(SR, int(round(dur * SR)))
    cache = {}

    def cargar_cama(nombre):
        limpio = str(nombre or '').strip().lower()
        if limpio in ('silencio', 'ninguna', 'off'):
            return None
        fn = limpio if limpio.startswith('cama-') else f'cama-{limpio}'
        ruta = os.path.join(ps.SON, 'fabricados', 'camas', fn + '.wav')
        if not os.path.exists(ruta):
            ruta = os.path.join(ps.SON, 'fabricados', 'camas', 'cama-misterio.wav')
        if ruta not in cache:
            arr = decodificar(ruta, canales=2).reshape(-1, 2)
            cache[ruta] = arr
        return cache[ruta]

    def trozo_loop(arr, i0, n):
        if arr is None or len(arr) == 0:
            return np.zeros((n, 2), dtype=np.float32)
        idx = (np.arange(n) + i0) % len(arr)
        return arr[idx]

    base_arr = cargar_cama(cama_base)
    out = trozo_loop(base_arr, 0, n_total).copy()

    for tr in tramos_cama:
        a = max(0, min(n_total, int(round(float(tr.get('desde', 0)) * SR))))
        b = max(a, min(n_total, int(round(float(tr.get('hasta', 0)) * SR))))
        if b - a < int(0.15 * SR):
            continue
        nombre = str(tr.get('cama') or '').strip().lower()
        seg = trozo_loop(cargar_cama(nombre), a, b - a)
        # Corte rápido en silencio dramático (0.06s), fundido suave entre camas (0.30s)
        fade = min((b - a) // 3, int((0.06 if nombre in ('silencio', 'ninguna') else 0.30) * SR))
        if fade > 1:
            rampa = np.linspace(0.0, 1.0, fade, dtype=np.float32)[:, None]
            out[a:a + fade] = out[a:a + fade] * (1.0 - rampa) + seg[:fade] * rampa
            if b - a > fade * 2:
                out[a + fade:b - fade] = seg[fade:-fade]
            out[b - fade:b] = seg[-fade:] * (1.0 - rampa) + out[b - fade:b] * rampa
        else:
            out[a:b] = seg

    ruta_out = os.path.join(destino, 'cama-compuesta.wav')
    mx = float(np.max(np.abs(out))) or 1.0
    pcm = (np.clip(out / max(mx, 1.0), -0.99, 0.99) * 32767.0).astype(np.int16)
    with wave.open(ruta_out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return ruta_out


def main():
    d, clips, audios = leer_estado()
    if not clips:
        raise SystemExit('ERROR: el timeline no tiene clips de video')
    # LA VOZ contra la que se mide: la que se pasa, o la pista de audio del timeline, o el audio del video exportado
    voz_ruta = arg('voz') or (audios[0]['path'] if audios else '') or arg('video')
    if not voz_ruta or not os.path.exists(voz_ruta):
        raise SystemExit('ERROR: no encuentro la voz del proyecto (usa --voz=)')
    ev, dur = eventos_del_timeline(d, clips)
    bib = ps.biblioteca()
    ps.VOZ_LUFS = ps.lufs(voz_ruta)
    plan, usos = sr.plan_de_sonidos(sr.resolver(ev), bib)
    plan, cama_override, tramos_cama = aplicar_personalizados(plan, bib, PROYECTO)
    faltan = sorted(set(a['id'] for a in plan if a['id'] not in bib))
    if faltan:
        raise SystemExit('ERROR: sonidos que no estan en la biblioteca: ' + ', '.join(faltan))
    voz = decodificar(voz_ruta)
    buf = sr.pista(plan, bib, dur, voz)
    pk = float(np.abs(buf).max()) or 1.0
    fx_db = 20 * np.log10(pk / 0.89) if pk > 0.89 else 0.0
    efectos = os.path.join(DESTINO, 'efectos.wav')
    with wave.open(efectos, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((buf / max(pk / 0.89, 1.0) * 32767).astype(np.int16).tobytes())
    json.dump(plan, open(os.path.join(DESTINO, 'plan-sonidos.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    from collections import Counter
    avisa('sonidos:', len(plan), '| por regla:', dict(Counter(a['regla'] for a in plan)))

    # MEZCLA: voz (o el audio del video exportado) + efectos + cama con la voz como llave
    base = arg('video') or voz_ruta
    cama_nombre = arg('cama', 'cama-misterio')
    if cama_override == 'ninguna':
        con_cama = False
    else:
        if cama_override:
            cama_nombre = cama_override if cama_override.startswith('cama-') else f'cama-{cama_override}'
        con_cama = '--sin-cama' not in sys.argv and not d.get('musica')

    cama_path = os.path.join(ps.SON, 'fabricados', 'camas', cama_nombre + '.wav')
    if con_cama and not os.path.exists(cama_path):
        cama_path = os.path.join(ps.SON, 'fabricados', 'camas', 'cama-misterio.wav')
    if con_cama and tramos_cama:
        cama_path = construir_cama_compuesta(dur, cama_nombre, tramos_cama, DESTINO)

    solo_preview = '--solo-preview' in sys.argv
    entradas = ['-i', base, '-i', efectos]
    filtros = []
    if (not solo_preview) or con_cama:
        filtros.append('[0:a]aformat=sample_rates=44100:channel_layouts=stereo[voz]')
    filtros.append(f'[1:a]aformat=sample_rates=44100:channel_layouts=stereo,volume={fx_db:.2f}dB[fx]')
    pistas, n = ('[fx]', 1) if solo_preview else ('[voz][fx]', 2)
    if con_cama:
        gan = (ps.VOZ_LUFS - ps.CAMA_BAJO_VOZ) - ps.lufs(cama_path)
        entradas += ['-stream_loop', '-1', '-i', cama_path]
        filtros.append(
            f'[2:a]aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,'
            f'afade=t=in:d=1,afade=t=out:st={max(0, dur - 1.5):.3f}:d=1.5,volume={gan:.1f}dB[c0]'
        )
        if solo_preview:
            filtros.append('[c0][voz]sidechaincompress=threshold=0.06:ratio=2.5:attack=30:release=500[cama]')
        else:
            filtros.append('[voz]asplit=2[voz][llave]')
            filtros.append('[c0][llave]sidechaincompress=threshold=0.06:ratio=2.5:attack=30:release=500[cama]')
        pistas += '[cama]'
        n += 1
    # Sobre un video ya exportado el audio se alarga con silencio y manda el video (-shortest): si no, el audio,
    # unas milesimas mas corto, le quitaba los 3 ultimos fotogramas (medido: 2557 -> 2554).
    cola = ',apad' if arg('video') else ''
    if n == 1:
        filtros.append(f'{pistas}alimiter=limit=0.95{cola}[aout]')
    else:
        filtros.append(f'{pistas}amix=inputs={n}:normalize=0:duration=first,alimiter=limit=0.95{cola}[aout]')
    script = os.path.join(DESTINO, 'revision', 'filtro-audio.txt')
    open(script, 'w', encoding='utf-8').write(';'.join(filtros))
    if solo_preview:
        salida = os.path.join(DESTINO, 'preview-sonidos.m4a')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex_script', script, '-map', '[aout]',
                        '-c:a', 'aac', '-b:a', '160k', '-t', f'{dur:.3f}', salida], check=True)
    elif arg('video'):
        salida = arg('salida') or os.path.join(DESTINO, 'video-con-sonidos.mp4')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex_script', script, '-map', '0:v', '-map', '[aout]',
                        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', salida], check=True)
    else:
        salida = os.path.join(DESTINO, 'mezcla.m4a')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex_script', script, '-map', '[aout]',
                        '-c:a', 'aac', '-b:a', '192k', '-t', f'{dur:.3f}', salida], check=True)
    avisa(json.dumps({'sonidos': len(plan), 'cama': con_cama, 'camaNombre': cama_nombre if con_cama else 'ninguna', 'salida': salida}))


if __name__ == '__main__':
    main()
