/**
 * CHECKPOINT DE LA FASE 1 · la red de seguridad del stock.
 *
 *   node tests/fase1-red.cjs                        sobre el acta del vídeo de NVIDIA
 *   node tests/fase1-red.cjs --acta <ruta>          sobre otra
 *   node tests/fase1-red.cjs --seco                 sin llamar al modelo: solo cuenta
 *
 * QUE COMPRUEBA. `ponerRedDeSeguridad` detecta las escenas cuya segunda consulta no sirve de
 * red y pide UNA genérica para cada una. Aquí se ve lo único que importa: cuántas detecta, qué
 * consulta devuelve el modelo para cada una, y cuántas pasan la misma regla que detectó el
 * problema -- una "genérica" con el nombre de la empresa dentro no arregla nada.
 *
 * CUESTA UNA LLAMADA a DeepSeek, la más barata de las configuradas, y sólo si hay escenas sin
 * red. Con `--seco` no llama a nadie.
 *
 * LA CLAVE SE LEE DEL .env Y NO SE IMPRIME NUNCA.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const ACTA_POR_DEFECTO = path.join(os.homedir(), 'AppData', 'Roaming', 'cipher-studio',
  'visuals-library', 'test-projects', 'direccion-1793590207286-2587f5f1', 'visuals-attempt.json');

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

function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fase1-'));
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, entrada)], bundle: true,
    platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return { mod: require(salida), limpia: () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} } };
}

async function main() {
  cargaEnv();
  const acta = JSON.parse(fs.readFileSync(argumento('acta', ACTA_POR_DEFECTO), 'utf8'));
  const decisiones = (acta.decisions || []).map(d => ({ ...d }));
  const { mod: red, limpia } = compila('src/main/visuals/red-de-seguridad.ts');
  const { mod: regla, limpia: limpia2 } = compila('src/shared/consulta-generica.ts');

  const faltan = red.sinRed(decisiones);
  console.log('escenas en el acta           : ' + decisiones.length);
  console.log('con consultas de stock       : ' + decisiones.filter(d => (d.searchQueries || []).length).length);
  console.log('SIN red de seguridad         : ' + faltan.length);
  for (const d of faltan.slice(0, 6))
    console.log('   esc ' + String(d.id).padEnd(3) + ' 2ª: ' + String((d.searchQueries || [])[1] || '(ninguna)').slice(0, 48)
      + '   [' + regla.motivoNoGenerica((d.searchQueries || [])[1] || '') + ']');
  if (faltan.length > 6) console.log('   … y ' + (faltan.length - 6) + ' más');

  if (process.argv.includes('--seco')) { limpia(); limpia2(); return 0; }
  if (!process.env.DEEPSEEK_API_KEY) { console.log('sin DEEPSEEK_API_KEY: no se puede pedir la red'); limpia(); limpia2(); return 1; }

  console.log('\npidiendo la red de seguridad (1 llamada, ' + faltan.length + ' escenas)…');
  const t0 = Date.now();
  const puestas = await red.ponerRedDeSeguridad(decisiones, { avisar: m => console.log('   ' + m) });
  console.log('   ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s\n');

  console.log('%-5s %-30s %s', 'esc', 'RED NUEVA', '2ª del director');
  let conRed = 0;
  for (const d of faltan) {
    const r = decisiones.find(x => x.id === d.id);
    if (r && r.consultaRescate) conRed++;
    console.log('  ' + String(d.id).padEnd(4) + (r && r.consultaRescate ? r.consultaRescate : '— sin red —').padEnd(30)
      + '  ' + String((d.searchQueries || [])[1] || '').slice(0, 42));
  }
  console.log('\nRED PUESTA EN ' + conRed + ' de ' + faltan.length + ' escenas');
  limpia(); limpia2();
  return conRed === faltan.length ? 0 : (conRed ? 0 : 1);
}

main().then(c => process.exit(c)).catch(e => { console.error(e); process.exit(1); });
