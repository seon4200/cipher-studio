/**
 * EL REPARTO DE HORAS · que una tanda no se publique de madrugada.
 * Se ejecuta con:   node --test tests/reparto-horas.cjs
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reparto-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} });
const fuente = fs.readFileSync(path.join(__dirname, '..', 'src/shared/reparto-horas.ts'), 'utf8');
const js = ts.transpileModule(fuente, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const destino = path.join(dir, 'reparto.cjs');
fs.writeFileSync(destino, js);
const R = require(destino);

// 8 de noviembre de 2026, 19:00 en hora local: el caso real de John.
const alas = (dia, hora, min = 0) => new Date(2026, 10, dia, hora, min, 0, 0).getTime();
const hhmm = (ms) => { const d = new Date(ms); return (d.getDate() + '/' + (d.getHours() + '').padStart(2, '0') + ':' + (d.getMinutes() + '').padStart(2, '0')); };

test('el caso de John: 15 cada hora desde las 19:00 ya no cae de madrugada', () => {
  const horas = R.repartirHoras(alas(9, 19), 15, 60);
  const muertas = horas.filter(ms => { const h = new Date(ms).getHours(); return h < 7 || h >= 23; });
  assert.equal(muertas.length, 0, 'no puede quedar ninguna entre las 23 y las 7: ' + muertas.map(hhmm).join(' '));
  assert.equal(horas.length, 15);
  // Las cuatro primeras salen esa misma tarde, tal como pidió.
  assert.equal(hhmm(horas[0]), '9/19:00');
  assert.equal(hhmm(horas[3]), '9/22:00');
  // La siguiente ya no es medianoche: salta a la mañana siguiente.
  assert.equal(hhmm(horas[4]), '10/07:00');
  assert.equal(hhmm(horas[5]), '10/08:00');
});

test('sin ventana se reparte a secas, como siempre', () => {
  const horas = R.repartirHoras(alas(9, 19), 6, 60, null);
  assert.deepEqual(horas.map(hhmm), ['9/19:00', '9/20:00', '9/21:00', '9/22:00', '9/23:00', '10/00:00']);
});

test('la PRIMERA se respeta aunque caiga en hora muerta: es lo que se pidió', () => {
  const horas = R.repartirHoras(alas(9, 3), 3, 60);
  assert.equal(hhmm(horas[0]), '9/03:00', 'la primera es la que eligió el usuario');
  assert.equal(hhmm(horas[1]), '9/07:00', 'las siguientes ya respetan la ventana');
  assert.equal(hhmm(horas[2]), '9/08:00');
});

test('cuántas se perderían sin ventana, para poder avisar antes', () => {
  assert.equal(R.cuantasEnHoraMuerta(alas(9, 19), 15, 60), 8, 'de 00:00 a 06:00 más las 23:00');
  assert.equal(R.cuantasEnHoraMuerta(alas(9, 9), 5, 60), 0, 'de 9 a 13 no se pierde ninguna');
});

test('una tanda larga encadena varios días sin colarse de noche', () => {
  const horas = R.repartirHoras(alas(9, 19), 40, 60);
  for (const ms of horas.slice(1)) {
    const h = new Date(ms).getHours();
    assert.ok(h >= 7 && h < 23, 'se coló una a las ' + h + ':00');
  }
  assert.equal(horas.length, 40);
  // No se amontonan: cada una después de la anterior.
  for (let i = 1; i < horas.length; i++) assert.ok(horas[i] > horas[i - 1], 'las horas tienen que ir hacia delante');
});

test('la ventana se puede cambiar, y una mal puesta se ignora en vez de romper', () => {
  const soloTardes = { desde: 15, hasta: 21 };
  const horas = R.repartirHoras(alas(9, 19), 4, 60, soloTardes);
  assert.deepEqual(horas.map(hhmm), ['9/19:00', '9/20:00', '10/15:00', '10/16:00']);
  // Ventanas imposibles: no se usa ninguna, y reparte a secas en vez de fallar.
  for (const mala of [{ desde: 20, hasta: 8 }, { desde: -1, hasta: 10 }, { desde: 5, hasta: 5 }, null]) {
    assert.equal(R.ventanaValida(mala), false);
    assert.equal(R.repartirHoras(alas(9, 19), 2, 60, mala).length, 2);
  }
});

test('casos de borde que no pueden reventar', () => {
  assert.deepEqual(R.repartirHoras(alas(9, 19), 0, 60), []);
  assert.deepEqual(R.repartirHoras(NaN, 3, 60), []);
  assert.equal(R.repartirHoras(alas(9, 19), 3, 0).length, 3, 'un intervalo de 0 no puede colgar');
});
