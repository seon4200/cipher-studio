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

let temp, plantillasFrescas, candidatasParaReeleccion, barajaConHuecoPrimero, seBuscaImagenFuera, topeDeReuso;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-variedad-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/orchestrator.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'o.cjs') });
  ({ plantillasFrescas, candidatasParaReeleccion, barajaConHuecoPrimero, seBuscaImagenFuera, topeDeReuso } = require(path.join(temp, "o.cjs")));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

/** `n` plantillas con id R01, R02… */
const catalogo = n => Array.from({ length: n }, (_, i) => ({ id: 'R' + String(i + 1).padStart(2, '0') }));
const ids = xs => xs.map(x => x.id);

test('la plantilla de una de las tres escenas anteriores queda fuera', async () => {
  const frescas = plantillasFrescas(catalogo(5), new Set(['R02', 'R04']), new Map(), 20);
  assert.deepEqual(ids(frescas), ['R01', 'R03', 'R05']);
});

test('la que ya llegó al tope queda fuera', async () => {
  // `plantillasFrescas` recibe el tope YA CALCULADO: quien llama decide sobre qué conjunto se
  // mide, y así las dos rutas pueden usar el mismo número (ver `topeDeReuso`).
  const uso = new Map([['R01', 2], ['R02', 1]]);
  const frescas = plantillasFrescas(catalogo(21), new Set(), uso, 2);
  assert.ok(!ids(frescas).includes('R01'), 'R01 estaba en su tope de 2 y debía quedar fuera');
  assert.ok(ids(frescas).includes('R02'), 'R02 solo iba por 1: sigue disponible');
  assert.equal(frescas.length, 20);
});

// ── EL TOPE: CUÁNTAS VECES PUEDE SALIR UNA PLANTILLA EN EL MISMO VÍDEO ─────────────────────────
//
// REGLA DE JOHN (03-11-2026): con plantillas de sobra no se repite ninguna; si el vídeo es largo,
// puede empezar a repetir. Antes era `max(2, ceil(escenas/candidatas * 2))`, y con 30 escenas y
// 111 candidatas eso calcula 1 y el SUELO lo subía a 2: de ahí salían 22 plantillas distintas con
// 8 reusos teniendo 111 disponibles.

test('topeDeReuso: con material de sobra no se repite ninguna', async () => {
  assert.equal(topeDeReuso(30, 111), 1, '30 escenas entre 111 plantillas: cada una una vez');
  assert.equal(topeDeReuso(100, 111), 1, 'sigue sobrando material aunque el vídeo sea largo');
});

test('topeDeReuso: cuando el vídeo es largo, empieza a repetir', async () => {
  assert.equal(topeDeReuso(30, 20), 2, 'más escenas que plantillas: dos usos');
  assert.equal(topeDeReuso(300, 111), 3);
  assert.equal(topeDeReuso(12, 12), 1, 'justas: una vez cada una, sin margen de más');
});

test('topeDeReuso: nunca baja de 1, pida lo que pida', async () => {
  for (const [e, c] of [[0, 0], [1, 999], [0, 10], [5, 1e6]])
    assert.ok(topeDeReuso(e, c) >= 1, 'con ' + e + ' escenas y ' + c + ' candidatas salió ' + topeDeReuso(e, c));
});

test('topeDeReuso: el denominador es el CATÁLOGO, no el conjunto del que se elige ahora', async () => {
  // AQUÍ ESTABA EL FALLO, y esta prueba sustituye a la que defendía lo contrario.
  //
  // La re-elección medía el tope sobre sus `aprovechan` -- cinco plantillas --, y
  // `ceil(30/5 x 2)` da 12: el tope se inflaba y dejaba de frenar nada. MEDIDO en el vídeo del
  // 03-11-2026, R47 salió TRES veces con el tope nominal en 2, y los topes reales de las
  // replanificaciones iban de 2 a 6.
  //
  // Lo que justificaba medirlo sobre el conjunto estrecho era que así un conjunto pequeño no se
  // queda sin opciones. MEDIDO sobre 8 actas reales: ese conjunto nunca baja de 11 plantillas
  // -- lo normal es 21 a 45 -- y las replanificaciones son 1 a 8 por vídeo. Con 11 opciones para
  // 8 escenas, un tope de 1 deja sitio de sobra, y la salvaguarda de abajo cubre el resto.
  assert.equal(topeDeReuso(30, 111), 1, 'sobre el catálogo: uno');
  assert.equal(topeDeReuso(30, 5), 6, 'sobre cinco candidatas se inflaría a seis: ese era el fallo');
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
  const frescas = plantillasFrescas(sinFoto, new Set(), new Map([['R46', 2]]), 2);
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
  const r = candidatasParaReeleccion([...sinFoto, ...conFoto], 'P01', 0, new Set(), new Map([['R46', 2]]), 2);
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

// ── LA BARAJA QUE VE JEV: TODAS, Y LAS DE HUECO DELANTE ───────────────────────────────────────
//
// MEDIDO en un vídeo real de 32 escenas: cuando el director marcaba `diagrama`, a Jev solo se le
// enseñaban las plantillas SIN hueco de imagen. La correlación fue del 100 % -- 23 escenas de
// diagrama, 23 plantillas sin hueco, cero imágenes -- y las 39 con hueco del catálogo no se
// podían ni considerar.

/** `huecosDe` de juguete: las que estén en `con` tienen un hueco; el resto, ninguno. */
const huecos = con => c => (con.includes(c.id) ? 1 : 0);

test('baraja: una plantilla con hueco nunca se queda fuera', async () => {
  const todas = catalogo(5);
  const salida = barajaConHuecoPrimero(todas, todas, huecos(['R03']));
  assert.equal(salida.length, 5);
  assert.ok(ids(salida).includes('R03'));
});

test('baraja: las de hueco van primero', async () => {
  const todas = catalogo(5);
  const salida = barajaConHuecoPrimero(todas, todas, huecos(['R03', 'R05']));
  assert.deepEqual(ids(salida).slice(0, 2), ['R03', 'R05']);
});

test('baraja: dentro de cada grupo se respeta el orden que traían', async () => {
  // Ese orden es el que lleva la variedad de `plantillasFrescas`: ordenar no puede deshacerla.
  const todas = catalogo(6);
  const salida = barajaConHuecoPrimero(todas, todas, huecos(['R02', 'R05']));
  assert.deepEqual(ids(salida), ['R02', 'R05', 'R01', 'R03', 'R04', 'R06']);
});

test('baraja: tener tres huecos no adelanta a tener uno', async () => {
  // Solo se mira SI hay hueco. Una de tres no es mejor candidata que una de uno.
  const todas = catalogo(3);
  const salida = barajaConHuecoPrimero(todas, todas, c => (c.id === 'R03' ? 3 : c.id === 'R01' ? 1 : 0));
  assert.deepEqual(ids(salida), ['R01', 'R03', 'R02']);
});

test('baraja: si la variedad no dejó ninguna fresca, se usan todas', async () => {
  const todas = catalogo(4);
  const salida = barajaConHuecoPrimero([], todas, huecos(['R04']));
  assert.deepEqual(ids(salida), ['R04', 'R01', 'R02', 'R03']);
});

// ── CUANDO SE SALE A BUSCAR IMAGEN ────────────────────────────────────────────────────────────
//
// El `kind` del director ya no decide esto. MEDIDO en el vídeo del 23-10-2026: de las 23 escenas
// de diagrama, 9 conservaban consulta de stock y el corte `!esDiagrama` les impedía usarla.

const conHueco = n => ({ huecos: Array.from({ length: n }, (_, i) => ({ slot: 'images[' + i + ']' })) });

test('busca: una escena de DIAGRAMA con hueco y consulta de stock SÍ busca', async () => {
  // Es el caso que el corte viejo prohibía, y son 9 de las 23 del vídeo medido.
  const decision = { imageSearch: { queries: [], kind: 'diagrama' }, searchQueries: ['person walking city'] };
  assert.equal(seBuscaImagenFuera(conHueco(1), decision), true);
});

test('busca: sin hueco no se busca, aunque haya consultas', async () => {
  const decision = { imageSearch: { queries: ['dust storm'] }, searchQueries: ['desert'] };
  assert.equal(seBuscaImagenFuera(conHueco(0), decision), false);
});

test('busca: con hueco pero sin ninguna consulta, no hay con qué buscar', async () => {
  // Las otras 14 escenas de diagrama del vídeo medido: el director no les dejó nada.
  assert.equal(seBuscaImagenFuera(conHueco(2), { imageSearch: { queries: [], kind: 'diagrama' }, searchQueries: [] }), false);
});

test('busca: una escena sin plantilla elegida no busca', async () => {
  assert.equal(seBuscaImagenFuera(undefined, { searchQueries: ['algo'] }), false);
});

test('busca: la consulta de imagen vale igual que la de stock', async () => {
  assert.equal(seBuscaImagenFuera(conHueco(1), { imageSearch: { queries: ['Bodele Depression'] } }), true);
});
