# CUARENTA PLANOS MAS PARA EL ESTILO DETECTIVE (19-11-2026), sacados de los dos videos de referencia de John.
#
# John: «de estos videos debes sacar», «me hacen falta unos 40 mas, diferentes, para que se sienta variada».
# Los dos videos se miraron enteros (uno es un TABLERO DE CORCHO por el que viaja la camara; el otro, un EXPEDIENTE:
# laminas de colores sobre una mesa). De ahi salieron piezas (planos2.py) y REGLAS, no copias. Aqui cada plano dice
# que piezas lleva y donde van. Dos clases, y se dice cual es cual (docs/DETECTIVE-REGLAS-PLANOS.md):
#   VISTO   · la composicion esta tal cual en uno de los dos videos.
#   ARMADO  · no esta tal cual: se arma con las mismas piezas para un caso que los videos no tenian
#             (una escena sin foto, una con dos fotos...).
#
# De momento SOLO EN VERTICAL (1080x1920, centro 497, todo entre y 170 y 1500). En horizontal el director no los
# ofrece y Motion usa los 30 de antes.
#
# No importa director_auto (lo importa el): cada plano recibe un Contexto con lo que necesita.
import re
import iconos as IC

NL = chr(10)
RECETAS = {}
HOJAS = ('expediente', 'expediente-carton', 'expediente-azul', 'expediente-mostaza')


def plano(nombre, cod, fotos=(0, 0), clase='visto', pide=(), corta=False, grupo='corcho', catalogo=''):
    """fotos: (minimo, maximo) que usa · pide: lo que necesita ademas ('etiqueta', 'etiquetas2', 'cifra', 'anio',
    'dias', 'marcas', 'pregunta', 'cuenta', 'iconos2', 'nota') · corta: vale en escenas de menos de 1,3 s."""
    def deco(fn):
        RECETAS[nombre] = dict(cod=cod, fn=fn, fotos=fotos, clase=clase, pide=tuple(pide), corta=corta, grupo=grupo, catalogo=catalogo)
        return fn
    return deco


def partir(texto, ancho=14, tope=2):
    """Reparte un texto en lineas de unas `ancho` letras, sin cambiar palabras ni orden. Si no cabe en `tope`
    lineas, ensancha las lineas (la pieza ya encoge la letra para que quepa)."""
    ws = str(texto or '').split()
    if not ws:
        return ['']
    while True:
        out, actual = [], ''
        for w in ws:
            if actual and len(actual) + 1 + len(w) > ancho:
                out.append(actual)
                actual = w
            else:
                actual = (actual + ' ' + w).strip()
        if actual:
            out.append(actual)
        if len(out) <= tope or ancho > 80:
            return out[:tope]
        ancho += 2


def alto_banda(n, cuerpo):
    """Lo que mide de alto una banda de `n` lineas (para apilar varias sin que se pisen)."""
    return cuerpo * 1.14 * n + cuerpo * 0.16


def area_tablero(n, y_centro=None, y_arriba=None, y_tope=None):
    """El trozo de corcho que ocupa el tablero entero segun cuantas fotos lleva (con pocas, menos alto).
    `y_tope`: de ahi no pasa (las filas se aprietan), para no meterse debajo de lo que va despues."""
    filas = 1 if n <= 2 else 2 if n <= 6 else 3
    alto = filas * 340
    y0 = y_arriba if y_arriba is not None else (y_centro or 760) - alto / 2
    if y_tope is not None:
        alto = min(alto, y_tope - y0)
    return [90, int(y0), 905, int(y0 + alto)]


def dos_grupos(lineas):
    """Parte un rotulo en dos mitades (para ponerlas en dos bandas de distinto color)."""
    ws = ' '.join(lineas).split()
    if len(ws) < 2:
        return ' '.join(ws), ''
    largo = sum(len(w) for w in ws)
    acc, corte = 0, 1
    for i, w in enumerate(ws[:-1]):
        acc += len(w)
        corte = i + 1
        if acc >= largo / 2:
            break
    return ' '.join(ws[:corte]), ' '.join(ws[corte:])


class Contexto:
    """Lo que un plano necesita saber de su escena. Lo arma director_auto.expandir."""

    def __init__(self, **kw):
        self.__dict__.update(kw)
        self.t0, self.t1 = self.e['inicio'], self.e['fin']
        self.dur = max(0.3, self.t1 - self.t0)
        self.fotos = list(self.d.get('tarjetas') or [])
        self.n = len(self.fotos)
        self._mat = {}
        self.num = int(''.join(ch for ch in str(self.eid) if ch.isdigit()) or 0)

    def T(self, s):
        """El segundo `s` de la escena, sin pasar del 62 %: en una escena corta todo entra pronto."""
        return round(min(self.t0 + s, self.t0 + self.dur * 0.62), 2)

    def foto(self, i=0):
        if i >= self.n:
            return None
        if i not in self._mat:
            self._mat[i] = self.tarjeta_mat(i, self.fotos[i])
        return self._mat[i]

    def etiquetas(self):
        es = [str(x).strip().upper() for x in (self.d.get('etiquetas') or []) if str(x).strip()]
        if not es:      # las de las fotos (asi llegan en el Detective entero)
            es = [str(f.get('etiqueta') or '').strip().upper() for f in self.fotos if str(f.get('etiqueta') or '').strip()]
        return es

    def etq(self, i=0, defecto=''):
        es = self.etiquetas()
        return es[i] if i < len(es) else defecto

    def rotulo(self):
        """Una o dos palabras para una banda: la clave de la escena o, si no hay, la palabra mas larga."""
        if self.clave:
            return ' '.join(self.clave[:2]).upper()
        ws = sorted((w for l in self.lineas for w in l.split()), key=lambda w: -len(self.norm(w)))
        return (ws[0] if ws else '').upper()

    def lineas_en(self, ancho=22, tope=2):
        return partir(' '.join(self.lineas), ancho, tope)

    def icono(self, i=0):
        ics = [x for x in (self.d.get('iconos') or []) if IC.existe(x)]
        return ics[i] if i < len(ics) else None

    def nota(self, tope=110):
        """Una frase entera para las piezas que llevan texto corrido: el pie que escribio el director de CIPHER
        o, si no hay, lo que dice la voz."""
        n = str(self.d.get('nota') or '').strip() or self.dicho()
        if len(n) > tope:
            n = n[:tope].rsplit(' ', 1)[0] + '…'
        return n

    def cita(self):
        """REGLA (20-11-2026): LO QUE VA ENTRE COMILLAS O EN UNA TARJETA DE MENSAJE SON LAS PALABRAS QUE EL DIRECTOR
        MARCO COMO LA CITA (`lineas`: el codigo ya comprobo que estan en la voz), nunca la frase entera del narrador
        ni un pie redactado: eso pondria en boca de alguien lo que no dijo."""
        return ' '.join(self.frase_normal())

    def kicker(self):
        es = self.etiquetas()
        if es:
            return ' · '.join(es[:2])
        return ' '.join(self.nota().split()[:4])

    def cuando(self, txt, orden=0, base=0.3, paso=0.32):
        """El segundo en que entra una pieza: cuando la voz dice su palabra; si no la dice, por su orden."""
        voz = {}
        for w, t in self.e['palabras']:
            voz.setdefault(self.norm(w), t)
        for w in str(txt or '').split():
            n = self.norm(w)
            if len(n) > 2 and n in voz:
                return round(min(max(voz[n], self.t0 + 0.15), self.t1 - 0.45, self.t0 + self.dur * 0.75), 2)
        return round(min(self.t0 + base + paso * orden, self.t0 + self.dur * 0.62), 2)

    def frase_normal(self, lineas=None):
        """El rotulo en minusculas con su mayuscula inicial y las de los nombres propios (las que la voz lleva
        en mayuscula en medio de una frase)."""
        propios = set()
        ws = self.e.get('texto', '').split()
        for i, w in enumerate(ws):
            limpio = w.strip('.,;:«»"“”()¿?¡!')
            if limpio[:1].isupper() and i > 0 and not re.search(r'[.?!]$', ws[i - 1]):
                propios.add(self.norm(limpio))
        out = []
        for l in (lineas or self.lineas):
            out.append(' '.join(w if w.isupper() and len(w) <= 4 and self.norm(w) in propios else
                                (w.capitalize() if self.norm(w) in propios else w.lower()) for w in l.split()))
        if out and out[0]:
            m = re.search(r'[a-záéíóúüñ]', out[0])
            if m:
                out[0] = out[0][:m.start()] + out[0][m.start()].upper() + out[0][m.start() + 1:]
        return out

    def piezas_vecinas(self):
        mats = [] if self.d.get('sensible') else list(self.d.get('vecinos') or [])
        v = self.num % 3
        return [dict(lado='abajo', pos=(0.26, 0.72, 0.5)[v], ancho=330, asoma=120, material=mats[0] if mats else None, rot=(-4, 5, 3)[v]),
                dict(lado=('arriba', 'izq', 'arriba')[v], pos=(0.8, 0.6, 0.2)[v], ancho=300, asoma=(90, 60, 90)[v],
                     material=mats[1] if len(mats) > 1 else None, rot=(6, -5, -3)[v])]

    def tramos_hilos(self):
        W, H = self.W, self.H
        return [[((W * 0.56, -20), (W + 20, H * 0.15)), ((-20, H * 0.83), (W * 0.3, H + 20))],
                [((-20, H * 0.12), (W * 0.42, -20)), ((W * 0.62, H + 20), (W + 20, H * 0.8))],
                [((-20, H * 0.2), (W * 0.24, -20)), ((W * 0.7, H + 20), (W + 20, H * 0.88))]][self.num % 3]


# ------------------------------------------------------------------ lo comun de cada mundo
def corcho(k, foto=None, vecinos=True, hilos=True, oscuro=0.52):
    capas = [dict(tipo='fondo-piel', piel='corcho')]
    if foto:
        capas.append(dict(tipo='lugar', material=foto, oscuro=oscuro))
    if vecinos:
        capas.append(dict(tipo='vecinos', piezas=k.piezas_vecinas(), semilla=k.num))
    if hilos:
        capas.append(dict(tipo='hilos', tramos=k.tramos_hilos()))
    return capas


def clavada(k, i, x, y, ancho, alto, t, borde='blanca', rot=0, necesaria=False, **kw):
    return dict(tipo='tarjeta', material=k.foto(i), x=x, y=y, ancho=ancho, alto=alto, borde=borde, chincheta=True, rot=rot, t=t,
                necesaria=necesaria, **kw)


def tira(k, y, cuerpo=56, ancho=22, tope=2, x=None):
    """El rotulo de la escena en tira de papel, palabra a palabra con la voz."""
    return k.texto(k.lineas_en(ancho, tope), clave=k.clave, caja='blanca', cuerpo=cuerpo, x=k.CX if x is None else x, y=y)


def lamina(k, hoja=None, titulo=True, lineas=None, cuerpo=84):
    """Una lamina del expediente: la hoja, su cabecera y el titulo grande arriba a la izquierda.
    Devuelve (capas, hoja, clara, tinta, y donde acaba el titulo)."""
    h = hoja or (k.piel if str(k.piel).startswith('expediente') else HOJAS[k.num % len(HOJAS)])
    clara = h == 'expediente-azul'
    tinta = dict(color=[244, 242, 236], color_clave=[255, 214, 40]) if clara else dict(color=[30, 28, 30], color_clave=[190, 24, 30])
    capas = [dict(tipo='fondo-piel', piel=h), dict(tipo='cabecera', texto=k.kicker(), clara=clara, y=200, x0=95, x1=900)]
    y_fin = 300
    if titulo:
        ls = lineas or k.lineas_en(16, 3)
        n = len(ls)
        capas.append(k.texto(ls, clave=k.clave, fuente='bold', cuerpo=cuerpo, x=95, y=300 + n * cuerpo * 0.55, alinear='izq', interlinea=1.08,
                             max_ancho=790, sombra=False, t_palabras=[round(k.t0 + 0.04, 2)] * sum(len(l.split()) for l in ls), **tinta))
        y_fin = 300 + n * cuerpo * 1.1
    return capas, h, clara, tinta, y_fin


def signo_y_unidad(sufijo):
    """REGLA (19-11, revision con videos reales): EL «%» VA PEGADO A LA CIFRA («60 %»). Debajo, en la letra pequeña de
    la unidad, no se veia y la cifra se leia como otra cosa. Devuelve (lo que va pegado, la unidad de debajo)."""
    s = str(sufijo or '').strip()
    for signo in ('%', 'POR CIENTO', 'por ciento'):
        if s.startswith(signo):
            return ' %', s[len(signo):].strip()
    return '', s


def sello_en(k, texto, x, y, ancho, t, clara=False, rot=-6):
    return dict(tipo='sello', texto=NL.join(partir(texto, 14, 2)), x=x, y=y, ancho=ancho, rot=rot, t=t, papel=bool(clara))


# ================================================================== TABLERO DE CORCHO, CON FOTO
@plano('promesa', 'P16 título y foto', fotos=(1, 1), clase='visto',
       catalogo='abre un tema: el titulo en una tira grande de papel y debajo UNA foto enmarcada y clavada. Obligatorio "tarjetas" (1).')
def promesa(k):
    f = k.foto(0)
    ls = partir(' '.join(k.lineas), 13, 2)
    yf = 880 if len(ls) > 1 else 800
    capas = corcho(k, f)
    capas += [clavada(k, 0, k.CX, yf, 790, 590, k.T(0.18), rot=1.5, necesaria=True),
              dict(tipo='banda', texto=NL.join(ls), estilo='blanca', clave=k.clave, cuerpo=150, x=k.CX, y=350 + 45 * (len(ls) - 1), rot=-2,
                   t=k.T(0.04), max_ancho=830)]
    if k.etq(0):
        capas.append(dict(tipo='banda', texto=k.etq(0), estilo='roja', cuerpo=96, x=k.CX + 120, y=yf + 330, rot=-4,
                          t=k.cuando(k.etq(0), 1, 0.7), max_ancho=560))
    return capas, dict(piel='corcho', empuje=0.035)


@plano('hemeroteca', 'P17 año y foto', fotos=(1, 1), clase='visto', pide=('anio',),
       catalogo='algo que paso o se dijo en un AÑO concreto: el año en una banda roja sobre la foto enmarcada. Obligatorio "anio" y "tarjetas" (1).')
def hemeroteca(k):
    f = k.foto(0)
    capas = corcho(k, f)
    capas += [clavada(k, 0, k.CX, 840, 810, 640, k.T(0.12), rot=-1.5, necesaria=True),
              dict(tipo='banda', texto=str(k.d['anio']), estilo='roja', cuerpo=150, alinear='izq', x=85, y=470, rot=-4,
                   t=k.cuando(str(k.d['anio']), 0, 0.45)),
              tira(k, 1340, 60)]
    return capas, dict(piel='corcho', empuje=0.035)


@plano('prueba', 'P18 foto y carpeta', fotos=(1, 1), clase='visto',
       catalogo='una foto y debajo la carpeta del caso con el asunto rodeado en rojo. Obligatorio "tarjetas" (1) y "sello" (1 a 3 palabras de la voz: el asunto).')
def prueba(k):
    asunto = k.d.get('sello') or k.etq(0) or k.rotulo()
    st = NL.join(partir(asunto, 12, 2))
    capas = corcho(k, None)
    capas += [clavada(k, 0, k.CX + 10, 500, 760, 470, k.T(0.1), rot=-3, necesaria=True),
              dict(tipo='carpeta', x=k.CX + 40, y=1010, ancho=620, texto=st, cabecera='expediente', t=k.T(0.45)),
              dict(tipo='circulo', x=k.CX + 40, y=1010 + 620 * 0.06, ancho=620 * 0.92, alto=620 * 0.46,
                   t=round(min(k.cuando(asunto, 1, 0.95) + 0.15, k.t1 - 0.35), 2)),
              tira(k, 1400, 54)]
    return capas, dict(piel='corcho', empuje=0.03)


@plano('senalado', 'P19 foto y banda negra', fotos=(1, 1), clase='visto', pide=('etiqueta',),
       catalogo='alguien o algo que queda señalado (investigado, sancionado, cerrado): su foto y una banda NEGRA que cae encima con la palabra. Obligatorio "tarjetas" (1) y "etiquetas" (la primera es la palabra de la banda).')
def senalado(k):
    f = k.foto(0)
    capas = corcho(k, f)
    capas.append(clavada(k, 0, k.CX + 30, 720, 640, 660, k.T(0.1), borde='polaroid', rot=3, necesaria=True))
    if k.etq(1):
        capas.append(dict(tipo='placa', texto=k.etq(1), x=k.CX - 40, y=340, rot=-2, t=k.T(0.3), max_ancho=560))
    capas += [dict(tipo='banda', texto=k.etq(0) or k.rotulo(), estilo='negra', cuerpo=150, x=k.CX - 20, y=1120, rot=-5,
                   t=k.cuando(k.etq(0), 1, 0.75), max_ancho=780),
              tira(k, 1390, 54)]
    return capas, dict(piel='corcho', empuje=0.035)


@plano('cargo', 'P20 ficha con icono', fotos=(1, 1), clase='visto', pide=('etiqueta',),
       catalogo='presentar a alguien o algo con su foto, una placa de maquina arriba, una tarjeta con icono en la esquina y su nombre en banda roja. Obligatorio "tarjetas" (1) y "etiquetas" (la primera es el nombre).')
def cargo(k):
    f = k.foto(0)
    px, py, pw, ph = k.CX - 30, 700, 600, 680
    capas = corcho(k, f)
    capas.append(clavada(k, 0, px, py, pw, ph, k.T(0.1), rot=-1.5, necesaria=True))
    resto = ' · '.join(x for x in (k.etq(1), k.etq(2)) if x)
    if resto:
        capas.append(dict(tipo='placa', texto=resto, x=px - 30, y=py - ph / 2 - 20, rot=-2, t=k.T(0.3), max_ancho=560))
    if k.icono(0):
        capas.append(dict(tipo='icono-tarjeta', icono=k.icono(0), x=px + pw / 2 - 10, y=py - ph / 2 + 80, lado=180, rot=6, t=k.T(0.45)))
    capas += [dict(tipo='banda', texto=k.etq(0) or k.rotulo(), estilo='roja', cuerpo=140, x=px - 10, y=py + ph / 2 - 10, rot=-3,
                   t=k.cuando(k.etq(0), 1, 0.6), max_ancho=720),
              tira(k, 1330, 56)]
    return capas, dict(piel='corcho', empuje=0.035)


@plano('firmante', 'P21 documento y firmante', fotos=(1, 1), clase='visto',
       catalogo='un contrato o papel oficial con la foto pequeña de quien lo firmo en la esquina. Obligatorio "tarjetas" (1) y "sello" (1 a 3 palabras de la voz: el nombre del papel).')
def firmante(k):
    f = k.foto(0)
    titulo = k.d.get('sello') or k.etq(0) or k.rotulo()
    capas = corcho(k, f)
    capas += [dict(tipo='pila-docs', n=1, x=k.CX - 50, y=690, ancho=640, alto=740, titulo=titulo, sub=k.etq(1), icono=k.icono(0), rot=-2, t=k.T(0.1)),
              clavada(k, 0, k.CX + 230, 1010, 310, 310, k.cuando(k.etq(1), 1, 0.55), borde='polaroid', rot=5, necesaria=True),
              tira(k, 1345, 54, x=k.CX - 110)]
    return capas, dict(piel='corcho', empuje=0.035)


@plano('vinculo', 'P22 dos fotos unidas', fotos=(2, 2), clase='visto',
       catalogo='la relacion entre DOS personas o cosas: una foto con su nombre en banda roja y otra con su placa, unidas por un hilo. Obligatorio "tarjetas" (2, cada una con "etiqueta").')
def vinculo(k):
    A, B = (345, 560, 540, 430), (675, 985, 440, 400)
    tb = k.cuando(k.etq(1), 1, 0.6)
    capas = corcho(k, k.foto(0))
    capas += [clavada(k, 0, A[0], A[1], A[2], A[3], k.T(0.1), rot=-3, necesaria=True),
              dict(tipo='hilo', de=(A[0], A[1] - A[3] / 2), a=(B[0], B[1] - (B[3] + 84) / 2 + 14), t=round(tb - 0.15, 2), dura=0.35),
              clavada(k, 1, B[0], B[1], B[2], B[3], tb, borde='polaroid', rot=4, necesaria=True),
              dict(tipo='banda', texto=k.etq(0) or k.rotulo(), estilo='roja', cuerpo=104, x=300, y=A[1] + A[3] / 2 + 20, rot=-3,
                   t=k.cuando(k.etq(0), 0, 0.45), max_ancho=520)]
    if k.etq(1):
        capas.append(dict(tipo='placa', texto=k.etq(1), x=B[0], y=B[1] - (B[3] + 84) / 2 - 16, rot=3, t=round(tb + 0.2, 2), max_ancho=440))
    capas.append(tira(k, 1345, 56))
    return capas, dict(piel='corcho', empuje=0.035)


@plano('firma', 'P23 dos partes y su papel', fotos=(2, 2), clase='visto',
       catalogo='un acuerdo entre DOS partes: la foto de cada una y, entre las dos, el papel que firmaron. Obligatorio "tarjetas" (2, cada una con "etiqueta") y "sello" (1 a 3 palabras de la voz: el papel).')
def firma(k):
    tb = k.cuando(k.etq(1), 2, 0.75)
    titulo = k.d.get('sello') or k.etq(2) or k.rotulo()
    capas = corcho(k, k.foto(0), oscuro=0.6)
    capas.append(clavada(k, 0, 300, 505, 420, 420, k.T(0.1), borde='polaroid', rot=-4, necesaria=True))
    if k.etq(0):
        capas.append(dict(tipo='placa', texto=k.etq(0), x=300, y=262, rot=-3, t=k.T(0.3), max_ancho=420))
    capas += [dict(tipo='hilo', de=(300, 505 - 240), a=(650, 800 - 260), t=k.T(0.3), dura=0.3),
              dict(tipo='pila-docs', n=1, x=650, y=800, ancho=450, alto=540, titulo=titulo, icono=k.icono(0), rot=3, t=k.T(0.38)),
              dict(tipo='hilo', de=(650, 800 - 260), a=(330, 1100 - 205), t=round(tb - 0.15, 2), dura=0.3),
              clavada(k, 1, 330, 1100, 400, 350, tb, borde='polaroid', rot=3, necesaria=True)]
    if k.etq(1):
        capas.append(dict(tipo='placa', texto=k.etq(1), x=330, y=1100 - 217 - 18, rot=2, t=round(tb + 0.2, 2), max_ancho=420))
    capas.append(tira(k, 1400, 52, 20, 2, x=k.CX + 150))
    return capas, dict(piel='corcho', empuje=0.03)


@plano('vecinas', 'P24 de una ficha a la otra', fotos=(2, 2), clase='visto',
       catalogo='DOS personas que van una detras de otra (hermanos, socios, dos cargos): la ficha de la primera y, cuando la voz nombra a la segunda, la camara se desliza a la ficha de al lado. Obligatorio "tarjetas" (2, cada una con "etiqueta"). Solo en escenas de mas de 2,4 segundos.')
def vecinas(k):
    dx = 800                               # lo que separa una ficha de la otra: la segunda asoma por la derecha
    tp = round(min(max(k.cuando(k.etq(1), 1, k.dur * 0.5), k.t0 + 0.9), k.t1 - 0.9), 2)
    dentro = []
    for i in (0, 1):
        x = k.CX - 20 + dx * i
        ti = k.T(0.1) if i == 0 else round(k.t0 + 0.05, 2)
        dentro.append(dict(tipo='tarjeta', material=k.foto(i), x=x, y=700, ancho=600, alto=680, borde='blanca', chincheta=True, rot=(-2, 2)[i], t=ti,
                           necesaria=True))
        if k.etq(i):
            dentro.append(dict(tipo='banda', texto=k.etq(i), estilo='roja', cuerpo=140, x=x - 10, y=1035, rot=(-3, 2)[i],
                               t=round((k.T(0.5) if i == 0 else tp + 0.3), 2), max_ancho=700, semilla=i))
        ic = k.icono(i)
        if ic:
            dentro.append(dict(tipo='icono-tarjeta', icono=ic, x=x + 290, y=440, lado=180, rot=(6, -5)[i], t=round((k.T(0.4) if i == 0 else k.t0 + 0.05), 2)))
    dentro.append(dict(tipo='hilo', de=(k.CX - 20, 700 - 345), a=(k.CX - 20 + dx, 700 - 345), t=round(k.t0 + 0.05, 2), dura=0.3, caida=70))
    capas = [dict(tipo='fondo-piel', piel='corcho'),
             dict(tipo='paneo', dx=dx, t=tp, dura=0.34, material=k.foto(0), capas=dentro),
             tira(k, 1335, 58)]
    return capas, dict(piel='corcho', empuje=0.03)


@plano('recuento', 'P25 recuento', fotos=(2, 3), clase='visto',
       catalogo='contar personas o cosas (dos, tres): un circulo rojo con el numero y debajo sus fotos en fila, cada una con su nombre. Obligatorio "tarjetas" (2 o 3, cada una con "etiqueta").')
def recuento(k):
    n = min(3, k.n)
    xs, an = {2: ((310, 684), 320), 3: ((215, 497, 779), 250)}[n]
    al = int(an * 1.18)
    capas = corcho(k, None)
    capas.append(dict(tipo='insignia', texto=str(n), x=k.CX, y=430, radio=150, t=k.T(0.05)))
    for i in range(n):
        ti = k.cuando(k.etq(i), i, 0.3, 0.25)
        rot = (-3, 2, -2)[i]
        capas.append(clavada(k, i, xs[i], 870, an, al, ti, rot=rot, necesaria=i < 2))
        if k.etq(i):
            capas.append(dict(tipo='banda', texto=k.etq(i), estilo='roja', cuerpo=64, x=xs[i], y=870 + al / 2 + 12, rot=rot,
                              t=round(ti + 0.15, 2), max_ancho=an + 30, semilla=i))
    capas.append(tira(k, 1320, 56))
    return capas, dict(piel='corcho', empuje=0.03)


@plano('papeles', 'P26 papeles contados', fotos=(0, 1), clase='visto', pide=('cuenta',),
       catalogo='VARIOS papeles iguales (2 contratos, 3 denuncias, 4 leyes): una banda roja con el numero y la palabra, y los papeles apilados. Obligatorio "cuenta": {"n": numero de 2 a 9, "que": la palabra de la voz en plural}.')
def papeles(k):
    c = k.d['cuenta']
    f = k.foto(0)
    que = str(c.get('que') or '').upper()
    capas = corcho(k, f)
    capas += [dict(tipo='pila-docs', n=min(int(c['n']), 4), x=k.CX - 40, y=840, ancho=600, alto=660, titulo=que.rstrip('S') or que, sub=k.etq(0),
                   icono=k.icono(0), t=k.T(0.25)),
              dict(tipo='banda', texto=f"{int(c['n'])} {que}", estilo='roja', cuerpo=150, x=k.CX, y=385, rot=-2, t=k.T(0.05), max_ancho=840)]
    if f:
        capas.append(clavada(k, 0, k.CX + 225, 1090, 320, 320, k.T(0.7), borde='polaroid', rot=5))
    capas.append(tira(k, 1395, 54, x=k.CX - (120 if f else 0)))
    return capas, dict(piel='corcho', empuje=0.03)


@plano('plazo', 'P27 plazo', fotos=(0, 1), clase='visto', pide=('dias',),
       catalogo='pasan unos DIAS entre dos hechos (de 2 a 15): una tira de calendario con los dias que se tachan y una banda roja con la cuenta. Obligatorio "cifra" con "valor" = numero de dias.')
def plazo(k):
    c = k.d['cifra']
    n = int(float(c['valor']))
    f = k.foto(0)
    cy = 930 if f else 700
    t0 = k.T(0.3)
    t1 = round(max(t0 + 0.5, min(k.t1 - 0.7, t0 + 1.5)), 2)
    capas = corcho(k, f)
    if f:
        capas.append(clavada(k, 0, k.CX, 500, 720, 440, k.T(0.1), rot=-2))
    capas += [dict(tipo='calendario-tira', x=k.CX, y=cy, ancho=min(880, 105 * (n + 1)), n=n, d0=int(k.d.get('dia0') or 1),
                   cabecera=str(k.d.get('mes') or ''), t0=t0, t1=t1, rot=-1),
              dict(tipo='banda', texto=f"{n} {(c.get('sufijo') or 'DÍAS').strip()}", estilo='roja', cuerpo=150, alinear='izq', x=85, y=cy + 215, rot=-2,
                   t=round(min(t1 + 0.05, k.t1 - 0.4), 2)),
              tira(k, cy + 430 if f else 1250, 54)]
    return capas, dict(piel='corcho', empuje=0.03)


@plano('ascenso', 'P28 ascenso', fotos=(0, 1), clase='visto', pide=('marcas',),
       catalogo='alguien SUBE de un cargo a otro de golpe: una escalera, su cara en un circulo que salta del primer peldaño al ultimo, y las dos bandas. Obligatorio "marcas" (2 textos cortos de la voz: de donde sale y adonde llega).')
def ascenso(k):
    m0, m1 = k.d['marcas'][:2]
    f = k.foto(0)
    ts = round(min(max(k.cuando(m1, 1, 1.0), k.t0 + 0.8), max(k.t0 + 0.5, k.t1 - 0.9)), 2)
    capas = corcho(k, f, oscuro=0.62)
    capas += [dict(tipo='ascenso', x0=150, y0=1180, ancho=700, alto=520, n=5, t0=k.T(0.15), t_salto=ts, material=f, icono=k.icono(0)),
              dict(tipo='banda', texto=m0, estilo='roja', cuerpo=92, alinear='izq', x=90, y=590, rot=-4, t=k.T(0.3), max_ancho=520),
              dict(tipo='banda', texto=m1, estilo='verde', cuerpo=92, alinear='der', x=905, y=420, rot=2, t=round(ts + 0.45, 2), max_ancho=560),
              tira(k, 1345, 56)]
    return capas, dict(piel='corcho', empuje=0.03)


@plano('cero', 'P29 número sobre el tablero', fotos=(3, 9), clase='visto', pide=('cifra',),
       catalogo='una cuenta pequeña que lo resume todo (ninguno, uno, tres): el tablero entero con las fotos del video y el NUMERO gigante encima. Obligatorio "cifra" con "valor" de 0 a 99.')
def cero(k):
    c = k.d['cifra']
    mats = [k.foto(i) for i in range(min(k.n, 9))]
    txt = str(int(float(c['valor'])))
    capas = [dict(tipo='fondo-piel', piel='corcho'), dict(tipo='hilos', tramos=k.tramos_hilos()),
             dict(tipo='collage', materiales=mats, area=area_tablero(len(mats), 760), t0=k.T(0.05), t1=round(k.T(0.05) + min(1.0, k.dur * 0.4), 2), pregunta=False),
             dict(tipo='numero-gigante', texto=txt, cuerpo=640 if len(txt) < 2 else 440, x=k.CX, y=760, t=k.cuando(c.get('palabra'), 0, 0.6)),
             tira(k, 1375, 60)]
    return capas, dict(piel='corcho')


@plano('incognita', 'P30 incógnita', fotos=(0, 1), clase='visto', pide=('pregunta',), corta=True,
       catalogo='una PREGUNTA sin respuesta (¿quien?, ¿cuanto?, ¿por que?): una tarjeta con un signo de interrogacion colgada de un hilo y la pregunta en dos bandas.')
def incognita(k):
    g1, g2 = dos_grupos(k.lineas)
    capas = corcho(k, k.foto(0), oscuro=0.62)
    capas += [dict(tipo='incognita', x=k.CX, y=610, ancho=440, t=k.T(0.04)),
              dict(tipo='banda', texto=g1, estilo='blanca', cuerpo=120, x=k.CX - 20, y=1020, rot=-2, t=k.cuando(g1, 0, 0.3), max_ancho=830)]
    if g2:
        capas.append(dict(tipo='banda', texto=g2, estilo='roja', cuerpo=120, x=k.CX + 30, y=1175, rot=1.5, t=k.cuando(g2, 1, 0.6), max_ancho=830))
    return capas, dict(piel='corcho', empuje=0.035)


@plano('remate', 'P31 remate', fotos=(3, 9), clase='visto',
       catalogo='SOLO en la ultima escena: el tablero entero con las fotos del video y la frase final en dos bandas grandes.')
def remate(k):
    g1, g2 = dos_grupos(k.lineas)
    mats = [k.foto(i) for i in range(min(k.n, 9))]
    # REGLA (19-11, revision con videos reales): LAS BANDAS NO TAPAN LAS FOTOS. Con siete fotos o mas el tablero
    # lleva tres filas y la tercera quedaba debajo de las bandas del titulo: el tablero acaba donde empiezan.
    area = area_tablero(len(mats), y_arriba=250, y_tope=1040)
    yb = min(area[3] + 85, 1160)
    capas = [dict(tipo='fondo-piel', piel='corcho'), dict(tipo='hilos', tramos=k.tramos_hilos()),
             dict(tipo='collage', materiales=mats, area=area, t0=k.T(0.05), t1=round(k.T(0.05) + min(1.0, k.dur * 0.4), 2), pregunta=False),
             dict(tipo='banda', texto=g1, estilo='roja', cuerpo=150, x=k.CX, y=yb, rot=-3, t=k.cuando(g1, 0, 0.6), max_ancho=840)]
    if g2:
        capas.append(dict(tipo='banda', texto=g2, estilo='blanca', cuerpo=120, x=k.CX + 20, y=yb + 165, rot=2, t=k.cuando(g2, 1, 0.9), max_ancho=820))
    return capas, dict(piel='corcho')


@plano('careo', 'P32 dos fotos enmarcadas', fotos=(2, 2), clase='armado',
       catalogo='DOS fotos del mismo asunto, una junto a otra, bajo el titulo en tira grande. Obligatorio "tarjetas" (2).')
def careo(k):
    ls = partir(' '.join(k.lineas), 13, 2)
    tb = k.cuando(k.etq(1), 1, 0.55)
    capas = corcho(k, k.foto(0))
    capas += [clavada(k, 0, 345, 770, 520, 420, k.T(0.18), rot=-4, necesaria=True),
              clavada(k, 1, 650, 1075, 520, 420, tb, rot=3, necesaria=True),
              dict(tipo='banda', texto=NL.join(ls), estilo='blanca', clave=k.clave, cuerpo=130, x=k.CX, y=340 + 40 * (len(ls) - 1), rot=-2,
                   t=k.T(0.04), max_ancho=830)]
    if k.etq(0):
        capas.append(dict(tipo='placa', texto=k.etq(0), x=300, y=770 - 232, rot=-3, t=k.T(0.4), max_ancho=440))
    if k.etq(1):
        capas.append(dict(tipo='banda', texto=k.etq(1), estilo='roja', cuerpo=84, x=650, y=1075 + 225, rot=3, t=round(tb + 0.2, 2), max_ancho=520))
    return capas, dict(piel='corcho', empuje=0.035)


@plano('sede', 'P33 lugar y papel', fotos=(1, 1), clase='visto',
       catalogo='un LUGAR, un edificio o una institucion: su foto grande, un papel clavado encima y su nombre en banda roja. Obligatorio "tarjetas" (1) y "etiquetas" (la primera es el nombre).')
def sede(k):
    capas = corcho(k, None)
    capas += [clavada(k, 0, k.CX, 890, 820, 620, k.T(0.1), rot=1.5, necesaria=True),
              dict(tipo='pila-docs', n=1, x=k.CX + 200, y=480, ancho=370, alto=420, titulo=k.etq(1) or k.rotulo(), icono=k.icono(0), rot=5, t=k.T(0.4)),
              dict(tipo='banda', texto=k.etq(0) or k.rotulo(), estilo='roja', cuerpo=120, alinear='izq', x=75, y=500, rot=-4,
                   t=k.cuando(k.etq(0), 0, 0.55), max_ancho=480),
              tira(k, 1320, 56)]
    return capas, dict(piel='corcho', empuje=0.035)


@plano('pista', 'P34 foto con notas', fotos=(1, 1), clase='armado', pide=('etiquetas2',),
       catalogo='una foto y DOS datos sobre ella apuntados a mano en notas, unidas por hilo. Obligatorio "tarjetas" (1) y "etiquetas" (2 textos cortos).')
def pista(k):
    e0, e1 = k.etq(0), k.etq(1)
    t1, t2 = k.cuando(e0, 0, 0.5), k.cuando(e1, 1, 0.85)
    if t2 <= t1:
        t2 = round(min(t1 + 0.3, k.t1 - 0.4), 2)
    capas = corcho(k, k.foto(0), oscuro=0.62)
    capas += [clavada(k, 0, k.CX - 50, 640, 620, 520, k.T(0.1), borde='polaroid', rot=-3, necesaria=True),
              dict(tipo='hilo', de=(k.CX - 50, 640 - 288), a=(715, 1010 - 60), t=round(t1 - 0.12, 2), dura=0.3),
              dict(tipo='nota', texto=NL.join(partir(e0, 13, 2)), x=715, y=1010, ancho=340, alto=160, cuerpo=50, t=t1, rot=4),
              dict(tipo='hilo', de=(715, 1010 - 60), a=(255, 1100 - 60), t=round(t2 - 0.12, 2), dura=0.3),
              dict(tipo='nota', texto=NL.join(partir(e1, 13, 2)), x=255, y=1100, ancho=330, alto=160, cuerpo=50, t=t2, rot=-4, color=(238, 204, 196)),
              tira(k, 1345, 56)]
    return capas, dict(piel='corcho', empuje=0.035)


@plano('publicado', 'P35 mensaje y foto', fotos=(1, 1), clase='visto',
       catalogo='lo que alguien publico y la foto que lo acompaña: la tarjeta oscura del mensaje arriba y la foto enmarcada debajo. Obligatorio "tarjetas" (1). "lineas" es lo que escribio.')
def publicado(k):
    capas = corcho(k, k.foto(0), oscuro=0.62)
    capas += [clavada(k, 0, k.CX + 10, 1030, 720, 470, k.T(0.45), rot=2, necesaria=True),
              dict(tipo='mensaje', lineas=[k.cita()], clave=k.clave, autor=str(k.d.get('autor') or ''), x=k.CX, y=520, ancho=840, cuerpo=46, t=k.T(0.1))]
    if k.etq(0):
        capas.append(dict(tipo='banda', texto=k.etq(0), estilo='roja', cuerpo=96, alinear='izq', x=80, y=1300, rot=-3,
                          t=k.cuando(k.etq(0), 1, 0.8), max_ancho=560))
    return capas, dict(piel='corcho', empuje=0.03)


# ================================================================== TABLERO DE CORCHO, SIN FOTO
@plano('bandas', 'P36 tres bandas', clase='armado', corta=True,
       catalogo='una frase fuerte sin imagen: la frase en bandas grandes de papel (blanca, roja y negra) que caen una tras otra sobre el corcho.')
def bandas(k):
    g1, g2 = dos_grupos(k.lineas)
    l1, l2 = partir(g1, 13, 2), (partir(g2, 13, 2) if g2 else [])
    h1, h2, he = alto_banda(len(l1), 150), (alto_banda(len(l2), 150) if g2 else 0), (alto_banda(1, 92) if k.etq(0) else 0)
    y1 = 780 - (h1 + max(0, h2 - 26) + max(0, he - 14)) / 2 + h1 / 2       # el conjunto, centrado
    y2 = y1 + h1 / 2 + h2 / 2 - 26
    capas = corcho(k, None)
    capas.append(dict(tipo='banda', texto=NL.join(l1), estilo='blanca', clave=k.clave, cuerpo=150, x=k.CX - 20, y=y1, rot=-3, t=k.T(0.04), max_ancho=840))
    if g2:
        capas.append(dict(tipo='banda', texto=NL.join(l2), estilo='roja', cuerpo=150, x=k.CX + 25, y=y2, rot=2,
                          t=k.cuando(g2, 1, 0.35), max_ancho=840))
    if k.etq(0):
        capas.append(dict(tipo='banda', texto=k.etq(0), estilo='negra', cuerpo=92, x=k.CX - 70, y=(y2 + h2 / 2 if g2 else y1 + h1 / 2) + he / 2 - 14, rot=-4,
                          t=k.cuando(k.etq(0), 2, 0.65), max_ancho=600))
    if k.icono(0):
        capas.append(dict(tipo='icono-tarjeta', icono=k.icono(0), x=770, y=max(300, y1 - h1 / 2 - 60), lado=190, rot=7, t=k.T(0.3)))
    return capas, dict(piel='corcho', empuje=0.035)


@plano('nudo', 'P37 nudo de palabras', clase='armado', pide=('etiquetas2',),
       catalogo='una idea y lo que la rodea: la palabra central en banda roja y de dos a cuatro placas alrededor, unidas a ella por hilos. Obligatorio "etiquetas" (2 a 4 textos cortos de la voz).')
def nudo(k):
    es = k.etiquetas()[:4]
    centro = (k.CX, 780)
    sitios = [(280, 440, -5), (720, 520, 4), (285, 1150, 4), (715, 1080, -4)]
    colores = [(244, 226, 150), (238, 204, 196), (206, 226, 238), (214, 236, 200)]
    capas = corcho(k, None)
    for i, e in enumerate(es):
        x, y, rot = sitios[i]
        ti = k.cuando(e, i, 0.35, 0.3)
        capas += [dict(tipo='hilo', de=(x, y - 70), a=centro, t=round(ti - 0.1, 2), dura=0.3, caida=20),
                  dict(tipo='nota', texto=NL.join(partir(e, 11, 2)), x=x, y=y, ancho=350, alto=180, cuerpo=58, rot=rot, t=ti, color=colores[i])]
    capas.append(dict(tipo='banda', texto=NL.join(partir(' '.join(k.lineas), 12, 2)), estilo='roja', clave=k.clave, cuerpo=150, x=centro[0], y=centro[1],
                      rot=-2, t=k.T(0.05), max_ancho=800))
    if k.icono(0):
        capas.append(dict(tipo='icono-tarjeta', icono=k.icono(0), x=k.CX, y=1330, lado=180, rot=-5, t=k.T(0.5)))
    return capas, dict(piel='corcho', empuje=0.035)


@plano('enlace', 'P38 dos tarjetas unidas', clase='armado', pide=('iconos2', 'etiquetas2'),
       catalogo='DOS instituciones, empresas o ideas que se tocan: una tarjeta con icono para cada una, su placa, y un hilo de una a otra bajo el titulo. Obligatorio "etiquetas" (2) e "iconos" (2).')
def enlace(k):
    ls = partir(' '.join(k.lineas), 13, 2)
    t2 = k.cuando(k.etq(1), 1, 0.7)
    capas = corcho(k, None)
    capas += [dict(tipo='banda', texto=NL.join(ls), estilo='blanca', clave=k.clave, cuerpo=130, x=k.CX, y=380 + 40 * (len(ls) - 1), rot=-2, t=k.T(0.04), max_ancho=830),
              dict(tipo='icono-tarjeta', icono=k.icono(0), x=300, y=820, lado=270, rot=-5, t=k.T(0.3)),
              dict(tipo='placa', texto=k.etq(0), x=300, y=990, cuerpo=40, rot=-3, t=k.T(0.45), max_ancho=420),
              dict(tipo='hilo', de=(300, 820 - 130), a=(700, 1010 - 130), t=round(t2 - 0.15, 2), dura=0.35),
              dict(tipo='icono-tarjeta', icono=k.icono(1), x=700, y=1010, lado=270, rot=4, t=t2),
              dict(tipo='placa', texto=k.etq(1), x=700, y=1180, cuerpo=40, rot=3, t=round(t2 + 0.15, 2), max_ancho=420)]
    if k.etq(2):
        capas.append(dict(tipo='banda', texto=k.etq(2), estilo='roja', cuerpo=92, x=k.CX - 60, y=1340, rot=-3, t=k.cuando(k.etq(2), 2, 1.0), max_ancho=600))
    return capas, dict(piel='corcho', empuje=0.035)


@plano('golpe', 'P39 golpe', clase='armado', corta=True,
       catalogo='una frase MUY corta y seca (no es asi, puede ser, sin el): una sola banda negra enorme que cae de golpe.')
def golpe(k):
    ls = partir(' '.join(k.lineas), 10, 3)
    capas = corcho(k, None)
    capas.append(dict(tipo='banda', texto=NL.join(ls), estilo='negra', clave=k.clave, cuerpo=200, x=k.CX, y=740, rot=-3, t=k.T(0.03), max_ancho=850))
    if k.icono(0):
        capas.append(dict(tipo='icono-tarjeta', icono=k.icono(0), x=760, y=740 - 130 * len(ls) - 110, lado=190, rot=7, t=k.T(0.2)))
    return capas, dict(piel='corcho', empuje=0.04)


@plano('pasos', 'P40 pasos en el hilo', clase='armado', pide=('etiquetas2',),
       catalogo='dos o tres pasos seguidos: un hilo que baja con un numero en cada chincheta y una banda con cada paso. Obligatorio "etiquetas" (2 o 3 textos cortos de la voz, en orden).')
def pasos(k):
    es = k.etiquetas()[:3]
    ls = partir(' '.join(k.lineas), 16, 2)
    ys = {2: (700, 1000), 3: (620, 870, 1120)}[len(es)]
    capas = corcho(k, None)
    capas += [dict(tipo='banda', texto=NL.join(ls), estilo='blanca', clave=k.clave, cuerpo=104, x=k.CX, y=340 + 30 * (len(ls) - 1), rot=-2, t=k.T(0.04), max_ancho=830),
              dict(tipo='hilo', de=(k.CX, ys[0] - 130), a=(k.CX, ys[-1] + 110), t=k.T(0.2), dura=0.5, caida=0)]
    for i, e in enumerate(es):
        ti = k.cuando(e, i, 0.4, 0.32)
        izq = i % 2 == 0
        capas += [dict(tipo='insignia', texto=str(i + 1), x=k.CX, y=ys[i], radio=46, t=ti),
                  dict(tipo='banda', texto=e, estilo=('roja', 'blanca', 'negra')[i], cuerpo=84, alinear='izq' if izq else 'der',
                       x=k.CX + 75 if izq else k.CX - 75, y=ys[i], rot=(-2, 2, -1)[i], t=round(ti + 0.1, 2), max_ancho=350, semilla=i)]
    return capas, dict(piel='corcho', empuje=0.035)


# ================================================================== EXPEDIENTE
@plano('lamina', 'P41 lámina con sus piezas', fotos=(2, 3), clase='visto', grupo='expediente',
       catalogo='abre un bloque y enseña de que se habla: el titulo grande, una o dos pildoras con el dato y DOS o TRES fotos pequeñas con su nombre debajo. Obligatorio "tarjetas" (2 o 3, cada una con "etiqueta").')
def lamina_tres(k):
    capas, h, clara, tinta, yb = lamina(k, lineas=k.lineas_en(16, 2))
    y0 = yb + 55
    if len(k.etiquetas()) > min(3, k.n):       # la etiqueta que sobra (no es de ninguna foto) va de pildora
        capas.append(dict(tipo='pildora', texto=k.etiquetas()[min(3, k.n)], x=95, y=y0, estilo='negra', t=k.T(0.3)))
    n = min(3, k.n)
    sitios = {2: [(310, y0 + 290, 420, 330), (680, y0 + 640, 420, 330)],
              3: [(290, y0 + 250, 380, 290), (700, y0 + 340, 360, 280), (470, y0 + 700, 400, 300)]}[n]
    gris = [200, 204, 216] if clara else [86, 82, 80]
    nombres = []
    for i in range(n):
        x, y, an, al = sitios[i]
        ti = k.cuando(k.etq(i), i, 0.25, 0.3)
        capas.append(dict(tipo='tarjeta', material=k.foto(i), x=x, y=y, ancho=an, alto=al, borde='blanca', rot=(-2, 3, -1)[i], t=ti, necesaria=i < 2))
        if k.etq(i):
            nombres.append(dict(tipo='pildora', texto=k.etq(i), x=x, y=y + al / 2 + 26, alinear='centro', estilo='blanca' if clara else 'negra',
                                cuerpo=28, t=round(ti + 0.15, 2), max_ancho=an))
    capas += nombres
    return capas, dict(piel=h, empuje=0.025)


@plano('declaracion', 'P42 pantalla con pie y sello', fotos=(1, 1), clase='visto', grupo='expediente', pide=('etiqueta',),
       catalogo='lo que alguien dijo en television o en una entrevista, y el veredicto: el titulo, la pantalla, debajo quien habla y un sello de tinta. Obligatorio "tarjetas" (1), "etiquetas" (quien habla) y "sello" (1 a 3 palabras de la voz).')
def declaracion(k):
    capas, h, clara, tinta, yb = lamina(k, lineas=k.lineas_en(16, 2))
    ty = max(yb + 310, 790)
    quien = ' · '.join(x for x in (k.etq(0), k.etq(1)) if x)
    veredicto = k.d.get('sello') or k.etq(2) or k.rotulo()
    capas += [dict(tipo='tele', material=k.foto(0), necesaria=True, x=k.CX, y=ty, ancho=860, alto=520, rotulo='', t=k.T(0.12)),
              dict(tipo='pie', x=95, y=ty + 285, ancho=780, titulo=quien or k.rotulo(), nota=k.nota(80), clara=clara, t=k.T(0.4)),
              sello_en(k, veredicto, k.CX - 110, ty + 285 + 185, 540, k.cuando(veredicto, 1, 1.0), clara)]
    return capas, dict(piel=h, empuje=0.025)


@plano('norma', 'P43 lo que se exige', clase='visto', grupo='expediente', pide=('etiquetas2',),
       catalogo='una obligacion con sus puntos: el titulo, una tarjeta con casillas que se marcan una a una y un sello debajo. Obligatorio "etiquetas" (2 a 4 textos cortos de la voz).')
def norma(k):
    capas, h, clara, tinta, yb = lamina(k, hoja=k.piel if str(k.piel).startswith('expediente') else 'expediente-carton', lineas=k.lineas_en(16, 2))
    es = k.etiquetas()[:4]
    cy = yb + 60 + (75 + 50 * len(es))
    tc = sorted(k.cuando(e, i, 0.45, 0.3) for i, e in enumerate(es))
    capas += [dict(tipo='casillas', x=k.CX, y=cy, ancho=800, items=es, t_items=tc, t=k.T(0.12)),
              sello_en(k, k.rotulo(), k.CX - 130, cy + 130 + 50 * len(es), 520, round(min(tc[-1] + 0.3, k.t1 - 0.35), 2), clara, -5)]
    return capas, dict(piel=h, empuje=0.025)


@plano('cuenta', 'P44 cifra roja', clase='visto', grupo='expediente', pide=('cifra',),
       catalogo='una CANTIDAD que es el dato de la escena: el titulo, la cifra enorme en rojo con su unidad debajo y una o dos pildoras con el contexto. Obligatorio "cifra".')
def cuenta(k):
    capas, h, clara, tinta, yb = lamina(k, lineas=k.lineas_en(16, 2))
    c = k.d['cifra']
    y = yb + 110
    tn = k.cuando(c.get('palabra'), 0, 0.45)
    if k.etq(0):
        capas.append(dict(tipo='entidad', nombre=k.etq(0).title() if len(k.etq(0)) > 4 else k.etq(0), icono=k.icono(0), alinear='izq', x=95, y=y + 30, ancho=440, t=k.T(0.2)))
    if k.etq(1):
        capas.append(dict(tipo='pildora', texto=k.etq(1), x=900, y=y + 210, alinear='der', estilo='negra', t=k.T(0.4)))
    if k.d.get('nota') and k.dur >= 1.6:
        capas.append(dict(tipo='subrayado', texto=k.nota(90), clave=k.clave, x=k.CX, y=min(y + 870, 1330), ancho=800, cuerpo=40, rot=-1, t=round(tn + 0.5, 2),
                          t_marca=round(tn + 1.0, 2)))
    pegado, unidad = signo_y_unidad(c.get('sufijo'))
    capas.append(dict(tipo='cifra-roja', hasta=float(c['valor']), prefijo=str(c.get('prefijo') or ''), sufijo=pegado, leyenda=unidad,
                      x=900, y=y + 370, alinear='der', cuerpo=220, max_ancho=800, t0=tn, t1=round(tn + 0.8, 2),
                      color=[255, 96, 96] if clara else [206, 30, 38], color_leyenda=[214, 216, 226] if clara else [70, 66, 64]))
    if k.etq(2):
        capas.append(dict(tipo='pildora', texto=k.etq(2), x=900, y=y + 590, alinear='der', estilo='roja', t=round(tn + 1.0, 2)))
    return capas, dict(piel=h, empuje=0.025)


@plano('pagos', 'P45 pagos que se repiten', clase='visto', grupo='expediente', pide=('periodo',),
       catalogo='algo que se paga o pasa CADA mes, cada año o cada semana: la cifra en rojo y una fila de fichas, una por periodo, que van llegando. Obligatorio "periodo": "mes", "año", "semana" o "dia" (y "cifra" si la voz dice la cantidad).')
def pagos(k):
    capas, h, clara, tinta, yb = lamina(k, lineas=k.lineas_en(16, 2))
    per = {'mes': 'MES', 'año': 'AÑO', 'semana': 'SEM', 'dia': 'DÍA', 'día': 'DÍA'}.get(str(k.d.get('periodo') or 'mes').lower(), 'MES')
    c = k.d.get('cifra')
    y = yb + 60
    t0 = k.T(0.5)
    if isinstance(c, dict) and isinstance(c.get('valor'), (int, float)):
        tn = k.cuando(c.get('palabra'), 0, 0.3)
        pegado, unidad = signo_y_unidad(c.get('sufijo'))
        capas.append(dict(tipo='cifra-roja', hasta=float(c['valor']), prefijo=str(c.get('prefijo') or ''), sufijo=pegado, leyenda=(unidad + ' CADA ' + per).strip(),
                          x=95, y=y + 130, alinear='izq', cuerpo=170, max_ancho=780, t0=tn, t1=round(tn + 0.7, 2),
                          color=[255, 96, 96] if clara else [206, 30, 38], color_leyenda=[214, 216, 226] if clara else [70, 66, 64]))
        y += 330
        t0 = round(min(tn + 0.6, k.t0 + k.dur * 0.6), 2)
    capas.append(dict(tipo='fichas-mes', x=k.CX, y=y + 150, ancho=830, items=[f'{per} {i + 1}' for i in range(6)],
                      simbolo='$$$' if k.d.get('dinero') else '', icono=None if k.d.get('dinero') else 'check', t0=t0,
                      t1=round(max(t0 + 0.5, min(k.t1 - 0.6, t0 + 1.5)), 2)))
    if k.etq(0):
        capas.append(sello_en(k, k.etq(0), k.CX - 150, y + 390, 480, round(min(k.t1 - 0.4, t0 + 1.7), 2), clara, -5))
    return capas, dict(piel=h, empuje=0.025)


@plano('cartel', 'P46 cartel', fotos=(1, 1), clase='visto', grupo='expediente', pide=('etiqueta',),
       catalogo='algo que falta, que se busca o que se anuncia: el titulo y un cartel de papel con su cabecera, la foto y un pie. Obligatorio "tarjetas" (1, una COSA o un lugar, nunca una persona) y "etiquetas" (la primera es la cabecera del cartel, palabras de la voz).')
def cartel(k):
    capas, h, clara, tinta, yb = lamina(k, hoja=k.piel if str(k.piel).startswith('expediente') else 'expediente-azul', lineas=k.lineas_en(16, 2))
    capas.append(dict(tipo='cartel', material=k.foto(0), necesaria=True, cabecera=k.etq(0) or k.rotulo(), pie=k.etq(1), nota=k.nota(60), x=k.CX, y=yb + 460,
                      ancho=640, rot=-2, t=k.T(0.2)))
    return capas, dict(piel=h, empuje=0.03)


@plano('duda', 'P47 pregunta final', fotos=(0, 1), clase='visto', grupo='expediente', pide=('pregunta',), corta=True,
       catalogo='la pregunta que queda en el aire: escrita grande, media en negrita y media en cursiva, sobre una hoja de color (con la pantalla encima si hay imagen).')
def duda(k):
    capas, h, clara, tinta, yb = lamina(k, hoja=k.piel if str(k.piel).startswith('expediente') else 'expediente-mostaza', titulo=False)
    f = k.foto(0)
    normal = k.frase_normal(k.lineas_en(13, 4))
    if len(normal) == 1 and len(normal[0].split()) > 1:      # dos tipos de letra piden dos lineas
        ws = normal[0].split()
        normal = [' '.join(ws[:(len(ws) + 1) // 2]), ' '.join(ws[(len(ws) + 1) // 2:])]
    corte = max(1, len(normal) // 2) if len(normal) > 1 else 1
    largo = max(len(l) for l in normal)
    cu = int(max(92, min(170, 1500 / max(8, largo))))         # una pregunta corta llena la hoja
    yq = 760
    if f:
        capas += [dict(tipo='tele', material=f, x=k.CX, y=560, ancho=840, alto=480, rotulo='', t=k.T(0.1))]
        if k.etq(0):
            capas.append(dict(tipo='pie', x=95, y=820, ancho=780, titulo=k.etq(0), nota='', clara=clara, t=k.T(0.35)))
        yq, cu = 1130, min(cu, 104)
    capas.append(k.texto(normal, clave=[], fuentes=['bold'] * corte + ['serif-cursiva'] * (len(normal) - corte),
                         cuerpos=[cu] * corte + [int(cu * 1.12)] * (len(normal) - corte), x=95, y=yq, alinear='izq', interlinea=1.04, max_ancho=800,
                         sombra=False, color=tinta['color']))
    return capas, dict(piel=h, empuje=0.03)


@plano('apunte', 'P48 apunte subrayado', clase='armado', grupo='expediente', pide=('nota',),
       catalogo='un dato que hay que leer entero: el titulo y debajo la frase a maquina en su tarjeta, con lo importante pasado en amarillo.')
def apunte(k):
    capas, h, clara, tinta, yb = lamina(k, lineas=k.lineas_en(16, 2))
    if k.etq(1):
        capas.append(dict(tipo='pildora', texto=k.etq(1), x=95, y=yb + 70, estilo='roja', t=k.T(0.35)))
    claves = list(k.clave) + k.etq(0).split()
    capas.append(dict(tipo='subrayado', texto=k.nota(120), clave=claves, cabecera=k.etq(0), x=k.CX, y=yb + 390, ancho=820, cuerpo=46, rot=-1,
                      t=k.T(0.12), t_marca=k.cuando(' '.join(claves), 0, 0.7)))
    if k.icono(0):
        capas.append(dict(tipo='icono-tarjeta', icono=k.icono(0), cinta=True, x=770, y=yb + 720, lado=190, rot=5, t=k.T(0.5)))
    return capas, dict(piel=h, empuje=0.025)


@plano('portada', 'P49 portada de lámina', clase='visto', grupo='expediente', corta=True,
       catalogo='abre un bloque sin imagen: la hoja con el titulo enorme arriba a la izquierda, su linea roja debajo y una pildora.')
def portada(k):
    capas, h, clara, tinta, yb = lamina(k, hoja=k.d.get('_hoja'), lineas=k.lineas_en(13, 4), cuerpo=112)
    sub = ' · '.join(x for x in (k.etq(0), k.etq(1)) if x)
    if sub:
        capas.append(k.texto([sub], fuente='maquina', cuerpo=30, x=95, y=yb + 40, alinear='izq', color=[255, 150, 150] if clara else [196, 30, 36],
                             sombra=False, max_ancho=780, t_palabras=[k.T(0.25)] * len(sub.split())))
    if k.etq(2):
        capas.append(dict(tipo='pildora', texto=k.etq(2), x=95, y=yb + 130, estilo='negra' if not clara else 'blanca', t=k.T(0.4)))
    if k.icono(0):
        capas.append(dict(tipo='icono-tarjeta', icono=k.icono(0), cinta=True, x=740, y=min(yb + 330, 1000), lado=230, rot=5, t=k.T(0.3)))
    if k.d.get('nota') and k.dur >= 1.6:
        capas.append(dict(tipo='subrayado', texto=k.nota(90), clave=k.clave, x=k.CX - 40, y=min(yb + 720, 1300), ancho=720, cuerpo=40, rot=-1.5, t=k.T(0.55),
                          t_marca=k.cuando(' '.join(k.clave), 0, 1.0)))
    return capas, dict(piel=h, empuje=0.03)


@plano('veredicto', 'P50 sello grande', clase='armado', grupo='expediente', corta=True,
       catalogo='un veredicto de una o dos palabras (falso, cerrado, nunca): la hoja y un sello de tinta enorme que cae de golpe.')
def veredicto(k):
    capas, h, clara, tinta, yb = lamina(k, titulo=False)
    if k.etq(0):
        capas.append(dict(tipo='pildora', texto=k.etq(0), x=95, y=330, estilo='negra' if not clara else 'blanca', t=k.T(0.2)))
    capas.append(dict(tipo='sello', texto=NL.join(partir(' '.join(k.lineas), 11, 2)), x=k.CX, y=760, ancho=810, rot=-8, t=k.T(0.05), papel=clara))
    if k.etq(1):
        capas.append(dict(tipo='pildora', texto=k.etq(1), x=900, y=1090, alinear='der', estilo='roja', t=k.T(0.5)))
    if k.d.get('nota') and k.dur >= 1.6:
        capas.append(dict(tipo='subrayado', texto=k.nota(90), clave=k.clave, x=k.CX, y=1290, ancho=780, cuerpo=40, rot=1, t=k.T(0.6), t_marca=k.T(1.1)))
    return capas, dict(piel=h, empuje=0.04)


@plano('archivo', 'P51 foto de archivo y apunte', fotos=(1, 1), clase='visto', grupo='expediente',
       catalogo='una foto guardada en el expediente: el titulo, la foto en blanco y negro pegada con cinta y un apunte a maquina al lado. Obligatorio "tarjetas" (1).')
def archivo(k):
    capas, h, clara, tinta, yb = lamina(k, lineas=k.lineas_en(16, 2))
    capas.append(dict(tipo='foto-cinta', material=k.foto(0), necesaria=True, x=k.CX + 140, y=yb + 340, ancho=500, alto=540, pie=k.etq(0), rot=4, t=k.T(0.12)))
    if k.etq(1):
        capas.append(dict(tipo='pildora', texto=k.etq(1), x=95, y=yb + 90, estilo='roja', t=k.T(0.4), max_ancho=360))
    capas.append(dict(tipo='subrayado', texto=k.nota(90), clave=k.clave, x=k.CX - 70, y=yb + 800, ancho=660, cuerpo=40, rot=-2, t=k.T(0.5),
                      t_marca=k.cuando(' '.join(k.clave), 0, 0.9)))
    return capas, dict(piel=h, empuje=0.025)


@plano('pareja', 'P52 dos fotos de archivo', fotos=(2, 2), clase='visto', grupo='expediente',
       catalogo='DOS personas o cosas del expediente: el titulo y sus dos fotos en blanco y negro pegadas con cinta, cada una con su nombre. Obligatorio "tarjetas" (2, cada una con "etiqueta").')
def pareja(k):
    capas, h, clara, tinta, yb = lamina(k, lineas=k.lineas_en(16, 2))
    tb = k.cuando(k.etq(1), 1, 0.55)
    capas += [dict(tipo='foto-cinta', material=k.foto(0), necesaria=True, x=320, y=yb + 340, ancho=410, alto=480, pie=k.etq(0), rot=-4, t=k.T(0.12)),
              dict(tipo='foto-cinta', material=k.foto(1), necesaria=True, x=695, y=yb + 590, ancho=390, alto=450, pie=k.etq(1), rot=5, t=tb, rot_cinta=6)]
    if k.etq(2):
        capas.append(dict(tipo='pildora', texto=k.etq(2), x=95, y=yb + 800, estilo='roja', t=round(tb + 0.3, 2), max_ancho=420))
    return capas, dict(piel=h, empuje=0.025)


@plano('desmentido', 'P53 cita y papel sellado', clase='visto', grupo='expediente',
       catalogo='lo que alguien dijo y el papel que lo contradice: la cita entre comillas y debajo un documento pequeño con un sello encima. "lineas" es la cita; "autor" su nombre; obligatorio "sello" (1 a 3 palabras de la voz).')
def desmentido(k):
    capas, h, clara, tinta, yb = lamina(k, titulo=False)
    veredicto_ = k.d.get('sello') or k.rotulo()
    ts = k.cuando(veredicto_, 1, 1.0)
    if k.etq(0):
        capas.append(dict(tipo='entidad', nombre=k.etq(0).title() if len(k.etq(0)) > 4 else k.etq(0), icono=k.icono(0), alinear='izq', x=95, y=370, ancho=480, t=k.T(0.1)))
    capas += [dict(tipo='cita', lineas=[k.cita()], autor=str(k.d.get('autor') or k.etq(1)), x=k.CX, y=760, ancho=830, cuerpo=58, t=k.T(0.2)),
              dict(tipo='pila-docs', n=1, x=330, y=1180, ancho=340, alto=300, titulo=k.etq(2) or k.rotulo(), firma=False, rot=-3, t=round(max(k.T(0.5), ts - 0.4), 2)),
              sello_en(k, veredicto_, 600, 1230, 470, ts, False, -7)]
    return capas, dict(piel=h, empuje=0.025)


@plano('partes', 'P54 las partes', clase='armado', grupo='expediente', pide=('etiquetas2',),
       catalogo='dos o tres cosas que forman un todo: el titulo y una fila de fichas, una por cosa, que llegan una a una. Obligatorio "etiquetas" (2 o 3 textos cortos de la voz).')
def partes(k):
    capas, h, clara, tinta, yb = lamina(k, lineas=k.lineas_en(16, 2))
    es = k.etiquetas()[:3]
    t0 = k.T(0.35)
    # REGLA (19-11, revision con videos reales): O TODAS CON ICONO O TODAS CON NUMERO. El director da dos iconos como
    # mucho y las partes suelen ser tres: la tercera ficha salia con un «3» suelto que se leia como una cantidad.
    ics = [k.icono(i) for i in range(len(es))]
    capas.append(dict(tipo='fichas-mes', x=k.CX, y=yb + 330, ancho=840, items=es, simbolo='', iconos=ics if all(ics) else None, numeros=True,
                      lado=300, t0=t0, t1=round(max(t0 + 0.4, min(k.t1 - 0.6, t0 + 0.9)), 2)))
    capas.append(dict(tipo='subrayado', texto=k.nota(90), clave=k.clave, x=k.CX, y=yb + 760, ancho=800, cuerpo=40, rot=-1, t=round(t0 + 0.6, 2),
                      t_marca=k.cuando(' '.join(k.clave), 0, 1.2)))
    return capas, dict(piel=h, empuje=0.025)


@plano('entidad', 'P55 tarjeta de entidad', fotos=(0, 1), clase='visto', grupo='expediente', pide=('etiqueta',),
       catalogo='presentar una empresa, un fondo o una institucion: su tarjeta con nombre e icono pegada con cinta, una o dos pildoras con el dato y, si hay, su foto. Obligatorio "etiquetas" (la primera es el nombre).')
def entidad(k):
    capas, h, clara, tinta, yb = lamina(k, titulo=False)
    f = k.foto(0)
    nombre = k.etq(0) or k.rotulo()
    capas.append(dict(tipo='entidad', nombre=nombre.title() if len(nombre) > 4 else nombre, icono=k.icono(0), alinear='izq', x=95, y=400, ancho=620, t=k.T(0.08)))
    if k.etq(1):
        capas.append(dict(tipo='pildora', texto=k.etq(1), x=95, y=590, estilo='negra' if not clara else 'blanca', t=k.T(0.35)))
    if k.etq(2):
        capas.append(dict(tipo='pildora', texto=k.etq(2), x=900, y=590, alinear='der', estilo='roja', t=k.T(0.5)))
    if f:
        capas.append(dict(tipo='foto-cinta', material=f, x=k.CX + 110, y=940, ancho=540, alto=500, bn=False, rot=3, t=k.T(0.3)))
    ls = k.lineas_en(16, 3)
    cu = 70 if f else 104
    capas.append(k.texto(ls, clave=k.clave, fuente='bold', cuerpo=cu, x=95, y=(1310 if f else 730) + len(ls) * cu * 0.45, alinear='izq', interlinea=1.08, max_ancho=790,
                         sombra=False, **tinta))
    if not f and k.d.get('nota') and k.dur >= 1.6:
        capas.append(dict(tipo='subrayado', texto=k.nota(90), clave=k.clave, x=k.CX, y=1240, ancho=800, cuerpo=40, rot=-1, t=k.T(0.5),
                          t_marca=k.cuando(' '.join(k.clave), 0, 1.0)))
    return capas, dict(piel=h, empuje=0.025)


# ------------------------------------------------------------------ todo puesto en el primer segundo
# REGLA (19-11, primera prueba real en la app): EN MOTION, EL PLANO ESTA ENTERO EN EL PRIMER SEGUNDO.
# El montaje da a cada clip de Motion un hueco mas corto que su escena (unos 2 s de una frase de 4) y enseña el
# principio del clip. Lo que entraba tarde, con la voz, no se llegaba a ver. Ademas aqui el rotulo es el titular
# que escribio el director de CIPHER, no las palabras de la voz: «escribirlo cuando la voz lo dice» lo desordenaba.
# Asi que las horas de todas las piezas se aprietan al principio (conservando su orden) y el rotulo se escribe
# seguido. En el Detective entero (Crear IA) no se toca: alli cada escena se ve completa y va con la voz.
T_SUELTAS = ('t', 't0', 't1', 't_salto', 't_marca', 't_out')
T_LISTAS = ('t_palabras', 't_items', 't_campos')
T_DENTRO = ('marcas', 'items', 'capas')
TOPE_ENTRADAS = 0.9


def _recorrer(c, f):
    """Pasa `f` por todas las horas de una capa (las suyas, sus listas y las de las piezas que lleva dentro)."""
    for k in T_SUELTAS:
        if isinstance(c.get(k), (int, float)):
            c[k] = f(c[k])
    for k in T_LISTAS:
        if isinstance(c.get(k), list):
            c[k] = [f(x) if isinstance(x, (int, float)) else x for x in c[k]]
    if isinstance(c.get('pixelar'), dict):
        _recorrer(c['pixelar'], f)
    for k in T_DENTRO:
        for h in (c.get(k) or []):
            if isinstance(h, dict):
                _recorrer(h, f)


def apretar(esc):
    ini, dur = esc['inicio'], esc['fin'] - esc['inicio']
    tope = min(TOPE_ENTRADAS, dur * 0.45)
    grupos = [esc['capas']] + ([esc['respaldo']] if esc.get('respaldo') else [])
    for capas in grupos:
        for c in capas:      # el rotulo, seguido y en su orden
            if c.get('tipo') == 'texto' and len(set(c.get('t_palabras') or [])) > 1:
                n = sum(len(l.split()) for l in c['lineas'])
                c['t_palabras'] = [round(min(c['t_palabras']) + 0.05 * k, 3) for k in range(n)]
        horas = []
        for c in capas:
            _recorrer(c, lambda t: (horas.append(t), t)[1])
        horas = [t for t in horas if t >= ini - 0.01]
        if not horas or max(horas) - ini <= tope:
            continue
        t_min, t_max = min(horas), max(horas)
        k = tope / (t_max - t_min) if t_max > t_min else 0
        for c in capas:
            _recorrer(c, lambda t: t if t < ini - 0.01 else round(ini + (t - t_min) * k, 3))


# ------------------------------------------------------------------ lo que el director y Motion necesitan saber
def lineas_catalogo():
    """Las lineas que se añaden al catalogo que lee la IA (solo los planos que la IA puede pedir a proposito)."""
    return NL.join(f"- {n}: {r['catalogo']}" for n, r in RECETAS.items() if r['catalogo'])


def falta(nombre, d, n_fotos):
    """Lo que le falta a una escena para poder llevar el plano `nombre` ('' si no le falta nada)."""
    r = RECETAS[nombre]
    if n_fotos < r['fotos'][0]:
        return f"necesita {r['fotos'][0]} foto(s)"
    es = [x for x in (d.get('etiquetas') or []) if str(x).strip()] or [f.get('etiqueta') for f in (d.get('tarjetas') or []) if f.get('etiqueta')]
    cif = d.get('cifra') if isinstance(d.get('cifra'), dict) and isinstance(d['cifra'].get('valor'), (int, float)) else None
    for p in r['pide']:
        if p == 'etiqueta' and not es:
            return 'sin etiqueta'
        if p == 'etiquetas2' and len(es) < 2:
            return 'menos de 2 etiquetas'
        if p == 'cifra' and not cif:
            return 'sin cifra'
        if p == 'anio' and not re.fullmatch(r'\d{3,4}', str(d.get('anio', ''))):
            return 'sin año'
        if p == 'dias' and not (cif and 2 <= float(cif['valor']) <= 15):
            return 'sin un plazo de 2 a 15 dias'
        if p == 'marcas' and len([m for m in (d.get('marcas') or []) if m]) < 2:
            return 'sin sus dos marcas'
        if p == 'cuenta' and not (isinstance(d.get('cuenta'), dict) and str(d['cuenta'].get('que') or '').strip()
                                  and isinstance(d['cuenta'].get('n'), (int, float)) and 2 <= d['cuenta']['n'] <= 9):
            return 'sin cuenta'
        if p == 'iconos2' and len([x for x in (d.get('iconos') or []) if IC.existe(x)]) < 2:
            return 'menos de 2 iconos'
        if p == 'periodo' and str(d.get('periodo') or '').lower() not in ('mes', 'año', 'semana', 'dia', 'día'):
            return 'sin periodo'
    if nombre == 'cero' and not (cif and 0 <= float(cif['valor']) <= 99):
        return 'sin una cuenta de 0 a 99'
    return ''
