'use strict';
// LA VARA DE LOS VERIFICADORES · ¿que umbral le corresponde a Jev, y que cuesta cada uno?
//
//   node tests/vara-verificadores.cjs <carpeta-del-proyecto>
//
// Lee el `medicion-verificadores.jsonl` que deja la posicion "los dos" del interruptor y contesta
// las tres preguntas que no se pueden contestar de otra forma:
//
//   1 · ¿en cuantas escenas eligen la misma foto?
//   2 · ¿que umbral de Jev reproduce mejor las decisiones de DeepSeek?
//   3 · ¿cuanto tarda y cuanto gasta cada uno, con material de verdad?
//
// ── LO QUE ESTA VARA NO PUEDE DECIR, Y HAY QUE TENERLO DELANTE ──────────────────────────────
//
// Calibrar a Jev contra DeepSeek da por supuesto que DeepSeek acierta. Eso vale si lo que se
// quiere es CAMBIAR SIN QUE SE NOTE -- que es una meta legitima y es la de la Fase 5 --, pero NO
// dice cual de los dos tiene razon. Para eso solo sirve mirar las fotos, y eso lo hace John.
//
// Por eso lo ultimo que imprime son las escenas donde discrepan, con la consulta delante: esa es
// la lista para mirar, no un numero.

const fs = require('node:fs');
const path = require('node:path');

const FICHERO = 'medicion-verificadores.jsonl';
const UMBRAL_DEEPSEEK = 8;                 // el de produccion, `UMBRAL_ENCAJE`
// Tarifas: Jev publica 0,042 USD por millon de tokens de entrada y no cobra la salida. La de
// DeepSeek es la de hora punta del config; MEDIDO contra el saldo sale bastante mas barata, asi
// que lo suyo es un techo y no un dato. Los tokens de abajo si son exactos.
const USD_MTOK = { jev: { entrada: 0.042, salida: 0 }, deepseek: { entrada: 1.32, salida: 3.96 } };

const carpeta = process.argv[2] || '.';
const ruta = fs.existsSync(carpeta) && fs.statSync(carpeta).isDirectory() ? path.join(carpeta, FICHERO) : carpeta;
if (!fs.existsSync(ruta)) {
  console.error('No encuentro ' + ruta + '.\nPon el interruptor en «Los dos, para medir» y monta un vídeo; el fichero se escribe solo.');
  process.exit(1);
}

const lineas = fs.readFileSync(ruta, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
const nombres = [...new Set(lineas.flatMap(l => Object.keys(l).filter(k => l[k] && typeof l[k] === 'object' && 'ok' in l[k])))];
if (nombres.length < 2) {
  console.error('Sólo hay un verificador en ' + ruta + ': no hay nada que comparar.');
  process.exit(1);
}
const [A, B] = [lineas[0].decide, nombres.find(n => n !== lineas[0].decide)];
const utiles = lineas.filter(l => l[A]?.ok && l[B]?.ok && l[A].notas && l[B].notas);

console.log(`${lineas.length} lotes medidos · ${utiles.length} con los dos veredictos · decide ${A}\n`);

// ── 1 · ¿eligen lo mismo? ─────────────────────────────────────────────────────────────────────
const mismos = utiles.filter(l => l[A].elegida === l[B].elegida).length;
const ningunaA = utiles.filter(l => !l[A].elegida).length;
const ningunaB = utiles.filter(l => !l[B].elegida).length;
console.log('ELIGEN LA MISMA FOTO');
console.log(`   ${mismos} de ${utiles.length}  (${(100 * mismos / utiles.length).toFixed(0)} %)`);
console.log(`   "ninguna sirve": ${A} ${ningunaA} veces · ${B} ${ningunaB} veces\n`);

// ── 2 · el umbral ─────────────────────────────────────────────────────────────────────────────
//
// Se mira foto a foto, no lote a lote: para cada una, ¿coincide el SI/NO de los dos? El umbral de
// A esta fijo en el de produccion; el de B se recorre entero.
const fotos = [];
for (const l of utiles) for (const id of Object.keys(l[A].notas)) {
  if (l[B].notas[id] == null) continue;
  fotos.push({ escena: l.escenaId, id, a: l[A].notas[id], b: l[B].notas[id] });
}
const aceptadasA = fotos.filter(f => f.a >= UMBRAL_DEEPSEEK);
const med = xs => (xs.length ? xs.reduce((n, x) => n + x, 0) / xs.length : NaN);

console.log(`EL UMBRAL DE ${B.toUpperCase()}, contra las decisiones de ${A} (umbral ${UMBRAL_DEEPSEEK})`);
console.log(`   ${fotos.length} fotos · ${A} aprobó ${aceptadasA.length}\n`);
console.log('   umbral   coincide   deja pasar lo que ' + A + ' rechazó   tira lo que aprobó');
let mejor = null;
for (let u = 1; u <= 10; u++) {
  const iguales = fotos.filter(f => (f.a >= UMBRAL_DEEPSEEK) === (f.b >= u)).length;
  const falsosSi = fotos.filter(f => f.a < UMBRAL_DEEPSEEK && f.b >= u).length;
  const falsosNo = fotos.filter(f => f.a >= UMBRAL_DEEPSEEK && f.b < u).length;
  const pct = 100 * iguales / fotos.length;
  if (!mejor || iguales > mejor.iguales) mejor = { u, iguales, falsosSi, falsosNo };
  console.log(`   ${String(u).padStart(5)}   ${String(iguales).padStart(3)}/${fotos.length} ${pct.toFixed(0).padStart(4)} %` +
    `   ${String(falsosSi).padStart(21)}   ${String(falsosNo).padStart(17)}`);
}
console.log(`\n   → el que más coincide es ${mejor.u} (${(100 * mejor.iguales / fotos.length).toFixed(0)} %)` +
  `, dejando pasar ${mejor.falsosSi} y tirando ${mejor.falsosNo}`);

// ¿Separa? Es lo que de verdad decide si un umbral sirve: sobre una escala comprimida, cualquier
// corte recorta al azar por bien que coincida de media.
const sepA = med(aceptadasA.map(f => f.a)) - med(fotos.filter(f => f.a < UMBRAL_DEEPSEEK).map(f => f.a));
const sepB = med(aceptadasA.map(f => f.b)) - med(fotos.filter(f => f.a < UMBRAL_DEEPSEEK).map(f => f.b));
console.log(`\n   SEPARACIÓN entre lo que ${A} aprobó y lo que rechazó:`);
console.log(`      en la escala de ${A}: ${sepA.toFixed(1)} puntos`);
console.log(`      en la escala de ${B}: ${sepB.toFixed(1)} puntos   ← si esto es pequeño, no hay umbral que valga`);
for (const n of [A, B]) {
  const notas = fotos.map(f => (n === A ? f.a : f.b));
  console.log(`      recorrido de ${n}: de ${Math.min(...notas)} a ${Math.max(...notas)}`);
}

// ── 3 · tiempo y dinero ───────────────────────────────────────────────────────────────────────
console.log('\nTIEMPO Y DINERO, con este material');
console.log('                 por lote        total        tokens entrada/salida      USD');
for (const n of [A, B]) {
  const ok = lineas.filter(l => l[n]?.ok);
  const ms = ok.map(l => l[n].ms);
  const tin = ok.reduce((s, l) => s + (l[n].tokensEntrada || 0), 0);
  const tout = ok.reduce((s, l) => s + (l[n].tokensSalida || 0), 0);
  const usd = tin * USD_MTOK[n].entrada / 1e6 + tout * USD_MTOK[n].salida / 1e6;
  console.log(`   ${n.padEnd(12)} ${(med(ms) / 1000).toFixed(2).padStart(7)} s ${(ms.reduce((a, b) => a + b, 0) / 1000).toFixed(1).padStart(9)} s` +
    `   ${String(tin).padStart(9)} / ${String(tout).padStart(6)}   ${usd.toFixed(5).padStart(9)}`);
}
console.log(`   (el USD de ${A} es el de hora punta del config, que es un techo: medido contra el saldo sale menos)`);

// ── 4 · dónde discrepan: la lista para mirar ──────────────────────────────────────────────────
const dif = utiles.filter(l => l[A].elegida !== l[B].elegida);
console.log(`\nDONDE DISCREPAN (${dif.length} de ${utiles.length}) — esto se mira, no se promedia`);
for (const l of dif) {
  const dA = l[A].elegida, dB = l[B].elegida;
  console.log(`   escena ${String(l.escenaId).padEnd(4)}  ${A} → ${dA ?? 'ninguna'}${dA ? ' (' + l[A].notas[dA] + '/10)' : ''}` +
    `   ·   ${B} → ${dB ?? 'ninguna'}${dB ? ' (' + l[B].notas[dB] + '/10)' : ''}` +
    (dB && l[A].notas[dB] != null ? `   ·   ${A} le puso ${l[A].notas[dB]}/10 a esa` : ''));
}
console.log('\nEsto dice qué umbral IMITA mejor a ' + A + '. No dice cuál de los dos acierta: eso se ve mirando las fotos.');
