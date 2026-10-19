// IMAGENES PRECISAS: buscar en fuentes que conocen lo especifico, MIRAR cada candidata y no poner ninguna dudosa.
//
// Los fallos de abajo no son hipoteticos: salieron en un video real sobre el polvo del Sahara.
//   · pilas de piedras en un rio para "el polvo compensa la perdida de fosforo"
//   · una bailarina para "el humo de los incendios"
//   · un busto con una bombilla para "la selva crece sobre un suelo pobre"
// Todo pasaba el filtro de palabras. Aqui se fija que ahora hace falta que una imagen, VISTA, encaje.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, fuentes, ver, res;
const bundle = (entrada, salida) => require('esbuild').buildSync({ entryPoints: [path.join(__dirname, entrada)], bundle: true,
  platform: 'node', format: 'cjs', outfile: path.join(temp, salida) });
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-imagenes-'));
  bundle('../src/main/visuals/fuentes-imagen.ts', 'f.cjs'); bundle('../src/shared/image-verification.ts', 'v.cjs');
  bundle('../src/main/visuals/resolver-imagenes.ts', 'r.cjs');
  fuentes = require(path.join(temp, 'f.cjs')); ver = require(path.join(temp, 'v.cjs')); res = require(path.join(temp, 'r.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const json = cuerpo => async () => ({ ok: true, json: async () => cuerpo });
const fetchPorHost = tabla => async url => {
  const host = new URL(url).host;
  const f = tabla[host]; if (!f) throw new Error('sin respuesta para ' + host);
  return f(url);
};

// ── Fuentes ─────────────────────────────────────────────────────────────────────────────────
test('Wikimedia: lee titulo, descripcion, autor y licencia, y descarta lo que no es una foto', async () => {
  const wiki = { query: { pages: {
    111: { pageid: 111, title: 'File:Bodélé Depression.jpg', index: 2, imageinfo: [{
      thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bodele.jpg/1600px-Bodele.jpg', thumbwidth: 1600, thumbheight: 1200,
      width: 3000, height: 2000, mime: 'image/jpeg', descriptionshorturl: 'https://commons.wikimedia.org/w/index.php?curid=111',
      extmetadata: { ObjectName: { value: 'Bodélé Depression' }, ImageDescription: { value: '<p>Dust over the <b>Bodélé</b> Depression &amp; Lake Chad</p>' },
        Artist: { value: '<a href="x">NASA</a>' }, LicenseShortName: { value: 'Public domain' }, Categories: { value: 'Chad|Deserts of Africa' } } }] },
    222: { pageid: 222, title: 'File:Mapa.svg', index: 1, imageinfo: [{ thumburl: 'https://x/a.png', mime: 'image/svg+xml', width: 10, height: 10 }] },
    333: { pageid: 333, title: 'File:Dust storm.png', index: 3, imageinfo: [{ thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Dust.png/1600px-Dust.png',
      mime: 'image/png', width: 2000, height: 1000, extmetadata: {} }] },
  } } };
  const r = await fuentes.buscarWikimedia('Bodélé Depression', { fetcher: json(wiki) });
  assert.deepEqual(r.map(c => c.id), ['111', '333']);                    // el SVG fuera, y por orden de relevancia de Wikimedia
  assert.equal(r[0].titulo, 'Bodélé Depression');
  assert.equal(r[0].descripcion, 'Dust over the Bodélé Depression & Lake Chad');   // sin HTML
  assert.equal(r[0].autor, 'NASA'); assert.equal(r[0].licencia, 'Public domain'); assert.equal(r[0].etiquetas, 'Chad, Deserts of Africa');
  assert.match(r[0].miniatura, /\/960px-Bodele\.jpg$/);                  // miniatura chica para que la VEA el verificador (960: ancho estandar de Wikimedia)
  assert.match(r[0].url, /\/1600px-Bodele\.jpg$/);                       // y version acotada para el video
  assert.equal(r[1].titulo, 'Dust storm');                               // sin metadatos: sale del nombre del fichero
});

test('Wikimedia solo sirve miniaturas en anchos estandar: la miniatura usa uno (640 daba HTTP 400)', async () => {
  const f = json({ query: { pages: { 1: { pageid: 1, title: 'File:A.jpg', index: 0, imageinfo: [{ thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/A.jpg/1920px-A.jpg', mime: 'image/jpeg', width: 4000, height: 3000, extmetadata: {} }] } } } });
  const [c] = await fuentes.buscarWikimedia('x', { fetcher: f });
  assert.match(c.miniatura, /\/(120|250|330|500|960|1280|1920|3840)px-A\.jpg$/);
});

test('miniaturaWikimedia solo reescribe miniaturas de Wikimedia', () => {
  assert.equal(fuentes.miniaturaWikimedia('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/F.jpg/1600px-F.jpg', 512),
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/F.jpg/512px-F.jpg');
  assert.equal(fuentes.miniaturaWikimedia('https://otro.org/foto.jpg', 512), 'https://otro.org/foto.jpg');
});

test('NASA y Openverse devuelven candidatas homogeneas', async () => {
  const n = await fuentes.buscarNasa('dust plume', { fetcher: json({ collection: { items: [
    { data: [{ nasa_id: 'PIA1', title: 'Saharan Dust Plume', description: '<p>Dust crossing the Atlantic</p>', keywords: ['dust', 'Sahara'] }],
      links: [{ href: 'https://images-assets.nasa.gov/image/PIA1/PIA1~thumb.jpg' }] }] } }) });
  assert.equal(n[0].fuente, 'nasa'); assert.equal(n[0].titulo, 'Saharan Dust Plume');
  assert.equal(n[0].miniatura, 'https://images-assets.nasa.gov/image/PIA1/PIA1~medium.jpg');
  assert.equal(n[0].url, 'https://images-assets.nasa.gov/image/PIA1/PIA1~large.jpg');
  // No todas las imagenes tienen todas las variantes (algunas dan 403): hay alternativas, y al final la que dio la busqueda.
  assert.deepEqual(n[0].alternativas, ['https://images-assets.nasa.gov/image/PIA1/PIA1~medium.jpg', 'https://images-assets.nasa.gov/image/PIA1/PIA1~small.jpg', 'https://images-assets.nasa.gov/image/PIA1/PIA1~thumb.jpg']);
  assert.equal(n[0].licencia, 'NASA (dominio público)');
  const o = await fuentes.buscarOpenverse('lake', { fetcher: json({ results: [{ id: 'x1', url: 'https://c/x.jpg', thumbnail: 'https://c/t.jpg',
    title: 'Lago seco', creator: 'Ana', license: 'by', license_version: '4.0', width: 2000, height: 1500, tags: [{ name: 'lake' }, { name: 'dry' }] }] }) });
  assert.equal(o[0].licencia, 'BY 4.0'); assert.equal(o[0].etiquetas, 'lake, dry');
});

test('una fuente caida no tumba a las demas, y sin clave Pexels y Pixabay no se consultan', async () => {
  const previas = { p: process.env.PEXELS_API_KEY, x: process.env.PIXABAY_API_KEY };
  delete process.env.PEXELS_API_KEY; delete process.env.PIXABAY_API_KEY;
  try {
    const fetcher = fetchPorHost({ 'api.openverse.org': json({ results: [{ id: 'o1', url: 'https://c/o.jpg', title: 'Lago' }] }) });   // wikimedia y nasa lanzan
    const r = await fuentes.buscarEnFuentes('lake', ['wikimedia', 'nasa', 'openverse', 'pexels', 'pixabay'], { fetcher });
    assert.deepEqual(r.map(c => c.fuente), ['openverse']);
  } finally {
    if (previas.p !== undefined) process.env.PEXELS_API_KEY = previas.p; if (previas.x !== undefined) process.env.PIXABAY_API_KEY = previas.x;
  }
});

test('lo especifico se busca primero donde esta (Wikimedia, NASA); lo comun, en los bancos', () => {
  assert.deepEqual(fuentes.fuentesPara('especifico').slice(0, 2), ['wikimedia', 'nasa']);
  assert.deepEqual(fuentes.fuentesPara('general').slice(0, 2), ['pexels', 'pixabay']);
});

// ── Lectura de la respuesta del verificador ─────────────────────────────────────────────────────
const bueno = (extra = {}) => ({ sceneId: 'E8', motivo: 'ok', veredictos: [
  { id: 'c1', encaja: 3, ve: 'un bosque cualquiera', problema: 'no es el penacho' }, { id: 'c2', encaja: 9, ve: 'penacho de polvo sobre el Atlántico' },
  { id: 'c3', encaja: 6, ve: 'desierto' }], ...extra });

test('el verificador: la elegida es la de mayor puntuacion y SOLO si llega a 8', () => {
  const r = ver.leerVeredictos(['c1', 'c2', 'c3'], 'E8', bueno());
  assert.equal(r.elegida, 'c2');
  const baja = bueno({ veredictos: [{ id: 'c1', encaja: 7, ve: 'a' }, { id: 'c2', encaja: 6, ve: 'b' }, { id: 'c3', encaja: 2, ve: 'c' }] });
  assert.equal(ver.leerVeredictos(['c1', 'c2', 'c3'], 'E8', baja).elegida, null);       // 7 no basta: mejor nada que algo dudoso
  assert.equal(ver.UMBRAL_ENCAJE, 8);
});

test('el verificador: en empate gana la primera enviada', () => {
  const r = ver.leerVeredictos(['c1', 'c2'], 'E8', { sceneId: 'E8', veredictos: [{ id: 'c2', encaja: 9, ve: 'b' }, { id: 'c1', encaja: 9, ve: 'a' }] });
  assert.equal(r.elegida, 'c1');
});

test('el verificador: la respuesta es un dato NO confiable', () => {
  const ids = ['c1', 'c2', 'c3'];
  const malo = f => assert.throws(() => ver.leerVeredictos(ids, 'E8', f), ver.VerificacionInvalida);
  malo(bueno({ sceneId: 'E9' }));                                                                  // de otra escena
  malo(bueno({ veredictos: [...bueno().veredictos, { id: 'c9', encaja: 10, ve: 'x' }] }));          // id inventado
  malo(bueno({ veredictos: bueno().veredictos.slice(0, 2) }));                                      // falta una
  malo(bueno({ veredictos: [...bueno().veredictos, { id: 'c1', encaja: 10, ve: 'x' }] }));          // repetida
  malo(bueno({ veredictos: bueno().veredictos.map(v => ({ ...v, encaja: 11 })) }));                 // fuera de escala
  malo(bueno({ veredictos: bueno().veredictos.map(v => ({ ...v, encaja: 7.5 })) }));                // no entera
  malo(bueno({ veredictos: bueno().veredictos.map(v => ({ ...v, ve: '' })) }));                     // sin decir que ve
  malo(null); malo({ sceneId: 'E8' });
});

test('el verificador ignora la "elegida" que declare el modelo: la decide Cipher', () => {
  const r = ver.leerVeredictos(['c1', 'c2'], 'E8', { sceneId: 'E8', elegida: 'c1',
    veredictos: [{ id: 'c1', encaja: 4, ve: 'a' }, { id: 'c2', encaja: 9, ve: 'b' }] });
  assert.equal(r.elegida, 'c2');
});

// ── El resolutor ────────────────────────────────────────────────────────────────────────────────
const cand = (fuente, id, titulo, extra = {}) => ({ fuente, id, titulo, descripcion: '', etiquetas: '', miniatura: `https://m/${fuente}/${id}`, url: `https://u/${fuente}/${id}`,
  width: 1600, height: 1200, posicion: 0, ...extra });
const peticion = (consultas) => ({ necesidad: { escenaId: 'E8', frase: 'el viento levanta el polvo a kilómetros de altura', contextoAntes: [], contextoDespues: [],
  intencion: 'el polvo del Sahara cruzando el Atlántico visto desde satélite', relacion: 'literal' }, consultas, vertical: true });

/** Dependencias falsas con un guion: que devuelve cada consulta y cuanto puntua cada candidata. */
function dependencias({ porConsulta, notas, fallaDescarga = new Set(), chica = new Set() }) {
  const llamadas = { buscar: [], verificar: [], descargar: [] };
  return { llamadas, d: {
    yaUsadas: new Set(),
    buscar: async (consulta, fuentes) => { llamadas.buscar.push(consulta); return porConsulta[consulta] || []; },
    bajarMiniatura: async () => 'data:image/jpeg;base64,AAAA',
    verificar: async input => {
      llamadas.verificar.push(input);
      const veredictos = input.candidatas.map(c => ({ id: c.id, encaja: notas[c.titulo] ?? 0, ve: 've ' + c.titulo }));
      const elegida = veredictos.slice().sort((a, b) => b.encaja - a.encaja)[0];
      return { veredictos, elegida: elegida.encaja >= 8 ? elegida.id : null, motivo: '' };
    },
    descargar: async c => { llamadas.descargar.push(c.id); if (fallaDescarga.has(c.id)) throw new Error('no se pudo');
      return { file: `/tmp/${c.id}.jpg`, sha: 'sha-' + c.id, width: chica.has(c.id) ? 300 : 1600, height: 1200, transparente: false }; },
  } };
}

test('elige la imagen que el verificador VE como la correcta, no la primera de la lista', async () => {
  const { d, llamadas } = dependencias({
    porConsulta: { 'Saharan dust plume Atlantic satellite': [cand('wikimedia', 'w1', 'bosque'), cand('wikimedia', 'w2', 'penacho de polvo', { posicion: 1 }), cand('nasa', 'n1', 'cielo')] },
    notas: { bosque: 2, 'penacho de polvo': 10, cielo: 5 } });
  const r = await res.resolverImagen(peticion(['Saharan dust plume Atlantic satellite', 'desert dust']), d);
  assert.equal(r.elegida.id, 'w2'); assert.equal(r.elegida.encaja, 10); assert.match(r.elegida.ve, /penacho/);
  assert.equal(r.intentos.length, 1);                                    // no hizo falta el segundo peldaño
  assert.deepEqual(llamadas.descargar, ['w2']);                          // y solo se descargo la elegida
  assert.equal(llamadas.verificar[0].necesidad.consulta, 'Saharan dust plume Atlantic satellite');
});

test('si ninguna llega a 8 sube al siguiente peldaño, y alli encuentra la buena', async () => {
  const { d } = dependencias({
    porConsulta: { 'Bodélé Depression Chad': [cand('wikimedia', 'a', 'desierto generico')], 'dust storm desert Chad': [cand('wikimedia', 'b', 'tormenta de polvo Chad')] },
    notas: { 'desierto generico': 6, 'tormenta de polvo Chad': 9 } });
  const r = await res.resolverImagen(peticion(['Bodélé Depression Chad', 'dust storm desert Chad']), d);
  assert.equal(r.elegida.id, 'b');
  assert.deepEqual(r.intentos.map(i => i.resultado), ['ninguna-llega', 'elegida']);
});

test('MEJOR NADA QUE ALGO DUDOSO: con 7/10 no se coloca y se explica por que', async () => {
  const { d, llamadas } = dependencias({ porConsulta: { q1: [cand('pexels', 'p1', 'bosque verde')], q2: [cand('pexels', 'p2', 'hoja')] },
    notas: { 'bosque verde': 7, hoja: 5 } });
  const r = await res.resolverImagen(peticion(['q1', 'q2']), d);
  assert.equal(r.elegida, null);
  assert.deepEqual(llamadas.descargar, []);                              // no se bajo ni una
  assert.match(r.motivo, /ninguna imagen llegó a 8\/10 \(la mejor, 7/);
});

test('no repite una imagen ya usada en otra escena', async () => {
  const { d } = dependencias({ porConsulta: { q1: [cand('wikimedia', 'w1', 'penacho'), cand('wikimedia', 'w2', 'penacho otro')] }, notas: { penacho: 10, 'penacho otro': 9 } });
  d.yaUsadas.add('wikimedia:w1');
  const r = await res.resolverImagen(peticion(['q1']), d);
  assert.equal(r.elegida.id, 'w2');
  assert.ok(d.yaUsadas.has('wikimedia:w2'));                             // y queda anotada para las escenas siguientes
});

test('si la mejor no se puede bajar o es chica, prueba la siguiente que tambien llegaba', async () => {
  const { d } = dependencias({ porConsulta: { q1: [cand('wikimedia', 'a', 'mejor'), cand('nasa', 'b', 'buena'), cand('nasa', 'c', 'chica')] },
    notas: { mejor: 10, buena: 9, chica: 8 }, fallaDescarga: new Set(['a']) });
  assert.equal((await res.resolverImagen(peticion(['q1']), d)).elegida.id, 'b');
  const { d: d2 } = dependencias({ porConsulta: { q1: [cand('wikimedia', 'a', 'mejor'), cand('nasa', 'b', 'buena')] }, notas: { mejor: 10, buena: 9 }, chica: new Set(['a']) });
  assert.equal((await res.resolverImagen(peticion(['q1']), d2)).elegida.id, 'b');       // 300 px de lado: no sirve para un video 1080x1920
});

test('sin candidatas, sin miniaturas o sin consultas: nunca inventa', async () => {
  const sin = dependencias({ porConsulta: {}, notas: {} });
  const r1 = await res.resolverImagen(peticion(['nada', 'nada otra vez']), sin.d);
  assert.equal(r1.elegida, null); assert.deepEqual(r1.intentos.map(i => i.resultado), ['sin-candidatas', 'sin-candidatas']);
  assert.match(r1.motivo, /no se encontraron imágenes/);
  const ciega = dependencias({ porConsulta: { q: [cand('pexels', 'p', 'x')] }, notas: { x: 10 } });
  ciega.d.bajarMiniatura = async () => null;
  const r2 = await res.resolverImagen(peticion(['q']), ciega.d);
  assert.equal(r2.elegida, null); assert.equal(r2.intentos[0].resultado, 'sin-miniaturas');
  assert.equal(ciega.llamadas.verificar.length, 0);                      // lo que no se puede mirar no se verifica ni se coloca
  assert.match((await res.resolverImagen(peticion([]), sin.d)).motivo, /no trae consultas/);
});

test('un fallo del verificador (p. ej. el modelo no acepta imagenes) NO se disfraza: se propaga', async () => {
  const { d } = dependencias({ porConsulta: { q: [cand('pexels', 'p', 'x')] }, notas: {} });
  d.verificar = async () => { throw Object.assign(new Error('el modelo no acepta imágenes'), { code: 'IMAGE_UNSUPPORTED' }); };
  await assert.rejects(res.resolverImagen(peticion(['q']), d), e => e.code === 'IMAGE_UNSUPPORTED');
});

test('las consultas se limpian y se limitan a 4 peldaños', async () => {
  const { d, llamadas } = dependencias({ porConsulta: {}, notas: {} });
  await res.resolverImagen(peticion(['a', ' a ', '', 'b', 'c', 'd', 'e', 'f']), d);
  assert.deepEqual(llamadas.buscar, ['a', 'b', 'c', 'd']);
});

test('la seleccion para verificar ordena por AFINIDAD: el ruido de los bancos no se come las plazas', () => {
  // El caso medido: junto a las buenas llegaban loros ("amazon"), un huracan y un hombre en Miami.
  const buenas = [cand('wikimedia', 'w1', 'Saharan Dust over the Atlantic (MODIS)'), cand('nasa', 'n1', 'Saharan dust plume crossing the Atlantic'), cand('openverse', 'o1', 'Saharan dust reaches the Americas')];
  const ruido = Array.from({ length: 6 }, (_, i) => cand('pixabay', 'x' + i, 'parrot bird plumage amazon exotic', { posicion: i }));
  const sel = res.seleccionarParaVerificar([...ruido, ...buenas], 'Saharan dust Atlantic plume', 8);
  assert.deepEqual(sel.slice(0, 3).map(c => c.id).sort(), ['n1', 'o1', 'w1']);          // las buenas, primero
  assert.ok(sel.length <= 8);
});

test('ninguna fuente se come toda la verificacion: tope de 4 por fuente', () => {
  const muchas = Array.from({ length: 9 }, (_, i) => cand('wikimedia', 'w' + i, 'dust plume ' + i, { posicion: i }));
  const pocas = [cand('nasa', 'n0', 'dust plume'), cand('pexels', 'p0', 'dust field')];
  const sel = res.seleccionarParaVerificar([...muchas, ...pocas], 'dust plume', 8);
  assert.equal(sel.filter(c => c.fuente === 'wikimedia').length, 4);
  assert.ok(sel.some(c => c.fuente === 'nasa') && sel.some(c => c.fuente === 'pexels'));
  assert.equal(res.seleccionarParaVerificar([...muchas, ...pocas], 'dust', 3).length, 3);
});

test('en lo especifico se prefieren Wikimedia y NASA; en lo comun, los bancos de fotos', () => {
  const lista = [cand('wikimedia', 'w', 'coffee cup table'), cand('pexels', 'p', 'coffee cup table')];
  assert.equal(res.seleccionarParaVerificar(lista, 'coffee cup table', 1, 'especifico')[0].fuente, 'wikimedia');
  assert.equal(res.seleccionarParaVerificar(lista, 'coffee cup table', 1, 'general')[0].fuente, 'pexels');
});

test('la afinidad lexica solo ORDENA: no descarta nada', () => {
  assert.ok(res.afinidadLexica(cand('wikimedia', '1', 'Saharan dust plume over the Atlantic'), 'Saharan dust Atlantic') >
    res.afinidadLexica(cand('wikimedia', '2', 'Stacked stones in a river'), 'Saharan dust Atlantic'));
  assert.equal(res.afinidadLexica(cand('wikimedia', '3', 'x'), ''), 0);
});
