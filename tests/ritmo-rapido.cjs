// EL RITMO RÁPIDO DEL STOCK. Ver src/main/visuals/ritmo-rapido.ts.
//
// Lo que se fija: dónde se corta dentro de un clip (cada ~0,8 s, en la palabra, sin trozos de menos
// de medio segundo), que un clip corto no se toca, que se puede apagar, y -- lo que protege el export --
// que el clip partido conserva EXACTAMENTE sus fotogramas y su tamaño.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

let temp, ritmo;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ritmo-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/ritmo-rapido.ts')], bundle: true, platform: 'node',
    format: 'cjs', external: ['electron'], outfile: path.join(temp, 'r.cjs') });
  ritmo = require(path.join(temp, 'r.cjs'));
});
after(() => { fs.rmSync(temp, { recursive: true, force: true }); });

test('rápido por defecto; se apaga desde el proyecto o desde el entorno', () => {
  assert.equal(ritmo.ritmoDeStock(undefined, {}), 'rapido');
  assert.equal(ritmo.ritmoDeStock('normal', {}), 'normal');
  assert.equal(ritmo.ritmoDeStock(undefined, { CIPHER_RITMO_STOCK: '0' }), 'normal');
});

test('se corta cada ~0,8 s y nunca queda un trozo de menos de medio segundo', () => {
  const m = ritmo.marcasDeRitmo(10, 72, []);          // 2,4 s sin palabras
  assert.deepEqual(m, [0, 24, 48, 72]);
  for (let i = 1; i < m.length; i++) assert.ok(m[i] - m[i - 1] >= 15, 'trozo de ' + (m[i] - m[i - 1]) + ' fotogramas');
});

test('el corte se va a la palabra cercana', () => {
  const m = ritmo.marcasDeRitmo(10, 72, [10.9, 11.55]);   // palabras a 0,9 s y 1,55 s del inicio
  assert.equal(m[1], 27, 'el primer corte cae en la palabra de 0,9 s, no en 0,8');
  assert.equal(m[m.length - 1], 72);
});

test('un clip de menos de un segundo no se parte', () => {
  assert.deepEqual(ritmo.marcasDeRitmo(0, 28, [0.4]), [0, 28]);
});

test('el zoom es suave: un solo acercamiento continuo, centrado, con perspective (no zoompan, que tiembla)', () => {
  const f = ritmo.filtroZoomSuave(72);
  assert.match(f, /^perspective=/);
  assert.ok(!/zoompan|split|concat|trim/.test(f), 'sin cortes por dentro ni zoompan');
  assert.match(f, /eval=frame/);
  assert.match(f, /in\/71/, 'el zoom avanza con el fotograma, de 0 al último');
  assert.deepEqual([...ritmo.ZOOM_SUAVE], [1, 1.2], 'empieza en el plano entero');
});

const ffmpeg = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']).status === 0;
test('el clip con zoom suave conserva sus fotogramas y su tamaño', { skip: !ffmpeg, timeout: 120000 }, async () => {
  const clip = path.join(temp, 'stock.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30', '-frames:v', '71', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clip]);
  const antes = fs.readFileSync(clip);
  const r = await ritmo.aplicarRitmoRapido({ fichero: clip, frames: 71, inicioSeg: 4.2, palabras: [5.05, 5.9], giro: 2 });
  assert.equal(r.cortes, 1);
  assert.match(r.sha256, /^[0-9a-f]{64}$/);
  assert.notDeepEqual(fs.readFileSync(clip), antes, 'el fichero cambió');
  const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames', '-of', 'json', clip]).toString()).streams[0];
  assert.deepEqual([Number(p.nb_frames), p.width, p.height], [71, 1080, 1920]);
  assert.ok(!fs.existsSync(clip + '.ritmo.part.mp4'), 'no deja el fichero parcial');
  // Un clip de menos de medio segundo: no se toca y devuelve null.
  const corto = path.join(temp, 'corto.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30', '-frames:v', '10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', corto]);
  const igual = fs.readFileSync(corto);
  assert.equal(await ritmo.aplicarRitmoRapido({ fichero: corto, frames: 10, inicioSeg: 0, palabras: [] }), null);
  assert.deepEqual(fs.readFileSync(corto), igual);
});
