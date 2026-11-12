/**
 * ESTILO «VÍDEOS CORTOS»: el bloque del guionista, el largo del cierre y cómo se encuentra el cierre.
 * Se ejecuta con:   node --test tests/videos-cortos.cjs
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const src = fs.readFileSync(path.join(__dirname, '..', 'src/shared/videos-cortos.ts'), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const m = { exports: {} };
new Function('module', 'exports', 'require', js)(m, m.exports, require);
const V = m.exports;

test('el cierre es el 25 % del vídeo, entre 15 y 30 s (John, 11-11-2026)', () => {
  assert.strictEqual(V.segundosDeCierre(30), 15);   // 7,5 -> sube a 15
  assert.strictEqual(V.segundosDeCierre(60), 15);
  assert.strictEqual(V.segundosDeCierre(80), 20);
  assert.strictEqual(V.segundosDeCierre(112.9), 28); // v2 del banco
  assert.strictEqual(V.segundosDeCierre(180), 30);   // 45 -> baja a 30
  assert.strictEqual(V.segundosDeCierre(NaN), 15);   // sin duración: como 1 min
});

test('cada propuesta lleva su orden, y el bloque lo dice', () => {
  assert.deepStrictEqual([...V.ORDENES_CORTOS], ['final', 'mitad', 'libre']);
  assert.match(V.bloqueVideosCortos('final', 60), /EMPIEZA POR EL FINAL/);
  assert.match(V.bloqueVideosCortos('mitad', 60), /EMPIEZA POR LA MITAD/);
  assert.match(V.bloqueVideosCortos('libre', 60), /NO LA CUENTES EN EL ORDEN DEL ORIGINAL/);
  assert.match(V.bloqueVideosCortos('rara', 60), /NO LA CUENTES EN EL ORDEN DEL ORIGINAL/); // lo que llegue raro por IPC
});

test('el bloque pide el cierre con sus segundos, en el último párrafo y sin etiquetas', () => {
  const b = V.bloqueVideosCortos('final', 112.9);
  assert.match(b, /ÚLTIMO PÁRRAFO/);
  assert.match(b, /unos 28 segundos/);
  assert.match(b, /LOS HECHOS DEL ORIGINAL NO CAMBIAN/);
  // `construirPrompt` mete los añadidos con `.replace`: un corchete o un `$&` dentro se comería la transcripción.
  assert.ok(!/\[|\$/.test(b));
});

test('el cierre es el último párrafo; un guion de un solo bloque no tiene', () => {
  assert.strictEqual(V.cierreDelGuion('Uno. Dos.\n\nTres.\n\n  El cierre aquí.  \n'), 'El cierre aquí.');
  assert.strictEqual(V.cierreDelGuion('Todo en un bloque.\nCon un salto simple.'), '');
  assert.strictEqual(V.cierreDelGuion(''), '');
});
