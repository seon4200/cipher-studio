// node --test tests/motion-mapa.cjs
// Motion con estilo (objetos / mapa / auto): qué clip va en cada escena, el turno por proyecto,
// la validación al arrancar y, si el mapamundi está, una pasada de verdad de cipher.js.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let temp, M, V;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher motion mapa '));   // con espacios (F14)
  const esb = require('esbuild');
  esb.buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/motion-mapa.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'm.cjs') });
  esb.buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/validar-mezcla.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'v.cjs') });
  M = require(path.join(temp, 'm.cjs'));
  V = require(path.join(temp, 'v.cjs'));
});
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const clip = (id, maqueta) => ({ sceneId: id, maqueta, renderPath: `C:/x/${maqueta}-${id}.mp4`, sha256: 'h' + id, frames: 30, seconds: 1 });

test('el estilo: lo desconocido o ausente es objetos', () => {
  assert.equal(M.estiloDeMotion(undefined), 'objetos');
  assert.equal(M.estiloDeMotion('cualquiera'), 'objetos');
  assert.equal(M.estiloDeMotion('mapa'), 'mapa');
  assert.equal(M.estiloDeMotion('auto'), 'auto');
  assert.equal(M.estiloDeMotion('detective'), 'detective');
  assert.equal(M.noEsVertical('16:9'), true);
  assert.equal(M.noEsVertical('horizontal'), true);
  assert.equal(M.noEsVertical('square'), true);
  assert.equal(M.noEsVertical('vertical'), false);
  assert.equal(M.noEsVertical('9:16'), false);
  assert.equal(M.noEsVertical(undefined), false);
});

test('auto: mapa solo en las escenas de mapa, objetos en el resto, una escena una vez', () => {
  const ob = ['1', '2', '3'].map(i => clip(i, 'm07'));
  const ma = ['2', '3', '4'].map(i => clip(i, 'mapa'));
  const r = M.combinarClips('auto', ob, ma, ['2', '4']);
  assert.deepEqual(r.fuentes, { 1: 'objetos', 2: 'mapa', 3: 'objetos', 4: 'mapa' });
  assert.equal(r.clips.length, 4);
  assert.equal(new Set(r.clips.map(c => c.sceneId)).size, 4);
});

test('mapa: todo lo que tenga clip de mapa; lo que no, de objetos', () => {
  const r = M.combinarClips('mapa', [clip('1', 'm07'), clip('2', 'm07')], [clip('2', 'mapa'), clip('3', 'mapa')], []);
  assert.deepEqual(r.fuentes, { 1: 'objetos', 2: 'mapa', 3: 'mapa' });
});

test('una pasada por proyecto (F12)', () => {
  assert.equal(M.tomarTurno('C:/p/uno'), true);
  assert.equal(M.tomarTurno('c:\\p\\UNO'), false);
  assert.equal(M.tomarTurno('C:/p/dos'), true);
  M.soltarTurno('C:/p/uno');
  assert.equal(M.tomarTurno('C:/p/uno'), true);
  M.soltarTurno('C:/p/uno'); M.soltarTurno('C:/p/dos');
});

test('validar: mapa o auto sin MAPA_DIR se rechaza al arrancar; objetos y horizontal no', () => {
  const st = { clips: [{ type: 'video', path: 'x.mp4' }] };
  const mix = { original: 50, stock: 0, visuals: 0, motion: 50 };
  const env = { MOTION_DIR: 'C:/motion' };
  assert.equal(V.validarMezcla(st, mix, env), null);
  assert.equal(V.validarMezcla(st, mix, env, { motionEstilo: 'objetos' }), null);
  assert.match(V.validarMezcla(st, mix, env, { motionEstilo: 'auto' }), /MAPA_DIR/);
  assert.match(V.validarMezcla(st, mix, env, { motionEstilo: 'mapa' }), /MAPA_DIR/);
  assert.equal(V.validarMezcla(st, mix, { ...env, MAPA_DIR: 'C:/mapa' }, { motionEstilo: 'auto' }), null);
  // En horizontal el mapa no se usa (va con objetos): no hace falta MAPA_DIR.
  assert.equal(V.validarMezcla({ ...st, aspectRatio: '16:9' }, mix, env, { motionEstilo: 'auto' }), null);
  assert.equal(V.validarMezcla({ ...st, aspectRatio: 'square' }, mix, env, { motionEstilo: 'auto' }), null);
  assert.match(V.validarMezcla({ ...st, aspectRatio: 'vertical' }, mix, env, { motionEstilo: 'auto' }), /MAPA_DIR/);
  // Con Motion a 0, el estilo da igual.
  assert.equal(V.validarMezcla(st, { original: 100, stock: 0, visuals: 0, motion: 0 }, env, { motionEstilo: 'mapa' }), null);
});

test('mapa roto: no lanza, devuelve ok:false y lo cuenta', async () => {
  const avisos = [];
  const r = await M.prepararMapa({ mapaDir: path.join(temp, 'no-existe'), acta: 'x', estado: 'y', destino: path.join(temp, 'd'), soloMapa: true,
    claveDeepSeek: 'k', alProgreso: a => avisos.push(a) });
  assert.equal(r.ok, false);
  assert.equal(r.clips.length, 0);
  assert.ok(avisos.some(a => /no encuentro el mapamundi/.test(a)));
});

test('estilo mapa con el mapamundi roto: usa objetos y no rompe', async () => {
  const avisos = [];
  const clips = await M.prepararMotionConEstilo({ estilo: 'mapa', horizontal: false, mapaDir: path.join(temp, 'no-existe'), estado: 'y',
    motion: { motionDir: path.join(temp, 'sin-motion'), acta: path.join(temp, 'acta.json'), destino: path.join(temp, 'motion'), alProgreso: a => avisos.push(a) } });
  assert.deepEqual(clips, []);
  assert.ok(avisos.some(a => /uso objetos/.test(a)), avisos.join('\n'));
});

// ── Una pasada de verdad, si el mapamundi y una respuesta guardada están en este equipo ──────
const MAPA = process.env.MAPA_DIR_PRUEBA || 'C:/graphify/mapamundi';
const PRUEBA = process.env.MAPA_PROYECTO_PRUEBA;   // carpeta con respuesta.json de una pasada anterior
const ACTA = process.env.MAPA_ACTA_PRUEBA, ESTADO = process.env.MAPA_ESTADO_PRUEBA;
test('cipher.js de verdad: 2 escenas reutilizando la respuesta, sin gastar', { skip: !(PRUEBA && ACTA && ESTADO && fs.existsSync(path.join(MAPA, 'cipher.js'))) && 'sin proyecto de prueba (MAPA_PROYECTO_PRUEBA, MAPA_ACTA_PRUEBA, MAPA_ESTADO_PRUEBA)' }, async () => {
  const avisos = [];
  const r = await M.prepararMapa({ mapaDir: MAPA, acta: ACTA, estado: ESTADO, destino: PRUEBA, soloMapa: false, reusar: true,
    escenas: (process.env.MAPA_ESCENAS_PRUEBA || '').split(',').filter(Boolean), alProgreso: a => avisos.push(a) });
  assert.equal(r.ok, true, avisos.slice(-5).join('\n'));
  assert.ok(r.clips.length >= 1);
  assert.ok(r.clips.every(c => c.maqueta === 'mapa' && fs.existsSync(c.renderPath) && c.frames > 0));
  assert.ok(r.mapaEn.length >= 1);
});

test('auto con Detective: primero Detective, luego mapa en las escenas de mapa, luego objetos', () => {
  const c = (id, ruta) => ({ sceneId: id, maqueta: '', renderPath: ruta, sha256: '', frames: 30, seconds: 1 });
  const r = M.combinarAuto([c('0', 'o0'), c('1', 'o1'), c('2', 'o2'), c('3', 'o3')], [c('1', 'm1'), c('2', 'm2'), c('3', 'm3')], ['1', '2'],
    [c('0', 'd0'), c('1', 'd1')]);
  assert.deepEqual(r.clips.map(x => x.renderPath), ['d0', 'd1', 'm2', 'o3']);
  assert.deepEqual(r.fuentes, { 0: 'detective', 1: 'detective', 2: 'mapa', 3: 'objetos' });
  // sin Detective queda el Automático de siempre; y una escena que solo tiene Detective no se pierde
  assert.deepEqual(M.combinarAuto([c('0', 'o0'), c('1', 'o1')], [c('1', 'm1')], ['1'], []).clips.map(x => x.renderPath), ['o0', 'm1']);
  assert.deepEqual(M.combinarAuto([], [], [], [c('7', 'd7')]).clips.map(x => x.renderPath), ['d7']);
});

test('detective: en cada escena el clip Detective si lo hay, si no el de objetos (ninguna se queda sin nadie)', () => {
  const c = (id, ruta) => ({ sceneId: id, maqueta: '', renderPath: ruta, sha256: '', frames: 30, seconds: 1 });
  const { clips, fuentes } = M.combinarDetective([c('0', 'o0'), c('1', 'o1'), c('9', 'o9'), c('10', 'o10')], [c('0', 'd0'), c('10', 'd10')]);
  assert.deepEqual(clips.map(x => x.renderPath), ['d0', 'o1', 'o9', 'd10']);
  assert.deepEqual(fuentes, { 0: 'detective', 1: 'objetos', 9: 'objetos', 10: 'detective' });
  assert.deepEqual(M.combinarDetective([], [c('3', 'd3')]).clips.map(x => x.renderPath), ['d3']);
});
