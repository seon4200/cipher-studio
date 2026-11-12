/**
 * «VÍDEOS CORTOS», FASE 3: dónde empieza el cierre en la voz, y el montaje con un reparto por tramo.
 * Se ejecuta con:   node --test tests/mix-tramos.cjs
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let T, V, temp;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-tramos-'));
  const esb = require('esbuild');
  esb.buildSync({ entryPoints: [path.join(__dirname, '../src/shared/mix-tramos.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 't.cjs') });
  esb.buildSync({ entryPoints: [path.join(__dirname, '../src/shared/videos-cortos.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'v.cjs') });
  T = require(path.join(temp, 't.cjs'));
  V = require(path.join(temp, 'v.cjs'));
});
after(() => fs.rmSync(temp, { recursive: true, force: true }));

// Frases como las saca Whisper de la voz (ojos rojos, contado desde el final).
const escenas = [
  'Son tus vasos sanguíneos abiertos de par en par.',
  'Y no es por el humo: el culpable es el THC,',
  'que ensancha los vasos como una manguera que se abre.',
  'Por eso en los años 70 lo probaron contra el glaucoma.',
  'Un estudio de 2019 midió que la presión del ojo baja',
  'un 25 por ciento durante unas tres horas.',
];
const guion = 'Son tus vasos sanguíneos abiertos de par en par. Y no es por el humo...\n\n' +
  'Un estudio de 2019 midió que la presión del ojo baja un 25 por ciento durante unas tres horas.';

test('el cierre se encuentra por sus primeras palabras, aunque Whisper oiga mal alguna', () => {
  assert.equal(V.escenaDelCierre(escenas, V.cierreDelGuion(guion)), 4);
  const malOido = escenas.slice(); malOido[4] = 'Un estudio de 2019 mido que la precion del ojo baja';
  assert.equal(V.escenaDelCierre(malOido, V.cierreDelGuion(guion)), 4);
});

test('si el cierre empieza pasada la mitad de una frase, cuenta desde la siguiente', () => {
  const juntas = ['Uno dos tres cuatro.', 'Cinco seis siete ocho nueve diez once doce un estudio de 2019 midio que', 'la presion del ojo baja un 25 por ciento.', 'Final.'];
  assert.equal(V.escenaDelCierre(juntas, 'Un estudio de 2019 midió que la presión del ojo baja.'), 2);
});

test('sin coincidencia, por proporción de palabras desde el final; sin cierre o sin sitio, -1', () => {
  assert.equal(V.escenaDelCierre(escenas, 'Nada que ver con esto aqui jamas dicho por nadie aunque tenga doce palabras'), 4);
  assert.equal(V.escenaDelCierre(escenas, ''), -1);
  assert.equal(V.escenaDelCierre(['Una sola frase.'], 'Una sola frase.'), -1);
  // El cierre no puede ser el vídeo entero: el cuerpo necesita al menos una escena.
  assert.equal(V.escenaDelCierre(escenas, escenas[0] + ' ' + escenas.slice(1).join(' ')), -1);
});

test('los repartos de «Vídeos cortos» suman 100 y dejan el stock en ~20 % del total', () => {
  for (const m of [V.MEZCLA_CUERPO, V.MEZCLA_CIERRE, ...V.RESPALDOS_CIERRE])
    assert.equal(m.original + m.stock + m.visuals + m.motion, 100);
  const total = 0.75 * V.MEZCLA_CUERPO.stock + 0.25 * V.MEZCLA_CIERRE.stock;
  assert.ok(total >= 18 && total <= 22, 'stock total ' + total);
});

// Material: el original en el cuerpo (escenas 0-3), stock/visuales/motion en todas. Cada recurso es de su escena.
const mk = (n, f = 60) => Array.from({ length: n }, (_, i) => ({ id: 's' + i, startFrame: i * f, frames: f }));
const resolverCon = (vistos, sinMotionEnCierre = false) => async (scene, source) => {
  vistos.push(scene.id + ':' + scene.startFrame + ':' + source);
  const i = Number(scene.id.slice(1));
  if (source === 'original' && i >= 4) return [];
  if (source === 'motion' && sinMotionEnCierre && i >= 4) return [];
  return [{ id: source + '@' + scene.id, validated: true, compatible: true, capacityFrames: scene.frames }];
};

test('cada tramo se reparte con lo suyo; el cierre no lleva original y el plan vuelve a sus fotogramas', async () => {
  const vistos = [];
  const plan = await T.planPorTramos(mk(8), [
    { nombre: 'cuerpo', desdeEscena: 0, mix: V.MEZCLA_CUERPO },
    { nombre: 'cierre', desdeEscena: 4, mix: V.MEZCLA_CIERRE, respaldos: V.RESPALDOS_CIERRE },
  ], resolverCon(vistos));
  assert.equal(plan.pendingFrames, 0);
  assert.equal(plan.totalFrames, 480);
  assert.deepEqual(plan.scenes.map(s => s.startFrame), [0, 60, 120, 180, 240, 300, 360, 420]);
  for (const s of plan.scenes) for (const p of s.placements) assert.ok(p.startFrame >= s.startFrame && p.startFrame < s.startFrame + s.frames);
  const fuentesCierre = plan.scenes.slice(4).flatMap(s => s.placements.map(p => p.source));
  assert.ok(!fuentesCierre.includes('original'));
  // El resolvedor vio el fotograma REAL (el stock se empareja por segundo exacto), no el desplazado a 0.
  assert.ok(vistos.includes('s5:300:stock'));
  assert.equal(plan.tramos[1].respaldo, 0);
  assert.deepEqual(plan.mix, V.MEZCLA_CUERPO);
});

test('si al cierre le falta material, usa el respaldo en vez de dejar segundos sin imagen', async () => {
  // Sin stock ni motion en el cierre: solo visuales, y su 33 % no basta.
  const resolver = async (scene, source) => {
    const i = Number(scene.id.slice(1));
    if (i >= 4 && (source === 'stock' || source === 'motion' || source === 'original')) return [];
    if (source === 'original' && i >= 4) return [];
    return [{ id: source + '@' + scene.id, validated: true, compatible: true, capacityFrames: scene.frames }];
  };
  const plan = await T.planPorTramos(mk(8), [
    { nombre: 'cuerpo', desdeEscena: 0, mix: V.MEZCLA_CUERPO },
    { nombre: 'cierre', desdeEscena: 4, mix: V.MEZCLA_CIERRE, respaldos: V.RESPALDOS_CIERRE },
  ], resolver);
  assert.equal(plan.pendingFrames, 0, 'el cierre quedó cubierto');
});

test('tramos mal puestos se rechazan', async () => {
  const r = resolverCon([]);
  await assert.rejects(T.planPorTramos(mk(4), [{ nombre: 'a', desdeEscena: 1, mix: V.MEZCLA_CUERPO }], r));
  await assert.rejects(T.planPorTramos(mk(4), [{ nombre: 'a', desdeEscena: 0, mix: V.MEZCLA_CUERPO }, { nombre: 'b', desdeEscena: 4, mix: V.MEZCLA_CIERRE }], r));
});
