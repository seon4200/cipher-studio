import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { BUILD_FPS, MAX_CLIP_FRAMES, MIN_CLIP_FRAMES } from '../../shared/build-plan';

export class BuildFailure extends Error {
  code: string;
  retryable: boolean;
  constructor(code: string, message: string, retryable = false) {
    super(message); this.code = code; this.retryable = retryable;
  }
}

export function withTimeout(signal: AbortSignal, ms: number): AbortSignal & { dispose: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new BuildFailure('TIMEOUT', 'La operación superó su tiempo permitido.', true)), ms);
  const abort = () => controller.abort(signal.reason);
  controller.signal.addEventListener('abort', () => { clearTimeout(timer); signal.removeEventListener('abort', abort); }, { once: true });
  if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true });
  timer.unref();
  return Object.assign(controller.signal, { dispose: () => controller.abort(new Error('Operación finalizada.')) });
}

export async function command(program: string, args: string[], signal?: AbortSignal, timeoutMs = 120_000) {
  signal?.throwIfAborted();
  return new Promise<string>((resolve, reject) => {
    const child = spawn(program, args, { windowsHide: true, shell: false });
    let output = '', errors = '', timedOut = false;
    const stop = () => { child.kill(); };
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
    signal?.addEventListener('abort', stop, { once: true });
    child.stdout.on('data', d => { output += d.toString(); });
    child.stderr.on('data', d => { errors = (errors + d.toString()).slice(-2000); });
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', stop); };
    child.on('error', e => { cleanup(); reject(new BuildFailure('TOOL_UNAVAILABLE', `${program}: ${e.message}`)); });
    child.on('close', code => {
      cleanup();
      if (signal?.aborted) reject(signal.reason || new Error('Cancelado'));
      else if (timedOut) reject(new BuildFailure('MEDIA_TIMEOUT', `${program} superó el tiempo permitido.`, true));
      else if (code !== 0) reject(new BuildFailure('MEDIA_INVALID', `${program} no pudo procesar el archivo: ${errors}`, true));
      else resolve(output);
    });
  });
}

export async function probe(file: string, signal?: AbortSignal) {
  const data = JSON.parse(await command('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,duration,nb_frames,r_frame_rate:format=duration',
    '-of', 'json', file], signal, 30_000));
  const stream = data.streams?.[0];
  const duration = Number(stream?.duration || data.format?.duration);
  if (!stream || !Number.isFinite(duration) || duration <= 0)
    throw new BuildFailure('SOURCE_INVALID', 'El archivo no contiene vídeo con duración válida.');
  return { duration, frames: Number(stream.nb_frames), width: Number(stream.width), height: Number(stream.height) };
}

export async function sha256(file: string, signal?: AbortSignal): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file, { signal })) hash.update(chunk);
  return hash.digest('hex');
}

export async function validateMedia(file: string, frames: number, signal?: AbortSignal, expectedHash?: string,
  minimumFrames = MIN_CLIP_FRAMES,
  /** Tope de duracion. Por defecto el de construccion; Visuales y su stock pasan el suyo. */
  maximumFrames = MAX_CLIP_FRAMES) {
  const meta = await probe(file, signal);
  const duration = frames / BUILD_FPS;
  // EL QUINTO SITIO CON LOS TRES SEGUNDOS METIDOS A MANO, y el que mataba el stock.
  //
  // Habia dos topes -- `frames > 3 * BUILD_FPS` y `meta.duration > 3.000001` -- mas la
  // tolerancia de una milesima sobre la duracion del contenedor. Medido descargando clips
  // reales de Pixabay para escenas de este proyecto:
  //
  //   "antique clock"  2,76s =  83 cuadros  -> pasaba
  //   "ocean waves"    3,00s =  90 cuadros  -> pasaba
  //   "sailing ship"   3,50s = 105 cuadros  -> RECHAZADO
  //   "clock face"     4,00s = 120 cuadros  -> RECHAZADO
  //
  // Y el `catch` del buscador de stock se tragaba el error, asi que por fuera parecia que no
  // habia material: 3 escenas cubiertas de 17 cuando los candidatos en verde eran 8, 15, 8 y 9.
  //
  // El tope pasa a ser un parametro con el valor de siempre por defecto, igual que en
  // `cutMedia`, para no cambiar el camino de construccion. Y la tolerancia es de medio
  // fotograma, porque la duracion del contenedor no es la cuenta de fotogramas.
  if (frames < minimumFrames || frames > maximumFrames || meta.frames !== frames ||
      meta.duration > maximumFrames / BUILD_FPS + 0.000001 ||
      Math.abs(meta.duration - duration) > 0.5 / BUILD_FPS)
    throw new BuildFailure('DURATION_MISMATCH', 'El clip generado no coincide con los fotogramas del plan.', true);
  await command('ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-map', '0:v:0', '-f', 'null', '-'], signal);
  const digest = await sha256(file, signal);
  if (expectedHash && digest !== expectedHash)
    throw new BuildFailure('FILE_CHANGED', 'El clip guardado cambió o está dañado.', true);
  return { duration, frames, sha256: digest };
}

export async function cutMedia(source: string, output: string, requestedStart: number, frames: number,
  aspectRatio: string, signal?: AbortSignal, outputWidth?: number, minimumFrames = 1, cropChoice = 'center',
  /**
   * El tope de duracion del recorte. Por defecto el de siempre, 3 segundos, para no cambiar el
   * camino de construccion; Visuales pasa el suyo porque sus escenas duran lo que la frase.
   */
  maximumFrames = MAX_CLIP_FRAMES,
  /**
   * UN PLANO MAS CORTO QUE LA ESCENA SE REPITE EN BUCLE EN VEZ DE TIRARSE.
   *
   * Exigir que el plano cubriera la escena ENTERA descartaba candidatos buenos antes siquiera
   * de mirarlos: en pasadas reales del usuario, "14 cortos para 6,3 s" y "8 cortos para 4,3 s"
   * en una sola consulta. Con los proveedores dando ocho resultados utiles, tirar catorce por
   * durar cuatro segundos en vez de seis es el descarte que mas material cuesta.
   *
   * John lo aprobo asi: "un clip de 4 s para una escena de 6,3 s entra y se repite en bucle
   * hasta cubrirla; el bucle en un plano ambiente no se nota".
   *
   * Apagado por defecto: el camino de construccion viejo no cambia.
   */
  permitirBucle = false,
  /**
   * QUE PARTE DEL ORIGINAL SE VE EN CADA PLANO (sin franjas, centrada en lo importante y apartada
   * de la marca). Lo calcula `visuals/encuadre-corte.ts` y solo lo pasa el montaje, solo para los
   * clips del video original. Sin el, este corte es EXACTAMENTE el de siempre: el stock, las vistas
   * previas, "Cortar en Clips" y la construccion vieja no lo pasan.
   */
  encuadre?: EncuadreDelCorte) {
  const meta = await probe(source, signal);
  const duration = frames / BUILD_FPS;
  // MEDIO FOTOGRAMA DE TOLERANCIA (ver abajo): asi se decide si hay que repetir la fuente.
  const seQuedaCorto = meta.duration + 0.5 / BUILD_FPS < duration;
  const enBucle = seQuedaCorto && permitirBucle && meta.duration > 0;
  if (!Number.isInteger(frames) || frames < minimumFrames || frames > maximumFrames ||
      !Number.isFinite(requestedStart) || requestedStart < 0 ||
      // MEDIO FOTOGRAMA DE TOLERANCIA, NO UNA MILLONESIMA.
      //
      // `meta.duration` es la duracion del CONTENEDOR y un MP4 la guarda con la precision de su
      // escala de tiempo, no en fotogramas exactos. Medido sobre clips de esta biblioteca: un
      // clip de 71 fotogramas reales -- contados con ffprobe -- informa 2,366016s cuando 71/30
      // son 2,3666667s. Con la tolerancia de 0,000001 el recorte se rechazaba con
      // "El video fuente no permite un recorte valido", teniendo el material entero al lado.
      (seQuedaCorto && !enBucle))
    throw new BuildFailure('SOURCE_INTERVAL', 'El vídeo fuente no permite un recorte válido de esta duración.');
  // En bucle se empieza por el principio: `-ss` sobre una fuente repetida no tiene sentido.
  const sourceStart = enBucle ? 0 : Math.max(0, Math.min(requestedStart, meta.duration - duration));
  // EL ENCUADRE SE DECIDIO PARA UN TRAMO EXACTO: sus planos se midieron desde `encuadre.desde`.
  // Si el corte empieza en otro sitio (o va en bucle), los cambios de plano caerian en otro
  // fotograma, y un encuadre mal colocado es peor que ninguno: se para aqui en vez de sacar un
  // clip raro.
  if (encuadre) {
    if (enBucle || !Number.isFinite(encuadre.desde) || Math.abs(sourceStart - encuadre.desde) > 0.5 / BUILD_FPS)
      throw new BuildFailure('CROP_INVALID', 'El encuadre se calculó para otro tramo del vídeo.');
    comprobarEncuadre(encuadre, meta.width, meta.height, frames);
  }
  const vertical = aspectRatio === '9:16' || aspectRatio === 'vertical';
  const square = aspectRatio === '1:1' || aspectRatio === 'square';
  const width = outputWidth || (vertical || square ? 1080 : 1920);
  const height = Math.round((square ? width : vertical ? width * 16 / 9 : width * 9 / 16) / 2) * 2;
  const targetRatio = width / height;
  const sourceRatio = meta.width / meta.height;
  const fits = Math.abs(sourceRatio - targetRatio) / targetRatio < 0.01;
  const allowedCrops = fits ? ['fit', 'center'] : sourceRatio > targetRatio ? ['left', 'center', 'right'] : ['top', 'center', 'bottom'];
  if (!allowedCrops.includes(cropChoice))
    throw new BuildFailure('CROP_INVALID', 'El encuadre seleccionado no es válido para el formato de salida.');
  const cropFilter = encuadre ? filtroConEncuadre(width, height, encuadre) : cropFrameFilter(width, height, cropChoice);
  await fs.mkdir(path.dirname(output), { recursive: true });
  const partial = `${output}.${randomUUID()}.part.mp4`;
  try {
    await command('ffmpeg', ['-v', 'error', '-nostdin', '-y',
      // `-stream_loop` va ANTES del `-i` al que afecta; `-frames:v` corta donde toque.
      ...(enBucle ? ['-stream_loop', '-1'] : []), '-ss', String(sourceStart), '-i', source,
      '-map', '0:v:0', '-an', '-vf',
      `fps=${BUILD_FPS},${cropFilter}`,
      '-frames:v', String(frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', partial], signal);
    const verified = await validateMedia(partial, frames, signal, undefined, minimumFrames, maximumFrames);
    signal?.throwIfAborted();
    await fs.rename(partial, output);
    return { ...verified, sourceStart, cropId: cropChoice };
  } finally { await fs.rm(partial, { force: true }); }
}

/** Shared FFmpeg crop transform for model samples, playback previews and final clips. */
export function cropFrameFilter(width: number, height: number, cropChoice: string) {
  const x = cropChoice === 'left' ? '0' : cropChoice === 'right' ? 'in_w-out_w' : '(in_w-out_w)/2';
  const y = cropChoice === 'top' ? '0' : cropChoice === 'bottom' ? 'in_h-out_h' : '(in_h-out_h)/2';
  return cropChoice === 'fit'
    ? 'scale=' + width + ':' + height + ':force_original_aspect_ratio=decrease,pad=' + width + ':' + height + ':(ow-iw)/2:(oh-ih)/2,setsar=1'
    : 'scale=' + width + ':' + height + ':force_original_aspect_ratio=increase,crop=' + width + ':' + height + ':' + x + ':' + y + ',setsar=1';
}

// ── EL ENCUADRE DE UN CLIP DEL ORIGINAL ──────────────────────────────────────────────────────

/** Una ventana del original, en pixeles del original ENTERO, desde el fotograma `desdeFotograma` del clip. */
export interface VentanaDelCorte { desdeFotograma: number; x: number; y: number; w: number; h: number }
/**
 * Una ventana por plano. La primera empieza en el fotograma 0; todas miden lo mismo. `desde` es el
 * segundo del original para el que se midieron los planos: el que `cutMedia` usara de verdad, ya
 * con el tope del final del video aplicado.
 */
export interface EncuadreDelCorte { desde: number; ventanas: VentanaDelCorte[] }

/** Un encuadre que no cuadra con el video se rechaza entero: nada de recortar a medias. */
export function comprobarEncuadre(e: EncuadreDelCorte, anchoFuente: number, altoFuente: number, frames: number) {
  const v = e?.ventanas;
  const mal = (por: string) => new BuildFailure('CROP_INVALID', 'El encuadre del clip no es válido: ' + por + '.');
  if (!Array.isArray(v) || !v.length || v.length > 64) throw mal('no trae ventanas');
  const { w, h } = v[0];
  for (let i = 0; i < v.length; i++) {
    const { desdeFotograma: f, x, y } = v[i];
    if (![f, x, y, v[i].w, v[i].h].every(Number.isInteger)) throw mal('medidas que no son enteras');
    if (v[i].w !== w || v[i].h !== h) throw mal('ventanas de distinto tamaño');
    if (i === 0 ? f !== 0 : f <= v[i - 1].desdeFotograma || f >= frames) throw mal('cambios de plano fuera de orden');
    // h264 con yuv420p no admite medidas impares, y una ventana fuera del cuadro no existe.
    if (w < 2 || h < 2 || w % 2 || h % 2) throw mal('medidas impares');
    if (x < 0 || y < 0 || x + w > anchoFuente || y + h > altoFuente) throw mal('ventana fuera del vídeo');
  }
}

/**
 * EL MISMO FILTRO DE SIEMPRE, PRECEDIDO DE UN `crop` QUE SE MUEVE EN CADA CAMBIO DE PLANO.
 *
 * `crop` evalua x e y en cada fotograma, y `n` es el numero de fotograma que le llega. Como va
 * detras de `fps=30`, `n` es el fotograma del clip: la ventana salta justo en el corte de plano,
 * donde la imagen cambia de todas formas y el salto no se ve. Despues, el `scale` y el `crop` al
 * centro de `cropFrameFilter`, que solo ajustan los pocos pixeles de redondeo de la ventana.
 * Las comas de `if()` van entre comillas simples: si no, el filtro se partiria en ellas.
 */
export function filtroConEncuadre(width: number, height: number, e: EncuadreDelCorte) {
  const v = e.ventanas;
  const eje = (k: 'x' | 'y') => {
    // Solo cuentan los planos donde ESTE eje cambia: en vertical la y no se mueve nunca.
    const cambios = v.filter((w, i) => i === 0 || w[k] !== v[i - 1][k]);
    let expr = String(cambios[cambios.length - 1][k]);
    for (let i = cambios.length - 2; i >= 0; i--)
      expr = 'if(lt(n,' + cambios[i + 1].desdeFotograma + '),' + cambios[i][k] + ',' + expr + ')';
    return cambios.length > 1 ? "'" + expr + "'" : expr;
  };
  return 'crop=' + v[0].w + ':' + v[0].h + ':' + eje('x') + ':' + eje('y') + ',' + cropFrameFilter(width, height, 'center');
}
