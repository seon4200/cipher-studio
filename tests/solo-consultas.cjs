'use strict';
// UN MONTAJE 100% STOCK TAMBIEN NECESITA AL DIRECTOR.
//
// El stock busca con las consultas que escribe el director, pero el director solo corria DENTRO
// de la pasada de visuales. Con la mezcla en stock 100 / visuales 0 no arrancaba nadie: el pase
// de stock esperaba ocho minutos unas consultas que no iban a llegar, se rendia, y el montaje
// terminaba con "Faltan 49,533 segundos de recursos compatibles. No se modificó el timeline."
//
// MEDIDO en un proyecto real del usuario: `materiales/stock` vacio, `availableFrames: 0`, cero
// recursos RECHAZADOS -- no es que los descartara, es que no habia ninguno -- y tres lineas en el
// registro diciendo "stock omitido: no hay escenas con consultas del director".
//
// `soloConsultas` dirige y para. Lo que se fija aqui es que para DE VERDAD (ni elige plantilla ni
// renderiza) y que deja las consultas donde el stock las busca.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, orquestador;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-consultas-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/orchestrator.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'o.cjs') });
  orquestador = require(path.join(temp, 'o.cjs')).directVisualsFromProject;
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

const escena = (id, i) => ({
  id, visualIntent: 'intención ' + i,
  visualProposal: { idea: 'i', visibleTarget: 'v', relation: 'literal', rationale: 'r',
    essentialElements: ['uno'], optionalDetails: [] },
  searchQueries: ['browser automation', 'office desk'],
  imageSearch: { kind: 'foto', queries: ['automated browser click', 'online form filling'], mustShow: 'una pantalla' },
  onScreenTitle: 'Título', onScreenLabels: ['UNO', 'DOS', 'TRES'], onScreenCaption: '',
  // El -1 significa "el original no trata esto" y tiene que conservarse.
  sourceStart: i === 0 ? 4.5 : -1,
});

/** Un proyecto minimo con dos frases, y un ChatGPT de mentira que devuelve una propuesta valida. */
async function montar() {
  const userDataPath = await fs.mkdtemp(path.join(temp, 'datos-'));
  const sourceProjectPath = path.join(userDataPath, 'projects', 'solo-stock');
  await fs.mkdir(sourceProjectPath, { recursive: true });
  const estado = { aiScript: 'Un guion de prueba.', aspectRatio: '9:16', newAudioSegments: [
    { id: 'c1', start: 0, end: 3, text: 'Alguien maneja el navegador.' },
    { id: 'c2', start: 3, end: 6, text: 'Y rellena un formulario.' },
  ] };
  await fs.writeFile(path.join(sourceProjectPath, 'project-state.json'), JSON.stringify(estado));
  const cuenta = { jev: 0 };
  const comun = {
    userDataPath, sourceProjectPath, providerId: 'chatgpt', modelId: 'gpt-test', verificarImagenes: false,
    jev: { select: async () => { cuenta.jev++; throw new Error('No debería elegir plantilla.'); } },
    siwc: {
      getState: async () => ({ activeProfileId: 'p1', profiles: [{ id: 'p1', connected: true, planUsageEnabled: true }] }),
      listModels: async () => [{ slug: 'gpt-test' }],
      propose: async () => ({ scenes: [escena('c1', 0), escena('c2', 1)] }),
    },
  };
  return { userDataPath, sourceProjectPath, comun, cuenta, estado };
}

test('soloConsultas: dirige, guarda las consultas y NO elige plantilla ni renderiza', async () => {
  const e = await montar();
  const r = await orquestador({ ...e.comun, soloConsultas: true });

  assert.equal(r.success, true);
  assert.equal(r.code, 'VISUALS_QUERIES_ONLY');
  assert.equal(r.directedClips, 2);
  assert.equal(r.visualsRendered, 0, 'soloConsultas no puede renderizar nada');
  assert.equal(e.cuenta.jev, 0, 'soloConsultas no puede elegir plantilla');
});

test('las consultas quedan donde el stock las busca, y sin colarse como visuales', async () => {
  const e = await montar();
  await orquestador({ ...e.comun, soloConsultas: true });
  const guardado = JSON.parse(await fs.readFile(path.join(e.sourceProjectPath, 'project-state.json'), 'utf8'));

  assert.equal(guardado.visualsSelections.length, 2);
  for (const s of guardado.visualsSelections) {
    assert.equal(s.selectionOrigin, 'consultas-del-director');
    assert.ok(s.searchQueries.length, 'sin consultas el stock no busca nada');
    assert.ok(s.imageSearch.queries.length);
    // SIN `renderPath` a proposito: `mix-project.ts` solo acepta una seleccion que traiga el clip
    // ya renderizado, asi que estas entradas no pueden colarse en el montaje como si fueran
    // visuales. Es lo que permite escribirlas a mitad de la pasada.
    assert.equal(s.renderPath, undefined);
  }
  assert.equal(guardado.aiScript, e.estado.aiScript, 'el guion no se toca');
});

test('sin soloConsultas NO se toma el atajo: la pasada sigue adelante', async () => {
  // Impide que `soloConsultas` se quede encendido por accidente y deje de renderizar visuales.
  //
  // No se comprueba que llame a Jev: en este banco de pruebas no hay biblioteca de plantillas
  // instalada, asi que la escena se queda sin candidatas y Jev no llega a preguntarse. Lo que sí
  // distingue los dos caminos es el codigo de salida.
  const e = await montar();
  const r = await orquestador({ ...e.comun }).catch(err => ({ code: String(err && err.code) }));
  assert.notEqual(r.code, 'VISUALS_QUERIES_ONLY',
    'sin la opción no puede devolver el atajo de solo-consultas');
});

// ── EL VIDEO ORIGINAL TAMBIEN NECESITA AL DIRECTOR ───────────────────────────────────────────
//
// `sourceMatches` dice, por escena, en que segundo del video original se habla de lo mismo. Lo
// decide el director, asi que se sabe en cuanto responde; pero se guardaba solo AL FINAL, junto a
// las selecciones renderizadas.
//
// Con la mezcla en visuales 0 -- por ejemplo original 30 / stock 70 -- el pase para en cuanto
// escribe las consultas y nunca llegaba a esa linea. Y sin emparejamiento, con un guion
// reescrito, el mezclador decide "el original no trata esto" y lo descarta: la fuente ORIGINAL se
// quedaba sin aportar nada, igual que le pasaba al stock.
test('soloConsultas guarda tambien los emparejamientos con el video original', async () => {
  const e = await montar();
  await orquestador({ ...e.comun, soloConsultas: true });
  const guardado = JSON.parse(await fs.readFile(path.join(e.sourceProjectPath, 'project-state.json'), 'utf8'));

  assert.ok(Array.isArray(guardado.sourceMatches), 'sin esto la fuente "original" no aporta nada');
  assert.deepEqual(guardado.sourceMatches, [{ sceneId: 'c1', sourceStart: 4.5 }, { sceneId: 'c2', sourceStart: -1 }]);
  // El -1 se CONSERVA: significa "el original no trata esto", y es lo que impide poner un clip
  // propio donde no viene a cuento.
  assert.equal(guardado.sourceMatches[1].sourceStart, -1);
});

// ── LAS IMÁGENES DE VISUALES TAMBIÉN VAN CON DEEPSEEK + RESERVA (política de John, 22-10) ────
//
// VISTO EN VIVO: el stock ya iba blindado, pero los visuales seguían verificando solo con el
// proveedor del director; con las claves de Gemini muertas, el preflight murió en 2 s con
// AUTH_FAILED y el pase quedó bloqueado al lado de un DeepSeek sano.

test('con DEEPSEEK_API_KEY, las imágenes las verifica DeepSeek con el director de reserva', async () => {
  const previa = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = 'clave-de-prueba';
  try {
    const e = await montar();
    const mensajes = [];
    await orquestador({ ...e.comun, soloConsultas: true, onProgress: p => mensajes.push(String(p?.message || '')) });
    assert.ok(mensajes.some(m => /las verifica DeepSeek \(reserva: ChatGPT\)/.test(m)),
      'tiene que decir quién mira las imágenes; dijo: ' + mensajes.join(' | '));
  } finally { if (previa !== undefined) process.env.DEEPSEEK_API_KEY = previa; else delete process.env.DEEPSEEK_API_KEY; }
});

test('sin DEEPSEEK_API_KEY todo sigue como siempre: verifica el proveedor del director', async () => {
  const previa = process.env.DEEPSEEK_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  try {
    const e = await montar();
    const mensajes = [];
    await orquestador({ ...e.comun, soloConsultas: true, onProgress: p => mensajes.push(String(p?.message || '')) });
    // Desde el interruptor de «quién mira las fotos» (04-11-2026) SI se nombra a DeepSeek: es
    // el elegido y hay que decir POR QUE no mira («falta DEEPSEEK_API_KEY»). Lo que no puede
    // pasar es lo de antes: que se diga que DeepSeek verifica cuando no puede.
    assert.ok(!mensajes.some(m => /las verifica DeepSeek/.test(m)), 'sin la clave no puede decir que verifica DeepSeek: ' + mensajes.join(' | '));
    assert.ok(mensajes.some(m => /las verifica el proveedor del director/.test(m)),
      'tiene que decir que verifica el proveedor del director: ' + mensajes.join(' | '));
  } finally { if (previa !== undefined) process.env.DEEPSEEK_API_KEY = previa; }
});

test('no pisa los emparejamientos de escenas que esta pasada no toca', async () => {
  const e = await montar();
  const p = path.join(e.sourceProjectPath, 'project-state.json');
  const antes = JSON.parse(await fs.readFile(p, 'utf8'));
  antes.sourceMatches = [{ sceneId: 'otra', sourceStart: 99 }, { sceneId: 'c1', sourceStart: 0 }];
  await fs.writeFile(p, JSON.stringify(antes));

  await orquestador({ ...e.comun, soloConsultas: true });
  const fin = JSON.parse(await fs.readFile(p, 'utf8'));
  const porId = Object.fromEntries(fin.sourceMatches.map(x => [x.sceneId, x.sourceStart]));
  assert.equal(porId.otra, 99, 'una escena ajena no puede perder su emparejamiento');
  assert.equal(porId.c1, 4.5, 'la que sí se dirigió ahora debe actualizarse');
});
