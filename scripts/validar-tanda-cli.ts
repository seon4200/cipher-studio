import fs from 'node:fs/promises';
import path from 'node:path';
import {
  cargarIndice, validarEstatico, validarConRender, localizarCanvas, ffmpegDisponible,
  informeMarkdown, trabajoTemporal, CANVAS_EXACTO, type Hallazgo, type ResultadoRender,
} from '../src/main/visuals/validar-tanda.ts';

const AYUDA = `
VALIDADOR DE TANDAS DE PLANTILLAS DE CIPHER

  node validar-tanda-plantillas.cjs <carpeta-de-la-tanda> [opciones]

La tanda tiene la forma de una versión instalada, solo con lo nuevo:
  <tanda>/metadata/indice-plantillas.json
  <tanda>/presets/<ID>.json
  <tanda>/packages/<paquete>/...

Opciones:
  --canvas <carpeta>    node_modules que contiene @napi-rs/canvas ${CANVAS_EXACTO}
                        (por defecto: <tanda>/node_modules, <tanda>/../node_modules y NODE_PATH)
  --ffmpeg <ruta>       ejecutable de ffmpeg (por defecto: el del PATH)
  --catalogo <carpeta>  versión ya instalada (detecta ids y descripciones repetidos)
  --solo R29,R30        valida solo esas plantillas
  --sin-render          solo las comprobaciones estáticas (segundos)
  --paralelo <n>        renders simultáneos (3 por defecto, máx. 8)
  --salida <carpeta>    dónde dejar informe.md, informe.json y hojas/ (por defecto ./validacion-<tanda>)

Código de salida: 0 sin errores · 1 hay errores · 2 uso o entorno incorrecto.
`;

function opciones(argv: string[]) {
  const o: Record<string, string | boolean> = {};
  const pos: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sin-render') o.sinRender = true;
    else if (a === '--ayuda' || a === '-h' || a === '--help') o.ayuda = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i] ?? '';
    else pos.push(a);
  }
  return { o, pos };
}

async function main() {
  const { o, pos } = opciones(process.argv.slice(2));
  if (o.ayuda || !pos[0]) { console.log(AYUDA); return o.ayuda ? 0 : 2; }
  const raiz = path.resolve(pos[0]);
  if (!(await fs.stat(raiz).catch(() => null))?.isDirectory()) { console.error('No existe la carpeta de la tanda: ' + raiz); return 2; }

  let entradas;
  try { entradas = await cargarIndice(raiz); } catch (e) { console.error((e as Error).message); return 2; }
  if (typeof o.solo === 'string' && o.solo) {
    const quiero = new Set(o.solo.split(',').map(x => x.trim()).filter(Boolean));
    entradas = entradas.filter(t => quiero.has(String(t.id)));
    if (!entradas.length) { console.error('Ninguna plantilla coincide con --solo ' + o.solo); return 2; }
  }
  let catalogo;
  if (typeof o.catalogo === 'string' && o.catalogo) {
    try { catalogo = await cargarIndice(path.resolve(o.catalogo)); } catch (e) { console.error('--catalogo: ' + (e as Error).message); return 2; }
  }
  const salida = path.resolve(typeof o.salida === 'string' && o.salida ? o.salida : 'validacion-' + path.basename(raiz));
  await fs.mkdir(salida, { recursive: true });

  console.log(`\n▸ ${entradas.length} plantillas en ${raiz}`);
  console.log('▸ Comprobaciones estáticas…');
  const hallazgos: Hallazgo[] = await validarEstatico(raiz, entradas, { catalogo });
  let render: ResultadoRender[] | null = null;

  if (!o.sinRender) {
    const ffmpeg = typeof o.ffmpeg === 'string' && o.ffmpeg ? path.resolve(o.ffmpeg) : 'ffmpeg';
    const canvas = await localizarCanvas(raiz, typeof o.canvas === 'string' ? o.canvas : undefined);
    if (!canvas.dir) {
      console.error(`\nNo encuentro @napi-rs/canvas ${CANVAS_EXACTO}. Busqué en:\n  ${canvas.probados.join('\n  ')}\n` +
        'Indica la carpeta node_modules que lo contiene con --canvas <carpeta>, o ejecuta con --sin-render.');
      return 2;
    }
    if (!(await ffmpegDisponible(ffmpeg))) {
      console.error('No puedo ejecutar ffmpeg' + (ffmpeg === 'ffmpeg' ? ' (¿está en el PATH?)' : ': ' + ffmpeg) + '. Usa --ffmpeg <ruta> o --sin-render.');
      return 2;
    }
    // Una plantilla con un error estructural no se renderiza: el render solo repetiría el fallo.
    const estructurales = ['CONTRATO_NO_RECONOCIDO', 'ARCHIVO_AUSENTE', 'RUTA_INSEGURA', 'PRESET_INVALIDO', 'BASE_R_AUSENTE', 'CAMPO_FALTA'];
    const bloqueadas = new Set(hallazgos.filter(h => h.nivel === 'error' && estructurales.includes(h.codigo)).map(h => h.id));
    const aRenderizar = entradas.filter(t => !bloqueadas.has(String(t.id)));
    if (bloqueadas.size) console.log(`▸ Se omite el render de ${[...bloqueadas].join(', ')} (error estructural).`);
    console.log(`▸ Renderizando ${aRenderizar.length} plantillas × 4 casos con el código real de Cipher…`);
    const r = await validarConRender(raiz, aRenderizar, {
      canvasDir: canvas.dir, ffmpeg, trabajo: trabajoTemporal(), salida,
      paralelo: typeof o.paralelo === 'string' ? Number(o.paralelo) || 3 : 3, alProgreso: m => console.log('  ' + m),
    });
    render = r.resultados;
    hallazgos.push(...r.hallazgos);
  }

  const ids = entradas.map(t => String(t.id));
  const fecha = new Date().toISOString();
  await fs.writeFile(path.join(salida, 'informe.md'), informeMarkdown({ tanda: raiz, fecha, hallazgos, ids, render }), 'utf8');
  await fs.writeFile(path.join(salida, 'informe.json'), JSON.stringify({
    tanda: raiz, fecha, plantillas: ids.length,
    errores: hallazgos.filter(h => h.nivel === 'error').length, avisos: hallazgos.filter(h => h.nivel === 'aviso').length,
    hallazgos, render,
  }, null, 2), 'utf8');

  const errores = hallazgos.filter(h => h.nivel === 'error');
  const avisos = hallazgos.filter(h => h.nivel === 'aviso');
  console.log('');
  for (const id of ids) {
    const e = errores.filter(h => h.id === id);
    const a = avisos.filter(h => h.id === id);
    console.log(`  ${e.length ? '✘' : '✔'} ${id.padEnd(6)} ${e.length} errores · ${a.length} avisos`);
    for (const h of e) console.log(`      ERROR  ${h.codigo}  ${h.mensaje}`);
    for (const h of a) console.log(`      aviso  ${h.codigo}  ${h.mensaje}`);
  }
  console.log(`\n${errores.length ? '✘ NO ENTREGAR' : '✔ SIN ERRORES'}: ${ids.length} plantillas · ${errores.length} errores · ${avisos.length} avisos`);
  console.log('Informe: ' + path.join(salida, 'informe.md') + (render ? '\nMire las hojas de contacto en: ' + path.join(salida, 'hojas') : ''));
  return errores.length ? 1 : 0;
}

main().then(code => process.exit(code), e => { console.error(e); process.exit(2); });
