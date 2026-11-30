/**
 * MOMENTOS CLAVE (Fase 1) · parseo, fundido, tramos con solape, validación,
 * cliente Claude falso y construcción de argumentos de yt-dlp.
 *
 *   node --test tests/momentos-clave.cjs
 *   npm run test:momentos
 *
 * NO TOCA LA RED, NO LLAMA A CLAUDE REAL NI DESCARGA VÍDEOS.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
function compila(entrada) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-test-'));
  tmps.push(tmp);
  const salida = path.join(tmp, 'm.cjs');
  require('esbuild').buildSync({
    entryPoints: [path.resolve(__dirname, '..', entrada)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: salida,
    external: ['electron'],
  });
  return require(salida);
}
process.on('exit', () => {
  for (const t of tmps) {
    try { fs.rmSync(t, { recursive: true, force: true }); } catch { /* noop */ }
  }
});

const M = compila('src/main/momentos-clave.ts');

// ── PARSEO DE SUBTÍTULOS (json3 y vtt) ───────────────────────────────────────────────
test('parsearSubtitulos: parsea json3 con segs, limpia saltos y convierte ms a segundos', () => {
  const json3 = JSON.stringify({
    events: [
      { tStartMs: 0, dDurationMs: 2500, segs: [{ utf8: 'Hola ' }, { utf8: 'mundo\n' }] },
      { tStartMs: 2500, dDurationMs: 1000, segs: [{ utf8: '   \n  ' }] }, // vacío: se descarta
      { tStartMs: 3600, dDurationMs: 3400, segs: [{ utf8: 'Esto cuesta ' }, { utf8: '$500 millones.' }] },
    ],
  });
  const bloques = M.parsearSubtitulos(json3, 'json3');
  assert.strictEqual(bloques.length, 2);
  assert.deepStrictEqual(bloques[0], { inicio: 0, fin: 2.5, texto: 'Hola mundo' });
  assert.deepStrictEqual(bloques[1], { inicio: 3.6, fin: 7, texto: 'Esto cuesta $500 millones.' });
});

test('parsearSubtitulos: parsea vtt limpiando etiquetas y líneas repetidas de auto-subs', () => {
  const vtt = [
    'WEBVTT',
    'Kind: captions',
    '',
    '00:00:01.000 --> 00:00:04.000',
    '<c>Primera</c> <00:00:02.000><c>frase</c>',
    '',
    '00:00:04.000 --> 00:00:07.500',
    'Primera frase',
    'Segunda frase &amp; dato',
    '',
  ].join('\n');
  const bloques = M.parsearSubtitulos(vtt, 'vtt');
  assert.strictEqual(bloques.length, 2);
  assert.deepStrictEqual(bloques[0], { inicio: 1, fin: 4, texto: 'Primera frase' });
  assert.deepStrictEqual(bloques[1], { inicio: 4, fin: 7.5, texto: 'Segunda frase & dato' });
});

test('parsearSubtitulos: rechaza json3 corrupto', () => {
  assert.throws(() => M.parsearSubtitulos('{mal json', 'json3'), /json3 inválido/);
});

// ── FUNDIDO DE BLOQUES (~20 s) ───────────────────────────────────────────────────────
test('fundirBloques: agrupa bloques cortos en ventanas de ~20 s uniendo el texto', () => {
  const cortos = [];
  for (let i = 0; i < 12; i++) {
    cortos.push({ inicio: i * 5, fin: (i + 1) * 5, texto: `linea${i + 1}` });
  }
  const fundidos = M.fundirBloques(cortos, 20);
  assert.strictEqual(fundidos.length, 3);
  assert.strictEqual(fundidos[0].inicio, 0);
  assert.strictEqual(fundidos[0].fin, 20);
  assert.strictEqual(fundidos[0].texto, 'linea1 linea2 linea3 linea4');
  assert.strictEqual(fundidos[2].inicio, 40);
  assert.strictEqual(fundidos[2].fin, 60);
});

// ── TRAMOS CON SOLAPE ────────────────────────────────────────────────────────────────
test('partirEnTramos: vídeo corto (<40 min) devuelve un solo tramo', () => {
  const bloques = [
    { inicio: 0, fin: 20, texto: 'a' },
    { inicio: 20, fin: 400, texto: 'b' },
  ];
  const tramos = M.partirEnTramos(bloques, 40, 2);
  assert.strictEqual(tramos.length, 1);
  assert.strictEqual(tramos[0].bloques.length, 2);
});

test('partirEnTramos: vídeo de 100 min en tramos de 40 min con solape de 2 min', () => {
  const bloques = [];
  for (let t = 0; t < 6000; t += 20) {
    bloques.push({ inicio: t, fin: t + 20, texto: `b${t}` });
  }
  const tramos = M.partirEnTramos(bloques, 40, 2);
  assert.strictEqual(tramos.length, 3);
  // El tramo 1 termina en 2400s y el tramo 2 arranca en 2280s (2 min = 120s de solape)
  assert.strictEqual(tramos[0].inicio, 0);
  assert.strictEqual(tramos[0].fin, 2400);
  assert.strictEqual(tramos[1].inicio, 2280);
  assert.ok(tramos[1].inicio < tramos[0].fin, 'debe haber solape real entre tramo 0 y tramo 1');
  assert.strictEqual(tramos[2].fin, 6000);
});

// ── VALIDACIÓN DE MOMENTOS ───────────────────────────────────────────────────────────
test('validarMomentos: ajusta al borde más cercano y detecta fuera de rango, duración y solape', () => {
  const bloques = [];
  for (let t = 0; t < 300; t += 20) {
    bloques.push({ inicio: t, fin: t + 20, texto: `bloque ${t}` });
  }
  const candidatos = [
    // Válido: se ajusta 22->20 y 81->80 (60s dentro de [45, 90])
    { inicio: 22, fin: 81, titulo: 'M1 bueno', motivo: 'gancho', verificar: [] },
    // Solapa con M1 (60..120 pisa 20..80)
    { inicio: 60, fin: 120, titulo: 'M2 solapado', motivo: 'pisa', verificar: [] },
    // Demasiado corto (140..160 = 20s < 45s)
    { inicio: 140, fin: 160, titulo: 'M3 corto', motivo: 'corto', verificar: [] },
    // Fuera de rango del vídeo (> 300s)
    { inicio: 260, fin: 340, titulo: 'M4 fuera', motivo: 'se pasa', verificar: [] },
  ];

  const res = M.validarMomentos(candidatos, bloques, 300, { min: 45, max: 90 });
  assert.strictEqual(res.length, 4);

  assert.strictEqual(res[0].valido, true);
  assert.strictEqual(res[0].inicio, 20);
  assert.strictEqual(res[0].fin, 80);
  assert.deepStrictEqual(res[0].avisos, []);

  assert.strictEqual(res[1].valido, false);
  assert.ok(res[1].avisos.some((a) => /solapa/i.test(a)), 'debe avisar solape');

  assert.strictEqual(res[2].valido, false);
  assert.ok(res[2].avisos.some((a) => /corta/i.test(a)), 'debe avisar duración corta');

  assert.strictEqual(res[3].valido, false);
  assert.ok(res[3].avisos.some((a) => /fuera de la duración/i.test(a)), 'debe avisar fuera de rango');
});

// ── UNIR TRAMOS ──────────────────────────────────────────────────────────────────────
test('unirTramos: elimina duplicados por solape y deja los N mejores ordenados por inicio', () => {
  const tramo1 = [
    { inicio: 100, fin: 160, titulo: 'Momento A', motivo: 'Motivo corto', verificar: [] },
    { inicio: 2280, fin: 2345, titulo: 'Borde duplicado v1', motivo: 'Corto', verificar: [] },
  ];
  const tramo2 = [
    // Solapa casi idéntico con el de borde, con motivo más completo -> debe ganar este
    { inicio: 2282, fin: 2348, titulo: 'Borde duplicado v2', motivo: 'Motivo mucho más detallado y concreto sobre por qué engancha', verificar: ['cifra X'] },
    { inicio: 3000, fin: 3070, titulo: 'Momento C', motivo: 'Muy potente para debate', verificar: [] },
    { inicio: 4000, fin: 4065, titulo: 'Momento D', motivo: 'Cierre fuerte del tema', verificar: [] },
  ];
  const unidos = M.unirTramos([tramo1, tramo2], 3);
  assert.strictEqual(unidos.length, 3);
  assert.ok(!unidos.some((m) => m.titulo === 'Borde duplicado v1'), 'el duplicado más débil se descarta');
  assert.ok(unidos[0].inicio <= unidos[1].inicio && unidos[1].inicio <= unidos[2].inicio, 'ordenados por inicio');
});

// ── PEDIR MOMENTOS CON CLIENTE FALSO (SIN RED) ───────────────────────────────────────
function clienteFalso(textoRespuesta) {
  return {
    stream() {
      return {
        async finalMessage() {
          return {
            id: 'msg_test',
            model: 'claude-test',
            stop_reason: 'end_turn',
            content: [{ type: 'text', text: textoRespuesta }],
          };
        },
      };
    },
  };
}

test('pedirMomentos: parsea y valida JSON envuelto en cerca de código usando cliente falso', async () => {
  const tramo = {
    indice: 0,
    inicio: 0,
    fin: 120,
    bloques: [
      { inicio: 0, fin: 60, texto: 'Aquí explica el dato de 40 millones.' },
      { inicio: 60, fin: 120, texto: 'Y cierra con una afirmación polémica.' },
    ],
  };
  const respuesta = '```json\n' + JSON.stringify([
    {
      inicio: 10,
      fin: 75,
      titulo: 'La cifra polémica',
      motivo: 'Contradice la versión oficial con un dato concreto.',
      verificar: ['40 millones (sin fuente citada)'],
    },
  ]) + '\n```';

  const res = await M.pedirMomentos(tramo, { cliente: clienteFalso(respuesta) });
  assert.strictEqual(res.length, 1);
  assert.strictEqual(res[0].titulo, 'La cifra polémica');
  assert.deepStrictEqual(res[0].verificar, ['40 millones (sin fuente citada)']);
});

test('pedirMomentos: rechaza respuesta que no es JSON o incumple el esquema', async () => {
  const tramo = { indice: 0, inicio: 0, fin: 60, bloques: [{ inicio: 0, fin: 60, texto: 'hola' }] };
  await assert.rejects(
    () => M.pedirMomentos(tramo, { cliente: clienteFalso('Claro, aquí tienes unas ideas sin JSON') }),
    /no es JSON válido/,
  );
  await assert.rejects(
    () => M.pedirMomentos(tramo, { cliente: clienteFalso(JSON.stringify([{ inicio: 50, fin: 10, titulo: 'x', motivo: 'y', verificar: [] }])) }),
    /tiempos inválidos/,
  );
});

// ── COMANDO DESCARGA TRAMO (SOLO ARGUMENTOS) ─────────────────────────────────────────
test('comandoDescargaTramo: genera --download-sections *HH:MM:SS-HH:MM:SS y --force-keyframes-at-cuts', () => {
  const args = M.comandoDescargaTramo(
    'https://www.youtube.com/watch?v=vi_nBx1Jdzg',
    75,
    140,
    'C:\\tmp\\tramo.mp4',
  );
  assert.ok(args.includes('--download-sections'));
  assert.strictEqual(args[args.indexOf('--download-sections') + 1], '*00:01:15-00:02:20');
  assert.ok(args.includes('--force-keyframes-at-cuts'));
  assert.strictEqual(args[args.length - 1], 'https://www.youtube.com/watch?v=vi_nBx1Jdzg');
});

test('comandoDescargaTramo: rechaza URL no https o rango inválido', () => {
  assert.throws(() => M.comandoDescargaTramo('http://youtube.com/watch?v=1', 0, 60, 'x.mp4'), /https/);
  assert.throws(() => M.comandoDescargaTramo('https://www.youtube.com/watch?v=1', 90, 30, 'x.mp4'), /Rango inválido/);
});

// ── FASE 2: PISTA DE SUBTÍTULOS, CARPETA POR DÍA, LISTADO Y ANÁLISIS COMPLETO ───────
test('elegirPistaSubtitulo: prefiere manual sobre automático e idioma original sobre traducido', () => {
  const r1 = M.elegirPistaSubtitulo({
    language: 'es-US',
    subtitles: { en: [], 'es-US': [] },
    automatic_captions: { 'es-orig': [], en: [] },
  });
  assert.deepStrictEqual(r1, { lang: 'es-US', tipo: 'manual' });

  const r2 = M.elegirPistaSubtitulo({
    language: 'en',
    subtitles: {},
    automatic_captions: { es: [], 'en-orig': [], en: [] },
  });
  assert.deepStrictEqual(r2, { lang: 'en-orig', tipo: 'automatico' });

  assert.strictEqual(M.elegirPistaSubtitulo({ language: 'fr', subtitles: {}, automatic_captions: {} }), null);
});

test('carpetaMomentosPorDia y listarMomentosDescargados: guarda por día, ordena más nuevos primero y lee .meta.json', () => {
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-ud-'));
  tmps.push(ud);
  const d1 = M.carpetaMomentosPorDia(ud, new Date(2026, 10, 28, 10, 0, 0));
  const d2 = M.carpetaMomentosPorDia(ud, new Date(2026, 10, 29, 12, 0, 0));
  assert.ok(d1.endsWith(path.join('descargas', 'momentos', '2026-11-28')));
  assert.ok(d2.endsWith(path.join('descargas', 'momentos', '2026-11-29')));

  const f1 = path.join(d1, '20261128-100000-viejo-10s-70s.mp4');
  const f2 = path.join(d2, '20261129-120000-nuevo-20s-85s.mp4');
  fs.writeFileSync(f1, 'aaaa');
  fs.writeFileSync(f2, 'bbbbbb');
  fs.writeFileSync(`${f2}.meta.json`, JSON.stringify({
    url: 'https://www.youtube.com/watch?v=abc',
    titulo: 'Momento nuevo',
    inicio: 20,
    fin: 85,
    duracion: 65,
    transcripcion: 'Texto exacto del fragmento.',
  }));
  fs.writeFileSync(path.join(d2, 'resto.mp4.part'), 'parcial');

  const lista = M.listarMomentosDescargados(ud);
  assert.strictEqual(lista.length, 2);
  assert.strictEqual(lista[0].dia, '2026-11-29');
  assert.strictEqual(lista[0].titulo, 'Momento nuevo');
  assert.strictEqual(lista[0].transcripcion, 'Texto exacto del fragmento.');
  assert.strictEqual(lista[1].dia, '2026-11-28');
});

test('analizarMomentosYoutube: ejecuta flujo completo sin red y adjunta transcripción exacta por momento', async () => {
  const bloques = [
    { inicio: 0, fin: 20, texto: 'Intro general del programa.' },
    { inicio: 20, fin: 40, texto: 'Aquí dice que el 80% abandona en el mes uno.' },
    { inicio: 40, fin: 60, texto: 'Porque intentan aprender sin método práctico.' },
    { inicio: 60, fin: 80, texto: 'La clave real es construir proyectos pequeños.' },
    { inicio: 80, fin: 120, texto: 'Despedida final.' },
  ];
  const respuesta = JSON.stringify([
    {
      inicio: 21,
      fin: 79,
      titulo: 'Por qué el 80% abandona',
      motivo: 'Dato fuerte y tesis clara para debate.',
      verificar: ['80% abandona en el mes uno'],
    },
  ]);
  const avisos = [];
  const res = await M.analizarMomentosYoutube({
    url: 'https://www.youtube.com/watch?v=demo',
    userData: os.tmpdir(),
    cliente: clienteFalso(respuesta),
    extraerSubtitulos: async () => ({
      url: 'https://www.youtube.com/watch?v=demo',
      titulo: 'Demo',
      duracion: 120,
      idiomaOriginal: 'es',
      idioma: 'es-orig',
      tipo: 'automatico',
      formato: 'json3',
      miniatura: null,
      bloques,
    }),
    avisar: (m) => avisos.push(m),
  });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.momentos.length, 1);
  assert.strictEqual(res.momentos[0].inicio, 20);
  assert.strictEqual(res.momentos[0].fin, 80);
  assert.match(res.momentos[0].transcripcion, /80% abandona/);
  assert.ok(avisos.length >= 2);
});

test('descargarTramoMomento: rechaza URL inválida sin lanzar yt-dlp', async () => {
  const r = await M.descargarTramoMomento({
    url: 'http://inseguro.com/v',
    inicio: 10,
    fin: 60,
    userData: os.tmpdir(),
  });
  assert.strictEqual(r.success, false);
  assert.match(r.error, /https/);
});

// ── FASE 4: GUION CRÍTICO (GANCHO + CIERRE CON CONCLUSIONES Y PARALELISMOS) ─────────
test('generarGuionCriticoMomento: valida JSON con gancho, cierreCritico, conclusiones y paralelismos', async () => {
  const respuesta = '```json\n' + JSON.stringify({
    gancho: 'Mira lo que dice este experto sobre el hábito que frena a casi todo el mundo.',
    cierreCritico: 'El punto clave que nadie menciona es que la disciplina sin dirección solo desgasta. Pasa lo mismo que cuando entrenas sin plan.',
    conclusiones: ['La disciplina necesita foco'],
    paralelismos: ['Entrenar sin plan vs estudiar sin método'],
  }) + '\n```';

  const res = await M.generarGuionCriticoMomento({
    titulo: 'Hábitos',
    transcripcion: 'El miedo es oscuridad y no tiene existencia propia.',
    duracionFragmento: 60,
    cliente: clienteFalso(respuesta),
  });
  assert.strictEqual(res.success, true);
  assert.match(res.guion.gancho, /experto/);
  assert.match(res.guion.cierreCritico, /disciplina/);
  assert.deepStrictEqual(res.guion.conclusiones, ['La disciplina necesita foco']);
  assert.deepStrictEqual(res.guion.paralelismos, ['Entrenar sin plan vs estudiar sin método']);
});

test('generarGuionCriticoMomento: rechaza transcripción vacía o JSON inválido', async () => {
  const vacio = await M.generarGuionCriticoMomento({
    titulo: 'Sin texto',
    transcripcion: '   ',
    duracionFragmento: 60,
    cliente: clienteFalso('{}'),
  });
  assert.strictEqual(vacio.success, false);
  assert.match(vacio.error, /transcripción/);

  const malo = await M.generarGuionCriticoMomento({
    titulo: 'Demo',
    transcripcion: 'Texto real del clip',
    duracionFragmento: 60,
    cliente: clienteFalso('No te devuelvo JSON'),
  });
  assert.strictEqual(malo.success, false);
  assert.match(malo.error, /JSON válido/);
});

// ── BLOQUE 1: PORCENTAJES ESCRITOS + EDITOR DE CLIP ──────────────────────────────────
test('parsearPorcentajesEscritos: interpreta instrucciones en español y normaliza a 100%', () => {
  const r1 = M.parsearPorcentajesEscritos('40% stock, 30% IA fotos, 30% visuales, detective 70%');
  assert.deepStrictEqual(r1, { stock: 40, ia: 30, visuals: 30, motion: 0, detective: 70 });

  const r2 = M.parsearPorcentajesEscritos('stock 50, motion 50');
  assert.deepStrictEqual(r2, { stock: 50, ia: 0, visuals: 0, motion: 50 });

  assert.strictEqual(M.parsearPorcentajesEscritos('solo texto sin numeros'), null);
});

test('editarClipMomento: devuelve error limpio si el archivo origen no existe', async () => {
  const r = await M.editarClipMomento({
    rutaOrigen: path.join(os.tmpdir(), 'no-existe-jamas-12345.mp4'),
    userData: os.tmpdir(),
    zoom: 1.2,
    espejo: true,
    formato: '9:16',
  });
  assert.strictEqual(r.success, false);
  assert.match(r.error, /No se encontró/);
});
