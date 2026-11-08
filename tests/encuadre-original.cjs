'use strict';
// LO QUE TRAE EL ORIGINAL ALREDEDOR DE LA IMAGEN: FRANJAS NEGRAS Y LA MARCA DE UN CANAL (fase 1).
//
// Se fija lo que no puede fallar: que recorte las franjas de verdad, y sobre todo que NO recorte
// cuando hay duda -- un vídeo sin franjas, uno negro, uno cuyas franjas cambian a mitad --, porque
// un recorte equivocado se come imagen en el vídeo entero. Y que la marca salga en su esquina sin
// confundirla con un decorado quieto.
//
// Los vídeos de prueba se fabrican aquí con FFmpeg. Si existe el vídeo real de John con el que se
// midió todo (8-11-2026), se comprueba también con él.
//
//   node --test tests/encuadre-original.cjs

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

let temp, E;
// Entre comillas simples: dentro de una cadena de filtros, `\:` solo protege los dos puntos si va entrecomillado.
const FUENTE = "'C\\:/Windows/Fonts/arialbd.ttf'";
const VIDEO_REAL = path.join(process.env.APPDATA || '', 'cipher-studio', 'descargas', 'ideas', '2026-11-07', '20261107-231900-youtube.webm');

function fabricar(nombre, args) {
  const salida = path.join(temp, nombre);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', salida]);
  if (r.status !== 0) throw new Error('ffmpeg no fabricó ' + nombre + ': ' + r.stderr.toString().slice(-400));
  return salida;
}
// Imagen que se mueve en TODOS sus píxeles: degradado que gira más ruido que cambia en cada fotograma.
const moviendose = (w, h, d) => `gradients=s=${w}x${h}:c0=0x3060c0:c1=0xe0a040:speed=0.2:d=${d}:r=10,noise=alls=24:allf=t`;
const marcaArribaDerecha = `drawtext=fontfile=${FUENTE}:text=CANAL:x=w-tw-40:y=30:fontsize=64:fontcolor=white:borderw=5:bordercolor=black`;

before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-encuadre-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/encuadre-original.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'e.cjs') });
  E = require(path.join(temp, 'e.cjs'));
});
after(() => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch (e) {} });

// ── LAS PIEZAS PURAS ─────────────────────────────────────────────────────────────────────────

test('cropdetect: se lee el último, y un fotograma negro (medidas negativas) no vale', () => {
  assert.deepEqual(E.leerCropdetect('... crop=1920:1080:0:0\n... crop=1920:906:0:90\n'), { x: 0, y: 90, w: 1920, h: 906 });
  assert.equal(E.leerCropdetect('[Parsed_cropdetect_0] x1:1919 x2:0 y1:1079 y2:0 w:-1904 h:-1064 x:1912 y:1072 crop=-1904:-1064:1912:1072'), null);
  assert.equal(E.leerCropdetect('nada'), null);
});

test('franjas: cinco puntos que coinciden recortan; uno distinto basta para no tocar nada', () => {
  const f = { x: 0, y: 90, w: 1920, h: 906 };
  const bien = E.decidirFranjas([f, f, f, { ...f, y: 92, h: 904 }, f], 1920, 1080);
  assert.deepEqual(bien.recorte, { x: 0, y: 90, w: 1920, h: 906 }, 'la caja que abarca a todas: no se come imagen');
  const escenaOscura = E.decidirFranjas([f, f, { x: 0, y: 300, w: 1920, h: 480 }, f, f], 1920, 1080);
  assert.equal(escenaOscura.recorte, null);
  assert.match(escenaOscura.motivo, /no coinciden/);
});

test('franjas: sin franjas, o más de un cuarto por lado, o un punto sin medir -> no se recorta', () => {
  const entero = { x: 0, y: 0, w: 1920, h: 1080 };
  assert.equal(E.decidirFranjas([entero, entero, entero, entero, entero], 1920, 1080).recorte, null);
  const casiNada = { x: 0, y: 4, w: 1920, h: 1072 }; // 4 px: menos del 1 %
  assert.equal(E.decidirFranjas([casiNada, casiNada, casiNada, casiNada, casiNada], 1920, 1080).recorte, null);
  const enorme = { x: 0, y: 300, w: 1920, h: 480 };
  assert.match(E.decidirFranjas([enorme, enorme, enorme, enorme, enorme], 1920, 1080).motivo, /demasiado/);
  assert.equal(E.decidirFranjas([entero, null, entero, entero, entero], 1920, 1080).recorte, null);
});

test('franjas: cada lado por su cuenta; una escena oscura en un lado no tira las franjas buenas (vídeo «233114»)', () => {
  // Lo que dio cropdetect de verdad en los cinco puntos de ese vídeo (8-11-2026).
  const muestras = [{ x: 6, y: 84, w: 1890, h: 896 }, { x: 0, y: 84, w: 1920, h: 900 }, { x: 0, y: 84, w: 1920, h: 898 },
    { x: 0, y: 84, w: 1920, h: 900 }, { x: 0, y: 84, w: 1920, h: 900 }];
  const f = E.decidirFranjas(muestras, 1920, 1080);
  assert.deepEqual(f.recorte, { x: 0, y: 84, w: 1920, h: 900 }, f.motivo);
  assert.match(f.motivo, /arriba, abajo/);
});

test('marca: un título fijo que cruza de lado a lado no es una marca', () => {
  const w = 120, h = 60, n = 20;
  let semilla = 3; const azar = () => (semilla = (semilla * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const fotogramas = Array.from({ length: n }, () => {
    const f = new Uint8Array(w * h);
    for (let i = 0; i < f.length; i++) f[i] = 60 + Math.floor(azar() * 120);
    for (let y = 6; y < 14; y++) for (let x = 10; x < 112; x++) f[y * w + x] = ((x + y) % 4 < 2) ? 255 : 0;
    return f;
  });
  const m = E.buscarMarcaEnFotogramas(fotogramas, w, h);
  assert.equal(m.caja, null);
  assert.match(m.motivo, /título/);
});

test('marca: un bloque quieto con dibujo en una esquina se encuentra; ruido solo, no', () => {
  const w = 120, h = 60, n = 20;
  let semilla = 7; const azar = () => (semilla = (semilla * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const fotogramas = Array.from({ length: n }, () => {
    const f = new Uint8Array(w * h);
    for (let i = 0; i < f.length; i++) f[i] = 60 + Math.floor(azar() * 120);
    // Un «logo» quieto arriba a la derecha: cuadros blancos y negros alternos.
    for (let y = 4; y < 16; y++) for (let x = 96; x < 114; x++) f[y * w + x] = ((x + y) % 4 < 2) ? 255 : 0;
    return f;
  });
  const m = E.buscarMarcaEnFotogramas(fotogramas, w, h);
  assert.equal(m.esquina, 'arriba-derecha');
  assert.ok(m.caja.x <= 96 && m.caja.x + m.caja.w >= 113 && m.caja.y <= 4 && m.caja.y + m.caja.h >= 15, JSON.stringify(m.caja));
  const soloRuido = fotogramas.map(f => { const g = Uint8Array.from(f); for (let y = 4; y < 16; y++) for (let x = 96; x < 114; x++) g[y * w + x] = 60 + Math.floor(azar() * 120); return g; });
  assert.equal(E.buscarMarcaEnFotogramas(soloRuido, w, h).caja, null);
});

// ── CON VÍDEOS DE VERDAD ─────────────────────────────────────────────────────────────────────

test('vídeo con franjas y marca: recorta las franjas y encuentra la marca arriba a la derecha', async () => {
  const v = fabricar('franjas-marca.mp4', ['-f', 'lavfi', '-i', moviendose(1920, 906, 6), '-vf', `${marcaArribaDerecha},pad=1920:1080:0:90:black`]);
  const a = await E.analizarOriginal(v);
  assert.deepEqual(a.franjas.recorte, { x: 0, y: 90, w: 1920, h: 906 }, a.franjas.motivo + ' ' + JSON.stringify(a.franjas.muestras));
  assert.equal(a.marca.esquina, 'arriba-derecha', a.marca.motivo);
  // La caja está en píxeles del original entero: debajo de la franja de arriba y pegada al borde derecho.
  assert.ok(a.marca.caja.y >= 90 && a.marca.caja.y < 90 + 120 && a.marca.caja.x > 1500 && a.marca.caja.x + a.marca.caja.w <= 1920, JSON.stringify(a.marca.caja));
});

test('vídeo sin franjas ni marca: no toca nada', async () => {
  const v = fabricar('limpio.mp4', ['-f', 'lavfi', '-i', moviendose(1920, 1080, 6)]);
  const a = await E.analizarOriginal(v);
  assert.equal(a.franjas.recorte, null, a.franjas.motivo);
  assert.equal(a.marca.caja, null, a.marca.motivo);
});

test('vídeo negro entero: ni franjas ni marca', async () => {
  const v = fabricar('negro.mp4', ['-f', 'lavfi', '-i', 'color=c=black:s=1920x1080:d=6:r=10']);
  const a = await E.analizarOriginal(v);
  assert.equal(a.franjas.recorte, null, a.franjas.motivo);
  assert.equal(a.marca.caja, null, a.marca.motivo);
});

test('vídeo quieto con dibujo por todas partes: se dice que es casi quieto, no se inventa una marca', async () => {
  const v = fabricar('quieto.mp4', ['-f', 'lavfi', '-i', 'color=c=gray:s=1920x1080:d=6:r=10', '-vf', 'drawgrid=w=120:h=120:t=4:c=white']);
  const a = await E.analizarOriginal(v);
  assert.equal(a.marca.caja, null);
  assert.match(a.marca.motivo, /casi quieto/);
});

test('franjas que cambian a mitad del vídeo: no se recorta', async () => {
  const v = fabricar('cambian.mp4', ['-f', 'lavfi', '-i', moviendose(1920, 906, 3), '-f', 'lavfi', '-i', moviendose(1920, 1080, 3),
    '-filter_complex', '[0:v]pad=1920:1080:0:90:black,setsar=1[a];[1:v]setsar=1[b];[a][b]concat=n=2:v=1[v]', '-map', '[v]']);
  const a = await E.analizarOriginal(v);
  assert.equal(a.franjas.recorte, null, a.franjas.motivo + ' ' + JSON.stringify(a.franjas.muestras));
});

test('la caché del proyecto: la segunda vez no vuelve a mirar el vídeo', async () => {
  const v = path.join(temp, 'franjas-marca.mp4');
  const proyecto = path.join(temp, 'proyecto');
  const primero = await E.analisisDelProyecto(proyecto, v);
  const t0 = Date.now();
  const segundo = await E.analisisDelProyecto(proyecto, v);
  assert.deepEqual(segundo, primero);
  assert.ok(Date.now() - t0 < 200, 'leer la caché debería ser casi inmediato');
  assert.ok(fs.existsSync(E.rutaAnalisis(proyecto)));
});

test('el vídeo real de John (8-11-2026): franjas 1920:906:0:90 y marca arriba a la derecha', { skip: !fs.existsSync(VIDEO_REAL) && 'no está el vídeo real en este PC' }, async () => {
  const a = await E.analizarOriginal(VIDEO_REAL);
  console.log('   vídeo real:', JSON.stringify({ franjas: a.franjas.recorte, marca: a.marca.caja, esquina: a.marca.esquina, pixeles: a.marca.pixeles, ms: a.ms }));
  assert.deepEqual(a.franjas.recorte, { x: 0, y: 90, w: 1920, h: 906 });
  assert.equal(a.marca.esquina, 'arriba-derecha', a.marca.motivo);
  // Medida a mano en la demo: x 1664-1888, y 32-160 dentro de la imagen sin franjas (122-250 en el original entero).
  const c = a.marca.caja;
  assert.ok(Math.abs(c.x - 1664) < 60 && Math.abs(c.x + c.w - 1888) < 60 && Math.abs(c.y - 122) < 60 && Math.abs(c.y + c.h - 250) < 60, JSON.stringify(c));
});
