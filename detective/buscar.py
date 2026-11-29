# Busca el material de material.json con las mismas fuentes que CIPHER (Pexels y Serper) y
# elige el primer candidato que cumple la regla. Uso: python buscar.py <ruta .env de CIPHER>
# Reglas: video apaisado de 1280-1920 px y al menos 6 s; foto de 1200 px o mas; sin bancos de pago.
import os, sys, json, io, subprocess, urllib.request, urllib.parse
from PIL import Image, ImageDraw, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
AQUI = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--proyecto=')), AQUI)   # otra carpeta de proyecto
MAT = os.path.join(AQUI, 'material')
PAGO = ('alamy', 'shutterstock', 'getty', 'istock', 'dreamstime', 'depositphotos', 'redbubble', '123rf', 'adobe')
K = {}
for l in open(sys.argv[1], encoding='utf-8', errors='ignore'):
    if '=' in l and not l.startswith('#'):
        a, b = l.strip().split('=', 1)
        K[a] = b.strip().strip('"')


def get(url, h=None, data=None, plazo=60):
    r = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', **(h or {})}, data=data)
    return urllib.request.urlopen(r, timeout=plazo).read()


VERTICAL = '--formato=vertical' in sys.argv


def pexels_video(q):
    # En vertical se piden primero videos de pie (un apaisado recortado a 9:16 pierde dos tercios del cuadro);
    # si no hay, los apaisados de siempre.
    for orient in (('portrait', 'landscape') if VERTICAL else ('landscape',)):
        d = json.loads(get('https://api.pexels.com/videos/search?query=' + urllib.parse.quote(q) + '&per_page=12&orientation=' + orient,
                           {'Authorization': K['PEXELS_API_KEY']}))
        for v in d.get('videos', []):
            if v.get('duration', 0) < 6:
                continue
            if orient == 'portrait':
                fs = sorted([f for f in v['video_files'] if f.get('height') and 1280 <= f['height'] <= 1920 and f['height'] > f['width']],
                            key=lambda f: -f['height'])
            else:
                fs = sorted([f for f in v['video_files'] if f.get('width') and 1280 <= f['width'] <= 1920 and f['width'] > f['height']],
                            key=lambda f: -f['width'])
            if fs:
                yield {'url': fs[0]['link'], 'mini': v['image'], 'ext': 'mp4', 'origen': 'pexels', 'id': v['id']}


def pexels_foto(q):
    d = json.loads(get('https://api.pexels.com/v1/search?query=' + urllib.parse.quote(q) + '&per_page=12',
                       {'Authorization': K['PEXELS_API_KEY']}))
    for p in d.get('photos', []):
        if p['width'] >= 1200:
            yield {'url': p['src']['large2x'], 'mini': p['src']['tiny'], 'ext': 'jpg', 'origen': 'pexels', 'id': p['id']}


def serper(q, persona=False):
    for c in [K[n] for n in ('SERPER_API_KEY', 'SERPER_API_KEY_2', 'SERPER_API_KEY_3') if K.get(n)]:
        try:
            d = json.loads(get('https://google.serper.dev/images', {'X-API-KEY': c, 'Content-Type': 'application/json'},
                               json.dumps({'q': q, 'num': 12}).encode()))
            break
        except Exception:
            d = {}
    imagenes = d.get('images', [])
    if persona:   # de una persona real, primero Wikipedia/Wikimedia (libres y con la persona correcta)
        imagenes = sorted(imagenes, key=lambda x: 0 if ('wikipedia' in x.get('domain', '') or 'wikimedia' in x.get('domain', '')) else 1)
    for x in imagenes:
        dom = x.get('domain', '')
        if any(p in dom for p in PAGO) or x.get('imageWidth', 0) < 600:
            continue
        yield {'url': x['imageUrl'], 'mini': x.get('thumbnailUrl'), 'ext': 'jpg', 'origen': dom, 'id': x.get('title', '')[:60]}


def guardar_imagen(b, destino):
    try:
        im = Image.open(io.BytesIO(b))
    except Exception:
        tmp = destino + '.tmp'
        open(tmp, 'wb').write(b)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, destino + '.png'], check=True)
        os.remove(tmp)
        im = Image.open(destino + '.png')
    im = im.convert('RGB')
    if max(im.size) > 2600:
        im.thumbnail((2600, 2600), Image.LANCZOS)
    im.save(destino + '.png')
    return im.size


_ses = None


def huella(ruta):
    im = Image.open(ruta).convert('L').resize((9, 8))
    a = list(im.getdata())
    return [a[r * 9 + c] > a[r * 9 + c + 1] for r in range(8) for c in range(8)]


def foto_repetida(ruta, indice, clave, spec=None):
    """REGLA (CEO): la misma foto bajada de dos sitios distintos sigue siendo la misma (huella de 64 bits)."""
    h = huella(ruta)
    for k, v in list(indice.items()):   # copia: otras piezas escriben el indice a la vez
        otra = os.path.join(MAT, v.get('archivo', ''))
        if k == clave or not otra.endswith('.png') or not os.path.exists(otra) or (spec and (k not in spec or v.get('consulta') != spec[k]['consulta'])):
            continue
        if sum(x != y for x, y in zip(h, huella(otra))) <= 8:
            return k
    return None


def recortar_y_validar(clave):
    """Quita el fondo y dice si el recorte vale. Regla (P2): la figura debe ocupar entre el 3 % y el 85 %
    del cuadro y tocar poco el borde (si toca mucho, la foto no tenia fondo liso y el recorte sale cortado)."""
    global _ses
    import numpy as np
    from rembg import remove, new_session
    if _ses is None:
        _ses = new_session('u2net')
    im = Image.open(os.path.join(MAT, clave + '.png')).convert('RGB')
    o = remove(im, session=_ses)
    a = np.asarray(o.getchannel('A')) > 128
    cubre = a.mean()
    borde = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]).mean()
    if cubre < 0.03 or cubre > 0.85:
        return False, f'cubre {cubre * 100:.0f} %'
    if borde > 0.30:
        return False, f'toca el borde en un {borde * 100:.0f} %'
    o.crop(o.getbbox()).save(os.path.join(MAT, clave + '_rec.png'))
    return True, f'cubre {cubre * 100:.0f} %, borde {borde * 100:.0f} %'


VERIFICAR = '--verificar' in sys.argv
SOLO_VIDEOS = '--solo-videos' in sys.argv
HILOS = int(next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--hilos=')), '6'))
_registro = []


def verificar(im, que):
    """P3: DeepSeek con vision mira la imagen y dice si muestra lo que hace falta (nota 0-10).
    Es el paso que antes hacia yo a ojo (arbol nevado, maniqui...)."""
    import base64, re as _re
    im = im.convert('RGB')
    im.thumbnail((768, 768))
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=85)
    url = 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()
    pregunta = (f'¿Esta imagen muestra claramente: {que}? Contesta SOLO con JSON: '
                '{"encaja": true o false, "nota": 0-10, "motivo": "pocas palabras"}')
    # deepseek-flash PIENSA antes de contestar: con 200 fichas se gastaba todo pensando y devolvia la
    # respuesta vacia (medido: 314 de 386 verificaciones vacias, leidas como «no»). Hace falta margen.
    cuerpo = {'model': 'deepseek-flash', 'max_tokens': 1500, 'messages': [{'role': 'user', 'content': [
        {'type': 'text', 'text': pregunta}, {'type': 'image_url', 'image_url': {'url': url}}]}]}
    r = json.loads(get('https://api.deepseek.com/chat/completions', {'Content-Type': 'application/json',
                       'Authorization': 'Bearer ' + K['DEEPSEEK_API_KEY']}, json.dumps(cuerpo).encode(), plazo=90))
    txt = r['choices'][0]['message']['content']
    m = _re.search(r'\{.*\}', txt, _re.S)
    d = json.loads(m.group(0)) if m else {'encaja': False, 'nota': 0, 'motivo': txt[:60]}
    return bool(d.get('encaja')) and float(d.get('nota', 0)) >= 7, d


def main():
    os.makedirs(MAT, exist_ok=True)
    spec = json.load(open(os.path.join(AQUI, 'material.json'), encoding='utf-8'))
    indice_ruta = os.path.join(MAT, 'indice.json')
    indice = json.load(open(indice_ruta, encoding='utf-8')) if os.path.exists(indice_ruta) else {}
    solo = set(x for x in sys.argv[2:] if not x.startswith('--'))   # las opciones no son claves
    # EN PARALELO (18-11-2026). Antes iba una pieza tras otra: MEDIDO, 41 piezas = 11 min (16 s cada una), casi todo
    # esperando a internet y al verificador. Ahora van HILOS piezas a la vez; el indice y rembg se tocan con cerrojo.
    import threading
    from concurrent.futures import ThreadPoolExecutor
    cerrojo, cerrojo_rembg = threading.Lock(), threading.Lock()
    pendientes = []
    for clave, s in spec.items():
        if solo and clave not in solo:
            continue
        # --solo-videos: las fotos ya las busco CIPHER con su buscador (ver detective.ts); aqui solo los videos de fondo
        if SOLO_VIDEOS and s['fuente'] != 'pexels-video':
            continue
        # se reutiliza solo si la busqueda es la MISMA: la clave (S04_t1) se repite entre versiones del director
        if clave in indice and not solo and indice[clave].get('consulta') == s['consulta']:
            continue
        indice.pop(clave, None)   # lo viejo de esta clave era de otra busqueda: si ahora no se encuentra nada, que falte
        pendientes.append((clave, s))

    def procesar(par):
        clave, s = par
        gen = {'pexels-video': pexels_video, 'pexels-foto': pexels_foto, 'serper': serper}[s['fuente']]
        hecho = False
        reserva = (0.0, None)   # la mejor candidata que no llego a 7: si ninguna llega, se usa esta (nota 4-6)
        try:
            # si se cae internet a mitad (medido: 25 piezas perdidas por «getaddrinfo failed»), se espera y se reintenta
            import time as _t
            candidatos = None
            for espera in (0, 5, 20, 60):
                _t.sleep(espera)
                try:
                    candidatos = list(gen(s['consulta'], True) if s['fuente'] == 'serper' and s.get('persona') else gen(s['consulta']))
                    break
                except Exception as _e:
                    print(clave, 'red caída, reintento en', espera or 5, 's:', type(_e).__name__)
            # REGLA (CEO): la misma foto no se repite en dos sitios del video (la sede salia tres veces igual)
            vigentes = {k2 for k2, v in list(indice.items()) if k2 != clave and k2 in spec and v.get('consulta') == spec[k2]['consulta']}
            usadas = {indice.get(k2, {}).get('url') for k2 in vigentes}
            candidatos = [c for c in (candidatos or []) if c.get('url') not in usadas]
            for i, c in enumerate(candidatos):
                if i < s.get('saltar', 0) or str(c['id']) in [str(x) for x in s.get('rechazar', [])]:
                    continue
                if i >= (8 if s.get('persona') else 5):   # una persona real tiene mas candidatas: el verificador es mas exigente
                    break
                try:
                    ya_visto = False
                    if c['ext'] == 'mp4' and VERIFICAR and s.get('que'):
                        # el video se juzga por su miniatura: se mira ANTES de bajar decenas de megas
                        vale, d = verificar(Image.open(io.BytesIO(get(c['mini']))), s['que'])
                        _registro.append({'clave': clave, 'candidato': str(c['id']), 'que': s['que'], 'vale': vale, **d})
                        if not vale:
                            print(clave, f"verificador: no ({d.get('nota')}) {d.get('motivo', '')[:50]} -> siguiente candidato")
                            if float(d.get('nota', 0)) >= 4 and float(d.get('nota', 0)) > reserva[0]:
                                reserva = (float(d.get('nota', 0)), c)
                            continue
                        print(clave, f"verificador: sí ({d.get('nota')})")
                        ya_visto = True
                    b = get(c['url'], plazo=120)
                    if c['ext'] == 'mp4':
                        open(os.path.join(MAT, clave + '.mp4'), 'wb').write(b)
                        archivo, tam = clave + '.mp4', len(b) // 1024
                    else:
                        tam = guardar_imagen(b, os.path.join(MAT, clave))
                        archivo = clave + '.png'
                        gemela = foto_repetida(os.path.join(MAT, archivo), indice, clave, spec)
                        if gemela:
                            print(clave, f'es la misma foto que {gemela} -> siguiente candidato')
                            continue
                    if s.get('recorte') and c['ext'] != 'mp4':
                        with cerrojo_rembg:
                            bueno, motivo = recortar_y_validar(clave)
                        if not bueno:
                            print(clave, 'recorte rechazado:', motivo, '-> siguiente candidato')
                            continue
                        print(clave, 'recorte bueno:', motivo)
                    if VERIFICAR and s.get('que') and not ya_visto:
                        if c['ext'] == 'mp4':
                            mirar = Image.open(io.BytesIO(get(c['mini'])))
                        elif s.get('recorte'):
                            rec = Image.open(os.path.join(MAT, clave + '_rec.png')).convert('RGBA')
                            mirar = Image.new('RGBA', rec.size, (255, 255, 255, 255))
                            mirar.alpha_composite(rec)
                        else:
                            mirar = Image.open(os.path.join(MAT, clave + '.png'))
                        vale, d = verificar(mirar, s['que'])
                        _registro.append({'clave': clave, 'candidato': str(c['id']), 'que': s['que'], 'vale': vale, **d})
                        if not vale:
                            print(clave, f"verificador: no ({d.get('nota')}) {d.get('motivo', '')[:50]} -> siguiente candidato")
                            if float(d.get('nota', 0)) >= 4 and float(d.get('nota', 0)) > reserva[0]:
                                reserva = (float(d.get('nota', 0)), c)
                            continue
                        print(clave, f"verificador: sí ({d.get('nota')})")
                    with cerrojo:
                        # otra pieza pudo quedarse esta misma foto mientras esta se verificaba: no se repite
                        if any(k2 != clave and v.get('url') == c['url'] for k2, v in indice.items()):
                            print(clave, 'otra pieza ya se quedó esta foto -> siguiente candidato')
                            continue
                        indice[clave] = {'archivo': archivo, 'origen': c['origen'], 'id': c['id'], 'url': c['url'], 'mini': c['mini'], 'consulta': s['consulta']}
                    print(clave, 'ok', archivo, tam, c['origen'])
                    hecho = True
                    break
                except Exception as e:
                    print(clave, 'candidato fallido', type(e).__name__)
        except Exception as e:
            print(clave, 'FALLO busqueda', type(e).__name__, str(e)[:80])
        # REGLA (CEO): una persona real nunca entra con reserva: una foto dudosa puede poner a otra persona en el caso
        if not hecho and reserva[1] is not None and s.get('persona'):
            print(clave, f'sin reserva: es una persona real y la mejor solo saco {reserva[0]:.0f}')
        elif not hecho and reserva[1] is not None:
            c = reserva[1]
            try:
                b = get(c['url'], plazo=120)
                if c['ext'] == 'mp4':
                    open(os.path.join(MAT, clave + '.mp4'), 'wb').write(b)
                    archivo = clave + '.mp4'
                else:
                    guardar_imagen(b, os.path.join(MAT, clave))
                    archivo = clave + '.png'
                    if s.get('recorte'):
                        with cerrojo_rembg:
                            recortar_y_validar(clave)
                with cerrojo:
                    indice[clave] = {'archivo': archivo, 'origen': c['origen'], 'id': c['id'], 'url': c['url'], 'mini': c['mini'], 'reserva': reserva[0], 'consulta': s['consulta']}
                print(clave, f'ok con reserva (nota {reserva[0]:.0f})')
                hecho = True
            except Exception as e:
                print(clave, 'reserva fallida', type(e).__name__)
        if not hecho:
            print(clave, 'SIN MATERIAL')
        with cerrojo:
            json.dump(indice, open(indice_ruta, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            if _registro:
                json.dump(list(_registro), open(os.path.join(AQUI, 'revision', 'verificacion.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    with ThreadPoolExecutor(max_workers=HILOS) as pool:
        list(pool.map(procesar, pendientes))
    # recortes
    for clave, s in spec.items():
        if s.get('recorte') and clave in indice and not os.path.exists(os.path.join(MAT, clave + '_rec.png')):
            from rembg import remove, new_session
            im = Image.open(os.path.join(MAT, indice[clave]['archivo'])).convert('RGB')
            o = remove(im, session=new_session('u2net'))
            o.crop(o.getbbox()).save(os.path.join(MAT, clave + '_rec.png'))
            print(clave, 'recortado')
    # hoja de revision
    f = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 15)
    claves = [k for k in spec if k in indice]
    hoja = Image.new('RGB', (320 * 6, 200 * ((len(claves) + 5) // 6)), (30, 30, 30))
    for i, k in enumerate(claves):
        ruta = os.path.join(MAT, indice[k]['archivo'])
        try:
            if ruta.endswith('.mp4'):
                p = subprocess.run(['ffmpeg', '-v', 'error', '-ss', '2', '-i', ruta, '-frames:v', '1', '-vf', 'scale=320:180',
                                    '-f', 'image2pipe', '-vcodec', 'png', '-'], capture_output=True)
                im = Image.open(io.BytesIO(p.stdout)).convert('RGB')
            else:
                r = os.path.join(MAT, k + '_rec.png')
                im = Image.open(r if os.path.exists(r) else ruta).convert('RGBA')
                fondo = Image.new('RGBA', im.size, (255, 0, 255, 255))
                fondo.alpha_composite(im)
                im = fondo.convert('RGB')
                im.thumbnail((320, 180))
        except Exception:
            im = Image.new('RGB', (320, 180), (90, 0, 0))
        hoja.paste(im, ((i % 6) * 320, (i // 6) * 200))
        ImageDraw.Draw(hoja).text(((i % 6) * 320 + 4, (i // 6) * 200 + 182), k + '  ' + indice[k]['origen'][:22], font=f, fill=(255, 255, 0))
    hoja.save(os.path.join(AQUI, 'revision', 'material.jpg'), quality=82)


if __name__ == '__main__':
    main()
