// EL ESTILO «TABLERO» DE VISUALES. Ver docs/ESTILO-TABLERO.md.
//
// Lo que se fija aquí:
//  · sin el campo, o con cualquier valor raro, el estilo es «plantillas»: lo de siempre no cambia;
//  · el título del director se parte en dos líneas sin dejar una palabra suelta;
//  · el dato bajo la foto son rótulos CORTOS, no descripciones;
//  · el motor deja un clip por pieza con EXACTAMENTE los fotogramas pedidos (el montaje rechaza
//    un clip cuya duración no cuadra), con foto, sin foto y con una foto que no existe.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

let temp, tablero;
before(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-tablero-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/tablero.ts')], bundle: true, platform: 'node',
    format: 'cjs', external: ['electron'], outfile: path.join(temp, 't.cjs') });
  tablero = require(path.join(temp, 't.cjs'));
});
after(() => { fs.rmSync(temp, { recursive: true, force: true }); });

test('sin elegir nada, el estilo es plantillas', () => {
  assert.equal(tablero.estiloDeVisuales(undefined), 'plantillas');
  assert.equal(tablero.estiloDeVisuales('mapa'), 'plantillas');
  assert.equal(tablero.estiloDeVisuales('tablero'), 'tablero');
});

test('el título se parte en dos líneas parejas', () => {
  assert.deepEqual(tablero.partirFrase('Keiko Fujimori, hija de Alberto Fujimori'), ['Keiko Fujimori, hija', 'de Alberto Fujimori']);
  assert.deepEqual(tablero.partirFrase('Esto ocurrió'), ['Esto ocurrió', '']);
  const [a, b] = tablero.partirFrase('El VLT reúne cuatro telescopios de ocho metros');
  assert.ok(a && b && Math.abs(a.length - b.length) < 12, a + ' / ' + b);
  assert.ok(!/ (de|el|la|y|a)$/.test(a), 'la primera línea no acaba en una palabra suelta: ' + a);
});

test('el dato son rótulos cortos y sin repetir', () => {
  assert.equal(tablero.datoDe(['FUJIMORI', '25 años', 'Fujimori']), 'FUJIMORI · 25 AÑOS');
  assert.equal(tablero.datoDe(['Título de la hipótesis principal', 'ANDES']), 'ANDES');
  assert.equal(tablero.datoDe([]), '');
});

test('el icono sale de la función más importante', () => {
  assert.equal(tablero.iconoDe({ meta: 'flag', sujeto: 'gavel' }), 'gavel');
  assert.equal(tablero.iconoDe({ opcion1: 'vote' }), 'vote');
  assert.equal(tablero.iconoDe(null), '');
});

test('el icono acompaña y no se repite en el vídeo', () => {
  const catalogo = new Set(['users', 'vote', 'shell', 'house', 'bell', 'church']), usados = new Map();
  const pide = (iconos, consultas) => tablero.iconoParaPieza({ iconos, consultas, usados, catalogo });
  assert.equal(pide({ sujeto: 'users' }, ['town people']), 'users', 'la primera vez, el del director');
  assert.equal(pide({ sujeto: 'users', meta: 'vote' }, []), 'vote', 'si el primero ya salió, el siguiente del director');
  assert.equal(pide({ sujeto: 'users' }, ['giant snail shells on a table']), 'shell', 'si todos salieron, uno del catálogo que nombre lo que se busca');
  assert.equal(pide({ sujeto: 'users' }, ['two houses in a small town']), 'house');
  assert.equal(pide({ sujeto: 'users' }, ['nothing that is an icon']), 'users', 'sin alternativa, se repite el del director antes que dejarla sin icono');
  assert.equal(pide({ sujeto: 'no-existe' }, []), '', 'un icono que no está en el catálogo no se usa');
  assert.equal(tablero.UMBRAL_FOTO_TABLERO, 6);
});

// El motor necesita el lienzo y los iconos de las plantillas instaladas; sin ellas no hay con qué probar.
function biblioteca() {
  const raiz = path.join(process.env.APPDATA || '', 'cipher-studio', 'visuals-library', 'versions');
  if (!fs.existsSync(raiz)) return null;
  const v = fs.readdirSync(raiz).filter(d => d.startsWith('templates-')).sort().reverse()
    .find(d => fs.existsSync(path.join(raiz, d, 'node_modules', '@napi-rs', 'canvas')));
  return v ? path.join(raiz, v) : null;
}
const ffmpeg = (() => { const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']); return r.status === 0 ? String(r.stdout).split(/\r?\n/)[0].trim() : null; })();

test('el motor deja un clip por pieza con los fotogramas exactos', { skip: !biblioteca() || !ffmpeg }, async () => {
  const foto = path.join(temp, 'foto.png'), foto2 = path.join(temp, 'foto2.png');
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=s=800x600', '-frames:v', '1', foto]);
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=600x800', '-frames:v', '1', foto2]);
  const piezas = [
    { id: 'local-scene-1', frames: 70, frase: ['Con foto', 'y con icono'], fotos: [foto], icono: 'gavel', dato: 'DATO · UNO' },
    { id: 'local-scene-2', frames: 41, frase: ['Sin foto', 'sale la nota'], fotos: [], icono: 'vote', dato: 'VOTOS' },
    { id: 'local-scene-3', frames: 95, frase: ['Dos fotos', ''], fotos: [foto, foto2], icono: 'icono-que-no-existe', dato: '' },
    { id: 'local-scene-4', frames: 63, frase: ['La foto se perdió', 'y no se rompe'], fotos: [path.join(temp, 'no-existe.jpg')], icono: '', dato: 'NADA' },
  ];
  const avisos = [];
  const r = await tablero.renderTablero({ piezas, carpeta: path.join(temp, 'intento'), templateRoot: biblioteca(), ffmpegPath: ffmpeg, alProgreso: m => avisos.push(m) });
  assert.equal(r.clips.length, 4);
  assert.deepEqual(r.clips.map(c => c.conFoto), [1, 0, 2, 0]);
  assert.equal(avisos.length, 4);
  for (const [i, c] of r.clips.entries()) {
    assert.match(c.sha256, /^[0-9a-f]{64}$/);
    assert.ok(fs.statSync(c.miniatura).size > 5000, 'hay miniatura');
    const salida = spawnSync(ffmpeg, ['-i', c.clipPath, '-map', '0:v', '-f', 'null', '-']).stderr.toString();
    const cuadros = Number((salida.match(/frame=\s*(\d+)/g) || []).pop().replace(/\D/g, ''));
    assert.equal(cuadros, piezas[i].frames, c.id + ' tiene los fotogramas pedidos');
    assert.match(salida, /1080x1920/);
  }
});

// ── LA PASADA ENTERA ─────────────────────────────────────────────────────────────────────────
//
// Director y Jev de mentira, biblioteca de plantillas de verdad (enlazada, en sólo lectura), sin
// red. Lo que se fija: con `visualsEstilo: 'tablero'` las selecciones acaban apuntando a los clips
// del tablero, con su huella y los MISMOS fotogramas; sin el campo, la pasada no cambia en nada.
let orquestador;
function prepararOrquestador() {
  if (orquestador) return orquestador;
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/orchestrator.ts')], bundle: true, platform: 'node',
    format: 'cjs', external: ['electron'], outfile: path.join(temp, 'o.cjs') });
  return orquestador = require(path.join(temp, 'o.cjs')).directVisualsFromProject;
}
const escena = (id, titulo) => ({
  id, visualIntent: 'intención de ' + id,
  visualProposal: { idea: 'i', visibleTarget: 'v', relation: 'literal', rationale: 'r', essentialElements: ['uno'], optionalDetails: [] },
  searchQueries: ['vote count', 'ballot box'], imageSearch: { kind: 'foto', queries: ['ballot box election'], mustShow: 'una urna' },
  onScreenTitle: titulo, onScreenLabels: ['VOTOS', 'EMPATE'], onScreenCaption: '', icons: { sujeto: 'vote' }, sourceStart: -1,
});
async function pasada(estilo) {
  const real = path.join(process.env.APPDATA, 'cipher-studio', 'visuals-library');
  const userDataPath = fs.mkdtempSync(path.join(temp, 'datos-')), lib = path.join(userDataPath, 'visuals-library');
  fs.mkdirSync(lib, { recursive: true });
  fs.copyFileSync(path.join(real, 'active-resources.json'), path.join(lib, 'active-resources.json'));
  fs.symlinkSync(path.join(real, 'versions'), path.join(lib, 'versions'), 'junction');
  const sourceProjectPath = path.join(userDataPath, 'projects', 'prueba');
  fs.mkdirSync(sourceProjectPath, { recursive: true });
  const estado = { aiScript: 'Un guion de prueba.', aspectRatio: '9:16', ...(estilo ? { visualsEstilo: estilo } : {}), newAudioSegments: [
    { id: 'c1', start: 0, end: 2.4, text: 'Hubo casi un empate.' },
    { id: 'c2', start: 2.4, end: 5.5, text: 'Los votantes apostaron por el mismo modelo.' },
    { id: 'c3', start: 5.5, end: 8, text: 'Y todo volvió a empezar.' },
  ] };
  fs.writeFileSync(path.join(sourceProjectPath, 'project-state.json'), JSON.stringify(estado));
  const avisos = [];
  const r = await prepararOrquestador()({
    userDataPath, sourceProjectPath, providerId: 'chatgpt', modelId: 'gpt-test', verificarImagenes: false, buscarFuera: false,
    onProgress: p => avisos.push(String(p && p.message || '')),
    // Una plantilla sin hueco de foto, para no depender de imágenes: R44 si está, o la primera.
    jev: { models: async () => ['jev-latest'], select: async (_p, candidatas) => ({ candidate: candidatas.find(c => c.id === 'R44') || candidatas[0], confidence: .9, providerRequestId: 'jev-prueba' }) },
    siwc: {
      getState: async () => ({ activeProfileId: 'p1', profiles: [{ id: 'p1', connected: true, planUsageEnabled: true }] }),
      listModels: async () => [{ slug: 'gpt-test' }],
      propose: async () => ({ scenes: [escena('c1', 'Casi un empate electoral'), escena('c2', 'Votantes apuestan por el modelo'), escena('c3', 'Todo vuelve a empezar')] }),
    },
  });
  const guardado = JSON.parse(fs.readFileSync(path.join(sourceProjectPath, 'project-state.json'), 'utf8'));
  // El enlace se quita ANTES de borrar la carpeta temporal: borrar a través de él tocaría la biblioteca real.
  fs.rmdirSync(path.join(lib, 'versions'));
  return { r, guardado, avisos };
}
const cuadrosDe = f => Number((spawnSync(ffmpeg, ['-i', f, '-map', '0:v', '-f', 'null', '-']).stderr.toString().match(/frame=\s*(\d+)/g) || ['0']).pop().replace(/\D/g, ''));

test('con estilo tablero, las selecciones apuntan a los clips del tablero', { skip: !biblioteca() || !ffmpeg, timeout: 240000 }, async () => {
  const { r, guardado, avisos } = await pasada('tablero');
  assert.equal(r.success, true, JSON.stringify(r).slice(0, 400) + ' | ' + avisos.slice(-6).join(' | '));
  const sel = guardado.visualsSelections.filter(s => s.renderPath);
  assert.equal(sel.length, 3, avisos.slice(-8).join(' | '));
  for (const s of sel) {
    assert.equal(s.estilo, 'tablero');
    assert.match(s.renderPath.replace(/\\/g, '/'), /clips-tablero\/c\d\.mp4$/);
    assert.ok(fs.existsSync(s.plantillaRenderPath), 'el clip de plantilla sigue ahí como vuelta atrás');
    assert.equal(cuadrosDe(s.renderPath), s.frames, s.sceneId + ': los fotogramas que espera el montaje');
    assert.equal(cuadrosDe(s.plantillaRenderPath), s.frames, s.sceneId + ': los mismos que el de plantilla');
    assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(s.renderPath)).digest('hex'), s.sha256);
  }
  assert.ok(avisos.some(m => /Tablero listo: 3 piezas/.test(m)), avisos.slice(-6).join(' | '));
});

test('sin el campo, la pasada sale con plantillas como siempre', { skip: !biblioteca() || !ffmpeg, timeout: 240000 }, async () => {
  const { r, guardado, avisos } = await pasada(null);
  assert.equal(r.success, true, String(r.error) + ' | ' + avisos.slice(-4).join(' | '));
  const sel = guardado.visualsSelections.filter(s => s.renderPath);
  assert.equal(sel.length, 3);
  for (const s of sel) {
    assert.equal(s.estilo, undefined);
    assert.equal(s.plantillaRenderPath, undefined);
    assert.match(s.renderPath.replace(/\\/g, '/'), /\/clips\/c\d\.mp4$/);
  }
  assert.ok(!avisos.some(m => /Tablero/.test(m)), 'no puede ni mencionar el tablero');
});
