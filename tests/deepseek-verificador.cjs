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
  assert.equal(r.requestedModelId, verif.MODELO_VISION_DEEPSEEK);   // el cableado: lo pedido es lo que viaja
  const partes = visto.messages[0].content;
  assert.equal(partes.filter(x => x.type === 'image_url').length, 2, 'las dos miniaturas tienen que viajar');
  // La instrucción COMPARTIDA, no una copia: si cambia la pregunta, cambia para los cuatro verificadores.
  const fuente = await fs.readFile(path.join(__dirname, '../src/shared/image-verification.ts'), 'utf8');
  assert.equal(partes[0].text.slice(0, 20), fuente.match(/INSTRUCCIONES_VERIFICACION =\s*\n?\s*'([^']{20})/)[1]);
  assert.match(partes[1].text, /el polvo cruza el Atlántico/);
  // NO se pide `response_format: json_object`, y es a propósito: con el modo JSON activado,
  // `deepseek-flash` a veces termina de razonar y no emite nada. MEDIDO el 23-10-2026 con las
  // mismas imágenes: 8 imágenes CON json_object 5/6 y 4/6; SIN él, 6/6 y 6/6. Quien exige el
  // contrato de verdad es `leerVeredictos`, no el proveedor.
  assert.equal(visto.response_format, undefined,
    'el modo JSON del proveedor es justo lo que deja la respuesta en blanco');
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

// ── Y EL VALOR, aparte del cableado ───────────────────────────────────────────────────────────
//
// El test de arriba comprueba que el modelo configurado llega a la peticion. Este comprueba que
// el configurado es uno que EXISTE: `deepseek-chat` ya no figura en la lista oficial -- es un
// alias retirado de la V3.2 --, y de los dos vigentes solo `deepseek-flash` acepta imagenes
// (`deepseek-v4-pro` no). Medido contra la API el 23-10-2026: pedir `deepseek-chat` responde pero
// el campo `model` dice `deepseek-flash`, asi que ya nos redirigen.

test('el modelo por defecto es uno vigente y con visión', async () => {
  assert.equal(verif.MODELO_VISION_DEEPSEEK, 'deepseek-flash',
    'el único modelo de DeepSeek vigente que acepta imágenes');
});

test('CIPHER_DEEPSEEK_MODELO_VISION manda sobre el defecto, para probar otro sin tocar código', async () => {
  const antes = process.env.CIPHER_DEEPSEEK_MODELO_VISION;
  process.env.CIPHER_DEEPSEEK_MODELO_VISION = 'un-modelo-de-prueba';
  try {
    let visto;
    const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async (_u, init) => {
      visto = JSON.parse(init.body);
      return respuesta([{ id: 'c1', encaja: 9, ve: 'algo', problema: '' }]);
    } });
    await v(entrada(1));
    assert.equal(visto.model, 'un-modelo-de-prueba');
  } finally {
    if (antes === undefined) delete process.env.CIPHER_DEEPSEEK_MODELO_VISION;
    else process.env.CIPHER_DEEPSEEK_MODELO_VISION = antes;
  }
});

// ── UNA RESPUESTA CORTADA SE LLAMA POR SU NOMBRE ──────────────────────────────────────────────
//
// `deepseek-flash` RAZONA antes de contestar, y ese razonamiento sale del mismo presupuesto que la
// respuesta. Si se acaba antes de llegar al JSON, la API devuelve 200 con el contenido VACÍO y
// `finish_reason: "length"`. MEDIDO el 23-10-2026 con ocho miniaturas reales: con 2.000 tokens
// -- lo que había -- se cortaba, y eso tira el pase entero porque `verificadorSeguro` cuenta dos
// fallos seguidos. Le pasó a John con un vídeo de 48 escenas: "0 de 32 escenas cubiertas", con el
// saldo intacto. Con 8.000, cinco pases de cinco correctos contra la API real.

test('se le deja espacio de sobra para razonar: ocho mil tokens de salida', async () => {
  let visto;
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async (_u, init) => {
    visto = JSON.parse(init.body);
    return respuesta([{ id: 'c1', encaja: 9, ve: 'algo', problema: '' }]);
  } });
  await v(entrada(1));
  assert.equal(visto.max_tokens, 8000,
    'con 2.000 el modelo se corta razonando y el pase entero se cae');
});

test('si la respuesta viene cortada se dice ESO, no que el modelo no sabe', async () => {
  // El motivo mandaba a buscar el fallo donde no estaba: se culpó al tamaño de las miniaturas y
  // al saldo antes de dar con que era el presupuesto de salida.
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async () => ({
    ok: true, status: 200,
    text: async () => JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'length' }] }),
  }) });
  await assert.rejects(v(entrada(1)), e => {
    assert.equal(e.code, 'RESPONSE_INVALID');
    assert.match(e.message, /sin espacio para responder/);
    assert.match(e.message, /8000 tokens razonando/);
    return true;
  });
});

test('una respuesta envuelta en ```json se lee igual: ha contestado bien', async () => {
  // ANTES SE TIRABA, y tirarla es tirar una llamada ya pagada -- y dos seguidas declaran el
  // verificador caído y se llevan la pasada entera. MEDIDO el 4-11-2026: con `thinking: disabled`
  // el modelo envuelve la respuesta 6 veces de cada 13, y sin esto apagar el razonamiento es
  // imposible aunque sea nueve veces más rápido.
  const dentro = JSON.stringify({ sceneId: 'E8', motivo: '', veredictos: [{ id: 'c1', encaja: 9, ve: 'un penacho' }] });
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async () => ({
    ok: true, status: 200,
    text: async () => JSON.stringify({ choices: [{ message: { content: '```json\n' + dentro + '\n```' }, finish_reason: 'stop' }] }),
  }) });
  const r = await v(entrada(1));
  assert.equal(r.veredictos[0].encaja, 9);
  assert.equal(r.elegida, 'c1');
});

test('cuando el JSON no se puede leer de verdad, el motivo trae lo que llegó', async () => {
  // Sin la muestra, "no devolvió un JSON legible" no da por dónde empezar: no distingue entre
  // vacío, cortado a medias o con otra forma.
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async () => ({
    ok: true, status: 200,
    text: async () => JSON.stringify({ choices: [{ message: { content: 'Lo siento, no puedo ayudarte con eso.' }, finish_reason: 'stop' }] }),
  }) });
  await assert.rejects(v(entrada(1)), e => {
    assert.match(e.message, /Respondió:/);
    assert.match(e.message, /no puedo ayudarte/, 'tiene que verse lo que llegó');
    return true;
  });
  // El caso de la respuesta VACÍA ya no llega hasta aquí: se vuelve a preguntar antes
  // (ver REINTENTOS_VACIA), y lo cubre su propio test más abajo.
});

// ── UNA RESPUESTA EN BLANCO SE VUELVE A PREGUNTAR ─────────────────────────────────────────────
//
// `deepseek-flash` razona antes de contestar y A VECES SE QUEDA EN EL RAZONAMIENTO: termina con
// `finish_reason: "stop"` -- no es un corte por longitud -- y el contenido llega vacío. MEDIDO el
// 23-10-2026, doce llamadas con el prompt real y ocho miniaturas: CINCO vinieron vacías. Con ese
// 40 %, que caigan dos seguidas -- lo que `verificadorSeguro` cuenta para declarar el verificador
// caído -- pasa una de cada seis veces, y por eso el pase moría con "0 de 48 escenas cubiertas".

test('si viene en blanco se vuelve a preguntar, y a la segunda contesta', async () => {
  let llamadas = 0;
  const avisos = [];
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', avisar: m => avisos.push(m),
    fetcher: async () => {
      llamadas++;
      if (llamadas === 1) return { ok: true, status: 200,
        text: async () => JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] }) };
      return respuesta([{ id: 'c1', encaja: 9, ve: 'un ordenador antiguo', problema: '' }]);
    } });
  const r = await v(entrada(1));
  assert.equal(llamadas, 2, 'tenía que volver a preguntar');
  assert.equal(r.veredictos[0].encaja, 9, 'y quedarse con la respuesta buena');
  assert.ok(avisos.some(m => /se quedó en blanco/.test(m)), 'el parte lo cuenta: ' + avisos.join(' | '));
});

test('si viene en blanco tres veces seguidas, se declara con su motivo', async () => {
  let llamadas = 0;
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async () => {
    llamadas++;
    return { ok: true, status: 200,
      text: async () => JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] }) };
  } });
  await assert.rejects(v(entrada(1)), e => {
    assert.equal(e.code, 'RESPONSE_INVALID');
    assert.match(e.message, /en blanco 4 veces seguidas/);
    assert.match(e.message, /sin escribir el resultado/);
    return true;
  });
  assert.equal(llamadas, 4, 'el primero más tres reintentos');
});

test('un corte por longitud se reintenta una sola vez sin razonamiento largo', async () => {
  // Si se agotan los 8000 tokens razonando, reintenta una vez con `thinking: { type: 'disabled' }`
  // para no tumbar un montaje entero; si aún así se corta, se declara con su motivo.
  const cuerpos = [];
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', fetcher: async (_url, init) => {
    cuerpos.push(JSON.parse(init.body));
    return { ok: true, status: 200,
      text: async () => JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'length' }] }) };
  } });
  await assert.rejects(v(entrada(1)), e => /sin espacio para responder/.test(e.message));
  assert.equal(cuerpos.length, 2, 'el primero más un reintento sin razonamiento');
  assert.equal(cuerpos[0].thinking, undefined, 'el primer intento mantiene el razonamiento');
  assert.deepEqual(cuerpos[1].thinking, { type: 'disabled' }, 'el reintento apaga el razonamiento');
});

test('si el reintento sin razonamiento tras corte por longitud contesta, se aprovecha', async () => {
  let llamadas = 0;
  const avisos = [];
  const v = verif.crearVerificadorDeepseek({ apiKey: 'k', avisar: m => avisos.push(m),
    fetcher: async (_url, init) => {
      llamadas++;
      const body = JSON.parse(init.body);
      if (llamadas === 1) return { ok: true, status: 200,
        text: async () => JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'length' }] }) };
      assert.deepEqual(body.thinking, { type: 'disabled' });
      return respuesta([{ id: 'c1', encaja: 9, ve: 'un ordenador antiguo', problema: '' }]);
    } });
  const r = await v(entrada(1));
  assert.equal(llamadas, 2);
  assert.equal(r.veredictos[0].encaja, 9);
  assert.ok(avisos.some(m => /sin razonamiento largo/.test(m)));
});
