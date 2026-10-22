'use strict';
// DEEPSEEK COMO VERIFICADOR VISUAL, SIN TOCAR LA RED.
//
// La creencia "DeepSeek no ve imagenes" quedo desmentida el 22-10-2026 con sondas directas:
// acepta `image_url`, valida el base64 en el servidor y distingue 4/4 en rojo/azul cruzado. Con
// la pregunta real de Cipher y 8 miniaturas reales: 3,5 s, contrato JSON a la primera y criterio
// fino. Lo que se fija aqui: mismo contrato que los otros verificadores, mismos codigos de error,
// plazo que nunca deja una llamada en vuelo para siempre, y la clave JAMAS en un mensaje.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, verif;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-ds-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/verificador-deepseek.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'd.cjs') });
  verif = require(path.join(temp, 'd.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const PNG = 'data:image/png;base64,' + Buffer.from('x'.repeat(60)).toString('base64');
const entrada = (n = 2) => ({
  necesidad: { escenaId: 'E8', frase: 'el polvo cruza el Atlántico', contextoAntes: [], contextoDespues: [],
    intencion: 'el penacho visto desde satélite', relacion: 'literal', consulta: 'Saharan dust plume', debeMostrar: 'un penacho de polvo' },
  candidatas: Array.from({ length: n }, (_, i) => ({ id: 'c' + (i + 1), titulo: 'foto ' + (i + 1), descripcion: '', fuente: 'pixabay', dataUrl: PNG })),
});
const respuesta = veredictos => ({ ok: true, status: 200,
  text: async () => JSON.stringify({ choices: [{ message: { content: JSON.stringify({ sceneId: 'E8', motivo: '', veredictos }) } }] }) });

test('puntúa las candidatas con el contrato compartido, y la decisión la calcula Cipher', async () => {
  let visto;
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async (_u, init) => {
    visto = JSON.parse(init.body);
    return respuesta([
      { id: 'c1', encaja: 3, ve: 'un bosque', problema: 'no es el penacho' },
      { id: 'c2', encaja: 9, ve: 'penacho sobre el océano', problema: '' }]);
  } });
  const r = await v(entrada());
  assert.equal(r.elegida, 'c2');
  assert.equal(r.requestedModelId, 'deepseek-chat');
  const partes = visto.messages[0].content;
  assert.equal(partes.filter(x => x.type === 'image_url').length, 2, 'las dos miniaturas tienen que viajar');
  // La instrucción COMPARTIDA, no una copia: si cambia la pregunta, cambia para los cuatro verificadores.
  const fuente = await fs.readFile(path.join(__dirname, '../src/shared/image-verification.ts'), 'utf8');
  assert.equal(partes[0].text.slice(0, 20), fuente.match(/INSTRUCCIONES_VERIFICACION =\s*\n?\s*'([^']{20})/)[1]);
  assert.match(partes[1].text, /el polvo cruza el Atlántico/);
  assert.equal(visto.response_format.type, 'json_object');
  assert.ok(visto.max_tokens >= 1000, 'sin tope de salida la respuesta larga se corta a medias');
});

test('un 429 de ritmo se reintenta antes de rendirse; si insiste, se declara USAGE_LIMIT', async () => {
  let llamadas = 0;
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async () => {
    llamadas++;
    if (llamadas === 1) return { ok: false, status: 429, text: async () => 'rate limit' };
    return respuesta([{ id: 'c1', encaja: 9, ve: 'bien', problema: '' }]);
  } });
  const r = await v(entrada(1));
  assert.equal(r.elegida, 'c1');
  assert.equal(llamadas, 2, 'el primer 429 se reintenta solo');
});

test('los fallos hablan el vocabulario que `verificadorSeguro` ya entiende', async () => {
  const con = estado => verif.crearVerificadorDeepseek({ apiKey: 'k',
    fetcher: async () => ({ ok: false, status: estado, text: async () => 'Insufficient Balance' }) })(entrada());
  // El 402 de DeepSeek es "sin saldo": no mejora reintentando, y el usuario tiene que saberlo.
  assert.equal((await con(402).catch(e => e)).code, 'USAGE_LIMIT');
  assert.equal((await con(401).catch(e => e)).code, 'AUTH_FAILED');
  assert.equal((await con(500).catch(e => e)).code, 'NETWORK');
});

test('una respuesta que no es JSON no se da por buena', async () => {
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async () => ({ ok: true, status: 200,
    text: async () => JSON.stringify({ choices: [{ message: { content: 'lo siento, no puedo' } }] }) }) });
  await assert.rejects(v(entrada()), e => e.code === 'RESPONSE_INVALID');
});

test('sin clave no se construye, y se dice por qué; y LA CLAVE NO SALE en ningún error', async () => {
  const previa = process.env.DEEPSEEK_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  try { assert.throws(() => verif.crearVerificadorDeepseek(), e => e.code === 'AUTH_FAILED' && /DEEPSEEK_API_KEY/.test(e.message)); }
  finally { if (previa !== undefined) process.env.DEEPSEEK_API_KEY = previa; }

  const e = await verif.crearVerificadorDeepseek({ apiKey: 'sk-secreta-no-sale',
    fetcher: async () => ({ ok: false, status: 401, text: async () => 'auth' }) })(entrada()).catch(x => x);
  assert.ok(!String(e.message).includes('sk-secreta-no-sale'), 'el error llevaba la clave');
});

test('si DeepSeek no responde, vence el plazo con motivo, en vez de cargar para siempre', async () => {
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', plazoMs: 50,
    fetcher: () => new Promise(() => {}) });                                 // colgada de verdad
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  const e = await Promise.race([v(entrada()).catch(x => x), dormir(3_000).then(() => 'COLGADO')]);
  assert.notEqual(e, 'COLGADO', 'sin plazo, la llamada se queda en vuelo para siempre');
  assert.equal(e.code, 'PROVIDER_BUSY');
  assert.match(String(e.message), /no respondió en \d+ s/);
  assert.match(String(e.message), /E8/, 'tiene que decir QUÉ escena estaba mirando');
  // Y el suelo real queda muy por encima del peor éxito medido (3,5 s el lote de 8).
  assert.ok(verif.PLAZO_VISION_DEEPSEEK_MS >= 60_000);
});
