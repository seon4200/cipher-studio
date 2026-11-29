# -*- coding: utf-8 -*-
# Hoja de vista previa SOLO de la tanda 1, para aprobarla antes de meterla al catalogo.
#   python preview_tanda1.py  ->  muestras/salida/tanda1-hoja.jpg
import sys, os
AQ = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQ)
import render                       # carga las 202 piezas (catalogo1-3)
import tanda1                       # agrega las 10 nuevas a la misma lista
from render import PIEZAS, cuadro, OUT
from base import MONO, SEMI
from PIL import Image, ImageDraw

ids = [i for i, (c, n, _, _) in enumerate(PIEZAS) if n in tanda1.FICHAS]
cols, tw, th = 5, 300, 530
filas_ = (len(ids) + cols - 1) // cols
hoja = Image.new('RGB', (cols * tw, filas_ * (th + 70)), (16, 16, 18))
dib = ImageDraw.Draw(hoja)
for j, idx in enumerate(ids):
    fr = cuadro(idx, 1.15).convert('RGB').resize((tw, th))
    x, y = (j % cols) * tw, (j // cols) * (th + 70)
    hoja.paste(fr, (x, y))
    cat, nombre, _, _ = PIEZAS[idx]
    dib.text((x + 8, y + th + 6), f"{tanda1.FICHAS[nombre]['origen']} · {cat}", font=MONO(16), fill=(240, 120, 40))
    dib.text((x + 8, y + th + 30), nombre, font=SEMI(17), fill=(255, 255, 255))
ruta = os.path.join(OUT, 'tanda1-hoja.jpg')
hoja.save(ruta, quality=88)
print(ruta, len(ids), 'piezas')
