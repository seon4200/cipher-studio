'use strict';
// QUÉ VENTANA TIENE QUÉ PROYECTO (fase 1 de «varios vídeos a la vez»).
//
// Se fija: cada ventana con su proyecto; un proyecto no se abre en dos ventanas a la vez (aunque la
// ruta llegue con otras mayúsculas o barras); al cerrar una ventana se sabe qué limpiar; borrar un
// proyecto lo olvida en la ventana que lo tenía; y «borrar todos» sabe si otra ventana trabaja.
//
//   node --test tests/ventanas.cjs

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let temp, V;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ventanas-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/ventanas.ts')], bundle: true,
    platform: 'node', format: 'cjs', outfile: path.join(temp, 'v.cjs') });
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/shared/titulo-ventana.ts')], bundle: true,
    platform: 'node', format: 'cjs', outfile: path.join(temp, 't.cjs') });
  V = require(path.join(temp, 'v.cjs'));
});
after(() => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch (e) {} });

const A = 'C:\\proyectos\\video-a', B = 'C:\\proyectos\\video-b';

test('una ventana sola se comporta como el proyecto activo de antes', () => {
  const r = V.crearRegistro();
  r.registrar(1, 'ventana-1');
  assert.equal(r.proyectoDe(1), null);
  assert.deepEqual(r.fijarProyecto(1, A), { ok: true, anterior: null });
  assert.equal(r.proyectoDe(1), A);
  // Abrir otro en la misma ventana: devuelve el anterior, que es el que hay que limpiar.
  assert.deepEqual(r.fijarProyecto(1, B), { ok: true, anterior: A });
  // Reabrir el mismo no es "otro": anterior = el mismo, y quien llama no limpia nada.
  assert.deepEqual(r.fijarProyecto(1, B), { ok: true, anterior: B });
  assert.deepEqual(r.fijarProyecto(1, null), { ok: true, anterior: B });
  assert.equal(r.primera(), 'ventana-1');
});

test('dos ventanas, dos proyectos; el mismo proyecto no se abre en las dos', () => {
  const r = V.crearRegistro();
  r.registrar(1, 'v1'); r.registrar(2, 'v2');
  r.fijarProyecto(1, A);
  assert.deepEqual(r.fijarProyecto(2, B), { ok: true, anterior: null });
  assert.deepEqual(r.fijarProyecto(2, A), { ok: false, otraVentana: 1 });
  assert.equal(r.proyectoDe(2), B, 'el rechazo no cambia nada');
  // Con otras mayúsculas o una barra al final, sigue siendo el mismo proyecto en Windows.
  if (process.platform === 'win32') assert.deepEqual(r.fijarProyecto(2, 'c:\\PROYECTOS\\video-a\\'), { ok: false, otraVentana: 1 });
  assert.equal(r.ventanaConProyecto(B), 2);
  assert.equal(r.ventanaConProyecto('C:\\proyectos\\otro'), null);
  assert.deepEqual(r.otrasConProyecto(1), [2]);
  assert.deepEqual(r.otrasConProyecto(2), [1]);
});

test('cerrar una ventana devuelve su proyecto y libera el proyecto para otra', () => {
  const r = V.crearRegistro();
  r.registrar(1, 'v1'); r.registrar(2, 'v2');
  r.fijarProyecto(1, A);
  assert.equal(r.quitar(1), A);
  assert.equal(r.esDeCipher(1), false);
  assert.equal(r.proyectoDe(1), null);
  assert.deepEqual(r.fijarProyecto(2, A), { ok: true, anterior: null });
  assert.equal(r.quitar(99), null, 'una ventana que no estaba');
  assert.equal(r.primera(), 'v2');
  r.quitar(2);
  assert.equal(r.primera(), null);
  assert.equal(r.cuantas(), 0);
});

test('borrar un proyecto lo olvida en la ventana que lo tenía', () => {
  const r = V.crearRegistro();
  r.registrar(1, 'v1'); r.registrar(2, 'v2');
  r.fijarProyecto(1, A); r.fijarProyecto(2, B);
  assert.equal(r.olvidarProyecto(A), 1);
  assert.equal(r.proyectoDe(1), null);
  assert.equal(r.proyectoDe(2), B);
  assert.equal(r.olvidarProyecto(A), 0);
});

test('un hueco sin ventana (el de las pruebas con remitente de mentira) guarda proyecto pero no cuenta como ventana', () => {
  const r = V.crearRegistro();
  r.registrar(-1, null);
  r.registrar(5, 'v5');
  r.fijarProyecto(-1, A);
  assert.equal(r.proyectoDe(-1), A);
  assert.equal(r.primera(), 'v5', 'el foco va a una ventana de verdad');
  assert.equal(r.ventana(-1), null);
});

test('una ventana que no es de Cipher no puede fijar proyecto', () => {
  const r = V.crearRegistro();
  assert.throws(() => r.fijarProyecto(7, A), /no es de Cipher/);
  assert.equal(r.esDeCipher(7), false);
  assert.equal(r.ventana(7), null);
});

test('la tira de ventanas: solo ventanas de verdad, en el orden en que se abrieron', () => {
  const r = V.crearRegistro();
  r.registrar(-1, null);
  r.registrar(4, 'v4'); r.registrar(9, 'v9'); r.registrar(2, 'v2');
  assert.deepEqual(r.ids(), [4, 9, 2], 'el hueco sin ventana no sale en la tira');
  r.quitar(9);
  assert.deepEqual(r.ids(), [4, 2]);
});

test('el título de la ventana lleva el proyecto, y de él se saca el nombre para la tira', () => {
  const T = require(path.join(temp, 't.cjs'));
  assert.equal(T.tituloDeVentana('Noah y el arca'), 'Noah y el arca — CIPHER Studio');
  assert.equal(T.nombreDeTitulo(T.tituloDeVentana('Noah y el arca')), 'Noah y el arca');
  assert.equal(T.tituloDeVentana(null), 'CIPHER Studio', 'sin proyecto: la pantalla de proyectos');
  assert.equal(T.tituloDeVentana('   '), 'CIPHER Studio');
  assert.equal(T.nombreDeTitulo('CIPHER Studio'), null);
  assert.equal(T.nombreDeTitulo(' — CIPHER Studio'), null, 'un sufijo solo no es un proyecto');
  assert.equal(T.nombreDeTitulo('Otra cosa'), null);
  // Un nombre que ya lleva un guion largo no se corta por dentro.
  assert.equal(T.nombreDeTitulo(T.tituloDeVentana('Antes — después')), 'Antes — después');
});
