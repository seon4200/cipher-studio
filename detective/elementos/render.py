# -*- coding: utf-8 -*-
# Dibuja cada pieza sobre una imagen: hojas de muestras (PNG) y un video con todas (cada una 1,8 s).
import sys, subprocess, json
from base import *
import catalogo3
import tanda1  # tanda 1 de plantillas (24-11-2026)
import tanda2  # tanda 2 (24-11-2026)
import tanda3  # tanda 3 (24-11-2026)
import tanda4  # tanda 4 (24-11-2026)
import tanda5  # tanda 5 (24-11-2026)
import tanda6  # tanda 6 (24-11-2026)
import tanda7  # tanda 7 (24-11-2026)
import tanda8  # tanda 8 (24-11-2026)
import tanda9  # tanda 9 (24-11-2026)
import tanda10  # tanda 10 (24-11-2026)
import tanda11  # tanda 11 (24-11-2026)
import tanda12  # tanda 12 (24-11-2026)
from catalogo1 import PIEZAS

OUT = os.path.join(AQ, 'muestras', 'salida'); os.makedirs(OUT, exist_ok=True)
_BG = {}
def fondo(i):
    if i not in _BG: _BG[i] = Image.open(FONDOS[i % len(FONDOS)]).convert('RGBA')
    return _BG[i]


def empuje(im, z):
    w, h = W / z, H / z; x0, y0 = (W - w) / 2, (H - h) * 0.45
    return im.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + w, y0 + h))


def movimiento(nombre, i, t):
    a = fondo(i); b = fondo(i + 3)
    if nombre == 'Zoom golpe':
        z = 1.0 + 0.04 * t + (0.18 * (1 - sale(tramo(t, 0.5, 0.75))) if t > 0.5 else 0)
        return empuje(a if t < 0.5 else b, z)
    if nombre == 'El fondo se encoge a tarjeta':
        p = sale(tramo(t, 0.4, 0.65)); atras = ImageEnhance.Brightness(b.resize((270, 480)).filter(ImageFilter.GaussianBlur(5)).resize((W, H))).enhance(0.45)
        s = 1 - 0.55 * p; card = a.resize((int(W * s), int(H * s * (1 - 0.35 * p))), Image.BILINEAR, box=(0, H * 0.18 * p, W, H - H * 0.17 * p))
        if p > 0.05: card = polaroid(card, int(14 * p), None, 4 * p)
        out = atras.copy(); poner(out, card, CX, H / 2 - 340 * p); return out
    if nombre == 'Tarjeta que vuela de lado':
        out = ImageEnhance.Brightness(b).enhance(0.6).copy(); p = sale(tramo(t, 0.4, 0.55))
        poner(out, C('tvl', lambda: polaroid(foto(4, 500, 380), 14, None, 4)), -400 + (CX + 400) * p, 620); return out
    if nombre == 'Paneo con desenfoque':
        p = tramo(t, 0.5, 0.8); lienzo = nuevo(W * 2, H); lienzo.paste(a, (0, 0)); lienzo.paste(b, (W, 0))
        x = int(W * sale(p)); out = lienzo.crop((x, 0, x + W, H))
        if 0 < p < 1: out = out.filter(ImageFilter.BoxBlur(int(30 * math.sin(p * math.pi)) + 1))
        return out
    if nombre == 'Glitch / desenfoque entre tarjetas':
        out = (a if t < 0.8 else b).copy()
        if 0.65 < t < 0.95:
            r, g, bb, al = out.split(); k = int(30 * math.sin((t - 0.65) / 0.3 * math.pi))
            out = Image.merge('RGBA', (r.transform(r.size, Image.AFFINE, (1, 0, k, 0, 1, 0)), g, bb.transform(bb.size, Image.AFFINE, (1, 0, -k, 0, 1, 0)), al)).filter(ImageFilter.GaussianBlur(3))
        return out
    if nombre == 'Destello blanco en el corte':
        out = (a if t < 0.8 else b).copy()
        if 0.8 <= t < 0.88: out = Image.blend(out, nuevo(W, H, (255, 240, 220, 255)), 0.6)
        return out
    if nombre == 'Empuje lento':
        return empuje(a, 1.0 + 0.12 * t / DUR)
    if nombre == 'Cambio de hoja de papel':
        cols = [CREMA, (190, 160, 110), (30, 40, 70), (215, 175, 70)]; k = min(3, int(t / DUR * 4)); u = sale(tramo(t, k * DUR / 4, k * DUR / 4 + 0.2))
        out = nuevo(W, H, cols[max(0, k - 1)] + (255,)); hoja = nuevo(W, H, cols[k] + (255,)); out.alpha_composite(hoja, (int(W * (1 - u)), 0)); return out
    return a


def cuadro(idx, t):
    cat, nombre, fi, fn = PIEZAS[idx]
    if fn is None: return movimiento(nombre, fi, t).convert('RGBA')
    fr = empuje(fondo(fi), 1.0 + 0.05 * t / DUR).copy()
    fn(fr, t); return fr


def etiqueta(fr, idx):
    cat, nombre, _, _ = PIEZAS[idx]; d = ImageDraw.Draw(fr)
    d.rectangle((0, 0, W, 150), fill=(0, 0, 0, 200))
    d.text((40, 22), f'#{idx + 1:03d} · {cat.upper()}', font=MONO(30), fill=NARANJA)
    d.text((40, 70), nombre, font=BOLD(44 if len(nombre) < 38 else 34), fill=BLANCO)


def hojas():
    cols, filas_ = 8, 3; tw, th = 270, 480; por = cols * filas_
    n = len(PIEZAS); k = 0
    for h0 in range(0, n, por):
        hoja = Image.new('RGB', (cols * tw, filas_ * (th + 70)), (16, 16, 18)); d = ImageDraw.Draw(hoja)
        for j, idx in enumerate(range(h0, min(n, h0 + por))):
            fr = cuadro(idx, 1.15).convert('RGB').resize((tw, th))
            x, y = (j % cols) * tw, (j // cols) * (th + 70); hoja.paste(fr, (x, y))
            cat, nombre, _, _ = PIEZAS[idx]
            d.text((x + 8, y + th + 6), f'#{idx + 1:03d} {cat}', font=MONO(16), fill=NARANJA)
            nm = nombre if len(nombre) < 34 else nombre[:33] + '…'
            d.text((x + 8, y + th + 30), nm, font=SEMI(17), fill=BLANCO)
        k += 1; hoja.save(os.path.join(OUT, f'hoja-{k:02d}.jpg'), quality=85)
        print('hoja', k, flush=True)


def video(desde, hasta, ruta):
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '720x1280', '-r', str(FPS), '-i', '-',
                            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', ruta], stdin=subprocess.PIPE)
    for idx in range(desde, hasta):
        for f in range(int(DUR * FPS)):
            fr = cuadro(idx, f / FPS); etiqueta(fr, idx)
            enc.stdin.write(fr.convert('RGB').resize((720, 1280), Image.BILINEAR).tobytes())
        print('pieza', idx + 1, flush=True)
    enc.stdin.close(); enc.wait()


if __name__ == '__main__':
    modo = sys.argv[1]
    if modo == 'lista':
        json.dump([(c, n) for c, n, _, _ in PIEZAS], open(os.path.join(OUT, 'lista.json'), 'w'), ensure_ascii=False, indent=0); print(len(PIEZAS))
    elif modo == 'hojas': hojas()
    elif modo == 'video': video(int(sys.argv[2]), int(sys.argv[3]), sys.argv[4])
    elif modo == 'prueba':
        for idx in map(int, sys.argv[2:]): cuadro(idx, 1.15).convert('RGB').resize((540, 960)).save(os.path.join(OUT, f'p{idx}.jpg'))
