'use strict';
// ANTIGRAVITY COMO DIRECTOR, CON UN `agy` DE MENTIRA.
//
// El de verdad no se lanza aqui: gastaria cupo de la suscripcion de John, y desde una prueba
// automatica seria justo el "agente de terceros envolviendo agy" que Google no admite. El falso
// imita lo que dicen las paginas oficiales (lineas JSON `init` / `result`, la entrada por stdin)
// y deja escrito que recibio, para comprobar COMO lo llama CIPHER.
//
// Se ejecuta con:   node --test tests/director-antigravity.cjs

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, A, D, P, V, falso, llamadas;
before(async () => {
  temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'cipher-agy-test-'));
  const b = (entrada, salida) => require('esbuild').buildSync({ entryPoints: [path.join(__dirname, entrada)], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, salida), logLevel: 'error' });
  b('../src/main/director/agy.ts', 'a.cjs');
  b('../src/main/director/antigravity.ts', 'd.cjs');
  b('../src/shared/director-provider.ts', 'p.cjs');
  b('../src/main/director/validate.ts', 'v.cjs');
  A = require(path.join(temp, 'a.cjs'));
  D = require(path.join(temp, 'd.cjs'));
  P = require(path.join(temp, 'p.cjs'));
  V = require(path.join(temp, 'v.cjs'));
  falso = path.join(temp, 'agy-falso.cjs');
  llamadas = path.join(temp, 'llamadas.jsonl');
  fs.writeFileSync(falso, AGY_FALSO);
});
after(async () => { await fsp.rm(temp, { recursive: true, force: true }); });

// ── El `agy` falso ─────────────────────────────────────────────────────────────────────────────
// Lee el encargo por la entrada, saca los ids de "DATOS:" y contesta segun AGY_FALSO_MODO.
const AGY_FALSO = String.raw`
const fs = require('fs');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('agy 9.9.9 (falso)'); process.exit(0); }
const valor = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const modo = process.env.AGY_FALSO_MODO || 'bien';
let entrada = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (t) => { entrada += t; });
process.stdin.on('end', () => {
  const linea = JSON.parse(entrada.trim().split('\n')[0]);
  const prompt = linea.message.content;
  const esquema = valor('--json-schema');
  const marca = prompt.lastIndexOf('DATOS:\n');
  const datos = marca >= 0 ? JSON.parse(prompt.slice(marca + 7)) : { scenes: [] };
  const ids = datos.scenes.map((s) => s.id);
  const previas = fs.existsSync(process.env.AGY_FALSO_LLAMADAS) ? fs.readFileSync(process.env.AGY_FALSO_LLAMADAS, 'utf8').trim().split('\n').filter(Boolean).length : 0;
  fs.appendFileSync(process.env.AGY_FALSO_LLAMADAS, JSON.stringify({ args, ids, prompt: prompt.slice(-4000).includes('EN EL INTENTO ANTERIOR') ? 'repeticion' : 'normal',
    cwd: process.cwd(), cwdVacio: fs.readdirSync(process.cwd()).length === 0,
    moldeExiste: esquema ? fs.existsSync(esquema) : null, moldeDentro: esquema ? esquema.startsWith(process.cwd()) : null,
    nota: (prompt.match(/EN EL INTENTO ANTERIOR[^\n]*/) || [''])[0] }) + '\n');
  const escena = (id, vacio) => ({ id, visualIntent: 'Mostrar ' + id, visualProposal: { idea: 'idea ' + id,
    visibleTarget: vacio ? '' : 'objetivo ' + id, relation: 'literal', rationale: 'porque ' + id, essentialElements: ['cosa ' + id], optionalDetails: [] },
    searchQueries: ['query ' + id, 'city street'], imageSearch: { kind: 'foto', queries: ['photo ' + id], mustShow: 'se ve ' + id },
    onScreenTitle: 'Titulo ' + id, onScreenLabels: ['UNO', 'DOS', 'TRES'], onScreenCaption: '', sourceStart: -1 });
  const sale = (o) => process.stdout.write(JSON.stringify(o) + '\n');
  const fin = (r) => { sale({ event: 'init', conversation_id: 'conv-' + previas, init: { cwd: process.cwd(), tools: [], permission_mode: 'request-review' } });
    sale({ event: 'result', result: { conversation_id: 'conv-' + previas, duration_seconds: 1, num_turns: 1, usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 }, ...r } }); };
  if (modo === 'auth') { process.stderr.write('Error: authentication required. Run agy to sign in (john@example.com)\n'); process.exit(1); }
  if (modo === 'mudo') process.exit(0);
  if (modo === 'cupo' || (modo === 'cupo-en-S9' && ids.includes('S9')))
    { fin({ status: 'ERROR', response: '', error: 'RESOURCE_EXHAUSTED: Individual quota reached' }); process.exit(1); }
  if (modo === 'molde-no' && esquema) { fin({ status: 'ERROR', response: '', error: 'invalid --json-schema: unsupported keyword' }); process.exit(1); }
  if (prompt.startsWith('Responde exactamente')) { fin({ status: 'SUCCESS', response: 'listo\n' }); process.exit(0); }
  const vacio = modo === 'vacio-una-vez' && ids.includes('S5') && !prompt.includes('EN EL INTENTO ANTERIOR');
  const propuesta = { scenes: ids.map((id) => escena(id, vacio && id === 'S5')) };
  if (modo === 'molde-no' || modo === 'texto') fin({ status: 'SUCCESS', response: 'Aqui va:\n` + '```json' + String.raw`\n' + JSON.stringify(propuesta) + '\n` + '```' + String.raw`' });
  else fin({ status: 'SUCCESS', response: JSON.stringify(propuesta), structured_output: propuesta, json_schema: {} });
  process.exit(0);
});
`;

const escenas = (n) => Array.from({ length: n }, (_, i) => ({ id: 'S' + (i + 1), phraseIndex: i, text: 'frase ' + (i + 1),
  category: 'original', startFrame: i * 30, frames: 30, contextBefore: [], contextAfter: [] }));
const entrada = (n) => ({ schemaVersion: 1, scriptText: 'guion de prueba', fps: 30, scenes: escenas(n) });
const leerLlamadas = () => fs.existsSync(llamadas) ? fs.readFileSync(llamadas, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
const director = (o = {}) => D.antigravityDirector({ binario: process.execPath, argsPrevios: [falso], esperaReintentoMs: 1,
  plazoParteMs: 60_000, ...o });
const preparar = (modo) => {
  process.env.AGY_FALSO_MODO = modo;
  process.env.AGY_FALSO_LLAMADAS = llamadas;
  try { fs.rmSync(llamadas); } catch (e) { /* no habia */ }
};

test('dirige en partes, por la entrada y en una carpeta vacia; la respuesta pasa el validador', async () => {
  preparar('bien');
  const avisos = [];
  const meta = {};
  const registro = path.join(temp, 'registro.jsonl');
  const r = await director({ modelo: 'gemini-4-hydrogen-medium', escenasPorParte: 8, registro, alProgreso: (m) => avisos.push(m) })
    .propose(entrada(20), new AbortController().signal, (m) => Object.assign(meta, m));
  assert.equal(r.scenes.length, 20);
  assert.equal(V.validateDirectorProposal(entrada(20), r).length, 20);
  const ll = leerLlamadas();
  assert.equal(ll.length, 3, 'tres partes: 8 + 8 + 4');
  assert.deepEqual(ll.map((l) => l.ids.length).sort(), [4, 8, 8]);
  for (const l of ll) {
    assert.ok(l.cwdVacio, 'el espacio de trabajo de agy es una carpeta vacia');
    assert.equal(l.moldeExiste, true, 'el molde existe mientras agy trabaja');
    assert.equal(l.moldeDentro, false, 'y esta FUERA del espacio de trabajo');
    assert.ok(!l.args.includes('-p') && !l.args.includes('--print'), 'el encargo no va en la linea de ordenes');
    assert.ok(l.args.join(' ').includes('--input-format stream-json --output-format stream-json'));
    assert.ok(l.args.join(' ').includes('--model gemini-4-hydrogen-medium'));
    assert.ok(l.args.join(' ').includes('--mode accept-edits'));
    assert.ok(!fs.existsSync(l.cwd), 'la carpeta se borra al acabar');
  }
  assert.equal(meta.actualModelId, 'gemini-4-hydrogen-medium');
  assert.match(meta.providerResponseId, /^conv-/);
  assert.ok(avisos.some((m) => /3 partes/.test(m)), avisos.join(' | '));
  assert.ok(avisos.some((m) => /dirección completa/.test(m)));
  const notas = fs.readFileSync(registro, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(notas.length, 3);
  assert.ok(notas.every((n) => n.ok && n.uso && n.uso.total_tokens === 15 && n.modelo === 'gemini-4-hydrogen-medium'));
  assert.ok(notas.every((n) => !('prompt' in n) && !('respuesta' in n)), 'el registro no guarda ni el guion ni la respuesta');
});

test('si una parte trae un campo vacio, se repite SOLO esa parte, diciendo que fallo', async () => {
  preparar('vacio-una-vez');
  const avisos = [];
  const r = await director({ escenasPorParte: 4, alProgreso: (m) => avisos.push(m) })
    .propose(entrada(12), new AbortController().signal);
  assert.equal(r.scenes.length, 12);
  const ll = leerLlamadas();
  assert.equal(ll.length, 4, 'tres partes y una repeticion');
  const conS5 = ll.filter((l) => l.ids.includes('S5'));
  assert.equal(conS5.length, 2);
  assert.match(conS5[1].nota, /visibleTarget/);
  assert.ok(avisos.some((m) => /se repite solo esa parte/.test(m)));
});

test('sin haber entrado con la cuenta: lo dice claro y sin el correo', async () => {
  preparar('auth');
  await assert.rejects(director().propose(entrada(3), new AbortController().signal),
    (e) => e.code === 'CREDENTIALS' && /escribe agy/.test(e.message) && !/@/.test(e.message));
  assert.equal(leerLlamadas().length, 1, 'no se insiste: entrar es cosa de John');
});

test('sin cupo: no se insiste ni se cambia de modelo', async () => {
  preparar('cupo');
  await assert.rejects(director({ modelo: 'gemini-4-carbon-medium' }).propose(entrada(3), new AbortController().signal),
    (e) => e.code === 'USAGE_LIMIT' && /Gemini 4 Carbon/.test(e.message) && /otro modelo/.test(e.message));
  const ll = leerLlamadas();
  assert.equal(ll.length, 1, 'una sola llamada');
  assert.ok(ll[0].args.join(' ').includes('--model gemini-4-carbon-medium'));
});

test('si una parte falla sin remedio, las que faltan no se piden', async () => {
  preparar('cupo-en-S9');
  await assert.rejects(director({ escenasPorParte: 4, aLaVez: 1 }).propose(entrada(16), new AbortController().signal),
    (e) => e.code === 'USAGE_LIMIT');
  assert.equal(leerLlamadas().length, 3, 'partes 1, 2 y 3; la 4 ya no');
});

test('agy que termina sin escribir nada: se dice por su nombre', async () => {
  preparar('mudo');
  await assert.rejects(director().propose(entrada(2), new AbortController().signal),
    (e) => e.code === 'DIRECTOR_ERROR' && /sin escribir nada/.test(e.message));
});

test('si agy no acepta el molde, se sigue sin el y se lee el texto', async () => {
  preparar('molde-no');
  const r = await director({ escenasPorParte: 3, aLaVez: 1 }).propose(entrada(6), new AbortController().signal);
  assert.equal(r.scenes.length, 6);
  const ll = leerLlamadas();
  assert.equal(ll.length, 3, 'primera con molde (falla), luego las dos partes sin molde');
  assert.equal(ll[0].moldeExiste, true);
  assert.equal(ll[1].moldeExiste, null);
  assert.equal(ll[2].moldeExiste, null);
});

test('solo Carbon e Hydrogen: otro modelo no llega a lanzarse', async () => {
  preparar('bien');
  await assert.rejects(director({ modelo: 'gemini-4-neon-high' }).propose(entrada(2), new AbortController().signal),
    (e) => e.code === 'MODEL_UNAVAILABLE');
  assert.equal(leerLlamadas().length, 0);
  assert.deepEqual(P.MODELOS_ANTIGRAVITY.map((m) => m.id), ['gemini-4-carbon-medium', 'gemini-4-hydrogen-medium']);
  assert.deepEqual(P.normalizeDirectorPreference('antigravity', ''), { providerId: 'antigravity', modelId: 'gemini-4-carbon-medium' });
  assert.deepEqual(P.normalizeDirectorPreference('antigravity', 'gemini-4-neon-high'), { providerId: 'antigravity', modelId: 'gemini-4-carbon-medium' });
  assert.deepEqual(P.normalizeDirectorPreference('antigravity', 'gemini-4-hydrogen-medium'), { providerId: 'antigravity', modelId: 'gemini-4-hydrogen-medium' });
  const ids = P.DIRECTOR_PROVIDERS.filter((p) => p.status === 'available').map((p) => p.id);
  for (const id of ['chatgpt', 'deepseek', 'anthropic', 'gemini', 'antigravity']) assert.ok(ids.includes(id), id);
});

test('buscar agy: la carpeta del instalador, y si no esta, null', () => {
  const local = fs.mkdtempSync(path.join(temp, 'local-'));
  assert.equal(A.buscarAgy({ LOCALAPPDATA: local, PATH: '' }), null);
  const nombre = process.platform === 'win32' ? 'agy.exe' : 'agy';
  fs.mkdirSync(path.join(local, 'agy', 'bin'), { recursive: true });
  fs.writeFileSync(path.join(local, 'agy', 'bin', nombre), '');
  assert.equal(A.buscarAgy({ LOCALAPPDATA: local, PATH: '' }), path.join(local, 'agy', 'bin', nombre));
  assert.equal(A.buscarAgy({ CIPHER_AGY: falso, LOCALAPPDATA: local, PATH: '' }), falso, 'CIPHER_AGY manda');
});

test('los avisos de agy se guardan sin correos ni colores', () => {
  assert.equal(A.limpiarAvisos('\u001b[31mError\u001b[0m para john.b@gmail.com:  fallo'), 'Error para [correo]: fallo');
});

test('probar Antigravity: version y una palabra, por el mismo camino que el director', async () => {
  preparar('bien');
  const sinProbar = await A.comprobarAgy({ modelo: 'gemini-4-carbon-medium', binario: process.execPath, argsPrevios: [falso] });
  assert.equal(sinProbar.encontrado, true);
  assert.match(sinProbar.version, /9\.9\.9/);
  assert.equal(sinProbar.probado, undefined);
  assert.equal(leerLlamadas().length, 0, 'mirar la version no gasta cupo');
  const probado = await A.comprobarAgy({ modelo: 'gemini-4-carbon-medium', probar: true, binario: process.execPath, argsPrevios: [falso] });
  assert.equal(probado.ok, true);
  assert.equal(leerLlamadas().length, 1);
  preparar('auth');
  const malo = await A.comprobarAgy({ modelo: 'gemini-4-carbon-medium', probar: true, binario: process.execPath, argsPrevios: [falso] });
  assert.equal(malo.ok, false);
  assert.match(malo.motivo, /escribe agy/);
  const nada = await A.comprobarAgy({ modelo: 'gemini-4-carbon-medium', entorno: { LOCALAPPDATA: path.join(temp, 'no-existe'), PATH: '' } });
  assert.equal(nada.encontrado, false);
  assert.match(nada.motivo, /install\.ps1/);
});

test('el encargo de una parte lleva el guion entero y dice que parte es', () => {
  const e = entrada(10);
  const t = D.encargoDeParte(e, e.scenes.slice(4, 8), 2, 3);
  assert.match(t, /PARTE 2 DE 3/);
  assert.match(t, /escenas 5 a 8/);
  assert.match(t, /NO USES HERRAMIENTAS/);
  const datos = JSON.parse(t.slice(t.lastIndexOf('DATOS:\n') + 7));
  assert.equal(datos.scriptText, 'guion de prueba');
  assert.deepEqual(datos.scenes.map((s) => s.id), ['S5', 'S6', 'S7', 'S8']);
});
