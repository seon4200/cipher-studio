/**
 * EL LISTON DEL RESCATE SE APLICA AL RESCATE, Y A NADA MAS.
 *
 *   node --test tests/fase1-liston.cjs
 *
 * `UMBRAL_RESCATE` (6) existe porque un plano deliberadamente generico no puede sacar un 8 contra
 * una frase que nombra cosas (ver su cabecera en `image-verification.ts`). El riesgo de un numero
 * mas bajo es evidente: que se cuele como el liston de TODA la escalera y el video se llene de
 * relleno. Esta prueba fija las tres cosas que lo impiden, y no cuesta nada: ni red, ni modelo.
 *
 *   · sin pedirlo, la vara sigue siendo 8: un 7 se cae
 *   · pidiendolo, un 7 pasa -- eso es el peldaño de rescate
 *   · pidiendolo, un 5 SIGUE CAYENDOSE: 6 es un suelo, no una barra libre
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fase1-liston-'));
let n = 0;
const compila = entrada => {
  const salida = path.join(tmp, 'm' + (++n) + '.cjs');
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, entrada)], bundle: true,
    platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
};
const { seleccionarVerificados } = compila('src/main/visuals/stock-para-mezcla.ts');
const umbrales = compila('src/shared/image-verification.ts');
test.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} });

/** Una miniatura que `bajarDataUrl` acepte: image/jpeg y mas de 800 bytes. */
const MINIATURA = Buffer.alloc(1200, 0x5a);
const fetcher = async () => ({ ok: true, status: 200,
  headers: { get: n => (n === 'content-type' ? 'image/jpeg' : null) },
  arrayBuffer: async () => MINIATURA });

const escena = { id: '8', startSeconds: 0, durationSeconds: 3, consultas: [],
  contexto: { frase: 'NVIDIA despidió a media plantilla en 1996', intencion: 'la oficina vaciándose',
    relacion: 'literal', contextoAntes: [], contextoDespues: [], elementos: [] } };
const candidato = { proveedor: 'pexels', id: '1', url: 'http://x/v.mp4', title: '', tags: [],
  width: 1080, height: 1920, duracion: 0, miniatura: 'http://x/m.jpg' };

/** Un verificador que siempre da la misma nota: lo que se prueba es el filtro, no el modelo. */
const verificadorQueDa = nota => async () => ({
  veredictos: [{ id: 'c1', encaja: nota, ve: 'oficina con gente trabajando' }],
  elegida: null, motivo: '', requestedModelId: 'falso', evaluatedAt: new Date().toISOString(), durationMs: 1 });

const aprobados = (nota, umbral) => seleccionarVerificados({
  escena, consulta: 'tech team office', candidatos: [candidato], usados: new Set(),
  verificar: verificadorQueDa(nota), fetcher,
  ...(umbral === undefined ? {} : { umbral }) });

test('el liston del rescate es 6, el normal 8', () => {
  assert.equal(umbrales.UMBRAL_ENCAJE, 8);
  assert.equal(umbrales.UMBRAL_RESCATE, 6);
});

test('sin pedir el liston del rescate, un 7 se cae', async () => {
  assert.deepEqual(await aprobados(7, undefined), []);
});

test('en el peldaño de rescate, un 7 pasa', async () => {
  const r = await aprobados(7, umbrales.UMBRAL_RESCATE);
  assert.equal(r.length, 1);
  assert.equal(r[0].ve.encaja, 7);
});

test('en el peldaño de rescate, un 5 sigue cayéndose', async () => {
  assert.deepEqual(await aprobados(5, umbrales.UMBRAL_RESCATE), []);
});

test('un 8 pasa con cualquiera de los dos listones', async () => {
  assert.equal((await aprobados(8, undefined)).length, 1);
  assert.equal((await aprobados(8, umbrales.UMBRAL_RESCATE)).length, 1);
});
