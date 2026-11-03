/**
 * CHECKPOINT DE COBERTURA DE LA FASE 4 · ¿cuántas escenas mudas rescata la red de iconos?
 *
 *   node tests/fase4-cobertura.cjs                     sobre el acta del vídeo de NVIDIA
 *   node tests/fase4-cobertura.cjs --acta <ruta>       sobre otra
 *   node tests/fase4-cobertura.cjs --seco              sin llamar a nadie: sólo cuenta las mudas
 *
 * QUE COMPRUEBA, Y POR QUE NO LO HACE `fase4-iconos.cjs`. Ese clava el comportamiento con la
 * llamada simulada: que no entra relleno, que no toca lo que ya tiene icono, que no lanza. Lo que
 * no puede decir es si el modelo, puesto delante de frases reales, devuelve iconos que existen y
 * que vienen a cuento. Eso sólo se sabe preguntando.
 *
 * SE IMPRIME LA FRASE Y EL ICONO JUNTOS, a propósito. La cifra de "cuántas se rescataron" no
 * contesta la pregunta de la fase: un icono que existe en el catálogo puede seguir sin tener nada
 * que ver con lo que se oye. Eso hay que LEERLO, igual que en la Fase 1 había que ver el plano.
 *
 * CUESTA UNA LLAMADA a DeepSeek, la más barata de las configuradas, y sólo si hay escenas mudas.
 *
 * LA CLAVE SE LEE DEL .env Y NO SE IMPRIME NUNCA.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const ACTA_POR_DEFECTO = path.join(os.homedir(), 'AppData', 'Roaming', 'cipher-studio',
  'visuals-library', 'test-projects', 'direccion-1793590207286-2587f5f1', 'visuals-attempt.json');
const VERSIONES = path.join(os.homedir(), 'AppData', 'Roaming', 'cipher-studio',
  'visuals-library', 'versions');

function argumento(nombre, pordefecto) {
  const i = process.argv.indexOf('--' + nombre);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : pordefecto;
}

/** El .env del proyecto, sólo para la clave. No se imprime su valor en ningún caso. */
function cargaEnv() {
  const f = path.join(RAIZ, '.env');
  if (!fs.existsSync(f)) return;
  for (const linea of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(linea);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fase4c-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, entrada)], bundle: true,
    platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}

/** Los nombres del catálogo instalado más nuevo, igual que hace el orquestador. */
function catalogo() {
  const nombres = new Set();
  let versiones = [];
  try { versiones = fs.readdirSync(VERSIONES).filter(v => v.startsWith('templates-')).sort(); } catch (e) { return nombres; }
  for (const v of versiones.reverse()) {
    let hijos = [];
    try { hijos = fs.readdirSync(path.join(VERSIONES, v, 'packages')); } catch (e) { continue; }
    for (const h of hijos) {
      const f = path.join(VERSIONES, v, 'packages', h, 'iconos.json');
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

async function main() {
  cargaEnv();
  const acta = JSON.parse(fs.readFileSync(argumento('acta', ACTA_POR_DEFECTO), 'utf8'));
  const decisiones = (acta.decisions || []).map(d => ({ ...d }));
  const segmentos = new Map((acta.segments || []).map(s => [String(s.id), s]));
  const red = compila('src/main/visuals/red-de-iconos.ts');
  const nombresValidos = catalogo();

  const mudas = red.sinIcono(decisiones);
  console.log('escenas en el acta        : ' + decisiones.length);
  console.log('SIN NINGUN ICONO          : ' + mudas.length
    + '  (' + (mudas.length * 100 / Math.max(1, decisiones.length)).toFixed(1) + ' %)');
  console.log('nombres en el catalogo    : ' + nombresValidos.size);
  for (const d of mudas.slice(0, 8)) {
    const s = segmentos.get(String(d.id));
    console.log('   esc ' + String(d.id).padEnd(3) + ' ' + (d.imageSearch && d.imageSearch.kind || '—').padEnd(9)
      + ' "' + String((s && s.text) || '').trim().slice(0, 70) + '"');
  }
  if (mudas.length > 8) console.log('   … y ' + (mudas.length - 8) + ' más');

  if (process.argv.includes('--seco')) return 0;
  if (!mudas.length) { console.log('\nnada que pedir: ninguna escena muda'); return 0; }
  if (!process.env.DEEPSEEK_API_KEY) { console.log('\nsin DEEPSEEK_API_KEY: no se puede pedir la red'); return 1; }

  const frases = {};
  for (const [id, s] of segmentos) frases[id] = String(s.text || '');

  console.log('\npidiendo la red de iconos (1 llamada, ' + mudas.length + ' escenas)…');
  const t0 = Date.now();
  const puestos = await red.ponerRedDeIconos(decisiones, frases,
    { nombresValidos, avisar: m => console.log('   ' + m) });
  console.log('   ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s\n');

  console.log('════════ LO QUE SE OYE Y LO QUE SE DIBUJA ════════');
  for (const d of mudas) {
    const puesto = decisiones.find(x => x.id === d.id);
    const icono = puesto && puesto.icons && puesto.icons.sujeto;
    const s = segmentos.get(String(d.id));
    console.log('  esc ' + String(d.id).padEnd(3) + (icono ? icono : '— sin icono —').padEnd(20)
      + ' ' + (d.imageSearch && d.imageSearch.kind || '—'));
    console.log('          se oye: "' + String((s && s.text) || '').trim().slice(0, 88) + '"');
  }
  console.log('\nRED PUESTA EN ' + puestos + ' de ' + mudas.length + ' escenas mudas'
    + '  (' + (puestos * 100 / mudas.length).toFixed(0) + ' %)');
  console.log('LEE LAS PAREJAS DE ARRIBA: un icono que existe puede no venir a cuento, y eso');
  console.log('no lo dice ninguna cifra.');
  return 0;
}

main()
  .then(c => { for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} } process.exit(c); })
  .catch(e => { console.error(e); process.exit(1); });
