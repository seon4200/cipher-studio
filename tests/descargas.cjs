/**
 * EL MOTOR DE DESCARGA · nombres, carpetas y la puerta de entrada.
 *
 *   node --test tests/descargas.cjs
 *   npm run test:descargas
 *
 * QUE CLAVA. Que cada video caiga en SU gaveta y en la subcarpeta del dia, que el nombre
 * diga cuando se bajo, y que dos descargas seguidas no se pisen. Y sobre todo: que un
 * enlace que no es un enlace se rechace ANTES de lanzar nada.
 *
 * NO TOCA LA RED NI DESCARGA NADA. Las funciones de nombre y carpeta son puras, y la
 * unica que llama a yt-dlp se prueba por sus rechazos, que ocurren antes de lanzarlo.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'desc-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '..', entrada)],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}
process.on('exit', () => {
  for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} }
});

const D = compila('src/main/descargas.ts');
const nuevoUserData = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ud-'));
  tmps.push(d);
  return d;
};

// ── DE QUE RED VIENE ─────────────────────────────────────────────────────────────────
test('redDe: reconoce las tres redes que pidio John, y YouTube', () => {
  assert.strictEqual(D.redDe('https://www.tiktok.com/@alguien/video/123'), 'tiktok');
  assert.strictEqual(D.redDe('https://www.instagram.com/reel/ABC/'), 'instagram');
  assert.strictEqual(D.redDe('https://www.facebook.com/watch?v=1'), 'facebook');
  assert.strictEqual(D.redDe('https://youtu.be/abc'), 'youtube');
});

test('redDe: los enlaces CORTOS son los que de verdad se comparten', () => {
  // Son los que salen del boton «compartir» de cada red, y ninguno lleva el nombre
  // entero dentro: sin esto, un enlace de `youtu.be` se guardaba como «youtu».
  assert.strictEqual(D.redDe('https://vm.tiktok.com/ZMabc/'), 'tiktok');
  assert.strictEqual(D.redDe('https://fb.watch/abc/'), 'facebook');
  assert.strictEqual(D.redDe('https://x.com/a/status/1'), 'twitter');
});

test('redDe: un sitio desconocido no inventa nombre, y una basura no revienta', () => {
  assert.strictEqual(D.redDe('https://ejemplo.org/video'), 'ejemplo');
  assert.strictEqual(D.redDe('no soy una direccion'), 'web');
});

// ── EL NOMBRE LLEVA LA FECHA ─────────────────────────────────────────────────────────
test('nombreDe: fecha, hora y red, que es lo que se pidio', () => {
  const d = new Date(2026, 10, 4, 15, 30, 7);   // 4 de noviembre de 2026, 15:30:07
  assert.strictEqual(D.nombreDe('https://www.tiktok.com/@a/video/1', d), '20261104-153007-tiktok');
});

test('nombreDe: dos descargas en el MISMO minuto no se pisan', () => {
  // Sin los segundos, la segunda machacaria a la primera o se quedaria sin bajar.
  const a = D.nombreDe('https://www.tiktok.com/x', new Date(2026, 10, 4, 15, 30, 7));
  const b = D.nombreDe('https://www.tiktok.com/x', new Date(2026, 10, 4, 15, 30, 8));
  assert.notStrictEqual(a, b);
});

// ── LA CARPETA DEL DIA, DENTRO DE SU GAVETA ──────────────────────────────────────────
test('carpetaDestino: cada gaveta tiene su subcarpeta por dia', () => {
  const ud = nuevoUserData();
  const d = new Date(2026, 10, 4, 9, 0, 0);
  const ideas = D.carpetaDestino(ud, 'ideas', d);
  const intros = D.carpetaDestino(ud, 'intros', d);
  assert.strictEqual(ideas, path.join(ud, 'descargas', 'ideas', '2026-11-04'));
  assert.strictEqual(intros, path.join(ud, 'descargas', 'intros', '2026-11-04'));
  assert.ok(fs.existsSync(ideas) && fs.existsSync(intros), 'las crea si no existen');
});

test('carpetaDestino: otro dia es otra carpeta, y la de ayer no se toca', () => {
  const ud = nuevoUserData();
  const ayer = D.carpetaDestino(ud, 'ideas', new Date(2026, 10, 3));
  fs.writeFileSync(path.join(ayer, 'lo-de-ayer.mp4'), 'x');
  const hoy = D.carpetaDestino(ud, 'ideas', new Date(2026, 10, 4));
  assert.notStrictEqual(ayer, hoy);
  assert.ok(fs.existsSync(path.join(ayer, 'lo-de-ayer.mp4')), 'lo de ayer sigue ahi');
});

// ── LA PUERTA DE ENTRADA ─────────────────────────────────────────────────────────────
test('enlaceValido: solo https, igual que el lanzador del laboratorio', () => {
  assert.ok(D.enlaceValido('https://www.tiktok.com/@a/video/1'));
  assert.ok(!D.enlaceValido('http://www.tiktok.com/@a/video/1'), 'http sin cifrar, no');
  assert.ok(!D.enlaceValido('file:///C:/algo.mp4'));
  assert.ok(!D.enlaceValido(''));
  assert.ok(!D.enlaceValido('   '));
  assert.ok(!D.enlaceValido(null));
});

test('descargar: un enlace invalido se rechaza SIN lanzar yt-dlp', async () => {
  const ud = nuevoUserData();
  const r = await D.descargar({ url: 'no es un enlace', carpeta: 'ideas', userData: ud });
  assert.strictEqual(r.success, false);
  assert.match(r.error, /https/);
  // y no deja carpetas a medio crear por el camino
  assert.ok(!fs.existsSync(path.join(ud, 'descargas')), 'no crea nada si el enlace no vale');
});

test('descargar: una gaveta que no existe se rechaza', async () => {
  const ud = nuevoUserData();
  const r = await D.descargar({ url: 'https://www.tiktok.com/x', carpeta: 'otra', userData: ud });
  assert.strictEqual(r.success, false);
  assert.match(r.error, /Carpeta desconocida/);
});

// ── LO QUE YA ESTA BAJADO ────────────────────────────────────────────────────────────
test('listar: lo mas nuevo primero, y sin los restos de yt-dlp', () => {
  const ud = nuevoUserData();
  const d3 = D.carpetaDestino(ud, 'ideas', new Date(2026, 10, 3));
  const d4 = D.carpetaDestino(ud, 'ideas', new Date(2026, 10, 4));
  fs.writeFileSync(path.join(d3, '20261103-100000-tiktok.mp4'), 'aa');
  fs.writeFileSync(path.join(d4, '20261104-153007-tiktok.mp4'), 'bbb');
  // estos dos NO son videos del usuario y no deben salir en la lista
  fs.writeFileSync(path.join(d4, '20261104-153007-tiktok.info.json'), '{}');
  fs.writeFileSync(path.join(d4, '20261104-160000-tiktok.mp4.part'), 'a medio bajar');

  const items = D.listar(ud, 'ideas');
  assert.strictEqual(items.length, 2, 'dos videos: ' + items.map(i => i.nombre).join(', '));
  assert.strictEqual(items[0].dia, '2026-11-04', 'lo mas nuevo, primero');
  assert.strictEqual(items[1].dia, '2026-11-03');
  assert.strictEqual(items[0].bytes, 3);
});

test('listar: una gaveta vacia devuelve una lista vacia, no un error', () => {
  assert.deepStrictEqual(D.listar(nuevoUserData(), 'intros'), []);
});

test('listar: las dos gavetas no se mezclan', () => {
  const ud = nuevoUserData();
  fs.writeFileSync(path.join(D.carpetaDestino(ud, 'ideas'), 'una-idea.mp4'), 'x');
  fs.writeFileSync(path.join(D.carpetaDestino(ud, 'intros'), 'una-intro.mp4'), 'x');
  assert.deepStrictEqual(D.listar(ud, 'ideas').map(i => i.nombre), ['una-idea.mp4']);
  assert.deepStrictEqual(D.listar(ud, 'intros').map(i => i.nombre), ['una-intro.mp4']);
});

// ── Lo que dice yt-dlp, dicho para quien descarga ───────────────────────────────────────
// El error real del 04-11-2026 llegaba en ingles a la caja roja de DESCARGAS. Solo se
// traducen los casos conocidos; uno desconocido se enseña tal cual, sin inventarle causa.
const E = (linea, red) => D.explicarErrorDescarga(linea, red);

test('error: el de John (Instagram restringido) se explica y conserva el original', () => {
  const r = E("ERROR: [Instagram] DeuAh7mgqCf: This content isn't available to everyone: It can't be seen by certain audiences.", 'instagram');
  assert.match(r, /^Esta publicación de Instagram está restringida/);
  assert.match(r, /detalle: \[Instagram\] DeuAh7mgqCf/);
});

test('error: YouTube con limite de edad', () => {
  assert.match(E('ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate for some users.', 'youtube'), /YouTube está restringida/);
});

test('error: Instagram ambiguo no afirma una sola causa', () => {
  assert.match(E('ERROR: [Instagram] x: Requested content is not available, rate-limit reached or login required.', 'instagram'),
    /o la publicación está restringida.*o está frenando/);
});

test('error: privado, borrado, frenado y enlace que no es de video', () => {
  assert.match(E('ERROR: [TikTok] 123: This account is private', 'tiktok'), /TikTok es privada/);
  assert.match(E('ERROR: [youtube] abc: Video unavailable. This video has been removed by the uploader', 'youtube'), /ya no existe/);
  assert.match(E('ERROR: [facebook] HTTP Error 429: Too Many Requests', 'facebook'), /Facebook está frenando/);
  assert.match(E('ERROR: Unsupported URL: https://example.com/foto', 'otra'), /la red no lleva a un vídeo/);
});

test('error: uno desconocido se enseña tal cual, y sin mensaje no queda vacio', () => {
  assert.strictEqual(E('ERROR: algo rarísimo que nadie conoce', 'instagram'), 'algo rarísimo que nadie conoce');
  assert.match(E('', 'instagram'), /falló sin decir por qué/);
});

test('error: el cierre de yt-dlp pasa por el traductor', () => {
  const fuente = fs.readFileSync(path.resolve(__dirname, '..', 'src/main/descargas.ts'), 'utf8');
  assert.match(fuente, /explicarErrorDescarga\(ultimoError, redDe\(limpio\)\)/,
    'si el cierre vuelve a mandar ultimoError a pelo, el usuario lo vuelve a ver en ingles');
});
