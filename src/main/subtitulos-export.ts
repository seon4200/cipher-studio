/**
 * GRABAR LOS SUBTITULOS EN EL MP4. La ultima pasada de la exportacion.
 *
 * POR QUE AL FINAL Y NO CLIP A CLIP: el export normaliza cada clip, mete las transiciones y
 * luego concatena. Si el texto se grabara dentro de cada clip, CADA FUNDIDO se llevaria por
 * delante el subtitulo (se fundiria con la imagen). Grabandolo al final queda por encima de
 * todo, que es donde tiene que estar.
 *
 * LO QUE CUESTA (medido el 07-11-2026, 1080x1920 a 30 fps):
 *   - dibujar los 1800 fotogramas de un minuto: 0,62 s (0,35 ms cada uno). No es el problema.
 *   - recodificar el video: eso es TODO el coste. Un minuto con subtitulos = 11,8 s; el mismo
 *     minuto recodificado sin ellos = 9,6 s. O sea, los subtitulos cuestan ~2 s por minuto.
 * Por eso esta pasada SOLO corre si John los ha encendido: apagados, el MP4 sale byte a byte
 * como salia antes, sin una recodificacion de mas.
 *
 * EL CANVAS: @napi-rs/canvas no es una dependencia de CIPHER; viene dentro de los paquetes de
 * plantillas instalados. Se busca ahi igual que hace `readiness.ts`. Si no aparece, esta pasada
 * NO tumba la exportacion: devuelve `ok:false` con el motivo y el video se queda sin subtitulos
 * pero ENTERO. Perder el video por no poder dibujar una letra seria el peor cambio posible.
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawn, execFile } from 'child_process';
import { promisify } from 'util';
import type { ConfigSubtitulos, SegmentoTranscrito } from '../shared/subtitulos-estilo';
import { estiloEfectivo } from '../shared/subtitulos-estilo';
import { agruparEnBloques, bloqueEn, elegirFuente } from '../shared/subtitulos-bloques';
import { dibujarSubtitulo, type Ctx2D } from '../shared/dibujar-subtitulos';
import { sinSubtituloEn, type TramoSinSubtitulo } from '../shared/subtitulos-tramos';

const ejecutar = promisify(execFile);

export type ResultadoSubtitulos = { ok: boolean; motivo: string; segundos?: number };

/** Donde esta @napi-rs/canvas en esta maquina. Primero el de CIPHER (si algun dia se instala),
 *  despues el que traen las plantillas, de la version mas nueva a la mas vieja. */
export function buscarCanvas(userDataPath: string): string | null {
  try {
    return require.resolve('@napi-rs/canvas');
  } catch {
    /* no esta como dependencia propia: se busca en las plantillas */
  }
  const versiones = path.join(userDataPath, 'visuals-library', 'versions');
  let carpetas: string[] = [];
  try {
    carpetas = fs.readdirSync(versiones).filter((d) => d.startsWith('templates-')).sort().reverse();
  } catch {
    return null;
  }
  for (const carpeta of carpetas) {
    const ruta = path.join(versiones, carpeta, 'node_modules', '@napi-rs', 'canvas');
    if (fs.existsSync(path.join(ruta, 'package.json'))) return ruta;
  }
  return null;
}

/** La letra tiene que estar registrada o canvas dibuja con la de por defecto y no se parece. */
function registrarLetras(GlobalFonts: any, userDataPath: string): void {
  const candidatas: string[] = [
    path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts', 'ariblk.ttf'),
  ];
  for (const ruta of candidatas) {
    try {
      if (fs.existsSync(ruta)) GlobalFonts.registerFromPath(ruta, 'Arial Black');
    } catch { /* una letra que no carga no puede tumbar la exportacion */ }
  }
  // La Nimbus Sans Bold viaja dentro de los paquetes de plantillas.
  const versiones = path.join(userDataPath, 'visuals-library', 'versions');
  try {
    for (const carpeta of fs.readdirSync(versiones).filter((d) => d.startsWith('templates-')).sort().reverse()) {
      const ruta = path.join(versiones, carpeta, 'packages', 'p01-p10', 'fonts', 'Sans-Bold.otf');
      if (fs.existsSync(ruta)) {
        GlobalFonts.registerFromPath(ruta, 'NimbusSansBold');
        break;
      }
    }
  } catch { /* idem */ }
}

/** Ancho, alto y fotogramas reales del video que se va a rotular. */
async function medirVideo(ruta: string): Promise<{ ancho: number; alto: number; fps: number; duracion: number }> {
  const { stdout } = await ejecutar('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,r_frame_rate',
    '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', ruta,
  ]);
  const lineas = stdout.trim().split(/\r?\n/);
  const ancho = parseInt(lineas[0], 10);
  const alto = parseInt(lineas[1], 10);
  const [num, den] = (lineas[2] || '30/1').split('/').map(Number);
  const duracion = parseFloat(lineas[3] || '0');
  return { ancho, alto, fps: den ? num / den : 30, duracion };
}

export async function grabarSubtitulos(opciones: {
  entrada: string;
  config: ConfigSubtitulos;
  segmentosVoz?: SegmentoTranscrito[] | null;
  segmentosOriginal?: SegmentoTranscrito[] | null;
  /**
   * Tramos del video, en segundos, donde NO se pinta: los de visuales y Motion, que traen su
   * rotulo. Los calcula `tramosSinSubtitulo` con los mismos clips y la misma cuenta del export.
   */
  ocultarEn?: TramoSinSubtitulo[] | null;
  userDataPath: string;
  calidadCrf?: number;
  preset?: string;
  avisar?: (mensaje: string) => void;
}): Promise<ResultadoSubtitulos> {
  const { entrada, config, userDataPath } = opciones;
  const avisar = opciones.avisar ?? (() => {});
  if (!config?.activo) return { ok: false, motivo: 'Los subtitulos estan apagados.' };

  const fuente = elegirFuente(opciones.segmentosVoz, opciones.segmentosOriginal);
  if (fuente.origen === 'ninguna') return { ok: false, motivo: fuente.motivo };

  const estilo = estiloEfectivo(config);
  const bloques = agruparEnBloques(fuente.segmentos, estilo.palabrasPorLinea, estilo.lineasALaVez);
  if (!bloques.length) return { ok: false, motivo: 'La transcripcion no dio ningun bloque de texto.' };

  const rutaCanvas = buscarCanvas(userDataPath);
  if (!rutaCanvas) {
    return { ok: false, motivo: 'No se encontro @napi-rs/canvas (viene con los paquetes de plantillas).' };
  }

  let canvasMod: any;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    canvasMod = require(rutaCanvas);
  } catch (e: any) {
    return { ok: false, motivo: 'No se pudo cargar el motor de dibujo: ' + e.message };
  }
  registrarLetras(canvasMod.GlobalFonts, userDataPath);

  const { ancho, alto, fps, duracion } = await medirVideo(entrada);
  if (!ancho || !alto) return { ok: false, motivo: 'No se pudieron leer las medidas del video.' };
  const total = Math.max(1, Math.round(duracion * fps));
  const salida = entrada.replace(/\.mp4$/i, '') + '.subs.tmp.mp4';

  const lienzo = canvasMod.createCanvas(ancho, alto);
  const ctx = lienzo.getContext('2d');
  const comienzo = Date.now();

  avisar(`[SUBS] ${bloques.length} bloques (${fuente.origen}) sobre ${total} fotogramas de ${ancho}x${alto}`);
  const callados = opciones.ocultarEn ?? [];
  if (callados.length) {
    const segundos = callados.reduce((s, x) => s + (x.hasta - x.desde), 0);
    avisar(`[SUBS] sin subtitulos en ${callados.length} tramo(s) de visuales/Motion, ${segundos.toFixed(1)}s: ` +
      callados.slice(0, 8).map((x) => x.desde.toFixed(2) + '-' + x.hasta.toFixed(2)).join(', ') +
      (callados.length > 8 ? ', ...' : ''));
  }

  const ff = spawn('ffmpeg', [
    '-v', 'error', '-y',
    '-i', entrada,
    '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${ancho}x${alto}`, '-framerate', String(fps), '-i', 'pipe:0',
    '-filter_complex', '[0:v][1:v]overlay=0:0:format=auto[v]',
    '-map', '[v]', '-map', '0:a?',
    '-c:v', 'libx264', '-preset', opciones.preset ?? 'veryfast', '-crf', String(opciones.calidadCrf ?? 20),
    '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart',
    salida,
  ], { stdio: ['pipe', 'ignore', 'pipe'] });

  let errorFfmpeg = '';
  ff.stderr?.on('data', (d) => { errorFfmpeg += String(d); });
  let errorTuberia: Error | null = null;
  ff.stdin.on('error', (e) => { errorTuberia = e; });
  const terminado = new Promise<void>((resolve, reject) => {
    ff.once('close', (codigo) => (codigo === 0 ? resolve() : reject(new Error('ffmpeg ' + codigo + ' ' + errorFfmpeg))));
  });

  try {
    for (let i = 0; i < total; i++) {
      if (errorTuberia) throw errorTuberia;
      ctx.clearRect(0, 0, ancho, alto);
      const t = i / fps;
      const bloque = sinSubtituloEn(opciones.ocultarEn, t) ? null : bloqueEn(bloques, t);
      dibujarSubtitulo(ctx as Ctx2D, { ancho, alto }, config, bloque, t);
      if (!ff.stdin.write(lienzo.data())) {
        await new Promise<void>((r) => ff.stdin.once('drain', () => r()));
      }
    }
    ff.stdin.end();
    await terminado;
  } catch (e: any) {
    try { ff.kill(); } catch { /* ya estaba muerto */ }
    try { await fs.promises.unlink(salida); } catch { /* no llego a crearse */ }
    return { ok: false, motivo: 'Fallo al grabar los subtitulos: ' + e.message };
  }

  // El cambio se hace al final y de golpe: hasta aqui, el video original sigue intacto en disco.
  await fs.promises.rm(entrada, { force: true });
  await fs.promises.rename(salida, entrada);
  const segundos = (Date.now() - comienzo) / 1000;
  return { ok: true, motivo: fuente.motivo, segundos };
}
