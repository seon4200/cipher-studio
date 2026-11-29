# -*- coding: utf-8 -*-
# TANDA 12 DE PLANTILLAS -> ELEMENTOS NUEVOS (última). Diagramas (9): R65, R66, R67, R74, R80, R88, R89, R90, R91.
# Imágenes obligatorias según imageSlots.required (13 fotos):
#   R65 cadena+tapon · R66 escena+detalle · R67 conjunto · R74 escena · R80 pide+rechaza
#   R88 cruce · R89 caso+conjunto · R90 muestra · R91 detras
# Escala 1.2, como las tandas 7 a 11.
from base import *
from catalogo1 import P
from tanda3 import _redond


def _etiq(txt, col=OSCURO, col_txt=BLANCO, size=52):
    return texto(txt, BEBAS(size), col_txt, pad=6, padx=14, fondo=col + (235,), radio=10)


def _flecha(d, p, q, col, ancho=10, cabeza=22):
    import math
    d.line((p, q), fill=col, width=ancho)
    ang = math.atan2(q[1] - p[1], q[0] - p[0])
    a1 = (q[0] - cabeza * math.cos(ang - 0.5), q[1] - cabeza * math.sin(ang - 0.5))
    a2 = (q[0] - cabeza * math.cos(ang + 0.5), q[1] - cabeza * math.sin(ang + 0.5))
    d.polygon([q, a1, a2], fill=col)


def _circulo(im):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).ellipse((0, 0, im.width - 1, im.height - 1), fill=255)
    out = im.convert('RGBA')
    out.putalpha(m)
    return out


# ── R65 · El bloqueo: cadena que se detiene en un tapón rojo; lo de atrás queda apagado ─
def _bloqueo():
    cuerpo = nuevo(820, 460)
    cuerpo.alpha_composite(_redond(foto(4, 820, 230), 20), (0, 0))
    d = ImageDraw.Draw(cuerpo)
    for k in range(4):
        x = 40 + k * 190
        col = AMARILLO if k < 2 else (255, 255, 255, 60)
        d.ellipse((x, 290, x + 120, 410), outline=col if k != 2 else ROJO + (255,), width=12)
        if k < 3:
            _flecha(d, (x + 124, 350), (x + 186, 350), AMARILLO if k < 1 else (255, 255, 255, 80), 8, 16)
    cuerpo.alpha_composite(_circulo(foto(5, 120, 120)), (420, 290))
    d.ellipse((420, 290, 540, 410), outline=ROJO + (255,), width=12)
    cuerpo.alpha_composite(_etiq('TAPÓN', ROJO, BLANCO, 44), (420, 420))
    return cuerpo


# ── R66 · La onda que se propaga: arcos que salen de un borde y una escena cambiada ─────
def _onda():
    cuerpo = nuevo(820, 600)
    cuerpo.alpha_composite(_redond(foto(79, 820, 380), 20), (0, 0))
    d = ImageDraw.Draw(cuerpo)
    for k in range(4):
        r = 80 + k * 70
        d.arc((-r, 190 - r, r, 190 + r), 270, 90, fill=AMARILLO + (255,), width=10)
    cuerpo.alpha_composite(_redond(foto(80, 260, 170), 18), (540, 410))
    cuerpo.alpha_composite(_etiq('ONDA', AMARILLO, OSCURO, 56), (40, 40))
    cuerpo.alpha_composite(_etiq('DETALLE', OSCURO, BLANCO, 44), (550, 570))
    return cuerpo


# ── R67 · El inventario con función: tapa abierta con la escena y cuatro piezas con su trabajo ─
def _inventario():
    cuerpo = nuevo(820, 540)
    cuerpo.alpha_composite(_redond(foto(81, 820, 300), 20), (0, 0))
    d = ImageDraw.Draw(cuerpo)
    d.rounded_rectangle((0, 320, 820, 530), radius=20, fill=OSCURO + (255,))
    for k, ico in enumerate(['shield', 'target', 'bell', 'package']):
        x = 30 + k * 200
        d.rounded_rectangle((x, 350, x + 170, 510), radius=16, fill=(255, 255, 255, 30))
        cuerpo.alpha_composite(icono(ico, 70, AMARILLO, 4), (x + 50, 362))
        cuerpo.alpha_composite(texto(f'PIEZA {k + 1}', BEBAS(40), BLANCO, pad=4, padx=8), (x + 28, 450))
    return cuerpo


# ── R74 · Todos iguales: la misma escena repetida, sin nada que sobresalga ───────────────
def _todos_iguales():
    cuerpo = nuevo(820, 560)
    base_im = foto(82, 820, 560, bn=False)
    tw, th = 190, 150
    tile = base_im.crop((0, 0, 820, 560)).resize((tw, th), Image.LANCZOS)
    for r in range(3):
        for c in range(4):
            cuerpo.alpha_composite(_redond(tile, 14), (20 + c * 200, 40 + r * 170))
    cuerpo.alpha_composite(_etiq('TODOS IGUALES', AMARILLO, OSCURO, 56), (220, 510))
    return cuerpo


# ── R80 · El rechazo que lo origina todo: quien pide, una puerta cerrada, quien la cierra ─
def _rechazo():
    cuerpo = nuevo(860, 460)
    cuerpo.alpha_composite(_redond(foto(0, 300, 300), 20), (10, 60))
    cuerpo.alpha_composite(_redond(foto(3, 300, 300, bn=True), 20), (550, 60))
    d = ImageDraw.Draw(cuerpo)
    d.rounded_rectangle((380, 40, 480, 420), radius=10, fill=OSCURO + (255,), outline=BLANCO + (255,), width=6)
    d.line((400, 120, 460, 340), fill=ROJO + (255,), width=12)
    d.line((460, 120, 400, 340), fill=ROJO + (255,), width=12)
    _flecha(d, (330, 300), (370, 300), AMARILLO, 10, 18)
    cuerpo.alpha_composite(_etiq('PIDE', AMARILLO, OSCURO, 52), (20, 390))
    cuerpo.alpha_composite(_etiq('RECHAZA', ROJO, BLANCO, 52), (560, 390))
    return cuerpo


# ── R88 · La rejilla con un cruce: filas y columnas, y la foto donde se cruzan ───────────
def _rejilla():
    cuerpo = nuevo(740, 660)
    d = ImageDraw.Draw(cuerpo)
    for k in range(6):
        d.line((40 + k * 130, 40, 40 + k * 130, 620), fill=(255, 255, 255, 110), width=4)
        d.line((40, 40 + k * 116, 700, 40 + k * 116), fill=(255, 255, 255, 110), width=4)
    cuerpo.alpha_composite(_circulo(foto(85, 220, 220)), (300, 250))
    d.ellipse((290, 240, 530, 480), outline=AMARILLO + (255,), width=12)
    cuerpo.alpha_composite(_etiq('CRUCE', AMARILLO, OSCURO, 56), (300, 500))
    return cuerpo


# ── R89 · Del caso al sistema: el caso pequeño en el centro y el conjunto alrededor ──────
def _caso_sistema():
    cuerpo = nuevo(860, 520)
    cuerpo.alpha_composite(_redond(foto(87, 860, 520, bn=True), 20), (0, 0))
    d = ImageDraw.Draw(cuerpo)
    box = (280, 150, 580, 370)
    for p in [(0, 0), (860, 0), (0, 520), (860, 520)]:
        d.line((p, (box[0] if p[0] == 0 else box[2], box[1] if p[1] == 0 else box[3])),
               fill=AMARILLO + (255,), width=6)
    cuerpo.alpha_composite(_redond(foto(86, 300, 220), 16), (box[0], box[1]))
    d.rounded_rectangle((box[0] - 6, box[1] - 6, box[2] + 6, box[3] + 6), radius=18,
                        outline=AMARILLO + (255,), width=8)
    cuerpo.alpha_composite(_etiq('CASO', AMARILLO, OSCURO, 52), (box[0], box[1] - 60))
    cuerpo.alpha_composite(_etiq('SISTEMA', OSCURO, BLANCO, 52), (30, 460))
    return cuerpo


# ── R90 · Ya está en todas partes: el mismo ejemplar, repetido en cada rincón ────────────
def _ubicuidad():
    cuerpo = nuevo(780, 560)
    ejemplar = _redond(foto(88, 220, 150), 14)
    for r in range(3):
        for c in range(3):
            cuerpo.alpha_composite(ejemplar, (20 + c * 250, 30 + r * 170))
    cuerpo.alpha_composite(_etiq('EN TODAS PARTES', AMARILLO, OSCURO, 52), (200, 520))
    return cuerpo


# ── R91 · Lo cerrado que se abre: la barrera levantada y lo de atrás a la vista ──────────
def _acceso_abierto():
    cuerpo = nuevo(820, 500)
    cuerpo.alpha_composite(_redond(foto(89, 820, 500), 20), (0, 0))
    d = ImageDraw.Draw(cuerpo)
    d.rounded_rectangle((40, 90, 300, 130), radius=8, fill=ROJO + (255,))
    d.rounded_rectangle((40, 150, 300, 190), radius=8, fill=ROJO + (255,))
    d.line((40, 90, 40, 430), fill=BLANCO + (255,), width=10)
    _flecha(d, (480, 330), (640, 330), AMARILLO, 14, 26)
    cuerpo.alpha_composite(_etiq('ABIERTO', AMARILLO, OSCURO, 60), (560, 380))
    return cuerpo


TANDA12 = [
    ('Diagramas', 'El bloqueo',                       _bloqueo),
    ('Diagramas', 'La onda que se propaga',           _onda),
    ('Diagramas', 'El inventario con función',        _inventario),
    ('Diagramas', 'Todos iguales',                    _todos_iguales),
    ('Diagramas', 'El rechazo que lo origina todo',   _rechazo),
    ('Diagramas', 'La rejilla con un cruce',          _rejilla),
    ('Diagramas', 'Del caso al sistema',              _caso_sistema),
    ('Diagramas', 'Ya está en todas partes',          _ubicuidad),
    ('Diagramas', 'Lo cerrado que se abre',           _acceso_abierto),
]

ORIGEN_POR_PIEZA = {
    'El bloqueo': 'R65', 'La onda que se propaga': 'R66', 'El inventario con función': 'R67',
    'Todos iguales': 'R74', 'El rechazo que lo origina todo': 'R80', 'La rejilla con un cruce': 'R88',
    'Del caso al sistema': 'R89', 'Ya está en todas partes': 'R90', 'Lo cerrado que se abre': 'R91',
}

FICHAS = {
    'El bloqueo': {
        'origen': 'R65', 'campos': ['cadena', 'tapon'],
        'cuando': 'Una cadena que funcionaba se detiene en un punto concreto.',
        'cuando_no': 'Nada se interpone en la cadena.'},
    'La onda que se propaga': {
        'origen': 'R66', 'campos': ['escena', 'detalle'],
        'cuando': 'Algo recorre una superficie y cambia lo que encuentra.',
        'cuando_no': 'Nada se propaga por la escena.'},
    'El inventario con función': {
        'origen': 'R67', 'campos': ['conjunto'],
        'cuando': 'Abrir algo muestra piezas y cada una tiene un trabajo.',
        'cuando_no': 'No hay piezas que mostrar.'},
    'Todos iguales': {
        'origen': 'R74', 'campos': ['escena'],
        'cuando': 'Cosas que deberían distinguirse quedaron idénticas.',
        'cuando_no': 'Hay diferencias que sí se notan.'},
    'El rechazo que lo origina todo': {
        'origen': 'R80', 'campos': ['pide', 'rechaza'],
        'cuando': 'Una negativa es el origen de lo que viene después.',
        'cuando_no': 'No hubo negativa.'},
    'La rejilla con un cruce': {
        'origen': 'R88', 'campos': ['cruce'],
        'cuando': 'Importa el punto en que dos líneas se cruzan.',
        'cuando_no': 'No hay cruce que señalar.'},
    'Del caso al sistema': {
        'origen': 'R89', 'campos': ['caso', 'sistema'],
        'cuando': 'Un caso suelto pertenece a un conjunto más amplio.',
        'cuando_no': 'El caso no tiene conjunto que mostrar.'},
    'Ya está en todas partes': {
        'origen': 'R90', 'campos': ['ejemplar'],
        'cuando': 'Algo dejó de ser novedad porque está en casi todos lados.',
        'cuando_no': 'Lo que se muestra sigue siendo raro.'},
    'Lo cerrado que se abre': {
        'origen': 'R91', 'campos': ['detras'],
        'cuando': 'Una barrera cae y deja pasar a quien antes no podía.',
        'cuando_no': 'La barrera sigue cerrada.'},
}


def _escala(im, k=1.2):
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


for _cat, _nombre, _fn in TANDA12:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t12', _nombre), lambda _f=_fn: _escala(_f())), t, CX, 900, 'pop')
