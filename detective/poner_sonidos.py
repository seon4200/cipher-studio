# SONIDOS PARA EL VIDEO DEL ESTILO DOCUMENTAL. Los momentos salen de escenas.json (el motor sabe
# cuando entra cada pieza: no se adivinan mirando la imagen). Los sonidos son de la biblioteca de
# C:\graphify\sonidos-cipher, paleta «La de John» + fabricados en prueba para tachado y enfasis.
# Uso: python poner_sonidos.py    -> video-sonidos-A.mp4 (solo efectos) y video-sonidos-B.mp4 (+ cama)
import os, sys, json, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motor

AQUI = os.path.dirname(os.path.abspath(__file__))
AQUI = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--proyecto=')), AQUI)   # otra carpeta de proyecto
# los sonidos del estilo viajan con el codigo (detective/sonidos); DETECTIVE_SONIDOS apunta a otra biblioteca si hace falta
SON = os.environ.get('DETECTIVE_SONIDOS') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sonidos')
VOZ_LUFS = -12.5          # medido con ebur128 sobre audio.mp3
KIT_VOZ = -16.0           # la ficha del kit supone la voz a -16 LUFS
EXTRA_JOHN = 2.0          # John pidio +2 dB el 13-11
SEPARACION = 4.0          # como mucho un sonido cada 4 s

POOLS = {   # en orden de preferencia; se rota para que ninguno se repita mas de 2 veces
    'gancho': ['shimmer-short-soft'],
    'capitulo': ['reverse-whoosh-medium-soft', 'reverse-whoosh-medium-strong'],
    'enfasis': ['fab-impacto-brillante', 'fab-golpe-grave', 'fab-doble-golpe', 'fab-subida-y-golpe'],
    'cifra-cuenta': ['data-countup-medium', 'data-tick'],
    'cifra-cae': ['data-number-land', 'tone-ding-low'],
    'tachado': ['fab-golpe-seco', 'fab-corte'],
    'tarjeta': ['props-page-turn', 'foley-card-touch', 'foley-wood-touch', 'foley-fabric-touch'],
    'rejilla': ['pop-small-in', 'pop-medium-bubble', 'appear-burst'],
    'transicion': ['whoosh-medium-medium', 'swish-soft', 'zip-in-soft', 'swipe-slow-firm', 'whoosh-slow-soft'],
}
PRIORIDAD = ['gancho', 'capitulo', 'enfasis', 'cifra-cuenta', 'cifra-cae', 'tachado', 'tarjeta', 'rejilla', 'transicion']
# frases fuertes: escena -> palabra clave en la que cae el golpe
ENFASIS = {'E13': 'GRIETA', 'E30': 'ODIARNOS.', 'E32': 'INDIFERENCIA.', 'E37': 'REAL.', 'E39': 'ESTÁ.'}
CAMAS = {'drama': 'cama-misterio', 'cine': 'cama-misterio', 'pizarra': 'cama-calma', 'crema': 'cama-tension'}
CAMA_CAP4 = 'cama-triste'


_pico = {}


def sincronia(f):
    """Donde suena fuerte de verdad cada sonido (medido). La ficha a veces marca el inicio del gesto,
    no el golpe: la hoja de papel tenia el pico 0,43 s despues de su 'golpe_en'."""
    if f['id'] not in _pico:
        import wave
        import numpy as np
        tmp = os.path.join(AQUI, 'revision', '_pico.wav')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(SON, f['archivo']), '-ac', '1', '-ar', '16000', tmp], check=True)
        w = wave.open(tmp)
        x = np.abs(np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32))
        w.close()
        medido = float(x.argmax()) / 16000
        ficha = float(f.get('golpe_en') or 0)
        _pico[f['id']] = medido if abs(medido - ficha) > 0.15 else ficha
    return _pico[f['id']]


CAMA_BAJO_VOZ = 16.0      # la cama queda 16 LU por debajo de la voz; con -21 dB fijos salia a -47 dB: no se oia


def lufs(ruta):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', ruta, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True)
    lineas = [l for l in r.stderr.splitlines() if l.strip().startswith('I:')]
    return float(lineas[-1].split()[1])


def biblioteca():
    b = json.load(open(os.path.join(SON, 'biblioteca.json'), encoding='utf-8'))
    L = b if isinstance(b, list) else (b.get('sonidos') or [v for v in b.values() if isinstance(v, list)][0])
    return {x['id']: x for x in L}


def momentos(doc):
    ev = [('gancho', 0.05, 'arranque')]
    escenas = doc['escenas']
    for i, e in enumerate(escenas):
        if i > 0:
            if e.get('entrada') == 'negro':
                ev.append(('capitulo', e['inicio'], 'capítulo nuevo'))
            elif i % 2 == 0:
                ev.append(('transicion', e['inicio'], 'corte'))
        if e['id'] in ENFASIS:
            buscada = motor.norm(ENFASIS[e['id']])      # se compara sin puntos ni tildes
            for c in e['capas']:
                palabras = [w for ln in c.get('lineas', []) for w in ln.split()] if c['tipo'] == 'texto' else []
                normas = [motor.norm(w) for w in palabras]
                if buscada in normas:
                    ts = c.get('t_palabras') or motor.tiempos(palabras, e['inicio'], e['fin'])
                    ev.append(('enfasis', ts[normas.index(buscada)] - 0.06, 'frase fuerte'))
                    break
        for c in e['capas']:
            t = c['tipo']
            if t == 'contador':
                ev.append(('cifra-cuenta', c['t0'], 'cifra'))
            elif t == 'numero':
                ev.append(('cifra-cae', c['t'], 'cifra'))
            elif t == 'tachado':
                ev.append(('tachado', c['t'], 'tachado'))
            elif t in ('tarjeta', 'recorte', 'documento'):
                ev.append(('tarjeta', c.get('t', e['inicio']), 'entra pieza'))
            elif t == 'rejilla':
                ev.append(('rejilla', c['t0'], 'se multiplica'))
            elif t == 'cadena':
                ev.append(('rejilla', c['items'][0]['t'], 'cadena'))
    return ev


def elegir(ev, bib):
    ev = sorted(ev, key=lambda x: (PRIORIDAD.index(x[0]), x[1]))
    aceptados, usos = [], {}
    for papel, t, motivo in ev:
        if any(abs(t - a['t']) < SEPARACION for a in aceptados) and papel not in ('gancho', 'capitulo', 'enfasis'):
            continue
        pool = sorted(POOLS[papel], key=lambda s: (usos.get(s, 0), POOLS[papel].index(s)))
        sid = pool[0]
        if usos.get(sid, 0) >= 2 and papel not in ('gancho',):
            continue
        usos[sid] = usos.get(sid, 0) + 1
        aceptados.append(dict(t=t, papel=papel, motivo=motivo, id=sid, ficha=bib[sid]))
    return sorted(aceptados, key=lambda a: a['t']), usos


def mezclar(plan, doc, version):
    entradas = ['-i', os.path.join(AQUI, 'video-estilo.mp4')]
    filtros, etiquetas = [], []
    gan_base = (VOZ_LUFS - KIT_VOZ) + EXTRA_JOHN
    for k, a in enumerate(plan):
        f = a['ficha']
        entradas += ['-i', os.path.join(SON, f['archivo'])]
        inicio = max(0.0, a['t'] - sincronia(f))
        gan = float(f.get('bajo_la_voz_db') or -8) + gan_base
        filtros.append(f'[{k + 1}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume={gan:.1f}dB,adelay={int(inicio * 1000)}|{int(inicio * 1000)}[s{k}]')
        etiquetas.append(f'[s{k}]')
    n = len(plan)
    voz = '[0:a]aformat=sample_rates=44100:channel_layouts=stereo[voz]'
    filtros.append(voz)
    pistas = '[voz]' + ''.join(etiquetas)
    total = n + 1
    if version == 'B':
        # una cama por capitulo, con fundidos de 1 s y bajada automatica cuando habla la voz
        caps = []
        for e in doc['escenas']:
            if not caps or e.get('entrada') == 'negro' or e['inicio'] == 0:
                caps.append([e['inicio'], e['fin'], e['piel']])
            else:
                caps[-1][1] = e['fin']
        for j, (a, b, p) in enumerate(caps):
            nombre = CAMA_CAP4 if j == len(caps) - 1 else CAMAS.get(p, 'cama-calma')
            ruta_cama = os.path.join(SON, 'fabricados', 'camas', nombre + '.wav')
            entradas += ['-stream_loop', '-1', '-i', ruta_cama]
            gan_cama = (VOZ_LUFS - CAMA_BAJO_VOZ) - lufs(ruta_cama)
            idx = n + 1 + j
            d = b - a
            filtros.append(f'[{idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:{d:.3f},asetpts=PTS-STARTPTS,'
                           f'afade=t=in:d=1,afade=t=out:st={max(0, d - 1):.3f}:d=1,volume={gan_cama:.1f}dB,adelay={int(a * 1000)}|{int(a * 1000)}[c{j}]')
        filtros.append('[voz]asplit=2[voz][llave]')
        filtros.append(''.join(f'[c{j}]' for j in range(len(caps))) + f'amix=inputs={len(caps)}:normalize=0[camas]')
        filtros.append('[camas][llave]sidechaincompress=threshold=0.06:ratio=2.5:attack=30:release=500[cama]')
        pistas += '[cama]'
        total += 1
        etiqueta_ver = 'B · efectos + cama'
    else:
        etiqueta_ver = 'A · solo efectos'
    filtros.append(f'{pistas}amix=inputs={total}:normalize=0:duration=first,alimiter=limit=0.95[aout]')
    fuente = "fontfile='C\\:/Windows/Fonts/arialbd.ttf'"
    dt = [f"drawtext={fuente}:text='{etiqueta_ver}':x=24:y=20:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=8"]
    for a in plan:
        txt = a['id'].replace(':', ' ')
        dt.append(f"drawtext={fuente}:text='{txt}':x=(w-tw)/2:y=h-70:fontsize=34:fontcolor=yellow:box=1:boxcolor=black@0.6:boxborderw=8:"
                  f"enable='between(t,{a['t'] - 0.1:.2f},{a['t'] + 1.3:.2f})'")
    filtros.append('[0:v]' + ','.join(dt) + '[vout]')
    salida = os.path.join(AQUI, f'video-sonidos-{version}.mp4')
    cmd = ['ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex', ';'.join(filtros), '-map', '[vout]', '-map', '[aout]',
           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-t', str(doc['duracion']), salida]
    subprocess.run(cmd, check=True)
    return salida


def main():
    doc = json.load(open(os.path.join(AQUI, 'escenas.json'), encoding='utf-8'))
    bib = biblioteca()
    plan, usos = elegir(momentos(doc), bib)
    json.dump([{k: v for k, v in a.items() if k != 'ficha'} for a in plan], open(os.path.join(AQUI, 'plan-sonidos.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    for a in plan:
        print(f"{a['t']:7.2f}  {a['papel']:12s} {a['id']:28s} {a['motivo']}")
    print(len(plan), 'sonidos; usos:', usos)
    for v in ('A', 'B'):
        print('hecho', mezclar(plan, doc, v))
    comprobar(plan, doc)


def comprobar(plan, doc):
    """Pista de efectos sola: mide donde cae el pico de cada sonido y lo compara con el plan."""
    import wave
    import numpy as np
    entradas, filtros = [], []
    gan_base = (VOZ_LUFS - KIT_VOZ) + EXTRA_JOHN
    for k, a in enumerate(plan):
        f = a['ficha']
        entradas += ['-i', os.path.join(SON, f['archivo'])]
        inicio = max(0.0, a['t'] - sincronia(f))
        filtros.append(f'[{k}:a]aformat=sample_rates=16000:channel_layouts=mono,adelay={int(inicio * 1000)}[s{k}]')
    filtros.append(''.join(f'[s{k}]' for k in range(len(plan))) + f'amix=inputs={len(plan)}:normalize=0[o]')
    wav = os.path.join(AQUI, 'revision', 'solo-efectos.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex', ';'.join(filtros), '-map', '[o]', '-t', str(doc['duracion']), wav], check=True)
    w = wave.open(wav)
    x = np.abs(np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32))
    malos = 0
    for a in plan:
        i0, i1 = int((a['t'] - 0.6) * 16000), int((a['t'] + 0.6) * 16000)
        seg = x[max(0, i0):i1]
        pico = (max(0, i0) + int(seg.argmax())) / 16000 if len(seg) else -1
        d = pico - a['t']
        if abs(d) > 0.15:
            malos += 1
            print(f'  desfase {a["id"]} en {a["t"]:.2f}: pico a {d:+.2f} s')
    print('comprobados', len(plan), 'sonidos;', malos, 'con el pico a más de 0,15 s de su momento')


if __name__ == '__main__':
    main()
