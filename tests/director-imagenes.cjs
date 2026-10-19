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

let temp, validar;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-dirimg-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/director/validate.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'v.cjs') });
  validar = require(path.join(temp, 'v.cjs')).validateDirectorProposal;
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

test('se normaliza, no se rechaza: recorta a cuatro, quita repetidas, vacias y largas', () => {
  const d = decision({ imageSearch: { queries: ['  Saharan   dust plume ', 'saharan dust plume', '', 'a'.repeat(101), 'dust over ocean', 'satellite dust', 'desert dust', 'quinta'],
    mustShow: 'x'.repeat(500) } });
  assert.deepEqual(d.imageSearch.queries, ['Saharan dust plume', 'dust over ocean', 'satellite dust', 'desert dust']);
  assert.equal(d.imageSearch.mustShow.length, 240);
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

test('searchQueries conserva su contrato estricto: ni imageSearch lo relaja', () => {
  const extra = { imageSearch: { queries: ['a', 'b', 'c'], mustShow: '' } };
  for (const malo of [{ searchQueries: ['a', 'b', 'c'] }, { searchQueries: [] }, { searchQueries: ['same', ' SAME '] }, { searchQueries: ['x'.repeat(101)] }])
    assert.throws(() => validar(entrada, escena({ ...malo, ...extra })), e => e.code === 'PLAN_RESPONSE');
});

test('la instruccion del director distingue las dos busquedas y pide lo especifico primero', async () => {
  const runtime = await fs.readFile(path.join(__dirname, '../src/main/siwc/runtime.ts'), 'utf8');
  assert.match(runtime, /"imageSearch":\{"queries":\["\.\.\."\],"mustShow":"\.\.\."\}/);                // en el formato de respuesta
  assert.match(runtime, /MÁS ESPECÍFICA a la más general/);
  assert.match(runtime, /SÍ lleva nombres propios/);                                                    // lo contrario de lo que decia antes
  assert.match(runtime, /NUNCA un relleno/);
});
