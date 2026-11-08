/**
 * EL RESPALDO DE LA REESCRITURA · cuando se cambia de puerta y cuando NO.
 *
 *   node --test tests/reescritura-respaldo.cjs
 *   npm run test:respaldo
 *
 * NACE DE UN DIA PERDIDO. El 03-11-2026 la cuenta de DeepSeek se quedo sin saldo y la
 * reescritura devolvia `402 Insufficient Balance`. No habia nada roto: esa fase llamaba a
 * un unico proveedor y, si decia que no, el video se paraba ahi.
 *
 * LO QUE DE VERDAD DEFIENDE ESTA PRUEBA no es que el respaldo funcione --eso es la parte
 * facil-- sino que NO entre cuando no debe. Un 400 o un 401 tapados con otro proveedor
 * dejan una clave caducada o una peticion mal hecha corriendo semanas sin que nadie se
 * entere, y pagando en el sitio equivocado.
 *
 * NO TOCA LA RED NI GASTA NADA: las dos llamadas se inyectan.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'resp-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '..', entrada)],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}
process.on('exit', () => {
  for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} }
});

const R = compila('src/main/reescritura-respaldo.ts');

/** Un escenario: que contesta cada puerta y que se pidio a cada una. */
function escenario({ deepseek, gemini, haygemini = true }) {
  const visto = { deepseek: 0, gemini: 0, avisos: [] };
  const p = R.reescribirConRespaldo({
    haygemini,
    avisar: m => visto.avisos.push(m),
    pedirADeepSeek: async () => { visto.deepseek++; if (deepseek instanceof Error) throw deepseek; return deepseek; },
    pedirAGemini: async () => { visto.gemini++; return gemini; }
  });
  return p.then(r => ({ r, visto }));
}

// ── CUANDO SE CAMBIA DE PUERTA ───────────────────────────────────────────────────────
test('tocaRespaldo: solo los fallos que no mejoran reintentando', () => {
  assert.ok(R.tocaRespaldo(402), 'sin saldo');
  assert.ok(R.tocaRespaldo(429), 'sin cuota');
  assert.ok(R.tocaRespaldo(500) && R.tocaRespaldo(503), 'servicio caido');
});

test('tocaRespaldo: un 400 o un 401 NO justifican cambiar de proveedor', () => {
  // Un 400 es una peticion mal hecha: otro modelo la rechazaria igual.
  assert.ok(!R.tocaRespaldo(400));
  // Un 401 es una clave mala. Taparlo deja la clave rota corriendo sin que nadie lo sepa.
  assert.ok(!R.tocaRespaldo(401));
  assert.ok(!R.tocaRespaldo(403) && !R.tocaRespaldo(404));
});

// ── EL CAMINO NORMAL ─────────────────────────────────────────────────────────────────
test('si DeepSeek responde, Gemini NO se llama', async () => {
  const { r, visto } = await escenario({ deepseek: { status: 200, texto: 'el guion' } });
  assert.strictEqual(r.success, true);
  assert.strictEqual(r.data, 'el guion');
  assert.strictEqual(r.proveedor, 'deepseek');
  assert.strictEqual(visto.gemini, 0, 'no se gasta una llamada de mas');
});

// ── EL CAMINO DEL 03-11-2026 ─────────────────────────────────────────────────────────
test('402 sin saldo: el guion lo escribe Gemini y el video NO se para', async () => {
  const { r, visto } = await escenario({
    deepseek: { status: 402, cuerpo: 'Insufficient Balance' },
    gemini: { texto: 'el guion del respaldo' }
  });
  assert.strictEqual(r.success, true);
  assert.strictEqual(r.data, 'el guion del respaldo');
  assert.strictEqual(r.proveedor, 'gemini');
  assert.match(r.motivoRespaldo, /sin saldo/);
  assert.strictEqual(visto.gemini, 1);
  assert.ok(visto.avisos.some(a => /sin saldo/.test(a)), 'queda dicho por que se cambio');
});

test('429 sin cuota y 503 caido: tambien pasan al respaldo', async () => {
  for (const status of [429, 503]) {
    const { r } = await escenario({ deepseek: { status }, gemini: { texto: 'ok' } });
    assert.strictEqual(r.success, true, 'status ' + status);
    assert.strictEqual(r.proveedor, 'gemini');
  }
});

test('si no se puede ni hablar con DeepSeek, se pasa al respaldo', async () => {
  const { r, visto } = await escenario({
    deepseek: new Error('getaddrinfo ENOTFOUND'),
    gemini: { texto: 'el guion' }
  });
  assert.strictEqual(r.success, true);
  assert.strictEqual(visto.gemini, 1);
});

test('un 200 SIN texto no es un exito: entra el respaldo', async () => {
  // Devolver un guion vacio es peor que fallar: el video sigue y sale mudo.
  const { r } = await escenario({ deepseek: { status: 200 }, gemini: { texto: 'el guion' } });
  assert.strictEqual(r.success, true);
  assert.strictEqual(r.proveedor, 'gemini');
});

// ── LO QUE NO SE DEBE TAPAR ──────────────────────────────────────────────────────────
test('400 y 401: se devuelve el error de DeepSeek y Gemini NI SE LLAMA', async () => {
  for (const status of [400, 401]) {
    const { r, visto } = await escenario({
      deepseek: { status, cuerpo: 'algo pasa' }, gemini: { texto: 'no deberia usarse' }
    });
    assert.strictEqual(r.success, false, 'status ' + status);
    assert.match(r.error, new RegExp(String(status)));
    assert.strictEqual(visto.gemini, 0, 'un fallo que hay que ARREGLAR no se tapa');
  }
});

// ── CUANDO FALLAN LOS DOS ────────────────────────────────────────────────────────────
test('si los dos fallan, el mensaje nombra a LOS DOS', async () => {
  // Con solo el segundo mensaje, quien lo lee cree que el problema es Gemini y se pone a
  // mirar donde no es.
  const { r } = await escenario({
    deepseek: { status: 402 }, gemini: { error: 'cuota de Gemini agotada' }
  });
  assert.strictEqual(r.success, false);
  assert.match(r.error, /sin saldo/, 'dice lo de DeepSeek');
  assert.match(r.error, /cuota de Gemini/, 'y lo de Gemini');
});

test('sin clave de Gemini, el error DICE que hacer', async () => {
  const { r, visto } = await escenario({ deepseek: { status: 402 }, haygemini: false });
  assert.strictEqual(r.success, false);
  assert.strictEqual(visto.gemini, 0);
  assert.match(r.error, /Recarga|GEMINI_API_KEY/);
});

// ── LA FORMA DE LA PETICION A GEMINI ─────────────────────────────────────────────────
// MEDIDO el 07-11-2026: con las 4 claves validas, el pro da 429 y el flash 200 con la MISMA
// clave. Si el 429 del pro hiciera rotar la clave, nunca se probaria el flash.
test('pasaAlSiguienteModelo: un 404, o un 429 que no es del ultimo modelo, prueban el siguiente con la misma clave', () => {
  const [pro, flash] = R.MODELOS_RESPALDO;
  assert.strictEqual(R.pasaAlSiguienteModelo(404, pro), true);
  assert.strictEqual(R.pasaAlSiguienteModelo(404, flash), true);
  assert.strictEqual(R.pasaAlSiguienteModelo(429, pro), true);
  // El 429 del ultimo sale fuera: entonces es la clave, y la rotacion la pone en pausa.
  assert.strictEqual(R.pasaAlSiguienteModelo(429, flash), false);
  for (const s of [400, 401, 403, 500, 503]) assert.strictEqual(R.pasaAlSiguienteModelo(s, pro), false, String(s));
});

test('cuerpoGemini: el papel de sistema va donde Gemini lo espera', () => {
  // Gemini NO tiene un turno `system` como DeepSeek: si se le manda como mensaje de
  // usuario, el modelo se lo toma como parte del guion y lo escribe dentro.
  const c = R.cuerpoGemini('eres un guionista', 'reescribe esto', 1234);
  assert.strictEqual(c.systemInstruction.parts[0].text, 'eres un guionista');
  assert.strictEqual(c.contents[0].parts[0].text, 'reescribe esto');
  // Lo que piensa sale del mismo tope: se piensa poco y con margen, para que 1234 sea lo que ESCRIBE.
  assert.strictEqual(c.generationConfig.maxOutputTokens, 1234 + R.MARGEN_PENSAR);
  assert.strictEqual(c.generationConfig.thinkingConfig.thinkingLevel, 'low');
});

test('conReintento503: un 503 se espera y se repite; lo demás sale a la primera', async () => {
  const esperas = [];
  const dormir = async ms => { esperas.push(ms); };
  const seguidas = (...st) => { let k = 0; const f = async () => ({ status: st[Math.min(k++, st.length - 1)] }); f.veces = () => k; return f; };
  const a = seguidas(503, 503, 200);
  assert.strictEqual((await R.conReintento503(a, { dormir })).status, 200);
  assert.deepStrictEqual([a.veces(), esperas], [3, R.ESPERAS_503_MS]);
  // Si sigue en 503 tras las esperas, se devuelve el 503: lo trata quien llama, como siempre.
  assert.strictEqual((await R.conReintento503(seguidas(503), { dormir, esperas: [1, 1] })).status, 503);
  for (const s of [200, 404, 429, 500]) {
    const f = seguidas(s);
    assert.strictEqual((await R.conReintento503(f, { dormir })).status, s);
    assert.strictEqual(f.veces(), 1, String(s));
  }
});

test('textoDeGemini: junta las partes, y aguanta una respuesta rara', () => {
  assert.strictEqual(R.textoDeGemini({ candidates: [{ content: { parts: [{ text: 'hola ' }, { text: 'mundo' }] } }] }), 'hola mundo');
  assert.strictEqual(R.textoDeGemini({}), '');
  assert.strictEqual(R.textoDeGemini({ candidates: [{}] }), '');
  assert.strictEqual(R.textoDeGemini(null), '');
});
