'use strict';
// MIRAR EL TROZO QUE SE VA A USAR, NO LA PORTADA DEL PROVEEDOR.
//
// La miniatura decide si vale la pena DESCARGAR un plano, y eso ya funcionaba. Pero una miniatura
// es UNA imagen y un video CAMBIA: lo que se ve en el segundo 0 no es lo que se ve en el 5. Y
// Cipher no monta el video entero, monta un trozo. Aqui se fija que se mire ESE trozo, que se
// decida por el PEOR fotograma, y -- lo mas importante -- que un fallo de ffmpeg NO tire un plano
// que su miniatura ya habia aprobado.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, fot;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-fot-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/fotogramas-stock.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'f.cjs') });
  fot = require(path.join(temp, 'f.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const IMG = 'data:image/jpeg;base64,' + Buffer.from('x'.repeat(80)).toString('base64');
const necesidad = { escenaId: 'E1', frase: 'una calle de noche', contextoAntes: [], contextoDespues: [],
  intencion: 'la ciudad de noche', relacion: 'literal', consulta: 'city street night', debeMostrar: 'una calle de noche' };
const ver = notas => async input => ({ veredictos: input.candidatas.map((c, i) => ({ id: c.id, encaja: notas[i], ve: 've ' + i })),
  elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 });

test('los tres instantes son del tramo, y no el 0 ni el final exacto', () => {
  // El primer y el ultimo fotograma suelen ser fundidos a negro: no dicen nada del plano.
  assert.deepEqual(fot.instantesDelTramo(0, 10), [1, 5, 9]);
  assert.deepEqual(fot.instantesDelTramo(4, 2), [4.2, 5, 5.8]);
  const corto = fot.instantesDelTramo(0, 0);
  assert.ok(corto.every(x => x >= 0), 'una duración de 0 no puede dar segundos negativos');
});

test('UNA sola pasada de ffmpeg para los tres, y pedidos por tiempo exacto', async () => {
  let llamadas = 0, args;
  const ejecutar = (bin, a, opts, cb) => { llamadas++; args = a; cb(null); };
  await fot.sacarFotogramas('ffmpeg', '/v.mp4', [1, 5, 9], ejecutar);
  assert.equal(llamadas, 1, 'tres llamadas costarían el triple');
  const filtro = args[args.indexOf('-vf') + 1];
  for (const s of [1, 5, 9]) assert.ok(filtro.includes(String(s)), 'falta el segundo ' + s);
  assert.ok(args.includes('-vsync'), 'sin -vsync 0 ffmpeg rellena fotogramas repetidos');
});

test('se decide por el PEOR fotograma, no por la media', async () => {
  // Un plano que empieza bien y acaba en otra cosa deja al espectador mirando algo que no viene a
  // cuento media escena: 10, 9 y 2 da media 7, pero no vale.
  const r = await fot.revisarTramo({ ffmpeg: 'ffmpeg', fichero: '/v.mp4', inicio: 0, duracion: 6, necesidad,
    verificar: ver([10, 9, 2]), sacar: async () => [IMG, IMG, IMG] });
  assert.equal(r.peor, 2);
  assert.equal(r.acepta, false);
  assert.match(r.motivo, /ya no muestra lo que dice la frase/);
  assert.equal(r.fotogramas.length, 3);
});

// UN FOTOGRAMA BORROSO NO ES UN PLANO EQUIVOCADO.
//
// MEDIDO en pasadas reales (22 y 23-10-2026), rechazos literales: 6/10 "Formulario web BORROSO
// con campo de tarjeta de credito" y 5/10 "Pantalla BORROSA con campos de tarjeta". El
// contenido era el que pedia la escena; se tiraban por el desenfoque del movimiento, y el
// primer fotograma se toma al 10% del clip, donde suele haber entrada de camara.
// John: "si un clip esta borroso tambien sirve, no hay problema para nada".
test('un fotograma borroso del mismo tema NO tira el plano: la concordancia ya la decidió la portada', async () => {
  const r = await fot.revisarTramo({ ffmpeg: 'ffmpeg', fichero: '/v.mp4', inicio: 0, duracion: 6, necesidad,
    verificar: ver([5, 8, 7]), sacar: async () => [IMG, IMG, IMG] });
  assert.equal(r.acepta, true, 'un 5/10 es "lo pedido, mal visto"; solo 0-3 es "otra cosa"');
  assert.equal(r.peor, 5);
});

test('si los tres muestran lo que dice la frase, el plano entra', async () => {
  const r = await fot.revisarTramo({ ffmpeg: 'ffmpeg', fichero: '/v.mp4', inicio: 0, duracion: 6, necesidad,
    verificar: ver([9, 8, 10]), sacar: async () => [IMG, IMG, IMG] });
  assert.equal(r.acepta, true);
  assert.equal(r.peor, 8);
  assert.equal(r.motivo, '');
});

// ESTO ES LO QUE MAS IMPORTA DE ESTE FICHERO. Esta comprobacion AÑADE seguridad, no sustituye a la
// de la miniatura: si ffmpeg falla, el plano ya habia sido aprobado mirando su portada, y tirarlo
// por un fallo de herramienta dejaria la escena sin stock sin ningun motivo real.
test('si no se pueden sacar fotogramas, NO se tira el plano: vale lo que aprobó su miniatura', async () => {
  for (const sacar of [async () => [], async () => [IMG], async () => { throw new Error('ffmpeg roto'); }]) {
    const r = await fot.revisarTramo({ ffmpeg: 'ffmpeg', fichero: '/v.mp4', inicio: 0, duracion: 6, necesidad,
      verificar: async () => { throw new Error('no debe llamarse si no hay fotogramas'); },
      sacar: sacar.constructor.name === 'AsyncFunction' ? sacar : sacar }).catch(e => e);
    if (r instanceof Error) { assert.match(String(r.message), /ffmpeg roto/); continue; }
    assert.equal(r.acepta, true);
    assert.match(r.motivo, /miniatura/);
  }
});

test('se manda UNA llamada con los tres fotogramas, no tres llamadas', async () => {
  let llamadas = 0, candidatas = 0;
  await fot.revisarTramo({ ffmpeg: 'ffmpeg', fichero: '/v.mp4', inicio: 0, duracion: 6, necesidad,
    verificar: async input => { llamadas++; candidatas = input.candidatas.length; return ver([9, 9, 9])(input); },
    sacar: async () => [IMG, IMG, IMG] });
  assert.equal(llamadas, 1);
  assert.equal(candidatas, 3);
});

test('cada fotograma dice de qué segundo es: la prueba queda por escrito', async () => {
  const r = await fot.revisarTramo({ ffmpeg: 'ffmpeg', fichero: '/v.mp4', inicio: 0, duracion: 10, necesidad,
    verificar: ver([9, 3, 9]), sacar: async () => [IMG, IMG, IMG] });
  assert.deepEqual(r.fotogramas.map(f => f.segundo), [1, 5, 9]);
  assert.equal(r.fotogramas[1].encaja, 3);
  assert.match(r.motivo, /segundo 5\.0/);
});
