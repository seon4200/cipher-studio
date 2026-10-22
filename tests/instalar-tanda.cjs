// INSTALADOR DE TANDAS: la red de seguridad se prueba con una biblioteca sintetica.
//
// Lo que importa no es el camino feliz sino lo que NO puede pasar: que una tanda invalida cambie
// algo, que una instalacion a medias deje restos o pise la version activa, o que la puerta de
// Cipher (todo-o-nada) quede rota sin que el puntero vuelva atras. Las pruebas usan `node` como
// falso ffmpeg y un `humo` inyectado; la puerta de preparacion es la REAL (`readiness.ts`).

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const FONDO = path.join(__dirname, '../plantillas/tanda-001/packages/r29-r48/assets/fondo-negro.png');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const json = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const existe = async f => !!(await fs.stat(f).catch(() => null));
let temp, inst, contador = 0;

before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-instalar-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/instalar-tanda.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'i.cjs') });
  inst = require(path.join(temp, 'i.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

/** Un paquete R minimo y valido: motor, render, base con el fondo comun, assets y preset. */
async function paqueteR(raiz, paquete, ids) {
  const pkg = path.join(raiz, 'packages', paquete);
  await fs.mkdir(path.join(pkg, 'assets'), { recursive: true });
  const motor = `// motor ${paquete}\nconst q = scene; draw(q.title, q.labels);\n`;
  await fs.writeFile(path.join(pkg, 'scene.js'), motor);
  await fs.writeFile(path.join(pkg, 'render.cjs'), '// render');
  await fs.writeFile(path.join(pkg, 'package.json'), JSON.stringify({ dependencies: { '@napi-rs/canvas': '0.1.100' } }));
  await fs.writeFile(path.join(pkg, 'config-marca-blanca.json'), JSON.stringify({ schemaVersion: 1, background: 'assets/fondo-negro.png', scenes: [] }));
  await fs.copyFile(FONDO, path.join(pkg, 'assets', 'fondo-negro.png'));
  await fs.mkdir(path.join(raiz, 'presets'), { recursive: true });
  const entradas = [];
  for (const id of ids) {
    await fs.writeFile(path.join(raiz, 'presets', id + '.json'), JSON.stringify({ schemaVersion: 1, scenes: [{ id, duration: 3, title: ['a', 'b'], labels: ['x', 'y'] }] }));
    entradas.push({ id, name: 'Plantilla ' + id, enabled: true, selectionEligible: true, family: 'f-' + id,
      description: 'Descripción única de la plantilla ' + id + '.', tags: ['uno', 'dos', 'tres', 'cuatro'],
      format: { width: 1080, height: 1920, fps: 30, aspectRatio: '9:16' }, duration: { defaultSeconds: 3, supportedByFillerSeconds: [1, 15] },
      implementation: { package: 'packages/' + paquete, engine: `packages/${paquete}/scene.js`, engineSHA256: sha(motor), renderer: `packages/${paquete}/render.cjs`,
        preset: `presets/${id}.json`, configContract: 'r-scenes' },
      editableFields: [{ path: 'title', type: 'string[]', count: 2, maxCharsPerItem: 55 }, { path: 'labels', type: 'string[]', count: 2, maxCharsPerItem: 14 }],
      imageSlots: [], fixedElements: [] });
  }
  return entradas;
}

/** Una biblioteca con una version instalada (R01-R02) y una tanda nueva lista para instalar. */
async function escenario(nombre, { idsTanda = ['R30', 'R31'], paqueteTanda = 'r30-r31' } = {}) {
  const userData = path.join(temp, nombre + '-' + (++contador), 'userdata');
  const lib = path.join(userData, 'visuals-library');
  const actual = path.join(lib, 'versions', 'templates-2026-01-01.1');
  await fs.mkdir(path.join(actual, 'metadata'), { recursive: true });
  const entradas = await paqueteR(actual, 'r01-r02', ['R01', 'R02']);
  // `externas/` con basura de pruebas anteriores: NO debe pasar a la version nueva.
  await fs.mkdir(path.join(actual, 'packages', 'r01-r02', 'externas'), { recursive: true });
  await fs.writeFile(path.join(actual, 'packages', 'r01-r02', 'externas', 'foto-vieja.jpg'), 'basura');
  await fs.mkdir(path.join(actual, 'node_modules', '@napi-rs', 'canvas'), { recursive: true });
  await fs.writeFile(path.join(actual, 'node_modules', '@napi-rs', 'canvas', 'package.json'), JSON.stringify({ version: '0.1.100' }));
  await fs.writeFile(path.join(actual, 'metadata', 'indice-plantillas.json'), JSON.stringify({ catalogVersion: '2026-01-01.1', counts: { entries: 2 }, selectionRules: ['r'], templates: entradas }));
  const ffmpeg = process.execPath;                                  // un fichero que existe: la puerta de Cipher solo comprueba eso
  await fs.writeFile(path.join(actual, 'install-report.json'), JSON.stringify({ ffmpegPath: ffmpeg, runtimeDependencyVersion: '0.1.100',
    contractSmokeTests: [{ contract: 'r-scenes:r01-r02', passed: true, durationMs: 1 }] }));
  await fs.writeFile(path.join(lib, 'active-resources.json'), JSON.stringify({ schemaVersion: 1, resourcesVersion: 'r1', resourcesPath: 'versions/resources-r1',
    resourceCount: 309, templateVersion: '2026-01-01.1', templatePath: 'versions/templates-2026-01-01.1', activatedAt: '2026-01-01T00:00:00Z' }));
  const tanda = path.join(temp, nombre + '-' + contador, 'tanda');
  await fs.mkdir(path.join(tanda, 'metadata'), { recursive: true });
  const nuevas = await paqueteR(tanda, paqueteTanda, idsTanda);
  await fs.writeFile(path.join(tanda, 'metadata', 'indice-plantillas.json'), JSON.stringify({ templates: nuevas }));
  return { userData, lib, actual, tanda };
}
const humoOk = async ctx => ({ passed: true, durationMs: 5, width: 1080, height: 1920, fps: 30, frames: 90, previewPath: 'p.jpg', outputPath: 'c.mp4', ctx: undefined });
const sinFfmpeg = async () => true;                                  // el entorno no se comprueba: el humo y la validacion estan inyectados
const opciones = (e, extra = {}) => ({ tanda: e.tanda, userData: e.userData, dependencias: { validarRender: false, humo: humoOk, ffmpegDisponible: sinFfmpeg }, ...extra });
const punteroDe = async e => (await json(path.join(e.lib, 'active-resources.json'))).templateVersion;

test('instala la tanda como version NUEVA, la activa y la puerta de Cipher queda en 4/4', async () => {
  const e = await escenario('ok');
  const r = await inst.instalarTanda(opciones(e, { version: '2026-02-02.1' }));
  assert.equal(r.activada, true);
  assert.deepEqual(r.preparacion, { metadataCount: 4, renderReadyCount: 4 });
  assert.equal(await punteroDe(e), '2026-02-02.1');
  const indice = await json(path.join(e.lib, 'versions', 'templates-2026-02-02.1', 'metadata', 'indice-plantillas.json'));
  assert.deepEqual(indice.templates.map(t => t.id), ['R01', 'R02', 'R30', 'R31']);       // las de siempre, mas las nuevas
  assert.equal(indice.tandasInstaladas[0].version, '2026-02-02.1');
  const informe = await json(path.join(e.lib, 'versions', 'templates-2026-02-02.1', 'install-report.json'));
  assert.deepEqual(informe.contractSmokeTests.map(p => p.contract).sort(), ['r-scenes:r01-r02', 'r-scenes:r30-r31']);   // una prueba por paquete
  assert.equal(informe.activated, true);
});

test('el puntero conserva el resto de sus campos y la version anterior queda intacta', async () => {
  const e = await escenario('intacta');
  const antes = await fs.readFile(path.join(e.actual, 'metadata', 'indice-plantillas.json'), 'utf8');
  await inst.instalarTanda(opciones(e, { version: '2026-02-02.1' }));
  const p = await json(path.join(e.lib, 'active-resources.json'));
  assert.equal(p.resourceCount, 309);                                 // no se pierde lo que no es de plantillas
  assert.equal(p.resourcesVersion, 'r1');
  assert.equal(await fs.readFile(path.join(e.actual, 'metadata', 'indice-plantillas.json'), 'utf8'), antes);
  assert.equal(await existe(path.join(e.lib, 'active-resources.previous.json')), true);
});

test('las carpetas externas/ no se arrastran: la version nueva empieza con ellas vacias', async () => {
  const e = await escenario('externas');
  await inst.instalarTanda(opciones(e, { version: '2026-02-02.1' }));
  const nueva = path.join(e.lib, 'versions', 'templates-2026-02-02.1', 'packages');
  assert.deepEqual(await fs.readdir(path.join(nueva, 'r01-r02', 'externas')), []);
  assert.deepEqual(await fs.readdir(path.join(nueva, 'r30-r31', 'externas')), []);     // y existe, que el pipeline escribe ahi
  assert.deepEqual(await fs.readdir(path.join(e.actual, 'packages', 'r01-r02', 'externas')), ['foto-vieja.jpg']);   // la vieja no se toca
});

test('una tanda con errores NO cambia nada: ni version nueva, ni restos, ni puntero', async () => {
  const e = await escenario('invalida');
  await fs.writeFile(path.join(e.tanda, 'packages', 'r30-r31', 'package.json'), JSON.stringify({ dependencies: { '@napi-rs/canvas': '^0.1.100' } }));
  await assert.rejects(inst.instalarTanda(opciones(e)), err => err.codigo === 'TANDA_NO_VALIDA' && err.detalle.some(d => /PAQUETE_SIN_CANVAS/.test(d)));
  assert.deepEqual((await fs.readdir(path.join(e.lib, 'versions'))).sort(), ['templates-2026-01-01.1']);   // ni version ni .instalando
  assert.equal(await punteroDe(e), '2026-01-01.1');
});

test('una prueba de contrato fallida aborta sin dejar la carpeta de trabajo ni activar', async () => {
  const e = await escenario('humo-falla');
  const humoMalo = async () => ({ passed: false, durationMs: 1, width: null, height: null, fps: null, frames: null, previewPath: '', outputPath: '', error: 'el motor no arranca' });
  await assert.rejects(inst.instalarTanda({ ...opciones(e), dependencias: { validarRender: false, humo: humoMalo, ffmpegDisponible: sinFfmpeg } }),
    err => err.codigo === 'PRUEBA_DE_CONTRATO' && /no arranca/.test(err.detalle.join()));
  assert.deepEqual((await fs.readdir(path.join(e.lib, 'versions'))).sort(), ['templates-2026-01-01.1']);
  assert.equal(await punteroDe(e), '2026-01-01.1');
});

test('un id que ya esta instalado se rechaza, y se dice como pedirlo a proposito', async () => {
  // Pisar una plantilla instalada cambia videos que ya la usan, asi que por defecto no pasa. El
  // mensaje nombra los ids y la opcion: antes solo salia un codigo de validacion.
  const e = await escenario('id-repetido', { idsTanda: ['R02', 'R31'] });
  await assert.rejects(inst.instalarTanda(opciones(e)),
    err => err.codigo === 'ID_YA_INSTALADO' && /R02/.test(err.message) && /actualiza/.test(err.message));
  assert.equal(await punteroDe(e), '2026-01-01.1');
  assert.deepEqual((await fs.readdir(path.join(e.lib, 'versions'))).sort(), ['templates-2026-01-01.1']);
});

test('un paquete con el nombre de otro ya instalado se rechaza: no se mezcla dentro de un paquete', async () => {
  const e = await escenario('paquete-repetido', { paqueteTanda: 'r01-r02' });
  await assert.rejects(inst.instalarTanda(opciones(e)), err => err.codigo === 'CONFLICTO');
  assert.deepEqual((await fs.readdir(path.join(e.lib, 'versions'))).sort(), ['templates-2026-01-01.1']);
});

test('si la puerta de Cipher no queda lista, el puntero VUELVE al instante', async () => {
  const e = await escenario('puerta');
  // El motor instalado no coincide con su hash: la puerta lo rechaza aunque las pruebas inyectadas pasen.
  const humoQueEstropea = async ctx => {
    await fs.appendFile(path.join(ctx.biblioteca.templateRoot, 'packages', 'r30-r31', 'scene.js'), '// editado a mano\n');
    return humoOk(ctx);
  };
  await assert.rejects(inst.instalarTanda({ ...opciones(e, { version: '2026-02-02.1' }), dependencias: { validarRender: false, humo: humoQueEstropea, ffmpegDisponible: sinFfmpeg } }),
    err => err.codigo === 'PUERTA_DE_CIPHER');
  assert.equal(await punteroDe(e), '2026-01-01.1');                    // el puntero no se quedo apuntando a algo roto
});

test('--sin-activar deja la version lista y probada, pero el puntero no se mueve', async () => {
  const e = await escenario('sin-activar');
  const r = await inst.instalarTanda(opciones(e, { version: '2026-02-02.1', activar: false }));
  assert.equal(r.activada, false);
  assert.equal(await existe(path.join(e.lib, 'versions', 'templates-2026-02-02.1', 'install-report.json')), true);
  assert.equal(await punteroDe(e), '2026-01-01.1');
});

test('revertir devuelve el puntero a la version anterior sin borrar la nueva', async () => {
  const e = await escenario('revertir');
  await inst.instalarTanda(opciones(e, { version: '2026-02-02.1' }));
  const r = await inst.revertirTanda(e.userData);
  assert.deepEqual(r, { restaurada: '2026-01-01.1', desde: '2026-02-02.1' });
  assert.equal(await punteroDe(e), '2026-01-01.1');
  assert.equal(await existe(path.join(e.lib, 'versions', 'templates-2026-02-02.1')), true);       // sigue ahi por si se quiere volver
  assert.equal((await json(path.join(e.lib, 'active-resources.json'))).motivo, undefined);        // sin campos internos de la copia
});

test('los numeros de version no se pisan: AAAA-MM-DD.n con la n libre mas baja', async () => {
  const e = await escenario('numeros');
  const fecha = new Date(2026, 9, 18);
  assert.equal(await inst.siguienteVersion(e.lib, fecha), '2026-10-18.1');
  await fs.mkdir(path.join(e.lib, 'versions', 'templates-2026-10-18.1'));
  await fs.mkdir(path.join(e.lib, 'versions', 'templates-2026-10-18.2'));
  assert.equal(await inst.siguienteVersion(e.lib, fecha), '2026-10-18.3');
});

test('una version ya instalada no se sobrescribe', async () => {
  const e = await escenario('existe');
  await fs.mkdir(path.join(e.lib, 'versions', 'templates-2026-02-02.1'));
  await assert.rejects(inst.instalarTanda(opciones(e, { version: '2026-02-02.1' })), err => err.codigo === 'VERSION_EXISTE');
});

test('el ejecutable empaquetado en scripts/ NO esta atrasado respecto al codigo', async () => {
  const fresco = path.join(temp, 'instalar-fresco.cjs');
  require(path.join(__dirname, '../scripts/empaquetar-validador.cjs')).empaquetar(fresco, 'instalar-tanda-cli.ts');
  const norm = s => s.replace(/\r\n/g, '\n');
  assert.equal(norm(await fs.readFile(path.join(__dirname, '../scripts/instalar-tanda-plantillas.cjs'), 'utf8')), norm(await fs.readFile(fresco, 'utf8')),
    'scripts/instalar-tanda-plantillas.cjs esta desactualizado: ejecute `node scripts/empaquetar-validador.cjs`');
});

// ── MODO ACTUALIZAR ──────────────────────────────────────────────────────────────────────────
//
// Hasta ahora una tanda solo podia AÑADIR. Eso dejaba sin forma de cambiar una plantilla ya
// instalada: ni corregir un fallo del motor ni añadirle una ranura de icono. `actualiza` lo
// permite, pero hay que escribirlo, y no relaja NADA mas: misma validacion, misma prueba de
// contrato, misma puerta de Cipher y la version anterior intacta para `--revertir`.

/** Cambia el motor y la descripcion de la tanda para poder DISTINGUIR lo instalado de lo nuevo. */
async function retocarTanda(e, paquete, cambios) {
  const motor = path.join(e.tanda, 'packages', paquete, 'scene.js');
  const texto = '// motor ' + paquete + ' VERSIÓN NUEVA\nconst q = scene; draw(q.title, q.labels, q.icons);\n';
  await fs.writeFile(motor, texto);
  const idx = path.join(e.tanda, 'metadata', 'indice-plantillas.json');
  const d = await json(idx);
  for (const t of d.templates) {
    t.implementation.engineSHA256 = sha(texto);
    Object.assign(t, cambios);
  }
  await fs.writeFile(idx, JSON.stringify(d));
  return sha(texto);
}

test('con actualiza, la tanda SUSTITUYE las plantillas que ya estaban', async () => {
  const e = await escenario('actualiza', { idsTanda: ['R01', 'R02'], paqueteTanda: 'r01-r02' });
  const shaNuevo = await retocarTanda(e, 'r01-r02', {});
  const r = await inst.instalarTanda(opciones(e, { version: '2026-03-03.1', actualiza: true }));

  assert.deepEqual(r.plantillasSustituidas, ['R01', 'R02']);
  assert.deepEqual(r.plantillasNuevas, []);
  assert.ok(r.ficherosPisados.includes('packages/r01-r02/scene.js'), 'el motor tenía que quedar reemplazado');
  assert.equal(r.activada, true);

  const indice = await json(path.join(e.lib, 'versions', 'templates-2026-03-03.1', 'metadata', 'indice-plantillas.json'));
  // DOS, no cuatro: se sustituyen, no se duplican.
  assert.deepEqual(indice.templates.map(t => t.id), ['R01', 'R02']);
  assert.equal(indice.counts.entries, 2);
  assert.equal(indice.templates[0].implementation.engineSHA256, shaNuevo, 'quedó la entrada vieja');
  const motor = await fs.readFile(path.join(e.lib, 'versions', 'templates-2026-03-03.1', 'packages', 'r01-r02', 'scene.js'), 'utf8');
  assert.match(motor, /VERSIÓN NUEVA/);
  assert.deepEqual(indice.tandasInstaladas.at(-1).sustituyeA, ['R01', 'R02']);
});

test('actualizar y añadir a la vez: cada id va a su sitio y el ORDEN no se altera', async () => {
  // El orden del índice es el catálogo que ve Jev. Mover una plantilla al final porque se
  // actualizó sería cambiar el catálogo sin querer.
  const e = await escenario('mixta', { idsTanda: ['R02', 'R30'], paqueteTanda: 'r01-r02' });
  const r = await inst.instalarTanda(opciones(e, { version: '2026-03-03.1', actualiza: true }));
  assert.deepEqual(r.plantillasSustituidas, ['R02']);
  assert.deepEqual(r.plantillasNuevas, ['R30']);
  const indice = await json(path.join(e.lib, 'versions', 'templates-2026-03-03.1', 'metadata', 'indice-plantillas.json'));
  assert.deepEqual(indice.templates.map(t => t.id), ['R01', 'R02', 'R30']);
});

test('la version anterior queda intacta: actualizar tambien se deshace con --revertir', async () => {
  const e = await escenario('actualiza-revertir', { idsTanda: ['R01', 'R02'], paqueteTanda: 'r01-r02' });
  const antesIndice = await fs.readFile(path.join(e.actual, 'metadata', 'indice-plantillas.json'), 'utf8');
  const antesMotor = await fs.readFile(path.join(e.actual, 'packages', 'r01-r02', 'scene.js'), 'utf8');
  await retocarTanda(e, 'r01-r02', {});
  await inst.instalarTanda(opciones(e, { version: '2026-03-03.1', actualiza: true }));
  assert.equal(await fs.readFile(path.join(e.actual, 'metadata', 'indice-plantillas.json'), 'utf8'), antesIndice);
  assert.equal(await fs.readFile(path.join(e.actual, 'packages', 'r01-r02', 'scene.js'), 'utf8'), antesMotor);
  const vuelta = await inst.revertirTanda(e.userData);
  assert.equal(vuelta.restaurada, '2026-01-01.1');
  assert.equal(await punteroDe(e), '2026-01-01.1');
});

test('actualizar NO salta la prueba de contrato: un motor que no arranca no se activa', async () => {
  const e = await escenario('actualiza-humo', { idsTanda: ['R01', 'R02'], paqueteTanda: 'r01-r02' });
  await retocarTanda(e, 'r01-r02', {});
  const humoMalo = async () => ({ passed: false, durationMs: 1, width: null, height: null, fps: null, frames: null, previewPath: '', outputPath: '', error: 'el motor no arranca' });
  await assert.rejects(inst.instalarTanda({ ...opciones(e), version: '2026-03-03.1', actualiza: true,
    dependencias: { validarRender: false, humo: humoMalo, ffmpegDisponible: sinFfmpeg } }),
    err => err.codigo === 'PRUEBA_DE_CONTRATO');
  assert.equal(await punteroDe(e), '2026-01-01.1');
  assert.deepEqual((await fs.readdir(path.join(e.lib, 'versions'))).sort(), ['templates-2026-01-01.1']);
});

test('cambiar un motor COMPARTIDO sin traer todas las que lo usan se rechaza, y se dice cuales', async () => {
  // R01 y R02 comparten `packages/r01-r02/scene.js` y cada una declara su sha256. Una tanda que
  // cambia ese fichero trayendo solo R02 deja a R01 apuntando a un hash que ya no cuadra, y como
  // la puerta de Cipher es todo-o-nada eso no tumba una plantilla: tumba Visuales entero.
  //
  // Este caso lo descubrio la propia puerta durante las pruebas, DESPUES de validar, copiar y
  // renderizar, con un mensaje que decia el hash pero no el motivo. Ahora se para antes.
  const e = await escenario('motor-compartido', { idsTanda: ['R02'], paqueteTanda: 'r01-r02' });
  await retocarTanda(e, 'r01-r02', {});
  await assert.rejects(inst.instalarTanda(opciones(e, { version: '2026-03-03.1', actualiza: true })),
    err => err.codigo === 'MOTOR_COMPARTIDO' && err.detalle.some(d => /^R01 /.test(d)));
  assert.equal(await punteroDe(e), '2026-01-01.1');
  assert.deepEqual((await fs.readdir(path.join(e.lib, 'versions'))).sort(), ['templates-2026-01-01.1']);
});

test('una plantilla que la tanda NO toca se queda exactamente como estaba', async () => {
  // Aqui el motor NO cambia (solo la descripcion de R02), asi que R01 sigue cuadrando y pasa.
  const e = await escenario('intocada', { idsTanda: ['R02'], paqueteTanda: 'r01-r02' });
  const idx = path.join(e.tanda, 'metadata', 'indice-plantillas.json');
  const d = await json(idx);
  d.templates[0].description = 'Descripción distinta para R02.';
  await fs.writeFile(idx, JSON.stringify(d));
  await inst.instalarTanda(opciones(e, { version: '2026-03-03.1', actualiza: true }));
  const antes = (await json(path.join(e.actual, 'metadata', 'indice-plantillas.json'))).templates.find(t => t.id === 'R01');
  const ahora = (await json(path.join(e.lib, 'versions', 'templates-2026-03-03.1', 'metadata', 'indice-plantillas.json'))).templates.find(t => t.id === 'R01');
  assert.deepEqual(ahora, antes);
  const r02 = (await json(path.join(e.lib, 'versions', 'templates-2026-03-03.1', 'metadata', 'indice-plantillas.json'))).templates.find(t => t.id === 'R02');
  assert.equal(r02.description, 'Descripción distinta para R02.');
});
