# -*- coding: utf-8 -*-
# TANDA 7 DE PLANTILLAS -> ELEMENTOS NUEVOS (24-11-2026). Diagramas de idea (grupo 6), primera tanda.
#
# Diez plantillas: R29, R30, R32, R33, R34, R35, R36, R38, R40, R42.
# Todas son familias nuevas. Iconos de 60 a 90 px con trazo fino; tarjetas ajustadas al contenido.
from base import *
from catalogo1 import P
from tanda3 import _redond


def _caja(w, h, col, txt, col_txt, size=64):
    t = tarjeta(w, h, col, 20)
    t.alpha_composite(texto(txt, BEBAS(size), col_txt), (22, (h - size) // 2 - 6))
    return t


# ── R29 · Regla y excepción: la excepción como tarjeta destacada ─────────────────────────
def _regla_excepcion():
    cuerpo = nuevo(640, 300)
    cuerpo.alpha_composite(_caja(420, 96, OSCURO, 'REGLA GENERAL', BLANCO), (20, 20))
    cuerpo.alpha_composite(_caja(420, 96, AMARILLO, 'EXCEPCIÓN', OSCURO), (200, 150))
    return cuerpo


# ── R30 · Bifurcación por condición: una condición abre dos caminos ──────────────────────
def _bifurcacion():
    cuerpo = nuevo(680, 320)
    cuerpo.alpha_composite(texto('SI…', BEBAS(64), OSCURO, pad=8, padx=20, fondo=AMARILLO + (255,), radio=10), (260, 10))
    cuerpo.alpha_composite(icono('arrow-down', 60, BLANCO, 6), (300, 110))
    cuerpo.alpha_composite(_caja(250, 90, OSCURO, 'PASA A', BLANCO, 56), (20, 190))
    cuerpo.alpha_composite(_caja(250, 90, OSCURO, 'PASA B', BLANCO, 56), (410, 190))
    return cuerpo


# ── R32 · Resultado diferido: la acción de hoy y el efecto que llega después ─────────────
# ── R32 · Resultado diferido: foto de hoy y foto del después ─────────────────────────────
def _diferido():
    cuerpo = nuevo(760, 300)
    f1 = _redond(foto(6, 300, 220), 20)
    f1.alpha_composite(texto('HOY', BEBAS(64), BLANCO, pad=6, padx=16, fondo=OSCURO + (235,), radio=10), (16, 160))
    f2 = _redond(foto(7, 300, 220), 20)
    f2.alpha_composite(texto('DESPUÉS', BEBAS(64), OSCURO, pad=6, padx=16, fondo=AMARILLO + (255,), radio=10), (16, 160))
    cuerpo.alpha_composite(f1, (20, 40))
    cuerpo.alpha_composite(f2, (440, 40))
    cuerpo.alpha_composite(icono('arrow-right', 60, BLANCO, 6), (340, 130))
    return cuerpo


# ── R33 · Cuello de botella: muchas entradas, un único punto de salida ───────────────────
def _cuello():
    cuerpo = nuevo(680, 300)
    for i, y in enumerate((20, 110, 200)):
        cuerpo.alpha_composite(tarjeta(170, 70, OSCURO, 16), (20, y))
    cuerpo.alpha_composite(tarjeta(180, 46, AMARILLO, 14), (330, 127))
    cuerpo.alpha_composite(texto('UN PUNTO', BEBAS(52), OSCURO), (346, 131))
    return cuerpo


# ── R34 · Carga acumulada: tareas que se apilan hasta pesar ──────────────────────────────
def _carga():
    cuerpo = nuevo(520, 440)
    for k in range(5):
        cuerpo.alpha_composite(tarjeta(420, 56, OSCURO if k < 4 else AMARILLO, 14), (40, 400 - k * 64))
    cuerpo.alpha_composite(texto('CARGA', BEBAS(64), BLANCO), (40, 20))
    return cuerpo


# ── R35 · Interrupciones del foco: la meta y los avisos que la desvían ───────────────────
def _interrupciones():
    cuerpo = nuevo(520, 360)
    d = ImageDraw.Draw(cuerpo)
    for r, col in ((80, OSCURO), (56, BLANCO), (32, AMARILLO)):
        d.ellipse((260 - r, 180 - r, 260 + r, 180 + r), fill=col + (255,))
    for (x, y, t) in ((20, 40, 'AVISO'), (330, 30, 'RUIDO'), (60, 270, 'AVISO'), (340, 280, 'MENSAJE')):
        cuerpo.alpha_composite(texto(t, BEBAS(44), BLANCO, pad=6, padx=14, fondo=OSCURO + (235,), radio=10), (x, y))
    return cuerpo


# ── R36 · Corrección de rumbo: desvío, ajuste y retomar el camino ────────────────────────
def _correccion():
    cuerpo = nuevo(680, 300)
    d = ImageDraw.Draw(cuerpo)
    d.line([(30, 240), (200, 240), (290, 120), (400, 120), (460, 220), (640, 90)],
           fill=OSCURO + (255,), width=10, joint='curve')
    cuerpo.alpha_composite(texto('ERROR', BEBAS(52), BLANCO, pad=6, padx=14, fondo=ROJO + (255,), radio=10), (270, 30))
    cuerpo.alpha_composite(texto('AJUSTE', BEBAS(52), OSCURO, pad=6, padx=14, fondo=AMARILLO + (255,), radio=10), (420, 240))
    return cuerpo


# ── R38 · Barrera protectora: un límite que guarda lo esencial ───────────────────────────
# ── R38 · Barrera protectora: foto de lo esencial dentro de la barrera ───────────────────
def _barrera():
    cuerpo = nuevo(560, 360)
    card = tarjeta(220, 300, AMARILLO, 22)
    card.alpha_composite(_redond(foto(8, 190, 200), 18), (15, 15))
    card.alpha_composite(texto('LO ESENCIAL', BEBAS(44), OSCURO), (24, 232))
    cuerpo.alpha_composite(card, (40, 30))
    cuerpo.alpha_composite(tarjeta(90, 320, OSCURO, 14), (320, 20))
    cuerpo.alpha_composite(icono('shield', 70, BLANCO, 6), (330, 60))
    return cuerpo


# ── R40 · Requisitos de entrada: condición, recurso y acuerdo antes de empezar ───────────
def _requisitos():
    cuerpo = nuevo(560, 300)
    for i, t in enumerate(('CONDICIÓN', 'RECURSO', 'ACUERDO')):
        y = 20 + i * 92
        cuerpo.alpha_composite(tarjeta(470, 74, OSCURO, 16), (20, y))
        cuerpo.alpha_composite(icono('check', 46, VERDE, 5), (38, y + 14))
        cuerpo.alpha_composite(texto(t, BEBAS(46), BLANCO), (110, y + 12))
    return cuerpo


# ── R42 · Traspaso de responsabilidad: quien entrega y quien recibe ──────────────────────
def _traspaso():
    cuerpo = nuevo(680, 260)
    cuerpo.alpha_composite(tarjeta(230, 180, OSCURO, 22), (20, 40))
    cuerpo.alpha_composite(texto('ENTREGA', BEBAS(56), BLANCO), (52, 110))
    cuerpo.alpha_composite(icono('arrow-right', 70, AMARILLO, 6), (290, 100))
    cuerpo.alpha_composite(tarjeta(230, 180, AMARILLO, 22), (370, 40))
    cuerpo.alpha_composite(texto('RECIBE', BEBAS(56), OSCURO), (420, 110))
    return cuerpo


TANDA7 = [
    ('Diagramas', 'Regla y excepción',                   _regla_excepcion),
    ('Diagramas', 'Bifurcación por condición',           _bifurcacion),
    ('Diagramas', 'Resultado diferido',                  _diferido),
    ('Diagramas', 'Cuello de botella',                   _cuello),
    ('Diagramas', 'Carga acumulada',                     _carga),
    ('Diagramas', 'Interrupciones del foco',             _interrupciones),
    ('Diagramas', 'Corrección de rumbo',                 _correccion),
    ('Diagramas', 'Barrera protectora',                  _barrera),
    ('Diagramas', 'Requisitos de entrada',               _requisitos),
    ('Diagramas', 'Traspaso de responsabilidad',         _traspaso),
]

ORIGEN_POR_PIEZA = {
    'Regla y excepción': 'R29', 'Bifurcación por condición': 'R30', 'Resultado diferido': 'R32',
    'Cuello de botella': 'R33', 'Carga acumulada': 'R34', 'Interrupciones del foco': 'R35',
    'Corrección de rumbo': 'R36', 'Barrera protectora': 'R38', 'Requisitos de entrada': 'R40',
    'Traspaso de responsabilidad': 'R42',
}

FICHAS = {
    'Regla y excepción': {
        'origen': 'R29', 'campos': ['regla general', 'excepcion'],
        'cuando': 'Una regla general se matiza o contradice con una excepción.',
        'cuando_no': 'No hay excepción que mostrar.'},
    'Bifurcación por condición': {
        'origen': 'R30', 'campos': ['condicion', 'camino A', 'camino B'],
        'cuando': 'Una condición abre dos caminos distintos.',
        'cuando_no': 'Hay un único camino posible.'},
    'Resultado diferido': {
        'origen': 'R32', 'campos': ['accion de hoy', 'resultado posterior'],
        'cuando': 'Una acción de hoy produce un efecto que llega más tarde.',
        'cuando_no': 'El efecto es inmediato.'},
    'Cuello de botella': {
        'origen': 'R33', 'campos': ['punto limitante'],
        'cuando': 'Muchas entradas se frenan en un único punto que limita la salida.',
        'cuando_no': 'No hay un punto que limite el conjunto.'},
    'Carga acumulada': {
        'origen': 'R34', 'campos': ['capas de tareas'],
        'cuando': 'Pequeñas tareas se apilan hasta volverse una carga pesada.',
        'cuando_no': 'Las tareas no se acumulan.'},
    'Interrupciones del foco': {
        'origen': 'R35', 'campos': ['meta', 'avisos'],
        'cuando': 'Alguien avanza hacia una meta y los avisos lo desvían.',
        'cuando_no': 'No hay nada que distraiga.'},
    'Corrección de rumbo': {
        'origen': 'R36', 'campos': ['error', 'ajuste'],
        'cuando': 'Un desvío de la ruta se corrige y se retoma el camino.',
        'cuando_no': 'La ruta no se desvía.'},
    'Barrera protectora': {
        'origen': 'R38', 'campos': ['lo esencial', 'riesgo externo'],
        'cuando': 'Una regla o límite protege algo esencial de riesgos externos.',
        'cuando_no': 'No hay nada que proteger.'},
    'Requisitos de entrada': {
        'origen': 'R40', 'campos': ['condicion', 'recurso', 'acuerdo'],
        'cuando': 'Hay requisitos que cumplir antes de poder empezar.',
        'cuando_no': 'No se exige nada para empezar.'},
    'Traspaso de responsabilidad': {
        'origen': 'R42', 'campos': ['quien entrega', 'quien recibe'],
        'cuando': 'Una parte entrega y otra continúa sin perder lo importante.',
        'cuando_no': 'Nadie cambia de responsable.'},
}


def _escala(im, k=1.2):
    # Un poco más grande que la primera versión (pedido de John: 20 %).
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


for _cat, _nombre, _fn in TANDA7:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t7', _nombre), lambda _f=_fn: _escala(_f())), t, CX, 900, 'pop')
