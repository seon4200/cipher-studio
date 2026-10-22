'use strict';
/**
 * SIMULA EL PASE DE STOCK FUERA DE LA APLICACION, CON RELOJ EN CADA PASO.
 *
 *     node scripts/simular-stock.cjs --proyecto <carpeta> [--escenas 4] [--verificador gemini]
 *
 * POR QUE EXISTE. "El stock se queda cargando" se diagnostico tres veces mal en un dia porque lo
 * unico observable eran los ficheros apareciendo. Esto ejecuta EL MISMO codigo del pase
 * (`prepararStockParaMezcla`, bundle de los .ts reales) contra una COPIA del proyecto, en un
 * proceso corriente de node, imprimiendo cada paso con su marca de tiempo. Si se cuelga, la
 * ultima linea dice exactamente DONDE.
 *
 * QUE NO TOCA. El proyecto real: se copia su `project-state.json` a una carpeta de trabajo y todo
 * (clips, estado) se escribe alli. Las plantillas y la biblioteca no intervienen.
 *
 * EL VERIFICADOR SE MIDE POR FUERA: cada llamada de vision se cronometra envolviendola, sin tocar
 * el codigo de produccion. Ademas un VIGIA imprime cada 15 s que llamada lleva cuanto en vuelo,
 * que es como se distingue "trabaja lento" de "se colgo".
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');

function argumentos() {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : 'true';
  return o;
}

function cargarEnv() {
  for (const linea of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(linea);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim();
  }
}

/** Los .ts de produccion, empaquetados al vuelo: se prueba el codigo REAL, no una copia a mano. */
function cargarModulos() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-sim-'));
  const esbuild = require(path.join(RAIZ, 'node_modules', 'esbuild'));
  for (const [entrada, salida] of [
    ['src/main/visuals/preparar-stock.ts', 'preparar.cjs'],
    ['src/main/visuals/verificador-gemini.ts', 'vgemini.cjs'],
    ['src/main/visuals/verificador-deepseek.ts', 'vdeepseek.cjs'],
  ]) esbuild.buildSync({ entryPoints: [path.join(RAIZ, entrada)], bundle: true, platform: 'node',
    format: 'cjs', external: ['electron'], outfile: path.join(dir, salida) });
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  return { preparar: require(path.join(dir, 'preparar.cjs')), vgemini: require(path.join(dir, 'vgemini.cjs')),
    vdeepseek: require(path.join(dir, 'vdeepseek.cjs')) };
}

const t0 = Date.now();
const sello = () => '+' + String(Math.round((Date.now() - t0) / 1000)).padStart(4) + 's';
const di = m => console.log(`[${sello()}] ${m}`);

(async () => {
  const o = argumentos();
  cargarEnv();
  const origen = o.proyecto;
  if (!origen || !fs.existsSync(path.join(origen, 'project-state.json'))) {
    console.error('Uso: node scripts/simular-stock.cjs --proyecto <carpeta con project-state.json> [--escenas N] [--verificador gemini]');
    process.exitCode = 2; return;
  }

  // ── LA COPIA: nada de esto toca el proyecto real ─────────────────────────────────────────
  const trabajo = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-sim-proy-'));
  const estado = JSON.parse(fs.readFileSync(path.join(origen, 'project-state.json'), 'utf8'));
  const tope = Number(o.escenas) || 0;
  if (tope > 0) {
    // Menos escenas = diagnostico mas barato. Se recortan TODAS las listas que definen escenas.
    for (const campo of ['localMixScenes', 'newAudioSegments', 'transcriptSegments'])
      if (Array.isArray(estado[campo])) estado[campo] = estado[campo].slice(0, tope);
  }
  fs.writeFileSync(path.join(trabajo, 'project-state.json'), JSON.stringify(estado, null, 2));
  di('copia del proyecto en ' + trabajo + (tope ? ` (recortado a ${tope} escenas)` : ''));

  const { preparar, vgemini, vdeepseek } = cargarModulos();

  // ── EL VERIFICADOR, CRONOMETRADO Y VIGILADO ──────────────────────────────────────────────
  // DeepSeek entro el 22-10-2026, cuando se midio que SI ve imagenes; ChatGPT sigue siendo
  // solo-en-la-app porque su sesion OAuth vive en el perfil cifrado de Cipher.
  const cual = o.verificador || 'gemini';
  if (cual !== 'gemini' && cual !== 'deepseek') { console.error('Este banco trae gemini y deepseek; ChatGPT va por la app (OAuth).'); process.exitCode = 2; return; }
  const base = cual === 'deepseek'
    ? vdeepseek.crearVerificadorDeepseek({ avisar: m => di('   [deepseek] ' + m) })
    : vgemini.crearVerificadorGemini({ avisar: m => di('   [cuentas] ' + m) });
  let llamada = 0;
  const enVuelo = new Map();
  const verificar = async entrada => {
    const id = ++llamada;
    const desde = Date.now();
    enVuelo.set(id, { desde, escena: entrada.necesidad.escenaId, n: entrada.candidatas.length });
    try {
      const r = await base(entrada);
      di(`   [vision #${id}] ${entrada.necesidad.escenaId}: ${entrada.candidatas.length} imagenes en ${((Date.now() - desde) / 1000).toFixed(1)}s`);
      return r;
    } catch (e) {
      di(`   [vision #${id}] ${entrada.necesidad.escenaId}: FALLO en ${((Date.now() - desde) / 1000).toFixed(1)}s -> ${String(e && e.code)} ${String(e && e.message).slice(0, 90)}`);
      throw e;
    } finally { enVuelo.delete(id); }
  };
  // El vigia: si algo lleva demasiado en vuelo, se dice. Distingue "lento" de "colgado".
  const vigia = setInterval(() => {
    for (const [id, v] of enVuelo)
      di(`   [vigia] la llamada de vision #${id} (${v.escena}, ${v.n} imagenes) lleva ${Math.round((Date.now() - v.desde) / 1000)}s en vuelo`);
  }, 15_000);

  const ffmpeg = process.env.CIPHER_FFMPEG
    || 'C:\\Users\\John Benites\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-8.1.1-full_build\\bin\\ffmpeg.exe';

  di(`arranca el pase de stock (verificador: ${cual}, ffmpeg: ${fs.existsSync(ffmpeg) ? 'ok' : 'NO ENCONTRADO'})`);
  try {
    const r = await preparar.prepararStockParaMezcla(trabajo, { original: 0, stock: 100, visuals: 0 },
      m => di(m), verificar, ffmpeg);
    di('TERMINO. clips: ' + r.clips.length + ' | pendientes: ' + r.pendientes.length + (r.omitido ? ' | omitido: ' + r.omitido : ''));
    for (const c of r.clips) di(`   clip ${c.sceneId}: ${c.proveedor} "${c.consulta}" peor fotograma ${c.peorFotograma ?? '-'}`);
    for (const p of r.pendientes) di(`   SIN plano ${p.sceneId}: ${p.motivo}`);
  } catch (e) {
    di('REVENTO: ' + String(e && e.message).slice(0, 200));
    process.exitCode = 1;
  } finally { clearInterval(vigia); }
  di('fin. carpeta de trabajo: ' + trabajo);
})();
