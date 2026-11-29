'use strict';
// EL ADAPTADOR DE `claude` (sin API). Se prueba sin llamar a Claude: el ejecutor es falso.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const salida = path.join(os.tmpdir(), `claude-cli-${process.pid}.cjs`);
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/claude-cli.ts')], bundle: true,
  platform: 'node', format: 'cjs', outfile: salida, logLevel: 'silent' });
const M = require(salida);
test.after(() => fs.rmSync(salida, { force: true }));

test('argumentos: -p, modelo Haiku y esfuerzo medio por defecto', () => {
  const a = M.argumentosClaudeCli('claude-haiku-5-5', 'medium');
  assert.deepEqual(a, ['-p', '--model', 'claude-haiku-5-5', '--effort', 'medium', '--output-format', 'json']);
});

test('argumentos: rechaza un esfuerzo que no existe y un modelo con caracteres raros', () => {
  assert.throws(() => M.argumentosClaudeCli('claude-haiku-5-5', 'turbo'), /Esfuerzo/);
  assert.throws(() => M.argumentosClaudeCli('x; rm -rf /', 'low'), /Nombre de modelo/);
});

test('salida correcta: devuelve el texto de result', () => {
  assert.equal(M.leerSalidaClaudeCli('{"result":"hola","is_error":false}'), 'hola');
});

test('salida con error del modelo: falla, no devuelve texto', () => {
  assert.throws(() => M.leerSalidaClaudeCli('{"is_error":true,"result":"rate limit"}'), /rate limit/);
});

test('sin sesion iniciada: mensaje claro de CLI_SIN_SESION', () => {
  try { M.leerSalidaClaudeCli('{"is_error":true,"result":"Please log in"}'); assert.fail(); }
  catch (e) { assert.equal(e.code, 'CLI_SIN_SESION'); }
});

test('salida vacia o no JSON: fallo explicito', () => {
  assert.throws(() => M.leerSalidaClaudeCli('{"result":"  "}'), /no devolvió texto/);
  assert.throws(() => M.leerSalidaClaudeCli('no es json'), /no es JSON/);
});

test('llamada completa: pasa args, mensaje de sistema por entrada estandar y devuelve el texto', async () => {
  let vistos;
  const ejecutar = async (args, entrada) => {
    vistos = { args, entrada };
    return { stdout: '{"result":"listo"}', stderr: '', code: 0 };
  };
  const r = await M.llamarClaudeCli('pregunta', { sistema: 'Eres editor.', ejecutar });
  assert.equal(r, 'listo');
  assert.equal(vistos.entrada, 'Eres editor.\n\npregunta');
  assert.ok(vistos.args.includes('--effort') && vistos.args.includes('medium'));
  assert.equal(vistos.args.includes('claude-haiku-5-5'), true);
});

test('CLI no instalado: el error se propaga con su código', async () => {
  const ejecutar = async () => { throw new M.ErrorClaudeCli('CLI_NO_INSTALADO', 'no está'); };
  await assert.rejects(M.llamarClaudeCli('x', { ejecutar }), e => e.code === 'CLI_NO_INSTALADO');
});

test('proceso que sale con error y sin salida: CLI_FALLO con el stderr', async () => {
  const ejecutar = async () => ({ stdout: '', stderr: 'boom', code: 1 });
  await assert.rejects(M.llamarClaudeCli('x', { ejecutar }), e => e.code === 'CLI_FALLO' && /boom/.test(e.message));
});

test('"Not logged in" de la CLI: también es CLI_SIN_SESION', () => {
  try { M.leerSalidaClaudeCli('{"is_error":true,"result":"Not logged in · Please run /login"}'); assert.fail(); }
  catch (e) { assert.equal(e.code, 'CLI_SIN_SESION'); }
});

test('cliente para el director: stream().finalMessage() devuelve el texto y usa el modelo pedido', async () => {
  const llamadas = [];
  const ejecutar = async (args, entrada) => { llamadas.push({ args, entrada }); return { stdout: '{"result":"{\\"scenes\\":[]}"}', stderr: '', code: 0 }; };
  const cliente = M.clienteClaudeCli({ ejecutar });
  const flujo = cliente.stream({ model: 'claude-haiku-5-5', system: 'SISTEMA', messages: [{ role: 'user', content: '{"a":1}' }] }, {});
  const final = await flujo.finalMessage();
  assert.equal(final.content[0].text, '{"scenes":[]}');
  assert.equal(final.stop_reason, 'end_turn');
  assert.equal(llamadas[0].entrada, 'SISTEMA\n\n{"a":1}');
  assert.ok(llamadas[0].args.includes('claude-haiku-5-5'));
});
