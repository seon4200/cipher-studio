# -*- coding: utf-8 -*-
# TANDA 11 DE PLANTILLAS -> ELEMENTOS NUEVOS. Diagramas (10): P10, R26, R27, R31, R43, R44, R45, R46, R47, R48.
# Imágenes obligatorias según imageSlots.required:
#   P10 imagen que se divide (9 fragmentos) · R31 imagen visible.  El resto es solo forma.
# Escala 1.2, como las tandas 7 a 10.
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


# ── P10 · Del caos a la estructura: nueve fragmentos de una foto, ordenados en cuadrícula ─
def _caos_estructura():
    cuerpo = nuevo(640, 560)
    base_im = foto(75, 480, 480)
    tam = 480 // 3
    for r in range(3):
        for c in range(3):
            frag = base_im.crop((c * tam, r * tam, (c + 1) * tam, (r + 1) * tam))
            cuerpo.alpha_composite(_redond(frag, 8), (60 + c * (tam + 4), 30 + r * (tam + 4)))
    cuerpo.alpha_composite(_etiq('ORDEN', AMARILLO, OSCURO, 60), (60, 490))
    return cuerpo


# ── R26 · Rompecabezas que se completa: cuatro piezas, una que falta y se aproxima ───────
def _rompecabezas():
    cuerpo = nuevo(600, 460)
    d = ImageDraw.Draw(cuerpo)
    cols = [OSCURO, OSCURO, OSCURO, OSCURO]
    for k, (x, y) in enumerate([(30, 30), (200, 30), (30, 200), (200, 200)]):
        if k == 3:
            d.rounded_rectangle((x, y, x + 150, y + 150), radius=18, outline=AMARILLO + (255,), width=8)
            continue
        d.rounded_rectangle((x, y, x + 150, y + 150), radius=18, fill=cols[k] + (255,))
    d.rounded_rectangle((400, 240, 550, 390), radius=18, fill=AMARILLO + (255,))
    cuerpo.alpha_composite(_etiq('ACCIÓN', AMARILLO, OSCURO, 56), (400, 400))
    _flecha(d, (390, 300), (370, 300), AMARILLO, 10)
    return cuerpo


# ── R27 · Proyector hacia un resultado: bobinas, un haz y una estrella en el marco ───────
def _proyector():
    import math
    cuerpo = nuevo(780, 460)
    d = ImageDraw.Draw(cuerpo)
    for cx, cy in [(120, 120), (120, 300)]:
        d.ellipse((cx - 70, cy - 70, cx + 70, cy + 70), outline=BLANCO + (255,), width=10)
        for k in range(3):
            a = k * 2 * math.pi / 3
            d.line((cx, cy, cx + 55 * math.cos(a), cy + 55 * math.sin(a)), fill=BLANCO + (255,), width=8)
    d.polygon([(200, 170), (200, 250), (500, 330), (500, 90)], fill=AMARILLO + (90,))
    d.rectangle((520, 80, 760, 340), outline=AMARILLO + (255,), width=12)
    cx, cy, R, r = 640, 210, 80, 34
    star = []
    for k in range(10):
        rad = R if k % 2 == 0 else r
        a = -math.pi / 2 + k * math.pi / 5
        star.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    d.polygon(star, fill=AMARILLO + (255,))
    cuerpo.alpha_composite(_etiq('ALGÚN DÍA', OSCURO, BLANCO, 56), (520, 370))
    return cuerpo


# ── R31 · Lo visible y lo oculto: la foto arriba y, debajo, la capa que no se muestra ────
def _visible_oculto():
    cuerpo = nuevo(540, 560)
    cuerpo.alpha_composite(_redond(foto(76, 540, 340), 20), (0, 0))
    d = ImageDraw.Draw(cuerpo)
    d.rounded_rectangle((0, 340, 540, 560), radius=20, fill=(0, 0, 0, 200))
    for k in range(4):
        x = 30 + k * 125
        d.rounded_rectangle((x, 380, x + 100, 520), radius=14, outline=AMARILLO + (255,), width=6)
    cuerpo.alpha_composite(_etiq('VISIBLE', BLANCO, OSCURO, 48), (20, 296))
    cuerpo.alpha_composite(_etiq('OCULTO', AMARILLO, OSCURO, 48), (360, 296))
    return cuerpo


# ── R43 · Umbral de cambio: presión que se acumula sobre un bloque hasta que cede ────────
def _umbral_cambio():
    cuerpo = nuevo(720, 460)
    d = ImageDraw.Draw(cuerpo)
    d.line((40, 400, 680, 400), fill=BLANCO + (255,), width=10)
    d.line((40, 180, 680, 180), fill=AMARILLO + (255,), width=8)
    cuerpo.alpha_composite(_etiq('UMBRAL', AMARILLO, OSCURO, 44), (560, 130))
    for k in range(3):
        _flecha(d, (240 + k * 70, 20 + k * 2), (240 + k * 70, 90), BLANCO, 8, 16)
    d.rounded_rectangle((200, 110, 400, 260), radius=18, fill=OSCURO + (255,), outline=BLANCO + (255,), width=6)
    d.polygon([(420, 250), (520, 170), (560, 210), (460, 290)], fill=AMARILLO + (255,))
    d.rounded_rectangle((470, 230, 620, 320), radius=18, fill=OSCURO + (255,), outline=AMARILLO + (255,), width=6)
    return cuerpo


# ── R44 · Fuerzas en conflicto: dos flechas opuestas sobre un mismo punto ────────────────
def _fuerzas():
    cuerpo = nuevo(900, 340)
    d = ImageDraw.Draw(cuerpo)
    _flecha(d, (40, 170), (330, 170), AMARILLO, 16, 30)
    _flecha(d, (860, 170), (570, 170), ROJO, 16, 30)
    d.rounded_rectangle((380, 110, 520, 230), radius=22, fill=OSCURO + (255,), outline=BLANCO + (255,), width=6)
    cuerpo.alpha_composite(_etiq('IMPULSO', AMARILLO, OSCURO, 48), (60, 250))
    cuerpo.alpha_composite(_etiq('RESISTENCIA', ROJO, BLANCO, 48), (560, 250))
    return cuerpo


# ── R45 · Palanca y apoyo: una barra sobre un apoyo, un peso grande y un gesto pequeño ─
def _palanca():
    cuerpo = nuevo(860, 420)
    d = ImageDraw.Draw(cuerpo)
    d.polygon([(380, 300), (460, 300), (420, 240)], fill=BLANCO + (255,))
    d.line((80, 240, 800, 170), fill=AMARILLO + (255,), width=20)
    d.rounded_rectangle((60, 120, 240, 240), radius=16, fill=OSCURO + (255,), outline=BLANCO + (255,), width=5)
    cuerpo.alpha_composite(_etiq('PESO', OSCURO, BLANCO, 44), (80, 80))
    _flecha(d, (690, 330), (690, 220), AMARILLO, 12, 26)
    cuerpo.alpha_composite(_etiq('GESTO', AMARILLO, OSCURO, 44), (650, 340))
    return cuerpo


# ── R46 · Estímulo y respuesta: señal, sistema, reacción ─────────────────────────────────
def _estimulo():
    cuerpo = nuevo(900, 320)
    d = ImageDraw.Draw(cuerpo)
    cuerpo.alpha_composite(icono('bell', 110, AMARILLO, 5), (20, 100))
    _flecha(d, (160, 160), (290, 160), BLANCO, 10, 22)
    d.rounded_rectangle((300, 90, 560, 230), radius=22, fill=OSCURO + (255,), outline=BLANCO + (255,), width=6)
    cuerpo.alpha_composite(_etiq('SISTEMA', OSCURO, BLANCO, 46), (360, 120))
    _flecha(d, (570, 160), (690, 160), BLANCO, 10, 22)
    d.ellipse((700, 80, 880, 260), fill=AMARILLO + (255,))
    for k in range(3):
        d.arc((740 - k * 20, 120 - k * 20, 840 + k * 20, 200 + k * 20), 200, 340, fill=OSCURO + (255,), width=8)
    return cuerpo


# ── R47 · Inercia del hábito: un anillo que sigue girando solo, con flecha de movimiento ─
def _inercia():
    import math
    cuerpo = nuevo(520, 520)
    d = ImageDraw.Draw(cuerpo)
    d.ellipse((60, 60, 460, 460), outline=AMARILLO + (255,), width=26)
    a = math.radians(-60)
    x, y = 260 + 200 * math.cos(a), 260 + 200 * math.sin(a)
    tang = a + math.pi / 2
    tip = (x + 40 * math.cos(tang), y + 40 * math.sin(tang))
    b1 = (x + 26 * math.cos(tang + 2.4), y + 26 * math.sin(tang + 2.4))
    b2 = (x + 26 * math.cos(tang - 2.4), y + 26 * math.sin(tang - 2.4))
    d.polygon([tip, b1, b2], fill=AMARILLO + (255,))
    cuerpo.alpha_composite(_etiq('HÁBITO', OSCURO, BLANCO, 64), (170, 230))
    cuerpo.alpha_composite(_etiq('SIN EMPUJE', BLANCO, OSCURO, 40), (150, 300))
    return cuerpo


# ── R48 · Abanico de posibilidades: un punto de partida y tres caminos con su final ──────
def _abanico():
    cuerpo = nuevo(860, 560)
    d = ImageDraw.Draw(cuerpo)
    d.ellipse((40, 250, 110, 320), fill=AMARILLO + (255,))
    for k, y in enumerate((90, 280, 470)):
        d.line((110, 285, 480, y + 40), fill=BLANCO + (255,), width=10)
        d.rounded_rectangle((480, y, 820, y + 80), radius=18, fill=OSCURO + (255,),
                            outline=BLANCO + (255,), width=4)
        cuerpo.alpha_composite(_etiq(f'POSIBLE {k + 1}', AMARILLO if k == 1 else OSCURO,
                                     OSCURO if k == 1 else BLANCO, 40), (500, y + 22))
    return cuerpo


TANDA11 = [
    ('Diagramas', 'Del caos a la estructura',        _caos_estructura),
    ('Diagramas', 'Rompecabezas que se completa',    _rompecabezas),
    ('Diagramas', 'Proyector hacia un resultado',    _proyector),
    ('Diagramas', 'Lo visible y lo oculto',          _visible_oculto),
    ('Diagramas', 'Umbral de cambio',                _umbral_cambio),
    ('Diagramas', 'Fuerzas en conflicto',            _fuerzas),
    ('Diagramas', 'Palanca y apoyo',                 _palanca),
    ('Diagramas', 'Estímulo y respuesta',            _estimulo),
    ('Diagramas', 'Inercia del hábito',              _inercia),
    ('Diagramas', 'Abanico de posibilidades',        _abanico),
]

ORIGEN_POR_PIEZA = {
    'Del caos a la estructura': 'P10', 'Rompecabezas que se completa': 'R26',
    'Proyector hacia un resultado': 'R27', 'Lo visible y lo oculto': 'R31',
    'Umbral de cambio': 'R43', 'Fuerzas en conflicto': 'R44', 'Palanca y apoyo': 'R45',
    'Estímulo y respuesta': 'R46', 'Inercia del hábito': 'R47', 'Abanico de posibilidades': 'R48',
}

FICHAS = {
    'Del caos a la estructura': {
        'origen': 'P10', 'campos': ['imagen'],
        'cuando': 'Un conjunto se entiende al ordenar sus piezas.',
        'cuando_no': 'Las piezas no forman un conjunto que ordenar.'},
    'Rompecabezas que se completa': {
        'origen': 'R26', 'campos': ['accion'],
        'cuando': 'Falta una sola parte para que el conjunto quede completo.',
        'cuando_no': 'El conjunto ya está completo.'},
    'Proyector hacia un resultado': {
        'origen': 'R27', 'campos': ['resultado'],
        'cuando': 'Se proyecta un resultado que todavía no existe.',
        'cuando_no': 'El resultado ya ocurrió.'},
    'Lo visible y lo oculto': {
        'origen': 'R31', 'campos': ['visible', 'oculto'],
        'cuando': 'Lo que se ve no cuenta todo lo que hay detrás.',
        'cuando_no': 'No hay nada detrás de lo que se ve.'},
    'Umbral de cambio': {
        'origen': 'R43', 'campos': ['presion', 'cede'],
        'cuando': 'Una presión sostenida rompe algo que parecía inmóvil.',
        'cuando_no': 'La presión no llega a superar el límite.'},
    'Fuerzas en conflicto': {
        'origen': 'R44', 'campos': ['impulso', 'resistencia'],
        'cuando': 'Dos fuerzas opuestas actúan sobre lo mismo.',
        'cuando_no': 'Solo hay una fuerza en juego.'},
    'Palanca y apoyo': {
        'origen': 'R45', 'campos': ['peso', 'gesto'],
        'cuando': 'Un gesto pequeño mueve algo grande con el apoyo adecuado.',
        'cuando_no': 'No hay apoyo que aproveche el gesto.'},
    'Estímulo y respuesta': {
        'origen': 'R46', 'campos': ['estimulo', 'respuesta'],
        'cuando': 'Una señal llega a un sistema y este reacciona.',
        'cuando_no': 'No hay señal ni reacción que mostrar.'},
    'Inercia del hábito': {
        'origen': 'R47', 'campos': ['habito'],
        'cuando': 'Un hábito sigue funcionando sin empuje constante.',
        'cuando_no': 'El hábito no está en marcha.'},
    'Abanico de posibilidades': {
        'origen': 'R48', 'campos': ['posibilidad 1', 'posibilidad 2', 'posibilidad 3'],
        'cuando': 'Desde un mismo punto hay varios desenlaces posibles.',
        'cuando_no': 'Solo hay un desenlace posible.'},
}


def _escala(im, k=1.2):
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


for _cat, _nombre, _fn in TANDA11:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t11', _nombre), lambda _f=_fn: _escala(_f())), t, CX, 900, 'pop')
