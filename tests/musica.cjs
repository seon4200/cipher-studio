/**
 * LA PISTA DE MUSICA (John, 09-11-2026).
 * Se ejecuta con:   node --test tests/musica.cjs
 *
 * La parte que importa se comprueba con audio de verdad: una «voz» (un tono de 1000 Hz que suena
 * a ratos) y una «musica» (un tono de 300 Hz). Tras mezclar se mide:
 *   - que el video dura lo mismo y la imagen no se ha tocado (se copia),
 *   - que la voz sigue en su sitio y a su volumen (la mezcla no la baja),
 *   - que la musica suena, y que con «baja cuando hablas» suena MENOS mientras hay voz.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');

const raiz = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'musica-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} });
const M = (() => {
  const js = ts.transpileModule(fs.readFileSync(path.join(raiz, 'src/shared/musica.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const d = path.join(dir, 'musica-shared.cjs'); fs.writeFileSync(d, js); return require(d);
})();

test('musicaValida: lo raro se queda en «sin musica»; el volumen se acota; bajar al hablar por defecto', () => {
  assert.strictEqual(M.musicaValida(null), null);
  assert.strictEqual(M.musicaValida({}), null);
  assert.strictEqual(M.musicaValida({ ruta: '  ' }), null);
  const m = M.musicaValida({ ruta: 'C:/a/fondo.mp3' });
  assert.deepStrictEqual(m, { ruta: 'C:/a/fondo.mp3', nombre: 'fondo.mp3', duracion: 0, volumen: 0.15, bajarAlHablar: true });
  assert.strictEqual(M.musicaValida({ ruta: 'x.mp3', volumen: 7 }).volumen, 1);
  assert.strictEqual(M.musicaValida({ ruta: 'x.mp3', bajarAlHablar: false }).bajarAlHablar, false);
});

test('filtro: con voz suma sin normalizar (la voz no baja) y dura lo que la voz', () => {
  const f = M.filtroDeMusica({ volumen: 0.15, bajarAlHablar: false }, 30, true);
  assert.match(f, /amix=inputs=2:duration=first/);
  assert.match(f, /normalize=0/);
  assert.match(f, /volume=0\.150/);
  assert.match(f, /afade=t=out:st=28\.500:d=1\.500/);
  assert.doesNotMatch(f, /sidechaincompress/);
  assert.match(M.filtroDeMusica({ volumen: 0.15, bajarAlHablar: true }, 30, true), /sidechaincompress/);
  assert.doesNotMatch(M.filtroDeMusica({ volumen: 0.15, bajarAlHablar: true }, 30, false), /amix/);
});

function hayFfmpeg() { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } }

/** Volumen medio (dB) de una banda de frecuencias en un tramo de segundos. */
function volumenEn(ruta, desde, hasta, banda) {
  const filtro = `atrim=${desde}:${hasta},${banda},volumedetect`;
  const r = require('node:child_process').spawnSync('ffmpeg', ['-v', 'info', '-i', ruta, '-af', filtro, '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /mean_volume:\s*(-?[\d.]+) dB/.exec(r.stderr || '');
  return m ? Number(m[1]) : -999;
}
const VOZ = 'bandpass=f=1000:width_type=h:w=200';
const MUS = 'bandpass=f=300:width_type=h:w=100';

test('mezcla real: la voz intacta, la música suena y se aparta cuando hay voz', async (t) => {
  if (!hayFfmpeg()) return t.skip('no hay ffmpeg');
  let esbuild;
  try { esbuild = require('esbuild'); } catch { return t.skip('no hay esbuild'); }
  const js = path.join(dir, 'musica-export.cjs');
  esbuild.buildSync({ entryPoints: [path.join(raiz, 'src/main/musica-export.ts')], bundle: true, platform: 'node',
    format: 'cjs', outfile: js, logLevel: 'silent' });
  const X = require(js);

  // Video de 10 s con «voz» de 1000 Hz solo de 0-4 s y de 6-10 s (silencio de 4 a 6).
  const base = path.join(dir, 'base.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=gray:s=320x568:r=30:d=10',
    '-f', 'lavfi', '-i', 'sine=f=1000:d=10', '-filter_complex', "[1:a]volume='if(between(t,4,6),0,1)':eval=frame[a]",
    '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', base]);
  // «Música» de 3 s (más corta que el vídeo: tiene que repetirse).
  const musica = path.join(dir, 'fondo.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=300:d=3', musica]);

  const hashImagen = (f) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:v', '-f', 'md5', '-c', 'copy', '-']).toString().trim();
  const durar = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());

  const vozAntes = volumenEn(base, 1, 3, VOZ);
  const imagenAntes = hashImagen(base);

  for (const bajar of [false, true]) {
    const v = path.join(dir, 'v-' + bajar + '.mp4');
    fs.copyFileSync(base, v);
    const r = await X.mezclarMusica({ entrada: v, musica: { ruta: musica, nombre: 'fondo.wav', duracion: 3, volumen: 0.5, bajarAlHablar: bajar } });
    assert.ok(r.ok, r.motivo);
    assert.ok(Math.abs(durar(v) - durar(base)) < 0.1, 'la duración cambió');
    assert.strictEqual(hashImagen(v), imagenAntes, 'la imagen cambió');
    const voz = volumenEn(v, 1, 3, VOZ);
    const musHablando = volumenEn(v, 1, 3, MUS);
    const musCallado = volumenEn(v, 4.3, 5.7, MUS);
    const musFinal = volumenEn(v, 7, 8, MUS); // ya en la tercera vuelta del bucle
    console.log(`   bajar=${bajar}: voz ${vozAntes} -> ${voz} dB | música hablando ${musHablando} dB, en silencio ${musCallado} dB, segundo 7-8 ${musFinal} dB`);
    assert.ok(Math.abs(voz - vozAntes) < 1.5, 'la voz cambió de volumen');
    assert.ok(musCallado > -40, 'no se oye la música');
    assert.ok(musFinal > -60, 'la música no se repite hasta el final');
    if (bajar) assert.ok(musCallado - musHablando > 4, 'con «baja cuando hablas» la música no se aparta de la voz');
    else assert.ok(Math.abs(musCallado - musHablando) < 3, 'sin «baja cuando hablas» la música no debería cambiar');
  }
});
