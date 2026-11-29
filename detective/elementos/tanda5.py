# -*- coding: utf-8 -*-
# TANDA 5 DE PLANTILLAS -> ELEMENTOS NUEVOS (24-11-2026). Listas y texto y cita.
#
# Diez plantillas: R68, R94, R97, R100 (listas) y P35, R02, R18, R22, R25, R60 (texto y cita).
# Siete son familias nuevas: Documento con lectura guiada, Concepto en tarjeta, Claqueta de autoría,
# Varios intentos con resultado, Pide y entrega, Varias cosas a la vez, Mismo patrón en varios.
# Tres son FORMAS de familias que ya existen: Pregunta al espectador (R18), Subrayado que se dibuja (R25)
# y Cambio tachado (R60).
from base import *
from catalogo1 import P
from tanda1 import _circ, _etiq
from tanda3 import _redond


# ── R68 · Varios intentos, uno falla (familia nueva) ─────────────────────────────────────
def _intentos():
    cuerpo = nuevo(980, 520)
    x = 20
    for i, ok in enumerate((True, False, True)):
        p = polaroid(foto(i, 230, 250), 12, None, (-3, 2, -2)[i])
        cuerpo.alpha_composite(p, (x, 40))
        cuerpo.alpha_composite(icono('check' if ok else 'x', 80, VERDE if ok else ROJO, 8), (x + p.width - 100, 10))
        x += p.width + 16
    cuerpo.alpha_composite(texto('UNA FALLÓ', BEBAS(72), BLANCO, pad=10, padx=24, fondo=OSCURO + (235,), radio=12),
                           (300, 420))
    return cuerpo


# ── R94 · El engano en pasos: pide y entrega sin decir para que (familia nueva) ──────────
def _pide_entrega():
    cuerpo = nuevo(980, 460)
    izq = _redond(foto(15, 360, 300), 22)
    izq.alpha_composite(texto('PIDE', BEBAS(96), BLANCO, pad=10, padx=20, fondo=OSCURO + (235,), radio=12), (20, 200))
    der = _redond(foto(16, 360, 300), 22)
    der.alpha_composite(texto('ENTREGA', BEBAS(96), BLANCO, pad=10, padx=20, fondo=OSCURO + (235,), radio=12), (20, 200))
    cuerpo.alpha_composite(izq, (20, 60))
    cuerpo.alpha_composite(der, (600, 60))
    cuerpo.alpha_composite(_redond(foto(17, 180, 130), 18), (400, 190))
    cuerpo.alpha_composite(icono('arrow-right', 90, AMARILLO, 8), (420, 40))
    cuerpo.alpha_composite(texto('PARA QUÉ?', BEBAS(64), OSCURO, pad=10, padx=22, fondo=AMARILLO + (255,), radio=12),
                           (330, 370))
    return cuerpo


# ── R97 · Varias cosas a la vez: barras que corren en paralelo (familia nueva) ───────────
def _varias_a_la_vez():
    cuerpo = nuevo(900, 720)
    for i, (w, col, txt, col_txt) in enumerate(((760, AZUL, 'CORRE 1', BLANCO),
                                                (600, VERDE, 'CORRE 2', BLANCO),
                                                (440, AMARILLO, 'CORRE 3', OSCURO))):
        y = 30 + i * 130
        cuerpo.alpha_composite(tarjeta(w, 100, col, 50), (60, y))
        cuerpo.alpha_composite(texto(txt, BEBAS(52), col_txt), (90, y + 22))
    cuerpo.alpha_composite(_redond(foto(4, 780, 220), 22), (60, 460))
    return cuerpo


# ── R100 · El mismo patron en varios: tres piezas identicas (familia nueva) ──────────────
def _mismo_patron():
    cuerpo = nuevo(980, 420)
    for i in range(3):
        t = _redond(foto(19 + i, 270, 300), 24)
        t.alpha_composite(texto('MISMO', BEBAS(56), BLANCO, pad=8, padx=18, fondo=OSCURO + (235,), radio=10), (20, 230))
        cuerpo.alpha_composite(t, (40 + i * 310, 60))
    return cuerpo


# ── P35 · Documento con lectura guiada (familia nueva) ───────────────────────────────────
def _documento_guiado():
    cuerpo = nuevo(560, 620)
    pagina = tarjeta(420, 540, CREMA, 16)
    dib = ImageDraw.Draw(pagina)
    dib.rounded_rectangle((30, 30, 390, 90), 8, fill=OSCURO + (255,))
    for k in range(6):
        dib.rounded_rectangle((30, 120 + k * 48, 390 - (k % 3) * 40, 136 + k * 48), 6, fill=(170, 170, 170, 255))
    dib.rounded_rectangle((30, 420, 250, 470), 8, fill=AMARILLO + (255,))
    cuerpo.alpha_composite(sombra(pagina, 10, 170, 6), (0, 0))
    cuerpo.alpha_composite(icono('search', 130, AMARILLO, 12), (360, 380))
    return cuerpo


# ── R02 · Concepto destacado en tarjeta: se cuestiona la etiqueta (familia nueva) ────────
def _concepto_tarjeta():
    t = tarjeta(760, 300, OSCURO, 28)
    vieja = texto('etiqueta vieja', REG(40), BLANCO)
    t.alpha_composite(vieja, (40, 40))
    ImageDraw.Draw(t).line((40, 40 + vieja.height // 2, 40 + vieja.width, 40 + vieja.height // 2),
                           fill=ROJO + (255,), width=8)
    t.alpha_composite(texto('CONCEPTO', BEBAS(150), AMARILLO), (40, 120))
    return sombra(t, 10, 170, 6)


# ── R22 · Claqueta de autoria (familia nueva) ────────────────────────────────────────────
def _claqueta():
    cuerpo = nuevo(760, 420)
    cuerpo.alpha_composite(tarjeta(700, 260, OSCURO, 18), (30, 150))
    tapa = nuevo(700, 110)
    dib = ImageDraw.Draw(tapa)
    dib.rectangle((0, 0, 699, 109), fill=BLANCO + (255,))
    for k in range(0, 700, 110):
        dib.polygon([(k, 0), (k + 55, 0), (k + 15, 109), (k - 40, 109)], fill=OSCURO + (255,))
    cuerpo.alpha_composite(tapa, (30, 40))
    cuerpo.alpha_composite(texto('AUTORÍA', BEBAS(96), BLANCO), (80, 230))
    return cuerpo


# ── R18 · Pregunta central (forma de «Pregunta al espectador») ───────────────────────────
def _pregunta():
    t = tarjeta(820, 360, OSCURO, 30)
    t.alpha_composite(texto('POR QUÉ?', BEBAS(170), AMARILLO), (40, 70))
    return sombra(t, 10, 170, 6)


# ── R25 · Concepto con subrayado (forma de «Subrayado que se dibuja») ────────────────────
def _concepto_subrayado():
    w = texto('concepto clave', BEBAS(120), BLANCO, pad=0, fondo=OSCURO + (230,), radio=12)
    cuerpo = nuevo(w.width + 40, w.height + 60)
    cuerpo.alpha_composite(w, (20, 10))
    ImageDraw.Draw(cuerpo).line((30, w.height + 14, w.width + 10, w.height + 14), fill=AMARILLO + (255,), width=14)
    return cuerpo


# ── R60 · El desmentido (forma de «Cambio tachado») ──────────────────────────────────────
def _desmentido():
    a = _redond(foto(13, 520, 260), 22)
    ta = texto('TODOS LO CREEN', BEBAS(80), BLANCO, pad=10, padx=20, fondo=OSCURO + (235,), radio=12)
    a.alpha_composite(ta, (20, 170))
    ImageDraw.Draw(a).line((36, 170 + ta.height // 2, 36 + ta.width - 32, 170 + ta.height // 2), fill=ROJO + (255,), width=12)
    b = _redond(foto(14, 520, 260), 22)
    b.alpha_composite(texto('ESTO ES LO QUE PASA', BEBAS(80), OSCURO, pad=10, padx=20, fondo=AMARILLO + (255,), radio=12), (20, 170))
    return pila([a, b], 18)


TANDA5 = [
    ('Documentos', 'Documento con lectura guiada',             _documento_guiado),
    ('Texto',      'Concepto en tarjeta',                      _concepto_tarjeta),
    ('Texto',      'Pregunta al espectador (pregunta central)', _pregunta),
    ('Documentos', 'Claqueta de autoría',                      _claqueta),
    ('Marcas',     'Subrayado que se dibuja (concepto)',       _concepto_subrayado),
    ('Diagramas',  'Cambio tachado (desmentido)',              _desmentido),
    ('Cifras',     'Varios intentos con resultado',            _intentos),
    ('Personas',   'Pide y entrega',                           _pide_entrega),
    ('Diagramas',  'Varias cosas a la vez',                    _varias_a_la_vez),
    ('Personas',   'Mismo patrón en varios',                   _mismo_patron),
]

ORIGEN_POR_PIEZA = {
    'Documento con lectura guiada': 'P35', 'Concepto en tarjeta': 'R02',
    'Pregunta al espectador (pregunta central)': 'R18', 'Claqueta de autoría': 'R22',
    'Subrayado que se dibuja (concepto)': 'R25', 'Cambio tachado (desmentido)': 'R60',
    'Varios intentos con resultado': 'R68', 'Pide y entrega': 'R94',
    'Varias cosas a la vez': 'R97', 'Mismo patrón en varios': 'R100',
}

FICHAS = {
    'Documento con lectura guiada': {
        'origen': 'P35', 'campos': ['referencia', 'termino destacado'],
        'cuando': 'Se presenta un documento o una referencia y se lee una parte concreta de él.',
        'cuando_no': 'No hay documento que citar.'},
    'Concepto en tarjeta': {
        'origen': 'R02', 'campos': ['concepto', 'etiqueta a cuestionar'],
        'cuando': 'Se destaca un concepto y se pone en duda la forma en que se le llama.',
        'cuando_no': 'El concepto no necesita discutirse.'},
    'Claqueta de autoría': {
        'origen': 'R22', 'campos': ['titulo de la produccion'],
        'cuando': 'La frase habla de autoría, protagonismo o producción audiovisual.',
        'cuando_no': 'No hay nada de producción ni de autoría en la frase.'},
    'Varios intentos con resultado': {
        'origen': 'R68', 'campos': ['3 fotos', 'resultado de cada una'],
        'cuando': 'Se muestran varios intentos del mismo experimento y uno falla.',
        'cuando_no': 'Todos los intentos salen igual.'},
    'Pide y entrega': {
        'origen': 'R94', 'campos': ['lo que se pide', 'lo que se entrega', 'pregunta'],
        'cuando': 'Una parte pide y la otra entrega sin que se diga para qué.',
        'cuando_no': 'La intención se dice abiertamente.'},
    'Varias cosas a la vez': {
        'origen': 'R97', 'campos': ['3 cosas en paralelo'],
        'cuando': 'Se muestran varias cosas que ocurren al mismo tiempo.',
        'cuando_no': 'Las cosas ocurren una después de otra.'},
    'Mismo patrón en varios': {
        'origen': 'R100', 'campos': ['patron', '3 ejemplares'],
        'cuando': 'El mismo patrón se repite en ejemplares distintos.',
        'cuando_no': 'Los ejemplos no se parecen.'},
}


for _cat, _nombre, _fn in TANDA5:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t5', _nombre), _fn), t, CX, 900, 'pop')
