'use strict';
// LA ESPERA DE LAS CONSULTAS DEL DIRECTOR: con tope que cubre al director, y con forma de
// cortarla. Dos fallos reales la motivan: el tope viejo (8 min) era MAS CORTO que el plazo
// legítimo del director (visto en vivo: "[stock +480s] el director no dejó consultas a tiempo;
// se omite" con el director aún trabajando), y cuando el director MORÍA el stock seguía
// esperando el tope entero un fichero que ya no iba a cambiar.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, mod;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-espera-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/esperar-consultas.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'e.cjs') });
  mod = require(path.join(temp, 'e.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

async function proyecto(selecciones) {
  const dir = await fs.mkdtemp(path.join(temp, 'p-'));
  await fs.writeFile(path.join(dir, 'project-state.json'), JSON.stringify({ visualsSelections: selecciones }));
  return dir;
}

test('en cuanto las consultas existen, devuelve true sin esperar el tope', async () => {
  const dir = await proyecto([]);
  // El director "escribe" un poco después de arrancar la espera, como en la app.
  setTimeout(() => fs.writeFile(path.join(dir, 'project-state.json'),
    JSON.stringify({ visualsSelections: [{ sceneId: '0', searchQueries: ['city street'] }] })), 80);
  const desde = Date.now();
  assert.equal(await mod.esperarConsultas(dir, 30_000), true);
  assert.ok(Date.now() - desde < 15_000, 'no debe apurar el tope si las consultas ya están');
});

test('sin consultas se agota el tope y devuelve false', async () => {
  const dir = await proyecto([{ sceneId: '0', searchQueries: [] }]);
  const desde = Date.now();
  assert.equal(await mod.esperarConsultas(dir, 2_200), false);
  assert.ok(Date.now() - desde >= 2_000, 'tiene que haber esperado el tope');
});

test('desistir corta la espera al instante, con su motivo en el parte', async () => {
  const dir = await proyecto([]);
  const avisos = [];
  const espera = mod.esperarConsultas(dir, 60_000, m => avisos.push(m));
  setTimeout(() => mod.desistirDeConsultas(dir), 150);
  const desde = Date.now();
  assert.equal(await espera, false);
  assert.ok(Date.now() - desde < 10_000, 'desistir no puede tardar el tope entero');
  assert.ok(avisos.some(m => /el director terminó sin dejar consultas/.test(m)),
    'el parte tiene que decir POR QUÉ se dejó de esperar');
});

test('una espera nueva no hereda un desistir viejo del mismo proyecto', async () => {
  const dir = await proyecto([]);
  mod.desistirDeConsultas(dir);                      // sobró de una pasada anterior
  setTimeout(() => fs.writeFile(path.join(dir, 'project-state.json'),
    JSON.stringify({ visualsSelections: [{ sceneId: '0', searchQueries: ['forest'] }] })), 80);
  assert.equal(await mod.esperarConsultas(dir, 30_000), true,
    'el corte de la pasada anterior no puede matar la espera nueva');
});

test('el tope por defecto cubre el del director (20 min), y la espera habla', async () => {
  assert.ok(mod.ESPERA_CONSULTAS_MS >= 20 * 60_000,
    'un tope menor se rinde mientras el director aún trabaja legítimamente');
  const dir = await proyecto([]);
  const avisos = [];
  await mod.esperarConsultas(dir, 2_200, m => avisos.push(m));
  assert.ok(avisos.some(m => /esperando a que el director/.test(m)), 'una espera muda parece un cuelgue');
});
