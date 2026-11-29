// node --test tests/detective-formato.cjs
// Crear IA → Detective en vertical (20-11-2026): la app le pide `--formato=vertical` al motor solo cuando toca.
// El motor de verdad no se lanza: se pone uno de mentira que apunta lo que recibió (no busca ni gasta nada).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// `visuals/detective` importa `electron`: fuera de la app se le da uno de mentira.
const Module = require('node:module');
const cargar = Module._load;
const antes = process.env.DETECTIVE_DIR;
let temp, D, voz;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher detective formato '));   // con espacios, como la carpeta de John
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/detective.ts')], bundle: true, platform: 'node', format: 'cjs',
    external: ['electron'], outfile: path.join(temp, 'd.cjs') });
  const falso = { app: { getAppPath: () => path.join(__dirname, '..') } };     // la carpeta de la app: de ahí sale el .env
  Module._load = function (pedido, ...resto) { return pedido === 'electron' ? falso : cargar.call(this, pedido, ...resto); };
  D = require(path.join(temp, 'd.cjs'));
  // el motor de mentira: guarda sus argumentos y deja un resultado con una escena
  const motor = path.join(temp, 'motor');
  fs.mkdirSync(motor);
  fs.writeFileSync(path.join(motor, 'crear.py'), [
    'import sys, json, os',
    "proy = next(a.split('=', 1)[1] for a in sys.argv if a.startswith('--proyecto='))",
    "json.dump(sys.argv[1:], open(os.path.join(proy, 'argumentos.json'), 'w', encoding='utf-8'))",
    "json.dump({'escenas': [{'id': 'S01', 'ruta': 'x.mp4', 'inicio': 0, 'duracion': 1, 'receta': 'frase', 'texto': 'hola'}], 'audio': 'm.m4a', 'duracion': 1,",
    "           'protagonista': '', 'piezas': 0, 'sin_material': [], 'fotos_de_prensa': []}, open(os.path.join(proy, 'resultado.json'), 'w', encoding='utf-8'))",
    "print('PASO 6/6: listo')",
  ].join('\n'));
  process.env.DETECTIVE_DIR = motor;
  voz = path.join(temp, 'voz.wav');
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '1', voz]);
});
after(() => {
  Module._load = cargar;
  if (antes === undefined) delete process.env.DETECTIVE_DIR; else process.env.DETECTIVE_DIR = antes;
  fs.rmSync(temp, { recursive: true, force: true });
});

test('los argumentos de crear.py: sin formato sale como siempre; en vertical lleva --formato=vertical', () => {
  const a = D.argumentosDeCrear('C:/cod', 'C:/p/detective', 'C:/.env');
  assert.deepEqual(a.slice(2), ['--proyecto=C:/p/detective', '--env=C:/.env']);
  assert.equal(a.some(x => x.startsWith('--formato=')), false);
  assert.deepEqual(D.argumentosDeCrear('C:/cod', 'C:/p/detective', 'C:/.env', false).slice(2), a.slice(2));
  assert.equal(D.argumentosDeCrear('C:/cod', 'C:/p/detective', 'C:/.env', true).at(-1), '--formato=vertical');
});

const segmentos = [{ start: 0, end: 1, text: 'hola mundo', words: [{ word: 'hola', start: 0, end: 0.4 }, { word: 'mundo', start: 0.5, end: 0.9 }] }];
for (const vertical of [true, false, undefined]) {
  test(`crearDetective (${vertical === undefined ? 'sin decir formato' : vertical ? 'vertical' : 'horizontal'}) llega al motor con el formato que toca`, { skip: !fs.existsSync(path.join(__dirname, '../.env')) && 'sin .env' }, async () => {
    const proyecto = path.join(temp, 'proyecto ' + String(vertical));
    fs.mkdirSync(proyecto);
    const r = await D.crearDetective({ projectPath: proyecto, vozPath: voz, segmentos, guion: 'hola mundo', avisar: () => {}, ...(vertical === undefined ? {} : { vertical }) });
    assert.equal(r.ok, true, r.motivo);
    const args = JSON.parse(fs.readFileSync(path.join(proyecto, 'detective', 'argumentos.json'), 'utf8'));
    assert.equal(args.includes('--formato=vertical'), vertical === true);
    assert.equal(args.some(a => a.startsWith('--proyecto=')), true);
  });
}
