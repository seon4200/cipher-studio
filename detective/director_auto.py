# DIRECTOR AUTOMATICO (P3). De un audio (y su guion, si lo hay) a escenas por capas, sin decisiones a mano.
#   1. El CODIGO parte el guion en escenas de 2-7 s con los tiempos de Whisper.
#   2. DeepSeek (como en CIPHER) decide capitulos, receta, palabras del rotulo, palabra clave y que buscar.
#   3. El CODIGO valida (palabras que no estan en la voz, recetas repetidas seguidas, cifras sin numero...)
#      y expande cada receta en capas con posiciones fijas: la IA no coloca nada.
# Uso: python director_auto.py --proyecto=<carpeta> [--sin-guion] [--nombre=AUTO]
#      -> <carpeta>/escenas-AUTO.json y <carpeta>/material.json
import os, sys, json, re, difflib, unicodedata, urllib.request, random

CODIGO = os.path.dirname(os.path.abspath(__file__))
PROY = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--proyecto=')), CODIGO)
NOMBRE = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--nombre=')), 'AUTO')
sys.path.insert(0, CODIGO)
from reglas_transicion import asignar_transiciones
import recetas2 as R2      # los 40 planos sacados de los dos videos de referencia (19-11-2026); de momento solo en vertical

# FORMATO (18-11-2026): horizontal 1920x1080 (el de siempre) o vertical 1080x1920 para TikTok/Reels/Shorts.
FORMATO = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--formato=')), 'horizontal')
VERTICAL = FORMATO == 'vertical'
W, H = (1080, 1920) if VERTICAL else (1920, 1080)
# En vertical se compone centrado en 497 y no en 540: la columna de botones de la app tapa la derecha
# (margenes medidos sobre capturas: cabecera 170, pie 420, botones 150, izquierda 65).
CX = 497 if VERTICAL else 960
# DONDE VA CADA COSA en cada receta. Los horizontales son los numeros de siempre (no cambia nada);
# los verticales reparten hacia abajo lo que en horizontal iba a lo ancho, dentro de y 170-1500.
_HOR = dict(rec_x1d=1560, rec_x1i=360, rec_x2d=380, rec_x2i=1560, rec_y=1090, rec_a1=520, rec_a2=380,
            tarjeta_y=540, rot_x=110, rot_y=860, rot_cu=80, frase_y=520,
            cif_y=440, cif_cu=230, cif_ty=760, cif_tcu=64,
            anio_cu=520, anio_y=500, anio_ty=470, anio_an=820, anio_al=520, anio_txy=900, anio_txcu=76,
            lin_x0=360, lin_x1=1560, lin_y=560, lin_cu=80, lin_ty=820, lin_tcu=70,
            tach_ty=320, tach_y=560, tach_cu=96, tach_max=1500,
            tres=[(400, 470), (960, 470), (1520, 470)], tres_an=470, tres_al=320, tres_ty=880, tres_tcu=60,
            preg_y=430, preg_ty=850, pincel_y=520,
            cad_ty=870, rej_area=[200, 130, 1720, 780], rej_f=3, rej_c=7, rej_ty=900, rej_cu=90,
            tiras_y=440, tiras_paso=130,
            tablero={2: [(640, 440), (1300, 470)], 3: [(470, 420), (960, 560), (1450, 410)],
                     4: [(420, 360), (860, 580), (1300, 380), (1580, 680)]}, tab_ty=990, tab_cu=58,
            ret=(520, 520, 500, 620), ret_tx=1250, ret_ty=540, ret_cu=72,
            # --- planos nuevos (18-11-2026, planos.py) ---
            fam_c=(560, 470, 400, 400), fam_s=[(1150, 300), (1500, 300), (1150, 660), (1500, 660)], fam_l=240, fam_ty=990,
            fic=(560, 500, 460, 580), fic_cargo=(440, 150), fic_tx=1320, fic_ty=540, fic_cu=72,
            con_doc=(600, 520, 560, 700), con_sello=(690, 720, 400), con_tx=1340, con_ty=520,
            men=(960, 480, 1200), men_cu=64,
            esc=(420, 800, 1080, 500), esc_ty=960,
            cal=(880, 450, 900), cal_ty=930, cal_foto=(1640, 330, 250, 250),
            car=(620, 540, 640), car_tx=1340, car_ty=540,
            cie_area=[200, 120, 1720, 800], cie_ty=960,
            hoja_t=(170, 250), hoja_cu=170, hoja_foto=(1320, 600, 720, 520),
            reg=(640, 560, 780), reg_foto=(1420, 380, 320, 320), reg_tx=1400, reg_ty=800, reg_cu=60,
            cas=(640, 560, 780), cas_tx=1400, cas_ty=540,
            sel_foto=(640, 520, 780, 560), sel=(640, 640, 600), sel_tx=1420, sel_ty=540,
            tele=(960, 440, 1100, 620), tele_ty=930,
            cita=(760, 540, 1040), cita_foto=(1520, 380, 300, 300), cita_cu=68,
            mon=(500, 960, 560, 700), mon_cont=(1380, 400, 150), mon_tx=1380, mon_ty=640)
_VER = dict(rec_x1d=740, rec_x1i=260, rec_x2d=250, rec_x2i=740, rec_y=1560, rec_a1=440, rec_a2=320,
            tarjeta_y=860, rot_x=85, rot_y=1300, rot_cu=72, frase_y=880,
            cif_y=700, cif_cu=210, cif_ty=1000, cif_tcu=60,
            anio_cu=400, anio_y=350, anio_ty=760, anio_an=640, anio_al=640, anio_txy=1240, anio_txcu=70,
            lin_x0=170, lin_x1=830, lin_y=820, lin_cu=72, lin_ty=1100, lin_tcu=64,
            tach_ty=600, tach_y=880, tach_cu=86, tach_max=820,
            tres=[(CX - 70, 420), (CX + 70, 760), (CX - 70, 1100)], tres_an=420, tres_al=250, tres_ty=1400, tres_tcu=56,
            preg_y=700, preg_ty=1180, pincel_y=880,
            cad_ty=1400, rej_area=[100, 250, 900, 1150], rej_f=6, rej_c=4, rej_ty=1330, rej_cu=80,
            tiras_y=720, tiras_paso=150,
            # la ultima nota queda en y <= 1255 para no pisar el rotulo de abajo (1400, hasta 4 lineas)
            tablero={2: [(330, 560), (670, 920)], 3: [(320, 420), (680, 700), (330, 990)],
                     4: [(300, 360), (690, 530), (310, 820), (690, 990)]}, tab_ty=1400, tab_cu=54,
            ret=(CX, 720, 560, 700), ret_tx=CX, ret_ty=1260, ret_cu=66,
            # --- planos nuevos (18-11-2026, planos.py): todo entre y 170 y 1500, centrado en 497 ---
            fam_c=(CX, 480, 380, 380), fam_s=[(250, 900), (744, 900), (250, 1190), (744, 1190)], fam_l=230, fam_ty=1420,
            fic=(CX, 700, 520, 640), fic_cargo=(CX - 130, 348), fic_tx=CX, fic_ty=1270, fic_cu=64,
            con_doc=(CX, 740, 620, 780), con_sello=(CX + 110, 980, 420), con_tx=CX, con_ty=1330,
            men=(CX, 760, 850), men_cu=58,
            esc=(150, 1160, 700, 560), esc_ty=1310,
            cal=(CX, 780, 800), cal_ty=1300, cal_foto=(770, 400, 230, 230),
            car=(CX, 780, 660), car_tx=CX, car_ty=1310,
            cie_area=[90, 230, 905, 1250], cie_ty=1380,
            hoja_t=(110, 330), hoja_cu=150, hoja_foto=(CX, 900, 660, 540),
            reg=(CX, 820, 760), reg_foto=(770, 400, 230, 230), reg_tx=CX, reg_ty=1330, reg_cu=58,
            cas=(CX, 800, 760), cas_tx=CX, cas_ty=1330,
            sel_foto=(CX, 740, 700, 760), sel=(CX, 920, 620), sel_tx=CX, sel_ty=1330,
            tele=(CX, 720, 860, 540), tele_ty=1190,
            cita=(CX, 880, 830), cita_foto=(770, 400, 230, 230), cita_cu=70,
            mon=(CX, 1400, 520, 700), mon_cont=(CX, 380, 170), mon_tx=CX, mon_ty=560)
P = _VER if VERTICAL else _HOR
BLANCO, GRIS, ROJO, ROJO_P, AMAR = [255, 255, 255], [225, 225, 225], [226, 24, 36], [235, 80, 80], [255, 214, 40]
CREMA_R, CREMA_T = [190, 50, 50], [60, 50, 50]
RECETAS_MEDIA = ('rotulo', 'frase', 'cifra', 'tachado', 'pregunta', 'pincel')
# Los planos nuevos (18-11-2026). Los de RECETAS_FOTO necesitan una imagen propia: sin ella no se hacen.
RECETAS_NUEVAS = ('familia', 'ficha', 'contrato', 'mensaje', 'escalera', 'calendario', 'carpeta', 'cierre', 'hoja',
                  'registro', 'casillas', 'sello', 'tele', 'cita', 'monton')
RECETAS_FOTO = ('sello', 'tele')
PIELES = ('cine', 'pizarra', 'crema', 'drama', 'corcho', 'expediente', 'expediente-azul', 'expediente-carton', 'expediente-mostaza')
DURO = re.compile(r'pedofil|trafic|abus|masacre|violac|guerra|asesin', re.I)
SENSIBLE = re.compile(r'pedofil|trafic|abus|masacre|violac|delito|crimen|guerra|asesin', re.I)


def norm(s):
    s = unicodedata.normalize('NFD', s.lower())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9%]', '', s)


def env():
    K = {}
    # las claves son las de CIPHER: su .env llega con --env= (crear.py lo pasa)
    for ruta in [a.split('=', 1)[1] for a in sys.argv if a.startswith('--env=')][:1]:
        for l in open(ruta, encoding='utf-8', errors='ignore'):
            if '=' in l and not l.startswith('#'):
                a, b = l.strip().split('=', 1)
                K[a] = b.strip().strip('"')
    return K


# ------------------------------------------------------------------ 1. palabras con tiempo
def palabras_whisper():
    j = json.load(open(os.path.join(PROY, 'transcripcion.json'), encoding='utf-8'))
    return [(w['word'].strip(), float(w['start']), float(w['end'])) for s in j['segments'] for w in s['words']]


def alinear(guion, wh):
    """Pone a cada palabra del guion el tiempo de la palabra que oyo Whisper (la voz lleva el texto del
    guion; Whisper se equivoca con cifras y nombres). Las que no casan se reparten entre sus vecinas."""
    toks = guion.split()
    a = [norm(t) for t in toks]
    b = [norm(w[0]) for w in wh]
    t = [None] * len(toks)
    for blk in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(blk.size):
            t[blk.a + k] = wh[blk.b + k][1]
    conocidos = [i for i, x in enumerate(t) if x is not None]
    for i in range(len(t)):
        if t[i] is None:
            antes = max([k for k in conocidos if k < i], default=None)
            despues = min([k for k in conocidos if k > i], default=None)
            ta = t[antes] if antes is not None else 0.0
            tb = t[despues] if despues is not None else wh[-1][2]
            ia = antes if antes is not None else -1
            ib = despues if despues is not None else len(t)
            t[i] = ta + (tb - ta) * (i - ia) / (ib - ia)
    return list(zip(toks, t))


def partir_escenas(tok, dur):
    """Frases por puntuacion; una escena dura 2-7 s: se juntan frases cortas y se parten las largas."""
    frases, actual = [], []
    for w, t in tok:
        actual.append((w, t))
        if re.search(r'[.?!]["»)]?$', w):
            frases.append(actual)
            actual = []
    if actual:
        frases.append(actual)

    def d(fr, sig):
        return (sig[0][1] if sig else dur) - fr[0][1]

    trozos = []
    for i, fr in enumerate(frases):
        sig = frases[i + 1] if i + 1 < len(frases) else None
        if d(fr, sig) > 7.5 and len(fr) > 8:
            comas = [k for k, (w, _) in enumerate(fr[:-1]) if w.endswith(',') and 3 <= k < len(fr) - 3]
            k = min(comas, key=lambda k: abs(k - len(fr) / 2)) + 1 if comas else len(fr) // 2
            trozos += [fr[:k], fr[k:]]
        else:
            trozos.append(fr)
    escenas, cur = [], []
    for i, fr in enumerate(trozos):
        cur += fr
        sig = trozos[i + 1] if i + 1 < len(trozos) else None
        if d(cur, sig) >= 2.2 or sig is None:
            escenas.append(cur)
            cur = []
    out = []
    for i, ws in enumerate(escenas):
        ini = 0.0 if i == 0 else max(0.0, ws[0][1] - 0.08)
        out.append(dict(id=f'S{i + 1:02d}', inicio=round(ini, 3), palabras=ws, texto=' '.join(w for w, _ in ws)))
    for a, b in zip(out, out[1:]):
        a['fin'] = b['inicio']
    out[-1]['fin'] = round(dur, 3)
    return out


# ------------------------------------------------------------------ 2. DeepSeek decide
CATALOGO = """RECETAS (elige UNA por escena):
- tarjeta: frase fuerte, pregunta o giro. Texto grande sobre fondo liso. Usala con moderacion (como mucho 1 de cada 4 escenas).
- rotulo: frase descriptiva sobre un VIDEO de fondo; el texto va en una caja roja abajo a la izquierda.
- frase: frase con una palabra clave, sobre un VIDEO de fondo oscurecido; texto grande centrado.
- cifra: la frase dice un NUMERO o cantidad. Un contador sube hasta la cifra. Obligatorio "cifra".
- anio: la frase dice un AÑO concreto. Año gigante detras de una foto. Obligatorio "anio".
- linea: la frase compara dos momentos o fechas. Linea de tiempo con dos marcas. Obligatorio "marcas" (2 textos cortos).
- tachado: la frase NIEGA algo ("no es X", "no porque..."). Lo negado aparece y se tacha. Obligatorio "tachar" (2-5 palabras de la voz).
- tres: la frase enumera TRES cosas. Tres tarjetas con foto y etiqueta. Obligatorio "tarjetas" con 3 elementos.
- pregunta: algo desconocido o misterioso. La imagen se pixela y sale un signo de interrogacion.
- pincel: una instruccion o una idea que hay que subrayar. Las palabras clave llevan una pincelada.
- cadena: un proceso o una causa que lleva a otra. Tarjetas unidas por una linea. Obligatorio "tarjetas" (3 o 4).
- rejilla: algo que se multiplica o se repite muchas veces. Una foto copiada en rejilla. Obligatorio "tarjetas" (1).
- tiras: dos afirmaciones cortas y tajantes. Tiras de papel.
- retrato: aparece una persona con nombre propio. Obligatorio "tarjetas" (1, la persona).
- tablero: conectar personas, empresas, documentos o pistas. 2 a 4 fotos clavadas en un corcho, unidas por hilo rojo, con notas a mano. Obligatorio "tarjetas" (2 a 4, cada una con "etiqueta").
- familia: una persona y los que la rodean (familiares, socios, cargos de confianza). Su foto grande en el centro y las demas alrededor, unidas por hilo. Obligatorio "tarjetas" (3 a 5; la PRIMERA es la persona central; cada una con "etiqueta": apellido o parentesco).
- ficha: presentar a UNA persona con nombre propio. Foto clavada con su apellido en banda roja y su cargo. Obligatorio "tarjetas" (1, con "etiqueta" = apellido) y "cargo" (2 a 4 palabras de la voz).
- contrato: un contrato, un documento firmado, una ley o un papel oficial. Una hoja con un sello encima. Obligatorio "sello" (1 a 3 palabras de la voz).
- carpeta: un caso, una investigacion, una acusacion o un delito. Carpeta de expediente con el asunto, rodeado con un circulo rojo. Obligatorio "sello" (1 a 3 palabras de la voz: el asunto).
- sello: un veredicto tajante sobre algo (aprobado, falso, cerrado, culpable). Un sello de tinta cae sobre la imagen. Obligatorio "sello" (1 a 3 palabras de la voz) y "fondo".
- mensaje: alguien escribio o publico algo (un tuit, un mensaje, un comunicado). Tarjeta oscura con la frase. "lineas" es lo que escribio; "autor" su nombre si la voz lo dice.
- cita: una frase textual que alguien dijo. Papel con comillas. "lineas" es la cita; "autor" su nombre si la voz lo dice; "tarjetas" (1, la persona) solo si la voz la nombra.
- tele: lo dijo o se vio en television, en una entrevista o en un video. La imagen dentro de una pantalla. Obligatorio "fondo".
- escalera: un ascenso, una subida de cargo o de precio paso a paso. Obligatorio "marcas" (2 textos cortos: de donde sale y adonde llega).
- calendario: pasan dias o semanas (un plazo, una espera, una cuenta atras). Dias que se tachan. Obligatorio "cifra" con "valor" = numero de dias (de 2 a 31).
- registro: datos concretos de algo (un nombre, una fecha, una cantidad, un lugar). Ficha de registro con sus lineas. Obligatorio "campos" (2 a 4 textos cortos con palabras de la voz).
- casillas: cosas que se exigen, se cumplen o se enumeran. Casillas que se van marcando. Obligatorio "campos" (2 a 4 textos cortos con palabras de la voz).
- monton: una cantidad de DINERO. Un monton de billetes que crece mientras sube la cifra. Obligatorio "cifra".
- hoja: abre un bloque nuevo con el titulo del tema en grande. "lineas" es el titulo (1 a 3 palabras).
- cierre: SOLO en la ultima escena. El tablero entero visto de lejos, con las fotos del video y una ficha con un signo de interrogacion."""
if VERTICAL:
    CATALOGO = CATALOGO.replace('abajo a la izquierda', 'abajo').replace('Tres tarjetas con foto', 'Tres tarjetas con foto, una debajo de otra')
    CATALOGO += chr(10) + R2.lineas_catalogo()
RECETAS_2 = tuple(R2.RECETAS) if VERTICAL else ()

REGLAS = """REGLAS:
1. "lineas": 1 a 3 lineas, maximo 6 palabras cada una (en vertical, maximo 3), con palabras EXACTAS de la voz de esa escena y en su orden. Mayusculas.
2. "clave": 1 o 2 palabras de las lineas, las mas fuertes.
3. Nunca la misma receta en dos escenas seguidas. Usa al menos 12 recetas distintas en el video: cuanta mas variedad, mejor.
4. "capitulos": 3 a 5 bloques por tema; pieles: cine (cinematico, rojo), pizarra (gris, explicativo), crema (papel, datos y prensa), drama (oscuro, final o reflexion), corcho (tablero de detective con pistas), expediente (hoja cuadriculada sobre una mesa: dinero, contratos, registros y datos; tambien expediente-azul, expediente-carton y expediente-mostaza para cambiar de hoja).
13. "sello", "cargo", "campos", "marcas" y "autor" llevan SOLO palabras de la voz de esa escena.
5. "fondo": para rotulo, frase, cifra, tachado, pregunta y pincel, un VIDEO de stock concreto (en ingles, 2-5 palabras) que muestre lo que se dice.
6. "recortes": 1 o 2 objetos o personas CONCRETOS que se puedan fotografiar sobre fondo blanco (en ingles, 1-3 palabras: "brain model", "notebook", "running shoe"). Nada abstracto.
7. "tarjetas": fotos de stock concretas (en ingles) con "etiqueta" corta en español (palabras de la voz).
8. "cifra": {"valor": numero pequeño (menos de 100000), "sufijo": la magnitud en texto (" MIL MILLONES", " %", " AÑOS"), "palabra": la primera palabra de la voz que dice el numero}.
9. "que": para cada fondo, recorte y tarjeta, una descripcion corta en español de lo que debe verse (sirve para verificar la foto).
10. "enfasis": en las tarjetas de frase fuerte, la palabra donde va el golpe.
11. PERSONAS REALES: una persona solo sale si la voz la NOMBRA en esa escena (salvo el PROTAGONISTA, si lo hay). Marca esas tarjetas con "persona": true y pon su nombre completo en "en" (por ejemplo "Jensen Huang portrait").
12. ACUSACIONES: en escenas que hablan de delitos, pedofilia, trafico, abusos, masacres o guerras, NUNCA pongas la cara de una persona concreta si la voz no la acusa por su nombre. Usa documentos tachados, carpetas de archivo, siluetas, edificios o mapas."""


if VERTICAL:
    REGLAS += """
14. "etiquetas": de 1 a 4 textos MUY cortos (1 a 3 palabras) con palabras EXACTAS de la voz de esa escena: nombres, cargos, lugares o datos. Los usan las bandas, las placas, las pildoras y las casillas. Como el resto de rotulos: solo palabras de la voz.
15. "iconos": 1 o 2 nombres de icono en ingles, como en la libreria lucide (building, landmark, lock, users, file-text, banknote, shield, gavel, plane, cpu, globe, scale, handshake, briefcase...), que aludan a lo que se dice. El icono ACOMPAÑA en una tarjeta pequeña: nunca sustituye a la foto.
16. Los planos del tablero y del expediente (promesa, cargo, senalado, vinculo, vecinas, lamina, declaracion, archivo, pareja, entidad...) llevan FOTOS en "tarjetas", no video de fondo.
17. REPARTO: hay DOS familias de recetas, las de siempre (de "tarjeta" a "cierre") y las del tablero y el expediente (de "promesa" en adelante). En este video, AL MENOS LA MITAD de las escenas llevan una receta del tablero o del expediente. Antes de poner frase, tachado, tiras, tarjeta, rotulo, pincel, pregunta, cifra o tablero, mira si la escena encaja en una de ellas y, si encaja, usa esa: sin imagen -> bandas, golpe, nudo, partes, portada, apunte, duda, incognita, veredicto, pasos, norma; con una foto -> promesa, cargo, senalado, sede, prueba, archivo, cartel, declaracion, hemeroteca; con dos o tres -> vinculo, careo, pareja, lamina, pista, recuento; una cifra -> cuenta, pagos, papeles, plazo. Ninguna receta mas de 2 veces en todo el video."""
ESTILO = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--estilo=')), '')
IDENTIDAD = {'detective': """IDENTIDAD DEL VIDEO: estilo DETECTIVE, como una investigacion. Al menos la mitad de las escenas van en capitulos de piel corcho.
Usa la receta tablero a menudo (nunca dos seguidas) para conectar personas, empresas, documentos y pistas. Alterna con tachado, pregunta, cifra y frase.
Y usa los planos de investigacion cuando la frase lo pida: familia y ficha para las personas; carpeta, contrato, sello y registro para los papeles; calendario y escalera para el tiempo y los ascensos; mensaje, cita y tele para lo que alguien dijo; casillas para lo que se enumera; monton para el dinero. Un bloque de dinero, contratos o datos va en piel expediente. La ultima escena puede ser cierre.""" + ("""
En el TABLERO (piel corcho) alterna tambien: promesa para abrir un tema con su foto; cargo, senalado y sede para presentar a alguien o algo; vinculo, vecinas, careo y recuento cuando hay dos o tres; firmante, firma y papeles para contratos; hemeroteca para un año; plazo para unos dias; ascenso para un nombramiento; pista y prueba para datos sobre una foto; incognita para una pregunta; bandas, nudo y golpe cuando no hay imagen.
En el EXPEDIENTE (piel expediente y sus hojas de color) usa: portada para abrir el bloque; lamina, archivo y pareja para las fotos; declaracion para lo que alguien dijo; norma, partes y apunte para lo que se explica; cuenta y pagos para las cifras; entidad para una empresa o institucion; cartel para lo que falta; duda para la pregunta que queda. La ultima escena puede ser remate.""" if VERTICAL else '')}


def contexto():
    """REGLA DEL PROTAGONISTA (CEO, 14-11): si el proyecto trae contexto.json, el video no lo nombra una vez y lo
    olvida: el protagonista y su empresa vuelven en las escenas que hablan de ellos aunque digan «el CEO», «su», «la empresa»."""
    ruta = os.path.join(PROY, 'contexto.json')
    if not os.path.exists(ruta):
        return {}, ''
    c = json.load(open(ruta, encoding='utf-8'))
    if not c.get('protagonista'):     # el guion no trata de una persona concreta: sin regla del protagonista
        return {}, ''
    caso = '; '.join(f'"{x["en"]}" ({x["que"]})' for x in c.get('caso', []))
    txt = f"""PROTAGONISTA: {c['protagonista']} ({c.get('empresa', '')}).
- Las escenas que hablan de el o de su empresa AUNQUE NO LOS NOMBREN (el CEO, su, sus amantes, la empresa, el mercado, la compañía) llevan una foto suya o de su empresa: en tarjetas, tablero, rejilla o como fondo. Al menos 1 de cada 2 escenas del primer bloque.
- Sus fotos: "en" = "{c['protagonista']} ..." con "persona": true (keynote, portrait, on stage, press). Las de la empresa: {', '.join(c.get('imagenes_empresa', []))}.
- La foto del caso ({caso}) va en 1 o 2 escenas que hablen de la infidelidad o del escandalo, como tarjeta con "persona": true y su "etiqueta".
- Esto NO cambia la regla 12: en escenas de delitos ajenos a el (guerras, trafico, pedofilia) no sale su cara."""
    return c, txt


def preguntar_deepseek(escenas, K):
    lista = '\n'.join(f'{e["id"]} ({e["fin"] - e["inicio"]:.1f} s): {e["texto"]}' for e in escenas)
    prompt = f"""Eres el director de un video documental narrado, estilo cinematografico, {'en VERTICAL (9:16, para movil): los rotulos son cortos' if VERTICAL else 'en horizontal'}.
Te doy la narracion partida en escenas. Decide para cada escena como se ve.

{CATALOGO}

{REGLAS}

{IDENTIDAD.get(ESTILO, '')}

{contexto()[1]}

ESCENAS:
{lista}

Responde SOLO con JSON (sin explicaciones), con esta forma:
{{"capitulos": [{{"desde": "S01", "piel": "cine", "tema": "..."}}],
  "escenas": [{{"id": "S01", "receta": "...", "lineas": ["..."], "clave": ["..."],
               "fondo": {{"en": "...", "que": "..."}}, "recortes": [{{"en": "...", "que": "..."}}],
               "tarjetas": [{{"en": "...", "que": "...", "etiqueta": "..."}}],
               "cifra": {{"valor": 0, "sufijo": "", "palabra": ""}}, "anio": "", "marcas": ["", ""], "tachar": [""], "enfasis": "",
               "etiquetas": ["", ""], "iconos": [""], "sello": "", "cuenta": {{"n": 2, "que": ""}}, "periodo": ""}}]}}
Incluye solo los campos que use cada receta (fondo y recortes casi siempre)."""
    # A veces devuelve un JSON mal cerrado (le falta una llave): se vuelve a pedir, con menos temperatura.
    ultimo_error = None
    for intento, temp in enumerate((0.6, 0.3, 0.2)):
        cuerpo = {'model': 'deepseek-chat', 'max_tokens': 8000, 'temperature': temp,
                  'messages': [{'role': 'user', 'content': prompt}]}
        req = urllib.request.Request('https://api.deepseek.com/chat/completions', data=json.dumps(cuerpo).encode(),
                                     headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + K['DEEPSEEK_API_KEY']})
        r = json.loads(urllib.request.urlopen(req, timeout=300).read())
        texto = r['choices'][0]['message']['content']
        texto = re.sub(r'^```(json)?|```$', '', texto.strip(), flags=re.M).strip()
        open(os.path.join(PROY, 'revision', f'director-{NOMBRE}-respuesta-{intento + 1}.json'), 'w', encoding='utf-8').write(texto)
        try:
            return json.loads(re.sub(r',\s*([}\]])', r'', texto)), dict(r.get('usage', {}), intentos=intento + 1)
        except json.JSONDecodeError as e:
            ultimo_error = e
            print(f'  respuesta {intento + 1} con JSON roto ({e.msg}, carácter {e.pos}) -> se vuelve a pedir')
    raise ultimo_error


# ------------------------------------------------------------------ 3. validar
def partir_para_vertical(lineas, maximo=16, tope=4):
    """REGLA VERTICAL: en 1080 de ancho una linea de mas de ~16 letras no cabe a buen tamaño. Se parte por
    palabras (sin cambiar ni el orden ni las palabras) y se queda en 4 lineas como mucho.

    NO SE TIRA NINGUNA PALABRA (20-11-2026). Lo que no cabia en las 4 lineas se cortaba: «PENSAMIENTO CRITICO PARA
    USAR INTELIGENCIA» perdia «ARTIFICIAL» (67 de 4.853 titulares reales). Si no cabe, se junta todo y las lineas
    se ensanchan hasta que cabe; el motor ya encoge la letra de un rotulo que no entra a lo ancho."""
    def partir(ls, ancho):
        out = []
        for l in ls:
            actual = ''
            for w in l.split():
                if actual and len(actual) + 1 + len(w) > ancho:
                    out.append(actual)
                    actual = w
                else:
                    actual = (actual + ' ' + w).strip()
            if actual:
                out.append(actual)
        return out
    out = partir(lineas, maximo)
    todo, ancho = [' '.join(' '.join(lineas).split())], maximo
    while len(out) > tope and ancho < 80:
        ancho += 1
        out = partir(todo, ancho)
    return out[:tope]


# REGLA (20-11-2026, primer video vertical de Crear IA): UN ROTULO NO ACABA COLGANDO DE UNA PALABRA DE ENLACE.
# El recorte a siete palabras por linea (y el titular de reserva: las seis primeras de la voz) dejaba finales como
# «COMPARTELA Y» o «¿UN DELITO? A». Se quitan del final las de enlace, nunca una con «?», «!» o tilde («QUE» si,
# «QUÉ» no), y siempre quedan al menos dos palabras.
COLA_ROTULO = {'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'e', 'o', 'u', 'a', 'al', 'en', 'con', 'por',
               'para', 'su', 'sus', 'tu', 'tus', 'mi', 'mis', 'que'}


def sin_cola(lineas, cola=COLA_ROTULO):
    out = [l.split() for l in lineas]
    while out and sum(len(x) for x in out) > 2:
        if not out[-1]:
            out.pop()
            continue
        w = out[-1][-1]
        if norm(w) in cola and not re.search('[?!áéíóúÁÉÍÓÚ]', w):
            out[-1].pop()
        else:
            break
    out = [' '.join(x) for x in out if x]
    if out:
        out[-1] = out[-1].rstrip(',;:')
    return out or lineas


def validar(dec, escenas):
    avisos = []
    por_id = {d.get('id'): d for d in dec.get('escenas', [])}
    salida, previa = [], None
    for e in escenas:
        d = dict(por_id.get(e['id']) or {})
        voz = [norm(w) for w, _ in e['palabras']]
        r = d.get('receta', 'frase')
        if r not in ('tarjeta', 'rotulo', 'frase', 'cifra', 'anio', 'linea', 'tachado', 'tres', 'pregunta', 'pincel',
                     'cadena', 'rejilla', 'tiras', 'retrato', 'tablero') + RECETAS_NUEVAS + RECETAS_2:
            avisos.append(f"{e['id']}: receta desconocida «{r}» -> frase")
            r = 'frase'
        lineas = [l for l in d.get('lineas', []) if l.strip()][:3]
        # REGLA (20-11-2026): SI SE CAE UNA LINEA DE EN MEDIO, lo que queda a los dos lados ya no es una frase
        # («SER INFIEL, ¿UN DELITO?» + «A LA EMPRESA», sin «EL ESCANDALO SALPICA»): se queda el tramo seguido mas largo.
        tramos, tramo = [], []
        for l in lineas:
            ws = [norm(x) for x in l.split()]
            if ws and all(x in voz for x in ws if x):
                tramo.append(' '.join(l.split()[:7]).upper())
            else:
                avisos.append(f"{e['id']}: la linea «{l}» no son palabras de la voz -> fuera")
                if tramo:
                    tramos.append(tramo)
                tramo = []
        if tramo:
            tramos.append(tramo)
        buenas = max(tramos, key=lambda t: sum(len(x.split()) for x in t)) if tramos else []
        if not buenas:
            buenas = [' '.join(w for w, _ in e['palabras'][:6]).upper()]
        buenas = sin_cola(buenas)
        if VERTICAL:
            buenas = partir_para_vertical(buenas)
        d['lineas'] = buenas
        todas = [norm(x) for l in buenas for x in l.split()]
        d['clave'] = [c.upper() for c in d.get('clave', []) if norm(c) in todas][:2]
        if r == 'cifra' and not (isinstance(d.get('cifra'), dict) and isinstance(d['cifra'].get('valor'), (int, float))):
            avisos.append(f"{e['id']}: cifra sin numero -> frase"); r = 'frase'
        if r == 'anio' and not re.fullmatch(r'\d{3,4}', str(d.get('anio', ''))):
            avisos.append(f"{e['id']}: año sin año -> frase"); r = 'frase'
        if r == 'linea' and len([m for m in d.get('marcas', []) if m]) < 2:
            avisos.append(f"{e['id']}: linea sin dos marcas -> frase"); r = 'frase'
        if r in ('tres', 'cadena') and len(d.get('tarjetas', [])) < 3:
            avisos.append(f"{e['id']}: {r} con menos de 3 tarjetas -> frase"); r = 'frase'
        if r == 'tablero' and len(d.get('tarjetas', [])) < 2:
            avisos.append(f"{e['id']}: tablero con menos de 2 fotos -> frase"); r = 'frase'
        # REGLA de personas y acusaciones: ninguna cara concreta en una escena de delitos si la voz no la nombra
        if SENSIBLE.search(e['texto']):
            for x in d.get('tarjetas', []):
                nombre = norm(x.get('en', '').replace('portrait', ''))
                nombrada = bool(nombre) and any(norm(p) in nombre for p in e['texto'].split() if len(norm(p)) > 3 and p[:1].isupper())
                prota = norm(contexto()[0].get('protagonista', '')) or '@@'
                # el protagonista puede salir cuando «delito» habla de EL (su infidelidad); nunca junto a guerras, trafico o pedofilia
                if x.get('persona') and prota in nombre and not DURO.search(e['texto']):
                    continue
                if x.get('persona') and not nombrada:
                    avisos.append(f"{e['id']}: escena de acusaciones con una cara ({x.get('en')}) -> documento tachado")
                    x.update(en='redacted classified documents', que='documentos clasificados con partes tachadas', persona=False)
        # REGLA: en escenas de infidelidad o escandalo, la gente de stock va en silueta (un modelo de banco de
        # fotos no puede quedar como «la amante»; la licencia de Pexels prohibe dejar mal a personas reconocibles)
        if re.search(r'infiel|amante|sexo|escand|escánd', e['texto'], re.I):
            for x in d.get('tarjetas', []) + d.get('recortes', []):
                if not x.get('persona') and re.search(r'wom[ae]n|m[ae]n|couple|people|person|portrait|lover', x.get('en', ''), re.I):
                    avisos.append(f"{e['id']}: personas de stock en escena de escándalo ({x['en']}) -> silueta")
                    x['en'] = x['en'] + ' silhouette backlit'
                    x['que'] = 'silueta a contraluz, sin cara reconocible'
        if r in ('rejilla', 'retrato') and not d.get('tarjetas'):
            avisos.append(f"{e['id']}: {r} sin foto -> frase"); r = 'frase'
        # ---- los planos nuevos (18-11): lo que les falte los devuelve a una receta que si se puede hacer ----
        def de_la_voz(txt, tope=4):
            """Solo las palabras que la voz dice en esta escena (la IA no inventa rotulos)."""
            if isinstance(txt, (list, tuple)):      # la IA manda a veces una lista: «['escándalo']» salía con corchetes
                txt = ' '.join(str(x) for x in txt)
            ws = [re.sub(r'[^\w%áéíóúüñÁÉÍÓÚÜÑ]+', '', w) for w in str(txt or '').replace('\n', ' ').split()]
            ws = [w for w in ws if norm(w) and norm(w) in voz]
            return ' '.join(ws[:tope]).upper()
        if r in ('contrato', 'carpeta', 'sello') or (r in RECETAS_2 and d.get('sello')):
            # EL SELLO, ENTERO O NADA. La IA pidio «SIN EFECTO» y la voz solo decia «sin»: salia un sello «SIN».
            # Si alguna de sus palabras no esta en la voz, el sello es la palabra clave de la escena (que si lo
            # esta), y si no hay clave, la palabra mas larga del rotulo.
            pedido = d.get('sello')
            pedido = ' '.join(str(x) for x in pedido) if isinstance(pedido, (list, tuple)) else str(pedido or '')
            n_pedido = len([w for w in pedido.split() if norm(w)])
            limpio = de_la_voz(pedido)
            if not limpio or len(limpio.split()) < min(n_pedido, 4):
                largas = sorted((w for l in buenas for w in l.split() if len(norm(w)) > 4), key=lambda w: -len(norm(w)))
                nuevo = ' '.join(d['clave'][:2]) or (largas[0] if largas else buenas[0].split()[0])
                avisos.append(f"{e['id']}: el sello «{pedido}» no son palabras de la voz -> «{nuevo}»")
                limpio = nuevo
            d['sello'] = limpio
        if r == 'ficha':
            d['cargo'] = de_la_voz(d.get('cargo'), 6)
        if r in ('mensaje', 'cita'):
            d['autor'] = de_la_voz(d.get('autor'), 3)
        if r in ('registro', 'casillas'):
            d['campos'] = [c for c in (de_la_voz(x, 5) for x in (d.get('campos') or [])[:5]) if c][:4]
            if len(d['campos']) < 2:
                avisos.append(f"{e['id']}: {r} con menos de 2 campos de la voz -> frase"); r = 'frase'
        if r in ('escalera', 'ascenso'):
            d['marcas'] = [m for m in (de_la_voz(x, 3) for x in (d.get('marcas') or [])[:2]) if m]
            if len(d['marcas']) < 2:
                avisos.append(f"{e['id']}: {r} sin sus dos marcas -> frase"); r = 'frase'
        # ---- los planos de los videos de referencia (19-11): las etiquetas, solo palabras de la voz; y si a la
        # escena le falta algo que el plano necesita (una foto, una cifra...), vuelve a una receta que si se puede hacer
        if r in RECETAS_2:
            if d.get('etiquetas'):
                d['etiquetas'] = [x for x in (de_la_voz(v, 4) for v in d['etiquetas'][:5]) if x][:4]
            if isinstance(d.get('cuenta'), dict):
                d['cuenta']['que'] = de_la_voz(d['cuenta'].get('que'), 2)
            if d.get('autor'):
                d['autor'] = de_la_voz(d.get('autor'), 3)
            if not d.get('tarjetas') and (d.get('fondo') or {}).get('en') and R2.RECETAS[r]['fotos'][0] == 1:
                d['tarjetas'] = [dict(d['fondo'], etiqueta='')]       # pidio la imagen como fondo: vale como su foto
            motivo = R2.falta(r, d, len(d.get('tarjetas', [])))
            if not motivo and r == 'remate' and e is not escenas[-1]:
                motivo = 'no es la ultima escena'
            if motivo.startswith('necesita') and r == 'remate' and e is escenas[-1]:
                # REGLA (20-11-2026): EL REMATE SE LLENA CON LAS FOTOS DEL VIDEO. Su ficha dice «con las fotos del video» y el
                # director, con razon, no le pone tarjetas propias: el video acababa en un rotulo suelto. Las toma expandir().
                avisos.append(f"{e['id']}: remate sin fotos propias -> las del video"); motivo = ''
            if motivo:
                avisos.append(f"{e['id']}: {r} {motivo} -> frase"); r = 'frase'
        if r in ('calendario', 'monton') and not (isinstance(d.get('cifra'), dict) and isinstance(d['cifra'].get('valor'), (int, float))):
            avisos.append(f"{e['id']}: {r} sin cifra -> frase"); r = 'frase'
        if r == 'calendario' and not 2 <= float(d['cifra']['valor']) <= 31:
            avisos.append(f"{e['id']}: calendario de {d['cifra']['valor']} dias no cabe -> cifra"); r = 'cifra'
        if r == 'familia' and len(d.get('tarjetas', [])) < 3:
            nuevo = 'tablero' if len(d.get('tarjetas', [])) == 2 else 'frase'
            avisos.append(f"{e['id']}: familia con menos de 3 fotos -> {nuevo}"); r = nuevo
        if r == 'ficha' and not d.get('tarjetas'):
            avisos.append(f"{e['id']}: ficha sin foto -> frase"); r = 'frase'
        if r in RECETAS_FOTO and not (d.get('fondo') or {}).get('en'):
            avisos.append(f"{e['id']}: {r} sin imagen -> frase"); r = 'frase'
        if r == 'hoja' and not d.get('tarjetas'):
            if (d.get('fondo') or {}).get('en'):
                d['tarjetas'] = [dict(d['fondo'], etiqueta='')]
            else:
                avisos.append(f"{e['id']}: hoja sin foto -> tarjeta"); r = 'tarjeta'
        if r == 'cierre' and e is not escenas[-1]:
            avisos.append(f"{e['id']}: cierre antes de la ultima escena -> frase"); r = 'frase'
        if r == 'tachado' and not d.get('tachar'):
            avisos.append(f"{e['id']}: tachado sin nada que tachar -> frase"); r = 'frase'
        if r == previa:
            nuevo = 'rotulo' if r != 'rotulo' else 'frase'
            avisos.append(f"{e['id']}: {r} repetida seguida -> {nuevo}")
            r = nuevo
        if r in RECETAS_MEDIA + ('monton',) and not (d.get('fondo') or {}).get('en'):
            d['fondo'] = {'en': 'abstract dark light rays', 'que': 'fondo oscuro abstracto'}
            avisos.append(f"{e['id']}: sin video de fondo -> fondo abstracto")
        d['recortes'] = [x for x in d.get('recortes', []) if x.get('en')][:2]
        d['receta'] = r
        previa = r
        salida.append(d)
    return salida, avisos


# ------------------------------------------------------------------ 4. expandir recetas en capas
def tiempos_linea(linea, e, desde=0):
    """Segundo de cada palabra del rotulo, buscandola en las palabras de la voz de la escena."""
    voz = [(norm(w), t) for w, t in e['palabras']]
    out, ptr, ultimo = [], desde, e['inicio'] + 0.1
    for w in linea.split():
        n = norm(w)
        for k in range(ptr, len(voz)):
            if voz[k][0] == n or (len(n) > 3 and voz[k][0].startswith(n[:5])):
                ultimo, ptr = voz[k][1], k + 1
                break
        else:
            ultimo += 0.12
        out.append(round(ultimo, 3))
    return out, ptr


def tpal(lineas, e):
    ts, ptr = [], 0
    for l in lineas:
        t, ptr = tiempos_linea(l, e, ptr)
        ts += t
    return ts


def cuerpos_para(lineas, grande=150, normal=90):
    if len(lineas) == 1:
        return [grande if len(lineas[0]) < 18 else 110]
    largos = [len(l) for l in lineas]
    k = largos.index(min(largos)) if max(largos) > 22 else len(lineas) - 1
    return [grande if i == k else normal for i in range(len(lineas))]


def expandir(e, d, piel, mat):
    eid, r = e['id'], d['receta']
    lineas, clave = d['lineas'], d['clave']
    capas = []

    def texto(ls, **kw):
        kw.setdefault('t_palabras', tpal(ls, e))
        return dict(tipo='texto', lineas=ls, **kw)

    def fondo_media(**kw):
        k = f'{eid}_fondo'
        mat[k] = {'fuente': d['fondo'].get('fuente', 'pexels-video'), 'consulta': d['fondo']['en'], 'que': d['fondo'].get('que', d['fondo']['en']),
                  'persona': bool(d['fondo'].get('persona'))}
        return dict(tipo='fondo-media', material=k, **kw)

    def recortes(lado='der'):
        out = []
        for i, x in enumerate(d.get('recortes', [])):
            k = f'{eid}_r{i + 1}'
            mat[k] = {'fuente': 'pexels-foto', 'consulta': x['en'] + ' isolated white background', 'recorte': True, 'que': x.get('que', x['en'])}
            xx = (P['rec_x1d'] if lado == 'der' else P['rec_x1i']) if i == 0 else (P['rec_x2d'] if lado == 'der' else P['rec_x2i'])
            out.append(dict(tipo='recorte', material=k, x=xx, y=P['rec_y'], ancho=P['rec_a1'] if i == 0 else P['rec_a2'],
                            t=round(e['inicio'] + 0.3 + 0.6 * i, 2), entra='der' if xx > CX else 'izq', desenfoque=0 if i == 0 else 2))
        return out

    def tarjeta_mat(i, x):
        if x.get('material') in mat:               # una foto que el video ya trae (el remate las toma prestadas)
            return x['material']
        k = f'{eid}_t{i + 1}'
        persona = r in ('retrato', 'ficha', 'cita') or bool(x.get('persona'))
        mat[k] = {'fuente': 'serper' if persona else 'pexels-foto', 'consulta': x['en'], 'que': x.get('que', x['en']), 'persona': persona}
        return k

    piel_fondo = {'cine': 'cine-rojo'}.get(piel, piel)
    clavada = piel == 'corcho'                 # en el tablero las fotos van clavadas con chincheta
    borde_foto = 'polaroid' if piel in ('crema', 'corcho') else 'redonda'
    estilo_txt = dict(color=BLANCO, color_clave=ROJO)
    if piel == 'crema':
        estilo_txt = dict(color=CREMA_R, color_clave=[120, 18, 18], fuente='semi', sombra=False)
    if piel == 'pizarra':
        estilo_txt = dict(color=BLANCO, color_clave=ROJO_P)
    # el expediente es una hoja clara sobre la mesa: se escribe con tinta (salvo la hoja azul)
    if piel.startswith('expediente'):
        estilo_txt = dict(color=BLANCO, color_clave=AMAR) if piel == 'expediente-azul' else dict(color=[30, 28, 30], color_clave=[190, 24, 30], sombra=False)
        borde_foto = 'polaroid'
    claro = piel in ('crema', 'expediente', 'expediente-carton', 'expediente-mostaza')
    # el rotulo de apoyo de los planos nuevos: en tira de papel sobre lo oscuro, con tinta sobre lo claro
    def apoyo(x, y, cuerpo=60, **kw):
        if claro:
            return texto(lineas, clave=clave, cuerpo=cuerpo, x=x, y=y, **dict(estilo_txt, **kw))
        return texto(lineas, clave=clave, caja='blanca', cuerpo=cuerpo, x=x, y=y, **kw)
    t0e = e['inicio']

    def como_se_dijo():
        """El rótulo en minúsculas y con sus mayúsculas de verdad: cada palabra, como viene en el guion."""
        original = {}
        for w, _ in e['palabras']:
            original.setdefault(norm(w), w.strip('.,;:«»"“”()¿?¡!'))
        ws = [original.get(norm(x), x.lower()) for l in lineas for x in l.split()]
        frase = ' '.join(w for w in ws if w)
        return frase[:1].upper() + frase[1:]

    if r == 'remate' and len(d.get('tarjetas') or []) < 3:
        propias = list(d.get('tarjetas') or [])
        vistas, del_video = set(x.get('en') for x in propias), []
        for m in mat:
            if re.search(r'_t[0-9]+$', m) and not m.startswith(eid + '_') and mat[m].get('consulta') not in vistas:
                vistas.add(mat[m].get('consulta')); del_video.append(m)
        hueco, n = 9 - len(propias), len(del_video)
        if n > hueco:                               # de principio a fin del video, no solo las primeras
            del_video = [del_video[round(i * (n - 1) / (hueco - 1))] for i in range(hueco)]
        d['tarjetas'] = propias + [dict(material=m, en=mat[m].get('consulta', ''), etiqueta='') for m in del_video]
        if len(d['tarjetas']) < 3:
            r = d['receta'] = 'bandas'              # un video sin fotos: el mismo corcho, solo con la frase final
    if r == 'tarjeta':
        capas += [dict(tipo='fondo-piel', piel=piel_fondo)]
        capas += [dict(c, oscuro=0.5, desenfoque=2) for c in recortes()[:1]]
        capas += [texto(lineas, clave=clave, cuerpos=cuerpos_para(lineas), brillo=piel != 'crema', x=CX, y=P['tarjeta_y'], **estilo_txt)]
    elif r == 'rotulo':
        capas += [fondo_media()] + recortes()
        capas += [texto(lineas, clave=clave, caja='roja', cuerpo=P['rot_cu'], x=P['rot_x'], y=P['rot_y'], alinear='izq')]
    elif r == 'frase':
        capas += [fondo_media(oscuro=0.5, desenfoque=2)] + recortes()
        capas += [texto(lineas, clave=clave, cuerpos=cuerpos_para(lineas, 140, 90), brillo=True, x=CX, y=P['frase_y'])]
    elif r == 'cifra':
        c = d['cifra']
        t0, _ = tiempos_linea(c.get('palabra') or lineas[0].split()[0], e)
        capas += [fondo_media(oscuro=0.45)] + recortes('izq')
        capas += [dict(tipo='contador', desde=0, hasta=float(c['valor']), t0=t0[0], t1=t0[0] + 0.8, sufijo=c.get('sufijo', ''),
                       x=CX, y=P['cif_y'], cuerpo=P['cif_cu'], color=AMAR, brillo=True)]
        capas += [texto(lineas, clave=clave, cuerpo=P['cif_tcu'], x=CX, y=P['cif_ty'])]
    elif r == 'anio':
        k = tarjeta_mat(0, (d.get('tarjetas') or [{'en': d['fondo']['en'] if d.get('fondo') else 'old photo', 'que': 'foto de la época'}])[0])
        ta, _ = tiempos_linea(str(d['anio']), e)
        capas += [dict(tipo='fondo-piel', piel=piel_fondo), dict(tipo='numero', texto=str(d['anio']), cuerpo=P['anio_cu'], alfa=0.22, x=CX, y=P['anio_y'], t=ta[0]),
                  dict(tipo='tarjeta', material=k, x=CX, y=P['anio_ty'], ancho=P['anio_an'], alto=P['anio_al'], borde='blanca', t=ta[0] + 0.4, rot=-2),
                  texto(lineas, clave=clave, caja='roja', cuerpo=P['anio_txcu'], x=CX, y=P['anio_txy'])]
    elif r == 'linea':
        m1, m2 = d['marcas'][:2]
        capas += [dict(tipo='fondo-piel', piel=piel_fondo)] + recortes()[:1]
        capas += [dict(tipo='linea-tiempo', x0=P['lin_x0'], x1=P['lin_x1'], y=P['lin_y'], t0=e['inicio'] + 0.2, t1=e['inicio'] + 0.9, color=CREMA_T if piel == 'crema' else BLANCO,
                       marcas=[dict(x=P['lin_x0'], texto=m1.upper(), t=e['inicio'] + 0.3, color=BLANCO if piel != 'crema' else CREMA_T, cuerpo=P['lin_cu']),
                               dict(x=P['lin_x1'], texto=m2.upper(), t=e['inicio'] + 0.9, color=ROJO, cuerpo=P['lin_cu'])])]
        capas += [texto(lineas, clave=clave, cuerpo=P['lin_tcu'], x=CX, y=P['lin_ty'], **estilo_txt)]
    elif r == 'tachado':
        tachar = ' '.join(d['tachar']).upper()
        tt = tpal([tachar], e)
        capas += [fondo_media(oscuro=0.55)] + recortes()
        if VERTICAL:   # lo tachado tambien se parte: en una sola linea no cabe
            tachar = '\n'.join(partir_para_vertical([tachar], 14, 2))
        capas += [texto(lineas, clave=clave, cuerpo=72, x=CX, y=P['tach_ty'])]
        capas += [texto(tachar.split('\n'), caja='blanca', cuerpo=P['tach_cu'], x=CX, y=P['tach_y'], t_palabras=tt)]
        largo = max(len(x) for x in tachar.split('\n'))
        capas += [dict(tipo='tachado', x=CX, y=P['tach_y'], ancho=min(P['tach_max'], 60 * largo + 120), alto=150 * len(tachar.split('\n')),
                       t=tt[-1] + 0.3, raya=True)]
    elif r == 'tres':
        capas += [dict(tipo='fondo-piel', piel=piel_fondo)]
        ts = sorted(tpal([x.get('etiqueta', '') for x in d['tarjetas'][:3]], e))
        n_et = [len(x.get('etiqueta', '').split()) for x in d['tarjetas'][:3]]
        firsts, acc = [], 0
        for n in n_et:
            firsts.append(ts[acc] if acc < len(ts) else e['inicio'] + 0.3)
            acc += max(1, n)
        for i, x in enumerate(d['tarjetas'][:3]):
            k = tarjeta_mat(i, x)
            capas.append(dict(tipo='tarjeta', material=k, x=P['tres'][i][0], y=P['tres'][i][1], ancho=P['tres_an'], alto=P['tres_al'], t=max(e['inicio'] + 0.2 + 0.4 * i, min(firsts[i], e['fin'] - 0.6)),
                              etiqueta=x.get('etiqueta', '').upper(), fuente_etiqueta='bebas', cuerpo_etiqueta=60, color_etiqueta=ROJO_P,
                              borde=borde_foto, chincheta=clavada))
        capas += [texto(lineas, clave=clave, cuerpo=P['tres_tcu'], x=CX, y=P['tres_ty'], **estilo_txt)]
    elif r == 'pregunta':
        capas += [fondo_media(pixelar=dict(t0=e['inicio'] + 0.5, t1=e['fin'] - 0.6, max=34), oscuro=0.2)]
        capas += [dict(tipo='interrogacion', x=CX, y=P['preg_y'], t=e['fin'] - 0.9)]
        capas += [texto(lineas, clave=clave, caja='blanca', cuerpo=66, x=CX, y=P['preg_ty'])]
    elif r == 'pincel':
        capas += [fondo_media(oscuro=0.45)] + recortes()
        capas += [texto(lineas, clave=clave, caja='pincel', cuerpo=96, x=CX, y=P['pincel_y'], color_clave=ROJO)]
    elif r == 'cadena':
        n = min(4, len(d['tarjetas']))
        items = []
        for i, x in enumerate(d['tarjetas'][:n]):
            items.append(dict(material=tarjeta_mat(i, x), t=round(e['inicio'] + 0.4 + i * (e['fin'] - e['inicio'] - 1.0) / max(1, n - 1), 2),
                              etiqueta=x.get('etiqueta', '').upper(), escala=0.85 + 0.12 * i))
        if VERTICAL:   # en vertical la cadena baja en zigzag (a lo ancho no caben cuatro fotos)
            ys = [420 + i * (1180 - 420) / max(1, n - 1) for i in range(n)]
            cad = dict(tipo='cadena', pos=[(CX + (-150 if i % 2 == 0 else 150), round(y)) for i, y in enumerate(ys)], ancho_tarjeta=340 if n > 3 else 380, items=items)
        else:
            cad = dict(tipo='cadena', y=520, x0=300, x1=1620, items=items)
        capas += [dict(tipo='fondo-piel', piel=piel_fondo), cad]
        capas += [texto(lineas, clave=clave, cuerpo=60, x=CX, y=P['cad_ty'], **estilo_txt)]
    elif r == 'rejilla':
        k = tarjeta_mat(0, d['tarjetas'][0])
        capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                  dict(tipo='rejilla', material=k, area=P['rej_area'], filas=P['rej_f'], cols=P['rej_c'], t0=e['inicio'] + 0.4, t1=e['fin'] - 0.6)]
        capas += [texto(lineas, clave=clave, cuerpo=P['rej_cu'], x=CX, y=P['rej_ty'], brillo=piel != 'crema', **estilo_txt)]
    elif r == 'tiras':
        capas += [dict(tipo='fondo-piel', piel=piel_fondo)] + recortes()[:1]
        for i, l in enumerate(lineas[:3]):
            capas += [texto([l], clave=clave, caja='negra' if claro else 'blanca', fuente='semi', cuerpo=66, x=CX, y=P['tiras_y'] + i * P['tiras_paso'], rot=(-1.5, 2, -1)[i],
                            color_clave=[120, 18, 18], t_palabras=tpal([l], e))]
    elif r == 'tablero':
        fotos = d['tarjetas'][:4]
        sitios = P['tablero'][len(fotos)]
        capas += [dict(tipo='fondo-piel', piel='corcho')]
        ts = []
        for i, x in enumerate(fotos):
            tw = tpal([x.get('etiqueta', '') or 'x'], e)
            ts.append(max(e['inicio'] + 0.25 + 0.5 * i, min(tw[0] if tw else 9e9, e['fin'] - 0.8)))
        ts = sorted(ts)
        pines = []
        for i, (x, (cx, cy)) in enumerate(zip(fotos, sitios)):
            k = tarjeta_mat(i, x)
            capas.append(dict(tipo='tarjeta', material=k, x=cx, y=cy, ancho=360, alto=280, borde='polaroid', chincheta=True,
                              rot=[-4, 3, -2, 5][i], t=round(ts[i], 2), bn=bool(x.get('persona'))))
            pines.append((cx, cy - 175))
            if x.get('etiqueta'):
                capas.append(dict(tipo='nota', texto=x['etiqueta'].upper(), x=cx + 30, y=cy + 210, ancho=330, alto=110, cuerpo=40,
                                  t=round(ts[i] + 0.3, 2), rot=[3, -3, 2, -2][i]))
        for i in range(len(pines) - 1):
            capas.append(dict(tipo='hilo', de=pines[i], a=pines[i + 1], t=round(ts[i + 1] - 0.2, 2), dura=0.45))
        capas += [texto(lineas, clave=clave, caja='blanca', cuerpo=P['tab_cu'], x=CX, y=P['tab_ty'])]
    elif r == 'retrato':
        k = tarjeta_mat(0, d['tarjetas'][0])
        capas += [dict(tipo='fondo-piel', piel='drama' if piel != 'crema' else piel),
                  dict(tipo='tarjeta', material=k, x=P['ret'][0], y=P['ret'][1], ancho=P['ret'][2], alto=P['ret'][3], bn=True, borde='pincel', t=e['inicio'] + 0.3, rot=-2,
                       etiqueta=d['tarjetas'][0].get('etiqueta', '').upper(), fuente_etiqueta='bebas', cuerpo_etiqueta=56)]
        capas += [texto(lineas, clave=clave, cuerpo=P['ret_cu'], x=P['ret_tx'], y=P['ret_ty'], **estilo_txt)]
    # ================================================================ PLANOS NUEVOS (18-11-2026) ====
    elif r == 'familia':
        fotos = d['tarjetas'][:5]
        cx, cy, cw, ch = P['fam_c']
        capas += [dict(tipo='fondo-piel', piel='corcho')]
        k0 = tarjeta_mat(0, fotos[0])
        capas.append(dict(tipo='tarjeta', material=k0, x=cx, y=cy, ancho=cw, alto=ch, borde='polaroid', chincheta=True, rot=-2, t=round(t0e + 0.25, 2),
                          etiqueta=fotos[0].get('etiqueta', '').upper(), fuente_etiqueta='bebas', cuerpo_etiqueta=64, caja_etiqueta='roja'))
        ts = []
        for i, x in enumerate(fotos[1:]):
            tw = tpal([x.get('etiqueta', '') or 'x'], e)
            ts.append(max(t0e + 0.6 + 0.45 * i, min(tw[0] if tw else 9e9, e['fin'] - 0.7)))
        ts = sorted(ts)
        for i, x in enumerate(fotos[1:]):
            sx, sy = P['fam_s'][i]
            k = tarjeta_mat(i + 1, x)
            capas.append(dict(tipo='hilo', de=(cx, cy - ch / 2 - 20), a=(sx, sy - P['fam_l'] / 2 - 20), t=round(ts[i] - 0.15, 2), dura=0.35))
            capas.append(dict(tipo='tarjeta', material=k, x=sx, y=sy, ancho=P['fam_l'], alto=P['fam_l'], borde='polaroid', chincheta=True, rot=[4, -3, -4, 3][i],
                              t=round(ts[i], 2), etiqueta=x.get('etiqueta', '').upper(), fuente_etiqueta='bebas', cuerpo_etiqueta=44, caja_etiqueta='roja'))
        capas += [texto(lineas, clave=clave, caja='blanca', cuerpo=P['tab_cu'], x=CX, y=P['fam_ty'])]
    elif r == 'ficha':
        x0 = d['tarjetas'][0]
        k = tarjeta_mat(0, x0)
        fx, fy, fw, fh = P['fic']
        capas += [dict(tipo='fondo-piel', piel='corcho' if not piel.startswith('expediente') else piel),
                  dict(tipo='tarjeta', material=k, x=fx, y=fy, ancho=fw, alto=fh, borde='blanca', chincheta=True, rot=-1.5, t=round(t0e + 0.25, 2),
                       etiqueta=x0.get('etiqueta', '').upper(), fuente_etiqueta='bebas', cuerpo_etiqueta=110, caja_etiqueta='roja')]
        if d.get('cargo'):
            capas.append(texto([d['cargo']], caja='blanca', fuente='maquina', cuerpo=40, x=P['fic_cargo'][0], y=P['fic_cargo'][1], rot=-3,
                               acompana=True, t_palabras=[round(t0e + 0.6, 2)] * len(d['cargo'].split())))
        capas += [apoyo(P['fic_tx'], P['fic_ty'], P['fic_cu'])]
    elif r == 'contrato':
        dx, dy, dw, dh = P['con_doc']
        sx, sy, sw = P['con_sello']
        capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                  dict(tipo='documento', titulo=(clave[0] if clave else 'DOCUMENTO').upper(), x=dx, y=dy, ancho=dw, alto=dh, t=round(t0e + 0.2, 2), rot=-2, linea_resaltada=4),
                  dict(tipo='sello', texto=d['sello'], x=sx, y=sy, ancho=sw, rot=-12, t=round(max(t0e + 0.9, min(tpal([d['sello']], e)[0], e['fin'] - 0.6)), 2))]
        capas += [apoyo(P['con_tx'], P['con_ty'])]
    elif r == 'mensaje':
        mx, my, mw = P['men']
        capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                  dict(tipo='mensaje', lineas=[como_se_dijo()], clave=clave, autor=d.get('autor', ''), x=mx, y=my, ancho=mw, cuerpo=P['men_cu'], t=round(t0e + 0.2, 2))]
    elif r == 'escalera':
        ex, ey, ew, eh = P['esc']
        capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                  dict(tipo='escalera', x0=ex, y0=ey, ancho=ew, alto=eh, n=5, marcas=d['marcas'][:2], t0=round(t0e + 0.25, 2), t1=round(max(t0e + 1.2, e['fin'] - 0.9), 2))]
        capas += [apoyo(CX, P['esc_ty'])]
    elif r == 'calendario':
        n = int(float(d['cifra']['valor']))
        kx, ky, kw = P['cal']
        capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                  dict(tipo='calendario', x=kx, y=ky, ancho=kw if n > 7 else int(kw * 0.9), dias=n, tachados=n, cabecera=f"{n} {(d['cifra'].get('sufijo') or 'DÍAS').strip()}",
                       t0=round(t0e + 0.2, 2), t1=round(max(t0e + 1.2, e['fin'] - 0.6), 2))]
        if d.get('tarjetas'):      # si la escena trae foto, va clavada al lado (regla: siempre una imagen)
            fx, fy, fw, fh = P['cal_foto']
            capas.append(dict(tipo='tarjeta', material=tarjeta_mat(0, d['tarjetas'][0]), x=fx, y=fy, ancho=fw, alto=fh, borde='polaroid', rot=4, t=round(t0e + 0.5, 2)))
        capas += [apoyo(CX, P['cal_ty'])]
    elif r == 'carpeta':
        kx, ky, kw = P['car']
        st = d['sello'].split()
        st = ' '.join(st) if len(st) <= 2 else ' '.join(st[:len(st) // 2 + len(st) % 2]) + chr(10) + ' '.join(st[len(st) // 2 + len(st) % 2:])
        ts = min(tpal([d['sello']], e)[0], e['fin'] - 0.8)
        capas += [dict(tipo='fondo-piel', piel='corcho' if not piel.startswith('expediente') else piel),
                  dict(tipo='carpeta', x=kx, y=ky, ancho=kw, texto=st, cabecera='expediente', t=round(t0e + 0.2, 2)),
                  dict(tipo='circulo', x=kx, y=ky + kw * 0.06, ancho=kw * 0.92, alto=kw * 0.46, t=round(max(t0e + 0.8, ts + 0.2), 2))]
        capas += [apoyo(P['car_tx'], P['car_ty'])]
    elif r == 'cierre':
        import re as _re
        usadas = [k for k in mat if _re.search(r'_t\d+$', k)]
        paso = max(1, len(usadas) // 9)
        capas += [dict(tipo='fondo-piel', piel='corcho'),
                  dict(tipo='collage', materiales=usadas[::paso][:9], area=P['cie_area'], t0=round(t0e + 0.15, 2), t1=round(max(t0e + 1.2, e['fin'] - 1.4), 2))]
        capas += [texto(lineas, clave=clave, caja='blanca', cuerpo=P['tab_cu'] + 6, x=CX, y=P['cie_ty'])]
    elif r == 'hoja':
        hx, hy = P['hoja_t']
        hoja_piel = piel if piel.startswith('expediente') else 'expediente'
        tinta = dict(color=BLANCO, color_clave=AMAR) if hoja_piel == 'expediente-azul' else dict(color=[30, 28, 30], color_clave=[190, 24, 30], sombra=False)
        # REGLA (19-11, revision con videos reales): LA FOTO NO TAPA EL TITULO. Con tres lineas o mas el titulo bajaba
        # hasta la foto y esta le tapaba las ultimas (88 de 157 hojas reales). En vertical la foto va SIEMPRE debajo
        # de donde acaba el titulo (y si el titulo es largo, letra y foto encogen para caber antes de los
        # subtitulos); en horizontal el titulo no pasa de la columna que le deja la foto.
        n_l, cu_h, extra_h = len(lineas), P['hoja_cu'], {}
        fx, fy, fw, fh = P['hoja_foto']
        if VERTICAL:
            if n_l >= 4:
                cu_h = max(84, int(620 / (n_l * 1.12)))
            arriba = hy - P['hoja_cu'] * 0.56
            abajo = arriba + n_l * cu_h * 1.12
            y_h = arriba + n_l * cu_h * 0.56
            if d.get('tarjetas'):
                alto = min(fh, 1470 - abajo - 40 - 84)
                fw, fh = int(fw * alto / fh), int(alto)
                fy = int(abajo + 40 + (fh + 84) / 2)
        else:
            if d.get('tarjetas'):
                lineas = R2.partir(' '.join(lineas), 13, 5)      # lineas cortas: la columna es estrecha
                n_l = len(lineas)
                cu_h = min(cu_h, int(640 / (n_l * 1.12)))
                extra_h['max_ancho'] = int(fx - fw / 2 - 30 - hx - 50)
            y_h = hy + (n_l - 1) * cu_h * 0.56
        capas += [dict(tipo='fondo-piel', piel=hoja_piel),
                  texto(lineas, clave=clave, cuerpo=cu_h, x=hx, y=y_h, alinear='izq', **extra_h, **tinta)]
        if d.get('tarjetas'):
            capas.append(dict(tipo='tarjeta', material=tarjeta_mat(0, d['tarjetas'][0]), x=fx, y=fy, ancho=fw, alto=fh, borde='polaroid', rot=2, t=round(t0e + 0.5, 2), entra='abajo'))
    elif r in ('registro', 'casillas'):
        campos = d['campos'][:4]
        tc = []
        for c0 in campos:
            tw = tpal([c0], e)
            tc.append(round(max(t0e + 0.35 + 0.3 * len(tc), min(tw[0], e['fin'] - 0.5)), 2))
        tc = sorted(tc)
        if r == 'registro':
            rx, ry, rw = P['reg']
            capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                      dict(tipo='registro', x=rx, y=ry, ancho=rw, titulo='registro', campos=campos, t_campos=tc, resaltar=0, rojo=len(campos) - 1 if len(campos) > 2 else -1, t=round(t0e + 0.15, 2))]
            if d.get('tarjetas'):
                fx, fy, fw, fh = P['reg_foto']
                capas.append(dict(tipo='tarjeta', material=tarjeta_mat(0, d['tarjetas'][0]), x=fx, y=fy, ancho=fw, alto=fh, borde='polaroid', rot=4, t=round(t0e + 0.5, 2), bn=bool(d['tarjetas'][0].get('persona'))))
            capas += [apoyo(P['reg_tx'], P['reg_ty'], P['reg_cu'])]
        else:
            kx, ky, kw = P['cas']
            capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                      dict(tipo='casillas', x=kx, y=ky, ancho=kw, items=campos, t_items=tc, t=round(t0e + 0.15, 2))]
            capas += [apoyo(P['cas_tx'], P['cas_ty'])]
    elif r == 'sello':
        fx, fy, fw, fh = P['sel_foto']
        sx, sy, sw = P['sel']
        k = f'{eid}_fondo'
        mat[k] = {'fuente': d['fondo'].get('fuente', 'pexels-foto'), 'consulta': d['fondo']['en'], 'que': d['fondo'].get('que', d['fondo']['en']), 'persona': bool(d['fondo'].get('persona'))}
        capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                  dict(tipo='tarjeta', material=k, x=fx, y=fy, ancho=fw, alto=fh, borde='blanca', rot=-1.5, t=round(t0e + 0.2, 2)),
                  dict(tipo='sello', texto=d['sello'], x=sx, y=sy, ancho=sw, rot=-10, papel=True, t=round(max(t0e + 0.8, min(tpal([d['sello']], e)[0], e['fin'] - 0.6)), 2))]
        capas += [apoyo(P['sel_tx'], P['sel_ty'])]
    elif r == 'tele':
        tx, ty, tw_, th = P['tele']
        k = f'{eid}_fondo'
        mat[k] = {'fuente': d['fondo'].get('fuente', 'pexels-video'), 'consulta': d['fondo']['en'], 'que': d['fondo'].get('que', d['fondo']['en']), 'persona': bool(d['fondo'].get('persona'))}
        capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                  dict(tipo='tele', material=k, x=tx, y=ty, ancho=tw_, alto=th, rotulo=(clave[0] if clave else ''), t=round(t0e + 0.2, 2))]
        capas += [apoyo(CX, P['tele_ty'], 72)]
    elif r == 'cita':
        qx, qy, qw = P['cita']
        capas += [dict(tipo='fondo-piel', piel=piel_fondo),
                  dict(tipo='cita', lineas=[como_se_dijo()], autor=d.get('autor', ''), x=qx, y=qy, ancho=qw, cuerpo=P['cita_cu'], t=round(t0e + 0.2, 2))]
        if d.get('tarjetas'):
            fx, fy, fw, fh = P['cita_foto']
            capas.append(dict(tipo='tarjeta', material=tarjeta_mat(0, d['tarjetas'][0]), x=fx, y=fy, ancho=fw, alto=fh, borde='polaroid', rot=5, bn=True, t=round(t0e + 0.55, 2)))
    elif r == 'monton':
        c = d['cifra']
        t0, _ = tiempos_linea(c.get('palabra') or lineas[0].split()[0], e)
        mx, my, mw, mh = P['mon']
        nx, ny, ncu = P['mon_cont']
        capas += [fondo_media(oscuro=0.6, desenfoque=3),
                  dict(tipo='monton', x=mx, y=my, ancho=mw, alto=mh, t0=round(t0[0] - 0.1, 2), t1=round(t0[0] + 1.3, 2)),
                  dict(tipo='contador', desde=0, hasta=float(c['valor']), t0=t0[0], t1=t0[0] + 1.2, sufijo=c.get('sufijo', ''), x=nx, y=ny, cuerpo=ncu, color=AMAR, brillo=True)]
        capas += [texto(lineas, clave=clave, cuerpo=60, x=P['mon_tx'], y=P['mon_ty'])]
    elif r in R2.RECETAS:
        d.setdefault('sensible', bool(SENSIBLE.search(e['texto'])))
        d.setdefault('vecinos', [m for m in mat if re.search(r'_t[0-9]+$', m) and not m.startswith(eid + '_')][-2:])
        ctx = R2.Contexto(e=e, d=d, eid=eid, piel=piel, lineas=lineas, clave=clave, texto=texto, tarjeta_mat=tarjeta_mat, tpal=lambda ls: tpal(ls, e),
                          dicho=como_se_dijo, norm=norm, W=W, H=H, CX=CX, VERTICAL=VERTICAL)
        capas, extra2 = R2.RECETAS[r]['fn'](ctx)
        if R2.RECETAS[r]['fotos'][0] >= 1:
            # RESPALDO: si la foto que este plano NECESITA no llega, el motor dibuja en su lugar el plano sin foto
            # de su mismo mundo (bandas en el corcho, portada en el expediente). Nunca una escena coja.
            otro = 'bandas' if R2.RECETAS[r]['grupo'] == 'corcho' else 'portada'
            extra2['respaldo'], ex = R2.RECETAS[otro]['fn'](ctx)
            extra2['piel_respaldo'] = extra2.get('piel') if otro == 'portada' else ex.get('piel', 'corcho')
    receta_cod = {'familia': 'P01 familia', 'ficha': 'P02 ficha', 'contrato': 'P03 contrato', 'mensaje': 'P04 mensaje', 'escalera': 'P05 escalera',
                  'calendario': 'P06 calendario', 'carpeta': 'P07 carpeta', 'cierre': 'P08 cierre', 'hoja': 'P09 hoja', 'registro': 'P10 registro',
                  'casillas': 'P11 casillas', 'sello': 'P12 sello', 'tele': 'P13 tele', 'cita': 'P14 cita', 'monton': 'P15 montón',
                  'tarjeta': 'R17 tarjeta', 'rotulo': 'R16 rótulo', 'frase': 'R07 frase', 'cifra': 'R47 contador', 'anio': 'R37 año',
                  'linea': 'R14 línea', 'tachado': 'R20 tachado', 'tres': 'R42 tres tarjetas', 'pregunta': 'R49 pregunta',
                  'pincel': 'R08 pincelada', 'cadena': 'R43 cadena', 'rejilla': 'rejilla', 'tiras': 'R19 tiras', 'retrato': 'R50 retrato',
                  'tablero': 'R09 tablero'}.get(r) or R2.RECETAS[r]['cod']
    esc = dict(id=eid, receta=receta_cod, piel=piel if r != 'tarjeta' or piel != 'cine' else 'drama', inicio=e['inicio'], fin=e['fin'],
               entrada='corte', salida='corte', capas=capas, texto=e['texto'])
    if r in R2.RECETAS:
        esc.update(extra2)        # su piel (corcho o la hoja que le toca) y el empuje lento de camara
    if r == 'tarjeta' and d.get('enfasis') and norm(d['enfasis']) in [norm(x) for l in lineas for x in l.split()]:
        esc['enfasis'] = d['enfasis'].upper()
    return esc


def main():
    dur = float(os.popen(f'ffprobe -v error -show_entries format=duration -of csv=p=0 "{os.path.join(PROY, "audio.mp3")}"').read().strip())
    wh = palabras_whisper()
    ruta_guion = os.path.join(PROY, 'guion.txt')
    if os.path.exists(ruta_guion) and '--sin-guion' not in sys.argv:
        tok = alinear(open(ruta_guion, encoding='utf-8').read(), wh)
    else:
        tok = [(w, t) for w, t, _ in wh]
    escenas = partir_escenas(tok, dur)
    print(len(escenas), 'escenas; duraciones', min(round(e['fin'] - e['inicio'], 1) for e in escenas), '-', max(round(e['fin'] - e['inicio'], 1) for e in escenas), 's')
    K = env()
    if '--reusar' in sys.argv:
        # vuelve a aplicar las reglas del codigo sobre la ultima respuesta guardada de DeepSeek, sin preguntarle otra vez
        import glob
        ruta = sorted(glob.glob(os.path.join(PROY, 'revision', f'director-{NOMBRE}-respuesta-*.json')), key=os.path.getmtime)[-1]
        dec, uso = json.loads(re.sub(r',\s*([}\]])', r'', open(ruta, encoding='utf-8').read())), {'reusada': os.path.basename(ruta)}
    else:
        dec, uso = preguntar_deepseek(escenas, K)
    print('DeepSeek:', uso)
    decisiones, avisos = validar(dec, escenas)
    # el protagonista: se cuenta, y la foto del caso, si DeepSeek la olvido, se clava en la primera escena del escandalo
    ctx = contexto()[0]
    if ctx:
        p = norm(ctx['protagonista']); emp = norm(ctx.get('empresa', '')) or '@@'
        con = [e['id'] for e, d in zip(escenas, decisiones)
               if any(p in norm(x.get('en', '')) or emp in norm(x.get('en', '')) for x in d.get('tarjetas', []) + d.get('recortes', []) + [d.get('fondo') or {}])]
        print(f"  protagonista/empresa en {len(con)} de {len(escenas)} escenas (segun DeepSeek): {', '.join(con)}")
        # REGLA: hasta la primera escena de delitos ajenos (guerras, trafico...), todo habla de el: la que no lo
        # muestre y tenga fondo cambia ese fondo por una foto suya o de su empresa (rotando, sin repetir).
        # un logo no es un fondo (a pantalla completa queda cortado): de fondo solo fotos
        fotos = [q for q in [f"{ctx['protagonista']} keynote on stage", *ctx.get('imagenes_empresa', [])] if 'logo' not in q.lower()]
        j = 0
        for e, d in zip(escenas, decisiones):
            if DURO.search(e['texto']):
                break
            if e['id'] in con or not (d.get('fondo') or {}).get('en') or d.get('receta') not in RECETAS_MEDIA + ('pincelada',):
                continue
            q = fotos[j % len(fotos)]; j += 1
            # un fondo lleva rotulos encima: si la foto trae letras (infografia, diagrama) se pelean -> el verificador la rechaza
            d['fondo'] = {'en': q, 'que': q + '. Foto limpia SIN textos, cifras, rotulos ni diagramas con letras', 'fuente': 'serper', 'persona': p in norm(q)}
            con.append(e['id'])
            avisos.append(f"{e['id']}: habla del protagonista y no lo mostraba -> fondo «{q}»")
        print(f"  protagonista/empresa tras la regla: {len(con)} escenas")
        # REGLA: la rejilla repite UNA imagen muchas veces: con una persona real dice «muchos de el». Va con siluetas.
        for e, d in zip(escenas, decisiones):
            if d.get('receta') == 'rejilla':
                for x in d.get('tarjetas', []):
                    if x.get('persona') or p in norm(x.get('en', '')):
                        avisos.append(f"{e['id']}: persona real en una rejilla ({x['en']}) -> silueta")
                        x.update(en='person silhouette backlit', que='silueta de una persona a contraluz', persona=False)
        for caso in ctx.get('caso', []):
            if not any(norm(caso['en']) == norm(x.get('en', '')) for d in decisiones for x in d.get('tarjetas', [])):
                for e, d in zip(escenas, decisiones):
                    if re.search(r'infiel|amante|escand|escánd', e['texto'], re.I) and not SENSIBLE.search(e['texto']):
                        d['receta'] = 'tablero' if len(d.get('tarjetas', [])) >= 1 else 'retrato'
                        d.setdefault('tarjetas', []).insert(0, dict(caso, persona=True))
                        avisos.append(f"{e['id']}: faltaba la foto del caso -> clavada aqui")
                        break
    for a in avisos:
        print('  arreglo:', a)
    caps = sorted(dec.get('capitulos', []), key=lambda c: c.get('desde', ''))
    piel_de, actual, inicios = {}, 'cine', set()
    ids_cap = {c['desde']: c.get('piel', 'cine') for c in caps}
    for e in escenas:
        if e['id'] in ids_cap:
            actual = ids_cap[e['id']] if ids_cap[e['id']] in PIELES else 'cine'
            inicios.add(e['id'])
        piel_de[e['id']] = actual
    mat, E = {}, []
    for e, d in zip(escenas, decisiones):
        esc = expandir(e, d, piel_de[e['id']], mat)
        if e['id'] in inicios and e['id'] != escenas[0]['id']:
            esc['entrada'] = 'negro'
        E.append(esc)
    # la foto del caso se busca con su «busqueda» del contexto (mas afinada que la frase que ve el director)
    if ctx:
        for caso in ctx.get('caso', []):
            for k, v in mat.items():
                if norm(v['consulta']) == norm(caso['en']) and caso.get('busqueda'):
                    v['consulta'] = caso['busqueda']
    # REGLA: lo que lleva el nombre del protagonista o de su empresa se busca en Serper (los bancos de stock no
    # tienen marcas ni personas reales: Pexels devolvia un chip cualquiera o un señor cualquiera)
    if ctx:
        for k, v in mat.items():
            q = norm(v['consulta'])
            if p in q or emp in q:
                if v['fuente'] != 'serper':
                    print(f"  {k}: «{v['consulta']}» lleva un nombre propio -> Serper")
                v['fuente'] = 'serper'
                v['persona'] = p in q
    E[0]['entrada'] = 'negro'
    E[-1]['salida'] = 'largo'
    asignar_transiciones(E, W, H)
    E[-1].pop('transicion', None)
    doc = dict(fps=30, ancho=W, alto=H, formato=FORMATO, audio='audio.mp3', duracion=round(dur, 3), escenas=E, capitulos=caps)
    json.dump(doc, open(os.path.join(PROY, f'escenas-{NOMBRE}.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    viejo = json.load(open(os.path.join(PROY, 'material.json'), encoding='utf-8')) if os.path.exists(os.path.join(PROY, 'material.json')) else {}
    viejo.update(mat)
    json.dump(viejo, open(os.path.join(PROY, 'material.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    from collections import Counter
    print('recetas:', dict(Counter(e['receta'] for e in E)))
    print('capitulos:', [(c['desde'], c.get('piel'), c.get('tema', '')) for c in caps])
    print('material pedido:', len(mat))


if __name__ == '__main__':
    main()
