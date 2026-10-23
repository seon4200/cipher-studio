'use strict';
// GEMINI COMO DIRECTOR Y COMO VERIFICADOR, SIN TOCAR LA RED.
//
// Es el unico de los tres proveedores SIN coste, y eso trae dos trampas que se fijan aqui: el
// limite del nivel gratuito (429, que es temporal y no debe tumbar la pasada) y que el modelo del
// director y el del verificador tienen que ser DISTINTOS -- `gemini-3.8-flash` da 20 peticiones al
// dia, suficiente para dirigir un video pero no para las ~54 que miran imagenes.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, verif, direc, proveedor, escena;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-gem-'));
  const b = (entrada, salida) => require('esbuild').buildSync({ entryPoints: [path.join(__dirname, entrada)], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, salida) });
  b('../src/main/visuals/verificador-gemini.ts', 'v.cjs');
  b('../src/main/director/gemini.ts', 'd.cjs');
  b('../src/shared/director-provider.ts', 'p.cjs');
  b('../src/main/visuals/imagenes-escena.ts', 'e.cjs');
  verif = require(path.join(temp, 'v.cjs'));
  direc = require(path.join(temp, 'd.cjs'));
  proveedor = require(path.join(temp, 'p.cjs'));
  escena = require(path.join(temp, 'e.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const PNG = 'data:image/png;base64,' + Buffer.from('x'.repeat(60)).toString('base64');
const entrada = (n = 2) => ({
  necesidad: { escenaId: 'E8', frase: 'el polvo cruza el Atlántico', contextoAntes: [], contextoDespues: [],
    intencion: 'el penacho visto desde satélite', relacion: 'literal', consulta: 'Saharan dust plume', debeMostrar: 'un penacho de polvo' },
  candidatas: Array.from({ length: n }, (_, i) => ({ id: 'c' + (i + 1), titulo: 'foto ' + (i + 1), descripcion: '', fuente: 'wikimedia', dataUrl: PNG })),
});
const salida = veredictos => ({ output_text: JSON.stringify({ sceneId: 'E8', motivo: '', veredictos }) });

// ── El verificador ──────────────────────────────────────────────────────────────────────────────

test('puntúa las candidatas y la decisión la sigue calculando Cipher', async () => {
  let visto;
  const v = verif.crearVerificadorGemini({ cliente: { interactions: { create: async p => { visto = p; return salida([
    { id: 'c1', encaja: 3, ve: 'un bosque', problema: 'no es el penacho' },
    { id: 'c2', encaja: 9, ve: 'penacho sobre el océano', problema: '' }]); } } } });
  const r = await v(entrada());
  assert.equal(r.elegida, 'c2');
  assert.equal(visto.input.filter(x => x.type === 'image').length, 2);
  assert.equal(visto.input[0].text.slice(0, 20), (await fs.readFile(path.join(__dirname, '../src/shared/image-verification.ts'), 'utf8'))
    .match(/INSTRUCCIONES_VERIFICACION =\s*\n?\s*'([^']{20})/)[1]);   // la instrucción compartida, no una copia
  assert.match(visto.input[1].text, /el polvo cruza el Atlántico/);
  // Los Flash razonan en nivel medio por defecto y eso costaba de 124 a 158 s por llamada.
  assert.equal(visto.generation_config.thinking_level, 'low');
  assert.equal(visto.response_format.mime_type, 'application/json');
});

test('IGNORA lo que el modelo diga que eligió: solo valen los ids enviados', async () => {
  const v = verif.crearVerificadorGemini({ cliente: { interactions: { create: async () => salida([
    { id: 'c1', encaja: 9, ve: 'la buena', problema: '' },
    { id: 'c9', encaja: 10, ve: 'una que nadie envió', problema: '' }]) } } });
  await assert.rejects(v(entrada()), /verificación/i);
});

// EL LIMITE DEL NIVEL GRATUITO ES TEMPORAL, no definitivo: se espera y se reintenta. Si se tratara
// como fatal a la primera, cualquier racha de llamadas tumbaria la pasada entera.
test('un 429 del nivel gratuito se reintenta antes de rendirse', async () => {
  let llamadas = 0;
  const v = verif.crearVerificadorGemini({ esperaMs: 0, cliente: { interactions: { create: async () => {
    if (++llamadas < 3) throw Object.assign(new Error('429 Rate limit exceeded'), { status: 429 });
    return salida([{ id: 'c1', encaja: 9, ve: 'bien', problema: '' }, { id: 'c2', encaja: 2, ve: 'no', problema: 'x' }]);
  } } } });
  const r = await v(entrada());
  assert.equal(llamadas, 3);
  assert.equal(r.elegida, 'c1');
});

test('si el límite no cede, se declara con su código y para la pasada', async () => {
  const v = verif.crearVerificadorGemini({ esperaMs: 0, cliente: { interactions: { create: async () => {
    throw Object.assign(new Error('429 limit: 20 requests per day on Free Tier'), { status: 429 }); } } } });
  await assert.rejects(v(entrada()), e => e.code === 'USAGE_LIMIT');
});

test('los demás fallos se traducen al vocabulario que ya entiende el resto', async () => {
  for (const [error, esperado] of [
    [Object.assign(new Error('API key not valid'), { status: 403 }), 'AUTH_FAILED'],
    [Object.assign(new Error('not found'), { status: 404 }), 'MODEL_UNAVAILABLE'],
    [Object.assign(new Error('boom'), { status: 503 }), 'NETWORK'],
    [Object.assign(new Error('unsupported mime type for image'), { status: 400 }), 'IMAGE_UNSUPPORTED'],
  ]) {
    const v = verif.crearVerificadorGemini({ esperaMs: 0, cliente: { interactions: { create: async () => { throw error; } } } });
    await assert.rejects(v(entrada()), e => e.code === esperado, esperado);
  }
});

test('una respuesta que no es JSON no se da por buena', async () => {
  const v = verif.crearVerificadorGemini({ cliente: { interactions: { create: async () => ({ output_text: 'lo siento, no puedo' }) } } });
  await assert.rejects(v(entrada()), e => e.code === 'RESPONSE_INVALID');
});

test('sin clave no se construye el verificador, y se dice por qué', () => {
  const previo = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try { assert.throws(() => verif.crearVerificadorGemini(), e => e.code === 'AUTH_FAILED' && /GEMINI_API_KEY/.test(e.message)); }
  finally { if (previo !== undefined) process.env.GEMINI_API_KEY = previo; }
});

// ── UNA LLAMADA DE VISIÓN QUE NO VUELVE NO PUEDE CARGAR PARA SIEMPRE ─────────────────────────
//
// Las llamadas de visión no tenían plazo NINGUNO (el director sí): una colgada dejaba el pase de
// stock "cargando" sin error y sin pista, que es exactamente lo que se vio en pantalla. El vigía
// de la simulación del 22-10-2026 midió llamadas BUENAS de 34 a 122 s con las cuentas degradadas,
// así que el plazo tiene que ir por encima del peor éxito, no de la media.

test('si la visión no responde, vence el plazo con motivo, en vez de cargar para siempre', async () => {
  const v = verif.crearVerificadorGemini({ plazoMs: 50,
    cliente: { interactions: { create: () => new Promise(() => {}) } } });   // colgada de verdad
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  const e = await Promise.race([v(entrada()).catch(x => x), dormir(3_000).then(() => 'COLGADO')]);
  assert.notEqual(e, 'COLGADO', 'sin plazo, la llamada se queda en vuelo para siempre');
  assert.equal(e.code, 'PROVIDER_BUSY', 'el vencimiento no es culpa de la clave ni fatal: se reintenta');
  assert.match(String(e.message), /no respondió en \d+ s/);
  assert.match(String(e.message), /E8/, 'tiene que decir QUÉ escena estaba mirando');
});

test('el plazo de visión queda por encima del peor éxito medido, y no toca una llamada rápida', async () => {
  // 122 s fue una llamada que TERMINÓ BIEN con las cuentas degradadas: cortarla sería inventarse
  // un fallo. Y una respuesta normal tiene que pasar por el plazo sin notarlo.
  assert.ok(verif.PLAZO_VISION_MS >= 150_000, 'el plazo cortaría llamadas que terminaron bien');
  const v = verif.crearVerificadorGemini({ plazoMs: 5_000, cliente: { interactions: { create: async () => salida([
    { id: 'c1', encaja: 2, ve: 'otra cosa', problema: 'no es' }, { id: 'c2', encaja: 9, ve: 'lo pedido', problema: '' }]) } } });
  assert.equal((await v(entrada())).elegida, 'c2');
});

// ── La prueba inicial, que estaba calibrada contra UN modelo ─────────────────────────────────────
//
// Exigia que el cuadrado rojo llegara al umbral de produccion (8). MEDIDO: Gemini da 7 al rojo y 3
// al azul de forma constante, y aun asi VE perfectamente -- con fotos reales da 10 a la correcta.
// Un cuadrado de 64 px no es una fotografia. Lo que hay que descartar es un modelo que NO MIRA.
test('la prueba inicial mide que el modelo DISTINGUE, no cómo puntúa', async () => {
  const con = (rojo, azul) => escena.comprobarVerificacion(async () => ({
    veredictos: [{ id: 'c1', encaja: rojo, ve: '', problema: '' }, { id: 'c2', encaja: azul, ve: '', problema: '' }],
    elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }));
  await con(7, 3);                                                  // lo que da Gemini: PASA
  await con(10, 0);                                                 // lo que da ChatGPT: PASA
  await assert.rejects(con(5, 5), /no distingue/);                  // no mira: puntúa igual
  await assert.rejects(con(3, 1), /no distingue/);                  // separa, pero no reconoce el rojo
  await assert.rejects(con(9, 8), /no distingue/);                  // acepta la equivocada
});

// ── El director ─────────────────────────────────────────────────────────────────────────────────

const cliente = (texto, extra = {}) => ({ interactions: { create: async () => ({ id: 'int_1', output_text: texto, ...extra }) } });
const guion = { schemaVersion: 1, scriptText: 'un guion', fps: 30,
  scenes: [{ id: 's1', phraseIndex: 0, text: 'frase', category: 'original', startFrame: 0, frames: 60, contextBefore: [], contextAfter: [] }] };

test('el director devuelve el plan y dice con qué modelo', async () => {
  const d = direc.geminiDirector({ apiKey: 'x', modelo: 'gemini-3.8-flash', cliente: cliente('{"scenes":[{"id":"s1"}]}') });
  let meta;
  assert.deepEqual(await d.propose(guion, new AbortController().signal, v => { meta = v; }), { scenes: [{ id: 's1' }] });
  assert.equal(meta.actualModelId, 'gemini-3.8-flash');
});

test('lee el JSON aunque venga envuelto, y rechaza lo ilegible', async () => {
  const d = direc.geminiDirector({ apiKey: 'x', cliente: cliente('```json\n{"scenes":[{"id":"s1"}]}\n```') });
  assert.deepEqual(await d.propose(guion, new AbortController().signal), { scenes: [{ id: 's1' }] });
  const malo = direc.geminiDirector({ apiKey: 'x', cliente: cliente('{"scenes":[{"id":') });
  await assert.rejects(malo.propose(guion, new AbortController().signal), /No se aplicó ninguna escena/);
});

// MEDIDO en una pasada real: Gemini devolvio 503 "is currently experiencing high demand" y el
// mensaje generico decia solo "No se pudo completar la direccion editorial con Gemini". Eso no deja
// distinguir un servidor saturado -- que se arregla esperando o cambiando de modelo -- de un fallo
// de configuracion, que no.
test('un 503 del proveedor se explica como saturación, no como fallo de Cipher', async () => {
  const d = direc.geminiDirector({ apiKey: 'x', cliente: { interactions: { create: async () => {
    throw Object.assign(new Error('503 gemini-3.6-flash is currently experiencing high demand, spikes in demand are usually temporary.'),
      { status: 503, name: 'InternalServerError' }); } } } });
  await assert.rejects(d.propose(guion, new AbortController().signal),
    e => /saturados/.test(e.message) && /otro modelo/.test(e.message) && e.retryable === true);
});

// MEDIDO en un dia real: tres intentos manuales perdidos y ~10 min porque un 503 paraba la pasada
// entera. Dirigir es UNA llamada; un 503 es "vuelve en un minuto".
test('un 503 se reintenta solo, y el segundo intento vale', async () => {
  let n = 0;
  const avisos = [];
  const d = direc.geminiDirector({ apiKey: 'x', alProgreso: m => avisos.push(m), cliente: { interactions: { create: async () => {
    if (++n === 1) throw Object.assign(new Error('503 high demand'), { status: 503 });
    return { id: 'i', output_text: '{"scenes":[{"id":"s1"}]}' };
  } } } });
  assert.deepEqual(await d.propose(guion, new AbortController().signal), { scenes: [{ id: 's1' }] });
  assert.equal(n, 2);
  assert.match(avisos.join(' '), /saturado.*reintento/i);
});

test('si el modelo sigue saturado se CAMBIA a otro, y se dice cuál dirigió', async () => {
  const vistos = [];
  const avisos = [];
  let meta;
  const d = direc.geminiDirector({ apiKey: 'x', modelo: 'gemini-3.8-flash', alProgreso: m => avisos.push(m),
    cliente: { interactions: { create: async p => {
      vistos.push(p.model);
      if (p.model === 'gemini-3.8-flash') throw Object.assign(new Error('503 high demand'), { status: 503 });
      return { id: 'i', output_text: '{"scenes":[{"id":"s1"}]}' };
    } } } });
  assert.deepEqual(await d.propose(guion, new AbortController().signal, v => { meta = v; }), { scenes: [{ id: 's1' }] });
  assert.deepEqual(vistos.slice(0, 2), ['gemini-3.8-flash', 'gemini-3.8-flash']);   // primero reintenta
  assert.equal(vistos[2], 'gemini-3.6-flash');                                      // luego cambia
  assert.equal(meta.actualModelId, 'gemini-3.6-flash');                             // y el acta lo dice
  assert.match(avisos.join(' '), /en vez de gemini-3\.8-flash/);
});

// Insistir con una clave mala solo gasta minutos para acabar igual.
test('lo que NO es un bache del proveedor no se reintenta', async () => {
  for (const [estado, veces] of [[403, 1], [404, 1], [429, 1]]) {
    let n = 0;
    const d = direc.geminiDirector({ apiKey: 'x', cliente: { interactions: { create: async () => {
      n++; throw Object.assign(new Error('fallo ' + estado), { status: estado });
    } } } });
    await assert.rejects(d.propose(guion, new AbortController().signal));
    assert.equal(n, veces, 'estado ' + estado);
  }
});

test('cualquier otro fallo dice QUÉ pasó, no solo que pasó algo', async () => {
  const d = direc.geminiDirector({ apiKey: 'x', cliente: { interactions: { create: async () => {
    throw Object.assign(new Error('algo muy concreto salió mal'), { status: 418 }); } } } });
  await assert.rejects(d.propose(guion, new AbortController().signal), e => /algo muy concreto/.test(e.message));
});

test('el límite del nivel gratuito se explica como lo que es: temporal', async () => {
  const d = direc.geminiDirector({ apiKey: 'x', cliente: { interactions: { create: async () => {
    throw Object.assign(new Error('429 quota exceeded'), { status: 429 }); } } } });
  await assert.rejects(d.propose(guion, new AbortController().signal), e => /nivel gratuito/.test(e.message) && e.retryable === true);
});

// ── Los modelos y el selector ───────────────────────────────────────────────────────────────────

test('director y verificador usan modelos DISTINTOS, y por una razón medida', async () => {
  const v = await fs.readFile(path.join(__dirname, '../src/main/visuals/verificador-gemini.ts'), 'utf8');
  const d = await fs.readFile(path.join(__dirname, '../src/main/director/gemini.ts'), 'utf8');
  assert.match(v, /MODELO_VISION_POR_DEFECTO = 'gemini-3\.5-flash-lite'/);   // rápido y con cupo
  assert.match(d, /MODELO_DIRECTOR_POR_DEFECTO = 'gemini-3\.8-flash'/);      // mejor, y 1 llamada basta
  assert.match(v, /20 \*\*peticiones al dia\*\*|20 peticiones al dia/);      // el porqué queda escrito
});

// ACTIVARLO EN LA LISTA COMPARTIDA NO BASTABA. El desplegable tenía su PROPIA copia escrita a
// mano, con Claude y Gemini en `disabled` y el texto "próximamente": se activaron por dentro y
// seguían sin poder elegirse. Ahora las opciones salen de `DIRECTOR_PROVIDERS` y esto lo vigila.
test('el desplegable del director no lleva una lista propia: sale de DIRECTOR_PROVIDERS', async () => {
  const panel = await fs.readFile(path.join(__dirname, '../src/renderer/src/components/DirectorSettingsPanel.tsx'), 'utf8');
  assert.match(panel, /DIRECTOR_PROVIDERS\.map/);
  // Solo las opciones, no los comentarios: ninguna puede nombrar un proveedor a mano ni decir
  // "próximamente", que es lo que impedía elegirlos.
  const opciones = panel.match(/<option[^>]*>/g) || [];
  for (const o of opciones) {
    assert.doesNotMatch(o, /value="(anthropic|gemini)"/, o);
    assert.doesNotMatch(o, /próximamente/, o);
  }
  // Y el panel tiene que darlos por listos, o el botón de construir se queda bloqueado.
  assert.match(panel, /providerId === 'anthropic' \|\| providerId === 'gemini'/);
});

test('Gemini queda disponible sin quitar los otros', () => {
  const ids = proveedor.DIRECTOR_PROVIDERS.filter(p => p.status === 'available').map(p => p.id);
  for (const id of ['chatgpt', 'deepseek', 'anthropic', 'gemini']) assert.ok(ids.includes(id), id);
  assert.deepEqual(proveedor.normalizeDirectorPreference('gemini', ''), { providerId: 'gemini', modelId: 'gemini-3.8-flash' });
  assert.deepEqual(proveedor.normalizeDirectorPreference('gemini', 'gemini-3.6-flash'), { providerId: 'gemini', modelId: 'gemini-3.6-flash' });
});

// ── UNA LLAMADA QUE NO VUELVE NO PUEDE PARAR LA PASADA ───────────────────────────────────────
//
// El director recibia un `AbortController` que nadie abortaba nunca y la llamada no llevaba plazo
// propio. Si Google no contestaba, la pasada esperaba PARA SIEMPRE -- y lo peor: ni reintentaba ni
// bajaba de modelo, porque esas dos cosas solo saltan ante un ERROR y un cuelgue no lo es.
//
// MEDIDO en una pasada real: cinco minutos con la carpeta de la tirada vacia, sin acta, sin
// reintento y sin cambio de modelo. Al agotarse el plazo se trata como saturacion, que es lo que
// suele ser, y asi entra en la maquinaria que ya existia.
test('si Gemini no responde, se agota el plazo y se prueba con otro modelo', async () => {
  const pedidos = [];
  const cliente = { interactions: { create: async p => {
    pedidos.push(p.model);
    // El primer modelo se queda colgado para siempre; el segundo responde.
    if (pedidos.length === 1) return new Promise(() => {});
    return { output_text: JSON.stringify({ scenes: [] }) };
  } } };
  const d = direc.geminiDirector({ apiKey: 'x', cliente, modelo: 'gemini-3.8-flash' });
  // Dos escenas -> el plazo por intento es el suelo de 120 s, demasiado para una prueba; se
  // comprueba el comportamiento con un reloj falso.
  const reloj = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => reloj(fn, Math.min(ms, 25));
  try {
    await d.propose({ scriptText: 'x', fps: 30, scenes: [{ id: 'a', text: 'uno' }] },
      new AbortController().signal, () => {});
  } finally { globalThis.setTimeout = reloj; }
  assert.ok(pedidos.length >= 2, 'tras el cuelgue tenía que intentarlo otra vez, no esperar sin fin');
});

// EL PLAZO SALE DE 46 DIRECCIONES MEDIDAS, no de una estimación. La primera versión ponía 120 s
// y habría cortado 22 de esas 46 llamadas que terminaron BIEN:
//     mediana 117,6 s · percentil 90 224,2 s · máxima 308,3 s
// Cortar a un director que estaba a punto de responder pierde la pasada entera, así que el suelo
// es el primer valor que no se lleva nada por delante.
test('el plazo del director no corta ninguna dirección de las que ya funcionaron', () => {
  const plazo = e => 420_000 + e * 4_000;        // mismo cálculo que `plazoDirector`
  // Las más lentas que se midieron de verdad, con su número de escenas.
  for (const [segundos, escenas] of [[308.3, 14], [226.4, 37], [224.2, 44], [170.4, 37], [117.6, 14]])
    assert.ok(segundos * 1000 < plazo(escenas),
      `${segundos}s con ${escenas} escenas se habría cortado con un plazo de ${plazo(escenas) / 1000}s`);
  // Y sigue siendo un techo real: no crece sin límite en los guiones largos.
  assert.ok(plazo(150) < 20 * 60_000, 'el plazo por intento no puede pasarse del techo general');
});

// ── UNA RESPUESTA CORTADA SE DICE POR SU NOMBRE ──────────────────────────────────────────────
//
// El director escribe mucho por escena, y sin pedir tope mandaba el de por defecto del modelo.
// Al pasarse, la respuesta llega a medias y el JSON no cierra. MEDIDO en una pasada real: la
// dirección murió con "La propuesta de Gemini no es JSON válido" -- que suena a que el modelo
// contestó mal, cuando la verdad era que se quedó sin espacio. Ese mensaje manda a buscar el
// fallo donde no está, y costó una pasada entera averiguarlo.
test('se pide tope de salida, y un corte por longitud se declara como tal', async () => {
  let pedido;
  const cliente = { interactions: { create: async p => {
    pedido = p;
    return { output_text: '{"scenes":[{"id":"s1"', finish_reason: 'MAX_TOKENS' };
  } } };
  const d = direc.geminiDirector({ apiKey: 'x', cliente, modelo: 'gemini-3.8-flash' });
  const e = await d.propose({ scriptText: 'x', fps: 30, scenes: [{ id: 's1', text: 'uno' }] },
    new AbortController().signal, () => {}).catch(x => x);

  assert.ok(pedido.generation_config.max_output_tokens >= 32_000,
    'sin tope explícito manda el del modelo, que se queda corto para un guion largo');
  assert.equal(e.code, 'PLAN_RESPONSE');
  assert.match(String(e.message), /se cortó por longitud/);
  assert.doesNotMatch(String(e.message), /no es JSON válido/,
    'decir "JSON inválido" manda a buscar el fallo donde no está');
});

test('una respuesta completa NO se confunde con una cortada', async () => {
  const cliente = { interactions: { create: async () => ({
    output_text: '{"scenes":[]}', finish_reason: 'STOP' }) } };
  const d = direc.geminiDirector({ apiKey: 'x', cliente });
  const r = await d.propose({ scriptText: 'x', fps: 30, scenes: [{ id: 's1', text: 'uno' }] },
    new AbortController().signal, () => {});
  assert.deepEqual(r, { scenes: [] });
});

// ── GEMINI LEE EL JSON CON EL MISMO LECTOR QUE CHATGPT ───────────────────────────────────────
//
// Tenía una COPIA del lector antiguo, así que la poda de llaves sobrantes —que salvó 27 escenas
// completas de una respuesta de gpt-6-luna— no le aplicaba: con una llave de más habría perdido
// el vídeo igual. Dos lectores que hacen lo mismo se desincronizan en cuanto uno se arregla.
test('una llave de cierre de más tampoco tumba al director de Gemini', async () => {
  const escena = n => '{"id":"' + n + '","visualIntent":"algo","searchQueries":["una"],"sourceStart":0}';
  // Cada escena cerrada con `}}`, tal como lo devolvió el modelo en la pasada real.
  const roto = '{"scenes":[' + ['s1', 's2'].map(n => escena(n) + '}').join(',') + ']}';
  assert.throws(() => JSON.parse(roto), 'el fixture tiene que ser JSON inválido de verdad');
  const cliente = { interactions: { create: async () => ({ output_text: roto, finish_reason: 'STOP' }) } };
  const d = direc.geminiDirector({ apiKey: 'x', cliente });
  const r = await d.propose({ scriptText: 'x', fps: 30,
    scenes: [{ id: 's1', text: 'uno' }, { id: 's2', text: 'dos' }] }, new AbortController().signal, () => {});
  assert.equal(r.scenes.length, 2, 'las dos escenas estaban completas: no se pueden perder');
  assert.deepEqual(r.scenes.map(s => s.id), ['s1', 's2']);
});

test('el lector de Gemini NO es una copia: es el compartido', () => {
  const src = require('node:fs').readFileSync(path.join(__dirname, '../src/main/director/gemini.ts'), 'utf8');
  assert.match(src, /import \{ leerJsonDelModelo \} from '\.\.\/siwc\/runtime'/);
  assert.ok(!/^function leerJsonDelModelo/m.test(src), 'volvió la copia, que se desincroniza sola');
});
