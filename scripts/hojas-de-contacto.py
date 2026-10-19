"""Hojas de contacto del timeline de un proyecto de Cipher: un fotograma por clip, etiquetado, en orden.

Sirve para MIRAR el resultado de una pasada de Visuales sin abrir la app: cada casilla dice
`<n> E<escena> <VIS|ORIG|STOCK> <plantilla>`, asi se ve de un vistazo que escenas llevaron imagen y cuales
quedaron en diagrama.

Uso:
    python scripts/hojas-de-contacto.py <carpeta-del-proyecto> <carpeta-de-salida>

    <carpeta-del-proyecto>  la que contiene project-state.json, p. ej.
                            %APPDATA%/cipher-studio/projects/zahara-1792384712535
    <carpeta-de-salida>     se vacia y se llena con t000.jpg... y hoja1.jpg, hoja2.jpg... (6x3 casillas cada una)

ffmpeg: variable de entorno CIPHER_FFMPEG, o el `ffmpeg` del PATH.
"""
import json, os, shutil, subprocess, sys

if len(sys.argv) != 3:
    sys.exit(__doc__)
PROYECTO, SALIDA = sys.argv[1], sys.argv[2]
FF = os.environ.get('CIPHER_FFMPEG') or shutil.which('ffmpeg')
if not FF:
    sys.exit('No encuentro ffmpeg: pon su ruta en CIPHER_FFMPEG o en el PATH.')
FUENTE = "C\\:/Windows/Fonts/arialbd.ttf"           # solo para las etiquetas; en otro sistema, cambia la ruta

os.makedirs(SALIDA, exist_ok=True)
for f in os.listdir(SALIDA):
    os.remove(os.path.join(SALIDA, f))

estado = json.load(open(os.path.join(PROYECTO, 'project-state.json'), encoding='utf-8'))
visuales = {str(v['sceneId']): v for v in estado.get('visualsSelections', [])}
clips = sorted([c for c in estado['timelineVideoClips'] if c.get('category') not in (None, 'audio')],
               key=lambda c: c['startSeconds'])
ABREVIATURA = {'original': 'ORIG', 'visuals': 'VIS', 'stock': 'STOCK'}

hechas = 0
for i, c in enumerate(clips):
    dur = float(c['durationSeconds'])
    extra = ''
    if c['category'] == 'visuals':
        extra = ' ' + str(visuales.get(str(c['sceneId']), {}).get('resourceId', ''))
    etiqueta = f"{i} E{c['sceneId']} {ABREVIATURA.get(c['category'], c['category'])}{extra}"
    destino = os.path.join(SALIDA, f"t{i:03d}.jpg")
    filtro = ("scale=216:384:force_original_aspect_ratio=decrease,pad=216:384:(ow-iw)/2:(oh-ih)/2:black,"
              f"drawtext=fontfile='{FUENTE}':text='{etiqueta}':x=4:y=4:fontsize=21:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=3")
    r = subprocess.run([FF, '-v', 'error', '-y', '-ss', f"{max(0.05, dur * 0.45):.2f}", '-i', c['path'],
                        '-frames:v', '1', '-vf', filtro, destino], capture_output=True, text=True)
    if r.returncode != 0:
        print('FALLO', i, r.stderr[-200:])
        continue
    hechas += 1
print(hechas, 'casillas')

for hoja, ini in enumerate(range(0, len(clips), 18)):
    fin = min(ini + 18, len(clips))
    r = subprocess.run([FF, '-v', 'error', '-y', '-start_number', str(ini), '-framerate', '1',
                        '-i', os.path.join(SALIDA, 't%03d.jpg'), '-frames:v', '1',
                        '-vf', f"select='lt(n\\,{fin - ini})',tile=6x3:padding=4:margin=4:color=0x222222",
                        os.path.join(SALIDA, f"hoja{hoja + 1}.jpg")], capture_output=True, text=True)
    print('hoja', hoja + 1, 'clips', ini, '-', fin - 1, 'OK' if r.returncode == 0 else r.stderr[-200:])
