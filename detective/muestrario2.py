# MUESTRARIO DE LOS PLANOS DE LOS VIDEOS DE REFERENCIA (recetas2.py): una escena de cada plano, con datos como los
# que llegan de CIPHER (titulo, tres etiquetas, pie, iconos y fotos), dibujada por el motor de verdad. No gasta en IA.
#   python muestrario2.py --proyecto=<carpeta> --fotos=<carpeta con .png> [--solo=promesa,cargo] [--dur=3.2] [--motion]
#   -> <carpeta>/escenas-MUESTRA2/<id>.mp4 y <carpeta>/hoja-<n>.jpg (el final de cada escena, con todo puesto)
import os, sys, json, glob, shutil, subprocess

CODIGO = os.path.dirname(os.path.abspath(__file__))
arg = lambda n, d='': next((a.split('=', 1)[1] for a in sys.argv if a.startswith(f'--{n}=')), d)
PROY, FOTOS = arg('proyecto'), arg('fotos')
SOLO = [x for x in arg('solo').split(',') if x]
DUR = float(arg('dur', '3.2'))
MOTION = '--motion' in sys.argv      # como en Motion: todo en el primer segundo, y la hoja a 1,3 s
os.makedirs(os.path.join(PROY, 'material'), exist_ok=True)
os.makedirs(os.path.join(PROY, 'revision'), exist_ok=True)
sys.argv += ['--formato=vertical']
sys.path.insert(0, CODIGO)
import director_auto as D
R2 = D.R2

E3 = lambda a, b, c: [a, b, c]
CASOS = [
    ('promesa', 1, 'Tres presidentes se reúnen mañana para hablar de una guerra', ['REUNIÓN CUMBRE', 'DE POTENCIAS'], ['CUMBRE'],
     dict(etiquetas=E3('CUMBRE', 'DIPLOMACIA', 'GUERRA'), iconos=['users', 'globe'], nota='Tres mandatarios se reúnen para negociar el conflicto.')),
    ('hemeroteca', 1, 'En 2017 el gobernador decía exactamente lo contrario', ['DECÍA LO', 'CONTRARIO'], ['CONTRARIO'], dict(anio='2017')),
    ('prueba', 1, 'La fiscalía pidió investigarlo por lavado de activos', ['INVESTIGACIÓN', 'EN CURSO'], ['INVESTIGACIÓN'],
     dict(etiquetas=E3('LAVADO DE ACTIVOS', 'FISCALÍA', 'PRUEBAS'))),
    ('senalado', 1, 'El hombre de los chips cae por un escándalo que apunta a China', ['CAÍDA EN LOS', 'MICROCHIPS'], ['CAÍDA'],
     dict(etiquetas=E3('INVESTIGADO', 'NVIDIA · CEO', 'ESCÁNDALO'))),
    ('cargo', 1, 'Lo decidió la Organización Panamericana de la Salud', ['RESOLUCIÓN', 'DE LA OPS'], ['OPS'],
     dict(etiquetas=E3('OPS', 'SALUD', 'DECLARACIÓN'), iconos=['heart-pulse', 'file-check'])),
    ('firmante', 1, 'firmó contrato de asesora del alcalde de Cartagena', ['CONTRATO', 'DE ASESORA'], ['CONTRATO'],
     dict(etiquetas=E3('CONTRATO', 'ALCALDÍA', 'ASESORA'), iconos=['landmark'])),
    ('vinculo', 2, 'Lo dice la cadena NBC y Zelensky lo confirma', ['CONFIRMACIÓN', 'OFICIAL'], ['OFICIAL'],
     dict(etiquetas=E3('ZELENSKY', 'NBC NEWS', 'FUENTES'))),
    ('firma', 2, 'las dos empresas firmaron el acuerdo en secreto', ['ACUERDO', 'EN SECRETO'], ['SECRETO'],
     dict(etiquetas=E3('NVIDIA', 'GOBIERNO', 'ACUERDO'), iconos=['handshake'])),
    ('vecinas', 2, 'La primera esposa es superintendente y su hermano Augusto ya se posesionó', ['LA FAMILIA', 'COLOCADA'], ['COLOCADA'],
     dict(etiquetas=E3('YOLY', 'AUGUSTO', 'SUPERINTENDENCIA'), iconos=['landmark', 'shield-check'])),
    ('recuento', 3, 'En China ya están Trump, Putin y Xi Jinping', ['ENCUENTRO', 'EN PEKÍN'], ['PEKÍN'],
     dict(etiquetas=E3('TRUMP', 'PUTIN', 'XI JINPING'))),
    ('papeles', 1, 'y ella ya tenía otros dos contratos con la gobernación', ['OTROS DOS', 'CONTRATOS'], ['CONTRATOS'],
     dict(cuenta=dict(n=2, que='CONTRATOS'), etiquetas=['GOBERNACIÓN'], iconos=['landmark'])),
    ('plazo', 1, 'catorce días después de la posesión llegó el contrato', ['DESPUÉS DE', 'LA POSESIÓN'], ['POSESIÓN'],
     dict(cifra=dict(valor=14, sufijo=' DÍAS', palabra='catorce'), dia0=7, mes='AGOSTO 2026')),
    ('ascenso', 1, 'en una semana pasó de asistente a vicepresidenta del banco', ['EN UNA SEMANA'], ['SEMANA'],
     dict(marcas=['ASISTENTE', 'VICEPRESIDENTA'])),
    ('cero', 5, '¿cuántos se han ido? Que se sepa ninguno', ['¿CUÁNTOS SE', 'HAN IDO?'], ['IDO'], dict(cifra=dict(valor=0, palabra='ninguno'))),
    ('incognita', 0, '¿Quién se queda ahora con el control de esos chips?', ['¿QUIÉN CONTROLA', 'LOS CHIPS?'], ['CHIPS'], dict(iconos=['cpu'])),
    ('remate', 5, 'Todo en la misma semana y nadie nos está avisando', ['TODO EN LA', 'MISMA SEMANA'], ['SEMANA'], dict()),
    ('careo', 2, 'Tú crees que las guerras se terminan en el campo de batalla', ['EL CAMPO', 'DE BATALLA'], ['BATALLA'],
     dict(etiquetas=E3('COMBATE', 'GUERRA', 'TERRENO'))),
    ('sede', 1, 'se cayó la red secreta de la agencia de seguridad nacional', ['AGENCIA DE', 'SEGURIDAD', 'NACIONAL'], ['SEGURIDAD'],
     dict(etiquetas=E3('NSA', 'INTELIGENCIA', 'SEDE'), iconos=['shield-check', 'server'])),
    ('pista', 1, 'Y se cerró justo con el presidente volando hacia Asia', ['PRESIDENTE', 'EN TRÁNSITO'], ['TRÁNSITO'],
     dict(etiquetas=E3('VUELO', 'ASIA', 'PRESIDENTE'))),
    ('publicado', 1, 'el gobernador escribió que nadie le regaló su casa', ['NADIE LE REGALÓ', 'SU CASA'], ['CASA'],
     dict(nota='Nadie me regaló mi casa, la compré con mi trabajo de veinte años.', etiquetas=['2017'])),
    ('bandas', 0, 'y el país que la sufre no está invitado', ['EL PAÍS QUE', 'LA SUFRE NO', 'ESTÁ INVITADO'], ['INVITADO'],
     dict(etiquetas=['AUSENCIA'], iconos=['user-x'])),
    ('nudo', 0, 'Si se cierra, nada entra y nada sale', ['BLOQUEO TOTAL'], ['TOTAL'],
     dict(etiquetas=E3('BLOQUEO', 'HERMÉTICO', 'SEGURIDAD'), iconos=['lock'])),
    ('enlace', 0, 'Mientras tanto, en Washington se cayó la red secreta', ['APAGÓN EN', 'WASHINGTON'], ['APAGÓN'],
     dict(etiquetas=E3('WASHINGTON', 'RED SECRETA', 'CAÍDA'), iconos=['building', 'wifi-off'])),
    ('golpe', 0, 'No es así.', ['NO ES ASÍ'], [], dict(iconos=['x-circle'])),
    ('pasos', 0, 'primero la fundación, luego la fiduciaria y al final el fondo', ['EL RECORRIDO', 'DE LA PLATA'], ['PLATA'],
     dict(etiquetas=E3('FUNDACIÓN', 'FIDUCIARIA', 'FONDO'))),
    ('lamina', 3, 'era para levantar casas, colegios y hospitales', ['ERA PARA', 'LEVANTAR ESTO'], ['ESTO'],
     dict(etiquetas=['CASAS', 'COLEGIOS', 'HOSPITALES', '18 DE AGOSTO · TERREMOTO'])),
    ('declaracion', 1, 'fue a la televisión con papeles en la mano y nunca los abrió', ['SU RENDICIÓN', 'DE CUENTAS'], ['CUENTAS'],
     dict(etiquetas=E3('PRIMERA DAMA', 'TELEVISIÓN', 'NUNCA LOS ABRIÓ'), nota='Dijo que ahí estaba su rendición de cuentas.')),
    ('norma', 0, 'la ley le exige publicar quién donó, cuánto donó y en qué se gasta', ['SÍ ESTÁ', 'OBLIGADA'], ['OBLIGADA'],
     dict(etiquetas=E3('QUIÉN DONÓ', 'CUÁNTO DONÓ', 'EN QUÉ SE GASTA'))),
    ('cuenta', 0, 'Estados Unidos van más de 5.000 casos este año', ['MÁS DE', '5.000 CASOS'], ['CASOS'],
     dict(cifra=dict(valor=5000, sufijo=' CASOS', palabra='5.000'), etiquetas=E3('EEUU', 'ESTE AÑO', 'SARAMPIÓN'), iconos=['activity'])),
    ('pagos', 0, 'cobra más de 240 millones de pesos al mes', ['COBRA', 'CADA MES'], ['MES'],
     dict(cifra=dict(valor=240, prefijo='$', sufijo=' MILLONES', palabra='240'), periodo='mes', dinero=True, etiquetas=['PLATA PRESTADA'])),
    ('cartel', 1, 'el milagro va a ser ver la primera casa', ['¿DÓNDE ESTÁ', 'LA CASA?'], ['CASA'],
     dict(etiquetas=['SE BUSCA', 'LA PRIMERA CASA'], nota='Ninguna en su informe')),
    ('duda', 1, '¿Y a los damnificados, quién les rinde cuentas?', ['¿Y A LOS', 'DAMNIFICADOS,', 'QUIÉN LES RINDE', 'CUENTAS?'], [],
     dict(etiquetas=['PRIMERA DAMA'])),
    ('apunte', 0, 'Oficialmente fue un mantenimiento de rutina', ['MANTENIMIENTO', 'OFICIAL'], ['RUTINA'],
     dict(etiquetas=E3('VERSIÓN', 'RUTINA', 'TÉCNICO'), nota='La explicación oficial alude a un mantenimiento de rutina.', iconos=['wrench'])),
    ('portada', 0, 'Mientras tanto, en Washington', ['APAGÓN EN', 'WASHINGTON'], ['APAGÓN'],
     dict(etiquetas=E3('WASHINGTON', 'RED SECRETA', 'CAÍDA'), iconos=['building'])),
    ('veredicto', 0, 'Puede ser.', ['PUEDE SER'], [], dict(etiquetas=['HIPÓTESIS', 'ANÁLISIS'])),
    ('archivo', 1, 'Jensen Huang renunció tras admitir una infidelidad', ['RENUNCIA DE', 'JENSEN HUANG'], ['RENUNCIA'],
     dict(etiquetas=E3('JENSEN HUANG', 'RENUNCIA', 'NVIDIA'), nota='El líder de los microchips deja su puesto tras una renuncia inesperada.')),
    ('pareja', 2, 'la fundación la montó un mes antes de que el esposo se posesionara', ['LA FUNDACIÓN'], ['FUNDACIÓN'],
     dict(etiquetas=E3('ANA LUCÍA', 'EL ESPOSO', 'UN MES ANTES'))),
    ('desmentido', 0, 'el gerente reconoció que no tenían ni manual de contratación', ['NO TENÍAMOS', 'LAS HERRAMIENTAS'], ['HERRAMIENTAS'],
     dict(nota='No teníamos las herramientas.', etiquetas=E3('FONDO MILAGRO', 'EL GERENTE', 'MANUAL'), iconos=['landmark'])),
    ('partes', 0, 'Tres potencias deciden una guerra sin el país que la sufre', ['NEGOCIACIÓN', 'SIN EL AFECTADO'], ['AFECTADO'],
     dict(etiquetas=E3('POTENCIAS', 'GUERRA', 'REUNIÓN'), iconos=['users', 'swords', 'handshake'], nota='Tres potencias deciden sobre un conflicto sin su víctima.')),
    ('entidad', 1, 'Su empresa Nvidia fabrica casi todos los chips de la inteligencia artificial', ['DOMINIO', 'DE LA IA'], ['IA'],
     dict(etiquetas=E3('NVIDIA', 'CHIPS', 'INTELIGENCIA'), iconos=['cpu', 'zap'])),
]

pool = sorted(p for p in glob.glob(os.path.join(FOTOS, '*.png')) if not p.endswith('_rec.png'))
indice, mat, E, nombres = {}, {}, [], []
previas = []
k_foto = 0
for i, (receta, nf, texto, lineas, clave, extra) in enumerate(CASOS):
    if SOLO and receta not in SOLO:
        continue
    if receta not in R2.RECETAS:
        print('  no existe el plano', receta)
        continue
    ini = round(len(E) * DUR, 3)
    ws = texto.split()
    e = {'id': 'Q' + R2.RECETAS[receta]['cod'][1:3], 'inicio': ini, 'fin': round(ini + DUR, 3), 'texto': texto,
         'palabras': [(w, round(ini + 0.25 + j * (DUR - 1.1) / max(1, len(ws) - 1), 3)) for j, w in enumerate(ws)]}
    d = dict(extra, receta=receta, lineas=lineas, clave=clave, recortes=[], vecinos=previas[-2:],
             tarjetas=[{'en': f'f{j}', 'que': '', 'etiqueta': ''} for j in range(nf)])
    motivo = R2.falta(receta, d, nf)
    if motivo:
        print(f'  OJO {receta}: {motivo}')
    antes = set(mat)
    esc = D.expandir(e, d, 'corcho' if R2.RECETAS[receta]['grupo'] == 'corcho' else 'cine', mat)
    for clave_m in [m for m in mat if m not in antes]:
        shutil.copyfile(pool[k_foto % len(pool)], os.path.join(PROY, 'material', clave_m + '.png'))
        indice[clave_m] = {'archivo': clave_m + '.png', 'origen': 'muestra'}
        previas.append(clave_m)
        k_foto += 1
    esc['entrada'] = esc['salida'] = 'corte'
    if MOTION:
        R2.apretar(esc)
    E.append(esc)
    nombres.append(R2.RECETAS[receta]['cod'])
json.dump(indice, open(os.path.join(PROY, 'material', 'indice.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump({'segments': [{'words': [{'word': 'x', 'start': 0, 'end': 0.2}]}]}, open(os.path.join(PROY, 'transcripcion.json'), 'w', encoding='utf-8'))
doc = dict(fps=30, ancho=D.W, alto=D.H, formato='vertical', audio='', duracion=E[-1]['fin'], escenas=E)
json.dump(doc, open(os.path.join(PROY, 'escenas-MUESTRA2.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(E), 'escenas ·', len(mat), 'piezas de material')
r = subprocess.run([sys.executable, '-u', os.path.join(CODIGO, 'motor.py'), f'--proyecto={PROY}', '--nombre=MUESTRA2', '--formato=vertical', '--sin-pegar'], cwd=CODIGO)
if r.returncode != 0:
    sys.exit(r.returncode)

# la hoja: el final de cada escena (todo puesto), con su nombre y las bandas de la app pintadas
from PIL import Image, ImageDraw, ImageFont
fo = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 22)
AN, AL, COLS = 300, 533, 7
celdas = []
for esc, nombre in zip(E, nombres):
    ruta = os.path.join(PROY, 'escenas-MUESTRA2', esc['id'] + '.mp4')
    png = os.path.join(PROY, 'revision', esc['id'] + '.png')
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + (['-ss', '1.3'] if MOTION else ['-sseof', '-0.12']) + ['-i', ruta, '-frames:v', '1', '-update', '1', png])
    if not os.path.exists(png):
        continue
    im = Image.open(png).convert('RGB')
    velo = Image.new('RGBA', im.size, (0, 0, 0, 0))
    dv = ImageDraw.Draw(velo)
    for caja in ((0, 0, 1080, 170), (0, 1500, 1080, 1920), (930, 170, 1080, 1500), (0, 170, 65, 1500)):
        dv.rectangle(caja, fill=(255, 0, 0, 46))
    im = Image.alpha_composite(im.convert('RGBA'), velo).convert('RGB').resize((AN, AL), Image.LANCZOS)
    ImageDraw.Draw(im).rectangle([0, 0, AN, 26], fill=(0, 0, 0))
    ImageDraw.Draw(im).text((4, 1), nombre[:26], font=fo, fill=(255, 230, 0))
    celdas.append(im)
for h in range(0, len(celdas), COLS * 2):
    trozo = celdas[h:h + COLS * 2]
    filas = (len(trozo) + COLS - 1) // COLS
    hoja = Image.new('RGB', (AN * COLS, AL * filas), (20, 20, 20))
    for j, im in enumerate(trozo):
        hoja.paste(im, ((j % COLS) * AN, (j // COLS) * AL))
    salida = os.path.join(PROY, f'hoja-{h // (COLS * 2) + 1}.jpg')
    hoja.save(salida, quality=88)
    print('hoja', salida)
