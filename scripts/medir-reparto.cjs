'use strict';
/**
 * MIDE EL REPARTO DEL MONTAJE SOBRE UN PROYECTO YA PLANIFICADO.
 *
 *     node scripts/medir-reparto.cjs <carpeta del proyecto>
 *
 * POR QUE EXISTE. Las dos quejas de John sobre el montaje -- "un plano corre 6-8 s seguidos" y
 * "los clips de cada categoria salen pegados" -- solo se pueden juzgar con numeros: cuantos
 * trozos pasan del techo, cual es la racha mas larga de la misma fuente, y si el reparto final
 * sigue cuadrando con los porcentajes pedidos.
 *
 * Replanifica con el planificador ACTUAL usando las escenas y el material que vio el plan
 * guardado, asi que compara manzanas con manzanas: mismo proyecto, misma disponibilidad, y la
 * unica diferencia es el codigo. No toca nada en disco.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const proyecto = process.argv[2];
if (!proyecto) { console.error('Uso: node scripts/medir-reparto.cjs <carpeta del proyecto>'); process.exit(2); }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-reparto-'));
require(path.join(RAIZ, 'node_modules', 'esbuild')).buildSync({
  entryPoints: [path.join(RAIZ, 'src/shared/local-mix.ts')], bundle: true, platform: 'node',
  format: 'cjs', outfile: path.join(dir, 'lm.cjs') });
const { planLocalMix } = require(path.join(dir, 'lm.cjs'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });

const buscarPlan = raiz => {
  const salida = [];
  const mirar = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) mirar(f); else if (e.name === 'plan.json') salida.push(f);
    }
  };
  mirar(raiz);
  return salida.sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs).pop();
};

(async () => {
  const fichero = buscarPlan(proyecto);
  if (!fichero) { console.error('ese proyecto no tiene ningún plan de montaje'); process.exit(2); }
  const plan = JSON.parse(fs.readFileSync(fichero, 'utf8'));
  const scenes = plan.scenes.map(s => ({ id: s.id, startFrame: s.startFrame, frames: s.frames }));
  // El material que vio el plan guardado, por escena y fuente.
  const material = Object.fromEntries(plan.scenes.map(s => [s.id, Object.fromEntries(
    ['original', 'stock', 'visuals'].map(f => [f, (s.trace[f] || {}).availableFrames || 0]))]));
  // ── LOS CLIPS DE STOCK, UNO POR FICHERO ────────────────────────────────────────────────
  //
  // El plan guardado solo anota la capacidad AGREGADA de cada fuente y los ids de lo que llegó a
  // usarse, así que un resolvedor que devuelva un único recurso por escena no puede reproducir la
  // decisión de partir una escena en dos planos: siempre vería un solo clip. Los ficheros que el
  // pase dejó en `materiales/stock` sí están, uno por plano, con la escena en el nombre
  // (`8-fdb3e0b7.mp4`), y son el material que el mezclador tuvo delante de verdad.
  const stockPorEscena = new Map();
  try {
    for (const f of fs.readdirSync(path.join(proyecto, 'materiales', 'stock'))) {
      if (!f.endsWith('.mp4')) continue;
      const esc = f.slice(0, f.indexOf('-'));
      if (!stockPorEscena.has(esc)) stockPorEscena.set(esc, []);
      stockPorEscena.get(esc).push(f.slice(0, -4));
    }
  } catch { /* un proyecto sin carpeta de stock se mide igual, con lo agregado */ }

  const resolve = async (scene, source) => {
    const cap = material[scene.id][source];
    if (cap <= 0) return [];
    // Cada fichero de stock es un recurso propio: el pase recorta cada uno a la duración de su
    // escena, así que todos cubren la escena entera.
    const ficheros = source === 'stock' ? (stockPorEscena.get(String(scene.id)) || []) : [];
    if (ficheros.length > 1)
      return ficheros.map(id => ({ id: 'stock-' + id, validated: true, compatible: true,
        capacityFrames: Math.min(cap, scene.frames), reusable: false }));
    // `reusable` para el original: es un vídeo largo del que se puede tomar más de un tramo.
    return [{ id: source + ':' + scene.id, validated: true, compatible: true,
      capacityFrames: cap, reusable: source === 'original' }];
  };

  const p = await planLocalMix(scenes, plan.mix, resolve);
  const trozos = [];
  const recursos = [];
  for (const sc of p.scenes) for (const x of sc.placements) {
    trozos.push([x.source, x.frames / 30]);
    recursos.push(x.resourceId);
  }
  // ── LO QUE DE VERDAD SE VE REPETIDO: EL MISMO RECURSO DOS VECES SEGUIDAS ────────────────
  //
  // La racha de FUENTES sube cuando una escena larga se parte en dos planos de stock, y eso NO es
  // repetición: son dos clips distintos, que es justo lo que se quería. Lo que el espectador ve
  // como un plano largo es el mismo RECURSO corriendo, y eso es lo que mide esto.
  let mismoSeguido = 0, segundosDelMismo = 0;
  for (let i = 1; i < recursos.length; i++)
    if (recursos[i] === recursos[i - 1]) { mismoSeguido++; segundosDelMismo += trozos[i][1]; }
  const dur = trozos.map(x => x[1]);
  const fuentes = trozos.map(x => x[0]);
  const rachas = [];
  for (let i = 0; i < fuentes.length;) {
    let j = i;
    while (j + 1 < fuentes.length && fuentes[j + 1] === fuentes[i]) j++;
    rachas.push([fuentes[i], j - i + 1]); i = j + 1;
  }
  const total = {};
  for (const [s, d] of trozos) total[s] = (total[s] || 0) + d;
  const suma = Object.values(total).reduce((a, b) => a + b, 0) || 1;
  const letra = s => s === 'original' ? 'O' : s === 'stock' ? 'S' : 'V';

  console.log('PROYECTO: ' + path.basename(proyecto) + '  (' + scenes.length + ' escenas)');
  console.log('  trozos: ' + trozos.length +
    ' | de MÁS de 3,5 s: ' + dur.filter(d => d > 3.52).length +
    ' | de MENOS de 2 s: ' + dur.filter(d => d < 1.98).length +
    ' | el más largo: ' + Math.max(...dur).toFixed(1) + ' s');
  console.log('  racha más larga: ' + Math.max(...rachas.map(x => x[1])) +
    ' | cambios de fuente: ' + (rachas.length - 1) + ' de ' + (trozos.length - 1));
  console.log('  EL MISMO CLIP dos veces seguidas: ' + mismoSeguido +
    (mismoSeguido ? ' (' + segundosDelMismo.toFixed(1) + ' s que se ven como un plano largo)' : ''));
  console.log('  secuencia: ' + rachas.map(x => letra(x[0]) + x[1]).join(' '));
  console.log('  reparto: ' + Object.entries(total).map(([k, v]) => k + ' ' + Math.round(v * 100 / suma) + '%').join(' | '));
  console.log('  pedido : ' + Object.entries(plan.mix).map(([k, v]) => k + ' ' + v + '%').join(' | '));
  console.log('  pendiente: ' + p.pendingFrames + ' cuadros');
})();
