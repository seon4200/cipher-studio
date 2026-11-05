'use strict';
// JEV COMO VERIFICADOR VISUAL, SIN TOCAR LA RED.
//
// Jev ya elegia plantilla en Cipher, pero nunca habia mirado una foto: su cliente (`jev.ts`) no
// envia ni una imagen. Esto fija que cuando mira cumple EL MISMO contrato que DeepSeek, Gemini,
// ChatGPT y Claude, y las tres cosas que hace distinto y que costaron un rato averiguar:
//
//   · reescala antes de enviar, porque por debajo de 280 px Jev responde `Invalid image
//     dimensions` y NO MIRA la imagen -- un fallo que, sin saberlo, se lee como que no sabe;
//   · rellena `ve` eligiendo de una lista, porque no escribe texto y `leerVeredictos` RECHAZA
//     un veredicto sin `ve`;
//   · `max_tokens_exceeded` es una peticion demasiado grande, NO un limite de la cuenta.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, verif, escena, compartido;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-jev-'));
  const esbuild = require('esbuild');
  for (const [entrada, salida] of [['../src/main/visuals/verificador-jev.ts', 'j.cjs'],
                                   ['../src/main/visuals/imagenes-escena.ts', 'e.cjs'],
                                   ['../src/shared/image-verification.ts', 'c.cjs']]) {
    esbuild.buildSync({ entryPoints: [path.join(__dirname, entrada)], bundle: true,
      platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, salida) });
  }
  verif = require(path.join(temp, 'j.cjs'));
  escena = require(path.join(temp, 'e.cjs'));
  compartido = require(path.join(temp, 'c.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

// Imagenes DE VERDAD: `encajarEnJev` pasa por ffmpeg, asi que un data-url de pega no sirve.
const entrada = (n = 2) => ({
  necesidad: { escenaId: 'E8', frase: 'el polvo cruza el Atlántico', contextoAntes: [], contextoDespues: [],
    intencion: 'el penacho visto desde satélite', relacion: 'literal', consulta: 'Saharan dust plume', debeMostrar: 'un penacho de polvo' },
  candidatas: Array.from({ length: n }, (_, i) => ({ id: 'c' + (i + 1), titulo: 'foto ' + (i + 1),
    descripcion: '', fuente: 'pixabay', dataUrl: escena.pngSolido(40 * (i + 1), 90, 160) })),
});
const respuesta = answers => ({ ok: true, status: 200,
  text: async () => JSON.stringify({ model: 'jev-1.14.0', request_id: 'req-1', answers }) });

test('puntúa las candidatas con el contrato compartido, y la decisión la calcula Cipher', async () => {
  let visto;
  const v = verif.crearVerificadorJev({ apiKey: 'k', fetcher: async (_u, init) => {
    visto = JSON.parse(init.body);
    return respuesta({ nota_c1: { score: 2 }, ve_c1: { choice: 'lugar' },
      nota_c2: { score: 8 }, ve_c2: { choice: 'persona' } });
  } });
  const r = await v(entrada());

  // El `score` es el índice del peldaño: la nota de Cipher es ese índice más uno.
  assert.equal(r.veredictos.find(x => x.id === 'c1').encaja, 3);
  assert.equal(r.veredictos.find(x => x.id === 'c2').encaja, 9);
  assert.equal(r.elegida, 'c2');                      // la calcula leerVeredictos, no el modelo
  assert.equal(r.actualModelId, 'jev-1.14.0');
  assert.equal(r.providerRequestId, 'req-1');

  // Toda imagen enviada tiene que estar nombrada por alguna pregunta, o Jev responde 400.
  for (const id of Object.keys(visto.assets)) {
    assert.ok(visto.questions['nota_' + id], 'falta la pregunta de nota de ' + id);
    assert.ok(visto.questions['ve_' + id], 'falta la pregunta de descripción de ' + id);
  }
});

test('rellena `ve` eligiendo de una lista, porque Jev no escribe texto', async () => {
  const v = verif.crearVerificadorJev({ apiKey: 'k', fetcher: async () => respuesta({
    nota_c1: { score: 9 }, ve_c1: { choice: 'personas' }, nota_c2: { score: 1 }, ve_c2: { choice: 'grafico' } }) });
  const r = await v(entrada());
  assert.equal(r.veredictos.find(x => x.id === 'c1').ve, 'varias personas');
  assert.equal(r.veredictos.find(x => x.id === 'c2').ve, 'un grafico, un texto o una captura de pantalla');
});

test('un `ve` que no viene, o que viene con una clave inventada, no pasa como vacío', async () => {
  const v = verif.crearVerificadorJev({ apiKey: 'k', fetcher: async () => respuesta({
    nota_c1: { score: 9 }, ve_c1: { choice: 'inventada' }, nota_c2: { score: 1 }, ve_c2: {} }) });
  const r = await v(entrada());
  // `leerVeredictos` rechaza un `ve` vacío, así que se dice lo que pasa en vez de colarlo.
  for (const x of r.veredictos) assert.equal(x.ve, 'no sabe decir que ve');
});

test('reescala antes de enviar: por debajo de 280 px Jev no mira la imagen', async () => {
  const pequena = escena.pngSolido(220, 30, 30);            // los 64 px de comprobarVerificacion
  const ajustada = await verif.encajarEnJev(pequena);
  const bytes = d => Buffer.from(d.slice(d.indexOf(',') + 1), 'base64').length;
  assert.ok(ajustada.startsWith('data:image/jpeg;base64,'));
  assert.ok(bytes(ajustada) > bytes(pequena), 'la imagen pequeña tiene que crecer hasta el suelo de Jev');
});

test('`max_tokens_exceeded` es una petición demasiado grande, no un límite de la cuenta', async () => {
  const v = verif.crearVerificadorJev({ apiKey: 'k', fetcher: async () => ({ ok: false, status: 400,
    text: async () => '{"detail":{"error_type":"max_tokens_exceeded"}}' }) });
  const e = await v(entrada()).then(() => null, x => x);
  assert.equal(e.code, 'RESPONSE_INVALID');
  // El cuerpo entero viaja en el mensaje: resumido, este fallo se lee como "Jev no sabe mirar".
  assert.match(e.message, /max_tokens_exceeded/);
});

test('una clave rechazada es un fallo definitivo, y nunca aparece en el mensaje', async () => {
  const v = verif.crearVerificadorJev({ apiKey: 'secreto-de-john', fetcher: async () => ({ ok: false, status: 401,
    text: async () => '{"detail":"unauthorized"}' }) });
  const e = await v(entrada()).then(() => null, x => x);
  assert.equal(e.code, 'AUTH_FAILED');
  assert.ok(!e.message.includes('secreto-de-john'));
});

test('sin clave no se arranca, y se dice cuál falta', () => {
  const antes = process.env.JEV_API_KEY;
  delete process.env.JEV_API_KEY;
  try {
    assert.throws(() => verif.crearVerificadorJev(), /JEV_API_KEY/);
  } finally { if (antes !== undefined) process.env.JEV_API_KEY = antes; }
});

test('una foto imposible se aparta sola; las otras siete se miran igual', async () => {
  // Hay fotos que NO CABEN por mucho que se reescalen: una pancarta no puede tener a la vez el
  // lado corto por encima de 280 y el largo por debajo de 1568. Jev responde 400 y rechaza EL
  // LOTE ENTERO, así que antes una sola inservible dejaba las otras siete sin mirar. Pasó de
  // verdad el 4-11-2026, 1 vez en 241 lotes.
  const e = entrada(3);
  e.candidatas[1].dataUrl = 'data:image/png;base64,' + Buffer.from('no soy una imagen').toString('base64');
  let enviadas = 0;
  const v = verif.crearVerificadorJev({ apiKey: 'k', fetcher: async (_u, init) => {
    enviadas = Object.keys(JSON.parse(init.body).assets).length;
    return respuesta({ nota_c1: { score: 8 }, ve_c1: { choice: 'lugar' },
      nota_c3: { score: 2 }, ve_c3: { choice: 'objeto' } });
  } });
  const r = await v(e);
  assert.equal(enviadas, 2, 'sólo salen las que caben');
  assert.equal(r.veredictos.length, 3, 'pero el veredicto habla de las tres');
  const mala = r.veredictos.find(x => x.id === 'c2');
  assert.equal(mala.encaja, 0);
  assert.equal(mala.ve, 'nadie la miró', 'no se finge un juicio que nadie emitió');
  assert.match(mala.problema, /no cabe en el tamaño/);
  assert.equal(r.elegida, 'c1');                       // la buena sigue ganando
});

test('si NINGUNA cabe, se dice, en vez de mandar un lote vacío', async () => {
  const e = entrada(2);
  for (const c of e.candidatas) c.dataUrl = 'data:image/png;base64,' + Buffer.from('nada').toString('base64');
  const v = verif.crearVerificadorJev({ apiKey: 'k', fetcher: async () => { throw new Error('no debería llamarse'); } });
  const x = await v(e).then(() => null, y => y);
  assert.equal(x.code, 'RESPONSE_INVALID');
  assert.match(x.message, /Ninguna de las 2 candidatas/);
});

test('un lote mayor que el tope no sale: lo corta Cipher, no el proveedor', async () => {
  const v = verif.crearVerificadorJev({ apiKey: 'k', fetcher: async () => { throw new Error('no debería llamarse'); } });
  const e = await v(entrada(9)).then(() => null, x => x);
  assert.equal(e.code, 'RESPONSE_INVALID');
});

// ── EL INTERRUPTOR ────────────────────────────────────────────────────────────────────────────

test('un proyecto de antes del interruptor sigue mirando con DeepSeek', () => {
  // Lo que se guardó en el proyecto viene del disco: es un dato, no una orden.
  for (const v of [undefined, null, '', 'gemini', 'DEEPSEEK', 42, {}])
    assert.equal(compartido.normalizarVerificadorFotos(v), 'deepseek', 'con ' + JSON.stringify(v));
});

test('las tres posiciones del interruptor se aceptan', () => {
  for (const id of ['deepseek', 'jev', 'ambos'])
    assert.equal(compartido.normalizarVerificadorFotos(id), id);
  // Las tres tienen que estar abiertas: una opción en el desplegable que el validador luego
  // convierte en otra cosa es peor que no ofrecerla, porque no se nota.
  for (const v of compartido.VERIFICADORES_FOTOS) assert.equal(v.estado, 'disponible', v.id);
});

test('cada opción del desplegable se explica, para que no haya que adivinar', () => {
  for (const v of compartido.VERIFICADORES_FOTOS) {
    assert.ok(v.etiqueta && v.detalle, 'falta texto en ' + v.id);
    assert.ok(v.detalle.length > 20, 'el detalle de ' + v.id + ' no dice nada');
  }
});
