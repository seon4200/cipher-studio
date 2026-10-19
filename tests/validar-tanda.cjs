// VALIDADOR DE TANDAS: cada codigo de error se prueba con una tanda sintetica rota a proposito.
//
// El validador existe porque la puerta de Cipher (`readiness.ts`) comprueba el motor y no cada
// plantilla. Estas pruebas fijan lo que SI atrapa, y que lo atrapa por la razon correcta: los
// fallos de abajo no son hipoteticos, son los que se midieron en las 40 plantillas instaladas
// (P35 mostraba "BROWN" y un texto de otro tema; R03 pisaba su "≠"; fitModes ausente en los P).

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

let temp, v;
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const ENGINE = 'const q = scene; draw(q.title, q.texts, q.labels);';
// El fondo negro comun de Cipher: el repo lo trae en la tanda 001. Las tandas de prueba lo usan tal cual.
const FONDO = path.join(__dirname, '../plantillas/tanda-001/packages/r29-r48/assets/fondo-negro.png');

before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-validar-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/validar-tanda.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'v.cjs') });
  v = require(path.join(temp, 'v.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

/** Construye una tanda R valida y deja modificarla antes de escribirla. */
async function tanda(nombre, retoque = () => {}) {
  const raiz = path.join(temp, nombre);
  const motor = ENGINE;
  const d = {
    motor,
    packageJson: { name: 'x', dependencies: { '@napi-rs/canvas': '0.1.100' } },
    base: { schemaVersion: 1, background: 'assets/fondo.png' }, fondoBytes: null,
    escena: { id: 'R90', name: 'Prueba', family: 'f', duration: 3, title: ['uno', 'dos'], accent: '#fff',
      texts: { UNO: 'ETIQUETA 1', '≠': '≠' }, images: { foto: 'assets/h1.png' }, fit: { foto: 'cover' } },
    entrada: null, assets: ['assets/fondo.png', 'assets/h1.png'], paquete: 'r90-r91',
  };
  d.entrada = () => ({
    id: 'R90', name: 'Prueba', description: 'Explicar algo de prueba apoyado en una foto.',
    enabled: true, selectionEligible: true, tags: ['prueba', 'foto', 'explicar', 'concepto'],
    format: { width: 1080, height: 1920, fps: 30, aspectRatio: '9:16' },
    duration: { defaultSeconds: 3, supportedByFillerSeconds: [1, 15] },
    implementation: { package: 'packages/' + d.paquete, engine: `packages/${d.paquete}/scene.js`, engineSHA256: sha(d.motor),
      renderer: `packages/${d.paquete}/render.cjs`, preset: 'presets/R90.json', configContract: 'r-scenes' },
    editableFields: [{ path: 'title', type: 'string[]', count: 2, maxCharsPerItem: 55 }, { path: 'accent', type: 'hex-color' },
      { path: 'texts.UNO', type: 'string', maxChars: 28 }],
    imageSlots: [{ path: 'images.foto', kind: 'photo', required: true, fitModes: ['cover'], bindingKey: 'foto', role: 'x' }],
    fixedElements: [],
  });
  d.salto = { baseR: false };
  retoque(d);
  const pkg = path.join(raiz, 'packages', d.paquete);
  await fs.mkdir(path.join(pkg, 'assets'), { recursive: true });
  await fs.mkdir(path.join(raiz, 'presets'), { recursive: true });
  await fs.mkdir(path.join(raiz, 'metadata'), { recursive: true });
  await fs.writeFile(path.join(pkg, 'scene.js'), d.motor);
  await fs.writeFile(path.join(pkg, 'render.cjs'), '// render');
  await fs.writeFile(path.join(pkg, 'package.json'), JSON.stringify(d.packageJson));
  if (!d.salto.baseR) await fs.writeFile(path.join(pkg, 'config-marca-blanca.json'), JSON.stringify(d.base));
  const fondo = d.fondoBytes ?? await fs.readFile(FONDO);
  for (const a of d.assets) await fs.writeFile(path.join(pkg, a), a === 'assets/fondo.png' ? fondo : 'x');
  await fs.writeFile(path.join(raiz, 'presets', 'R90.json'), JSON.stringify({ schemaVersion: 1, scenes: [d.escena] }));
  const entrada = d.entrada();
  if (d.retocarEntrada) d.retocarEntrada(entrada);
  await fs.writeFile(path.join(raiz, 'metadata', 'indice-plantillas.json'), JSON.stringify({ templates: [entrada] }));
  return { raiz, entradas: [entrada] };
}
const codigos = (h, nivel) => h.filter(x => !nivel || x.nivel === nivel).map(x => x.codigo);
const validar = async (t, op) => v.validarEstatico(t.raiz, t.entradas, op);

test('una plantilla R bien hecha no tiene errores', async () => {
  const t = await tanda('ok');
  const h = await validar(t);
  assert.deepEqual(codigos(h, 'error'), []);
  assert.deepEqual(codigos(h, 'aviso'), []);
});

test('hash del motor, canvas y asset: lo que la puerta de Cipher tambien exige', async () => {
  const t1 = await tanda('hash', d => { d.retocarEntrada = e => { e.implementation.engineSHA256 = 'a'.repeat(64); }; });
  assert.ok(codigos(await validar(t1), 'error').includes('HASH_MOTOR'));
  const t2 = await tanda('canvas', d => { d.packageJson.dependencies['@napi-rs/canvas'] = '^0.1.100'; });
  assert.ok(codigos(await validar(t2), 'error').includes('PAQUETE_SIN_CANVAS'));
  const t3 = await tanda('asset', d => { d.assets = ['assets/fondo.png']; });
  assert.ok(codigos(await validar(t3), 'error').includes('ASSET_AUSENTE'));
});

test('el fondo debe ser el fondo negro comun: ausente o distinto es un error', async () => {
  // Es un requisito de aspecto: una tanda con otro fondo no casa con el resto del catalogo.
  const otro = await tanda('fondo-otro', d => { d.fondoBytes = Buffer.from('otro fondo'); });
  const h = (await validar(otro)).find(x => x.codigo === 'FONDO_DISTINTO');
  assert.ok(h && /fondo negro común/.test(h.mensaje));
  const sinDeclarar = await tanda('fondo-sin', d => { delete d.base.background; });
  assert.ok(codigos(await validar(sinDeclarar), 'error').includes('FONDO_AUSENTE'));
  const inexistente = await tanda('fondo-falta', d => { d.base.background = 'assets/no-existe.png'; });
  assert.ok(codigos(await validar(inexistente), 'error').includes('FONDO_AUSENTE'));
  // El de verdad (mismo fichero que r01-r28) pasa.
  assert.deepEqual(codigos(await validar(await tanda('fondo-bueno')), 'error'), []);
});

test('un paquete R sin config-marca-blanca.json se atrapa (createTestConfig lo lee del paquete)', async () => {
  const t = await tanda('sinbase', d => { d.salto.baseR = true; });
  assert.ok(codigos(await validar(t), 'error').includes('BASE_R_AUSENTE'));
});

test('un paquete con nombre nuevo es valido: el contrato sale de configContract, no de la carpeta', async () => {
  const t = await tanda('nombre-nuevo', d => { d.paquete = 'r200-r230'; });
  assert.deepEqual(codigos(await validar(t), 'error'), []);
  const malo = await tanda('contrato-malo', d => { d.retocarEntrada = e => { e.implementation.configContract = 'otra-cosa'; }; });
  assert.ok(codigos(await validar(malo), 'error').includes('CONTRATO_NO_RECONOCIDO'));
});

test('texts: una palabra real como valor por defecto es un error; marcadores y simbolos no', async () => {
  const t = await tanda('texts', d => { d.escena.texts = { UNO: 'ETIQUETA 1', '≠': '≠', DOS: 'Hola mundo' }; });
  const h = (await validar(t)).filter(x => x.codigo === 'TEXTS_VALOR_REAL');
  assert.equal(h.length, 1);
  assert.match(h[0].mensaje, /Hola mundo/);
});

test('texto que el motor dibuja y Cipher no escribe: error; si el motor no lo lee, es metadato', async () => {
  // El motor lee `subtitle` -> sale siempre el texto del ejemplo (el fallo de P35 con `body`).
  const dibujado = await tanda('dibujado', d => {
    d.motor = ENGINE + ' draw(q.subtitle);'; d.escena.subtitle = 'Un texto de ejemplo visible';
  });
  assert.ok(codigos(await validar(dibujado), 'error').includes('TEXTO_NO_ESCRITO'));
  // `topic` esta en el preset pero ningun motor lo referencia -> no se dibuja -> no molesta.
  const meta = await tanda('meta', d => { d.escena.topic = 'Cómo crece una planta'; });
  assert.deepEqual(codigos(await validar(meta), 'error'), []);
  // Declarado como elemento fijo del diseno: aviso informativo, no error.
  const fijo = await tanda('fijo', d => {
    d.motor = ENGINE + ' draw(q.pie);'; d.escena.pie = 'Un pie propio del diseño';
    d.retocarEntrada = e => { e.fixedElements = ['Pie fijo: Un pie propio del diseño']; };
  });
  const h = await validar(fijo);
  assert.deepEqual(codigos(h, 'error'), []);
  assert.ok(codigos(h, 'aviso').includes('TEXTO_FIJO'));
});

test('huecos: la prueba de escritura es la funcion REAL de Cipher', async () => {
  // El indice declara un hueco que el preset no tiene -> Cipher no lo crea y no daria error.
  const t = await tanda('hueco-fantasma', d => {
    d.retocarEntrada = e => { e.imageSlots.push({ path: 'images.otra', kind: 'photo', required: true, fitModes: ['cover'] }); };
  });
  assert.ok(codigos(await validar(t), 'error').includes('HUECO_NO_ESCRIBIBLE'));
  // El preset trae una imagen sin hueco declarado -> la del ejemplo no se puede sustituir.
  const sin = await tanda('sin-hueco', d => { d.escena.images.extra = 'assets/h1.png'; });
  const h = (await validar(sin)).find(x => x.codigo === 'IMAGEN_SIN_HUECO');
  assert.ok(h && /images\.extra/.test(h.mensaje));
});

test('huecos: kind y fitModes; cutout y fitModes ausente solo avisan', async () => {
  const kind = await tanda('kind', d => { d.retocarEntrada = e => { e.imageSlots[0].kind = 'retrato'; }; });
  assert.ok(codigos(await validar(kind), 'error').includes('HUECO_KIND'));
  const cut = await tanda('cutout', d => { d.retocarEntrada = e => { e.imageSlots[0].kind = 'cutout'; }; });
  const hc = await validar(cut);
  assert.deepEqual(codigos(hc, 'error'), []);
  assert.ok(codigos(hc, 'aviso').includes('HUECO_CUTOUT'));
  const sinFit = await tanda('sinfit', d => { d.retocarEntrada = e => { delete e.imageSlots[0].fitModes; }; });
  const hf = await validar(sinFit);
  assert.deepEqual(codigos(hf, 'error'), []);                  // los 29 huecos P instalados no lo traen
  assert.ok(codigos(hf, 'aviso').includes('HUECO_FIT_AUSENTE'));
  const fitMalo = await tanda('fitmalo', d => { d.retocarEntrada = e => { e.imageSlots[0].fitModes = ['estirar']; }; });
  assert.ok(codigos(await validar(fitMalo), 'error').includes('HUECO_FIT'));
});

test('catalogo: ids y descripciones repetidos frente a lo ya instalado', async () => {
  const t = await tanda('repetida');
  const catalogo = [{ id: 'R90', description: 'otra' }, { id: 'R01', description: 'Explicar algo de prueba apoyado en una foto.' }];
  const c = codigos(await validar(t, { catalogo }), 'error');
  assert.ok(c.includes('ID_YA_INSTALADO'));
  assert.ok(c.includes('DESCRIPCION_REPETIDA'));
  const solo = await tanda('repetida-en-tanda');
  const dos = [solo.entradas[0], { ...solo.entradas[0] }];          // el mismo id dos veces
  assert.ok(codigos(await v.validarEstatico(solo.raiz, dos), 'error').includes('ID_DUPLICADO'));
  const otroId = [solo.entradas[0], { ...solo.entradas[0], id: 'R91' }];   // otro id, misma descripcion
  assert.ok(codigos(await v.validarEstatico(solo.raiz, otroId), 'error').includes('DESCRIPCION_REPETIDA'));
});

test('avisos de catalogo: tags pocos, descripcion larga y plantilla de datos', async () => {
  const t = await tanda('avisos', d => {
    d.retocarEntrada = e => {
      e.tags = ['uno']; e.description = 'x'.repeat(150);
      e.editableFields.push({ path: 'values', type: 'number[]' });
    };
  });
  const a = codigos(await validar(t), 'aviso');
  for (const c of ['TAGS_POCOS', 'DESCRIPCION_LARGA', 'VALORES_NO_OFRECIDA']) assert.ok(a.includes(c), c);
});

test('el ejecutable empaquetado devuelve 0 sin errores y 1 con errores', async () => {
  const bundle = path.join(temp, 'cli.cjs');
  require(path.join(__dirname, '../scripts/empaquetar-validador.cjs')).empaquetar(bundle);
  const ok = await tanda('cli-ok');
  const r0 = spawnSync(process.execPath, [bundle, ok.raiz, '--sin-render', '--salida', path.join(temp, 'sal-ok')], { encoding: 'utf8' });
  assert.equal(r0.status, 0, r0.stdout + r0.stderr);
  assert.ok((await fs.stat(path.join(temp, 'sal-ok', 'informe.json'))).isFile());
  const mal = await tanda('cli-mal', d => { d.packageJson.dependencies['@napi-rs/canvas'] = '^0.1.100'; });
  const r1 = spawnSync(process.execPath, [bundle, mal.raiz, '--sin-render', '--salida', path.join(temp, 'sal-mal')], { encoding: 'utf8' });
  assert.equal(r1.status, 1);
  assert.match(r1.stdout, /NO ENTREGAR/);
  const r2 = spawnSync(process.execPath, [bundle, path.join(temp, 'no-existe')], { encoding: 'utf8' });
  assert.equal(r2.status, 2);
});

test('el validador empaquetado en scripts/ NO esta atrasado respecto al codigo', async () => {
  // Lleva dentro createTestConfig/renderOne/fijarEnHueco: si demo.ts cambia y nadie lo regenera,
  // Codex validaria contra una version vieja del pipeline. Se regenera con:
  //   node scripts/empaquetar-validador.cjs
  const fresco = path.join(temp, 'fresco.cjs');
  require(path.join(__dirname, '../scripts/empaquetar-validador.cjs')).empaquetar(fresco);
  const commiteado = await fs.readFile(path.join(__dirname, '../scripts/validar-tanda-plantillas.cjs'), 'utf8');
  const nuevo = await fs.readFile(fresco, 'utf8');
  assert.equal(commiteado.replace(/\r\n/g, '\n'), nuevo.replace(/\r\n/g, '\n'),
    'scripts/validar-tanda-plantillas.cjs esta desactualizado: ejecute `node scripts/empaquetar-validador.cjs`');
});
