// node --test tests/sonidos-export.cjs
// La pasada de sonidos del export: un vídeo del estilo Detective (Crear IA) ya trae los suyos y no se le ponen otros.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// `sonidos-export` importa `visuals/detective`, que importa `electron`: fuera de la app se le da uno de mentira.
const Module = require('node:module');
const cargar = Module._load;
let temp, S;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher sonidos export '));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/sonidos-export.ts')], bundle: true, platform: 'node', format: 'cjs',
    external: ['electron'], outfile: path.join(temp, 's.cjs') });
  Module._load = function (pedido, ...resto) { return pedido === 'electron' ? { app: {} } : cargar.call(this, pedido, ...resto); };
  S = require(path.join(temp, 's.cjs'));
});
after(() => { Module._load = cargar; fs.rmSync(temp, { recursive: true, force: true }); });

const escena = n => ({ id: `detective-1795000000000-S0${n}`, type: 'video', path: `C:/x/S0${n}.mp4`, startSeconds: n, durationSeconds: 1 });

test('la pista «Voz + sonidos (Detective)» dice que el vídeo ya trae sus sonidos', () => {
  assert.equal(S.yaTraeSonidos([escena(1), escena(2), { id: 'detective-1795000000000-audio', type: 'audio', path: 'C:/x/mezcla.m4a' }]), true);
});

test('un montaje normal no los trae: ni con la voz suelta, ni con escenas Detective sin su pista, ni vacío', () => {
  assert.equal(S.yaTraeSonidos([{ id: 'timeline-voice-1-abc', type: 'audio', path: 'C:/x/voz.mp3' }, { id: 'clip-1', type: 'video', category: 'motion', resourceId: 'motion:detective-tablero@0' }]), false);
  assert.equal(S.yaTraeSonidos([escena(1), escena(2)]), false);
  assert.equal(S.yaTraeSonidos([{ id: 'detective-1795000000000-audio', type: 'video' }]), false);
  assert.equal(S.yaTraeSonidos([]), false);
  assert.equal(S.yaTraeSonidos(undefined), false);
});

test('con esa pista la pasada no toca el vídeo exportado y no se da por fallo', async () => {
  const video = path.join(temp, 'exportado.mp4');
  fs.writeFileSync(video, 'contenido del video');
  const r = await S.ponerSonidos({ entrada: video, projectPath: temp, clips: [escena(1), { id: 'detective-1-audio', type: 'audio' }], conMusica: false });
  assert.equal(r.ok, true);
  assert.match(r.motivo, /ya trae sus sonidos/);
  assert.equal(fs.readFileSync(video, 'utf8'), 'contenido del video');
  assert.equal(fs.existsSync(path.join(temp, 'sonidos')), false);
});
