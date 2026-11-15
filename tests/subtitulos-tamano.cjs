// EL TAMAÑO DE LOS SUBTÍTULOS, A MANO (13-11-2026).
//
// John: «las letras están muy grandes». Vio tres tamaños, eligió el pequeño con el rojo y el blanco
// como estaban («a veces palabras grandes y luego pequeñas»), y pidió poder agrandarla y achicarla él.
// Lo que se fija: el tamaño es un porcentaje del cuerpo de la ficha, con tope por los dos lados; un
// proyecto viejo (sin el campo) se queda al 100 %, como se veía; los vídeos nuevos nacen en pequeño;
// y el estilo «Rojo» se sigue encendiendo solo cuando hay muchas cifras, igual que antes.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let temp, estilo, auto;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-subs-'));
  const b = (ts, js) => { require('esbuild').buildSync({ entryPoints: [path.join(__dirname, ts)], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(temp, js) }); return require(path.join(temp, js)); };
  estilo = b('../src/shared/subtitulos-estilo.ts', 'e.cjs'); auto = b('../src/shared/subtitulos-auto.ts', 'a.cjs');
});
after(() => { fs.rmSync(temp, { recursive: true, force: true }); });

test('el tamaño es un porcentaje del cuerpo de la ficha', () => {
  const cuerpo = t => estilo.estiloEfectivo({ ...estilo.CONFIG_SUBTITULOS_POR_DEFECTO, tamano: t }).cuerpo;
  assert.equal(cuerpo(100), 84);
  assert.equal(cuerpo(80), 67);
  assert.equal(cuerpo(66), 55);
  assert.equal(cuerpo(120), 101);
});

test('tiene tope por los dos lados: ni desaparece ni se sale del cuadro', () => {
  assert.equal(estilo.tamanoDeSubtitulos({ tamano: 5 }), estilo.TAMANO_MINIMO);
  assert.equal(estilo.tamanoDeSubtitulos({ tamano: 900 }), estilo.TAMANO_MAXIMO);
  assert.equal(estilo.tamanoDeSubtitulos({ tamano: 71.6 }), 72);
});

test('un proyecto guardado sin el campo se queda al 100 %; uno nuevo nace en pequeño', () => {
  const viejo = { activo: true, estiloId: 'limpio', colorPersonalizado: null, acentoPersonalizado: null, x: 50, y: 78, auto: true };
  assert.equal(estilo.tamanoDeSubtitulos(viejo), 100);
  assert.equal(estilo.estiloEfectivo(viejo).cuerpo, 84);
  // Lo que no es un número (incluido el 'pequeno' de la primera versión, que duró unas horas) cuenta como 100.
  assert.equal(estilo.tamanoDeSubtitulos({ tamano: 'pequeno' }), 100);
  assert.equal(estilo.tamanoDeSubtitulos(null), 100);
  assert.equal(estilo.CONFIG_SUBTITULOS_POR_DEFECTO.tamano, 66);
});

test('el tamaño no toca el color ni el estilo elegidos a mano', () => {
  const e = estilo.estiloEfectivo({ ...estilo.CONFIG_SUBTITULOS_POR_DEFECTO, estiloId: 'acento', colorPersonalizado: '#FFEE00', tamano: 66 });
  assert.equal(e.color, '#FFEE00'); assert.equal(e.acento, '#EA0001'); assert.equal(e.cuerpo, 55);
});

test('con muchas cifras lo automático marca la palabra en rojo; sin cifras, blanco', () => {
  const p = (texto, fuerte) => ({ texto, ini: 0, fin: 1, fuerte });
  const bloques = [0, 1, 2, 3].map(i => ({ ini: i, fin: i + 1, lineas: [[p('son', false), p('23', true), p('millones', false)]] }));
  const d = auto.decidirAutomatico(bloques, [{ category: 'stock', durationSeconds: 4 }], true);
  assert.equal(d.estiloId, 'acento');
  assert.equal(d.activo, true);
  const sin = auto.decidirAutomatico([{ ini: 0, fin: 1, lineas: [[p('hola', false)]] }], [], true);
  assert.equal(sin.estiloId, 'limpio');
});

// ── ENCENDER Y APAGAR A MANO (14-11-2026) ────────────────────────────────────────────────────
//
// Desde el 07-11 no había interruptor: si había texto, había subtítulos, y lo automático los
// volvía a encender siempre. John pidió poder quitarlos y ponerlos él.
test('apagados a mano se quedan apagados aunque haya texto; al encenderlos vuelven', () => {
  const decision = { activo: true, estiloId: 'limpio', y: 78, motivo: '' };
  const base = { ...estilo.CONFIG_SUBTITULOS_POR_DEFECTO };
  // Sin tocar nada: se encienden solos, como siempre.
  assert.equal(auto.aplicarAutomatico(base, decision).activo, true);
  // Apagados a mano, con lo automático encendido o no: no vuelven.
  for (const autoOn of [true, false]) {
    const apagado = auto.aplicarAutomatico({ ...base, auto: autoOn, activo: false, apagados: true }, decision);
    assert.equal(apagado.activo, false, 'auto=' + autoOn);
    assert.equal(apagado.apagados, true);
  }
  // Si estaban encendidos y se apagan a mano, lo automático los deja apagados (no los pisa).
  assert.equal(auto.aplicarAutomatico({ ...base, activo: true, apagados: true }, decision).activo, false);
  // Al quitar la marca vuelven a encenderse, con el tamaño y el estilo que tenían.
  const vuelta = auto.aplicarAutomatico({ ...base, auto: false, estiloId: 'acento', tamano: 72, activo: false, apagados: false }, decision);
  assert.equal(vuelta.activo, true); assert.equal(vuelta.estiloId, 'acento'); assert.equal(vuelta.tamano, 72);
});

test('en pequeño la palabra fuerte sigue creciendo: grandes y pequeñas a la vez', () => {
  const e = estilo.estiloEfectivo({ ...estilo.CONFIG_SUBTITULOS_POR_DEFECTO, estiloId: 'acento' });
  assert.equal(e.cuerpo, 55);
  assert.equal(e.crecerFuerte, 1.35);
  assert.equal(e.acento, '#EA0001');
});
