'use strict';
// PARTIR UN CLIP CON Ctrl+B: la segunda mitad empieza donde se cortó, en el reproductor y en el export.
//
// Antes la segunda mitad no guardaba `segmentStartOffset` y el export no lo usaba: repetía el
// principio del archivo. Se fija con un vídeo que cambia de color cada segundo (rojo, verde, azul):
// partido en el 1,2, la segunda mitad tiene que empezar en VERDE, no en rojo.
//
//   node --test tests/partir-clip.cjs

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execSync } = require('node:child_process');

let temp, P, E, fuente;

before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-partir-'));
  const esbuild = require('esbuild');
  const op = { bundle: true, platform: 'node', format: 'cjs' };
  esbuild.buildSync({ ...op, entryPoints: [path.join(__dirname, '../src/renderer/src/partir-clip.ts')], outfile: path.join(temp, 'p.cjs') });
  esbuild.buildSync({ ...op, entryPoints: [path.join(__dirname, '../src/main/export-entrada.ts')], outfile: path.join(temp, 'e.cjs') });
  P = require(path.join(temp, 'p.cjs'));
  E = require(path.join(temp, 'e.cjs'));
  fuente = path.join(temp, 'colores.mp4');
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y',
    '-f', 'lavfi', '-i', 'color=c=red:s=64x112:r=30:d=1', '-f', 'lavfi', '-i', 'color=c=green:s=64x112:r=30:d=1',
    '-f', 'lavfi', '-i', 'color=c=blue:s=64x112:r=30:d=1', '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]', '-map', '[v]',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', fuente]);
  if (r.status !== 0) throw new Error(r.stderr.toString());
});
after(() => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch (e) {} });

/** Normaliza como el export (misma entrada, `-frames:v`) y devuelve el color del primer y del último fotograma. */
function exportar(desde, frames) {
  const salida = path.join(temp, `n-${desde}-${frames}.mp4`);
  execSync(`ffmpeg -v error -y ${E.entradaDeClip(fuente, desde)} -vf setsar=1 -r 30 -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -an -frames:v ${frames} "${salida}"`);
  const color = n => {
    const b = spawnSync('ffmpeg', ['-v', 'error', '-i', salida, '-vf', `select=eq(n\\,${n}),scale=1:1`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
    const [r, g, bl] = b;
    return r > 150 && g < 100 ? 'rojo' : g > 100 && r < 100 && bl < 100 ? 'verde' : bl > 150 && r < 100 ? 'azul' : `?${r},${g},${bl}`;
  };
  return [color(0), color(frames - 1)];
}

test('la entrada de FFmpeg: sin desplazamiento, la de siempre; con él, -ss delante de -i', () => {
  assert.equal(E.entradaDeClip('C:\\v\\a b.mp4'), '-i "C:\\v\\a b.mp4"');
  assert.equal(E.entradaDeClip('x.mp4', 0), '-i "x.mp4"');
  assert.equal(E.entradaDeClip('x.mp4', 1.2), '-ss 1.200 -i "x.mp4"');
  assert.equal(E.entradaDeClip('con"comilla.mp4', 2), '-ss 2.000 -i "con\\"comilla.mp4"');
});

test('partir: la segunda mitad empieza donde se cortó y no se lleva nada del montaje', () => {
  const clip = { id: 'c1', name: 'stock', startSeconds: 10, durationSeconds: 3, type: 'video', path: 'a.mp4', url: 'file://a',
    category: 'stock', localMixPlanId: 'plan', sceneId: 's1', sha256: 'abc' };
  const { primera, segunda } = P.partirClip(clip, 1.2, 't2');
  assert.equal(primera.id, 'c1');
  assert.equal(primera.durationSeconds, 1.2);
  assert.equal(primera.localMixPlanId, 'plan', 'la primera sigue siendo el clip del montaje');
  assert.equal(segunda.startSeconds, 11.2);
  assert.ok(Math.abs(segunda.durationSeconds - 1.8) < 1e-9);
  assert.equal(segunda.segmentStartOffset, 1.2);
  assert.equal(segunda.name, 'stock (Part 2)');
  assert.ok(!('localMixPlanId' in segunda) && !('sha256' in segunda) && !('sceneId' in segunda));
  // Partir otra vez la segunda mitad: se suma lo que ya llevaba.
  const otra = P.partirClip({ ...segunda, durationSeconds: 1.8 }, 0.5, 't3').segunda;
  assert.ok(Math.abs(otra.segmentStartOffset - 1.7) < 1e-9);
});

test('partir un clip estirado: el corte se cuenta en tiempo del archivo', () => {
  // 3 s en el timeline que muestran 6 s de archivo (escala 2).
  const { primera, segunda } = P.partirClip({ id: 'c', name: 'x', startSeconds: 0, durationSeconds: 3, origDurationSeconds: 6, segmentStartOffset: 1 }, 1, 'n');
  assert.equal(primera.origDurationSeconds, 2);
  assert.equal(segunda.segmentStartOffset, 3);
  assert.equal(segunda.origDurationSeconds, 4);
});

test('con un vídeo de verdad: partido en el 1,2, la segunda mitad sale en VERDE (antes, en rojo)', () => {
  const clip = { id: 'c', name: 'colores', startSeconds: 0, durationSeconds: 3, type: 'video', path: fuente };
  const { primera, segunda } = P.partirClip(clip, 1.2, 'n');
  // Primera mitad: 36 fotogramas desde el 0 -> empieza en rojo y acaba en verde (1,17 s).
  assert.deepEqual(exportar(primera.segmentStartOffset, Math.round(primera.durationSeconds * 30)), ['rojo', 'verde']);
  // Segunda mitad: 54 fotogramas desde el 1,2 -> empieza en verde y acaba en azul.
  assert.deepEqual(exportar(segunda.segmentStartOffset, Math.round(segunda.durationSeconds * 30)), ['verde', 'azul']);
  // Lo que hacía antes (sin desplazamiento): la segunda mitad empezaba otra vez en rojo.
  assert.deepEqual(exportar(undefined, 54), ['rojo', 'verde']);
});
