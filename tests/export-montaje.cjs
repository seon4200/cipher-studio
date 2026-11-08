'use strict';
// LO QUE SE COMPRUEBA ANTES DE EXPORTAR UN MONTAJE (`validateLocalMixExport`).
//
// Se fija (08-11-2026, el vídeo de Noah no exportaba por un clip movido sin querer):
//   · mover, añadir de la biblioteca, quitar y cortar con Ctrl+B se permite;
//   · un hueco, un solape, un archivo cambiado o que falta, un clip repetido, uno que dice ser del
//     montaje y no lo es, uno más largo que su archivo, o una imagen que acaba antes que la voz,
//     paran el export y dicen qué clip y por qué.
//
//   node --test tests/export-montaje.cjs

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

let temp, M, proyecto, carpeta;
const ID = '11111111-2222-3333-4444-555555555555';
const plan = [];   // los clips del montaje: { id, path, category, startSeconds, durationSeconds, sha256 }
let biblioteca, corto;

function fabricar(nombre, frames, color) {
  const salida = path.join(carpeta, nombre);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${color}:s=64x112:r=30`, '-frames:v', String(frames),
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', salida]);
  if (r.status !== 0) throw new Error(r.stderr.toString());
  return salida;
}
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-export-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/mix-project.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'mix.cjs') });
  M = require(path.join(temp, 'mix.cjs'));
  proyecto = path.join(temp, 'proyecto');
  carpeta = path.join(proyecto, 'build', 'local-mix', ID);
  fs.mkdirSync(carpeta, { recursive: true });
  let t = 0;
  [[60, 'original', 'red'], [45, 'stock', 'green'], [75, 'stock', 'blue'], [30, 'original', 'yellow']].forEach(([f, category, color], i) => {
    const p = fabricar(`${ID}-${i}.mp4`, f, color);
    plan.push({ id: `${ID}-${i}`, path: p, category, startSeconds: t / 30, durationSeconds: f / 30, sha256: sha(p) });
    t += f;
  });
  fs.writeFileSync(path.join(carpeta, 'plan.json'), JSON.stringify({ id: ID, status: 'complete', pendingFrames: 0,
    mix: { original: 50, stock: 50, visuals: 0, motion: 0 }, clips: plan }));
  biblioteca = fabricar('banco-3s.mp4', 90, 'white');
  corto = fabricar('banco-1s.mp4', 30, 'gray');
});
after(() => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch (e) {} });

/** Un timeline: los clips en ese orden, uno detrás de otro desde 0, más la voz. */
const delPlan = i => ({ ...plan[i], type: 'video', name: 'clip ' + i, localMixPlanId: ID, url: 'file://x' });
const voz = { id: 'voz', type: 'audio', path: 'voz.mp3', startSeconds: 0, durationSeconds: 7 };
function seguidos(lista) {
  let t = 0;
  return [...lista.map(c => { const r = { ...c, startSeconds: t }; t += c.durationSeconds; return r; }), voz];
}
const pasa = clips => M.validateLocalMixExport(proyecto, clips);
const falla = (clips, re) => assert.rejects(M.validateLocalMixExport(proyecto, clips), e => re.test(e.message), String(re));

test('el montaje tal cual sale del plan: pasa', async () => {
  await pasa(seguidos([0, 1, 2, 3].map(delPlan)));
});

test('un clip MOVIDO (el caso de Noah: el 2 pasa delante del 0): pasa', async () => {
  await pasa(seguidos([delPlan(2), delPlan(0), delPlan(1), delPlan(3)]));
  // El orden del array no importa: se ordena por tiempo, como hace el export.
  await pasa(seguidos([delPlan(2), delPlan(0), delPlan(1), delPlan(3)]).reverse());
});

test('un clip AÑADIDO de la biblioteca en medio: pasa (y el vídeo dura más que la voz, que vale)', async () => {
  const banco = { id: 'banco-1', type: 'video', name: 'del banco', path: biblioteca, category: 'original', durationSeconds: 3 };
  await pasa(seguidos([delPlan(0), banco, delPlan(1), delPlan(2), delPlan(3)]));
});

test('QUITAR un clip: pasa si otro cubre su tiempo; si la imagen acaba antes que la voz, no', async () => {
  const banco = { id: 'banco-2', type: 'video', name: 'relleno', path: biblioteca, category: 'stock', durationSeconds: 2.5 };
  await pasa(seguidos([delPlan(0), delPlan(2), banco, delPlan(3)]));      // sin el 1, con 2,5 s del banco
  await falla(seguidos([delPlan(0), delPlan(2), delPlan(3)]), /la imagen acaba en el segundo 5,5 y la voz sigue hasta el 7,0/);
});

test('cortar con Ctrl+B: la primera mitad se queda con su id y la segunda no lleva plan: pasa', async () => {
  const a = { ...delPlan(2), durationSeconds: 1 };
  const b = { id: 'timeline-0.5', type: 'video', name: 'clip 2 (Part 2)', path: plan[2].path, category: 'stock', durationSeconds: 1.5,
    segmentStartOffset: 1 };
  await pasa(seguidos([delPlan(0), delPlan(1), a, b, delPlan(3)]));
  // Desde el segundo 1,5 de un archivo de 2,5 solo quedan 1,0 s: 1,5 s de hueco no caben.
  await falla(seguidos([delPlan(0), delPlan(1), a, { ...b, segmentStartOffset: 1.5 }, delPlan(3)]), /ocupa 1,50 s y su archivo solo da para 1,00 s/);
});

test('los gráficos y la voz no cuentan como clips del vídeo', async () => {
  const grafico = { id: 'g1', type: 'graphic', path: 'no-existe.png', startSeconds: 0.3, durationSeconds: 2 };
  await pasa([...seguidos([0, 1, 2, 3].map(delPlan)), grafico]);
});

test('un HUECO o un SOLAPE paran el export y dicen dónde', async () => {
  const conHueco = seguidos([0, 1, 2, 3].map(delPlan));
  conHueco[2] = { ...conHueco[2], startSeconds: conHueco[2].startSeconds + 0.5 };
  conHueco[3] = { ...conHueco[3], startSeconds: conHueco[3].startSeconds + 0.5 };
  await falla(conHueco, /hay un hueco de 0,50 s entre el clip 2 y el clip 3/);
  const encima = seguidos([0, 1, 2, 3].map(delPlan));
  encima[1] = { ...encima[1], startSeconds: encima[1].startSeconds - 0.4 };
  await falla(encima, /el clip 2 \(«clip 1»\) se monta 0,40 s encima del anterior/);
  const tarde = seguidos([0, 1, 2, 3].map(delPlan)).map(c => c.type === 'audio' ? c : { ...c, startSeconds: c.startSeconds + 1 });
  await falla(tarde, /hay un hueco de 1,00 s antes de el clip 1/);
});

test('un archivo del montaje CAMBIADO, o uno añadido que no existe, paran el export', async () => {
  const copia = path.join(temp, 'guardado.mp4');
  fs.copyFileSync(plan[1].path, copia);
  try {
    fs.appendFileSync(plan[1].path, Buffer.from('basura'));
    await falla(seguidos([0, 1, 2, 3].map(delPlan)), /el archivo de el clip 2 .* cambió desde el montaje/);
  } finally { fs.copyFileSync(copia, plan[1].path); }
  const fantasma = { id: 'b-x', type: 'video', name: 'perdido', path: path.join(temp, 'no-esta.mp4'), category: 'stock', durationSeconds: 1 };
  await falla(seguidos([delPlan(0), fantasma, delPlan(1), delPlan(2), delPlan(3)]), /el archivo de el clip 2 \(«perdido»\) no existe/);
});

test('un clip del montaje dos veces, o uno que el montaje no conoce, paran el export', async () => {
  await falla(seguidos([delPlan(0), delPlan(1), delPlan(1), delPlan(2), delPlan(3)]), /está dos veces/);
  await falla(seguidos([delPlan(0), { ...delPlan(1), id: ID + '-99' }, delPlan(2), delPlan(3)]), /el montaje no lo tiene/);
  await falla(seguidos([delPlan(0), { ...delPlan(1), path: biblioteca }, delPlan(2), delPlan(3)]), /ya no es el que construyó el montaje/);
  const otro = { ...delPlan(1), localMixPlanId: '99999999-2222-3333-4444-555555555555' };
  await falla(seguidos([delPlan(0), otro, delPlan(2), delPlan(3)]), /dos montajes distintos/);
});

test('un clip más largo que su archivo para el export (congelaría la imagen)', async () => {
  const largo = { id: 'b-l', type: 'video', name: 'estirado', path: corto, category: 'stock', durationSeconds: 2 };
  await falla(seguidos([delPlan(0), largo, delPlan(2), delPlan(3)]), /ocupa 2,00 s y su archivo solo da para 1,00 s/);
});

test('sin clips del montaje no se comprueba nada (proyecto sin mezcla local)', async () => {
  await pasa([{ id: 'x', type: 'video', path: 'lo-que-sea.mp4', startSeconds: 0, durationSeconds: 3 }]);
});
