'use strict';
// LA CORRECCION DE LA TRANSCRIPCION, DE VUELTA A LOS SEGMENTOS.
//
// La correccion se pide como texto corrido (segmento a segmento se midio que no funciona) y
// aqui se vuelve a cortar sobre los segmentos de Whisper. Lo que hay que fijar: que NINGUN
// TIEMPO SE MUEVA, que no se pierda ni se invente una palabra, que lo que cambia se quede en SU
// segmento --de ahi sale el gancho--, y que lo que no es una correccion se rechace.
//
// Los casos de abajo son errores reales de Whisper sacados de proyectos del disco.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, R, RV;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-reparto-'));
  const esbuild = require('esbuild');
  esbuild.buildSync({ entryPoints: [path.join(__dirname, '../src/shared/reparto-correccion.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'r.cjs') });
  esbuild.buildSync({ entryPoints: [path.join(__dirname, '../src/main/revision-guion.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'rv.cjs') });
  R = require(path.join(temp, 'r.cjs'));
  RV = require(path.join(temp, 'rv.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const segs = (...ts) => ts.map((t, i) => ({ start: i * 3, end: i * 3 + 3, text: t }));
const textos = (r) => r.map(s => s.text);

// ── 1 · LO QUE SE CORRIGE SE QUEDA EN SU SEGMENTO ──

test('una palabra cambiada por otra: «los juegos el ámbito» -> «los Juegos del Hambre»', () => {
  const r = R.repartirCorreccion(segs('viste a los juegos el ámbito', 'y te pusiste el lado'),
    'viste a los Juegos del Hambre y te pusiste del lado');
  assert.deepEqual(textos(r), ['viste a los Juegos del Hambre', 'y te pusiste del lado']);
});

test('una palabra partida en dos se queda en su segmento: «encambio» -> «en cambio»', () => {
  const r = R.repartirCorreccion(segs('lo entiendes y eliges', 'encambio tu cuerpo no'),
    'lo entiendes y eliges en cambio tu cuerpo no');
  assert.deepEqual(textos(r), ['lo entiendes y eliges', 'en cambio tu cuerpo no']);
});

test('dos palabras juntadas en una: «amigda la» -> «amígdala»', () => {
  const r = R.repartirCorreccion(segs('tu amigda la se activa', 'igual que siempre'),
    'tu amígdala se activa igual que siempre');
  assert.deepEqual(textos(r), ['tu amígdala se activa', 'igual que siempre']);
});

test('un nombre al ARRANQUE de un segmento no salta al anterior: «que sus denazaré» -> «Jesús de Nazaret»', () => {
  // Este es el caso que importa: con la regla ingenua «hereda del vecino de la izquierda» el
  // nombre corregido se iba al segmento de antes, y el gancho salia partido.
  const r = R.repartirCorreccion(
    segs('lecciones de los hombres más poderosos de la historia', 'que sus denazaré dijo de que le sirve'),
    'Lecciones de los hombres más poderosos de la historia. Jesús de Nazaret dijo: ¿de qué le sirve');
  assert.deepEqual(textos(r), ['Lecciones de los hombres más poderosos de la historia.',
    'Jesús de Nazaret dijo: ¿de qué le sirve']);
});

// ── 2 · LO QUE NO SE PUEDE MOVER ──

test('los tiempos no se mueven', () => {
  const o = segs('viste a los juegos el ámbito', 'y te pusiste el lado');
  const r = R.repartirCorreccion(o, 'viste a los Juegos del Hambre y te pusiste del lado');
  assert.deepEqual(r.map(s => [s.start, s.end]), o.map(s => [s.start, s.end]));
});

test('se conservan los demás campos del segmento (las palabras con sus tiempos)', () => {
  const o = [{ start: 0, end: 3, text: 'hola que tal', words: [{ word: 'hola', start: 0, end: 1 }] }];
  const r = R.repartirCorreccion(o, 'hola qué tal');
  assert.equal(r[0].words.length, 1);
});

test('ni se pierde ni se inventa una palabra', () => {
  const corregido = 'viste a los Juegos del Hambre y te pusiste del lado de la resistencia';
  const r = R.repartirCorreccion(segs('viste a los juegos el ámbito', 'y te pusiste el lado', 'de la resistencia'), corregido);
  assert.equal(r.map(s => s.text).join(' '), corregido);
});

test('una corrección idéntica devuelve lo mismo', () => {
  const r = R.repartirCorreccion(segs('hola que tal', 'muy bien gracias'), 'hola que tal muy bien gracias');
  assert.deepEqual(textos(r), ['hola que tal', 'muy bien gracias']);
});

// ── 3 · LO QUE SE RECHAZA (y entonces los segmentos se quedan crudos) ──

test('rechaza una corrección vacía', () => {
  assert.equal(R.repartirCorreccion(segs('hola que tal'), ''), null);
});

test('rechaza una corrección que deja un segmento sin nada', () => {
  assert.equal(R.repartirCorreccion(segs('primera frase entera aqui', 'segunda frase entera aqui'),
    'primera frase entera aqui'), null);
});

test('rechaza otro texto que no comparte casi nada con el de antes', () => {
  assert.equal(R.repartirCorreccion(segs('el gato duerme en casa', 'y el perro ladra fuera'),
    'un tratado sobre la mecanica cuantica y sus aplicaciones industriales modernas'), null);
});

test('rechaza no tener segmentos', () => {
  assert.equal(R.repartirCorreccion([], 'algo'), null);
});

// ── 4 · LA CUENTA DE CAMBIOS QUE SE ENSEÑA ──

test('partir una palabra en dos cuenta como un cambio, no como todo lo que va detrás', () => {
  // Contando por posición salían todas las palabras siguientes como «cambiadas».
  const n = R.contarCambios('lo entiendes encambio tu cuerpo no lo sabe nunca jamás',
    'lo entiendes en cambio tu cuerpo no lo sabe nunca jamás');
  assert.equal(n, 2);
});

test('mayúsculas y puntuación no cuentan como cambios', () => {
  assert.equal(R.contarCambios('lecciones de la historia, que dijo', 'Lecciones de la historia. Que dijo:'), 0);
});

// ── 5 · LA INSTRUCCIÓN: las dos reglas nuevas tienen que seguir ahí ──

test('la instrucción protege la pregunta del arranque', () => {
  // MEDIDO el 04-11-2026: sin esta excepción, «¿Por qué las elecciones de este martes le
  // importan a todo el mundo?» salía «Porque las elecciones...», y el guion copiaba ese gancho.
  assert.match(RV.INSTRUCCION_CORRECCION, /LA PRIMERA FRASE DEL TEXTO NO SE TOCA/);
});

test('la instrucción reconstruye nombres oídos por trozos', () => {
  // MEDIDO: sin esta regla «que sus denazaré dijo» pasaba tal cual, 3 de 3; con ella sale
  // «Jesús de Nazaret dijo», 3 de 3, sin cambiar nada en los otros cuatro proyectos.
  assert.match(RV.INSTRUCCION_CORRECCION, /NOMBRES RECONSTRUIDOS/);
  assert.match(RV.INSTRUCCION_CORRECCION, /no inventes un nombre/);
});

test('revision-guion sigue exportando el reparto (quien lo importaba de ahí no se rompe)', () => {
  assert.equal(typeof RV.repartirCorreccion, 'function');
});

test('la corrección ya no pide el gancho aparte', () => {
  // MEDIDO el 04-11-2026: pedirlo hacía que en 2 de 3 pasadas el modelo devolviera el vídeo
  // entero como gancho (x1,77) y el control tirara un texto corregido perfecto. El gancho sale
  // de los segmentos corregidos; sin pedirlo, 6 de 6 pasadas válidas.
  assert.doesNotMatch(RV.INSTRUCCION_CORRECCION, /"gancho"/);
  assert.match(RV.INSTRUCCION_CORRECCION, /\{"texto":"\.\.\."\}/);
});
