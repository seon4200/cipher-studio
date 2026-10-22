'use strict';
/**
 * SIMULA EL MONTAJE (buildLocalMix) FUERA DE LA APLICACION, CASO POR CASO.
 *
 *     node scripts/simular-mezcla.cjs --proyecto <carpeta> --mezcla 34/33/33 [--escenas 8] [--stock deepseek]
 *
 * POR QUE EXISTE. El encargo del 22-10-2026 pide simular lanzamientos: solo original, original+
 * stock, original+visuales, los tres juntos, y fallos a mitad. Esto ejecuta EL MISMO codigo del
 * montaje (`buildLocalMix`, bundle de los .ts reales) contra una COPIA del estado del proyecto,
 * e imprime por escena QUE fuente la cubrio, cuanto tardo todo, y el "Faltan N s" si lo hay.
 *
 * QUE NO TOCA. El proyecto real: el estado se copia a una carpeta de trabajo y todo se escribe
 * alli. Los clips (video original, renders de visuales) se leen de sus rutas absolutas reales.
 * Con `--stock deepseek` corre antes EL PASE DE STOCK REAL sobre la copia, verificando con
 * DeepSeek, para que el caso "con stock" use clips de verdad y no de mentira.
 *
 * La mezcla va como original/stock/visuals, por ejemplo 34/33/33.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const FFMPEG_BIN = 'C:\\Users\\John Benites\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-8.1.1-full_build\\bin';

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
function cargarModulos() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-simx-'));
  const esbuild = require(path.join(RAIZ, 'node_modules', 'esbuild'));
  for (const [entrada, salida] of [
    ['src/main/visuals/mix-project.ts', 'mezcla.cjs'],
    ['src/main/visuals/preparar-stock.ts', 'preparar.cjs'],
    ['src/main/visuals/verificador-deepseek.ts', 'vdeepseek.cjs'],
  ]) esbuild.buildSync({ entryPoints: [path.join(RAIZ, entrada)], bundle: true, platform: 'node',
    format: 'cjs', external: ['electron'], outfile: path.join(dir, salida) });
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  return { mezcla: require(path.join(dir, 'mezcla.cjs')), preparar: require(path.join(dir, 'preparar.cjs')),
    vdeepseek: require(path.join(dir, 'vdeepseek.cjs')) };
}

const t0 = Date.now();
const sello = () => '+' + String(Math.round((Date.now() - t0) / 1000)).padStart(4) + 's';
const di = m => console.log(`[${sello()}] ${m}`);

(async () => {
  const o = argumentos();
  cargarEnv();
  process.env.PATH = FFMPEG_BIN + path.delimiter + (process.env.PATH || '');
  const [or, st, vi] = String(o.mezcla || '').split('/').map(Number);
  if (!o.proyecto || !fs.existsSync(path.join(o.proyecto, 'project-state.json')) || !Number.isFinite(or + st + vi)) {
    console.error('Uso: node scripts/simular-mezcla.cjs --proyecto <carpeta> --mezcla 34/33/33 [--escenas N] [--stock deepseek]');
    process.exitCode = 2; return;
  }
  const mix = { original: or, stock: st, visuals: vi };

  // ── LA COPIA ────────────────────────────────────────────────────────────────────────────
  const trabajo = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-simx-proy-'));
  const estado = JSON.parse(fs.readFileSync(path.join(o.proyecto, 'project-state.json'), 'utf8'));
  const tope = Number(o.escenas) || 0;
  if (tope > 0) {
    for (const campo of ['localMixScenes', 'newAudioSegments', 'transcriptSegments'])
      if (Array.isArray(estado[campo])) estado[campo] = estado[campo].slice(0, tope);
    const escenas = estado.localMixScenes?.length ? estado.localMixScenes
      : estado.newAudioSegments?.length ? estado.newAudioSegments : estado.transcriptSegments || [];
    const ids = new Set(escenas.map(e => String(e.id)));
    const fin = escenas.length ? Number(escenas[escenas.length - 1].end ?? Infinity) : Infinity;
    if (Array.isArray(estado.visualsSelections))
      estado.visualsSelections = estado.visualsSelections.filter(s => ids.has(String(s.sceneId)));
    if (Array.isArray(estado.sourceMatches))
      estado.sourceMatches = estado.sourceMatches.filter(s => ids.has(String(s.sceneId)));
    if (Array.isArray(estado.timelineVideoClips))
      estado.timelineVideoClips = estado.timelineVideoClips.filter(c => c.type === 'audio' || Number(c.startSeconds || 0) < fin);
  }
  fs.writeFileSync(path.join(trabajo, 'project-state.json'), JSON.stringify(estado, null, 2));
  di('copia en ' + trabajo + (tope ? ` (recortado a ${tope} escenas)` : '') + ` | mezcla ${or}/${st}/${vi}`);

  const { mezcla, preparar, vdeepseek } = cargarModulos();

  // ── EL PASE DE STOCK REAL, SI SE PIDE ───────────────────────────────────────────────────
  if (o.stock === 'deepseek') {
    const verificar = vdeepseek.crearVerificadorDeepseek({ avisar: m => di('   [deepseek] ' + m) });
    const desde = Date.now();
    const r = await preparar.prepararStockParaMezcla(trabajo, mix, m => di(m), verificar,
      path.join(FFMPEG_BIN, 'ffmpeg.exe'));
    di(`stock listo en ${Math.round((Date.now() - desde) / 1000)}s: ${r.clips.length} clips, ${r.pendientes.length} sin plano` + (r.omitido ? ' | omitido: ' + r.omitido : ''));
  }

  // ── EL MONTAJE ──────────────────────────────────────────────────────────────────────────
  const desde = Date.now();
  try {
    const r = await mezcla.buildLocalMix(trabajo, mix);
    const seg = Math.round((Date.now() - desde) / 1000);
    if (!r.success) {
      di(`MONTAJE RECHAZADO en ${seg}s: ${r.error}`);
      for (const x of (r.plan?.rejected || []).slice(0, 8)) di(`   rechazo ${x.sceneId} [${x.source}]: ${String(x.reason).slice(0, 90)}`);
      process.exitCode = 1;
    } else {
      di(`MONTAJE COMPLETO en ${seg}s: ${r.clips?.length ?? 0} clips en el timeline`);
      const porFuente = { original: 0, stock: 0, visuals: 0 };
      for (const esc of r.plan?.scenes || []) {
        const partes = (esc.placements || []).map(p => { porFuente[p.source] += p.frames; return `${p.source} ${(p.frames / 30).toFixed(1)}s`; });
        di(`   ${esc.id}: ${partes.join(' + ') || 'SIN FUENTE'}`);
      }
      const total = porFuente.original + porFuente.stock + porFuente.visuals || 1;
      di(`reparto real: original ${Math.round(porFuente.original * 100 / total)}% | stock ${Math.round(porFuente.stock * 100 / total)}% | visuals ${Math.round(porFuente.visuals * 100 / total)}%`);
    }
  } catch (e) {
    di('REVENTO: ' + String(e && e.message).slice(0, 200));
    process.exitCode = 1;
  }
  di('fin. carpeta de trabajo: ' + trabajo);
})();
