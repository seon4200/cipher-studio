# -*- coding: utf-8 -*-
"""Genera presets/ y metadata/indice-plantillas.json de la tanda 005.

LOS HUECOS VAN `required: true` POR DECISION DE JOHN (27-10-2026), igual que la tanda 004, y
avisado del efecto medido: `local-catalog.ts:78` cuenta como `requiredSlots` solo los
obligatorios y `candidatasParaReeleccion` reparte por ese numero, asi que estas veinte NO
estaran disponibles en la re-eleccion cuando la busqueda de imagenes vuelva vacia. La piscina
sin hueco se queda en 21, que sobre 112 plantillas es el 19 %.

El `bindingKey` ES la clave que usa el motor (`IMG[key]`, `SC.icons[key]`). Si no coincide, la
ranura queda muda sin avisar -- paso con R26 y R48, y en esta tanda estuvo a punto de pasar con
R97: se renombro la ranura y no se reensamblo el motor.
"""
import json, io, os, sys, hashlib
sys.stdout.reconfigure(encoding='utf-8')
os.chdir(os.path.dirname(os.path.abspath(__file__)))

PKG = {t: 'r81-r90' for t in ['R81','R82','R83','R84','R85','R86','R87','R88','R89','R90']}
PKG.update({t: 'r91-r100' for t in ['R91','R92','R93','R94','R95','R96','R97','R98','R99','R100']})

# id -> (nombre, familia, descripcion, etiquetas, (n_labels, max_chars), huecos[(clave,papel)],
#        iconos[(clave,papel,funcion)], elementos fijos, movimiento, parecidas)
T = {
 'R81': ("El replanteo", "replanteo",
   "Leer al reves un hecho que ya se ha contado: el dato no cambia, cambia lo que significa.",
   ["replanteo", "reinterpretacion", "giro", "fracaso", "lectura"], (3, 40),
   [("protagonista", "quien hace la relectura")],
   [("sujeto", "quien hace la relectura", "sujeto")],
   ["Trazo que tacha la lectura primera; regla de acento bajo el dato."],
   "La lectura primera se tacha y se apaga; el dato entra una vez y se queda quieto mientras debajo entra la lectura nueva.",
   ["R60", "R64"]),
 'R82': ("Mas que A, es B", "redefinicion",
   "Elevar la definicion de algo: lo que se tenia por una cosa menor resulta ser otra mayor.",
   ["redefinicion", "elevacion", "concepto", "definicion", "alcance"], (2, 40),
   [("fondo", "la escena de aquello que se redefine")],
   [],
   ["Regla entre la definicion pequena y la grande."],
   "La palabra pequena se apaga sin tacharse -- no era mentira, era insuficiente -- y entra la grande debajo.",
   ["R02", "R25"]),
 'R83': ("Deja de X, empieza Y", "canje-imperativo",
   "Mandar cambiar de conducta: se deja de hacer una cosa y se empieza otra en su lugar.",
   ["imperativo", "canje", "sustitucion", "consejo", "cambio"], (4, 40),
   [("vieja", "la conducta que se deja"), ("nueva", "la conducta que se empieza")],
   [],
   ["Las dos mitades llevan la misma maqueta; aspa sobre el texto de la mitad que se deja."],
   "La mitad de arriba se tacha y una flecha corta baja a la de abajo, que entra encendida.",
   ["R60", "R30"]),
 'R84': ("Lo que siempre vuelve", "recurrencia",
   "Mostrar un patron que reaparece tramo tras tramo: no son hitos distintos, es la misma cosa repitiendose.",
   ["recurrencia", "repeticion", "epocas", "patron", "historia"], (3, 22),
   [("ep1", "la primera epoca"), ("ep2", "la segunda epoca"), ("ep3", "la tercera epoca")],
   [("marca", "lo que se repite, dibujado igual en todas las franjas", "sujeto")],
   ["Franjas horizontales, una por epoca; costura vertical que las cose."],
   "Las franjas entran de arriba abajo y en cada una aparece la misma marca; al final la costura las une.",
   ["P06", "R47"]),
 'R85': ("El lugar senalado", "lugar-senalado",
   "Situar un hecho en un sitio concreto, con el punto marcado y lo que hay alli.",
   ["lugar", "ubicacion", "mapa", "situar", "geografia"], (1, 30),
   [("lugar", "lo que hay en ese sitio")],
   [("sitio", "el sitio que se senala", "sujeto")],
   ["Campo con reticula y regla de escala; NO lleva silueta de ningun pais."],
   "El trazo recorre el campo, la chincheta cae en su punto y de ella cuelga la imagen del sitio.",
   ["P03"]),
 'R86': ("La pantalla del aparato", "pantalla",
   "Presentar lo que se ve en la pantalla de un aparato, cuando la interfaz es el sujeto de la frase.",
   ["pantalla", "interfaz", "aparato", "aplicacion", "dispositivo"], (1, 24),
   [("pantalla", "lo que se ve dentro de la pantalla")],
   [("contenido", "lo que muestra la pantalla", "sujeto")],
   ["Marco de pantalla sin marca, con muesca y barras; es geometria, no un movil dibujado."],
   "El marco entra entero y el contenido aparece dentro despues.",
   ["R87", "P35"]),
 'R87': ("El gesto sobre la pantalla", "gesto-pantalla",
   "Mostrar un gesto concreto sobre un aparato: donde toca el dedo y hacia donde va.",
   ["gesto", "dedo", "tactil", "pantalla", "interaccion"], (1, 26),
   [("pantalla", "lo que hay debajo del dedo")],
   [],
   ["Marco de pantalla; anilla de contacto que late; arco de la yema."],
   "La anilla marca el punto de contacto, la flecha sale de el y dice el movimiento.",
   ["R86"]),
 'R88': ("La rejilla con un cruce", "rejilla-cruce",
   "Mostrar una malla de filas y columnas donde lo que importa es el punto en que dos se cruzan.",
   ["rejilla", "malla", "cruce", "sensor", "coordenada"], (1, 24),
   [("cruce", "lo que representa ese cruce")],
   [("cruce", "el punto donde se cruzan", "sujeto")],
   ["Cuadricula de puntos; guias punteadas sobre la fila y la columna encendidas."],
   "La malla se llena en barrido, se encienden una fila y una columna, y el cruce late.",
   ["R41"]),
 'R89': ("Del caso al sistema", "caso-a-sistema",
   "Abrir el plano de un caso suelto al conjunto que lo contiene. Es el recorrido contrario al del detalle.",
   ["ampliar", "contexto", "sistema", "caso", "plano"], (2, 22),
   [("caso", "el caso del que se parte"), ("conjunto", "el conjunto que lo contiene")],
   [("caso", "el caso suelto", "sujeto")],
   ["Escuadras de encuadre que se abren hacia fuera."],
   "Las escuadras se abren desde el caso hasta encuadrar el conjunto, que entra debajo.",
   ["P03", "P05"]),
 'R90': ("Ya esta en todas partes", "ubicuidad",
   "Mostrar que algo dejo de ser una novedad porque ya esta en casi todos los sitios.",
   ["ubicuidad", "extension", "normal", "generalizado", "mayoria"], (2, 22),
   [("muestra", "un ejemplar de lo que esta en todas partes")],
   [("cosa", "lo que se ha extendido", "sujeto")],
   ["Reticula de teselas iguales; marca de visto en casi todas."],
   "Las teselas se llenan en barrido y casi todas reciben la marca; quedan sueltas las que no la llevan.",
   ["R60", "R74"]),
 'R91': ("Lo cerrado que se abre", "acceso-abierto",
   "Mostrar que una barrera cae y deja pasar a quien antes no podia: la condicion desaparece.",
   ["acceso", "barrera", "apertura", "gratuito", "entrada"], (2, 26),
   [("detras", "lo que habia al otro lado")],
   [("quien", "quien esperaba y pasa", "sujeto"), ("fondo", "lo que hay al otro lado", "meta")],
   ["Muro con machones tramados y una hoja que se abre; suelo bajo la fila."],
   "La hoja se encoge sobre su canto, el hueco se enciende y aparece uno al otro lado.",
   ["R40", "R38"]),
 'R92': ("El precio que alcanza", "precio",
   "Mostrar cuanto llega a valer algo. La cifra la escribe el rotulo; el motor solo pone la etiqueta.",
   ["precio", "valor", "mercado", "coste", "recompensa"], (2, 30),
   [("objeto", "lo que se valora")],
   [("cosa", "lo que se valora", "sujeto")],
   ["Etiqueta con la punta cortada y su ojal, colgando de un hilo."],
   "La etiqueta cae del hilo con un rebote corto y el rotulo entra despues.",
   ["P09", "R57"]),
 'R93': ("De la comodidad a la accion", "comodidad-accion",
   "Mostrar el paso de pensarlo a hacerlo: un lado quieto, un umbral, y el otro lado en marcha.",
   ["accion", "comodidad", "umbral", "pasividad", "decision"], (2, 20),
   [("quieto", "el lado en que no se actua"), ("enmarcha", "el lado en que si")],
   [("quien", "quien cruza el umbral", "sujeto")],
   ["Umbral punteado entre los dos lados."],
   "La figura cruza el umbral de un lado al otro y se enciende al llegar.",
   ["R10", "R47"]),
 'R94': ("El engano en pasos", "engano-pasos",
   "Mostrar como una parte pide y la otra entrega sin saber para que, con la intencion que no se dijo aparte.",
   ["engano", "fraude", "manipulacion", "pasos", "victima"], (4, 30),
   [("pide", "quien pide"), ("entrega", "quien entrega"), ("oculto", "lo que se consigue con ello")],
   [("p1", "el primer paso", "paso"), ("p2", "el segundo", "paso"), ("p3", "el tercero", "paso")],
   ["Tres vinetas en fila con flechas; bloque aparte con su aspa para la intencion oculta."],
   "Las vinetas entran en cadena; al final baja el bloque de la intencion y se cierra con el aspa.",
   ["P04", "R16"]),
 'R95': ("Lo que esta prohibido", "prohibicion",
   "Mostrar una norma que impide algo concreto, con su excepcion si la hay.",
   ["prohibicion", "norma", "aviso", "limite", "regla"], (2, 40),
   [("objeto", "lo que esta prohibido")],
   [("cosa", "lo prohibido", "sujeto")],
   ["Anilla y aspa sobre el objeto; el aspa es un signo, no texto."],
   "La anilla se cierra sobre el objeto y el aspa se traza encima.",
   ["R38", "R40"]),
 'R96': ("El tramite resuelto", "tramite-resuelto",
   "Mostrar que una instancia oficial decidio y cerro un asunto.",
   ["tramite", "resolucion", "oficial", "sentencia", "cierre"], (1, 40),
   [("sujeto", "a quien o a que afecta la resolucion")],
   [("sujeto", "a quien afecta", "sujeto")],
   ["Documento con renglones y un sello de dos anillos, SIN letras ni cifras dentro."],
   "El documento entra ligeramente torcido y el sello se estampa encima.",
   ["P35", "P06"]),
 'R97': ("Varias cosas a la vez", "simultaneidad",
   "Mostrar varias cosas corriendo al mismo tiempo, no una detras de otra.",
   ["simultaneidad", "paralelo", "a-la-vez", "tareas", "varios"], (3, 30),
   [("escena", "el ambito donde ocurre todo a la vez")],
   [("c1", "el primer carril", "paso"), ("c2", "el segundo", "paso"),
    ("c3", "el tercero", "paso"), ("c4", "el cuarto", "paso")],
   ["Linea de salida unica para todos los carriles."],
   "Los carriles arrancan en el mismo instante y avanzan juntos; ninguno espera a otro.",
   ["P04", "R76"]),
 'R98': ("La operacion que lo explica", "operacion",
   "Explicar algo con una cuenta: dos terminos, un signo y un resultado. El motor dibuja el signo, nunca la cifra.",
   ["operacion", "cuenta", "multiplicar", "metafora", "aritmetica"], (3, 22),
   [("termino", "el termino que lleva imagen")],
   [("que", "lo que representa el termino ilustrado", "sujeto")],
   ["Signo de multiplicar y signo de igual; son signos, no texto del ejemplo."],
   "Los terminos entran con rebote corto, el signo se traza y el resultado llega al final.",
   ["P09", "R63"]),
 'R99': ("El dato que no se publica", "dato-ausente",
   "Mostrar que se sabe que algo ocurre pero la cifra no esta, sin inventar ningun numero.",
   ["dato", "ausente", "sin-cifra", "desconocido", "reserva"], (2, 24),
   [("escena", "el asunto del que falta el dato")],
   [],
   ["Casilla de contorno punteado con un interrogante; es un signo, no texto."],
   "Las casillas suben una a una y la que falta se queda en punteado con su interrogante.",
   ["P09", "R62"]),
 'R100': ("El mismo patron en varios", "patron-repetido",
   "Mostrar que el mismo patron se repite en ejemplares distintos, dibujado identico en todos.",
   ["patron", "repeticion", "ejemplares", "comun", "tres"], (4, 24),
   [("e1", "el primer ejemplar"), ("e2", "el segundo"), ("e3", "el tercero")],
   [],
   ["El mismo espiral de puntos sobre los tres; llave que los abarca."],
   "Los ejemplares entran en cadena y sobre cada uno se dibuja el mismo patron, igual en los tres.",
   ["R51", "R59"]),
}

CONSTRAINTS = [
  "Todo el texto es editable: `title` (2 lineas), `labels` y `caption`. No hay texto fijo.",
  "Un rotulo vacio no rompe la escena: lo que le corresponde no se dibuja.",
  "Conservar numero y orden de campos. Textos breves; el motor reduce tamano, no valida longitud.",
  "Los huecos de imagen toleran estar vacios: sin foto se dibuja la geometria de siempre, no un marco hueco.",
  "El motor no escribe cifras: van en el rotulo y el dibujo las obedece.",
]

def sha(p):
    return hashlib.sha256(io.open(p, 'rb').read()).hexdigest()

os.makedirs('presets', exist_ok=True)
os.makedirs('metadata', exist_ok=True)

cfgs = {pkg: json.load(io.open(os.path.join('packages', pkg, 'config-lleno.json'), encoding='utf-8'))
        for pkg in ('r81-r90', 'r91-r100')}
shas = {pkg: sha(os.path.join('packages', pkg, 'scene.js')) for pkg in cfgs}

entradas = []
for tid in sorted(T, key=lambda x: int(x[1:])):
    nombre, familia, desc, tags, (nlab, maxlab), huecos, iconos, fijos, mov, parecidas = T[tid]
    pkg = PKG[tid]
    escena = [q for q in cfgs[pkg]['scenes'] if q['id'] == tid][0]

    # COMPROBACION: cada hueco declarado tiene que existir en el config de ejemplo. Si no,
    # el bindingKey no corresponde a ninguna clave real y la ranura quedaria muda.
    declaradas = {k for k, _ in huecos}
    reales = set((escena.get('images') or {}).keys())
    if declaradas != reales:
        raise SystemExit('%s: huecos declarados %s != config %s' % (tid, sorted(declaradas), sorted(reales)))
    if nlab != len(escena.get('labels') or []):
        raise SystemExit('%s: %d labels declarados, %d en el config' % (tid, nlab, len(escena.get('labels') or [])))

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
      "constraints": CONSTRAINTS, "fixedElements": fijos, "motion": mov,
      "relatedTemplates": parecidas,
    })

json.dump({"schemaVersion": 1, "catalogId": "cipher-visuals", "catalogVersion": "tanda-005",
           "templates": entradas},
          io.open(os.path.join('metadata', 'indice-plantillas.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)

nh = sum(len(e['imageSlots']) for e in entradas)
ni = sum(len(e['iconSlots']) for e in entradas)
oblig = sum(1 for e in entradas for s in e['imageSlots'] if s['required'])
sin_hueco = [e['id'] for e in entradas if not e['imageSlots']]
print('plantillas: %d · huecos de imagen: %d (obligatorios: %d) · ranuras de icono: %d'
      % (len(entradas), nh, oblig, ni))
print('sin hueco: %s' % (', '.join(sin_hueco) if sin_hueco else 'ninguna'))
for p, s in shas.items():
    print('  %s  sha %s' % (p, s[:16]))
