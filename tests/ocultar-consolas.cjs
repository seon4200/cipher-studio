/**
 * SIN VENTANAS NEGRAS: todo programa auxiliar se lanza oculto, y la orden se HEREDA a hijos y nietos.
 * Se ejecuta con:   node --test tests/ocultar-consolas.cjs
 *
 * Lo que no se puede ver aquí es la ventana en sí. Se comprueba lo que la decide: que cada nivel
 * (este proceso, un hijo Node, un nieto Node y un nieto Python) lanza sus programas con la orden
 * de ocultarse, y que los programas siguen funcionando igual.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const util = require('node:util');
const ts = require('typescript');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'consolas-'));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} });
const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'src/main/ocultar-consolas.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
fs.writeFileSync(path.join(tmp, 'oc.cjs'), js);
const O = require(path.join(tmp, 'oc.cjs')); // al cargarse instala la pieza en ESTE proceso
const cp = require('node:child_process');
const ENVUELTA = Symbol.for('cipher.consolaOculta.envuelta');
const win = process.platform === 'win32';

test('la pieza heredable usa barras normales (con barras invertidas el hijo no arrancaba)', () => {
  assert.match(O.CODIGO_NODE, /__filename\.replace\(\/\\\\\/g, '\/'\)/);
});

test('este proceso queda tapado y lanzar programas sigue funcionando igual', async (t) => {
  if (!win) return t.skip('solo cambia algo en Windows');
  assert.ok(cp.spawn[ENVUELTA] && cp.exec[ENVUELTA] && cp.execFile[ENVUELTA]);
  const { stdout } = await util.promisify(cp.execFile)(process.execPath, ['-e', 'process.stdout.write("ok")']);
  assert.strictEqual(stdout, 'ok');
  const r = cp.spawnSync(process.execPath, ['-e', 'process.stdout.write("bien")'], { encoding: 'utf8' });
  assert.strictEqual(r.stdout, 'bien');
  const salida = await new Promise((res, rej) => cp.exec(`"${process.execPath}" -e "process.stdout.write('exec')"`, (e, so) => e ? rej(e) : res(so)));
  assert.strictEqual(salida, 'exec');
});

test('la orden se HEREDA: hijo Node, nieto Node y nieto Python', (t) => {
  if (!win) return t.skip('solo cambia algo en Windows');
  const hijo = `
    const cp = require('child_process');
    const marca = Symbol.for('cipher.consolaOculta.envuelta');
    const nietoNode = cp.execFileSync(process.execPath, ['-e', "process.stdout.write(String(!!require('child_process').spawn[Symbol.for('cipher.consolaOculta.envuelta')]))"]).toString();
    let nietoPy = 'sin python';
    try { nietoPy = cp.execFileSync('python', ['-c', 'import subprocess; print(subprocess.Popen.__init__.__name__)']).toString().trim(); } catch (e) {}
    process.stdout.write(JSON.stringify({ hijo: !!cp.spawn[marca], nietoNode, nietoPy }));
  `;
  const r = JSON.parse(cp.execFileSync(process.execPath, ['-e', hijo]).toString());
  console.log('   ' + JSON.stringify(r));
  assert.strictEqual(r.hijo, true);
  assert.strictEqual(r.nietoNode, 'true');
  if (r.nietoPy !== 'sin python') assert.strictEqual(r.nietoPy, '_init_oculto');
});

test('quien pide ver la consola a propósito, la ve', (t) => {
  if (!win) return t.skip('solo cambia algo en Windows');
  const helper = require(path.join(O.carpetaPorDefecto(), 'ocultar-consolas.cjs'));
  const a = helper.normalizar(['x', [], { windowsHide: false }], true);
  assert.strictEqual(a[2].windowsHide, false);
  const b = helper.normalizar(['ffmpeg', ['-i', 'a']], true);
  assert.strictEqual(b[2].windowsHide, true);
  assert.strictEqual(helper.esPython('C:/Python312/python.exe'), true);
  assert.strictEqual(helper.esNode('node.exe'), true);
});
