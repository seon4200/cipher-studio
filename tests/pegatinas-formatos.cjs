/**
 * LAS IMÁGENES DE ENCIMA EN CUALQUIER FORMATO (12-11-2026): vertical, horizontal y cuadrado, cada uno con su cuadro
 * y sus 6 zonas, dentro del cuadro y por encima de los subtítulos.
 * Se ejecuta con:   node --test tests/pegatinas-formatos.cjs
 */
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
let P, temp;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'peg-formatos-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/shared/pegatinas-prompt.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'p.cjs') });
  P = require(path.join(temp, 'p.cjs'));
});
test('el cuadro sigue la regla del export (y sin formato, horizontal como el export)', () => {
  assert.deepEqual(P.cuadroDeFormato('vertical'), { w: 1080, h: 1920 });
  assert.deepEqual(P.cuadroDeFormato('9:16'), { w: 1080, h: 1920 });
  assert.deepEqual(P.cuadroDeFormato('horizontal'), { w: 1920, h: 1080 });
  assert.deepEqual(P.cuadroDeFormato('16:9'), { w: 1920, h: 1080 });
  assert.deepEqual(P.cuadroDeFormato('square'), { w: 1080, h: 1080 });
  assert.deepEqual(P.cuadroDeFormato(''), { w: 1920, h: 1080 });
});
test('vertical: las mismas zonas de antes', () => {
  assert.deepEqual(P.zonasPara({ w: 1080, h: 1920 }), P.ZONAS);
  assert.deepEqual(P.ZONAS[0], { id: 1, nombre: 'arriba a la izquierda', x: 50, y: 200, w: 420, h: 1150 / 3 });
  assert.deepEqual(P.PREFERENCIA_ZONAS, [3, 4, 1, 2, 5, 6]);
});
for (const cuadro of [{ w: 1920, h: 1080 }, { w: 1080, h: 1080 }, { w: 1080, h: 1920 }]) {
  test(`${cuadro.w}x${cuadro.h}: 6 zonas dentro, sin solaparse, por encima del 80 % y con sitio para una imagen`, () => {
    const z = P.zonasPara(cuadro);
    assert.equal(z.length, 6);
    assert.deepEqual(z.map(x => x.id), [1, 2, 3, 4, 5, 6]);
    for (const a of z) {
      assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= cuadro.w && a.y + a.h <= cuadro.h * 0.8, 'dentro y por encima de los subtítulos: ' + JSON.stringify(a));
      for (const b of z) if (a !== b) assert.ok(a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1, 'se solapan ' + a.id + ' y ' + b.id);
      const t = P.tamanoPegatina(500, 500, a, cuadro);
      assert.ok(t.w <= a.w && t.h <= a.h && t.w * t.h >= 0.04 * cuadro.w * cuadro.h, 'tamaño ' + JSON.stringify(t));
    }
    const pref = P.preferenciaZonas(cuadro);
    assert.deepEqual([...pref].sort(), [1, 2, 3, 4, 5, 6]);
  });
}
test('horizontal: primero los lados, el centro lo último', () => {
  const pref = P.preferenciaZonas({ w: 1920, h: 1080 });
  assert.deepEqual(pref.slice(-2), [2, 5]);
  const z = P.zonasPara({ w: 1920, h: 1080 });
  assert.match(z.find(x => x.id === 2).nombre, /centro/);
});
test('la verificación lee las zonas del formato y elige por su preferencia', () => {
  const zonas = P.zonasPara({ w: 1920, h: 1080 });
  const v = P.leerVerificacion('{"candidatas":[{"id":"A","muestra":"x","es_lo_pedido":true,"completa":true,"solo_texto":false,"nota":8}],"zonas_libres":[2,6],"mejor_zona":2}', ['A'], zonas);
  assert.deepEqual(v.zonasLibres, [2, 6]);
  assert.deepEqual(P.elegirPegatina(v, P.preferenciaZonas({ w: 1920, h: 1080 })), { id: 'A', zona: 6, apretada: false });
});
