// LA TANDA 001 (R29-R48) NO SE DESCUADRA.
//
// `plantillas/tanda-001/` se genera con `scripts/construir-tanda-001.cjs` a partir de una tabla y
// del motor `scene.js`, que se escribe a mano. Estas pruebas fijan lo que no se puede descuidar:
// que el indice sigue el contrato de Cipher (0 errores y 0 avisos del validador estatico), que el
// hash del motor declarado es el del fichero actual (si se edita scene.js y no se regenera, el
// indice miente y la puerta de preparacion la rechazaria) y que cada plantilla cumple la regla de
// reutilizacion: todo el texto es editable y los huecos de imagen existen donde hacen falta.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const TANDA = path.join(__dirname, '../plantillas/tanda-001');
let temp, v, entradas;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-tanda001-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/validar-tanda.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'v.cjs') });
  v = require(path.join(temp, 'v.cjs'));
  entradas = await v.cargarIndice(TANDA);
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

test('son 20 plantillas, de R29 a R48, sin ids repetidos', () => {
  assert.equal(entradas.length, 20);
  assert.deepEqual(entradas.map(t => t.id), Array.from({ length: 20 }, (_, i) => 'R' + (29 + i)));
});

test('el validador estatico no encuentra ni errores ni avisos', async () => {
  const h = await v.validarEstatico(TANDA, entradas);
  assert.deepEqual(h.map(x => `${x.id} ${x.codigo}`), []);
});

test('el hash declarado es el del scene.js actual (regenerar con scripts/construir-tanda-001.cjs)', async () => {
  const real = crypto.createHash('sha256').update(await fs.readFile(path.join(TANDA, 'packages/r29-r48/scene.js'))).digest('hex');
  for (const t of entradas) assert.equal(t.implementation.engineSHA256, real, t.id);
});

test('todo el texto es editable: title y labels, nunca texto fijo', () => {
  for (const t of entradas) {
    const campos = t.editableFields.map(e => e.path);
    assert.ok(campos.includes('title'), t.id + ' sin title');
    assert.ok(campos.includes('labels'), t.id + ' sin labels');
    assert.deepEqual(t.fixedElements, [], t.id + ' declara texto fijo');
    const labels = t.editableFields.find(e => e.path === 'labels');
    assert.ok(labels.maxCharsPerItem <= 14 && labels.count >= 2, t.id + ' labels fuera de rango');
  }
});

test('los huecos de imagen son genericos: ni objetos concretos en el papel ni cutouts', () => {
  const huecos = entradas.flatMap(t => t.imageSlots.map(s => ({ id: t.id, ...s })));
  assert.equal(huecos.length, 6);                                   // R31, R32 (x2), R37, R38, R41
  assert.deepEqual([...new Set(huecos.map(h => h.id))], ['R31', 'R32', 'R37', 'R38', 'R41']);
  for (const h of huecos) {
    assert.equal(h.kind, 'photo', h.id);                              // sirve cualquier foto, tambien con fondo
    // El `role` se anade a la consulta de busqueda: no debe nombrar los objetos de los bocetos.
    assert.doesNotMatch(h.role, /cuaderno|despertador|l[aá]piz|atleta|reloj/i, `${h.id}: ${h.role}`);
  }
});

test('las descripciones distinguen a cada plantilla: ninguna repetida, tags suficientes', () => {
  assert.equal(new Set(entradas.map(t => t.description)).size, 20);
  for (const t of entradas) {
    assert.ok(t.description.length <= 140, t.id);
    assert.ok(t.tags.length >= 4, t.id);
  }
});

test('el motor no dibuja texto de muestra: solo lee title y labels de la escena', async () => {
  const motor = await fs.readFile(path.join(TANDA, 'packages/r29-r48/scene.js'), 'utf8');
  // Los rotulos salen de SC.labels y el titulo de q.title: ninguna otra clave de texto.
  assert.match(motor, /SC\.labels/);
  assert.match(motor, /q\.title/);
  for (const clave of ['caption', 'credit', 'body', 'formula', 'texts']) assert.doesNotMatch(motor, new RegExp('\\b(q|SC)\\.' + clave + '\\b'), clave);
  // Un rotulo vacio no dibuja su pildora, y un hueco vacio dibuja un marco propio.
  assert.match(motor, /if \(!s\) return/);
  assert.match(motor, /_vacio\\\.png/);
});

test('usa EL MISMO fondo negro que las demas plantillas, no uno propio', async () => {
  const fondo = await fs.readFile(path.join(TANDA, 'packages/r29-r48/assets/fondo-negro.png'));
  // Huella de `fondo-negro.png` en r01-r28: si cambia aqui, esta tanda dejaria de casar con el resto.
  assert.equal(crypto.createHash('sha256').update(fondo).digest('hex'),
    '48c14c66fc50eb2602b3e7a9a1052b33b91db3201750916defb2c12c959c37c6');
  const base = JSON.parse(await fs.readFile(path.join(TANDA, 'packages/r29-r48/config-marca-blanca.json'), 'utf8'));
  assert.equal(base.background, 'assets/fondo-negro.png');
  const motor = await fs.readFile(path.join(TANDA, 'packages/r29-r48/scene.js'), 'utf8');
  assert.match(motor, /cfg\.background/);                      // lo carga desde la configuracion
  assert.doesNotMatch(motor, /createLinearGradient\(0, 0, W, H\)/);   // y no dibuja un degradado propio
});

test('la paleta es la de las demas plantillas: sin verdes apagados, marrones ni papel crema', async () => {
  const motor = await fs.readFile(path.join(TANDA, 'packages/r29-r48/scene.js'), 'utf8');
  for (const color of ['#18332f', '#254944', '#493b32', '#503125', '#1c4547', '#f1ece1', '#edece5', '#e8c77d', '#10171c'])
    assert.ok(!motor.includes(color), 'color de los bocetos que no queremos: ' + color);
  for (const color of ['#55b7ff', '#ff955f', '#41debc'])           // los tres acentos de siempre
    assert.ok(motor.includes(color), color);
});

