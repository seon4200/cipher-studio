# -*- coding: utf-8 -*-
# TANDA 9 DE PLANTILLAS -> ELEMENTOS NUEVOS (24-11-2026).
# Comparación (7): R62, R64, R73, R78, R79, R83, R93. Cifras (3): R54, R63, R92.
# Cada una con composición propia. R79 va dibujada (sin foto): así lo indica su plantilla.
# Escala 1.2, como las tandas 7 y 8.
from base import *
from catalogo1 import P
from tanda3 import _redond


def _foto_con(w, h, i, rotulo, col=OSCURO, col_txt=BLANCO, size=56):
    f = _redond(foto(i, w, h), 20)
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


# ── R62 · Dos hipótesis en pie: mismo tamaño y mismo peso visual ─────────────────────────
def _hipotesis():
    cuerpo = nuevo(880, 360)
    cuerpo.alpha_composite(_foto_con(380, 260, 41, 'HIPÓTESIS 1'), (10, 50))
    cuerpo.alpha_composite(_foto_con(380, 260, 42, 'HIPÓTESIS 2', AMARILLO, OSCURO), (490, 50))
    cuerpo.alpha_composite(_etiq('?', BLANCO, OSCURO, 72), (410, 140))
    return cuerpo


# ── R64 · El matiz final: lo que parece y un recorte circular de lo que no hace ──────────
def _matiz():
    cuerpo = nuevo(860, 380)
    cuerpo.alpha_composite(_foto_con(560, 300, 43, 'LO QUE PARECE', OSCURO, BLANCO, 52), (10, 40))
    cuerpo.alpha_composite(_circulo(foto(44, 220, 220)), (600, 150))
    cuerpo.alpha_composite(_etiq('NO HACE', ROJO, BLANCO, 56), (610, 110))
    return cuerpo


# ── R73 · La concesión antes del giro: se concede, luego «pero» ──────────────────────────
def _concesion():
    cuerpo = nuevo(860, 340)
    cuerpo.alpha_composite(_redond(foto(45, 300, 260), 20), (10, 40))
    cuerpo.alpha_composite(_etiq('SÍ', VERDE, BLANCO, 56), (20, 250))
    cuerpo.alpha_composite(_etiq('PERO', AMARILLO, OSCURO, 110), (340, 120))
    cuerpo.alpha_composite(_redond(foto(46, 300, 260), 20), (550, 40))
    cuerpo.alpha_composite(_etiq('AHORA', OSCURO, BLANCO, 56), (560, 250))
    return cuerpo


# ── R78 · Rasgo por rasgo: dos opciones y una marca por cada atributo ────────────────────
def _rasgos():
    cuerpo = nuevo(860, 420)
    cuerpo.alpha_composite(_redond(foto(47, 300, 180), 18), (30, 20))
    cuerpo.alpha_composite(_redond(foto(48, 300, 180), 18), (530, 20))
    cuerpo.alpha_composite(_etiq('OPCIÓN A', AMARILLO, OSCURO, 48), (40, 205))
    cuerpo.alpha_composite(_etiq('OPCIÓN B', OSCURO, BLANCO, 48), (540, 205))
    for k, t in enumerate(('rasgo 1', 'rasgo 2', 'rasgo 3')):
        y = 270 + k * 50
        cuerpo.alpha_composite(icono('check', 40, VERDE, 5), (60, y))
        cuerpo.alpha_composite(texto(t, REG(34), BLANCO), (340, y + 2))
        cuerpo.alpha_composite(icono('x', 40, ROJO, 5), (720, y))
    return cuerpo


# ── R79 · Antes y después dibujado: sin foto, con formas (así lo marca su plantilla) ─────
def _dibujado():
    cuerpo = nuevo(860, 340)
    a = tarjeta(340, 300, OSCURO, 24)
    ImageDraw.Draw(a).ellipse((120, 60, 220, 160), fill=BLANCO + (255,))
    a.alpha_composite(_etiq('ANTES', BLANCO, OSCURO, 52), (20, 230))
    b = tarjeta(440, 300, AMARILLO, 24)
    ImageDraw.Draw(b).ellipse((120, 20, 340, 240), fill=OSCURO + (255,))
    b.alpha_composite(_etiq('DESPUÉS', OSCURO, BLANCO, 52), (20, 230))
    cuerpo.alpha_composite(a, (10, 20))
    cuerpo.alpha_composite(icono('arrow-right', 44, BLANCO, 5), (352, 140))
    cuerpo.alpha_composite(b, (390, 20))
    return cuerpo


# ── R83 · Deja de X, empieza Y: una pieza sobre otra, con una flecha que baja ────────────
def _deja_empieza():
    cuerpo = nuevo(700, 600)
    a = _redond(foto(49, 620, 220), 20)
    ImageDraw.Draw(a).line((40, 30, 580, 190), fill=ROJO + (255,), width=14)
    a.alpha_composite(_etiq('DEJA DE', ROJO, BLANCO, 56), (16, 160))
    cuerpo.alpha_composite(a, (40, 20))
    cuerpo.alpha_composite(icono('arrow-down', 80, AMARILLO, 7), (300, 250))
    b = _redond(foto(50, 620, 220), 20)
    b.alpha_composite(_etiq('EMPIEZA', VERDE, BLANCO, 56), (16, 160))
    cuerpo.alpha_composite(b, (40, 350))
    return cuerpo


# ── R93 · De la comodidad a la acción: quieto, un umbral y el otro lado en marcha ────────
def _umbral():
    cuerpo = nuevo(860, 340)
    cuerpo.alpha_composite(_redond(foto(51, 330, 260, bn=True), 20), (10, 40))
    cuerpo.alpha_composite(_etiq('QUIETO', OSCURO, BLANCO, 52), (20, 250))
    ImageDraw.Draw(cuerpo).line((430, 20, 430, 320), fill=AMARILLO + (255,), width=12)
    cuerpo.alpha_composite(_etiq('UMBRAL', AMARILLO, OSCURO, 48), (370, 0))
    cuerpo.alpha_composite(_redond(foto(52, 330, 260), 20), (520, 40))
    cuerpo.alpha_composite(_etiq('EN MARCHA', AMARILLO, OSCURO, 52), (530, 250))
    return cuerpo


# ── R54 · Lo que venía subiendo: dos imágenes y una línea que sube entre ellas ───────────
def _subiendo():
    cuerpo = nuevo(860, 380)
    cuerpo.alpha_composite(_redond(foto(53, 400, 260), 20), (10, 20))
    cuerpo.alpha_composite(_redond(foto(54, 400, 260), 20), (450, 20))
    cuerpo.alpha_composite(_etiq('ANTES', OSCURO, BLANCO, 48), (24, 230))
    cuerpo.alpha_composite(_etiq('DESPUÉS', AMARILLO, OSCURO, 48), (464, 230))
    ImageDraw.Draw(cuerpo).line([(30, 360), (200, 330), (360, 300), (520, 250), (700, 200), (830, 130)],
                                fill=AMARILLO + (255,), width=10)
    return cuerpo


# ── R63 · Proporción desigual: un campo de puntos con pocos marcados ─────────────────────
def _desigual():
    cuerpo = nuevo(860, 420)
    d = ImageDraw.Draw(cuerpo)
    marcados = {5, 37, 80}
    for r in range(8):
        for c in range(12):
            k = r * 12 + c
            x, y = 40 + c * 45, 40 + r * 42
            if k in marcados:
                d.ellipse((x - 14, y - 14, x + 14, y + 14), fill=AMARILLO + (255,))
            else:
                d.ellipse((x - 9, y - 9, x + 9, y + 9), fill=(255, 255, 255, 110))
    cuerpo.alpha_composite(_redond(foto(55, 240, 170), 18), (600, 40))
    cuerpo.alpha_composite(_etiq('POCOS', AMARILLO, OSCURO, 52), (610, 230))
    cuerpo.alpha_composite(_etiq('MUCHOS', OSCURO, BLANCO, 52), (40, 380))
    return cuerpo


# ── R92 · El precio que alcanza: el objeto y la etiqueta de precio ───────────────────────
def _precio():
    cuerpo = nuevo(860, 420)
    cuerpo.alpha_composite(_redond(foto(56, 560, 360), 22), (20, 40))
    cuerpo.alpha_composite(texto('PRECIO', BEBAS(80), OSCURO, pad=10, padx=24, fondo=AMARILLO + (255,), radio=12),
                           (620, 80))
    return cuerpo


TANDA9 = [
    ('Diagramas', 'Dos hipótesis en pie',                  _hipotesis),
    ('Diagramas', 'El matiz final',                        _matiz),
    ('Diagramas', 'La concesión antes del giro',           _concesion),
    ('Diagramas', 'Rasgo por rasgo',                       _rasgos),
    ('Diagramas', 'Antes y después (dibujado)',            _dibujado),
    ('Diagramas', 'Deja de X, empieza Y',                  _deja_empieza),
    ('Diagramas', 'De la comodidad a la acción',           _umbral),
    ('Cifras',    'Lo que venía subiendo',                 _subiendo),
    ('Cifras',    'Proporción desigual',                   _desigual),
    ('Cifras',    'Precio sobre la escena (objeto)',       _precio),
]

ORIGEN_POR_PIEZA = {
    'Dos hipótesis en pie': 'R62', 'El matiz final': 'R64', 'La concesión antes del giro': 'R73',
    'Rasgo por rasgo': 'R78', 'Antes y después (dibujado)': 'R79', 'Deja de X, empieza Y': 'R83',
    'De la comodidad a la acción': 'R93', 'Lo que venía subiendo': 'R54', 'Proporción desigual': 'R63',
    'Precio sobre la escena (objeto)': 'R92',
}

FICHAS = {
    'Dos hipótesis en pie': {
        'origen': 'R62', 'campos': ['hipotesis 1', 'hipotesis 2'],
        'cuando': 'Dos explicaciones rivales siguen sin resolverse.',
        'cuando_no': 'Una de las dos explicaciones ya está descartada.'},
    'El matiz final': {
        'origen': 'R64', 'campos': ['lo que parece', 'lo que no hace'],
        'cuando': 'Se cierra corrigiendo lo que se acaba de decir.',
        'cuando_no': 'No hay nada que matizar.'},
    'La concesión antes del giro': {
        'origen': 'R73', 'campos': ['lo que se concede', 'el giro'],
        'cuando': 'Se reconoce el lado bueno y la frase gira hacia el pero.',
        'cuando_no': 'No hay concesión que hacer.'},
    'Rasgo por rasgo': {
        'origen': 'R78', 'campos': ['opcion A', 'opcion B', '3 rasgos'],
        'cuando': 'Dos opciones se comparan atributo por atributo.',
        'cuando_no': 'Las opciones no tienen atributos comparables.'},
    'Deja de X, empieza Y': {
        'origen': 'R83', 'campos': ['lo que se deja', 'lo que se empieza'],
        'cuando': 'Se manda cambiar una conducta por otra.',
        'cuando_no': 'No se pide cambiar nada.'},
    'De la comodidad a la acción': {
        'origen': 'R93', 'campos': ['lado quieto', 'lado en marcha'],
        'cuando': 'Se muestra el paso de pensarlo a hacerlo.',
        'cuando_no': 'No hay paso que dar.'},
    'Lo que venía subiendo': {
        'origen': 'R54', 'campos': ['antes', 'despues'],
        'cuando': 'Algo venía creciendo desde antes del principio mostrado.',
        'cuando_no': 'La serie no sube.'},
    'Proporción desigual': {
        'origen': 'R63', 'campos': ['muchos', 'pocos'],
        'cuando': 'De una cantidad enorme solo una parte minúscula cuenta.',
        'cuando_no': 'La proporción es equilibrada.'},
}


def _escala(im, k=1.2):
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


for _cat, _nombre, _fn in TANDA9:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t9', _nombre), lambda _f=_fn: _escala(_f())), t, CX, 900, 'pop')
