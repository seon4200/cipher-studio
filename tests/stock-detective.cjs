/**
 * DETECTIVE CON STOCK (20-11-2026): las capas que pone el botón 🕵️ encima de cada clip de stock.
 * Se ejecuta con:   node --test tests/stock-detective.cjs
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const raiz = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stock-detective-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} });
const transpilar = (origen, destino) => {
  const js = ts.transpileModule(fs.readFileSync(path.join(raiz, origen), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  fs.writeFileSync(path.join(dir, destino), js);
};
transpilar('src/shared/capas.ts', 'capas.js');
transpilar('src/shared/stock-detective.ts', 'stock-detective.js');
const C = require(path.join(dir, 'capas.js'));
const S = require(path.join(dir, 'stock-detective.js'));

const capa = (o) => ({ id: 'x', ruta: 'a.mp4', nombre: 'a.mp4', pista: 2, inicio: 0, duracion: 2, desde: 0, duracionArchivo: 10, ...o });
const deLaPasada = (o) => ({ sceneId: '1', clipId: 'c1', inicio: 0, duracion: 2, ruta: 'sd.mp4', tipo: 'detective-stock', sinSubtitulos: true, ...o });
let n = 0;
const nuevoId = () => 'sd-' + (++n);

test('una capa guarda de donde salio y si lleva subtitulos encima (antes se borraba al guardar)', () => {
  const [c] = C.capasValidas([capa({ origen: 'stock-detective', sinSubtitulos: true })]);
  assert.strictEqual(c.origen, 'stock-detective');
  assert.strictEqual(c.sinSubtitulos, true);
  const [d] = C.capasValidas([capa({ origen: 42, sinSubtitulos: 'si' })]);
  assert.strictEqual(d.origen, undefined);
  assert.strictEqual(d.sinSubtitulos, undefined);
});

test('las capas del Detective van a una pista libre y nunca pisan las de John', () => {
  const john = capa({ id: 'john', inicio: 3, duracion: 2, pista: 2 });
  const r = S.capasConStockDetective([john], [deLaPasada({ inicio: 4, duracion: 2 }), deLaPasada({ inicio: 10, duracion: 2, tipo: 'stock', sinSubtitulos: false })], nuevoId);
  assert.strictEqual(r.length, 3);
  assert.deepStrictEqual(r[0], john);
  const [a, b] = r.slice(1);
  assert.strictEqual(a.pista, 3);                       // se solapa con la de John en la pista 2
  assert.strictEqual(b.pista, 2);                       // a los 10 s la pista 2 esta libre
  assert.strictEqual(a.origen, 'stock-detective');
  assert.strictEqual(a.sinSubtitulos, true);
  assert.strictEqual(b.sinSubtitulos, undefined);       // el stock con cosas no lleva titulo: los subtitulos si salen
  assert.match(a.nombre, /Detective sobre stock/);
  assert.match(b.nombre, /Stock con cosas/);
});

test('rehacer cambia las del Detective por las nuevas y deja las de John', () => {
  const john = capa({ id: 'john', inicio: 0, duracion: 1 });
  const vieja = capa({ id: 'vieja', inicio: 5, duracion: 1, origen: 'stock-detective' });
  const r = S.capasConStockDetective([john, vieja], [deLaPasada({ inicio: 7, duracion: 1 })], nuevoId);
  assert.deepStrictEqual(r.map((c) => c.id).slice(0, 1), ['john']);
  assert.ok(!r.some((c) => c.id === 'vieja'));
  assert.strictEqual(r.length, 2);
  assert.deepStrictEqual(S.quitarStockDetective(r).map((c) => c.id), ['john']);
});

test('lo que no vale no se pone: sin duracion, sin ruta o con tiempo negativo', () => {
  const r = S.capasConStockDetective([], [deLaPasada({ duracion: 0 }), deLaPasada({ ruta: '' }), deLaPasada({ inicio: -1 })], nuevoId);
  assert.strictEqual(r.length, 0);
});

test('subtitulos: una capa normal los reabre, una del Detective los calla', () => {
  const abajo = [{ desde: 0, hasta: 5 }];               // un Visual: ahi ya se callan
  const normal = capa({ id: 'n', inicio: 1, duracion: 1 });
  const detective = capa({ id: 'd', inicio: 6, duracion: 2, sinSubtitulos: true });
  const encima = capa({ id: 'e', inicio: 3, duracion: 1, sinSubtitulos: true });
  const r = S.tramosSinSubtitulosConCapas(abajo, [normal, detective, encima]);
  assert.deepStrictEqual(r, [{ desde: 0, hasta: 1 }, { desde: 2, hasta: 5 }, { desde: 6, hasta: 8 }]);
  // sin capas del Detective, la cuenta es la de siempre
  assert.deepStrictEqual(S.tramosSinSubtitulosConCapas(abajo, [normal]), C.restarTramos(abajo, C.tramosDeCapas([normal])));
});

test('unir tramos: ordena y junta los que se tocan', () => {
  assert.deepStrictEqual(S.unirTramos([{ desde: 4, hasta: 6 }, { desde: 0, hasta: 1 }], [{ desde: 1, hasta: 2 }, { desde: 5, hasta: 9 }, { desde: 3, hasta: 3 }]),
    [{ desde: 0, hasta: 2 }, { desde: 4, hasta: 9 }]);
});

test('el resultado de Python: la ultima linea RESULTADO manda; sin ella, null', () => {
  const t = 'stock-detective: 3 clips\nRESULTADO {"ok": false, "motivo": "x", "capas": 0}\nRESULTADO {"ok": true, "motivo": "3 capas", "capas": 3}\n';
  assert.deepStrictEqual(S.leerResultadoStockDetective(t), { ok: true, motivo: '3 capas', capas: 3 });
  assert.strictEqual(S.leerResultadoStockDetective('nada'), null);
  assert.strictEqual(S.leerResultadoStockDetective('RESULTADO {roto'), null);
});
