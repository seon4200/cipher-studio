# SONIDOS POR REGLAS (v2): cada cambio que dibuja el motor tiene su sonido, segun reglas-sonido.json.
# Saca los momentos de escenas.json con los mismos calculos que el motor, elige el sonido de cada
# regla, mezcla la pista de efectos con numpy y la pega al video.
# Uso: python sonidos_reglas.py   -> video-sonidos-C.mp4 (efectos por reglas) y video-sonidos-D.mp4 (C + cama)
import os, sys, json, subprocess, wave
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motor
import poner_sonidos as ps

AQUI = os.path.dirname(os.path.abspath(__file__))
AQUI = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--proyecto=')), AQUI)   # otra carpeta de proyecto
SON = ps.SON
SR = 44100
FX_DB = 0.0
R = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'reglas-sonido.json'), encoding='utf-8'))   # reglas compartidas
NOMBRE = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--nombre=')), None)
DOC = f'escenas-{NOMBRE}.json' if NOMBRE else 'escenas.json'
VIDEO_BASE = f'video-{NOMBRE}.mp4' if NOMBRE else 'video-estilo.mp4'
TAG = NOMBRE or 'C'
ORDEN_PESO = {'fuerte': 0, 'medio': 1, 'suave': 2}


def tiempos_texto(c, e):
    pal = [w for ln in c['lineas'] for w in ln.split()]
    ts = c.get('t_palabras') or motor.tiempos(pal, e['inicio'], e['fin'])
    if c.get('t'):
        ts = [max(x, c['t']) for x in ts]
    return pal, ts


# LAS PIEZAS DE LOS VIDEOS DE REFERENCIA (planos2.py, 19-11): cada una con el sonido de la regla que mas se le parece.
SONIDO_PIEZA = {'banda': 'texto-caja', 'placa': 'etiqueta', 'pildora': 'etiqueta', 'icono-tarjeta': 'nota', 'insignia': 'numero',
                'pila-docs': 'imagen-papel', 'incognita': 'interrogacion', 'cartel': 'imagen-papel', 'pie': 'texto-fino', 'entidad': 'imagen-papel',
                'foto-cinta': 'imagen-papel', 'subrayado': 'imagen-papel', 'numero-gigante': 'numero'}


def piezas_nuevas(c, e, add):
    t = c['tipo']
    if t in SONIDO_PIEZA:
        regla = SONIDO_PIEZA[t]
        if t == 'banda' and c.get('estilo') == 'negra':
            regla = 'tachado'                       # la banda negra cae como un golpe seco
        add(regla, c.get('t', e['inicio']), f"{e['id']} entra {t}")
        if t == 'subrayado' and c.get('t_marca'):
            add('linea', c['t_marca'], f"{e['id']} rotulador")
    elif t == 'cifra-roja':
        add('contador', c['t0'], f"{e['id']} cifra", {'dura': c['t1'] - c['t0'], 't_fin': c['t1']})
    elif t == 'calendario-tira':
        add('imagen-papel', c['t0'], f"{e['id']} calendario")
        n = max(1, min(14, int(c.get('n', 14)) - 1))
        elegidos, ultimo = [], -9
        for i in range(n):
            tk = c['t0'] + 0.3 + (c['t1'] - c['t0'] - 0.3) * (i / max(1, n)) ** 1.15
            if tk - ultimo >= 0.12:
                elegidos.append(tk)
                ultimo = tk
        for k, tk in enumerate(elegidos[:R['reglas']['rejilla']['max']]):
            add('rejilla', tk, f"{e['id']} dia {k + 1}", {'orden': k})
    elif t == 'ascenso':
        for k in range(int(c.get('n', 5))):
            add('cadena', c['t0'] + 0.07 * k, f"{e['id']} peldaño {k + 1}", {'orden': k})
        add('numero', c['t_salto'] + 0.45, f"{e['id']} llega arriba")
    elif t == 'fichas-mes':
        n = len(c.get('items', []))
        for k in range(n):
            add('cadena', c['t0'] + (c['t1'] - c['t0']) * k / max(1, n - 1), f"{e['id']} ficha {k + 1}", {'orden': k})
    elif t == 'paneo':
        for h in c.get('capas', []):                # las piezas de dentro suenan como siempre; el paso, como un barrido
            if h['tipo'] == 'tarjeta':
                add('imagen-papel', h.get('t', e['inicio']), f"{e['id']} entra imagen")
            else:
                piezas_nuevas(h, e, add)
        add('trans-barrido', c['t'], f"{e['id']} la camara pasa a la ficha de al lado")


def eventos(doc):
    ev = []

    def add(regla, t, motivo, extra=None):
        ev.append(dict(regla=regla, t=round(t, 3), motivo=motivo, **(extra or {})))

    # frases fuertes: las marca el director en cada escena ('enfasis'); si no, la lista fija del primer video
    enf = {e['id']: motor.norm(e['enfasis']) for e in doc['escenas'] if e.get('enfasis')} or {k: motor.norm(v) for k, v in R['enfasis_en'].items()}
    for i, e in enumerate(doc['escenas']):
        motor.quitar_faltantes(e)   # los sonidos ven lo mismo que el motor: sin piezas que faltan y con las horas del tablero
        motor.ordenar_relevos(e)
        if i > 0:
            tr = doc['escenas'][i - 1].get('transicion')
            if tr:   # P1: la escena anterior dice con que movimiento de camara se pasa a esta
                if tr.get('capitulo'):
                    regla = 'capitulo'
                elif tr['tipo'] == 'corte':
                    regla = 'corte-seco'
                elif tr['tipo'] == 'destello':
                    regla = 'destello'
                else:
                    regla = 'trans-' + tr['tipo']
            else:
                regla = {'negro': 'capitulo', 'destello': 'destello'}.get(e.get('entrada', 'corte'), 'corte')
            add(regla, e['inicio'], f"{e['id']} entra")
        if e.get('salida') == 'largo':
            add('cierre', e['fin'] - 1.6, 'fundido final')
        enf_hecho = False
        for c in e['capas']:
            t = c['tipo']
            if t == 'texto':
                pal, ts = tiempos_texto(c, e)
                caja = c.get('caja')
                if caja == 'pincel':
                    regla = 'texto-pincel'
                elif caja:
                    regla = 'texto-caja'
                elif c.get('fuente', 'bebas') == 'bebas' and max(c.get('cuerpos') or [c.get('cuerpo', 90)]) >= 100:
                    regla = 'texto-grande'
                else:
                    regla = 'texto-fino'
                add(regla, ts[0], f"{e['id']} texto «{' '.join(pal[:4])}»")
                normas = [motor.norm(w) for w in pal]
                claves = set(motor.norm(x) for x in c.get('clave', []))
                if e['id'] in enf and enf[e['id']] in normas and not enf_hecho:
                    add('enfasis', ts[normas.index(enf[e['id']])] - 0.06, f"{e['id']} frase fuerte")
                    enf_hecho = True
                else:
                    for k, n in enumerate(normas):
                        if n in claves and ts[k] - ts[0] >= 0.5:
                            add('clave', ts[k], f"{e['id']} palabra clave «{pal[k]}»")
                            break
                if c.get('t_out'):
                    add('texto-sale', c['t_out'], f"{e['id']} sale texto")
            elif t == 'tarjeta':
                t0 = c.get('t', e['inicio'])
                regla = {'escala': 'imagen-escala'}.get(c.get('entra', 'escala'), 'imagen-desliza')
                if c.get('borde') in ('blanca', 'polaroid'):
                    regla = 'imagen-papel'
                add(regla, t0, f"{e['id']} entra imagen {c['material']}")
                if c.get('etiqueta'):
                    add('etiqueta', t0 + 0.3, f"{e['id']} etiqueta {c['etiqueta']}")
            elif t in ('recorte', 'recorte-video'):
                add('recorte', c.get('t', e['inicio']), f"{e['id']} entra recorte")
            elif t == 'hilo':
                add('hilo', c['t'], f"{e['id']} hilo rojo")
            elif t == 'nota':
                add('nota', c['t'], f"{e['id']} nota")
            elif t == 'video-pantalla':
                add('video-pantalla', c.get('t', e['inicio']), f"{e['id']} chispas / explosión")
            elif t == 'documento':
                add('imagen-papel', c['t'], f"{e['id']} documento")
            elif t == 'numero':
                add('numero', c['t'], f"{e['id']} número {c['texto']}")
            elif t == 'contador':
                add('contador', c['t0'], f"{e['id']} contador", {'dura': c['t1'] - c['t0'], 't_fin': c['t1']})
            elif t == 'linea-tiempo':
                add('linea', c['t0'], f"{e['id']} línea de tiempo")
                for m in c['marcas']:
                    add('marca', m['t'], f"{e['id']} marca {m['texto']}")
            elif t == 'tachado':
                add('tachado', c['t'], f"{e['id']} tachado")
            elif t == 'rejilla':
                n = c['filas'] * c['cols']
                tiempos = [c['t0'] + (c['t1'] - c['t0']) * (k / n) ** 1.6 for k in range(n)]
                elegidos, ultimo = [], -9
                for tk in tiempos:
                    if tk - ultimo >= 0.12:
                        elegidos.append(tk)
                        ultimo = tk
                for k, tk in enumerate(elegidos[:R['reglas']['rejilla']['max']]):
                    add('rejilla', tk, f"{e['id']} copia {k + 1}", {'orden': k})
            elif t == 'cadena':
                for k, it in enumerate(c['items']):
                    add('cadena', it['t'], f"{e['id']} cadena {k + 1}", {'orden': k})
            elif t == 'barras':
                add('barras', c['t0'], f"{e['id']} barras")
            elif t == 'interrogacion':
                add('interrogacion', c['t'], f"{e['id']} interrogación")
            elif t == 'fondo-media' and c.get('pixelar'):
                add('pixelado', c['pixelar']['t0'], f"{e['id']} pixelado")
            # ---- los planos nuevos (planos.py, 18-11): cada uno con el sonido de la regla que mas se le parece ----
            elif t == 'sello':
                add('tachado', c.get('t', e['inicio']), f"{e['id']} cae el sello")          # un golpe seco
            elif t == 'circulo':
                add('linea', c['t'], f"{e['id']} círculo de rotulador")
            elif t in ('carpeta', 'cita', 'registro', 'casillas', 'calendario'):
                add('imagen-papel', c.get('t', c.get('t0', e['inicio'])), f"{e['id']} entra {t}")
                if t == 'casillas':
                    for k, tk in enumerate(c.get('t_items', [])[:5]):
                        add('marca', tk, f"{e['id']} casilla {k + 1}")
                if t == 'registro':
                    for k, tk in enumerate(c.get('t_campos', [])[:5]):
                        add('texto-fino', tk, f"{e['id']} dato {k + 1}")
                if t == 'calendario':
                    n = max(1, min(31, int(c.get('tachados', c.get('dias', 14)))))
                    elegidos, ultimo = [], -9
                    for i in range(n):
                        tk = c['t0'] + 0.25 + (c['t1'] - c['t0'] - 0.25) * (i / max(1, n)) ** 1.25
                        if tk - ultimo >= 0.12:
                            elegidos.append(tk)
                            ultimo = tk
                    for k, tk in enumerate(elegidos[:R['reglas']['rejilla']['max']]):
                        add('rejilla', tk, f"{e['id']} día {k + 1}", {'orden': k})
            elif t == 'mensaje':
                add('texto-caja', c.get('t', e['inicio']), f"{e['id']} mensaje")
            elif t == 'tele':
                add('imagen-escala', c.get('t', e['inicio']), f"{e['id']} pantalla")
            elif t == 'escalera':
                n = int(c.get('n', 5))
                for k in range(n):
                    add('cadena', c['t0'] + (c['t1'] - c['t0']) * k / n, f"{e['id']} peldaño {k + 1}", {'orden': k})
            elif t == 'collage':
                n = min(6, len(c.get('materiales', [])))
                for k in range(n):
                    add('imagen-papel', c['t0'] + (c['t1'] - c['t0']) * 0.7 * k / max(1, n), f"{e['id']} foto {k + 1} del tablero")
                if c.get('pregunta', True):
                    add('interrogacion', c['t1'], f"{e['id']} la ficha que falta")
            else:
                piezas_nuevas(c, e, add)
    return sorted(ev, key=lambda x: x['t'])


def resolver(ev):
    """Si dos sonidos caen a menos de 0,18 s, se queda el de mas peso (y el primero si pesan igual)."""
    sep = R['separacion_min_s']
    ev = sorted(ev, key=lambda x: (ORDEN_PESO[R['reglas'][x['regla']]['peso']], x['t']))
    ok = []
    for x in ev:
        if any(abs(x['t'] - y['t']) < sep for y in ok):
            continue
        ok.append(x)
    return sorted(ok, key=lambda x: x['t'])


_wav = {}


def cargar(sid, bib):
    if sid not in _wav:
        p = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(SON, bib[sid]['archivo']), '-ac', '2', '-ar', str(SR), '-f', 's16le', '-'],
                           capture_output=True, check=True)
        _wav[sid] = np.frombuffer(p.stdout, np.int16).astype(np.float32).reshape(-1, 2) / 32768
    return _wav[sid]


def plan_de_sonidos(ev, bib):
    usos, ultimo_de_regla, plan = {}, {}, []
    for x in ev:
        r = R['reglas'][x['regla']]
        pool = r['sonidos']
        if r.get('en_orden'):
            sid = pool[x.get('orden', 0) % len(pool)]
        else:
            cand = sorted(pool, key=lambda s: (s == ultimo_de_regla.get(x['regla']), usos.get(s, 0), pool.index(s)))
            sid = cand[0]
            if x['regla'] == 'contador' and x.get('dura', 1) < 0.8:
                sid = 'data-countup-short'
        usos[sid] = usos.get(sid, 0) + 1
        ultimo_de_regla[x['regla']] = sid
        plan.append(dict(x, id=sid, peso=r['peso'], sincronia=r.get('sincronia', 'pico')))
        if r.get('luego'):
            s2 = r['luego']['sonidos'][0]
            plan.append(dict(regla=x['regla'] + '·golpe', t=x['t'] + r['luego']['desfase'], motivo=x['motivo'], id=s2, peso=r['peso'], sincronia='pico'))
        if r.get('final') and x.get('t_fin'):
            plan.append(dict(regla='contador·final', t=x['t_fin'], motivo=x['motivo'], id=r['final']['sonidos'][0], peso='fuerte', sincronia='pico'))
    return sorted(plan, key=lambda a: a['t']), usos


def _rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(np.square(x))) + 1e-9)


def pista(plan, bib, dur, voz=None):
    # REGLA (CEO, 14-11): cada sonido se fija contra la voz MEDIDA en ese instante (sus 0,4 s primeros
    # contra los 0,4 s de voz que pisa), con el objetivo de su peso. Antes iban 20-30 dB por debajo: no se oian.
    buf = np.zeros((int(dur * SR) + SR, 2), np.float32)
    obj = R['objetivo_bajo_voz_db']
    voz_media = _rms_db(voz[voz != 0]) if voz is not None else -20.0
    for a in plan:
        f = bib[a['id']]
        x = cargar(a['id'], bib)
        sync = 0.0 if a['sincronia'] == 'inicio' else ps.sincronia(f)
        inicio = max(0.0, a['t'] - sync)
        a['inicio_audio'] = round(inicio, 3)
        n4 = int(0.4 * SR)
        # se mide la parte MAS FUERTE del sonido (no sus primeros 0,4 s: un riser empieza en silencio y se le
        # subian +38 dB) y la voz que pisa justo esa parte
        m = x.mean(1)
        ventanas = [_rms_db(m[j:j + n4]) for j in range(0, max(1, len(m) - n4 + 1), int(0.05 * SR))]
        jmax = int(np.argmax(ventanas)) * int(0.05 * SR)
        i0 = int(inicio * SR) + jmax
        v_aqui = _rms_db(voz[i0:i0 + n4]) if voz is not None and i0 < len(voz) else voz_media
        v_aqui = max(v_aqui, voz_media - 6)         # en un silencio no se dispara: se mide contra la voz media
        gan = min((v_aqui + obj[a['peso']]) - max(ventanas), 12.0)   # tope: ningun sonido se sube mas de 12 dB
        a['gan_db'] = round(float(gan), 1)
        i = int(inicio * SR)
        n = min(len(x), len(buf) - i)
        buf[i:i + n] += x[:n] * (10 ** (gan / 20))
    return buf[:int(dur * SR)]


def main():
    doc = json.load(open(os.path.join(AQUI, DOC), encoding='utf-8'))
    ps.VOZ_LUFS = ps.lufs(os.path.join(AQUI, doc['audio']))      # el volumen de ESTA voz, medido
    bib = ps.biblioteca()
    todos = eventos(doc)
    # REGLA (CEO, 14-11): el video arranca con un golpe; sin el, los 4 primeros segundos solo tenian papelitos
    todos.append({'regla': 'apertura', 't': 0.05, 'motivo': 'arranque del video'})
    ev = resolver(todos)
    plan, usos = plan_de_sonidos(ev, bib)
    faltan = sorted(set(a['id'] for a in plan if a['id'] not in bib))
    if faltan:
        raise SystemExit('sonidos que no estan en la biblioteca: ' + ', '.join(faltan))
    voz = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(AQUI, doc['audio']), '-ac', '1', '-ar', str(SR),
                                        '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
    buf = pista(plan, bib, doc['duracion'], voz)
    ruta = os.path.join(AQUI, 'revision', f'efectos-{TAG}.wav')
    with wave.open(ruta, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        # REGLA (CEO): la pista se guarda con margen (sin recortar) y se le devuelve el volumen en la mezcla,
        # donde el limitador cuida el total. Con los sonidos a su nivel nuevo, recortaba 77.593 muestras.
        global FX_DB
        pk = float(np.abs(buf).max()) or 1.0
        FX_DB = 20 * np.log10(pk / 0.89) if pk > 0.89 else 0.0
        print(f"pista de efectos guardada con {FX_DB:.2f} dB de margen")
        w.writeframes((buf / max(pk / 0.89, 1.0) * 32767).astype(np.int16).tobytes())
    json.dump(plan, open(os.path.join(AQUI, f'plan-sonidos-{TAG}.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    from collections import Counter
    print('cambios encontrados:', len(todos), '| tras quitar los que caen a menos de 0,18 s:', len(ev), '| sonidos (con golpes de remate):', len(plan))
    print('por regla:', dict(Counter(a['regla'] for a in plan)))
    print('por peso:', dict(Counter(a['peso'] for a in plan)))
    print('distintos:', len(usos), '| más usados:', Counter(a['id'] for a in plan).most_common(5))
    if '--solo-audio' in sys.argv:
        # CIPHER: la voz, los efectos y la cama en un solo audio (mezcla.m4a); el video lo ponen las escenas en el timeline
        mezclar(plan, doc, 'audio', ruta, True, rotulos=False, solo_audio=True)
        return
    if NOMBRE:
        mezclar(plan, doc, NOMBRE, ruta, True)
        mezclar(plan, doc, NOMBRE + '-limpio', ruta, True, rotulos=False)
        return
    if '--limpio' in sys.argv:
        mezclar(plan, doc, 'D-limpio', ruta, True, rotulos=False)
        return
    for version, cama in (('C', False), ('D', True)):
        mezclar(plan, doc, version, ruta, cama)


def mezclar(plan, doc, version, efectos, con_cama, rotulos=True, solo_audio=False):
    fuente = "fontfile='C\\:/Windows/Fonts/arialbd.ttf'"
    titulo = 'C · sonidos por reglas' if not con_cama else 'D · sonidos por reglas + cama'
    if NOMBRE:
        titulo = NOMBRE + ' · transiciones de cámara + sonidos'
    dt = [f"drawtext={fuente}:text='{titulo}':x=24:y=20:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=8"]
    for k, a in enumerate(plan):
        txt = (a['regla'] + ' · ' + a['id']).replace(':', ' ').replace("'", '')
        y = 1080 - 60 - (k % 3) * 46
        dt.append(f"drawtext={fuente}:text='{txt}':x=(w-tw)/2:y={y}:fontsize=28:fontcolor=yellow:box=1:boxcolor=black@0.6:boxborderw=6:"
                  f"enable='between(t,{a['t'] - 0.05:.2f},{a['t'] + 0.9:.2f})'")
    entradas = ['-i', os.path.join(AQUI, doc['audio'] if solo_audio else VIDEO_BASE), '-i', efectos]
    filtros = ['[0:a]aformat=sample_rates=44100:channel_layouts=stereo[voz]', f'[1:a]aformat=sample_rates=44100:channel_layouts=stereo,volume={FX_DB:.2f}dB[fx]']
    pistas, n = '[voz][fx]', 2
    if con_cama:
        caps = []
        for e in doc['escenas']:
            if not caps or e.get('entrada') == 'negro':
                caps.append([e['inicio'], e['fin'], e['piel']])
            else:
                caps[-1][1] = e['fin']
        for j, (a, b, p) in enumerate(caps):
            nombre = ps.CAMA_CAP4 if j == len(caps) - 1 else ps.CAMAS.get(p, 'cama-calma')
            ruta_cama = os.path.join(SON, 'fabricados', 'camas', nombre + '.wav')
            gan = (ps.VOZ_LUFS - ps.CAMA_BAJO_VOZ) - ps.lufs(ruta_cama)
            entradas += ['-stream_loop', '-1', '-i', ruta_cama]
            d = b - a
            filtros.append(f'[{2 + j}:a]aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:{d:.3f},asetpts=PTS-STARTPTS,'
                           f'afade=t=in:d=1,afade=t=out:st={max(0, d - 1):.3f}:d=1,volume={gan:.1f}dB,adelay={int(a * 1000)}|{int(a * 1000)}[c{j}]')
        filtros.append('[voz]asplit=2[voz][llave]')
        filtros.append(''.join(f'[c{j}]' for j in range(len(caps))) + f'amix=inputs={len(caps)}:normalize=0[camas]')
        filtros.append('[camas][llave]sidechaincompress=threshold=0.06:ratio=2.5:attack=30:release=500[cama]')
        pistas += '[cama]'
        n += 1
    filtros.append(f'{pistas}amix=inputs={n}:normalize=0:duration=first,alimiter=limit=0.95[aout]')
    if solo_audio:
        salida = os.path.join(AQUI, 'mezcla.m4a')
        script = os.path.join(AQUI, 'revision', 'filtro-audio.txt')
        open(script, 'w', encoding='utf-8').write(';'.join(filtros))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex_script', script, '-map', '[aout]',
                        '-c:a', 'aac', '-b:a', '192k', '-t', str(doc['duracion']), salida], check=True)
        print('hecho', salida)
        return
    filtros.append('[0:v]' + (','.join(dt) if rotulos else 'null') + '[vout]')
    salida = os.path.join(AQUI, f'video-sonidos-{version}.mp4')
    script = os.path.join(AQUI, 'revision', f'filtro-{version}.txt')
    open(script, 'w', encoding='utf-8').write(';'.join(filtros))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex_script', script, '-map', '[vout]', '-map', '[aout]',
                    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
                    '-t', str(doc['duracion']), salida], check=True)
    print('hecho', salida)


if __name__ == '__main__':
    main()
