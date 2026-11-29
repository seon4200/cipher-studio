# -*- coding: utf-8 -*-
# TANDA 4 DE PLANTILLAS -> ELEMENTOS NUEVOS (24-11-2026). Listas y secuencias.
#
# Diez plantillas: P01, P04, P06, P07, P08, R39, R51, R75, R76, R84.
# Seis son familias nuevas: Causas que convergen, Recorrido en tres actos, De ruido a señal, Efecto dominó,
# Tres casos en fila, La lista que crece y remata. Las otras cuatro son FORMAS de familias que ya existen:
# Línea de tiempo con evento (P06), Ciclo en círculo (P07), Cuadrícula de íconos repetidos (R76) y
# Órbita de repetición (R84).
from base import *
from catalogo1 import P
from tanda1 import _circ
from tanda3 import _redond


# ── P01 · Causas que convergen (familia nueva) ───────────────────────────────────────────
def _causas():
    W_, H_ = 980, 620
    cuerpo = nuevo(W_, H_)
    cx, cy = 490, 260
    cajas = [texto(t, BOLD(34), BLANCO, pad=12, padx=22, fondo=OSCURO + (235,), radio=12)
             for t in ('CAUSA A', 'CAUSA B', 'CAUSA C')]
    pos = [(60, 40), (640, 40), (350, 470)]
    dib = ImageDraw.Draw(cuerpo)
    for (x, y), c in zip(pos, cajas):                       # lineas primero, debajo de todo
        dib.line((x + c.width // 2, y + c.height // 2, cx, cy), fill=AMARILLO + (255,), width=8)
    cuerpo.alpha_composite(_circ(0, 300, AMARILLO, 14), (cx - 170, cy - 170))
    for (x, y), c in zip(pos, cajas):
        cuerpo.alpha_composite(c, (x, y))
    return cuerpo


# ── P04 · Recorrido en tres actos (familia nueva) ────────────────────────────────────────
def _tres_actos():
    partes = [(1, 'PLANTEAR', AZUL, BLANCO), (2, 'PROBAR', AMARILLO, OSCURO), (3, 'RESOLVER', VERDE, BLANCO)]
    cajas = [texto(f'{n}  {t}', BEBAS(64), col_txt, pad=14, padx=26, fondo=fondo + (255,), radio=14)
             for n, t, fondo, col_txt in partes]
    flecha = lambda: icono('arrow-right', 70, OSCURO, 6)
    return fila([cajas[0], flecha(), cajas[1], flecha(), cajas[2]], 10)


# ── P06 · Hitos en el tiempo (forma de «Línea de tiempo con evento») ─────────────────────
def _hitos():
    anos = ('2019', '2021', '2023', '2026')
    W_ = 900
    cuerpo = nuevo(W_, 240)
    dib = ImageDraw.Draw(cuerpo)
    y = 110
    dib.line((60, y, W_ - 60, y), fill=BLANCO + (255,), width=8)
    for i, a in enumerate(anos):
        x = 60 + i * (W_ - 120) // (len(anos) - 1)
        dib.ellipse((x - 16, y - 16, x + 16, y + 16), fill=AMARILLO + (255,))
        cuerpo.alpha_composite(texto(a, BEBAS(60), BLANCO, pad=6, fondo=OSCURO + (235,), radio=10), (x - 50, y + 30))
    return cuerpo


# ── P07 · Ciclo que continua (forma de «Ciclo en círculo») ───────────────────────────────
def _ciclo():
    W_ = H_ = 620
    cuerpo = nuevo(W_, H_)
    cx = cy = W_ // 2; R = 210
    ImageDraw.Draw(cuerpo).ellipse((cx - R, cy - R, cx + R, cy + R), outline=AMARILLO + (255,), width=10)
    for k, p in enumerate(('PLANEAR', 'HACER', 'REVISAR', 'MEJORAR')):
        ang = -math.pi / 2 + k * math.pi / 2
        x, y = cx + R * math.cos(ang), cy + R * math.sin(ang)
        et = texto(p, BOLD(34), BLANCO, pad=12, padx=20, fondo=OSCURO + (240,), radio=14)
        cuerpo.alpha_composite(et, (int(x - et.width / 2), int(y - et.height / 2)))
    return cuerpo


# ── P08 · De ruido a señal (familia nueva) ───────────────────────────────────────────────
def _ruido_senal():
    W_, H_ = 980, 640
    cuerpo = nuevo(W_, H_)
    dib = ImageDraw.Draw(cuerpo)
    for i in range(6):                                     # opciones descartadas, en gris
        x = 40 + i * 155
        dib.rounded_rectangle((x, 20, x + 130, 110), 16, fill=(205, 205, 210, 240))
    dib.polygon([(40, 160), (940, 160), (600, 380), (380, 380)], fill=AZUL + (235,))   # el criterio
    dib.rounded_rectangle((400, 470, 580, 580), 18, fill=AMARILLO + (255,))              # la elegida
    cuerpo.alpha_composite(icono('check', 90, OSCURO, 8), (445, 485))
    return cuerpo


# ── R39 · Efecto domino (familia nueva) ──────────────────────────────────────────────────
def _domino():
    W_, H_ = 980, 440
    cuerpo = nuevo(W_, H_)
    for i in range(5):
        ficha = nuevo(70, 260)
        ImageDraw.Draw(ficha).rounded_rectangle((0, 0, 69, 259), 12, fill=BLANCO + (255,))
        ficha = ficha.rotate(-8 + i * 4, expand=True, resample=Image.BICUBIC)
        cuerpo.alpha_composite(sombra(ficha, 6, 150, 4), (40 + i * 150, 80))
    final = nuevo(200, 260)
    ImageDraw.Draw(final).rounded_rectangle((0, 0, 199, 259), 16, fill=ROJO + (255,))
    cuerpo.alpha_composite(final, (760, 80))
    cuerpo.alpha_composite(texto('EFECTO FINAL', BOLD(34), BLANCO, pad=10, padx=18, fondo=OSCURO + (235,), radio=10),
                           (560, 380))
    return cuerpo


# ── R51 · Tres casos en fila (familia nueva) ─────────────────────────────────────────────
def _tres_casos():
    cuerpo = nuevo(980, 560)
    x = 20
    for i, giro in enumerate((-3, 2, -2)):
        p = polaroid(foto(i, 230, 280), 12, None, giro)
        cuerpo.alpha_composite(p, (x, 40))
        cuerpo.alpha_composite(texto(str(i + 1), BEBAS(96), OSCURO, pad=8, padx=22, fondo=AMARILLO + (255,), radio=40),
                               (x + 20, 20))
        x += p.width + 20
    ImageDraw.Draw(cuerpo).line((150, 490, 830, 490), fill=AMARILLO + (255,), width=8)
    return cuerpo


# ── R75 · La lista que crece y remata (familia nueva) ────────────────────────────────────
def _lista_crece():
    cuerpo = nuevo(900, 620)
    y = 20
    for t in ('primer dato', 'segundo dato', 'tercer dato'):
        fila_ = fila([icono('check', 60, AMARILLO, 6),
                      texto(t, REG(44), BLANCO, pad=10, padx=20, fondo=OSCURO + (230,), radio=12)], 16)
        cuerpo.alpha_composite(fila_, (40, y))
        y += 110
    cuerpo.alpha_composite(texto('LO MÁS FUERTE', BEBAS(96), BLANCO, pad=14, padx=40, fondo=ROJO + (255,), radio=16),
                           (40, y + 20))
    cuerpo.alpha_composite(_redond(foto(10, 300, 420), 22), (580, 20))
    return cuerpo


# ── R76 · Varios de lo mismo, con icono (forma de «Cuadrícula de íconos repetidos») ──────
def _iconos_rotulo():
    cuerpo = nuevo(900, 680)
    cuerpo.alpha_composite(_redond(foto(11, 390, 200), 20), (30, 20))
    cuerpo.alpha_composite(_redond(foto(12, 390, 200), 20), (480, 20))
    y = 250
    for ic, t in (('clock', 'TIEMPO'), ('check', 'PRUEBAS'), ('arrow-up', 'CRECIMIENTO')):
        card = tarjeta(840, 110, OSCURO, 20)
        card.alpha_composite(icono(ic, 70, AMARILLO, 6), (24, 20))
        card.alpha_composite(texto(t, BEBAS(64), BLANCO), (130, 22))
        cuerpo.alpha_composite(card, (30, y))
        y += 130
    return cuerpo


# ── R84 · Lo que siempre vuelve (forma de «Órbita de repetición») ────────────────────────
def _tramos():
    cuerpo = nuevo(980, 360)
    for i in range(4):
        cuerpo.alpha_composite(polaroid(foto(i + 2, 160, 180), 10, None, 0), (20 + i * 230, 60))
    ImageDraw.Draw(cuerpo).line((80, 330, 900, 330), fill=AMARILLO + (255,), width=8)
    cuerpo.alpha_composite(icono('rotate-cw', 100, AMARILLO, 8), (440, 230))
    return cuerpo


TANDA4 = [
    ('Personas',   'Causas que convergen',                       _causas),
    ('Diagramas',  'Recorrido en tres actos',                    _tres_actos),
    ('Tiempo',     'Línea de tiempo con evento (hitos)',         _hitos),
    ('Diagramas',  'Ciclo en círculo (repetición)',              _ciclo),
    ('Cifras',     'De ruido a señal',                           _ruido_senal),
    ('Diagramas',  'Efecto dominó',                              _domino),
    ('Documentos', 'Tres casos en fila',                         _tres_casos),
    ('Texto',      'La lista que crece y remata',                _lista_crece),
    ('Cifras',     'Cuadrícula de íconos repetidos (con rótulo)', _iconos_rotulo),
    ('Personas',   'Órbita de repetición (tramos)',              _tramos),
]

ORIGEN_POR_PIEZA = {
    'Causas que convergen': 'P01', 'Recorrido en tres actos': 'P04',
    'Línea de tiempo con evento (hitos)': 'P06', 'Ciclo en círculo (repetición)': 'P07',
    'De ruido a señal': 'P08', 'Efecto dominó': 'R39', 'Tres casos en fila': 'R51',
    'La lista que crece y remata': 'R75', 'Cuadrícula de íconos repetidos (con rótulo)': 'R76',
    'Órbita de repetición (tramos)': 'R84',
}

FICHAS = {
    'Causas que convergen': {
        'origen': 'P01', 'campos': ['protagonista', '3 causas'],
        'cuando': 'Varios factores contribuyen a un mismo resultado o se relacionan alrededor de un protagonista.',
        'cuando_no': 'Hay una sola causa.'},
    'Recorrido en tres actos': {
        'origen': 'P04', 'campos': ['3 pasos (texto corto)'],
        'cuando': 'La frase explica una secuencia o un procedimiento en tres partes.',
        'cuando_no': 'El proceso tiene otro número de pasos o no es una secuencia.'},
    'De ruido a señal': {
        'origen': 'P08', 'campos': ['titulo', 'criterio', 'opcion elegida'],
        'cuando': 'La frase explica cómo se elige una opción o se descarta información con un criterio.',
        'cuando_no': 'No hay criterio ni selección en la frase.'},
    'Efecto dominó': {
        'origen': 'R39', 'campos': ['primer gesto', 'efecto final'],
        'cuando': 'Un primer gesto provoca una cadena de cambios hasta un efecto final.',
        'cuando_no': 'Los hechos no tienen relación causal entre sí.'},
    'Tres casos en fila': {
        'origen': 'R51', 'campos': ['3 fotos', 'titulo'],
        'cuando': 'Tres ejemplos distintos sostienen la misma afirmación.',
        'cuando_no': 'Hay un solo ejemplo o los casos no apoyan lo mismo.'},
    'La lista que crece y remata': {
        'origen': 'R75', 'campos': ['3 datos', 'lo mas fuerte'],
        'cuando': 'Se enumeran cosas que se suman y la última es la más fuerte.',
        'cuando_no': 'Todos los elementos pesan lo mismo.'},
}


for _cat, _nombre, _fn in TANDA4:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t4', _nombre), _fn), t, CX, 900, 'pop')
