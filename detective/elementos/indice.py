# -*- coding: utf-8 -*-
# INDICE DEL CATALOGO DE ELEMENTOS (estilo-stock, 24-11-2026).
#
# Las 202 piezas de catalogo1-3 son variantes (colores, formas) de ~130 FAMILIAS. El director no elige
# "Nombre con rayita (roja)": elige la familia "nombre-con-rayita" y una de sus formas. Este script lee
# PIEZAS y escribe elementos.json con una ficha por familia:
#   id, grupo, nombre, formas [{forma, pieza}], y los campos que aun hay que rellenar a mano por familia:
#   campos (que contenido recibe), cuando / cuando_no (regla para el director), tamano, origen.
# Las fichas ya rellenadas a mano en elementos.json se conservan: solo se agregan familias nuevas.
#
#   python indice.py        -> escribe/actualiza elementos.json
import os, re, json, sys, unicodedata

AQ = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQ)
import base, catalogo3  # noqa: F401  (catalogo3 registra sus piezas en la misma lista)
import tanda1, tanda2, tanda3, tanda4, tanda5, tanda6, tanda7, tanda8, tanda9, tanda10, tanda11, tanda12
from catalogo1 import PIEZAS
FICHAS_TODAS = {**tanda1.FICHAS, **tanda2.FICHAS, **tanda3.FICHAS, **tanda4.FICHAS, **tanda5.FICHAS, **tanda6.FICHAS, **tanda7.FICHAS, **tanda8.FICHAS, **tanda9.FICHAS, **tanda10.FICHAS, **tanda11.FICHAS, **tanda12.FICHAS}
ORIGEN_FORMAS = {**tanda2.ORIGEN_POR_PIEZA, **tanda3.ORIGEN_POR_PIEZA, **tanda4.ORIGEN_POR_PIEZA, **tanda5.ORIGEN_POR_PIEZA, **tanda6.ORIGEN_POR_PIEZA, **tanda7.ORIGEN_POR_PIEZA, **tanda8.ORIGEN_POR_PIEZA, **tanda9.ORIGEN_POR_PIEZA, **tanda10.ORIGEN_POR_PIEZA, **tanda11.ORIGEN_POR_PIEZA, **tanda12.ORIGEN_POR_PIEZA}

SALIDA = os.path.join(AQ, 'elementos.json')
GRUPOS = {'Personas': 'personas', 'Cifras': 'cifras', 'Tiempo': 'tiempo', 'Documentos': 'documentos',
          'Marcas': 'marcas', 'Objetos': 'objetos', 'Pantallas': 'pantallas', 'Texto': 'texto',
          'Diagramas': 'diagramas', 'Movimientos': 'movimientos'}


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def partir(nombre):
    """'Nombre con rayita (roja)' -> ('Nombre con rayita', 'roja')"""
    m = re.match(r'^(.*?)\s*\((.*)\)\s*(\d*)$', nombre)
    if m: return m.group(1).strip(), (m.group(2) + (' ' + m.group(3) if m.group(3) else '')).strip()
    m = re.match(r'^(.*?)\s+(\d+)$', nombre)
    if m: return m.group(1).strip(), m.group(2)
    return nombre.strip(), 'unica'


# Las fichas se buscan por el nombre base de la familia (sin «(detalle)»), igual que en partir().
FICHAS_TODAS = {partir(k)[0]: v for k, v in FICHAS_TODAS.items()}


def main():
    viejo = {}
    if os.path.exists(SALIDA):
        viejo = {f['id']: f for f in json.load(open(SALIDA, encoding='utf-8'))['elementos']}
    fams = {}
    for i, (cat, nombre, _, _) in enumerate(PIEZAS):
        base_n, forma = partir(nombre)
        fid = slug(base_n)
        f = fams.setdefault(fid, {'id': fid, 'grupo': GRUPOS.get(cat, slug(cat)), 'nombre': base_n, 'formas': []})
        f['formas'].append({'forma': forma, 'pieza': i, 'origen': ORIGEN_FORMAS.get(nombre, '')})
    elementos = []
    for fid, f in fams.items():
        v = viejo.get(fid, {})
        elementos.append({
            **f,
            'campos': FICHAS_TODAS.get(f['nombre'], {}).get('campos') or v.get('campos', FICHAS_TODAS.get(f['nombre'], {}).get('campos', [])),            # p. ej. [{"id": "nombre", "tipo": "texto", "max": 24}]
            'cuando': FICHAS_TODAS.get(f['nombre'], {}).get('cuando') or v.get('cuando', FICHAS_TODAS.get(f['nombre'], {}).get('cuando', '')),            # regla para el director, leyendo la frase
            'cuando_no': FICHAS_TODAS.get(f['nombre'], {}).get('cuando_no') or v.get('cuando_no', FICHAS_TODAS.get(f['nombre'], {}).get('cuando_no', '')),
            'tamano': v.get('tamano'),                # {"w":..,"h":..} aproximado, para saber en que hueco cabe
            'origen': FICHAS_TODAS.get(f['nombre'], {}).get('origen') or v.get('origen', 'libreria-202'),
            'listo': v.get('listo', False),           # True cuando la familia ya recibe contenido real
        })
    json.dump({'catalogo': 'cipher-elementos', 'version': 1, 'piezas': len(PIEZAS), 'familias': len(elementos),
               'elementos': elementos}, open(SALIDA, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{len(PIEZAS)} piezas -> {len(elementos)} familias en elementos.json')


if __name__ == '__main__':
    main()
