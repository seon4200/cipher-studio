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
    con_cama = '--sin-cama' not in sys.argv and not d.get('musica')
    entradas = ['-i', base, '-i', efectos]
    filtros = ['[0:a]aformat=sample_rates=44100:channel_layouts=stereo[voz]',
               f'[1:a]aformat=sample_rates=44100:channel_layouts=stereo,volume={fx_db:.2f}dB[fx]']
    pistas, n = '[voz][fx]', 2
    if con_cama:
        cama = os.path.join(ps.SON, 'fabricados', 'camas', arg('cama', 'cama-misterio') + '.wav')
        gan = (ps.VOZ_LUFS - ps.CAMA_BAJO_VOZ) - ps.lufs(cama)
        entradas += ['-stream_loop', '-1', '-i', cama]
        filtros += [f'[2:a]aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,'
                    f'afade=t=in:d=1,afade=t=out:st={max(0, dur - 1.5):.3f}:d=1.5,volume={gan:.1f}dB[c0]',
                    '[voz]asplit=2[voz][llave]',
                    '[c0][llave]sidechaincompress=threshold=0.06:ratio=2.5:attack=30:release=500[cama]']
        pistas += '[cama]'
        n += 1
    # Sobre un video ya exportado el audio se alarga con silencio y manda el video (-shortest): si no, el audio,
    # unas milesimas mas corto, le quitaba los 3 ultimos fotogramas (medido: 2557 -> 2554).
    cola = ',apad' if arg('video') else ''
    filtros.append(f'{pistas}amix=inputs={n}:normalize=0:duration=first,alimiter=limit=0.95{cola}[aout]')
    script = os.path.join(DESTINO, 'revision', 'filtro-audio.txt')
    open(script, 'w', encoding='utf-8').write(';'.join(filtros))
    if arg('video'):
        salida = arg('salida') or os.path.join(DESTINO, 'video-con-sonidos.mp4')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex_script', script, '-map', '0:v', '-map', '[aout]',
                        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', salida], check=True)
    else:
        salida = os.path.join(DESTINO, 'mezcla.m4a')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex_script', script, '-map', '[aout]',
                        '-c:a', 'aac', '-b:a', '192k', '-t', f'{dur:.3f}', salida], check=True)
    avisa(json.dumps({'sonidos': len(plan), 'cama': con_cama, 'salida': salida}))


if __name__ == '__main__':
    main()
