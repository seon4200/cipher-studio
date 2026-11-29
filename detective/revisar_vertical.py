# Hoja de revision del vertical: un fotograma de cada escena (al 75 % de su duracion, con todo ya puesto)
# con las bandas que tapa la interfaz de TikTok/Reels pintadas encima (cabecera 170, pie 420, botones 150
# desde el 39 % de alto, izquierda 65). Lo que cae en rojo, el espectador no lo ve.
# Uso: python revisar_vertical.py <carpeta del proyecto>
import os, sys, json, subprocess
from PIL import Image, ImageDraw, ImageFont

PROY = sys.argv[1]
NOMBRE = sys.argv[2] if len(sys.argv) > 2 else 'AUTO'
doc = json.load(open(os.path.join(PROY, f'escenas-{NOMBRE}.json'), encoding='utf-8'))
W, H = doc['ancho'], doc['alto']
out = []
for e in doc['escenas']:
    mp4 = os.path.join(PROY, f'escenas-{NOMBRE}', e['id'] + '.mp4')
    if not os.path.exists(mp4):
        continue
    t = (e['fin'] - e['inicio']) * 0.75
    png = os.path.join(PROY, 'revision', f"v_{e['id']}.png")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t:.2f}', '-i', mp4, '-frames:v', '1', png], check=True)
    im = Image.open(png).convert('RGBA')
    capa = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    rojo = (255, 0, 0, 70)
    if H > W:      # las bandas de la app solo existen en vertical
        d.rectangle([0, 0, W, 170], fill=rojo)
        d.rectangle([0, H - 420, W, H], fill=rojo)
        d.rectangle([W - 150, int(H * 0.39), W, H - 420], fill=rojo)
        d.rectangle([0, 170, 65, H - 420], fill=rojo)
    im = Image.alpha_composite(im, capa).convert('RGB')
    dd = ImageDraw.Draw(im)
    dd.rectangle([0, 0, 520, 90], fill=(0, 0, 0))
    dd.text((14, 10), f"{e['id']} {e['receta']}", fill=(255, 230, 0), font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 52))
    out.append(im.resize((W // 4, H // 4)))
cols = 7 if H > W else 4
filas = (len(out) + cols - 1) // cols
hoja = Image.new('RGB', (cols * (W // 4), filas * (H // 4)), (20, 20, 20))
for i, im in enumerate(out):
    hoja.paste(im, ((i % cols) * (W // 4), (i // cols) * (H // 4)))
ruta = os.path.join(PROY, 'revision', 'hoja-vertical.jpg')
hoja.save(ruta, quality=85)
print(ruta, len(out), 'escenas')
