# -*- coding: utf-8 -*-
# TANDA 6 DE PLANTILLAS -> ELEMENTOS NUEVOS (24-11-2026). Texto y cita (lo que queda del grupo 5).
#
# Siete plantillas, todas familias nuevas: R69, R70, R77, R81, R82, R95, R96.
# No hay formas de familias existentes en esta tanda.
from base import *
from catalogo1 import P
from tanda1 import _etiq
from tanda3 import _redond


# ── R69 · La cita que avanza: foto del autor junto a la cita ─────────────────────────────
def _cita_avanza():
    t = tarjeta(900, 330, OSCURO, 26)
    t.alpha_composite(_redond(foto(0, 170, 170), 20), (30, 80))
    t.alpha_composite(texto('"LO QUE IMPORTA', BEBAS(80), (255, 255, 255, 90)), (230, 40))
    t.alpha_composite(texto('ES LO QUE SE HACE"', BEBAS(80), AMARILLO), (230, 125))
    t.alpha_composite(texto('— quien lo dijo', REG(30), BLANCO), (230, 240))
    return sombra(t, 10, 170, 6)


# ── R70 · El remate de la cita: foto de la escena y el golpe debajo ──────────────────────
def _remate():
    cuerpo = nuevo(700, 420)
    cuerpo.alpha_composite(_redond(foto(1, 700, 230), 24), (0, 0))
    cuerpo.alpha_composite(tarjeta(700, 170, AMARILLO, 24), (0, 230))
    cuerpo.alpha_composite(texto('EL GOLPE', BEBAS(150), OSCURO), (50, 255))
    return cuerpo


# ── R77 · Cerrar volviendo a la apertura: foto de la escena a la derecha ─────────────────
def _cierre_circular():
    cuerpo = nuevo(760, 360)
    ini = texto('AL PRINCIPIO', BEBAS(64), BLANCO, pad=8, padx=20, fondo=OSCURO + (235,), radio=10)
    cuerpo.alpha_composite(ini, (20, 20))
    cuerpo.alpha_composite(icono('arrow-up', 80, AMARILLO, 6), (200, 110))
    fin = texto('TENÍA RAZÓN', BEBAS(72), OSCURO, pad=10, padx=24, fondo=AMARILLO + (255,), radio=10)
    cuerpo.alpha_composite(fin, (20, 220))
    cuerpo.alpha_composite(_redond(foto(2, 300, 300), 22), (440, 30))
    return cuerpo


# ── R81 · El replanteo: foto de quien relee, con las dos lecturas ────────────────────────
def _replanteo():
    cuerpo = nuevo(720, 240)
    izq = _redond(foto(3, 290, 190), 20)
    izq.alpha_composite(texto('MISMO DATO', BEBAS(44), BLANCO, pad=6, padx=14, fondo=OSCURO + (235,), radio=10), (14, 130))
    izq.alpha_composite(icono('check', 60, VERDE, 6), (210, 14))
    der = _redond(foto(4, 290, 190), 20)
    der.alpha_composite(texto('OTRO SENTIDO', BEBAS(44), OSCURO, pad=6, padx=14, fondo=AMARILLO + (255,), radio=10), (14, 130))
    cuerpo.alpha_composite(izq, (10, 25))
    cuerpo.alpha_composite(der, (420, 25))
    cuerpo.alpha_composite(icono('arrow-right', 60, BLANCO, 6), (318, 90))
    return cuerpo


# ── R82 · Más que A, es B: la escena de fondo con la definición encima ───────────────────
def _mas_que():
    cuerpo = nuevo(900, 460)
    cuerpo.alpha_composite(_redond(foto(5, 900, 460), 22), (0, 0))
    a = texto('MÁS QUE UN DETALLE', REG(56), (255, 255, 255, 230), pad=6, padx=18, fondo=OSCURO + (235,), radio=10)
    b = texto('ES UNA DEFINICIÓN', BEBAS(104), AMARILLO, pad=10, padx=24, fondo=OSCURO + (235,), radio=12)
    cuerpo.alpha_composite(a, (60, 150))
    cuerpo.alpha_composite(b, (60, 240))
    return cuerpo


# ── R95 · Lo que está prohibido: foto del objeto a la derecha ────────────────────────────
def _prohibido():
    t = tarjeta(900, 300, OSCURO, 24)
    d = ImageDraw.Draw(t)
    d.ellipse((30, 50, 130, 150), fill=ROJO + (255,))
    d.line((62, 82, 98, 118), fill=BLANCO + (255,), width=12)
    d.line((98, 82, 62, 118), fill=BLANCO + (255,), width=12)
    t.alpha_composite(texto('PROHIBIDO', BEBAS(96), BLANCO), (160, 40))
    t.alpha_composite(texto('salvo con permiso', REG(38), AMARILLO), (160, 136))
    t.alpha_composite(_redond(foto(6, 240, 250), 18), (630, 25))
    return sombra(t, 10, 170, 6)


# ── R96 · El trámite resuelto: foto de quien se ve afectado ──────────────────────────────
def _tramite():
    t = tarjeta(900, 280, BLANCO, 24)
    t.alpha_composite(_redond(foto(7, 240, 230), 20), (20, 25))
    t.alpha_composite(icono('check', 80, VERDE, 6), (300, 25))
    t.alpha_composite(texto('RESUELTO', BEBAS(116), OSCURO), (300, 125))
    t.alpha_composite(texto('CASO CERRADO', MONO(36), OSCURO), (302, 238))
    return sombra(t, 10, 170, 6)


TANDA6 = [
    ('Texto',      'Cita que se revela', _cita_avanza),
    ('Texto',      'Remate de la cita',             _remate),
    ('Diagramas',  'Cierre que vuelve al inicio',              _cierre_circular),
    ('Diagramas',  'Replanteo',     _replanteo),
    ('Texto',      'Más que A, es B',                          _mas_que),
    ('Marcas',     'Prohibición con excepción',                _prohibido),
    ('Documentos', 'Trámite resuelto',                         _tramite),
]

ORIGEN_POR_PIEZA = {
    'Cita que se revela': 'R69', 'Remate de la cita': 'R70',
    'Cierre que vuelve al inicio': 'R77', 'Replanteo': 'R81',
    'Más que A, es B': 'R82', 'Prohibición con excepción': 'R95', 'Trámite resuelto': 'R96',
}

FICHAS = {
    'Cita que se revela': {
        'origen': 'R69', 'campos': ['2 lineas de cita', 'quien lo dijo', 'etiqueta corta'],
        'cuando': 'Una frase citada se va revelando por partes y se atribuye a alguien.',
        'cuando_no': 'No hay frase citada ni atribución.'},
    'Remate de la cita': {
        'origen': 'R70', 'campos': ['ultima parte de la cita'],
        'cuando': 'La última parte de una cita es el golpe y conviene leerla sola.',
        'cuando_no': 'La cita no tiene un remate.'},
    'Cierre que vuelve al inicio': {
        'origen': 'R77', 'campos': ['frase inicial', 'confirmacion'],
        'cuando': 'El cierre confirma lo que se dijo al principio.',
        'cuando_no': 'El texto no tiene apertura que recuperar.'},
    'Replanteo': {
        'origen': 'R81', 'campos': ['etiqueta del dato', 'etiqueta de la lectura nueva'],
        'cuando': 'Un hecho ya contado se lee de otra forma sin cambiar el dato.',
        'cuando_no': 'El dato cambia de verdad.'},
    'Más que A, es B': {
        'origen': 'R82', 'campos': ['lo que parecía menor', 'la definición mayor'],
        'cuando': 'Algo que se tenía por menor resulta ser otra cosa más grande.',
        'cuando_no': 'La definición no cambia.'},
    'Prohibición con excepción': {
        'origen': 'R95', 'campos': ['lo prohibido', 'excepción'],
        'cuando': 'Una norma impide algo concreto, con o sin excepción.',
        'cuando_no': 'No hay ninguna norma que mencionar.'},
    'Trámite resuelto': {
        'origen': 'R96', 'campos': ['sujeto afectado', 'resolución'],
        'cuando': 'Una instancia oficial decidió y cerró un asunto.',
        'cuando_no': 'El asunto sigue abierto.'},
}


for _cat, _nombre, _fn in TANDA6:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t6', _nombre), _fn), t, CX, 900, 'pop')
