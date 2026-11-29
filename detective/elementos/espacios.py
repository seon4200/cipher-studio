# -*- coding: utf-8 -*-
"""Inventario de espacios para llenar de cada pieza, y la función que Detective usa para pintar
una pieza con el contenido de una frase.

  python3 espacios.py            → escribe espacios.json (textos y fotos de cada una de las piezas)
  pintar(nombre, dst, t, contenido) → dibuja la pieza 'nombre' sobre dst con {'textos': [...], 'fotos': [...]}
"""
import json, os
import base
from base import nuevo, W, H
import render                      # registra las 314 piezas (catálogo 1-3 y tandas 1-12)
from catalogo1 import PIEZAS

AQ = os.path.dirname(os.path.abspath(__file__))
POR_NOMBRE = {p[1]: i for i, p in enumerate(PIEZAS)}


def pintar(nombre, dst, t, contenido=None):
    """Dibuja una pieza encima de dst (cualquier fondo: stock, foto o imagen de IA)."""
    idx = POR_NOMBRE[nombre]; fn = PIEZAS[idx][3]
    if fn is None: return False                     # las transiciones no son piezas para llenar
    base.usar_contenido(contenido)
    try:
        fn(dst, t)
    finally:
        base.usar_contenido(None)
    return True


def _espacios_de(idx, t):
    base._C.clear(); base.REGISTRO = []; base.reiniciar_cuenta()
    fr = nuevo(W, H)
    try:
        PIEZAS[idx][3](fr, t)
    except Exception as e:
        base.REGISTRO = None; return None, repr(e)
    r = base.REGISTRO; base.REGISTRO = None
    return r, None


def inventario():
    out = []
    for idx, (cat, nombre, fi, fn) in enumerate(PIEZAS):
        if fn is None:
            out.append(dict(n=idx + 1, nombre=nombre, grupo=cat, tipo='transicion', textos=[], fotos=[], iconos=[], banderas=[])); continue
        mejor, err = None, None
        for t in (0.6, 1.15, 1.7):
            r, e = _espacios_de(idx, t)
            if r is not None and (mejor is None or len(r) > len(mejor)): mejor = r
            err = err or e
        mejor = mejor or []
        textos = [x[2] for x in mejor if x[0] == 'texto']
        fotos = [dict(ancho=x[2][0], alto=x[2][1], bn=x[2][2]) for x in mejor if x[0] == 'foto']
        iconos = [x[2] for x in mejor if x[0] == 'iconos']; banderas = [x[2] for x in mejor if x[0] == 'banderas']
        out.append(dict(n=idx + 1, nombre=nombre, grupo=cat, tipo='pieza', textos=textos, fotos=fotos, iconos=iconos, banderas=banderas,
                        **({'error': err} if err and not mejor else {})))
    base._C.clear()
    return out


if __name__ == '__main__':
    inv = inventario()
    json.dump(dict(version=1, piezas=inv), open(os.path.join(AQ, 'espacios.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    piezas = [p for p in inv if p['tipo'] == 'pieza']
    sin = [p for p in piezas if not (p['textos'] or p['fotos'] or p['iconos'] or p['banderas'])]
    print('total', len(inv), '| piezas', len(piezas), '| transiciones', len(inv) - len(piezas))
    print('con texto', sum(1 for p in piezas if p['textos']), '| con foto', sum(1 for p in piezas if p['fotos']),
          '| con ícono', sum(1 for p in piezas if p['iconos']), '| con bandera', sum(1 for p in piezas if p['banderas']), '| sin espacios', len(sin), '| con error', sum(1 for p in piezas if 'error' in p))
    for p in sin[:40]: print('  sin espacios:', p['n'], p['grupo'], '|', p['nombre'], p.get('error', ''))
