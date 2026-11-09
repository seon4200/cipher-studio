/**
 * LA PASADA DE MUSICA DEL EXPORT. Va DESPUES de pegar los clips y ANTES de los subtitulos (que
 * copian el audio tal cual). Si no hay musica, ni se llama.
 *
 * Igual que los subtitulos: si algo falla, el video ya exportado se queda como estaba y el log
 * dice por que. Nunca se pierde el video por la musica.
 */
import * as fs from 'fs';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import { filtroDeMusica, musicaValida, type PistaMusica } from '../shared/musica';

const ejecutar = promisify(execFile);

async function medir(ruta: string): Promise<{ duracion: number; hayAudio: boolean }> {
  const { stdout } = await ejecutar('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type',
    '-of', 'json', ruta]);
  const j = JSON.parse(String(stdout));
  return {
    duracion: Number(j?.format?.duration) || 0,
    hayAudio: Array.isArray(j?.streams) && j.streams.some((s: any) => s.codec_type === 'audio'),
  };
}

export async function mezclarMusica(opciones: {
  entrada: string;
  musica: PistaMusica | null | undefined;
  avisar?: (m: string) => void;
}): Promise<{ ok: boolean; motivo: string; segundos?: number }> {
  const avisar = opciones.avisar ?? (() => {});
  const m = musicaValida(opciones.musica);
  if (!m) return { ok: false, motivo: 'Sin música.' };
  if (!fs.existsSync(m.ruta)) return { ok: false, motivo: 'No encuentro la música: ' + m.ruta };

  const comienzo = Date.now();
  const { duracion, hayAudio } = await medir(opciones.entrada);
  if (!(duracion > 0)) return { ok: false, motivo: 'No se pudo medir el vídeo.' };
  const filtro = filtroDeMusica(m, duracion, hayAudio);
  const salida = opciones.entrada.replace(/\.mp4$/i, '') + '.musica.tmp.mp4';
  avisar(`[MUSICA] ${m.nombre} al ${Math.round(m.volumen * 100)} %` +
    `${m.bajarAlHablar ? ', se aparta cuando hay voz' : ''}, sobre ${duracion.toFixed(1)}s${hayAudio ? '' : ' (el vídeo no trae voz)'}`);

  const args = ['-v', 'error', '-y', '-i', opciones.entrada, '-stream_loop', '-1', '-i', m.ruta,
    '-filter_complex', filtro, '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', duracion.toFixed(3), '-movflags', '+faststart', salida];
  try {
    await new Promise<void>((resolve, reject) => {
      const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      ff.stderr?.on('data', (d) => { err += String(d); });
      ff.once('error', reject);
      ff.once('close', (c) => (c === 0 ? resolve() : reject(new Error('ffmpeg ' + c + ' ' + err.slice(-400)))));
    });
  } catch (e: any) {
    try { await fs.promises.unlink(salida); } catch { /* no llego a crearse */ }
    return { ok: false, motivo: 'Falló la mezcla de la música: ' + e.message };
  }
  // Solo se cambia si salio entero: hasta aqui el video exportado sigue intacto.
  await fs.promises.rm(opciones.entrada, { force: true });
  await fs.promises.rename(salida, opciones.entrada);
  return { ok: true, motivo: 'Música mezclada.', segundos: (Date.now() - comienzo) / 1000 };
}
