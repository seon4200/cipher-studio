/**
 * CAMBIAR UN CLIP SOLTANDO OTRO ENCIMA, CON ENCAJE AUTOMATICO (John, 09-11-2026).
 * Se ejecuta con:   node --test tests/encajar-clip.cjs
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'encajar-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} });
function cargar(rel, nombre) {
  const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const destino = path.join(dir, nombre);
  fs.writeFileSync(destino, js);
  return require(destino);
}
const E = cargar('src/renderer/src/encajar-clip.ts', 'encajar.cjs');
const V = cargar('src/main/export-entrada.ts', 'entrada.cjs');

const viejo = {
  id: 'plan-3', name: 'stock · 0', type: 'video', category: 'stock', path: 'C:/montaje/plan-3.mp4',
  startSeconds: 0, durationSeconds: 3, localMixPlanId: '11111111-1111-1111-1111-111111111111',
  stockQuery: 'ciudad', text: 'Así es como te espían', segmentIndex: 0,
};
const archivo = (duracion) => ({ ruta: 'C:/descargas/intro.mp4', url: 'file:///C:/descargas/intro.mp4', nombre: 'intro.mp4', duracion });

test('más largo que el hueco: ocupa el mismo sitio y la misma duración, desde el principio', () => {
  const r = E.encajarClip(viejo, archivo(12.4), 'nuevo-1');
  assert.ok(r.ok);
  assert.strictEqual(r.aviso, null);
  assert.strictEqual(r.clip.startSeconds, 0);
  assert.strictEqual(r.clip.durationSeconds, 3);
  assert.strictEqual(r.clip.segmentStartOffset, 0);
  assert.strictEqual(r.clip.origDurationSeconds, undefined);
  assert.strictEqual(r.clip.path, 'C:/descargas/intro.mp4');
  assert.strictEqual(r.clip.category, 'manual');
  assert.strictEqual(r.clip.id, 'nuevo-1');
});

test('no hereda el origen del viejo: ni plan de montaje ni datos de stock (el export lo trataría como del plan)', () => {
  const r = E.encajarClip(viejo, archivo(12.4), 'nuevo-1');
  assert.strictEqual(r.clip.localMixPlanId, undefined);
  assert.strictEqual(r.clip.stockQuery, undefined);
  assert.strictEqual(r.clip.text, 'Así es como te espían'); // la frase sí: es lo que enseña la pantalla
});

test('un poco más corto (≤20 %): se ralentiza para llenar el hueco, y el export lo aplica', () => {
  const r = E.encajarClip(viejo, archivo(2.6), 'n');
  assert.ok(r.ok);
  assert.strictEqual(r.clip.durationSeconds, 3);
  assert.ok(r.clip.origDurationSeconds > 2.55 && r.clip.origDurationSeconds < 2.6, String(r.clip.origDurationSeconds));
  assert.match(r.aviso, /más lento/);
  const f = V.filtroDeVelocidad(r.clip);
  assert.match(f, /^,setpts=1\.1\d+\*PTS$/);
});

test('mucho más corto: no se pone, y dice cuánto falta', () => {
  const r = E.encajarClip(viejo, archivo(1.5), 'n');
  assert.strictEqual(r.ok, false);
  assert.match(r.motivo, /le faltan 1,5 s/);
});

test('justo el hueco (o medio fotograma menos): sin ralentí', () => {
  const r = E.encajarClip(viejo, archivo(3 - 0.01), 'n');
  assert.ok(r.ok);
  assert.strictEqual(r.clip.origDurationSeconds, undefined);
});

test('duraciones imposibles se rechazan con motivo', () => {
  assert.strictEqual(E.encajarClip(viejo, archivo(0), 'n').ok, false);
  assert.strictEqual(E.encajarClip({ ...viejo, durationSeconds: 0 }, archivo(5), 'n').ok, false);
});

test('filtroDeVelocidad: sin campo o igual = nada; fuera de la banda = nada (dato raro, no estirado)', () => {
  assert.strictEqual(V.filtroDeVelocidad({ durationSeconds: 3 }), '');
  assert.strictEqual(V.filtroDeVelocidad({ durationSeconds: 3, origDurationSeconds: 3 }), '');
  assert.strictEqual(V.filtroDeVelocidad({ durationSeconds: 3, origDurationSeconds: 1 }), '');   // x3
  assert.strictEqual(V.filtroDeVelocidad({ durationSeconds: 3, origDurationSeconds: 9 }), '');   // x1/3
  assert.strictEqual(V.filtroDeVelocidad({ durationSeconds: 3, origDurationSeconds: 2.5 }), ',setpts=1.200000*PTS');
});
