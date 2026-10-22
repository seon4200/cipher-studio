'use strict';
// VARIAS CUENTAS DE GEMINI, Y SE PASA SOLA A LA SIGUIENTE CUANDO UNA SE AGOTA.
//
// El plan son 60 videos al dia, 1.800 al mes, y el nivel gratuito de Gemini se agota mucho antes.
// Con una sola clave el dia se para a medias: sin director no hay guion visual, y sin verificador
// no hay stock ni imagenes. No es que salga peor, es que no sale.
//
// Lo que se fija aqui: que rote por lo que SI es culpa de la clave y por nada mas, que una clave
// invalida no vuelva nunca y una agotada si, y -- lo que mas importa -- que una clave no aparezca
// JAMAS en un aviso ni en un error.

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-claves-'));
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/gemini-claves.ts')],
  bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'c.cjs') });
const { clavesGemini, conClaveGemini, culpaDeLaClave, olvidarApartadas,
  configurarRegistroClaves, estadoClaves } = require(path.join(temp, 'c.cjs'));
process.on('exit', () => { try { fs.rmSync(temp, { recursive: true, force: true }); } catch {} });

beforeEach(() => olvidarApartadas());

const fallo = codigo => Object.assign(new Error('x'), { code: codigo });
const codigoDe = e => String((e && e.code) || '');

test('lee las claves en orden y sin repetir', () => {
  assert.deepEqual(clavesGemini({ GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b', GEMINI_API_KEY_3: 'c' }), ['a', 'b', 'c']);
  // También vale una lista separada por comas, y la repetida no cuenta dos veces.
  assert.deepEqual(clavesGemini({ GEMINI_API_KEY: 'a', GEMINI_API_KEYS: ' b , a , c ' }), ['a', 'b', 'c']);
  assert.deepEqual(clavesGemini({}), []);
  // Un hueco en la numeración corta: `_4` sin `_3` es un despiste, y seguir leyendo haría que una
  // clave pareciera cargada cuando en realidad se saltó una.
  assert.deepEqual(clavesGemini({ GEMINI_API_KEY: 'a', GEMINI_API_KEY_4: 'd' }), ['a']);
});

test('con una sola clave se comporta igual que antes de existir este módulo', async () => {
  const entorno = { GEMINI_API_KEY: 'a' };
  const usadas = [];
  const r = await conClaveGemini({ entorno, codigoDe, tarea: async k => { usadas.push(k); return 'ok'; } });
  assert.equal(r, 'ok');
  assert.deepEqual(usadas, ['a']);
});

test('si la clave se agota, se pasa a la siguiente cuenta', async () => {
  const entorno = { GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b', GEMINI_API_KEY_3: 'c' };
  const usadas = [], avisos = [];
  const r = await conClaveGemini({ entorno, codigoDe, avisar: m => avisos.push(m),
    tarea: async k => { usadas.push(k); if (k !== 'c') throw fallo('USAGE_LIMIT'); return 'ok'; } });
  assert.equal(r, 'ok');
  assert.deepEqual(usadas, ['a', 'b', 'c'], 'tiene que probarlas en orden');
  assert.equal(avisos.length, 2);
  assert.match(avisos[0], /clave 1 de 3/);
  assert.match(avisos[1], /clave 2 de 3/);
});

test('UNA CLAVE NO PUEDE APARECER NUNCA en un aviso', async () => {
  // Es lo más importante de este fichero: los avisos van al registro y a la pantalla.
  const entorno = { GEMINI_API_KEY: 'AIza-secreta-uno', GEMINI_API_KEY_2: 'AIza-secreta-dos' };
  const avisos = [];
  await conClaveGemini({ entorno, codigoDe, avisar: m => avisos.push(m),
    tarea: async () => { throw fallo('USAGE_LIMIT'); } }).catch(() => {});
  assert.ok(avisos.length);
  for (const m of avisos) {
    assert.ok(!m.includes('AIza-secreta-uno'), 'un aviso llevaba la clave: ' + m);
    assert.ok(!m.includes('AIza-secreta-dos'), 'un aviso llevaba la clave: ' + m);
  }
});

test('lo que NO es culpa de la clave se propaga tal cual: no se gastan cuentas', async () => {
  // Cambiar de cuenta no arregla un modelo que no existe, un corte de red ni un JSON ilegible.
  for (const codigo of ['MODEL_UNAVAILABLE', 'NETWORK', 'RESPONSE_INVALID', 'PROVIDER_BUSY']) {
    const usadas = [];
    const e = await conClaveGemini({ entorno: { GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b' }, codigoDe,
      tarea: async k => { usadas.push(k); throw fallo(codigo); } }).catch(x => x);
    assert.equal(codigoDe(e), codigo);
    assert.deepEqual(usadas, ['a'], codigo + ' no debería probar la segunda cuenta');
    olvidarApartadas();
  }
  assert.equal(culpaDeLaClave('USAGE_LIMIT'), true);
  assert.equal(culpaDeLaClave('PROVIDER_BUSY'), false);
});

test('una clave agotada se aparta, pero vuelve; una rechazada no vuelve', async () => {
  const entorno = { GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b' };
  // 'a' se agota: en la siguiente llamada ya no se prueba.
  await conClaveGemini({ entorno, codigoDe,
    tarea: async k => { if (k === 'a') throw fallo('USAGE_LIMIT'); return 'ok'; } });
  const segunda = [];
  await conClaveGemini({ entorno, codigoDe, tarea: async k => { segunda.push(k); return 'ok'; } });
  assert.deepEqual(segunda, ['b'], 'la agotada no debería volver a intentarse enseguida');

  // Una clave RECHAZADA (no es que no pueda más: es que no sirve) se aparta para siempre.
  olvidarApartadas();
  await conClaveGemini({ entorno, codigoDe,
    tarea: async k => { if (k === 'a') throw fallo('AUTH_FAILED'); return 'ok'; } });
  const tercera = [];
  await conClaveGemini({ entorno, codigoDe, tarea: async k => { tercera.push(k); return 'ok'; } });
  assert.deepEqual(tercera, ['b']);
});

test('si TODAS están descansando se intenta igual, en vez de rendirse sin preguntar', async () => {
  const entorno = { GEMINI_API_KEY: 'a' };
  await conClaveGemini({ entorno, codigoDe, tarea: async () => { throw fallo('USAGE_LIMIT'); } }).catch(() => {});
  const usadas = [];
  const r = await conClaveGemini({ entorno, codigoDe, tarea: async k => { usadas.push(k); return 'ok'; } });
  assert.equal(r, 'ok');
  assert.deepEqual(usadas, ['a'], 'mejor preguntar a Gemini que decidir por él');
});

test('sin ninguna clave se dice claro, y con clavesFijas no se mira el entorno', async () => {
  const e = await conClaveGemini({ entorno: {}, codigoDe, tarea: async () => 'ok' }).catch(x => x);
  assert.equal(codigoDe(e), 'AUTH_FAILED');
  // `clavesFijas` es lo que usan las pruebas y quien pasa una clave concreta: ahí no se rota.
  const usadas = [];
  await conClaveGemini({ entorno: { GEMINI_API_KEY: 'del-entorno' }, codigoDe, clavesFijas: [''],
    tarea: async k => { usadas.push(k); return 'ok'; } });
  assert.deepEqual(usadas, ['']);
});

test('cuando se acaban las claves se lanza el ÚLTIMO error de Gemini, no uno inventado', async () => {
  const e = await conClaveGemini({ entorno: { GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b' }, codigoDe,
    tarea: async k => { throw Object.assign(new Error('se acabó la cuota de ' + k), { code: 'USAGE_LIMIT' }); } })
    .catch(x => x);
  assert.equal(codigoDe(e), 'USAGE_LIMIT');
  assert.match(String(e.message), /se acabó la cuota/);
});

// ── LA MARCA SOBREVIVE AL REINICIO ───────────────────────────────────────────────────────────
//
// Sin esto, cerrar y abrir Cipher olvidaba que una cuenta estaba agotada y la primera peticion
// volvia a chocar contra ella. Con nueve cuentas eso son nueve choques, con su espera cada uno,
// antes de acertar. Lo pidio John con estas palabras: "dejarla marcada y pasar a la siguiente".

test('una cuenta agotada sigue marcada despues de reiniciar', async () => {
  const fichero = path.join(temp, 'registro-' + Date.now() + '.json');
  const entorno = { GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b' };
  configurarRegistroClaves(fichero);
  await conClaveGemini({ entorno, codigoDe,
    tarea: async k => { if (k === 'a') throw fallo('USAGE_LIMIT'); return 'ok'; } });
  assert.ok(fs.existsSync(fichero), 'tenía que dejar constancia en disco');

  // Esto es el reinicio: se borra todo lo que había en memoria y se vuelve a leer el fichero.
  olvidarApartadas();
  configurarRegistroClaves(fichero);
  const usadas = [];
  await conClaveGemini({ entorno, codigoDe, tarea: async k => { usadas.push(k); return 'ok'; } });
  assert.deepEqual(usadas, ['b'], 'tras reiniciar no debería volver a chocar con la agotada');
});

test('EL FICHERO NO PUEDE CONTENER NINGUNA CLAVE, solo su huella', () => {
  const fichero = path.join(temp, 'registro-secreto.json');
  const entorno = { GEMINI_API_KEY: 'AIza-esta-no-puede-salir' };
  configurarRegistroClaves(fichero);
  return conClaveGemini({ entorno, codigoDe, tarea: async () => { throw fallo('AUTH_FAILED'); } })
    .catch(() => {})
    .then(() => {
      const texto = fs.readFileSync(fichero, 'utf8');
      assert.ok(!texto.includes('AIza-esta-no-puede-salir'), 'el registro llevaba la clave');
      assert.ok(texto.length < 400, 'solo debería guardar huellas y fechas');
    });
});

test('estadoClaves dice cuál está en pausa y cuál rechazada, sin revelar nada', async () => {
  const fichero = path.join(temp, 'registro-estado.json');
  const entorno = { GEMINI_API_KEY: 'AIza-uno', GEMINI_API_KEY_2: 'AIza-dos', GEMINI_API_KEY_3: 'AIza-tres' };
  olvidarApartadas();
  configurarRegistroClaves(fichero);
  await conClaveGemini({ entorno, codigoDe,
    tarea: async k => {
      if (k === 'AIza-uno') throw fallo('USAGE_LIMIT');      // se agota: pausa temporal
      if (k === 'AIza-dos') throw fallo('AUTH_FAILED');      // no sirve: apartada del todo
      return 'ok';
    } });
  const e = estadoClaves(entorno);
  assert.deepEqual(e.map(x => x.estado), ['en pausa', 'rechazada', 'disponible']);
  assert.ok(e[0].hasta, 'la pausa tiene que decir hasta cuándo');
  assert.equal(e[1].hasta, null, 'una rechazada no vuelve sola');
  for (const x of e) {
    assert.equal(x.huella.length, 8);
    assert.ok(!JSON.stringify(x).includes('AIza-'), 'el estado llevaba una clave');
  }
});

test('sin fichero configurado se comporta como siempre: solo memoria', async () => {
  olvidarApartadas();
  configurarRegistroClaves(null);
  const entorno = { GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b' };
  await conClaveGemini({ entorno, codigoDe,
    tarea: async k => { if (k === 'a') throw fallo('USAGE_LIMIT'); return 'ok'; } });
  assert.deepEqual(estadoClaves(entorno).map(x => x.estado), ['en pausa', 'disponible']);
});

// ── EL TURNO ROTA: NO SE MACHACA SIEMPRE LA MISMA CUENTA ─────────────────────────────────────
//
// El límite de Gemini es POR CUENTA. Antes toda llamada empezaba por la primera y solo se pasaba
// a la siguiente cuando esa se agotaba, así que el tráfico entero caía sobre una sola: el freno
// del verificador se reparte entre nueve (1.200 ms / 9 = 133 ms) dando por hecho que la carga va
// repartida, pero iba toda a la nº 1, que recibía una petición cada 133 ms cuando aguanta una
// cada 1.200. Cada 429 cuesta 2 s, 4 s y 6 s de espera antes de rendirse.
//
// MEDIDO: el pase de stock hizo 8 clips en 2 min corriendo solo, y 2 clips en 7 min corriendo a
// la vez que los visuales -- dos verificadores apretando la misma cuenta.
test('cada llamada empieza por una cuenta distinta', async () => {
  const entorno = { GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b', GEMINI_API_KEY_3: 'c' };
  const usadas = [];
  for (let i = 0; i < 6; i++)
    await conClaveGemini({ entorno, codigoDe, tarea: async k => { usadas.push(k); return 'ok'; } });
  assert.deepEqual(usadas, ['a', 'b', 'c', 'a', 'b', 'c'], 'el turno tiene que rotar');
});

test('rotar no impide pasar a la siguiente cuando una se agota', async () => {
  const entorno = { GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b', GEMINI_API_KEY_3: 'c' };
  const usadas = [];
  // Empieza por 'a' y se agota: tiene que seguir probando las otras dos, no rendirse.
  const r = await conClaveGemini({ entorno, codigoDe,
    tarea: async k => { usadas.push(k); if (k === 'a') throw fallo('USAGE_LIMIT'); return 'ok'; } });
  assert.equal(r, 'ok');
  assert.deepEqual(usadas, ['a', 'b']);
});

test('con una sola cuenta el turno no cambia nada', async () => {
  const usadas = [];
  for (let i = 0; i < 3; i++)
    await conClaveGemini({ entorno: { GEMINI_API_KEY: 'unica' }, codigoDe,
      tarea: async k => { usadas.push(k); return 'ok'; } });
  assert.deepEqual(usadas, ['unica', 'unica', 'unica']);
});

// ── LA RESERVA DE EMERGENCIA NO ELIGE UNA CLAVE MUERTA ───────────────────────────────────────
//
// MEDIDO en una simulación real (22-10-2026, 5 claves rechazadas con 401 y las vivas en pausa por
// 429): cuando no quedaba ninguna disponible se probaba "la primera de todas" sin mirar CÓMO
// estaba apartada. Esa primera era una RECHAZADA: el 401 salía en 0,3 s, se escapaba como
// AUTH_FAILED y el verificador lo trata como fatal — mataba el pase de stock ENTERO con una
// escena ya cubierta. En pantalla: "se omite el stock" y "Faltan 49,5 segundos".

const huellaDe = clave =>
  require('node:crypto').createHash('sha256').update(clave).digest('hex').slice(0, 16);

test('si todas descansan, la reserva es una EN PAUSA, jamás una rechazada', async () => {
  configurarRegistroClaves(null);
  const entorno = { GEMINI_API_KEY: 'rechazada', GEMINI_API_KEY_2: 'en-pausa' };
  await conClaveGemini({ entorno, codigoDe, tarea: async k => {
    throw fallo(k === 'rechazada' ? 'AUTH_FAILED' : 'USAGE_LIMIT');
  } }).catch(() => {});
  // Ya no queda ninguna disponible. La vieja reserva cogía "la primera de todas": la rechazada.
  const usadas = [];
  await conClaveGemini({ entorno, codigoDe, tarea: async k => { usadas.push(k); return 'ok'; } });
  assert.deepEqual(usadas, ['en-pausa'], 'una rechazada no mejora nunca: no se reintenta');
});

test('entre varias en pausa, la reserva es la que antes vuelve', async () => {
  const fichero = path.join(temp, 'registro-reserva.json');
  const entorno = { GEMINI_API_KEY: 'tarda', GEMINI_API_KEY_2: 'pronto', GEMINI_API_KEY_3: 'muerta' };
  // El registro en disco permite fijar CUÁNTO le queda a cada pausa, cosa que en memoria siempre
  // sería el mismo cuarto de hora para todas.
  fs.writeFileSync(fichero, JSON.stringify({
    [huellaDe('tarda')]: { hasta: Date.now() + 10 * 60_000 },
    [huellaDe('pronto')]: { hasta: Date.now() + 60_000 },
    [huellaDe('muerta')]: { hasta: null },
  }));
  configurarRegistroClaves(fichero);
  const usadas = [];
  await conClaveGemini({ entorno, codigoDe, tarea: async k => { usadas.push(k); return 'ok'; } });
  assert.deepEqual(usadas, ['pronto'], 'la que antes sale del descanso es la mejor apuesta');
});

test('una clave FIJA no toca el estado compartido: ni registro ni turno', async () => {
  configurarRegistroClaves(null);
  // El banco del director inyecta siempre `apiKey: 'x'`: si un fallo de credenciales la marcara
  // "rechazada para siempre", el SIGUIENTE test fallaría en seco sin haber llamado a nadie.
  const fija = { entorno: {}, codigoDe, clavesFijas: ['fija'] };
  await conClaveGemini({ ...fija, tarea: async () => { throw fallo('AUTH_FAILED'); } }).catch(() => {});
  const usadas = [];
  await conClaveGemini({ ...fija, tarea: async k => { usadas.push(k); return 'ok'; } });
  assert.deepEqual(usadas, ['fija'], 'quien pasa una clave concreta quiere ESA, cada vez');

  // Y su llamada tampoco puede resetear la rotación del grupo del entorno a la primera cuenta.
  const entorno = { GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b', GEMINI_API_KEY_3: 'c' };
  const turno = [];
  const delGrupo = () => conClaveGemini({ entorno, codigoDe, tarea: async k => { turno.push(k); return 'ok'; } });
  await delGrupo();
  await conClaveGemini({ ...fija, tarea: async () => 'ok' });
  await delGrupo();
  assert.deepEqual(turno, ['a', 'b'], 'la clave fija de en medio no puede devolver el turno a la nº 1');
});

test('con TODAS rechazadas se dice con todas sus letras, sin llamar a nadie', async () => {
  configurarRegistroClaves(null);
  const entorno = { GEMINI_API_KEY: 'AIza-muerta-1', GEMINI_API_KEY_2: 'AIza-muerta-2' };
  await conClaveGemini({ entorno, codigoDe, tarea: async () => { throw fallo('AUTH_FAILED'); } }).catch(() => {});
  let llamadas = 0;
  const e = await conClaveGemini({ entorno, codigoDe, tarea: async () => { llamadas++; return 'ok'; } }).catch(x => x);
  assert.equal(llamadas, 0, 'con todas rechazadas no hay a quién llamar');
  assert.equal(codigoDe(e), 'AUTH_FAILED');
  assert.match(String(e.message), /2 cuentas .* rechazadas/);
  assert.match(String(e.message), /Google AI Studio/, 'tiene que decir dónde se arregla');
  assert.ok(!String(e.message).includes('AIza-'), 'el error llevaba una clave');
});
