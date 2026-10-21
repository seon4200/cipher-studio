'use strict';
// CLAUDE COMO DIRECTOR Y COMO VERIFICADOR, SIN TOCAR LA RED.
//
// El director es UNA llamada por video; el verificador son ~54 en uno de dos minutos y ~135 en uno
// de cinco. Esa segunda tanda fue la que agoto el credito de ChatGPT tres veces seguidas y dejo
// pasadas de 20 minutos sin terminar, asi que lo que se fija aqui es sobre todo que un fallo de
// credito se reconozca como fatal en vez de reintentarse 54 veces.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, verif, direc, proveedor;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-claude-'));
  const b = (entrada, salida) => require('esbuild').buildSync({ entryPoints: [path.join(__dirname, entrada)], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, salida) });
  b('../src/main/visuals/verificador-claude.ts', 'v.cjs');
  b('../src/main/director/anthropic.ts', 'd.cjs');
  b('../src/shared/director-provider.ts', 'p.cjs');
  verif = require(path.join(temp, 'v.cjs'));
  direc = require(path.join(temp, 'd.cjs'));
  proveedor = require(path.join(temp, 'p.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const PNG = 'data:image/jpeg;base64,' + Buffer.from('x'.repeat(60)).toString('base64');
const entrada = (n = 2) => ({
  necesidad: { escenaId: 'E8', frase: 'el polvo cruza el Atlántico', contextoAntes: [], contextoDespues: [],
    intencion: 'el penacho visto desde satélite', relacion: 'literal', consulta: 'Saharan dust plume', debeMostrar: 'un penacho de polvo' },
  candidatas: Array.from({ length: n }, (_, i) => ({ id: 'c' + (i + 1), titulo: 'foto ' + (i + 1), descripcion: '', fuente: 'wikimedia', dataUrl: PNG })),
});
const respuesta = (veredictos, extra = {}) => ({
  id: 'msg_1', model: 'claude-haiku-5-5', stop_reason: 'end_turn',
  parsed_output: { sceneId: 'E8', motivo: '', veredictos }, usage: { input_tokens: 10, output_tokens: 5 }, ...extra,
});

// ── El verificador ──────────────────────────────────────────────────────────────────────────────

test('puntúa las candidatas y la decisión la sigue calculando Cipher, no el modelo', async () => {
  let visto;
  const v = verif.crearVerificadorClaude({ cliente: { parse: async p => { visto = p; return respuesta([
    { id: 'c1', encaja: 4, ve: 'un bosque', problema: 'no es el penacho' },
    { id: 'c2', encaja: 9, ve: 'penacho de polvo sobre el océano', problema: '' }]); } } });
  const r = await v(entrada());
  assert.equal(r.elegida, 'c2');                                   // la de 9, calculada por el umbral
  assert.equal(r.veredictos.length, 2);
  assert.equal(r.actualModelId, 'claude-haiku-5-5');
  assert.equal(r.inputTokens, 10);
  // La frase, el contexto y lo que debe verse viajan al modelo; las imágenes van como bloques.
  const texto = visto.messages[0].content[0].text;
  assert.match(texto, /el polvo cruza el Atlántico/);
  assert.match(texto, /un penacho de polvo/);
  assert.equal(visto.messages[0].content.filter(x => x.type === 'image').length, 2);
  assert.equal(visto.messages[0].content[2].source.media_type, 'image/jpeg');
  assert.equal(visto.output_config.effort, 'low');                 // trabajo repetitivo: no hace falta razonar largo
});

test('IGNORA lo que el modelo diga que eligió: solo valen los ids enviados', async () => {
  const v = verif.crearVerificadorClaude({ cliente: { parse: async () => respuesta([
    { id: 'c1', encaja: 9, ve: 'la buena', problema: '' },
    { id: 'c9', encaja: 10, ve: 'una que nadie envió', problema: '' }]) } });
  await assert.rejects(v(entrada()), /verificación/i);
});

test('con 7/10 no se elige ninguna: mejor ningún hueco lleno que uno mal lleno', async () => {
  const v = verif.crearVerificadorClaude({ cliente: { parse: async () => respuesta([
    { id: 'c1', encaja: 7, ve: 'se le parece', problema: 'no es el sujeto' },
    { id: 'c2', encaja: 6, ve: 'otra cosa', problema: 'no es el sujeto' }]) } });
  const r = await v(entrada());
  assert.equal(r.elegida, null);
});

// EL CASO QUE MOTIVA TODO ESTO. "credit balance is too low" llega como 400, no como 429: si se
// tratara como un fallo pasajero se reintentaria en cada uno de los ~54 huecos del video.
test('el crédito agotado se reconoce como USAGE_LIMIT aunque llegue como 400', async () => {
  const Anthropic = require(path.join(__dirname, '..', 'node_modules', '@anthropic-ai', 'sdk')).default;
  const cab = () => new Headers();                                       // el SDK lee cabeceras reales
  for (const [error, esperado] of [
    [new Anthropic.BadRequestError(400, { error: { message: 'Your credit balance is too low' } }, 'credit balance is too low', cab()), 'USAGE_LIMIT'],
    [new Anthropic.AuthenticationError(401, {}, 'invalid x-api-key', cab()), 'AUTH_FAILED'],
    [new Anthropic.RateLimitError(429, {}, 'rate limit', cab()), 'USAGE_LIMIT'],
    [new Anthropic.NotFoundError(404, {}, 'model not found', cab()), 'MODEL_UNAVAILABLE'],
  ]) {
    const v = verif.crearVerificadorClaude({ cliente: { parse: async () => { throw error; } } });
    await assert.rejects(v(entrada()), e => e.code === esperado, esperado);
  }
});

// Tumbar una pasada de veinte minutos por una tanda seria peor y no mas seguro: el hueco vacio ES
// el resultado correcto cuando no se ha podido comprobar la imagen.
test('si el modelo declina juzgar, el hueco queda vacío y la pasada sigue', async () => {
  const v = verif.crearVerificadorClaude({ cliente: { parse: async () => respuesta([], { stop_reason: 'refusal', parsed_output: null }) } });
  const r = await v(entrada());
  assert.equal(r.elegida, null);
  assert.equal(r.veredictos.length, 2);
  assert.ok(r.veredictos.every(x => x.encaja === 0));
  assert.match(r.motivo, /declinó/);
});

test('sin clave no se construye el verificador, y se dice por qué', () => {
  const previo = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try { assert.throws(() => verif.crearVerificadorClaude(), e => e.code === 'AUTH_FAILED' && /ANTHROPIC_API_KEY/.test(e.message)); }
  finally { if (previo !== undefined) process.env.ANTHROPIC_API_KEY = previo; }
});

test('partirDataUrl acepta jpeg, png y webp, y rechaza lo demás', () => {
  assert.deepEqual(verif.partirDataUrl('data:image/png;base64,QUJD'), { media_type: 'image/png', data: 'QUJD' });
  assert.equal(verif.partirDataUrl('data:image/gif;base64,QUJD'), null);
  assert.equal(verif.partirDataUrl('https://ejemplo/foto.jpg'), null);
});

// ── El director ─────────────────────────────────────────────────────────────────────────────────

const flujo = (texto, extra = {}) => ({ stream: () => ({ finalMessage: async () => ({
  id: 'msg_d', model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: texto }], ...extra }) }) });
const guion = { schemaVersion: 1, scriptText: 'un guion', fps: 30,
  scenes: [{ id: 's1', phraseIndex: 0, text: 'frase', category: 'original', startFrame: 0, frames: 60, contextBefore: [], contextAfter: [] }] };

test('el director devuelve el plan y avisa del modelo que respondió', async () => {
  const d = direc.anthropicDirector({ apiKey: 'x', cliente: flujo('{"scenes":[{"id":"s1"}]}') });
  let meta;
  const r = await d.propose(guion, new AbortController().signal, v => { meta = v; });
  assert.deepEqual(r, { scenes: [{ id: 's1' }] });
  assert.equal(meta.actualModelId, 'claude-opus-5-5');
});

test('lee el JSON aunque venga en una cerca de código o entre frases', async () => {
  for (const texto of ['```json\n{"scenes":[{"id":"s1"}]}\n```', 'Aquí tienes:\n{"scenes":[{"id":"s1"}]}\nDime si quieres cambios.']) {
    const d = direc.anthropicDirector({ apiKey: 'x', cliente: flujo(texto) });
    assert.deepEqual(await d.propose(guion, new AbortController().signal), { scenes: [{ id: 's1' }] });
  }
});

// Un plan a medias metería escenas que el director no decidió: se rechaza, no se completa.
test('un plan cortado o una negativa NO se aplican', async () => {
  for (const [extra, texto] of [[{ stop_reason: 'max_tokens' }, '{"scenes":[{"id":'], [{ stop_reason: 'refusal' }, ''], [{}, 'no es json']]) {
    const d = direc.anthropicDirector({ apiKey: 'x', cliente: flujo(texto, extra) });
    await assert.rejects(d.propose(guion, new AbortController().signal), /No se aplicó ninguna escena|cortó|declinó/);
  }
});

test('usa la MISMA instrucción que ChatGPT, no una copia', async () => {
  const compartida = await fs.readFile(path.join(__dirname, '../src/shared/director-instrucciones.ts'), 'utf8');
  const runtime = await fs.readFile(path.join(__dirname, '../src/main/siwc/runtime.ts'), 'utf8');
  const anthropic = await fs.readFile(path.join(__dirname, '../src/main/director/anthropic.ts'), 'utf8');
  assert.match(compartida, /EXACTAMENTE DOS consultas/);                 // la instrucción vive en un solo sitio
  assert.match(compartida, /ANTES DE ESCRIBIR NINGUNA CONSULTA, DECIDE `kind`/);
  for (const [quien, texto] of [['runtime', runtime], ['anthropic', anthropic]]) {
    assert.match(texto, /INSTRUCCIONES_DIRECTOR/, quien);                // los dos la importan
    assert.doesNotMatch(texto, /EXACTAMENTE DOS consultas/, quien + ' no debe llevar una copia');
  }
});

// ── El selector ─────────────────────────────────────────────────────────────────────────────────

test('Claude queda disponible junto a ChatGPT, sin quitar nada', () => {
  const ids = proveedor.DIRECTOR_PROVIDERS.filter(p => p.status === 'available').map(p => p.id);
  assert.ok(ids.includes('anthropic'));
  assert.ok(ids.includes('chatgpt'), 'ChatGPT sigue disponible');
  assert.ok(ids.includes('deepseek'));
});

test('elegir Claude sin modelo cae en Opus 5.5, y con modelo lo respeta', () => {
  assert.deepEqual(proveedor.normalizeDirectorPreference('anthropic', ''), { providerId: 'anthropic', modelId: 'claude-opus-5-5' });
  assert.deepEqual(proveedor.normalizeDirectorPreference('anthropic', 'claude-sonnet-5-5'), { providerId: 'anthropic', modelId: 'claude-sonnet-5-5' });
});
