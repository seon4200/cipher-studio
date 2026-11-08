/**
 * ESTILOS NARRATIVOS · fase 1, la ficha del estilo de un canal.
 *
 *   node --test tests/estilos.cjs
 *   npm run test:estilos
 *
 * QUE CLAVA. Que el texto salga de los subtitulos con sus tiempos, que las medidas salgan de
 * esos tiempos, que la ficha no copie al canal (7 palabras seguidas), y sobre todo que al
 * terminar --bien, mal o cancelado-- no quede en disco ni un texto ni un audio del canal.
 *
 * NO TOCA LA RED. yt-dlp y la IA son falsos: escriben lo que escribirian los de verdad.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'estilos-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({ entryPoints: [path.resolve(__dirname, '..', entrada)],
    bundle: true, platform: 'node', format: 'cjs', outfile: salida, external: ['electron'] });
  return require(salida);
}
function carpeta() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'estilos-ud-')); tmps.push(d); return d; }
process.on('exit', () => { for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} } });

const E = compila('src/main/estilos.ts');

// ── La entrada ──────────────────────────────────────────────────────────────────────────
test('entrada: saca los enlaces sin repetir y sin la puntuacion pegada', () => {
  assert.deepStrictEqual(E.enlacesDe('mira https://youtu.be/abc, y https://youtu.be/abc\nhttps://www.youtube.com/@Canal.'),
    ['https://youtu.be/abc', 'https://www.youtube.com/@Canal']);
});

test('entrada: distingue un canal de un video suyo', () => {
  for (const c of ['https://www.youtube.com/@QuantumFracture', 'https://www.youtube.com/@QuantumFracture/videos',
    'https://youtube.com/channel/UC123', 'https://www.youtube.com/c/Algo', 'https://m.youtube.com/@x'])
    assert.ok(E.esCanal(c), c);
  for (const v of ['https://www.youtube.com/watch?v=abc', 'https://youtu.be/abc', 'https://www.youtube.com/shorts/abc',
    'https://www.tiktok.com/@x', 'no es enlace'])
    assert.ok(!E.esCanal(v), v);
});

test('entrada: la lista del canal es su pestaña Videos, sin directos ni cortos', () => {
  assert.strictEqual(E.listaDeCanal('https://www.youtube.com/@QuantumFracture/shorts'), 'https://www.youtube.com/@QuantumFracture/videos');
  assert.strictEqual(E.listaDeCanal('https://youtube.com/channel/UC123'), 'https://www.youtube.com/channel/UC123/videos');
});

test('lista: lee lo que imprime yt-dlp, con NA y con | dentro del titulo', () => {
  const l = E.parsearLista('eLpXKTgEEbE|803|1100000|QuantumFracture|La Velocidad | MAYOR\nQIMtSZ575To|781|NA|QuantumFracture|Sin vistas\nbasura\n');
  assert.strictEqual(l.length, 2);
  assert.strictEqual(l[0].titulo, 'La Velocidad | MAYOR');
  assert.strictEqual(l[0].url, 'https://www.youtube.com/watch?v=eLpXKTgEEbE');
  assert.strictEqual(l[1].vistas, null);
});

test('lista: marca los 10 mas vistos de 3 min o mas, y los cortos salen sin marcar y con motivo', () => {
  const lista = [];
  for (let i = 0; i < 14; i++) lista.push({ id: 'v' + String(i).padStart(6, '0'), url: 'u' + i, titulo: 't' + i, segundos: 600, vistas: i * 1000 });
  lista.push({ id: 'corto00', url: 'c', titulo: 'corto', segundos: 67, vistas: 9e9 });
  const e = E.elegirVideos(lista);
  const marcados = e.filter(v => v.marcado).map(v => v.titulo);
  assert.strictEqual(marcados.length, 10);
  assert.ok(!marcados.includes('t0') && !marcados.includes('t3'), 'los menos vistos se quedan fuera');
  const corto = e.find(v => v.titulo === 'corto');
  assert.strictEqual(corto.marcado, false, 'un corto no entra aunque sea el mas visto');
  assert.match(corto.motivo, /menos de 3 min/);
});

// ── El texto, con sus tiempos ───────────────────────────────────────────────────────────
const json3Auto = { events: [
  { tStartMs: 0, dDurationMs: 708920 },
  { tStartMs: 0, segs: [{ utf8: 'Volvemos' }, { utf8: ' a', tOffsetMs: 840 }, { utf8: ' la', tOffsetMs: 920 }, { utf8: ' luna.', tOffsetMs: 1040 }] },
  { tStartMs: 3270, aAppend: 1, segs: [{ utf8: '\n' }] },
  { tStartMs: 3280, segs: [{ utf8: '[Música]' }, { utf8: ' ¿Por', tOffsetMs: 200 }, { utf8: ' qué?', tOffsetMs: 400 }] },
] };

test('texto: los automaticos dan el ms de cada palabra, y [Música] no la dijo nadie', () => {
  const p = E.palabrasDeJson3(json3Auto);
  assert.deepStrictEqual(p.map(x => x.t), ['Volvemos', 'a', 'la', 'luna.', '¿Por', 'qué?']);
  assert.deepStrictEqual(p.map(x => x.ms), [0, 840, 920, 1040, 3480, 3680]);
});

test('texto: los escritos a mano reparten las palabras dentro de su linea', () => {
  const p = E.palabrasDeJson3({ events: [{ tStartMs: 1000, dDurationMs: 4000, segs: [{ utf8: 'uno dos tres cuatro' }] }] });
  assert.deepStrictEqual(p.map(x => x.ms), [1000, 2000, 3000, 4000]);
});

test('texto: Whisper con y sin palabras sueltas', () => {
  assert.deepStrictEqual(E.palabrasDeWhisper({ segments: [{ words: [{ word: ' Hola', start: 0.5 }, { word: ' mundo', start: 1 }] }] }).map(x => x.ms), [500, 1000]);
  assert.deepStrictEqual(E.palabrasDeWhisper({ segments: [{ start: 2, end: 4, text: ' a b' }] }).map(x => x.ms), [2000, 3000]);
});

function palabrasCada(ms, texto, salto = {}) {
  let t = 0;
  return texto.split(' ').map((w, i) => { t += (salto[i] || ms); return { t: w, ms: t }; });
}

test('medidas: palabras por minuto y pausas salen de los tiempos', () => {
  // 61 palabras, una cada 0,5 s => 30 s => 120 ppm; dos saltos de 1,2 s son dos pausas.
  const texto = Array.from({ length: 61 }, (_, i) => i % 10 === 9 ? 'fin.' : 'palabra').join(' ');
  const p = palabrasCada(500, texto, { 20: 1200, 40: 1200 });
  const m = E.medir(p);
  assert.strictEqual(m.palabras, 61);
  assert.ok(m.ppm >= 110 && m.ppm <= 120, 'ppm ' + m.ppm);
  assert.ok(m.pausasPorMinuto > 3.5 && m.pausasPorMinuto < 4.5, 'pausas ' + m.pausasPorMinuto);
  assert.strictEqual(m.palabrasPorFrase, 10);
  assert.strictEqual(m.puntuado, true);
});

test('medidas: preguntas y «tú» se cuentan; sin puntos no se inventa el largo de frase', () => {
  const con = E.medir(palabrasCada(300, '¿Tú lo sabías? Te lo cuento. ¿Y tú? Yo no.'));
  assert.strictEqual(con.preguntasPorCien, 50);
  assert.ok(con.preguntasPorMinuto > 0, 'las preguntas por minuto ya van calculadas');
  assert.ok(con.segundaPersonaPorCien > 20);
  const sin = E.medir(palabrasCada(300, Array(120).fill('palabra').join(' ')));
  assert.strictEqual(sin.puntuado, false);
  assert.strictEqual(sin.palabrasPorFrase, null);
  assert.strictEqual(sin.preguntasPorCien, null);
});

test('gancho: solo lo dicho en los primeros 15 s', () => {
  const p = [{ t: 'Uno', ms: 1000 }, { t: 'dos.', ms: 14000 }, { t: 'Fuera', ms: 16000 }];
  assert.strictEqual(E.ganchoDe(p), 'Uno dos.');
});

test('recortar: un video largo conserva principio y final', () => {
  const t = Array.from({ length: 5000 }, (_, i) => 'p' + i).join(' ');
  const r = E.recortar(t, 4000);
  assert.ok(r.startsWith('p0 p1') && r.endsWith('p4999') && r.includes('[…]'));
  assert.strictEqual(E.recortar('corto de verdad', 4000), 'corto de verdad');
});

// ── Que la ficha no copie ───────────────────────────────────────────────────────────────
const CANAL = 'Hoy vamos a descubrir por qué el cielo es azul de verdad y qué tiene que ver con la luz del sol.';

test('copia: siete palabras seguidas del canal se cazan, sin contar tildes, mayusculas ni signos', () => {
  const h = E.huellasDe([CANAL]);
  const t = E.trozosCopiados('Abre así: «Por que el CIELO es azul, de verdad», luego sigue.', h);
  assert.deepStrictEqual(t, ['por que el cielo es azul de verdad']);
});

test('copia: seis palabras no son copia, y el trozo largo sale entero una sola vez', () => {
  const h = E.huellasDe([CANAL]);
  assert.deepStrictEqual(E.trozosCopiados('el cielo es azul de verdad', h), []);
  assert.strictEqual(E.trozosCopiados('vamos a descubrir por qué el cielo es azul de verdad y', h).length, 1);
});

function fichaBuena(extra = '') {
  return {
    forma: { gancho: 'Abre con una pregunta que nadie sabe responder.', estructura: 'Tres bloques con un giro.', ritmo: 'Frases cortas.',
      tono: 'Cercano y curioso.', puentes: 'Cierra cada bloque con una pregunta.', espectador: 'Le habla de tú.', cierre: 'Termina con una idea abierta.' },
    puntosFuertes: ['Analogías caseras.'], temas: ['Física cotidiana.'], tipoDeInformacion: ['Cifras redondeadas.'],
    ticsQueNoSeCopian: ['Hola, curiosos'],
    bloquePrompt: (extra + ' ' + Array(70).fill('instrucción').join(' ')).trim()
  };
}

test('copia: las muletillas no se vigilan (estan para prohibirlas) y el bloque si', () => {
  const f = fichaBuena();
  f.ticsQueNoSeCopian = ['vamos a descubrir por qué el cielo es azul'];
  const vig = E.textoVigilado(f).join(' ');
  assert.ok(!vig.includes('vamos a descubrir'));
  assert.ok(vig.includes('instrucción'));
});

test('copia: quitarCopias quita solo la frase que copia', () => {
  const h = E.huellasDe([CANAL]);
  const f = fichaBuena();
  f.forma.gancho = 'Abre fuerte. Di que vamos a descubrir por qué el cielo es azul. Luego calla.';
  const q = E.quitarCopias(f, h);
  assert.strictEqual(q.ficha.forma.gancho, 'Abre fuerte. Luego calla.');
  assert.strictEqual(q.quitadas, 1);
});

// ── La ficha que devuelve la IA ─────────────────────────────────────────────────────────
test('ficha: se lee aunque venga con ```json, y sin bloque para el guionista no vale', () => {
  const ok = E.leerFicha('```json\n' + JSON.stringify(fichaBuena()) + '\n```');
  assert.ok(ok.ficha, ok.error);
  assert.strictEqual(ok.ficha.ticsQueNoSeCopian[0], 'Hola, curiosos');
  const sin = fichaBuena(); sin.bloquePrompt = 'corto';
  assert.match(E.leerFicha(JSON.stringify(sin)).error, /bloque/);
  assert.match(E.leerFicha('no hay json').error, /JSON/);
});

test('prompt: lleva las reglas que no se tocan y las medidas de cada video', () => {
  const m = E.medir(palabrasCada(300, '¿Tú lo sabías? Te lo cuento.'));
  const p = E.promptFicha('Canal X', [{ titulo: 'El vídeo uno', segundos: 707, vistas: 1276039, medidas: m, gancho: 'Volvemos a la luna.', texto: 'texto del vídeo' }]);
  for (const debe of ['DESCRIBE, NO CITES', '7 palabras seguidas', '22 palabras', 'no pide comentarios', 'Ningún dato inventado',
    'nunca «vosotros»', 'no da las gracias', 'tradúcelo a estas reglas', 'de 200 a 350 palabras', 'sin títulos, ni números de bloque', 'preguntas por minuto',
    'ticsQueNoSeCopian', '«El vídeo uno» · 12 min · 1,3 M vistas', 'Primeros 15 s: «Volvemos a la luna.»', 'texto del vídeo'])
    assert.ok(p.includes(debe), 'falta en el prompt: ' + debe);
});

// ── Donde se guarda ─────────────────────────────────────────────────────────────────────
function estiloDePrueba(id, actualizado) {
  return { version: 1, id, nombre: 'N ' + id, canal: 'C', creado: actualizado, actualizado, videos: [], medidas: E.mediaDe([]), ficha: fichaBuena(), modelo: { proveedor: 'deepseek' }, avisos: [] };
}

test('guardar: listar lo mas nuevo primero, renombrar, corregir y borrar', () => {
  const ud = carpeta();
  E.guardarEstilo(ud, estiloDePrueba('viejo-1', '2026-11-01T00:00:00.000Z'));
  E.guardarEstilo(ud, estiloDePrueba('nuevo-2', '2026-11-05T00:00:00.000Z'));
  assert.deepStrictEqual(E.listarEstilos(ud).map(e => e.id), ['nuevo-2', 'viejo-1']);
  const r = E.actualizarEstilo(ud, 'viejo-1', { nombre: '  Otro nombre ', ficha: { forma: { tono: 'Serio.' }, temas: ['Leyes', ''] } });
  assert.strictEqual(r.nombre, 'Otro nombre');
  assert.strictEqual(r.ficha.forma.tono, 'Serio.');
  assert.strictEqual(r.ficha.forma.gancho, fichaBuena().forma.gancho, 'lo que no se cambia se queda');
  assert.deepStrictEqual(r.ficha.temas, ['Leyes']);
  assert.ok(E.borrarEstilo(ud, 'nuevo-2'));
  assert.deepStrictEqual(E.listarEstilos(ud).map(e => e.id), ['viejo-1']);
});

// ── La receta (plan legal, fase 1, 07-11-2026) ──────────────────────────────────────────
test('receta: llega a la lista; una ficha sin ella, o con un valor que no existe, sale sin receta', () => {
  const ud = carpeta();
  const legal = estiloDePrueba('legal-1', '2026-11-07T00:00:00.000Z'); legal.ficha.receta = 'legal-actos';
  const rara = estiloDePrueba('rara-2', '2026-11-06T00:00:00.000Z'); rara.ficha.receta = 'otra-cosa';
  E.guardarEstilo(ud, legal); E.guardarEstilo(ud, rara); E.guardarEstilo(ud, estiloDePrueba('normal-3', '2026-11-05T00:00:00.000Z'));
  const l = E.listarEstilos(ud);
  assert.strictEqual(l.find(e => e.id === 'legal-1').receta, 'legal-actos');
  assert.ok(!('receta' in l.find(e => e.id === 'rara-2')));
  assert.ok(!('receta' in l.find(e => e.id === 'normal-3')), 'las fichas de siempre no cambian');
});

test('receta: guardar la ficha desde el editor (sin receta en los cambios) no la quita', () => {
  const ud = carpeta();
  const legal = estiloDePrueba('legal-1', '2026-11-07T00:00:00.000Z'); legal.ficha.receta = 'legal-actos';
  E.guardarEstilo(ud, legal);
  const r = E.actualizarEstilo(ud, 'legal-1', { nombre: 'Legal', ficha: { forma: legal.ficha.forma, bloquePrompt: 'Otro bloque.' } });
  assert.strictEqual(r.ficha.receta, 'legal-actos');
  assert.strictEqual(E.leerEstilo(ud, 'legal-1').ficha.receta, 'legal-actos', 'y queda en disco');
});

test('receta: el interruptor la pone y null la quita; un valor que no existe no cambia nada', () => {
  const ud = carpeta();
  E.guardarEstilo(ud, estiloDePrueba('f-1', '2026-11-07T00:00:00.000Z'));
  assert.strictEqual(E.actualizarEstilo(ud, 'f-1', { ficha: { receta: 'legal-actos' } }).ficha.receta, 'legal-actos');
  assert.strictEqual(E.actualizarEstilo(ud, 'f-1', { ficha: { receta: 'inventada' } }).ficha.receta, 'legal-actos');
  const sin = E.actualizarEstilo(ud, 'f-1', { ficha: { receta: null } });
  assert.ok(!('receta' in sin.ficha));
  assert.ok(!('receta' in E.listarEstilos(ud)[0]));
});

test('guardar: un id con ../ no sale de la carpeta de estilos', () => {
  const ud = carpeta();
  assert.strictEqual(E.leerEstilo(ud, '../../etc/passwd'), null);
  assert.strictEqual(E.borrarEstilo(ud, '..\\x'), false);
  assert.throws(() => E.guardarEstilo(ud, estiloDePrueba('../fuera', 'x')));
});

test('guardar: el id sale del nombre, sin tildes ni eñes, y con la hora', () => {
  assert.strictEqual(E.idDe('Señor Ñandú Físico', new Date(2026, 10, 5, 9, 8, 7)), 'senor-nandu-fisico-20261105090807');
});

test('barrer: lo que quedo de un cierre a medias se borra al arrancar', () => {
  const ud = carpeta();
  const t = path.join(E.carpetaDe(ud), '_trabajo', 'algo');
  fs.mkdirSync(t, { recursive: true });
  fs.writeFileSync(path.join(t, 'v0.es-orig.json3'), '{}');
  assert.strictEqual(E.barrerTrabajo(ud), 1);
  assert.deepStrictEqual(fs.readdirSync(path.join(E.carpetaDe(ud), '_trabajo')), []);
});

// ── El encadenado entero, con yt-dlp y la IA falsos ─────────────────────────────────────
const CENTINELA = 'esta frase centinela jamas debe quedar guardada en el disco';
function textoDelVideo(i) {
  const base = `Vídeo número ${i}. ¿Sabías que las estrellas mueren? Te lo explico paso a paso con calma. ` +
    'Primero mira el cielo de noche y cuenta lo que ves. Luego piensa en la distancia enorme que hay. ';
  return (i === 0 ? CENTINELA + '. ' : '') + base.repeat(4);
}

/** Un yt-dlp que escribe lo que escribiria el de verdad. `sinSubs` son los videos que no traen. */
function ytFalso({ sinSubs = [], sinPuntos = [], visto = [] } = {}) {
  return async (args) => {
    visto.push(args);
    const url = args[args.length - 1];
    const i = Number(url.split('=').pop());
    const salida = args.includes('--print') ? `__INFO__Canal Falso|${600 + i}|${1000 * i}|Título real ${i}\n` : '';
    const plantilla = args[args.indexOf('-o') + 1];
    const idiomas = args.includes('--sub-langs') ? args[args.indexOf('--sub-langs') + 1] : '';
    if (idiomas.startsWith('es,') && args.includes('--write-subs') && !args.includes('--write-auto-subs') && sinPuntos.includes(i)) {
      // Los escritos a mano: una linea por evento, con puntos, sin tiempo por palabra.
      fs.writeFileSync(plantilla.replace('%(ext)s', 'es.json3'), JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 60000, segs: [{ utf8: textoDelVideo(i) }] }] }));
    }
    if (idiomas === '.*-orig' && !sinSubs.includes(i)) {
      const crudo = sinPuntos.includes(i) ? textoDelVideo(i).toLowerCase().replace(/[.,¿?]/g, '') : textoDelVideo(i);
      const palabras = crudo.split(' ').filter(Boolean);
      const segs = palabras.map((w, k) => ({ utf8: (k ? ' ' : '') + w, tOffsetMs: k * 350 }));
      fs.writeFileSync(plantilla.replace('%(ext)s', 'es-orig.json3'), JSON.stringify({ events: [{ tStartMs: 0, segs }] }));
    }
    if (args.includes('-f')) fs.writeFileSync(plantilla.replace('%(ext)s', 'm4a'), 'audio');
    return { codigo: 0, salida, errores: '' };
  };
}

function iaFalsa(respuestas, pedidos = []) {
  return async (sistema, prompt) => {
    pedidos.push(prompt);
    const r = respuestas[Math.min(pedidos.length - 1, respuestas.length - 1)];
    return { texto: typeof r === 'string' ? r : JSON.stringify(r), proveedor: 'deepseek', tokensEntrada: 1000, tokensSalida: 200 };
  };
}

const videos = n => Array.from({ length: n }, (_, i) => ({ id: 'id' + i, url: 'https://www.youtube.com/watch?v=' + i, titulo: 'T' + i, segundos: null, vistas: null }));
const restos = ud => { try { return fs.readdirSync(path.join(E.carpetaDe(ud), '_trabajo')); } catch { return []; } };

test('crear: guarda la ficha, borra textos y audios, y no guarda ni una frase del canal', async () => {
  const ud = carpeta();
  const pedidos = [];
  const fases = [];
  const r = await E.crearEstilo({ userData: ud, nombre: 'Mi canal', videos: videos(6), ejecutar: ytFalso({ sinSubs: [5] }),
    control: new E.Control(), node: null, pedirIA: iaFalsa([fichaBuena()], pedidos),
    transcribir: async () => ({ segments: [{ start: 0, end: 30, text: textoDelVideo(5) }] }),
    avisar: p => fases.push(p.fase) });
  assert.ok(r.success, r.error);
  assert.deepStrictEqual(restos(ud), [], 'la carpeta de trabajo tiene que quedar vacía');
  const guardado = fs.readFileSync(path.join(E.carpetaDe(ud), r.estilo.id + '.json'), 'utf8');
  assert.ok(!guardado.includes('centinela'), 'el texto del canal no puede quedar en la ficha guardada');
  assert.ok(pedidos[0].includes('centinela'), 'pero la IA sí lo tuvo que leer');
  assert.strictEqual(r.estilo.canal, 'Canal Falso');
  assert.strictEqual(r.estilo.videos[2].titulo, 'Título real 2', 'el título y las vistas reales vienen de yt-dlp');
  assert.strictEqual(r.estilo.videos[5].texto, 'whisper', 'sin subtítulos, el audio pasa por Whisper');
  assert.strictEqual(r.estilo.videos[0].texto, 'subtitulos');
  assert.ok(fases.includes('ficha') && fases[fases.length - 1] === 'listo');
});

test('crear: si la ficha copia, se pide otra vez y queda limpia', async () => {
  const ud = carpeta();
  const pedidos = [];
  const copiona = fichaBuena('Abre así: ¿Sabías que las estrellas mueren? Te lo explico paso a paso.');
  const r = await E.crearEstilo({ userData: ud, nombre: 'x', videos: videos(5), ejecutar: ytFalso(), control: new E.Control(), node: null,
    pedirIA: iaFalsa([copiona, fichaBuena('Abre con una pregunta sobre algo que el espectador da por hecho.')], pedidos) });
  assert.ok(r.success, r.error);
  assert.strictEqual(pedidos.length, 2);
  assert.match(pedidos[1], /copian palabra por palabra/);
  assert.ok(!r.estilo.ficha.bloquePrompt.includes('estrellas mueren'));
  assert.deepStrictEqual(r.estilo.avisos, []);
});

test('crear: si la IA insiste en copiar, se quitan esas frases y se avisa', async () => {
  const ud = carpeta();
  const copiona = fichaBuena('Abre así. ¿Sabías que las estrellas mueren? Te lo explico paso a paso con calma.');
  const r = await E.crearEstilo({ userData: ud, nombre: 'x', videos: videos(5), ejecutar: ytFalso(), control: new E.Control(), node: null,
    pedirIA: iaFalsa([copiona, copiona]) });
  assert.ok(r.success, r.error);
  const h = E.huellasDe([textoDelVideo(1)]);
  assert.deepStrictEqual(E.textoVigilado(r.estilo.ficha).flatMap(t => E.trozosCopiados(t, h)), []);
  assert.match(r.estilo.avisos.join(' '), /Se quitaron/);
});

test('crear: con menos de 5 textos no hay ficha, no se llama a la IA y no queda nada', async () => {
  const ud = carpeta();
  const pedidos = [];
  const r = await E.crearEstilo({ userData: ud, nombre: 'x', videos: videos(6), ejecutar: ytFalso({ sinSubs: [0, 1] }),
    control: new E.Control(), node: null, pedirIA: iaFalsa([fichaBuena()], pedidos) });
  assert.ok(!r.success);
  assert.match(r.error, /Solo se pudo leer el texto de 4/);
  assert.strictEqual(pedidos.length, 0);
  assert.deepStrictEqual(restos(ud), []);
  assert.deepStrictEqual(E.listarEstilos(ud), []);
});

test('crear: cancelar a mitad no guarda nada y borra lo bajado', async () => {
  const ud = carpeta();
  const control = new E.Control();
  const yt = ytFalso();
  let llamadas = 0;
  const r = await E.crearEstilo({ userData: ud, nombre: 'x', videos: videos(6), control, node: null, pedirIA: iaFalsa([fichaBuena()]),
    ejecutar: async (a, c, p) => { if (++llamadas === 3) control.cancelar(); return yt(a, c, p); } });
  assert.ok(!r.success && r.cancelado);
  assert.deepStrictEqual(restos(ud), []);
  assert.deepStrictEqual(E.listarEstilos(ud), []);
});

test('crear: con menos de 5 videos ni se empieza', async () => {
  const r = await E.crearEstilo({ userData: carpeta(), nombre: 'x', videos: videos(4), ejecutar: ytFalso(), control: new E.Control(), node: null, pedirIA: iaFalsa([fichaBuena()]) });
  assert.match(r.error, /Hacen falta 5/);
});

test('yt-dlp: se pide primero solo el idioma original, y Node va si lo hay', async () => {
  const ud = carpeta();
  const visto = [];
  await E.crearEstilo({ userData: ud, nombre: 'x', videos: videos(5), ejecutar: ytFalso({ visto }), control: new E.Control(),
    node: 'C:\\node.exe', pedirIA: iaFalsa([fichaBuena()]) });
  const primera = visto[0];
  assert.strictEqual(primera[primera.indexOf('--sub-langs') + 1], '.*-orig', 'muchos idiomas a la vez dan 429');
  assert.ok(primera.includes('--skip-download'), 'para el texto no se baja el vídeo');
  assert.strictEqual(primera[primera.indexOf('--js-runtimes') + 1], 'node:C:\\node.exe');
});

test('medidas: tiempos de los automaticos y puntuacion de los escritos a mano', () => {
  const sin = palabrasCada(500, Array(120).fill('palabra').join(' '));
  const con = palabrasCada(300, '¿Tú lo sabías? Te lo cuento ahora mismo. Yo no.');
  const m = E.medirConTexto(sin, con);
  assert.strictEqual(m.ppm, E.medir(sin).ppm, 'el ritmo sale de los tiempos de los automaticos');
  assert.strictEqual(m.puntuado, true);
  assert.strictEqual(m.palabrasPorFrase, E.medir(con).palabrasPorFrase);
  assert.deepStrictEqual(E.medirConTexto(sin), E.medir(sin));
});

test('crear: si los automaticos llegan sin puntos, el texto sale de los escritos a mano', async () => {
  const ud = carpeta();
  const pedidos = [];
  const visto = [];
  const r = await E.crearEstilo({ userData: ud, nombre: 'x', videos: videos(5), ejecutar: ytFalso({ sinPuntos: [1], visto }), control: new E.Control(), node: null,
    pedirIA: iaFalsa([fichaBuena()], pedidos) });
  assert.ok(r.success, r.error);
  assert.ok(pedidos[0].includes('Vídeo número 1. ¿Sabías'), 'la IA lee el texto con puntos');
  assert.strictEqual(r.estilo.videos[1].medidas.puntuado, true);
  assert.strictEqual(visto.filter(a => a.includes('--write-subs') && !a.includes('--write-auto-subs')).length, 1,
    'solo se piden los escritos a mano del que llegó sin puntos');
  assert.deepStrictEqual(restos(ud), []);
});

test('entrada: un canal se lista; videos sueltos van tal cual; mezclar no se adivina', () => {
  assert.deepStrictEqual(E.entradaDe('https://www.youtube.com/@QuantumFracture'), { canal: 'https://www.youtube.com/@QuantumFracture' });
  const v = E.entradaDe('https://www.youtube.com/watch?v=U4EMQIN6Yoo https://youtu.be/eLpXKTgEEbE');
  assert.deepStrictEqual(v.videos.map(x => x.id), ['U4EMQIN6Yoo', 'eLpXKTgEEbE']);
  assert.match(E.entradaDe('https://www.youtube.com/@a https://youtu.be/x').error, /no las dos cosas/);
  assert.match(E.entradaDe('nada por aquí').error, /Pega el enlace/);
  assert.match(E.entradaDe(Array.from({ length: 11 }, (_, i) => 'https://youtu.be/v' + i).join(' ')).error, /Como mucho 10/);
});

// ── Desde una carpeta (06-11-2026): TikTok y Facebook, transcritos y guardados 5 dias ─────
const T = compila('src/shared/estilos-tipos.ts');

test('formato: corta si la mitad o más duran menos de 3 min; sin duraciones, larga', () => {
  assert.strictEqual(E.formatoDe([30, 45, 60, 50, 40]), 'corto');
  assert.strictEqual(E.formatoDe([600, 700, 30, 40, 900]), 'largo');
  assert.strictEqual(E.formatoDe([30, 40, 600, 700]), 'corto', 'empate: la mitad corta ya es corta');
  assert.strictEqual(E.formatoDe([null, undefined, 0]), 'largo');
});

test('formato: corta o larga solo dice de qué vídeos sale la ficha; ya no limita la duración del guion', () => {
  // John, 06-11-2026: «los estilos que copie no deben estar sujetos a tiempos».
  assert.strictEqual(T.estiloValePara, undefined);
  assert.strictEqual(T.PARA_QUE_DURACION, undefined);
});

test('prompt: la ficha larga sale como antes; la corta avisa y mide el gancho en 3 s', () => {
  const vids = [{ titulo: 'a', segundos: 40, vistas: null, medidas: E.medir([{ t: 'Hola.', ms: 0 }]), gancho: 'Hola', texto: 'Hola.' }];
  const larga = E.promptFicha('Canal', vids);
  assert.strictEqual(E.promptFicha('Canal', vids, 'largo'), larga);
  assert.ok(larga.includes('Primeros 15 s') && !larga.includes('CORTOS'));
  const corta = E.promptFicha('Canal', vids, 'corto');
  assert.ok(corta.includes('Son vídeos CORTOS') && corta.includes('de unos 40 s de media') && corta.includes('Primeros 3 s'));
});

test('carpeta: lista vídeos y audios, sin subcarpetas, sin vacíos y en orden de nombre', () => {
  const d = carpeta();
  for (const [n, c] of [['10-b.mp4', 'x'], ['2-a.MOV', 'x'], ['notas.txt', 'x'], ['vacio.mp4', ''], ['voz.m4a', 'x']]) fs.writeFileSync(path.join(d, n), c);
  fs.mkdirSync(path.join(d, 'sub.mp4'));
  assert.deepStrictEqual(E.archivosDeCarpeta(d).map(a => a.nombre), ['2-a.MOV', '10-b.mp4', 'voz.m4a']);
  assert.deepStrictEqual(E.archivosDeCarpeta(path.join(d, 'no-existe')), []);
});

/** Lo que devuelve Whisper de un video corto: una palabra cada 0,4 s, con sus tiempos. */
function whisperFalso(texto) {
  const ws = texto.split(' ').filter(Boolean);
  return { segments: [{ start: 0, end: Math.round(ws.length * 0.4), text: texto, words: ws.map((w, k) => ({ word: ' ' + w, start: k * 0.4 })) }] };
}
const textoCorto = i => (i === 0 ? CENTINELA + '. ' : '') +
  `¿Sabías que el vídeo ${i} empieza con una pregunta? Mira esto con atención porque cambia todo. Te lo cuento rápido y sin rodeos. ` +
  'Cada día haces lo mismo sin darte cuenta, y eso tiene un precio. Piensa en ello antes de dormir.';
const rutas = (d, n) => Array.from({ length: n }, (_, i) => path.join(d, `tiktok-${i}.mp4`));

test('carga: transcribe uno por uno, marca el que falla y el que no tiene voz, y lo guarda', async () => {
  const ud = carpeta(), d = carpeta();
  const fases = [];
  const r = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 7), control: new E.Control(),
    transcribir: async ruta => { const i = Number(ruta.match(/tiktok-(\d)/)[1]); return i === 3 ? null : i === 4 ? whisperFalso('Música. Sí.') : whisperFalso(textoCorto(i)); },
    avisar: p => fases.push(p.fase), ahora: () => new Date(2026, 10, 6, 21, 0, 0) });
  assert.ok(r.success, r.error);
  assert.strictEqual(r.lote.id, 'carga-20261106210000');
  assert.strictEqual(r.lote.videos.length, 7);
  assert.strictEqual(r.lote.videos[3].error, 'Whisper no pudo transcribirlo');
  assert.match(r.lote.videos[4].error, /casi no se oye voz/);
  assert.ok(r.lote.videos[0].texto.includes('centinela') && r.lote.videos[0].segundos > 10);
  assert.strictEqual(r.lote.seBorra, new Date(Date.parse(new Date(2026, 10, 6, 21).toISOString()) + 5 * 86400000).toISOString());
  assert.deepStrictEqual(E.listarLotes(ud).map(l => [l.videos, l.validos]), [[7, 5]]);
  assert.ok(fases.includes('texto') && fases[fases.length - 1] === 'listo');
  // Lo que ve la pantalla no lleva los tiempos de cada palabra; el fichero, sí.
  assert.ok(!JSON.stringify(r.lote).includes('"ms"'));
  assert.ok(fs.readFileSync(path.join(E.carpetaCargas(ud), r.lote.id + '.json'), 'utf8').includes('"ms"'));
});

test('carga: con menos de 5 o más de 10 no empieza, y cancelar no deja nada', async () => {
  const ud = carpeta(), d = carpeta();
  const pocos = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 4), control: new E.Control(), transcribir: async () => whisperFalso(textoCorto(1)) });
  assert.ok(!pocos.success && /de 5 a 10/.test(pocos.error));
  const muchos = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 11), control: new E.Control(), transcribir: async () => whisperFalso(textoCorto(1)) });
  assert.ok(!muchos.success);
  const control = new E.Control();
  const r = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 6), control,
    transcribir: async ruta => { if (ruta.includes('tiktok-2')) control.cancelar(); return whisperFalso(textoCorto(1)); } });
  assert.ok(r.cancelado);
  assert.deepStrictEqual(E.listarLotes(ud), []);
});

test('carga: corregir cambia el texto sin tocar los tiempos, y descartar se puede deshacer', async () => {
  const ud = carpeta(), d = carpeta();
  const r = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 5), control: new E.Control(), transcribir: async ruta => whisperFalso(textoCorto(Number(ruta.match(/tiktok-(\d)/)[1]))) });
  const ruta0 = r.lote.videos[0].ruta, ruta1 = r.lote.videos[1].ruta;
  let l = E.corregirLote(ud, r.lote.id, [{ ruta: ruta0, texto: 'Texto   corregido a mano.\nOtra línea.' }, { ruta: ruta1, descartado: true }]);
  assert.strictEqual(l.videos[0].texto, 'Texto corregido a mano. Otra línea.');
  assert.ok(l.videos[0].corregido && l.videos[1].descartado);
  // El mismo texto que dijo Whisper no cuenta como corrección.
  l = E.corregirLote(ud, r.lote.id, [{ ruta: ruta0, texto: r.lote.videos[0].texto }, { ruta: ruta1, descartado: false }]);
  assert.ok(!l.videos[0].corregido && !l.videos[1].descartado);
  assert.strictEqual(E.corregirLote(ud, '../fuera', []), null);
  assert.strictEqual(E.leerLote(ud, '../fuera'), null);
  assert.strictEqual(E.borrarLote(ud, '../fuera'), false);
});

test('barrido: a los 5 días se borra por la fecha de dentro, no por la del disco', async () => {
  const ud = carpeta(), d = carpeta();
  const hace = dias => () => new Date(Date.UTC(2026, 10, 10, 12) - dias * 86400000);
  const viejo = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 5), control: new E.Control(), transcribir: async () => whisperFalso(textoCorto(1)), ahora: hace(6) });
  const nuevo = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 5), control: new E.Control(), transcribir: async () => whisperFalso(textoCorto(1)), ahora: hace(4) });
  // Corregir el viejo reescribe el fichero hoy: no le alarga la vida.
  E.corregirLote(ud, viejo.lote.id, [{ ruta: viejo.lote.videos[0].ruta, descartado: true }]);
  fs.writeFileSync(path.join(E.carpetaCargas(ud), 'carga-20260101000000.json.tmp'), '{');
  assert.strictEqual(E.barrerCargas(ud, new Date(Date.UTC(2026, 10, 10, 12))), 2);
  assert.deepStrictEqual(E.listarLotes(ud).map(l => l.id), [nuevo.lote.id]);
  assert.strictEqual(E.barrerCargas(carpeta()), 0, 'sin carpeta de cargas no pasa nada');
});

test('ficha desde la carpeta: corta, con el texto corregido, sin el descartado, y la carga se queda', async () => {
  const ud = carpeta(), d = carpeta();
  const r = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 7), control: new E.Control(), transcribir: async ruta => whisperFalso(textoCorto(Number(ruta.match(/tiktok-(\d)/)[1]))) });
  E.corregirLote(ud, r.lote.id, [{ ruta: r.lote.videos[1].ruta, texto: 'Esto lo corrigió John a mano para que se entienda mejor. ' + textoCorto(1) },
    { ruta: r.lote.videos[6].ruta, descartado: true }]);
  const pedidos = [];
  const c = await E.crearEstiloDesdeLote({ userData: ud, idLote: r.lote.id, nombre: 'Mi TikTok', pedirIA: iaFalsa([fichaBuena()], pedidos), control: new E.Control() });
  assert.ok(c.success, c.error);
  assert.strictEqual(c.estilo.formato, 'corto');
  assert.strictEqual(c.estilo.videos.length, 6);
  assert.strictEqual(c.estilo.videos[0].titulo, 'tiktok-0');
  assert.ok(pedidos[0].includes('Son vídeos CORTOS') && pedidos[0].includes('Primeros 3 s'));
  assert.ok(pedidos[0].includes('Esto lo corrigió John a mano'));
  assert.ok(!pedidos[0].includes('vídeo 6 empieza'), 'el descartado no llega a la IA');
  // El gancho corregido: las palabras que caben en 3 s según Whisper, del texto corregido.
  assert.ok(pedidos[0].includes('Primeros 3 s: «Esto lo corrigió John a mano para que»'));
  const guardado = fs.readFileSync(path.join(E.carpetaDe(ud), c.estilo.id + '.json'), 'utf8');
  assert.ok(!guardado.includes('centinela'), 'la ficha no guarda el texto del canal');
  assert.ok(E.leerLote(ud, r.lote.id), 'la carga vive sus 5 días');
  assert.strictEqual(E.listarEstilos(ud)[0].formato, 'corto');
});

test('ficha desde la carpeta: con menos de 5 útiles no llama a la IA', async () => {
  const ud = carpeta(), d = carpeta();
  const r = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 5), control: new E.Control(), transcribir: async () => whisperFalso(textoCorto(2)) });
  E.corregirLote(ud, r.lote.id, [{ ruta: r.lote.videos[0].ruta, descartado: true }]);
  const pedidos = [];
  const c = await E.crearEstiloDesdeLote({ userData: ud, idLote: r.lote.id, nombre: 'x', pedirIA: iaFalsa([fichaBuena()], pedidos), control: new E.Control() });
  assert.ok(!c.success && /Hacen falta 5/.test(c.error));
  assert.strictEqual(pedidos.length, 0);
  const sin = await E.crearEstiloDesdeLote({ userData: ud, idLote: 'carga-20200101000000', nombre: 'x', pedirIA: iaFalsa([fichaBuena()]), control: new E.Control() });
  assert.ok(!sin.success && /5 días/.test(sin.error));
});

test('enlaces de YouTube: siguen saliendo largas, y una ficha vieja sin formato se lista como larga', async () => {
  const ud = carpeta();
  const r = await E.crearEstilo({ userData: ud, nombre: 'Largo', videos: videos(5), ejecutar: ytFalso(), control: new E.Control(), node: null, pedirIA: iaFalsa([fichaBuena()]) });
  assert.ok(r.success, r.error);
  assert.strictEqual(r.estilo.formato, 'largo');
  const ruta = path.join(E.carpetaDe(ud), r.estilo.id + '.json');
  const viejo = JSON.parse(fs.readFileSync(ruta, 'utf8')); delete viejo.formato;
  fs.writeFileSync(ruta, JSON.stringify(viejo));
  assert.strictEqual(E.listarEstilos(ud)[0].formato, 'largo');
});

// ── La corrección automática de Whisper en la carpeta (06-11-2026) ─────────────────────────
const conError = i => `Como que sus denazaré dijo en el vídeo ${i}, de qué le sirve al hombre ganar el mundo entero. ` + textoCorto(i);
const corregirFalso = (vistos = []) => async texto => { vistos.push(texto); return { texto: texto.replace('que sus denazaré dijo', 'Jesús de Nazaret dijo'), cambios: 3 }; };

test('corrección: arregla lo que Whisper oyó mal antes de revisar, y la ficha lee lo arreglado', async () => {
  const ud = carpeta(), d = carpeta();
  const vistos = [], fases = [];
  const r = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 5), control: new E.Control(),
    transcribir: async ruta => whisperFalso(conError(Number(ruta.match(/tiktok-(\d)/)[1]))), corregir: corregirFalso(vistos),
    avisar: p => fases.push(p.detalle || '') });
  assert.ok(r.success, r.error);
  assert.strictEqual(vistos.length, 5);
  const v = r.lote.videos[0];
  assert.ok(v.texto.includes('Jesús de Nazaret dijo') && !v.texto.includes('denazaré'));
  assert.strictEqual(v.corregidoPorIA, 3);
  assert.strictEqual(v.corregido, false, 'lo de la IA no cuenta como corrección de John');
  assert.ok(fases.some(f => /se corrige lo que Whisper oyó mal/.test(f)));
  // Lo que John revisa parte de lo corregido: guardar ese mismo texto no es una corrección suya.
  const l = E.corregirLote(ud, r.lote.id, [{ ruta: v.ruta, texto: v.texto }]);
  assert.strictEqual(l.videos[0].corregido, false);
  const pedidos = [];
  const c = await E.crearEstiloDesdeLote({ userData: ud, idLote: r.lote.id, nombre: 'x', pedirIA: iaFalsa([fichaBuena()], pedidos), control: new E.Control() });
  assert.ok(c.success, c.error);
  assert.ok(pedidos[0].includes('Jesús de Nazaret dijo') && !pedidos[0].includes('denazaré'));
});

test('corrección: lo que corrige John manda sobre lo de la IA', async () => {
  const ud = carpeta(), d = carpeta();
  const r = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 5), control: new E.Control(),
    transcribir: async ruta => whisperFalso(conError(Number(ruta.match(/tiktok-(\d)/)[1]))), corregir: corregirFalso() });
  const v = r.lote.videos[1];
  const l = E.corregirLote(ud, r.lote.id, [{ ruta: v.ruta, texto: 'Lo escribió John así, con sus propias palabras y sin ningún error de oído. ' + textoCorto(1) }]);
  assert.ok(l.videos[1].corregido && l.videos[1].texto.startsWith('Lo escribió John'));
  assert.strictEqual(l.videos[1].corregidoPorIA, 3, 'la cuenta de la IA se conserva');
});

test('corrección: si falla, no responde o no cambia nada, se queda el texto de Whisper y la carga sigue', async () => {
  for (const corregir of [async () => { throw new Error('DeepSeek 401'); }, async () => null, async t => ({ texto: t, cambios: 0 }), async () => ({ texto: '   ', cambios: 2 })]) {
    const ud = carpeta(), d = carpeta();
    const r = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 5), control: new E.Control(),
      transcribir: async () => whisperFalso(conError(1)), corregir });
    assert.ok(r.success, r.error);
    assert.ok(r.lote.videos.every(v => v.texto.includes('denazaré') && v.corregidoPorIA === 0));
  }
});

test('corrección: no se pide para un vídeo sin voz, y cancelar durante ella no guarda nada', async () => {
  const ud = carpeta(), d = carpeta();
  const vistos = [];
  const r = await E.transcribirLote({ userData: ud, carpeta: d, archivos: rutas(d, 5), control: new E.Control(),
    transcribir: async ruta => ruta.includes('tiktok-2') ? whisperFalso('Música. Sí.') : whisperFalso(conError(0)), corregir: corregirFalso(vistos) });
  assert.strictEqual(vistos.length, 4);
  assert.match(r.lote.videos[2].error, /casi no se oye voz/);
  const control = new E.Control();
  const c = await E.transcribirLote({ userData: carpeta(), carpeta: d, archivos: rutas(d, 5), control,
    transcribir: async () => whisperFalso(conError(1)), corregir: async t => { control.cancelar(); return { texto: t + ' x', cambios: 1 }; } });
  assert.ok(c.cancelado);
});

// ── La fórmula del formato no es una muletilla (06-11-2026) ────────────────────────────────
test('ficha: la fórmula que abre los vídeos y el bloque pide usar no se prohíbe; el saludo de marca sí', () => {
  const f = fichaBuena('Abre con la fórmula «¿Qué pasaría legalmente si…?» y luego di «imagina que» para meterlo en la escena. No digas «Suscríbete al canal».');
  f.ticsQueNoSeCopian = ['¿Qué pasaría legalmente si...?', 'Imagina que...', 'Hoy, en ElCanal', 'Suscríbete al canal', 'Fijaos'];
  const cuerpos = Array.from({ length: 6 }, (_, i) => `¿Qué pasaría legalmente si te pasa la cosa número ${i}? Imagina que sales a la calle. Hoy, en ElCanal, lo vemos. ` + 'relleno '.repeat(40) + 'Suscríbete al canal.');
  const avisos = [];
  const r = E.formulaFuera(f, cuerpos, avisos);
  assert.deepStrictEqual(r.ticsQueNoSeCopian, ['Hoy, en ElCanal', 'Suscríbete al canal', 'Fijaos']);
  assert.match(avisos[0], /fórmula del formato/);
  // Si no la dice al arrancar ni la mitad de los vídeos, no es la fórmula: se queda prohibida.
  const pocos = cuerpos.map((c, i) => i < 2 ? c : 'Otra forma de empezar distinta. ' + c.slice(60));
  assert.ok(E.formulaFuera(f, pocos).ticsQueNoSeCopian.some(t => t.startsWith('¿Qué pasaría')));
});

test('ficha: el prompt de la ficha pide no meter la fórmula entre las muletillas ni fijar el largo de frase', () => {
  const p = E.promptFicha('Canal', [{ titulo: 'a', segundos: 40, vistas: null, medidas: E.medir([{ t: 'Hola.', ms: 0 }]), gancho: 'Hola', texto: 'Hola.' }], 'corto');
  assert.ok(p.includes('NO metas aquí la fórmula del formato'));
  assert.ok(p.includes('No pidas un largo de frase ni una velocidad de habla'));
  assert.ok(p.includes('No pidas instituciones, leyes, cifras ni personajes concretos'));
});
