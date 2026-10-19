// LA INTEGRACION: de los huecos de una escena a imagenes verificadas, y que NUNCA se siga a ciegas.
//
// Lo que se fija aqui es lo que el orquestador necesita que sea verdad:
//   · si la verificacion visual NO esta disponible (el modelo no acepta imagenes, limite de uso...),
//     la pasada PARA con un motivo claro en vez de seguir colocando imagenes sin mirarlas -- que es
//     justo lo que causo las pilas de piedras y la bailarina;
//   · un fallo pasajero se reintenta una vez;
//   · cada hueco se verifica contra SU elemento esencial, no todos contra lo mismo;
//   · una imagen del catalogo tambien se mira antes de aceptarla.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, m;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-imgescena-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/imagenes-escena.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'm.cjs') });
  m = require(path.join(temp, 'm.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const escena = (extra = {}) => ({ id: 'E8', frase: 'el viento levanta el polvo a kilómetros de altura', contextoAntes: ['Entonces, ¿cómo se repone?'],
  contextoDespues: ['cruza el Atlántico'], intencion: 'el polvo del Sahara sobre el océano', relacion: 'literal',
  elementos: ['penacho de polvo', 'costa de África'], imageSearch: { queries: ['Saharan dust plume Atlantic', 'dust over ocean'], mustShow: 'polvo sobre el Atlántico' },
  searchQueries: ['dust cloud ocean', 'desert wind'], ...extra });
const resultadoVer = (notas, extra = {}) => ({ veredictos: Object.entries(notas).map(([id, encaja]) => ({ id, encaja, ve: 've ' + id })),
  elegida: null, motivo: '', requestedModelId: 'm', evaluatedAt: '', durationMs: 1, ...extra });
const entrada = { necesidad: { escenaId: 'E8', frase: 'f', contextoAntes: [], contextoDespues: [], intencion: 'i', relacion: 'literal', consulta: 'q' },
  candidatas: [{ id: 'c1', titulo: 't', descripcion: '', fuente: 'wikimedia', dataUrl: 'data:image/jpeg;base64,AAAA' }] };

// ── Verificador seguro ──────────────────────────────────────────────────────────────────────────
test('un fallo pasajero se reintenta UNA vez y entonces funciona', async () => {
  let n = 0;
  const v = m.verificadorSeguro(async () => { n++; if (n === 1) throw Object.assign(new Error('respuesta rota'), { code: 'RESPONSE_INVALID' }); return resultadoVer({ c1: 9 }); });
  assert.equal((await v(entrada)).veredictos[0].encaja, 9);
  assert.equal(n, 2);
});

test('dos fallos seguidos paran la pasada: no se sigue sin verificar', async () => {
  let n = 0;
  const v = m.verificadorSeguro(async () => { n++; throw Object.assign(new Error('timeout'), { code: 'TIMEOUT' }); });
  await assert.rejects(v(entrada), e => e.fatalVerificacion === true && /dos veces/.test(e.message));
  assert.equal(n, 2);
});

test('un error FATAL (el modelo no acepta imagenes) no se reintenta y explica que hacer', async () => {
  for (const [codigo, texto] of [['IMAGE_UNSUPPORTED', /modelo ChatGPT con visión/], ['USAGE_LIMIT', /límite de uso/], ['SESSION_EXPIRED', /no está disponible/]]) {
    let n = 0;
    const v = m.verificadorSeguro(async () => { n++; throw Object.assign(new Error('x'), { code: codigo }); });
    await assert.rejects(v(entrada), e => e.fatalVerificacion === true && e.causa === codigo && texto.test(e.message), codigo);
    assert.equal(n, 1, codigo + ' no debe reintentarse');
  }
});

// ── Que se le pide ver a cada hueco ─────────────────────────────────────────────────────────────
test('cada hueco se verifica contra SU elemento esencial; si no hay, contra lo que debe mostrar la escena', () => {
  assert.equal(m.necesidadDeHueco(escena(), 0).debeMostrar, 'penacho de polvo');
  assert.equal(m.necesidadDeHueco(escena(), 1).debeMostrar, 'costa de África');
  assert.equal(m.necesidadDeHueco(escena(), 2).debeMostrar, 'polvo sobre el Atlántico');          // mas huecos que elementos
  assert.equal(m.necesidadDeHueco(escena({ elementos: [], imageSearch: undefined }), 0).debeMostrar, undefined);
  const n = m.necesidadDeHueco(escena(), 0);
  assert.equal(n.frase, 'el viento levanta el polvo a kilómetros de altura'); assert.deepEqual(n.contextoAntes, ['Entonces, ¿cómo se repone?']);
});

// ── Una escena entera ───────────────────────────────────────────────────────────────────────────
function depsFalsas({ buscarPor, notas }) {
  const llamadas = { buscar: [], verificar: [] };
  return { llamadas, d: { yaUsadas: new Set(),
    buscar: async consulta => { llamadas.buscar.push(consulta); return buscarPor[consulta] || []; },
    bajarMiniatura: async () => 'data:image/jpeg;base64,AAAA',
    verificar: async input => { llamadas.verificar.push(input); return resultadoVer(Object.fromEntries(input.candidatas.map(c => [c.id, notas[c.titulo] ?? 0]))); },
    descargar: async c => ({ file: `/img/${c.id}.jpg`, sha: 'sha' + c.id.padEnd(12, '0'), width: 1600, height: 1200, transparente: false }) } };
}
const cand = (fuente, id, titulo) => ({ fuente, id, titulo, descripcion: '', etiquetas: '', miniatura: 'm', url: 'u', width: 1600, height: 1200, posicion: 0, pagina: 'https://p/' + id, autor: 'Autor ' + id, licencia: 'CC0' });

test('reparte una escena entre sus huecos: cada uno una imagen DISTINTA, con su prueba', async () => {
  const { d, llamadas } = depsFalsas({ buscarPor: { 'Saharan dust plume Atlantic': [cand('wikimedia', 'w1', 'penacho'), cand('wikimedia', 'w2', 'costa')] }, notas: { penacho: 10, costa: 9 } });
  const r = await m.cubrirHuecosVerificados({ escena: escena(), vertical: true, deps: d,
    huecos: [{ slot: 'images[0]', role: 'a', kind: 'photo' }, { slot: 'images[1]', role: 'b', kind: 'photo' }] });
  assert.deepEqual(r.cubiertos.map(c => [c.slot, c.idRemoto]), [['images[0]', 'w1'], ['images[1]', 'w2']]);   // la segunda NO repite la primera
  assert.equal(r.cubiertos[0].proveedor, 'wikimedia'); assert.equal(r.cubiertos[0].autor, 'Autor w1'); assert.equal(r.cubiertos[0].licencia, 'CC0');
  assert.deepEqual(r.pendientes, []);
  assert.equal(r.detalle.length, 2); assert.match(r.detalle[0].resultado.elegida.ve, /^ve c/);
  assert.deepEqual(llamadas.verificar.map(v => v.necesidad.debeMostrar), ['penacho de polvo', 'costa de África']);   // cada hueco, su elemento
});

test('las consultas son las PRECISAS del director; sin ellas, las de siempre', async () => {
  const a = depsFalsas({ buscarPor: {}, notas: {} });
  await m.cubrirHuecosVerificados({ escena: escena(), vertical: true, deps: a.d, huecos: [{ slot: 's', role: '', kind: 'photo' }] });
  assert.deepEqual(a.llamadas.buscar, ['Saharan dust plume Atlantic', 'dust over ocean']);
  const b = depsFalsas({ buscarPor: {}, notas: {} });
  await m.cubrirHuecosVerificados({ escena: escena({ imageSearch: undefined }), vertical: true, deps: b.d, huecos: [{ slot: 's', role: '', kind: 'photo' }] });
  assert.deepEqual(b.llamadas.buscar, ['dust cloud ocean', 'desert wind']);                          // un plan antiguo sigue funcionando
});

test('lo que no se encuentra queda como PENDIENTE con su motivo, no relleno', async () => {
  const { d } = depsFalsas({ buscarPor: { 'Saharan dust plume Atlantic': [cand('pexels', 'p1', 'bosque')] }, notas: { bosque: 4 } });
  const r = await m.cubrirHuecosVerificados({ escena: escena(), vertical: true, deps: d, huecos: [{ slot: 'images[0]', role: 'rol', kind: 'photo' }] });
  assert.deepEqual(r.cubiertos, []);
  assert.equal(r.pendientes[0].slot, 'images[0]'); assert.match(r.pendientes[0].motivo, /ninguna imagen llegó a 8\/10/);
});

// ── El catalogo ─────────────────────────────────────────────────────────────────────────────────
test('una imagen del catalogo se acepta solo si, MIRADA, muestra lo que dice la frase', async () => {
  const base = { escena: escena(), indiceHueco: 0, archivo: '/c/h001.png', titulo: 'editorial-hero-h001', descripcion: 'busto con bombilla', ffmpeg: 'x', miniatura: async () => 'data:image/jpeg;base64,AAAA' };
  const buena = await m.verificarDelCatalogo({ ...base, verificar: async () => resultadoVer({ c1: 9 }) });
  assert.equal(buena.acepta, true); assert.equal(buena.encaja, 9);
  // El caso real: un busto con una bombilla para "la selva crece sobre un suelo pobre".
  const mala = await m.verificarDelCatalogo({ ...base, verificar: async () => ({ ...resultadoVer({ c1: 2 }), veredictos: [{ id: 'c1', encaja: 2, ve: 'un busto de mármol con una bombilla', problema: 'nada que ver con la selva' }] }) });
  assert.equal(mala.acepta, false); assert.match(mala.motivo, /nada que ver con la selva/); assert.match(mala.ve, /busto/);
  const sinMini = await m.verificarDelCatalogo({ ...base, miniatura: async () => null, verificar: async () => { throw new Error('no debe llamarse'); } });
  assert.equal(sinMini.acepta, false);                                                               // lo que no se puede mirar no se acepta
});

test('el verificador del catalogo manda la consulta precisa y el contexto de la escena', async () => {
  let visto;
  await m.verificarDelCatalogo({ escena: escena(), indiceHueco: 1, archivo: 'f', titulo: 't', descripcion: 'd', ffmpeg: 'x', miniatura: async () => 'data:image/png;base64,AAAA',
    verificar: async i => { visto = i; return resultadoVer({ c1: 8 }); } });
  assert.equal(visto.necesidad.consulta, 'Saharan dust plume Atlantic');
  assert.equal(visto.necesidad.debeMostrar, 'costa de África');          // el hueco 1 se verifica contra el elemento 1
  assert.equal(visto.candidatas[0].fuente, 'catalogo');
});

// ── La prueba inicial: ¿el modelo sabe mirar? ───────────────────────────────────────────────────
test('pngSolido genera un PNG valido de un color liso', async () => {
  const d = m.pngSolido(220, 30, 30, 8);
  assert.match(d, /^data:image\/png;base64,/);
  const png = Buffer.from(d.split(',')[1], 'base64');
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(png.readUInt32BE(16), 8); assert.equal(png.readUInt32BE(20), 8);          // ancho y alto del IHDR
  const crudo = require('node:zlib').inflateSync(png.subarray(8 + 25 + 8, png.length - 12));   // tras firma, IHDR completo y cabecera del IDAT
  assert.equal(crudo.length, 8 * (1 + 8 * 3));
  assert.deepEqual([...crudo.subarray(1, 4)], [220, 30, 30]);                            // el primer pixel es rojo
  assert.notEqual(m.pngSolido(30, 60, 220, 8), d);
});

test('la prueba inicial pasa si el modelo distingue el cuadrado rojo del azul', async () => {
  let visto;
  await m.comprobarVerificacion(async i => { visto = i; return resultadoVer({ c1: 10, c2: 0 }); });
  assert.equal(visto.candidatas.length, 2); assert.ok(visto.candidatas.every(c => /^data:image\/png;base64,/.test(c.dataUrl)));
  assert.notEqual(visto.candidatas[0].dataUrl, visto.candidatas[1].dataUrl);
});

test('la prueba inicial PARA la pasada si el modelo no distingue o no cumple el contrato', async () => {
  await assert.rejects(m.comprobarVerificacion(async () => resultadoVer({ c1: 10, c2: 10 })), e => e.fatalVerificacion && e.causa === 'PRUEBA_INICIAL' && /azul 10\/10/.test(e.message));   // lo da todo por bueno
  await assert.rejects(m.comprobarVerificacion(async () => resultadoVer({ c1: 3, c2: 0 })), e => e.causa === 'PRUEBA_INICIAL');                                                     // no ve el rojo
  await assert.rejects(m.comprobarVerificacion(async () => { throw Object.assign(new Error('x'), { code: 'IMAGE_UNSUPPORTED' }); }), e => e.fatalVerificacion && e.causa === 'IMAGE_UNSUPPORTED');
});

// ── Cambiar de estructura cuando faltan imagenes ───────────────────────────────────────────────
test('ordenarObtenidas: solo lo que SI se consiguio, en el orden de los huecos, compacto', () => {
  const huecos = [{ path: 'images.a' }, { path: 'images.b' }, { path: 'images.c' }];
  // a: del catalogo; b: vacio (no se encontro nada que concordara); c: de internet.
  const r = m.ordenarObtenidas(huecos, [{ slot: 'images.a' }, { slot: 'images.c' }], ['editorial-1', null, null], [{ slot: 'images.c', file: '/p/externas/x.jpg' }]);
  assert.deepEqual(r, [{ codigo: 'editorial-1' }, { archivo: '/p/externas/x.jpg' }]);
});

test('ordenarObtenidas: una imagen que no llego a colocarse no cuenta, y sin nada la lista es vacia', () => {
  const huecos = [{ path: 'images[0]' }, { path: 'images[1]' }];
  assert.deepEqual(m.ordenarObtenidas(huecos, [], ['x', 'y'], [{ slot: 'images[1]', file: '/f.jpg' }]), []);     // el enlazador no las coloco
  assert.deepEqual(m.ordenarObtenidas(huecos, [], [null, null], []), []);
  assert.deepEqual(m.ordenarObtenidas([], [], [], []), []);
});

test('ordenarObtenidas: si un hueco tiene las dos cosas gana la de internet (es la que se coloco encima)', () => {
  const r = m.ordenarObtenidas([{ path: 'images[0]' }], [{ slot: 'images[0]' }], ['cat'], [{ slot: 'images[0]', file: '/e.jpg' }]);
  assert.deepEqual(r, [{ archivo: '/e.jpg' }]);
});

