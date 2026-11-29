# -*- coding: utf-8 -*-
# TANDA 8 DE PLANTILLAS -> ELEMENTOS NUEVOS (24-11-2026). Comparación (grupo 2), primera parte.
#
# Diez plantillas: P02, R03, R12, R17, R24, R37, R41, R50, R57, R59.
# Cada una lleva sus fotos (los huecos de imagen obligatorios del índice). Escala 1.2, como la tanda 7.
# R50 («Antes y después») es forma de la familia que ya existe; las demás son familias nuevas.
from base import *
from catalogo1 import P
from tanda3 import _redond


def _foto_con(w, h, i, rotulo, col=OSCURO, col_txt=BLANCO, size=56, bn=False):
    f = _redond(foto(i, w, h, bn=bn), 20)
    f.alpha_composite(texto(rotulo, BEBAS(size), col_txt, pad=8, padx=16, fondo=col + (235,), radio=10),
                      (16, h - size - 44))
    return f


def _circulo(im):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).ellipse((0, 0, im.width - 1, im.height - 1), fill=255)
    out = im.convert('RGBA')
    out.putalpha(m)
    return out


def _etiq(txt, col=OSCURO, col_txt=BLANCO, size=52):
    return texto(txt, BEBAS(size), col_txt, pad=6, padx=14, fondo=col + (235,), radio=10)


# ── P02 · Contraste con un puente: dos estados unidos por un arco ────────────────────────
def _puente():
    cuerpo = nuevo(860, 320)
    cuerpo.alpha_composite(_foto_con(330, 220, 20, 'ESTADO A'), (10, 80))
    cuerpo.alpha_composite(_foto_con(330, 220, 21, 'ESTADO B', AMARILLO, OSCURO), (520, 80))
    ImageDraw.Draw(cuerpo).arc((340, 0, 520, 120), 180, 360, fill=AMARILLO + (255,), width=12)
    cuerpo.alpha_composite(_etiq('PUENTE', AMARILLO, OSCURO), (370, 40))
    return cuerpo


# ── R03 · Contraste entre dos fotografías: una foto grande y otra tachada ────────────────
def _contraste_fotos():
    cuerpo = nuevo(860, 440)
    cuerpo.alpha_composite(_foto_con(820, 230, 22, 'ESTO', AMARILLO, OSCURO), (20, 20))
    sm = _redond(foto(23, 360, 170, bn=True), 20)
    ImageDraw.Draw(sm).line((30, 20, 330, 150), fill=ROJO + (255,), width=14)
    sm.alpha_composite(_etiq('ESO NO', ROJO, BLANCO), (14, 110))
    cuerpo.alpha_composite(sm, (480, 260))
    return cuerpo


# ── R12 · Dos objetos y trazo de progreso: la escalera de la idea a la ejecución ─────────
def _trazo_progreso():
    cuerpo = nuevo(860, 380)
    cuerpo.alpha_composite(_foto_con(330, 200, 24, 'IDEA'), (10, 160))
    cuerpo.alpha_composite(_foto_con(330, 200, 25, 'EJECUCIÓN', AMARILLO, OSCURO), (520, 20))
    ImageDraw.Draw(cuerpo).line([(340, 300), (430, 300), (430, 120), (520, 120)], fill=AMARILLO + (255,), width=12)
    return cuerpo


# ── R17 · Dos objetos en contraste: un círculo frente a un rectángulo ────────────────────
def _contraste_objetos():
    cuerpo = nuevo(860, 380)
    cuerpo.alpha_composite(_circulo(foto(26, 300, 300)), (20, 30))
    cuerpo.alpha_composite(_etiq('A'), (30, 340))
    cuerpo.alpha_composite(_redond(foto(27, 420, 300), 20), (420, 50))
    cuerpo.alpha_composite(_etiq('B', AMARILLO, OSCURO), (430, 300))
    return cuerpo


# ── R24 · Dos fotografías conectadas: fotos instantáneas que se tocan ────────────────────
def _conectadas():
    cuerpo = nuevo(860, 360)
    cuerpo.alpha_composite(polaroid(foto(28, 300, 230), 14, None, -5), (40, 40))
    cuerpo.alpha_composite(polaroid(foto(29, 300, 230), 14, None, 4), (480, 80))
    return cuerpo


# ── R37 · Intercambio de prioridades: una barra que crece y otra que se encoge ───────────
def _intercambio():
    cuerpo = nuevo(860, 320)
    cuerpo.alpha_composite(tarjeta(820, 110, AMARILLO, 22), (20, 20))
    cuerpo.alpha_composite(texto('MÁS ESPACIO', BEBAS(64), OSCURO), (50, 36))
    cuerpo.alpha_composite(tarjeta(300, 110, OSCURO, 22), (20, 170))
    cuerpo.alpha_composite(_redond(foto(30, 300, 110), 22), (20, 170))
    cuerpo.alpha_composite(_etiq('MENOS', OSCURO, BLANCO, 56), (40, 230))
    return cuerpo


# ── R41 · Urgente frente a importante: un cuadrado rojo pequeño y un panel verde grande ──
def _urgente():
    cuerpo = nuevo(880, 440)
    urg = tarjeta(256, 256, ROJO, 22)
    urg.alpha_composite(_redond(foto(31, 232, 232), 16), (12, 12))
    cuerpo.alpha_composite(urg, (20, 40))
    cuerpo.alpha_composite(_etiq('URGENTE', ROJO, BLANCO), (20, 320))
    imp = tarjeta(560, 340, VERDE, 22)
    imp.alpha_composite(_redond(foto(32, 540, 320), 16), (10, 10))
    cuerpo.alpha_composite(imp, (300, 60))
    cuerpo.alpha_composite(_etiq('IMPORTANTE', VERDE, BLANCO), (320, 340))
    return cuerpo


# ── R50 · Antes y después: el antes en blanco y negro (forma de «Antes y después») ───────
def _antes_despues_flecha():
    cuerpo = nuevo(860, 300)
    cuerpo.alpha_composite(_foto_con(330, 230, 33, 'ANTES', bn=True), (10, 30))
    cuerpo.alpha_composite(_foto_con(330, 230, 34, 'DESPUÉS', AMARILLO, OSCURO), (520, 30))
    cuerpo.alpha_composite(icono('arrow-right', 70, BLANCO, 6), (380, 120))
    return cuerpo


# ── R57 · Dos opciones comparadas: dos fichas en columna, una más pesada ─────────────────
def _dos_opciones():
    cuerpo = nuevo(880, 440)
    a = tarjeta(420, 400, AMARILLO, 24)
    a.alpha_composite(_redond(foto(35, 380, 200), 18), (20, 20))
    a.alpha_composite(texto('OPCIÓN A', BEBAS(64), OSCURO), (20, 236))
    for k, t in enumerate(('rasgo uno', 'rasgo dos', 'rasgo tres')):
        a.alpha_composite(icono('check', 40, OSCURO, 5), (24, 300 + k * 36))
        a.alpha_composite(texto(t, REG(30), OSCURO), (76, 302 + k * 36))
    cuerpo.alpha_composite(a, (10, 20))
    b = tarjeta(360, 300, OSCURO, 24)
    b.alpha_composite(_redond(foto(36, 320, 150), 16), (20, 20))
    b.alpha_composite(texto('OPCIÓN B', BEBAS(56), BLANCO), (20, 186))
    b.alpha_composite(icono('check', 36, VERDE, 5), (24, 250))
    b.alpha_composite(texto('rasgo uno', REG(28), BLANCO), (72, 252))
    cuerpo.alpha_composite(b, (480, 100))
    return cuerpo


# ── R59 · La analogía cotidiana: pares de miniaturas unidos por líneas ───────────────────
def _analogia():
    cuerpo = nuevo(860, 400)
    d = ImageDraw.Draw(cuerpo)
    for k in range(3):
        y = 20 + k * 110
        cuerpo.alpha_composite(_redond(foto(37 + k, 230, 90), 14), (20, y))
        cuerpo.alpha_composite(_redond(foto(40 + k, 230, 90), 14), (610, y))
        d.line((250, y + 45, 610, y + 45), fill=AMARILLO + (255,), width=6)
    cuerpo.alpha_composite(_etiq('ASUNTO', OSCURO, BLANCO), (20, 350))
    cuerpo.alpha_composite(_etiq('CONOCIDO', AMARILLO, OSCURO), (610, 350))
    return cuerpo


TANDA8 = [
    ('Diagramas', 'Contraste con un puente',               _puente),
    ('Diagramas', 'Contraste entre dos fotos',             _contraste_fotos),
    ('Diagramas', 'Dos objetos con trazo de progreso',     _trazo_progreso),
    ('Diagramas', 'Dos objetos en contraste',              _contraste_objetos),
    ('Diagramas', 'Dos fotos conectadas',                  _conectadas),
    ('Diagramas', 'Intercambio de prioridades',            _intercambio),
    ('Diagramas', 'Urgente frente a importante',           _urgente),
    ('Diagramas', 'Antes y después (con flecha)',          _antes_despues_flecha),
    ('Diagramas', 'Dos opciones comparadas',               _dos_opciones),
    ('Diagramas', 'La analogía cotidiana',                 _analogia),
]

ORIGEN_POR_PIEZA = {
    'Contraste con un puente': 'P02', 'Contraste entre dos fotos': 'R03',
    'Dos objetos con trazo de progreso': 'R12', 'Dos objetos en contraste': 'R17',
    'Dos fotos conectadas': 'R24', 'Intercambio de prioridades': 'R37',
    'Urgente frente a importante': 'R41', 'Antes y después (con flecha)': 'R50',
    'Dos opciones comparadas': 'R57', 'La analogía cotidiana': 'R59',
}

FICHAS = {
    'Contraste con un puente': {
        'origen': 'P02', 'campos': ['estado A', 'estado B'],
        'cuando': 'Dos estados, opciones o enfoques se relacionan entre sí.',
        'cuando_no': 'No hay relación que explicar entre los dos lados.'},
    'Contraste entre dos fotos': {
        'origen': 'R03', 'campos': ['concepto 1', 'concepto 2'],
        'cuando': 'Dos conceptos que no deben confundirse se contrastan.',
        'cuando_no': 'Los dos conceptos son el mismo.'},
    'Dos objetos con trazo de progreso': {
        'origen': 'R12', 'campos': ['idea', 'ejecución'],
        'cuando': 'Dos objetos representan idea y ejecución, o avance.',
        'cuando_no': 'No hay avance entre los dos objetos.'},
    'Dos objetos en contraste': {
        'origen': 'R17', 'campos': ['objeto A', 'objeto B'],
        'cuando': 'Dos conceptos u objetos son diferentes.',
        'cuando_no': 'Los objetos se parecen.'},
    'Dos fotos conectadas': {
        'origen': 'R24', 'campos': ['actividad 1', 'actividad 2'],
        'cuando': 'Dos actividades o conceptos se relacionan entre sí.',
        'cuando_no': 'No hay relación entre ellos.'},
    'Intercambio de prioridades': {
        'origen': 'R37', 'campos': ['prioridad que gana', 'lo que se pierde'],
        'cuando': 'Elegir una prioridad implica ceder otra.',
        'cuando_no': 'No hay nada que ceder.'},
    'Urgente frente a importante': {
        'origen': 'R41', 'campos': ['urgente', 'importante'],
        'cuando': 'Lo que reclama atención ya se contrasta con lo que orienta la meta.',
        'cuando_no': 'No hay diferencia entre urgente e importante.'},
    'Dos opciones comparadas': {
        'origen': 'R57', 'campos': ['opción A', 'opción B'],
        'cuando': 'Dos opciones que no pesan igual se comparan.',
        'cuando_no': 'Las dos opciones pesan lo mismo.'},
    'La analogía cotidiana': {
        'origen': 'R59', 'campos': ['asunto', 'lo conocido'],
        'cuando': 'Algo desconocido se explica con algo cotidiano.',
        'cuando_no': 'No hay nada cotidiano que sirva de comparación.'},
}


def _escala(im, k=1.2):
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


for _cat, _nombre, _fn in TANDA8:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t8', _nombre), lambda _f=_fn: _escala(_f())), t, CX, 900, 'pop')
