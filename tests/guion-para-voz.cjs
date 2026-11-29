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

// ── LO QUE SE OYE MAL AUNQUE EL TEXTO ESTE BIEN ──────────────────────────────────────────
//
// Añadido el 4-11-2026 tras medir un video real: 182 s de voz con 1,2 s de silencio EN
// TOTAL y 62 puntos en el guion. La voz no respiraba nunca y John oia palabras atropelladas.
// Las tres causas se pueden ver en el texto, gratis, antes de gastar un credito.

test('avisa de las cifras: la voz decide sola cómo leerlas', () => {
  const a = G.avisosDelGuion('Se vota el Congreso, los 435 de la Cámara y 35 del Senado.');
  const c = a.find(x => x.clave === 'cifras');
  assert.ok(c, 'tiene que avisar');
  assert.match(c.texto, /435/, 'y decir cuáles son');
});

test('no avisa de cifras cuando están escritas en palabras', () => {
  const a = G.avisosDelGuion('Se vota el Congreso, los cuatrocientos treinta y cinco de la Cámara.');
  assert.ok(!a.some(x => x.clave === 'cifras'), 'un aviso que salta sin motivo se ignora a la semana');
});

test('avisa de la frase larga, que es la que se lee atropellada', () => {
  const larga = 'Sino porque el poder en Estados Unidos está diseñado para que nadie pueda avanzar '
    + 'si no tiene la chequera de su lado y eso es justo lo que se vota este martes de noviembre.';
  const c = G.avisosDelGuion(larga).find(x => x.clave === 'frase-larga');
  assert.ok(c, 'más de 22 palabras tiene que avisar');
  assert.match(c.texto, /atropellada/);
});

test('una frase normal no dispara el aviso de larga', () => {
  const a = G.avisosDelGuion('El presidente propone. Pero el Congreso dispone. Y sin dinero, nada avanza.');
  assert.ok(!a.some(x => x.clave === 'frase-larga'));
});

test('avisa de «la tensión», que se oye «la atención»', () => {
  // COMPROBADO contra la voz real: no lo arregla ninguna pausa, sólo reescribirlo.
  const c = G.avisosDelGuion('La tensión con Irán no es un titular lejano.')
    .find(x => x.clave === 'se-oye-otra-cosa');
  assert.ok(c, 'tiene que avisar');
  assert.match(c.texto, /atención/);
  assert.match(c.texto, /las tensiones/, 'y decir con qué cambiarlo');
});

test('la forma ya corregida no vuelve a avisar', () => {
  for (const bueno of ['Las tensiones con Irán no son un titular lejano.',
    'Hay tensión con Irán. No es un titular lejano.']) {
    assert.ok(!G.avisosDelGuion(bueno).some(x => x.clave === 'se-oye-otra-cosa'), bueno);
  }
});

test('ninguno de los tres avisos nuevos para la generación', () => {
  // Son cosas que mejoran el audio, no que lo rompan: se enseñan y John decide.
  const a = G.avisosDelGuion('La tensión con Irán. Los 435 de la Cámara.');
  for (const x of a.filter(y => ['cifras', 'frase-larga', 'se-oye-otra-cosa'].includes(y.clave)))
    assert.equal(x.nivel, 'aviso', x.clave + ' no puede ser grave');
});

test('el pulido puede meter etiquetas de pausa sin que el control lo rechace', () => {
  // Las etiquetas son lo ÚNICO que esta voz obedece (medido: 0,23 s -> 2,25 s de silencio),
  // así que `controlarPulido` no puede tomarlas por contenido inventado.
  const antes = 'El presidente propone. Pero el Congreso dispone. Y sin dinero, las órdenes se quedan en el aire. '
    + 'Piensa en esto. Un millón de deportaciones al año. Detrás hay contratos, vuelos y centros de detención.';
  const despues = antes.replace(/\. /g, '. <break time="0.4s" /> ');
  const r = G.controlarPulido(antes, despues);
  assert.ok(r.vale, 'el control lo rechazó: ' + r.motivo);
});

// ── LA VOZ CLONADA (20-11-2026) ────────────────────────────────────────────────────────
// La parte 4 del prompt maestro esta medida contra ElevenLabs. Con una voz de OmniVoice el
// guion se escribe con otras reglas y los avisos miran otras cosas. Lo que se defiende: que
// con ElevenLabs NO cambie nada, y que con la clonada las reglas lleguen SIEMPRE, tambien
// con un estilo elegido y aunque alguien reescriba el prompt maestro.
const MAESTRO = fs.readFileSync(path.resolve(__dirname, '..', 'src/prompt-maestro.txt'), 'utf8');
const NOTICIA = 'Mientras el mundo mira GTA 6, la cadena NBC y la agencia EFE cuentan otra cosa. NO es poco.';

test('con ElevenLabs las siglas no avisan: los avisos de siempre no cambian', () => {
  assert.deepStrictEqual(G.avisosDelGuion(NOTICIA, '', null), G.avisosDelGuion(NOTICIA, '', null, false));
  assert.ok(!claves(G.avisosDelGuion(NOTICIA, '', null)).includes('siglas'));
});

test('con la voz clonada avisa de las siglas, pero no de EFE ni de un NO en mayúsculas', () => {
  const a = G.avisosDelGuion(NOTICIA, '', null, true).find(x => x.clave === 'siglas');
  assert.ok(a, 'tiene que avisar de GTA y NBC');
  assert.ok(a.texto.includes('GTA') && a.texto.includes('NBC'));
  assert.ok(!a.texto.includes('EFE') && !/[(, ]NO[,)]/.test(a.texto));
  assert.strictEqual(a.nivel, 'aviso');
  const limpio = 'Mientras el mundo mira ge te a seis, la cadena ene be ce cuenta otra cosa.';
  assert.ok(!claves(G.avisosDelGuion(limpio, '', null, true)).includes('siglas'));
});

test('con la voz clonada caza las parejas medidas con ella, y con ElevenLabs no', () => {
  const g = 'Dicen que no está probado. Y se rompió el alto el fuego.';
  const con = G.avisosDelGuion(g, '', null, true).filter(x => x.clave === 'se-oye-otra-cosa');
  assert.strictEqual(con.length, 2);
  assert.strictEqual(G.avisosDelGuion(g, '', null).filter(x => x.clave === 'se-oye-otra-cosa').length, 0);
});

test('la parte 4 se cambia entera por la de la voz clonada y lo demás queda igual', () => {
  const r = G.plantillaParaVozClonada(MAESTRO);
  assert.ok(r.sustituida, 'el prompt maestro real tiene su parte 4');
  const corte = MAESTRO.indexOf('4. CÓMO SE ESCRIBE');
  assert.strictEqual(r.plantilla.slice(0, corte), MAESTRO.slice(0, corte), 'las partes 1 a 3 no se tocan');
  assert.ok(r.plantilla.includes('ene be ce') && r.plantilla.includes('NUNCA DOS NOMBRES EXTRANJEROS'));
  assert.ok(!r.plantilla.includes('ElevenLabs'), 'no queda nada de la otra voz');
  assert.ok(r.plantilla.trimEnd().endsWith('Transcripción a reescribir: [TRANSCRIPCIÓN]'));
  assert.strictEqual(r.plantilla.split('4. CÓMO SE ESCRIBE').length, 2, 'una sola parte 4');
});

test('un estilo elegido conserva las reglas de la voz clonada', () => {
  const PE = compila('src/main/prompt-estilo.ts');
  const ficha = { bloquePrompt: Array(60).fill('palabra').join(' '), ticsQueNoSeCopian: [] };
  const a = PE.aplicarEstilo(G.plantillaParaVozClonada(MAESTRO).plantilla, ficha);
  assert.ok(a.ok, a.motivo);
  assert.ok(a.plantilla.includes('ene be ce') && !a.plantilla.includes('ElevenLabs'));
});

test('si el prompt maestro pierde su parte 4, las reglas de la voz clonada llegan igual', () => {
  const sin = 'Rol: guionista.\n1. Estilo.\nTranscripción a reescribir: [TRANSCRIPCIÓN]';
  const r = G.plantillaParaVozClonada(sin);
  assert.strictEqual(r.sustituida, false);
  assert.ok(r.plantilla.includes('MANDAN') && r.plantilla.includes('ene be ce'));
  assert.ok(r.plantilla.indexOf('ene be ce') < r.plantilla.indexOf('Transcripción a reescribir:'));
});
