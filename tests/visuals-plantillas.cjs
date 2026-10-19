// LO QUE EL ESPECTADOR VE EN UNA PLANTILLA: huecos de imagen y rotulos.
//
// Cada prueba fija un fallo MEDIDO en un video real de 49 escenas, no una hipotesis:
//
//   · `detailImage` de P03 nunca se llenaba: el enlazador solo entendia `images[0]` e
//     `images.clave`, asi que el circulo del detalle salia SIEMPRE con el ala de mariposa del
//     preset, y el registro decia "cubierto por Pexels".
//   · los rotulos se recortaban a mitad de frase: "Título de la hipótesis" salia como
//     "Título de la", "Cubierta de cierre" como "Cubierta de".
//   · un hueco sin llenar conservaba la imagen del ejemplo; ahora se pinta transparente.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

let temp, demo;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-plantillas-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/demo.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'demo.cjs') });
  demo = require(path.join(temp, 'demo.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

test('fijarEnHueco escribe una ruta ESCALAR como detailImage', () => {
  const escena = { images: ['butterfly'], detailImage: 'wing' };
  assert.equal(demo.fijarEnHueco(escena, 'detailImage', 'ext-123'), true);
  assert.equal(escena.detailImage, 'ext-123');
});

test('fijarEnHueco sigue sirviendo las rutas con indice y con clave', () => {
  const p = { images: ['a', 'b'] };
  assert.equal(demo.fijarEnHueco(p, 'images[1]', 'x'), true);
  assert.deepEqual(p.images, ['a', 'x']);
  const r = { images: { yuji: 'assets/H001.png' } };
  assert.equal(demo.fijarEnHueco(r, 'images.yuji', 'externas/f.jpg'), true);
  assert.equal(r.images.yuji, 'externas/f.jpg');
});

test('fijarEnHueco NO inventa huecos que la plantilla no tiene', () => {
  assert.equal(demo.fijarEnHueco({ images: ['a'] }, 'detailImage', 'x'), false);   // no existe
  assert.equal(demo.fijarEnHueco({ images: ['a'] }, 'images[3]', 'x'), false);     // fuera de rango
  assert.equal(demo.fijarEnHueco({ images: { a: 'p' } }, 'images.otra', 'x'), false);
  assert.equal(demo.fijarEnHueco({ detailImage: ['no', 'es', 'cadena'] }, 'detailImage', 'x'), false);
});

test('pngTransparente es un PNG valido, RGBA y todo a cero', () => {
  const png = demo.pngTransparente(2);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(png.subarray(12, 16).toString('ascii'), 'IHDR');
  assert.equal(png.readUInt32BE(16), 2);        // ancho
  assert.equal(png.readUInt32BE(20), 2);        // alto
  assert.equal(png[24], 8);                      // 8 bits
  assert.equal(png[25], 6);                      // RGBA: es lo que `leerCabecera` toma por transparente
  // IDAT: filtro 0 + pixeles a cero, dos filas de (1 + 2*4) bytes.
  const o = 8 + 25;                              // tras la firma y el IHDR completo
  const largo = png.readUInt32BE(o);
  assert.equal(png.subarray(o + 4, o + 8).toString('ascii'), 'IDAT');
  const crudo = zlib.inflateSync(png.subarray(o + 8, o + 8 + largo));
  assert.equal(crudo.length, 2 * (1 + 2 * 4));
  assert.ok(crudo.every(b => b === 0), 'todos los bytes a cero: ni un pixel opaco');
  assert.equal(png.subarray(png.length - 8, png.length - 4).toString('ascii'), 'IEND');
});

test('un rotulo se elige ENTERO si cabe, y no se pisa por uno recortado', () => {
  const r = demo.elegirRotulosPara(['SENSOR', 'Compartimento metálico', 'REFUGIO'], 2, 14);
  assert.deepEqual(r, ['SENSOR', 'REFUGIO']);                // el largo no se recorta si sobran otros
});

test('un rotulo largo se acorta SIN dejar un conector colgando', () => {
  const r = demo.elegirRotulosPara(['Tierra', 'Título de la hipótesis'], 2, 14);
  assert.equal(r[0], 'Tierra');
  assert.equal(r.length, 2);
  assert.doesNotMatch(r[1], /\s(y|e|o|u|de|del|la|el|los|las|un|una|en|con|para|a|al|por)$/i);
  assert.notEqual(r[1], 'Título de la');                      // el fallo medido
  const c = demo.elegirRotulosPara(['Cubierta de cierre'], 1, 14);
  assert.notEqual(c[0], 'Cubierta de');                       // el otro fallo medido
});

test('los rotulos repetidos no ocupan dos huecos, ni por mayusculas', () => {
  assert.deepEqual(demo.elegirRotulosPara(['Tierra', 'TIERRA', 'tierra ', 'Placas'], 3, 14), ['Tierra', 'Placas']);
});

test('los simbolos fijos de una R (≠, ?) no se sustituyen por rotulos', () => {
  // Estructura REAL de R03: el "≠" va primero y es un signo, no un hueco de texto.
  const texts = { '≠': '≠', IDEA: 'ETIQUETA 2', HECHO: 'ETIQUETA 3', 'STEVE JOBS': 'ETIQUETA 4' };
  demo.rellenarTextosFijos(texts, ['FRICCIÓN', 'PLACAS', 'ENERGÍA']);
  assert.equal(texts['≠'], '≠');                              // el fallo medido: salia 'FRICCIÓN'
  assert.deepEqual([texts.IDEA, texts.HECHO, texts['STEVE JOBS']], ['FRICCIÓN', 'PLACAS', 'ENERGÍA']);
  const interrogante = { '?': '?', 'AQUÍ · AHORA': 'ETIQUETA 2' };   // R18
  demo.rellenarTextosFijos(interrogante, ['PREGUNTA']);
  assert.equal(interrogante['?'], '?');
  assert.equal(interrogante['AQUÍ · AHORA'], 'PREGUNTA');
});

test('los marcadores ETIQUETA n sin rotulo se vacian, y los simbolos siguen', () => {
  const texts = { '≠': '≠', IDEA: 'ETIQUETA 2', HECHO: 'ETIQUETA 3' };
  demo.rellenarTextosFijos(texts, ['UNO']);
  assert.deepEqual(texts, { '≠': '≠', IDEA: 'UNO', HECHO: '' });
  const solo = { A: 'ETIQUETA 1', B: 'ETIQUETA 2' };
  demo.rellenarTextosFijos(solo, []);
  assert.deepEqual(solo, { A: '', B: '' });
});

test('P35: formula y body del ejemplo ya no salen en pantalla', () => {
  // Medido: un clip sobre placas tectonicas mostraba "BROWN" (dos veces) y "Universidad
  // mencionada en el audio", el texto del ejemplo. `formula` vacia => el motor usa labels[1].
  const escena = { labels: ['A', 'B', 'C'], body: 'Universidad mencionada en el audio', formula: 'BROWN', media: 'image' };
  demo.limpiarTextoDelEjemplo(escena, 'Las placas se desplazan.');
  assert.equal(escena.formula, '');
  assert.equal(escena.body, 'Las placas se desplazan.');
  assert.equal(escena.media, 'image');                        // lo que no es texto no se toca
  const sinPie = { body: 'otro tema' };
  demo.limpiarTextoDelEjemplo(sinPie, '');
  assert.equal(sinPie.body, '');
  const otra = { labels: ['x'] };                              // sin esas claves no se inventan
  demo.limpiarTextoDelEjemplo(otra, 'pie');
  assert.deepEqual(otra, { labels: ['x'] });
});

test('nunca devuelve mas rotulos de los huecos que hay', () => {
  assert.equal(demo.elegirRotulosPara(['a1', 'b2', 'c3', 'd4', 'e5'], 3, 14).length, 3);
  assert.deepEqual(demo.elegirRotulosPara([], 3, 14), []);
});
