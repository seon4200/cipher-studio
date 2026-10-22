'use strict';
// LA MEZCLA SE VALIDA AL ARRANCAR, NO A LOS VEINTE MINUTOS. Solo se rechaza lo IMPOSIBLE (lo que
// ninguna espera arregla); lo degradado lo contiene el pase y la cuota se redistribuye.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, mod;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-valmez-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/validar-mezcla.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'v.cjs') });
  mod = require(path.join(temp, 'v.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const CON_VIDEO = { clips: [{ type: 'video', path: 'C:/v.mp4' }] };
const CLAVES = { PIXABAY_API_KEY: 'x' };

test('una mezcla posible pasa sin motivo', () => {
  assert.equal(mod.validarMezcla(CON_VIDEO, { original: 30, stock: 30, visuals: 40 }, CLAVES), null);
  assert.equal(mod.validarMezcla({}, { original: 0, stock: 0, visuals: 100 }, {}), null,
    'sin stock ni original no se exige ni clave ni vídeo');
});

test('los porcentajes tienen que sumar 100 y ser legibles', () => {
  assert.match(mod.validarMezcla(CON_VIDEO, { original: 30, stock: 30, visuals: 30 }, CLAVES), /suman 90/);
  assert.match(mod.validarMezcla(CON_VIDEO, { original: 'mucho', stock: 50, visuals: 50 }, CLAVES), /ilegible .*original/);
  assert.match(mod.validarMezcla(CON_VIDEO, { original: -10, stock: 60, visuals: 50 }, CLAVES), /ilegible/);
});

test('stock > 0 sin NINGUNA clave de proveedor de vídeo es imposible, y el motivo es accionable', () => {
  const motivo = mod.validarMezcla(CON_VIDEO, { original: 0, stock: 100, visuals: 0 }, {});
  assert.match(motivo, /no hay NINGUNA clave de proveedor/);
  assert.match(motivo, /PIXABAY_API_KEY/, 'tiene que decir QUÉ añadir');
  // Con una sola clave cualquiera, ya se puede intentar.
  assert.equal(mod.validarMezcla(CON_VIDEO, { original: 0, stock: 100, visuals: 0 }, { COVERR_API_KEY: 'x' }), null);
});

test('original > 0 sin vídeo importado es imposible', () => {
  const motivo = mod.validarMezcla({ clips: [] }, { original: 50, stock: 0, visuals: 50 }, {});
  assert.match(motivo, /no tiene ningún vídeo importado/);
  assert.equal(mod.validarMezcla(CON_VIDEO, { original: 50, stock: 0, visuals: 50 }, {}), null);
});
