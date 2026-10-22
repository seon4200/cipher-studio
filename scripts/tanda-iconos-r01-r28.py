# -*- coding: utf-8 -*-
"""Arma una tanda que añade RANURAS DE ICONO a las 6 plantillas de r01-r28 que no llevan foto.

    python scripts/tanda-iconos-r01-r28.py [<carpeta-de-salida>]
    node scripts/instalar-tanda-plantillas.cjs --tanda <carpeta-de-salida> --actualiza

POR QUE ESTE SCRIPT EXISTE Y NO EL PAQUETE. El paquete `r01-r28` nunca estuvo en el repositorio:
son 35 MB, casi todo imagenes de ejemplo. Lo que si tiene que estar es COMO se cambia, para que el
cambio se pueda rehacer, revisar y discutir. Este script parte de la version instalada, le aplica
unas sustituciones literales y escribe la tanda.

QUE SE CAMBIA. R02, R18, R22, R25, R26 y R27 son, literalmente, los fotogramas del video de
referencia: la tarjeta de la estrella, la del interrogante, la claqueta, la del subrayado, el
rompecabezas y el proyector. En las seis, lo que hoy dibuja el motor es un SIMBOLO FIJO -- la
misma estrella y el mismo "?" hable el guion de lo que hable --, que es justo lo que la regla de
la tanda prohibe. Aqui ese simbolo pasa a ser una ranura que llena el director.

LAS 28 VAN EN LA TANDA, NO SOLO LAS 6. Las veintiocho comparten un unico `scene.js` y cada una
declara su sha256. Si la tanda trajera solo las seis, las otras veintidos apuntarian a un hash que
ya no cuadra y la puerta de Cipher -- que es todo-o-nada -- dejaria el programa sin Visuales. El
instalador lo comprueba (`MOTOR_COMPARTIDO`), pero es mejor no llegar ahi.
"""
import hashlib
import io
import json
import os
import shutil
import sys

PAQUETE = 'r01-r28'
# Carpetas que NO viajan: `externas` la llena el pipeline con fotos de pasadas anteriores (249 KB
# de basura al escribir esto) y `review` son hojas de contacto de pruebas.
NO_COPIAR = {'externas', 'review'}


def activa(datos_cipher):
    """La raiz de la version de plantillas que Cipher esta usando ahora mismo."""
    lib = os.path.join(datos_cipher, 'visuals-library')
    puntero = json.load(io.open(os.path.join(lib, 'active-resources.json'), encoding='utf-8'))
    return os.path.join(lib, *str(puntero['templatePath']).split('/'))


def parchear(fichero, cambios):
    """Sustituciones LITERALES y unicas. Si una no encaja, no se escribe nada en el fichero."""
    crudo = io.open(fichero, 'rb').read()
    salto = '\r\n' if b'\r\n' in crudo else '\n'
    s = crudo.decode('utf-8').replace('\r\n', '\n')
    for viejo, nuevo in cambios:
        n = s.count(viejo)
        if n != 1:
            raise SystemExit('ABORTA %s: el texto aparece %d veces, no 1:\n  %s'
                             % (os.path.basename(fichero), n, viejo[:120]))
        s = s.replace(viejo, nuevo)
    io.open(fichero, 'w', encoding='utf-8', newline=salto).write(s)


# -- render.cjs: expone Path2D, el catalogo y el dibujante dentro del vm ----------------------
RENDER = [
 ("const {createCanvas,Image,GlobalFonts}=require('@napi-rs/canvas');",
  "const {createCanvas,Image,GlobalFonts,Path2D}=require('@napi-rs/canvas');\n"
  "// Iconos: catalogo local (lucide, ISC) y el dibujante. Si faltan, el motor no dibuja iconos y\n"
  "// cada plantilla pinta su figura de siempre; por eso se cargan sin tumbar el render.\n"
  "let ICONOS={},dibujarIcono=null;\n"
  "try{ICONOS=JSON.parse(fs.readFileSync(path.join(__dirname,'iconos.json'),'utf8'));"
  "dibujarIcono=require('./dibujar-icono.js').dibujarIcono;}catch(e){}"),
 ("ctx={console,Image,document:{getElementById",
  "ctx={console,Image,Path2D,ICONOS,dibujarIcono,document:{getElementById"),
]

# OJO: este motor YA tiene una funcion `icon(delay,x,y,col,fn,r)` que dibuja un disco con un
# simbolo dentro. La de aqui se llama `ico` para no pisarla.
AYUDA = """// Icono del tema, en el sitio donde este motor dibujaba un simbolo fijo (una estrella, un "?").
// Se llama `ico` y no `icon` porque `icon` ya existe aqui y dibuja un disco con un simbolo dentro.
// `ICONOS`, `dibujarIcono` y `Path2D` los inyecta render.cjs; si faltan devuelve false y quien
// llama pinta lo de siempre: `ico(...)||star(...)`.
const CAT_ICO=(typeof ICONOS!=='undefined'&&ICONOS)||{};
const PINTA_ICO=typeof dibujarIcono==='function'?dibujarIcono:null;
const P2D_ICO=typeof Path2D!=='undefined'?Path2D:null;
function ico(k,x,y,lado,col,g=1.8){if(!PINTA_ICO||!P2D_ICO)return false;const n=String((activeFields&&activeFields.icons&&activeFields.icons[k])||'').trim();if(!n)return false;return PINTA_ICO(c,P2D_ICO,CAT_ICO,n,x-lado/2,y-lado/2,lado,{color:col,grosor:g})}
function star("""

MOTOR = [
 ("function star(", AYUDA),
 # R22 - la claqueta: el icono va DENTRO de la pizarra, encima del titulo.
 ("rr(-267,-28,534,283,15,'#192127');text('TU HISTORIA',0,110,49,P.white);",
  "rr(-267,-28,534,283,15,'#192127');ico('sujeto',0,30,88,P.white,2.0);text('TU HISTORIA',0,110,49,P.white);"),
 # R02 - la estrella de la tarjeta era el simbolo fijo mas visible del catalogo.
 ("tile(275,750,530,435,'#f4f1e7');star(540,885,58,P.orange);",
  "tile(275,750,530,435,'#f4f1e7');ico('sujeto',540,885,118,P.orange,1.6)||star(540,885,58,P.orange);"),
 # R18 - el interrogante gigante. Con icono va el icono; sin el, el "?" de siempre.
 ("tile(234,723,615,580,'#f2eee4');text('?',540,1140,350,P.ink,400,'Editorial')",
  "tile(234,723,615,580,'#f2eee4');ico('sujeto',540,1013,384,P.ink,0.9)||text('?',540,1140,350,P.ink,400,'Editorial')"),
 # R25 - la tarjeta solo tenia una palabra; el hueco de encima estaba muerto.
 ("tile(250,775,580,355,'#efece2');text('TALENTO',540,991,72,P.ink)",
  "tile(250,775,580,355,'#efece2');ico('sujeto',540,868,88,P.ink,1.9);text('TALENTO',540,991,72,P.ink)"),
 # R26 - cuatro piezas, cuatro cosas distintas. Las que el director no nombre se quedan lisas.
 ("puzzlePiece(305,843,185,P.blue);puzzlePiece(590,843,185,P.orange);"
  "puzzlePiece(305,1130,185,'#687783');puzzlePiece(866-q*275,1230-q*100,185,P.teal);",
  "puzzlePiece(305,843,185,P.blue);ico('sujeto',397,936,92,'#17201f',2.0);"
  "puzzlePiece(590,843,185,P.orange);ico('contrario',682,936,92,'#17201f',2.0);"
  "puzzlePiece(305,1130,185,'#687783');ico('meta',397,1223,92,'#17201f',2.0);"
  "puzzlePiece(866-q*275,1230-q*100,185,P.teal);ico('opcion1',958-q*275,1323-q*100,92,'#17201f',2.0);"),
 # R27 - lo que el proyector proyecta: era una estrella, o sea, cualquier cosa.
 ("star(792,1010,58,P.blue);c.restore()});",
  "ico('meta',792,1010,118,P.blue,1.5)||star(792,1010,58,P.blue);c.restore()});"),
]

# id -> [(clave, rol, funcion)]. El `rol` lo lee una persona; la `funcion` la empareja el
# orquestador con lo que el director contesto para esa frase.
RANURAS = {
 'R02': [('sujeto', 'el asunto concreto del que habla la tarjeta', 'sujeto')],
 'R18': [('sujeto', 'aquello sobre lo que se pregunta', 'sujeto')],
 'R22': [('sujeto', 'de qué trata la historia que se cuenta', 'sujeto')],
 'R25': [('sujeto', 'el concepto que la tarjeta subraya', 'sujeto')],
 # EL bindingKey ES LA CLAVE QUE LEE EL MOTOR, no un nombre bonito. Estuvo como `pieza1..4`
 # mientras el motor dibujaba `ico('sujeto')`, `ico('contrario')`, `ico('meta')` y
 # `ico('opcion1')` (lineas de R26 mas abajo): el emparejamiento rellenaba `pieza1` y el motor
 # miraba `sujeto`, asi que las cuatro piezas salian LISAS en todos los videos. VISTO en una
 # pasada real del 22-10-2026, escena 6: dos iconos emparejados y un puzzle vacio en pantalla.
 'R26': [('sujeto', 'una de las partes que completan el resultado', 'sujeto'),
         ('contrario', 'otra de las partes, distinta de la primera', 'contrario'),
         ('meta', 'la parte que falta para llegar al resultado', 'meta'),
         ('opcion1', 'la pieza que entra al final y lo completa', 'opcion1')],
 'R27': [('meta', 'el resultado que se proyecta hacia delante', 'meta')],
}


def main():
    datos = os.environ.get('APPDATA') or os.path.expanduser('~/.config')
    raiz = activa(os.path.join(datos, 'cipher-studio'))
    salida = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'tanda-iconos-r01-r28')
    print('versión activa:', raiz)

    if os.path.isdir(salida):
        shutil.rmtree(salida)
    destino_pkg = os.path.join(salida, 'packages', PAQUETE)
    shutil.copytree(os.path.join(raiz, 'packages', PAQUETE), destino_pkg,
                    ignore=lambda d, nombres: [n for n in nombres if n in NO_COPIAR])
    os.makedirs(os.path.join(destino_pkg, 'externas'), exist_ok=True)

    # El catalogo y el dibujante viven en `plantillas/comun/`; el motor los lee desde SU carpeta.
    comun = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'plantillas', 'comun')
    for f in ('iconos.json', 'dibujar-icono.js'):
        origen = os.path.join(comun, f)
        if not os.path.exists(origen):
            raise SystemExit('Falta %s (genéralo con scripts/construir-catalogo-iconos.cjs)' % origen)
        shutil.copyfile(origen, os.path.join(destino_pkg, f))

    parchear(os.path.join(destino_pkg, 'render.cjs'), RENDER)
    parchear(os.path.join(destino_pkg, 'scene.js'), MOTOR)
    sha = hashlib.sha256(io.open(os.path.join(destino_pkg, 'scene.js'), 'rb').read()).hexdigest()

    indice = json.load(io.open(os.path.join(raiz, 'metadata', 'indice-plantillas.json'), encoding='utf-8'))
    mias = [t for t in indice['templates'] if t['implementation']['package'].endswith(PAQUETE)]
    os.makedirs(os.path.join(salida, 'presets'), exist_ok=True)
    for t in mias:
        t['implementation']['engineSHA256'] = sha
        ranuras = RANURAS.get(t['id'])
        if ranuras:
            t['iconSlots'] = [{'path': 'icons.' + k, 'role': rol, 'kind': 'icon', 'required': False,
                               'bindingKey': k, 'catalog': 'lucide', 'funcion': f} for k, rol, f in ranuras]
        preset = str(t['implementation']['preset'])
        shutil.copyfile(os.path.join(raiz, *preset.split('/')), os.path.join(salida, *preset.split('/')))

    os.makedirs(os.path.join(salida, 'metadata'), exist_ok=True)
    io.open(os.path.join(salida, 'metadata', 'indice-plantillas.json'), 'w', encoding='utf-8').write(
        json.dumps({'schemaVersion': '1.0.0', 'catalogId': 'cipher-animated-templates',
                    'catalogVersion': 'tanda-iconos-r01-r28', 'templates': mias},
                   ensure_ascii=False, indent=2) + '\n')

    print('tanda: %s · %d plantillas (%d con ranura de icono, %d ranuras) · motor sha256 %s…'
          % (salida, len(mias), len(RANURAS), sum(len(v) for v in RANURAS.values()), sha[:12]))
    print('instala con:  node scripts/instalar-tanda-plantillas.cjs --tanda "%s" --actualiza' % salida)


main()
