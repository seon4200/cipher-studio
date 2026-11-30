/**
 * Prueba suelta de subtítulos de YouTube (Fase 1 · Momentos clave).
 *
 * Uso:
 *   node scripts/probar-subtitulos-youtube.cjs
 *   node scripts/probar-subtitulos-youtube.cjs https://www.youtube.com/watch?v=...
 *
 * NO descarga vídeo, NO escribe dentro del repositorio (todo va a `os.tmpdir()` y se limpia al salir)
 * y NO hace fallback silencioso a Whisper: si no hay subtítulos, lo avisa claramente.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const URLS_POR_DEFECTO = [
  'https://www.youtube.com/watch?v=vi_nBx1Jdzg',
  'https://www.youtube.com/watch?v=lPFlV-ISzks',
];

const tmps = [];
function crearTmp(prefijo) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefijo));
  tmps.push(dir);
  return dir;
}
process.on('exit', () => {
  for (const d of tmps) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* noop */ }
  }
});

function compilaTs(relPath) {
  const dir = crearTmp('mc-mod-');
  const outfile = path.join(dir, 'mod.cjs');
  require('esbuild').buildSync({
    entryPoints: [path.resolve(__dirname, '..', relPath)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile,
    external: ['electron'],
  });
  return require(outfile);
}

const descargas = compilaTs('src/main/descargas.ts');
const momentos = compilaTs('src/main/momentos-clave.ts');

function fmtTiempo(seg) {
  const s = Math.max(0, Math.round(Number(seg) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${p(h)}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}

function esIdiomaPermitido(clave, idiomaOriginal) {
  const k = String(clave || '').toLowerCase();
  const baseOrig = String(idiomaOriginal || '').toLowerCase().split('-')[0];
  if (baseOrig && (k === baseOrig || k.startsWith(`${baseOrig}-`))) return true;
  return k === 'es' || k.startsWith('es-') || k === 'en' || k.startsWith('en-');
}

function elegirPistaSubtitulo(meta) {
  const idiomaOrig = String(meta?.language || '').trim().toLowerCase();
  const baseOrig = idiomaOrig.split('-')[0];
  const manuales = meta?.subtitles && typeof meta.subtitles === 'object' ? Object.keys(meta.subtitles) : [];
  const automaticos = meta?.automatic_captions && typeof meta.automatic_captions === 'object'
    ? Object.keys(meta.automatic_captions)
    : [];

  const filtrar = (lista) => lista.filter((k) => k !== 'live_chat' && esIdiomaPermitido(k, idiomaOrig));
  const man = filtrar(manuales);
  const auto = filtrar(automaticos);

  const puntuar = (clave, esAuto) => {
    const k = clave.toLowerCase();
    let p = esAuto ? 0 : 1000;
    if (baseOrig && (k === idiomaOrig || k === baseOrig || k === `${baseOrig}-orig` || k.startsWith(`${baseOrig}-`))) {
      p += 400;
    }
    if (k.endsWith('-orig')) p += 200;
    if (k === 'es' || k === 'es-orig' || k.startsWith('es-')) p += 100;
    else if (k === 'en' || k === 'en-orig' || k.startsWith('en-')) p += 50;
    // Preferir clave más corta (ej. 'es' sobre 'es-419' o 'en-orig' sobre traducciones raras)
    p -= k.length * 0.5;
    return p;
  };

  const candidatos = [
    ...man.map((lang) => ({ lang, tipo: 'manual', score: puntuar(lang, false) })),
    ...auto.map((lang) => ({ lang, tipo: 'automatico', score: puntuar(lang, true) })),
  ].sort((a, b) => b.score - a.score);

  return candidatos[0] || null;
}

function extraerErrorYtDlp(stderr, stdout) {
  const texto = `${stderr || ''}\n${stdout || ''}`;
  const lineas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const errores = lineas.filter((l) => /^ERROR:/i.test(l));
  return errores[errores.length - 1] || lineas[lineas.length - 1] || 'yt-dlp terminó con error sin detalle.';
}

function probarEnlace(ytDlp, url) {
  console.log('\n================================================================');
  console.log('Enlace:', url);

  if (!descargas.enlaceValido(url)) {
    console.error('Error: enlace inválido (debe empezar por https://).');
    return { ok: false, url };
  }

  // 1) Metadatos sin bajar vídeo para elegir manual > automático e idioma original > traducido
  const metaProc = spawnSync(
    ytDlp,
    ['--no-playlist', '--skip-download', '--dump-single-json', '--no-warnings', url],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 25 * 1024 * 1024 },
  );

  if (metaProc.error || metaProc.status !== 0) {
    const raw = metaProc.error ? metaProc.error.message : extraerErrorYtDlp(metaProc.stderr, metaProc.stdout);
    console.error('Error yt-dlp (tal cual):', raw);
    console.error('Explicación:', descargas.explicarErrorDescarga(raw, descargas.redDe(url)));
    return { ok: false, url, error: raw };
  }

  let meta;
  try {
    meta = JSON.parse(metaProc.stdout);
  } catch (e) {
    console.error('No se pudo leer el JSON de metadatos de yt-dlp:', e.message);
    return { ok: false, url, error: e.message };
  }

  console.log('Título:', meta.title || '(sin título)');
  console.log('Duración:', fmtTiempo(meta.duration), `(${Math.round(meta.duration || 0)}s) | Idioma original:`, meta.language || 'desconocido');

  const pista = elegirPistaSubtitulo(meta);
  if (!pista) {
    console.error('SIN SUBTÍTULOS: este vídeo no tiene subtítulos manuales ni automáticos en el idioma original / es / en.');
    console.error('Aviso: NO se hace fallback silencioso a Whisper. Para procesarlo habría que transcribir solo el fragmento elegido con Whisper.');
    return { ok: false, url, sinSubtitulos: true };
  }

  // 2) Descargar solo el subtítulo elegido en carpeta temporal (json3 preferido, vtt de respaldo)
  const dirSub = crearTmp('mc-sub-');
  const plantilla = path.join(dirSub, 'sub.%(ext)s');
  const argsBase = [
    '--no-playlist',
    '--skip-download',
    pista.tipo === 'manual' ? '--write-subs' : '--write-auto-subs',
    '--sub-langs', pista.lang,
    '--sub-format', 'json3/vtt',
    '--output', plantilla,
    url,
  ];

  const subProc = spawnSync(ytDlp, argsBase, { encoding: 'utf8', windowsHide: true, maxBuffer: 15 * 1024 * 1024 });
  if (subProc.error || subProc.status !== 0) {
    const raw = subProc.error ? subProc.error.message : extraerErrorYtDlp(subProc.stderr, subProc.stdout);
    console.error('Error yt-dlp al bajar subtítulos (tal cual):', raw);
    console.error('Explicación:', descargas.explicarErrorDescarga(raw, descargas.redDe(url)));
    return { ok: false, url, error: raw };
  }

  const archivos = fs.readdirSync(dirSub).filter((f) => /\.(json3|vtt)$/i.test(f));
  if (archivos.length === 0) {
    console.error('SIN SUBTÍTULOS DESCARGADOS: yt-dlp no generó archivo .json3 ni .vtt.');
    console.error('Aviso: NO se hace fallback silencioso a Whisper. Habría que transcribir solo el fragmento elegido con Whisper.');
    return { ok: false, url, sinSubtitulos: true };
  }

  const elegido = archivos.find((f) => /\.json3$/i.test(f)) || archivos[0];
  const formato = /\.json3$/i.test(elegido) ? 'json3' : 'vtt';
  const contenido = fs.readFileSync(path.join(dirSub, elegido), 'utf8');
  const bloques = momentos.parsearSubtitulos(contenido, formato);

  if (bloques.length === 0) {
    console.error('El archivo de subtítulos quedó vacío tras parsearlo. Habría que transcribir solo el fragmento con Whisper.');
    return { ok: false, url, sinSubtitulos: true };
  }

  const inicio = bloques[0].inicio;
  const fin = bloques[bloques.length - 1].fin;
  console.log(`Idioma elegido: ${pista.lang} (${pista.tipo}) | Formato: ${formato}`);
  console.log(`Bloques: ${bloques.length} | Tiempo cubierto: ${fmtTiempo(inicio)} -> ${fmtTiempo(fin)} (${inicio.toFixed(1)}s–${fin.toFixed(1)}s)`);
  console.log('Primeras 5 líneas:');
  for (const b of bloques.slice(0, 5)) {
    console.log(`  [${fmtTiempo(b.inicio)}–${fmtTiempo(b.fin)}] ${b.texto}`);
  }
  return { ok: true, url, lang: pista.lang, tipo: pista.tipo, formato, bloques: bloques.length, inicio, fin };
}

function main() {
  const userData = process.env.APPDATA
    ? path.join(process.env.APPDATA, 'cipher-studio')
    : path.join(os.homedir(), 'AppData', 'Roaming', 'cipher-studio');
  const ytDlp = descargas.buscarYtDlp(userData);
  if (!ytDlp) {
    console.error('ERROR: No se encontró yt-dlp.exe en las rutas de buscarYtDlp.');
    process.exit(1);
  }
  console.log('Usando yt-dlp:', ytDlp);

  const urls = process.argv.slice(2).filter(Boolean);
  const lista = urls.length > 0 ? urls : URLS_POR_DEFECTO;
  const resultados = lista.map((u) => probarEnlace(ytDlp, u));
  const fallos = resultados.filter((r) => !r.ok).length;
  console.log('\n================================================================');
  console.log(`Resumen: ${resultados.length - fallos}/${resultados.length} enlaces con subtítulos válidos.`);
  process.exitCode = fallos > 0 ? 1 : 0;
}

main();
