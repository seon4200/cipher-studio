# -*- coding: utf-8 -*-
# PIEZAS 3: las que faltaban para llegar a ~200.
from base import *
from catalogo1 import PIEZAS, P, sello_img, nombre_rayita, hoja_cal
from catalogo2 import tarjeta_icono, MOVIMIENTOS

# los movimientos se registraron al final de catalogo2: se sacan y se vuelven a poner al final
_mov = [p for p in PIEZAS if p[0] == 'Movimientos']
for p in _mov: PIEZAS.remove(p)

@P('Personas', 'Número sobre una cara (42 años)', 5)
def _(dst, t):
    E(dst, C('nsc0', lambda: polaroid(foto(1, 460, 460), 14, None, 2)), t, CX, 640, 'pop')
    E(dst, C('nsc', lambda: brillo(pila([texto('42', BEBAS(300)), texto('años', BOLD(60), AMARILLO)], -30), (0, 0, 0), 14, 2)), t, CX, 600, 'golpe', 0.2)

for i, (ic, nm) in enumerate([('bomb', 'bomba'), ('rocket', 'cohete'), ('gavel', 'juicio'), ('vote', 'elecciones')]):
    @P('Objetos', f'Ícono grande en tarjeta ({nm})', i + 3)
    def _(dst, t, ic=ic, nm=nm, i=i):
        E(dst, C(('itg3', i), lambda: tarjeta_icono(ic, nm, 260)), t, CX, 560, 'pop', 0, [3, -3, 4, -2][i])

def pegatina(n, col=OSCURO, lado=300):
    ic = icono(n, lado, col, 3.4); a = ic.split()[-1]
    borde = a.filter(ImageFilter.MaxFilter(25)); b = nuevo(lado, lado, BLANCO + (255,)); b.putalpha(borde)
    b.alpha_composite(ic); return sombra(b, 12, 170, 6)

for i, (ic, nm, col) in enumerate([('plane', 'avión', (40, 50, 70)), ('fuel', 'barril', (30, 60, 140)), ('bomb', 'bomba', OSCURO)]):
    @P('Objetos', f'Objeto recortado flotando ({nm})', i + 6)
    def _(dst, t, ic=ic, col=col, i=i):
        flota = 14 * math.sin(t * 5)
        E(dst, C(('peg', i), lambda: pegatina(ic, col)), t, CX + 60, 560 + flota, 'der', 0, -8)

@P('Objetos', 'Bandera en círculo grande', 9)
def _(dst, t):
    E(dst, C('bcg', lambda: bandera_circulo('jp', 260, 'Japón')), t, CX, 560, 'pop')

@P('Marcas', 'Flecha recta que señala', 3)
def _(dst, t):
    p = progreso(t, 0.0, 0.3)
    def dib(c, d):
        x0, y0, x1, y1 = 200, 360, 200 + 360 * p, 360 + 300 * p
        d.line((x0, y0, x1, y1), fill=ROJO + (255,), width=16)
        if p > 0.95: d.polygon([(x1 + 30, y1 + 25), (x1 - 40, y1), (x1, y1 - 40)], fill=ROJO + (255,))
    capa_directa(dst, dib, t, -0.05)

@P('Marcas', 'Esquinas de enfoque', 4)
def _(dst, t):
    p = progreso(t, 0.0, 0.3); m = 120 * (1 - p)
    def dib(c, d):
        x0, y0, x1, y1 = CX - 220 - m, 460 - m, CX + 220 + m, 820 + m; L = 60
        for (x, y, sx, sy) in [(x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)]:
            d.line((x, y, x + sx * L, y), fill=BLANCO + (255,), width=8); d.line((x, y, x, y + sy * L), fill=BLANCO + (255,), width=8)
    capa_directa(dst, dib, t, -0.05)

@P('Marcas', 'Zona con contorno brillante', 5)
def _(dst, t):
    def zona():
        im = nuevo(520, 420); d = ImageDraw.Draw(im)
        pts = [(260 + 220 * math.cos(a) * (1 + 0.15 * math.sin(4 * a)), 210 + 170 * math.sin(a) * (1 + 0.1 * math.cos(3 * a))) for a in [k * math.pi / 30 for k in range(61)]]
        d.polygon(pts, fill=(80, 220, 120, 90)); d.line(pts, fill=(140, 255, 170, 255), width=6); return brillo(im, (80, 220, 120), 16, 2)
    E(dst, C('zcb', zona), t, CX, 640, 'flash')
    E(dst, C('zcb2', lambda: brillo(texto('Darién', BOLD(80), (210, 255, 220)), (60, 200, 100), 12, 2)), t, CX, 640, 'golpe', 0.2)

@P('Tiempo', 'Reloj de arena', 6)
def _(dst, t):
    E(dst, C('rda', lambda: sombra(icono('hourglass', 280, AMARILLO, 3), 8, 180, 3)), t, CX, 600, 'pop', 0, 10 * math.sin(t * 3))
    E(dst, C('rda2', lambda: sombra(texto('11 AÑOS', BOLD(70)), 8, 200, 3)), t, CX, 800, 'sube', 0.2)

@P('Tiempo', 'Reloj que gira (cuenta atrás)', 7)
def _(dst, t):
    def dib(c, d):
        d.ellipse((CX - 170, 450, CX + 170, 790), fill=(250, 250, 248, 255), outline=OSCURO + (255,), width=8)
        a = -math.pi / 2 + t * 6; d.line((CX, 620, CX + 130 * math.cos(a), 620 + 130 * math.sin(a)), fill=ROJO + (255,), width=8)
        a2 = -math.pi / 2 + t * 0.5; d.line((CX, 620, CX + 90 * math.cos(a2), 620 + 90 * math.sin(a2)), fill=OSCURO + (255,), width=10)
    capa_directa(dst, dib, t)

for i, (nm, col) in enumerate([('PETROLERA DEL NORTE', (30, 90, 160)), ('FIDUCIARIA SUR', (200, 60, 40))]):
    @P('Documentos', f'Empresa en tarjeta (sin logo real) {i + 1}', i + 6)
    def _(dst, t, nm=nm, col=col, i=i):
        def emp():
            im = tarjeta(460, 160, (252, 252, 250), 8); d = ImageDraw.Draw(im); d.rectangle((24, 30, 124, 130), fill=col + (255,))
            d.text((74, 80), nm[0], font=BEBAS(90), fill=BLANCO, anchor='mm'); d.text((150, 56), nm, font=BOLD(30), fill=OSCURO); d.text((150, 100), 'ganadora · licitación 2026', font=REG(22), fill=GRIS)
            return sombra(im.rotate([3, -4][i], expand=True))
        E(dst, C(('emp', i), emp), t, CX, 520, 'pop')

@P('Texto', 'Contador de figuras (ancla abajo)', 1)
def _(dst, t):
    p = progreso(t, 0.3, 0.1)
    def dib(c, d):
        d.rounded_rectangle((70, 1330, 210, 1440), 12, fill=(30, 30, 32, 230)); d.text((84, 1338), 'FIGURAS', font=MONO(16), fill=GRIS)
        d.text((84, 1360), '4' if p > 0.5 else '3', font=BEBAS(70), fill=BLANCO); d.text((126, 1392), '/10', font=BOLD(24), fill=GRIS)
    capa_directa(dst, dib, t, -0.1)

@P('Texto', 'Cabecera de serie (ancla arriba)', 2)
def _(dst, t):
    def dib(c, d):
        d.ellipse((70, 190, 110, 230), fill=ROJO + (255,)); d.text((122, 194), 'mi canal', font=BOLD(30), fill=BLANCO)
        d.text((560, 196), '¿Y LA PLATA DEL TERREMOTO?', font=MONO(22), fill=(230, 230, 230)); d.line((70, 250, 930, 250), fill=(255, 255, 255, 80), width=2)
    capa_directa(dst, dib, t, -0.1)

@P('Cifras', 'Porcentaje grande que sube (87 a 90 %)', 10)
def _(dst, t):
    p = progreso(t, 0.3, 0.4); v = 87 + int(round(3 * p))
    E(dst, sombra(texto(f'{v} %', BEBAS(260), NARANJA), 12, 200, 5), t, CX + 150, 380, 'pop')
    E(dst, C('pgs', lambda: sombra(texto('lo controlan las pandillas', BOLD(40)), 8, 200, 3)), t, CX, 540, 'sube', 0.15)

PIEZAS.extend(_mov)
