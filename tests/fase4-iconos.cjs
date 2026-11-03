/**
 * CHECKPOINT DE LA FASE 4 · la red de iconos.
 *
 *   node --test tests/fase4-iconos.cjs
 *   npm run test:fase4-iconos
 *
 * QUE CLAVA. Que la red solo toca las escenas MUDAS, que no se traga un nombre que el catalogo
 * no sabe dibujar, y que el relleno decorativo cae aunque exista en lucide. Lo ultimo es lo que
 * de verdad protege el video: `star` ES un icono de lucide, asi que la validacion por catalogo
 * sola lo aprobaria, y es exactamente la pieza que R48 pinta cuando no le llega nada.
 *
 * NO CUESTA NADA. La llamada al modelo se sustituye por una funcion (`preguntar`), y las actas
 * se leen de disco. La ultima prueba recorre las 1987 escenas reales guardadas.
 *
 * LA CLAVE DEL .env NO SE LEE NI SE IMPRIME: aqui no se llama a nadie.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const ACTAS = path.join(os.homedir(), 'AppData', 'Roaming', 'cipher-studio',
  'visuals-library', 'test-projects');
const VERSIONES = path.join(os.homedir(), 'AppData', 'Roaming', 'cipher-studio',
  'visuals-library', 'versions');

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fase4-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, entrada)], bundle: true,
    platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}
process.on('exit', () => {
  for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} }
});

const red = compila('src/main/visuals/red-de-iconos.ts');

/** Los nombres del catalogo instalado mas nuevo. Si no hay biblioteca, conjunto vacio. */
function catalogo() {
  const nombres = new Set();
  let versiones = [];
  try { versiones = fs.readdirSync(VERSIONES).filter(v => v.startsWith('templates-')).sort(); } catch (e) { return nombres; }
  for (const v of versiones.reverse()) {
    const paq = path.join(VERSIONES, v, 'packages');
    let hijos = [];
    try { hijos = fs.readdirSync(paq); } catch (e) { continue; }
    for (const h of hijos) {
      const f = path.join(paq, h, 'iconos.json');
      if (!fs.existsSync(f)) continue;
      const c = JSON.parse(fs.readFileSync(f, 'utf8'));
      for (const n of Object.keys(c.iconos || {})) nombres.add(n);
      for (const [a, d] of Object.entries(c.alias || {}))
        if (typeof d === 'string' && (c.iconos || {})[d]) nombres.add(a);
      if (nombres.size) return nombres;
    }
  }
  return nombres;
}
const VALIDOS = catalogo();

/** Una decisión mínima, del tamaño que la red necesita. */
const esc = (id, icons) => ({ id: String(id), visualProposal: { idea: 'una idea' }, ...(icons ? { icons } : {}) });

// ── QUE ESCENAS ESTAN MUDAS ──────────────────────────────────────────────────────────────────

test('sinIcono: sin el campo, con el campo vacío y con cadenas en blanco está muda', () => {
  const ds = [esc(1), esc(2, {}), esc(3, { sujeto: '   ' })];
  assert.deepStrictEqual(red.sinIcono(ds).map(d => d.id), ['1', '2', '3']);
});

test('sinIcono: una escena que SOLO trae opcion1 NO está muda', () => {
  // El validador convierte `opciones: [...]` en `opcion1..3`, y medido las usan 108/87/54
  // escenas. Contar sólo sujeto/contrario/meta las habría dado por mudas y se les habría pedido
  // un icono que ya tenían.
  assert.deepStrictEqual(red.sinIcono([esc(1, { opcion1: 'key' })]).map(d => d.id), []);
  assert.deepStrictEqual(red.sinIcono([esc(2, { meta: 'door-open' })]).map(d => d.id), []);
});

// ── EL VEREDICTO SOBRE UN NOMBRE ─────────────────────────────────────────────────────────────

test('motivoNoVale: un nombre del catálogo pasa', () => {
  assert.strictEqual(red.motivoNoVale('alarm-clock', VALIDOS), null);
  assert.strictEqual(red.motivoNoVale('door-open', VALIDOS), null);
});

test('motivoNoVale: el relleno decorativo cae AUNQUE exista en lucide', () => {
  // Esta es la prueba que importa: `star` está en el catálogo -- es la pieza que R48 pinta
  // cuando no le llega nada --, así que validar sólo contra el catálogo la aprobaría.
  assert.ok(VALIDOS.size === 0 || VALIDOS.has('star'), 'star debería estar en el catálogo');
  assert.strictEqual(red.motivoNoVale('star', VALIDOS), 'relleno decorativo');
  assert.strictEqual(red.motivoNoVale('sparkles', VALIDOS), 'relleno decorativo');
  assert.strictEqual(red.motivoNoVale('three', VALIDOS), 'relleno decorativo');
});

test('motivoNoVale: un nombre que el catálogo no sabe dibujar cae', () => {
  if (!VALIDOS.size) return;      // sin biblioteca instalada no hay nada que validar
  assert.strictEqual(red.motivoNoVale('smartphones', VALIDOS), 'no esta en el catalogo');
  assert.strictEqual(red.motivoNoVale('mail-stack', VALIDOS), 'no esta en el catalogo');
});

test('motivoNoVale: la forma se comprueba antes del catálogo', () => {
  assert.strictEqual(red.motivoNoVale('Alarm Clock', VALIDOS), 'no tiene forma de nombre de lucide');
  assert.strictEqual(red.motivoNoVale('un icono, por favor', VALIDOS), 'no tiene forma de nombre de lucide');
});

test('motivoNoVale: vacío es una respuesta correcta, no un error', () => {
  assert.strictEqual(red.motivoNoVale('', VALIDOS), 'vacio');
  assert.strictEqual(red.motivoNoVale('   ', VALIDOS), 'vacio');
});

// ── LO QUE ESCRIBE, Y LO QUE NO TOCA ─────────────────────────────────────────────────────────

test('ponerRedDeIconos: escribe sujeto en la muda y no toca la que ya tiene icono', async () => {
  const ds = [esc(1), esc(2, { meta: 'door-open' })];
  const puestas = await red.ponerRedDeIconos(ds, { 1: 'suena el teléfono', 2: 'otra' },
    { nombresValidos: VALIDOS, preguntar: async () => ({ 1: 'phone', 2: 'star' }) });
  assert.strictEqual(puestas, 1);
  assert.strictEqual(ds[0].icons.sujeto, 'phone');
  // A la 2 no se le pidió nada, así que su `meta` sigue intacta y no le entró el `star`.
  assert.deepStrictEqual(ds[1].icons, { meta: 'door-open' });
});

test('ponerRedDeIconos: un modelo que contesta relleno no escribe NADA', async () => {
  const ds = [esc(1), esc(2), esc(3)];
  const puestas = await red.ponerRedDeIconos(ds, {},
    { nombresValidos: VALIDOS, preguntar: async () => ({ 1: 'star', 2: 'sparkles', 3: 'circle' }) });
  assert.strictEqual(puestas, 0);
  for (const d of ds) assert.strictEqual(d.icons, undefined);
});

test('ponerRedDeIconos: si la llamada falla, no lanza y no escribe nada', async () => {
  const ds = [esc(1)];
  const avisos = [];
  const puestas = await red.ponerRedDeIconos(ds, {},
    { nombresValidos: VALIDOS, avisar: m => avisos.push(m),
      preguntar: async () => { throw new Error('se cayó la red'); } });
  assert.strictEqual(puestas, 0);
  assert.strictEqual(ds[0].icons, undefined);
  assert.ok(avisos.some(a => a.includes('no se pudo pedir')), 'debería avisar: ' + avisos.join(' / '));
});

test('ponerRedDeIconos: sin escenas mudas no pregunta a nadie', async () => {
  let preguntado = false;
  const puestas = await red.ponerRedDeIconos([esc(1, { sujeto: 'key' })], {},
    { preguntar: async () => { preguntado = true; return {}; } });
  assert.strictEqual(puestas, 0);
  assert.strictEqual(preguntado, false, 'no debería gastar una llamada');
});

// ── SOBRE LAS ACTAS REALES ───────────────────────────────────────────────────────────────────

/**
 * UN ACTA ANTERIOR AL CAMPO `icons` NO CUENTA, Y DISTINGUIRLA ES LA MITAD DE LA PRUEBA.
 *
 * Medir sobre todas las actas guardadas dio 975 escenas mudas de 1987 (49,1 %) y era mentira: de
 * 87 actas, 38 son de antes de que el director escribiera iconos, así que todas sus escenas salen
 * mudas POR EDAD. La firma es que esas actas salen o todas mudas o ninguna muda, nunca a medias;
 * un acta donde alguna escena trae icono es un acta donde el campo existía.
 *
 * Sobre las 49 válidas, 1068 escenas: 56 mudas (5,2 %), y las 56 salen de DOS actas.
 */
const actasValidas = () => {
  const salida = [];
  for (const d of fs.readdirSync(ACTAS)) {
    const f = path.join(ACTAS, d, 'visuals-attempt.json');
    if (!fs.existsSync(f)) continue;
    let a; try { a = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { continue; }
    const ds = a.decisions || [];
    if (!ds.length) continue;
    // El campo existía si ALGUNA escena lo trae relleno.
    if (red.sinIcono(ds).length === ds.length) continue;
    salida.push(ds);
  }
  return salida;
};

test('sobre las actas reales: las mudas son pocas y están concentradas', (t) => {
  if (!fs.existsSync(ACTAS)) return t.skip('no hay actas guardadas en esta máquina');
  const validas = actasValidas();
  if (!validas.length) return t.skip('ninguna acta posterior al campo icons');
  let escenas = 0, mudas = 0, actasConMudas = 0;
  for (const ds of validas) {
    escenas += ds.length;
    const m = red.sinIcono(ds).length;
    mudas += m;
    if (m) actasConMudas++;
  }
  // MEDIDO el 02-11-2026: 56 de 1068 (5,2 %), en 2 de 49 actas. Lo que esta prueba defiende no es
  // la cifra exacta -- se moverá con actas nuevas -- sino que no vuelva a parecer un fallo
  // sistemático cuando no lo es. Si esto sube del 25 %, o el director ha cambiado o la medición
  // se ha vuelto a contaminar, y en ambos casos hay que mirarlo antes de tocar nada.
  assert.ok(mudas < escenas * 0.25,
    'demasiadas escenas mudas (' + mudas + ' de ' + escenas + '): o cambió el director o la medición está contaminada');
  assert.ok(actasConMudas < validas.length / 2,
    'las mudas deberían estar concentradas en pocas actas, y están en ' + actasConMudas + ' de ' + validas.length);
});

test('sobre las actas reales: ni un nombre de relleno entra, pida lo que pida el modelo', async (t) => {
  if (!fs.existsSync(ACTAS)) return t.skip('no hay actas guardadas en esta máquina');
  const validas = actasValidas();
  if (!validas.length) return t.skip('ninguna acta posterior al campo icons');
  // Un modelo que contestara `star` a todo no debe poder escribir NADA en ningún acta: es la
  // pieza que R48 pinta cuando no le llega nada, y pasarla sería cambiar relleno por relleno.
  for (const ds of validas) {
    const copia = ds.map(d => ({ ...d, icons: d.icons ? { ...d.icons } : undefined }));
    const puestas = await red.ponerRedDeIconos(copia, {},
      { nombresValidos: VALIDOS, preguntar: async e => Object.fromEntries(e.map(x => [x.id, 'star'])) });
    assert.strictEqual(puestas, 0);
  }
});
