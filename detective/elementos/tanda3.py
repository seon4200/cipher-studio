# -*- coding: utf-8 -*-
# TANDA 3 DE PLANTILLAS -> ELEMENTOS NUEVOS (24-11-2026).
#
# Seis plantillas de imagen y rotulos: R49, R52, R53, R85, R86, R87. Cada una es una familia nueva.
# Con esta tanda queda cubierto el grupo «imagen y rotulos» (26 plantillas en el inventario).
from base import *
from catalogo1 import P
from tanda1 import _etiq


def _redond(im, r=24):
    """Imagen con esquinas redondeadas y sombra."""
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = im.convert('RGBA').copy(); out.putalpha(m)
    return sombra(out, 10, 170, 6)


# ── R49 · Imagen a toda pagina: una imagen grande de lo que nombra la frase ─────────────
def _toda():
    f = _redond(foto(0, 860, 560), 26)
    return pila([f, _etiq('TÍTULO DE LA IMAGEN', BEBAS(56), BLANCO, OSCURO)], 16)


# ── R52 · Imagen y bloque al lado: una afirmacion concreta junto a su escena ────────────
def _bloque():
    f = _redond(foto(1, 380, 300), 22)
    dato = tarjeta(430, 300, CREMA, 22)
    dato.alpha_composite(texto('2 de cada 3', BEBAS(96), OSCURO), (30, 40))
    dato.alpha_composite(texto('afirmación concreta', REG(30), OSCURO), (30, 180))
    return fila([f, dato], 18)


# ── R53 · Una principal y dos apoyos: asunto principal con dos detalles colgados ────────
def _principal():
    p = _redond(foto(2, 440, 300), 22)
    a = _redond(foto(3, 230, 170), 16)
    b = _redond(foto(4, 230, 170), 16)
    cuerpo = nuevo(900, 620)
    cuerpo.alpha_composite(p, (230, 0))
    cuerpo.alpha_composite(a, (20, 360))
    cuerpo.alpha_composite(b, (600, 360))
    dib = ImageDraw.Draw(cuerpo)
    x_p, y_p = 230 + p.width // 2, p.height - 20
    dib.line((x_p, y_p, 20 + a.width // 2, 360), fill=AMARILLO + (255,), width=8)
    dib.line((x_p, y_p, 600 + b.width // 2, 360), fill=AMARILLO + (255,), width=8)
    return pila([cuerpo, _etiq('el asunto principal', BEBAS(54), BLANCO, OSCURO)], 14)


# ── R85 · El lugar senalado: un punto marcado sobre el sitio del hecho ──────────────────
def _lugar():
    f = foto(5, 860, 520).copy()
    dib = ImageDraw.Draw(f)
    x, y = 430, 230
    dib.ellipse((x - 60, y - 60, x + 60, y + 60), outline=AMARILLO + (255,), width=12)
    dib.ellipse((x - 12, y - 12, x + 12, y + 12), fill=ROJO + (255,))
    return pila([_redond(f, 24), _etiq('AQUÍ', BEBAS(64), BLANCO, ROJO)], 14)


# ── R86 / R87 · Pantalla del aparato y gesto sobre la pantalla (dos piezas, mismo telefono) ──
def _pantalla(gesto=False):
    tel = nuevo(360, 660)
    ImageDraw.Draw(tel).rounded_rectangle((0, 0, 359, 659), 48, fill=OSCURO + (255,))
    scr = foto(7 if gesto else 6, 320, 600).copy()
    m = Image.new('L', (320, 600), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 319, 599), 36, fill=255)
    scr.putalpha(m)
    tel.alpha_composite(scr, (20, 30))
    if gesto:
        x, y = 180, 300
        ImageDraw.Draw(tel).ellipse((x - 44, y - 44, x + 44, y + 44), outline=AMARILLO + (255,), width=10)
        tel.alpha_composite(icono('arrow-up-right', 120, AMARILLO, 10), (x + 30, y - 160))
    return pila([sombra(tel, 10, 170, 6), _etiq('toca aquí' if gesto else 'la pantalla', BEBAS(60), BLANCO, OSCURO)], 14)


TANDA3 = [
    ('Objetos',   'Imagen a toda página',      _toda),
    ('Documentos', 'Imagen con bloque al lado', _bloque),
    ('Objetos',   'Principal con dos apoyos',  _principal),
    ('Marcas',    'Lugar señalado',            _lugar),
    ('Pantallas', 'Pantalla del aparato',      lambda: _pantalla(False)),
    ('Pantallas', 'Gesto sobre la pantalla',   lambda: _pantalla(True)),
]

ORIGEN_POR_PIEZA = {
    'Imagen a toda página': 'R49', 'Imagen con bloque al lado': 'R52', 'Principal con dos apoyos': 'R53',
    'Lugar señalado': 'R85', 'Pantalla del aparato': 'R86', 'Gesto sobre la pantalla': 'R87',
}

FICHAS = {
    'Imagen a toda página': {
        'origen': 'R49', 'campos': ['titulo', 'imagen', 'etiquetas', 'pie'],
        'cuando': 'La frase nombra a una persona, un lugar o una cosa que merece verse entera.',
        'cuando_no': 'La frase compara o explica algo que necesita dos imágenes.'},
    'Imagen con bloque al lado': {
        'origen': 'R52', 'campos': ['dato', 'escena'],
        'cuando': 'Una afirmación concreta necesita la escena de la que habla al lado.',
        'cuando_no': 'No hay una escena que ilustre el dato.'},
    'Principal con dos apoyos': {
        'origen': 'R53', 'campos': ['asunto principal', '2 detalles'],
        'cuando': 'Un asunto principal se matiza con dos detalles que cuelgan de él.',
        'cuando_no': 'Hay un solo asunto, sin detalles.'},
    'Lugar señalado': {
        'origen': 'R85', 'campos': ['titulo', 'lugar', 'que hay alli'],
        'cuando': 'La frase sitúa un hecho en un sitio concreto.',
        'cuando_no': 'El hecho no tiene un lugar concreto.'},
    'Pantalla del aparato': {
        'origen': 'R86', 'campos': ['titulo', 'captura de la pantalla'],
        'cuando': 'La interfaz de un aparato es el sujeto de la frase.',
        'cuando_no': 'El aparato no importa en la frase.'},
    'Gesto sobre la pantalla': {
        'origen': 'R87', 'campos': ['titulo', 'lugar del toque', 'direccion'],
        'cuando': 'Hay una acción concreta sobre un aparato: dónde toca el dedo y hacia dónde va.',
        'cuando_no': 'Se describe la pantalla sin ninguna acción.'},
}

for _cat, _nombre, _fn in TANDA3:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t3', _nombre), _fn), t, CX, 900, 'pop')
