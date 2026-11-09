/**
 * VIDEOS ENCIMA: LAS CAPAS (John, 09-11-2026).
 * Se ejecuta con:   node --test tests/capas.cjs
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');

const raiz = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capas-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} });
const C = (() => {
  const js = ts.transpileModule(fs.readFileSync(path.join(raiz, 'src/shared/capas.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const d = path.join(dir, 'capas.cjs'); fs.writeFileSync(d, js); return require(d);
})();

const montaje = [{ startSeconds: 0, durationSeconds: 2.4 }, { startSeconds: 2.4, durationSeconds: 2.37 }, { startSeconds: 4.77, durationSeconds: 3 }];
const cortes = C.cortesDelMontaje(montaje);
const capa = (o) => ({ id: 'x', ruta: 'a.mp4', nombre: 'a.mp4', pista: 2, inicio: 0, duracion: 2, desde: 0, duracionArchivo: 10, ...o });

test('cortes del montaje: principio y final de cada clip, al fotograma', () => {
  assert.deepStrictEqual(cortes, [0, 2.4, 4.766666666666667, 7.766666666666667]);
});

test('soltada cerca de un corte, se pega a él; dura lo que el vídeo sin pasar del final', () => {
  const c = C.capaSoltada({ id: 'n', ruta: 'a.mp4', nombre: 'a', duracionArchivo: 1.5, t: 2.6, cortes, finVideo: 7.77, capas: [] });
  assert.strictEqual(c.inicio, 2.4);
  assert.strictEqual(c.duracion, 1.5);
  assert.strictEqual(c.pista, 2);
  const larga = C.capaSoltada({ id: 'n', ruta: 'a.mp4', nombre: 'a', duracionArchivo: 60, t: 5, cortes, finVideo: 7.7666, capas: [] });
  assert.ok(Math.abs(larga.inicio + larga.duracion - 7.7667) < 0.04, 'no pasa del final del vídeo');
});

test('ENTERA: sube completa aunque pase del final del montaje (John la recorta a mano)', () => {
  const c = C.capaSoltada({ id: 'n', ruta: 'a.mp4', nombre: 'a', duracionArchivo: 125.7, t: 50, cortes, finVideo: 92.47, capas: [], entera: true });
  assert.strictEqual(c.inicio, 50);
  assert.ok(Math.abs(c.duracion - 125.7) < 0.02, String(c.duracion));
  // Y se puede recortar a mano por la derecha sin tope del montaje, solo el del archivo.
  const r = C.recortarCapa([c], 'n', 'derecha', 70, cortes, Number.POSITIVE_INFINITY)[0];
  assert.strictEqual(r.duracion, 20);
  const r2 = C.recortarCapa([c], 'n', 'derecha', 999, cortes, Number.POSITIVE_INFINITY)[0];
  assert.ok(Math.abs(r2.duracion - 125.7) < 0.02, 'no pasa del largo del archivo');
});

test('lejos de un corte se queda donde cae (al fotograma)', () => {
  const c = C.capaSoltada({ id: 'n', ruta: 'a.mp4', nombre: 'a', duracionArchivo: 1, t: 1.2, cortes, finVideo: 7.77, capas: [] });
  assert.strictEqual(c.inicio, 1.2);
});

test('si ya hay una capa en ese tramo, la nueva sube a la pista de arriba', () => {
  const existente = capa({ id: 'e', inicio: 2.4, duracion: 2 });
  const c = C.capaSoltada({ id: 'n', ruta: 'b.mp4', nombre: 'b', duracionArchivo: 1, t: 3, cortes, finVideo: 7.77, capas: [existente] });
  assert.strictEqual(c.pista, 3);
  const aparte = C.capaSoltada({ id: 'n', ruta: 'b.mp4', nombre: 'b', duracionArchivo: 1, t: 5.5, cortes, finVideo: 7.77, capas: [existente] });
  assert.strictEqual(aparte.pista, 2);
});

test('se ve la capa de la pista más alta; fuera de las capas, ninguna', () => {
  const capas = [capa({ id: 'baja', pista: 2, inicio: 0, duracion: 4 }), capa({ id: 'alta', pista: 3, inicio: 1, duracion: 1 })];
  assert.strictEqual(C.capaEn(capas, 0.5).id, 'baja');
  assert.strictEqual(C.capaEn(capas, 1.5).id, 'alta');
  assert.strictEqual(C.capaEn(capas, 4), null);
});

test('mover: se pega al corte más cercano y nunca sale del vídeo', () => {
  const capas = [capa({ inicio: 0, duracion: 1 })];
  assert.strictEqual(C.moverCapa(capas, 'x', 2.3, cortes, 7.77)[0].inicio, 2.4);
  assert.strictEqual(C.moverCapa(capas, 'x', -3, cortes, 7.77)[0].inicio, 0);
  assert.ok(C.moverCapa(capas, 'x', 99, cortes, 7.77)[0].inicio <= 6.77 + 1e-9);
});

test('colocarCapa: imán suave (solo dentro del margen), sin imán con 0, y a la pista donde se suelta', () => {
  const capas = [capa({ id: 'a', pista: 2, inicio: 10, duracion: 5 }), capa({ id: 'b', pista: 2, inicio: 30, duracion: 5 })];
  // Fuera del imán: va exactamente donde se suelta (fluido, no salta a un corte).
  assert.strictEqual(C.colocarCapa(capas, 'a', 2.0, 2, cortes, 0.1).find(x => x.id === 'a').inicio, 2);
  // Dentro del imán: se pega al corte 2.4.
  assert.strictEqual(C.colocarCapa(capas, 'a', 2.35, 2, cortes, 0.1).find(x => x.id === 'a').inicio, 2.4);
  // Sin imán (Alt): ni dentro.
  assert.strictEqual(C.colocarCapa(capas, 'a', 2.35, 2, cortes, 0).find(x => x.id === 'a').inicio, 71 / 30); // al fotograma
  // El FINAL también se pega: 5 s de capa que acaban en 7.75 -> se pega a 7.7667.
  assert.ok(Math.abs(C.colocarCapa(capas, 'a', 2.75, 2, cortes, 0.1).find(x => x.id === 'a').inicio - 2.7666666666666666) < 1e-9);
  // Soltada en la pista 3: va a la 3.
  assert.strictEqual(C.colocarCapa(capas, 'a', 50, 3, cortes, 0).find(x => x.id === 'a').pista, 3);
  // Soltada en la 2 encima de «b": sube a la 3.
  assert.strictEqual(C.colocarCapa(capas, 'a', 31, 2, cortes, 0).find(x => x.id === 'a').pista, 3);
  // 'nueva': una pista por encima de todas.
  assert.strictEqual(C.colocarCapa(capas, 'a', 50, 'nueva', cortes, 0).find(x => x.id === 'a').pista, 3);
});

test('partirCapa (Ctrl+B): dos piezas que siguen el archivo; fuera de la capa no corta', () => {
  const capas = [capa({ id: 'a', inicio: 10, duracion: 6, desde: 2, duracionArchivo: 30 })];
  const r = C.partirCapa(capas, 'a', 13, 'b');
  assert.ok(r);
  const [i, d] = r.capas;
  assert.deepStrictEqual([i.id, i.inicio, i.duracion, i.desde], ['a', 10, 3, 2]);
  assert.deepStrictEqual([d.id, d.inicio, d.duracion, d.desde], ['b', 13, 3, 5]); // sigue el archivo: 2 + 3
  assert.strictEqual(d.pista, i.pista);
  // Lo que se ve en el segundo 14 es lo mismo antes y después de cortar.
  assert.strictEqual(C.segundoDeArchivo(capas[0], 14), C.segundoDeArchivo(d, 14));
  assert.strictEqual(C.partirCapa(capas, 'a', 9, 'b'), null);
  assert.strictEqual(C.partirCapa(capas, 'a', 10.05, 'b'), null); // a menos de 3 fotogramas del borde
  // Ralentizada: cada mitad conserva la velocidad.
  const lenta = [capa({ id: 'a', inicio: 0, duracion: 4, desde: 0, cubre: 3, duracionArchivo: 3 })];
  const rl = C.partirCapa(lenta, 'a', 2, 'b');
  assert.ok(Math.abs(rl.capas[0].cubre - 1.5) < 1e-9 && Math.abs(rl.capas[1].desde - 1.5) < 1e-9);
});

test('recortar por la izquierda se come principio de archivo; por la derecha no pasa del archivo', () => {
  const capas = [capa({ inicio: 0, duracion: 4, desde: 0, duracionArchivo: 5 })];
  const izq = C.recortarCapa(capas, 'x', 'izquierda', 2.45, cortes, 7.77)[0];
  assert.strictEqual(izq.inicio, 2.4);
  assert.strictEqual(izq.desde, 2.4);
  assert.ok(Math.abs(izq.duracion - 1.6) < 1e-9);
  const der = C.recortarCapa(capas, 'x', 'derecha', 7, cortes, 7.77)[0];
  assert.strictEqual(der.duracion, 5); // el archivo da 5 s
});

test('subtítulos: sobre una capa SÍ salen aunque debajo haya un visual', () => {
  const sinSubs = [{ desde: 2, hasta: 6 }];
  assert.deepStrictEqual(C.restarTramos(sinSubs, C.tramosDeCapas([capa({ inicio: 3, duracion: 1 })])), [{ desde: 2, hasta: 3 }, { desde: 4, hasta: 6 }]);
  assert.deepStrictEqual(C.restarTramos(sinSubs, C.tramosDeCapas([capa({ inicio: 0, duracion: 9 })])), []);
});

test('tramos del vídeo: montaje / capa / montaje, en fotogramas, y la pista más alta gana', () => {
  const capas = [capa({ id: 'baja', pista: 2, inicio: 1, duracion: 3 }), capa({ id: 'alta', pista: 3, inicio: 2, duracion: 1 })];
  const t = C.tramosDelVideo(capas, 180).map(x => [x.desdeFot, x.hastaFot, x.capa ? x.capa.id : '-']);
  assert.deepStrictEqual(t, [[0, 30, '-'], [30, 60, 'baja'], [60, 90, 'alta'], [90, 120, 'baja'], [120, 180, '-']]);
  // El segundo trozo de «baja» no vuelve a empezar su archivo: sigue por donde iba (3 s después de su inicio... 2 s de archivo).
  const baja = capas[0];
  assert.ok(Math.abs(C.inicioEnArchivo(baja, 90) - 2) < 1e-9);
  // Una capa que se sale del vídeo se corta en el final.
  assert.deepStrictEqual(C.tramosDelVideo([capa({ inicio: 5, duracion: 9 })], 180).map(x => [x.desdeFot, x.hastaFot]), [[0, 150], [150, 180]]);
});

test('zoom propio de una capa: saneado y con el encuadre dentro de la imagen', () => {
  assert.deepStrictEqual(C.encuadreDeCapa({}), { zoom: 1, panX: 0, panY: 0 });
  assert.deepStrictEqual(C.encuadreDeCapa({ zoom: 9, panX: 3, panY: -3 }), { zoom: 4, panX: 1.5, panY: -1.5 });
  assert.deepStrictEqual(C.encuadreDeCapa({ zoom: 2, panX: 0.7 }), { zoom: 2, panX: 0.5, panY: 0 }); // tope (2-1)/2
  assert.strictEqual(C.filtroZoomDeCapa({}, 1080, 1920), '');
  assert.strictEqual(C.filtroZoomDeCapa({ zoom: 2 }, 1080, 1920), ',scale=2160:3840,crop=1080:1920:540:960');
  assert.strictEqual(C.filtroZoomDeCapa({ zoom: 2, panX: 0.5 }, 1080, 1920), ',scale=2160:3840,crop=1080:1920:0:960');
  // Se guarda al cargar, y una capa sin zoom no gana campos.
  assert.strictEqual(C.capasValidas([{ id: 'a', ruta: 'x.mp4', duracion: 2, zoom: 1.5, panY: 0.1 }])[0].zoom, 1.5);
  assert.strictEqual(C.capasValidas([{ id: 'a', ruta: 'x.mp4', duracion: 2 }])[0].zoom, undefined);
  // Al cortar con Ctrl+B, las dos mitades conservan su zoom.
  const r = C.partirCapa([capa({ id: 'z', inicio: 0, duracion: 4, zoom: 2, panX: 0.2 })], 'z', 2, 'z2');
  assert.ok(r.capas.every(x => x.zoom === 2 && x.panX === 0.2));
});

test('transicionEntreTramos: entrada al entrar, salida al salir, nada dentro de la misma capa', () => {
  const a = capa({ id: 'a', transicionEntrada: 'fade', transicionSalida: 'wipeUp' });
  const b = capa({ id: 'b', transicionEntrada: 'dissolve' });
  assert.strictEqual(C.transicionEntreTramos(null, a), 'fade');
  assert.strictEqual(C.transicionEntreTramos(a, null), 'wipeUp');
  assert.strictEqual(C.transicionEntreTramos(a, b), 'dissolve');
  assert.strictEqual(C.transicionEntreTramos(a, a), null);
  assert.strictEqual(C.transicionEntreTramos(null, capa({ id: 'c' })), null);
  // Al cortar con Ctrl+B: la entrada se queda en la 1.ª mitad y la salida en la 2.ª.
  const r = C.partirCapa([capa({ id: 'a', inicio: 0, duracion: 4, transicionEntrada: 'fade', transicionSalida: 'wipeUp' })], 'a', 2, 'a2');
  assert.deepStrictEqual([r.capas[0].transicionEntrada, r.capas[0].transicionSalida], ['fade', undefined]);
  assert.deepStrictEqual([r.capas[1].transicionEntrada, r.capas[1].transicionSalida], [undefined, 'wipeUp']);
});

test('capasValidas: lo roto se descarta, la pista mínima es la 2', () => {
  const v = C.capasValidas([{ id: 'a', ruta: 'x.mp4', duracion: 2, pista: 0 }, { ruta: 'sin-id.mp4', duracion: 1 }, { id: 'b', ruta: 'y.mp4', duracion: 0 }, null]);
  assert.strictEqual(v.length, 1);
  assert.strictEqual(v[0].pista, 2);
});

// ─────────────── el export real: colores en cada tramo ───────────────
function hayFfmpeg() { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } }

test('export real: la capa se ve solo en su tramo, la de arriba gana, el audio no se toca', async (t) => {
  if (!hayFfmpeg()) return t.skip('no hay ffmpeg');
  let esbuild; try { esbuild = require('esbuild'); } catch { return t.skip('no hay esbuild'); }
  const js = path.join(dir, 'capas-export.cjs');
  esbuild.buildSync({ entryPoints: [path.join(raiz, 'src/main/capas-export.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: js, logLevel: 'silent' });
  const X = require(js);
  const gen = (nombre, color, d, conAudio) => {
    const f = path.join(dir, nombre);
    const a = ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${color}:s=360x640:r=30:d=${d}`];
    if (conAudio) a.push('-f', 'lavfi', '-i', `sine=f=440:d=${d}`, '-c:a', 'aac', '-shortest');
    a.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', f);
    execFileSync('ffmpeg', a); return f;
  };
  const base = gen('base.mp4', 'blue', 6, true);
  const roja = gen('roja.mp4', 'red', 10, false);
  const verde = gen('verde.mp4', 'green', 10, false);
  const md5Audio = (f) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:a', '-c', 'copy', '-f', 'md5', '-']).toString().trim();
  const audioAntes = md5Audio(base);
  const capas = [
    { id: 'r', ruta: roja, nombre: 'roja', pista: 2, inicio: 1, duracion: 3, desde: 0, duracionArchivo: 10 },
    { id: 'v', ruta: verde, nombre: 'verde', pista: 3, inicio: 2, duracion: 1, desde: 0, duracionArchivo: 10 },
  ];
  const r = await X.pegarCapas({ entrada: base, capas });
  assert.ok(r.ok, r.motivo);
  const color = (seg) => {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(seg), '-i', base, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
    const [R, G, B] = raw; return R > 150 && G < 90 ? 'rojo' : G > 90 && R < 90 && B < 90 ? 'verde' : B > 150 && R < 90 ? 'azul' : `?${R},${G},${B}`;
  };
  const visto = [0.5, 1.5, 2.5, 3.5, 4.5].map(color);
  console.log('   colores en 0,5 / 1,5 / 2,5 / 3,5 / 4,5 s:', visto.join(', '));
  assert.deepStrictEqual(visto, ['azul', 'rojo', 'verde', 'rojo', 'azul']);
  assert.strictEqual(md5Audio(base), audioAntes, 'el audio cambió');
  const dura = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', base]).toString());
  assert.ok(Math.abs(dura - 6) < 0.1, 'la duración cambió: ' + dura);
});

test('export real: transiciones de entrada y salida, misma duración y audio intacto', async (t) => {
  if (!hayFfmpeg()) return t.skip('no hay ffmpeg');
  let esbuild; try { esbuild = require('esbuild'); } catch { return t.skip('no hay esbuild'); }
  const js = path.join(dir, 'capas-export-tr.cjs');
  esbuild.buildSync({ entryPoints: [path.join(raiz, 'src/main/capas-export.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: js, logLevel: 'silent' });
  const X = require(js);
  const base = path.join(dir, 'base-tr.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=360x640:r=30:d=6', '-f', 'lavfi', '-i', 'sine=f=440:d=6',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', base]);
  const roja = path.join(dir, 'roja-tr.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:s=360x640:r=30:d=10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', roja]);
  const md5Audio = (f) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:a', '-c', 'copy', '-f', 'md5', '-']).toString().trim();
  const audioAntes = md5Audio(base);
  const usados = [];
  const r = await X.pegarCapas({ entrada: base, mapaTransicion: (n) => { usados.push(n); return 'fade'; },
    capas: [{ id: 'r', ruta: roja, nombre: 'roja', pista: 2, inicio: 1, duracion: 3, desde: 0, duracionArchivo: 10, transicionEntrada: 'fade', transicionSalida: 'dissolve' }] });
  assert.ok(r.ok, r.motivo);
  const fotogramas = Number(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', base]).toString());
  const rgb = (seg) => { const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(seg), '-i', base, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']); return [raw[0], raw[2]]; };
  const enCorte = rgb(1.0), dentro = rgb(2.5), fuera = rgb(0.3);
  console.log(`   fotogramas ${fotogramas} | transiciones pedidas: ${usados.join(', ')} | en el corte (1,0 s) R/B ${enCorte} · dentro ${dentro} · fuera ${fuera}`);
  assert.strictEqual(fotogramas, 180, 'la duración cambió');
  assert.deepStrictEqual(usados, ['fade', 'dissolve']);
  assert.ok(enCorte[0] > 60 && enCorte[1] > 60, 'en el corte debería verse una mezcla de rojo y azul');
  assert.ok(dentro[0] > 200 && dentro[1] < 60, 'dentro de la capa, rojo');
  assert.ok(fuera[1] > 200 && fuera[0] < 60, 'fuera, azul');
  assert.strictEqual(md5Audio(base), audioAntes, 'el audio cambió');
});

test('export real: el zoom y el encuadre de una capa salen como en el preview', async (t) => {
  if (!hayFfmpeg()) return t.skip('no hay ffmpeg');
  let esbuild; try { esbuild = require('esbuild'); } catch { return t.skip('no hay esbuild'); }
  const js = path.join(dir, 'capas-export2.cjs');
  esbuild.buildSync({ entryPoints: [path.join(raiz, 'src/main/capas-export.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: js, logLevel: 'silent' });
  const X = require(js);
  const base = path.join(dir, 'base2.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=360x640:r=30:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', base]);
  // Mitad izquierda ROJA, mitad derecha AZUL.
  const mitades = path.join(dir, 'mitades.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:s=360x640:r=30:d=5', '-f', 'lavfi', '-i', 'color=c=blue:s=180x640:r=30:d=5',
    '-filter_complex', '[0:v][1:v]overlay=180:0', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', mitades]);
  const colorEn = (f, seg, fx) => {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(seg), '-i', f, '-frames:v', '1', '-vf', 'scale=36:64:flags=neighbor', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
    const x = Math.round(fx * 35), y = 32, i = (y * 36 + x) * 3; const [R, , B] = [raw[i], raw[i + 1], raw[i + 2]];
    return R > 150 && B < 100 ? 'rojo' : B > 150 && R < 100 ? 'azul' : `?${R},${B}`;
  };
  // Del 0 al 1,5 s: zoom 2 centrado (izquierda roja, derecha azul). Del 1,5 al 3: zoom 2 con el
  // encuadre al tope a la derecha (panX 0,5): se ve solo la mitad izquierda del original, toda roja.
  const capas = [
    { id: 'a', ruta: mitades, nombre: 'a', pista: 2, inicio: 0, duracion: 1.5, desde: 0, duracionArchivo: 5, zoom: 2 },
    { id: 'b', ruta: mitades, nombre: 'b', pista: 2, inicio: 1.5, duracion: 1.5, desde: 0, duracionArchivo: 5, zoom: 2, panX: 0.5 },
  ];
  const r = await X.pegarCapas({ entrada: base, capas });
  assert.ok(r.ok, r.motivo);
  const centrado = [colorEn(base, 0.7, 0.1), colorEn(base, 0.7, 0.9)];
  const aLaDerecha = [colorEn(base, 2.2, 0.1), colorEn(base, 2.2, 0.9)];
  console.log('   zoom 2 centrado (izq, der):', centrado.join(', '), '| encuadre a la derecha:', aLaDerecha.join(', '));
  assert.deepStrictEqual(centrado, ['rojo', 'azul']);
  assert.deepStrictEqual(aLaDerecha, ['rojo', 'rojo']);

  // ESPEJO: volteada se ve azul a la izquierda y rojo a la derecha. Volteada + zoom 2 + encuadre a la
  // derecha: en el preview se voltea PRIMERO y luego se encuadra, así que se ve la mitad azul entera.
  const base3 = path.join(dir, 'base3.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=360x640:r=30:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', base3]);
  const r3 = await X.pegarCapas({ entrada: base3, capas: [
    { id: 'e', ruta: mitades, nombre: 'e', pista: 2, inicio: 0, duracion: 1.5, desde: 0, duracionArchivo: 5, espejo: true },
    { id: 'f', ruta: mitades, nombre: 'f', pista: 2, inicio: 1.5, duracion: 1.5, desde: 0, duracionArchivo: 5, espejo: true, zoom: 2, panX: 0.5 },
  ] });
  assert.ok(r3.ok, r3.motivo);
  const volteada = [colorEn(base3, 0.7, 0.1), colorEn(base3, 0.7, 0.9)];
  const volteadaEncuadrada = [colorEn(base3, 2.2, 0.1), colorEn(base3, 2.2, 0.9)];
  console.log('   espejo (izq, der):', volteada.join(', '), '| espejo + zoom + encuadre a la derecha:', volteadaEncuadrada.join(', '));
  assert.deepStrictEqual(volteada, ['azul', 'rojo']);
  assert.deepStrictEqual(volteadaEncuadrada, ['azul', 'azul']);
});
