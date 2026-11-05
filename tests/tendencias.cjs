/**
 * EL PANEL DE TENDENCIAS · leer Noticias sin tocarla, y guardar los votos aparte.
 *
 *   node --test tests/tendencias.cjs
 *   npm run test:tendencias
 *
 * Se arma una base de Noticias de juguete (las mismas tablas y columnas que usa el lector) en
 * una carpeta temporal. Nada de esto toca la base real ni la red.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const tmps = [];
const tmp = (p) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); tmps.push(d); return d; };
process.on('exit', () => { for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} } });

const dir = tmp('tend-');
require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '..', 'src/main/tendencias.ts')],
  bundle: true, platform: 'node', format: 'cjs', outfile: path.join(dir, 't.cjs'), external: ['electron'] });
const T = require(path.join(dir, 't.cjs'));

function baseDeJuguete () {
  const raiz = tmp('noticias-');
  fs.mkdirSync(path.join(raiz, 'datos')); fs.mkdirSync(path.join(raiz, 'salida', 'piezas'), { recursive: true });
  const img = path.join(raiz, 'salida', 'piezas', 'evento-1.jpg'); fs.writeFileSync(img, 'jpg');
  const db = new DatabaseSync(path.join(raiz, 'datos', 'noticias.sqlite'));
  db.exec(`CREATE TABLE pieza (id INTEGER PRIMARY KEY, evento_id INT, gancho TEXT, resto TEXT, acento TEXT, fichero TEXT,
      credito TEXT, medidas TEXT, hash_paquete TEXT, estado TEXT, motivo TEXT, creada TEXT);
    CREATE TABLE evento (id INTEGER PRIMARY KEY, titulo TEXT, n_articulos INT);
    CREATE TABLE fuente (id INTEGER PRIMARY KEY, nombre TEXT);
    CREATE TABLE articulo (id INTEGER PRIMARY KEY, evento_id INT, fuente_id INT, nivel INT, url_canonica TEXT, titulo TEXT);`);
  db.prepare('INSERT INTO evento VALUES (1, ?, 3)').run('Láser desde el espacio');
  db.prepare('INSERT INTO fuente VALUES (1, ?)').run('ESA');
  db.prepare('INSERT INTO articulo VALUES (1, 1, 1, 1, ?, ?)').run('https://esa.int/x', 'CubeSat laser');
  const ins = db.prepare('INSERT INTO pieza VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
  ins.run(1, 1, 'Hito espacial.', 'Un CubeSat logra un enlace láser.', 'amarillo', img, 'Imagen: ESA',
    JSON.stringify({ texto: { cuerpo: [{ parrafo: 'Primer párrafo.' }, { parrafo: '  ' }, 'Segundo.'] } }), 'abc', 'lista', null, '2026-11-04T18:00:00.000Z');
  ins.run(2, null, 'Sin texto largo.', 'Y sin imagen en disco.', null, path.join(raiz, 'salida', 'piezas', 'no-esta.jpg'), '',
    '{}', null, 'revisar', 'no se leería reducida (0.56)', '2026-11-03T12:00:00.000Z');
  db.close();
  return { raiz, img };
}

test('lee las piezas con su texto largo, su fuente y su imagen', () => {
  const { raiz, img } = baseDeJuguete();
  const { piezas, dias } = T.leerPiezas(raiz);
  assert.strictEqual(piezas.length, 2);
  const p = piezas.find(x => x.id === 1);
  assert.deepStrictEqual(p.cuerpo, ['Primer párrafo.', 'Segundo.']);
  assert.strictEqual(p.fuente.nombre, 'ESA');
  assert.strictEqual(p.fuente.url, 'https://esa.int/x');
  assert.strictEqual(p.fuente.mediosDelEvento, 3);
  assert.strictEqual(p.existe, true);
  assert.ok(p.url.startsWith('file:'));
  assert.strictEqual(p.fichero, img);
  assert.strictEqual(p.categoria, null, 'la base no guarda categoría: no se inventa');
  assert.strictEqual(dias.reduce((a, d) => a + d.n, 0), 2);
});

test('una pieza sin texto largo ni imagen se lista igual, sin romper nada', () => {
  const { raiz } = baseDeJuguete();
  const p = T.leerPiezas(raiz).piezas.find(x => x.id === 2);
  assert.deepStrictEqual(p.cuerpo, []);
  assert.strictEqual(p.existe, false);
  assert.strictEqual(p.url, null);
  assert.strictEqual(p.motivoMotor, 'no se leería reducida (0.56)');
  assert.strictEqual(p.fuente.nombre, null);
});

test('la base se abre en SOLO LECTURA: el lector no la modifica', () => {
  const { raiz } = baseDeJuguete();
  const ruta = T.rutaBase(raiz);
  const antes = fs.readFileSync(ruta);
  T.leerPiezas(raiz); T.leerPiezas(raiz);
  assert.ok(antes.equals(fs.readFileSync(ruta)));
});

test('sin base dice dónde la buscó, en vez de quedarse en blanco', () => {
  const raiz = tmp('vacia-');
  assert.throws(() => T.leerPiezas(raiz), /No encuentro la base de Noticias en .*noticias\.sqlite/);
});

test('la clave del voto sigue al contenido, no solo al número de pieza', () => {
  assert.strictEqual(T.claveDe({ id: 13, hash_paquete: 'abc', fichero: 'x.jpg' }), 'h:abc');
  assert.strictEqual(T.claveDe({ id: 13, hash_paquete: null, fichero: 'C:/s/evento-23.jpg' }), 'p:13:evento-23.jpg');
});

test('el día es el LOCAL, no el de UTC', () => {
  const d = new Date('2026-11-04T00:18:19.405Z');
  const esperado = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  assert.strictEqual(T.diaLocal('2026-11-04T00:18:19.405Z'), esperado);
});

test('los votos se guardan, se recuperan y «revisar» los deshace', () => {
  const ud = tmp('ud-');
  assert.deepStrictEqual(T.leerVotos(ud), {});
  T.votar(ud, 'h:abc', 'aprobada');
  T.votar(ud, 'h:def', 'rechazada', 'la foto');
  let v = T.leerVotos(ud);
  assert.strictEqual(v['h:abc'].estado, 'aprobada');
  assert.strictEqual(v['h:def'].motivo, 'la foto');
  T.votar(ud, 'h:abc', 'revisar');
  v = T.leerVotos(ud);
  assert.strictEqual(v['h:abc'], undefined);
  assert.ok(!fs.existsSync(T.rutaVotos(ud) + '.tmp'), 'no queda el temporal');
});

test('un voto con estado o motivo inventado se rechaza', () => {
  const ud = tmp('ud-');
  assert.throws(() => T.votar(ud, 'h:x', 'publicada'), /Estado no válido/);
  assert.throws(() => T.votar(ud, 'h:x', 'rechazada', 'porque sí'), /Motivo no válido/);
  assert.throws(() => T.votar(ud, '', 'aprobada'), /Falta la pieza/);
});

test('un votos.json roto no tumba el panel', () => {
  const ud = tmp('ud-');
  fs.mkdirSync(path.join(ud, 'tendencias'));
  fs.writeFileSync(T.rutaVotos(ud), '{roto');
  assert.deepStrictEqual(T.leerVotos(ud), {});
});

test('solo se abre el explorador sobre imágenes de la salida de Noticias', () => {
  const raiz = 'C:/graphify/cipher-noticias';
  assert.strictEqual(T.dentroDeSalida(raiz, 'C:\\graphify\\cipher-noticias\\salida\\piezas\\a.jpg'), true);
  assert.strictEqual(T.dentroDeSalida(raiz, 'C:/Windows/System32/cmd.exe'), false);
  assert.strictEqual(T.dentroDeSalida(raiz, 'C:/graphify/cipher-noticias/salida/../datos/noticias.sqlite'), false);
});

test('la ruta de Noticias se puede cambiar sin tocar código', () => {
  const ud = tmp('ud-');
  const antes = process.env.CIPHER_NOTICIAS_DIR; delete process.env.CIPHER_NOTICIAS_DIR;
  assert.strictEqual(T.raizNoticias(ud), T.RAIZ_NOTICIAS_POR_DEFECTO);
  fs.mkdirSync(path.join(ud, 'tendencias'));
  fs.writeFileSync(path.join(ud, 'tendencias', 'ajustes.json'), JSON.stringify({ raizNoticias: 'D:/otra' }));
  assert.strictEqual(T.raizNoticias(ud), 'D:/otra');
  process.env.CIPHER_NOTICIAS_DIR = 'E:/env'; assert.strictEqual(T.raizNoticias(ud), 'E:/env');
  if (antes === undefined) delete process.env.CIPHER_NOTICIAS_DIR; else process.env.CIPHER_NOTICIAS_DIR = antes;
});

test('los handlers responden aunque falte la base', async () => {
  const ud = tmp('ud-');
  const h = {};
  const antes = process.env.CIPHER_NOTICIAS_DIR; process.env.CIPHER_NOTICIAS_DIR = tmp('sin-');
  T.registrar({ handle: (c, f) => { h[c] = f; } }, { userData: () => ud, mostrarEnCarpeta: () => {}, copiar: () => {} });
  const r = await h['tendencias-listar']({}, {});
  assert.strictEqual(r.success, false);
  assert.match(r.error, /No encuentro la base/);
  assert.deepStrictEqual(r.piezas, []);
  const m = await h['tendencias-mostrar']({}, { fichero: 'C:/Windows/notepad.exe' });
  assert.strictEqual(m.success, false);
  if (antes === undefined) delete process.env.CIPHER_NOTICIAS_DIR; else process.env.CIPHER_NOTICIAS_DIR = antes;
});

test('con la base REAL de Noticias, si está en este PC: lee sin errores', { skip: !fs.existsSync('C:/graphify/cipher-noticias/datos/noticias.sqlite') }, () => {
  const { piezas } = T.leerPiezas('C:/graphify/cipher-noticias');
  assert.ok(piezas.length > 0);
  assert.ok(piezas.every(p => p.clave && p.gancho !== undefined));
});
