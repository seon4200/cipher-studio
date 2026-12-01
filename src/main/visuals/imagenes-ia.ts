import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { command } from '../build/media';
import { buscarAgy, falloDeAgy, preguntarAgy } from '../director/agy';
import { buscarEnFuentes } from './fuentes-imagen';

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
    // Un JPEG de 768x1344 completamente negro (filtro de seguridad de FLUX) pesa ~5-6.5 KB;
    // las ilustraciones neón minimalistas sobre fondo negro pesan ~10-40 KB, así que el corte seguro es 8 KB.
    if (buf.length < 8_000) {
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

/**
 * Busca primero una imagen real en internet (Brave / Wikimedia / Pexels) y la descarga.
 * Devuelve `null` si no encuentra ninguna imagen limpia de buena calidad (para caer en IA FLUX).
 */
async function buscarYDescargarImagenWeb(
  consulta: string,
  dirSalida: string,
  vertical: boolean,
): Promise<{ rutaImagen: string; fuente: string } | null> {
  const q = String(consulta || '').trim();
  if (q.length < 3) return null;
  try {
    const cands = await buscarEnFuentes(q, ['web', 'wikimedia', 'pexels'], { vertical, limite: 6 });
    const bloqueados = /(shutterstock|gettyimages|istockphoto|alamy|depositphotos|123rf|dreamstime|vecteezy|watermark)/i;
    for (const c of cands) {
      const urls = [c.url, ...(c.alternativas || [])].filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u));
      for (const u of urls) {
        if (bloqueados.test(u)) continue;
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 10_000);
        try {
          const res = await fetch(u, {
            signal: ctrl.signal,
            headers: { 'User-Agent': 'CIPHER-Studio/1.0 (+https://cipher.local)' },
          });
          if (!res.ok) continue;
          const ct = String(res.headers.get('content-type') || '').toLowerCase();
          if (!ct.includes('image/')) continue;
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 18_000 || buf.length > 15_000_000) continue;
          const ext = ct.includes('png') ? '.png' : ct.includes('webp') ? '.webp' : '.jpg';
          const hash = createHash('sha1').update(u).digest('hex').slice(0, 12);
          const rutaImagen = path.join(dirSalida, `web-${hash}${ext}`);
          await fsp.writeFile(rutaImagen, buf);
          return { rutaImagen, fuente: c.fuente || 'web' };
        } catch {
          // probar siguiente candidata
        } finally {
          clearTimeout(timer);
        }
      }
    }
  } catch {
    // sin conexión o sin clave de buscador: caerá limpiamente a IA FLUX
  }
  return null;
}

/** Genera UNA imagen (primero busca real en Brave/web; si no hay nada, la crea con NVIDIA FLUX neón) y su MP4 Ken Burns. */
export async function generarClipImagenIaParaTramo(o: {
  projectPath: string;
  inicio: number;
  fin: number;
  prompt: string;
  consultaWeb?: string;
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

  // 1) Intentar primero imagen real en internet (Brave / Wikimedia / Pexels)
  let rutaImagen = '';
  let origenEtiqueta = 'IA';
  const consultaLimpia = String(o.consultaWeb || '').trim();
  if (consultaLimpia) {
    const webImg = await buscarYDescargarImagenWeb(consultaLimpia, dirSalida, o.vertical);
    if (webImg) {
      rutaImagen = webImg.rutaImagen;
      origenEtiqueta = `Web (${webImg.fuente})`;
    } else {
      // Segundo intento simplificado (primeras 2 palabras) antes de depender de FLUX
      const corta = consultaLimpia.split(/\s+/).slice(0, 2).join(' ');
      if (corta && corta !== consultaLimpia) {
        const webImg2 = await buscarYDescargarImagenWeb(corta, dirSalida, o.vertical);
        if (webImg2) {
          rutaImagen = webImg2.rutaImagen;
          origenEtiqueta = `Web (${webImg2.fuente})`;
        }
      }
    }
  }

  // 2) Si no se encontró en internet (o es concepto abstracto), generar con NVIDIA FLUX neón minimalista
  if (!rutaImagen) {
    try {
      const resFlux = await generarImagenFluxNvidia({
        prompt: o.prompt,
        vertical: o.vertical,
        dirSalida,
      });
      rutaImagen = resFlux.rutaImagen;
      origenEtiqueta = 'IA neón';
    } catch (errFlux) {
      // Respaldo de emergencia si NVIDIA FLUX está caído o lento: buscar imagen editorial en web con palabras clave del prompt
      const palabrasPrompt = String(o.descripcion || o.prompt || '')
        .replace(/[^a-zA-ZáéíóúñÁÉÍÓÚÑ0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 4)
        .slice(0, 3)
        .join(' ');
      const webRespaldo = palabrasPrompt ? await buscarYDescargarImagenWeb(palabrasPrompt, dirSalida, o.vertical) : null;
      if (webRespaldo) {
        rutaImagen = webRespaldo.rutaImagen;
        origenEtiqueta = `Web (${webRespaldo.fuente})`;
      } else {
        throw errFlux;
      }
    }
  }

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
    descripcion: `${o.descripcion || 'Imagen'} [${origenEtiqueta}]`,
  };
}

/** Pide al motor elegido (Antigravity `agy` o Claude Code) elegir momentos clave, búsqueda Brave/web y prompt neón de respaldo. */
async function elegirMomentosClaveConClaude(o: {
  guion: string;
  clipsElegibles: Array<{ i: number; inicio: number; fin: number; duracion: number; texto: string }>;
  cantidad: number;
  vertical: boolean;
  proveedor?: string;
  modelo?: string;
}): Promise<Array<{ i: number; consultaWeb: string; prompt: string; descripcion: string }>> {
  const formato = o.vertical ? 'vertical 9:16 portrait' : 'horizontal 16:9 widescreen';
  const sistema =
    'Eres un director de arte minimalista editorial. Eliges los momentos más impactantes de un guion donde una ilustración simbólica de líneas neón luminosas sobre fondo negro profundo supera al stock genérico, y escribes prompts en INGLÉS para FLUX.1-schnell. Respondes SOLO JSON.';

  const prompt = `GUION / TEMA DEL VÍDEO:
${o.guion.slice(0, 3500)}

CLIPS ELEGIBLES (usa el índice "i" exacto):
${JSON.stringify(o.clipsElegibles, null, 0)}

TAREA:
- Elige EXACTAMENTE ${o.cantidad} clips distintos de la lista (repartidos a lo largo del vídeo, priorizando momentos clave, conceptos psicológicos, contrastes, metáforas o paralelismos).
- Para cada clip elegido, devuelve:
  1) "consultaWeb": OBLIGATORIO — 2 a 4 palabras claras en INGLÉS para buscar una imagen real limpia en internet (Brave/Wikimedia/Pexels) sobre la persona, estudio, objeto o concepto de ese tramo (ej. "red wine glass dark", "polygraph lie detector", "human eye close up dark", "coin flip dark"). NUNCA lo dejes vacío.
  2) "prompt": prompt en INGLÉS de respaldo (para FLUX si internet no encuentra buena foto) siguiendo EXACTAMENTE este estilo visual editorial minimalista (NUNCA fotos realistas de caras ni manos):
  * Estilo obligatorio: "Minimalist glowing neon line-art illustration on a deep matte dark black-navy background, subtle dark perspective grid floor fading into darkness, delicate luminous gradient outlines in soft cyan, rose pink, and warm amber gold, tiny floating glowing dust particles, centered symbolic composition, clean vector-like editorial aesthetic, ${formato}, no text, no letters, no watermark".
  * Usa SIEMPRE metáforas visuales icónicas y objetos simbólicos limpios (cerebro, balanza, reloj de arena, brújula, puertas, siluetas humanas minimalistas sin rasgos faciales, huellas/pisadas luminosas, instrumentos de cabina, etc.).
  * NUNCA pidas rostros realistas, primer plano de manos ni fotografía realista (para evitar deformidades). Si aparecen personas, SIEMPRE como "minimalist anonymous glowing line silhouette from behind or wide shot".
  * Coherente 100% con lo que dice la voz en ese clip y el tema general del vídeo.
  3) "descripcion": corta en español (máx. 6 palabras) para mostrar en el timeline.

Responde SOLO con JSON válido:
{"momentos":[{"i":0,"consultaWeb":"vintage balance scale dark","prompt":"Minimalist glowing neon line-art illustration on a deep matte dark black-navy background...","descripcion":"Balanza entre emoción y razón"}]}`;

  const llamarAgy = async (): Promise<string> => {
    const binario = buscarAgy();
    if (!binario) throw new Error('No encuentro `agy` (Antigravity) instalado.');
    const modeloAgy = o.modelo?.trim() || 'gemini-4-hydrogen-medium';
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
      consultaWeb: typeof x.consultaWeb === 'string' ? x.consultaWeb.trim().slice(0, 80) : '',
      prompt: String(x.prompt).trim(),
      descripcion: typeof x.descripcion === 'string' && x.descripcion.trim() ? x.descripcion.trim().slice(0, 60) : 'Imagen',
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

  const cantidad = Math.max(1, Math.min(24, Math.round((clipsElegibles.length * pct) / 100)));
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
        consultaWeb: m.consultaWeb,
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
