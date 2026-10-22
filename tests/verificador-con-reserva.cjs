'use strict';
// UN VERIFICADOR PRINCIPAL CON OTRO DE RESERVA (elegido por John el 22-10-2026: "automático
// con reserva"). Lo que se fija: la reserva no se toca mientras el principal responda; un fallo
// DEFINITIVO (clave rechazada, sin saldo) aparta al principal el resto de la pasada; uno
// PASAJERO manda solo esa llamada a la reserva y la siguiente vuelve a intentar el principal;
// y sin reserva el error se propaga tal cual.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, mod;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-reserva-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/verificador-con-reserva.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'r.cjs') });
  mod = require(path.join(temp, 'r.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const entrada = { necesidad: { escenaId: 'E1' }, candidatas: [] };
const ok = quien => async () => ({ veredictos: [], elegida: null, motivo: quien, requestedModelId: quien, evaluatedAt: '', durationMs: 1 });
const fallo = codigo => async () => { throw Object.assign(new Error('x ' + codigo), { code: codigo }); };

test('mientras el principal responde, la reserva NI SE LLAMA', async () => {
  let reservaLlamada = 0;
  const v = mod.verificadorConReserva({ principal: ok('deepseek'),
    reserva: async i => { reservaLlamada++; return ok('gemini')(i); } });
  for (let i = 0; i < 3; i++) assert.equal((await v(entrada)).requestedModelId, 'deepseek');
  assert.equal(reservaLlamada, 0);
});

test('un fallo DEFINITIVO aparta al principal el resto de la pasada, y se dice una vez', async () => {
  let intentosPrincipal = 0;
  const avisos = [];
  const v = mod.verificadorConReserva({
    principal: async i => { intentosPrincipal++; return fallo('USAGE_LIMIT')(i); },
    reserva: ok('gemini'), avisar: m => avisos.push(m),
    nombrePrincipal: 'DeepSeek', nombreReserva: 'Gemini' });
  assert.equal((await v(entrada)).requestedModelId, 'gemini', 'la llamada del fallo la salva la reserva');
  assert.equal((await v(entrada)).requestedModelId, 'gemini');
  assert.equal((await v(entrada)).requestedModelId, 'gemini');
  assert.equal(intentosPrincipal, 1, 'sin saldo no mejora reintentando: se paga UN fallo, no uno por llamada');
  assert.deepEqual(avisos.length, 1);
  assert.match(avisos[0], /DeepSeek se cayó .*; se sigue verificando con Gemini/);
});

test('un fallo PASAJERO cae a la reserva solo esa llamada; la siguiente vuelve al principal', async () => {
  let llamadas = 0;
  const v = mod.verificadorConReserva({
    principal: async i => { llamadas++; if (llamadas === 1) return fallo('PROVIDER_BUSY')(i); return ok('deepseek')(i); },
    reserva: ok('gemini') });
  assert.equal((await v(entrada)).requestedModelId, 'gemini', 'la llamada del bache la contesta la reserva');
  assert.equal((await v(entrada)).requestedModelId, 'deepseek', 'el principal vuelve en cuanto responde');
  assert.equal(llamadas, 2);
});

// ── UNA RESERVA MUERTA NO PUEDE TUMBAR A UN PRINCIPAL VIVO ───────────────────────────────────
//
// MEDIDO EN VIVO (22-10-2026, pase real): DeepSeek tuvo UN bache pasajero, la llamada pasó a
// Gemini — con las cuentas rechazadas (401) —, y ese AUTH_FAILED, que es fatal, mató el pase
// entero teniendo a DeepSeek sano al lado. En pantalla: "La verificación visual de imágenes no
// está disponible (AUTH_FAILED)".
test('si el principal solo tropieza y la reserva está MUERTA, no se propaga el fatal de la reserva', async () => {
  const avisos = [];
  let llamadasPrincipal = 0;
  const v = mod.verificadorConReserva({
    principal: async i => { llamadasPrincipal++; if (llamadasPrincipal === 1) return fallo('RESPONSE_INVALID')(i); return ok('deepseek')(i); },
    reserva: fallo('AUTH_FAILED'), avisar: m => avisos.push(m),
    nombrePrincipal: 'DeepSeek', nombreReserva: 'Gemini' });

  const e = await v(entrada).catch(x => x);
  assert.equal(e.code, 'RESPONSE_INVALID',
    'tiene que salir el bache del principal (reintentable), no el fatal de la reserva');
  assert.ok(avisos.some(m => /Gemini ya no está disponible .*se sigue solo con DeepSeek/.test(m)));
  // Y el reintento vuelve al principal, que está vivo: es lo que salva la pasada.
  assert.equal((await v(entrada)).requestedModelId, 'deepseek');
  assert.equal(llamadasPrincipal, 2);
});

test('con la reserva ya apartada, un bache del principal se propaga sin volver a preguntarle', async () => {
  let llamadasReserva = 0;
  const v = mod.verificadorConReserva({
    principal: fallo('PROVIDER_BUSY'),
    reserva: async i => { llamadasReserva++; return fallo('AUTH_FAILED')(i); } });
  await v(entrada).catch(() => {});
  const e = await v(entrada).catch(x => x);
  assert.equal(e.code, 'PROVIDER_BUSY');
  assert.equal(llamadasReserva, 1, 'a una reserva muerta no se le vuelve a preguntar');
});

test('si el principal está CAÍDO del todo, manda la reserva aunque también falle', async () => {
  // Aquí no hay a quién volver: el error de la reserva es la única verdad que queda.
  const v = mod.verificadorConReserva({ principal: fallo('USAGE_LIMIT'), reserva: fallo('AUTH_FAILED') });
  const e = await v(entrada).catch(x => x);
  assert.equal(e.code, 'AUTH_FAILED');
});

test('si tropiezan las DOS, se dice el último fallo y no se inventa nada', async () => {
  const v = mod.verificadorConReserva({ principal: fallo('RESPONSE_INVALID'), reserva: fallo('NETWORK') });
  const e = await v(entrada).catch(x => x);
  assert.equal(e.code, 'NETWORK');
});

test('sin reserva, el error del principal se propaga tal cual: decide verificadorSeguro', async () => {
  const v = mod.verificadorConReserva({ principal: fallo('AUTH_FAILED') });
  const e = await v(entrada).catch(x => x);
  assert.equal(e.code, 'AUTH_FAILED');
});
