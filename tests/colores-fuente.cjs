'use strict';
// CADA CLIP LLEVA EL COLOR DE SU PORCENTAJE.
//
// Es lo que John usa para distinguir de un vistazo lo que lleva el montaje, y estaba escrito a
// mano en tres sitios que NO coincidían:
//   · panel "Mix del montaje"          -> original VERDE, stock AZUL
//   · panel "Mix de Sincronización"    -> original AZUL,  stock VERDE   (cruzados)
//   · pista del timeline               -> `visuals` SIN color propio: caía a un `else` que
//     alternaba azul o violeta según la posición par o impar del clip, así que un clip de
//     visuales salía con el color del stock; y el original se pintaba azul -- el del stock --
//     cuando estaba activa la sincronización perfecta.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
let mod, temp;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-colores-'));
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, 'src/renderer/src/utils/colores-fuente.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'c.cjs') });
  mod = require(path.join(temp, 'c.cjs'));
});
after(() => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch {} });

test('cada fuente tiene SU color y ninguna lo comparte con otra', () => {
  const fuentes = ['original', 'stock', 'visuals', 'ia'];
  const familia = s => (String(s).match(/-(emerald|sky|violet|amber|slate)-/) || [])[1];
  const vistas = new Set();
  for (const f of fuentes) {
    const c = mod.COLORES_DE_FUENTE[f];
    assert.ok(c, f + ' tiene que tener color');
    const fam = familia(c.punto);
    assert.ok(fam, f + ': color sin familia reconocible');
    assert.ok(!vistas.has(fam), `${f} comparte el color "${fam}" con otra fuente: no se distinguen`);
    vistas.add(fam);
    // El punto, el deslizador, el porcentaje y el clip, todos de la misma familia.
    for (const parte of ['acento', 'texto', 'clip'])
      assert.equal(familia(c[parte]), fam, `${f}.${parte} va de otro color que su punto`);
  }
});

test('un clip conoce su color por su categoría, con los nombres antiguos incluidos', () => {
  assert.equal(mod.colorDeClip('original'), mod.COLORES_DE_FUENTE.original);
  assert.equal(mod.colorDeClip('originales'), mod.COLORES_DE_FUENTE.original);
  assert.equal(mod.colorDeClip('stock'), mod.COLORES_DE_FUENTE.stock);
  assert.equal(mod.colorDeClip('visuals'), mod.COLORES_DE_FUENTE.visuals,
    'VISUALS era el que no tenía color propio y salía con el del stock');
  assert.equal(mod.colorDeClip('visuales'), mod.COLORES_DE_FUENTE.visuals);
  assert.equal(mod.colorDeClip('ia'), mod.COLORES_DE_FUENTE.ia);
  assert.equal(mod.colorDeClip('lo-que-sea'), null, 'lo desconocido no se disfraza de otra fuente');
});

test('la interfaz NO vuelve a escribir colores de fuente a mano', () => {
  // Si alguien escribe otra vez `bg-emerald-500` junto a "Original", vuelven a desincronizarse.
  const src = fs.readFileSync(path.join(RAIZ, 'src/renderer/src/main.tsx'), 'utf8');
  const panelSync = src.slice(src.indexOf('Mix de Sincronización'), src.indexOf('Mix de Sincronización') + 900);
  assert.ok(/COLORES_DE_FUENTE\.original/.test(panelSync) && /COLORES_DE_FUENTE\.stock/.test(panelSync),
    'el panel de sincronización tiene que leer la tabla, no sus propios colores');
  // Y la pista del timeline pinta por categoría, no por posición par/impar.
  assert.ok(/colorDeClip\(tClip\.category\)/.test(src), 'el timeline tiene que pintar por categoría');
  assert.ok(!/index % 2 === 0\s*\n?\s*\?\s*'bg-sky-500\/20/.test(src),
    'volvió el reparto de color por posición par/impar');
});
