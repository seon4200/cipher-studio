# -*- coding: utf-8 -*-
# TANDA 10 DE PLANTILLAS -> ELEMENTOS NUEVOS.
# Cifras (9): R55, R56, R58, R61, R71, R72, R98, R99, P09.   Diagramas (1): P05.
# Imágenes obligatorias según imageSlots.required:
#   R55 antes+despues · R56 caso+detalle · R58 escena+detalle · R61 montaje+detalle
#   R71 escena · R72 asunto · R98 termino · R99 escena · P05 capas 1-3 · P09 iconos 1-3
# Escala 1.2, como las tandas 7, 8 y 9.
from base import *
from catalogo1 import P
from tanda3 import _redond


def _etiq(txt, col=OSCURO, col_txt=BLANCO, size=52):
    return texto(txt, BEBAS(size), col_txt, pad=6, padx=14, fondo=col + (235,), radio=10)


def _linea_punteada(d, p, q, col, ancho=8, paso=26):
    (x1, y1), (x2, y2) = p, q
    n = max(1, int(((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5 // paso))
    for k in range(0, n, 2):
        a, b = k / n, min(k + 1, n) / n
        d.line((x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b),
               fill=col, width=ancho)


def _rect_punteado(d, box, col, ancho=8):
    x1, y1, x2, y2 = box
    _linea_punteada(d, (x1, y1), (x2, y1), col, ancho)
    _linea_punteada(d, (x2, y1), (x2, y2), col, ancho)
    _linea_punteada(d, (x2, y2), (x1, y2), col, ancho)
    _linea_punteada(d, (x1, y2), (x1, y1), col, ancho)


# ── R55 · Lo que se vino abajo: antes en color, después en gris, caída trazada entre ambos
def _caida():
    cuerpo = nuevo(880, 520)
    cuerpo.alpha_composite(_redond(foto(57, 340, 330), 20), (10, 40))
    cuerpo.alpha_composite(_redond(foto(58, 340, 330, bn=True), 20), (530, 150))
    cuerpo.alpha_composite(_etiq('ANTES', OSCURO, BLANCO, 52), (24, 330))
    cuerpo.alpha_composite(_etiq('DESPUÉS', AMARILLO, OSCURO, 52), (544, 440))
    ImageDraw.Draw(cuerpo).line([(340, 80), (420, 150), (520, 260), (640, 340)],
                                fill=ROJO + (255,), width=12)
    cuerpo.alpha_composite(icono('arrow-down', 64, ROJO, 8), (430, 0))
    return cuerpo


# ── R56 · Una se sale de la norma: cuadrícula de iguales y una columna alta con su caso ─
def _excepcion():
    cuerpo = nuevo(880, 640)
    d = ImageDraw.Draw(cuerpo)
    for r in range(4):
        for c in range(4):
            x, y = 20 + c * 105, 60 + r * 105
            d.rounded_rectangle((x, y, x + 88, y + 88), radius=14, fill=(255, 255, 255, 60))
    cuerpo.alpha_composite(_etiq('LA NORMA', OSCURO, BLANCO, 44), (20, 0))
    d.rounded_rectangle((500, 20, 860, 630), radius=22, fill=AMARILLO + (255,))
    d.line((680, 0, 680, 60), fill=BLANCO + (255,), width=6)
    cuerpo.alpha_composite(_redond(foto(59, 300, 300), 18), (530, 60))
    cuerpo.alpha_composite(_redond(foto(60, 300, 190), 18), (530, 390))
    cuerpo.alpha_composite(_etiq('EL CASO', OSCURO, BLANCO, 48), (530, 590))
    return cuerpo


# ── R58 · La tendencia sobre la escena: la serie dibujada sobre el sitio, detalle aparte ─
def _tendencia_escena():
    cuerpo = nuevo(880, 680)
    cuerpo.alpha_composite(_redond(foto(61, 880, 460), 20), (0, 0))
    d = ImageDraw.Draw(cuerpo)
    pts = [(80, 400), (220, 370), (360, 330), (500, 270), (640, 200), (780, 120)]
    d.line(pts, fill=AMARILLO + (255,), width=14)
    for x, y in pts:
        d.ellipse((x - 12, y - 12, x + 12, y + 12), fill=AMARILLO + (255,))
    cuerpo.alpha_composite(_redond(foto(74, 300, 180), 18), (20, 480))
    cuerpo.alpha_composite(_etiq('DETALLE', OSCURO, BLANCO, 48), (340, 620))
    cuerpo.alpha_composite(_etiq('SUBE', AMARILLO, OSCURO, 60), (620, 500))
    return cuerpo


# ── R61 · El experimento: montaje y detalle, y las cuatro preguntas del método ───────────
def _experimento():
    cuerpo = nuevo(880, 600)
    cuerpo.alpha_composite(_redond(foto(63, 420, 300), 20), (10, 30))
    cuerpo.alpha_composite(_redond(foto(64, 420, 300), 20), (450, 30))
    cuerpo.alpha_composite(_etiq('MONTAJE', OSCURO, BLANCO, 46), (24, 280))
    cuerpo.alpha_composite(_etiq('DETALLE', AMARILLO, OSCURO, 46), (464, 280))
    for k, t in enumerate(('QUIÉN', 'DÓNDE', 'CUÁNDO', 'MUESTRA')):
        x = 10 + (k % 2) * 440
        y = 380 + (k // 2) * 110
        cuerpo.alpha_composite(texto(t, BEBAS(56), BLANCO, pad=10, padx=22,
                                     fondo=OSCURO + (235,), radio=12), (x, y))
    return cuerpo


# ── R71 · Subir a todos borra la diferencia: barras fantasma y el mismo nivel para todas ─
def _nivelacion():
    cuerpo = nuevo(880, 560)
    cuerpo.alpha_composite(_redond(foto(65, 880, 470, bn=True), 20), (0, 0))
    d = ImageDraw.Draw(cuerpo)
    alturas = [300, 200, 380, 240, 150]
    for k, h in enumerate(alturas):
        x = 80 + k * 150
        d.rounded_rectangle((x, 500 - h, x + 80, 500), radius=12, fill=(255, 255, 255, 90))
    nivel = 150
    for k in range(5):
        x = 80 + k * 150
        d.rounded_rectangle((x, nivel, x + 80, 500), radius=12, fill=AMARILLO + (255,))
    d.line((40, nivel, 840, nivel), fill=BLANCO + (255,), width=8)
    cuerpo.alpha_composite(_etiq('EL NIVEL SUBE', AMARILLO, OSCURO, 56), (230, 20))
    return cuerpo


# ── R72 · Lo que destacaba se vuelve el suelo: techo arriba, asunto ahora en el piso ─────
def _techo_suelo():
    cuerpo = nuevo(880, 560)
    d = ImageDraw.Draw(cuerpo)
    _linea_punteada(d, (40, 90), (840, 90), BLANCO, 8)
    cuerpo.alpha_composite(_etiq('ANTES: TECHO', BLANCO, OSCURO, 52), (40, 30))
    cuerpo.alpha_composite(_redond(foto(66, 380, 300), 20), (250, 170))
    d.line((40, 500, 840, 500), fill=AMARILLO + (255,), width=16)
    cuerpo.alpha_composite(_etiq('AHORA: SUELO', AMARILLO, OSCURO, 52), (250, 490))
    return cuerpo


# ── R98 · La operación que lo explica: término con imagen, signo, otro término, resultado ─
def _operacion():
    cuerpo = nuevo(900, 340)
    cuerpo.alpha_composite(_redond(foto(67, 300, 260), 20), (10, 30))
    d = ImageDraw.Draw(cuerpo)
    d.line((350, 140, 390, 180), fill=AMARILLO + (255,), width=12)
    d.line((390, 140, 350, 180), fill=AMARILLO + (255,), width=12)
    cuerpo.alpha_composite(texto('TÉRMINO', BEBAS(52), BLANCO, pad=10, padx=16,
                                 fondo=OSCURO + (255,), radio=12), (420, 60))
    d.line((626, 128, 668, 128), fill=AMARILLO + (255,), width=14)
    d.line((626, 160, 668, 160), fill=AMARILLO + (255,), width=14)
    cuerpo.alpha_composite(texto('RESULTADO', BEBAS(52), OSCURO, pad=10, padx=16,
                                 fondo=AMARILLO + (255,), radio=12), (690, 60))
    return cuerpo


# ── R99 · El dato que no se publica: escena en gris, marco punteado vacío y un signo de duda ─
def _dato_ausente():
    cuerpo = nuevo(880, 540)
    cuerpo.alpha_composite(_redond(foto(68, 880, 440, bn=True), 20), (0, 0))
    d = ImageDraw.Draw(cuerpo)
    _rect_punteado(d, (300, 90, 580, 330), AMARILLO + (255,), 8)
    cuerpo.alpha_composite(texto('?', BEBAS(200), AMARILLO, pad=4, padx=20), (380, 120))
    cuerpo.alpha_composite(_etiq('SIN CIFRA', AMARILLO, OSCURO, 60), (300, 460))
    return cuerpo


# ── P09 · Magnitudes a la vista: tres cantidades con iconos y una escala explícita ───────
def _magnitudes():
    cuerpo = nuevo(900, 560)
    d = ImageDraw.Draw(cuerpo)
    x0, x1 = 170, 860
    filas = [('users', AMARILLO, 300), ('package', BLANCO, 520), ('clock', VERDE, 700)]
    for k, (ico, col, largo) in enumerate(filas):
        y = 60 + k * 150
        cuerpo.alpha_composite(icono(ico, 80, col, 5), (24, y + 2))
        d.rounded_rectangle((x0, y + 30, x0 + largo * (x1 - x0) // 900, y + 90), radius=14,
                            fill=col + (255,))
    for k in range(5):
        x = x0 + k * (x1 - x0) // 4
        d.line((x, 40, x, 480), fill=(255, 255, 255, 70), width=3)
    d.line((x0, 500, x1, 500), fill=BLANCO + (255,), width=5)
    return cuerpo


# ── P05 · Un sistema por capas: tres planos sueltos, cada uno con su imagen, unidos ─────
def _capas():
    cuerpo = nuevo(900, 600)
    for k, (i, x, y, lab) in enumerate([(69, 40, 340, 'CAPA 1'), (70, 90, 200, 'CAPA 2'),
                                         (71, 140, 60, 'CAPA 3')]):
        capa = _redond(foto(i, 640, 210), 22)
        capa.alpha_composite(_etiq(lab, AMARILLO if k == 2 else OSCURO,
                                   OSCURO if k == 2 else BLANCO, 46), (16, 150))
        cuerpo.alpha_composite(capa, (x, y))
    return cuerpo


TANDA10 = [
    ('Cifras',    'Lo que se vino abajo',                _caida),
    ('Cifras',    'Una se sale de la norma',             _excepcion),
    ('Cifras',    'La tendencia sobre la escena',        _tendencia_escena),
    ('Cifras',    'El experimento',                      _experimento),
    ('Cifras',    'Subir a todos borra la diferencia',   _nivelacion),
    ('Cifras',    'Lo que destacaba se vuelve el suelo', _techo_suelo),
    ('Cifras',    'La operación que lo explica',         _operacion),
    ('Cifras',    'El dato que no se publica',           _dato_ausente),
    ('Cifras',    'Magnitudes a la vista',               _magnitudes),
    ('Diagramas', 'Un sistema por capas',                _capas),
]

ORIGEN_POR_PIEZA = {
    'Lo que se vino abajo': 'R55', 'Una se sale de la norma': 'R56',
    'La tendencia sobre la escena': 'R58', 'El experimento': 'R61',
    'Subir a todos borra la diferencia': 'R71', 'Lo que destacaba se vuelve el suelo': 'R72',
    'La operación que lo explica': 'R98', 'El dato que no se publica': 'R99',
    'Magnitudes a la vista': 'P09', 'Un sistema por capas': 'P05',
}

FICHAS = {
    'Lo que se vino abajo': {
        'origen': 'R55', 'campos': ['antes', 'despues'],
        'cuando': 'Algo se sostenía y ahora cayó: se muestra el antes y el después.',
        'cuando_no': 'Nada se ha venido abajo.'},
    'Una se sale de la norma': {
        'origen': 'R56', 'campos': ['caso', 'detalle'],
        'cuando': 'Entre muchos casos parecidos, uno se sale de la regla.',
        'cuando_no': 'Todos los casos son iguales.'},
    'La tendencia sobre la escena': {
        'origen': 'R58', 'campos': ['escena', 'detalle'],
        'cuando': 'Una tendencia ocurre en un lugar concreto que conviene mostrar.',
        'cuando_no': 'La tendencia no tiene un lugar concreto.'},
    'El experimento': {
        'origen': 'R61', 'campos': ['montaje', 'detalle'],
        'cuando': 'Se explica cómo se midió algo: montaje, quién, dónde y cuándo.',
        'cuando_no': 'No hubo medición.'},
    'Subir a todos borra la diferencia': {
        'origen': 'R71', 'campos': ['escena'],
        'cuando': 'Igualar hacia arriba borra lo que distinguía a unos pocos.',
        'cuando_no': 'La igualdad no cambia la distancia entre nadie.'},
    'Lo que destacaba se vuelve el suelo': {
        'origen': 'R72', 'campos': ['asunto'],
        'cuando': 'Lo que era excepcional pasa a ser lo normal.',
        'cuando_no': 'Lo excepcional sigue siendo excepcional.'},
    'La operación que lo explica': {
        'origen': 'R98', 'campos': ['termino', 'resultado'],
        'cuando': 'Una cuenta simple explica el resultado mejor que una frase.',
        'cuando_no': 'No hay una operación que mostrar.'},
    'El dato que no se publica': {
        'origen': 'R99', 'campos': ['escena'],
        'cuando': 'Se sabe que algo ocurre, pero la cifra no existe públicamente.',
        'cuando_no': 'El dato sí se publicó.'},
    'Magnitudes a la vista': {
        'origen': 'P09', 'campos': ['cantidad 1', 'cantidad 2', 'cantidad 3'],
        'cuando': 'Tres cantidades se comparan con una escala visible.',
        'cuando_no': 'Las cantidades no tienen una unidad común.'},
    'Un sistema por capas': {
        'origen': 'P05', 'campos': ['capa inferior', 'capa intermedia', 'capa superior'],
        'cuando': 'Un conjunto se entiende mejor como capas que dependen unas de otras.',
        'cuando_no': 'El tema no tiene componentes.'},
}


def _escala(im, k=1.2):
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


for _cat, _nombre, _fn in TANDA10:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t10', _nombre), lambda _f=_fn: _escala(_f())), t, CX, 900, 'pop')
