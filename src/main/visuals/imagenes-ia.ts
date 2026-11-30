import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { command } from '../build/media';
import { buscarAgy, falloDeAgy, preguntarAgy } from '../director/agy';

/**
 * IMÁGENES IA REALISTAS CON NVIDIA NIM (`black-forest-labs/flux.1-schnell`).
 *
 * Usa `NVIDIA_API_KEY` del `.env` para generar fotografías fotorrealistas documentales
 * en los momentos clave del guion (~4 s por imagen) y convertirlas en clips MP4 de
 * duración EXACTA al fotograma (30 fps) con movimiento suave Ken Burns (zoom lento).
 *
 * Se colocan como capas `v2` (`origen: 'imagenes-ia'`) sobre el hueco exacto del clip
 * elegido, sin tocar jamás la pista de voz ni la validación de `local-mix.ts`.
 */

const FLUX_SCHNELL_URL = 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell';
export const ORIGEN_IMAGENES_IA = 'imagenes-ia';

export interface ImagenIaGenerada {
  id: string;
  inicio: number;
  fin: number;
  duracion: number;
  frames: number;
  rutaImagen: string;
  rutaVideo: string;
  prompt: string;
  descripcion: string;
}

/** Genera una imagen fotorrealista con NVIDIA FLUX.1-schnell y la guarda en disco. */
export async function generarImagenFluxNvidia(o: {
  prompt: string;
  vertical: boolean;
  dirSalida: string;
  nombreBase?: string;
}): Promise<{ rutaImagen: string }> {
  const apiKey = (process.env.NVIDIA_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Falta NVIDIA_API_KEY en el archivo .env de CIPHER.');
  }

  await fsp.mkdir(o.dirSalida, { recursive: true });
  const width = o.vertical ? 768 : 1344;
  const height = o.vertical ? 1344 : 768;
  const hash = createHash('sha1').update(`${o.prompt}|${width}x${height}`).digest('hex').slice(0, 12);
  const base = o.nombreBase ? `${o.nombreBase}-${hash}` : `flux-${hash}`;
  const rutaImagen = path.join(o.dirSalida, `${base}.jpg`);

  if (fs.existsSync(rutaImagen) && fs.statSync(rutaImagen).size > 10_000) {
    return { rutaImagen };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 55_000);
  try {
    const res = await fetch(FLUX_SCHNELL_URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        prompt: o.prompt,
        width,
        height,
        steps: 4,
      }),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`NVIDIA FLUX devolvió HTTP ${res.status}: ${txt.slice(0, 220)}`);
    }

    const data: any = await res.json();
    const b64 = data?.artifacts?.[0]?.base64;
    if (!b64 || typeof b64 !== 'string') {
      throw new Error('NVIDIA FLUX respondió sin imagen en artifacts[0].base64.');
    }

    const buf = Buffer.from(b64, 'base64');
    // Un JPEG de 768x1344 completamente negro (filtro de seguridad de FLUX) pesa ~5-12 KB.
    if (buf.length < 18_000) {
      throw new Error('NVIDIA FLUX devolvió una imagen vacía/negra (filtrada por seguridad).');
    }

    await fsp.writeFile(rutaImagen, buf);
    return { rutaImagen };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Convierte una imagen IA en un clip MP4 de 30 fps con duración EXACTA en fotogramas
 * y movimiento cinematográfico suave (Ken Burns zoom 1.00 -> 1.08).
 */
export async function imagenIaAMp4KenBurns(o: {
  rutaImagen: string;
  rutaSalida: string;
  frames: number;
  vertical: boolean;
  direccion?: 'in' | 'out';
}): Promise<{ rutaVideo: string; frames: number; duracion: number }> {
  const fps = 30;
  const frames = Math.max(6, Math.round(o.frames));
  const ancho = o.vertical ? 1080 : 1920;
  const alto = o.vertical ? 1920 : 1080;
  const zoomExpr =
    o.direccion === 'out'
      ? `max(1.0,1.08-0.08*on/${frames})`
      : `min(1.08,1.0+0.08*on/${frames})`;

  // Escala previa a 2x para que zoompan sea nítido sin temblor
  const sw = ancho * 2;
  const sh = alto * 2;
  const vf = [
    `scale=${sw}:${sh}:force_original_aspect_ratio=increase`,
    `crop=${sw}:${sh}`,
    `zoompan=z='${zoomExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${ancho}x${alto}:fps=${fps}`,
    'format=yuv420p',
  ].join(',');

  await command(
    'ffmpeg',
    [
      '-y',
      '-v', 'error',
      '-i', o.rutaImagen,
      '-vf', vf,
      '-frames:v', String(frames),
      '-r', String(fps),
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      '-an',
      o.rutaSalida,
    ],
    undefined,
    60_000,
  );

  return { rutaVideo: o.rutaSalida, frames, duracion: Math.round((frames / fps) * 10000) / 10000 };
}

/** Genera UNA imagen IA realista y su MP4 Ken Burns para un tramo exacto [inicio, fin]. */
export async function generarClipImagenIaParaTramo(o: {
  projectPath: string;
  inicio: number;
  fin: number;
  prompt: string;
  descripcion?: string;
  vertical: boolean;
  direccion?: 'in' | 'out';
}): Promise<ImagenIaGenerada> {
  const fps = 30;
  const inicioF = Math.max(0, Math.round(o.inicio * fps));
  const finF = Math.max(inicioF + 6, Math.round(o.fin * fps));
  const frames = finF - inicioF;
  const inicioExacto = Math.round((inicioF / fps) * 10000) / 10000;
  const finExacto = Math.round((finF / fps) * 10000) / 10000;

  const dirSalida = path.join(o.projectPath, 'imagenes-ia');
  await fsp.mkdir(dirSalida, { recursive: true });

  const { rutaImagen } = await generarImagenFluxNvidia({
    prompt: o.prompt,
    vertical: o.vertical,
    dirSalida,
  });

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const rutaSalida = path.join(dirSalida, `ia-${stamp}.mp4`);
  const mp4 = await imagenIaAMp4KenBurns({
    rutaImagen,
    rutaSalida,
    frames,
    vertical: o.vertical,
    direccion: o.direccion,
  });

  return {
    id: `ia-${stamp}`,
    inicio: inicioExacto,
    fin: finExacto,
    duracion: mp4.duracion,
    frames: mp4.frames,
    rutaImagen,
    rutaVideo: mp4.rutaVideo,
    prompt: o.prompt,
    descripcion: o.descripcion || 'Imagen IA realista',
  };
}

/** Pide al motor elegido (Antigravity `agy` o Claude Code) elegir momentos clave y escribir prompts fotorrealistas. */
async function elegirMomentosClaveConClaude(o: {
  guion: string;
  clipsElegibles: Array<{ i: number; inicio: number; fin: number; duracion: number; texto: string }>;
  cantidad: number;
  vertical: boolean;
  proveedor?: string;
  modelo?: string;
}): Promise<Array<{ i: number; prompt: string; descripcion: string }>> {
  const formato = o.vertical ? 'vertical 9:16 portrait' : 'horizontal 16:9 widescreen';
  const sistema =
    'Eres un director de fotografía documental. Eliges los momentos más impactantes de un guion donde una fotografía realista generada por IA supera al stock genérico, y escribes prompts en INGLÉS fotorrealistas para FLUX.1-schnell. Respondes SOLO JSON.';

  const prompt = `GUION / TEMA DEL VÍDEO:
${o.guion.slice(0, 3500)}

CLIPS ELEGIBLES (usa el índice "i" exacto):
${JSON.stringify(o.clipsElegibles, null, 0)}

TAREA:
- Elige EXACTAMENTE ${o.cantidad} clips distintos de la lista (repartidos a lo largo del vídeo, priorizando momentos clave, históricos, emocionales o visuales difíciles de encontrar en stock).
- Para cada clip elegido, escribe un "prompt" en INGLÉS muy visual y fotorrealista para FLUX.1-schnell:
  * Estilo: fotografía documental cinematográfica realista, iluminación natural o dramática, lente 35mm, grano sutil, encuadre ${formato}.
  * SIN texto inventado ni marcas de agua ("no text, no watermark, photorealistic documentary photography").
  * Coherente 100% con lo que dice la voz en ese clip y el tema general del vídeo.
- Añade "descripcion" corta en español (máx. 6 palabras) para mostrar en el timeline.

Responde SOLO con JSON válido:
{"momentos":[{"i":0,"prompt":"Photorealistic documentary photograph...","descripcion":"Escritorio con monitor CRT años 90"}]}`;

  const llamarAgy = async (): Promise<string> => {
    const binario = buscarAgy();
    if (!binario) throw new Error('No encuentro `agy` (Antigravity) instalado.');
    const modeloAgy = o.modelo?.trim() || 'gemini-4-carbon-medium';
    const r = await preguntarAgy({
      binario,
      modelo: modeloAgy,
      prompt: `${sistema}\n\n${prompt}`,
      plazoMs: 120_000,
    });
    const fallo = falloDeAgy(r, modeloAgy);
    if (fallo) throw new Error(fallo.mensaje);
    return r.respuesta;
  };

  let stdout = '';
  if (String(o.proveedor || '').toLowerCase() === 'antigravity') {
    stdout = await llamarAgy();
  } else {
    const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_CODE_SAFE_MODE: '1' };
    delete env.ANTHROPIC_API_KEY;
    delete env.CLAUDECODE;

    try {
      stdout = await new Promise<string>((resolve, reject) => {
        const child = spawn(
          'claude',
          ['-p', '--model', 'sonnet', '--effort', 'medium', '--output-format', 'json', '--disable-slash-commands', '--strict-mcp-config', '--tools=', '--system-prompt', sistema],
          { cwd: os.tmpdir(), env, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'] },
        );
        let out = '', err = '';
        const timer = setTimeout(() => { try { child.kill(); } catch {} reject(new Error('Claude tardó demasiado eligiendo momentos IA.')); }, 120_000);
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (c: string) => { out += c; });
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (c: string) => { if (err.length < 2000) err += c; });
        child.on('error', (e) => { clearTimeout(timer); reject(e); });
        child.on('close', (code) => {
          clearTimeout(timer);
          if (code !== 0) { reject(new Error(`Claude devolvió ${code}: ${err.slice(0, 200)}`)); return; }
          try {
            const sobre = JSON.parse(out.trim());
            if (sobre?.is_error) { reject(new Error(String(sobre.result || 'Error en Claude Code.'))); return; }
            resolve(String(sobre?.result ?? out));
          } catch {
            resolve(out);
          }
        });
        child.stdin.on('error', () => {});
        child.stdin.end(prompt, 'utf8');
      });
    } catch (errClaude) {
      // Si Claude falla (ej. sin créditos), intentar automáticamente con Antigravity si está instalado
      if (buscarAgy()) {
        stdout = await llamarAgy();
      } else {
        throw errClaude;
      }
    }
  }

  const m = stdout.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('Claude no devolvió JSON válido de momentos IA.');
  const parsed = JSON.parse(m[0]);
  const lista = Array.isArray(parsed?.momentos) ? parsed.momentos : [];
  return lista
    .filter((x: any) => Number.isInteger(Number(x?.i)) && typeof x?.prompt === 'string' && x.prompt.trim().length > 10)
    .map((x: any) => ({
      i: Number(x.i),
      prompt: String(x.prompt).trim(),
      descripcion: typeof x.descripcion === 'string' && x.descripcion.trim() ? x.descripcion.trim().slice(0, 60) : 'Imagen IA realista',
    }));
}

/**
 * Flujo completo para el proyecto: lee el tema y clips elegibles (`stock` / `original`),
 * elige los momentos clave según `pct` (máx. 12 imágenes) y genera cada clip con FLUX.1-schnell + Ken Burns.
 */
export async function prepararImagenesIaParaProyecto(o: {
  projectPath: string;
  pct: number;
  clips?: any[];
  vertical?: boolean;
  proveedor?: string;
  modelo?: string;
  avisar?: (m: string) => void;
}): Promise<{ ok: boolean; motivo: string; generadas: ImagenIaGenerada[] }> {
  const avisar = o.avisar ?? (() => {});
  const pct = Math.max(0, Math.min(100, Math.round(Number(o.pct) || 0)));
  if (pct <= 0) return { ok: true, motivo: 'Imágenes IA en 0 %', generadas: [] };

  const statePath = path.join(o.projectPath, 'project-state.json');
  let estado: any = {};
  try {
    if (fs.existsSync(statePath)) estado = JSON.parse(await fsp.readFile(statePath, 'utf8'));
  } catch { /* sin estado */ }

  const vertical = o.vertical ?? (estado.aspectRatio === '9:16' || estado.aspectRatio === 'vertical');
  const clipsRaw: any[] = Array.isArray(o.clips) && o.clips.length > 0 ? o.clips : (estado.timelineVideoClips || []);
  const elegiblesRaw = clipsRaw
    .filter((c) => {
      if (!c || c.type === 'audio' || c.type === 'graphic') return false;
      const cat = String(c.category || '').toLowerCase();
      // Nunca pisar Visuales ni Motion: las imágenes IA reemplazan momentos clave sobre Stock u Original
      return (cat === 'stock' || cat === 'original' || cat === 'originales') && Number(c.durationSeconds) >= 1.2;
    })
    .sort((a, b) => Number(a.startSeconds) - Number(b.startSeconds));

  if (!elegiblesRaw.length) {
    return { ok: false, motivo: 'No hay clips de Stock u Original donde colocar imágenes IA.', generadas: [] };
  }

  const segmentos: any[] = Array.isArray(estado.newAudioSegments) && estado.newAudioSegments.length > 0
    ? estado.newAudioSegments
    : (Array.isArray(estado.transcriptSegments) ? estado.transcriptSegments : []);
  const textoEnRango = (a: number, b: number) => {
    const trozos = segmentos
      .filter((s) => Number(s.end ?? 0) > a && Number(s.start ?? 0) < b)
      .map((s) => String(s.text || '').trim())
      .filter(Boolean);
    return trozos.join(' ').slice(0, 180);
  };

  const clipsElegibles = elegiblesRaw.map((c, idx) => {
    const ini = Number(c.startSeconds) || 0;
    const dur = Number(c.durationSeconds) || 2;
    return {
      i: idx,
      inicio: Math.round(ini * 100) / 100,
      fin: Math.round((ini + dur) * 100) / 100,
      duracion: Math.round(dur * 100) / 100,
      texto: String(c.text || '').trim() || textoEnRango(ini, ini + dur) || String(c.name || ''),
    };
  });

  const guion =
    String(estado.aiScript || '').trim() ||
    segmentos.map((s) => String(s.text || '').trim()).join(' ').trim() ||
    clipsElegibles.map((c) => c.texto).join(' ');

  const cantidad = Math.max(1, Math.min(12, Math.round((clipsElegibles.length * pct) / 100)));
  const motorNom = String(o.proveedor || '').toLowerCase() === 'antigravity' ? 'Antigravity' : 'Claude';
  avisar(`IA Imágenes: ${motorNom} eligiendo ${cantidad} momentos clave…`);

  const momentos = await elegirMomentosClaveConClaude({
    guion,
    clipsElegibles,
    cantidad,
    vertical,
    proveedor: o.proveedor,
    modelo: o.modelo,
  });

  const vistos = new Set<number>();
  const elegidos = momentos.filter((m) => {
    if (m.i < 0 || m.i >= clipsElegibles.length || vistos.has(m.i)) return false;
    vistos.add(m.i);
    return true;
  }).slice(0, cantidad);

  if (!elegidos.length) {
    return { ok: false, motivo: 'Claude no seleccionó momentos válidos para imágenes IA.', generadas: [] };
  }

  const generadas: ImagenIaGenerada[] = [];
  for (let k = 0; k < elegidos.length; k++) {
    const m = elegidos[k];
    const clip = clipsElegibles[m.i];
    avisar(`IA Imágenes: generando ${k + 1}/${elegidos.length} (${m.descripcion})…`);
    try {
      const gen = await generarClipImagenIaParaTramo({
        projectPath: o.projectPath,
        inicio: clip.inicio,
        fin: clip.fin,
        prompt: m.prompt,
        descripcion: m.descripcion,
        vertical,
        direccion: k % 2 === 0 ? 'in' : 'out',
      });
      generadas.push(gen);
    } catch (e: any) {
      avisar(`IA Imágenes aviso en #${k + 1}: ${String(e?.message || e).slice(0, 100)}`);
    }
  }

  if (!generadas.length) {
    return { ok: false, motivo: 'No se pudo generar ninguna imagen IA con NVIDIA FLUX.', generadas: [] };
  }

  return {
    ok: true,
    motivo: `${generadas.length} imágenes IA realistas generadas (NVIDIA FLUX.1-schnell)`,
    generadas,
  };
}
