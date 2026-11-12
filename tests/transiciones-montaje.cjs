/**
 * TRANSICIONES EN EL MONTAJE Y EXPORTAR SIN FALSOS BLOQUEOS.
 *
 *   node --test tests/transiciones-montaje.cjs
 *   npm run test:transiciones-montaje
 *
 * Nace de un video del 03-11-2026 que fallo dos veces:
 *
 *   · salio SIN TRANSICIONES aunque estaban elegidas: «Construir montaje» no las repartia.
 *   · NO SE PUDO EXPORTAR: «Los tiempos o las fuentes del montaje local cambiaron». El clip 5
 *     empezaba en 14.733333333333334 en el timeline y en 14.733333333333333 en el plan, y la
 *     comprobacion usaba `!==`.
 *
 * Sin red. La ultima prueba recorre el proyecto real si esta en el disco.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trm-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '..', entrada)],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}
process.on('exit', () => {
  for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} }
});

const T = compila('src/shared/reparto-transiciones.ts');
const M = compila('src/main/visuals/mix-project.ts');

const clips = n => Array.from({ length: n }, (_, i) => ({ id: 'c' + i, type: 'video', startSeconds: i * 2.5 }));
/** Un azar fijo: el reparto tiene que poder probarse sin depender de la suerte. */
function azarFijo(semilla = 7) { let s = semilla; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }
const LAS38 = ['fade', 'dissolve', 'morph', 'CrossZoom', 'pixelize', 'ripple', 'crosswarp', 'luma'];

// ── EL REPARTO ───────────────────────────────────────────────────────────────────────
test('con 50 % en 25 clips caen 12 transiciones', () => {
  // 24 cortes * 0,5 = 12. Es el caso del video de ese dia (25 clips).
  const a = T.repartirTransiciones(clips(25), 50, LAS38, azarFijo());
  assert.strictEqual(Object.keys(a).length, 12);
});

test('con 100 % todos los cortes llevan transición', () => {
  assert.strictEqual(Object.keys(T.repartirTransiciones(clips(10), 100, LAS38, azarFijo())).length, 9);
});

test('con 0 %, sin elegidas o con un solo clip, no hay ninguna', () => {
  assert.deepStrictEqual(T.repartirTransiciones(clips(10), 0, LAS38), {});
  assert.deepStrictEqual(T.repartirTransiciones(clips(10), 50, []), {});
  assert.deepStrictEqual(T.repartirTransiciones(clips(1), 100, LAS38), {});
});

test('cada clave es una pareja de clips CONSECUTIVOS, que es lo que el export sabe usar', () => {
  const c = clips(12);
  const a = T.repartirTransiciones(c, 100, LAS38, azarFijo());
  const validas = new Set(c.slice(0, -1).map((x, i) => x.id + '->' + c[i + 1].id));
  for (const k of Object.keys(a)) assert.ok(validas.has(k), 'pareja que no existe: ' + k);
});

test('el audio y los gráficos no cuentan como cortes', () => {
  const c = [...clips(4), { id: 'voz', type: 'audio', startSeconds: 0 }, { id: 'g', type: 'graphic', startSeconds: 1 }];
  const a = T.repartirTransiciones(c, 100, LAS38, azarFijo());
  assert.strictEqual(Object.keys(a).length, 3);
  assert.ok(!Object.keys(a).some(k => /voz|->g$|^g->/.test(k)));
});

test('se ordenan por tiempo aunque lleguen desordenados', () => {
  const c = clips(5).reverse();
  const a = T.repartirTransiciones(c, 100, LAS38, azarFijo());
  assert.ok('c0->c1' in a && 'c3->c4' in a, Object.keys(a).join(','));
});

test('quedan repartidas de punta a punta, no amontonadas al principio', () => {
  const c = clips(25);
  const a = T.repartirTransiciones(c, 50, LAS38, azarFijo());
  const indices = Object.keys(a).map(k => Number(k.split('->')[0].slice(1))).sort((x, y) => x - y);
  assert.ok(indices[0] <= 2, 'la primera cae al principio: ' + indices[0]);
  assert.ok(indices[indices.length - 1] >= 21, 'la ultima cae al final: ' + indices.at(-1));
});

test('nunca la misma transición en dos cortes seguidos (habiendo varias)', () => {
  const c = clips(40);
  const a = T.repartirTransiciones(c, 100, ['fade', 'luma'], azarFijo(3));
  const enOrden = c.slice(0, -1).map((x, i) => a[x.id + '->' + c[i + 1].id]);
  for (let i = 1; i < enOrden.length; i++) assert.notStrictEqual(enOrden[i], enOrden[i - 1], 'repite en el corte ' + i);
});

// ── EXPORTAR: EL MISMO FOTOGRAMA, NO EL MISMO DECIMAL ────────────────────────────────
test('el caso real que bloqueó la exportación ya no bloquea', () => {
  assert.ok(M.mismoFotograma(14.733333333333334, 14.733333333333333));
});

test('un fotograma de diferencia SÍ es un cambio, y se sigue cazando', () => {
  assert.ok(!M.mismoFotograma(14.733333333333334, 14.733333333333334 + 1 / 30));
  assert.ok(!M.mismoFotograma(3, 3.02), 'algo mas de medio fotograma ya cuenta');
});

test('basura no pasa por igual', () => {
  assert.ok(!M.mismoFotograma(undefined, 3));
  assert.ok(!M.mismoFotograma(NaN, NaN));
  assert.ok(!M.mismoFotograma('3', 3));
});

test('sobre el proyecto real: los 50 tiempos que bloqueaban ahora cuadran', (t) => {
  const P = path.resolve(__dirname, '..', 'proyectos', 'rtt-1793765192451');
  const plan = path.join(P, 'build', 'local-mix', 'eb9939dc-1b56-43ba-84e6-dd9668735864', 'plan.json');
  if (!fs.existsSync(plan)) return t.skip('el proyecto de ese dia no esta en este disco');
  const d = JSON.parse(fs.readFileSync(path.join(P, 'project-state.json'), 'utf8'));
  const r = JSON.parse(fs.readFileSync(plan, 'utf8'));
  const video = d.timelineVideoClips.filter(c => c.type !== 'audio');
  let exactos = 0;
  r.clips.forEach((e, i) => {
    for (const k of ['startSeconds', 'durationSeconds']) {
      if (video[i][k] === e[k]) exactos++;
      assert.ok(M.mismoFotograma(video[i][k], e[k]), `clip ${i} ${k}: ${video[i][k]} vs ${e[k]}`);
    }
  });
  // Lo que se medio ese dia: 38 exactos y 12 que solo diferian en el ultimo decimal.
  assert.ok(exactos < r.clips.length * 2, 'si todos fueran exactos esta prueba no probaria nada');
});

// ── REGLA DE JOHN (11-11-2026): TODAS, POR ORDEN, Y SOLO CAMBIA EL SENTIDO ──────────────────────────
test('recorre TODAS las elegidas por orden, adelante o hacia atrás, y vuelve a empezar', () => {
  const c = clips(21); // 20 cortes, todos con transición
  const enOrden = a => c.slice(0, -1).map((x, i) => a[x.id + '->' + c[i + 1].id]);
  const adelante = enOrden(T.repartirTransiciones(c, 100, LAS38, () => 0.1));
  assert.deepStrictEqual(adelante.slice(0, 8), LAS38);          // de la primera a la última
  assert.deepStrictEqual(adelante.slice(8, 16), LAS38);         // y vuelve a empezar igual
  const atras = enOrden(T.repartirTransiciones(c, 100, LAS38, () => 0.9));
  assert.deepStrictEqual(atras.slice(0, 8), LAS38.slice().reverse()); // de la última a la primera
  assert.deepStrictEqual(atras.slice(8, 16), LAS38.slice().reverse());
  for (const lista of [adelante, atras]) for (let i = 1; i < lista.length; i++) assert.notStrictEqual(lista[i], lista[i - 1]);
});

test('con pocas transiciones salen las primeras de la lista en su sentido, sin saltarse ninguna', () => {
  const c = clips(25); // 24 cortes, al 25 % caen 6
  const v = Object.values(T.repartirTransiciones(c, 25, LAS38, () => 0.1));
  assert.deepStrictEqual(v, LAS38.slice(0, 6));
  assert.strictEqual(T.sentidoDeTransiciones(() => 0.49), 'adelante');
  assert.strictEqual(T.sentidoDeTransiciones(() => 0.5), 'atras');
});
