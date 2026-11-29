# -*- coding: utf-8 -*-
# TANDA 1 DE PLANTILLAS -> ELEMENTOS NUEVOS (24-11-2026).
#
# Diez plantillas del repo (P03, P17, R01, R04 a R10) convertidas en elementos que van ENCIMA del video.
# Se registran en la misma lista PIEZAS que las 202 de la libreria, y cada una lleva su ficha (FICHAS):
# de que plantilla sale, que campos recibe, cuando usarla y cuando no.
from base import *
from catalogo1 import P


def _circ(i, d, borde=None, grosor=14):
    """Foto de fondo recortada en circulo, con aro opcional y sombra."""
    c = foto(i, d, d).copy()
    m = Image.new('L', (d, d), 0); ImageDraw.Draw(m).ellipse((0, 0, d - 1, d - 1), fill=255)
    c.putalpha(m)
    if borde:
        ImageDraw.Draw(c).ellipse((grosor // 2, grosor // 2, d - 1 - grosor // 2, d - 1 - grosor // 2),
                                  outline=borde + (255,), width=grosor)
    return sombra(c, 10, 170, 6)


def _etiq(txt, f=None, color=BLANCO, fondo=OSCURO):
    return texto(txt, f or BOLD(44), color, pad=12, padx=26, fondo=fondo + (235,), radio=14)


# ── P03 · Del conjunto al detalle: lupa sobre una parte ──────────────────────────────────
def _lupa():
    c = _circ(3, 400, AMARILLO, 16)
    mango = nuevo(220, 64)
    ImageDraw.Draw(mango).rounded_rectangle((0, 18, 219, 46), 14, fill=AMARILLO + (255,))
    mango = mango.rotate(-45, expand=True)
    cuerpo = nuevo(c.width + 160, c.height + 160)
    cuerpo.alpha_composite(c, (0, 0))
    cx, cy, r = c.width / 2, c.height / 2, 200          # centro y radio del aro (sin la sombra)
    d = r + 90                                          # el mango arranca en el borde del aro
    px, py = cx + d * 0.7071, cy + d * 0.7071
    cuerpo.alpha_composite(mango, (int(px - mango.width / 2), int(py - mango.height / 2)))
    return pila([cuerpo, _etiq('el detalle')], 16)


# ── P17 · Enfocar lo importante: protagonista al centro, dos apoyos a los lados ─────────
def _enfoque():
    grande = _circ(5, 400, AMARILLO, 18)
    a = pila([_circ(6, 200), _etiq('apoyo 1', BOLD(30))], 8)
    b = pila([_circ(7, 200), _etiq('apoyo 2', BOLD(30))], 8)
    fila_ = fila([a, grande, b], 10)
    return pila([_etiq('el foco final', BEBAS(64), BLANCO, ROJO), fila_], 18)


# ── R01 · Retrato con insignia: nombre y atributo sobre la persona ───────────────────────
def _insignia():
    f = _circ(8, 380, AZUL, 14)
    nombre = texto('MARÍA PÉREZ', BEBAS(76), BLANCO, pad=12, padx=30, fondo=AZUL + (255,), radio=10)
    atributo = texto('ministra de Hacienda', REG(38), OSCURO, pad=8, padx=22, fondo=AMARILLO + (255,), radio=10)
    return pila([f, nombre, atributo], 10)


# ── R04 · Dos protagonistas: recortes enfrentados con su nombre ─────────────────────────
def _dos():
    a = _circ(9, 340, ROJO, 14); b = _circ(10, 340, AZUL, 14)
    vs = texto('VS', BEBAS(120), AMARILLO, pad=6)
    fila_ = fila([a, vs, b], 12)
    nombres = fila([_etiq('Ana Ruiz', BOLD(40), BLANCO, ROJO), _etiq('Luis Mora', BOLD(40), BLANCO, AZUL)], 30)
    return pila([fila_, nombres], 16)


# ── R05 · Protagonista con tres atributos: tres etiquetas junto a la persona ────────────
def _tres():
    f = _circ(2, 340, AMARILLO, 14)
    etiquetas = pila([_etiq(t, BOLD(38), OSCURO, AMARILLO) for t in ('TALENTO', 'POTENCIAL', 'RECONOCIMIENTO')],
                     14, centro=False)
    return fila([f, etiquetas], 30)


# ── R06 · Primer plano y segundo plano: la idea de atrás pierde prioridad ───────────────
def _planos():
    atras = foto(4, 560, 420).copy().filter(ImageFilter.GaussianBlur(7))
    atras = ImageEnhance.Brightness(atras.convert('RGB')).enhance(0.5).convert('RGBA')
    delante = polaroid(foto(5, 380, 300), 14, None, 3)
    cuerpo = nuevo(640, 520)
    cuerpo.alpha_composite(atras, (40, 20))
    cuerpo.alpha_composite(delante, (120, 130))
    return pila([cuerpo, _etiq('primero esto, luego aquello')], 14)


# ── R07 · Protagonista, reloj y acción: esperar y después actuar ────────────────────────
def _espera():
    f = _circ(0, 340)
    tarj = tarjeta(260, 260, CREMA, 30)
    tarj.alpha_composite(icono('clock', 200, OSCURO, 5), (30, 30))
    arriba = fila([f, tarj], 24)
    abajo = fila([_etiq('ESPERAR', BEBAS(64), BLANCO, OSCURO), _etiq('ACTUAR', BEBAS(64), OSCURO, AMARILLO)], 14)
    return pila([arriba, abajo], 18)


# ── R08 · Fotografía principal y apoyo: una foto grande y una pequeña encima ────────────
def _apoyo():
    principal = polaroid(foto(1, 520, 380), 16, None, -3)
    secundaria = polaroid(foto(2, 300, 230), 12, 'el cuaderno', 5)
    cuerpo = nuevo(principal.width + 40, principal.height + 60)
    cuerpo.alpha_composite(principal, (0, 0))
    cuerpo.alpha_composite(secundaria, (cuerpo.width - secundaria.width, cuerpo.height - secundaria.height))
    return pila([cuerpo, _etiq('APRENDER', BEBAS(60), BLANCO, OSCURO)], 14)


# ── R09 · Recorte con recorrido de estrellas: reconocimiento alrededor de la persona ────
def _estrellas():
    f = _circ(4, 340)
    W_, H_ = f.width + 170, f.height + 170
    cuerpo = nuevo(W_, H_); cx, cy = W_ // 2, H_ // 2; R = min(W_, H_) // 2 - 26
    dib = ImageDraw.Draw(cuerpo)
    for k in range(5):
        ang = -math.pi / 2 + k * 2 * math.pi / 5
        x, y = cx + R * math.cos(ang), cy + R * math.sin(ang)
        pts = [(x + (46 if j % 2 == 0 else 19) * math.cos(j * math.pi / 5 - math.pi / 2),
                y + (46 if j % 2 == 0 else 19) * math.sin(j * math.pi / 5 - math.pi / 2)) for j in range(10)]
        dib.polygon(pts, fill=AMARILLO + (255,))
    cuerpo.alpha_composite(f, (cx - f.width // 2, cy - f.height // 2))
    return pila([cuerpo, _etiq('RECONOCIMIENTO', BEBAS(56), OSCURO, AMARILLO)], 14)


# ── R10 · Presente y estado deseado: antes en gris, después en color ────────────────────
def _antes_despues():
    izq = polaroid(foto(6, 300, 340, bn=True), 14, 'ahora', -3)
    der = polaroid(foto(7, 300, 340), 14, 'algún día', 3)
    flecha = icono('arrow-right', 150, OSCURO, 6)
    return fila([izq, flecha, der], 12)


TANDA1 = [
    ('Objetos',  'Lupa sobre detalle',         _lupa),
    ('Personas', 'Foco en protagonista',       _enfoque),
    ('Personas', 'Nombre con insignia',        _insignia),
    ('Personas', 'Dos recortes enfrentados',   _dos),
    ('Personas', 'Tres etiquetas sobre persona', _tres),
    ('Personas', 'Jerarquía de planos',        _planos),
    ('Tiempo',   'Espera con reloj',           _espera),
    ('Personas', 'Foto con apoyo',             _apoyo),
    ('Personas', 'Reconocimiento con estrellas', _estrellas),
    ('Cifras',   'Antes y después',            _antes_despues),
]

# Ficha de cada elemento: de que plantilla sale, que campos recibe, cuando usarlo y cuando no.
FICHAS = {
    'Lupa sobre detalle': {
        'origen': 'P03', 'campos': ['titulo', 'etiquetas (3)', 'zona de enfoque'],
        'cuando': 'La frase baja de lo general a una parte concreta de algo que ya se ha mostrado.',
        'cuando_no': 'No hay una parte concreta que enseñar, o la frase habla del conjunto.'},
    'Foco en protagonista': {
        'origen': 'P17', 'campos': ['titulo', 'protagonista', '2 apoyos'],
        'cuando': 'Hay un protagonista que domina la frase y dos apoyos que lo rodean.',
        'cuando_no': 'Hay dos protagonistas iguales (usar Dos recortes enfrentados).'},
    'Nombre con insignia': {
        'origen': 'R01', 'campos': ['nombre', 'atributo'],
        'cuando': 'Una persona con un dato que la distingue, con su nombre completo.',
        'cuando_no': 'El nombre no sale en el guion, o es un lugar (usar Etiqueta de lugar).'},
    'Dos recortes enfrentados': {
        'origen': 'R04', 'campos': ['2 nombres', '2 fotos'],
        'cuando': 'Se comparan dos personas o dos cosas con peso parecido.',
        'cuando_no': 'Solo hay una persona en la frase.'},
    'Tres etiquetas sobre persona': {
        'origen': 'R05', 'campos': ['titulo', '3 atributos', 'foto'],
        'cuando': 'La frase describe a alguien en tres rasgos.',
        'cuando_no': 'Hay menos de tres rasgos o no hay persona.'},
    'Jerarquía de planos': {
        'origen': 'R06', 'campos': ['titulo', 'idea principal'],
        'cuando': 'Una idea le quita prioridad a otra: la de atrás pierde protagonismo.',
        'cuando_no': 'Las dos ideas tienen el mismo peso.'},
    'Espera con reloj': {
        'origen': 'R07', 'campos': ['titulo', 'esperar', 'accion'],
        'cuando': 'La frase habla de esperar algo y de lo que hay que hacer después.',
        'cuando_no': 'No hay tiempo ni espera en la frase.'},
    'Foto con apoyo': {
        'origen': 'R08', 'campos': ['titulo', 'foto principal', 'recurso de apoyo'],
        'cuando': 'Una foto domina la escena y un objeto secundario la acompaña.',
        'cuando_no': 'No hay foto de apoyo disponible.'},
    'Reconocimiento con estrellas': {
        'origen': 'R09', 'campos': ['foto', 'reconocimiento'],
        'cuando': 'La frase habla de mérito, premio o aspiración de una persona.',
        'cuando_no': 'Se usa para una crítica o un hecho negativo.'},
    'Antes y después': {
        'origen': 'R10', 'campos': ['estado presente', 'estado deseado'],
        'cuando': 'La frase contrasta lo que hay ahora con lo que se quiere o se espera.',
        'cuando_no': 'Solo hay un estado, sin contraste.'},
}


# Registro: cada elemento queda en la misma lista PIEZAS que la libreria de 202, con su propio nombre.
for _cat, _nombre, _fn in TANDA1:
    @P(_cat, _nombre, 0)
    def _(dst, t, _fn=_fn, _nombre=_nombre):
        E(dst, C(('t1', _nombre), _fn), t, CX, 900, 'pop')
