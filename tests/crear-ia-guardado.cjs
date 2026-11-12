'use strict';
// SEGUIR TRAS UN APAGÓN (fase 0 de la fila de vídeos): lo que se guarda de «Crear con IA» y cómo se
// sabe que un montaje se cortó.
//
// Se fija:
//   · que el estado se guarda y se lee igual, sin lo que cambia cada segundo (detalle, puliendo,
//     cancelado), y solo en su propio proyecto;
//   · que no se ofrece seguir un vídeo terminado, descartado, recién creado o de otra versión;
//   · que un montaje en `rendering` sin nadie trabajando es un corte, y uno que alguien está
//     haciendo ahora, no; y que «no rehacer» no vuelve a preguntar.
//
//   node --test tests/crear-ia-guardado.cjs

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

let temp, G;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-crear-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/crear-ia-guardado.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'g.cjs') });
  G = require(path.join(temp, 'g.cjs'));
});
after(() => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch (e) {} });

let n = 0;
const proyectoNuevo = () => { const p = path.join(temp, 'proyecto-' + (++n)); fs.mkdirSync(p, { recursive: true }); return p; };
const estado = (proyecto, extra = {}) => ({
  id: 1, fuente: 'enlace', paso: 'elegir', intento: 7, proyecto, video: 'C:/v.webm', enlace: 'https://youtu.be/x',
  textoFuente: '', minutos: 1, vozColocada: false, error: '', detalle: 'Escribiendo…', puliendo: true, cancelado: false,
  propuestas: [{ texto: 'Guion A' }, { texto: 'Guion B' }], elegida: 1, texto: 'Guion B retocado', avisos: [],
  estilo: { id: '', nombre: 'Mi estilo' }, investigar: false, pais: 'México', dosier: null, planLegal: { escenas: [1, 2] }, ...extra,
});

test('se guarda y se lee igual, sin lo que cambia cada segundo', async () => {
  const p = proyectoNuevo();
  await G.guardarCrear(p, estado(p));
  const e = await G.leerCrear(p);
  assert.equal(e.paso, 'elegir');
  assert.deepEqual(e.propuestas, [{ texto: 'Guion A' }, { texto: 'Guion B' }], 'las propuestas de guion ya no se pierden');
  assert.equal(e.texto, 'Guion B retocado');
  assert.deepEqual(e.planLegal, { escenas: [1, 2] });
  assert.equal(e.enlace, 'https://youtu.be/x');
  for (const k of ['detalle', 'puliendo', 'cancelado']) assert.ok(!(k in e), k + ' no se guarda');
  const enDisco = JSON.parse(fs.readFileSync(path.join(p, 'crear-ia.json'), 'utf8'));
  assert.equal(enDisco.version, 1);
});

test('solo en su propio proyecto: el estado de otro no se escribe aquí', async () => {
  const p = proyectoNuevo(), otro = proyectoNuevo();
  await assert.rejects(G.guardarCrear(p, estado(otro)), /no es de este proyecto/);
  assert.ok(!fs.existsSync(path.join(p, 'crear-ia.json')));
});

test('no se ofrece seguir: terminado, recién creado, sin archivo, de otra versión o roto', async () => {
  const p = proyectoNuevo();
  assert.equal(await G.leerCrear(p), null, 'sin archivo');
  await G.guardarCrear(p, estado(p, { paso: 'listo' }));
  assert.equal(await G.leerCrear(p), null, 'listo');
  await G.guardarCrear(p, estado(p, { paso: 'proyecto' }));
  assert.equal(await G.leerCrear(p), null, 'aún creando el proyecto');
  fs.writeFileSync(path.join(p, 'crear-ia.json'), JSON.stringify({ version: 2, estado: estado(p) }));
  assert.equal(await G.leerCrear(p), null, 'otra versión');
  fs.writeFileSync(path.join(p, 'crear-ia.json'), '{ roto');
  assert.equal(await G.leerCrear(p), null, 'archivo roto');
});

test('se ofrece en cada paso a medias, también con un error', async () => {
  const p = proyectoNuevo();
  for (const paso of ['descargar', 'transcribir', 'plan', 'guiones', 'elegir', 'voz', 'montaje']) {
    await G.guardarCrear(p, estado(p, { paso, error: paso === 'voz' ? 'ElevenLabs dijo 401' : '' }));
    assert.equal((await G.leerCrear(p)).paso, paso);
  }
});

test('«no seguir» no vuelve a preguntar, pero el archivo se queda para mirar qué pasó', async () => {
  const p = proyectoNuevo();
  await G.guardarCrear(p, estado(p, { paso: 'voz' }));
  await G.cerrarCrear(p, 'descartado');
  assert.equal(await G.leerCrear(p), null);
  const enDisco = JSON.parse(fs.readFileSync(path.join(p, 'crear-ia.json'), 'utf8'));
  assert.equal(enDisco.cerrado, 'descartado');
  assert.equal(enDisco.estado.paso, 'voz');
  await G.cerrarCrear(proyectoNuevo(), 'descartado'); // sin archivo: no pasa nada
});

/** Un montaje en build/local-mix/<id>/plan.json. */
function montaje(p, status, createdAt) {
  const id = crypto.randomUUID();
  fs.mkdirSync(path.join(p, 'build', 'local-mix', id), { recursive: true });
  fs.writeFileSync(path.join(p, 'build', 'local-mix', id, 'plan.json'), JSON.stringify({ id, status, createdAt }));
  return id;
}

test('el montaje cortado: el último en «rendering» y sin nadie trabajando', async () => {
  const p = proyectoNuevo();
  assert.equal(await G.montajeCortado(p), null, 'sin montajes');
  montaje(p, 'complete', '2026-11-08T10:00:00.000Z');
  assert.equal(await G.montajeCortado(p), null, 'el último terminó');
  const cortado = montaje(p, 'rendering', '2026-11-08T11:00:00.000Z');
  assert.equal((await G.montajeCortado(p)).id, cortado);
  montaje(p, 'complete', '2026-11-08T12:00:00.000Z');
  assert.equal(await G.montajeCortado(p), null, 'después se rehízo bien: ya no se pregunta por el viejo');
  const q = proyectoNuevo();
  montaje(q, 'pending', '2026-11-08T11:00:00.000Z');
  assert.equal(await G.montajeCortado(q), null, '«pending» es que faltó material, no un corte');
});

test('un montaje que alguien está haciendo AHORA no es un corte', async () => {
  const p = proyectoNuevo();
  montaje(p, 'rendering', '2026-11-08T11:00:00.000Z');
  // Un candado de otro proceso vivo, con el formato de `claimProject`.
  const vivo = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { stdio: 'ignore' });
  try {
    fs.mkdirSync(path.join(p, 'build', 'locks'), { recursive: true });
    fs.writeFileSync(path.join(p, 'build', 'locks', `${vivo.pid}_${crypto.randomUUID()}_${crypto.randomUUID()}.lock`), '');
    assert.equal(await G.montajeCortado(p), null);
  } finally { vivo.kill(); }
});

test('«no rehacer» deja el montaje en «interrupted» y no vuelve a preguntar', async () => {
  const p = proyectoNuevo();
  const id = montaje(p, 'rendering', '2026-11-08T11:00:00.000Z');
  await G.descartarMontajeCortado(p, id);
  assert.equal(await G.montajeCortado(p), null);
  assert.equal(JSON.parse(fs.readFileSync(path.join(p, 'build', 'local-mix', id, 'plan.json'), 'utf8')).status, 'interrupted');
  await assert.rejects(G.descartarMontajeCortado(p, '../../fuera'), /Montaje inválido/);
});
