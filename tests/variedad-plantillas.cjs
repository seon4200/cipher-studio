// LA VARIEDAD DE PLANTILLAS, LA REGLA QUE LAS DOS RUTAS COMPARTEN.
//
// Jev elige cada escena con una pregunta independiente y tiene favoritas. La elección inicial ya
// filtraba por variedad; la re-elección por falta de imágenes NO, y por esa segunda puerta pasaba
// lo que la primera frenaba. MEDIDO en el montaje del 23-10-2026 (21 escenas, 60 plantillas): R46
// salió SIETE veces -- dos por la elección inicial, que era exactamente su tope, y cinco por la
// re-elección --, incluidas tres escenas seguidas. Eran 39,7 s de 116,6: un tercio del vídeo con
// el mismo dibujo.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, plantillasFrescas, candidatasParaReeleccion;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-variedad-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/orchestrator.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'o.cjs') });
  ({ plantillasFrescas, candidatasParaReeleccion } = require(path.join(temp, 'o.cjs')));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

/** `n` plantillas con id R01, R02… */
const catalogo = n => Array.from({ length: n }, (_, i) => ({ id: 'R' + String(i + 1).padStart(2, '0') }));
const ids = xs => xs.map(x => x.id);

test('la plantilla de una de las tres escenas anteriores queda fuera', async () => {
  const frescas = plantillasFrescas(catalogo(5), new Set(['R02', 'R04']), new Map(), 20);
  assert.deepEqual(ids(frescas), ['R01', 'R03', 'R05']);
});

test('la que ya llegó al tope del vídeo queda fuera', async () => {
  // 21 escenas entre 21 candidatas: tope = max(2, ceil(21/21 x 2)) = 2. Es el caso real medido.
  const uso = new Map([['R01', 2], ['R02', 1]]);
  const frescas = plantillasFrescas(catalogo(21), new Set(), uso, 21);
  assert.ok(!ids(frescas).includes('R01'), 'R01 estaba en su tope de 2 y debía quedar fuera');
  assert.ok(ids(frescas).includes('R02'), 'R02 solo iba por 1: sigue disponible');
  assert.equal(frescas.length, 20);
});

test('el tope se mide sobre el conjunto entre el que SE ELIGE, no sobre el catálogo', async () => {
  // Es la diferencia que hace que esto funcione cuando no hay fotos: ahí solo caben las 21
  // plantillas que se sostienen sin imagen, y el reparto justo es entre esas 21, no entre las 60.
  // Con 60 candidatas y 21 escenas el tope cae al suelo de 2; con 6 candidatas sube a 7.
  const conMuchas = plantillasFrescas(catalogo(60), new Set(), new Map([['R01', 2]]), 21);
  assert.ok(!ids(conMuchas).includes('R01'), 'con 60 candidatas el tope es 2: R01 fuera');
  const conPocas = plantillasFrescas(catalogo(6), new Set(), new Map([['R01', 2]]), 21);
  assert.ok(ids(conPocas).includes('R01'), 'con 6 candidatas el tope es 7: R01 todavía cabe');
});

test('devuelve VACÍO cuando no queda ninguna: la salvaguarda la pone quien llama', async () => {
  // A propósito. Las dos rutas del orquestador deciden lo mismo -- se dan todas --, pero tienen
  // que decirlo, no heredarlo por accidente.
  const frescas = plantillasFrescas(catalogo(2), new Set(['R01', 'R02']), new Map(), 10);
  assert.deepEqual(frescas, []);
});

test('el caso real: con el tope gastado, la favorita no puede volver', async () => {
  // Reproduce lo medido: 21 escenas, R46 ya usada 2 veces (su tope) por la elección inicial. En la
  // re-elección por falta de imágenes solo caben las 21 plantillas sin foto, y R46 NO debe estar
  // entre ellas -- que es justo lo que pasaba antes de compartir esta regla.
  const sinFoto = catalogo(21).map((c, i) => (i === 20 ? { id: 'R46' } : c));
  const frescas = plantillasFrescas(sinFoto, new Set(), new Map([['R46', 2]]), 21);
  assert.ok(!ids(frescas).includes('R46'), 'R46 estaba en su tope y volvió a entrar: ' + ids(frescas).join(' '));
  assert.equal(frescas.length, 20, 'y quedan veinte alternativas de sobra');
});

// ── LA RE-ELECCIÓN COMPLETA: es donde faltaba el filtro ────────────────────────────────────────
//
// `plantillasFrescas` por sí sola no demuestra nada si la re-elección no la llama, y eso era
// precisamente el fallo. Estos miran la decisión entera.

/** `n` plantillas; `huecos[id]` dice cuántas imágenes pide cada una (0 si no se indica). */
const conHuecos = (n, huecos = {}) => Array.from({ length: n }, (_, i) => {
  const id = 'R' + String(i + 1).padStart(2, '0');
  return { id, kind: 'template', requiredSlots: huecos[id] ?? 0 };
});

test('re-elección: sin ninguna imagen, la favorita que agotó su tope NO vuelve', async () => {
  // EL CASO MEDIDO, con sus números: 21 escenas y un catálogo donde 21 plantillas se sostienen
  // sin foto. Con cero imágenes conseguidas solo caben esas 21, así que el tope de la re-elección
  // es ceil(21/21 x 2) = 2 -- el mismo que gastó R46 en la elección inicial --, y no puede volver.
  // Antes de compartir la regla entraba otras cinco veces por aquí.
  const sinFoto = conHuecos(21).map((c, i) => (i === 20 ? { ...c, id: 'R46' } : c));
  const conFoto = [{ id: 'P01', kind: 'template', requiredSlots: 1 }];     // la que se descarta
  const r = candidatasParaReeleccion([...sinFoto, ...conFoto], 'P01', 0, new Set(), new Map([['R46', 2]]), 21);
  assert.ok(!ids(r).includes('R46'), 'R46 volvió a entrar pese a estar en su tope: ' + ids(r).join(' '));
  assert.ok(!ids(r).includes('P01'), 'no puede devolver la que se acaba de descartar');
  assert.equal(r.length, 20, 'quedan veinte alternativas de sobra');
});

test('re-elección: no repite ninguna de las tres escenas anteriores', async () => {
  const r = candidatasParaReeleccion(conHuecos(8), 'R01', 0, new Set(['R02', 'R03', 'R04']), new Map(), 30);
  assert.deepEqual(ids(r), ['R05', 'R06', 'R07', 'R08']);
});

test('re-elección: prefiere las que aprovechan TODAS las imágenes conseguidas', async () => {
  // Con dos buenas fotos no se tira una para poner un diagrama: entre las que caben, ganan las
  // que piden dos. El filtro de variedad se aplica DESPUÉS, dentro de ese grupo.
  const cat = conHuecos(6, { R02: 1, R03: 2, R04: 2, R05: 3 });
  const r = candidatasParaReeleccion(cat, 'R01', 2, new Set(), new Map(), 30);
  assert.deepEqual(ids(r).sort(), ['R03', 'R04'], 'debía quedarse con las de dos huecos');
});

test('re-elección: si la variedad lo deja sin nada, se devuelven todas las que aprovechan', async () => {
  // Una estructura repetida es mejor que ninguna, pero dicho aquí, no heredado por accidente.
  const cat = conHuecos(2);
  const r = candidatasParaReeleccion(cat, 'R99', 0, new Set(['R01', 'R02']), new Map(), 10);
  assert.deepEqual(ids(r).sort(), ['R01', 'R02']);
});

test('re-elección: si ninguna cabe con las imágenes que hay, devuelve vacío', async () => {
  // Quien llama se queda con la plantilla que ya tenía.
  const cat = conHuecos(3, { R01: 2, R02: 3, R03: 2 });
  assert.deepEqual(candidatasParaReeleccion(cat, 'R09', 1, new Set(), new Map(), 10), []);
});
