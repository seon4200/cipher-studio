# -*- coding: utf-8 -*-
# PIEZAS 2: documentos y noticias, marcas, objetos e iconos, pantallas, texto, diagramas, movimientos.
from base import *
from catalogo1 import PIEZAS, P, sello_img, nombre_rayita, hoja_cal, siluetas


# ═════════════════════════════ DOCUMENTOS Y NOTICIAS ═════════════════════════════
MEDIOS = [('DIARIO DEL SUR', '14 nov'), ('EL OBSERVADOR', '2 nov 2026'), ('NOTICIAS 24', '21 nov'), ('LA CRÓNICA', 'hoy')]
TITULARES = [('El gobierno firmó un acuerdo ', 'histórico', ' con tres potencias'),
             ('Japón eleva su gasto ', 'militar', ' tras la alerta'),
             ('La fiscalía abre ', 'investigación', ' por lavado de activos'),
             ('El banco quiebra y ', 'congela', ' los ahorros de miles')]

def titular(k, foto_i=None, oscuro=False):
    med, fec = MEDIOS[k]; a, clave, b = TITULARES[k]
    w = 720; fondo = (24, 24, 30) if oscuro else (252, 252, 250); tc = BLANCO if oscuro else OSCURO
    frase = a + clave + b; f = SERIF(40)
    d0 = ImageDraw.Draw(nuevo(1, 1)); pal = frase.split(' '); lin = ['']
    for p_ in pal:
        prueba = (lin[-1] + ' ' + p_).strip()
        if d0.textlength(prueba, font=f) > w - 60: lin.append(p_)
        else: lin[-1] = prueba
    alto_txt = 56 * len(lin)
    hf = 260 if foto_i is not None else 0
    h = 28 + 40 + 24 + alto_txt + (24 + hf if hf else 0) + 30
    im = tarjeta(w, h, fondo, 12); d = ImageDraw.Draw(im)
    d.ellipse((30, 34, 58, 62), fill=ROJO + (255,)); d.text((70, 32), med, font=BOLD(26), fill=tc); d.text((w - 30, 32), fec, font=REG(24), fill=GRIS, anchor='ra')
    if foto_i is not None: im.alpha_composite(foto(foto_i, w - 60, hf), (30, 92 + alto_txt + 24))
    return im, lin, tc

for k in range(4):
    @P('Documentos', f'Titular de noticia con resaltado ({["con foto", "sin foto", "oscuro", "rojo"][k]})', k + 1)
    def _(dst, t, k=k):
        base, lin, tc = C(('tit', k), lambda: titular(k, k + 2 if k != 1 else None, oscuro=(k == 2)))
        clave = TITULARES[k][1]; f = SERIF(40)
        im = base.copy(); d = ImageDraw.Draw(im, 'RGBA'); p = progreso(t, 0.3, 0.4)
        col = (250, 204, 21, 160) if k != 3 else (230, 60, 70, 160)
        for j, l in enumerate(lin):
            y = 92 + j * 56
            if clave in l and p > 0:
                x0 = 30 + d.textlength(l[:l.index(clave)], font=f); x1 = x0 + d.textlength(clave, font=f)
                d.rectangle((x0 - 4, y, x0 + (x1 - x0 + 8) * p, y + 50), fill=col)
            d.text((30, y), l, font=f, fill=tc)
        E(dst, sombra(im), t, CX, 560, 'sube')

@P('Documentos', 'Captura de publicación con resaltado', 3)
def _(dst, t):
    def pub():
        im = tarjeta(700, 300, (22, 24, 30), 18); d = ImageDraw.Draw(im)
        d.ellipse((30, 30, 100, 100), fill=(90, 110, 160, 255)); d.text((120, 36), 'Cuenta de ejemplo', font=BOLD(30), fill=BLANCO); d.text((120, 74), '@cuenta_ejemplo', font=REG(24), fill=GRIS)
        d.text((30, 130), 'El gobernador explicó cómo dejó la casita', font=REG(30), fill=BLANCO)
        d.text((30, 176), 'y compró un apartamento de $3.000 millones', font=REG(30), fill=BLANCO)
        d.text((30, 240), '10:10 a. m. · 2017', font=REG(22), fill=GRIS); return im
    im = C('pub', pub); p = progreso(t, 0.3, 0.35)
    if p > 0:
        im = im.copy(); d = ImageDraw.Draw(im, 'RGBA'); d.rectangle((30, 176, 30 + 640 * p, 214), fill=(250, 204, 21, 110))
    E(dst, sombra(im), t, CX, 480, 'pop')

@P('Documentos', 'Recorte de página web con círculo', 4)
def _(dst, t):
    def web():
        im = tarjeta(720, 520, (250, 250, 250), 8); d = ImageDraw.Draw(im)
        d.rectangle((0, 0, 719, 50), fill=(230, 230, 232, 255)); d.text((20, 12), 'www.periodico-ejemplo.com', font=REG(22), fill=GRIS)
        d.text((40, 90), 'La candidata no descartó', font=SERIF(40), fill=OSCURO); d.text((40, 140), 'volver a presentarse', font=SERIF(40), fill=OSCURO)
        im.alpha_composite(foto(3, 640, 260), (40, 220)); return sombra(im)
    E(dst, C('web', web), t, CX, 600, 'pop')
    p = progreso(t, 0.3, 0.35)
    def dib(c, d): d.arc((CX - 220, 380, CX + 260, 520), 190, 190 + 360 * p, fill=ROJO + (255,), width=8)
    capa_directa(dst, dib, t, 0.3)

@P('Documentos', 'Ficha de registro con marcador', 5)
def _(dst, t):
    def fr():
        im = tarjeta(640, 420, CREMA, 6); d = ImageDraw.Draw(im)
        d.text((30, 24), 'REGISTRO DE LA FUNDACIÓN', font=MONO(26), fill=ROJO)
        for k, (l, v) in enumerate([('NOMBRE', 'LUZ Y SONRISAS'), ('FECHA', '7 DE JULIO DE 2026'), ('CAPITAL', '$10 MILLONES'), ('REPRESENTANTE', 'A. L. PINEDA')]):
            d.text((30, 90 + k * 80), l, font=REG(20), fill=GRIS); d.text((30, 114 + k * 80), v, font=BOLD(30), fill=OSCURO)
        return im
    im = C('frm', fr).copy(); d = ImageDraw.Draw(im, 'RGBA')
    for k in range(4):
        p = progreso(t, 0.25 + k * 0.12, 0.2)
        if p > 0: d.rectangle((26, 112 + k * 80, 26 + 380 * p, 152 + k * 80), fill=(250, 204, 21, 120))
    E(dst, sombra(im), t, CX, 600, 'pop', 0, -2)

@P('Documentos', 'Contratos apilados', 6)
def _(dst, t):
    def doc(k):
        im = tarjeta(400, 500, (250, 250, 248), 4); d = ImageDraw.Draw(im)
        im.alpha_composite(icono('landmark', 70, (40, 90, 60), 2.4), (30, 30)); d.text((120, 40), 'CONTRATO', font=BEBAS(64), fill=OSCURO)
        d.text((120, 100), 'Alcaldía de ejemplo', font=REG(20), fill=GRIS)
        for j in range(8): d.line((30, 170 + j * 30, 370, 170 + j * 30), fill=(200, 200, 200, 255), width=4)
        d.line((240, 440, 340, 430), fill=(40, 70, 160, 255), width=4); return sombra(im)
    for k in range(3): E(dst, C(('ctr', k), lambda k=k: doc(k).rotate([-6, 3, -1][k], expand=True)), t, CX - 60 + k * 60, 600 + k * 30, 'cae', k * 0.12)
    E(dst, C('ctrb', lambda: sombra(texto('2 CONTRATOS', BEBAS(110), BLANCO, pad=8, padx=24, fondo=ROJO + (255,)), 8, 180, 3)), t, CX, 360, 'izq', 0.4)

@P('Documentos', 'Carpeta de expediente con asunto rodeado', 7)
def _(dst, t):
    def carp():
        im = nuevo(560, 400); d = ImageDraw.Draw(im)
        d.rounded_rectangle((0, 40, 559, 399), 12, fill=(214, 180, 120, 255)); d.rounded_rectangle((0, 0, 200, 70), 12, fill=(214, 180, 120, 255))
        d.text((30, 70), 'FISCALÍA', font=MONO(24), fill=(90, 60, 30)); d.text((280, 210), 'LAVADO DE\nACTIVOS', font=BEBAS(96), fill=OSCURO, anchor='mm', align='center')
        return sombra(im)
    E(dst, C('carp', carp), t, CX, 620, 'cae')
    p = progreso(t, 0.35, 0.35)
    def dib(c, d): d.arc((CX - 230, 520, CX + 230, 760), 200, 200 + 360 * p, fill=ROJO + (255,), width=9)
    capa_directa(dst, dib, t, 0.35)

for i, marca in enumerate(['✔', '✘']):
    @P('Documentos', f'Lista con casillas que se marcan ({"check" if i == 0 else "X"})', i + 8)
    def _(dst, t, i=i):
        items = ['QUIÉN DONÓ', 'CUÁNTO DONÓ', 'EN QUÉ SE GASTA']
        E(dst, C('lcc', lambda: sombra(tarjeta(620, 400, CREMA, 8))), t, CX, 600, 'pop')
        def dib(c, d):
            d.text((CX - 270, 440), 'LA LEY LE EXIGE PUBLICAR:', font=BOLD(30), fill=OSCURO)
            for k, it in enumerate(items):
                y = 520 + k * 80; d.rectangle((CX - 270, y, CX - 228, y + 42), outline=OSCURO + (255,), width=4)
                d.text((CX - 200, y + 2), it, font=SEMI(32), fill=OSCURO)
                if t > T_IN + 0.3 + k * 0.25:
                    if i == 0: d.line([(CX - 264, y + 20), (CX - 252, y + 34), (CX - 228, y + 4)], fill=(30, 150, 70, 255), width=8)
                    else: d.line((CX - 266, y + 4, CX - 232, y + 38), fill=ROJO + (255,), width=8); d.line((CX - 232, y + 4, CX - 266, y + 38), fill=ROJO + (255,), width=8)
        capa_directa(dst, dib, t, 0.05)

@P('Documentos', 'Cita con comillas', 9)
def _(dst, t):
    def cita():
        im = tarjeta(660, 380, CREMA, 6); d = ImageDraw.Draw(im)
        d.text((40, 0), '“', font=SERIF(160), fill=ROJO); d.text((60, 120), 'No teníamos las', font=SERIF_I(52), fill=OSCURO)
        d.text((60, 186), 'herramientas.', font=SERIF_I(52), fill=OSCURO); d.text((60, 290), 'JAIME A. U. · gerente', font=BOLD(26), fill=OSCURO)
        return sombra(im)
    E(dst, C('cita', cita), t, CX, 600, 'pop', 0, -2)

@P('Documentos', 'Sobre con foto', 10)
def _(dst, t):
    def sobre():
        im = nuevo(520, 360); d = ImageDraw.Draw(im)
        d.rectangle((0, 0, 519, 359), fill=(250, 250, 250, 255), outline=OSCURO + (255,), width=6); d.line([(0, 0), (260, 200), (519, 0)], fill=OSCURO + (255,), width=6)
        f = foto(5, 150, 150); m = Image.new('L', (150, 150), 0); ImageDraw.Draw(m).ellipse((0, 0, 149, 149), fill=255); im.paste(f, (185, 170), m)
        return sombra(im)
    E(dst, C('sob', sobre), t, CX, 600, 'pop')

for i, txt in enumerate(['«ES MI AMIGO»', '«UN GRAN ERROR»']):
    @P('Documentos', f'Globo de diálogo ({txt.strip("«»").lower()})', i + 1)
    def _(dst, t, txt=txt, i=i):
        def globo():
            tx = texto(txt, BEBAS(70), OSCURO); im = nuevo(tx.width + 60, tx.height + 70); d = ImageDraw.Draw(im)
            d.rounded_rectangle((0, 0, im.width - 1, tx.height + 40), 30, fill=BLANCO + (255,), outline=OSCURO + (255,), width=5)
            d.polygon([(60, tx.height + 38), (90, tx.height + 38), (50, im.height - 1)], fill=BLANCO + (255,), outline=OSCURO + (255,))
            im.alpha_composite(tx, (30, 20)); return sombra(im)
        E(dst, C(('glo', i), globo), t, CX, 460, 'pop')

@P('Documentos', 'Cartel «SE BUSCA»', 2)
def _(dst, t):
    def cartel():
        im = tarjeta(480, 620, (236, 222, 190), 4); d = ImageDraw.Draw(im)
        d.text((240, 70), 'SE BUSCA', font=BEBAS(110), fill=OSCURO, anchor='mm')
        im.alpha_composite(icono('house', 260, (120, 60, 40), 3), (110, 150)); d.text((240, 470), 'LA PRIMERA CASA', font=BOLD(36), fill=OSCURO, anchor='mm')
        d.text((240, 530), 'de la fundación', font=SERIF_I(30), fill=OSCURO, anchor='mm'); return sombra(im)
    E(dst, C('sb', cartel), t, CX, 620, 'pop', 0, 3)

for i, (txt, pos) in enumerate([('Foto: AFP · archivo', 'abajo'), ('Fuente: ONU, 2025', 'junto')]):
    @P('Documentos', f'Crédito / fuente ({pos})', i + 3)
    def _(dst, t, txt=txt, i=i):
        E(dst, C(('cred', i), lambda: texto(txt, REG(28), (235, 235, 235), pad=6, padx=12, fondo=(0, 0, 0, 120), radio=4)), t, 230 if i == 0 else 640, 1360 if i == 0 else 420, 'flash')

@P('Documentos', 'Documento que se rompe', 4)
def _(dst, t):
    def doc():
        im = tarjeta(460, 580, (250, 250, 248), 4); d = ImageDraw.Draw(im); d.text((40, 40), 'NEW START', font=BEBAS(80), fill=OSCURO)
        for j in range(10): d.line((40, 160 + j * 36, 420, 160 + j * 36), fill=(200, 200, 200, 255), width=4)
        return im
    im = C('dr', doc); p = progreso(t, 0.35, 0.3)
    a = im.crop((0, 0, 230, 580)); b = im.crop((230, 0, 460, 580))
    E(dst, sombra(a).rotate(8 * p, expand=True), t, CX - 115 - 60 * p, 600 + 30 * p, 'pop')
    E(dst, sombra(b).rotate(-10 * p, expand=True), t, CX + 115 + 60 * p, 600 + 40 * p, 'pop')

@P('Documentos', 'Declaración con puntos que se marcan', 5)
def _(dst, t):
    E(dst, C('dec', lambda: sombra(tarjeta(600, 520, (250, 250, 248), 6))), t, CX, 620, 'pop')
    def dib(c, d):
        d.text((CX - 250, 400), 'DECLARACIÓN CONJUNTA', font=BEBAS(56), fill=OSCURO)
        for k, it in enumerate(['Reformar la ONU', 'Más petróleo', 'Frenar la CPI', 'Reducir el riesgo']):
            y = 500 + k * 70; d.ellipse((CX - 250, y, CX - 214, y + 36), fill=OSCURO + (255,)); d.text((CX - 232, y + 18), str(k + 1), font=BOLD(22), fill=BLANCO, anchor='mm')
            d.text((CX - 196, y + 2), it, font=SEMI(30), fill=OSCURO)
            if t > T_IN + 0.3 + k * 0.2: d.line([(CX + 180, y + 18), (CX + 196, y + 34), (CX + 226, y)], fill=ROJO + (255,), width=7)
    capa_directa(dst, dib, t, 0.05)


# ═════════════════════════════ MARCAS ═════════════════════════════
for i, (col, w_, nm) in enumerate([(ROJO, 10, 'roja'), (AMARILLO, 12, 'amarilla')]):
    @P('Marcas', f'Círculo a mano ({nm})', i + 6)
    def _(dst, t, col=col, w_=w_):
        p = progreso(t, 0.0, 0.35)
        def dib(c, d):
            pts = [(CX + 40 + 230 * math.cos(a) * (1 + 0.05 * math.sin(3 * a)), 640 + 170 * math.sin(a)) for a in [math.radians(-100 + k * 380 * p / 40) for k in range(41)]]
            d.line(pts, fill=col + (255,), width=w_, joint='curve')
        capa_directa(dst, dib, t, -0.05)

for i, (col, nm) in enumerate([(ROJO, 'roja'), (BLANCO, 'blanca')]):
    @P('Marcas', f'X que tacha ({nm})', i + 7)
    def _(dst, t, col=col, i=i):
        E(dst, C(('xic', i), lambda: tarjeta_icono('hospital', 'salud')), t, CX, 600, 'pop')
        p1, p2 = progreso(t, 0.3, 0.1), progreso(t, 0.4, 0.1)
        def dib(c, d):
            d.line((CX - 140, 460, CX - 140 + 280 * p1, 460 + 280 * p1), fill=col + (255,), width=26)
            if p2 > 0: d.line((CX + 140, 460, CX + 140 - 280 * p2, 460 + 280 * p2), fill=col + (255,), width=26)
        capa_directa(dst, dib, t, 0.3)

for i, palabra in enumerate(['QUIEBRA', 'CONGELADO', 'NUNCA LOS ABRIÓ', 'PROHIBIDO', 'OTRA VEZ', 'COPIA', 'INVESTIGADO', 'DEL ESTADO']):
    @P('Marcas', f'Sello «{palabra}»', i + 1)
    def _(dst, t, palabra=palabra, i=i):
        E(dst, C(('sel', i), lambda: sello_img(palabra, ROJO, [-8, 6, -5, 9, -10, 7, -4, -6][i], 110 if len(palabra) < 10 else 90)), t, CX, 640, 'cae')

@P('Marcas', 'Palabra en caja roja', 8)
def _(dst, t):
    a = C('pcr1', lambda: texto('ESTE ', BEBAS(110))); p = progreso(t, 0.25, 0.2)
    b = C('pcr2', lambda: texto('CEREBRO', BEBAS(110), BLANCO, pad=6, padx=14, fondo=ROJO + (255,)))
    E(dst, sombra(fila([a, b], 6) if p > 0.3 else fila([a, texto('CEREBRO', BEBAS(110))], 6), 8, 180, 3), t, CX, 360, 'flash')

@P('Marcas', 'Subrayado que se dibuja', 9)
def _(dst, t):
    E(dst, C('sub1', lambda: sombra(texto('lo que firmaron', BOLD(70)), 8, 200, 3)), t, CX, 560, 'flash')
    p = progreso(t, 0.2, 0.3)
    def dib(c, d): d.line((CX - 280, 620, CX - 280 + 560 * p, 616), fill=(60, 200, 120, 255), width=10)
    capa_directa(dst, dib, t, 0.2)

for i, (col, nm) in enumerate([((250, 204, 21, 150), 'amarillo'), ((230, 60, 70, 150), 'rojo')]):
    @P('Marcas', f'Resaltado de marcador ({nm})', i + 10)
    def _(dst, t, col=col):
        p = progreso(t, 0.2, 0.35)
        def dib(c, d):
            d.rectangle((CX - 300, 530, CX - 300 + 600 * p, 600), fill=col)
            d.text((CX, 565), 'compró un apartamento', font=SERIF(52), fill=BLANCO, anchor='mm')
        capa_directa(dst, dib, t)

@P('Marcas', 'Diana / mira sobre un punto', 0)
def _(dst, t):
    p = progreso(t, 0.0, 0.4); r = 260 - 130 * p
    def dib(c, d):
        d.ellipse((CX - r, 640 - r, CX + r, 640 + r), outline=ROJO + (255,), width=8); d.ellipse((CX - r / 2, 640 - r / 2, CX + r / 2, 640 + r / 2), outline=ROJO + (255,), width=6)
        for a, b in [((CX - r - 40, 640), (CX - r / 2, 640)), ((CX + r / 2, 640), (CX + r + 40, 640)), ((CX, 640 - r - 40), (CX, 640 - r / 2)), ((CX, 640 + r / 2), (CX, 640 + r + 40))]:
            d.line(a + b, fill=ROJO + (255,), width=8)
    capa_directa(dst, dib, t, -0.05)

@P('Marcas', 'Aro que late (radar)', 1)
def _(dst, t):
    def dib(c, d):
        for k in range(3):
            u = ((t * 1.4 + k / 3) % 1.0); r = 40 + 300 * u
            d.ellipse((CX - r, 640 - r, CX + r, 640 + r), outline=ROJO + (int(255 * (1 - u)),), width=8)
        d.ellipse((CX - 22, 618, CX + 22, 662), fill=ROJO + (255,))
    capa_directa(dst, dib, t, -0.05)

@P('Marcas', 'Flecha a mano', 2)
def _(dst, t):
    p = progreso(t, 0.0, 0.35)
    def dib(c, d):
        pts = [(250 + k * 12 * p, 380 + 300 * math.sin(k / 40 * 1.6) * p + k * 3 * p) for k in range(41)]
        d.line(pts, fill=AMARILLO + (255,), width=12, joint='curve')
        if p > 0.95: x, y = pts[-1]; d.polygon([(x + 30, y + 10), (x - 20, y - 30), (x - 26, y + 34)], fill=AMARILLO + (255,))
    capa_directa(dst, dib, t, -0.05)


# ═════════════════════════════ OBJETOS E ICONOS ═════════════════════════════
def tarjeta_icono(n, et, lado=210, fondo=CREMA, col=OSCURO):
    c = tarjeta(lado, lado, fondo, 28); ic = icono(n, int(lado * 0.62), col, 2.3); c.alpha_composite(ic, ((lado - ic.width) // 2, (lado - ic.height) // 2))
    if not et: return sombra(c)
    e = sombra(texto(et, MANO(64)), 6, 230, 2)
    return sombra(pila([c, e], 4))

for i, (ic, et) in enumerate([('hospital', 'salud'), ('graduation-cap', 'universidad'), ('house', 'vivienda'), ('fuel', 'petróleo'),
                              ('landmark', 'el banco'), ('factory', 'la fábrica'), ('ship', 'el barco'), ('syringe', 'la vacuna')]):
    @P('Objetos', f'Ícono grande en tarjeta ({et})', i + 2)
    def _(dst, t, ic=ic, et=et, i=i):
        E(dst, C(('itg', i), lambda: tarjeta_icono(ic, et, 260)), t, CX, 560, 'pop', 0, [-4, 3, -2, 4, -3, 2, -4, 3][i])

@P('Objetos', 'Fila de íconos uno por palabra', 9)
def _(dst, t):
    for k, (ic, et) in enumerate([('hospital', 'salud'), ('graduation-cap', 'universidad'), ('house', 'vivienda')]):
        E(dst, C(('fi', k), lambda ic=ic, et=et: tarjeta_icono(ic, et, 190)), t, 200 + k * 290, 600, 'pop', k * 0.3, [-4, 3, -2][k])

@P('Objetos', 'Íconos en círculo con texto (pasos)', 10)
def _(dst, t):
    for k, (ic, et) in enumerate([('person-standing', 'al suelo'), ('house', 'a cubierto'), ('clock', '24 h adentro')]):
        def ci(ic=ic, et=et):
            im = nuevo(190, 190); ImageDraw.Draw(im).ellipse((0, 0, 189, 189), fill=(40, 40, 44, 230), outline=BLANCO + (255,), width=4)
            ic2 = icono(ic, 110, BLANCO, 2.4); im.alpha_composite(ic2, (40, 40)); return sombra(pila([im, texto(et, REG(32))], 8))
        E(dst, C(('icp', k), ci), t, 200 + k * 290, 600, 'pop', k * 0.25)

for i, (ic, nm, col) in enumerate([('bug', 'mosquito', ROJO), ('shield', 'militar', ROJO), ('ban', 'prohibido', ROJO), ('skull', 'peligro', ROJO),
                                   ('flame', 'fuego', NARANJA), ('siren', 'alerta', ROJO)]):
    @P('Objetos', f'Ícono en círculo con brillo ({nm})', i + 3)
    def _(dst, t, ic=ic, col=col, i=i):
        def ib():
            im = nuevo(230, 230); ImageDraw.Draw(im).ellipse((0, 0, 229, 229), fill=BLANCO + (255,), outline=col + (255,), width=12)
            ic2 = icono(ic, 140, col, 2.6); im.alpha_composite(ic2, (45, 45)); return brillo(im, col, 26, 2)
        p = progreso(t, 0.0, 0.45); s = 1.5 - 0.5 * p
        E(dst, C(('ib', i), ib), t, CX, 620, 'golpe')

@P('Objetos', 'Fila de íconos tachados («sin…»)', 4)
def _(dst, t):
    for k, ic in enumerate(['plane', 'ship', 'car']):
        x = 250 + k * 250
        E(dst, C(('ft', ic), lambda ic=ic: sombra(icono(ic, 150, BLANCO, 2.6), 6, 180, 3)), t, x, 620, 'pop', k * 0.25)
        p = progreso(t, 0.15 + k * 0.25, 0.12)
        def dib(c, d, x=x, p=p):
            d.line((x - 80, 540, x - 80 + 160 * p, 540 + 160 * p), fill=ROJO + (255,), width=16)
            if p > 0.5: d.line((x + 80, 540, x + 80 - 160 * p, 540 + 160 * p), fill=ROJO + (255,), width=16)
        capa_directa(dst, dib, t, 0.15 + k * 0.25)
    E(dst, C('ftt', lambda: sombra(texto('SIN TRANSPORTE', BOLD(52)), 8, 200, 3)), t, CX, 800, 'sube', 0.8)

for i, (cod, nm) in enumerate([('us', 'EE. UU.'), ('ru', 'RUSIA'), ('jp', 'JAPÓN'), ('ua', 'UCRANIA')]):
    pass
@P('Objetos', 'Banderas en círculo con nombre (fila)', 5)
def _(dst, t):
    for k, (cod, nm) in enumerate([('us', 'Estados Unidos'), ('ru', 'Rusia'), ('jp', 'Japón'), ('ua', 'Ucrania')]):
        E(dst, C(('bc', cod), lambda cod=cod, nm=nm: bandera_circulo(cod, 140, nm)), t, 170 + k * 220, 420, 'pop', k * 0.1)

for i, (cod, nm) in enumerate([('lb', 'Libia'), ('fr', 'Francia'), ('co', 'Colombia'), ('de', 'Alemania')]):
    @P('Objetos', f'Bandera rectangular con marco ({nm})', i + 6)
    def _(dst, t, cod=cod, i=i):
        E(dst, C(('br', cod), lambda: polaroid(bandera(cod, 300), 10, None, [4, -3, 5, -4][i])), t, CX, 520, 'pop')

@P('Objetos', 'Banderas con flechas hacia un país', 7)
def _(dst, t):
    E(dst, C('bf0', lambda: polaroid(bandera('lb', 260), 10, None, -3)), t, CX, 820, 'pop')
    for k, (cod, x) in enumerate([('us', 200), ('fr', CX), ('de', 800)]):
        E(dst, C(('bf', cod), lambda cod=cod: polaroid(bandera(cod, 170), 8, None, [4, 0, -4][k])), t, x, 420, 'pop', 0.1 + k * 0.1)
        p = progreso(t, 0.3 + k * 0.1, 0.3)
        def dib(c, d, x=x, p=p): d.line((x, 490, x + (CX - x) * 0.85 * p, 490 + 260 * p), fill=ROJO + (255,), width=8)
        capa_directa(dst, dib, t, 0.3 + k * 0.1)

@P('Objetos', 'Calavera grande con brillo', 8)
def _(dst, t):
    p = 1 + 0.05 * math.sin(t * 12)
    E(dst, C('cal', lambda: brillo(icono('skull', 360, (255, 200, 205), 2.8), ROJO, 30, 3)), t, CX, 620, 'golpe')

@P('Objetos', 'Emoji de miedo', 9)
def _(dst, t):
    def emo():
        im = nuevo(260, 260); d = ImageDraw.Draw(im); d.ellipse((0, 0, 259, 259), fill=(255, 205, 50, 255))
        for x in (85, 175): d.ellipse((x - 26, 80, x + 26, 140), fill=BLANCO + (255,)); d.ellipse((x - 12, 100, x + 12, 128), fill=OSCURO + (255,))
        d.ellipse((100, 170, 160, 220), fill=(120, 60, 40, 255)); return sombra(im)
    E(dst, C('emo', emo), t, CX, 600, 'pop')

@P('Objetos', 'Bandera blanca (rendición)', 10)
def _(dst, t):
    def bb():
        im = nuevo(300, 460); d = ImageDraw.Draw(im); d.rectangle((20, 20, 34, 459), fill=(120, 90, 60, 255))
        d.polygon([(34, 30), (290, 50), (270, 150), (290, 220), (34, 200)], fill=(250, 250, 246, 255)); return sombra(im)
    E(dst, C('bb', bb), t, CX + 60, 600, 'sube', 0, 3 * math.sin(t * 8))

@P('Objetos', 'Cadenas con candado', 0)
def _(dst, t):
    p = progreso(t, 0.0, 0.3)
    def dib(c, d):
        for a, b in [((200, 450), (800, 800)), ((800, 450), (200, 800))]:
            x1 = a[0] + (b[0] - a[0]) * p; y1 = a[1] + (b[1] - a[1]) * p
            for k in range(int(14 * p)):
                x = a[0] + (b[0] - a[0]) * k / 14; y = a[1] + (b[1] - a[1]) * k / 14
                d.ellipse((x - 26, y - 16, x + 26, y + 16), outline=(180, 180, 185, 255), width=8)
    capa_directa(dst, dib, t, -0.05)
    E(dst, C('can', lambda: brillo(icono('lock', 180, (60, 200, 120), 3), (60, 200, 120), 10, 1)), t, CX, 625, 'golpe', 0.3)

@P('Objetos', 'Balanza que se inclina', 1)
def _(dst, t):
    p = progreso(t, 0.3, 0.4); a = -14 * p
    def dib(c, d):
        d.line((CX, 500, CX, 900), fill=BLANCO + (255,), width=12); d.rectangle((CX - 120, 890, CX + 120, 910), fill=BLANCO + (255,))
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        L = (CX - 280 * ca, 500 - 280 * sa); R = (CX + 280 * ca, 500 + 280 * sa); d.line(L + R, fill=BLANCO + (255,), width=10)
        for (x, y), cod in ((L, 'ru'), (R, 'ua')):
            d.line((x, y, x, y + 120), fill=BLANCO + (255,), width=4); d.chord((x - 90, y + 80, x + 90, y + 160), 0, 180, fill=(220, 220, 220, 255))
            c.alpha_composite(bandera(cod, 110), (int(x - 55), int(y + 30)))
    capa_directa(dst, dib, t, -0.05)

@P('Objetos', 'Dos sillas con caras y reloj', 2)
def _(dst, t):
    def silla():
        im = nuevo(170, 260); d = ImageDraw.Draw(im); d.rectangle((20, 0, 34, 260), fill=BLANCO + (255,)); d.rectangle((136, 0, 150, 260), fill=BLANCO + (255,))
        d.rectangle((20, 130, 150, 146), fill=BLANCO + (255,)); return im
    for k, x in enumerate([260, 740]):
        E(dst, C('sil', silla), t, x, 760, 'pop', k * 0.08)
        def cara(k=k):
            f = foto(k + 3, 160, 160); m = Image.new('L', (160, 160), 0); ImageDraw.Draw(m).ellipse((0, 0, 159, 159), fill=255); im = nuevo(160, 160); im.paste(f, (0, 0), m)
            ImageDraw.Draw(im).ellipse((0, 0, 159, 159), outline=BLANCO + (255,), width=5); return sombra(im)
        E(dst, C(('sc', k), cara), t, x, 560, 'pop', 0.1 + k * 0.08)
    E(dst, C('rel', lambda: sombra(icono('clock', 150, BLANCO, 2.6))), t, CX, 600, 'pop', 0.3)
    E(dst, C('rel2', lambda: texto('40 MIN', BEBAS(70), BLANCO, pad=6, padx=16, fondo=OSCURO + (255,))), t, CX, 460, 'cae', 0.45)

@P('Objetos', 'Nubes que pasan', 3)
def _(dst, t):
    def nube():
        im = nuevo(360, 200); d = ImageDraw.Draw(im)
        for (x, y, r) in [(100, 120, 70), (180, 90, 90), (260, 120, 70), (180, 140, 70)]: d.ellipse((x - r, y - r, x + r, y + r), fill=(250, 250, 252, 235))
        return sombra(im, 10, 90, 4)
    for k in range(3): E(dst, C('nub', nube), t, 200 + k * 260 + 120 * t, 480 + (k % 2) * 160, 'pop', k * 0.1)

@P('Objetos', 'Fuego sobre la foto', 4)
def _(dst, t):
    E(dst, C('fsf', lambda: polaroid(foto(9, 520, 360), 12, None, 0)), t, CX, 600, 'pop')
    p = progreso(t, 0.2, 0.5)
    def dib(c, d):
        for k in range(9):
            x = CX - 240 + k * 60; h = (60 + 50 * math.sin(t * 14 + k)) * p
            d.polygon([(x - 30, 770), (x, 770 - h - 40), (x + 30, 770)], fill=(240, 110, 30, 240)); d.polygon([(x - 16, 770), (x, 770 - h * 0.6 - 10), (x + 16, 770)], fill=(255, 220, 80, 255))
    capa_directa(dst, dib, t, 0.2)

@P('Objetos', 'Objetos que cambian de estado (plantas que se secan)', 5)
def _(dst, t):
    for k in range(6):
        seca = t > T_IN + 0.4 + k * 0.1
        im = C(('planta', seca), lambda seca=seca: sombra(icono('sprout', 120, (150, 120, 80) if seca else (80, 200, 100), 2.6), 6, 170, 3))
        E(dst, im, t, 140 + k * 145, 620, 'pop', k * 0.04)


# ═════════════════════════════ PANTALLAS ═════════════════════════════
def telefono(contenido, w=380, h=760, borde=(60, 60, 70)):
    im = nuevo(w, h); d = ImageDraw.Draw(im); d.rounded_rectangle((0, 0, w - 1, h - 1), 56, fill=(14, 14, 18, 255), outline=borde + (255,), width=6)
    d.rounded_rectangle((w / 2 - 60, 18, w / 2 + 60, 44), 13, fill=(0, 0, 0, 255))
    if contenido: im.alpha_composite(contenido, ((w - contenido.width) // 2, 70))
    return im

@P('Pantallas', 'Teléfono con chat (mensajes que entran)', 6)
def _(dst, t):
    base = C('tel', lambda: telefono(None))
    im = base.copy(); d = ImageDraw.Draw(im)
    d.text((40, 80), 'Mamá', font=BOLD(30), fill=BLANCO)
    for k, (txt, yo) in enumerate([('Hija, ¿me haces una', False), ('transferencia?', False), ('Es urgente', False), ('¿Qué pasó?', True)]):
        if t > T_IN + 0.2 + k * 0.22:
            x0 = 160 if yo else 30; col = (30, 140, 90) if yo else (50, 50, 60)
            d.rounded_rectangle((x0, 150 + k * 90, x0 + 200 if yo else 330, 220 + k * 90), 18, fill=col + (255,)); d.text((x0 + 16, 166 + k * 90), txt, font=REG(24), fill=BLANCO)
    E(dst, brillo(im, ROJO, 16, 1), t, CX, 700, 'pop')

@P('Pantallas', 'Mano que toca la pantalla', 7)
def _(dst, t):
    E(dst, C('tel2', lambda: telefono(None)), t, CX, 700, 'pop')
    p = progreso(t, 0.3, 0.3); y = 1000 - 200 * p
    E(dst, C('mano', lambda: sombra(icono('pointer', 160, BLANCO, 2.6) if iconos.existe('pointer') else icono('hand', 160, BLANCO, 2.6))), t, CX + 80, y, 'pop', 0.25)

@P('Pantallas', 'Dos pantallas comparadas', 8)
def _(dst, t):
    for k, (lab, col) in enumerate([('TU MÓVIL', (60, 200, 120)), ('OTRO DISPOSITIVO', ROJO)]):
        E(dst, C(('dp', k), lambda col=col: brillo(telefono(None, 300, 600, col), col, 12, 1)), t, 290 + k * 420, 700, 'izq' if k == 0 else 'der', k * 0.2)
        E(dst, C(('dpl', k), lambda lab=lab, col=col: texto(lab, MONO(26), col)), t, 290 + k * 420, 360, 'flash', 0.1 + k * 0.2)

@P('Pantallas', 'Llamada entrante', 9)
def _(dst, t):
    def llam():
        im = telefono(None, 380, 760, (60, 160, 100)); d = ImageDraw.Draw(im)
        d.ellipse((130, 180, 250, 300), fill=ROJO + (255,)); d.text((190, 240), 'M', font=BOLD(60), fill=BLANCO, anchor='mm')
        d.text((190, 350), 'Mamá', font=BOLD(40), fill=BLANCO, anchor='mm'); d.text((190, 400), 'llamando…', font=REG(26), fill=GRIS, anchor='mm')
        d.ellipse((150, 600, 230, 680), fill=(220, 50, 50, 255)); return im
    vib = 6 * math.sin(t * 60) if T_IN + 0.2 < t < T_OUT else 0
    E(dst, C('llam', llam), t, CX + vib, 700, 'pop')

@P('Pantallas', 'Lista que se tacha (ni… ni… ni…)', 10)
def _(dst, t):
    for k, (txt, ic) in enumerate([('NI UN ENLACE', 'link'), ('NI UN ARCHIVO', 'file'), ('NI UN CÓDIGO POR SMS', 'message-square')]):
        def fila_(txt=txt, ic=ic):
            im = tarjeta(700, 110, (24, 24, 28), 14); d = ImageDraw.Draw(im); d.text((130, 32), txt, font=BEBAS(56), fill=BLANCO); return im
        y = 460 + k * 140
        E(dst, C(('lt', k), fila_), t, CX, y, 'izq', k * 0.25)
        tach = t > T_IN + 0.2 + k * 0.25
        im = C(('lti', ic, tach), lambda ic=ic, tach=tach: icono('x' if tach else ic, 70, ROJO if tach else BLANCO, 3))
        E(dst, im, t, CX - 280, y, 'flash', k * 0.25)

@P('Pantallas', 'Pasos con barra de progreso', 0)
def _(dst, t):
    for k, txt in enumerate(['Actualiza el teléfono', 'Después, actualiza la app', 'Verificación en dos pasos']):
        y = 440 + k * 160; p = progreso(t, 0.1 + k * 0.35, 0.3)
        def dib(c, d, y=y, p=p, txt=txt, k=k):
            d.rounded_rectangle((CX - 360, y - 60, CX + 360, y + 60), 16, fill=(24, 26, 30, 235))
            if p >= 1: d.ellipse((CX - 340, y - 40, CX - 290, y + 10), fill=(60, 200, 120, 255)); d.text((CX - 315, y - 15), '✓', font=BOLD(30), fill=BLANCO, anchor='mm')
            else: d.text((CX - 315, y - 15), str(k + 1), font=BOLD(34), fill=BLANCO, anchor='mm')
            d.text((CX - 270, y - 38), txt, font=SEMI(32), fill=BLANCO)
            d.rounded_rectangle((CX - 270, y + 20, CX + 330, y + 34), 7, fill=(70, 70, 70, 255)); d.rounded_rectangle((CX - 270, y + 20, CX - 270 + 600 * p, y + 34), 7, fill=(60, 200, 120, 255))
        capa_directa(dst, dib, t, k * 0.35)

@P('Pantallas', 'Cuadrícula que se ilumina (afectados)', 1)
def _(dst, t):
    for k in range(9):
        on = k in (0, 1, 4, 6, 7) and t > T_IN + 0.3 + k * 0.05
        im = C(('cqi', on), lambda on=on: brillo(telefono(None, 150, 280, ROJO if on else (70, 70, 80)), ROJO, 10, 1) if on else telefono(None, 150, 280, (70, 70, 80)))
        E(dst, im, t, 230 + (k % 3) * 270, 470 + (k // 3) * 320, 'pop', k * 0.03)


# ═════════════════════════════ TEXTO ═════════════════════════════
for i, (a, b, ca, cb) in enumerate([('27 AÑOS', 'CAMINANDO', BLANCO, AMARILLO), ('LA NUEVA', 'GUERRA FRÍA', BLANCO, ROJO)]):
    @P('Texto', f'Título de dos colores ({a.lower()})', i + 2)
    def _(dst, t, a=a, b=b, ca=ca, cb=cb, i=i):
        E(dst, C(('t2a', i), lambda: sombra(texto(a, BOLD(90), ca), 8, 200, 3)), t, CX, 300, 'baja')
        E(dst, C(('t2b', i), lambda: sombra(texto(b, BOLD(90), cb), 8, 200, 3)), t, CX, 410, 'baja', 0.12)

@P('Texto', 'Título de caso con contador', 3)
def _(dst, t):
    E(dst, C('tcc', lambda: sombra(pila([texto('CASO 2 / 5', MONO(28), ROJO), texto('VENEZUELA', BOLD(96)), texto('1994', BOLD(64), NARANJA)], 2), 8, 200, 3)), t, CX, 400, 'baja')

@P('Texto', 'Palabra en otra fuente (serif itálica)', 4)
def _(dst, t):
    a = texto('Nunca los ', BOLD(64)); b = texto('abrió.', SERIF_I(70), AMARILLO)
    E(dst, C('pof', lambda: sombra(fila([a, b], 4), 8, 200, 3)), t, CX, 1180, 'flash')

for i, (col, txt) in enumerate([(ROJO, 'TE LA PUEDEN ROBAR'), ((60, 220, 130), 'CÓMO PROTEGERTE')]):
    @P('Texto', f'Título con brillo de neón ({"rojo" if i == 0 else "verde"})', i + 5)
    def _(dst, t, col=col, txt=txt, i=i):
        E(dst, C(('neon', i), lambda: brillo(texto(txt, BEBAS(110), (255, 235, 235) if i == 0 else (225, 255, 235)), col, 18, 3)), t, CX, 330, 'flash')

@P('Texto', 'Pregunta al espectador (cierre)', 6)
def _(dst, t):
    E(dst, C('pq1', lambda: sombra(texto('¿QUÉ APELLIDO', BEBAS(120), OSCURO, pad=10, padx=24, fondo=BLANCO + (255,)), 8, 180, 3)), t, CX, 620, 'izq')
    E(dst, C('pq2', lambda: sombra(texto('LE FALTÓ?', BEBAS(120), BLANCO, pad=10, padx=24, fondo=ROJO + (255,)), 8, 180, 3)), t, CX, 760, 'der', 0.15)

@P('Texto', 'Cierre con llamada a seguir', 7)
def _(dst, t):
    E(dst, C('cs1', lambda: sombra(texto('¿Pasó algo así en tu país?', BOLD(50)), 8, 200, 3)), t, CX, 600, 'sube')
    E(dst, C('cs2', lambda: texto('Cuéntalo en los comentarios', REG(36), AMARILLO)), t, CX, 680, 'sube', 0.1)
    E(dst, C('cs3', lambda: texto('SÍGUEME PARA MÁS', MONO(34), ROJO, pad=10, padx=20, borde=ROJO + (255,), ancho_borde=3, radio=6)), t, CX, 800, 'pop', 0.25)
    E(dst, C('cs4', lambda: brillo(icono('forward', 120, (60, 220, 130), 3), (60, 220, 130), 12, 2)), t, CX + 300, 790, 'pop', 0.35)

for i, nm in enumerate(['centrado mayúsculas', 'arriba pequeño', 'con caja']):
    @P('Texto', f'Subtítulo ({nm})', i + 8)
    def _(dst, t, i=i):
        pal = ['LIBIA', 'QUEDÓ', 'DESTRUIDA']; vistas = [w for k, w in enumerate(pal) if t > T_IN + k * 0.2]
        def dib(c, d):
            if i == 0:
                s = ' '.join(vistas); d.text((CX + 4, 1205), s, font=BOLD(70), fill=(0, 0, 0, 170), anchor='mm')
                x = CX - d.textlength(s, font=BOLD(70)) / 2
                for w in vistas:
                    d.text((x, 1200), w, font=BOLD(70), fill=NARANJA if w == 'DESTRUIDA' else BLANCO, anchor='lm'); x += d.textlength(w + ' ', font=BOLD(70))
            elif i == 1:
                s = 'Mientras tanto, Libia ' + ' '.join(w.lower() for w in vistas[1:]); d.text((70, 230), s, font=SEMI(38), fill=BLANCO)
                if 'DESTRUIDA' in vistas: x = 70 + d.textlength('Mientras tanto, Libia quedó ', font=SEMI(38)); d.line((x, 280, x + d.textlength('destruida', font=SEMI(38)), 280), fill=(60, 200, 120, 255), width=5)
            else:
                s = ' '.join(vistas)
                if s: w = d.textlength(s, font=BOLD(56)); d.rounded_rectangle((CX - w / 2 - 20, 1160, CX + w / 2 + 20, 1240), 10, fill=(0, 0, 0, 170)); d.text((CX, 1200), s, font=BOLD(56), fill=BLANCO, anchor='mm')
        capa_directa(dst, dib, t, -0.1)

@P('Texto', 'Etiqueta de lugar en píldora', 9)
def _(dst, t):
    E(dst, C('elp', lambda: texto('PUERTO PRÍNCIPE, HAITÍ', BOLD(28), BLANCO, pad=8, padx=16, fondo=(20, 20, 20, 200), radio=4)), t, 280, 220, 'flash')

@P('Texto', 'Etiqueta con punto rojo y línea', 10)
def _(dst, t):
    p = progreso(t, 0.0, 0.3)
    def dib(c, d): d.ellipse((CX - 14, 760, CX + 14, 788), fill=ROJO + (255,)); d.line((CX, 774, CX + 120 * p, 700 - 30 * p), fill=BLANCO + (255,), width=4)
    capa_directa(dst, dib, t, -0.05)
    E(dst, C('epr', lambda: sombra(texto('•  Estrecho de Ormuz', SEMI(34), OSCURO, pad=12, padx=20, fondo=BLANCO + (255,), radio=24), 8, 160, 3)), t, CX + 280, 660, 'izq', 0.2)

@P('Texto', 'Rótulo de cámara de seguridad', 0)
def _(dst, t):
    E(dst, C('rcs', lambda: texto('COMISARÍA DE MARTISSANT', MONO(28), BLANCO, pad=6, padx=12, fondo=(0, 0, 0, 160))), t, 330, 230, 'flash')
    def dib(c, d):
        if int(t * 4) % 2: d.ellipse((780, 220, 810, 250), fill=ROJO + (255,))
        d.text((830, 220), 'REC', font=MONO(30), fill=BLANCO)
    capa_directa(dst, dib, t)


# ═════════════════════════════ DIAGRAMAS ═════════════════════════════
@P('Diagramas', 'Ciclo en círculo (el patrón)', 1)
def _(dst, t):
    pasos = [('users', 'Un grupo compra'), ('landmark', 'El banco presta al grupo'), ('file-text', 'Los créditos no se pagan'), ('trending-down', 'Todo cae'), ('wallet', 'Pagan los ahorristas')]
    def dib(c, d):
        d.ellipse((CX - 300, 360, CX + 300, 960), outline=(255, 255, 255, 60), width=6)
        p = progreso(t, 0.1, 1.0); d.arc((CX - 300, 360, CX + 300, 960), -90, -90 + 360 * p, fill=ROJO + (255,), width=8)
    capa_directa(dst, dib, t, -0.05)
    for k, (ic, et) in enumerate(pasos):
        a = -math.pi / 2 + k * 2 * math.pi / 5; x = CX + 300 * math.cos(a); y = 660 + 300 * math.sin(a)
        def nodo(ic=ic, et=et):
            im = tarjeta(220, 130, (34, 36, 44), 14); im.alpha_composite(icono(ic, 56, BLANCO, 2.4), (82, 10))
            tt = texto(et, SEMI(20)); im.alpha_composite(tt, ((220 - tt.width) // 2, 84)); return sombra(im)
        E(dst, C(('cic', k), nodo), t, x, y, 'pop', k * 0.18)

@P('Diagramas', 'Flujo de ícono a ícono', 2)
def _(dst, t):
    E(dst, C('fl1', lambda: tarjeta_icono('landmark', 'el banco', 200)), t, 260, 600, 'pop')
    E(dst, C('fl2', lambda: tarjeta_icono('factory', 'sus empresas', 200)), t, 740, 600, 'pop', 0.4)
    p = progreso(t, 0.15, 0.3)
    def dib(c, d):
        d.line((380, 560, 380 + 240 * p, 560), fill=ROJO + (255,), width=12)
        if p > 0.95: d.polygon([(640, 560), (606, 538), (606, 582)], fill=ROJO + (255,))
        d.text((CX + 10, 510), 'presta', font=MANO(54), fill=BLANCO, anchor='mm')
    capa_directa(dst, dib, t, 0.15)

@P('Diagramas', 'Cambio tachado (viejo a nuevo)', 3)
def _(dst, t):
    E(dst, C('ct1', lambda: sombra(texto('SUCRE', BEBAS(150)), 8, 200, 3)), t, 320, 620, 'pop')
    p = progreso(t, 0.25, 0.2)
    def dib(c, d): d.line((190, 625, 190 + 260 * p, 615), fill=ROJO + (255,), width=12)
    capa_directa(dst, dib, t, 0.25)
    E(dst, C('ct2', lambda: sombra(texto('US$', BEBAS(150), (120, 220, 120)), 8, 200, 3)), t, 760, 620, 'izq', 0.4)
    p2 = progreso(t, 0.4, 0.2)
    def dib2(c, d):
        d.line((520, 620, 520 + 110 * p2, 620), fill=BLANCO + (255,), width=10)
        if p2 > 0.9: d.polygon([(650, 620), (622, 600), (622, 640)], fill=BLANCO + (255,))
    capa_directa(dst, dib2, t, 0.4)

@P('Diagramas', 'Corte bajo tierra con profundidad', 4)
def _(dst, t):
    p = progreso(t, 0.2, 0.6)
    def dib(c, d):
        d.rectangle((90, 520, 910, 1100), fill=(150, 120, 90, 230)); d.line((90, 520, 910, 520), fill=(90, 70, 50, 255), width=6)
        for k, (prof, lab) in enumerate([(0, '0 m'), (60, '60 m'), (90, '90 m')]):
            y = 520 + prof * 5.5; d.line((90, y, 910, y), fill=(255, 255, 255, 90), width=3); d.text((110, y + 8), lab, font=BOLD(30), fill=BLANCO)
        for x in (260, 380, 620, 740): d.rectangle((x - 50, 990, x + 50, 1040), fill=(170, 50, 50, 255))
        yb = 380 + 330 * p; d.polygon([(CX, yb + 80), (CX - 34, yb), (CX - 34, yb - 150), (CX + 34, yb - 150), (CX + 34, yb)], fill=(220, 220, 225, 255))
    capa_directa(dst, dib, t, -0.05)


# ═════════════════════════════ MOVIMIENTOS DEL FONDO ═════════════════════════════
# Estos se aplican al fondo entero; en render.py se tratan aparte (necesitan el fondo).
MOVIMIENTOS = ['Zoom golpe', 'El fondo se encoge a tarjeta', 'Tarjeta que vuela de lado', 'Paneo con desenfoque',
               'Glitch / desenfoque entre tarjetas', 'Destello blanco en el corte', 'Empuje lento', 'Cambio de hoja de papel']
for i, m in enumerate(MOVIMIENTOS):
    PIEZAS.append(('Movimientos', m, i, None))
