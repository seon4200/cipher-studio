'use strict';
// DÓNDE ESTÁ LO IMPORTANTE EN CADA PLANO DEL ORIGINAL (fase 2 del recorte y el encuadre).
//
// Se fija:
//   · que FFmpeg parte el clip por sus cortes, y con el vídeo real de John, igual que en la demo;
//   · que la imagen lleva su regla (debajo en horizontal, a la derecha en vertical);
//   · el orden de los proveedores: Gemini, DeepSeek lo que falte, el centro lo que no conteste
//     nadie. Con una clave de Gemini muerta pasa sola a la siguiente; sin ninguna viva, a DeepSeek.
//     Y nunca revienta el montaje: en el peor caso, todo al centro, como hoy;
//   · que lo ya preguntado no se vuelve a preguntar, y que lo que falló no se guarda;
//   · que la ventana sale centrada en el punto, sin salirse, y se aparta de la marca si puede.
//
// Ninguna prueba llama a una IA de verdad: Gemini y DeepSeek se sustituyen por un `fetch` falso.
//
//   node --test tests/encuadre-planos.cjs

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

let temp, P;
const VIDEO_REAL = path.join(process.env.APPDATA || '', 'cipher-studio', 'descargas', 'ideas', '2026-11-07', '20261107-231900-youtube.webm');

function fabricar(nombre, args) {
  const salida = path.join(temp, nombre);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', salida]);
  if (r.status !== 0) throw new Error('ffmpeg no fabricó ' + nombre + ': ' + r.stderr.toString().slice(-400));
  return salida;
}
/** Tres planos que no se parecen: 1 s, 1,2 s y 0,8 s. Cortes en 1,0 y 2,2. */
function tresPlanos(nombre, w, h) {
  return fabricar(nombre, ['-f', 'lavfi', '-i', `testsrc2=s=${w}x${h}:d=1:r=30`,
    '-f', 'lavfi', '-i', `color=c=0x2040c0:s=${w}x${h}:d=1.2:r=30`,
    '-f', 'lavfi', '-i', `smptebars=s=${w}x${h}:d=0.8:r=30`,
    '-filter_complex', '[1:v]noise=alls=20:allf=t[b];[0:v][b][2:v]concat=n=3:v=1:a=0[v]', '-map', '[v]']);
}
function medidas(jpeg) {
  const f = path.join(temp, 'm-' + Math.random().toString(36).slice(2) + '.jpg');
  fs.writeFileSync(f, jpeg);
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]);
  return r.stdout.toString().trim().split(',').map(Number);
}

// ── Gemini y DeepSeek de mentira ─────────────────────────────────────────────────────────────
const idsDe = cuerpo => [...JSON.stringify(cuerpo).matchAll(/La siguiente imagen es la (p\d+)\./g)].map(m => m[1]);
const responder = (estado, cuerpo) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status: estado });
const geminiOk = (ids, punto = id => 10 + Number(id.slice(1))) => responder(200, {
  candidates: [{ content: { parts: [{ text: JSON.stringify({ escenas: ids.map(id => ({ id, x: punto(id), ve: 'una cara' })) }) }] } }],
  usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 20, thoughtsTokenCount: 5 },
});
const deepseekOk = (ids, punto = id => 60 + Number(id.slice(1))) => responder(200, {
  choices: [{ finish_reason: 'stop', message: { content: '```json\n' + JSON.stringify({ escenas: ids.map(id => ({ id, x: punto(id) })) }) + '\n```' } }],
  usage: { prompt_tokens: 400, completion_tokens: 3000, completion_tokens_details: { reasoning_tokens: 2800 } },
});
/** Un `fetch` falso que apunta cada llamada y contesta según el proveedor. */
function falso({ gemini, deepseek }) {
  const llamadas = [];
  const f = async (url, init) => {
    const cuerpo = JSON.parse(init.body);
    const quien = url.includes('generativelanguage') ? 'gemini' : 'deepseek';
    const clave = quien === 'gemini' ? init.headers['x-goog-api-key'] : init.headers.authorization;
    llamadas.push({ quien, clave, ids: idsDe(cuerpo), cuerpo });
    return (quien === 'gemini' ? gemini : deepseek)(idsDe(cuerpo), clave, llamadas.filter(l => l.quien === quien).length);
  };
  f.llamadas = llamadas;
  return f;
}
const preguntas = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + (i + 1), jpeg: Buffer.from([0xff, 0xd8, 1, 2, 3]) }));
const base = { eje: 'x', fraccion: 0.27, formato: '9:16', esperaGeminiMs: 0 };
let serie = 0;
/** Claves distintas en cada prueba: el registro de claves apartadas vive mientras dure el proceso. */
const claves = n => { serie++; return Object.fromEntries(Array.from({ length: n }, (_, i) => [i ? 'GEMINI_API_KEY_' + (i + 1) : 'GEMINI_API_KEY', `g${serie}-${i + 1}`])); };

before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-planos-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/encuadre-planos.ts')], bundle: true,
    platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'p.cjs') });
  P = require(path.join(temp, 'p.cjs'));
});
after(() => fs.rmSync(temp, { recursive: true, force: true }));

// ── la forma ──

test('el eje: horizontal a vertical elige en x; vertical a horizontal, en y; misma forma, nada', () => {
  const a = P.ejeDelEncuadre({ w: 1920, h: 906 }, '9:16');
  assert.equal(a.eje, 'x'); assert.equal(Math.round(a.fraccion * 100), 27);   // la franja de la demo
  assert.equal(P.ejeDelEncuadre({ w: 1080, h: 1920 }, '16:9').eje, 'y');
  assert.equal(P.ejeDelEncuadre({ w: 1920, h: 1080 }, '16:9').eje, null);
  assert.equal(P.ejeDelEncuadre({ w: 1080, h: 1920 }, 'vertical').eje, null);
  assert.equal(P.ejeDelEncuadre({ w: 1920, h: 1080 }, '1:1').eje, 'x');
});

test('la pregunta del eje x es la de la prueba de los cuatro, palabra por palabra', () => {
  assert.equal(P.instrucciones('x', 509.625 / 1920, '9:16'),
    'Cada imagen es un fotograma de un vídeo horizontal que se publicará en VERTICAL (9:16): en vertical solo cabe una franja de un 27 % del ancho. Debajo de cada imagen hay una regla de 0 a 100.\n' +
    'Para cada imagen di en qué punto de la regla está el CENTRO de lo importante: la cara de la persona que habla o actúa (si hay varias, la principal), o el objeto del que va la escena. Mira la cara, no el cuerpo.');
  assert.match(P.instrucciones('y', 0.32, '16:9'), /vídeo vertical que se publicará en HORIZONTAL \(16:9\).*del alto\. A la derecha de cada imagen hay una regla de 0 \(arriba\) a 100 \(abajo\)/s);
});

// ── los planos ──

test('los cortes: se leen de showinfo, se ignoran los pegados a los bordes y se juntan los planos de menos de 0,2 s', () => {
  const stderr = '[Parsed_showinfo_3 @ 0x1] n:   0 pts:  32640 pts_time:1.088   duration:1024\n' +
    '[Parsed_showinfo_3 @ 0x1] n:   1 pts:  70000 pts_time:2.333 \n';
  assert.deepEqual(P.leerCortes(stderr), [1.088, 2.333]);
  assert.deepEqual(P.planosDesdeCortes([1.087], 2.333), [{ desde: 0, hasta: 1.087 }, { desde: 1.087, hasta: 2.333 }]);
  // pegado al principio o al final: no es un plano
  assert.deepEqual(P.planosDesdeCortes([0.1, 2.25], 2.333), [{ desde: 0, hasta: 2.333 }]);
  // 1,0 y 1,1: el de 0,1 s se une al anterior
  assert.deepEqual(P.planosDesdeCortes([1.0, 1.1], 3), [{ desde: 0, hasta: 1.1 }, { desde: 1.1, hasta: 3 }]);
  assert.deepEqual(P.planosDesdeCortes([], 2), [{ desde: 0, hasta: 2 }]);
});

test('un montaje muy picado se queda en 8 planos, juntando los más cortos, y sigue cubriendo el clip entero', () => {
  const cortes = Array.from({ length: 14 }, (_, i) => 0.3 * (i + 1));
  const planos = P.planosDesdeCortes(cortes, 4.5);
  assert.equal(planos.length, 8);
  assert.equal(planos[0].desde, 0); assert.equal(planos[planos.length - 1].hasta, 4.5);
  for (let i = 1; i < planos.length; i++) assert.equal(planos[i].desde, planos[i - 1].hasta);
});

test('FFmpeg parte un vídeo de tres planos por sus dos cortes, también desde la mitad', async () => {
  const v = tresPlanos('tres.mp4', 640, 360);
  const entero = await P.detectarPlanos(v, { desde: 0, duracion: 3, recorte: null });
  assert.equal(entero.length, 3, JSON.stringify(entero));
  assert.ok(Math.abs(entero[1].desde - 1.0) < 0.05 && Math.abs(entero[2].desde - 2.2) < 0.05, JSON.stringify(entero));
  // Los tiempos son del CLIP, no del original: empezando en 0,5 los cortes caen en 0,5 y 1,7.
  const trozo = await P.detectarPlanos(v, { desde: 0.5, duracion: 2, recorte: null });
  assert.equal(trozo.length, 3, JSON.stringify(trozo));
  assert.ok(Math.abs(trozo[1].desde - 0.5) < 0.05 && Math.abs(trozo[2].desde - 1.7) < 0.05, JSON.stringify(trozo));
});

test('si FFmpeg no puede con el vídeo, el clip entero es un solo plano (el encuadre sigue)', async () => {
  const roto = path.join(temp, 'roto.mp4');
  fs.writeFileSync(roto, 'esto no es un vídeo');
  assert.deepEqual(await P.detectarPlanos(roto, { desde: 0, duracion: 2, recorte: null }), [{ desde: 0, hasta: 2 }]);
});

test('el fotograma lleva la regla: debajo si se elige en x, a la derecha si se elige en y', async () => {
  const h = tresPlanos('h.mp4', 1280, 720);
  const x = await P.fotogramaConRegla(h, 0.5, 'x', { x: 0, y: 0, w: 1280, h: 720 });
  assert.equal(x[0], 0xff); assert.equal(x[1], 0xd8);
  assert.deepEqual(medidas(x), [640, 360 + 40]);
  const v = tresPlanos('v.mp4', 720, 1280);
  assert.deepEqual(medidas(await P.fotogramaConRegla(v, 0.5, 'y', { x: 0, y: 0, w: 720, h: 1280 })), [360 + 56, 640]);
  // Con franjas, la imagen es la del recorte: 1280x600 da 640x300 más la regla.
  assert.deepEqual(medidas(await P.fotogramaConRegla(h, 0.5, 'x', { x: 0, y: 60, w: 1280, h: 600 })), [640, 300 + 40]);
});

// ── la respuesta ──

test('la respuesta es dato no confiable: solo ids preguntados, una vez, y números de 0 a 100', () => {
  const ids = ['p1', 'p2', 'p3', 'p4'];
  const r = P.leerPuntos('Aquí va:\n```json\n{"escenas":[{"id":"p1","x":55.4,"ve":"un médico"},{"id":"p2","x":"30"},' +
    '{"id":"p3","x":140},{"id":"p9","x":20},{"id":"p1","x":10},{"id":"p4","x":null}]}\n```', ids, 'x');
  assert.deepEqual([...r.entries()], [['p1', { punto: 55, ve: 'un médico' }], ['p2', { punto: 30 }]]);
  assert.equal(P.leerPuntos('no sé', ids, 'x').size, 0);
  assert.equal(P.leerPuntos('{"escenas": "ninguna"}', ids, 'x').size, 0);
  // en el eje y se lee la `y`
  assert.equal(P.leerPuntos('{"escenas":[{"id":"p1","y":70}]}', ids, 'y').get('p1').punto, 70);
});

// ── el orden de los proveedores ──

test('Gemini contesta: todo de Gemini, con la clave en la cabecera, la pregunta y las imágenes', async () => {
  const f = falso({ gemini: ids => geminiOk(ids), deepseek: () => assert.fail('no debía llamar a DeepSeek') });
  const entorno = { ...claves(1), DEEPSEEK_API_KEY: 'ds' };
  const { respuestas, gasto } = await P.preguntarPuntos(preguntas(3), { ...base, entorno, fetcher: f });
  assert.deepEqual([...respuestas.values()].map(r => [r.punto, r.fuente]), [[11, 'gemini'], [12, 'gemini'], [13, 'gemini']]);
  assert.equal(f.llamadas.length, 1);
  assert.equal(f.llamadas[0].clave, entorno.GEMINI_API_KEY);
  const parts = f.llamadas[0].cuerpo.contents[0].parts;
  assert.match(parts[0].text, /Debajo de cada imagen hay una regla de 0 a 100/);
  assert.equal(parts.filter(p => p.inline_data?.mime_type === 'image/jpeg').length, 3);
  assert.equal(f.llamadas[0].cuerpo.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual({ ...gasto.gemini, ms: 0 }, { llamadas: 1, fallos: 0, entrada: 1000, salida: 25, pensamiento: 5, ms: 0 });
  assert.equal(gasto.usdEstimado, 0);
});

test('con 20 planos, Gemini va en tandas de 15', async () => {
  const f = falso({ gemini: ids => geminiOk(ids), deepseek: () => assert.fail('no debía llamar a DeepSeek') });
  await P.preguntarPuntos(preguntas(20), { ...base, entorno: claves(1), fetcher: f });
  assert.deepEqual(f.llamadas.map(l => l.ids.length).sort((a, b) => a - b), [5, 15]);
});

test('una clave de Gemini muerta (401): pasa sola a la siguiente cuenta, sin tocar DeepSeek', async () => {
  const entorno = { ...claves(2), DEEPSEEK_API_KEY: 'ds' };
  const muerta = entorno.GEMINI_API_KEY;
  const f = falso({
    gemini: (ids, clave) => clave === muerta
      ? responder(401, { error: { code: 401, status: 'UNAUTHENTICATED', details: [{ reason: 'ACCOUNT_STATE_INVALID' }] } })
      : geminiOk(ids),
    deepseek: () => assert.fail('no debía llamar a DeepSeek'),
  });
  const avisos = [];
  const { respuestas } = await P.preguntarPuntos(preguntas(4), { ...base, entorno, fetcher: f, avisar: m => avisos.push(m) });
  assert.ok([...respuestas.values()].every(r => r.fuente === 'gemini'));
  assert.deepEqual(f.llamadas.map(l => l.clave), [muerta, entorno.GEMINI_API_KEY_2]);
  assert.ok(avisos.some(a => /clave 1 de 2 fue rechazada/.test(a)), avisos.join(' | '));
  assert.ok(!avisos.join(' ').includes(muerta), 'un aviso nunca lleva la clave');
});

test('todas las claves de Gemini muertas: los planos pasan solos a DeepSeek, en tandas de 4', async () => {
  const entorno = { ...claves(2), DEEPSEEK_API_KEY: 'ds' };
  const f = falso({ gemini: () => responder(401, { error: { code: 401 } }), deepseek: ids => deepseekOk(ids) });
  const { respuestas, gasto } = await P.preguntarPuntos(preguntas(6), { ...base, entorno, fetcher: f });
  assert.ok([...respuestas.values()].every(r => r.fuente === 'deepseek'));
  assert.equal(respuestas.get('p1').punto, 61);
  const aDeepseek = f.llamadas.filter(l => l.quien === 'deepseek');
  assert.deepEqual(aDeepseek.map(l => l.ids.length).sort(), [2, 4]);
  assert.equal(aDeepseek[0].clave, 'Bearer ds');
  // Pensando: sin `thinking` apagado, sin `response_format` y con sitio para pensar.
  assert.equal(aDeepseek[0].cuerpo.thinking, undefined);
  assert.equal(aDeepseek[0].cuerpo.response_format, undefined);
  assert.equal(aDeepseek[0].cuerpo.max_tokens, 16000);
  assert.equal(gasto.deepseek.entrada, 800); assert.equal(gasto.deepseek.salida, 6000); assert.equal(gasto.deepseek.pensamiento, 5600);
  // 800 de entrada a 0,30 y 6.000 de salida a 1,20 por millón
  assert.equal(gasto.usdEstimado, 0.00744);
});

test('Gemini contesta solo una parte: lo que falta lo contesta DeepSeek', async () => {
  const f = falso({ gemini: ids => geminiOk(ids.filter(id => id !== 'p2')), deepseek: ids => deepseekOk(ids) });
  const { respuestas } = await P.preguntarPuntos(preguntas(3), { ...base, entorno: { ...claves(1), DEEPSEEK_API_KEY: 'ds' }, fetcher: f });
  assert.deepEqual([...respuestas.entries()].map(([id, r]) => id + '=' + r.fuente).sort(), ['p1=gemini', 'p2=deepseek', 'p3=gemini']);
  assert.deepEqual(f.llamadas.filter(l => l.quien === 'deepseek').map(l => l.ids), [['p2']]);
});

test('Gemini sin cupo (429 que insiste) y DeepSeek que se queda en blanco una vez: se reintenta y contesta', async () => {
  const f = falso({
    gemini: () => responder(429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED' } }),
    deepseek: (ids, _c, n) => n === 1
      ? responder(200, { choices: [{ finish_reason: 'stop', message: { content: '' } }], usage: { prompt_tokens: 400, completion_tokens: 450 } })
      : deepseekOk(ids),
  });
  const avisos = [];
  const { respuestas } = await P.preguntarPuntos(preguntas(2), { ...base, entorno: { ...claves(1), DEEPSEEK_API_KEY: 'ds' }, fetcher: f, avisar: m => avisos.push(m) });
  assert.ok([...respuestas.values()].every(r => r.fuente === 'deepseek'));
  assert.ok(avisos.some(a => /se quedó en blanco/.test(a)));
}, { timeout: 30_000 });

test('fallan los dos: todo al centro, como hoy, y el montaje no revienta', async () => {
  const f = falso({ gemini: () => responder(500, 'caído'), deepseek: () => responder(402, { error: { message: 'Insufficient Balance' } }) });
  const avisos = [];
  const { respuestas } = await P.preguntarPuntos(preguntas(5), { ...base, entorno: { ...claves(1), DEEPSEEK_API_KEY: 'ds' }, fetcher: f, avisar: m => avisos.push(m) });
  assert.deepEqual([...respuestas.values()].map(r => r.punto + r.fuente), Array(5).fill('50centro'));
  assert.ok(avisos.some(a => /DeepSeek falló \(USAGE_LIMIT\)/.test(a)), avisos.join(' | '));
  // Sin saldo en DeepSeek no se insiste con la segunda tanda... salvo la que ya iba en marcha a la vez.
  assert.ok(f.llamadas.filter(l => l.quien === 'deepseek').length <= 2);
});

test('sin ninguna clave: todo al centro y se dice', async () => {
  const f = falso({ gemini: () => assert.fail('sin claves'), deepseek: () => assert.fail('sin claves') });
  const avisos = [];
  const { respuestas } = await P.preguntarPuntos(preguntas(2), { ...base, entorno: {}, fetcher: f, avisar: m => avisos.push(m) });
  assert.ok([...respuestas.values()].every(r => r.fuente === 'centro'));
  assert.ok(avisos.some(a => /no hay claves de Gemini/.test(a)) && avisos.some(a => /falta DEEPSEEK_API_KEY/.test(a)));
});

// ── todo junto, con su caché ──

test('los clips de un montaje: planos, preguntas juntas, y lo ya preguntado no se vuelve a preguntar', async () => {
  const v = tresPlanos('montaje.mp4', 1280, 720);
  const proyecto = fs.mkdtempSync(path.join(temp, 'proyecto-'));
  const analisis = { ancho: 1280, alto: 720, franjas: { recorte: null, motivo: 'sin franjas', muestras: [] } };
  const clips = [{ id: 'a', desde: 0, duracion: 1.5 }, { id: 'b', desde: 1.5, duracion: 1.5 }];
  const f = falso({ gemini: ids => geminiOk(ids, () => 25), deepseek: () => assert.fail('no debía llamar a DeepSeek') });
  const o = { formato: '9:16', entorno: claves(1), fetcher: f, esperaGeminiMs: 0 };
  const r1 = await P.encuadreDelProyecto(proyecto, v, analisis, clips, o);
  assert.equal(r1.deCache, 0);
  // El clip «a» tiene el corte de 1,0; el «b», el de 2,2 (0,7 desde su principio).
  assert.equal(r1.clips[0].planos.length, 2); assert.equal(r1.clips[1].planos.length, 2);
  assert.ok(Math.abs(r1.clips[1].planos[1].desde - 0.7) < 0.05);
  assert.ok(r1.clips.every(c => c.eje === 'x' && c.planos.every(p => p.punto === 25 && p.fuente === 'gemini')));
  assert.equal(f.llamadas.length, 1, 'los cuatro planos van en una sola llamada');
  const gasto = fs.readFileSync(P.rutaGasto(proyecto), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(gasto.length, 1); assert.equal(gasto[0].planos, 4); assert.deepEqual(gasto[0].porFuente, { gemini: 4, deepseek: 0, centro: 0 });

  const r2 = await P.encuadreDelProyecto(proyecto, v, analisis, clips, o);
  assert.equal(r2.deCache, 2); assert.equal(f.llamadas.length, 1, 'la segunda vez no pregunta');
  assert.deepEqual(r2.clips.map(c => c.planos), r1.clips.map(c => c.planos));
  // Otro formato es otra pregunta.
  const r3 = await P.encuadreDelProyecto(proyecto, v, analisis, clips, { ...o, formato: '1:1' });
  assert.equal(r3.deCache, 0);
});

test('lo que se quedó en el centro por un fallo NO se guarda: la próxima vez se vuelve a intentar', async () => {
  const v = tresPlanos('fallo.mp4', 1280, 720);
  const proyecto = fs.mkdtempSync(path.join(temp, 'proyecto-'));
  const analisis = { ancho: 1280, alto: 720, franjas: { recorte: null, motivo: '', muestras: [] } };
  const clips = [{ id: 'a', desde: 0, duracion: 1.5 }];
  const malo = falso({ gemini: () => responder(500, 'caído'), deepseek: () => responder(500, 'caído') });
  const r1 = await P.encuadreDelProyecto(proyecto, v, analisis, clips, { formato: '9:16', entorno: { ...claves(1), DEEPSEEK_API_KEY: 'ds' }, fetcher: malo, esperaGeminiMs: 0 });
  assert.ok(r1.clips[0].planos.every(p => p.fuente === 'centro' && p.punto === 50));
  const bueno = falso({ gemini: ids => geminiOk(ids), deepseek: () => assert.fail('no') });
  const r2 = await P.encuadreDelProyecto(proyecto, v, analisis, clips, { formato: '9:16', entorno: claves(1), fetcher: bueno, esperaGeminiMs: 0 });
  assert.equal(r2.deCache, 0);
  assert.ok(r2.clips[0].planos.every(p => p.fuente === 'gemini'));
});

test('misma forma de original y de vídeo: no se pregunta nada', async () => {
  const v = tresPlanos('igual.mp4', 1280, 720);
  const f = falso({ gemini: () => assert.fail('no'), deepseek: () => assert.fail('no') });
  const r = await P.encuadrarClips(v, { ancho: 1280, alto: 720, franjas: { recorte: null } }, [{ id: 'a', desde: 0, duracion: 2 }],
    { formato: '16:9', entorno: claves(1), fetcher: f });
  assert.equal(r.clips[0].eje, null);
  assert.deepEqual(r.clips[0].planos, [{ desde: 0, hasta: 2, punto: 50, fuente: 'centro' }]);
  assert.equal(f.llamadas.length, 0);
});

// ── del punto a la ventana ──

test('la ventana: centrada en el punto, sin salirse del recorte y con medidas pares', () => {
  const rec = { x: 0, y: 90, w: 1920, h: 906 };   // el vídeo real de la demo, sin franjas
  const v50 = P.ventanaDelPlano(50, 'x', rec, '9:16');
  assert.deepEqual(v50, { x: 706, y: 90, w: 508, h: 906 });
  assert.equal(P.ventanaDelPlano(0, 'x', rec, '9:16').x, 0);
  assert.equal(P.ventanaDelPlano(100, 'x', rec, '9:16').x, 1920 - 508);
  // Original vertical, vídeo horizontal: se mueve en y.
  const vy = P.ventanaDelPlano(30, 'y', { x: 0, y: 0, w: 1080, h: 1920 }, '16:9');
  assert.deepEqual(vy, { x: 0, y: 273, w: 1080, h: 606 });
  for (const v of [v50, vy]) assert.ok(v.w % 2 === 0 && v.h % 2 === 0);
});

test('la ventana se aparta de la marca si lo importante sigue lejos del borde; si no, manda la persona', () => {
  const rec = { x: 0, y: 90, w: 1920, h: 906 };
  const marca = { x: 1664, y: 122, w: 224, h: 128 };   // «AHORA VEREMOS», arriba a la derecha
  // punto 75 (x=1440): la ventana normal (1186-1694) pisa la marca; apartada (1156-1664) la cara queda a 224 px del borde.
  assert.equal(P.ventanaDelPlano(75, 'x', rec, '9:16', marca).x, 1156);
  // punto 90 (x=1728): la cara está debajo de la marca; apartarla la cortaría.
  assert.equal(P.ventanaDelPlano(90, 'x', rec, '9:16', marca).x, 1412);
  // Lejos de la marca no cambia nada.
  assert.equal(P.ventanaDelPlano(20, 'x', rec, '9:16', marca).x, P.ventanaDelPlano(20, 'x', rec, '9:16').x);
});

// ── con el vídeo real ──

test('el vídeo real de John: los 5 clips de la demo dan los mismos 15 planos', { skip: !fs.existsSync(VIDEO_REAL) && 'no está el vídeo real en este PC' }, async () => {
  // Los clips 03, 06, 07, 14 y 16 de «video-desde-enlace-711-2319», y los planos que salieron en la demo del 8-11-2026.
  const demo = {
    '03': [452.180, 2.333, [0, 1.087, 2.333]],
    '06': [607.840, 2.300, [0, 0.61, 1.46, 2.3]],
    '07': [422.780, 2.400, [0, 0.637, 2.4]],
    '14': [716.667, 1.967, [0, 0.666, 1.633, 1.967]],
    '16': [808.240, 3.667, [0, 1.06, 1.46, 2.577, 3.01, 3.667]],
  };
  for (const [n, [desde, duracion, bordes]] of Object.entries(demo)) {
    const planos = await P.detectarPlanos(VIDEO_REAL, { desde, duracion, recorte: { x: 0, y: 90, w: 1920, h: 906 } });
    const mios = [0, ...planos.map(p => p.hasta)];
    assert.equal(mios.length, bordes.length, `clip ${n}: ${JSON.stringify(planos)}`);
    mios.forEach((b, i) => assert.ok(Math.abs(b - bordes[i]) < 0.05, `clip ${n}: ${mios} frente a ${bordes}`));
  }
});
