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
    CREATE TABLE articulo (id INTEGER PRIMARY KEY, evento_id INT, fuente_id INT, nivel INT, url_canonica TEXT, titulo TEXT, texto TEXT, primera_vista TEXT);`);
  db.prepare('INSERT INTO evento VALUES (1, ?, 3)').run('Láser desde el espacio');
  db.prepare('INSERT INTO fuente VALUES (1, ?)').run('ESA');
  db.prepare('INSERT INTO articulo VALUES (1, 1, 1, 1, ?, ?, ?, ?)').run('https://esa.int/x', 'CubeSat laser', 'Texto del artículo.', new Date().toISOString());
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

test('la misma imagen guardada dos veces por el motor sale una sola vez, la más reciente', () => {
  const { raiz, img } = baseDeJuguete();
  const db = new DatabaseSync(T.rutaBase(raiz));
  db.prepare('INSERT INTO pieza VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(3, 1, 'Hito espacial.', 'Reintento.', 'amarillo', img, '', '{}', 'abc', 'lista', null, '2026-11-04T19:00:00.000Z');
  db.close();
  const ps = T.leerPiezas(raiz).piezas.filter(p => p.clave === 'h:abc');
  assert.strictEqual(ps.length, 1);
  assert.strictEqual(ps[0].id, 3);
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

// ══ LO NUEVO DEL 5-11: ideas, hacer imagen, IA, réplica y YouTube (sin red) ═══════════════
const comp = (rel) => { const o = path.join(dir, path.basename(rel) + '.cjs');
  require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '..', rel)], bundle: true, platform: 'node', format: 'cjs', outfile: o, external: ['electron'] });
  return require(o); };
const IA = comp('src/main/tendencias-ia.ts');
const R = comp('src/main/replica.ts');
const Y = comp('src/main/youtube.ts');
const respuesta = (obj, usage = { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }) =>
  async () => ({ status: 200, json: { choices: [{ message: { content: JSON.stringify(obj) } }], usage } });

test('el diamante: 3+ medios, 2+ en 6 h y 24 h o menos; si no, dice por qué', () => {
  assert.deepStrictEqual(T.esDiamante(1, 1, 2), { diamante: false, motivo: 'solo lo cuenta 1 medio' });
  assert.strictEqual(T.esDiamante(5, 1, 3).diamante, false);
  assert.strictEqual(T.esDiamante(5, 3, 30).diamante, false);
  assert.strictEqual(T.esDiamante(4, 2, 5).diamante, true);
});

test('las ideas salen de la base, con medios, horas y su pieza si existe', () => {
  const { raiz } = baseDeJuguete();
  const db = new DatabaseSync(T.rutaBase(raiz));
  const ahora = Date.now();
  db.prepare('INSERT INTO evento VALUES (2, ?, 4)').run('Evento con muchos medios');
  db.prepare('INSERT INTO fuente VALUES (2, ?), (3, ?), (4, ?)').run('A', 'B', 'C');
  const ia = db.prepare('INSERT INTO articulo (evento_id, fuente_id, nivel, url_canonica, titulo, texto, primera_vista) VALUES (2, ?, 1, ?, ?, ?, ?)');
  ia.run(1, 'https://a/1', 't', 'texto largo', new Date(ahora - 5 * 3600e3).toISOString());
  ia.run(2, 'https://a/2', 't', 'x', new Date(ahora - 2 * 3600e3).toISOString());
  ia.run(3, 'https://a/3', 't', 'x', new Date(ahora - 1 * 3600e3).toISOString());
  ia.run(4, 'https://a/4', 't', 'x', new Date(ahora - 8 * 3600e3).toISOString());
  db.close();
  const ideas = T.leerIdeas(raiz, ahora);
  assert.strictEqual(ideas[0].eventoId, 2, 'el diamante va primero');
  assert.strictEqual(ideas[0].diamante, true);
  assert.strictEqual(ideas[0].medios, 4);
  assert.strictEqual(ideas[0].sumados6h, 3);
  const e1 = ideas.find(i => i.eventoId === 1);
  assert.strictEqual(e1.diamante, false);
  assert.ok(e1.pieza && e1.pieza.url, 'el evento 1 ya tiene imagen');
});

test('hacer imagen: se lo pide al motor de Noticias y lee su respuesta', async () => {
  const { raiz } = baseDeJuguete();
  fs.mkdirSync(path.join(raiz, 'bin')); fs.writeFileSync(path.join(raiz, 'bin', 'pieza.mjs'), '');
  let pedido = null;
  const bien = async (orden, args, cwd) => { pedido = { orden, args, cwd }; return { codigo: 0, salida: 'Candidatas...\nPieza 73: C:/x.jpg\n' }; };
  const r = await T.hacerImagen(raiz, { eventoId: 2, gancho: 'Hola.', resto: 'Mundo' }, bien);
  assert.deepStrictEqual([r.success, r.piezaId], [true, 73]);
  assert.strictEqual(pedido.cwd, raiz);
  assert.deepStrictEqual(pedido.args.slice(1), ['--evento', '2', '--gancho', 'Hola.', '--resto', 'Mundo']);
  const mal = async () => ({ codigo: 1, salida: '\nNo hay pieza: ninguna foto pasó las puertas\n' });
  assert.deepStrictEqual(await T.hacerImagen(raiz, { eventoId: 2, gancho: 'a.', resto: 'b' }, mal), { success: false, error: 'ninguna foto pasó las puertas', salida: '\nNo hay pieza: ninguna foto pasó las puertas\n' });
  assert.strictEqual((await T.hacerImagen(raiz, { eventoId: 2, gancho: '', resto: 'b' }, bien)).success, false);
});

test('hacer imagen: una a la vez', async () => {
  const { raiz } = baseDeJuguete();
  fs.mkdirSync(path.join(raiz, 'bin')); fs.writeFileSync(path.join(raiz, 'bin', 'pieza.mjs'), '');
  let suelta; const lenta = () => new Promise(r => { suelta = () => r({ codigo: 0, salida: 'Pieza 1: x' }); });
  const primera = T.hacerImagen(raiz, { eventoId: 1, gancho: 'a.', resto: 'b' }, lenta);
  const segunda = await T.hacerImagen(raiz, { eventoId: 1, gancho: 'a.', resto: 'b' }, lenta);
  assert.match(segunda.error, /Ya se está haciendo otra/);
  suelta(); assert.strictEqual((await primera).success, true);
});

test('jsonDe saca el JSON aunque venga con ```json o texto alrededor', () => {
  assert.deepStrictEqual(IA.jsonDe('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepStrictEqual(IA.jsonDe('Aquí tienes: {"a":2} ¡listo!'), { a: 2 });
  assert.strictEqual(IA.jsonDe('nada'), null);
});

test('clasificar: solo categorías válidas, se guarda y no se vuelve a pagar', async () => {
  const ud = tmp('ud-'); let llamadas = 0;
  const pedir = async (c) => { llamadas++; return respuesta({ c: { '0': 'Ciencia', '1': 'inventada' } })(c); };
  const piezas = [{ clave: 'h:1', gancho: 'NASA', resto: 'lanza' }, { clave: 'h:2', gancho: 'X', resto: 'Y' }];
  const c1 = await IA.clasificar(pedir, ud, piezas);
  assert.deepStrictEqual(c1, { 'h:1': 'ciencia' });
  await IA.clasificar(pedir, ud, [piezas[0]]);
  assert.strictEqual(llamadas, 1, 'la ya clasificada no se vuelve a pedir');
  assert.ok(fs.readFileSync(path.join(ud, 'tendencias', 'gasto.jsonl'), 'utf8').includes('"para":"clasificar"'));
  assert.strictEqual(IA.PAGINA_DE['psicología'], 'Mente y espíritu');
});

test('el ángulo: gancho con su signo, resto en mayúscula, y se guarda', async () => {
  const ud = tmp('ud-'); let n = 0;
  const pedir = async (c) => { n++; return respuesta({ angulo: 'De qué va', gancho: 'Sangre de dinosaurio', resto: 'encontraron glóbulos rojos', porque: 'curioso' })(c); };
  const a = await IA.escribirAngulo(pedir, ud, 'e:1', { titulo: 't', texto: 'x', medios: 1 });
  assert.strictEqual(a.gancho, 'Sangre de dinosaurio.');
  assert.strictEqual(a.resto, 'Encontraron glóbulos rojos');
  await IA.escribirAngulo(pedir, ud, 'e:1', { titulo: 't', texto: 'x', medios: 1 });
  assert.strictEqual(n, 1);
});


test('sin saldo en DeepSeek lo dice claro', async () => {
  const ud = tmp('ud-');
  await assert.rejects(IA.escribirAngulo(async () => ({ status: 402, json: {} }), ud, 'e:9', { titulo: 't', texto: 'x', medios: 1 }), /sin saldo \(402\)/);
});

test('réplica: el análisis exige una casilla por viñeta del formato', () => {
  const casillas = ['arriba-izquierda', 'arriba-derecha', 'abajo-izquierda', 'abajo-derecha'].map(l => ({ lugar: l, muestra: 'm', consulta: 'q', rotulo: null }));
  const a = R.analisisValido({ formato: 'meme-2x2', titulo: 'Algunos…', casillas, riesgo: ['religión'] });
  assert.strictEqual(a.casillas.length, 4);
  assert.throws(() => R.analisisValido({ formato: 'meme-2x2', casillas: casillas.slice(0, 2) }), /esperaba 4 casilla/);
  assert.strictEqual(R.analisisValido({ formato: 'raro', casillas: [{ muestra: 'm', consulta: 'q' }] }).formato, 'foto-texto');
});

test('réplica: la referencia tiene que ser una imagen', async () => {
  await assert.rejects(R.analizar(respuesta({}), tmp('ud-'), 'hola'), /JPG, PNG o WEBP/);
});

test('réplica: elige fotos mirando la referencia, y descarta si ninguna sirve', async () => {
  const ud = tmp('ud-');
  const jpg = Buffer.alloc(9000, 1);
  const fetcher = async () => ({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => jpg });
  const buscar = async () => [0, 1, 2].map(i => ({ fuente: 'pexels', id: 'i' + i, titulo: '', descripcion: '', etiquetas: '', miniatura: 'https://m/' + i, url: 'https://g/' + i, width: 1000, height: 800, licenciaConocida: true, posicion: i, autor: 'Ana', pagina: 'https://p/' + i }));
  let visto = null;
  const pedir = async (c) => { visto = c; return respuesta({ orden: [2, 0], motivos: { '2': 'la mejor' } })(c); };
  const casilla = { lugar: 'principal', muestra: 'un perro feliz', consulta: 'happy dog', rotulo: null, personas: false };
  const fotos = await R.fotosPara(pedir, ud, casilla, 'data:image/jpeg;base64,AAAA', { fetcher, buscar });
  assert.strictEqual(fotos.length, 2);
  assert.strictEqual(fotos[0].motivo, 'la mejor');
  assert.strictEqual(fotos[0].autor, 'Ana');
  assert.strictEqual(visto.messages[0].content[1].image_url.url, 'data:image/jpeg;base64,AAAA', 'la referencia va primero');
  await assert.rejects(R.fotosPara(respuesta({ orden: [] }), ud, casilla, 'data:image/jpeg;base64,AAAA', { fetcher, buscar }), /Ninguna foto sirvió/);
});

test('réplica: se guarda por variantes y se lista', () => {
  const ud = tmp('ud-');
  const jpg = 'data:image/jpeg;base64,' + Buffer.from('jpg').toString('base64');
  const a = R.guardar(ud, { variante: 'A', jpgDataUrl: jpg, meta: { idea: 'doble vara' } });
  R.guardar(ud, { id: a.id, variante: 'B', jpgDataUrl: jpg, meta: {} });
  const l = R.listar(ud);
  assert.strictEqual(l.length, 1);
  assert.deepStrictEqual(l[0].variantes.map(v => v.variante).sort(), ['A', 'B']);
  assert.strictEqual(l[0].idea, 'doble vara');
  assert.throws(() => R.guardar(ud, { variante: 'A', jpgDataUrl: 'data:image/png;base64,xx', meta: {} }), /JPG/);
  assert.throws(() => R.guardar(ud, { variante: '../x', jpgDataUrl: jpg, meta: {} }), /Variante/);
});

test('YouTube: la vara del diamante, y sin clave no llama a nada', async () => {
  assert.strictEqual(Y.selloDe(6, 9), 'diamante');
  assert.strictEqual(Y.selloDe(20, 9), 'viral');
  assert.strictEqual(Y.selloDe(20, 3), 'creciendo');
  assert.strictEqual(Y.selloDe(20, 1), null);
  let llamado = false;
  await assert.rejects(Y.videosEnTendencia({ apiKey: '', fetcher: async () => { llamado = true; } }), /Falta YOUTUBE_API_KEY/);
  assert.strictEqual(llamado, false);
});

test('YouTube: calcula cuántas veces supera a su canal', async () => {
  const ahora = Date.parse('2026-11-05T12:00:00Z');
  const fetcher = async (url) => ({ ok: true, json: async () => url.includes('/videos?')
    ? { items: [{ id: 'v1', snippet: { title: 'T', channelTitle: 'C', channelId: 'c1', publishedAt: '2026-11-05T06:00:00Z', thumbnails: {} }, statistics: { viewCount: '90000' } }] }
    : { items: [{ id: 'c1', statistics: { viewCount: '100000', videoCount: '10' } }] } });
  const [v] = await Y.videosEnTendencia({ apiKey: 'k', fetcher, ahora });
  assert.strictEqual(v.veces, 9);
  assert.strictEqual(v.horas, 6);
  assert.strictEqual(v.sello, 'diamante');
  assert.strictEqual(v.url, 'https://www.youtube.com/watch?v=v1');
});

test('respaldo: si DeepSeek da 401/402/429/5xx se le pide a Gemini, con las imágenes traducidas', async () => {
  const pedidos = [];
  const fetcher = async (url, o) => { pedidos.push({ url, cuerpo: JSON.parse(o.body) });
    if (url.includes('deepseek')) return { status: 401, json: async () => ({ error: { message: 'invalid' } }) };
    return { status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"ok":1}' }] } }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 3 } }) }; };
  const pedir = IA.pedirConRespaldo('ds', 'gm', fetcher);
  const ud = tmp('ud-');
  const v = await IA.pedirJson(pedir, ud, 'prueba', IA.MODELO_VISION, [{ role: 'system', content: 'sis' }, { role: 'user', content: [{ type: 'text', text: 'mira' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,QUJD' } }] }]);
  assert.deepStrictEqual(v, { ok: 1 });
  const g = pedidos.find(p => p.url.includes('generativelanguage')).cuerpo;
  assert.strictEqual(g.systemInstruction.parts[0].text, 'sis');
  assert.deepStrictEqual(g.contents[0].parts[1], { inline_data: { mime_type: 'image/jpeg', data: 'QUJD' } });
  assert.match(fs.readFileSync(path.join(ud, 'tendencias', 'gasto.jsonl'), 'utf8'), /"proveedor":"gemini","respaldoDe":401/);
});

test('respaldo: un 400 de DeepSeek NO se tapa con Gemini', async () => {
  let gemini = false;
  const fetcher = async (url) => { if (url.includes('generativelanguage')) gemini = true; return { status: 400, json: async () => ({ error: 'mal' }) }; };
  await assert.rejects(IA.pedirJson(IA.pedirConRespaldo('ds', 'gm', fetcher), tmp('ud-'), 'p', IA.MODELO_TEXTO, [{ role: 'user', content: 'x' }]), /DeepSeek respondió 400/);
  assert.strictEqual(gemini, false);
});

test('respaldo: Gemini saturado (503) se reintenta, y una clave sin cuota (429) pasa a la siguiente', async () => {
  const usadas = []; let n = 0;
  const fetcher = async (url) => {
    if (url.includes('deepseek')) return { status: 401, json: async () => ({}) };
    usadas.push(new URL(url).searchParams.get('key')); n++;
    if (n === 1) return { status: 503, json: async () => ({ error: { code: 503 } }) };
    if (n === 2) return { status: 429, json: async () => ({ error: { code: 429 } }) };
    return { status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"ok":2}' }] } }] }) };
  };
  const pedir = IA.pedirConRespaldo('ds', ['g1', 'g2'], fetcher, async () => {});
  assert.deepStrictEqual(await IA.pedirJson(pedir, tmp('ud-'), 'p', IA.MODELO_TEXTO, [{ role: 'user', content: 'x' }]), { ok: 2 });
  assert.deepStrictEqual(usadas, ['g1', 'g1', 'g2']);
  assert.deepStrictEqual(IA.clavesGemini({ GEMINI_API_KEY: 'a', GEMINI_API_KEY_3: 'c', GEMINI_API_KEY_2: 'b' }), ['a', 'b', 'c']);
});

test('las versiones de un mismo evento salen numeradas', () => {
  const { raiz, img } = baseDeJuguete();
  const db = new DatabaseSync(T.rutaBase(raiz));
  db.prepare('INSERT INTO pieza VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(4, 1, 'Otra versión.', 'Verde.', 'verde', img, '', '{}', 'xyz', 'lista', null, '2026-11-04T20:00:00.000Z');
  db.close();
  const ps = T.leerPiezas(raiz).piezas.filter(p => p.eventoId === 1).sort((a, b) => a.version - b.version);
  assert.deepStrictEqual(ps.map(p => [p.id, p.version, p.versiones]), [[1, 1, 2], [4, 2, 2]]);
});

test('réplica: si con la búsqueda exacta no sirve ninguna, prueba una más corta y con Openverse', async () => {
  const jpg = Buffer.alloc(9000, 1);
  const fetcher = async () => ({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => jpg });
  const busquedas = [];
  const buscar = async (q, fs) => { busquedas.push([q, fs.includes('openverse')]); return [{ fuente: 'pexels', id: q, titulo: '', descripcion: '', etiquetas: '', miniatura: 'https://m/' + q, url: 'https://m/' + q, width: 900, height: 700, licenciaConocida: true, posicion: 0 }]; };
  let n = 0; const pedir = async (c) => respuesta({ orden: n++ === 0 ? [] : [0] })(c);
  const casilla = { lugar: 'principal', muestra: 'perro enojado', consulta: 'angry small chihuahua dog showing teeth', rotulo: null, personas: false };
  const fotos = await R.fotosPara(pedir, tmp('ud-'), casilla, 'data:image/jpeg;base64,AAAA', { fetcher, buscar });
  assert.strictEqual(fotos.length, 1);
  assert.deepStrictEqual(busquedas, [['angry small chihuahua dog showing teeth', false], ['angry small chihuahua', true]]);
});

test('una respuesta que no es JSON se pide otra vez, una sola', async () => {
  let n = 0;
  const pedir = async () => ({ status: 200, json: { choices: [{ message: { content: n++ === 0 ? '{"a": cortado' : '{"a":1}' } }] } });
  assert.deepStrictEqual(await IA.pedirJson(pedir, tmp('ud-'), 'p', IA.MODELO_TEXTO, [{ role: 'user', content: 'x' }]), { a: 1 });
  const nunca = async () => ({ status: 200, json: { choices: [{ message: { content: 'nada' } }] } });
  await assert.rejects(IA.pedirJson(nunca, tmp('ud-'), 'p', IA.MODELO_TEXTO, [{ role: 'user', content: 'x' }]), /dos veces/);
});
