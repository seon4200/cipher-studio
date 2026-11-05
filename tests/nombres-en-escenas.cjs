'use strict';
// A QUIEN SE NOMBRA, SE BUSCA, CADA VEZ.
//
// Los casos son de dos videos reales del 04-11-2026 con los mismos cinco personajes: Gemini
// marco como "diagrama" las segundas menciones, y ChatGPT cambio a Jesús por un empresario con
// billetes. Y los dos fallos que tuvo la primera version de esta pieza, para que no vuelvan.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, N;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-nombres-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/shared/nombres-en-escenas.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'n.cjs') });
  N = require(path.join(temp, 'n.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const foto = (id, mustShow, queries) => ({ id, imageSearch: { kind: 'foto', mustShow, queries } });
const diagrama = (id, mustShow = '') => ({ id, imageSearch: { kind: 'diagrama', mustShow, queries: [] } });

// ── LOS NOMBRES ──

test('saca nombres de varias palabras', () => {
  assert.deepEqual(N.nombresPropios('Una representación reconocible de Jesús de Nazaret.'), ['Jesús de Nazaret']);
  assert.deepEqual(N.nombresPropios('Un busto o retrato identificado como Séneca, filósofo romano.'), ['Séneca']);
  assert.deepEqual(N.nombresPropios('Una representación identificada como Sun Tzu.'), ['Sun Tzu']);
});

test('la coma y la «y» separan personas, no forman un nombre gigante', () => {
  // La primera version leia esto como UNA persona, y entonces no arreglaba ninguna escena.
  assert.deepEqual(N.nombresPropios('Retratos de Jesús, Séneca, Alejandro Magno, Nietzsche y Sun Tzu.'),
    ['Jesús', 'Séneca', 'Alejandro Magno', 'Nietzsche', 'Sun Tzu']);
});

// ── LO QUE ARREGLA ──

test('una segunda mención marcada «diagrama» se busca con las consultas de la primera (Gemini)', () => {
  const escenas = [{ id: 'a', text: 'Séneca dijo: no es que tengamos poco tiempo' },
    { id: 'b', text: 'Séneca te recuerda que el tiempo no te falta' }];
  const { decisiones, cambios } = N.asegurarNombres(escenas, [
    foto('a', 'Un busto o retrato identificado como Séneca.', ['Seneca Roman bust portrait', 'Lucius Annaeus Seneca statue']),
    diagrama('b', 'Un reloj de arena'),
  ]);
  assert.equal(cambios.length, 1);
  assert.equal(cambios[0].porque, 'sin-buscar');
  assert.equal(decisiones[1].imageSearch.kind, 'foto');
  assert.deepEqual(decisiones[1].imageSearch.queries, ['Seneca Roman bust portrait', 'Lucius Annaeus Seneca statue']);
});

test('una mención cuyas consultas perdieron el nombre se corrige (ChatGPT: el empresario)', () => {
  const escenas = [{ id: '0', text: 'Jesús de Nazaret dijo:' },
    { id: '17', text: 'Jesús apunta directo a tu ambición sin frenos:' }];
  const { decisiones, cambios } = N.asegurarNombres(escenas, [
    foto('0', 'Una representación reconocible de Jesús de Nazaret.', ['Jesus of Nazareth historical depiction', 'Jesus Christ portrait painting']),
    foto('17', 'Una persona rodeada de dinero', ['person surrounded by wealth', 'ambitious businessman money']),
  ]);
  assert.equal(cambios.length, 1);
  assert.equal(cambios[0].porque, 'nombre-perdido');
  assert.match(decisiones[1].imageSearch.queries[0], /Jesus/);
});

test('«Jesús» y «Jesús de Nazaret» son la misma persona, no dos', () => {
  const escenas = [{ id: '0', text: 'Jesús de Nazaret dijo:' }, { id: '1', text: 'el rico se fue triste' },
    { id: '17', text: 'Jesús apunta directo a tu ambición' }];
  const { cambios } = N.asegurarNombres(escenas, [
    foto('0', 'Una representación reconocible de Jesús de Nazaret.', ['Jesus of Nazareth historical depiction']),
    foto('1', 'Una representación de Jesús enseñando sobre la riqueza.', ['Jesus teaching rich young man']),
    diagrama('17'),
  ]);
  assert.equal(cambios.length, 1, 'con dos referencias de la misma persona se apartaba por prudencia');
});

// ── LO QUE NO TOCA ──

test('no toca una mención que ya busca a esa persona', () => {
  const escenas = [{ id: 'a', text: 'Friedrich Nietzsche dijo:' }, { id: 'b', text: 'Nietzsche te da la llave' }];
  const { cambios } = N.asegurarNombres(escenas, [
    foto('a', 'Retrato de Friedrich Nietzsche.', ['Friedrich Nietzsche portrait photograph']),
    foto('b', 'Retrato de Friedrich Nietzsche.', ['Nietzsche philosopher portrait']),
  ]);
  assert.equal(cambios.length, 0);
});

test('no toca una frase que no nombra a nadie', () => {
  const escenas = [{ id: 'a', text: 'Séneca dijo:' }, { id: 'b', text: 'se te escapa.' }];
  const { cambios } = N.asegurarNombres(escenas, [
    foto('a', 'Un busto de Séneca.', ['Seneca Roman bust']), foto('b', 'Un reloj de arena', ['hourglass sand falling'])]);
  assert.equal(cambios.length, 0);
});

test('no inventa: un nombre que nunca se buscó se queda como estaba', () => {
  const escenas = [{ id: 'a', text: 'Pepe el pollo no se compara' }];
  const { cambios } = N.asegurarNombres(escenas, [diagrama('a')]);
  assert.equal(cambios.length, 0);
});

test('una frase con dos personas no se decide aquí', () => {
  const escenas = [{ id: 'a', text: 'Séneca dijo:' }, { id: 'b', text: 'Nietzsche dijo:' },
    { id: 'c', text: 'Séneca y Nietzsche pensaban lo mismo' }];
  const { cambios } = N.asegurarNombres(escenas, [
    foto('a', 'Un busto de Séneca.', ['Seneca Roman bust']), foto('b', 'Retrato de Nietzsche.', ['Nietzsche portrait']),
    diagrama('c')]);
  assert.equal(cambios.length, 0);
});

test('un nombre mal oído no se da por bueno («Céneca» no es Séneca)', () => {
  // Arreglarlo es cosa de la transcripcion: aqui adivinar seria peligroso.
  const escenas = [{ id: 'a', text: 'Séneca dijo:' }, { id: 'b', text: 'Céneca te recuerda que el tiempo no te falta' }];
  const { cambios } = N.asegurarNombres(escenas, [foto('a', 'Un busto de Séneca.', ['Seneca Roman bust']), diagrama('b')]);
  assert.equal(cambios.length, 0);
});

test('una referencia de varias personas no vale de referencia', () => {
  const escenas = [{ id: 'a', text: 'Cinco hombres, cinco épocas' }, { id: 'b', text: 'Sun Tzu te exige conocerte' }];
  const { cambios } = N.asegurarNombres(escenas, [
    foto('a', 'Retratos de Jesús, Séneca, Alejandro Magno, Nietzsche y Sun Tzu.', ['Jesus Seneca Alexander Nietzsche Sun Tzu portraits']),
    diagrama('b')]);
  assert.equal(cambios.length, 0);
});
