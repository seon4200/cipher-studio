'use strict';
// LOS DOS MIRAN, UNO SOLO DECIDE.
//
// Esto es un instrumento de medida metido en producción, así que lo que hay que fijar no es que
// mida bien: es que NO PUEDA CAMBIAR EL VÍDEO. El de la sombra no elige, no rompe la pasada si se
// cae, no la retrasa, y si se cae dos veces seguidas se deja de preguntar en vez de ir pagando un
// fallo por escena. Si alguna de esas cuatro cosas deja de cumplirse, medir sale caro de verdad.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, mod;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-dos-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/verificador-los-dos.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'd.cjs') });
  mod = require(path.join(temp, 'd.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const entrada = { necesidad: { escenaId: 'E3', frase: 'el polvo cruza el Atlántico' }, medio: 'imagen',
  candidatas: [{ id: 'c1' }, { id: 'c2' }] };
const resultado = (elegida, encajes, extra = {}) => ({
  veredictos: Object.entries(encajes).map(([id, encaja]) => ({ id, encaja, ve: 'algo' })),
  elegida, motivo: '', requestedModelId: 'm', actualModelId: 'm', evaluatedAt: '', durationMs: 10, ...extra });

const montar = (decide, sombra, anotado) => mod.verificadorLosDos({
  decide, sombra, nombreDecide: 'deepseek', nombreSombra: 'jev',
  anotar: l => { anotado.push(l); } });

test('sale lo que dice el que decide, aunque la sombra elija otra cosa', async () => {
  const anotado = [];
  const v = montar(async () => resultado('c1', { c1: 9, c2: 3 }),
    async () => resultado('c2', { c1: 2, c2: 8 }), anotado);
  const r = await v(entrada);
  assert.equal(r.elegida, 'c1');                       // manda el titular, siempre
  assert.equal(anotado[0].coinciden, false);           // y la discrepancia queda anotada
  assert.equal(anotado[0].decide, 'deepseek');
  assert.equal(anotado[0].deepseek.elegida, 'c1');
  assert.equal(anotado[0].jev.elegida, 'c2');
});

test('se anota lo que hace falta para decidir: notas, tiempo y tokens', async () => {
  const anotado = [];
  const v = montar(async () => resultado('c1', { c1: 9, c2: 3 }, { durationMs: 2800, inputTokens: 5836, outputTokens: 400 }),
    async () => resultado('c1', { c1: 8, c2: 4 }, { durationMs: 1025, inputTokens: 16119 }), anotado);
  await v(entrada);
  const l = anotado[0];
  assert.equal(l.escenaId, 'E3');
  assert.equal(l.candidatas, 2);
  assert.equal(l.coinciden, true);
  assert.deepEqual(l.deepseek.notas, { c1: 9, c2: 3 });
  assert.deepEqual(l.jev.notas, { c1: 8, c2: 4 });
  assert.equal(l.deepseek.ms, 2800); assert.equal(l.jev.ms, 1025);
  assert.equal(l.deepseek.tokensEntrada, 5836); assert.equal(l.jev.tokensEntrada, 16119);
});

test('si la sombra se cae, el vídeo sale igual y el fallo queda anotado', async () => {
  const anotado = [];
  const v = montar(async () => resultado('c1', { c1: 9, c2: 3 }),
    async () => { throw Object.assign(new Error('se cayó'), { code: 'RESPONSE_INVALID' }); }, anotado);
  const r = await v(entrada);
  assert.equal(r.elegida, 'c1');
  assert.equal(anotado[0].jev.ok, false);
  assert.match(anotado[0].jev.error, /se cayó/);
  assert.equal(anotado[0].coinciden, null);            // sin dos veredictos no hay comparación
});

test('el error del titular se propaga tal cual: decidir qué hacer con él no es de aquí', async () => {
  const anotado = [];
  const v = montar(async () => { throw Object.assign(new Error('sin saldo'), { code: 'USAGE_LIMIT' }); },
    async () => resultado('c2', { c1: 1, c2: 9 }), anotado);
  const e = await v(entrada).then(() => null, x => x);
  assert.equal(e.code, 'USAGE_LIMIT');                 // llega entero a `verificadorSeguro`
  assert.equal(anotado[0].deepseek.ok, false);
  assert.equal(anotado[0].jev.ok, true);               // y lo de la sombra se guarda igual
});

test('dos caídas seguidas de la sombra y se deja de preguntarle', async () => {
  const anotado = [], avisos = [];
  let preguntas = 0;
  const v = mod.verificadorLosDos({
    decide: async () => resultado('c1', { c1: 9, c2: 3 }),
    sombra: async () => { preguntas++; throw new Error('otra vez'); },
    nombreDecide: 'deepseek', nombreSombra: 'jev',
    avisar: m => avisos.push(m), anotar: l => { anotado.push(l); } });
  for (let i = 0; i < 4; i++) await v(entrada);
  assert.equal(preguntas, 2, 'no se le puede seguir preguntando a algo que ya falló dos veces');
  assert.equal(anotado.length, 4, 'y el titular se sigue anotando en las cuatro');
  assert.match(avisos.join(' '), /el vídeo no cambia/);
});

test('una caída suelta no cuenta: se reanuda si vuelve', async () => {
  const anotado = [];
  let n = 0;
  const v = montar(async () => resultado('c1', { c1: 9, c2: 3 }),
    async () => { if (++n === 1) throw new Error('bache'); return resultado('c1', { c1: 8, c2: 2 }); }, anotado);
  for (let i = 0; i < 3; i++) await v(entrada);
  assert.equal(n, 3, 'un bache no puede dejar la medición muerta para el resto del vídeo');
  assert.equal(anotado[2].jev.ok, true);
});

test('sin sombra se comporta como el titular a secas', async () => {
  const anotado = [];
  const v = mod.verificadorLosDos({ decide: async () => resultado('c1', { c1: 9, c2: 3 }),
    nombreDecide: 'deepseek', nombreSombra: 'jev', anotar: l => { anotado.push(l); } });
  const r = await v(entrada);
  assert.equal(r.elegida, 'c1');
  assert.equal(anotado[0].jev, undefined);
  assert.equal(anotado[0].coinciden, null);
});

test('escribe una línea por llamada en el fichero del proyecto', async () => {
  const carpeta = path.join(temp, 'proyecto');
  const v = mod.verificadorLosDos({ decide: async () => resultado('c1', { c1: 9, c2: 3 }),
    sombra: async () => resultado('c1', { c1: 7, c2: 2 }),
    nombreDecide: 'deepseek', nombreSombra: 'jev', carpeta });
  await v(entrada); await v(entrada);
  // La escritura va en cola para que dos escenas en paralelo no se pisen a medias.
  await new Promise(r => setTimeout(r, 120));
  const texto = await fs.readFile(path.join(carpeta, 'medicion-verificadores.jsonl'), 'utf8');
  const lineas = texto.trim().split('\n');
  assert.equal(lineas.length, 2);
  for (const l of lineas) assert.equal(JSON.parse(l).escenaId, 'E3');
});
