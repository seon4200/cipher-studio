/**
 * SUBTITULOS FUERA DE VISUALES Y MOTION (John, 09-11-2026).
 * Se ejecuta con:   node --test tests/subtitulos-tramos.cjs
 *
 * Dos partes:
 *   1. La cuenta de tramos, contra casos escritos a mano.
 *   2. La pasada REAL de subtitulos sobre un video de colores: se miran los pixeles de cada tramo.
 *      Necesita ffmpeg y @napi-rs/canvas (viene con los paquetes de plantillas en el userData de
 *      CIPHER). Si falta alguno, se salta y lo dice: no se da por buena sin haberla corrido.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');

const raiz = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'subs-tramos-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} });

function cargarTs(rel, nombre) {
  const js = ts.transpileModule(fs.readFileSync(path.join(raiz, rel), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const destino = path.join(dir, nombre);
  fs.writeFileSync(destino, js);
  return require(destino);
}
const T = cargarTs('src/shared/subtitulos-tramos.ts', 'tramos.cjs');
const E = cargarTs('src/shared/subtitulos-estilo.ts', 'estilo.cjs');

const clip = (category, durationSeconds, extra = {}) => ({ path: 'x.mp4', type: 'video', category, durationSeconds, ...extra });

test('los tramos son los de visuales y motion, en segundos del video final', () => {
  const tramos = T.tramosSinSubtitulo([
    clip('original', 2), clip('visuals', 2), clip('motion', 2), clip('stock', 2), clip(undefined, 2),
  ]);
  assert.deepStrictEqual(tramos, [{ desde: 2, hasta: 6 }]); // visuales + motion pegados = un tramo
});

test('original, stock, IA y clips sin categoria SI llevan subtitulos', () => {
  const tramos = T.tramosSinSubtitulo([clip('original', 1), clip('stock', 1), clip('ia', 1), clip(undefined, 1), clip('originales', 1)]);
  assert.deepStrictEqual(tramos, []);
});

test('se cuentan los mismos clips que pega el export: audio, graficos y v2 no ocupan tiempo', () => {
  const tramos = T.tramosSinSubtitulo([
    clip('original', 2),
    { path: 'voz.mp3', type: 'audio', category: 'audio', durationSeconds: 60 },
    { path: 'g.png', type: 'graphic', category: 'visuals', durationSeconds: 5 },
    clip('v2_overlay', 9),
    { type: 'video', category: 'visuals', durationSeconds: 3 }, // sin ruta: el export no lo pega
    clip('visuals', 1.5),
  ]);
  assert.deepStrictEqual(tramos, [{ desde: 2, hasta: 3.5 }]);
});

test('el redondeo a fotogramas es el del export (arrastra el error, no redondea clip a clip)', () => {
  // 3 x 0,35 s: clip a clip saldrian 11+11+11 = 33 cuadros; arrastrando, 10/11/10 -> 31 (1,05 s * 30 = 31,5 -> 32)
  const clips = [clip('original', 0.35), clip('visuals', 0.35), clip('original', 0.35)];
  const tramos = T.tramosSinSubtitulo(clips);
  // idealAcum 0,35 -> 11 cuadros (10,5 redondea a 11); 0,70 -> 21; 1,05 -> 32
  assert.deepStrictEqual(tramos, [{ desde: 11 / 30, hasta: 21 / 30 }]);
});

test('Motion MAPA sí lleva subtítulos; Motion OBJETOS no (John, 09-11)', () => {
  const mapa = clip('motion', 2, { resourceId: 'motion:mapa@local-scene-3', name: 'motion · local-scene-3 · Motion mapa' });
  const objetos = clip('motion', 2, { resourceId: 'motion:M31@local-scene-4', name: 'motion · local-scene-4 · Motion M31' });
  const mapaSinRecurso = clip('motion', 2, { name: 'motion · local-scene-7 · Motion mapa' });
  assert.strictEqual(T.esMotionMapa(mapa), true);
  assert.strictEqual(T.esMotionMapa(objetos), false);
  assert.strictEqual(T.esMotionMapa(mapaSinRecurso), true);
  assert.strictEqual(T.esMotionMapa(clip('visuals', 2, { resourceId: 'motion:mapa@x' })), false);
  // original | mapa | objetos | mapa sin recurso | visuals
  const tramos = T.tramosSinSubtitulo([clip('original', 2), mapa, objetos, mapaSinRecurso, clip('visuals', 2)]);
  assert.deepStrictEqual(tramos, [{ desde: 4, hasta: 6 }, { desde: 8, hasta: 10 }]);
});

test('sinSubtituloEn: el principio del tramo cuenta, el final no', () => {
  const tramos = [{ desde: 2, hasta: 4 }];
  assert.strictEqual(T.sinSubtituloEn(tramos, 1.999), false);
  assert.strictEqual(T.sinSubtituloEn(tramos, 2), true);
  assert.strictEqual(T.sinSubtituloEn(tramos, 3.9), true);
  assert.strictEqual(T.sinSubtituloEn(tramos, 4), false);
  assert.strictEqual(T.sinSubtituloEn([], 3), false);
  assert.strictEqual(T.sinSubtituloEn(undefined, 3), false);
});

test('la casilla: ausente cuenta como marcada (proyectos viejos), solo false la apaga', () => {
  assert.strictEqual(E.subtitulosSoloSobreVideo({}), true);
  assert.strictEqual(E.subtitulosSoloSobreVideo(undefined), true);
  assert.strictEqual(E.subtitulosSoloSobreVideo({ soloSobreVideo: true }), true);
  assert.strictEqual(E.subtitulosSoloSobreVideo({ soloSobreVideo: false }), false);
  assert.strictEqual(E.CONFIG_SUBTITULOS_POR_DEFECTO.soloSobreVideo, true);
});

test('altura automatica: con la casilla marcada ya no baja al 90 % por las plantillas', () => {
  const A = cargarTs('src/shared/subtitulos-auto.ts', 'auto.cjs');
  const bloques = [{ lineas: [[{ texto: 'hola', fuerte: false }]] }];
  const clips = [clip('visuals', 5), clip('original', 5)];
  assert.strictEqual(A.decidirAutomatico(bloques, clips).y, 90);        // como antes
  assert.strictEqual(A.decidirAutomatico(bloques, clips, false).y, 90);
  assert.strictEqual(A.decidirAutomatico(bloques, clips, true).y, 78);
});

// ─────────────────────── la pasada real, mirando pixeles ───────────────────────

function hayFfmpeg() { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } }
const userData = process.env.CIPHER_USERDATA || path.join(process.env.APPDATA || '', 'cipher-studio');

test('pasada real: sin texto sobre visuales y Motion, con texto en lo demas', async (t) => {
  if (!hayFfmpeg()) return t.skip('no hay ffmpeg');
  // El modulo de export importa otros .ts: se empaqueta con esbuild (viene con vite).
  let esbuild;
  try { esbuild = require('esbuild'); } catch { return t.skip('no hay esbuild'); }
  const salidaJs = path.join(dir, 'subtitulos-export.cjs');
  esbuild.buildSync({ entryPoints: [path.join(raiz, 'src/main/subtitulos-export.ts')], bundle: true,
    platform: 'node', format: 'cjs', outfile: salidaJs, logLevel: 'silent' });
  const S = require(salidaJs);
  if (!S.buscarCanvas(userData)) return t.skip('no se encontro @napi-rs/canvas en ' + userData);

  // Cinco tramos de 2 s, todos GRIS OSCURO: asi el unico blanco del cuadro es el subtitulo.
  const tipos = ['original', 'visuals', 'motion', 'stock', undefined];
  const partes = tipos.map((_, i) => {
    const p = path.join(dir, 'parte' + i + '.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x202020:s=540x960:r=30:d=2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', p]);
    return p;
  });
  const lista = path.join(dir, 'lista.txt');
  fs.writeFileSync(lista, partes.map(p => "file '" + p.replace(/\\/g, '/') + "'").join('\n'));

  // La voz habla de 0 a 10 s sin parar: una palabra cada 0,25 s.
  const words = [];
  for (let k = 0; k < 40; k++) words.push({ word: ' MMMM', start: k * 0.25, end: k * 0.25 + 0.24 });
  const segmentos = [];
  for (let s = 0; s < 10; s++) segmentos.push({ start: s, end: s + 1, text: 'MMMM MMMM MMMM MMMM', words: words.slice(s * 4, s * 4 + 4) });

  const clips = tipos.map((c, i) => clip(c, 2, { path: partes[i] }));
  const config = { ...E.CONFIG_SUBTITULOS_POR_DEFECTO, activo: true, auto: false };

  const medir = async (nombre, ocultarEn) => {
    const video = path.join(dir, nombre + '.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', video]);
    const r = await S.grabarSubtitulos({ entrada: video, config, segmentosVoz: segmentos, ocultarEn, userDataPath: userData });
    assert.ok(r.ok, 'la pasada fallo: ' + r.motivo);
    // Pixeles blancos en cada segundo impar (el centro de cada tramo de 2 s).
    return [1, 3, 5, 7, 9].map((seg) => {
      const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(seg), '-i', video, '-frames:v', '1',
        '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 64 * 1024 * 1024 });
      let blancos = 0;
      for (let i = 0; i < raw.length; i++) if (raw[i] > 200) blancos++;
      return blancos;
    });
  };

  const tramos = T.tramosSinSubtitulo(clips);
  assert.deepStrictEqual(tramos, [{ desde: 2, hasta: 6 }]);
  const conRegla = await medir('con-regla', tramos);
  const sinRegla = await medir('sin-regla', []);
  console.log('   pixeles blancos por tramo [original, visuals, motion, stock, sin-categoria]');
  console.log('   con la casilla marcada:   ', conRegla.join(', '));
  console.log('   con la casilla desmarcada:', sinRegla.join(', '));

  assert.ok(conRegla[0] > 500, 'original sin subtitulo');
  assert.strictEqual(conRegla[1], 0, 'visuals CON subtitulo');
  assert.strictEqual(conRegla[2], 0, 'motion CON subtitulo');
  assert.ok(conRegla[3] > 500, 'stock sin subtitulo');
  assert.ok(conRegla[4] > 500, 'clip sin categoria sin subtitulo');
  for (const n of sinRegla) assert.ok(n > 500, 'desmarcada debe pintar en todos los tramos');
});
