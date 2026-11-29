# -*- coding: utf-8 -*-
# PIEZAS 1: personas, cifras y cantidades, tiempo.
from base import *

PIEZAS = []
def P(cat, nombre, fondo=0):
    def reg(fn):
        PIEZAS.append((cat, nombre, fondo, fn)); return fn
    return reg


# ═════════════════════════════ PERSONAS ═════════════════════════════
def nombre_rayita(nombre, detalle, color=NARANJA, bandera_cod=None):
    a = texto(nombre, SEMI(50)); b = texto(detalle, REG(32), (225, 225, 225))
    w = max(a.width, b.width) + 34; h = a.height + b.height + 24
    if bandera_cod: w += 90
    im = nuevo(w, h); ImageDraw.Draw(im).rectangle((0, 0, 8, h), fill=color + (255,))
    im.alpha_composite(a, (26, 0)); im.alpha_composite(b, (26, a.height + 18))
    if bandera_cod: im.alpha_composite(bandera(bandera_cod, 70), (w - 72, 4))
    return sombra(im, 10, 180, 4)

for i, (col, bc, n) in enumerate([(NARANJA, None, 'naranja'), (ROJO, None, 'roja'), (BLANCO, None, 'blanca'),
                                  (AMARILLO, None, 'amarilla'), (NARANJA, 'co', 'con bandera')]):
    @P('Personas', f'Nombre con rayita ({n})', i)
    def _(dst, t, col=col, bc=bc, i=i):
        E(dst, C(('nr', i), lambda: nombre_rayita('María Pérez', 'ministra de Hacienda', col, bc)), t, 330, 1050, 'izq')

for i, (giro, cinta, chin, pie, n) in enumerate([(-4, False, False, None, 'simple'), (5, True, False, None, 'con cinta'),
                                                (-3, False, True, None, 'con chincheta'), (3, False, False, 'el testigo', 'con pie a mano'),
                                                (0, True, False, 'Bogotá · 2019', 'cinta y pie')]):
    @P('Personas', f'Foto en tarjeta ({n})', i + 2)
    def _(dst, t, giro=giro, cinta=cinta, chin=chin, pie=pie, i=i):
        E(dst, C(('pol', i), lambda: polaroid(foto(i + 5, 420, 320), 14, pie, giro, cinta, chin)), t, CX, 560, 'pop')

for i, (col, n) in enumerate([(ROJO, 'roja'), (OSCURO, 'negra'), (BLANCO, 'blanca')]):
    @P('Personas', f'Banda con apellido ({n})', i + 1)
    def _(dst, t, col=col, i=i):
        E(dst, C(('polb', i), lambda: polaroid(foto(i + 3, 400, 300), 12, None, -3)), t, CX, 520, 'pop')
        txtc = OSCURO if col == BLANCO else BLANCO
        b = C(('band', i), lambda: sombra(texto('PINEDA', BEBAS(130), txtc, pad=18, padx=34, fondo=col + (255,)).rotate(-4, expand=True), 10, 170, 5))
        E(dst, b, t, CX + 20, 760, 'cae', 0.12)

for i, txt in enumerate(['LA HERMANA', 'JEFA DE CONTROL INTERNO', 'EX POLICÍA']):
    @P('Personas', f'Placa de cargo ({txt.lower()})', i + 4)
    def _(dst, t, txt=txt, i=i):
        E(dst, C(('polc', i), lambda: polaroid(foto(i + 1, 380, 300), 12, None, 2)), t, CX, 560, 'pop')
        E(dst, C(('pl', i), lambda: sombra(texto(txt, MONO(30), OSCURO, pad=10, padx=16, fondo=(240, 235, 220, 255)), 6, 150, 3)), t, CX, 380, 'flash', 0.1)

@P('Personas', 'Ficha: foto + nombre + bandera', 6)
def _(dst, t):
    E(dst, C('fnb', lambda: polaroid(foto(2, 380, 300), 12, None, -2)), t, 400, 560, 'pop')
    E(dst, C('fnb2', lambda: sombra(bandera('co', 120), 6, 160, 3)), t, 600, 420, 'pop', 0.1, 6)
    E(dst, C('fnb3', lambda: nombre_rayita('Augusto R.', 'su hermano · superintendente')), t, 400, 820, 'izq', 0.15)

for i, n in enumerate(['flecha', 'hilo rojo']):
    @P('Personas', f'Cara a cara ({n})', i + 7)
    def _(dst, t, i=i):
        def circ(k):
            f = foto(k, 220, 220); m = nuevo(220, 220); mk = Image.new('L', (220, 220), 0); ImageDraw.Draw(mk).ellipse((0, 0, 219, 219), fill=255)
            m.paste(f, (0, 0), mk); ImageDraw.Draw(m).ellipse((0, 0, 219, 219), outline=(255, 255, 255, 255), width=8); return sombra(m)
        E(dst, C(('cc1', 0), lambda: circ(1)), t, 250, 600, 'pop')
        E(dst, C(('cc2', 0), lambda: circ(8)), t, 760, 600, 'pop', 0.12)
        p = progreso(t, 0.25, 0.3)
        def dib(c, d):
            x1 = 370 + (640 - 370) * p
            if i == 0:
                d.line((370, 600, x1, 600), fill=BLANCO + (255,), width=10)
                if p > 0.9: d.polygon([(640, 600), (610, 580), (610, 620)], fill=BLANCO + (255,))
            else:
                pts = [(370 + k * (x1 - 370) / 20, 600 + 30 * math.sin(k / 3)) for k in range(21)]
                d.line(pts, fill=ROJO + (255,), width=6)
        capa_directa(dst, dib, t, 0.25)

@P('Personas', 'Fila de fichas de personas', 9)
def _(dst, t):
    for k, (nm, bc) in enumerate([('A. Gómez', 'co'), ('L. Duarte', 'fr'), ('K. Sato', 'jp'), ('O. Ivanova', 'ua')]):
        def fic(k=k, nm=nm, bc=bc):
            f = polaroid(foto(k + 2, 190, 190), 8)
            b = bandera(bc, 50); f.alpha_composite(b, (f.width - 80, f.height - 70))
            return pila([f, texto(nm, BOLD(26))], 2)
        E(dst, C(('ff', k), fic), t, 140 + k * 230, 700, 'pop', k * 0.08)

@P('Personas', 'Foto con rejas', 3)
def _(dst, t):
    E(dst, C('fr0', lambda: polaroid(foto(4, 440, 340), 14, None, 2)), t, CX, 600, 'pop')
    p = progreso(t, 0.2, 0.3)
    def dib(c, d):
        for k in range(7):
            x = CX - 210 + k * 70; d.line((x, 420, x, 420 + 360 * p), fill=(40, 40, 40, 255), width=16)
        d.line((CX - 230, 420 + 20, CX + 230, 420 + 20), fill=(40, 40, 40, 255), width=16)
    capa_directa(dst, dib, t, 0.2)

@P('Personas', 'Foto que pasa a blanco y negro', 5)
def _(dst, t):
    p = progreso(t, 0.3, 0.4)
    col = C('fbn1', lambda: polaroid(foto(6, 440, 340), 14, '1998', -2))
    gris = C('fbn2', lambda: polaroid(foto(6, 440, 340, bn=True), 14, '1998', -2))
    E(dst, Image.blend(col, gris, p), t, CX, 600, 'pop')

@P('Personas', 'Foto tachada con X', 1)
def _(dst, t):
    E(dst, C('fx', lambda: polaroid(foto(7, 380, 300), 12, None, 3)), t, CX, 600, 'pop')
    p1, p2 = progreso(t, 0.25, 0.12), progreso(t, 0.35, 0.12)
    def dib(c, d):
        d.line((CX - 170, 450, CX - 170 + 340 * p1, 450 + 300 * p1), fill=ROJO + (255,), width=26)
        if p2 > 0: d.line((CX + 170, 450, CX + 170 - 340 * p2, 450 + 300 * p2), fill=ROJO + (255,), width=26)
    capa_directa(dst, dib, t, 0.25)

@P('Personas', '«0» sobre una cara con aro rojo', 8)
def _(dst, t):
    p = progreso(t, 0.05, 0.35)
    def dib(c, d): d.arc((CX - 230, 420, CX + 230, 880), -90, -90 + 360 * p, fill=ROJO + (255,), width=10)
    capa_directa(dst, dib, t)
    E(dst, C('cero', lambda: sombra(texto('0', BEBAS(260)), 12, 200, 5)), t, CX + 230, 470, 'golpe', 0.2)
    E(dst, C('cero2', lambda: sombra(texto('NI UN JEFE CAPTURADO', BOLD(36)), 8, 200, 3)), t, CX, 950, 'sube', 0.3)

@P('Personas', 'Precio sobre la escena', 2)
def _(dst, t):
    E(dst, C('pre', lambda: sombra(texto('US$ 341', BEBAS(200)), 14, 200, 6)), t, CX, 420, 'golpe')
    E(dst, C('pre2', lambda: sombra(texto('por persona', MANO(70)), 8, 220, 3)), t, CX, 560, 'sube', 0.15)

@P('Personas', 'Recorte de persona (silueta) con nombre', 4)
def _(dst, t):
    E(dst, C('rp', lambda: brillo(persona(420, (30, 30, 30)), (255, 255, 255), 6, 1)), t, CX, 680, 'sube')
    E(dst, C('rp2', lambda: nombre_rayita('el testigo', 'sin rostro por seguridad', ROJO)), t, CX, 1000, 'izq', 0.12)


# ═════════════════════════════ CIFRAS ═════════════════════════════
def numero_gigante(n, sub, fuente_txt, bc=None, color=BLANCO, f=None):
    num = texto(n, f or BEBAS(240), color); s = texto(sub, BOLD(46), color); fu = texto(fuente_txt, REG(26), (220, 220, 220))
    col = pila([num, s, fu], 0)
    if bc: col = fila([col, sombra(bandera(bc, 150), 6, 160, 3)], 24)
    return sombra(col, 14, 200, 5)

for i, (n, sub, fu, bc, colr, fn) in enumerate([
        ('77.930', 'presos', 'Gobierno de El Salvador', 'sv', BLANCO, 'bebas blanco'),
        ('1,4 millones', 'huyeron', 'OIM 2025', None, BLANCO, 'con fuente'),
        ('22.530', 'salidas', 'OTAN · hasta oct 2011', 'us', BLANCO, 'con bandera'),
        ('6.000', 'muertos', 'ONU', None, ROJO, 'rojo'),
        ('US$ 11.386', 'por persona', 'Banco Mundial · 2010', None, AMARILLO, 'amarillo')]):
    @P('Cifras', f'Número gigante ({fn})', i)
    def _(dst, t, a=(n, sub, fu, bc, colr), i=i):
        f = BEBAS(200) if len(a[0]) > 7 else BEBAS(250)
        E(dst, C(('ng', i), lambda: numero_gigante(*a, f=f)), t, CX, 500, 'golpe')

for i, (desde, hasta, suf, n) in enumerate([(0, 42, ' años', 'años'), (0, 504, ' días', 'días'), (0, 350, ' casos', 'casos'), (87, 90, ' %', 'porcentaje')]):
    @P('Cifras', f'Contador que sube ({n})', i + 3)
    def _(dst, t, desde=desde, hasta=hasta, suf=suf):
        p = progreso(t, 0.0, 0.6); v = int(round(desde + (hasta - desde) * p))
        E(dst, sombra(texto(f'{v}{suf}', BEBAS(220)), 12, 200, 5), t, CX, 520, 'pop')

@P('Cifras', 'Cifra que cambia de valor', 6)
def _(dst, t):
    p = tramo(t, 0.7, 0.95)
    a = C('ccv1', lambda: sombra(texto('$299.000.000.000', BEBAS(120)), 12, 200, 5))
    b = C('ccv2', lambda: sombra(texto('$977.000.000.000', BEBAS(120), AMARILLO), 12, 200, 5))
    E(dst, a if p < 0.5 else b, t, CX, 420 - 30 * math.sin(p * math.pi), 'pop')

def siluetas(n, llenas, color=BLANCO, alto=150, casco=False, apagar=0):
    ims = [persona(alto, color if k < llenas - apagar else (color if k < llenas else color), contorno=(k >= llenas - apagar), casco=casco) for k in range(n)]
    return fila(ims, 18)

for i, (n, ll, col, casco, nm) in enumerate([(4, 3, BLANCO, False, '3 de 4'), (4, 4, (170, 200, 120), True, 'soldados'),
                                             (10, 7, BLANCO, False, '7 de 10'), (5, 2, NARANJA, False, '2 de 5')]):
    @P('Cifras', f'Siluetas que cuentan ({nm})', i + 1)
    def _(dst, t, n=n, ll=ll, col=col, casco=casco, i=i):
        alto = 150 if n <= 5 else 100
        for k in range(n):
            im = C(('sil', alto, k < ll, col, casco), lambda k=k: persona(alto, col, contorno=(k >= ll), casco=casco))
            x = CX - (n - 1) * (alto * 0.75) / 2 + k * alto * 0.75
            E(dst, im, t, x, 620, 'pop', k * 0.06)
        E(dst, C(('silt', i), lambda: sombra(texto(f'{ll} de cada {n}', BOLD(54)), 8, 200, 3)), t, CX, 790, 'sube', n * 0.06)

@P('Cifras', 'Siluetas que se apagan', 7)
def _(dst, t):
    for k in range(4):
        apag = t > 0.55 + k * 0.18
        im = C(('sa', apag), lambda apag=apag: persona(170, (90, 130, 220), contorno=apag, casco=True))
        E(dst, im, t, CX - 270 + k * 180, 620, 'pop', k * 0.05)
    E(dst, C('sat', lambda: sombra(texto('DESAPARECIERON', BOLD(52)), 8, 200, 3)), t, CX, 820, 'sube', 0.4)

@P('Cifras', 'Dos grupos de siluetas comparados', 8)
def _(dst, t):
    for g, (col, bc, num, x0) in enumerate([((150, 190, 90), 'sv', '2.500', 120), ((220, 200, 160), 'blanca', '1.500', 570)]):
        cnt = 15 if g == 0 else 9
        for k in range(cnt):
            im = C(('dg', g), lambda col=col: persona(64, col))
            E(dst, im, t, x0 + (k % 5) * 50, 560 + (k // 5) * 80, 'pop', g * 0.3 + k * 0.02)
        E(dst, C(('dgb', g), lambda bc=bc: sombra(bandera(bc, 110), 5, 150, 3)), t, x0 + 100, 440, 'pop', g * 0.3)
        E(dst, C(('dgn', g), lambda num=num: sombra(texto(num, BEBAS(110)), 8, 200, 3)), t, x0 + 100, 850, 'sube', g * 0.3 + 0.1)

for i, (ic, cnt, cols, nm, col) in enumerate([('plane', 24, 6, 'aviones', BLANCO), ('user', 30, 6, 'personas', BLANCO),
                                              ('landmark', 21, 7, 'bancos', AMARILLO), ('car', 12, 4, 'coches', BLANCO),
                                              ('bomb', 18, 6, 'bombas', NARANJA)]):
    @P('Cifras', f'Cuadrícula de íconos repetidos ({nm})', i + 2)
    def _(dst, t, ic=ic, cnt=cnt, cols=cols, col=col):
        im = C(('cir', ic, col), lambda: sombra(icono(ic, 96, col, 2.4), 6, 170, 3))
        rows = math.ceil(cnt / cols); sx = 140
        for k in range(cnt):
            x = CX - (cols - 1) * sx / 2 + (k % cols) * sx; y = 430 + (k // cols) * 130
            E(dst, im, t, x, y, 'pop', (k // cols) * 0.08 + (k % cols) * 0.015)

for i, (n, por, nm) in enumerate([(300, '1 punto = 20 personas', '6.000 muertos'), (120, '1 punto = 10.000', '1,2 millones')]):
    @P('Cifras', f'Rejilla de puntos ({nm})', i + 5)
    def _(dst, t, n=n, por=por, nm=nm, i=i):
        p = progreso(t, 0.1, 0.6); cols = 20; m = int(n * p)
        def dib(c, d):
            for k in range(m):
                x = CX - 9.5 * 36 + (k % cols) * 36; y = 420 + (k // cols) * 36
                d.ellipse((x - 9, y - 9, x + 9, y + 9), fill=(240, 240, 240, 240))
        capa_directa(dst, dib, t, 0.1)
        E(dst, C(('rpt', i), lambda: sombra(pila([texto(nm.upper(), BOLD(52)), texto(por, REG(30), (220, 220, 220))], 4), 8, 200, 3)), t, CX, 340, 'baja')

for i, (vals, labs, nm) in enumerate([((11386, 5828), ('2010', '2025'), 'antes y después'), ((40, 75, 60), ('A', 'B', 'C'), 'tres')]):
    @P('Cifras', f'Barras que comparan ({nm})', i + 6)
    def _(dst, t, vals=vals, labs=labs):
        p = progreso(t, 0.1, 0.5); mx = max(vals); n = len(vals)
        def dib(c, d):
            for k, (v, l) in enumerate(zip(vals, labs)):
                x = CX - (n - 1) * 150 + k * 300; h = 420 * v / mx * p; col = (110, 160, 80) if k == 0 else ROJO
                d.rectangle((x - 90, 900 - h, x + 90, 900), fill=col + (255,))
                d.text((x, 940), l, font=BOLD(40), fill=BLANCO, anchor='mm')
                if p > 0.9: d.text((x, 900 - h - 40), f'{v:,}'.replace(',', '.'), font=BEBAS(70), fill=BLANCO, anchor='mm')
        capa_directa(dst, dib, t, 0.1)

@P('Cifras', 'Gráfica con flecha que sube', 9)
def _(dst, t):
    p = progreso(t, 0.05, 0.6)
    def dib(c, d):
        for k in range(7):
            if p * 7 < k: break
            h = 60 + k * 50; x = 200 + k * 90
            d.rectangle((x, 900 - h, x + 60, 900), fill=(ROJO if k == 6 else (30, 30, 30)) + (255,))
        if p > 0.8:
            q = tramo(p, 0.8, 1.0); d.line((180, 860, 180 + 640 * q, 860 - 420 * q), fill=ROJO + (255,), width=10)
            if q > 0.95: d.polygon([(830, 430), (790, 450), (812, 480)], fill=ROJO + (255,))
    E(dst, C('gfb', lambda: tarjeta(760, 640, CREMA)), t, CX, 640, 'flash')
    capa_directa(dst, dib, t, 0.05)

for i, (pct, lab, nm) in enumerate([(0.9, '90 % · Fuente: ONU', '90 %'), (1 / 3, '1/3 del sistema', 'un tercio'), (0.5, 'la mitad', '50 %')]):
    @P('Cifras', f'Gráfico de tarta ({nm})', i + 1)
    def _(dst, t, pct=pct, lab=lab, i=i):
        p = progreso(t, 0.15, 0.5)
        def dib(c, d):
            d.ellipse((CX - 220, 380, CX + 220, 820), fill=(60, 50, 45, 255), outline=BLANCO + (255,), width=6)
            d.pieslice((CX - 220, 380, CX + 220, 820), -90, -90 + 360 * pct * p, fill=ROJO + (255,))
        capa_directa(dst, dib, t, 0.0)
        E(dst, C(('tl', i), lambda: sombra(texto(lab.upper(), BOLD(44)), 8, 200, 3)), t, CX, 880, 'sube', 0.2)

@P('Cifras', 'Barra de umbral (meta)', 4)
def _(dst, t):
    p = progreso(t, 0.1, 0.5)
    def dib(c, d):
        d.rounded_rectangle((120, 600, 880, 660), 30, fill=(30, 30, 30, 220))
        d.rounded_rectangle((120, 600, 120 + 760 * 51 / 70 * p, 660), 30, fill=(110, 170, 80, 255))
        xm = 120 + 760 * 61 / 70; d.line((xm, 570, xm, 690), fill=BLANCO + (255,), width=6)
        d.text((xm, 540), '61 · mayoría', font=BOLD(30), fill=BLANCO, anchor='mm')
        d.text((140, 720), f'{int(51 * p)} bancas', font=BOLD(44), fill=BLANCO)
    capa_directa(dst, dib, t)

for i, (val, nm) in enumerate([(0.85, 'riesgo alto'), (0.3, 'riesgo bajo')]):
    @P('Cifras', f'Velocímetro ({nm})', i + 6)
    def _(dst, t, val=val):
        p = progreso(t, 0.15, 0.6)
        def dib(c, d):
            for k, col in enumerate([(60, 180, 90), (240, 200, 40), (240, 130, 40), (210, 40, 40)]):
                d.arc((CX - 260, 420, CX + 260, 940), 180 + k * 45, 180 + (k + 1) * 45, fill=col + (255,), width=46)
            a = math.pi + math.pi * val * p
            d.line((CX, 680, CX + 220 * math.cos(a), 680 + 220 * math.sin(a)), fill=BLANCO + (255,), width=12)
            d.ellipse((CX - 22, 658, CX + 22, 702), fill=BLANCO + (255,))
        capa_directa(dst, dib, t)

@P('Cifras', 'Termómetro que sube', 3)
def _(dst, t):
    p = progreso(t, 0.1, 0.6)
    def dib(c, d):
        d.rounded_rectangle((CX - 40, 380, CX + 40, 880), 40, fill=(250, 250, 250, 255))
        d.ellipse((CX - 80, 820, CX + 80, 980), fill=ROJO + (255,))
        d.rounded_rectangle((CX - 22, 880 - 470 * p * 0.85, CX + 22, 900), 22, fill=ROJO + (255,))
        d.text((CX + 90, 880 - 470 * p * 0.85), f'{int(48 * p)} °C', font=BEBAS(90), fill=BLANCO, anchor='lm')
    capa_directa(dst, dib, t)

for i, (val, tot, lab, nm) in enumerate([(504, 580, 'días preso', 'días'), (75, 100, 'completado', 'porcentaje')]):
    @P('Cifras', f'Círculo de progreso ({nm})', i + 4)
    def _(dst, t, val=val, tot=tot, lab=lab):
        p = progreso(t, 0.1, 0.6)
        def dib(c, d):
            d.ellipse((CX - 180, 450, CX + 180, 810), outline=(255, 255, 255, 80), width=26)
            d.arc((CX - 180, 450, CX + 180, 810), -90, -90 + 360 * val / tot * p, fill=NARANJA + (255,), width=26)
            d.text((CX, 610), str(int(val * p)), font=BEBAS(150), fill=BLANCO, anchor='mm')
            d.text((CX, 710), lab, font=REG(34), fill=BLANCO, anchor='mm')
        capa_directa(dst, dib, t)

@P('Cifras', 'Pastillas de datos apiladas', 5)
def _(dst, t):
    for k, txt in enumerate(['25 países', '47.000 km', '27 años']):
        E(dst, C(('pda', k), lambda txt=txt: sombra(texto(txt, BOLD(44), BLANCO, pad=16, padx=30, fondo=(40, 70, 200, 255), radio=12), 8, 170, 3)), t, CX, 420 + k * 110, 'pop', k * 0.12)

@P('Cifras', 'Torre de billetes que crece con la cifra', 0)
def _(dst, t):
    p = progreso(t, 0.05, 0.7)
    def dib(c, d):
        for k in range(int(30 * p)):
            y = 980 - k * 18; d.rectangle((CX - 170, y - 16, CX + 170, y), fill=(150, 180, 130, 255), outline=(60, 90, 60, 255), width=3)
        d.text((CX, 980 - int(30 * p) * 18 - 70), f'${int(977 * p)}.000 millones', font=BEBAS(90), fill=BLANCO, anchor='mm')
    capa_directa(dst, dib, t)

@P('Cifras', 'Fichas por periodo (cada mes)', 2)
def _(dst, t):
    E(dst, C('fpc', lambda: sombra(pila([texto('+$248', BEBAS(170), ROJO), texto('MILLONES CADA MES', BOLD(36))], 0), 10, 200, 4)), t, CX, 430, 'golpe')
    for k, m in enumerate(['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN']):
        im = C(('fpm', m), lambda m=m: sombra(pila([texto(m, BOLD(22), BLANCO, pad=6, padx=24, fondo=ROJO + (255,)), texto('$$$', BOLD(40), OSCURO, pad=12, padx=20, fondo=CREMA + (255,))], 0), 6, 160, 3))
        E(dst, im, t, 140 + k * 145, 700, 'pop', 0.2 + k * 0.06)

@P('Cifras', 'Cota con flecha doble', 7)
def _(dst, t):
    p = progreso(t, 0.1, 0.4)
    def dib(c, d):
        x0, y0, x1, y1 = CX - 300 * p, 650 + 150 * p, CX + 300 * p, 650 - 150 * p
        d.line((x0, y0, x1, y1), fill=BLANCO + (255,), width=8)
        for (xa, ya, s) in ((x0, y0, -1), (x1, y1, 1)):
            d.polygon([(xa, ya), (xa - s * 34, ya + s * 2), (xa - s * 14, ya + s * 30)], fill=BLANCO + (255,))
    capa_directa(dst, dib, t, 0.1)
    E(dst, C('cota', lambda: sombra(texto('160 km', BEBAS(110)).rotate(26, expand=True), 8, 200, 3)), t, CX - 40, 560, 'pop', 0.3)


# ═════════════════════════════ TIEMPO ═════════════════════════════
for i, (txt, frac, nm) in enumerate([('3 DÍAS', 0.35, 'días'), ('1969 – 2011', 0.7, 'años')]):
    @P('Tiempo', f'Barra de plazo fija ({nm})', i + 3)
    def _(dst, t, txt=txt, frac=frac):
        p = progreso(t, 0, 0.9)
        def dib(c, d):
            y, x0, x1 = 1440, 70, 925
            d.rounded_rectangle((x0, y, x1, y + 42), 21, fill=(20, 18, 16, 210))
            d.rounded_rectangle((x0, y, x0 + max(42, (x1 - x0) * frac * p), y + 42), 21, fill=NARANJA + (240,))
            d.text((x0 + 18, y + 5), txt, font=BOLD(26), fill=BLANCO)
            c.alpha_composite(C('relb', lambda: icono('clock', 34, BLANCO, 2.4)), (x1 - 48, y + 4))
        capa_directa(dst, dib, t, -0.1)

for i, (a, b, nm) in enumerate([(1, 21, '1 a 21 días'), (21, 365, '21 a 365 días')]):
    @P('Tiempo', f'Reloj de días fijo ({nm})', i + 5)
    def _(dst, t, a=a, b=b):
        p = progreso(t, 0.2, 0.7); v = int(a + (b - a) * p)
        def dib(c, d):
            c.alpha_composite(C('rdf', lambda: icono('clock', 70, BLANCO, 2.4)), (80, 200))
            d.text((165, 210), f'{v} días', font=BOLD(46), fill=BLANCO)
            for k in range(4):
                c.alpha_composite(C(('rdp', k < 2), lambda k=k: persona(46, BLANCO, contorno=k >= 2)), (90 + k * 40, 290))
        capa_directa(dst, dib, t, -0.1)

def hoja_cal(mes, dia, ancho=150, color=ROJO):
    im = tarjeta(ancho, int(ancho * 1.1), (250, 250, 248), 10); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, ancho - 1, int(ancho * 0.3)), 10, fill=color + (255,)); d.rectangle((0, int(ancho * 0.18), ancho - 1, int(ancho * 0.3)), fill=color + (255,))
    d.text((ancho / 2, ancho * 0.15), mes, font=BOLD(int(ancho * 0.18)), fill=BLANCO, anchor='mm')
    d.text((ancho / 2, ancho * 0.72), str(dia), font=BEBAS(int(ancho * 0.6)), fill=OSCURO, anchor='mm')
    return sombra(im, 8, 160, 4)

@P('Tiempo', 'Calendario: una hoja', 8)
def _(dst, t):
    E(dst, C('c1', lambda: hoja_cal('SÁBADO', 7, 220)), t, CX, 560, 'cae')

@P('Tiempo', 'Calendario: dos fechas', 9)
def _(dst, t):
    E(dst, C('c2a', lambda: hoja_cal('OCT', 8, 190, (80, 130, 70))), t, 290, 560, 'pop', 0, -4)
    E(dst, C('c2b', lambda: hoja_cal('NOV', 3, 190, (80, 130, 70))), t, 700, 560, 'pop', 0.2, 4)

@P('Tiempo', 'Calendario: tira de tres días', 10)
def _(dst, t):
    for k, (m, dd) in enumerate([('JUE', 5), ('VIE', 6), ('SÁB', 7)]):
        E(dst, C(('c3', k), lambda m=m, dd=dd: hoja_cal(m, dd, 160, ROJO if k == 2 else (60, 60, 60))), t, 260 + k * 230, 600, 'pop', k * 0.1)

@P('Tiempo', 'Calendario de mes con día marcado y sello', 0)
def _(dst, t):
    def cal():
        im = tarjeta(560, 520, (248, 248, 246), 16); d = ImageDraw.Draw(im)
        d.rounded_rectangle((0, 0, 559, 90), 16, fill=(40, 80, 170, 255)); d.rectangle((0, 60, 559, 90), fill=(40, 80, 170, 255))
        d.text((280, 45), 'ELECCIONES', font=BOLD(40), fill=BLANCO, anchor='mm')
        for k in range(30):
            x = 50 + (k + 3) % 7 * 77; y = 140 + (k + 3) // 7 * 72
            d.text((x, y), str(k + 1), font=SEMI(32), fill=OSCURO, anchor='mm')
        return sombra(im)
    E(dst, C('cms', cal), t, CX, 620, 'pop')
    p = progreso(t, 0.25, 0.3)
    def dib(c, d): d.ellipse((CX - 280 + 50 + 3 * 77 - 32 + 0, 620 - 260 + 140 + 2 * 72 - 30, CX - 280 + 50 + 3 * 77 + 32, 620 - 260 + 140 + 2 * 72 + 30), outline=ROJO + (int(255 * p),), width=6)
    capa_directa(dst, dib, t, 0.25)
    E(dst, C('cms2', lambda: sello_img('SUSPENDIDAS', ROJO, -8)), t, CX, 680, 'cae', 0.45)

@P('Tiempo', 'Línea de tiempo con evento', 1)
def _(dst, t):
    p = progreso(t, 0.05, 0.5)
    def dib(c, d):
        x0, x1, y = 110, 890, 700
        d.line((x0, y, x0 + (x1 - x0) * p, y), fill=BLANCO + (255,), width=6)
        for k, a in enumerate(range(2021, 2027)):
            x = x0 + k * (x1 - x0) / 5
            if x > x0 + (x1 - x0) * p + 1: break
            d.line((x, y - 14, x, y + 14), fill=BLANCO + (255,), width=4); d.text((x, y + 44), str(a), font=SEMI(30), fill=BLANCO, anchor='mm')
        if p > 0.95:
            xm = x0 + 0.1 * (x1 - x0); d.ellipse((xm - 14, y - 14, xm + 14, y + 14), fill=ROJO + (255,))
            d.text((xm, y - 50), 'Jovenel Moïse · 7 jul 2021', font=BOLD(30), fill=ROJO, anchor='lm')
    capa_directa(dst, dib, t)

@P('Tiempo', 'Línea de años arriba (ancla)', 2)
def _(dst, t):
    p = progreso(t, 0.3, 0.3)
    def dib(c, d):
        x0, x1, y = 90, 900, 330
        d.line((x0, y, x1, y), fill=(255, 255, 255, 140), width=3)
        anos = [1983, 1994, 1995, 1999, 2002, 2026]
        for k, a in enumerate(anos):
            x = x0 + k * (x1 - x0) / 5; d.line((x, y - 8, x, y + 8), fill=(255, 255, 255, 160), width=3)
            d.text((x, y + 28), str(a), font=SEMI(22), fill=(220, 220, 220), anchor='mm')
        xm = x0 + (1 + p) * (x1 - x0) / 5; d.ellipse((xm - 12, y - 12, xm + 12, y + 12), fill=ROJO + (255,))
    capa_directa(dst, dib, t, -0.05)
    E(dst, C('lat', lambda: sombra(pila([texto('VENEZUELA', BOLD(76)), texto('1994', BOLD(56), NARANJA)], 0), 8, 200, 3)), t, CX, 470, 'pop', 0.1)

for i, (ano, col, nm) in enumerate([('2017', ROJO, 'roja'), ('2011', OSCURO, 'negra')]):
    @P('Tiempo', f'Año en banda ({nm})', i + 3)
    def _(dst, t, ano=ano, col=col, i=i):
        E(dst, C(('ab', i), lambda: polaroid(foto(i + 6, 440, 320), 12, None, -2)), t, CX, 620, 'pop')
        E(dst, C(('abb', i), lambda: sombra(texto(ano, BEBAS(110), BLANCO, pad=10, padx=24, fondo=col + (255,)).rotate(3, expand=True), 8, 180, 3)), t, CX - 150, 420, 'cae', 0.12)

@P('Tiempo', 'Días tachados', 4)
def _(dst, t):
    for k in range(10):
        im = C(('dtn', k), lambda k=k: texto(str(k + 12), BOLD(40), OSCURO, pad=10, padx=12, fondo=CREMA + (255,), radio=6))
        E(dst, im, t, 120 + k * 80, 520, 'pop', k * 0.03)
    p = progreso(t, 0.35, 0.5)
    def dib(c, d):
        for k in range(int(10 * p)):
            x = 120 + k * 80; d.line((x - 26, 500, x + 26, 545), fill=ROJO + (255,), width=6)
    capa_directa(dst, dib, t, 0.35)
    E(dst, C('dtt', lambda: sombra(texto('14 DÍAS', BEBAS(150), BLANCO, pad=8, padx=24, fondo=ROJO + (255,)), 8, 180, 3)), t, CX, 700, 'cae', 0.25)

@P('Tiempo', 'Calendario de años (0 a 50)', 5)
def _(dst, t):
    p = progreso(t, 0.15, 0.6)
    def cal():
        im = tarjeta(260, 300, (250, 250, 248), 10); ImageDraw.Draw(im).rounded_rectangle((0, 0, 259, 60), 10, fill=OSCURO + (255,)); return im
    E(dst, C('ca', cal), t, CX, 600, 'pop')
    def dib(c, d):
        if vis(t) > 0:
            d.text((CX, 480), 'AÑOS', font=BOLD(34), fill=BLANCO, anchor='mm')
            d.text((CX, 640), str(int(50 * p)), font=BEBAS(190), fill=OSCURO, anchor='mm')
    capa_directa(dst, dib, t, 0.05)


def sello_img(txt, color=ROJO, giro=-8, tam=120):
    tx = texto(txt, BEBAS(tam), color)
    im = nuevo(tx.width + 60, tx.height + 50); d = ImageDraw.Draw(im)
    d.rounded_rectangle((4, 4, im.width - 5, im.height - 5), 14, outline=color + (255,), width=9)
    im.alpha_composite(tx, (30, 25)); return im.rotate(giro, Image.BICUBIC, expand=True)
