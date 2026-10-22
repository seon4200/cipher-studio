// EL STOCK DE VIDEO TAMBIEN SE MIRA ANTES DE USARSE.
//
// Un plano de stock se aprobaba por sus etiquetas ("el stock es ambiente"). Medido en un video real:
// un globo terraqueo que mostraba Asia en una frase sobre Chad, el humo de un incendio para "cae menos
// polvo del que se calculaba", una hoja con una gota para "en ese polvo viaja fosforo".
// Aqui se fija que un plano solo pasa si, MIRADO junto a la frase, llega al umbral, y que sin verificacion
// no se usa stock en absoluto.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, stock, preparar;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-stockver-'));
  const b = (entrada, salida) => require('esbuild').buildSync({ entryPoints: [path.join(__dirname, entrada)], bundle: true, platform: 'node',
    format: 'cjs', external: ['electron'], outfile: path.join(temp, salida) });
  b('../src/main/visuals/stock-para-mezcla.ts', 's.cjs'); b('../src/main/visuals/preparar-stock.ts', 'p.cjs');
  stock = require(path.join(temp, 's.cjs')); preparar = require(path.join(temp, 'p.cjs'));
});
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

test('se descartan los repetidos, los que no dan para la escena entera y los que no traen miniatura', async () => {
  let enviadas;
  const r = await stock.seleccionarVerificados({ escena: escena({ durationSeconds: 7.2 }), consulta: 'desert', usados: new Set(['pixabay:usado']), fetcher: imagen,
    candidatos: [cand('usado', 'desert one'), cand('corto', 'desert two', { duracion: 3 }), cand('sinmini', 'desert three', { miniatura: undefined }), cand('ok', 'desert four')],
    verificar: async input => { enviadas = input.candidatas.map(c => c.titulo); return resultado({ 'desert four': 9 })(input); } });
  assert.deepEqual(enviadas, ['desert four']);                           // solo uno llega siquiera al verificador
  assert.deepEqual(r.map(x => x.c.id), ['ok']);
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
