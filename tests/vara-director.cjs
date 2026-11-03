/**
 * LA VARA DE MEDIR LAS ACTAS DEL DIRECTOR.
 *
 *   node tests/vara-director.cjs                     mide las actas guardadas
 *   node tests/vara-director.cjs --actas "<glob>"    mide otras
 *   node tests/vara-director.cjs --detalle           lista las actas peores
 *
 * POR QUE EXISTE. El plan de fases del 02-11-2026 toca lo que el director escribe, y sin un
 * "antes" medido no hay forma de demostrar que el "después" mejoró -- ni de ver si empeoró algo
 * que ya iba bien. En este proyecto ya han mentido dos varas, así que ésta se escribe antes de
 * tocar nada y se comprueba contra lo que hay hoy.
 *
 * NO CUESTA UNA SOLA LLAMADA AL MODELO. Lee las actas que Cipher ya dejó escritas en
 * `visuals-library/test-projects/*​/visuals-attempt.json` -- 87 con decisiones a 02-11-2026 --,
 * así que se puede ejecutar todas las veces que haga falta.
 *
 * LO QUE MIDE, Y A QUE FASE SIRVE:
 *
 *   2a consulta genérica     Fase 1   la red de seguridad del stock
 *   sin imageSearch.queries  Fase 2   Visuales cae en las consultas del stock
 *   rótulos y pie            Fase 4   el pie que se corta, los rótulos que no caben
 *
 * LO QUE NO MIDE: el tiempo. La Fase 3 -- los dos bucles en fila india -- no se ve en el acta,
 * se ve en el reloj y en los sha256 de los clips. Esa vara va con su fase.
 *
 * LA REGLA DE "GENERICA" NO VIVE AQUI: viene de `src/shared/consulta-generica.ts`, que es el
 * mismo fichero que usará el validador. Si estuviera copiada, la medición dejaría de decir nada
 * sobre lo que hace el código en cuanto una de las dos copias cambiara.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ACTAS_POR_DEFECTO = path.join(
  os.homedir(), 'AppData', 'Roaming', 'cipher-studio',
  'visuals-library', 'test-projects');

/** Máximos que declaran las maquetas y que el prompt pide respetar. */
const PIE_MAX = 60;
const ROTULO_MAX = 14;
const ROTULOS_MINIMO = 3;

function argumento(nombre, pordefecto) {
  const i = process.argv.indexOf('--' + nombre);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : pordefecto;
}

/** El predicado, compilado desde el MISMO fuente que usará el validador. */
function cargaRegla() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vara-director-'));
  const salida = path.join(tmp, 'regla.cjs');
  require('esbuild').buildSync({
    entryPoints: [path.join(__dirname, '../src/shared/consulta-generica.ts')],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida,
  });
  const regla = require(salida);
  return { regla, limpia: () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} } };
}

function actas(carpeta) {
  let hijos = [];
  try { hijos = fs.readdirSync(carpeta); } catch (e) { return []; }
  return hijos
    .map(h => path.join(carpeta, h, 'visuals-attempt.json'))
    .filter(f => fs.existsSync(f));
}

function porcentaje(parte, total) {
  return total ? Math.round((100 * parte) / total) : 0;
}

function main() {
  const { regla, limpia } = cargaRegla();
  const carpeta = argumento('actas', ACTAS_POR_DEFECTO);
  const ficheros = actas(carpeta);
  if (!ficheros.length) {
    console.error('no hay actas en ' + carpeta);
    process.exit(1);
  }

  const total = {
    actas: 0, escenas: 0, conConsultas: 0, conSegunda: 0, genericas: 0,
    sinImageSearch: 0, conImageSearch: 0,
    pies: 0, piesLargos: 0, rotulos: 0, rotulosLargos: 0, pocosRotulos: 0,
  };
  const motivos = new Map();
  const porActa = [];

  for (const f of ficheros) {
    let acta;
    try { acta = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { continue; }
    const decisiones = Array.isArray(acta.decisions) ? acta.decisions : [];
    if (!decisiones.length) continue;
    total.actas++;
    let nSegunda = 0, nGenericas = 0;

    for (const d of decisiones) {
      total.escenas++;
      const consultas = (Array.isArray(d.searchQueries) ? d.searchQueries : [])
        .map(x => String(x || '').trim()).filter(Boolean);
      if (consultas.length) total.conConsultas++;
      if (consultas.length >= 2) {
        total.conSegunda++; nSegunda++;
        const motivo = regla.motivoNoGenerica(consultas[1]);
        if (motivo === null) { total.genericas++; nGenericas++; }
        else motivos.set(motivo, (motivos.get(motivo) || 0) + 1);
      }
      // Fase 2: Visuales usa `imageSearch.queries`, y si no están cae en las del stock.
      const img = d.imageSearch && Array.isArray(d.imageSearch.queries) ? d.imageSearch.queries : [];
      if (img.length) total.conImageSearch++;
      else if (consultas.length) total.sinImageSearch++;
      // Fase 4: lo que se dibuja en pantalla.
      const pie = String(d.onScreenCaption || '').trim();
      if (pie) { total.pies++; if (pie.length > PIE_MAX) total.piesLargos++; }
      const rotulos = (Array.isArray(d.onScreenLabels) ? d.onScreenLabels : [])
        .map(x => String(x || '').trim()).filter(Boolean);
      total.rotulos += rotulos.length;
      total.rotulosLargos += rotulos.filter(r => r.length > ROTULO_MAX).length;
      if (rotulos.length < ROTULOS_MINIMO) total.pocosRotulos++;
    }
    if (nSegunda >= 8) porActa.push({ pct: porcentaje(nGenericas, nSegunda), n: nSegunda, id: path.basename(path.dirname(f)) });
  }
  limpia();

  const L = (etiqueta, parte, de) =>
    console.log('   %s %s  (%s %%)', etiqueta.padEnd(34), String(parte).padStart(5), String(porcentaje(parte, de)).padStart(3));

  console.log('VARA DEL DIRECTOR · %d actas con decisiones, %d escenas', total.actas, total.escenas);
  console.log('   %s', carpeta);
  console.log('');
  console.log('FASE 1 · la red de seguridad del stock');
  console.log('   escenas con dos consultas          %s', String(total.conSegunda).padStart(5));
  L('2a GENERICA de verdad', total.genericas, total.conSegunda);
  for (const [motivo, n] of [...motivos.entries()].sort((a, b) => b[1] - a[1]))
    L('   no, por ' + motivo, n, total.conSegunda);
  console.log('');
  console.log('FASE 2 · de donde saca Visuales sus consultas');
  L('con imageSearch.queries propias', total.conImageSearch, total.conConsultas);
  L('SIN ellas -> cae en las del stock', total.sinImageSearch, total.conConsultas);
  console.log('');
  console.log('FASE 4 · lo que se dibuja en pantalla');
  L('pies de mas de ' + PIE_MAX + ' caracteres', total.piesLargos, total.pies);
  L('rotulos de mas de ' + ROTULO_MAX, total.rotulosLargos, total.rotulos);
  L('escenas con menos de ' + ROTULOS_MINIMO + ' rotulos', total.pocosRotulos, total.escenas);

  if (porActa.length) {
    porActa.sort((a, b) => a.pct - b.pct);
    const bajo = cuantas => porActa.filter(x => x.pct <= cuantas).length;
    console.log('');
    console.log('REPARTO por acta (%d actas con 8+ escenas de dos consultas)', porActa.length);
    for (const corte of [0, 25, 50, 75, 100])
      console.log('   hasta ' + String(corte).padStart(3) + ' % genericas : '
        + String(bajo(corte)).padStart(3) + ' actas');
    if (process.argv.includes('--detalle')) {
      console.log('   --- las 8 peores ---');
      for (const a of porActa.slice(0, 8))
        console.log('   ' + String(a.pct).padStart(3) + ' %  ' + String(a.n).padStart(3)
          + ' escenas  ' + a.id);
    }
  }
}

main();
