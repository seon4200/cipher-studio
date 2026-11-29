# ICONOS PARA EL ESTILO DETECTIVE (19-11-2026). Dibuja un icono del catalogo de CIPHER (los de lucide, licencia ISC:
# iconos.json es copia del que lleva la biblioteca de plantillas) como imagen, sin Node ni canvas.
#
# Para que sirve: en los videos de referencia de John cada ficha lleva una tarjetita con el logotipo de la
# institucion. Nosotros no tenemos logotipos (ni debemos copiarlos): en su sitio va el icono que el director de
# CIPHER ya eligio para la escena. REGLA DE JOHN (12-11): el icono ACOMPAÑA, nunca sustituye a la foto.
#
#   icono('lock', 160, (40, 44, 52))  -> imagen RGBA de 160 px, o None si el nombre no existe
import os, re, json, math
from PIL import Image, ImageDraw

_AQUI = os.path.dirname(os.path.abspath(__file__))
_cat = None
_cache = {}
_NUM = re.compile(r'[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?')
_BLANCOS = ' ,' + chr(9) + chr(10) + chr(13)


def catalogo():
    global _cat
    if _cat is None:
        try:
            _cat = json.load(open(os.path.join(_AQUI, 'iconos.json'), encoding='utf-8'))
        except Exception:
            _cat = {'iconos': {}, 'alias': {}}
    return _cat


def existe(nombre):
    c = catalogo()
    n = str(nombre or '').strip()
    return bool(n) and (n in c.get('iconos', {}) or c.get('alias', {}).get(n) in c.get('iconos', {}))


def _nodos(nombre):
    c = catalogo()
    n = str(nombre or '').strip()
    return c.get('iconos', {}).get(n) or c.get('iconos', {}).get(c.get('alias', {}).get(n)) or None


def _arco(x1, y1, rx, ry, fi, fa, fs, x2, y2):
    """Arco eliptico de SVG (de extremo a extremo) pasado a puntos."""
    if rx == 0 or ry == 0 or (x1 == x2 and y1 == y2):
        return [(x2, y2)]
    rx, ry = abs(rx), abs(ry)
    c, s = math.cos(math.radians(fi)), math.sin(math.radians(fi))
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    xp, yp = c * dx + s * dy, -s * dx + c * dy
    lam = xp * xp / (rx * rx) + yp * yp / (ry * ry)
    if lam > 1:
        k = math.sqrt(lam)
        rx, ry = rx * k, ry * k
    num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp
    den = rx * rx * yp * yp + ry * ry * xp * xp
    co = math.sqrt(max(0.0, num / den)) if den else 0.0
    if fa == fs:
        co = -co
    cxp, cyp = co * rx * yp / ry, -co * ry * xp / rx
    cx, cy = c * cxp - s * cyp + (x1 + x2) / 2, s * cxp + c * cyp + (y1 + y2) / 2

    def ang(ux, uy, vx, vy):
        d = math.hypot(ux, uy) * math.hypot(vx, vy)
        a = math.acos(max(-1.0, min(1.0, (ux * vx + uy * vy) / d))) if d else 0.0
        return -a if ux * vy - uy * vx < 0 else a
    t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry)
    dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry)
    if not fs and dt > 0:
        dt -= 2 * math.pi
    elif fs and dt < 0:
        dt += 2 * math.pi
    n = max(4, int(abs(dt) / (math.pi / 14)))
    out = []
    for i in range(1, n + 1):
        t = t1 + dt * i / n
        out.append((cx + rx * math.cos(t) * c - ry * math.sin(t) * s, cy + rx * math.cos(t) * s + ry * math.sin(t) * c))
    return out


def _camino(d):
    """La d de un path de SVG pasada a lineas quebradas: [(puntos, cerrado)]."""
    out, pts = [], []
    i, n = 0, len(d)
    x = y = x0 = y0 = 0.0
    cmd, ult, pc = None, None, None

    def numero():
        nonlocal i
        m = _NUM.search(d, i)
        if not m:
            raise ValueError
        i = m.end()
        return float(m.group())

    def bandera():
        nonlocal i
        while i < n and d[i] in _BLANCOS:
            i += 1
        v = d[i]
        i += 1
        return v == '1'

    def hay_numero():
        j = i
        while j < n and d[j] in _BLANCOS:
            j += 1
        return j < n and (d[j].isdigit() or d[j] in '+-.')
    try:
        while i < n:
            ch = d[i]
            if ch in _BLANCOS:
                i += 1
                continue
            if ch.isalpha():
                cmd = ch
                i += 1
                if cmd in 'Zz':
                    if pts:
                        out.append((pts, True))
                    x, y = x0, y0
                    pts = [(x, y)]
                    ult = cmd
                    continue
            elif cmd is None:
                break
            elif cmd in 'Mm' and ult in ('M', 'm'):
                cmd = 'L' if cmd == 'M' else 'l'     # tras un «mover», mas parejas son lineas
            rel = cmd.islower()
            C = cmd.upper()
            if C == 'M':
                nx, ny = numero(), numero()
                if rel:
                    nx, ny = x + nx, y + ny
                if len(pts) > 1:
                    out.append((pts, False))
                x, y = x0, y0 = nx, ny
                pts = [(x, y)]
            elif C == 'L':
                nx, ny = numero(), numero()
                x, y = (x + nx, y + ny) if rel else (nx, ny)
                pts.append((x, y))
            elif C == 'H':
                v = numero()
                x = x + v if rel else v
                pts.append((x, y))
            elif C == 'V':
                v = numero()
                y = y + v if rel else v
                pts.append((x, y))
            elif C in 'CS':
                if C == 'C':
                    ax, ay = numero(), numero()
                    if rel:
                        ax, ay = x + ax, y + ay
                else:
                    ax, ay = (2 * x - pc[0], 2 * y - pc[1]) if (ult in ('C', 'c', 'S', 's') and pc) else (x, y)
                bx, by, ex, ey = numero(), numero(), numero(), numero()
                if rel:
                    bx, by, ex, ey = x + bx, y + by, x + ex, y + ey
                for k in range(1, 15):
                    t = k / 14
                    u = 1 - t
                    pts.append((u ** 3 * x + 3 * u * u * t * ax + 3 * u * t * t * bx + t ** 3 * ex,
                                u ** 3 * y + 3 * u * u * t * ay + 3 * u * t * t * by + t ** 3 * ey))
                pc = (bx, by)
                x, y = ex, ey
            elif C == 'Q':
                ax, ay, ex, ey = numero(), numero(), numero(), numero()
                if rel:
                    ax, ay, ex, ey = x + ax, y + ay, x + ex, y + ey
                for k in range(1, 13):
                    t = k / 12
                    u = 1 - t
                    pts.append((u * u * x + 2 * u * t * ax + t * t * ex, u * u * y + 2 * u * t * ay + t * t * ey))
                x, y = ex, ey
            elif C == 'A':
                rx, ry, fi = numero(), numero(), numero()
                fa, fs = bandera(), bandera()
                ex, ey = numero(), numero()
                if rel:
                    ex, ey = x + ex, y + ey
                pts += _arco(x, y, rx, ry, fi, fa, fs, ex, ey)
                x, y = ex, ey
            else:
                break
            ult = cmd
    except (ValueError, IndexError):
        pass
    if len(pts) > 1:
        out.append((pts, False))
    return out


def icono(nombre, lado=160, color=(40, 44, 52), grosor=2.0):
    """El icono «nombre» en un cuadrado de «lado» px. None si no esta en el catalogo."""
    k = (str(nombre), int(lado), tuple(color), float(grosor))
    if k in _cache:
        return _cache[k]
    nodos = _nodos(nombre)
    if not nodos:
        _cache[k] = None
        return None
    S = 4                                   # se dibuja cuatro veces mayor y se reduce: los trazos salen limpios
    L = int(lado) * S
    e = L / 24.0
    im = Image.new('RGBA', (L, L), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    col = tuple(color) + (255,)
    w = max(2, int(round(grosor * e)))

    def trazo(pts, cerrado=False, lleno=False):
        P = [(px * e, py * e) for px, py in pts]
        if cerrado:
            P.append(P[0])
        if lleno and len(P) > 2:
            dr.polygon(P, fill=col)
        if len(P) > 1:
            dr.line(P, fill=col, width=w, joint='curve')
        for (px, py) in (P[0], P[-1]):      # extremos redondos, como en lucide
            dr.ellipse([px - w / 2, py - w / 2, px + w / 2, py + w / 2], fill=col)
    for nodo in nodos:
        tipo, a = nodo[0], (nodo[1] or {})
        f = lambda c, d=0.0: float(a.get(c, d) or 0)
        lleno = a.get('fill') == 'currentColor'
        if tipo == 'path':
            for pts, cerrado in _camino(a.get('d', '')):
                trazo(pts, cerrado, lleno)
        elif tipo in ('circle', 'ellipse'):
            rx = f('r') if tipo == 'circle' else f('rx')
            ry = f('r') if tipo == 'circle' else f('ry')
            pts = [(f('cx') + rx * math.cos(2 * math.pi * i / 48), f('cy') + ry * math.sin(2 * math.pi * i / 48)) for i in range(48)]
            trazo(pts, True, lleno)
        elif tipo == 'rect':
            x0, y0, ww, hh = f('x'), f('y'), f('width'), f('height')
            r = min(f('rx', f('ry')), ww / 2, hh / 2)
            pts = []
            for (cx, cy, a0) in ((x0 + ww - r, y0 + r, -90), (x0 + ww - r, y0 + hh - r, 0), (x0 + r, y0 + hh - r, 90), (x0 + r, y0 + r, 180)):
                for i in range(7):
                    t = math.radians(a0 + 90 * i / 6)
                    pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
            trazo(pts, True, lleno)
        elif tipo == 'line':
            trazo([(f('x1'), f('y1')), (f('x2'), f('y2'))])
        elif tipo in ('polyline', 'polygon'):
            ns = [float(v) for v in _NUM.findall(a.get('points', ''))]
            pts = list(zip(ns[0::2], ns[1::2]))
            if len(pts) > 1:
                trazo(pts, tipo == 'polygon', lleno)
    o = im.resize((int(lado), int(lado)), Image.LANCZOS)
    _cache[k] = o
    return o
