# MUESTRARIO DE LOS PLANOS NUEVOS: una escena de cada receta nueva, pasada por el director de verdad
# (validar + expandir) y dibujada por el motor. Sirve para mirar cómo queda cada plano sin gastar en IA.
#   python muestrario.py --proyecto=<carpeta> --fotos=<carpeta con .png> [--formato=vertical]
import os, sys, json, glob, shutil, subprocess

CODIGO = os.path.dirname(os.path.abspath(__file__))
arg = lambda n, d='': next((a.split('=', 1)[1] for a in sys.argv if a.startswith(f'--{n}=')), d)
PROY, FOTOS, FORMATO = arg('proyecto'), arg('fotos'), arg('formato', 'horizontal')
os.makedirs(os.path.join(PROY, 'material'), exist_ok=True)
os.makedirs(os.path.join(PROY, 'revision'), exist_ok=True)
sys.path.insert(0, CODIGO)
import director_auto as D

DUR = 3.4
CASOS = [
    ('familia', 'corcho', 'la hermana la prima la ex esposa y el cuñado del presidente ya tienen puesto',
     dict(lineas=['YA TIENEN PUESTO'], clave=['PUESTO'], tarjetas=[
         dict(en='president portrait', etiqueta='presidente', persona=False), dict(en='woman portrait', etiqueta='hermana'),
         dict(en='woman smiling', etiqueta='prima'), dict(en='woman office', etiqueta='esposa'), dict(en='man suit', etiqueta='cuñado')])),
    ('ficha', 'corcho', 'maría valverde la prima de la primera dama entra al banco',
     dict(lineas=['ENTRA AL BANCO'], clave=['BANCO'], cargo='prima de la primera dama', tarjetas=[dict(en='woman portrait', etiqueta='valverde')])),
    ('contrato', 'expediente', 'firmó un contrato con el estado por tres mil millones',
     dict(lineas=['UN CONTRATO', 'CON EL ESTADO'], clave=['CONTRATO'], sello='con el estado')),
    ('carpeta', 'corcho', 'la fiscalía pidió investigarlo por lavado de activos',
     dict(lineas=['LA FISCALÍA PIDIÓ', 'INVESTIGARLO'], clave=['FISCALÍA'], sello='lavado de activos')),
    ('sello', 'cine', 'el proyecto fue aprobado sin ninguna pregunta',
     dict(lineas=['SIN NINGUNA', 'PREGUNTA'], clave=['PREGUNTA'], sello='aprobado', fondo=dict(en='congress building', que='un edificio oficial'))),
    ('mensaje', 'cine', 'el gobernador escribió que nadie le regaló su casa',
     dict(lineas=['NADIE LE REGALÓ', 'SU CASA'], clave=['CASA'], autor='el gobernador')),
    ('cita', 'expediente-carton', 'no teníamos las herramientas dijo el director del fondo',
     dict(lineas=['NO TENÍAMOS', 'LAS HERRAMIENTAS'], clave=['HERRAMIENTAS'], autor='director del fondo', tarjetas=[dict(en='man portrait', etiqueta='')])),
    ('tele', 'expediente-azul', 'lo dijo en televisión delante de todo el país',
     dict(lineas=['DELANTE DE', 'TODO EL PAÍS'], clave=['TELEVISIÓN', 'PAÍS'], fondo=dict(en='tv interview', que='una entrevista'))),
    ('escalera', 'expediente-mostaza', 'en una semana pasó de asistente a vicepresidenta',
     dict(lineas=['EN UNA SEMANA'], clave=['SEMANA'], marcas=['asistente', 'vicepresidenta'])),
    ('calendario', 'pizarra', 'catorce días después de la posesión llegó el contrato',
     dict(lineas=['DESPUÉS DE', 'LA POSESIÓN'], clave=['POSESIÓN'], cifra=dict(valor=14, sufijo=' DÍAS', palabra='catorce'))),
    ('registro', 'expediente', 'la fundación se llama colombia luz se registró el siete de julio con diez millones',
     dict(lineas=['LA FUNDACIÓN'], clave=['FUNDACIÓN'], campos=['colombia luz', 'siete de julio', 'diez millones'], tarjetas=[dict(en='woman portrait', etiqueta='')])),
    ('casillas', 'expediente-carton', 'la ley exige publicar quién donó cuánto donó y en qué se gasta',
     dict(lineas=['LA LEY EXIGE', 'PUBLICAR'], clave=['LEY'], campos=['quién donó', 'cuánto donó', 'en qué se gasta'])),
    ('monton', 'drama', 'recibieron más de novecientos mil millones de pesos',
     dict(lineas=['MÁS DE NOVECIENTOS', 'MIL MILLONES'], clave=['MILLONES'], cifra=dict(valor=900, sufijo=' MIL MILLONES', palabra='novecientos'),
          fondo=dict(en='bank vault', que='una bóveda'))),
    ('hoja', 'expediente', 'segunda parte la fundación',
     dict(lineas=['LA FUNDACIÓN'], clave=['FUNDACIÓN'], tarjetas=[dict(en='foundation office', etiqueta='')])),
    ('cierre', 'corcho', 'qué apellido le faltó a esta lista',
     dict(lineas=['QUÉ APELLIDO', 'LE FALTÓ'], clave=['APELLIDO'])),
]

escenas, decs = [], []
for i, (receta, piel, texto, d) in enumerate(CASOS):
    ini = round(i * DUR, 3)
    ws = texto.split()
    e = {'id': f'P{i + 1:02d}', 'inicio': ini, 'fin': round(ini + DUR, 3), 'texto': texto,
         'palabras': [(w, round(ini + 0.25 + k * (DUR - 1.0) / max(1, len(ws) - 1), 3)) for k, w in enumerate(ws)]}
    escenas.append(e)
    decs.append(dict(d, id=e['id'], receta=receta))
validas, avisos = D.validar({'escenas': decs}, escenas)
for a in avisos:
    print('  arreglo:', a)
mat, E = {}, []
for e, d, (receta, piel, _, _) in zip(escenas, validas, CASOS):
    esc = D.expandir(e, d, piel, mat)
    esc['entrada'] = esc['salida'] = 'corte'
    if d['receta'] != receta:
        print(f"  OJO: {e['id']} pedía {receta} y quedó en {d['receta']}")
    E.append(esc)
# el material: las fotos de la carpeta que se pase, repartidas en orden
pool = sorted(p for p in glob.glob(os.path.join(FOTOS, '*.png')) if not p.endswith('_rec.png'))
indice = {}
for k, clave in enumerate(mat):
    destino = os.path.join(PROY, 'material', clave + '.png')
    shutil.copyfile(pool[k % len(pool)], destino)
    indice[clave] = {'archivo': clave + '.png', 'origen': 'muestra'}
json.dump(indice, open(os.path.join(PROY, 'material', 'indice.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump({'segments': [{'words': [{'word': w, 'start': t, 'end': t + 0.2} for e in escenas for w, t in e['palabras']]}]},
          open(os.path.join(PROY, 'transcripcion.json'), 'w', encoding='utf-8'), ensure_ascii=False)
doc = dict(fps=30, ancho=D.W, alto=D.H, formato=FORMATO, audio='', duracion=escenas[-1]['fin'], escenas=E)
json.dump(doc, open(os.path.join(PROY, 'escenas-MUESTRA.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(E), 'escenas ·', len(mat), 'piezas de material')
r = subprocess.run([sys.executable, '-u', os.path.join(CODIGO, 'motor.py'), f'--proyecto={PROY}', '--nombre=MUESTRA', f'--formato={FORMATO}', '--sin-pegar'], cwd=CODIGO)
sys.exit(r.returncode)
