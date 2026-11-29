/**
 * ESTILOS NARRATIVOS · fase 3, la ficha y el dosier dentro de la reescritura.
 *
 *   node --test tests/prompt-estilo.cjs
 *   npm run test:prompt-estilo
 *
 * LO PRIMERO QUE CLAVA: CON «MI ESTILO» EL PROMPT SALE LETRA POR LETRA COMO EL 6-11-2026.
 * `tests/fixtures/duracion-guion-congelado-2026-11-06.ts` es una copia de `duracion-guion.ts`
 * hecha ANTES de tocarlo. Se comparan los dos con el prompt maestro real, todas las duraciones y
 * con y sin gancho. Si un dia se cambia la reescritura de John A PROPOSITO (los cortos que se pasan
 * de largo, por ejemplo), este test fallara: se actualiza la copia congelada sabiendo lo que se
 * cambia, no antes.
 *
 * Despues: que con un estilo se quede la base de John y se vaya solo la forma de narrar, que un
 * prompt maestro cambiado NO deje pasar un estilo a medias, y que el dosier llegue limpio.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prompt-estilo-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '..', entrada)],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}
process.on('exit', () => { for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} } });

const HOY = compila('tests/fixtures/duracion-guion-congelado-2026-11-06.ts');
const D = compila('src/shared/duracion-guion.ts');
const PE = compila('src/main/prompt-estilo.ts');
const MAESTRO = fs.readFileSync(path.resolve(__dirname, '..', 'src/prompt-maestro.txt'), 'utf8');

const TEXTO = 'Si te pones un traje y sales a detener ladrones, la ley no te ve como un héroe. ' +
  'En México cualquiera puede detener a alguien en flagrancia, pero tiene que entregarlo sin demora.';
const GANCHO = '¿Qué pasaría si de verdad fueras el Hombre Araña?';
const FICHA = {
  bloquePrompt: 'Abre con una pregunta que el espectador no sepa responder y no la contestes hasta el final. ' +
    'Organiza el vídeo en cuatro bloques que van de lo cotidiano a lo sorprendente. Cada bloque parte de un ' +
    'ejemplo concreto y termina con una duda que abre el siguiente. Usa analogías de la vida diaria para cada ' +
    'concepto difícil. Habla con humor seco y frases cortas, y cambia de ritmo cada pocos párrafos con una ' +
    'pregunta retórica. Cierra con una reflexión sobre lo que el tema dice de nosotros.',
  ticsQueNoSeCopian: ['Hoy, en ElCanal...', '¡No tan rápido!', 'Fijaos', '"Os contamos"']
};

// ── «Mi estilo», idéntico ──────────────────────────────────────────────────────────────
test('mi estilo: el prompt sale letra por letra como el de la copia congelada, en todas las duraciones', () => {
  let casos = 0;
  for (const plantilla of [MAESTRO, 'Escribe algo.\nTranscripción a reescribir: [TRANSCRIPCIÓN]', 'Sin marca: [TRANSCRIPCIÓN]']) {
    for (const minutos of [null, ...HOY.DURACIONES]) {
      for (const gancho of [undefined, '', GANCHO]) {
        const antes = HOY.construirPrompt(plantilla, TEXTO, minutos, gancho);
        assert.strictEqual(D.construirPrompt(plantilla, TEXTO, minutos, gancho), antes);
        assert.strictEqual(D.construirPrompt(plantilla, TEXTO, minutos, gancho, undefined), antes);
        assert.strictEqual(D.construirPrompt(plantilla, TEXTO, minutos, gancho, ''), antes);
        casos++;
      }
    }
  }
  assert.strictEqual(casos, 3 * 7 * 3);
});

test('mi estilo: un dosier vacío o roto no añade nada, así que el prompt tampoco cambia', () => {
  for (const roto of [null, undefined, {}, { datos: [] }, { datos: 'x' }, { datos: [{ dato: '' }, { dato: 'dos' }, 7] }]) {
    const d = PE.datosDelDosier(roto);
    assert.deepStrictEqual(d, { escritor: '', revisor: '', n: 0 });
    assert.strictEqual(D.construirPrompt(MAESTRO, TEXTO, 3, GANCHO, d.escritor), HOY.construirPrompt(MAESTRO, TEXTO, 3, GANCHO));
  }
});

// ── Con un estilo ──────────────────────────────────────────────────────────────────────
test('estilo: se queda la base de John y la parte 4 entera; se va su forma de narrar', () => {
  const r = PE.aplicarEstilo(MAESTRO, FICHA);
  assert.ok(r.ok, r.motivo);
  const p = r.plantilla;
  // La base: rol, cámara, México, 22 palabras, no repetir, el gancho probado, el cierre sin pedir nada.
  for (const queda of ['Rol: Eres mi guionista', 'el guion lo narra mi voz sobre imágenes', 'Audiencia: México y Latinoamérica',
    // Desde el 20-11-2026 lo real también es base: vale para cualquier estilo.
    'TODO LO QUE CUENTO PASÓ', 'LA VERSIÓN OFICIAL, PRIMERO Y COMPLETA',
    'NINGUNA FRASE PASA DE 22 PALABRAS', 'NO TE REPITAS', 'PROHIBIDO el clickbait genérico', 'la primera frase debe poder leerse sola',
    'NO pidas comentarios, ni que te sigan, ni que compartan']) {
    assert.ok(p.includes(queda), 'falta: ' + queda);
  }
  // La parte 4 (la voz de ElevenLabs) y la línea de la transcripción, intactas hasta el final.
  const parte4 = MAESTRO.slice(MAESTRO.indexOf('4. CÓMO SE ESCRIBE'));
  assert.ok(p.endsWith(parte4));
  // Lo de antes de la parte 1, intacto.
  assert.ok(p.startsWith(MAESTRO.slice(0, MAESTRO.indexOf('1. Estilo y Tono'))));
  // La forma de narrar de John, fuera.
  for (const se_va of ['Ingeniería Social Narrativa', 'Neuro-traducción', 'Frases Puente de Tensión', 'El Efecto Espejo',
    'Planteamiento del Problema', 'Desarrollo Analítico', 'Aterrizaje / El Costo Real', 'Cierre de Empoderamiento', 'frente al sistema',
    // El gancho de John (las palabras del original) se va: con un estilo manda el gancho del estilo.
    '1. El Gancho Orgánico', 'SUS PRIMERAS PALABRAS SE CONSERVAN TAL CUAL', 'SI EL ORIGINAL EMPIEZA CON UNA PREGUNTA']) {
    assert.ok(!p.includes(se_va), 'sigue: ' + se_va);
  }
  // La ficha, dentro, y sus tics prohibidos.
  assert.ok(p.includes(FICHA.bloquePrompt));
  assert.ok(p.includes('«Hoy, en ElCanal...»') && p.includes('«Fijaos»') && p.includes('«Os contamos»'));
  assert.ok(p.includes('mandan ellas') && p.includes('sin títulos, ni subtítulos, ni números de bloque'));
  assert.ok(p.includes('1. El gancho (los primeros segundos): el que describe el estilo de la parte 1, aunque el texto de origen empiece de otra forma.'));
  assert.ok(p.includes('Del texto de origen NO se copia ninguna frase, tampoco la primera'));
});

test('estilo: el prompt final lleva la duración y la transcripción una sola vez, y NO el gancho del original', () => {
  const r = PE.aplicarEstilo(MAESTRO, FICHA);
  const final = PE.promptConEstilo(r.plantilla, TEXTO, 5);
  assert.ok(!final.includes('[TRANSCRIPCIÓN]'));
  assert.strictEqual(final.split(TEXTO).length - 1, 1);
  assert.ok(final.includes(HOY.reglasDeDuracion(5)));
  assert.ok(!final.includes('EMPIEZA EL GUION CON ESAS PALABRAS'), 'con un estilo no se copia el arranque del original');
  assert.ok(!final.includes('GANCHO PROBADO') && !final.includes(GANCHO));
  assert.ok(final.trimEnd().endsWith('Transcripción a reescribir: ' + TEXTO));
  // Con datos, van antes de la transcripción, como con «Mi estilo».
  const d = PE.datosDelDosier({ datos: [{ dato: 'Cualquier persona puede detener a otra en flagrancia.', unaFuente: false }] });
  const conDatos = PE.promptConEstilo(r.plantilla, TEXTO, 1, d.escritor);
  assert.ok(conDatos.indexOf('DATOS INVESTIGADOS') < conDatos.lastIndexOf('Transcripción a reescribir:'));
  assert.ok(conDatos.includes(HOY.reglasDeDuracion(1)) && !conDatos.includes('EMPIEZA EL GUION CON ESAS PALABRAS'));
});

test('estilo: los números de la estructura siguen 1, 2, 3 y no queda un 4 ni un 5 de la vieja', () => {
  const p = PE.aplicarEstilo(MAESTRO, FICHA).plantilla;
  const tres = p.slice(p.indexOf('3. Estructura Obligatoria'), p.indexOf('4. CÓMO SE ESCRIBE'));
  const numeros = tres.split('\n').map(l => (l.match(/^(\d)\. /) || [])[1]).filter(Boolean);
  assert.deepStrictEqual(numeros, ['3', '1', '2', '3']);
});

test('estilo: si el prompt maestro cambió y falta una parte, NO se aplica, y dice cuál', () => {
  for (const [quita, nombre] of [['- Frases Puente', 'Frases Puente'], ['1. El Gancho', 'El Gancho'], ['2. Planteamiento', 'Planteamiento'], ['4. CÓMO SE ESCRIBE', 'CÓMO SE ESCRIBE']]) {
    const roto = MAESTRO.replace(quita, 'Otra cosa');
    const r = PE.aplicarEstilo(roto, FICHA);
    assert.strictEqual(r.ok, false);
    assert.ok(r.motivo.includes(nombre) && r.motivo.includes('Mi estilo'), r.motivo);
  }
  // Partes en otro orden, o repetidas, tampoco valen.
  const lineas = MAESTRO.split('\n');
  const i = lineas.findIndex(l => l.startsWith('- El Efecto Espejo')), j = lineas.findIndex(l => l.startsWith('- Frases Puente'));
  [lineas[i], lineas[j]] = [lineas[j], lineas[i]];
  assert.strictEqual(PE.aplicarEstilo(lineas.join('\n'), FICHA).ok, false);
  assert.strictEqual(PE.aplicarEstilo(MAESTRO + '\n- NO TE REPITAS otra vez', FICHA).ok, false);
  // Sin la prohibición del clickbait, tampoco.
  const sinClickbait = PE.aplicarEstilo(MAESTRO.replace('PROHIBIDO el clickbait', 'Vale el clickbait'), FICHA);
  assert.strictEqual(sinClickbait.ok, false);
  assert.ok(sinClickbait.motivo.includes('PROHIBIDO el clickbait'));
  // Sin la regla del cierre, tampoco: es de las que se quedan siempre.
  const sinCierre = MAESTRO.replace('NO pidas comentarios', 'Pide que comenten');
  const r = PE.aplicarEstilo(sinCierre, FICHA);
  assert.strictEqual(r.ok, false);
  assert.ok(r.motivo.includes('NO pidas comentarios'));
});

// LA RECETA «legal-actos» (plan legal, fase 3, 07-11-2026): el estilo «¿Qué pasaría legalmente si…?»
// va en tercera persona, y la línea de la parte 1 mandaba hablarle de tú al espectador.
test('receta legal-actos: se narra en tercera persona, y es lo ÚNICO que cambia del prompt', () => {
  const sin = PE.aplicarEstilo(MAESTRO, FICHA);
  const con = PE.aplicarEstilo(MAESTRO, { ...FICHA, receta: 'legal-actos' });
  assert.ok(sin.ok && con.ok);
  const a = sin.plantilla.split('\n'), b = con.plantilla.split('\n');
  assert.strictEqual(a.length, b.length);
  const distintas = a.map((l, i) => i).filter(i => a[i] !== b[i]);
  assert.strictEqual(distintas.length, 1);
  const linea = b[distintas[0]];
  assert.match(linea, /se narra en TERCERA persona: nunca se le habla al espectador de tú/);
  assert.doesNotMatch(linea, /se le habla de tú\.$/);
  assert.match(a[distintas[0]], /y al espectador se le habla de tú\.$/);
});

test('receta: sin ella, o con una que no existe, la plantilla sale igual que siempre (con el «tú»)', () => {
  const base = PE.aplicarEstilo(MAESTRO, FICHA).plantilla;
  assert.match(base, /ni números de bloque, y al espectador se le habla de tú\./);
  for (const receta of [undefined, null, '', 'otra-receta']) {
    assert.strictEqual(PE.aplicarEstilo(MAESTRO, { ...FICHA, receta }).plantilla, base, String(receta));
  }
});

// Con el plan legal, la estructura la pone el plan: sus actos siguen la historia en orden, y «no la
// cuentes en su orden» y «escríbelo en tramos» chocaban con él (ficha de John: vídeos de 97 s, 3 min).
test('receta legal-actos: la adaptación manda seguir los actos del plan, sin tramos ni «no en su orden»', () => {
  const con = PE.bloqueAdaptacion(97, 3, 'legal-actos');
  assert.match(con, /La estructura la pone EL PLAN DE ESTE GUION: cuenta sus actos en su orden/);
  assert.doesNotMatch(con, /tramos|NO resumas el texto de origen en su orden/);
  assert.match(PE.bloqueAdaptacion(97, 3), /unos 2 tramos/);
  for (const receta of [undefined, null, 'otra-receta']) {
    for (const [s, m] of [[97, 3], [97, 1], [600, 0.5], [null, 15], [60, null]])
      assert.strictEqual(PE.bloqueAdaptacion(s, m, receta), PE.bloqueAdaptacion(s, m), `${receta} ${s} ${m}`);
  }
  const a = PE.aplicarEstilo(MAESTRO, FICHA).plantilla;
  assert.strictEqual(PE.promptConEstilo(a, TEXTO, 3, 'DATOS', 97, null), PE.promptConEstilo(a, TEXTO, 3, 'DATOS', 97));
  assert.match(PE.promptConEstilo(a, TEXTO, 3, 'DATOS', 97, 'legal-actos'), /La estructura la pone EL PLAN/);
});

test('estilo: una ficha sin bloque para el guionista no se aplica', () => {
  for (const bloquePrompt of ['', 'Abre fuerte.', undefined]) {
    const r = PE.aplicarEstilo(MAESTRO, { bloquePrompt, ticsQueNoSeCopian: [] });
    assert.strictEqual(r.ok, false);
    assert.ok(/bloque para el prompt/.test(r.motivo));
  }
});

test('estilo: un [TRANSCRIPCIÓN] metido en la ficha no se come la transcripción', () => {
  const r = PE.aplicarEstilo(MAESTRO, { ...FICHA, bloquePrompt: FICHA.bloquePrompt + ' Copia aquí [TRANSCRIPCIÓN] y [ transcripcion ].',
    ticsQueNoSeCopian: ['[TRANSCRIPCIÓN]', 'Mirad'] });
  const final = D.construirPrompt(r.plantilla, TEXTO, 3);
  assert.ok(!/\[\s*transcripci[oó]n\s*\]/i.test(final));
  assert.ok(final.trimEnd().endsWith('Transcripción a reescribir: ' + TEXTO));
});

// ── El dosier ──────────────────────────────────────────────────────────────────────────
const DOSIER = { datos: [
  { dato: 'En México cualquier persona puede detener a otra en flagrancia y debe entregarla sin demora.', unaFuente: false },
  { dato: 'La usurpación de funciones se castiga con prisión de uno a seis años.', unaFuente: true },
  { dato: 'La usurpación de funciones se castiga con prisión de uno a seis años.', unaFuente: true },
  { dato: 'Un dato\ncon [TRANSCRIPCIÓN] dentro y un salto de línea.', unaFuente: false },
  { dato: 'corto' }
] };

test('dosier: cada dato en una línea, sin repetidos ni corchetes, y el de una sola fuente marcado', () => {
  const d = PE.datosDelDosier(DOSIER);
  assert.strictEqual(d.n, 3);
  assert.ok(d.escritor.includes('1. En México cualquier persona puede detener'));
  assert.ok(d.escritor.includes('2. La usurpación de funciones se castiga con prisión de uno a seis años. (solo lo cuenta un sitio: dilo con prudencia, sin escribir «según una fuente»)'));
  assert.ok(d.escritor.includes('3. Un dato con dentro y un salto de línea.'));
  assert.ok(!/[[\]]/.test(d.escritor.replace(/^\d+\. /gm, '')));
  assert.ok(d.escritor.includes('no inventes cifras'));
  assert.ok(d.revisor.includes('NO es un error'));
});

test('dosier: va el último, después del gancho, y antes de la línea de la transcripción', () => {
  const d = PE.datosDelDosier(DOSIER);
  const final = D.construirPrompt(MAESTRO, TEXTO, 3, GANCHO, d.escritor);
  const iGancho = final.indexOf('EMPIEZA EL GUION CON ESAS PALABRAS'), iDatos = final.indexOf('DATOS INVESTIGADOS QUE PUEDES USAR'), iTexto = final.lastIndexOf('Transcripción a reescribir:');
  assert.ok(iGancho > 0 && iGancho < iDatos && iDatos < iTexto, `${iGancho} ${iDatos} ${iTexto}`);
  // Y el resto del prompt es el de siempre: quitando el bloque, sale el de «Mi estilo».
  assert.strictEqual(final.replace(d.escritor + '\n', ''), HOY.construirPrompt(MAESTRO, TEXTO, 3, GANCHO));
});

test('dosier: no pasa de 40 datos ni de 400 caracteres cada uno', () => {
  // 40 desde el 20-11-2026: con 25 el revisor no veía los paralelos, que van al final.
  const muchos = { datos: Array.from({ length: 50 }, (_, i) => ({ dato: `Dato número ${i} con bastante texto ` + 'x'.repeat(600) })) };
  const d = PE.datosDelDosier(muchos);
  assert.strictEqual(d.n, 40);
  for (const l of d.escritor.split('\n').filter(l => /^\d+\. /.test(l))) assert.ok(l.length <= 410, String(l.length));
});

// ── Fase 4: una idea, sin vídeo de origen ──────────────────────────────────────────────────
test('idea: el bloque va antes de los datos y dice que los hechos salen solo de ellos', () => {
  const d = PE.datosDelDosier(DOSIER, { idea: true });
  assert.ok(d.escritor.startsWith('EL TEXTO DE ORIGEN ES SOLO LA IDEA DEL VÍDEO'));
  assert.ok(d.escritor.indexOf('SOLO LA IDEA') < d.escritor.indexOf('DATOS INVESTIGADOS QUE PUEDES USAR'));
  assert.ok(d.escritor.includes('si no está ahí, no existe') && d.escritor.includes('no se rellena con suposiciones'));
  assert.ok(d.escritor.includes('CADA DATO SE APLICA SOLO A LO QUE DICE') && d.escritor.includes('no copies su redacción jurídica'));
  assert.strictEqual(d.revisor, PE.datosDelDosier(DOSIER).revisor, 'el revisor no cambia');
  // Sin el modo idea, el dosier sale exactamente como antes.
  assert.ok(!PE.datosDelDosier(DOSIER).escritor.includes('SOLO LA IDEA'));
  // Sin datos no hay bloque: la idea sola no se manda (index.ts lo rechaza).
  assert.deepStrictEqual(PE.datosDelDosier({ datos: [] }, { idea: true }), { escritor: '', revisor: '', n: 0 });
});

test('idea: con «Mi estilo» y con un estilo, el prompt lleva la idea, el bloque y los datos, y ningún gancho del original', () => {
  const idea = '¿Qué pasaría legalmente si te conviertes en el Hombre Araña y dañas propiedades?';
  const d = PE.datosDelDosier(DOSIER, { idea: true });
  const mio = D.construirPrompt(MAESTRO, idea, 1, undefined, d.escritor);
  const conEstilo = PE.promptConEstilo(PE.aplicarEstilo(MAESTRO, FICHA).plantilla, idea, 1, d.escritor);
  for (const p of [mio, conEstilo]) {
    assert.ok(p.includes('SOLO LA IDEA') && p.includes('1. En México cualquier persona puede detener'));
    assert.ok(!p.includes('EMPIEZA EL GUION CON ESAS PALABRAS'));
    assert.ok(p.trimEnd().endsWith('Transcripción a reescribir: ' + idea));
  }
});

// ── Fase 4: el guionista solo ve los datos elegidos ───────────────────────────────────────
test('elegidos: el guionista recibe solo los elegidos, en su orden y con su encaje; el revisor, todos', () => {
  const conEleccion = { ...DOSIER, eleccion: { minutos: 1, datos: [{ n: 2, encaje: 'analogia' }, { n: 1, encaje: 'directo' }] } };
  const d = PE.datosDelDosier(conEleccion, { idea: true });
  assert.strictEqual(d.n, 2);
  assert.ok(d.escritor.startsWith('EL TEXTO DE ORIGEN ES SOLO LA IDEA'));
  assert.ok(d.escritor.includes('1. La usurpación de funciones se castiga con prisión de uno a seis años. (SOLO POR ANALOGÍA: habla de algo parecido, no de esto) (solo lo cuenta un sitio: dilo con prudencia, sin escribir «según una fuente»)'));
  assert.ok(d.escritor.includes('2. En México cualquier persona puede detener a otra en flagrancia y debe entregarla sin demora. (se aplica directamente)'));
  assert.ok(!d.escritor.includes('Un dato con'), 'el no elegido no llega');
  assert.ok(d.escritor.includes('nunca como si se aplicara') && d.escritor.includes('el final no puede dar por hecha esa pena'));
  assert.strictEqual(d.revisor, PE.datosDelDosier(DOSIER).revisor);
});

test('elegidos: una elección que no vale (números que no existen, menos de 2) no cambia nada', () => {
  for (const eleccion of [{ datos: [{ n: 9, encaje: 'directo' }, { n: 0, encaje: 'directo' }] }, { datos: [{ n: 1, encaje: 'directo' }] }, { datos: 'x' }, null]) {
    assert.deepStrictEqual(PE.datosDelDosier({ ...DOSIER, eleccion }), PE.datosDelDosier(DOSIER));
  }
});

// ── El estilo se adapta a la duración, no la limita (06-11-2026) ─────────────────────────
test('adaptación: una ficha de TikToks de 1:37 sirve para 30 s y para 15 min, y el prompt dice cómo estirarla o recortarla', () => {
  const a30 = PE.bloqueAdaptacion(97, 0.5), a1 = PE.bloqueAdaptacion(97, 1), a3 = PE.bloqueAdaptacion(97, 3), a15 = PE.bloqueAdaptacion(97, 15);
  assert.ok(a15.includes('sale de vídeos de unos 97 segundos') && a15.includes('dura unos 15 minutos'));
  assert.ok(a3.includes('cabe su patrón unas 2 veces') && a15.includes('cabe su patrón unas 9 veces'));
  for (const a of [a3, a15]) assert.ok(a.includes('cada tramo toma UN momento distinto') && !a.includes('más corto'));
  for (const a of [a30, a1, a3, a15]) assert.ok(a.includes('NO resumas el texto de origen en su orden'));
  assert.ok(a30.includes('quédate con el gancho y los giros más fuertes') && !a30.includes('tramos'));
  assert.ok(!a1.includes('tramos') && !a1.includes('más corto') && a1.includes('Conserva la forma del estilo'));
  assert.ok(PE.bloqueAdaptacion(97, null).includes('dura lo que dé el texto de origen'));
  assert.ok(!PE.bloqueAdaptacion(null, 15).includes('sale de vídeos'));
  // Una ficha larga, de vídeos de 10 min, en un guion de 1 min: se recorta.
  assert.ok(PE.bloqueAdaptacion(600, 1).includes('más corto que los vídeos del estilo'));
});

test('adaptación: va en el prompt del estilo, antes de los datos y de la transcripción; «Mi estilo» no la lleva', () => {
  const r = PE.aplicarEstilo(MAESTRO, FICHA);
  const d = PE.datosDelDosier(DOSIER);
  const p = PE.promptConEstilo(r.plantilla, TEXTO, 15, d.escritor, 97);
  const iA = p.indexOf('EL ESTILO SE ADAPTA'), iD = p.indexOf('DATOS INVESTIGADOS QUE PUEDES USAR'), iT = p.lastIndexOf('Transcripción a reescribir:');
  assert.ok(iA > 0 && iA < iD && iD < iT, `${iA} ${iD} ${iT}`);
  assert.ok(p.includes(HOY.reglasDeDuracion(15)));
  assert.ok(!D.construirPrompt(MAESTRO, TEXTO, 15, GANCHO).includes('EL ESTILO SE ADAPTA'));
});
