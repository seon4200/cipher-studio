'use strict';
// No external calls, credentials or user projects. Network is replaced in every HTTP test.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
let temp, createSceneDirector, directScenes;

before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-director-'));
  const compiled = spawnSync(process.execPath, [require.resolve('typescript/lib/tsc.js'),
    '--target', 'es2020', '--module', 'commonjs', '--moduleResolution', 'node', '--strict',
    '--noUnusedLocals', '--skipLibCheck', '--esModuleInterop', '--rootDir', 'src',
    '--outDir', path.join(temp, 'compiled'), 'src/main/build/director.ts'],
    { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  ({ createSceneDirector, directScenes } = require(path.join(temp, 'compiled/main/build/director.js')));
});
after(async () => { if (temp) await fs.rm(temp, { recursive: true, force: true }); });

const scenes = () => [
  { id: 'plan-s1', phraseIndex: 0, text: 'El mar.', category: 'stock', startFrame: 0, frames: 90,
    sourceStart: 0, status: 'pending', attempts: [], rejectedCandidates: [] },
  { id: 'plan-s2', phraseIndex: 1, text: 'La orilla.', category: 'original', startFrame: 90, frames: 60,
    sourceStart: 3, status: 'pending', attempts: [], rejectedCandidates: [] },
];
const spec = () => ({ scriptText: 'El mar. La orilla.', projectPath: '/private/project',
  audioPath: '/private/audio.wav', videoPath: '/private/source.mp4', audioDuration: 5,
  weights: [40, 60, 0], aspectRatio: '9:16', originalAudio: false,
  segments: [{ start: 0, end: 3, text: 'El mar.' }, { start: 3, end: 5, text: 'La orilla.' }] });
const signal = () => new AbortController().signal;
const visualProposal = { idea: 'Superar un obstáculo', visibleTarget: 'persona practicando', relation: 'metaphorical', rationale: 'La práctica ilustra esfuerzo sin afirmar que ocurrió al hablante.', essentialElements: ['persona practicando'], optionalDetails: [] };
const proposal = () => ({ scenes: scenes().map(s => ({ id: s.id, visualIntent: 'Oleaje en la costa',
  visualProposal, searchQueries: ['ocean waves', 'coastal surf'], keyword: 'ocean waves', sourceStart: 1, onScreenTitle: '', onScreenLabels: [], onScreenCaption: '' })) });
const reply = (items, metadata = {}) => new Response(JSON.stringify({ id: metadata.responseId,
  model: metadata.model, choices: [{ message: {
  content: JSON.stringify({ scenes: items }),
} }] }), { headers: metadata.requestId ? { 'x-request-id': metadata.requestId } : {} });
function fakeNetwork(t, handler, key = 'test-only-placeholder') {
  const previousKey = process.env.DEEPSEEK_API_KEY;
  const previousFetch = global.fetch;
  if (key === null) delete process.env.DEEPSEEK_API_KEY;
  else process.env.DEEPSEEK_API_KEY = key;
  global.fetch = handler;
  t.after(() => {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = previousKey;
  });
}

test('the legacy adapter preserves the request and restores Cipher scene order', async t => {
  let calls = 0;
  fakeNetwork(t, async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    assert.equal(init.method, 'POST');
    const body = JSON.parse(init.body);
    assert.equal(body.model, 'deepseek-chat');
    assert.equal(body.temperature, 0.2);
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.deepEqual(JSON.parse(body.messages[1].content), { script: spec().scriptText, scenes: [
      { id: 'plan-s1', text: 'El mar.', contextBefore: [], contextAfter: ['La orilla.'], category: 'stock', start: 0, duration: 3 },
      { id: 'plan-s2', text: 'La orilla.', contextBefore: ['El mar.'], contextAfter: [], category: 'original', start: 3, duration: 2 },
    ] });
    assert.ok(!init.body.includes('/private/'));
    return reply([{ id: 'plan-s2', visualIntent: 'La orilla', visualProposal, searchQueries: [' beach ', 'shoreline'], timestamp: 4 },
      { id: 'plan-s1', visualIntent: 'El mar', visualProposal, searchQueries: [' ocean ', 'coast'], timestamp: 0 }],
    { responseId: 'chatcmpl-test-1', model: 'deepseek-chat', requestId: 'req-deepseek-test-1' });
  });
  const metadata = {};
  assert.deepEqual(await directScenes(scenes(), spec(), signal(), value => Object.assign(metadata, value)), [
    { id: 'plan-s1', visualIntent: 'El mar', visualProposal, searchQueries: ['ocean', 'coast'], keyword: 'ocean', sourceStart: 0, onScreenTitle: '', onScreenLabels: [], onScreenCaption: '' },
    { id: 'plan-s2', visualIntent: 'La orilla', visualProposal, searchQueries: ['beach', 'shoreline'], keyword: 'beach', sourceStart: 4, onScreenTitle: '', onScreenLabels: [], onScreenCaption: '' },
  ]);
  assert.deepEqual(metadata, { providerRequestId: 'req-deepseek-test-1',
    actualModelId: 'deepseek-chat', providerResponseId: 'chatcmpl-test-1' });
  assert.equal(calls, 1);
});

test('all adapters receive an immutable editorial snapshot and cannot overwrite timing or media', async () => {
  const batch = scenes(), input = spec(), before = JSON.stringify({ batch, input });
  const direct = createSceneDirector({ id: 'alternative-test', propose: async request => {
    assert.deepEqual(Object.keys(request).sort(), ['fps', 'scenes', 'schemaVersion', 'scriptText']);
    assert.equal(request.fps, 30);
    assert.equal(request.scenes[1].phraseIndex, 1);
    assert.deepEqual(request.scenes[0].contextAfter, ['La orilla.']);
    assert.throws(() => { request.scenes[0].frames = 999; }, TypeError);
    assert.throws(() => { request.scenes.push({}); }, TypeError);
    const result = proposal();
    result.scenes[0] = { ...result.scenes[0], frames: 999, category: 'original',
      path: '/invented/file.mp4', status: 'complete' };
    return result;
  } });
  assert.deepEqual(await direct(batch, input, signal()), proposal().scenes);
  assert.equal(JSON.stringify({ batch, input }), before);
});

test('malformed or partial proposals are rejected as a whole with a typed error', async () => {
  const valid = proposal().scenes;
  const invalid = [null, {}, { scenes: null }, { scenes: valid.slice(0, 1) },
    { scenes: [...valid, valid[0]] }, { scenes: [valid[0], valid[0]] },
    { scenes: [valid[0], { ...valid[1], id: 'another-plan' }] },
    { scenes: [valid[0], null] }];
  // LO QUE NO SE PUEDE DEDUCIR SIN INVENTAR. Las faltas de FORMA -- una consulta repetida, una
  // tercera de mas, un texto largo, un `keyword` que no cuadra -- ya NO tiran la propuesta: se
  // arreglan quitando lo sobrante, porque tirarla costaba el video entero (medido: 50 escenas
  // con Gemini y 35 con ChatGPT bloqueadas por una sola escena). Eso se fija en
  // `director-imagenes.cjs`; aqui queda lo que sigue siendo fatal.
  // `searchQueries: []` YA NO ES INVALIDO: una escena de `diagrama` no busca video de stock, y
  // la instruccion del director le pide justamente que deje la lista vacia.
  for (const fields of [{ visualIntent: '' },
    // `sourceStart: -1` YA NO ES INVALIDO: es la señal de "esta escena no corresponde a
    // ningun momento del video original", que hace falta para reutilizar material propio
    // cuando el guion se reescribe y se añaden cosas que el original no trataba.
    // Cualquier otro negativo sigue siendo un error.
    { sourceStart: -2 }, { sourceStart: -0.5 }, { sourceStart: NaN }, { sourceStart: Infinity },
    { sourceStart: '2' }, { sourceStart: undefined }])
    invalid.push({ scenes: [valid[0], { ...valid[1], ...fields }] });
  for (const result of invalid) {
    const batch = scenes(), before = JSON.stringify(batch);
    const direct = createSceneDirector({ id: 'invalid-test', propose: async () => result });
    await assert.rejects(direct(batch, spec(), signal()), e => e.code === 'PLAN_RESPONSE' && e.retryable);
    assert.equal(JSON.stringify(batch), before);
  }
});

test('una falta de FORMA no tumba la pasada: se arregla y el vídeo sigue', async () => {
  const valid = proposal().scenes;
  for (const fields of [{ visualIntent: 'a'.repeat(241) }, { searchQueries: ['a', 'b', 'c'] },
    { searchQueries: ['a'.repeat(101)] }, { searchQueries: ['same', ' SAME '] }, { keyword: 'different' }]) {
    const direct = createSceneDirector({ id: 'recuperable-test',
      propose: async () => ({ scenes: [valid[0], { ...valid[1], ...fields }] }) });
    await direct(scenes(), spec(), signal());          // no lanza: se quedó con lo utilizable
  }
});

test('legacy malformed JSON and null scene entries use the same validation failure', async t => {
  const responses = [new Response('not JSON'), new Response(JSON.stringify({ choices: [] })),
    reply([null, { id: 'plan-s2', visualIntent: 'La orilla', visualProposal, searchQueries: ['beach'], timestamp: 0 }])];
  fakeNetwork(t, async () => responses.shift());
  for (let i = 0; i < 3; i++)
    await assert.rejects(directScenes(scenes(), spec(), signal()), e => e.code === 'PLAN_RESPONSE');
});

test('cancel before submission or during an uncooperative provider discards its result', async () => {
  let calls = 0, release;
  const direct = createSceneDirector({ id: 'delayed-test', propose: () => {
    calls++;
    return new Promise(resolve => { release = resolve; });
  } });
  const before = new AbortController(); before.abort(new Error('cancel-before'));
  await assert.rejects(direct(scenes(), spec(), before.signal), /cancel-before/);
  assert.equal(calls, 0);
  const during = new AbortController(), batch = scenes(), original = JSON.stringify(batch);
  const pending = direct(batch, spec(), during.signal);
  during.abort(new Error('cancel-during'));
  release(proposal());
  await assert.rejects(pending, /cancel-during/);
  assert.equal(JSON.stringify(batch), original);
});

test('a missing key fails before any network call', async t => {
  let calls = 0;
  fakeNetwork(t, async () => { calls++; throw new Error('unexpected network'); }, null);
  await assert.rejects(directScenes(scenes(), spec(), signal()), e => e.code === 'CREDENTIALS');
  assert.equal(calls, 0);
});

test('credential and long rate-limit errors do not trigger a provider fallback', async t => {
  let calls = 0, status = 401;
  fakeNetwork(t, async () => { calls++; return new Response('', { status,
    headers: { 'retry-after': '60', 'x-request-id': `req-failure-${calls}` } }); });
  const metadata = {};
  await assert.rejects(directScenes(scenes(), spec(), signal(), value => Object.assign(metadata, value)),
    e => e.code === 'CREDENTIALS' && !e.retryable);
  assert.equal(metadata.providerRequestId, 'req-failure-1');
  status = 429;
  await assert.rejects(directScenes(scenes(), spec(), signal()), e => e.code === 'RATE_LIMIT' && e.retryable);
  assert.equal(calls, 2);
});

test('the extracted transport retains its bounded retry on server failure', async t => {
  let calls = 0;
  fakeNetwork(t, async () => {
    calls++;
    return calls === 1 ? new Response('', { status: 500 }) :
      reply(scenes().map(s => ({ id: s.id, visualIntent: 'Oleaje en la costa',
        visualProposal, searchQueries: ['ocean waves', 'coastal surf'], timestamp: 1 })));
  });
  assert.deepEqual(await directScenes(scenes(), spec(), signal()), proposal().scenes);
  assert.equal(calls, 2);
});

// ── LA PROPUESTA VISUAL TAMBIÉN SE ARREGLA, EN VEZ DE TIRAR EL VÍDEO ──────────────────────────
//
// Este bloque era un `if` de diez condiciones que tumbaba las 48 escenas si UNA traía un texto
// largo, y el mensaje no decía ni cuál ni qué campo. MEDIDO en las actas del 23-10-2026: de seis
// pasadas de visuales, una completó y cinco se bloquearon; dos de ellas aquí. La última tardó
// 839 segundos -- catorce minutos -- para terminar con `decisions: 0`.

test('un texto largo en la propuesta visual se recorta: el vídeo sigue', async () => {
  const valid = proposal().scenes;
  const casos = [
    { idea: 'a'.repeat(300) },                                   // tope 240
    { visibleTarget: 'b'.repeat(250) },                          // tope 180
    { rationale: 'c'.repeat(400) },                              // tope 240
    { essentialElements: ['d'.repeat(200)] },                    // tope 140 por texto
    { essentialElements: ['uno', 'dos', 'tres', 'cuatro', 'cinco'] },  // máximo 3
    { optionalDetails: ['1', '2', '3', '4', '5', '6'] },         // máximo 4
    { relation: 'inventada' },                                   // se asume literal
    { optionalDetails: 'no es una lista' },                      // se queda vacía
  ];
  for (const campos of casos) {
    const direct = createSceneDirector({ id: 'recorte-test',
      propose: async () => ({ scenes: [valid[0], { ...valid[1],
        visualProposal: { ...visualProposal, ...campos } }] }) });
    const r = await direct(scenes(), spec(), signal());          // no lanza
    const vp = r[1].visualProposal;
    assert.ok(vp.idea.length <= 240, 'idea: ' + vp.idea.length);
    assert.ok(vp.visibleTarget.length <= 180, 'visibleTarget: ' + vp.visibleTarget.length);
    assert.ok(vp.rationale.length <= 240, 'rationale: ' + vp.rationale.length);
    assert.ok(vp.essentialElements.length >= 1 && vp.essentialElements.length <= 3);
    assert.ok(vp.optionalDetails.length <= 4);
    assert.ok(vp.essentialElements.every(t => t.length <= 140));
    assert.ok(vp.relation === 'literal' || vp.relation === 'metaphorical');
  }
});

test('lo que NO se puede deducir sigue siendo fatal, y dice qué escena y qué campo', async () => {
  // Recortar quita lo sobrante; esto es lo que no está, y no se puede inventar.
  const valid = proposal().scenes;
  const casos = [
    [{ visualProposal: undefined }, /no trae `visualProposal`/],
    [{ visualProposal: { ...visualProposal, idea: '   ' } }, /`visualProposal\.idea` viene vacía/],
    [{ visualProposal: { ...visualProposal, visibleTarget: '' } }, /`visualProposal\.visibleTarget` viene vacío/],
    [{ visualProposal: { ...visualProposal, rationale: '' } }, /`visualProposal\.rationale` viene vacío/],
    [{ visualProposal: { ...visualProposal, essentialElements: [] } }, /essentialElements` no trae ningún elemento/],
  ];
  for (const [campos, esperado] of casos) {
    const direct = createSceneDirector({ id: 'fatal-test',
      propose: async () => ({ scenes: [valid[0], { ...valid[1], ...campos }] }) });
    await assert.rejects(direct(scenes(), spec(), signal()), e => {
      assert.equal(e.code, 'PLAN_RESPONSE');
      assert.match(e.message, /escena "plan-s2"/, 'tiene que decir QUÉ escena: ' + e.message);
      assert.match(e.message, esperado, 'y QUÉ campo: ' + e.message);
      return true;
    });
  }
});

test('el recorte conserva el contenido: no inventa ni reordena', async () => {
  const valid = proposal().scenes;
  const larga = 'El plano muestra ' + 'x'.repeat(400);
  const direct = createSceneDirector({ id: 'conserva-test',
    propose: async () => ({ scenes: [valid[0], { ...valid[1],
      visualProposal: { ...visualProposal, idea: larga, essentialElements: ['uno', 'dos', 'tres', 'cuatro'] } }] }) });
  const r = await direct(scenes(), spec(), signal());
  const vp = r[1].visualProposal;
  assert.equal(vp.idea, larga.slice(0, 240), 'se queda con el principio, que es lo que dijo');
  assert.deepEqual(vp.essentialElements, ['uno', 'dos', 'tres'], 'los tres primeros, en su orden');
});
