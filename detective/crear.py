# ESTILO DETECTIVE: UN VIDEO ENTERO DESDE LA VOZ Y EL GUION (fase 1 de docs/ESTILO-DETECTIVE.md).
#
# CIPHER deja en la carpeta de trabajo:
#   audio.mp3            la voz de ElevenLabs
#   transcripcion.json   sus palabras con tiempo (la que CIPHER ya hizo con Whisper: no se repite)
#   guion.txt            el guion elegido (la voz lo lleva palabra por palabra)
# y este script hace, en fila: contexto -> director -> busqueda -> dibujo -> sonidos.
# Al terminar escribe resultado.json: las escenas (un .mp4 por escena, para el timeline) y mezcla.m4a
# (voz + efectos + cama). Cada paso escribe una linea «PASO n/6: ...» que CIPHER enseña como progreso.
#
# Uso: python -u crear.py --proyecto=<carpeta> --env=<.env de CIPHER>
import os, sys, json, re, subprocess, urllib.request

CODIGO = os.path.dirname(os.path.abspath(__file__))
PROY = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--proyecto=')), '')
ENV = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--env=')), '')
# --formato=vertical (1080x1920) o horizontal (el de siempre); llega a director, busqueda y motor
FORMATO = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--formato=')), 'horizontal')
F = f'--formato={FORMATO}'
PY = sys.executable
FPS = 30


def paso(n, texto):
    print(f'PASO {n}/6: {texto}', flush=True)


def claves():
    K = {}
    for l in open(ENV, encoding='utf-8', errors='ignore'):
        if '=' in l and not l.startswith('#'):
            a, b = l.strip().split('=', 1)
            K[a] = b.strip().strip('"')
    return K


def correr(script, *args):
    """Lanza un paso y reenvia su salida linea a linea (CIPHER la ve como detalle). Si falla, se para todo."""
    p = subprocess.Popen([PY, '-u', os.path.join(CODIGO, script), *args], cwd=CODIGO, stdout=subprocess.PIPE,
                         stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace',
                         env={**os.environ, 'PYTHONIOENCODING': 'utf-8'})
    cola = []
    for linea in p.stdout:
        linea = linea.rstrip()
        if linea:
            print('  ' + linea, flush=True)
            cola = (cola + [linea])[-12:]
    if p.wait() != 0:
        raise SystemExit(f'ERROR en {script}: ' + ' | '.join(cola[-4:]))


# ------------------------------------------------------------------ 1. contexto
PREGUNTA_CONTEXTO = """Te doy el guion de un video. Dime de quien trata, para buscar sus fotos.

GUION:
{guion}

Responde SOLO con JSON:
{{"protagonista": "", "empresa": "", "imagenes_empresa": [], "caso": []}}

- "protagonista": la persona real con nombre propio de la que trata el video (nombre completo, como sale en la prensa). Si el video no trata de una persona concreta, "".
- "empresa": su empresa u organizacion, si el guion la nombra. Si no, "".
- "imagenes_empresa": 3 a 5 busquedas en ingles de fotos de esa empresa (sede, producto, logo, el protagonista en un evento). Vacio si no hay empresa.
- "caso": SOLO si el guion habla de un hecho publico concreto del protagonista que tenga una foto conocida en la prensa (por ejemplo una foto con otra persona que salio en los medios). Lista con como mucho 1 elemento: {{"en": "<busqueda corta en ingles>", "que": "<lo que debe verse, en español>", "etiqueta": "<2 palabras para una nota>", "busqueda": "<busqueda afinada en ingles con lugar o fecha>"}}. Si no hay, [].
No inventes: si el guion no da un nombre, deja el campo vacio."""


def contexto(K):
    ruta = os.path.join(PROY, 'contexto.json')
    if os.path.exists(ruta):
        return json.load(open(ruta, encoding='utf-8'))
    guion = open(os.path.join(PROY, 'guion.txt'), encoding='utf-8').read()
    cuerpo = {'model': 'deepseek-chat', 'max_tokens': 800, 'temperature': 0.2,
              'messages': [{'role': 'user', 'content': PREGUNTA_CONTEXTO.format(guion=guion[:12000])}]}
    req = urllib.request.Request('https://api.deepseek.com/chat/completions', data=json.dumps(cuerpo).encode(),
                                 headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + K['DEEPSEEK_API_KEY']})
    r = json.loads(urllib.request.urlopen(req, timeout=120).read())
    texto = re.sub(r'^```(json)?|```$', '', r['choices'][0]['message']['content'].strip(), flags=re.M).strip()
    try:
        c = json.loads(texto)
    except json.JSONDecodeError:
        c = {}
    # REGLA: el protagonista tiene que salir en el guion con su nombre; si DeepSeek se lo inventa, no hay protagonista
    prota = (c.get('protagonista') or '').strip()
    apellido = prota.split()[-1].lower() if prota else ''
    if not prota or apellido not in guion.lower():
        c = {}
    else:
        if c.get('empresa') and c['empresa'].split()[0].lower() not in guion.lower():
            c['empresa'], c['imagenes_empresa'] = '', []
        c['caso'] = [x for x in (c.get('caso') or [])[:1] if isinstance(x, dict) and x.get('en') and x.get('que')]
        c['_que_es'] = 'Sacado del guion por DeepSeek (crear.py). Lo usa el director para la regla del protagonista.'
    json.dump(c, open(ruta, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return c


# ------------------------------------------------------------------ 6. resultado para el timeline
def duracion_de(ruta):
    r = subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries',
                        'stream=nb_read_packets', '-of', 'csv=p=0', ruta], capture_output=True, text=True)
    return int(r.stdout.strip() or 0)


def resultado(ctx):
    doc = json.load(open(os.path.join(PROY, 'escenas-AUTO.json'), encoding='utf-8'))
    escenas, f = [], 0
    for e in doc['escenas']:
        ruta = os.path.join(PROY, 'escenas-AUTO', e['id'] + '.mp4')
        n = duracion_de(ruta)                       # fotogramas reales: las escenas van pegadas, sin huecos
        escenas.append({'id': e['id'], 'ruta': ruta, 'inicio': round(f / FPS, 3), 'duracion': round(n / FPS, 3),
                        'receta': e.get('receta', ''), 'texto': e.get('texto', '')})
        f += n
    ix = json.load(open(os.path.join(PROY, 'material', 'indice.json'), encoding='utf-8'))
    mat = json.load(open(os.path.join(PROY, 'material.json'), encoding='utf-8'))
    sin = sorted(k for k in mat if k not in ix)
    libres = ('pexels', 'wikipedia', 'wikimedia')
    prensa = sorted({v['origen'] for k, v in ix.items() if k in mat and not any(x in v.get('origen', '') for x in libres)})
    res = {'escenas': escenas, 'audio': os.path.join(PROY, 'mezcla.m4a'), 'duracion': doc['duracion'],
           'protagonista': ctx.get('protagonista', ''), 'piezas': len(mat), 'sin_material': sin, 'fotos_de_prensa': prensa}
    json.dump(res, open(os.path.join(PROY, 'resultado.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return res


def main():
    if not PROY or not ENV:
        raise SystemExit('ERROR: faltan --proyecto= o --env=')
    for f in ('audio.mp3', 'transcripcion.json', 'guion.txt'):
        if not os.path.exists(os.path.join(PROY, f)):
            raise SystemExit(f'ERROR: falta {f} en {PROY}')
    os.makedirs(os.path.join(PROY, 'revision'), exist_ok=True)
    K = claves()
    paso(1, 'leyendo de quién trata el guion')
    ctx = contexto(K)
    print('  protagonista:', ctx.get('protagonista') or '(ninguno)', '| empresa:', ctx.get('empresa') or '-',
          '| foto del caso:', (ctx.get('caso') or [{}])[0].get('que', '-'), flush=True)
    paso(2, 'el director parte el guion en escenas y elige cada una')
    correr('director_auto.py', f'--proyecto={PROY}', '--nombre=AUTO', '--estilo=detective', f'--env={ENV}', F)
    paso(3, 'buscando y verificando imágenes y vídeos (lo más largo)')
    correr('buscar.py', ENV, f'--proyecto={PROY}', '--verificar', F)
    paso(4, 'dibujando las escenas')
    correr('motor.py', f'--proyecto={PROY}', '--nombre=AUTO', F)
    paso(5, 'poniendo los sonidos')
    correr('sonidos_reglas.py', f'--proyecto={PROY}', '--nombre=AUTO', '--solo-audio')
    paso(6, 'listo')
    res = resultado(ctx)
    print('RESULTADO ' + json.dumps({'escenas': len(res['escenas']), 'sin_material': len(res['sin_material']),
                                     'fotos_de_prensa': len(res['fotos_de_prensa'])}), flush=True)


if __name__ == '__main__':
    main()
