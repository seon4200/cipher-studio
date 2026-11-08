'use strict';
// EL ENCUADRE LLEGA AL CORTE (fase 3 del recorte y el encuadre).
//
// Se fija:
//   · que `cutMedia` SIN encuadre saca el mismo fichero, byte a byte, que la versión de antes
//     (la de df04dc0c, sacada de git): el stock y todo lo demás cortan exactamente igual;
//   · que la ventana salta justo en el fotograma del cambio de plano, ni uno antes ni uno después,
//     también con un original de 25 fps;
//   · que con franjas el clip sale sin franjas aunque ninguna IA conteste;
//   · que sin franjas y sin respuesta, el clip se corta como hoy (no se le pasa encuadre);
//   · que un encuadre mal hecho se rechaza (`CROP_INVALID`) y que un fallo nunca tumba el montaje.
//
// Ninguna prueba llama a una IA de verdad.
//
//   node --test tests/encuadre-corte.cjs

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');

/** La versión de `media.ts` de antes del encuadre. Contra ella se compara "igual que hoy". */
const ANTES = 'df04dc0c';
let temp, M, C, ANTIGUO;

function fabricar(nombre, args) {
  const salida = path.join(temp, nombre);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', salida]);
  if (r.status !== 0) throw new Error('ffmpeg no fabricó ' + nombre + ': ' + r.stderr.toString().slice(-400));
  return salida;
}
const moviendose = (w, h, d, r = 10) => `gradients=s=${w}x${h}:c0=0x3060c0:c1=0xe0a040:speed=0.2:d=${d}:r=${r},noise=alls=24:allf=t`;

/** Dos planos a 25 fps: 1 s con un tercio ROJO a la izquierda y 1 s con un tercio AZUL a la derecha. */
function dosZonas(nombre) {
  const fondo = d => moviendose(1920, 1080, d, 25);
  return fabricar(nombre, ['-f', 'lavfi', '-i', fondo(1), '-f', 'lavfi', '-i', fondo(1),
    '-filter_complex', '[0:v]drawbox=x=0:y=0:w=640:h=1080:color=red:t=fill[a];' +
      '[1:v]drawbox=x=1280:y=0:w=640:h=1080:color=blue:t=fill[b];[a][b]concat=n=2:v=1:a=0[v]', '-map', '[v]']);
}
/** El color medio de un fotograma (o de una franja de él), en RGB. */
function color(video, n, recorte = null) {
  const vf = `select=eq(n\\,${n})` + (recorte ? ',crop=' + recorte : '') + ',scale=4:4';
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', video, '-vf', vf, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  const b = r.stdout;
  if (!b || b.length < 3) throw new Error('no salió el fotograma ' + n + ': ' + r.stderr.toString().slice(-300));
  const m = [0, 0, 0];
  for (let i = 0; i < b.length; i++) m[i % 3] += b[i];
  return m.map(v => Math.round(v / (b.length / 3)));
}
const esRojo = ([r, g, b]) => r > 150 && g < 90 && b < 90;
const esAzul = ([r, g, b]) => b > 150 && r < 90 && g < 90;
const medidas = f => spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames',
  '-of', 'csv=p=0', f]).stdout.toString().trim().split(',').map(Number);

// ── Gemini de mentira ────────────────────────────────────────────────────────────────────────
const idsDe = cuerpo => [...JSON.stringify(cuerpo).matchAll(/La siguiente imagen es la (p\d+)\./g)].map(m => m[1]);
function geminiFalso(punto) {
  const llamadas = [];
  const f = async (url, init) => {
    const ids = idsDe(JSON.parse(init.body));
    llamadas.push({ url, ids });
    if (!url.includes('generativelanguage')) return new Response('{}', { status: 402 });
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ escenas: ids.map(id => ({ id, x: punto(id), ve: 'algo' })) }) }] } }],
      usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 20 },
    }), { status: 200 });
  };
  f.llamadas = llamadas;
  return f;
}
const sinRed = async () => { throw new Error('esta prueba no debe llamar a nadie'); };

before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-corte-'));
  const esbuild = require('esbuild');
  const opciones = { bundle: true, platform: 'node', format: 'cjs', external: ['electron'] };
  esbuild.buildSync({ ...opciones, entryPoints: [path.join(__dirname, '../src/main/build/media.ts')], outfile: path.join(temp, 'm.cjs') });
  esbuild.buildSync({ ...opciones, entryPoints: [path.join(__dirname, '../src/main/visuals/encuadre-corte.ts')], outfile: path.join(temp, 'c.cjs') });
  M = require(path.join(temp, 'm.cjs'));
  C = require(path.join(temp, 'c.cjs'));
  try {
    const fuente = execFileSync('git', ['show', ANTES + ':src/main/build/media.ts'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
    esbuild.buildSync({ ...opciones, stdin: { contents: fuente, resolveDir: path.join(__dirname, '../src/main/build'), loader: 'ts', sourcefile: 'media-antes.ts' },
      outfile: path.join(temp, 'antes.cjs') });
    ANTIGUO = require(path.join(temp, 'antes.cjs'));
  } catch (e) { ANTIGUO = null; }
});
after(() => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch (e) {} });

// ── SIN ENCUADRE, IGUAL QUE ANTES ────────────────────────────────────────────────────────────

test('sin encuadre, cutMedia saca el mismo fichero byte a byte que la versión de antes', async t => {
  if (!ANTIGUO) return t.skip('no se pudo leer ' + ANTES + ' de git');
  const horizontal = fabricar('h.mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:d=3:r=30']);
  const vertical = fabricar('v.mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:d=2:r=25']);
  const corto = fabricar('corto.mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=1280x720:d=1:r=30']);
  // Las mismas llamadas que hacen hoy el montaje, el stock, las vistas previas y la construcción vieja.
  const casos = [
    ['centro a vertical', horizontal, 0.5, 45, '9:16', undefined, 360, 1, 'center', 90],
    ['al final (se adelanta)', horizontal, 2.9, 30, '9:16', undefined, 360, 1, 'center'],
    ['fit', horizontal, 0, 30, '16:9', undefined, 320, 1, 'fit'],
    ['izquierda', horizontal, 1, 30, 'vertical', undefined, 270, 1, 'left'],
    ['vertical a horizontal, arriba', vertical, 0.2, 30, '16:9', undefined, 320, 1, 'top'],
    ['stock en bucle', corto, 0, 50, '9:16', undefined, 270, 1, 'center', 120, true],
  ];
  for (const [nombre, fuente, ...args] of casos) {
    const a = await ANTIGUO.cutMedia(fuente, path.join(temp, 'antes-' + nombre + '.mp4'), ...args);
    const b = await M.cutMedia(fuente, path.join(temp, 'ahora-' + nombre + '.mp4'), ...args);
    assert.equal(b.sha256, a.sha256, nombre);
    assert.equal(b.sourceStart, a.sourceStart, nombre);
    assert.equal(b.cropId, a.cropId, nombre);
  }
});

// ── EL FILTRO ────────────────────────────────────────────────────────────────────────────────

test('el filtro: la x cambia en cada plano, la y que no se mueve va fija, y detrás el escalado de siempre', () => {
  const tres = { desde: 0, ventanas: [
    { desdeFotograma: 0, x: 706, y: 90, w: 508, h: 906 },
    { desdeFotograma: 32, x: 1100, y: 90, w: 508, h: 906 },
    { desdeFotograma: 65, x: 0, y: 90, w: 508, h: 906 }] };
  assert.equal(M.filtroConEncuadre(1080, 1920, tres),
    "crop=508:906:'if(lt(n,32),706,if(lt(n,65),1100,0))':90," + M.cropFrameFilter(1080, 1920, 'center'));
  // Una sola ventana: sin `if`, sin comillas.
  assert.equal(M.filtroConEncuadre(1080, 1920, { desde: 0, ventanas: [tres.ventanas[0]] }),
    'crop=508:906:706:90,' + M.cropFrameFilter(1080, 1920, 'center'));
  // Dos planos con la misma x (otra y): la x no lleva `if`.
  assert.equal(M.filtroConEncuadre(1920, 1080, { desde: 0, ventanas: [
    { desdeFotograma: 0, x: 0, y: 100, w: 1080, h: 606 }, { desdeFotograma: 20, x: 0, y: 700, w: 1080, h: 606 }] }),
    "crop=1080:606:0:'if(lt(n,20),100,700)'," + M.cropFrameFilter(1920, 1080, 'center'));
});

test('un encuadre mal hecho se rechaza con CROP_INVALID', async () => {
  const v = fabricar('malo.mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:d=2:r=30']);
  const bien = { desdeFotograma: 0, x: 0, y: 0, w: 606, h: 1080 };
  const malos = {
    'sin ventanas': { desde: 0, ventanas: [] },
    'la primera no empieza en 0': { desde: 0, ventanas: [{ ...bien, desdeFotograma: 3 }] },
    'fuera de orden': { desde: 0, ventanas: [bien, { ...bien, desdeFotograma: 20 }, { ...bien, desdeFotograma: 10 }] },
    'después del final': { desde: 0, ventanas: [bien, { ...bien, desdeFotograma: 30 }] },
    'distinto tamaño': { desde: 0, ventanas: [bien, { ...bien, desdeFotograma: 10, w: 608 }] },
    'impar': { desde: 0, ventanas: [{ ...bien, w: 607 }] },
    'fuera del vídeo': { desde: 0, ventanas: [{ ...bien, x: 1400 }] },
    'no entero': { desde: 0, ventanas: [{ ...bien, x: 10.5 }] },
    // Los planos se midieron desde el segundo 0 y el corte empieza en el 1.
    'otro tramo': { desde: 0, ventanas: [bien] },
  };
  for (const [nombre, e] of Object.entries(malos))
    await assert.rejects(M.cutMedia(v, path.join(temp, 'malo.mp4'), nombre === 'otro tramo' ? 1 : 0, 30, '9:16', undefined, 270, 1,
      'center', 90, false, e), err => err.code === 'CROP_INVALID', nombre);
  // Un corte en bucle no admite encuadre: los planos no se repiten como el vídeo.
  const corto = fabricar('corto-bucle.mp4', ['-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:d=1:r=30']);
  await assert.rejects(M.cutMedia(corto, path.join(temp, 'bucle.mp4'), 0, 50, '9:16', undefined, 270, 1, 'center', 120, true,
    { desde: 0, ventanas: [bien] }), err => err.code === 'CROP_INVALID');
});

test('la ventana no se mueve por el ruido de la IA: 63 y 65 son la misma ventana; 20 y 80, dos', () => {
  // El caso medido en el montaje del enlace: una toma continua partida en dos por un destello.
  const analisis = { ancho: 1920, alto: 1080, franjas: { recorte: { x: 0, y: 90, w: 1920, h: 906 } },
    marca: { caja: { x: 1640, y: 98, w: 276, h: 176 } } };
  const clip = (...puntos) => ({ id: 'c', eje: 'x', fraccion: 0.27,
    planos: puntos.map((punto, i) => ({ desde: i, hasta: i + 1, punto, fuente: 'gemini' })) });
  const casi = C.ventanasDelClip(clip(63, 65), analisis, '9:16', 60);
  assert.equal(casi.ventanas.length, 1, JSON.stringify(casi.ventanas));
  const lejos = C.ventanasDelClip(clip(20, 80), analisis, '9:16', 60);
  assert.deepEqual(lejos.ventanas.map(v => v.desdeFotograma), [0, 30]);
  // Lo que se mueve poco a poco no se acumula: 50, 54, 58, 62 (19,2 px por punto). El 54 se queda
  // con la ventana del 50 (77 px); el 58 ya se ha ido 154 px, más del 20 % de 508, y se mueve; el 62
  // está a 77 px del 58 y se queda.
  const deriva = C.ventanasDelClip(clip(50, 54, 58, 62), analisis, '9:16', 120);
  assert.deepEqual(deriva.ventanas.map(v => v.desdeFotograma), [0, 60], JSON.stringify(deriva.ventanas));
  // Plano fuera del clip: no tiene ventana propia.
  assert.equal(C.ventanasDelClip(clip(20, 80), analisis, '9:16', 25).ventanas.length, 1);
});

// ── LA MARCA NO SE VE NUNCA (regla de John, 8-11) ────────────────────────────────────────────

const MARCA = { x: 1640, y: 98, w: 276, h: 176 }; // «AHORA VEREMOS», medida en el vídeo del enlace
const conFranjas = { ancho: 1920, alto: 1080, franjas: { recorte: { x: 0, y: 90, w: 1920, h: 906 } }, marca: { caja: MARCA } };
const plano = (punto, i = 0, fuente = 'gemini') => ({ desde: i, hasta: i + 1, punto, fuente });
const solapa = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('el plano 22a: lo importante debajo de la marca -> se amplía un 20 % y la ventana baja por debajo de ella', () => {
  const r = C.ventanasDelClip({ id: 'c', eje: 'x', fraccion: 0.27, planos: [plano(87)] }, conFranjas, '9:16', 60);
  assert.deepEqual(r.ventanas, [{ desdeFotograma: 0, x: 1467, y: 274, w: 406, h: 722 }]);
  assert.ok(Math.abs(r.ampliado - 0.2) < 0.01, String(r.ampliado));
  assert.match(r.motivo, /ampliado un 20 % para que no se vea la marca/);
});

test('si se puede apartar sin ampliar, se aparta (punto 75); y con dos planos, el tamaño es el mismo en los dos', () => {
  const aparta = C.ventanasDelClip({ id: 'c', eje: 'x', fraccion: 0.27, planos: [plano(75)] }, conFranjas, '9:16', 60);
  assert.equal(aparta.ampliado, 0);
  assert.equal(aparta.ventanas[0].w, 508);
  assert.ok(!solapa(aparta.ventanas[0], MARCA));
  // El plano 1 (30) no tocaba la marca, pero el crop mide lo mismo en todo el clip: se amplía también,
  // y como no la toca, se queda centrado en alto.
  const dos = C.ventanasDelClip({ id: 'c', eje: 'x', fraccion: 0.27, planos: [plano(30, 0), plano(87, 1)] }, conFranjas, '9:16', 60);
  assert.deepEqual(dos.ventanas, [{ desdeFotograma: 0, x: 373, y: 182, w: 406, h: 722 }, { desdeFotograma: 30, x: 1467, y: 274, w: 406, h: 722 }]);
  assert.ok(dos.ventanas.every(v => !solapa(v, MARCA)));
});

test('mismo formato (horizontal a horizontal) con marca: ya no "como hoy"; se amplía lo mínimo (15 %) y la marca queda fuera', () => {
  const sinFranjas = { ancho: 1920, alto: 1080, franjas: { recorte: null }, marca: { caja: MARCA } };
  const r = C.ventanasDelClip({ id: 'c', eje: null, fraccion: 1, planos: [plano(50, 0, 'centro')] }, sinFranjas, '16:9', 60);
  // Al lado de la marca (entero de alto) cabe más que debajo: 1640 de ancho contra 1432.
  assert.deepEqual(r.ventanas, [{ desdeFotograma: 0, x: 0, y: 79, w: 1640, h: 922 }]);
  assert.ok(Math.abs(r.ampliado - 0.146) < 0.01, String(r.ampliado));
  // Sin marca, el mismo clip sigue cortándose como hoy.
  const limpio = C.ventanasDelClip({ id: 'c', eje: null, fraccion: 1, planos: [plano(50, 0, 'centro')] },
    { ...sinFranjas, marca: { caja: null } }, '16:9', 60);
  assert.equal(limpio.ventanas, null);
});

test('un vertical a horizontal con la marca abajo: se amplía a su lado y lo importante sigue dentro', () => {
  const vertical = { ancho: 1080, alto: 1920, franjas: { recorte: null }, marca: { caja: { x: 40, y: 1700, w: 300, h: 160 } } };
  const r = C.ventanasDelClip({ id: 'c', eje: 'y', fraccion: 0.32, planos: [plano(92)] }, vertical, '16:9', 60);
  const v = r.ventanas[0];
  assert.ok(!solapa(v, vertical.marca.caja), JSON.stringify(v));
  const sujeto = 0.92 * 1920;
  assert.ok(sujeto > v.y && sujeto < v.y + v.h, 'lo importante dentro: ' + JSON.stringify(v));
  assert.ok(r.ampliado > 0 && r.ampliado < 0.35, String(r.ampliado));
});

test('con un vídeo de verdad: marca detectada, horizontal a horizontal, el corte ampliado sale bien', async () => {
  const fuente = "'C\\:/Windows/Fonts/arialbd.ttf'";
  const v = fabricar('marca.mp4', ['-f', 'lavfi', '-i', moviendose(1920, 1080, 6),
    '-vf', `drawtext=fontfile=${fuente}:text=CANAL:x=w-tw-40:y=30:fontsize=64:fontcolor=white:borderw=5:bordercolor=black`]);
  const proyecto = path.join(temp, 'proyecto-marca');
  const montaje = path.join(proyecto, 'm');
  const mapa = await C.encuadrarCortes(proyecto, [{ clipId: 'c1', fichero: v, desde: 1, frames: 45, category: 'original' }],
    '16:9', montaje, { entorno: {}, fetcher: sinRed, avisar: () => {} });
  const informe = JSON.parse(fs.readFileSync(path.join(montaje, 'encuadre.json'), 'utf8'));
  const caja = informe.videos[0].marca;
  assert.ok(caja, 'la marca se detecta');
  const e = mapa.get('c1');
  assert.ok(e, 'con la marca a la vista ya no se corta como hoy: ' + informe.videos[0].clips[0].motivo);
  assert.ok(e.ventanas.every(w => !solapa(w, caja)), JSON.stringify({ ventanas: e.ventanas, caja }));
  assert.ok(informe.videos[0].clips[0].ampliado > 0);
  const salida = path.join(temp, 'marca-corte.mp4');
  const r = await M.cutMedia(v, salida, 1, 45, '16:9', undefined, 320, 1, 'center', 90, false, e);
  assert.equal(r.frames, 45);
  assert.deepEqual(medidas(salida), [320, 180, 45]);
});

// ── EL CORTE ENCUADRADO ──────────────────────────────────────────────────────────────────────

test('la ventana salta justo en el fotograma del cambio de plano (original a 25 fps)', async () => {
  const v = dosZonas('zonas-a-mano.mp4');
  const salida = path.join(temp, 'zonas-a-mano-corte.mp4');
  const r = await M.cutMedia(v, salida, 0, 60, '9:16', undefined, 270, 1, 'center', 90, false, { desde: 0, ventanas: [
    { desdeFotograma: 0, x: 0, y: 0, w: 606, h: 1080 }, { desdeFotograma: 30, x: 1314, y: 0, w: 606, h: 1080 }] });
  assert.equal(r.frames, 60);
  assert.deepEqual(medidas(salida), [270, 480, 60]);
  for (const n of [0, 29]) assert.ok(esRojo(color(salida, n)), 'fotograma ' + n + ': ' + color(salida, n));
  for (const n of [30, 59]) assert.ok(esAzul(color(salida, n)), 'fotograma ' + n + ': ' + color(salida, n));
});

test('de punta a punta: planos detectados, punto de Gemini y corte; el salto cae en el fotograma 30', async () => {
  const v = dosZonas('zonas.mp4');
  const proyecto = path.join(temp, 'proyecto-zonas');
  const montaje = path.join(proyecto, 'build', 'local-mix', 'm1');
  // p1 es el plano rojo (a la izquierda, 17) y p2 el azul (a la derecha, 83).
  const fetcher = geminiFalso(id => (id === 'p1' ? 17 : 83));
  const o = { entorno: { GEMINI_API_KEY: 'g-zonas' }, fetcher, esperaGeminiMs: 0, avisar: () => {} };
  const cortes = [{ clipId: 'c1', fichero: v, desde: 0, frames: 60, category: 'original' },
    { clipId: 's1', fichero: v, desde: 0, frames: 60, category: 'stock' }];
  const mapa = await C.encuadrarCortes(proyecto, cortes, '9:16', montaje, o);
  assert.deepEqual([...mapa.keys()], ['c1'], 'solo los clips del original');
  const e = mapa.get('c1');
  assert.equal(e.desde, 0);
  assert.deepEqual(e.ventanas.map(w => w.desdeFotograma), [0, 30]);
  const informe = JSON.parse(fs.readFileSync(path.join(montaje, 'encuadre.json'), 'utf8'));
  assert.equal(informe.videos[0].marca, null, 'el fondo se mueve: no hay marca que esquivar');
  assert.deepEqual(informe.videos[0].clips[0].planos.map(p => p.fuente), ['gemini', 'gemini']);
  const salida = path.join(temp, 'zonas-corte.mp4');
  await M.cutMedia(v, salida, 0, 60, '9:16', undefined, 270, 1, 'center', 90, false, e);
  assert.ok(esRojo(color(salida, 29)), 'fotograma 29: ' + color(salida, 29));
  assert.ok(esAzul(color(salida, 30)), 'fotograma 30: ' + color(salida, 30));
  // Rehacer el montaje no vuelve a preguntar: sale de la caché, con las mismas ventanas.
  const antes = fetcher.llamadas.length;
  const otra = await C.encuadrarCortes(proyecto, [{ ...cortes[0], clipId: 'c1-bis' }], '9:16', montaje, o);
  assert.equal(fetcher.llamadas.length, antes);
  assert.deepEqual(otra.get('c1-bis'), e);
});

test('con franjas negras y sin ninguna IA: el clip sale sin franjas, y sin encuadre las tendría', async () => {
  const v = fabricar('franjas.mp4', ['-f', 'lavfi', '-i', moviendose(1920, 906, 6), '-vf', 'pad=1920:1080:0:90:black']);
  const proyecto = path.join(temp, 'proyecto-franjas');
  const montaje = path.join(proyecto, 'build', 'local-mix', 'm1');
  const mapa = await C.encuadrarCortes(proyecto, [{ clipId: 'c1', fichero: v, desde: 2, frames: 45, category: 'original' }],
    '9:16', montaje, { entorno: {}, fetcher: sinRed, avisar: () => {} });
  const e = mapa.get('c1');
  assert.ok(e, 'con franjas hay encuadre aunque nadie conteste');
  assert.ok(e.ventanas.every(w => w.y === 90 && w.h === 906), JSON.stringify(e.ventanas));
  const informe = JSON.parse(fs.readFileSync(path.join(montaje, 'encuadre.json'), 'utf8'));
  assert.deepEqual(informe.videos[0].franjas, { x: 0, y: 90, w: 1920, h: 906 });
  assert.ok(informe.videos[0].clips[0].planos.every(p => p.fuente === 'centro'));

  const con = path.join(temp, 'franjas-con.mp4'), sin = path.join(temp, 'franjas-sin.mp4');
  await M.cutMedia(v, con, 2, 45, '9:16', undefined, 270, 1, 'center', 90, false, e);
  await M.cutMedia(v, sin, 2, 45, '9:16', undefined, 270, 1, 'center', 90);
  const arriba = '270:12:0:0', abajo = '270:12:0:468';
  const luz = c => (c[0] + c[1] + c[2]) / 3;
  for (const zona of [arriba, abajo]) {
    assert.ok(luz(color(con, 10, zona)) > 40, 'con encuadre, sin franja: ' + color(con, 10, zona));
    assert.ok(luz(color(sin, 10, zona)) < 20, 'sin encuadre, la franja sigue: ' + color(sin, 10, zona));
  }
});

test('sin franjas y sin respuesta: el clip se corta como hoy (no recibe encuadre)', async () => {
  const v = fabricar('limpio.mp4', ['-f', 'lavfi', '-i', moviendose(1920, 1080, 4)]);
  const proyecto = path.join(temp, 'proyecto-limpio');
  const montaje = path.join(proyecto, 'build', 'local-mix', 'm1');
  const mapa = await C.encuadrarCortes(proyecto, [{ clipId: 'c1', fichero: v, desde: 1, frames: 30, category: 'original' }],
    '9:16', montaje, { entorno: {}, fetcher: sinRed, avisar: () => {} });
  assert.equal(mapa.size, 0);
  const informe = JSON.parse(fs.readFileSync(path.join(montaje, 'encuadre.json'), 'utf8'));
  assert.equal(informe.videos[0].clips[0].ventanas, null);
  assert.match(informe.videos[0].clips[0].motivo, /como hoy/);
});

test('un clip al final del original: el encuadre se mide desde el inicio adelantado, el mismo que usa el corte', async () => {
  const v = fabricar('final.mp4', ['-f', 'lavfi', '-i', moviendose(1920, 906, 3), '-vf', 'pad=1920:1080:0:90:black']);
  const proyecto = path.join(temp, 'proyecto-final');
  const mapa = await C.encuadrarCortes(proyecto, [{ clipId: 'c1', fichero: v, desde: 2.9, frames: 30, category: 'original' }],
    '9:16', path.join(proyecto, 'm'), { entorno: {}, fetcher: sinRed, avisar: () => {} });
  const e = mapa.get('c1');
  assert.ok(Math.abs(e.desde - 2) < 0.05, 'desde ' + e.desde);
  const r = await M.cutMedia(v, path.join(temp, 'final-corte.mp4'), 2.9, 30, '9:16', undefined, 270, 1, 'center', 90, false, e);
  assert.equal(r.sourceStart, e.desde);
});

test('nunca tumba el montaje: vídeo que no existe, interruptor apagado y montaje sin clips del original', async () => {
  const proyecto = path.join(temp, 'proyecto-fallos');
  const montaje = path.join(proyecto, 'm');
  const avisos = [];
  const roto = await C.encuadrarCortes(proyecto, [{ clipId: 'c1', fichero: path.join(temp, 'no-existe.mp4'), desde: 0, frames: 30, category: 'original' }],
    '9:16', montaje, { entorno: {}, fetcher: sinRed, avisar: m => avisos.push(m) });
  assert.equal(roto.size, 0);
  assert.ok(avisos.some(m => /se corta como hoy/.test(m)), avisos.join(' | '));
  assert.ok(JSON.parse(fs.readFileSync(path.join(montaje, 'encuadre.json'), 'utf8')).videos[0].error);

  const v = fabricar('apagado.mp4', ['-f', 'lavfi', '-i', moviendose(1920, 906, 3), '-vf', 'pad=1920:1080:0:90:black']);
  const apagado = await C.encuadrarCortes(proyecto, [{ clipId: 'c1', fichero: v, desde: 0, frames: 30, category: 'original' }],
    '9:16', path.join(proyecto, 'apagado'), { entorno: { CIPHER_ENCUADRE: '0' }, fetcher: sinRed });
  assert.equal(apagado.size, 0);
  assert.ok(!fs.existsSync(path.join(proyecto, 'apagado', 'encuadre.json')), 'apagado no deja ni rastro');

  const soloStock = await C.encuadrarCortes(proyecto, [{ clipId: 's1', fichero: v, desde: 0, frames: 30, category: 'stock' }],
    '9:16', path.join(proyecto, 'stock'), { entorno: {}, fetcher: sinRed });
  assert.equal(soloStock.size, 0);
});
