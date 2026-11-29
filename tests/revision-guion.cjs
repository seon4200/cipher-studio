/**
 * ANTES Y DESPUES DE REESCRIBIR · el control de la correccion y el filtro de arreglos.
 *
 *   node --test tests/revision-guion.cjs
 *   npm run test:revision
 *
 * Los casos son REALES, del 03-11-2026: el video de Instagram de 18,6 s cuyo guion arranco
 * con «los juegos EL ÁMBITO» y «te pusiste EL LADO», y las respuestas que dio el revisor.
 * Sin red: todo es texto contra texto.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rev-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '..', entrada)],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}
process.on('exit', () => {
  for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} }
});

const R = compila('src/main/revision-guion.ts');

const CRUDO = '¿Viste a los juegos del ámbito y te pusiste el lado de la resistencia?  ¿Viste a Star Wars y ' +
  'te pusiste el lado de la resistencia?  ¿Viste Matrix?  ¿Lo entendiste y te pusiste el lado de la ' +
  'resistencia?  ¿Cuándo es ficción?  ¿Lo entiendes?  ¿Y eliges bando?  Me lucino.';
const GANCHO = '¿Viste a los juegos del ámbito y te pusiste el lado de la resistencia?  ¿Viste a Star Wars y ' +
  'te pusiste el lado de la resistencia?';
const BIEN = '¿Viste los Juegos del Hambre y te pusiste del lado de la resistencia? ¿Viste Star Wars y te ' +
  'pusiste del lado de la resistencia? ¿Viste Matrix? ¿Lo entendiste y te pusiste del lado de la ' +
  'resistencia? Cuando es ficción, lo entiendes y eliges bando. Alucino.';
const GANCHO_BIEN = '¿Viste los Juegos del Hambre y te pusiste del lado de la resistencia? ¿Viste Star Wars y te ' +
  'pusiste del lado de la resistencia?';

// ── EL CONTROL DE LA CORRECCION ──────────────────────────────────────────────────────
test('una corrección de verdad pasa el control', () => {
  const c = R.validarCorreccion(CRUDO, GANCHO, { texto: BIEN, gancho: GANCHO_BIEN });
  assert.ok(c.vale, c.motivo);
});

test('una corrección que REESCRIBE se rechaza por tamaño', () => {
  const largo = BIEN + ' Y aquí añado un párrafo entero que la persona nunca dijo, con ideas nuevas ' +
    'y mucha más elaboración de la que había en el vídeo original.';
  const c = R.validarCorreccion(CRUDO, GANCHO, { texto: largo, gancho: GANCHO_BIEN });
  assert.ok(!c.vale);
  assert.match(c.motivo, /tamaño/);
});

test('si el gancho corregido NO es el arranque del texto, se rechaza', () => {
  // El prompt manda conservar el gancho literal: si no es el principio del texto, el guion
  // arrancaria con una frase que el resto no continua.
  const c = R.validarCorreccion(CRUDO, GANCHO, { texto: BIEN, gancho: 'Cuando es ficción, lo entiendes y eliges bando. Alucino. ' +
    '¿Viste Matrix? ¿Lo entendiste y te pusiste del lado de la resistencia?' });
  assert.ok(!c.vale);
  assert.match(c.motivo, /arranque/);
});

test('una corrección vacía o rota se rechaza sin lanzar', () => {
  assert.ok(!R.validarCorreccion(CRUDO, GANCHO, null).vale);
  assert.ok(!R.validarCorreccion(CRUDO, GANCHO, { texto: '', gancho: '' }).vale);
  assert.ok(!R.validarCorreccion(CRUDO, GANCHO, { texto: BIEN }).vale, 'falta el gancho');
});

test('sin gancho original, solo se mira el texto', () => {
  assert.ok(R.validarCorreccion(CRUDO, '', { texto: BIEN }).vale);
});

// ── EL FILTRO DE ARREGLOS ────────────────────────────────────────────────────────────
const GUION_A = 'Cuando es ficción, lo entiendes. ¿Por qué esta vez es la realidad en la que vives? ' +
  '¿Te da miedo resistir en la vida real? Piénsalo un segundo.';

test('el arreglo del error real se aplica', () => {
  // La respuesta real del revisor sobre el guion A, 3 de 3 pasadas.
  const r = R.aplicarArreglos(GUION_A, [{
    fragmento: '¿Por qué esta vez es la realidad en la que vives?',
    correccion: 'Porque esta vez es la realidad en la que vives.',
    motivo: 'Falsa pregunta: es una afirmación que explica una causa.' }]);
  assert.strictEqual(r.aplicados.length, 1);
  assert.match(r.texto, /Porque esta vez es la realidad en la que vives\./);
  assert.doesNotMatch(r.texto, /¿Por qué esta vez/);
});

test('los «arreglos» que no cambian nada se tiran: era el 97 % de lo que proponía', () => {
  // MEDIDO con la primera instruccion: 35 de 36 copiaban la frase tal cual.
  const r = R.aplicarArreglos(GUION_A, [
    { fragmento: 'Piénsalo un segundo.', correccion: 'Piénsalo un segundo.', motivo: 'bien' },
    { fragmento: '¿Te da miedo resistir en la vida real?', correccion: '¿Te da miedo resistir en la vida real?', motivo: '' }
  ]);
  assert.strictEqual(r.aplicados.length, 0);
  assert.strictEqual(r.texto, GUION_A, 'el guion no se toca');
  assert.ok(r.descartados.every(d => /no cambia/.test(d.por)));
});

test('un fragmento que no está tal cual en el guion se tira', () => {
  const r = R.aplicarArreglos(GUION_A, [{ fragmento: 'una frase que no existe', correccion: 'otra', motivo: 'x' }]);
  assert.strictEqual(r.aplicados.length, 0);
  assert.match(r.descartados[0].por, /no está/);
});

test('un fragmento repetido se tira: no se sabe cuál cambiar', () => {
  const g = 'Piénsalo. Y otra vez: piénsalo. Piénsalo.';
  const r = R.aplicarArreglos(g, [{ fragmento: 'Piénsalo.', correccion: 'Medítalo.', motivo: 'repetido' }]);
  assert.strictEqual(r.aplicados.length, 0);
  assert.match(r.descartados[0].por, /aparece 2 veces/);
});

test('una «corrección» que reescribe de más se tira', () => {
  const r = R.aplicarArreglos(GUION_A, [{ fragmento: 'Piénsalo un segundo.',
    correccion: 'Piénsalo un segundo, porque lo que viene a continuación cambia por completo todo lo que creías ' +
      'saber sobre la resistencia, el cine y la forma en que tu cerebro procesa la ficción.', motivo: 'ampliar' }]);
  assert.strictEqual(r.aplicados.length, 0);
  assert.match(r.descartados[0].por, /de más/);
});

test('sin motivo no hay arreglo: si no se puede decir qué está mal, no es un error', () => {
  const r = R.aplicarArreglos(GUION_A, [{ fragmento: 'Piénsalo un segundo.', correccion: 'Piénsalo un rato.', motivo: '  ' }]);
  assert.strictEqual(r.aplicados.length, 0);
});

test('una corrección vacía no puede borrar texto', () => {
  const r = R.aplicarArreglos(GUION_A, [{ fragmento: 'Piénsalo un segundo.', correccion: '', motivo: 'sobra' }]);
  assert.strictEqual(r.aplicados.length, 0);
  assert.strictEqual(r.texto, GUION_A);
});

test('un guion bueno con cero arreglos queda intacto, y basura no revienta', () => {
  assert.strictEqual(R.aplicarArreglos(GUION_A, []).texto, GUION_A);
  assert.strictEqual(R.aplicarArreglos(GUION_A, null).texto, GUION_A);
  assert.strictEqual(R.aplicarArreglos(GUION_A, 'no es una lista').texto, GUION_A);
});

test('leerJSON aguanta el envoltorio ```json y no lanza con basura', () => {
  assert.deepStrictEqual(R.leerJSON('```json\n{"arreglos":[]}\n```'), { arreglos: [] });
  assert.strictEqual(R.leerJSON('esto no es json'), null);
});

// ── LAS TRES COSAS QUE UN ARREGLO NO PUEDE HACER (05-11-2026) ──
// Casos reales: el revisor devolvio un guion al video original frase por frase.
test('un arreglo no puede quitarle el «tú» al espectador', () => {
  const r = R.aplicarArreglos('Tu mente trabaja con dos fases que se contradicen.', [
    { fragmento: 'Tu mente trabaja con dos fases', correccion: 'Nuestra mente funciona con dos fases', motivo: 'La transcripción dice Nuestra mente' }]);
  assert.equal(r.aplicados.length, 0);
  assert.match(r.descartados[0].por, /tú/);
});

test('un arreglo no puede pasar a cifra un número escrito en letras', () => {
  const r = R.aplicarArreglos('no debe temer el resultado de cien batallas.', [
    { fragmento: 'cien batallas', correccion: '100 batallas', motivo: 'La transcripción dice 100 batallas' }]);
  assert.equal(r.aplicados.length, 0);
});

test('un arreglo no puede meter una frase puente que el prompt prohíbe copiar', () => {
  const r = R.aplicarArreglos('Y aquí entra la segunda fase, la de convergencia.', [
    { fragmento: 'Y aquí entra la segunda fase', correccion: 'Y aquí es donde entra la segunda fase', motivo: 'La transcripción dice aquí es donde' }]);
  assert.equal(r.aplicados.length, 0);
});

test('un arreglo de verdad sigue entrando: un nombre mal oído', () => {
  const r = R.aplicarArreglos('Que sus denazaré dijo: ¿de qué te sirve?', [
    { fragmento: 'Que sus denazaré dijo', correccion: 'Jesús de Nazaret dijo', motivo: 'resto de mala transcripción' }]);
  assert.equal(r.aplicados.length, 1);
});

test('la instrucción dice que la transcripción sirve para datos, no para copiar', () => {
  assert.match(R.INSTRUCCION_REVISION, /LA TRANSCRIPCIÓN ES AUTOMÁTICA/);
  assert.match(R.INSTRUCCION_REVISION, /Nunca cambies el guion\s+para que se parezca a la transcripción/);
});

// ── LO REAL (20-11-2026) ─────────────────────────────────────────────────────────────────
test('lo real: la instrucción lleva las cinco reglas y las muletillas, y pide arreglos comprobables', () => {
  const t = R.instruccionReal();
  for (const n of ['1. Afirma un hecho', '2. Cuenta como de hoy', '3. Une dos hechos como causa', '4. Usa una de estas frases', '5. Riñe al espectador']) assert.ok(t.includes(n), 'falta: ' + n);
  assert.ok(t.includes('«y aquí es donde»') && t.includes('«la próxima vez que»') && !t.includes('[TICS]'));
  assert.ok(t.includes('{"arreglos":[{"fragmento"'));
  assert.ok(R.instruccionReal(["solo esta"]).includes('«solo esta»'));
});

test('lo real: no se aplica un arreglo que solo añade «según…» o una dirección web; uno de verdad, sí', () => {
  const g = 'Libia quedó destruida. ¿Por qué esta vez fue distinto? Chevron firmó un contrato.';
  const r = R.aplicarArreglos(g, [
    { fragmento: 'Libia quedó destruida.', correccion: 'Libia quedó destruida, según la BBC.', motivo: 'regla 1' },
    { fragmento: 'Chevron firmó un contrato.', correccion: 'Chevron firmó un contrato, según efe.com.', motivo: 'regla 1' },
    { fragmento: '¿Por qué esta vez fue distinto?', correccion: 'Porque esta vez fue distinto.', motivo: 'falsa pregunta' },
  ]);
  assert.deepStrictEqual(r.descartados.map(d => d.por), ['solo añade «según…»', 'mete una dirección web, que la voz leería tal cual']);
  assert.strictEqual(r.aplicados.length, 1, 'la falsa pregunta se arregla igual');
  const w = R.aplicarArreglos('Chevron firmó.', [{ fragmento: 'Chevron firmó.', correccion: 'Chevron firmó un convenio, como cuenta efe.com.', motivo: 'regla 1' }]);
  assert.strictEqual(w.descartados[0].por, 'mete una dirección web, que la voz leería tal cual');
});
