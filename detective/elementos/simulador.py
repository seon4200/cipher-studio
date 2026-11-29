# -*- coding: utf-8 -*-
"""SIMULADOR DE CIPHER (27-11-2026, John): hace aquí, en el mismo orden, lo que hará CIPHER.

  python3 simulador.py --audio=voz.mp3 --transcripcion=audio.json --director=guion.json --salida=carpeta

  1. Transcripción (Whisper, con tiempo por palabra)               → ya viene en audio.json
  2. Claude director: guion de escenas (fondo de cada frase, Detective encima, gancho, promesa,
     rupturas, capítulos, bucle)                                     → guion.json
  3. Material: stock, fotos reales (Serper/Brave), IA realista (Gemini/Flow) → rutas en guion.json
  4. Armado: fondos con movimiento, clips de código Detective 2, Detective encima según el %,
     gancho y promesa en pantalla, subtítulos de marca, golpes de sonido, bucle al final
  5. Revisor de retención (la guía de guiones virales) → revision.json con puntaje y arreglos
"""
import os, sys, json, math, subprocess, re
import numpy as np
from PIL import Image, ImageOps

AQ = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQ)
import marca as M
import capa as K
import espacios as ES

W, H, FPS = 1080, 1920, 30
ARG = dict(a.lstrip('-').split('=', 1) for a in sys.argv[1:] if '=' in a)


def norm(s): return K.norm(s).strip('.,;:¿?¡!«»"')


class Tiempo:
    """Busca el segundo en que se dice una palabra (después de 'desde')."""
    def __init__(self, F):
        self.P = [w for f in F for w in f['palabras']]
    def __call__(self, palabra, desde=0.0):
        p = norm(palabra)
        for w in self.P:
            if w['a'] >= desde - 0.01 and norm(w['w']).startswith(p): return w['a']
        raise KeyError(f'no encuentro la palabra «{palabra}» después de {desde}')


# ══ FONDOS ═══════════════════════════════════════════════════════════════════════════════════════
class FondoStock:
    def __init__(self, ruta, dur, desde=0.5):
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-stream_loop', '-1', '-ss', str(desde), '-i', ruta, '-t', f'{dur + 0.3:.2f}', '-vf',
                              f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                             capture_output=True).stdout
        self.n = len(raw) // (W * H * 3); self.raw = raw
    def cuadro(self, k, dur):
        i = min(int(k * FPS), self.n - 1)
        return Image.frombuffer('RGB', (W, H), self.raw[i * W * H * 3:(i + 1) * W * H * 3]).convert('RGBA')


class FondoImagen:
    """Foto o imagen de IA con movimiento lento (zoom y paneo), nunca quieta."""
    def __init__(self, ruta, giro=0):
        im = Image.open(ruta).convert('RGB'); self.big = ImageOps.fit(im, (int(W * 1.12), int(H * 1.12)), Image.LANCZOS, centering=(0.5, 0.4))
        self.giro = giro
    def cuadro(self, k, dur):
        p = min(1, k / max(0.5, dur)); z = 1.0 + 0.09 * p
        cw, ch = self.big.width / 1.12 / z * 1.0, self.big.height / 1.12 / z
        x0 = (self.big.width - cw) / 2 + (1 if self.giro % 2 else -1) * 30 * p; y0 = (self.big.height - ch) / 2 - 20 * p
        return self.big.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + cw, y0 + ch)).convert('RGBA')


class FondoCodigo:
    def __init__(self, spec): self.s = dict(spec); self.tipo = self.s.pop('tipo')
    def cuadro(self, k, dur):
        return getattr(M, 'escena_' + self.tipo)(k, **self.s)


def fondo_de(e, dur):
    f = e['fondo']
    if f == 'stock': return FondoStock(e['clave'], dur, e.get('inicio', 0.5))
    if f in ('foto', 'ia', 'caricatura'): return FondoImagen(e['clave'], e.get('_i', 0))
    if f == 'codigo': return FondoCodigo(e['codigo'])
    raise ValueError(f)


# ══ SONIDO: golpes en rupturas y en los cortes a código ═════════════════════════════════════════
def golpes(tiempos, dur, sr=48000):
    out = np.zeros(int(dur * sr) + sr, np.float32)
    for t, tipo in tiempos:
        n = int(0.35 * sr); x = np.arange(n) / sr
        if tipo == 'golpe': s = (np.sin(2 * np.pi * 70 * x) * np.exp(-x * 14) * 0.9 + np.random.RandomState(1).randn(n) * np.exp(-x * 40) * 0.25)
        else: s = np.random.RandomState(2).randn(n) * np.exp(-((x - 0.12) ** 2) / 0.004) * 0.18     # roce suave
        i = int(t * sr); out[i:i + n] += s[:len(out) - i]
    return np.clip(out, -1, 1)


# ══ REVISOR (guía de guiones virales) ═══════════════════════════════════════════════════════════
def revisar(G, escenas, F, dur, cambios):
    R = []; palabras = sum(len(f['palabras']) for f in F)
    def chk(nombre, ok, detalle, arreglo=''):
        R.append(dict(regla=nombre, ok=bool(ok), detalle=detalle, **({'arreglo': arreglo} if not ok else {})))
    g = G.get('gancho', {})
    chk('Texto de gancho antes de 0,5 s', g and g.get('desde', 0) <= 0.5, f"«{g.get('texto', '')}»", 'agregar 3-6 palabras de gancho al inicio')
    chk('Gancho de 3 a 6 palabras', g and 3 <= len(g.get('texto', '').split()) <= 6, f"{len(g.get('texto', '').split())} palabras", 'acortar o alargar el gancho')
    chk('Primer cuadro con movimiento', escenas and escenas[0]['fondo'] in ('stock', 'foto', 'ia', 'caricatura', 'codigo'), escenas[0]['fondo'] if escenas else '-')
    chk('Promesa escrita antes de 8 s', G.get('promesa') and G['promesa'].get('desde', 99) <= 8, G.get('promesa', {}).get('texto', '-'), 'escribir la promesa en pantalla')
    mayor = max(b - a for a, b in zip([0] + cambios, cambios + [dur])) if cambios else dur
    chk('Ningún plano pasa de 4 s sin cambio', mayor <= 4.2, f'el más largo dura {mayor:.1f} s', 'partir ese plano o poner un elemento encima')
    ppm = palabras / dur * 60
    ideal = (130, 180) if dur <= 75 else (150, 190)
    rango = (130 * dur / 60, 180 * dur / 60)
    chk('Largo del guion (130-180 palabras por minuto, short hasta 90 s)', dur <= 90 and rango[0] <= palabras <= rango[1] * 1.1,
        f'{palabras} palabras en {dur:.0f} s ({ppm:.0f} por minuto)', 'recortar el guion: 130-180 palabras para 60 s')
    chk('Cierre en bucle (vuelve la imagen del inicio)', G.get('bucle'), 'sí' if G.get('bucle') else 'no', 'repetir la primera imagen al final')
    texto = ' '.join(f['texto'] for f in F); n = K.norm(texto)
    voseo = re.findall(r'\b(vos|podes|pensa|haces|sabes|tenes|queres|decidi|empeza)\b', n)
    voseo = [v for v in voseo if v not in ('haces', 'sabes')]
    chk('Español latino neutro (sin voseo)', not voseo, ', '.join(sorted(set(voseo))) or 'bien', 'regrabar el audio en neutro')
    chk('Sin «sígueme» seco al final', 'sigueme' not in n[-200:], '-', 'cambiar por CTA suave o pregunta')
    chk('Habla de tú', len(re.findall(r'\bustedes\b', n)) == 0, '-', 'cambiar «ustedes» por «tú»')
    pts = round(100 * sum(r['ok'] for r in R) / len(R))
    return dict(puntaje=pts, reglas=R)


# ══ ARMADO ═══════════════════════════════════════════════════════════════════════════════════════
def main():
    F = K.frases(ARG['transcripcion']); T = Tiempo(F)
    G = json.load(open(ARG['director'], encoding='utf-8')); sal = ARG.get('salida', 'sim'); os.makedirs(sal, exist_ok=True)
    dur = float(ARG['dur']) if 'dur' in ARG else F[-1]['b'] + 0.6
    # escenas de fondo (con rupturas de una palabra como escenas cortas)
    E = []
    for i, e in enumerate(G['escenas']):
        e = dict(e, _i=i); e['a'] = e['a_fijo'] if 'a_fijo' in e else T(e['palabra'], e.get('desde', 0)); E.append(e)
    for r in G.get('rupturas', []):
        a = T(r['palabra'], r.get('desde', 0))
        E.append(dict(fondo='codigo', codigo=dict(tipo='palabra', palabra=r['texto'], tono=r.get('tono', 'rojo')), a=a, ruptura=True,
                      _dur=r.get('dur', 0.9), por=f"ruptura de patrón: «{r['texto']}»"))
    E.sort(key=lambda e: e['a'])
    # duración de cada escena; una ruptura corta y luego vuelve la escena que estaba
    lin = []
    for k, e in enumerate(E):
        b = E[k + 1]['a'] if k + 1 < len(E) else dur
        if e.get('ruptura'):
            fin = min(b, e['a'] + e['_dur']); lin.append(dict(e, b=fin))
            prev = next((x for x in reversed(lin[:-1]) if not x.get('ruptura')), None)
            if prev and fin < b - 0.3: lin.append(dict(prev, a=fin, b=b, _vuelta=True, _desde=prev.get('_desde', 0) + (fin - prev['a'])))
        else: lin.append(dict(e, b=b))
    if G.get('bucle'):                                                   # el final repite el primer cuadro
        corte = dur - 1.6; lin = [x for x in lin if x['a'] < corte]; lin[-1]['b'] = corte
        lin.append(dict(lin[0], a=corte, b=dur, _bucle=True))
    lin = [x for x in lin if x.get('ruptura') or 'a_fijo' in x or x['b'] - x['a'] >= 0.3]           # sin pedazos de escena sueltos
    for k in range(len(lin) - 1): lin[k]['b'] = lin[k + 1]['a']
    # Detective encima (capa) con su porcentaje
    det = []
    if G.get('detective'):
        # la ubicación se mide sobre el fondo real de cada momento, así que se arma aquí:
        D = G['detective']; n = max(1, round(len(D) * float(G.get('porcentaje_detective', 60)) / 100))
        orden = sorted(range(len(D)), key=lambda i: -K.PESO.get(D[i]['tipo'], 1))[:n]
        for i in sorted(orden):
            e = D[i]; a = T(e['palabra'], e.get('desde', 0)); p = K.INV[e['pieza']]
            cont = dict(textos=list(e['textos'])[:len(p['textos'])] + [None] * max(0, len(p['textos']) - len(e['textos'])),
                        fotos=(e.get('fotos') or []) + [None] * len(p['fotos']), iconos=(e.get('iconos') or []) + [None] * len(p['iconos']))
            cont['fotos'] = cont['fotos'][:len(p['fotos'])]; cont['iconos'] = cont['iconos'][:len(p['iconos'])]
            if det and a < det[-1]['b'] + 0.1: det[-1]['b'] = max(det[-1]['a'] + 1.4, a - 0.1); a = max(a, det[-1]['b'] + 0.1)
            det.append(dict(a=a, b=min(a + e.get('dur', 2.6), dur - 1.7), pieza=e['pieza'], cont=cont, palabra=e['palabra']))
    capit = [dict(a=T(c['palabra'], c.get('desde', 0)), texto=c['texto']) for c in G.get('capitulos', [])]
    cambios = sorted({round(t, 2) for t in [x['a'] for x in lin] + [d['a'] for d in det] + [c['a'] for c in capit] if t > 0})
    claves = tuple(K.norm(c) for c in G.get('claves_subtitulos', []))
    # sonido
    sfx = [(x['a'], 'golpe') for x in lin if x.get('ruptura')] + [(x['a'], 'roce') for x in lin if x['fondo'] == 'codigo' and not x.get('ruptura')]
    np.save(os.path.join(sal, '_sfx.npy'), golpes(sfx, dur))
    # render
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', os.path.join(sal, '_mudo.mp4')], stdin=subprocess.PIPE)
    cache = {}; ubic = {}
    for x in lin:
        dx = x['b'] - x['a']; key = id(x)
        fobj = fondo_de(x, dx + x.get('_desde', 0))
        for i in range(int(round(x['a'] * FPS)), int(round(x['b'] * FPS))):
            tau = i / FPS; k = tau - x['a'] + x.get('_desde', 0)
            fr = fobj.cuadro(k, dx + x.get('_desde', 0))
            if x['fondo'] in ('ia', 'caricatura'): M.etiqueta_recreacion(fr)
            for d in det:
                if d['a'] <= tau <= d['b'] + 0.05:
                    if id(d) not in ubic:
                        caja = K.caja_de(d['pieza'], d['cont'])
                        ubic[id(d)] = K.ubicar(caja, K.zonas_ocupadas(np.array(fr.convert('RGB')))) if caja else 0
                        ubic[id(d)] = ubic[id(d)] if caja and caja[1] + ubic[id(d)] > 470 else ubic[id(d)] + max(0, 470 - (caja[1] + ubic[id(d)])) if caja else 0
                    capa = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ES.pintar(d['pieza'], capa, K.t_pieza(tau, d['a'], d['b']), d['cont'])
                    dy = ubic[id(d)]
                    if dy: m = Image.new('RGBA', (W, H), (0, 0, 0, 0)); m.alpha_composite(capa.crop((0, max(0, -dy), W, H - max(0, dy))), (0, max(0, dy))); capa = m
                    fr.alpha_composite(capa)
            for c in capit: M.capitulo(fr, c['texto'], tau, c['a'])
            if G.get('gancho'): M.texto_gancho(fr, G['gancho']['texto'], tau, G['gancho'].get('desde', 0), G['gancho'].get('hasta', 3.0))
            if G.get('promesa'): M.promesa(fr, G['promesa']['texto'], tau, G['promesa']['desde'], G['promesa']['hasta'])
            if G.get('cierre') and tau >= dur - 1.6: M.texto_gancho(fr, G['cierre'], tau, dur - 1.6, dur, y=900)
            fa = next((f for f in F if f['a'] - 0.05 <= tau <= f['b'] + 0.25), None)
            if fa: M.subtitulos(fr, fa['palabras'], tau, claves=claves)
            enc.stdin.write(fr.convert('RGB').tobytes())
        print(f"  {x['a']:6.2f}-{x['b']:6.2f} {x['fondo']:10s} {x.get('por', '')[:70]}", flush=True)
    enc.stdin.close(); enc.wait()
    sfx = np.load(os.path.join(sal, '_sfx.npy')); sfx.astype('<f4').tofile(os.path.join(sal, '_sfx.f32'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(sal, '_mudo.mp4'), '-i', ARG['audio'], '-f', 'f32le', '-ar', '48000', '-ac', '1',
                    '-i', os.path.join(sal, '_sfx.f32'), '-filter_complex', '[1:a]aresample=48000[v];[v][2:a]amix=inputs=2:normalize=0,alimiter=limit=0.95[a]',
                    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', os.path.join(sal, 'video.mp4')], check=True)
    rev = revisar(G, lin, F, dur, cambios)
    acta = dict(escenas=[dict(a=round(x['a'], 2), b=round(x['b'], 2), fondo=x['fondo'], por=x.get('por', ''), clave=x.get('clave', x.get('codigo', {}).get('tipo')))
                         for x in lin], detective=[dict(a=round(d['a'], 2), b=round(d['b'], 2), pieza=d['pieza'], textos=d['cont']['textos'], dy=ubic.get(id(d), 0)) for d in det])
    from collections import Counter
    reparto = Counter(); [reparto.__setitem__(x['fondo'], reparto[x['fondo']] + x['b'] - x['a']) for x in lin]
    acta['reparto_%'] = {k: round(100 * v / dur) for k, v in reparto.items()}
    json.dump(acta, open(os.path.join(sal, 'acta.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(rev, open(os.path.join(sal, 'revision.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('reparto de fondos (% del tiempo):', acta['reparto_%'])
    print('REVISOR: puntaje', rev['puntaje'])
    for r in rev['reglas']: print('  ', '✔' if r['ok'] else '✘', r['regla'], '·', r['detalle'], ('→ ' + r['arreglo']) if not r['ok'] else '')


if __name__ == '__main__':
    main()
