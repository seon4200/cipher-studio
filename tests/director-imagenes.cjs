'use strict';
// EL CONTRATO DE `imageSearch`: busqueda de imagenes precisas, aparte de `searchQueries`.
//
// `searchQueries` tiene un tope de dos y su segunda consulta es generica A PROPOSITO (red de
// seguridad contra quedarse sin nada): eso es lo que llenaba los huecos con relleno. `imageSearch`
// es opcional, asi que un plan guardado antes de existir sigue cargando; y se NORMALIZA en vez de
// rechazar, porque cada plan devuelto es otra llamada al director.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, validar, INSTRUCCIONES;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-dirimg-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/director/validate.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'v.cjs') });
  validar = require(path.join(temp, 'v.cjs')).validateDirectorProposal;
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/shared/director-instrucciones.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, 'i.cjs') });
  INSTRUCCIONES = require(path.join(temp, 'i.cjs')).INSTRUCCIONES_DIRECTOR;
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const visualProposal = { idea: 'El polvo cruza el océano', visibleTarget: 'penacho de polvo desde satélite', relation: 'literal',
  rationale: 'La frase describe un fenómeno observable.', essentialElements: ['penacho de polvo'], optionalDetails: [] };
const entrada = { scenes: [{ id: 's1' }] };
const escena = (extra = {}) => ({ scenes: [{ id: 's1', visualIntent: 'El polvo del Sahara', visualProposal, searchQueries: ['dust cloud ocean', 'desert wind'],
  sourceStart: 0, onScreenTitle: 'El polvo cruza', onScreenLabels: ['POLVO'], onScreenCaption: '', ...extra }] });
const decision = (extra) => validar(entrada, escena(extra))[0];

test('una busqueda de imagenes valida llega tal cual a la decision', () => {
  const d = decision({ imageSearch: { queries: ['Bodélé Depression dust storm satellite', 'dry lake bed Chad desert'],
    mustShow: 'Imagen de satélite de la depresión de Bodélé con polvo' } });
  assert.deepEqual(d.imageSearch.queries, ['Bodélé Depression dust storm satellite', 'dry lake bed Chad desert']);
  assert.equal(d.imageSearch.mustShow, 'Imagen de satélite de la depresión de Bodélé con polvo');
});

test('sin imageSearch la decision es la de siempre: un plan antiguo sigue cargando', () => {
  const d = decision({});
  assert.equal(d.imageSearch, undefined);
  assert.deepEqual(d.searchQueries, ['dust cloud ocean', 'desert wind']);
});

// DOS CONSULTAS, NO CUATRO. Cada consulta extra es un peldaño entero (~20 s). MEDIDO sobre 589
// peldaños reales: el 1º acerto 27 de 222 y el 2º 23 de 195, pero el 3º solo 7 de 172. Y el tercero
// era el GENERICO, el que traia el relleno. La instruccion pide dos; esto lo comprueba.
test('se normaliza, no se rechaza: recorta a DOS, quita repetidas, vacias y largas', () => {
  const d = decision({ imageSearch: { queries: ['  Saharan   dust plume ', 'saharan dust plume', '', 'a'.repeat(101), 'dust over ocean', 'satellite dust', 'desert dust', 'quinta'],
    mustShow: 'x'.repeat(500) } });
  assert.deepEqual(d.imageSearch.queries, ['Saharan dust plume', 'dust over ocean']);
  assert.equal(d.imageSearch.mustShow.length, 240);
});

// ── foto o diagrama: la decisión más importante del campo ───────────────────────────────────────
//
// MEDIDO comparando las frases que encontraron imagen con las que no, en siete pasadas reales:
// un LUGAR o un hecho visible SI aparece ("Los Álamos", "el fondo seco de un lago gigante"); un
// PROCESO, algo INVISIBLE o una METAFORA no aparece NUNCA ("el calcio avanza como una ola", "el
// móvil guarda una carga eléctrica diminuta"). Para esas no hay foto en ninguna fuente, y buscarla
// gasta ~20 s por consulta para dejar la escena vacía: van a una estructura que las explique.
test('kind "diagrama" descarta las consultas: de eso no hay foto que buscar', () => {
  const d = decision({ imageSearch: { kind: 'diagrama', queries: ['calcium wave cell'], mustShow: 'el calcio avanzando como una ola' } });
  assert.equal(d.imageSearch.kind, 'diagrama');
  assert.deepEqual(d.imageSearch.queries, []);                                   // aunque el modelo las mande, no se usan
  assert.equal(d.imageSearch.mustShow, 'el calcio avanzando como una ola');      // el porqué se conserva para el parte
});

test('kind "foto" conserva las consultas, y sin kind se trata como foto (planes antiguos)', () => {
  const con = decision({ imageSearch: { kind: 'foto', queries: ['Los Alamos laboratory'], mustShow: 'x' } });
  assert.equal(con.imageSearch.kind, 'foto');
  assert.deepEqual(con.imageSearch.queries, ['Los Alamos laboratory']);
  const sin = decision({ imageSearch: { queries: ['Los Alamos laboratory'], mustShow: 'x' } });
  assert.equal(sin.imageSearch.kind, 'foto');
  assert.deepEqual(sin.imageSearch.queries, ['Los Alamos laboratory']);
});

test('un kind inventado no se cuela: cualquier cosa que no sea "diagrama" es foto', () => {
  for (const kind of ['DIAGRAMA', 'dibujo', 42, null, {}])
    assert.equal(decision({ imageSearch: { kind, queries: ['algo'], mustShow: 'x' } }).imageSearch.kind, 'foto');
});

test('una sola consulta precisa es válida: vale más una buena que una de relleno', () => {
  const d = decision({ imageSearch: { queries: ['Bodélé Depression dust storm satellite'], mustShow: 'la depresión de Bodélé' } });
  assert.deepEqual(d.imageSearch.queries, ['Bodélé Depression dust storm satellite']);
});

test('si no queda ninguna consulta util el campo no existe, y la escena busca como antes', () => {
  for (const imageSearch of [{ queries: [], mustShow: 'algo' }, { queries: ['', '  '], mustShow: '' }, { queries: [42, null], mustShow: '' },
    { queries: 'no es una lista' }, { mustShow: 'sin consultas' }, 'cadena', 7, [], null]) {
    const d = decision({ imageSearch });
    assert.equal(d.imageSearch, undefined, JSON.stringify(imageSearch));
    assert.deepEqual(d.searchQueries, ['dust cloud ocean', 'desert wind']);
  }
});

test('mustShow ausente o invalido se guarda vacio, sin tumbar la busqueda', () => {
  assert.equal(decision({ imageSearch: { queries: ['Saharan dust plume'] } }).imageSearch.mustShow, '');
  assert.equal(decision({ imageSearch: { queries: ['Saharan dust plume'], mustShow: 12 } }).imageSearch.mustShow, '');
});

// UNA FALTA DE FORMA NO PUEDE TIRAR EL VÍDEO ENTERO.
//
// Este `if` rechazaba la propuesta COMPLETA -- 35 o 50 escenas -- en cuanto una sola traía una
// consulta repetida, una tercera de más o un texto largo, y el mensaje no decía ni cuál ni por
// qué: "El director devolvió una búsqueda o intervalo inválido". MEDIDO: dos vídeos grandes
// seguidos bloqueados así (50 escenas con Gemini, 35 con ChatGPT).
//
// Quitar lo sobrante no es inventar: no añade nada que el director no escribiera. Lo que no se
// puede deducir sin inventar -- una escena sin ninguna consulta, un `sourceStart` que no es un
// número -- sigue siendo fatal, y ahora el error dice QUÉ escena y QUÉ regla.
test('lo recuperable se arregla en vez de tirar el vídeo: repetidas, sobrantes y texto largo', () => {
  const extra = { imageSearch: { queries: ['a', 'b', 'c'], mustShow: '' } };
  // Una tercera consulta sobra: se queda con dos.
  assert.deepEqual(validar(entrada, escena({ searchQueries: ['uno', 'dos', 'tres'], ...extra }))[0].searchQueries,
    ['uno', 'dos']);
  // Repetida (el director a veces escribe la misma dos veces): se cae sola.
  assert.deepEqual(validar(entrada, escena({ searchQueries: ['same', ' SAME '], ...extra }))[0].searchQueries,
    ['same']);
  // Texto larguísimo: se recorta, no se tira.
  const larga = validar(entrada, escena({ searchQueries: ['x'.repeat(101)], ...extra }))[0];
  assert.equal(larga.searchQueries[0].length, 100);
  // Y `keyword` va SIEMPRE con la primera consulta, aunque el director mande otro.
  assert.equal(validar(entrada, escena({ searchQueries: ['uno', 'dos'], keyword: 'otro', ...extra }))[0].keyword, 'uno');
});

test('lo que NO se puede deducir sin inventar sigue siendo fatal, y dice qué escena', () => {
  const extra = { imageSearch: { queries: ['a'], mustShow: '' } };
  for (const [malo, texto] of [
    [{ visualIntent: '' }, /no trae .?visualIntent/],
    [{ sourceStart: 'ayer' }, /no es un número/],
    [{ sourceStart: -7 }, /negativo y no es -1/],
  ]) {
    const e = (() => { try { validar(entrada, escena({ ...malo, ...extra })); return null; } catch (x) { return x; } })();
    assert.ok(e, 'tenía que fallar con ' + JSON.stringify(malo));
    assert.equal(e.code, 'PLAN_RESPONSE');
    assert.match(e.message, texto);
    assert.match(e.message, /escena "/, 'el error tiene que decir QUÉ escena: ' + e.message);
  }
  // El -1 es una respuesta válida: "el original no trata esto".
  assert.equal(validar(entrada, escena({ sourceStart: -1, ...extra }))[0].sourceStart, -1);
});

// UNA ESCENA SIN CONSULTAS DE STOCK ES VÁLIDA, Y ES LO NORMAL EN UN DIAGRAMA.
//
// `searchQueries` busca VÍDEO de stock. Cuando el director marca la escena como `diagrama` --
// una cualidad, un proceso interno, una cifra -- no hay vídeo de stock que valga, y la propia
// instrucción le dice que deje la lista vacía. VISTO EN PANTALLA: "El director falló en la
// escena 4: la escena no trae ninguna consulta utilizable", y con ella cayeron las otras 34.
test('una escena sin consultas de stock entra igual: el stock la deja sin plano y sigue', () => {
  const extra = { imageSearch: { kind: 'diagrama', queries: [], mustShow: 'una estructura' } };
  for (const sin of [{ searchQueries: [] }, { searchQueries: ['  ', ''] }]) {
    const d = validar(entrada, escena({ ...sin, ...extra }))[0];
    assert.deepEqual(d.searchQueries, [], 'no se inventa ninguna consulta');
    assert.equal(d.keyword, '');
    assert.ok(d.visualIntent, 'lo demás de la escena se conserva');
  }
});

// La instruccion vive en `shared/director-instrucciones.ts` desde que Claude tambien dirige: la
// leen los DOS proveedores, asi que una mejora vale para ambos y los videos se pueden comparar.
test('la instruccion del director pide DOS consultas precisas y prohibe la generica', async () => {
  const runtime = await fs.readFile(path.join(__dirname, '../src/shared/director-instrucciones.ts'), 'utf8');
  assert.match(runtime, /"imageSearch":\{"kind":"foto\|diagrama","queries":\["\.\.\."\],"mustShow":"\.\.\."\}/);   // en el formato de respuesta
  assert.match(runtime, /EXACTAMENTE DOS consultas/);
  assert.match(runtime, /LAS DOS tienen que ser PRECISAS/);
  assert.match(runtime, /SÍ lleva nombres propios/);                                                    // lo contrario de lo que decia antes
  assert.match(runtime, /PROHIBIDO escribir una consulta que sirva para cualquier tema/);
  assert.match(runtime, /Si no se te ocurren dos consultas precisas, manda solo una/);
  // Y la decisión previa: ¿la frase NOMBRA algo fotografiable?
  //
  // LA PREGUNTA CAMBIÓ, y este test cambió con ella. Antes se preguntaba si podía existir una foto
  // "de lo que dice la frase", y en la duda se marcaba "diagrama". MEDIDO en un vídeo real de 14
  // escenas: 14 "diagrama", cero búsquedas, cero imágenes. Ahora se pregunta por lo que la frase
  // NOMBRA -- un sujeto, un objeto, un lugar, un oficio, una acción -- y en la duda se intenta.
  assert.match(runtime, /ANTES DE ESCRIBIR NINGUNA CONSULTA, DECIDE `kind`/);
  assert.match(runtime, /SINO SOBRE LO QUE LA FRASE NOMBRA/);
  assert.match(runtime, /EN LA DUDA, "foto"/);
  assert.match(runtime, /kind "diagrama" SOLO cuando lo que la frase nombra no se puede fotografiar/);
  assert.match(runtime, /CALIBRACIÓN/);
  // Soltar la regla NO es permitir el relleno: ese sigue prohibido con sus ejemplos medidos.
  assert.match(runtime, /LO QUE SIGUE PROHIBIDO ES EL RELLENO/);
  assert.match(runtime, /un hombre con un trofeo/);
  // Y la regla vieja no puede volver sin que esto lo diga.
  assert.doesNotMatch(runtime, /EN LA DUDA, "diagrama"/);
  assert.doesNotMatch(runtime, /No marques "foto" por si acaso/);
  // La segunda consulta NO puede volver a ser una red de seguridad generica: eso era la causa 1 del relleno.
  assert.doesNotMatch(runtime, /MÁS ESPECÍFICA a la más general/);
});

// ── ICONOS POR FUNCION ───────────────────────────────────────────────────────────────────────
//
// El director responde ANTES de que Jev elija plantilla, asi que no puede rellenar ranuras por
// nombre: contesta cuatro funciones de la frase y el emparejamiento se hace al construir la
// escena. Eso evita una segunda llamada al modelo, que a 1.800 videos al mes se nota.
//
// Lo que se fija aqui es que la respuesta del modelo NO se da por buena: es la misma regla que
// con las consultas. Un nombre con forma rara se tira, no tumba el plan entero.

test('los cuatro campos de icono llegan a la decision', () => {
  const d = decision({ icons: { sujeto: 'alarm-clock', contrario: 'footprints', meta: 'graduation-cap',
    opciones: ['microscope', 'school', 'building-2'] } });
  assert.deepEqual(d.icons, { sujeto: 'alarm-clock', contrario: 'footprints', meta: 'graduation-cap',
    opcion1: 'microscope', opcion2: 'school', opcion3: 'building-2' });
});

test('sin icons la decision es la de siempre: un plan antiguo sigue cargando', () => {
  assert.equal(decision({}).icons, undefined);
  // Un `icons` que no deja ningun nombre valido tampoco crea el campo: nada que emparejar.
  assert.equal(decision({ icons: { sujeto: 'NO VALE ESTO' } }).icons, undefined);
});

test('solo se guardan los campos que el director dio de verdad', () => {
  // Los cuatro son opcionales a proposito: una ranura sin icono se dibuja como siempre, y eso es
  // mejor que un icono inventado. Es la misma regla que con las fotos.
  assert.deepEqual(decision({ icons: { sujeto: 'repeat' } }).icons, { sujeto: 'repeat' });
});

test('un nombre con forma de lucide pasa; cualquier otra cosa se tira', () => {
  const d = decision({ icons: { sujeto: '  Graduation-Cap  ', contrario: 'con espacios', meta: 'guion--doble',
    opciones: ['book-open', 42, '', 'x', 'un-nombre-larguisimo-que-nadie-escribiria-jamas-asi'] } });
  assert.equal(d.icons.sujeto, 'graduation-cap', 'se normaliza a minúsculas y sin espacios');
  assert.equal(d.icons.contrario, undefined);
  assert.equal(d.icons.meta, undefined, 'dos guiones seguidos no es un nombre de lucide');
  // Tres como mucho: R48 es la unica plantilla con alternativas y tiene tres tarjetas.
  assert.deepEqual([d.icons.opcion1, d.icons.opcion2, d.icons.opcion3], ['book-open', 'x', undefined]);
});

test('nunca entran mas de tres opciones, aunque el director mande diez', () => {
  const d = decision({ icons: { opciones: ['a', 'b', 'c', 'd', 'e'] } });
  assert.deepEqual(Object.keys(d.icons).sort(), ['opcion1', 'opcion2', 'opcion3']);
});

// ── LA REGLA DEL NOMBRE PROPIO, POR ESCRITO EN LA INSTRUCCION ─────────────────────────────────
//
// Esto no comprueba lo que decide el modelo -- eso cuesta una llamada y red --, sino que la regla
// SIGA ESCRITA. Hoy se ha perdido dos veces una regla que solo vivía en un documento, así que esta
// se queda anclada aquí: si alguien la borra del prompt, el test cae y se entera.
//
// MEDIDO contra la API el 23-10-2026, las mismas ocho escenas con las dos instrucciones:
// las viejas acertaron 7 de 8 (mandaban a Gandalf a diagrama) y las nuevas 8 de 8, sin mover ni
// un nombre inventado para el guion.

test('la instrucción manda a "foto" la ficción CONOCIDA, no solo lo real', () => {
  // Las dos mitades de la regla, cada una anclada a algo que sale UNA sola vez: la frase
  // "FICCIÓN CONOCIDA" aparece dos veces y un test que solo la buscara no veía borrarse una.
  assert.ok(INSTRUCCIONES.includes('UN NOMBRE PROPIO CONOCIDO ES SIEMPRE "foto"'), 'falta la regla');
  assert.ok(INSTRUCCIONES.includes('entran IGUAL un personaje, un lugar o una obra de FICCIÓN CONOCIDA'),
    'falta que la ficción conocida ENTRE como foto');
  assert.ok(INSTRUCCIONES.includes('OJO, ESTO NO INCLUYE LA FICCIÓN CONOCIDA'),
    'falta la salvedad en la rama de diagrama');
});

test('la instrucción conserva la prueba que vale para cualquier tema', () => {
  // No es "¿es anime?" sino "¿existe fuera de este guion?".
  assert.ok(INSTRUCCIONES.includes('existe FUERA de este guion'), 'falta la prueba del nombre');
});

test('la instrucción sigue mandando a diagrama lo inventado para el guion', () => {
  assert.match(INSTRUCCIONES, /SOLO EXISTE DENTRO DE ESTE GUION/);
  assert.match(INSTRUCCIONES, /Composio|FireCloud/);
});

test('la instrucción pide el nombre completo y de dónde sale', () => {
  // "Megumi" a secas trae a otra; el nombre suelto es ambiguo.
  assert.match(INSTRUCCIONES, /ESCRIBE EL NOMBRE COMPLETO/);
});

test('las consultas de STOCK siguen SIN nombres propios', () => {
  // Pexels y Pixabay no tienen a Megumi: esa prohibición es correcta y no se toca.
  assert.match(INSTRUCCIONES, /Evita nombres propios de personajes de ficción, marcas y títulos de obras/);
});

// ── EL PASO CERO: LEER EL GUION ENTERO ANTES DE DECIDIR ──────────────────────────────────────
//
// MEDIDO el 23-10-2026: un guion sobre Alexandra Elbakyan y Sci-Hub llegó de Whisper como
// "Aleksandra El Baquian" y "SciHop". El director los dio por inventados, decidió que la mujer era
// FICTICIA ("la persecución pertenece al relato y no identifica un hecho real fotografiable"),
// marcó las 13 escenas como diagrama y no escribió NI UNA consulta: el vídeo salió con un clip de
// stock y cero imágenes. Con las mismas 13 escenas, otro director reconstruyó los dos nombres por
// el contexto y devolvió 13 de 13 con consultas.

test('la instrucción obliga a leer el guion entero antes de decidir', () => {
  assert.ok(INSTRUCCIONES.includes('PASO CERO, ANTES DE DECIDIR NINGUNA ESCENA: LEE EL GUION ENTERO'),
    'falta el paso cero');
});

test('la instrucción avisa de que los nombres llegan rotos de la transcripción', () => {
  assert.ok(INSTRUCCIONES.includes('LLEGAN DE UNA TRANSCRIPCIÓN AUTOMÁTICA Y VIENEN ROTOS'),
    'falta el aviso de la transcripción');
  assert.ok(INSTRUCCIONES.includes('NO es necesariamente inventado'),
    'falta que un nombre irreconocible NO se dé por inventado');
});

test('la instrucción impide tomar por ficción un hecho real contado con pregunta retórica', () => {
  assert.ok(INSTRUCCIONES.includes('no convierte en ficción a la persona'),
    'falta la regla de la pregunta retórica');
});

test('el nombre corregido tiene que quedar a la vista en la traza', () => {
  // Sin esto la corrección es invisible y no se puede auditar, que es como se perdió un día entero.
  assert.ok(INSTRUCCIONES.includes('ESCRÍBELO YA CORREGIDO'), 'falta que el nombre corregido se escriba');
});
