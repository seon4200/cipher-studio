/**
 * EL GUION ANTES DE LA VOZ · los avisos y el control del pulido.
 *
 *   node --test tests/guion-para-voz.cjs
 *   npm run test:guion
 *
 * NACE DEL 03-11-2026. Se locutaron guiones que eran la TRANSCRIPCION CRUDA de Whisper
 * --«te pusiste EL lado», «donde NIO despierta», «ME LUCINO»-- porque la reescritura fallo
 * por saldo y el boton «Usar Transcripcion» la metio tal cual. Nada avisaba, y cada intento
 * de voz se paga.
 *
 * LO QUE DEFIENDE: que ese aviso salte SIEMPRE que toque, que no salte cuando no toca --un
 * aviso que da falsos positivos se ignora a la semana-- y que el pulido NO pueda cambiar el
 * guion a escondidas.
 *
 * NO TOCA LA RED: todo lo que se prueba aqui es texto contra texto.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gpv-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '..', entrada)],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}
process.on('exit', () => {
  for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} }
});

const G = compila('src/main/guion-para-voz.ts');
const claves = a => a.map(x => x.clave);

// El caso real de ese dia, recortado.
const CRUDA = 'Viste a los juegos del hambre y te pusiste del lado de la resistencia,  ' +
  'Viste Matrix, lo entendiste y te pusiste el lado de la resistencia.  me lucino, ' +
  'porque hay algo que no cuadra,  puedes recitar la escena donde nio despierta.';
const REESCRITO = 'Viste Los Juegos del Hambre y elegiste bando: la resistencia. ' +
  'Viste Matrix, la entendiste, y también elegiste la resistencia. Y hay algo que no ' +
  'cuadra. Puedes recitar la escena donde Neo despierta.';

// ── EL AVISO QUE HABRIA EVITADO EL DIA ───────────────────────────────────────────────
test('caza el guion que es la transcripción tal cual', () => {
  const a = G.avisosDelGuion(CRUDA, CRUDA, null);
  assert.ok(claves(a).includes('es-transcripcion'));
  assert.ok(G.hayAlgoGrave(a), 'tiene que PARAR antes de gastar la voz');
});

test('lo caza aunque el botón haya cambiado los espacios y la puntuación', () => {
  // «Usar Transcripcion» une los segmentos con un espacio: una comparacion literal
  // no lo cazaria, y el aviso se perderia justo en el caso real.
  const otra = CRUDA.replace(/\s+/g, ' ').replace(/,/g, '').trim();
  assert.ok(claves(G.avisosDelGuion(otra, CRUDA, null)).includes('es-transcripcion'));
});

test('con un guion de VERDAD reescrito NO avisa', () => {
  // Un aviso que salta cuando no toca se ignora a la semana, y entonces no sirve de nada.
  const a = G.avisosDelGuion(REESCRITO, CRUDA, null);
  assert.ok(!claves(a).includes('es-transcripcion'), 'avisó sin motivo: ' + JSON.stringify(a));
  assert.ok(!G.hayAlgoGrave(a));
});

test('sin transcripción con la que comparar, no se inventa el aviso', () => {
  assert.ok(!claves(G.avisosDelGuion(REESCRITO, '', null)).includes('es-transcripcion'));
  assert.ok(!claves(G.avisosDelGuion(REESCRITO, undefined, null)).includes('es-transcripcion'));
});

// ── LOS OTROS DOS GRAVES ─────────────────────────────────────────────────────────────
test('caza el encabezado que la voz leería en alto', () => {
  // Lo escribio Gemini en una prueba real del respaldo: «DIRECTOR: Procedamos...».
  assert.ok(claves(G.avisosDelGuion('DIRECTOR: Viste Matrix y elegiste bando.')).includes('encabezado'));
  assert.ok(claves(G.avisosDelGuion('NARRADOR: Todo empezó así.')).includes('encabezado'));
});

test('una frase que empieza en mayúsculas NO es un encabezado', () => {
  assert.ok(!claves(G.avisosDelGuion('VISTE Matrix y elegiste bando.')).includes('encabezado'));
  assert.ok(!claves(G.avisosDelGuion('Son las tres: ya es tarde.')).includes('encabezado'));
});

test('caza el guion cortado a mitad de frase', () => {
  assert.ok(claves(G.avisosDelGuion('Viste Matrix y entonces el sistema')).includes('cortado'));
  assert.ok(!claves(G.avisosDelGuion('Viste Matrix.')).includes('cortado'));
  assert.ok(!claves(G.avisosDelGuion('¿Viste Matrix?')).includes('cortado'));
  assert.ok(!claves(G.avisosDelGuion('Dijo "ya está."')).includes('cortado'));
});

test('un guion vacío lo dice y no pretende mirar nada más', () => {
  const a = G.avisosDelGuion('   ', CRUDA, 3);
  assert.deepStrictEqual(claves(a), ['vacio']);
  assert.ok(G.hayAlgoGrave(a));
});

// ── LA DURACION, QUE SOLO AVISA ──────────────────────────────────────────────────────
test('la duración avisa pero NO para: es una estimación, no un hecho', () => {
  const corto = G.avisosDelGuion('Una frase corta y nada más.', '', 5);
  assert.ok(claves(corto).includes('corto'));
  assert.ok(!G.hayAlgoGrave(corto), 'no debe parar por una estimación');

  const largo = G.avisosDelGuion('x'.repeat(5000) + '.', '', 1);
  assert.ok(claves(largo).includes('largo'));
  assert.ok(!G.hayAlgoGrave(largo));
});

test('una duración que cuadra no genera ruido', () => {
  const justo = 'palabra '.repeat(Math.round(2 * G.CARACTERES_POR_MINUTO / 8)) + '.';
  const a = claves(G.avisosDelGuion(justo, '', 2));
  assert.ok(!a.includes('corto') && !a.includes('largo'), 'avisó sin motivo: ' + a.join(','));
});

// ── EL CONTROL DEL PULIDO ────────────────────────────────────────────────────────────
test('un pulido de verdad pasa el control', () => {
  // Solo puntuacion y parrafos: ni una palabra nueva.
  const antes = 'Viste Matrix, la entendiste, y elegiste bando. Y hay algo que no cuadra.';
  const despues = 'Viste Matrix, la entendiste y elegiste bando.\n\nY hay algo que no cuadra.';
  const c = G.controlarPulido(antes, despues);
  assert.ok(c.vale, c.motivo);
  assert.strictEqual(c.nuevas.length, 0);
});

test('una sigla escrita en letra NO tumba el control', () => {
  // Es justo lo que el pulido debe hacer: «AI» -> «inteligencia artificial».
  const antes = 'La AI cambia el trabajo del profesor, y eso transforma las aulas enteras.';
  const despues = 'La inteligencia artificial cambia el trabajo del profesor, y eso transforma las aulas enteras.';
  assert.ok(G.controlarPulido(antes, despues).vale);
});

test('un pulido que REESCRIBE el guion se rechaza', () => {
  // Suena bien, pero ya no dice lo mismo: esto es lo que el control existe para parar.
  const antes = 'Viste Matrix y elegiste bando. Puedes recitar la escena donde Neo despierta. ' +
    'Cuando la opresión no trae capa, te parece imposible resistir en tu vida cotidiana.';
  const despues = 'Contemplaste aquella película futurista y tomaste partido. Recuerdas perfectamente ' +
    'ese instante memorable del protagonista. Cuando ningún villano aparece disfrazado, ' +
    'resulta complicadísimo rebelarse durante tu rutina habitual.';
  const c = G.controlarPulido(antes, despues);
  assert.ok(!c.vale, 'debería haberlo rechazado');
  assert.match(c.motivo, /palabras/);
});

test('un pulido que se come medio guion se rechaza', () => {
  const antes = 'Viste Matrix y elegiste bando. '.repeat(20);
  assert.ok(!G.controlarPulido(antes, 'Viste Matrix y elegiste bando.').vale);
});

test('un pulido vacío se rechaza y lo dice', () => {
  const c = G.controlarPulido('Viste Matrix y elegiste bando.', '   ');
  assert.ok(!c.vale);
  assert.match(c.motivo, /vac/);
});

// ── LO QUE SE LE ENSEÑA AL USUARIO ───────────────────────────────────────────────────
test('el resumen cuenta los párrafos, que es lo que da las pausas', () => {
  const r = G.resumenDelPulido('Una. Dos. Tres.', 'Una.\n\nDos, y tres.\n\nCuatro.');
  assert.strictEqual(r.parrafosAntes, 1);
  assert.strictEqual(r.parrafosDespues, 3);
  assert.strictEqual(r.comasAntes, 0);
  assert.strictEqual(r.comasDespues, 1);
});

// ── LA INSTRUCCION ───────────────────────────────────────────────────────────────────
test('la instrucción dice con el mismo detalle lo que NO se toca', () => {
  // Sin esa segunda mitad el modelo reescribe el guion entero y se pierde el estilo:
  // medido, es el fallo mas facil de cometer con este prompt.
  assert.match(G.INSTRUCCION_PULIDO, /NO HAGAS/);
  assert.match(G.INSTRUCCION_PULIDO, /no añadas ni quites contenido/);
  assert.match(G.INSTRUCCION_PULIDO, /PUNTO Y APARTE/);
});
