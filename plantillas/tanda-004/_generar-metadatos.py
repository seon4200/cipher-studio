# -*- coding: utf-8 -*-
"""Genera presets/ y metadata/indice-plantillas.json de la tanda 004.

LOS HUECOS VAN `required: true` POR DECISION DE JOHN (27-10-2026). Se le advirtio del efecto
medido: `local-catalog.ts:78` cuenta como `requiredSlots` solo los obligatorios, y
`candidatasParaReeleccion` reparte por ese numero, asi que estas doce NO estaran disponibles en
la re-eleccion cuando la busqueda de imagenes vuelva vacia. Lo eligio asi y queda por escrito.

El `bindingKey` ES la clave que usa el motor (`IMG[key]`, `SC.icons[key]`). Si no coincide, la
ranura queda muda sin avisar -- paso con R26 y R48 y no se detecto hasta dias despues.
"""
import json, io, os, sys, hashlib, shutil
sys.stdout.reconfigure(encoding='utf-8')
os.chdir(os.path.dirname(os.path.abspath(__file__)))

PKG = {'R69': 'r69-r74', 'R70': 'r69-r74', 'R71': 'r69-r74', 'R72': 'r69-r74',
       'R73': 'r69-r74', 'R74': 'r69-r74', 'R75': 'r75-r80', 'R76': 'r75-r80',
       'R77': 'r75-r80', 'R78': 'r75-r80', 'R79': 'r75-r80', 'R80': 'r75-r80'}

# id -> (nombre, familia, descripcion, etiquetas, labels(count,max), huecos[(clave,papel)],
#        iconos[(clave,papel,funcion)], elementos fijos, movimiento)
T = {
 'R69': ("La cita que avanza", "cita-fragmentos",
   "Mostrar una frase citada que se va revelando por partes, con una parte encendida y el resto en penumbra, y quien la dijo.",
   ["cita", "frase", "fragmentos", "atribucion", "revelacion"], (5, 40),
   [("autor", "quien dijo la frase")],
   [("voz", "junto a la atribucion de la cita", "sujeto")],
   ["Comillas de apertura; barra de acento en la linea viva."],
   "La cita aparece linea a linea; la ultima queda encendida y las anteriores en penumbra."),
 'R70': ("El remate de la cita", "cita-remate",
   "Cerrar una cita con su ultima parte sola, grande y centrada, cuando esa parte es el golpe.",
   ["cita", "remate", "cierre", "frase", "golpe"], (2, 60),
   [("escena", "la escena a la que se refiere el remate")],
   [],
   ["Comillas grandes a los lados; regla de acento bajo el remate."],
   "El remate entra con pausa y sin rebote; la cita previa se apaga un poco al entrar."),
 'R71': ("Subir a todos borra la diferencia", "nivelacion",
   "Mostrar que igualar a todos hacia arriba elimina lo que distinguia a unos pocos: el nivel sube y la distancia desaparece.",
   ["nivelacion", "igualdad", "comparacion", "diferencia", "contraste"], (2, 22),
   [("escena", "el ambito donde todos se igualan")],
   [("sujeto", "lo que se iguala, repetido en cada columna", "sujeto")],
   ["Seis columnas: cuatro bajas y dos altas; llave que mide la diferencia."],
   "Las bajas crecen hasta la altura de las altas; al igualarse, las altas pierden el acento."),
 'R72': ("Lo que destacaba se vuelve el suelo", "techo-a-suelo",
   "Mostrar que algo excepcional pasa a ser lo normal: lo que era el techo queda como punto de partida.",
   ["nivel", "suelo", "techo", "normalizacion", "contraste"], (2, 22),
   [("asunto", "aquello cuyo nivel se ha hundido")],
   [("sujeto", "el asunto del que se habla", "sujeto")],
   ["Regla de escala a la izquierda; fantasma punteado del nivel abandonado."],
   "La linea de arriba baja hasta la de abajo y aterriza sin rebote, con un destello corto."),
 'R73': ("La concesion antes del giro", "concesion",
   "Conceder que lo contrario es cierto y seguir: se reconoce el lado bueno y la frase gira hacia el pero.",
   ["concesion", "matiz", "contraste", "giro", "objecion"], (2, 22),
   [("concedido", "lo que se concede"), ("giro", "aquello hacia lo que gira la frase")],
   [("concedido", "lo que se concede", "sujeto"), ("giro", "el giro de la frase", "contrario")],
   ["Marca de visto en el bloque concedido; flecha que gira hacia el bloque mayor."],
   "El bloque pequeno se asienta; el grande entra despues y lo empuja sin taparlo."),
 'R74': ("Todos iguales", "homogeneidad",
   "Mostrar que varias cosas que deberian distinguirse han quedado identicas, sin ninguna que sobresalga.",
   ["homogeneidad", "repeticion", "uniformidad", "igualdad", "serie"], (3, 24),
   [("escena", "el ambito donde todo se ha vuelto igual")],
   [("repetido", "el mismo icono en todas las teselas", "sujeto")],
   ["Rejilla de nueve teselas identicas; ninguna lleva acento."],
   "Las teselas entran todas a la vez, no escalonadas; un barrido las recorre sin destacar ninguna."),
 'R75': ("La lista que crece y remata", "lista-creciente",
   "Enumerar cosas que se van sumando, donde la ultima es la mas fuerte y cierra.",
   ["enumeracion", "lista", "acumulacion", "remate", "tres"], (4, 22),
   [("escena", "el ambito al que se refiere la lista")],
   [("paso1", "la primera de la lista", "paso"), ("paso2", "la segunda", "paso"),
    ("paso3", "la tercera", "paso"), ("paso4", "la cuarta", "paso"),
    ("paso5", "la quinta", "paso")],
   ["Filas de ancho creciente; la ultima con acento."],
   "Entran escalonadas con retardo creciente; la ultima llega con un golpe mas marcado."),
 'R76': ("Varios de lo mismo, con icono", "varios-iguales",
   "Enumerar de tres a seis cosas del mismo rango, cada una con su icono y su rotulo, sin que ninguna destaque.",
   ["enumeracion", "lista", "tres", "varios", "inventario"], (5, 18),
   [("foto1", "la primera cosa de la lista"), ("foto2", "la segunda cosa de la lista")],
   [("cosa1", "la primera cosa", "paso"), ("cosa2", "la segunda", "paso"),
    ("cosa3", "la tercera", "paso"), ("cosa4", "la cuarta", "paso"),
    ("cosa5", "la quinta", "paso"), ("cosa6", "la sexta", "paso")],
   ["Rejilla de tres a seis teselas; la ultima fila se centra si no va llena."],
   "Entran en dos oleadas; un pulso recorre la rejilla al final."),
 'R77': ("Cerrar volviendo a la apertura", "cierre-circular",
   "Cerrar confirmando lo que se dijo al principio: se recupera la frase inicial y se le da la razon.",
   ["cierre", "confirmacion", "apertura", "bucle", "conclusion"], (2, 60),
   [("escena", "el asunto que se confirma")],
   [],
   ["Marco tenue para la frase de apertura; arco que sube de la confirmacion a ella."],
   "El arco se dibuja de abajo arriba una sola vez; al llegar, la frase de arriba se enciende."),
 'R78': ("Rasgo por rasgo", "rasgo-por-rasgo",
   "Comparar dos opciones atributo por atributo, marcando cual cumple cada uno.",
   ["comparacion", "contraste", "atributos", "dos", "tabla"], (6, 20),
   [("ladoA", "el primer lado de la comparacion"), ("ladoB", "el segundo lado")],
   [("ladoA", "el primer lado", "sujeto"), ("ladoB", "el segundo lado", "contrario")],
   ["Dos columnas con cabecera; marcas llenas a la izquierda y huecas a la derecha."],
   "Las filas se resuelven de arriba abajo; al acabar, la columna con mas marcas gana el acento."),
 'R79': ("Antes y despues dibujado", "antes-despues-dibujo",
   "Comparar el antes y el despues del mismo asunto cuando no hay fotografia de ninguno de los dos estados.",
   ["antes", "despues", "comparacion", "cambio", "contraste"], (2, 22),
   [("antes", "el estado anterior"), ("despues", "el estado posterior")],
   [("antes", "el estado anterior", "sujeto"), ("despues", "el estado posterior", "contrario")],
   ["Piezas sueltas a la izquierda y encajadas a la derecha; flecha corta entre ambas."],
   "La flecha barre de izquierda a derecha; el lado derecho adopta su estado y el izquierdo baja a gris."),
 'R80': ("El rechazo que lo origina todo", "rechazo-origen",
   "Mostrar que uno se acerca y el otro le cierra la puerta, y que de esa negativa sale todo lo que viene despues.",
   ["rechazo", "negativa", "origen", "barrera", "dos"], (3, 26),
   [("pide", "quien se ofrece o pide"), ("rechaza", "quien cierra la puerta")],
   [("pide", "quien se ofrece", "sujeto"), ("rechaza", "quien rechaza", "contrario")],
   ["Barrera vertical con su aspa entre las dos partes; guia que baja hacia la consecuencia."],
   "La flecha avanza, choca con la barrera y rebota; la barrera destella y aparece el aspa."),
}

CONSTRAINTS = [
  "Todo el texto es editable: `title` (2 lineas), `labels` y `caption`. No hay texto fijo.",
  "Un rotulo vacio no rompe la escena: lo que le corresponde no se dibuja.",
  "Conservar numero y orden de campos. Textos breves; el motor reduce tamano, no valida longitud.",
  "Los huecos de imagen toleran estar vacios: sin foto se dibuja la geometria de siempre, no un marco hueco.",
]

def sha(p):
    return hashlib.sha256(io.open(p, 'rb').read()).hexdigest()

os.makedirs('presets', exist_ok=True)
os.makedirs('metadata', exist_ok=True)

cfgs = {}
for pkg in ('r69-r74', 'r75-r80'):
    cfgs[pkg] = json.load(io.open(os.path.join('packages', pkg, 'config-lleno.json'), encoding='utf-8'))

shas = {pkg: sha(os.path.join('packages', pkg, 'scene.js')) for pkg in cfgs}

entradas = []
for tid in sorted(T, key=lambda x: int(x[1:])):
    nombre, familia, desc, tags, (nlab, maxlab), huecos, iconos, fijos, mov = T[tid]
    pkg = PKG[tid]
    escena = [q for q in cfgs[pkg]['scenes'] if q['id'] == tid][0]
    # preset: la escena sola, con su fondo y paleta
    preset = {k: v for k, v in cfgs[pkg].items() if k != 'scenes'}
    preset['scenes'] = [escena]
    json.dump(preset, io.open(os.path.join('presets', tid + '.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    campos = [{"path": "title", "type": "string[]", "count": 2, "maxCharsPerItem": 55},
              {"path": "accent", "type": "hex-color"},
              {"path": "labels", "type": "string[]", "count": nlab, "maxCharsPerItem": maxlab},
              {"path": "caption", "type": "string", "maxCharsPerItem": 70}]
    entradas.append({
      "id": tid, "version": "1.0.0", "name": nombre, "enabled": True, "selectionEligible": True,
      "description": desc, "family": familia, "tags": tags,
      "format": {"width": 1080, "height": 1920, "fps": 30, "aspectRatio": "9:16"},
      "duration": {"defaultSeconds": 3, "supportedByFillerSeconds": [1, 15]},
      "implementation": {"package": "packages/" + pkg, "engine": "packages/" + pkg + "/scene.js",
                         "engineSHA256": shas[pkg], "renderer": "packages/" + pkg + "/render.cjs",
                         "preset": "presets/" + tid + ".json", "configContract": "r-scenes"},
      "editableFields": campos,
      "imageSlots": [{"path": "images." + k, "role": r, "kind": "photo", "required": True,
                      "fitModes": ["cover"], "bindingKey": k} for k, r in huecos],
      "iconSlots": [{"path": "icons." + k, "role": r, "kind": "icon", "required": False,
                     "bindingKey": k, "catalog": "lucide", "funcion": f} for k, r, f in iconos],
      "constraints": CONSTRAINTS, "fixedElements": fijos, "motion": mov, "relatedTemplates": [],
    })

json.dump({"schemaVersion": 1, "catalogId": "cipher-visuals", "catalogVersion": "tanda-004",
           "templates": entradas},
          io.open(os.path.join('metadata', 'indice-plantillas.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)

nh = sum(len(e['imageSlots']) for e in entradas)
ni = sum(len(e['iconSlots']) for e in entradas)
oblig = sum(1 for e in entradas for s in e['imageSlots'] if s['required'])
print('plantillas: %d · huecos de imagen: %d (obligatorios: %d) · ranuras de icono: %d'
      % (len(entradas), nh, oblig, ni))
for p, s in shas.items():
    print('  %s  sha %s' % (p, s[:16]))
