// node --test tests/repartir-pesos.cjs
// El reparto de los porcentajes de la mezcla: nunca un negativo y siempre 100.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, repartirPesos, repartirEnteros, sanearPesos;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-repartir-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/shared/repartir-pesos.ts')], bundle: true,
    platform: 'node', format: 'cjs', outfile: path.join(temp, 'r.cjs') });
  ({ repartirPesos, repartirEnteros, sanearPesos } = require(path.join(temp, 'r.cjs')));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }) });

const ORIGINAL = 0, STOCK = 1, IA = 2, VISUALES = 3, MOTION = 4;
const VIVAS = [ORIGINAL, STOCK, VISUALES, MOTION];
const suma = s => VIVAS.reduce((t, i) => t + s[i], 0);

test('el caso del proyecto gfgggg: 33/33/34/0 y Visuales a 35 ya no deja Motion en -1', () => {
  const s = repartirPesos([33, 33, 0, 34, 0], VISUALES, 35, VIVAS);
  assert.ok(s.every(x => x >= 0), 'ningún negativo: ' + s);
  assert.equal(suma(s), 100);
  assert.equal(s[VISUALES], 35);
  assert.deepEqual(s, [33, 32, 0, 35, 0]);
});

test('el proyecto ya guardado con -1 se arregla moviendo Motion a 0', () => {
  const s = repartirPesos([33, 33, 0, 35, -1], MOTION, 0, VIVAS);
  assert.deepEqual(s, [33, 33, 0, 34, 0]);
});

test('barrido completo: cualquier valor desde cualquier reparto suma 100 y no baja de 0', () => {
  const inicios = [[33, 33, 0, 34, 0], [25, 25, 0, 25, 25], [0, 0, 0, 100, 0], [1, 1, 0, 1, 97], [0, 50, 0, 50, 0], [10, 20, 0, 30, 40]];
  for (const ini of inicios) for (const idx of VIVAS) for (let v = 0; v <= 100; v++) {
    const s = repartirPesos(ini, idx, v, VIVAS);
    assert.ok(s.every(x => Number.isInteger(x) && x >= 0), JSON.stringify({ ini, idx, v, s }));
    assert.equal(suma(s), 100, JSON.stringify({ ini, idx, v, s }));
    assert.equal(s[idx], v);
    assert.equal(s[IA], 0, 'IA sigue fuera');
  }
});

test('extremos: a 100 los demás quedan a 0, y sin pesos previos se reparte a partes iguales', () => {
  assert.deepEqual(repartirPesos([30, 70, 0, 0, 0], STOCK, 100, VIVAS), [0, 100, 0, 0, 0]);
  assert.deepEqual(repartirPesos([0, 0, 0, 100, 0], VISUALES, 10, VIVAS), [30, 30, 0, 10, 30]);
});

test('reparte en proporción a lo que había', () => {
  assert.deepEqual(repartirPesos([20, 40, 0, 40, 0], ORIGINAL, 0, VIVAS), [0, 50, 0, 50, 0]);
  assert.deepEqual(repartirEnteros(65, [33, 33, 0]), [33, 32, 0]);
  assert.deepEqual(repartirEnteros(10, [0, 0]), [5, 5]);
});

test('al abrir: el -1 guardado de gfgggg se limpia, y un proyecto sano no se toca', () => {
  assert.deepEqual(sanearPesos([33, 33, 0, 35, -1], VIVAS), [33, 33, 0, 34, 0]);
  const sano = [40, 40, 0, 20, 0];
  assert.equal(sanearPesos(sano, VIVAS), sano);
  assert.deepEqual(sanearPesos([-5, -5, 0, -5, -5], VIVAS), [25, 25, 0, 25, 25]);
});

test('Crear IA sin vídeo: quitar Original reparte su parte entre las otras tres', () => {
  const s = repartirPesos([30, 30, 0, 40, 0], ORIGINAL, 0, VIVAS);
  assert.equal(suma(s), 100);
  assert.equal(s[ORIGINAL], 0);
  assert.ok(s.every(x => x >= 0));
});
