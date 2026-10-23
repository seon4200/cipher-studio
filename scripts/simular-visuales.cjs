'use strict';
/**
 * SIMULA LA BUSQUEDA DE IMAGENES DE VISUALES FUERA DE LA APLICACION, ESCENA POR ESCENA.
 *
 *     node scripts/simular-visuales.cjs --proyecto <carpeta> [--escenas 4] [--huecos 1] [--vara vieja]
 *
 * POR QUE EXISTE. El 23-10-2026 un video de 32 escenas salio con CERO imagenes y hicieron falta
 * nueve pasos de investigacion sobre los informes para saber por que: lo unico observable era el
 * resultado. Esto ejecuta EL MISMO codigo de produccion (`resolverImagenesDeEscena`, bundle de los
 * .ts reales) contra una COPIA del proyecto, e imprime de cada escena lo que la app no cuenta: la
 * consulta, cuantas candidatas trajo cada fuente, cuantas se verificaron, la nota de la mejor y
 * QUE VIO el verificador en ella. Asi se juzga la vara sin gastar un video entero.
 *
 * QUE NO TOCA. El proyecto real: se lee su `project-state.json` y todo lo demas se escribe en una
 * carpeta temporal que se borra al salir. No elige plantillas (eso necesita a Jev por red) ni
 * renderiza: informa de las que eligio la ultima pasada, si las encuentra, para ver cuantas
 * escenas se quedaron con una plantilla SIN hueco de imagen, que es donde ni se busca.
 *
 * DE DONDE SALEN LAS CONSULTAS. De `visualsSelections`, que la pasada anterior ya guardo en el
 * estado. Asi no se vuelve a pagar al director (138 s y una llamada a ChatGPT en el ultimo video)
 * para probar solo la parte de imagenes.
 *
 * `--vara vieja` compara con la vara que haya en el ULTIMO COMMIT, para juzgar las dos con las
 * MISMAS candidatas. Se saca de git y no de una copia en el repo, que se quedaria vieja sola.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');

function argumentos() {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++)
    if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : 'true';
  return o;
}

function cargarEnv() {
  for (const linea of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(linea);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim();
  }
}

/** Los .ts de produccion, empaquetados al vuelo: se prueba el codigo REAL, no una copia a mano. */
function cargarModulos(varaVieja) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-simv-'));
  const esbuild = require(path.join(RAIZ, 'node_modules', 'esbuild'));
  const vara = path.join(RAIZ, 'src/shared/image-verification.ts');
  let guardado = null;
  if (varaVieja) {
    let delCommit;
    try {
      delCommit = execFileSync('git', ['show', 'HEAD:src/shared/image-verification.ts'],
        { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 24 });
    } catch (e) {
      console.error('No pude sacar la vara del ultimo commit: ' + String(e && e.message).slice(0, 120));
      process.exit(2);
    }
    guardado = fs.readFileSync(vara, 'utf8');
    fs.writeFileSync(vara, delCommit);
  }
  try {
    for (const [entrada, salida] of [
      ['src/main/visuals/imagenes-escena.ts', 'imagenes.cjs'],
      ['src/main/visuals/verificador-deepseek.ts', 'vdeepseek.cjs'],
    ]) esbuild.buildSync({
      entryPoints: [path.join(RAIZ, entrada)], bundle: true, platform: 'node',
      format: 'cjs', external: ['electron'], outfile: path.join(dir, salida),
    });
  } finally { if (guardado !== null) fs.writeFileSync(vara, guardado); }
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  return {
    imagenes: require(path.join(dir, 'imagenes.cjs')),
    vdeepseek: require(path.join(dir, 'vdeepseek.cjs')),
  };
}

const t0 = Date.now();
const sello = () => '+' + String(Math.round((Date.now() - t0) / 1000)).padStart(4) + 's';
const di = m => console.log('[' + sello() + '] ' + m);

/** Las plantillas que eligio la ultima pasada, para contar las escenas que se quedaron sin hueco. */
function plantillasDeLaUltimaPasada(estado) {
  try {
    const datos = path.dirname(path.dirname(String(estado.projectPath || '')));
    const raiz = path.join(datos, 'visuals-library', 'test-projects');
    if (!fs.existsSync(raiz)) return null;
    const carpetas = fs.readdirSync(raiz).map(n => path.join(raiz, n))
      .filter(p => fs.existsSync(path.join(p, 'visuals-attempt.json')))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    if (!carpetas.length) return null;
    const r = JSON.parse(fs.readFileSync(path.join(carpetas[0], 'visuals-attempt.json'), 'utf8'));
    const porEscena = new Map();
    for (const s of r.structuredScenes || []) porEscena.set(String(s.id), {
      plantilla: (s.selection && s.selection.candidate && s.selection.candidate.id) || null,
      huecos: (s.decisionesHueco || []).length,
    });
    return { carpeta: carpetas[0], porEscena };
  } catch { return null; }
}

(async () => {
  const o = argumentos();
  cargarEnv();
  const origen = o.proyecto;
  if (!origen || !fs.existsSync(path.join(origen, 'project-state.json'))) {
    console.error('Uso: node scripts/simular-visuales.cjs --proyecto <carpeta con project-state.json>'
      + ' [--escenas N] [--huecos N] [--vara vieja]');
    process.exitCode = 2; return;
  }
  const estado = JSON.parse(fs.readFileSync(path.join(origen, 'project-state.json'), 'utf8'));
  const seleccion = Array.isArray(estado.visualsSelections) ? estado.visualsSelections : [];
  if (!seleccion.length) {
    console.error('Este proyecto no tiene `visualsSelections`: haz primero una pasada de visuales'
      + ' en la app, que es quien llama al director.');
    process.exitCode = 2; return;
  }
  const segmentos = Array.isArray(estado.transcriptSegments) ? estado.transcriptSegments : [];
  const varaVieja = String(o.vara || '') === 'vieja';
  const huecos = Math.max(1, Number(o.huecos) || 1);

  const trabajo = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-simv-proy-'));
  process.on('exit', () => { try { fs.rmSync(trabajo, { recursive: true, force: true }); } catch {} });

  const conConsulta = seleccion.filter(s =>
    ((s.imageSearch && s.imageSearch.queries) || []).length || (s.searchQueries || []).length);
  di('vara de foto: ' + (varaVieja ? 'LA ANTERIOR al 23-10-2026' : 'la de hoy (clase A / clase B)'));
  di('escenas con consultas del director: ' + conConsulta.length + ' de ' + seleccion.length);

  const plantillas = plantillasDeLaUltimaPasada(estado);
  if (plantillas) {
    const sinHueco = [...plantillas.porEscena.values()].filter(p => p.plantilla && !p.huecos).length;
    di('ultima pasada: ' + sinHueco + ' escenas con plantilla SIN hueco de imagen (ahi ni se busca)');
  }

  const { imagenes, vdeepseek } = cargarModulos(varaVieja);
  const base = vdeepseek.crearVerificadorDeepseek({ avisar: m => di('   [deepseek] ' + m) });
  let llamadas = 0;
  const verificar = async entrada => { llamadas++; return base(entrada); };

  const tope = Number(o.escenas) || 0;
  const aProbar = tope > 0 ? conConsulta.slice(0, tope) : conConsulta;
  const yaUsadas = new Set();
  let conImagen = 0;
  const motivos = new Map();

  for (const sel of aProbar) {
    const id = String(sel.sceneId);
    const i = Number(id);
    const escena = {
      id,
      frase: String((segmentos[i] || {}).text || '').trim(),
      contextoAntes: segmentos[i - 1] ? [String(segmentos[i - 1].text || '').trim()] : [],
      contextoDespues: segmentos[i + 1] ? [String(segmentos[i + 1].text || '').trim()] : [],
      intencion: String(sel.visualIntent || ''),
      relacion: sel.relacion === 'metaphorical' ? 'metaphorical' : 'literal',
      elementos: Array.isArray(sel.elementos) ? sel.elementos : [],
      imageSearch: sel.imageSearch,
      searchQueries: sel.searchQueries || [],
    };
    const p = plantillas && plantillas.porEscena.get(id);
    console.log('\n=== ESCENA ' + id
      + (p && p.plantilla ? '   (ultima pasada: ' + p.plantilla + ', ' + p.huecos + ' huecos)' : '') + ' ===');
    console.log('   frase:       "' + escena.frase.slice(0, 90) + '"');
    console.log('   debeMostrar: ' + String((sel.imageSearch && sel.imageSearch.mustShow)
      || escena.elementos[0] || '(nada)').slice(0, 90));
    const desde = Date.now();
    let res;
    try {
      res = await imagenes.resolverImagenesDeEscena({
        escena, cuantas: huecos,
        vertical: String(estado.aspectRatio || '') !== 'horizontal',
        deps: imagenes.dependenciasProduccion({
          carpeta: path.join(trabajo, 'externas'), vertical: true, yaUsadas, verificar,
        }),
      });
    } catch (e) { console.log('   !! fallo: ' + String(e && e.message).slice(0, 140)); continue; }
    for (const r of res) {
      for (const it of r.intentos || []) {
        console.log('   peldano "' + it.consulta + '"  fuentes ' + (it.fuentes || []).join('/')
          + '  candidatas ' + it.candidatas + '  verificadas ' + it.verificadas
          + '  -> ' + it.resultado + (it.mejor ? '   mejor ' + it.mejor.encaja + '/10' : ''));
        if (it.mejor) console.log('      vio: ' + String(it.mejor.ve).slice(0, 100));
      }
      if (r.elegida) {
        conImagen++;
        console.log('   >> ENTRA  ' + r.elegida.encaja + '/10  ' + String(r.elegida.ve).slice(0, 90));
      } else {
        const clave = /no llegó a/.test(String(r.motivo))
          ? 'ninguna llega al umbral' : String(r.motivo || 'sin motivo').slice(0, 60);
        motivos.set(clave, (motivos.get(clave) || 0) + 1);
        console.log('   >> NADA   ' + String(r.motivo).slice(0, 120));
      }
    }
    console.log('   (' + Math.round((Date.now() - desde) / 1000) + ' s)');
  }

  console.log('\n=== RESUMEN ===');
  console.log('   escenas probadas:        ' + aProbar.length + ' de ' + conConsulta.length + ' con consulta');
  console.log('   huecos con imagen:       ' + conImagen);
  console.log('   llamadas al verificador: ' + llamadas);
  for (const [m, n] of [...motivos].sort((a, b) => b[1] - a[1]))
    console.log('   sin imagen por: ' + m + '  x' + n);
})();
