# DETECTIVE COMO ESTILO DE MOTION (18-11-2026). De un acta del director de CIPHER a un clip por escena.
#
# Lo que entra es lo mismo que recibe Motion «objetos»: el acta (`visuals-attempt.json`) con el texto, el
# titular, los rotulos y las fotos ya verificadas de cada escena (las de `scenes/<id>.json`, junto al acta).
# Lo que sale es un mp4 por escena, con la duracion EXACTA de su hueco en fotogramas, y `manifiesto-detective.json`.
#
# NO busca nada nuevo ni pregunta a la IA: usa las fotos que CIPHER ya miro y elige la receta por reglas del
# codigo (fotos que hay, cifra o año en la voz, pregunta...). Asi no cuesta dinero y tarda solo lo que se dibuja.
# Cada escena va SUELTA (corte seco a cada lado): la mezcla la coloca entre clips de otras fuentes.
#
# 19-11-2026 · «MOTION DETECTIVE TIENE SUS ESCENAS, DEBE ESTAR SEPARADO» (John). Con --todas dibuja TODAS las
# escenas, tambien las que no tienen foto (con los planos de papel, bandas y laminas de recetas2.py): asi el
# estilo Detective no se mezcla con Objetos. Sin --todas (Automatico) solo ofrece las que tienen foto.
#
#   python motion_detective.py --acta=<visuals-attempt.json> --estado=<project-state.json> --destino=<carpeta>
#                              [--formato=vertical] [--escenas=0,1,2] [--todas]
import os, sys, json, re, shutil, hashlib, subprocess, unicodedata

CODIGO = os.path.dirname(os.path.abspath(__file__))
arg = lambda n, d='': next((a.split('=', 1)[1] for a in sys.argv if a.startswith(f'--{n}=')), d)
ACTA, ESTADO, DESTINO = arg('acta'), arg('estado'), arg('destino')
FORMATO = arg('formato', 'horizontal')
SOLO = [x for x in arg('escenas').split(',') if x]
TODAS = '--todas' in sys.argv
if not (ACTA and ESTADO and DESTINO):
    raise SystemExit('ERROR: faltan --acta=, --estado= o --destino=')
os.makedirs(os.path.join(DESTINO, 'material'), exist_ok=True)
os.makedirs(os.path.join(DESTINO, 'revision'), exist_ok=True)
# el director del estilo se importa para usar SUS recetas y sus posiciones (las mismas del Detective entero)
sys.argv += [f'--proyecto={DESTINO}', f'--formato={FORMATO}']
sys.path.insert(0, CODIGO)
import director_auto as D
import iconos as IC
R2 = D.R2
NUEVOS = D.RECETAS_2          # los planos de los videos de referencia (vacio en horizontal: aun no estan adaptados)

FPS = 30
SENSIBLE = D.SENSIBLE


def norm(s):
    return D.norm(s)


def avisa(*x):
    print(*x, flush=True)


# ------------------------------------------------------------------ lo que trae CIPHER
acta = json.load(open(ACTA, encoding='utf-8'))
estado = json.load(open(ESTADO, encoding='utf-8'))
dir_acta = os.path.dirname(os.path.abspath(ACTA))
segs = {str(s['id']): s for s in acta.get('segments') or []}
decs = {str(s['id']): s for s in acta.get('decisions') or []}
estr = acta.get('structuredScenes') or []

# las palabras de la voz con su tiempo (las de Whisper al generar la voz): para que el rotulo salga cuando se dice
# (si el proyecto va con el audio original y no hay voz nueva, las de su transcripcion)
def _palabras(clave):
    return [(w.get('word', w.get('text', '')).strip(), float(w['start'])) for sg in estado.get(clave) or []
            for w in (sg.get('words') or []) if 'start' in w]
palabras = _palabras('newAudioSegments') or _palabras('transcriptSegments')
json.dump({'segments': [{'words': [{'word': w, 'start': t, 'end': t + 0.2} for w, t in palabras]}]},
          open(os.path.join(DESTINO, 'transcripcion.json'), 'w', encoding='utf-8'), ensure_ascii=False)


_externas = None


def fotos_de(sid):
    """Las fotos que CIPHER ya puso y verifico en la escena (sin repetir). Salen de dos sitios: las que
    coloco en su plantilla (`scenes/<id>.json`) y las que busco y verifico aunque la plantilla no tuviera
    hueco (`structuredScenes[].imagenesExternas`, fichero `externas/<sha256>.*`: es lo que usa el mapa)."""
    global _externas
    out = []
    ruta = os.path.join(dir_acta, 'scenes', f'{sid}.json')
    if os.path.exists(ruta):
        for sc in json.load(open(ruta, encoding='utf-8')).get('scenes') or []:
            im = sc.get('images') or {}
            for v in (im.values() if isinstance(im, dict) else im):
                if isinstance(v, str) and v and not v.startswith('assets/') and not os.path.basename(v).startswith('icono-'):
                    p = os.path.normpath(os.path.join(dir_acta, v))
                    if os.path.exists(p) and p not in out:
                        out.append(p)
    if _externas is None:
        carpeta = os.path.join(dir_acta, 'externas')
        _externas = os.listdir(carpeta) if os.path.isdir(carpeta) else []
    sc = next((x for x in estr if str(x.get('id')) == str(sid)), {})
    for im in sc.get('imagenesExternas') or []:
        sha = str(im.get('sha256') or '')
        f = next((f for f in _externas if sha and f.startswith(sha + '.')), None)
        if f:
            p = os.path.normpath(os.path.join(dir_acta, 'externas', f))
            if p not in out:
                out.append(p)
    return out


indice = {}


def poner_material(clave, ruta):
    """Copia la foto al material del estilo como PNG (algunas llegan en webp/avif con nombre .jpg)."""
    dst = os.path.join(DESTINO, 'material', clave + '.png')
    if not os.path.exists(dst):
        try:
            from PIL import Image
            Image.open(ruta).convert('RGB').save(dst)
        except Exception:
            r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', ruta, '-frames:v', '1', dst])
            if r.returncode != 0 or not os.path.exists(dst):
                return False
    indice[clave] = {'archivo': clave + '.png', 'origen': 'cipher', 'de': ruta}
    return True


# ------------------------------------------------------------------ lo que la frase dice (sin IA: por reglas)
NUMERO = re.compile(r'(?<![\w.])(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)(\s*%|\s+(?:mil\s+millones|millones|mil|años|por\s+ciento|dólares|personas))?', re.I)
EN_LETRA = {'dos': 2, 'tres': 3, 'cuatro': 4, 'cinco': 5, 'seis': 6, 'siete': 7, 'ocho': 8, 'nueve': 9, 'diez': 10, 'once': 11, 'doce': 12,
            'trece': 13, 'catorce': 14, 'quince': 15, 'veinte': 20, 'treinta': 30}
N_PAL = r'(\d{1,2}|' + '|'.join(EN_LETRA) + r')'
PAPELES = r'(contratos|documentos|leyes|denuncias|demandas|informes|cartas|papeles|expedientes|facturas|permisos|licencias|acuerdos|tratados|decretos|sentencias|juicios|multas|órdenes|ordenes|recibos|cheques|actas|firmas)'
DE_PAPEL = re.compile(r'contrat|acuerd|firm[aóo]|\bley\b|decret|document|informe|papel|tratad|resoluci|\bcarta\b|\borden\b|sentenci|demand|denunci|expedient', re.I)
DE_EXIGIR = re.compile(r'exig|oblig|\bdebe[n]?\b|requisit|condicion|tiene[n]? que|hay que', re.I)
DE_ORDEN = re.compile(r'\bprimero\b|\bluego\b|\bdespués\b|\bdespues\b|\bal final\b|\bsegundo\b|\btercero\b|\bpaso a paso\b', re.I)
PERIODO = re.compile(r'\b(?:cada|al|por)\s+(mes|año|semana|d[ií]a)\b|\b(mensual|anual|semanal|diari[oa])', re.I)
SUBE = re.compile(r'\bpas[óo] de\s+(.{3,28}?)\s+a\s+(.{3,28}?)(?:[.,;]|$)|\bde\s+(\w+(?:\s\w+)?)\s+a\s+(\w+(?:\s\w+)?)\s+en\s', re.I)
SIN_UNIDAD = {'que', 'con', 'por', 'para', 'los', 'las', 'una', 'uno', 'del', 'este', 'esta', 'estos', 'estas', 'mas', 'menos', 'y', 'ya', 'son', 'fue',
              'eran', 'hay', 'han', 'cada', 'entre', 'sobre', 'desde', 'hasta', 'cuando', 'como', 'pero', 'porque', 'segun', 'tras', 'sin'}
MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre'

# REGLAS QUE SALIERON DE LA REVISION CON VIDEOS REALES (19-11-2026: 5.358 escenas de 186 videos guardados).
# 1 · EL DINERO ES DINERO CUANDO LA VOZ LO DICE JUNTO A LA CIFRA (un «$» o una moneda). «Millones» solo no lo es:
#     «2 millones de personas» salia con un monton de billetes.
DINERO = re.compile(r'\$|€|\b(?:d[oó]lares|euros|pesos|soles|bol[ií]vares|libras|yenes|yuanes|rublos|usd)\b', re.I)
# 2 · LA UNIDAD DE UNA CIFRA ES UNA UNIDAD, no la palabra que venga detras («magnitud 20 sacude» daba «20 SACUDE»).
#     Vale si es una unidad conocida o si el director escribio esa misma pareja («24 horas») en su titular,
#     sus etiquetas o su pie, y es un plural. Si no, la cifra va sola: mejor sin unidad que con una equivocada.
UNIDADES = {norm(w) for w in """segundo segundos minuto minutos hora horas dia dias semana semanas mes meses año años decada decadas
siglo siglos persona personas muertos muertes heridos victimas niños niñas mujeres hombres jovenes adultos trabajadores empleados
soldados habitantes votantes usuarios clientes seguidores suscriptores alumnos estudiantes pacientes casos veces paises ciudades
empresas puntos votos pasos niveles reglas leyes razones errores cosas señales habitos palabras capitulos videos libros paginas
preguntas metro metros kilometro kilometros km centimetros milimetros milla millas grado grados litro litros kilo kilos kilogramos
gramos tonelada toneladas hectareas vatios dolares euros pesos soles idiomas medallas records titulos goles partidos empleos
acciones cuentas correos mails mensajes llamadas maquinas skills conectores herramientas protones neutrones electrones atomos
celulas neuronas genes especies planetas estrellas galaxias""".split()}


def es_unidad(palabra, numero, del_director):
    n = norm(palabra)
    if n in UNIDADES or n in MESES.split('|'):
        return True
    if not n.endswith('s') or n in COLA:      # lo que el director confirma tiene que ser un plural («9 RECORDS»), no «1 DEL»
        return False
    ws, num = [norm(w) for w in del_director.split()], norm(numero)
    for i, w in enumerate(ws):
        if w == num:
            sig = [x for x in ws[i + 1:i + 3] if x != 'de']
            if sig and sig[0] == n:
                return True
    return False


# 3 · SIN TITULAR DEL DIRECTOR, las primeras palabras de la voz, pero sin dejar la frase colgando de un «de», un «y»
#     o un «tu» («SERAS EL PERSONAJE PRINCIPAL EN TU»).
COLA = {norm(w) for w in """de del la el los las un una unos unas y e o u a al en con por para que su sus tu tus mi mis se lo le les
no ni es son fue como mas pero si ya muy sin sobre entre hasta desde cuando donde porque""".split()}


def titular_de_la_voz(texto):
    return ' '.join(D.sin_cola([' '.join(texto.split()[:6])], COLA))


# 4 · UNA ETIQUETA NO ACABA EN COMA NI EN DOS PUNTOS (salian asi en los sellos: «IGUALDAD,», «MILAGROS:»).
def limpia_etq(x):
    e = str(x).upper().strip().rstrip(',;:').strip()
    return e[:-1] if e.endswith('.') and e.count('.') == 1 else e


def numero_de(txt):
    t = str(txt).lower()
    return int(t) if t.isdigit() else EN_LETRA.get(t)


def lineas_de(titulo, texto):
    base = (titulo or '').strip() or titular_de_la_voz(texto)
    base = re.sub(r'\s+', ' ', base.replace('\n', ' ')).upper()
    if D.VERTICAL:
        return D.partir_para_vertical([base])
    return D.partir_para_vertical([base], 24, 3)


def clave_de(lineas, etiquetas):
    ws = [w for l in lineas for w in l.split()]
    eti = {norm(x) for e in etiquetas for x in e.split()}
    for w in ws:
        if norm(w) in eti and len(norm(w)) > 3:
            return [w]
    largas = sorted(ws, key=lambda w: -len(norm(w)))
    return largas[:1] if largas and len(norm(largas[0])) >= 5 else []


def es_nombre(etiqueta, texto):
    """La etiqueta es un nombre propio: unas siglas, o una palabra que la voz dice con mayuscula en medio de la frase."""
    e = str(etiqueta or '').strip()
    if not e:
        return False
    if len(e) <= 4 and e.isupper() and ' ' not in e and norm(e) in [norm(w) for w in texto.split()]:
        return True
    ws = texto.split()
    propias = {norm(w) for i, w in enumerate(ws) if w[:1].isupper() and i > 0 and not re.search(r'[.?!]$', ws[i - 1])}
    return any(norm(x) in propias for x in e.split())


from collections import Counter
USOS = Counter()      # cuantas veces se ha usado cada receta en este video: para repartir
PESO = {'tablero': 3.0, 'familia': 1.5, 'cargo': 1.5, 'promesa': 1.3, 'tarjeta': 0.35, 'tiras': 0.35, 'enlace': 0.5, 'frase': 0.8, 'rotulo': 0.8}
todas_las_fotos = []  # las fotos de todo el video (para el tablero entero del remate)


LASTRE = {'tarjeta': 3, 'tiras': 3, 'enlace': 1}     # salen los ultimos: solo cuando los demas ya se han usado mas


def menos_usada(puede, previa):
    """De las recetas que la escena puede llevar, la que MENOS ha salido en este video (nunca la de la escena anterior)."""
    return min(puede, key=lambda x: (x == previa, (USOS[x] + LASTRE.get(x, 0)) / PESO.get(x, 1.0), puede.index(x)))


def decidir(i, sid, texto, dec, fotos, previa, dur, ultima):
    titulo = dec.get('onScreenTitle') or ''
    etiquetas = [limpia_etq(x) for x in (dec.get('onScreenLabels') or []) if limpia_etq(x)]
    lineas = lineas_de(titulo, texto)
    ics = dec.get('icons') or {}
    iconos = [x for x in (list(ics.values()) if isinstance(ics, dict) else list(ics)) if IC.existe(x)]
    d = {'lineas': lineas, 'clave': clave_de(lineas, etiquetas), 'recortes': [], 'etiquetas': etiquetas, 'iconos': iconos,
         'nota': str(dec.get('onScreenCaption') or '').strip(), 'sensible': bool(SENSIBLE.search(texto))}
    n = len(fotos)
    nu = bool(NUEVOS)
    ne = len(etiquetas)
    todo = texto + ' ' + titulo
    num = NUMERO.search(texto)
    anio = re.search(r'\b(1[5-9]\d\d|20\d\d)\b', texto)
    if anio:
        # REGLA (19-11, revision con videos reales): DETRAS DE UN AÑO NO VA UNA UNIDAD. «dejo 1655 muertos» salia con
        # el plano del año y un «1655» gigante.
        tras = re.match(r'\s+(?:de\s+)?([a-záéíóúüñ]+)', texto[anio.end():], re.I)
        if tras and norm(tras.group(1)) in UNIDADES:
            anio = None
    dias = re.search(r'\b' + N_PAL + r'\s+d[ií]as\b', texto, re.I)
    dinero = bool(num and DINERO.search(texto[max(0, num.start() - 14):num.end() + 44]))
    cuenta = re.search(r'\b' + N_PAL + r'\s+' + PAPELES + r'\b', texto, re.I)
    periodo = PERIODO.search(texto)
    sube = SUBE.search(texto)
    pregunta = '?' in todo or '¿' in todo
    corta = dur < 1.3
    pocas = len(' '.join(lineas).split()) <= 3
    puede = []
    if dias and numero_de(dias.group(1)) and 2 <= numero_de(dias.group(1)) <= 31 and (n or TODAS):
        nd = numero_de(dias.group(1))
        puede = (['plazo'] if nu and nd <= 15 else []) + ['calendario']
        d['cifra'] = {'valor': nd, 'sufijo': ' DÍAS', 'palabra': dias.group(1)}
        fecha = re.search(r'\b(\d{1,2})\s+de\s+(' + MESES + r')', texto, re.I)
        if fecha:
            d['dia0'], d['mes'] = int(fecha.group(1)), fecha.group(2).upper()
    elif anio and n:
        puede = ['anio'] + (['hemeroteca'] if nu else [])
        d['anio'] = anio.group(1)
    elif nu and cuenta and 2 <= numero_de(cuenta.group(1)) <= 9:
        puede = ['papeles']
        d['cuenta'] = {'n': numero_de(cuenta.group(1)), 'que': cuenta.group(2).upper()}
    elif num and not anio:
        v = float(num.group(1).replace('.', '').replace(',', '.')) if re.search(r'[.,]\d{3}', num.group(1)) else float(num.group(1).replace(',', '.'))
        suf = (num.group(2) or '').strip().upper()
        suf = {'POR CIENTO': ' %', '%': ' %'}.get(suf, (' ' + suf) if suf else '')
        resto = texto[num.end():]
        m_un = re.match(r'\s+(de\s+)?([a-záéíóúüñ]{3,})', resto, re.I)
        if m_un and norm(m_un.group(2)) not in SIN_UNIDAD and es_unidad(m_un.group(2), num.group(1), ' '.join([titulo] + etiquetas + [d['nota']])) and (not suf or 'MILL' in suf or suf == ' MIL'):
            suf = (suf + ' ' + ((m_un.group(1) or '') + m_un.group(2)).upper()).rstrip()
            suf = ' ' + suf.strip()
        if 0 < v < 100000:
            d['cifra'] = {'valor': v, 'sufijo': suf, 'palabra': num.group(1), 'prefijo': '$' if dinero else ''}
            if n:
                puede += ['cifra'] + (['monton'] if dinero else [])
            if nu:
                puede += ['pagos'] if periodo else ['cuenta']
                if v == int(v) and v <= 12 and not suf.strip() and len(todas_las_fotos) >= 3 and not d['sensible'] and dur >= 1.6:
                    puede.insert(0, 'cero')      # una cuenta pequeña y suelta: el numero gigante sobre el tablero entero
            if periodo:
                d['periodo'] = (periodo.group(1) or {'mensual': 'mes', 'anual': 'año', 'semanal': 'semana'}.get((periodo.group(2) or '').lower(), 'dia')).lower()
                d['dinero'] = bool(dinero)
    if not puede and nu and sube and not corta:
        a, b = (sube.group(1), sube.group(2)) if sube.group(1) else (sube.group(3), sube.group(4))
        puede = ['ascenso']
        d['marcas'] = [a.strip().upper(), b.strip().upper()]
    if not puede and pregunta:
        puede = (['pregunta'] if n else []) + (['duda', 'incognita', 'bandas'] + ([] if corta else ['portada']) if nu else []) + ([] if n or nu else ['tarjeta'])
    if not puede and ultima and nu and len(todas_las_fotos) >= 3 and not d['sensible'] and dur >= 1.6:
        puede = ['remate']
    if not puede:
        puede = generales(n, ne, nu, corta, pocas, dur, todo, texto, etiquetas, iconos, d, lineas)
    def le_falta(x):
        nf = len(todas_las_fotos) if x in ('remate', 'cero') else n       # el remate y el numero sobre el tablero llevan las fotos de todo el video
        return R2.falta(x, dict(d, tarjetas=[{}] * nf), nf) if x in NUEVOS else ''
    # REGLA (19-11, revision con videos reales): NUNCA EL MISMO PLANO DOS VECES SEGUIDAS. Si la frase solo admite el
    # de la escena anterior (dos cifras seguidas sin foto), se abre a los planos normales de la escena.
    if puede and all(x == previa for x in puede):
        puede = puede + [x for x in generales(n, ne, nu, corta, pocas, dur, todo, texto, etiquetas, iconos, d, lineas) if x != previa and not le_falta(x)]
    r = menos_usada(puede, previa)
    if le_falta(r):      # por si a la elegida le falta algo que no se miro arriba
        puede = [x for x in puede if not le_falta(x)]
        if not puede:
            puede = [x for x in generales(n, ne, nu, corta, pocas, dur, todo, texto, etiquetas, iconos, d, lineas) if not le_falta(x)] or ['tarjeta']
        r = menos_usada(puede, previa)
    if r == 'tiras' and len(lineas) > 3:
        r = 'tarjeta'
    return terminar(r, d, n, ne, etiquetas)


# REGLA (20-11-2026): UNA CITA O UN MENSAJE PUBLICADO, SOLO CON PALABRAS QUE ALGUIEN DIJO O ESCRIBIO. Aqui no hay
# ninguna: solo el pie que redacto el director de CIPHER y la narracion. Los planos `desmentido` (cita entre comillas
# con su autor) y `publicado` (tarjeta de mensaje de red social) enseñaban ese pie como si alguien lo hubiera dicho
# o publicado, y con el nombre de una etiqueta debajo: en Motion NO se ofrecen. Siguen en el Detective entero, donde
# el director pone en la cita palabras de la voz y el codigo lo comprueba.


def delante(puede, propios):
    """REGLA (20-11, revision con videos reales): EL PLANO QUE LA FRASE PIDE VA EL PRIMERO. Un plano que solo se ofrece
    cuando la frase habla de lo suyo (un papel firmado, algo publicado, una exigencia, unos pasos) pasa delante de
    los genericos: a igualdad de usos gana el. Despues rota como todos (`menos_usada`)."""
    suyos = [x for x in propios if x in puede]
    return suyos + [x for x in puede if x not in suyos]


def generales(n, ne, nu, corta, pocas, dur, todo, texto, etiquetas, iconos, d, lineas):
    """Los planos que una escena puede llevar por sus fotos, etiquetas e iconos cuando la frase no pide uno propio."""
    puede = []
    if corta and not n:
        # MUY CORTA Y SIN FOTO («No es asi.», «Puede ser.»): un solo golpe, que de tiempo a leerlo
        puede = (['golpe', 'veredicto', 'bandas', 'portada'] if nu else []) + ['tarjeta']
        if not pocas and 'golpe' in puede:
            puede.remove('golpe'); puede.remove('veredicto')
        return puede
    if n >= 1:
        # CON FOTO. Se elige la que MENOS se haya usado en este video de las que la escena puede llevar (18-11:
        # antes eran el tablero o tres fondos, y 13 de 24 escenas salian con el mismo tablero).
        if n >= 2:
            puede.append('tablero')
        if n >= 3:
            puede.append('familia')
        puede += ['frase', 'tele', 'rotulo', 'hoja', 'pincel']
        if ne:
            puede.append('sello')
        if ne >= 2:
            puede.append('registro')
        if nu:
            puede += ['promesa', 'archivo']
            if ne:
                puede += ['cargo', 'senalado', 'sede', 'prueba', 'cartel', 'declaracion']
            if ne >= 2:
                puede.append('pista')
            if ne and es_nombre(etiquetas[0], texto):
                puede.append('entidad')
            if DE_PAPEL.search(todo):
                puede.append('firmante')
            if n >= 2:
                puede += ['vinculo', 'careo', 'pareja', 'lamina'] + (['firma'] if DE_PAPEL.search(todo) else [])
            if n >= 3:
                puede.append('recuento')
            puede = delante(puede, ('firma', 'firmante'))
            if corta:       # en menos de 1,3 s no da tiempo a leer mas que una foto y una banda
                puede = [x for x in puede if x in ('promesa', 'cargo', 'senalado', 'frase', 'rotulo', 'sede')] or puede
        return puede
    # SIN FOTO (solo con --todas): los planos de papel, bandas y laminas
    if nu:
        puede += ['bandas', 'portada']
        if d['nota']:
            puede.append('apunte')
        if ne >= 2:
            puede += ['nudo', 'partes']
            if DE_EXIGIR.search(todo):
                puede.append('norma')
            if DE_ORDEN.search(todo):
                puede.append('pasos')
            if len(iconos) >= 2:
                puede.append('enlace')
        if ne and es_nombre(etiquetas[0], texto):
            puede.append('entidad')
        if pocas:
            puede += ['veredicto', 'golpe']
    if ne:
        puede.append('carpeta')
        if DE_PAPEL.search(todo):
            puede.append('contrato')
    if ne >= 2:
        puede.append('registro')
    puede += ['tiras' if len(lineas) <= 3 else 'tarjeta', 'tarjeta']
    return delante(puede, ('norma', 'pasos', 'contrato'))


def terminar(r, d, n, ne, etiquetas):
    """Rellena lo que el plano elegido necesita (sus fotos, su sello...) y lo apunta como usado."""
    # las fotos que lleva: tantas como admite el plano
    if r in NUEVOS:
        tope = R2.RECETAS[r]['fotos'][1]
        d['tarjetas'] = [{'en': f'f{k}', 'que': '', 'etiqueta': (etiquetas[k] if k < ne else '')} for k in range(min(n if r not in ('remate', 'cero') else 9, tope))]
    elif r in ('tablero', 'familia'):
        d['tarjetas'] = [{'en': f'f{k}', 'que': '', 'etiqueta': (etiquetas[k] if k < ne else '')} for k in range(min(n, 5 if r == 'familia' else 4))]
    elif r in ('anio', 'calendario', 'registro', 'hoja') and n:
        d['tarjetas'] = [{'en': 'f0', 'que': ''}]
    if r in D.RECETAS_MEDIA + ('monton', 'sello', 'tele'):
        d['fondo'] = {'en': 'f0', 'que': '', 'fuente': 'cipher'}
    if r in ('sello', 'contrato', 'carpeta'):
        d['sello'] = etiquetas[0]
    if r == 'registro':
        d['campos'] = etiquetas[:4]
    d['receta'] = r
    USOS[r] += 1
    return d


# ------------------------------------------------------------------ escenas en el formato del motor
escenas, por_id, previa, sin_foto = [], {}, None, []
mat = {}
validas = [(i, sc) for i, sc in enumerate(estr) if int(sc['endFrame']) > int(sc['startFrame']) and (not SOLO or str(sc['id']) in SOLO)]
for _, sc in validas:
    for f in fotos_de(str(sc['id'])):
        if f not in todas_las_fotos:
            todas_las_fotos.append(f)
HOJAS = ('expediente', 'expediente-carton', 'expediente-azul', 'expediente-mostaza')
previas_mat = []
for pos, (i, sc) in enumerate(validas):
    sid = str(sc['id'])
    f0, f1 = int(sc['startFrame']), int(sc['endFrame'])
    seg, dec = segs.get(sid, {}), decs.get(sid, {})
    texto = seg.get('text', '')
    eid = f'M{i:03d}'
    ini, fin = f0 / FPS, f1 / FPS
    e = {'id': eid, 'inicio': ini, 'fin': fin, 'texto': texto,
         'palabras': [(w, t) for w, t in palabras if ini - 0.2 <= t < fin]}
    if not e['palabras']:
        e['palabras'] = [(w, ini + 0.1 + 0.25 * k) for k, w in enumerate(texto.split())]
    fotos = fotos_de(sid)
    # SIN --todas (Automatico): una escena sin ninguna foto verificada NO se ofrece, y su hueco se lo lleva otra
    # fuente. CON --todas (estilo Detective, 19-11): se dibuja igual, con un plano que no necesita foto.
    if not fotos and not TODAS:
        sin_foto.append(sid)
        continue
    if not fotos:
        sin_foto.append(sid)
    d = decidir(i, sid, texto, dec, fotos, previa, fin - ini, pos == len(validas) - 1)
    d['vecinos'] = previas_mat[-2:]
    previa = d['receta']
    # La piel va con la receta: el corcho para los tableros y una hoja de expediente (cada vez de un color)
    # para los papeles; lo demas, cine, o drama si la frase es dura. Los planos nuevos traen la suya.
    if d['receta'] in ('tablero', 'familia', 'carpeta'):
        piel = 'corcho'
    elif d['receta'] in ('registro', 'hoja', 'calendario', 'contrato') or (d['receta'] in NUEVOS and R2.RECETAS[d['receta']]['grupo'] == 'expediente'):
        piel = HOJAS[sum(USOS[x] for x in USOS if x in ('registro', 'hoja', 'calendario', 'contrato') or (x in NUEVOS and R2.RECETAS[x]['grupo'] == 'expediente')) % len(HOJAS)]
    else:
        piel = 'drama' if SENSIBLE.search(texto) else 'cine'
    esc = D.expandir(e, d, piel, mat)
    R2.apretar(esc)      # en Motion, el plano entero en el primer segundo (la regla esta en recetas2.py)
    # el material que pidio la receta se cubre con las fotos de CIPHER, en orden (fondo y tarjetas); el remate
    # (el tablero entero) lleva tambien las del resto del video
    claves = [k for k in mat if k.startswith(eid + '_') and k not in indice]
    origen = fotos + ([f for f in todas_las_fotos if f not in fotos] if d['receta'] in ('remate', 'cero') else [])
    for k, ruta in zip(sorted(claves, key=lambda k: (not k.endswith('_fondo'), k)), origen):
        if poner_material(k, ruta):
            previas_mat.append(k)
    esc['entrada'] = esc['salida'] = 'corte'
    esc.pop('transicion', None)
    escenas.append(esc)
    por_id[eid] = {'escena': sid, 'frames': f1 - f0, 'receta': d['receta']}

json.dump(indice, open(os.path.join(DESTINO, 'material', 'indice.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
doc = dict(fps=FPS, ancho=D.W, alto=D.H, formato=FORMATO, audio='', duracion=max((e['fin'] for e in escenas), default=0), escenas=escenas)
json.dump(doc, open(os.path.join(DESTINO, 'escenas-MOTION.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
cuenta_recetas = Counter(v['receta'] for v in por_id.values())
avisa('detective:', len(escenas), 'escenas ·', len(cuenta_recetas), 'planos distintos ·', dict(cuenta_recetas),
      '·', len(sin_foto), 'sin foto', '(dibujadas con planos sin foto)' if TODAS else '(no se ofrecen; las cubre otra fuente)')

# ------------------------------------------------------------------ dibujar (cada escena suelta) y manifiesto
p = subprocess.run([sys.executable, '-u', os.path.join(CODIGO, 'motor.py'), f'--proyecto={DESTINO}', '--nombre=MOTION',
                    f'--formato={FORMATO}', '--sin-pegar'], cwd=CODIGO)
if p.returncode != 0:
    raise SystemExit(f'ERROR: el motor termino con codigo {p.returncode}')


def sha(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as f:
        for t in iter(lambda: f.read(1 << 20), b''):
            h.update(t)
    return h.hexdigest()


def fotogramas(ruta):
    r = subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets',
                        '-of', 'csv=p=0', ruta], capture_output=True, text=True)
    return int((r.stdout.strip().strip(',') or '0').split(',')[0] or 0)


clips, faltan = [], []
for e in escenas:
    ruta = os.path.join(DESTINO, 'escenas-MOTION', e['id'] + '.mp4')
    info = por_id[e['id']]
    nf = fotogramas(ruta) if os.path.exists(ruta) else 0
    if nf != info['frames']:
        avisa(f"  aviso {e['id']}: {nf} fotogramas y el hueco pide {info['frames']} -> fuera")
        faltan.append(info['escena'])
        continue
    clips.append({'escena': info['escena'], 'maqueta': 'detective-' + info['receta'], 'ruta': os.path.abspath(ruta),
                  'sha256': sha(ruta), 'fotogramas': nf, 'segundos': nf / FPS})
# `faltan`: escenas que debian tener clip y no lo tienen. Con --todas, quien llama las cubre con Objetos
# para que ninguna escena se quede sin nadie (una fuente que no entrega no para el montaje).
man = {'schemaVersion': 1, 'fps': FPS, 'estilo': 'detective', 'formato': FORMATO, 'todas': TODAS, 'faltan': faltan, 'clips': clips}
tmp = os.path.join(DESTINO, 'manifiesto-detective.json.tmp')
json.dump(man, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
os.replace(tmp, os.path.join(DESTINO, 'manifiesto-detective.json'))
avisa(json.dumps({'clips': len(clips), 'escenas': len(escenas), 'faltan': len(faltan)}))
