/**
 * LA PASADA DE CAPAS DEL EXPORT: los videos de las pistas de arriba, sobre el video ya montado.
 * Va DESPUES de pegar los clips y ANTES de la musica y los subtitulos. Sin capas, ni se llama.
 *
 * Por tramos (ver `tramosDelVideo`): el video se parte en trozos «montaje / capa», cada trozo se
 * hace aparte con sus fotogramas exactos y al final se pegan sin recodificar. El audio del video
 * montado se copia tal cual: la voz no se toca. Si algo falla, el video ya exportado se queda como
 * estaba y el log dice por que.
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import { capasValidas, tramosDelVideo, inicioEnArchivo, segundosDeArchivo, filtroZoomDeCapa, transicionEntreTramos, type Capa } from '../shared/capas';

const ejecutar = promisify(execFile);
const FPS = 30;

async function medir(ruta: string): Promise<{ ancho: number; alto: number; duracion: number }> {
  const { stdout } = await ejecutar('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height:format=duration', '-of', 'json', ruta]);
  const j = JSON.parse(String(stdout));
  return { ancho: Number(j?.streams?.[0]?.width) || 0, alto: Number(j?.streams?.[0]?.height) || 0, duracion: Number(j?.format?.duration) || 0 };
}

function ffmpeg(args: string[]): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    ff.stderr?.on('data', (d) => { err += String(d); });
    ff.once('error', reject);
    ff.once('close', (k) => (k === 0 ? resolve() : reject(new Error('ffmpeg ' + k + ' ' + err.slice(-500)))));
  });
}

export async function pegarCapas(opciones: {
  entrada: string;
  capas: Capa[] | null | undefined;
  calidadCrf?: number;
  preset?: string;
  avisar?: (m: string) => void;
  /** Del nombre interno de una transición (los 38 de CIPHER) al de FFmpeg xfade: el mapa del export. */
  mapaTransicion?: (nombre: string) => string;
}): Promise<{ ok: boolean; motivo: string; segundos?: number }> {
  const avisar = opciones.avisar ?? (() => {});
  const { ancho, alto, duracion } = await medir(opciones.entrada);
  if (!ancho || !alto || !(duracion > 0)) return { ok: false, motivo: 'No se pudo medir el vídeo montado.' };

  // Solo las que existen y caen dentro del video. Una que no, se dice y se salta: no tumba las demas.
  const capas: Capa[] = [];
  for (const c of capasValidas(opciones.capas)) {
    if (!fs.existsSync(c.ruta)) { avisar(`[CAPAS] se salta «${c.nombre}»: el archivo ya no está`); continue; }
    if (c.inicio >= duracion) { avisar(`[CAPAS] se salta «${c.nombre}»: empieza después del final del vídeo`); continue; }
    capas.push(c);
  }
  if (!capas.length) return { ok: false, motivo: 'Ninguna capa utilizable.' };

  const total = Math.round(duracion * FPS);
  const tramos = tramosDelVideo(capas, total);
  avisar(`[CAPAS] ${capas.length} capa(s) en ${tramos.length} tramo(s): ` + tramos.filter(t => t.capa).slice(0, 8).map(t =>
    `${(t.desdeFot / FPS).toFixed(2)}-${(t.hastaFot / FPS).toFixed(2)}s «${t.capa!.nombre}» (v${t.capa!.pista})`).join(', '));

  const comienzo = Date.now();
  const dir = fs.mkdtempSync(path.join(path.dirname(opciones.entrada), '.capas-'));
  const crf = String(opciones.calidadCrf ?? 20), preset = opciones.preset ?? 'veryfast';
  // Igual que los clips del export: encuadre a pantalla completa, y si el archivo se queda corto se
  // sostiene el ultimo fotograma; -frames:v corta en el fotograma exacto.
  const encuadre = `scale=${ancho}:${alto}:force_original_aspect_ratio=increase,crop=${ancho}:${alto},setsar=1`;
  const salida = opciones.entrada.replace(/\.mp4$/i, '') + '.capas.tmp.mp4';
  try {
    const trozos: string[] = [];
    for (let i = 0; i < tramos.length; i++) {
      const t = tramos[i];
      const n = t.hastaFot - t.desdeFot;
      const trozo = path.join(dir, `t${String(i).padStart(4, '0')}.mp4`);
      const comun = ['-r', String(FPS), '-c:v', 'libx264', '-preset', preset, '-crf', crf, '-pix_fmt', 'yuv420p', '-an', '-frames:v', String(n), trozo];
      if (!t.capa) {
        // Del montaje: -ss delante de -i y recodificando, FFmpeg corta en el fotograma exacto.
        await ffmpeg(['-v', 'error', '-y', '-ss', (t.desdeFot / FPS).toFixed(4), '-i', opciones.entrada,
          '-vf', `setsar=1,tpad=stop_mode=clone:stop_duration=2`, ...comun]);
      } else {
        const c = t.capa;
        const velocidad = c.duracion / segundosDeArchivo(c); // > 1 = mas lento
        const lento = Math.abs(velocidad - 1) > 0.005 ? `setpts=${velocidad.toFixed(6)}*PTS,` : '';
        // El zoom y el encuadre propios de la capa, los mismos que se ven en el preview.
        await ffmpeg(['-v', 'error', '-y', '-ss', inicioEnArchivo(c, t.desdeFot).toFixed(4), '-i', c.ruta,
          // El espejo va ANTES del zoom: en el preview la imagen se voltea y LUEGO se amplía y se
          // desplaza; al revés, el encuadre saldría desplazado hacia el lado contrario.
          '-vf', `${lento}${encuadre}${c.espejo ? ',hflip' : ''}${filtroZoomDeCapa(c, ancho, alto)},tpad=stop_mode=clone:stop_duration=10`, ...comun]);
      }
      trozos.push(trozo);
    }

    // ── TRANSICIONES MANUALES DE LAS CAPAS (09-11-2026) ──────────────────────────────────────────
    // La misma aritmética que el montaje (A2/A4 en `export-video`): 15 fotogramas de transición que
    // se comen los 7 últimos del trozo de antes y los 8 primeros del de después. La duración total
    // no cambia y la voz no se mueve. Un trozo de menos de 30 fotogramas va con corte seco.
    const TAIL = 7, HEAD = 8, TR = 15, MIN = 30;
    const tamanos = tramos.map(t => t.hastaFot - t.desdeFot);
    const transicionDespues: (string | null)[] = tramos.map((t, i) => {
      if (i === tramos.length - 1) return null;
      const nombre = transicionEntreTramos(t.capa, tramos[i + 1].capa);
      if (!nombre || tamanos[i] < MIN || tamanos[i + 1] < MIN) return null;
      return opciones.mapaTransicion ? opciones.mapaTransicion(nombre) : 'fade';
    });
    const finales: string[] = [];
    let conTransicion = 0;
    for (let i = 0; i < trozos.length; i++) {
      const quitaIni = i > 0 && transicionDespues[i - 1] ? HEAD : 0;
      const quitaFin = transicionDespues[i] ? TAIL : 0;
      let cuerpo = trozos[i];
      if (quitaIni || quitaFin) {
        cuerpo = path.join(dir, `b${String(i).padStart(4, '0')}.mp4`);
        await ffmpeg(['-v', 'error', '-y', '-i', trozos[i], '-vf', `trim=start_frame=${quitaIni}:end_frame=${tamanos[i] - quitaFin},setpts=PTS-STARTPTS`,
          '-r', String(FPS), '-c:v', 'libx264', '-preset', preset, '-crf', crf, '-pix_fmt', 'yuv420p', '-an', '-frames:v', String(tamanos[i] - quitaIni - quitaFin), cuerpo]);
      }
      finales.push(cuerpo);
      const xf = transicionDespues[i];
      if (xf) {
        // cola: los 7 últimos reales + 8 clonados; cabeza: 7 clonados + los 8 primeros reales.
        const cola = path.join(dir, `c${i}.mp4`), cabeza = path.join(dir, `h${i}.mp4`), tr = path.join(dir, `x${i}.mp4`);
        const enc = ['-r', String(FPS), '-c:v', 'libx264', '-preset', preset, '-crf', crf, '-pix_fmt', 'yuv420p', '-an', '-frames:v', String(TR)];
        await ffmpeg(['-v', 'error', '-y', '-i', trozos[i], '-vf', `trim=start_frame=${tamanos[i] - TAIL},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop=${TR - TAIL}`, ...enc, cola]);
        await ffmpeg(['-v', 'error', '-y', '-i', trozos[i + 1], '-vf', `trim=end_frame=${HEAD},setpts=PTS-STARTPTS,tpad=start_mode=clone:start=${TR - HEAD}`, ...enc, cabeza]);
        await ffmpeg(['-v', 'error', '-y', '-i', cola, '-i', cabeza, '-filter_complex',
          `[0:v][1:v]xfade=transition=${xf}:duration=${(TR / FPS).toFixed(4)}:offset=0,format=yuv420p`, ...enc, tr]);
        finales.push(tr);
        conTransicion++;
      }
    }
    if (conTransicion) avisar(`[CAPAS] ${conTransicion} transición(es) manual(es) en los cortes de las capas`);

    const lista = path.join(dir, 'lista.txt');
    fs.writeFileSync(lista, finales.map(t => `file '${t.split(path.sep).join('/')}'`).join('\n'));
    // Se pegan sin recodificar y se les pone el audio del montaje, copiado.
    await ffmpeg(['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lista, '-i', opciones.entrada,
      '-map', '0:v', '-map', '1:a?', '-c', 'copy', '-movflags', '+faststart', salida]);
  } catch (e: any) {
    try { await fs.promises.unlink(salida); } catch { /* no llego a crearse */ }
    return { ok: false, motivo: 'Falló al pegar las capas: ' + e.message };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  await fs.promises.rm(opciones.entrada, { force: true });
  await fs.promises.rename(salida, opciones.entrada);
  return { ok: true, motivo: `${capas.length} capa(s) pegadas en ${tramos.length} tramos.`, segundos: (Date.now() - comienzo) / 1000 };
}
