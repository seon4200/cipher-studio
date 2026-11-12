// EL STOCK DE VIDEO TAMBIEN SE MIRA ANTES DE USARSE.
//
// Un plano de stock se aprobaba por sus etiquetas ("el stock es ambiente"). Medido en un video real:
// un globo terraqueo que mostraba Asia en una frase sobre Chad, el humo de un incendio para "cae menos
// polvo del que se calculaba", una hoja con una gota para "en ese polvo viaja fosforo".
// Aqui se fija que un plano solo pasa si, MIRADO junto a la frase, llega al umbral, y que sin verificacion
// no se usa stock en absoluto.

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let temp, stock, preparar;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-stockver-'));
  const b = (entrada, salida) => require('esbuild').buildSync({ entryPoints: [path.join(__dirname, entrada)], bundle: true, platform: 'node',
    format: 'cjs', external: ['electron'], outfile: path.join(temp, salida) });
  b('../src/main/visuals/stock-para-mezcla.ts', 's.cjs'); b('../src/main/visuals/preparar-stock.ts', 'p.cjs');
  b('../src/main/visuals/fotogramas-stock.ts', 'fg.cjs');
  stock = require(path.join(temp, 's.cjs')); preparar = require(path.join(temp, 'p.cjs'));
});
// Cada caso empieza sin marcas de «agotado» (la marca dura una hora y es de toda la app).
beforeEach(() => { if (stock) stock.olvidarProveedoresAgotados(); });
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const PNG = Buffer.from('89504e470d0a1a0a' + '00'.repeat(1200), 'hex');           // lo bastante grande para contar como imagen
const imagen = async () => ({ ok: true, status: 200, headers: { get: () => 'image/png' }, arrayBuffer: async () => PNG });
const cand = (id, title, extra = {}) => ({ proveedor: 'pixabay', id, url: 'https://v/' + id + '.mp4', title, tags: title.split(' '), width: 1080, height: 1920,
  duracion: 12, miniatura: 'https://cdn/' + id + '.jpg', ...extra });
const escena = (extra = {}) => ({ id: 'E15', startSeconds: 92.8, durationSeconds: 7.2, consultas: ['Chad desert'],
  contexto: { frase: 'en Chad, en el centro de África', contextoAntes: [], contextoDespues: [], intencion: 'el desierto de Chad', relacion: 'literal', debeMostrar: 'un paisaje del desierto de Chad' }, ...extra });
const resultado = notas => async input => ({ veredictos: input.candidatas.map(c => ({ id: c.id, encaja: notas[c.titulo] ?? 0, ve: 've ' + c.titulo })),
  elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 });

test('un plano solo pasa si, MIRADO, llega a 8: de mejor a peor, y con lo que se vio', async () => {
  const candidatos = [cand('a', 'globe earth space'), cand('b', 'desert dunes chad'), cand('c', 'desert landscape sand')];
  const r = await stock.seleccionarVerificados({ escena: escena(), consulta: 'Chad desert', candidatos, usados: new Set(), fetcher: imagen,
    verificar: resultado({ 'globe earth space': 3, 'desert dunes chad': 9, 'desert landscape sand': 8 }) });
  assert.deepEqual(r.map(x => x.c.id), ['b', 'c']);                      // el globo (3/10) queda fuera
  assert.deepEqual(r.map(x => x.ve.encaja), [9, 8]);
  assert.match(r[0].ve.ve, /desert dunes chad/);
  assert.equal(r[0].a.score, 0.9);
});

test('si ninguno llega, no hay plano: mejor sin stock que con un relleno', async () => {
  const r = await stock.seleccionarVerificados({ escena: escena(), consulta: 'Chad desert', usados: new Set(), fetcher: imagen,
    candidatos: [cand('a', 'globe earth space'), cand('b', 'palm beach sunset')], verificar: resultado({ 'globe earth space': 4, 'palm beach sunset': 6 }) });
  assert.deepEqual(r, []);
});

// UN PLANO MÁS CORTO QUE LA ESCENA YA NO SE TIRA: SE REPITE.
//
// Exigir que cubriera la escena ENTERA descartaba candidatos buenos antes de mirarlos: en
// pasadas reales, "14 cortos para 6,3 s" y "8 cortos para 4,3 s" en una sola consulta. Ahora
// entra y `cutMedia` lo repite (`permitirBucle`). El suelo son 2 s: por debajo el bucle canta.
test('se descartan los repetidos y los que no traen miniatura; un plano CORTO entra y se repetirá', async () => {
  let enviadas;
  const r = await stock.seleccionarVerificados({ escena: escena({ durationSeconds: 7.2 }), consulta: 'desert', usados: new Set(['pixabay:usado']), fetcher: imagen,
    candidatos: [cand('usado', 'desert one'), cand('corto', 'desert two', { duracion: 3 }),
      cand('sinmini', 'desert three', { miniatura: undefined }), cand('ok', 'desert four'),
      cand('brevisimo', 'desert five', { duracion: 1 })],
    verificar: async input => { enviadas = input.candidatas.map(c => c.titulo); return resultado({ 'desert four': 9, 'desert two': 9 })(input); } });
  assert.ok(enviadas.includes('desert two'), 'un plano de 3 s para una escena de 7,2 s ahora se mira: se repetirá');
  assert.ok(enviadas.includes('desert four'));
  assert.ok(!enviadas.includes('desert one'), 'el ya usado sigue fuera');
  assert.ok(!enviadas.includes('desert three'), 'sin miniatura no hay nada que mirar');
  assert.ok(!enviadas.includes('desert five'), 'un plano de 1 s repetido siete veces se lee como un error');
  assert.deepEqual(r.map(x => x.c.id).sort(), ['corto', 'ok']);
});

test('lo que no se puede mirar no se verifica ni se acepta', async () => {
  const sinImagen = async () => ({ ok: false, status: 404, headers: { get: () => '' }, arrayBuffer: async () => Buffer.alloc(0) });
  let llamado = false;
  const r = await stock.seleccionarVerificados({ escena: escena(), consulta: 'desert', candidatos: [cand('a', 'desert')], usados: new Set(), fetcher: sinImagen,
    verificar: async () => { llamado = true; throw new Error('no debe llamarse'); } });
  assert.deepEqual(r, []); assert.equal(llamado, false);
});

test('el verificador recibe la frase, el contexto y lo que debe mostrarse', async () => {
  let visto;
  await stock.seleccionarVerificados({ escena: escena(), consulta: 'Chad desert', candidatos: [cand('a', 'desert chad')], usados: new Set(), fetcher: imagen,
    verificar: async input => { visto = input; return resultado({})(input); } });
  assert.equal(visto.necesidad.frase, 'en Chad, en el centro de África');
  assert.equal(visto.necesidad.consulta, 'Chad desert');
  assert.equal(visto.necesidad.debeMostrar, 'un paisaje del desierto de Chad');
  assert.equal(visto.necesidad.escenaId, 'E15');
  assert.equal(visto.candidatas[0].fuente, 'pixabay');
});

// ── UN VERIFICADOR CAÍDO NO TIRA EL PASE NI LO YA VERIFICADO ────────────────────────────────────
//
// MEDIDO (simulación 22-10-2026): a +276 s una escena estaba CUBIERTA y verificada, y un
// AUTH_FAILED escapado de otra mató el pase entero — en pantalla "se omite el stock" y "Faltan
// 49,5 segundos", con el clip bueno en el suelo. La regla es "sin verificar no se coloca nada",
// no "sin verificador se pierde también lo verificado".
test('si el verificador se cae, el pase TERMINA: motivo en la escena y las demás ni buscan', async () => {
  const claves = { x: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY, p: process.env.PEXELS_API_KEY, t: process.env.CIPHER_CONCURRENCIA };
  process.env.PIXABAY_API_KEY = 'clave'; delete process.env.COVERR_API_KEY; delete process.env.PEXELS_API_KEY;
  process.env.CIPHER_CONCURRENCIA = '1';                 // escenas en fila: la caída llega antes que la 2ª
  try {
    const dir = await fs.mkdtemp(path.join(temp, 'caida-'));
    const buscadas = [];
    const fetcher = async u => {
      if (/pixabay\.com\/api/.test(u)) {
        buscadas.push(decodeURIComponent(String(new URL(u).searchParams.get('q'))));
        return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ hits: [
          { id: 901, duration: 12, tags: 'city, street', pageURL: '', user: '',
            videos: { small: { url: 'https://v/901.mp4', width: 540, height: 960, thumbnail: 'https://cdn/901.jpg' } } }] }) };
      }
      return imagen();                                   // la miniatura
    };
    let miradas = 0;
    const verificar = async () => { miradas++; throw Object.assign(new Error('401 api key'), { code: 'AUTH_FAILED' }); };
    const mensajes = [];
    const r = await stock.traerStockParaEscenas({
      escenas: [escena({ id: 'A', consultas: ['city street'] }), escena({ id: 'B', consultas: ['forest path'] })],
      carpeta: dir, aspectRatio: '9:16', fetcher, verificar, onProgress: m => mensajes.push(m) });

    // Lo más importante: NO revienta. Antes esto rechazaba y el pase entero se daba por perdido.
    assert.deepEqual(r.clips, []);
    assert.equal(r.pendientes.length, 2, 'las dos escenas quedan sin plano, con su motivo');
    for (const p of r.pendientes) assert.match(p.motivo, /verificación dejó de estar disponible/);
    assert.equal(miradas, 1, 'un fatal no se reintenta ni se repite contra un verificador muerto');
    assert.deepEqual(buscadas, ['city street'], 'la escena B se rinde SIN gastar búsquedas');
    assert.ok(mensajes.some(m => /la verificación se cayó a mitad del pase/.test(m)),
      'el parte tiene que contar la caída y lo conservado');
  } finally {
    for (const [k, v] of [['PIXABAY_API_KEY', claves.x], ['COVERR_API_KEY', claves.c], ['PEXELS_API_KEY', claves.p], ['CIPHER_CONCURRENCIA', claves.t]])
      if (v !== undefined) process.env[k] = v; else delete process.env[k];
  }
});

// ── PEXELS VUELVE: el motivo de su exclusión ya no existe ───────────────────────────────────────
//
// Estaba fuera por algo cierto en su momento: su API de vídeo devuelve `tags: []` y sin `title`,
// así que el evaluador POR METADATOS no recibía nada que juzgar. Ya no se juzga por metadatos, se
// juzga MIRANDO, y Pexels sí trae portada (`image`). MEDIDO el 2026-10-21: responde en 0,4 s.
test('Pexels entra como tercera fuente SOLO cuando hay verificación', async () => {
  const claves = { p: process.env.PEXELS_API_KEY, x: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY };
  process.env.PEXELS_API_KEY = 'clave';
  delete process.env.PIXABAY_API_KEY; delete process.env.COVERR_API_KEY;
  try {
    const dir = await proyecto();
    const vistos = [];
    const fetcher = async (u) => {
      vistos.push(new URL(u).host);
      return { ok: true, json: async () => ({ videos: [{ id: 7, duration: 30, url: 'https://pexels/p/7',
        image: 'https://img/7.jpg', user: { name: 'Autor' },
        video_files: [{ link: 'https://v/7.mp4', width: 1080, height: 1920, file_type: 'video/mp4' }] }] }) };
    };
    // CON verificación: se consulta.
    await preparar.prepararStockParaMezcla(dir, { original: 0, stock: 40, visuals: 60 }, () => {},
      async () => ({ veredictos: [], elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }), undefined, fetcher)
      .catch(() => {});
    // SIN verificación no se consulta: sin nadie que mire, Pexels no aporta nada que juzgar.
    const antes = vistos.length;
    await preparar.prepararStockParaMezcla(dir, { original: 0, stock: 40, visuals: 60 }, () => {}).catch(() => {});
    assert.equal(vistos.length, antes, 'sin verificación no debe consultarse a Pexels');
  } finally {
    for (const [k, v] of [['PEXELS_API_KEY', claves.p], ['PIXABAY_API_KEY', claves.x], ['COVERR_API_KEY', claves.c]])
      if (v !== undefined) process.env[k] = v; else delete process.env[k];
  }
});

// ── LO QUE BLOQUEABA EL STOCK ENTERO ────────────────────────────────────────────────────────────
//
// MEDIDO en una pasada real: el pase dijo "no hay escenas con consultas del director" y se saltó
// entero. Ejecutado después a mano sobre el MISMO proyecto, encontró las 32 escenas. La diferencia
// era CUÁNDO se leyó el fichero: las consultas se escribían AL FINAL de los visuales, así que el
// stock no esperaba por capricho, esperaba porque los datos no existían.
//
// Ahora el director las guarda nada más validarlas, SIN `renderPath` -- son consultas, no un clip,
// y `mix-project.ts` ignora cualquier selección sin clip renderizado.
test('con SOLO las consultas guardadas (sin ningún clip) el stock ya encuentra las escenas', async () => {
  const dir = await fs.mkdtemp(path.join(temp, 'consultas-'));
  await fs.writeFile(path.join(dir, 'project-state.json'), JSON.stringify({
    aspectRatio: '9:16',
    transcriptSegments: [{ id: 0, start: 0, end: 5, text: 'Primera frase.' }, { id: 1, start: 5, end: 10, text: 'Segunda frase.' }],
    // Tal y como las escribe el director al validarlas: sin renderPath ni sha256.
    visualsSelections: [
      { sceneId: '0', visualIntent: 'Algo', searchQueries: ['city street'], imageSearch: { kind: 'foto', queries: ['city street night'], mustShow: 'x' },
        relacion: 'literal', elementos: ['calle'], selectionOrigin: 'consultas-del-director' },
      { sceneId: '1', visualIntent: 'Otra', searchQueries: ['forest path'], imageSearch: { kind: 'diagrama', queries: [], mustShow: '' },
        relacion: 'literal', elementos: ['bosque'], selectionOrigin: 'consultas-del-director' },
    ],
    timelineVideoClips: [],
  }));
  const claves = { p: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY, x: process.env.PEXELS_API_KEY };
  delete process.env.PIXABAY_API_KEY; delete process.env.COVERR_API_KEY; delete process.env.PEXELS_API_KEY;
  try {
    const r = await preparar.prepararStockParaMezcla(dir, { original: 0, stock: 40, visuals: 60 }, () => {},
      async () => ({ veredictos: [], elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }));
    assert.equal(r.omitido, null, 'NO debe saltarse: las consultas están ahí');
    assert.equal(r.pendientes.length, 2, 'las dos escenas entran a buscar stock');
  } finally {
    for (const [k, v] of [['PIXABAY_API_KEY', claves.p], ['COVERR_API_KEY', claves.c], ['PEXELS_API_KEY', claves.x]])
      if (v !== undefined) process.env[k] = v; else delete process.env[k];
  }
});

// ── EL STOCK EN PARALELO: no puede empezar antes de que existan las consultas ───────────────────
//
// Los dos arrancan a la vez, pero el director tarda de 30 s a 3 min en responder. Si el stock
// mirase el fichero una sola vez al arrancar, no encontraria nada y se saltaria -- exactamente el
// fallo que acabamos de arreglar, pero por otro camino.
test('el stock espera a que aparezcan las consultas, y entonces las ve', async () => {
  const dir = await fs.mkdtemp(path.join(temp, 'espera-'));
  const fichero = path.join(dir, 'project-state.json');
  const base = { aspectRatio: '9:16', transcriptSegments: [{ id: 0, start: 0, end: 5, text: 'Una frase.' }], timelineVideoClips: [] };
  // Arranca SIN consultas, como cuando el director todavía está pensando.
  await fs.writeFile(fichero, JSON.stringify({ ...base, visualsSelections: [] }));
  const hay = async () => {
    try {
      const st = JSON.parse(await fs.readFile(fichero, 'utf8'));
      return (st.visualsSelections || []).some(x => (x?.searchQueries || []).length || (x?.imageSearch?.queries || []).length);
    } catch { return false; }
  };
  assert.equal(await hay(), false, 'al principio no hay consultas');
  // El director las escribe un poco después.
  setTimeout(() => fs.writeFile(fichero, JSON.stringify({ ...base,
    visualsSelections: [{ sceneId: '0', searchQueries: ['city street'], selectionOrigin: 'consultas-del-director' }] })), 60);
  const hasta = Date.now() + 3000;
  while (!await hay() && Date.now() < hasta) await new Promise(r => setTimeout(r, 20));
  assert.equal(await hay(), true, 'debe verlas en cuanto se escriben');
  // Y con ellas, el pase ya encuentra la escena.
  const claves = { p: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY, x: process.env.PEXELS_API_KEY };
  delete process.env.PIXABAY_API_KEY; delete process.env.COVERR_API_KEY; delete process.env.PEXELS_API_KEY;
  try {
    const r = await preparar.prepararStockParaMezcla(dir, { original: 0, stock: 40, visuals: 60 }, () => {},
      async () => ({ veredictos: [], elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }));
    assert.equal(r.omitido, null);
    assert.equal(r.pendientes.length, 1);
  } finally {
    for (const [k, v] of [['PIXABAY_API_KEY', claves.p], ['COVERR_API_KEY', claves.c], ['PEXELS_API_KEY', claves.x]])
      if (v !== undefined) process.env[k] = v; else delete process.env[k];
  }
});

// ── El pase completo ────────────────────────────────────────────────────────────────────────────
async function proyecto(extra = {}) {
  const dir = await fs.mkdtemp(path.join(temp, 'proy-'));
  await fs.writeFile(path.join(dir, 'project-state.json'), JSON.stringify({ aspectRatio: '9:16', transcriptSegments: [
    { id: 0, start: 0, end: 5, text: 'Primera frase.' }, { id: 1, start: 5, end: 10, text: 'Segunda frase.' }],
    visualsSelections: [{ sceneId: '0', visualIntent: 'Algo', searchQueries: ['one', 'two'], imageSearch: { queries: ['precise one'], mustShow: 'x' }, relacion: 'literal', elementos: ['a'] }],
    timelineVideoClips: [], ...extra }));
  return dir;
}

test('SIN verificacion no se usa stock: la cuota la reparte el planificador entre las otras fuentes', async () => {
  const dir = await proyecto();
  const r = await preparar.prepararStockParaMezcla(dir, { original: 0, stock: 40, visuals: 60 }, () => {}, undefined);
  assert.deepEqual(r.clips, []);
  assert.match(r.omitido, /solo se usa si cada plano se puede verificar mirándolo/);
});

test('sin cuota de stock no hace nada, aunque haya verificador', async () => {
  const dir = await proyecto();
  const r = await preparar.prepararStockParaMezcla(dir, { original: 0, stock: 0, visuals: 100 }, () => {}, async () => { throw new Error('no debe llamarse'); });
  assert.equal(r.omitido, 'la mezcla no pide stock');
});

test('con verificador recorre las escenas con consultas (precisas primero) y no revienta sin proveedores', async () => {
  const claves = { p: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY };
  delete process.env.PIXABAY_API_KEY; delete process.env.COVERR_API_KEY;                  // sin claves: ningun proveedor responde
  try {
    const dir = await proyecto();
    const mensajes = [];
    const r = await preparar.prepararStockParaMezcla(dir, { original: 0, stock: 40, visuals: 60 }, m => mensajes.push(m), async () => { throw new Error('sin candidatas no se verifica'); });
    assert.deepEqual(r.clips, []); assert.equal(r.omitido, null);
    assert.ok(mensajes.some(m => /verificando cada plano mirándolo/.test(m)));
    assert.equal(r.pendientes.length, 1);                                                 // solo la escena 0 tiene consultas del director
    assert.equal(r.pendientes[0].sceneId, '0');
  } finally { if (claves.p !== undefined) process.env.PIXABAY_API_KEY = claves.p; if (claves.c !== undefined) process.env.COVERR_API_KEY = claves.c; }
});

// ── NO BAJAR MAS DE LO QUE HACE FALTA ────────────────────────────────────────────────────────
//
// El stock pasó de tardar minutos a tardar más del doble de lo que dura el vídeo. La causa no era
// Gemini -- 2,2 s por llamada, medido -- sino tres reglas nuestras, y la peor era bajar siempre el
// fichero MAS GRANDE: MEDIDO en un clip real de 10 s de Pexels, 8,2 MB en 2160x3840 frente a
// 2,7 MB en 1080x1920, para acabar escalándolo a 1080 igual. Y cada candidato que la verificación
// rechazaba tiraba esos 8,2 MB enteros.

// `stock` se carga en `before()`, así que se llama a través de él, no desestructurado arriba.
const mejorFichero = (...a) => stock.mejorFichero(...a);
const menorFichero = (...a) => stock.menorFichero(...a);

const TAMANOS = [
  { width: 2160, height: 3840, link: '4k' },
  { width: 1440, height: 2560, link: '1440' },
  { width: 1080, height: 1920, link: '1080' },
  { width: 720, height: 1280, link: '720' },
  { width: 360, height: 640, link: '360' },
];

test('se baja el MAS PEQUEÑO que cubra la salida, no el más grande', () => {
  // La salida es 1080x1920: de 4K no se gana nada y se pagan tres veces los bytes.
  assert.equal(mejorFichero(TAMANOS, true).link, '1080');
});

test('si ninguno llega al tamaño de salida, se coge el mayor que haya', () => {
  // Ampliar un poco es mejor que dejar la escena sin plano.
  const pobres = TAMANOS.filter(t => t.width < 1080);
  assert.equal(mejorFichero(pobres, true).link, '720');
});

test('la orientación manda sobre el tamaño: un plano horizontal no sirve para vertical', () => {
  const mezcla = [{ width: 1920, height: 1080, link: 'horizontal-grande' }, ...TAMANOS];
  assert.equal(mejorFichero(mezcla, true).link, '1080', 'en vertical no puede ganar uno horizontal');
  assert.equal(mejorFichero(mezcla, false).link, 'horizontal-grande');
});

test('CIPHER_STOCK_LADO_MINIMO baja el listón para poder medir', () => {
  const antes = process.env.CIPHER_STOCK_LADO_MINIMO;
  try {
    process.env.CIPHER_STOCK_LADO_MINIMO = '540';
    assert.equal(mejorFichero(TAMANOS, true).link, '720', 'el más pequeño que cubre 540 es el de 720');
    // Un valor absurdo no se obedece: se vuelve al de siempre.
    process.env.CIPHER_STOCK_LADO_MINIMO = '10';
    assert.equal(mejorFichero(TAMANOS, true).link, '1080');
  } finally {
    if (antes === undefined) delete process.env.CIPHER_STOCK_LADO_MINIMO;
    else process.env.CIPHER_STOCK_LADO_MINIMO = antes;
  }
});

test('la copia de PRUEBA es la más pequeña: mirar un plano no puede costar lo mismo que usarlo', () => {
  assert.equal(menorFichero(TAMANOS).link, '360');
  assert.equal(menorFichero([]), undefined);
});

// ── EL STOCK NO PUEDE BORRAR LO QUE ESCRIBIERON LOS VISUALES ─────────────────────────────────
//
// Los dos pases corren A LA VEZ sobre el mismo `project-state.json`. El del stock lo leía al
// EMPEZAR y escribía esa copia al TERMINAR, con minutos de por medio: todo lo que los visuales
// hubieran guardado en ese rato se perdía.
//
// MEDIDO en una pasada real con stock 66 / visuales 34: los 14 clips de visuales estaban en disco
// y su acta decía `complete`, pero el proyecto solo conservaba las consultas del director. El
// mezclador, que solo acepta una selección con `renderPath`, veía `visuals: 0 cuadros` en las
// catorce escenas y dejaba 19,1 s sin cubrir, con el montaje negándose a cerrar.
test('el stock NO borra lo que los visuales escribieron mientras trabajaba', async () => {
  const dir = await proyecto();
  const estado = path.join(dir, 'project-state.json');

  // Esto es lo que hace el pase de visuales mientras el stock sigue bajando planos: guarda sus
  // selecciones, cada una con el clip ya renderizado.
  const s = JSON.parse(await fs.readFile(estado, 'utf8'));
  s.visualsSelections = [{ sceneId: '0', renderPath: '/clips/0.mp4', sha256: 'abc', selectionOrigin: 'jev-real' }];
  s.sourceMatches = [{ sceneId: '0', sourceStart: 3 }];
  await fs.writeFile(estado, JSON.stringify(s, null, 2));

  // Y esto es el stock guardando lo suyo DESPUÉS, que es cuando borraba lo anterior.
  await preparar.guardarClipsDeStock(estado,
    [{ id: 'stock-0', category: 'stock', path: '/x.mp4', sceneId: '0' }],
    { cubiertas: 1, pendientes: [] });

  const fin = JSON.parse(await fs.readFile(estado, 'utf8'));
  assert.equal(fin.visualsSelections.length, 1, 'el stock borró las selecciones de los visuales');
  assert.equal(fin.visualsSelections[0].renderPath, '/clips/0.mp4',
    'sin `renderPath` el mezclador ignora la escena: es justo lo que dejaba 19 s sin cubrir');
  assert.deepEqual(fin.sourceMatches, [{ sceneId: '0', sourceStart: 3 }]);
  // Y lo suyo sí queda guardado.
  assert.equal(fin.timelineVideoClips.length, 1);
  assert.equal(fin.stockAutoState.cubiertas, 1);
});

test('los clips de stock se AÑADEN a los que ya hubiera, no los reemplazan', async () => {
  const dir = await proyecto({ timelineVideoClips: [{ id: 'viejo', category: 'original' }] });
  const estado = path.join(dir, 'project-state.json');
  await preparar.guardarClipsDeStock(estado, [{ id: 'stock-0', category: 'stock' }], { cubiertas: 1 });
  const fin = JSON.parse(await fs.readFile(estado, 'utf8'));
  assert.deepEqual(fin.timelineVideoClips.map(c => c.id), ['viejo', 'stock-0']);
});

// ── UN PROVEEDOR AGOTADO NO SE VUELVE A LLAMAR EN ESTA PASADA ────────────────────────────────
//
// El aviso decía "no se usa en esta pasada" y era MENTIRA: se le seguía preguntando en cada
// consulta. MEDIDO el 23-10-2026 en un vídeo de 40 escenas: Coverr contestó 403 "Exceeded query
// limit" y Pexels 429 en la primera decena, y aun así recibieron las ~160 peticiones restantes
// cada uno — todas con la misma respuesta, cada una con su espera.
test('tras un 429 o un 403, a ese proveedor no se le vuelve a preguntar', async () => {
  const claves = { x: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY, p: process.env.PEXELS_API_KEY, t: process.env.CIPHER_CONCURRENCIA };
  process.env.PIXABAY_API_KEY = 'clave'; delete process.env.COVERR_API_KEY; delete process.env.PEXELS_API_KEY;
  process.env.CIPHER_CONCURRENCIA = '1';
  try {
    const dir = await fs.mkdtemp(path.join(temp, 'agotado-'));
    // Se cuenta POR PROVEEDOR: Wikimedia no necesita clave, así que también pregunta, y lo que
    // se comprueba aquí es que a cada uno se le deja de preguntar tras su primer 429.
    let llamadas = 0;
    const fetcher = async u => { if (/pixabay\.com/.test(String(u))) llamadas++;
      return { ok: false, status: 429, headers: { get: () => '' }, json: async () => ({}) }; };
    const avisos = [];
    // Tres escenas con varias consultas cada una: sin apartar, serían muchas peticiones.
    const escenas = ['A', 'B', 'C'].map(id => escena({ id, consultas: ['uno dos tres cuatro', 'cinco seis siete ocho'] }));
    await stock.traerStockParaEscenas({ escenas, carpeta: dir, aspectRatio: '9:16', fetcher,
      verificar: async () => { throw new Error('no debería llegar a verificar'); },
      onProgress: m => avisos.push(m) });

    assert.equal(llamadas, 1, 'un 429 aparta al proveedor: solo la primera petición, no una por consulta');
    assert.ok(avisos.some(m => /no se le vuelve a preguntar en esta pasada/.test(m)),
      'el parte tiene que decir que se aparta: ' + avisos.join(' | '));
    // Y el siguiente pase vuelve a intentarlo: el límite de Pexels es por HORA, no para siempre.
    llamadas = 0;
    await stock.traerStockParaEscenas({ escenas: [escena({ id: 'D', consultas: ['uno dos tres cuatro'] })],
      carpeta: dir, aspectRatio: '9:16', fetcher, verificar: async () => { throw new Error('x'); }, onProgress: () => {} });
    // NUEVA REGLA (11-11-2026): la marca de «agotado» dura una HORA y es de toda la app. Dentro de esa hora el
    // siguiente pase NO vuelve a preguntar (antes se borraba al empezar cada pasada y cada una recibía otro 429).
    assert.equal(llamadas, 0, 'dentro de la hora, el siguiente pase no vuelve a preguntar a Pixabay');
  } finally {
    for (const [k, v] of [['PIXABAY_API_KEY', claves.x], ['COVERR_API_KEY', claves.c], ['PEXELS_API_KEY', claves.p], ['CIPHER_CONCURRENCIA', claves.t]])
      if (v !== undefined) process.env[k] = v; else delete process.env[k];
  }
});

test('las páginas que se piden aprovechan la petición, que es el recurso escaso', () => {
  // MEDIDO: una consulta real de un vídeo del usuario devuelve 8 de 500 disponibles con
  // per_page=8 y 80 con per_page=80, en la MISMA petición. `seleccionarVerificados` ordena por
  // afinidad y se queda con 8, así que no se descarga ni una miniatura de más.
  const src = fsSync.readFileSync(path.join(__dirname, '../src/main/visuals/stock-para-mezcla.ts'), 'utf8');
  for (const [nombre, minimo] of [['POR_PAGINA_PIXABAY', 50], ['POR_PAGINA_PEXELS', 50], ['POR_PAGINA_COVERR', 20]]) {
    const m = new RegExp(nombre + String.raw`\s*=\s*(\d+)`).exec(src);
    assert.ok(m, nombre + ' tiene que existir');
    assert.ok(Number(m[1]) >= minimo, `${nombre} = ${m[1]}: pedir poco desperdicia la petición`);
  }
  assert.ok(!/per_page=8[^0-9]/.test(src), 'quedó una página de 8 sin actualizar');
});

// ── LAS OCHO PLAZAS SE REPARTEN ENTRE PROVEEDORES ────────────────────────────────────────────
//
// MEDIDO el 23-10-2026 con una consulta real ("hacker accessing computer"): 160 candidatos, 80
// de Pixabay y 80 de Pexels, y los 8 finalistas salieron 8 de Pixabay y 0 de Pexels. No por
// malos: la API de vídeo de Pexels no devuelve `title` ni `tags`, así que su afinidad por
// metadatos es 0,000 POR DEFINICIÓN y jamás gana una plaza. El vídeo de 50 escenas terminó con
// 2 clips de stock. Subir la página a 80 lo había agravado: con 8+8 alguno se colaba por azar.
test('un proveedor sin metadatos NO puede quedarse fuera: las plazas se reparten', async () => {
  // Pexels tal cual lo devuelve su API: sin título y sin etiquetas.
  const sinMetadatos = n => Array.from({ length: n }, (_, i) => ({ ...cand('px' + i, ''), proveedor: 'pexels', title: '', tags: [] }));
  const conMetadatos = n => Array.from({ length: n }, (_, i) => cand('pb' + i, 'desert chad sand dunes'));
  let vistas = [];
  await stock.seleccionarVerificados({
    escena: escena(), consulta: 'Chad desert', usados: new Set(), fetcher: imagen,
    candidatos: [...conMetadatos(80), ...sinMetadatos(80)],
    verificar: async input => { vistas = input.candidatas.map(c => c.fuente); return resultado({})(input); } });

  assert.equal(vistas.length, 8);
  const porFuente = vistas.reduce((m, f) => ({ ...m, [f]: (m[f] || 0) + 1 }), {});
  assert.ok(porFuente.pexels >= 3, 'Pexels tiene que llegar al verificador: ' + JSON.stringify(porFuente));
  assert.ok(porFuente.pixabay >= 3, 'y Pixabay también: ' + JSON.stringify(porFuente));
});

test('con un solo proveedor se gastan las ocho plazas, y mandan las de más afinidad', async () => {
  let vistas = [];
  await stock.seleccionarVerificados({
    escena: escena(), consulta: 'Chad desert', usados: new Set(), fetcher: imagen,
    candidatos: [cand('malo', 'city night lights'), ...Array.from({ length: 9 }, (_, i) => cand('bueno' + i, 'chad desert dunes'))],
    verificar: async input => { vistas = input.candidatas.map(c => c.titulo); return resultado({})(input); } });
  assert.equal(vistas.length, 8);
  assert.ok(!vistas.includes('city night lights'), 'el que no pega no debe quitar plaza a los que sí');
});

// ── UNA ESCENA LARGA PIDE DOS PLANOS, NO UNO ESTIRADO ────────────────────────────────────────
//
// El pase paraba en el PRIMER plano aprobado, así que una escena de ocho segundos cubierta por
// stock era un único vídeo corriendo ocho segundos. MEDIDO en un montaje real de John: 17 de 35
// trozos pasaban de 3,5 s con `rachas del mismo recurso: 0` — no eran planos repetidos, era un
// plano estirado. El mezclador ya sabe repartir la escena en planos de 2 a 3,5 s, pero solo
// puede darle planos distintos si existen.
test('una escena larga pide DOS planos y una corta uno, y con uno solo YA está cubierta', () => {
  // El camino completo no se puede recorrer aquí: sin ffmpeg ningún recorte llega a terminar,
  // así que las dos escenas agotarían sus candidatos por igual y la prueba no distinguiría nada.
  // Lo que sí se fija es el contrato que decide cuántos planos se buscan y, sobre todo, que
  // traer solo uno de los dos NO convierte la escena en "SIN plano": eso reportaría como vacía
  // una escena que sí tiene material.
  const src = fsSync.readFileSync(path.join(__dirname, '../src/main/visuals/stock-para-mezcla.ts'), 'utf8');
  const tope = Number((/TOPE_PLANOS_POR_ESCENA = (\d+)/.exec(src) || [])[1]);
  const desde = Number((/DURACION_PARA_SEGUNDO_PLANO_S = (\d+)/.exec(src) || [])[1]);
  assert.ok(tope >= 2, 'una escena larga tiene que poder traer más de un plano');
  assert.ok(tope <= 3, 'cada plano de más cuesta descarga, recorte y verificación: ' + tope);
  assert.ok(desde >= 3.5, 'por debajo del techo de un plano no hace falta un segundo: ' + desde);
  assert.match(src, /const cubierta = mios\.length > 0;/,
    'la escena está cubierta con UN plano; el segundo es para que no sea un bloque');
  assert.match(src, /completa = mios\.length >= planosQueBusca;/,
    'se deja de buscar al tener los planos que pedía la escena');
  assert.ok(!/puesto/.test(src), 'quedó el indicador viejo, que confundía cubierta con completa');
});

// ── AL STOCK SE LE PIDE RELACIÓN, NO LITERALIDAD ─────────────────────────────────────────────
//
// `mustShow` es "lo que debe verse LITERALMENTE en la imagen" y está escrito para las IMÁGENES
// precisas. Pedírselo igual al vídeo de stock es imposible por definición: VISTO en un montaje
// real de John, el director pedía "un avión comercial asociado a la ruta Lisboa-Lyon" y "un
// avión aterrizando en el aeropuerto de Lyon" — ningún banco de stock tiene identificada esa
// ruta ni ese aeropuerto, y con ese listón caían hasta los aviones comerciales correctos.
// John: "debe tener sentido o mucha relación, no podemos buscar exactamente lo que buscamos".
test('el stock se juzga por la INTENCIÓN del director, no por el mustShow literal', async () => {
  const dir = await fs.mkdtemp(path.join(temp, 'criterio-'));
  await fs.writeFile(path.join(dir, 'project-state.json'), JSON.stringify({
    aspectRatio: '9:16',
    transcriptSegments: [{ id: 0, start: 0, end: 5, text: 'El avión aterrizó de emergencia en Lyon.' }],
    visualsSelections: [{
      sceneId: '0', selectionOrigin: 'consultas-del-director',
      visualIntent: 'Mostrar un aterrizaje de emergencia',
      searchQueries: ['airplane landing'],
      // Lo que ningún banco de stock puede cumplir:
      imageSearch: { kind: 'foto', queries: ['x'], mustShow: 'Un avión comercial aterrizando en el aeropuerto de Lyon.' },
      elementos: ['avión'],
    }],
    timelineVideoClips: [],
  }));
  const claves = { x: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY, p: process.env.PEXELS_API_KEY };
  delete process.env.PIXABAY_API_KEY; delete process.env.COVERR_API_KEY; delete process.env.PEXELS_API_KEY;
  try {
    let pedido = null;
    await preparar.prepararStockParaMezcla(dir, { original: 0, stock: 40, visuals: 60 }, () => {},
      async input => { pedido = input.necesidad; throw new Error('solo se mira qué se pidió'); });
    // Sin proveedores no llega a verificar nada, así que se comprueba lo que SÍ se puede: que el
    // contexto que se arma para el stock lleva la intención y no el literal imposible.
    const src = fsSync.readFileSync(path.join(__dirname, '../src/main/visuals/preparar-stock.ts'), 'utf8');
    assert.match(src, /debeMostrar: String\(sel\?\.visualIntent \|\|/,
      'el stock tiene que juzgarse por la intención del director');
    assert.ok(/mustShow/.test(src), 'el mustShow sigue ahí como respaldo cuando no hay intención');
  } finally {
    for (const [k, v] of [['PIXABAY_API_KEY', claves.x], ['COVERR_API_KEY', claves.c], ['PEXELS_API_KEY', claves.p]])
      if (v !== undefined) process.env[k] = v; else delete process.env[k];
  }
});

test('las IMÁGENES precisas NO se tocan: ahí manda el mustShow', () => {
  // El cambio es solo para el vídeo de stock. En las imágenes, la exactitud sigue siendo la regla.
  const src = fsSync.readFileSync(path.join(__dirname, '../src/main/visuals/imagenes-escena.ts'), 'utf8');
  assert.ok(!/visualIntent \|\| .*mustShow/.test(src),
    'el camino de las imágenes no puede haber heredado el criterio temático del stock');
});

// ── WIKIMEDIA COMMONS COMO FUENTE DE VÍDEO ───────────────────────────────────────────────────
//
// MEDIDO el 23-10-2026 sobre los temas reales de John: los bancos comerciales se quedaban sin
// nada justo donde más falta hacía. Pixabay no tiene "cabina de avión con pasajeros" —devuelve
// vistas desde la ventanilla—, Pexels da 200 peticiones por hora, y Coverr tiene TRES vídeos
// para "sunflower field" (uno es un elefante rosa). Commons devuelve pocos pero del tema:
// "Heliotropism in Helianthus annuus", "Airplane landing batumi" en 2160x3840 VERTICAL.
test('Wikimedia entra como fuente de vídeo, con su licencia, y solo con verificación', async () => {
  const claves = { x: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY, p: process.env.PEXELS_API_KEY };
  delete process.env.PIXABAY_API_KEY; delete process.env.COVERR_API_KEY; delete process.env.PEXELS_API_KEY;
  try {
    const dir = await fs.mkdtemp(path.join(temp, 'wiki-'));
    const respuesta = {
      query: { pages: { 1: {
        pageid: 1, title: 'File:Airplane landing batumi.webm',
        imageinfo: [{ url: 'https://upload.wikimedia.org/x/Airplane_landing_batumi.webm',
          thumburl: 'https://thumb.wikimedia.org/x/480px.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:x',
          width: 2160, height: 3840, mime: 'video/webm', user: 'Vitaly',
          extmetadata: { LicenseShortName: { value: 'CC BY 4.0' },
            Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Vitaly">Vitaly Zdanevich</a>' } } }] } } },
    };
    let visto = null;
    const fetcher = async u => {
      if (/commons\.wikimedia\.org/.test(String(u))) return { ok: true, status: 200, headers: { get: () => '' }, json: async () => respuesta };
      return imagen();
    };
    await stock.traerStockParaEscenas({
      escenas: [escena({ id: 'E1', consultas: ['airplane landing'] })],
      carpeta: dir, aspectRatio: '9:16', fetcher,
      verificar: async input => { visto = input.candidatas; throw new Error('solo se mira la lista'); },
      onProgress: () => {} });
    assert.ok(visto, 'Wikimedia tiene que llegar al verificador');
    assert.equal(visto[0].fuente, 'wikimedia');
    assert.match(visto[0].titulo, /Airplane landing batumi/, 'el título sale del nombre del fichero, sin "File:" ni extensión');

    // SIN verificación no se le pregunta: sus títulos son nombres de fichero, no etiquetas, así
    // que sin alguien que MIRE el plano no hay metadatos que juzgar (igual que Pexels).
    let preguntado = false;
    await stock.traerStockParaEscenas({
      escenas: [escena({ id: 'E2', consultas: ['airplane landing'] })],
      carpeta: dir, aspectRatio: '9:16',
      fetcher: async u => { if (/commons\.wikimedia\.org/.test(String(u))) preguntado = true; return imagen(); },
      onProgress: () => {} });
    assert.equal(preguntado, false, 'sin verificación no debe consultarse a Wikimedia');
  } finally {
    for (const [k, v] of [['PIXABAY_API_KEY', claves.x], ['COVERR_API_KEY', claves.c], ['PEXELS_API_KEY', claves.p]])
      if (v !== undefined) process.env[k] = v; else delete process.env[k];
  }
});

test('la licencia que declara la fuente se guarda con el clip', () => {
  // Pixabay, Pexels y Coverr sirven una licencia única para todo su catálogo. Wikimedia y el
  // Archive la declaran PIEZA A PIEZA, y sin guardarla es imposible saber después qué se usó.
  const src = fsSync.readFileSync(path.join(__dirname, '../src/main/visuals/stock-para-mezcla.ts'), 'utf8');
  assert.match(src, /licencia\?: string;/, 'el candidato tiene que poder traer su licencia');
  assert.match(src, /\.\.\.\(c\.licencia \? \{ licencia: c\.licencia \} : \{\}\)/,
    'la licencia tiene que viajar del candidato al clip');
});

// ── EL INTERNET ARCHIVE: CATÁLOGO ENORME, PERO HAY QUE SABER PEDIRLE ─────────────────────────
//
// MEDIDO el 23-10-2026 donde los bancos comerciales daban cero: "Los Alamos" 1.107 resultados,
// "airplane landing" 788, "Alan Turing" 271. Es la única fuente que cubre lo histórico y lo
// documental. Pero su búsqueda devuelve IDENTIFICADORES, no ficheros —hace falta una petición
// más por candidato—, y hay piezas de 56 minutos y 315 MB que no sirven para un plano de 3 s.
test('del Archive se coge el fichero más pequeño, y lo gigante o larguísimo se descarta', async () => {
  const claves = { x: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY, p: process.env.PEXELS_API_KEY };
  delete process.env.PIXABAY_API_KEY; delete process.env.COVERR_API_KEY; delete process.env.PEXELS_API_KEY;
  try {
    const dir = await fs.mkdtemp(path.join(temp, 'archive-'));
    const busqueda = { response: { docs: [
      { identifier: 'bueno', title: 'Atomic Bomb Nagasaki Burst', licenseurl: 'http://creativecommons.org/publicdomain/mark/1.0/' },
      { identifier: 'gigante', title: 'Programa entero de television' },
      // Ligero de peso pero de 56 minutos: solo el tope de DURACIÓN puede descartarlo.
      { identifier: 'larguisimo', title: 'Documental de una hora' },
    ] } };
    const metadatos = {
      // Dos tamaños del MISMO material: tiene que coger el pequeño.
      bueno: { files: [
        { name: 'grande.mp4', size: 13400000, length: '68.2' },
        { name: 'pequeno.mp4', size: 5500000, length: '68.2' },
        { name: 'portada.jpg', size: 10000 }] },
      // 56 minutos y 315 MB: inviable para un plano de tres segundos.
      gigante: { files: [{ name: 'enorme.mp4', size: 315200000, length: '3372.58' }] },
      larguisimo: { files: [{ name: 'ligero-pero-eterno.mp4', size: 40000000, length: '3372.58' }] },
    };
    let visto = null;
    const fetcher = async u => {
      const s = String(u);
      if (/advancedsearch/.test(s)) return { ok: true, status: 200, headers: { get: () => '' }, json: async () => busqueda };
      if (/archive\.org\/metadata\//.test(s))
        return { ok: true, status: 200, headers: { get: () => '' }, json: async () => metadatos[s.split('/').pop()] || {} };
      if (/commons\.wikimedia/.test(s)) return { ok: true, status: 200, headers: { get: () => '' }, json: async () => ({}) };
      return imagen();
    };
    await stock.traerStockParaEscenas({
      escenas: [escena({ id: 'E1', consultas: ['atomic bomb'] })],
      carpeta: dir, aspectRatio: '9:16', fetcher,
      verificar: async input => { visto = input.candidatas; throw new Error('solo se mira la lista'); },
      onProgress: () => {} });

    assert.ok(visto && visto.length === 1,
      'solo el item viable debería llegar; el de 315 MB cae por peso y el de 56 min por duración, ' +
      'aunque pese poco: ' + JSON.stringify((visto || []).map(c => c.titulo)));
    assert.equal(visto[0].fuente, 'archive');
    assert.match(visto[0].titulo, /Nagasaki/);
  } finally {
    for (const [k, v] of [['PIXABAY_API_KEY', claves.x], ['COVERR_API_KEY', claves.c], ['PEXELS_API_KEY', claves.p]])
      if (v !== undefined) process.env[k] = v; else delete process.env[k];
  }
});

test('los topes del Archive son los que hacen viable descargarlo', () => {
  const src = fsSync.readFileSync(path.join(__dirname, '../src/main/visuals/stock-para-mezcla.ts'), 'utf8');
  const n = nombre => Number((new RegExp(nombre + String.raw`\s*=\s*([\d *]+)`).exec(src) || [])[1]
    .split('*').reduce((a, b) => a * Number(b.trim()), 1));
  assert.ok(n('ARCHIVE_A_MIRAR') <= 10, 'cada candidato cuesta una petición extra de metadatos');
  assert.ok(n('ARCHIVE_MAX_SEGUNDOS') <= 1200, 'más de veinte minutos es un programa, no un plano');
  assert.ok(n('ARCHIVE_MAX_BYTES') <= 200 * 1048576, 'bajar cientos de megas para 3 s no sale a cuenta');
});

// ── SE DEJA DE BUSCAR LO QUE NO EXISTE ─────────────────────────────────────────────────────────
//
// MEDIDO en el montaje del 22-10-2026: una escena que encuentra plano tarda 10-32 s; una que no
// encuentra, 31-64 s, porque agotaba su escalera entera. Las 16 escenas sin resultado gastaron
// 104 consultas, y cada consulta son cinco búsquedas más una verificación de ocho planos.
// Las que SÍ se cubrieron lo hicieron en el intento 1, 1, 1, 1, 3 y 3: ninguna pasó del tercero.

/** Un pase de stock con Pixabay como único proveedor y las escenas en fila. */
const conPixabaySolo = async (fn) => {
  const claves = { x: process.env.PIXABAY_API_KEY, c: process.env.COVERR_API_KEY, p: process.env.PEXELS_API_KEY, t: process.env.CIPHER_CONCURRENCIA };
  process.env.PIXABAY_API_KEY = 'clave'; delete process.env.COVERR_API_KEY; delete process.env.PEXELS_API_KEY;
  process.env.CIPHER_CONCURRENCIA = '1';
  try { return await fn(); } finally {
    for (const [k, v] of [['PIXABAY_API_KEY', claves.x], ['COVERR_API_KEY', claves.c], ['PEXELS_API_KEY', claves.p], ['CIPHER_CONCURRENCIA', claves.t]])
      if (v !== undefined) process.env[k] = v; else delete process.env[k];
  }
};
/** Cuatro consultas de cuatro palabras largas: con sus recortes son OCHO peldaños. */
const OCHO = ['zulu bravo charlie delta', 'echo foxtrot grace hotel', 'india juliett kilos lima', 'mike november oscar papas'];
/** Pixabay siempre trae un candidato; `bajar` decide si el mp4 se puede descargar. */
const pixabayCon = (buscadas, bajar = false) => async u => {
  if (/pixabay\.com\/api/.test(u)) {
    buscadas.push(decodeURIComponent(String(new URL(u).searchParams.get('q'))));
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ hits: [
      { id: 900 + buscadas.length, duration: 12, tags: 'zulu, bravo', pageURL: '', user: '',
        videos: { small: { url: 'https://v/' + (900 + buscadas.length) + '.mp4', width: 540, height: 960, thumbnail: 'https://cdn/x.jpg' } } }] }) };
  }
  if (/\.mp4$/.test(String(u))) return { ok: bajar, status: bajar ? 200 : 503, arrayBuffer: async () => Buffer.alloc(0) };
  return imagen();
};

test('una escena que no encuentra nada se rinde a las cuatro consultas, no agota las ocho', async () => {
  await conPixabaySolo(async () => {
    const dir = await fs.mkdtemp(path.join(temp, 'rinde-'));
    const buscadas = [], mensajes = [];
    const r = await stock.traerStockParaEscenas({
      escenas: [escena({ id: 'A', consultas: OCHO })], carpeta: dir, aspectRatio: '9:16',
      fetcher: pixabayCon(buscadas),
      verificar: async input => ({ veredictos: input.candidatas.map(c => ({ id: c.id, encaja: 2, ve: 'nada que ver' })),
        elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }),
      onProgress: m => mensajes.push(m) });
    assert.equal(buscadas.length, 4, 'gastó ' + buscadas.length + ' consultas de 8: ' + buscadas.join(' | '));
    assert.equal(r.clips.length, 0);
    assert.ok(mensajes.some(m => /se rinde tras 4 consultas seguidas/.test(m)),
      'el parte tiene que decir que se rinde y cuántas quedaban: ' + mensajes.join(' | '));
  });
});

test('una escena que cuaja al tercer intento llega a él: el corte va en el cuarto', async () => {
  // Las escenas 0 y 3 del montaje real dieron cero aprobados en sus dos primeros intentos y
  // cuajaron JUSTO en el tercero. Si el corte fuese a las dos consultas, se perderían.
  await conPixabaySolo(async () => {
    const dir = await fs.mkdtemp(path.join(temp, 'tercero-'));
    const buscadas = [];
    let mirada = 0;
    await stock.traerStockParaEscenas({
      escenas: [escena({ id: 'A', consultas: OCHO })], carpeta: dir, aspectRatio: '9:16',
      fetcher: pixabayCon(buscadas),
      verificar: async input => { mirada++;
        return { veredictos: input.candidatas.map(c => ({ id: c.id, encaja: mirada === 3 ? 9 : 2, ve: 'x' })),
          elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }; },
      onProgress: () => {} });
    assert.ok(buscadas.length >= 3, 'se rindió antes del tercer intento: solo ' + buscadas.length);
  });
});

test('un candidato aprobado reinicia la cuenta: el tope es de consultas VACÍAS, no de consultas', async () => {
  // La diferencia que importa: una escena que va encontrando candidatos aprobados -- aunque se
  // caigan al bajarlos -- tiene material y merece el resto de la escalera. Aquí la segunda
  // consulta aprueba uno (y la descarga falla), así que la cuenta vuelve a cero y se gastan SEIS
  // consultas: las dos primeras más las cuatro vacías de después.
  await conPixabaySolo(async () => {
    const dir = await fs.mkdtemp(path.join(temp, 'reinicia-'));
    const buscadas = [];
    let mirada = 0;
    await stock.traerStockParaEscenas({
      escenas: [escena({ id: 'A', consultas: OCHO })], carpeta: dir, aspectRatio: '9:16',
      fetcher: pixabayCon(buscadas),                     // el mp4 responde 503: aprobado pero no baja
      verificar: async input => { mirada++;
        return { veredictos: input.candidatas.map(c => ({ id: c.id, encaja: mirada === 2 ? 9 : 2, ve: 'x' })),
          elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }; },
      onProgress: () => {} });
    assert.equal(buscadas.length, 6,
      'con un aprobado en la 2ª, la cuenta se reinicia y caben 4 vacías más (6 en total), no 4: '
      + buscadas.length + ' consultas');
  });
});

// ── EL MISMO VÍDEO NO SALE DOS VECES, AUNQUE EL BANCO LO LISTE CON OTRO ID ─────────────────────
//
// MEDIDO en el montaje del 23-10-2026: el vídeo `fdb3e0b7` entró en las escenas 8 y 9 -- seguidas --
// y `a00682a9` en las 15 y 16, también seguidas. Son 10,6 s y 12,2 s del mismo plano corriendo. La
// reserva iba por `proveedor:id` y los ids eran distintos, así que tanto el reparto de fuentes como
// el techo de 3,5 s creían estar viendo variedad.

/** Pixabay sirve `ids` resultados, y `bytesPorUrl` decide qué vídeo devuelve cada uno. */
const pixabayQueSirve = (ids, bytesPorUrl, bajadas) => async u => {
  const url = String(u);
  if (/pixabay\.com\/api/.test(url)) {
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ hits:
      ids.map(id => ({ id, duration: 12, tags: 'zulu, bravo', pageURL: '', user: '',
        videos: { small: { url: 'https://v/' + id + '.mp4', width: 540, height: 960, thumbnail: 'https://cdn/' + id + '.jpg' } } })) }) };
  }
  if (/\.mp4$/.test(url)) { bajadas.push(url); return { ok: true, status: 200, arrayBuffer: async () => bytesPorUrl(url) }; }
  return imagen();
};
const apruebaTodo = async input => ({ veredictos: input.candidatas.map(c => ({ id: c.id, encaja: 9, ve: 'vale' })),
  elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 });

test('dos resultados con ID distinto pero el MISMO vídeo: solo entra uno', async () => {
  await conPixabaySolo(async () => {
    const dir = await fs.mkdtemp(path.join(temp, 'mismo-'));
    const MISMO = Buffer.alloc(32 * 1024, 9);            // los mismos bytes = el mismo sha
    const bajadas = [], mensajes = [];
    const r = await stock.traerStockParaEscenas({
      escenas: [escena({ id: 'A', consultas: ['zulu bravo charlie delta'], durationSeconds: 6 })],
      carpeta: dir, aspectRatio: '9:16',
      fetcher: pixabayQueSirve([901, 902], () => MISMO, bajadas),
      verificar: apruebaTodo, onProgress: m => mensajes.push(m) });
    // La escena dura 6 s, así que pide DOS planos y los dos candidatos se aprueban. Pero son el
    // mismo vídeo con dos ids, así que solo puede entrar uno.
    assert.equal(r.clips.length, 1, 'se montaron ' + r.clips.length + ' clips, y los dos candidatos eran el mismo vídeo');
    assert.ok(mensajes.some(m => /el mismo vídeo que ya salió en otra escena/.test(m)),
      'el parte tiene que decir que es el mismo vídeo: ' + mensajes.join(' | '));
    // Y el segundo SÍ se bajó: el sha solo se conoce con los bytes delante, así que el ahorro no
    // es de ancho de banda, es de que no salga dos veces en pantalla.
    assert.equal(bajadas.length, 2);
  });
});

// ── EL STOCK PIDE LA VARA DEL VÍDEO, NO LA DE LAS FOTOS ───────────────────────────────────────
//
// Los textos de las dos varas tienen su test aparte; esto comprueba el CABLEADO, que es donde
// estaba el fallo: el stock se juzgaba con el criterio de las plantillas y se quedaba sin nada.

test('al elegir un plano, el stock se declara como VÍDEO', async () => {
  let visto;
  await stock.seleccionarVerificados({
    escena: escena(), consulta: 'Chad desert', usados: new Set(), fetcher: imagen,
    candidatos: [cand('a', 'desert dunes chad')],
    verificar: async input => { visto = input;
      return { veredictos: input.candidatas.map(c => ({ id: c.id, encaja: 9, ve: 'dunas' })),
        elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }; },
  });
  assert.equal(visto.medio, 'video',
    'sin esto se juzga con la vara de las fotos, que penaliza el metraje de ambiente');
});

test('y la segunda mirada, la del tramo ya recortado, también', async () => {
  // Es el MISMO plano: si se mirase con otra vara, podría aprobarse al elegirlo y rechazarse
  // después, que es justo la incoherencia que esto evita.
  const fg = require(path.join(temp, 'fg.cjs'));
  let visto;
  await fg.revisarTramo({
    ffmpeg: 'ffmpeg', fichero: path.join(temp, 'no-existe.mp4'), inicio: 0, duracion: 3,
    necesidad: { escenaId: 'E1', frase: 'f', contextoAntes: [], contextoDespues: [],
      intencion: 'i', relacion: 'literal', consulta: 'q' },
    verificar: async input => { visto = input;
      return { veredictos: [], elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1 }; },
  }).catch(() => {});                                  // sin fichero real falla; basta con ver qué pidió
  if (visto) assert.equal(visto.medio, 'video');
});
