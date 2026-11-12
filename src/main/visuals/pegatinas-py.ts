/**
 * EL AYUDANTE DE PYTHON DE LAS PEGATINAS (fase 5 de docs/ESTILO-VIDEOS-CORTOS.md, 11-11-2026).
 *
 * Todo lo que toca píxeles va en Python porque `rembg` (quitar el fondo) es de Python y ya está instalado
 * en el PC de John, y Pillow hace lo demás. Es el mismo código que se probó a mano con el vídeo de los
 * inmigrantes el 11-11-2026 (scratchpad `pegatinas-prueba`): `recortar.py`, `preparar.py`, `componer.py` y
 * `animar.py`, juntos en un fichero con subórdenes. Se escribe en una carpeta temporal al usarse, como
 * `ocultar-consolas.ts`, y se le pasa todo en un JSON: nada de rutas con espacios en la línea de órdenes.
 *
 * Subórdenes (argv[1]) con un JSON de entrada (argv[2]) y uno de salida (argv[3]):
 *   recortar  → hasta N recortes válidos por clip (la regla medida: opaco ≥ 5 %, semitransparente ≤ 30 %
 *               de lo opaco, caja ≤ 90 %), primero `u2net` y luego `isnet-general-use`.
 *   preparar  → lo que mira el verificador: el fotograma con las 6 zonas numeradas (512 px) y cada
 *               candidata sobre gris con su letra.
 *   componer  → el fotograma con UNA pegatina puesta, para preguntar si tapa algo.
 *   animar    → los fotogramas PNG de cada pegatina: entra con rebote (0,35 s), flota ±6 px y sale con
 *               un fundido (0,3 s). Es lo que pega el export.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export const CODIGO_PEGATINAS_PY = String.raw`# Generado por CIPHER (src/main/visuals/pegatinas-py.ts). No editar a mano.
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

def fuente(n):
    for f in ('C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/arial.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()

def calidad(im):
    a = np.asarray(im.getchannel('A'), dtype=np.float32)
    total = a.size
    opaco = (a > 200).sum() / total
    medio = ((a > 30) & (a <= 200)).sum() / total
    ys, xs = np.where(a > 200)
    caja = ((xs.max() - xs.min()) * (ys.max() - ys.min()) / total) if len(xs) else 0
    ok = opaco >= 0.05 and (medio / opaco if opaco else 9) <= 0.30 and caja <= 0.90
    return bool(ok)

def al_contenido(im):
    bb = im.getchannel('A').point(lambda v: 255 if v > 30 else 0).getbbox()
    return im.crop(bb) if bb else im

def recortar(e):
    from rembg import new_session, remove
    sesiones = {}
    def sesion(m):
        if m not in sesiones: sesiones[m] = new_session(m)
        return sesiones[m]
    salida = []
    for clip in e['clips']:
        buenas = []
        for f in clip['files']:
            if len(buenas) >= e.get('max', 3): break
            try:
                im = Image.open(f); im.load()
            except Exception:
                continue
            if min(im.size) < 200: continue
            pruebas = []
            if im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info):
                pruebas.append(('ya-transparente', im.convert('RGBA')))
            base = im.convert('RGB'); base.thumbnail((1024, 1024))
            pruebas += [('u2net', None), ('isnet-general-use', None)]
            for nombre, img in pruebas:
                if img is None:
                    try: img = remove(base, session=sesion(nombre))
                    except Exception: continue
                if calidad(img):
                    destino = os.path.join(clip['dir'], 'pegatina-%d.png' % len(buenas))
                    al_contenido(img).save(destino)
                    buenas.append({'file': destino, 'origen': f, 'modo': nombre})
                    break
        salida.append({'i': clip['i'], 'buenas': buenas})
    return salida

def cuadro_de(e):
    # El cuadro del formato (1080x1920, 1920x1080 o 1080x1080). Sin él, vertical, como antes.
    c = e.get('cuadro') or {'w': 1080, 'h': 1920}
    return int(c['w']), int(c['h'])

def pequeno(fr):
    # Lo que se le enseña al verificador: 512 px por el lado corto, sin pasar de 910 por el largo.
    W, H = fr.size
    k = min(512 / min(W, H), 910 / max(W, H))
    return fr.resize((max(1, int(W * k)), max(1, int(H * k))))

def preparar(e):
    f_grande, f_letra = fuente(90), fuente(40)
    CW, CH = cuadro_de(e)
    for clip in e['clips']:
        fr = Image.open(clip['fotograma']).convert('RGB').resize((CW, CH))
        d = ImageDraw.Draw(fr)
        for z in e['zonas']:
            x, y, w, h = z['x'], z['y'], z['w'], z['h']
            d.rectangle([x, y, x + w, y + h], outline=(255, 230, 0), width=6)
            d.text((x + w / 2, y + h / 2), str(z['id']), font=f_grande, fill=(255, 230, 0), anchor='mm', stroke_width=5, stroke_fill=(0, 0, 0))
        pequeno(fr).save(os.path.join(clip['dir'], 'verif-fotograma.jpg'), quality=85)
        for k, f in enumerate(clip['buenas']):
            p = Image.open(f).convert('RGBA'); p.thumbnail((290, 290))
            lienzo = Image.new('RGB', (320, 360), (128, 128, 128))
            lienzo.paste(p, ((320 - p.width) // 2, 50 + (300 - p.height) // 2), p)
            ImageDraw.Draw(lienzo).text((12, 4), 'ABC'[k], font=f_letra, fill=(255, 255, 255))
            lienzo.save(os.path.join(clip['dir'], 'verif-%s.jpg' % 'ABC'[k]), quality=85)
    return {'ok': True}

def medidas(e):
    return [list(Image.open(f).size) for f in e['files']]

def sombra_de(p):
    s = p.getchannel('A').point(lambda a: int(a * 0.55)).filter(ImageFilter.GaussianBlur(10))
    return s

def componer(e):
    fr = Image.open(e['fotograma']).convert('RGB').resize(cuadro_de(e))
    c = e['caja']
    p = Image.open(e['pegatina']).convert('RGBA').resize((c['w'], c['h']), Image.LANCZOS)
    fr.paste((0, 0, 0), (c['x'] + 8, c['y'] + 12), sombra_de(p))
    fr.paste(p, (c['x'], c['y']), p)
    pequeno(fr).save(e['salida'], quality=85)
    s = p.convert('RGBA'); s.thumbnail((300, 300))
    g = Image.new('RGB', s.size, (128, 128, 128)); g.paste(s, (0, 0), s); g.save(e['sola'], quality=85)
    return {'ok': True}

def ease_out_back(u, k=1.8):
    u = max(0.0, min(1.0, u)) - 1
    return 1 + (k + 1) * u ** 3 + k * u ** 2

def animar(e):
    fps = e.get('fps', 30)
    salida = []
    for p in e['pegatinas']:
        c = p['caja']; n = max(1, int(round(p['duracion'] * fps)))
        peg = Image.open(p['archivo']).convert('RGBA').resize((c['w'], c['h']), Image.LANCZOS)
        sombra = Image.new('RGBA', peg.size, (0, 0, 0, 0)); sombra.putalpha(peg.getchannel('A').point(lambda a: int(a * 0.5)))
        sombra = sombra.filter(ImageFilter.GaussianBlur(10))
        LW, LH = int(c['w'] * 1.25) + 30, int(c['h'] * 1.25) + 40
        os.makedirs(p['dir'], exist_ok=True)
        dur = n / fps
        for k in range(n):
            t = k / fps
            s = 0.55 + 0.45 * ease_out_back(t / 0.35)
            alfa = min(1.0, t / 0.15) * max(0.0, min(1.0, (dur - t) / 0.3))
            dy = 6 * math.sin(2 * math.pi * t / 2.2)
            w, h = max(1, int(c['w'] * s)), max(1, int(c['h'] * s))
            lienzo = Image.new('RGBA', (LW, LH), (0, 0, 0, 0))
            x, y = (LW - w) // 2, int((LH - h) / 2 + dy)
            lienzo.alpha_composite(sombra.resize((w, h)), (x + 8, y + 12))
            lienzo.alpha_composite(peg.resize((w, h), Image.LANCZOS), (x, y))
            if alfa < 1: lienzo.putalpha(lienzo.getchannel('A').point(lambda a: int(a * alfa)))
            lienzo.save(os.path.join(p['dir'], '%04d.png' % k))
        salida.append({'id': p['id'], 'dir': p['dir'], 'x': c['x'] - (LW - c['w']) // 2, 'y': c['y'] - (LH - c['h']) // 2, 'frames': n})
    return salida

def hoja_regla(e):
    # Hasta 9 fotogramas del mismo vídeo en una cuadrícula de 3 x 3, cada uno con una REGLA del 0 al 100 a la
    # izquierda: para preguntar entre qué marcas vive el texto quemado (como la regla de encuadre-planos.ts).
    # Cada celda con la forma del vídeo: 270x480 en vertical, 480x270 en horizontal, 400x400 en cuadrado.
    CW, CH = cuadro_de(e)
    k = 480 / max(CW, CH) if CW != CH else 400 / CW
    W, H, R = int(CW * k), int(CH * k), 46
    fs_ = e['fotogramas'][:9]
    cols = 3; filas = (len(fs_) + cols - 1) // cols
    hoja = Image.new('RGB', (cols * (W + R + 8), filas * (H + 8)), (255, 255, 255))
    f = fuente(16)
    for k, ruta in enumerate(fs_):
        fr = Image.open(ruta).convert('RGB').resize((W, H))
        x0, y0 = (k % cols) * (W + R + 8), (k // cols) * (H + 8)
        hoja.paste(fr, (x0 + R, y0))
        d = ImageDraw.Draw(hoja)
        for v in range(0, 101, 5):
            y = y0 + int(v / 100 * (H - 1))
            largo = 14 if v % 10 == 0 else 7
            d.line([(x0 + R - largo, y), (x0 + R - 1, y)], fill=(220, 0, 0), width=2)
            if v % 10 == 0: d.text((x0 + 2, max(y0, min(y0 + H - 16, y - 8))), str(v), font=f, fill=(220, 0, 0))
    hoja.save(e['salida'], quality=88)
    return {'ok': True}

ORDENES = {'recortar': recortar, 'preparar': preparar, 'medidas': medidas, 'componer': componer, 'animar': animar, 'hoja_regla': hoja_regla}
if __name__ == '__main__':
    entrada = json.load(open(sys.argv[2], encoding='utf-8'))
    resultado = ORDENES[sys.argv[1]](entrada)
    json.dump(resultado, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False)
`;

/** Escribe el ayudante (solo si cambió) y devuelve su ruta. */
export function rutaAyudantePegatinas(dir: string = path.join(os.tmpdir(), 'cipher-pegatinas')): string {
  fs.mkdirSync(dir, { recursive: true });
  const ruta = path.join(dir, 'pegatinas.py');
  let actual = '';
  try { actual = fs.readFileSync(ruta, 'utf8'); } catch { /* no existe */ }
  if (actual !== CODIGO_PEGATINAS_PY) fs.writeFileSync(ruta, CODIGO_PEGATINAS_PY, 'utf8');
  return ruta;
}
