import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { command } from './build/media';
import { configPuenteDesdeEnv, generarVozOmniVoice } from './services/omnivoicePuente';

/**
 * MÓDULO D — PARCHE DE VOZ POR TRAMO.
 *
 * Permite arreglar un fragmento mal narrado del segundo `desde` al `hasta` sin regenerar
 * toda la narración de 3–5 minutos ni desfasar el resto del vídeo ni los subtítulos:
 *   1. Ajusta `[desde, hasta]` a los bordes exactos de palabra (Whisper) para no cortar sílabas.
 *   2. Genera SOLO ese fragmento con la misma voz y motor del proyecto (ElevenLabs u OmniVoice).
 *   3. Limpia silencios sobrantes y encaja la duración exactamente a `tB - tA` (usando `atempo`
 *      suave que conserva el tono de voz + micro-respiro si es más corto).
 *   4. Empalma `antes + parche + después` con `acrossfade` de 25 ms (cero clics, cero desfase).
 *   5. Actualiza los segmentos de subtítulos del tramo `[tA, tB]` con el texto nuevo.
 */

export interface PalabraSegmento {
  word: string;
  start: number;
  end: number;
}

export interface SegmentoVoz {
  start: number;
  end: number;
  text: string;
  words?: PalabraSegmento[];
}

export interface SolicitudParcheVoz {
  projectPath: string;
  audioPath: string;
  desde: number;
  hasta: number;
  textoNuevo: string;
  voiceId: string;
  voiceSpeed?: number;
  voiceStability?: number;
  voiceModel?: string;
  segmentos?: SegmentoVoz[];
}

export interface ResultadoParcheVoz {
  success: boolean;
  rutaAudio?: string;
  tA?: number;
  tB?: number;
  duracionTotal?: number;
  textoFinal?: string;
  segmentosActualizados?: SegmentoVoz[];
  aviso?: string;
  error?: string;
}

async function medirDuracionAudio(ruta: string): Promise<number> {
  const out = await command(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', ruta],
    undefined,
    20_000,
  );
  const d = parseFloat(out.trim());
  if (!Number.isFinite(d) || d <= 0) throw new Error('No se pudo medir la duración del audio.');
  return d;
}

function modelIdElevenLabs(nombre?: string): string {
  const s = String(nombre || '').toLowerCase();
  if (s.includes('turbo')) return 'eleven_turbo_v2_5';
  if (s.includes('english')) return 'eleven_monolingual_v1';
  return 'eleven_multilingual_v2';
}

async function generarFragmentoTTS(o: {
  texto: string;
  voiceId: string;
  voiceSpeed?: number;
  voiceStability?: number;
  voiceModel?: string;
  dirTemp: string;
}): Promise<string> {
  const salida = path.join(o.dirTemp, 'parche-bruto.mp3');

  if (o.voiceId.startsWith('omnivoice:')) {
    const cfg = configPuenteDesdeEnv();
    if (!cfg) throw new Error('OmniVoice no está configurado en .env (OMNIVOICE_PUENTE_URL / TOKEN).');
    const res = await generarVozOmniVoice(
      cfg,
      { voiceId: o.voiceId, text: o.texto, speed: o.voiceSpeed ?? 1.0 },
      { formato: 'mp3', timeoutMs: 3 * 60_000 },
    );
    await fsp.writeFile(salida, res.audio);
    return salida;
  }

  const apiKey = (process.env.ELEVENLABS_API_KEY || '').trim();
  if (!apiKey) throw new Error('Falta ELEVENLABS_API_KEY en el archivo .env.');
  if (!o.voiceId) throw new Error('No hay ninguna voz seleccionada para regenerar el tramo.');

  const stab = Math.max(0, Math.min(1, (Number(o.voiceStability ?? 50) || 50) / 100));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);
  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(o.voiceId)}`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: o.texto,
        model_id: modelIdElevenLabs(o.voiceModel),
        voice_settings: { stability: stab, similarity_boost: 0.75 },
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      throw new Error(`ElevenLabs devolvió HTTP ${res.status}: ${errTxt.slice(0, 200)}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000) throw new Error('ElevenLabs devolvió un audio vacío.');
    await fsp.writeFile(salida, buf);
    return salida;
  } finally {
    clearTimeout(timer);
  }
}

/** Ajusta `[desde, hasta]` a bordes exactos de palabra (Whisper) si hay palabras disponibles. */
function ajustarABordesDePalabra(
  desde: number,
  hasta: number,
  durTotal: number,
  segmentos?: SegmentoVoz[],
): { tA: number; tB: number } {
  let tA = Math.max(0, Math.min(durTotal - 0.5, desde));
  let tB = Math.max(tA + 0.4, Math.min(durTotal, hasta));
  if (!Array.isArray(segmentos) || !segmentos.length) {
    return { tA: Math.round(tA * 1000) / 1000, tB: Math.round(tB * 1000) / 1000 };
  }

  const palabras: PalabraSegmento[] = [];
  for (const s of segmentos) {
    if (Array.isArray(s.words) && s.words.length > 0) {
      for (const w of s.words) {
        if (Number.isFinite(w.start) && Number.isFinite(w.end)) palabras.push(w);
      }
    }
  }
  if (!palabras.length) {
    return { tA: Math.round(tA * 1000) / 1000, tB: Math.round(tB * 1000) / 1000 };
  }

  // Encontrar la primera y última palabra tocadas por [desde, hasta]
  const dentro = palabras.filter((w) => w.end > desde + 0.05 && w.start < hasta - 0.05);
  if (dentro.length > 0) {
    const primera = dentro[0];
    const ultima = dentro[dentro.length - 1];
    tA = Math.max(0, primera.start - 0.03);
    tB = Math.min(durTotal, ultima.end + 0.04);
  }
  return { tA: Math.round(tA * 1000) / 1000, tB: Math.round(tB * 1000) / 1000 };
}

/** Actualiza los segmentos de transcripción reemplazando el texto que caía dentro de [tA, tB]. */
function actualizarSegmentosEnTramo(
  segmentos: SegmentoVoz[] | undefined,
  tA: number,
  tB: number,
  textoNuevo: string,
): SegmentoVoz[] | undefined {
  if (!Array.isArray(segmentos) || !segmentos.length) return segmentos;
  const palabrasNuevas = textoNuevo.trim().split(/\s+/).filter(Boolean);
  const dur = Math.max(0.2, tB - tA);
  const paso = palabrasNuevas.length > 0 ? dur / palabrasNuevas.length : dur;
  const wordsNuevas: PalabraSegmento[] = palabrasNuevas.map((w, i) => ({
    word: w,
    start: Math.round((tA + i * paso) * 1000) / 1000,
    end: Math.round((tA + (i + 1) * paso) * 1000) / 1000,
  }));

  const resultado: SegmentoVoz[] = [];
  let insertado = false;
  for (const s of segmentos) {
    const sIni = Number(s.start) || 0;
    const sFin = Number(s.end) || sIni;
    // Fuera del tramo: se conserva intacto
    if (sFin <= tA + 0.03 || sIni >= tB - 0.03) {
      if (!insertado && sIni >= tB - 0.03) {
        resultado.push({ start: tA, end: tB, text: textoNuevo.trim(), words: wordsNuevas });
        insertado = true;
      }
      resultado.push(s);
      continue;
    }
    // Parcialmente antes o después: conservar las palabras que queden fuera
    if (Array.isArray(s.words) && s.words.length > 0) {
      const antes = s.words.filter((w) => w.end <= tA + 0.03);
      const despues = s.words.filter((w) => w.start >= tB - 0.03);
      if (antes.length > 0) {
        resultado.push({
          start: antes[0].start,
          end: antes[antes.length - 1].end,
          text: antes.map((w) => w.word).join(' '),
          words: antes,
        });
      }
      if (!insertado) {
        resultado.push({ start: tA, end: tB, text: textoNuevo.trim(), words: wordsNuevas });
        insertado = true;
      }
      if (despues.length > 0) {
        resultado.push({
          start: despues[0].start,
          end: despues[despues.length - 1].end,
          text: despues.map((w) => w.word).join(' '),
          words: despues,
        });
      }
    } else if (!insertado) {
      resultado.push({ start: tA, end: tB, text: textoNuevo.trim(), words: wordsNuevas });
      insertado = true;
    }
  }
  if (!insertado) {
    resultado.push({ start: tA, end: tB, text: textoNuevo.trim(), words: wordsNuevas });
  }
  return resultado.sort((a, b) => a.start - b.start);
}

/**
 * Empalma un archivo de audio de reemplazo (`rutaParcheBruto`) dentro de `[tA, tB]` de `audioPath`
 * manteniendo la duración EXACTA del audio original (`durTotal`) con crossfade de 25 ms.
 */
export async function empalmarParcheDeAudio(o: {
  audioPath: string;
  rutaParcheBruto: string;
  tA: number;
  tB: number;
  rutaSalida: string;
  dirTemp: string;
}): Promise<{ durTotal: number; aviso?: string }> {
  const durTotal = await medirDuracionAudio(o.audioPath);
  const tA = Math.max(0, Math.min(durTotal - 0.3, o.tA));
  const tB = Math.max(tA + 0.3, Math.min(durTotal, o.tB));
  const durObjetivo = tB - tA;

  // 1. Limpiar silencios muertos al principio/final del fragmento nuevo y pasarlo a WAV 44.1 kHz stereo
  const parcheLimpio = path.join(o.dirTemp, 'parche-limpio.wav');
  await command(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-i', o.rutaParcheBruto,
      '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,areverse,silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,areverse',
      '-ar', '44100', '-ac', '2',
      parcheLimpio,
    ],
    undefined,
    30_000,
  );

  let durNuevo = await medirDuracionAudio(parcheLimpio).catch(() => durObjetivo);
  if (!(durNuevo > 0.1)) {
    // Si silenceremove lo dejó vacío, usar el bruto tal cual
    await command('ffmpeg', ['-y', '-v', 'error', '-i', o.rutaParcheBruto, '-ar', '44100', '-ac', '2', parcheLimpio], undefined, 30_000);
    durNuevo = await medirDuracionAudio(parcheLimpio);
  }

  // 2. Ajustar duración del parche exactamente a durObjetivo
  const parcheAjustado = path.join(o.dirTemp, 'parche-ajustado.wav');
  const ratio = durNuevo / durObjetivo;
  let aviso: string | undefined;
  const filtrosParche: string[] = [];

  if (ratio > 1.03) {
    const tempo = Math.min(1.25, ratio);
    filtrosParche.push(`atempo=${tempo.toFixed(4)}`);
    if (ratio > 1.25) {
      aviso = `El texto nuevo era un poco largo (${durNuevo.toFixed(1)}s para ${durObjetivo.toFixed(1)}s); se aceleró al 1.25x y se ajustó al hueco para no desfasar el vídeo.`;
    }
  } else if (ratio < 0.85) {
    const tempo = Math.max(0.88, ratio);
    filtrosParche.push(`atempo=${tempo.toFixed(4)}`);
    const sobra = Math.max(0, durObjetivo - durNuevo / tempo);
    const delayMs = Math.round((sobra / 2) * 1000);
    if (delayMs > 10) filtrosParche.push(`adelay=${delayMs}|${delayMs}`);
  }
  filtrosParche.push(`apad=whole_dur=${durObjetivo.toFixed(4)}`, `atrim=0:${durObjetivo.toFixed(4)}`, 'asetpts=PTS-STARTPTS');

  await command(
    'ffmpeg',
    ['-y', '-v', 'error', '-i', parcheLimpio, '-af', filtrosParche.join(','), '-ar', '44100', '-ac', '2', parcheAjustado],
    undefined,
    30_000,
  );

  // 3. Empalmar [antes] + [parcheAjustado] + [despues] con crossfade suave de 25 ms
  const cf = 0.025;
  const tieneAntes = tA > 0.06;
  const tieneDespues = durTotal - tB > 0.06;
  const inputs: string[] = [];
  const fParts: string[] = [];
  let idx = 0;

  let labelCur = '';
  if (tieneAntes) {
    const antesWav = path.join(o.dirTemp, 'antes.wav');
    await command(
      'ffmpeg',
      ['-y', '-v', 'error', '-i', o.audioPath, '-t', tA.toFixed(4), '-ar', '44100', '-ac', '2', antesWav],
      undefined,
      30_000,
    );
    inputs.push('-i', antesWav);
    labelCur = `[${idx}:a]`;
    idx++;
  }

  inputs.push('-i', parcheAjustado);
  const labelParche = `[${idx}:a]`;
  idx++;

  if (tieneAntes) {
    fParts.push(`${labelCur}${labelParche}acrossfade=d=${cf}:c1=tri:c2=tri[m1]`);
    labelCur = '[m1]';
  } else {
    labelCur = labelParche;
  }

  if (tieneDespues) {
    const despuesWav = path.join(o.dirTemp, 'despues.wav');
    await command(
      'ffmpeg',
      ['-y', '-v', 'error', '-ss', tB.toFixed(4), '-i', o.audioPath, '-ar', '44100', '-ac', '2', despuesWav],
      undefined,
      30_000,
    );
    inputs.push('-i', despuesWav);
    const labelDesp = `[${idx}:a]`;
    idx++;
    fParts.push(`${labelCur}${labelDesp}acrossfade=d=${cf}:c1=tri:c2=tri[aout]`);
    labelCur = '[aout]';
  }

  await fsp.mkdir(path.dirname(o.rutaSalida), { recursive: true });
  const ffArgs = ['-y', '-v', 'error', ...inputs];
  if (fParts.length > 0) {
    ffArgs.push('-filter_complex', fParts.join(';'), '-map', labelCur);
  } else {
    ffArgs.push('-map', '0:a');
  }
  ffArgs.push('-c:a', 'libmp3lame', '-b:a', '192k', o.rutaSalida);

  await command('ffmpeg', ffArgs, undefined, 60_000);
  return { durTotal, aviso };
}

/** Punto de entrada principal del Módulo D: regenera y empalma solo el tramo [desde, hasta]. */
export async function parchearTramoDeVoz(req: SolicitudParcheVoz): Promise<ResultadoParcheVoz> {
  const textoFinal = String(req.textoNuevo || '').trim();
  if (!textoFinal) return { success: false, error: 'Falta el texto nuevo para narrar en ese tramo.' };
  if (!req.audioPath || !fs.existsSync(req.audioPath)) {
    return { success: false, error: 'No encuentro el archivo de voz actual del proyecto.' };
  }
  if (!req.projectPath || !fs.existsSync(req.projectPath)) {
    return { success: false, error: 'No hay carpeta de proyecto abierta.' };
  }

  const dirTemp = await fsp.mkdtemp(path.join(os.tmpdir(), 'cipher-parche-voz-'));
  try {
    const durTotal = await medirDuracionAudio(req.audioPath);
    const { tA, tB } = ajustarABordesDePalabra(req.desde, req.hasta, durTotal, req.segmentos);
    if (tB - tA < 0.35) {
      return { success: false, error: 'El tramo indicado es demasiado corto (mínimo 0.4 s).' };
    }

    const rutaParcheBruto = await generarFragmentoTTS({
      texto: textoFinal,
      voiceId: req.voiceId,
      voiceSpeed: req.voiceSpeed,
      voiceStability: req.voiceStability,
      voiceModel: req.voiceModel,
      dirTemp,
    });

    const dirVoices = path.join(req.projectPath, 'materiales', 'voices');
    await fsp.mkdir(dirVoices, { recursive: true });
    const rutaSalida = path.join(dirVoices, `voice-parche-${Date.now()}.mp3`);

    const { aviso } = await empalmarParcheDeAudio({
      audioPath: req.audioPath,
      rutaParcheBruto,
      tA,
      tB,
      rutaSalida,
      dirTemp,
    });

    const segmentosActualizados = actualizarSegmentosEnTramo(req.segmentos, tA, tB, textoFinal);

    return {
      success: true,
      rutaAudio: rutaSalida,
      tA,
      tB,
      duracionTotal: durTotal,
      textoFinal,
      segmentosActualizados,
      aviso,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'No se pudo parchear ese tramo de voz.' };
  } finally {
    await fsp.rm(dirTemp, { recursive: true, force: true }).catch(() => {});
  }
}
