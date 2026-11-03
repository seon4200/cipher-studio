/**
 * CHECKPOINT DE COBERTURA DE LA FASE 1 · ¿la red de seguridad CUBRE de verdad?
 *
 *   node tests/fase1-cobertura.cjs
 *   node tests/fase1-cobertura.cjs --escenas 5,8,12 --solo con
 *   node tests/fase1-cobertura.cjs --solo con --guardar <carpeta>   deja los clips para verlos
 *
 * Que `red-de-seguridad.ts` devuelva "people talking diner" sólo demuestra que la consulta
 * parece buena. Lo que hay que demostrar es que con ella la escena ACABA CON PLANO, y sin ella
 * no. Así que se buscan las mismas escenas dos veces, con la misma escalera, cambiando sólo si
 * lleva red:
 *
 *   SIN red   -> lo que pasa hoy: se espera que se rindan
 *   CON red   -> lo que pasaría con la Fase 1
 *
 * POR DEFECTO SE PRUEBAN LAS TRES QUE SE RINDIERON en el vídeo de NVIDIA del 01-11-2026 --
 * escenas 5, 8 y 12 --, que son el caso que esta fase existe para arreglar.
 *
 * CUESTA DINERO: busca en los proveedores de verdad y el verificador MIRA cada plano. Son dos
 * pasadas de tres escenas; con `--solo con` o `--solo sin` se hace una sola.
 *
 * LA CLAVE SE LEE DEL .env Y NO SE IMPRIME.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const ACTA = path.join(os.homedir(), 'AppData', 'Roaming', 'cipher-studio', 'visuals-library',
  'test-projects', 'direccion-1793590207286-2587f5f1', 'visuals-attempt.json');
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const ESCENAS = arg('escenas', '5,8,12').split(',').map(s => s.trim());
const SOLO = arg('solo', '');
/**
 * DONDE DEJAR LOS CLIPS. Sin esto se borran al terminar, y entonces la unica prueba de que un
 * plano vale es la nota que le puso el verificador. La pregunta de la Fase 1 -- "¿esto es relleno
 * o acompaña?" -- no la contesta un numero: hay que VER el plano.
 */
const GUARDAR = arg('guardar', '');

function cargaEnv() {
  const f = path.join(RAIZ, '.env');
  if (!fs.existsSync(f)) return;
  for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(l);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}
const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fase1c-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, entrada)], bundle: true,
    platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}

async function main() {
  cargaEnv();
  const acta = JSON.parse(fs.readFileSync(ACTA, 'utf8'));
  const decisiones = (acta.decisions || []).map(d => ({ ...d }));
  const segmentos = new Map((acta.segments || []).map(s => [String(s.id), s]));

  const red = compila('src/main/visuals/red-de-seguridad.ts');
  const stock = compila('src/main/visuals/stock-para-mezcla.ts');
  const vd = compila('src/main/visuals/verificador-deepseek.ts');

  await red.ponerRedDeSeguridad(decisiones, { avisar: m => console.log('   ' + m) });

  /** Las escenas pedidas, en el formato que `traerStockParaEscenas` espera. */
  const escenaDe = (d, conRed) => {
    const s = segmentos.get(String(d.id)) || {};
    const precisas = (d.imageSearch && d.imageSearch.queries) || [];
    const genericas = d.searchQueries || [];
    const consultas = [...new Set([...precisas, ...genericas].map(q => String(q || '').trim()).filter(Boolean))];
    return {
      id: String(d.id), startSeconds: Number(s.start) || 0,
      durationSeconds: Math.max(0.5, (Number(s.end) || 3) - (Number(s.start) || 0)),
      consultas,
      ...(conRed && d.consultaRescate ? { rescate: d.consultaRescate } : {}),
      contexto: { frase: String(s.text || ''), intencion: String(d.visualIntent || ''),
        relacion: 'literal', elementos: [...((d.visualProposal && d.visualProposal.essentialElements) || [])],
        mustShow: (d.imageSearch && d.imageSearch.mustShow) || undefined },
    };
  };

  const pedidas = decisiones.filter(d => ESCENAS.includes(String(d.id)));
  console.log('\nescenas a probar: ' + pedidas.map(d => d.id).join(', '));
  for (const d of pedidas)
    console.log('   esc ' + String(d.id).padEnd(3) + ' red: ' + (d.consultaRescate || '— ninguna —'));

  const verificar = vd.crearVerificadorDeepseek();
  const vueltas = SOLO === 'con' ? ['con'] : SOLO === 'sin' ? ['sin'] : ['sin', 'con'];
  const resumen = {};
  for (const vuelta of vueltas) {
    const carpeta = GUARDAR ? path.join(GUARDAR, vuelta) : fs.mkdtempSync(path.join(os.tmpdir(), 'fase1-stock-' + vuelta + '-'));
    if (GUARDAR) fs.mkdirSync(carpeta, { recursive: true }); else tmps.push(carpeta);
    console.log('\n──────── ' + vuelta.toUpperCase() + ' RED ────────');
    const t0 = Date.now();
    stock.olvidarProveedoresAgotados();
    const r = await stock.traerStockParaEscenas({
      escenas: pedidas.map(d => escenaDe(d, vuelta === 'con')),
      carpeta, aspectRatio: '9:16', ffmpeg: FFMPEG, verificar,
      onProgress: m => console.log('   ' + m),
    });
    const segundos = (Date.now() - t0) / 1000;
    const cubiertas = new Set(r.clips.map(c => c.sceneId));
    resumen[vuelta] = { cubiertas: cubiertas.size, clips: r.clips.length, segundos,
      pendientes: r.pendientes.map(p => p.sceneId) };
    console.log('   → ' + cubiertas.size + ' de ' + pedidas.length + ' escenas cubiertas, '
      + r.clips.length + ' planos, ' + segundos.toFixed(0) + ' s');
    for (const c of r.clips) {
      const esc = pedidas.find(d => String(d.id) === String(c.sceneId));
      const rescate = esc && esc.consultaRescate && c.consulta === esc.consultaRescate;
      console.log('      esc ' + c.sceneId + '  "' + c.consulta + '"' + (rescate ? '  ← RESCATE' : '') + '  ' + c.proveedor
        + (c.verificacion ? '  encaja ' + c.verificacion.encaja + '/10' : ''));
      // LO QUE SE VE, no solo la nota: es lo que hay que leer para decidir si es relleno.
      if (c.verificacion) console.log('              se ve: ' + c.verificacion.ve);
      const frase = segmentos.get(String(c.sceneId));
      if (frase && frase.text) console.log('              se oye: "' + String(frase.text).trim().slice(0, 96) + '"');
      if (GUARDAR) console.log('              ' + c.path);
    }
  }

  console.log('\n════════ RESULTADO ════════');
  for (const v of vueltas)
    console.log('  ' + v.padEnd(4) + ' red : ' + resumen[v].cubiertas + '/' + pedidas.length
      + ' escenas  ·  ' + resumen[v].segundos.toFixed(0) + ' s'
      + (resumen[v].pendientes.length ? '  ·  sin plano: ' + resumen[v].pendientes.join(', ') : ''));
  if (vueltas.length === 2) {
    const d = resumen.con.cubiertas - resumen.sin.cubiertas;
    console.log('  ' + (d > 0 ? 'LA RED CUBRE ' + d + ' ESCENA(S) MÁS' : d === 0 ? 'SIN DIFERENCIA DE COBERTURA' : 'LA RED CUBRE MENOS: REVISAR'));
  }
  return 0;
}

main()
  .then(c => { for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} } process.exit(c); })
  .catch(e => { console.error(e); process.exit(1); });
