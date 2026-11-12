/**
 * VARIAS CLAVES DE SERPER: se pasa a la siguiente cuando una se queda sin créditos.
 * Se ejecuta con:   node --test tests/claves-serper.cjs
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let K, temp;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'serper-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/claves-serper.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'k.cjs') });
  K = require(path.join(temp, 'k.cjs'));
});
after(() => fs.rmSync(temp, { recursive: true, force: true }));
beforeEach(() => K.olvidarClavesApartadas());

const respuesta = (status, cuerpo) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status });
const SIN = () => respuesta(400, { message: 'Not enough credits', statusCode: 400 });

test('lee las claves como Gemini: _2, _3 hasta el primer hueco, y SERPER_API_KEYS; sin repetir', () => {
  assert.deepEqual(K.clavesSerper({ SERPER_API_KEY: 'a', SERPER_API_KEY_2: 'b', SERPER_API_KEY_3: 'c', SERPER_API_KEY_5: 'x' }), ['a', 'b', 'c']);
  assert.deepEqual(K.clavesSerper({ SERPER_API_KEYS: ' a , b,a ', SERPER_API_KEY: 'a' }), ['a', 'b']);
  assert.deepEqual(K.clavesSerper({}), []);
});

test('la 1 sin créditos: la MISMA búsqueda sale con la 2, y la 1 queda apartada', async () => {
  const usadas = []; const avisos = [];
  const pedir = async c => { usadas.push(c); return c === 'a' ? SIN() : respuesta(200, { images: [1] }) };
  const r = await K.conClaveSerper(['a', 'b', 'c'], pedir, { avisar: m => avisos.push(m) });
  assert.equal(r.status, 200);
  assert.deepEqual(usadas, ['a', 'b']);
  assert.match(avisos[0], /clave 1 de 3 se quedó sin créditos.*se pasa a la 2/);
  // La siguiente búsqueda ya no prueba la 1.
  usadas.length = 0;
  await K.conClaveSerper(['a', 'b', 'c'], pedir);
  assert.deepEqual(usadas, ['b']);
});

test('pasada la pausa, la clave apartada se vuelve a probar (por si John recargó esa cuenta)', async () => {
  let t = 1000; const usadas = [];
  // La cuenta de la clave «a» se recarga antes de que pase la pausa: después ya responde bien.
  const pedir = async c => { usadas.push(c); return c === 'a' && t < 2e6 ? SIN() : respuesta(200, {}) };
  await K.conClaveSerper(['a', 'b'], pedir, { ahora: () => t });
  t += K.PAUSA_SIN_CREDITOS_MS + 1;
  usadas.length = 0;
  await K.conClaveSerper(['a', 'b'], pedir, { ahora: () => t });
  assert.deepEqual(usadas, ['a']);
});

test('las tres sin créditos: null y un aviso; 402/401/403 también cuentan', async () => {
  const avisos = [];
  const estados = { a: SIN(), b: respuesta(402, 'payment'), c: respuesta(401, 'bad key') };
  assert.equal(await K.conClaveSerper(['a', 'b', 'c'], async c => estados[c].clone()), null);
  assert.equal(await K.conClaveSerper(['a', 'b', 'c'], async () => respuesta(200, {}), { avisar: m => avisos.push(m) }), null);
  assert.match(avisos[0], /las 3 claves están sin créditos/);
});

test('un 500, un 429 o la red caída NO apartan la clave: con otra pasaría igual', async () => {
  const usadas = [];
  const r = await K.conClaveSerper(['a', 'b'], async c => { usadas.push(c); return respuesta(500, 'caído') });
  assert.equal(r.status, 500); assert.deepEqual(usadas, ['a']);
  const r2 = await K.conClaveSerper(['a', 'b'], async () => respuesta(429, 'rate'));
  assert.equal(r2.status, 429);
  assert.equal(await K.conClaveSerper(['a', 'b'], async () => { throw new Error('red') }), null);
  usadas.length = 0;
  await K.conClaveSerper(['a', 'b'], async c => { usadas.push(c); return respuesta(200, {}) });
  assert.deepEqual(usadas, ['a']);
});
