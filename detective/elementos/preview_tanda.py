# -*- coding: utf-8 -*-
# Hoja de vista previa de UNA tanda, para aprobarla antes de meterla al catalogo.
#   python preview_tanda.py tanda2   ->  muestras/salida/tanda2-hoja.jpg
import sys, os, importlib
AQ = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQ)
import render                       # carga las 202 piezas (catalogo1-3)
nombre_tanda = sys.argv[1] if len(sys.argv) > 1 else 'tanda2'
tanda = importlib.import_module(nombre_tanda)
from render import PIEZAS, cuadro, OUT
from base import MONO, SEMI
from PIL import Image, ImageDraw

lista = next(getattr(tanda, k) for k in ('TANDA1', 'TANDA2', 'TANDA3', 'TANDA4', 'TANDA5', 'TANDA6', 'TANDA7', 'TANDA8', 'TANDA9', 'TANDA10', 'TANDA11', 'TANDA12') if hasattr(tanda, k))
nombres = {n for _, n, _ in lista}
ids = [i for i, (c, n, _, _) in enumerate(PIEZAS) if n in nombres]
origen = getattr(tanda, 'ORIGEN_POR_PIEZA', {})
cols, tw, th = 5, 300, 530
filas_ = (len(ids) + cols - 1) // cols
hoja = Image.new('RGB', (cols * tw, filas_ * (th + 70)), (16, 16, 18))
dib = ImageDraw.Draw(hoja)
for j, idx in enumerate(ids):
    fr = cuadro(idx, 1.15).convert('RGB').resize((tw, th))
    x, y = (j % cols) * tw, (j // cols) * (th + 70)
    hoja.paste(fr, (x, y))
    cat, nom, _, _ = PIEZAS[idx]
    etiqueta_origen = origen.get(nom) or getattr(tanda, 'FICHAS', {}).get(nom.split(' (')[0], {}).get('origen', '')
    dib.text((x + 8, y + th + 6), f"{etiqueta_origen} · {cat}", font=MONO(16), fill=(240, 120, 40))
    dib.text((x + 8, y + th + 30), nom, font=SEMI(17), fill=(255, 255, 255))
ruta = os.path.join(OUT, nombre_tanda + '-hoja.jpg')
hoja.save(ruta, quality=88)
print(ruta, len(ids), 'piezas')
