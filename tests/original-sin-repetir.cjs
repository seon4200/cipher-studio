/**
 * EL MISMO TROZO DEL ORIGINAL NO SALE DOS VECES.   node --test tests/original-sin-repetir.cjs
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let O, temp;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'osr-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/shared/original-sin-repetir.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'o.cjs') });
  O = require(path.join(temp, 'o.cjs'));
});
after(() => fs.rmSync(temp, { recursive: true, force: true }));

test('el vídeo de los inmigrantes: 4 frases al segundo 71,6 y 2 al 0,0 dejan de repetirse', () => {
  // Lo que hizo el director el 11-11-2026 (escenas 1, 2, 12, 16... con su duración real en fotogramas).
  const p = [
    { sceneId: 's1', sourceStart: 0, frames: 38 },
    { sceneId: 's2', sourceStart: 0, frames: 65 },
    { sceneId: 's12', sourceStart: 71.62, frames: 31 },
    { sceneId: 's16', sourceStart: 71.62, frames: 44 },
    { sceneId: 's20', sourceStart: 71.62, frames: 40 },
    { sceneId: 's22', sourceStart: 71.62, frames: 40 },
  ];
  const r = O.originalSinRepetir(p, 120);
  assert.equal(r.get('s1'), 0);
  assert.equal(r.get('s2'), Math.round(38 / 30 * 1000) / 1000);   // sigue donde acabó s1
  assert.equal(r.get('s12'), 71.62);
  assert.equal(r.get('s16'), Math.round((71.62 + 31 / 30) * 1000) / 1000);
  // Ningún par de trozos se solapa.
  const t = p.map(x => [r.get(x.sceneId), r.get(x.sceneId) + x.frames / 30]).filter(([a]) => a >= 0);
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++)
    assert.ok(t[i][1] <= t[j][0] + 0.02 || t[j][1] <= t[i][0] + 0.02, `solapan ${t[i]} y ${t[j]}`);
});

test('sin original por delante, la escena se queda sin original en vez de repetir', () => {
  const r = O.originalSinRepetir([
    { sceneId: 'a', sourceStart: 9, frames: 30 },   // 9-10 s
    { sceneId: 'b', sourceStart: 9, frames: 30 },   // pediría 10-11 s, y el original dura 10,2
  ], 10.2);
  assert.equal(r.get('a'), 9);
  assert.equal(r.get('b'), -1);
});

test('lo que no choca no se mueve, y el -1 del director se respeta', () => {
  const r = O.originalSinRepetir([
    { sceneId: 'a', sourceStart: 2, frames: 60 },
    { sceneId: 'b', sourceStart: -1, frames: 60 },
    { sceneId: 'c', sourceStart: 4, frames: 60 },   // empieza justo donde acaba a: no se mueve
    { sceneId: 'd', sourceStart: 30, frames: 60 },
  ], 100);
  assert.deepEqual([...r], [['a', 2], ['b', -1], ['c', 4], ['d', 30]]);
});
