/**
 * EL VÍDEO ORIGINAL PUEDE ESTAR EN OTRO IDIOMA (11-11-2026): no se pega su arranque literal en un guion en español.
 * Se ejecuta con:   node --test tests/idioma-original.cjs
 */
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
let D, temp;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'idioma-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/shared/duracion-guion.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'd.cjs') });
  D = require(path.join(temp, 'd.cjs'));
});
test('reconoce español e inglés, ruso y chino', () => {
  assert.equal(D.esEspanol('Tus ojos rojos no son por el humo. Es la sangre de tus vasos, que se abren.'), true);
  assert.equal(D.esEspanol('Just imagine two countries doing this for over 100 years and no one could stop this war'), false);
  assert.equal(D.esEspanol('Нет, это не из-за дыма. Это кровь в сосудах глаз'), false);
  assert.equal(D.esEspanol('这不是因为烟。这是你眼睛里的血管'), false);
  assert.equal(D.esEspanol(''), true);
});
test('con arranque en inglés NO se copia literal; se pide la jugada en español', () => {
  const b = D.bloqueGanchoProbado('Just imagine two countries doing this for over 100 years and no one could stop this war until she appeared');
  assert.ok(!/Just imagine/.test(b), 'no debe copiar el arranque en inglés');
  assert.match(b, /TODO el guion en español/);
});
test('con arranque en español se mantiene el bloque de siempre, con sus cinco palabras', () => {
  const b = D.bloqueGanchoProbado('Tus ojos rojos no son por el humo y ademas');
  assert.match(b, /ESTE ES EL ARRANQUE REAL, LITERAL/);
  assert.match(b, /"Tus ojos rojos no son"/);
});
