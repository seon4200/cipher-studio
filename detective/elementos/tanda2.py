# -*- coding: utf-8 -*-
# TANDA 2 DE PLANTILLAS -> ELEMENTOS NUEVOS (24-11-2026).
#
# Diez plantillas: R11, R13, R14, R15, R16, R19, R20, R21, R23, R28.
# Cuatro son familias nuevas (Persona con objeto de apoyo, Foto horizontal con acción,
# Foto vertical con recorrido, Órbita de repetición). Las demas son FORMAS de familias que ya existen
# (Nombre con insignia, Tres etiquetas sobre persona, Foto con apoyo): mismo elemento, otra manera de dibujarlo.
from base import *
from catalogo1 import P
from tanda1 import _circ, _etiq


def _tachada(txt, color=ROJO):
    """Etiqueta con una linea cruzando el texto: condicion que falta."""
    t = texto(txt, BOLD(38), BLANCO, pad=12, padx=26, fondo=color + (235,), radio=14)
    ImageDraw.Draw(t).line((14, t.height // 2, t.width - 14, t.height // 2), fill=(255, 255, 255, 255), width=7)
    return t


# ── R11 · Retrato con llamada a la accion (forma de «Nombre con insignia») ───────────────
def _llamada():
    f = _circ(7, 360, AZUL, 14)
    nombre = texto('NIKOLA TESLA', BEBAS(70), BLANCO, pad=12, padx=30, fondo=AZUL + (255,), radio=10)
    boton = fila([texto('HACER', BEBAS(72), OSCURO, pad=14, padx=40, fondo=AMARILLO + (255,), radio=40),
                  icono('arrow-right', 64, OSCURO, 5)], 12)
    return pila([f, nombre, boton], 12)


# ── R13 · Tres condiciones que faltan (forma de «Tres etiquetas sobre persona») ──────────
def _condiciones():
    f = _circ(9, 340, ROJO, 14)
    etiq = pila([_tachada(t) for t in ('SIN RECONOCIMIENTO', 'SIN EXPERIENCIA', 'SIN CONEXIONES')], 14, centro=False)
    return fila([f, etiq], 30)


# ── R16 · Tres pasos (forma de «Tres etiquetas sobre persona») ───────────────────────────
def _pasos():
    f = _circ(10, 340, AMARILLO, 14)
    etiq = pila([_etiq(f'{n}  {t}', BOLD(38), OSCURO, AMARILLO)
                 for n, t in enumerate(('INTENTAR', 'APRENDER', 'CRECER'), 1)], 14, centro=False)
    return fila([f, etiq], 30)


# ── R14 · Persona con objeto de apoyo (familia nueva) ────────────────────────────────────
def _objeto_apoyo():
    f = _circ(2, 360)
    apoyo = _circ(4, 220, AMARILLO, 12)
    return pila([fila([f, apoyo], 10), _etiq('ACTUAR', BEBAS(64), OSCURO, AMARILLO)], 16)


# ── R15 / R28 · Foto horizontal con accion (familia nueva, dos formas) ───────────────────
def _impulso(cierre=False):
    foto_h = polaroid(foto(5, 520, 300), 14, None, -2)
    txt, col = ('TOMA ACCIÓN', VERDE) if cierre else ('EMPEZAR', AZUL)
    boton = texto(txt, BEBAS(72), BLANCO, pad=12, padx=34, fondo=col + (255,), radio=12)
    return pila([foto_h, boton], 14)


# ── R19 / R23 · Foto vertical con recorrido (familia nueva, dos formas) ──────────────────
def _recorrido(atravesar=False):
    v = polaroid(foto(6, 300, 420), 14, None, 2)
    flecha = icono('arrow-right' if atravesar else 'arrow-up', 130, AMARILLO, 10)
    etq = _etiq('ATRAVESAR' if atravesar else 'HOY', BEBAS(72), BLANCO, OSCURO)
    return pila([fila([v, flecha], 16), etq], 14)


# ── R20 · Orbita de repeticion (familia nueva) ───────────────────────────────────────────
def _orbita():
    f = _circ(0, 340)
    W_, H_ = f.width + 120, f.height + 120
    cuerpo = nuevo(W_, H_)
    ImageDraw.Draw(cuerpo).ellipse((30, 60, W_ - 30, H_ - 60), outline=AMARILLO + (255,), width=10)
    cuerpo.alpha_composite(f, (60, 60))
    cuerpo.alpha_composite(icono('rotate-cw', 110, AMARILLO, 10), (W_ - 120, 0))
    return pila([cuerpo, _etiq('OTRA VEZ', BEBAS(64), BLANCO, OSCURO)], 14)


# ── R21 · Dos fotografias y boton (forma de «Foto con apoyo») ────────────────────────────
def _dos_boton():
    a = polaroid(foto(8, 300, 240), 12, None, -4)
    b = polaroid(foto(9, 300, 240), 12, None, 4)
    cuerpo = nuevo(a.width + 120, a.height + 40)
    cuerpo.alpha_composite(a, (0, 0))
    cuerpo.alpha_composite(b, (cuerpo.width - b.width, 20))
    boton = texto('USARLO', BEBAS(72), BLANCO, pad=12, padx=34, fondo=VERDE + (255,), radio=12)
    return pila([cuerpo, boton], 14)


TANDA2 = [
    ('Personas',   'Nombre con insignia (con botón)',              _llamada),
    ('Personas',   'Tres etiquetas sobre persona (condiciones)',   _condiciones),
    ('Personas',   'Tres etiquetas sobre persona (pasos)',         _pasos),
    ('Personas',   'Persona con objeto de apoyo',                  _objeto_apoyo),
    ('Personas',   'Foto horizontal con acción (impulso)',         lambda: _impulso(False)),
    ('Personas',   'Foto horizontal con acción (cierre)',          lambda: _impulso(True)),
    ('Documentos', 'Foto vertical con recorrido (hoy)',            lambda: _recorrido(False)),
    ('Documentos', 'Foto vertical con recorrido (atravesar)',      lambda: _recorrido(True)),
    ('Personas',   'Órbita de repetición',                         _orbita),
    ('Personas',   'Foto con apoyo (dos con botón)',               _dos_boton),
]

# Origen de cada pieza (plantilla de la que sale). Las formas guardan su propio origen.
ORIGEN_POR_PIEZA = {
    'Nombre con insignia (con botón)': 'R11',
    'Tres etiquetas sobre persona (condiciones)': 'R13',
    'Tres etiquetas sobre persona (pasos)': 'R16',
    'Persona con objeto de apoyo': 'R14',
    'Foto horizontal con acción (impulso)': 'R15',
    'Foto horizontal con acción (cierre)': 'R28',
    'Foto vertical con recorrido (hoy)': 'R19',
    'Foto vertical con recorrido (atravesar)': 'R23',
    'Órbita de repetición': 'R20',
    'Foto con apoyo (dos con botón)': 'R21',
}

# Ficha de las familias NUEVAS de esta tanda (las formas usan la ficha de su familia).
FICHAS = {
    'Persona con objeto de apoyo': {
        'origen': 'R14', 'campos': ['titulo', 'persona', 'objeto de apoyo'],
        'cuando': 'La frase une a una persona con la herramienta o el objeto que usa para actuar.',
        'cuando_no': 'No hay objeto que aporte a la frase.'},
    'Foto horizontal con acción': {
        'origen': 'R15 / R28', 'campos': ['titulo', 'foto horizontal', 'texto corto del boton'],
        'cuando': 'La frase marca el inicio o el cierre de una acción.',
        'cuando_no': 'La frase no habla de empezar ni de concluir algo.'},
    'Foto vertical con recorrido': {
        'origen': 'R19 / R23', 'campos': ['foto vertical', 'texto corto'],
        'cuando': 'La frase habla de avance, de recorrido o de atravesar algo.',
        'cuando_no': 'No hay avance ni recorrido en la frase.'},
    'Órbita de repetición': {
        'origen': 'R20', 'campos': ['protagonista', 'texto corto'],
        'cuando': 'La frase insiste en algo que vuelve a pasar o en una energía repetida.',
        'cuando_no': 'La frase no repite nada.'},
}


# Registro: cada pieza entra en la misma lista PIEZAS que las anteriores.
for _cat, _nombre, _fn in TANDA2:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t2', _nombre), _fn), t, CX, 900, 'pop')
