// QUE FAMILIA Y QUE CONTRATO TIENE UNA PLANTILLA: ya no por el nombre de la carpeta.
//
// Antes `engine.includes('r01-r28')` decidia todo, y un paquete nuevo con otro nombre se leia
// como "unknown": sin prueba de contrato posible y, al ser la puerta todo-o-nada, CERO
// plantillas ofrecidas. Estas pruebas fijan que manda lo declarado y que los tres paquetes
// historicos siguen llamandose exactamente como en los install-report ya instalados.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, m;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-contrato-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/contrato-motor.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'm.cjs') });
  m = require(path.join(temp, 'm.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

test('los tres paquetes historicos conservan el nombre de contrato ya instalado', () => {
  const P1 = { package: 'packages/p01-p10', engine: 'packages/p01-p10/engine.cjs', configContract: 'p-scenes' };
  const P2 = { package: 'packages/p17-p35', engine: 'packages/p17-p35/engine.cjs', configContract: 'p-scenes' };
  const R1 = { package: 'packages/r01-r28', engine: 'packages/r01-r28/scene.js', configContract: 'r-scenes' };
  assert.equal(m.contratoDeMotor(P1), 'p-scenes:p01-p10');
  assert.equal(m.contratoDeMotor(P2), 'p-scenes:p17-p35');
  assert.equal(m.contratoDeMotor(R1), 'r-scenes:r01-r28');
  assert.deepEqual([m.familiaDeMotor(P1), m.familiaDeMotor(P2), m.familiaDeMotor(R1)], ['P', 'P', 'R']);
});

test('un paquete NUEVO con otro nombre entra con su propio contrato, sin tocar codigo', () => {
  const nuevo = { package: 'packages/r29-r48', engine: 'packages/r29-r48/scene.js', configContract: 'r-scenes' };
  assert.equal(m.familiaDeMotor(nuevo), 'R');                 // antes: null -> se trataba como P
  assert.equal(m.contratoDeMotor(nuevo), 'r-scenes:r29-r48');  // antes: "unknown:..." -> bloqueaba las 40
  const p = { package: 'packages/p40-p60', engine: 'packages/p40-p60/engine.cjs', configContract: 'p-scenes' };
  assert.equal(m.contratoDeMotor(p), 'p-scenes:p40-p60');
});

test('sin configContract se reconocen las carpetas historicas (indices antiguos)', () => {
  const r = { engine: 'packages/r01-r28/scene.js' };
  assert.equal(m.familiaDeMotor(r), 'R');
  assert.equal(m.contratoDeMotor(r), 'r-scenes:r01-r28');
  assert.equal(m.contratoDeMotor({ engine: 'packages/p17-p35/engine.cjs' }), 'p-scenes:p17-p35');
});

test('lo no reconocible NO se disfraza de P ni de R', () => {
  assert.equal(m.familiaDeMotor({ package: 'packages/x', engine: 'packages/x/e.js', configContract: 'otra-cosa' }), null);
  assert.equal(m.familiaDeMotor(null), null);
  assert.equal(m.familiaDeMotor({}), null);
  assert.match(m.contratoDeMotor({ package: 'packages/x', engine: 'packages/x/e.js', configContract: 'otra-cosa' }), /^unknown:/);
  assert.equal(m.contratoDeMotor(undefined), 'unknown');
});

test('el nombre del paquete solo admite caracteres seguros', () => {
  const raro = { package: 'packages/a b;rm', engine: 'packages/a b;rm/s.js', configContract: 'r-scenes' };
  assert.match(m.contratoDeMotor(raro), /^unknown:/);
  const punto = { package: 'packages/..', engine: 'packages/../s.js', configContract: 'r-scenes' };
  assert.match(m.contratoDeMotor(punto), /^unknown:/);
});
