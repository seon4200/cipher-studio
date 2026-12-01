import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buscarAgy, falloDeAgy, preguntarAgy } from './director/agy';
import { command, probe } from './build/media';
import { buscarEnFuentes, fuentesPara, type CandidatoImagen } from './visuals/fuentes-imagen';
import { generarClipImagenIaParaTramo } from './visuals/imagenes-ia';
import { renderizarVisualPuntualConImagenes } from './visuals/visual-puntual';

/**
 * EDITOR IA POR INSTRUCCIONES (Módulo A).
 *
 * Permite dirigir CIPHER Studio con lenguaje natural (cambiar clips, meter imágenes/clips en capas,
 * cortar, ajustar mezcla/subtítulos/transiciones, instruir Detective gráficos o diagnosticar tramos)
 * usando el motor que John ya eligió en DirectorSettingsPanel (Claude Code CLI o Antigravity agy),
 * sin APIs de pago ni selectores duplicados.
 */

export interface AdjuntoEditorIA {
  ruta: string;
  nombre: string;
  tipo: 'video' | 'imagen';
  duracion: number;
  /** Si era imagen, ruta al MP4 generado en <proyecto>/editor-ia-media/ para preview y export. */
  rutaVideo?: string;
}

export interface MensajeHistorialEditorIA {
  rol: 'usuario' | 'asistente';
  texto: string;
}

export type AccionEditorIA =
  | {
      tipo: 'reemplazar_clip';
      clipId?: string;
      segundo?: number;
      rutaArchivo: string;
      nombre?: string;
      duracionArchivo?: number;
    }
  | {
      tipo: 'agregar_capa';
      rutaArchivo: string;
      nombre?: string;
      inicio: number;
      duracion: number;
      duracionArchivo?: number;
      zoom?: number;
      reemplazarHueco?: boolean;
    }
  | {
      tipo: 'crear_escena_libre';
      inicio: number;
      fin: number;
      modo: 'collage' | 'rafaga' | 'orden' | 'sobre_video';
      consultas: string[];
      usarAdjuntos?: boolean;
      ritmo?: number;
      descripcion?: string;
      /** Rellenados por el backend tras buscar imágenes y renderizar el MP4 exacto al fotograma */
      rutaGenerada?: string;
      duracionExacta?: number;
      frames?: number;
      imagenesUsadas?: string[];
      muestras?: string[];
    }
  | {
      tipo: 'generar_imagen_ia';
      inicio: number;
      fin: number;
      prompt: string;
      consultaWeb?: string;
      descripcion?: string;
      rutaGenerada?: string;
      duracionExacta?: number;
      frames?: number;
      muestras?: string[];
    }
  | {
      tipo: 'reemplazar_por_visual';
      clipId?: string;
      segundo?: number;
      titulo: string;
      rotulos?: string[];
      consultasImagenes: string[];
      rutaRenderizada?: string;
      plantillaId?: string;
      imagenesUsadas?: number;
    }
  | {
      tipo: 'quitar_capa';
      capaId?: string;
      segundo?: number;
    }
  | {
      tipo: 'cortar_clip';
      segundo: number;
    }
  | {
      tipo: 'configurar_mezcla';
      original?: number;
      stock?: number;
      visuals?: number;
      motion?: number;
      motionEstilo?: 'objetos' | 'mapa';
      detectivePct?: number;
    }
  | {
      tipo: 'instruir_detective';
      instruccion: string;
      modo?: 'agregar';
    }
  | {
      tipo: 'ajustar_subtitulos';
      activo?: boolean;
      estiloId?: 'limpio' | 'acento';
      tamano?: number;
      y?: number;
    }
  | {
      tipo: 'ajustar_transiciones';
      porcentaje: number;
    }
  | {
      tipo: 'agregar_sonido';
      segundo: number;
      efecto: string;
      intensidad?: 'fuerte' | 'medio' | 'suave';
    }
  | {
      tipo: 'quitar_sonido';
      desde: number;
      hasta: number;
    }
  | {
      tipo: 'configurar_sonidos';
      activo?: boolean;
      cama?: 'nostalgia' | 'misterio' | 'tension' | 'calma' | 'animo' | 'triste' | 'subida' | 'impacto' | 'synthwave' | 'epica' | 'descubrimiento' | 'ninguna';
    }
  | {
      tipo: 'tramo_cama';
      desde: number;
      hasta: number;
      cama: 'nostalgia' | 'misterio' | 'tension' | 'calma' | 'animo' | 'triste' | 'subida' | 'impacto' | 'synthwave' | 'epica' | 'descubrimiento' | 'silencio';
    }
  | {
      tipo: 'rafaga_sonido';
      desde: number;
      hasta: number;
      paso?: number;
      estilo?: 'collage' | 'rafaga';
    }
  | {
      tipo: 'parchear_voz';
      desde: number;
      hasta: number;
      textoNuevo: string;
      voz?: string;
    }
  | {
      tipo: 'restaurar_voz_original';
    }
  | {
      tipo: 'crear_video_critico';
      clipRuta: string;
      titulo?: string;
      transcripcion?: string;
      enfoque?: string;
      investigar?: boolean;
      voz?: string;
      gancho?: string;
      cierreCritico?: string;
      porcentajesRespuesta?: { stock?: number; ia?: number; visuals?: number; motion?: number; detective?: number };
      montarAutomatico?: boolean;
      pantallaDividida?: boolean;
      tituloArriba?: string;
      subtituloArriba?: string;
    }
  | {
      tipo: 'ejecutar_paso';
      paso: 'montaje' | 'detective' | 'transiciones';
    };

export interface SolicitudEditorIA {
  projectPath: string;
  userDataPath?: string;
  instruccion: string;
  adjuntos?: AdjuntoEditorIA[];
  historial?: MensajeHistorialEditorIA[];
  providerId?: string;
  modelId?: string;
  /** Estado actual del editor en memoria (más fresco que project-state.json si aún no autoguardó). */
  estadoVivo?: {
    duracionTotal?: number;
    aspectRatio?: string;
    clips?: Array<{
      id: string;
      name: string;
      startSeconds: number;
      durationSeconds: number;
      category?: string;
      text?: string;
    }>;
    capas?: Array<{
      id: string;
      nombre: string;
      pista: number;
      inicio: number;
      duracion: number;
    }>;
    weights?: number[];
    motionEstilo?: string;
    graphicsPercent?: number;
    transitionsPercent?: number;
    subtitulos?: { activo?: boolean; estiloId?: string; tamano?: number; y?: number };
    vozActual?: string;
    vocesDisponibles?: Array<{ id: string; nombre: string }>;
  };
}

export interface ResultadoEditorIA {
  success: boolean;
  respuesta: string;
  acciones: AccionEditorIA[];
  motorUsado: string;
  error?: string;
}

const EXT_IMAGEN = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp']);
const EXT_VIDEO = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v']);

export function esImagenRuta(ruta: string): boolean {
  return EXT_IMAGEN.has(path.extname(ruta).toLowerCase());
}

export function esVideoRuta(ruta: string): boolean {
  return EXT_VIDEO.has(path.extname(ruta).toLowerCase());
}

/**
 * Convierte una imagen fija en un MP4 limpio (30 fps, yuv420p, sin audio) dentro del proyecto
 * para que funcione de forma nativa en capas v2, reemplazo de v1, preview y export sin tocar el exportador.
 */
export async function imagenAMp4ParaProyecto(
  rutaImagen: string,
  projectPath: string,
  duracionSegundos = 15,
  vertical = false,
): Promise<{ rutaVideo: string; duracion: number }> {
  const dur = Math.max(1, Math.min(60, Math.round(duracionSegundos)));
  const ancho = vertical ? 1080 : 1920;
  const alto = vertical ? 1920 : 1080;
  const stat = await fsp.stat(rutaImagen);
  const hash = createHash('sha1')
    .update(`${rutaImagen}|${stat.size}|${stat.mtimeMs}|${ancho}x${alto}|${dur}`)
    .digest('hex')
    .slice(0, 12);

  const dirMedia = path.join(projectPath, 'editor-ia-media');
  await fsp.mkdir(dirMedia, { recursive: true });
  const salida = path.join(dirMedia, `img-${hash}.mp4`);

  if (fs.existsSync(salida)) {
    return { rutaVideo: salida, duracion: dur };
  }

  // Escala llenando el cuadro (cover) sin deformar, igual que el resto de clips del montaje.
  const vf = `scale=${ancho}:${alto}:force_original_aspect_ratio=increase,crop=${ancho}:${alto},format=yuv420p`;
  await command(
    'ffmpeg',
    [
      '-y',
      '-loop', '1',
      '-i', rutaImagen,
      '-t', String(dur),
      '-r', '30',
      '-vf', vf,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      '-an',
      salida,
    ],
    undefined,
    60_000,
  );

  return { rutaVideo: salida, duracion: dur };
}

/** Analiza una lista de archivos locales elegidos por el usuario (vídeos o imágenes). */
export async function inspeccionarAdjuntosEditorIA(
  rutas: string[],
  projectPath?: string,
  vertical = false,
): Promise<AdjuntoEditorIA[]> {
  const resultado: AdjuntoEditorIA[] = [];
  for (const ruta of rutas) {
    if (!ruta || !fs.existsSync(ruta)) continue;
    const nombre = path.basename(ruta);
    if (esImagenRuta(ruta)) {
      let rutaVideo: string | undefined;
      const duracion = 15;
      if (projectPath && fs.existsSync(projectPath)) {
        try {
          const conv = await imagenAMp4ParaProyecto(ruta, projectPath, duracion, vertical);
          rutaVideo = conv.rutaVideo;
        } catch {
          // Si falla la conversión aquí, se reintentará al aplicar la acción.
        }
      }
      resultado.push({ ruta, nombre, tipo: 'imagen', duracion, ...(rutaVideo ? { rutaVideo } : {}) });
    } else if (esVideoRuta(ruta)) {
      let duracion = 5;
      try {
        const meta = await probe(ruta);
        if (Number.isFinite(meta.duration) && meta.duration > 0) {
          duracion = Math.round(meta.duration * 100) / 100;
        }
      } catch {
        // Dejar duración por defecto si ffprobe falla.
      }
      resultado.push({ ruta, nombre, tipo: 'video', duracion });
    }
  }
  return resultado;
}

function fmtSeg(s: number): string {
  const n = Math.max(0, Number(s) || 0);
  const m = Math.floor(n / 60);
  const r = (n % 60).toFixed(1).padStart(4, '0');
  return `${m}:${r}`;
}

/** Construye un resumen compacto y fiel del estado del proyecto para dárselo a la IA. */
async function construirContextoProyecto(req: SolicitudEditorIA): Promise<{
  resumen: string;
  vertical: boolean;
  duracionTotal: number;
  clipsVideo: Array<{ id: string; startSeconds: number; durationSeconds: number; path?: string; segmentStartOffset?: number }>;
}> {
  let estadoDisco: any = {};
  const statePath = path.join(req.projectPath, 'project-state.json');
  try {
    if (fs.existsSync(statePath)) {
      estadoDisco = JSON.parse(await fsp.readFile(statePath, 'utf8'));
    }
  } catch {
    estadoDisco = {};
  }

  const vivo = req.estadoVivo;
  const aspectRatio = vivo?.aspectRatio || estadoDisco.aspectRatio || '16:9';
  const vertical = aspectRatio === '9:16' || aspectRatio === 'vertical';

  const clipsRaw: any[] = vivo?.clips ?? estadoDisco.timelineVideoClips ?? [];
  const clipsVideo = clipsRaw
    .filter((c) => c && c.type !== 'audio' && c.type !== 'graphic' && Number(c.durationSeconds) > 0)
    .sort((a, b) => Number(a.startSeconds) - Number(b.startSeconds));

  const capasRaw: any[] = vivo?.capas ?? estadoDisco.capas ?? [];
  const weights: number[] = vivo?.weights ?? estadoDisco.timelineWeights ?? [30, 70, 0, 0, 0];
  const motionEstilo = vivo?.motionEstilo ?? estadoDisco.motionEstilo ?? 'objetos';
  const graphicsPercent = vivo?.graphicsPercent ?? estadoDisco.graphicsPercent ?? 0;
  const transitionsPercent = vivo?.transitionsPercent ?? estadoDisco.transitionsPercent ?? 0;
  const sub = vivo?.subtitulos ?? estadoDisco.subtitulos ?? {};

  const duracionTotal =
    vivo?.duracionTotal ??
    clipsVideo.reduce((m, c) => Math.max(m, (Number(c.startSeconds) || 0) + (Number(c.durationSeconds) || 0)), 0);

  // Leer elementos actuales de Detective gráficos si existen
  let detectiveElementos: any[] = [];
  const manPath = path.join(req.projectPath, 'detective-graficos', 'manifiesto.json');
  try {
    if (fs.existsSync(manPath)) {
      const man = JSON.parse(await fsp.readFile(manPath, 'utf8'));
      if (Array.isArray(man?.elementos)) detectiveElementos = man.elementos;
    }
  } catch {
    // Sin manifiesto aún
  }

  // Leer segmentos de la VOZ ACTUAL (newAudioSegments primero; transcriptSegments solo si no hay voz nueva)
  const segmentos: any[] =
    Array.isArray(estadoDisco.newAudioSegments) && estadoDisco.newAudioSegments.length > 0
      ? estadoDisco.newAudioSegments
      : Array.isArray(estadoDisco.transcriptSegments)
        ? estadoDisco.transcriptSegments
        : [];

  const lineas: string[] = [];
  lineas.push(`=== ESTADO DEL PROYECTO ===`);
  lineas.push(`Formato: ${aspectRatio} (${vertical ? 'vertical 1080x1920' : 'horizontal 1920x1080'})`);
  lineas.push(`Duración total del montaje: ${duracionTotal.toFixed(1)}s (${fmtSeg(duracionTotal)})`);
  lineas.push(
    `Mezcla actual: Original=${weights[0] ?? 0}%, Stock=${weights[1] ?? 0}%, Visuales=${weights[3] ?? 0}%, Motion=${weights[4] ?? 0}% (estilo Motion: ${motionEstilo})`,
  );
  lineas.push(`Detective gráficos: ${graphicsPercent}% (${detectiveElementos.length} elementos generados)`);
  lineas.push(`Transiciones: ${transitionsPercent}%`);
  lineas.push(
    `Subtítulos: ${sub.activo ? 'ACTIVADOS' : 'desactivados'} | estilo=${sub.estiloId || 'limpio'} | tamaño=${sub.tamano ?? 100}% | alturaY=${sub.y ?? 78}%`,
  );

  lineas.push(`\n=== PISTA PRINCIPAL DE VÍDEO (v1): ${clipsVideo.length} clips ===`);
  for (const c of clipsVideo.slice(0, 70)) {
    const ini = Number(c.startSeconds) || 0;
    const dur = Number(c.durationSeconds) || 0;
    const fin = ini + dur;
    const cat = c.category || 'video';
    const txt = c.text ? ` | voz: "${String(c.text).replace(/\s+/g, ' ').slice(0, 70)}"` : '';
    lineas.push(`- [${c.id}] ${ini.toFixed(2)}s–${fin.toFixed(2)}s (${dur.toFixed(2)}s) | tipo=${cat} | "${c.name || 'clip'}"${txt}`);
  }
  if (clipsVideo.length > 70) {
    lineas.push(`... (+${clipsVideo.length - 70} clips más hasta ${duracionTotal.toFixed(1)}s)`);
  }

  if (capasRaw.length > 0) {
    lineas.push(`\n=== CAPAS ENCIMA (v2+): ${capasRaw.length} capas ===`);
    for (const ca of capasRaw.slice(0, 40)) {
      const ini = Number(ca.inicio) || 0;
      const dur = Number(ca.duracion) || 0;
      lineas.push(`- [${ca.id}] pista v${ca.pista ?? 2} | ${ini.toFixed(2)}s–${(ini + dur).toFixed(2)}s (${dur.toFixed(2)}s) | "${ca.nombre || 'capa'}"`);
    }
  } else {
    lineas.push(`\n=== CAPAS ENCIMA (v2+): ninguna ===`);
  }

  if (detectiveElementos.length > 0) {
    lineas.push(`\n=== DETECTIVE GRÁFICOS: ${detectiveElementos.length} elementos ===`);
    for (const el of detectiveElementos.slice(0, 30)) {
      const t0 = Number(el.t0) || 0;
      const t1 = Number(el.t1) || 0;
      const textos = Array.isArray(el.textos) ? el.textos.join(' / ') : '';
      lineas.push(`- [${el.id}] ${t0.toFixed(2)}s–${t1.toFixed(2)}s | pieza="${el.pieza}" | "${textos.slice(0, 70)}"`);
    }
  }

  if (segmentos.length >= 6 && clipsVideo.length < Math.max(4, Math.floor(segmentos.length / 2))) {
    lineas.push(
      `\n⚠️ MONTAJE PRINCIPAL PENDIENTE: Hay ${segmentos.length} frases de voz listas pero solo ${clipsVideo.length} clip(s) en Video v1. Si John pide "continúa", "termina", "revisa" o "construye", DEBES devolver {"tipo":"ejecutar_paso","paso":"montaje"} (junto con detective / transiciones si aplica). NO intentes parchar todo el vídeo con crear_escena_libre ni generar_imagen_ia.`,
    );
  }

  if (vivo?.vozActual || (vivo?.vocesDisponibles && vivo.vocesDisponibles.length > 0)) {
    const listaVoces = (vivo.vocesDisponibles || []).slice(0, 25).map((v) => v.nombre).join(', ');
    lineas.push(`Voz actual del proyecto: ${vivo.vozActual || 'desconocida'}${listaVoces ? ` | Voces disponibles: ${listaVoces}` : ''}`);
  }

  if (segmentos.length > 0) {
    lineas.push(`\n=== GUION / VOZ (transcripción completa): ${segmentos.length} frases ===`);
    for (const seg of segmentos.slice(0, 120)) {
      const s0 = Number(seg.start) || 0;
      const s1 = Number(seg.end) || 0;
      lineas.push(`- ${s0.toFixed(1)}s–${s1.toFixed(1)}s: "${String(seg.text || '').replace(/\s+/g, ' ').trim()}"`);
    }
    if (segmentos.length > 120) {
      lineas.push(`... (+${segmentos.length - 120} frases más)`);
    }
  }

  if (req.adjuntos && req.adjuntos.length > 0) {
    lineas.push(`\n=== ARCHIVOS ADJUNTADOS POR EL USUARIO EN ESTE MENSAJE ===`);
    for (let i = 0; i < req.adjuntos.length; i++) {
      const a = req.adjuntos[i];
      lineas.push(`- Adjunto #${i + 1}: nombre="${a.nombre}" | tipo=${a.tipo} | duracion=${a.duracion}s | ruta="${a.ruta}"`);
    }
  }

  // Leer transcripciones guardadas en .meta.json de clips descargados de YouTube (adjuntos, timeline o capas)
  const rutasCandidatasMeta = new Set<string>();
  for (const a of req.adjuntos || []) if (a?.ruta) rutasCandidatasMeta.add(a.ruta);
  for (const c of clipsVideo) if (c?.path) rutasCandidatasMeta.add(c.path);
  for (const ca of capasRaw) if (ca?.ruta) rutasCandidatasMeta.add(ca.ruta);
  const metasLeidas: Array<{ ruta: string; titulo: string; duracion: number; motivo: string; transcripcion: string }> = [];
  for (const r of rutasCandidatasMeta) {
    try {
      const mp = `${r}.meta.json`;
      if (!fs.existsSync(mp)) continue;
      const meta = JSON.parse(await fsp.readFile(mp, 'utf8'));
      if (meta && typeof meta.transcripcion === 'string' && meta.transcripcion.trim()) {
        metasLeidas.push({
          ruta: r,
          titulo: String(meta.titulo || path.basename(r)),
          duracion: Number(meta.duracion) || 0,
          motivo: String(meta.motivo || ''),
          transcripcion: meta.transcripcion.trim(),
        });
      }
    } catch { /* ignorar meta corrupta */ }
  }
  if (metasLeidas.length > 0) {
    lineas.push(`\n=== CLIPS DE YOUTUBE CON TRANSCRIPCIÓN GUARDADA ===`);
    for (const m of metasLeidas) {
      lineas.push(`- Clip: "${m.titulo}" (${m.duracion.toFixed(1)}s) | ruta="${m.ruta}"`);
      if (m.motivo) lineas.push(`  Motivo: ${m.motivo}`);
      lineas.push(`  Transcripción real: "${m.transcripcion.slice(0, 2600)}"`);
    }
  }

  return { resumen: lineas.join('\n'), vertical, duracionTotal, clipsVideo };
}

function construirPromptSistema(): string {
  return `Eres el Editor IA integrado dentro de CIPHER Studio, un editor de vídeo profesional tipo CapCut con libertad creativa.
Tu trabajo es ayudar a John a editar su vídeo siguiendo sus instrucciones en español llano: diagnosticar problemas en un tramo, crear escenas rápidas/collages/ráfagas con imágenes reales del tema, reemplazar clips, poner imágenes o vídeos encima en capas v2, cortar clips, ajustar mezcla/subtítulos/transiciones o instruir Detective gráficos.

REGLAS DE ORO (NUNCA SE ROMPEN):
1. TIEMPO EXACTO AL FOTOGRAMA (CERO DESFASE): Cuando John pida cambiar un tramo (ej. "los primeros 6 segundos", "del 0:00 al 0:03", "del 1:14 al 1:20"), MIDE primero el inicio y fin exactos en segundos (1:14 = 74.0s, 1:20 = 80.0s -> duración 6.0s). Todo reemplazo debe cubrir EXACTAMENTE ese mismo tramo sin mover jamás la voz ni alterar el tiempo del resto del vídeo.
2. COHERENCIA REAL CON EL TEMA: Antes de elegir imágenes o elementos, lee de qué va el vídeo y qué dice la voz exactamente en esos segundos. Las consultas en "consultas" de "crear_escena_libre" DEBEN ser 4 a 6 frases CORTAS y MUY VISUALES en inglés de 2 a 3 palabras (ej. "retro computer", "vintage monitor", "old computer desk", "90s technology", "server room", "digital screen", o para espacio: "SpaceX launch", "satellite orbit", "Earth from space"). NUNCA escribas frases largas o abstractas de 5+ palabras como "geocities shutdown memories nostalgia" porque los bancos de fotos no encuentran eso.
3. FORMATO DE SALIDA: Responde ÚNICAMENTE con un objeto JSON válido (sin texto fuera del JSON):
{
  "respuesta": "Explicación clara y concisa en español llano: di exactamente qué tramo mediste (ej. 0.0s–3.0s) y qué vas a colocar ahí.",
  "acciones": [ ... ]
}
4. Si John solo pide revisar, opinar o diagnosticar qué está mal en un tramo (sin pedir cambios todavía), devuelve "acciones": [] y dale un diagnóstico concreto con tiempos exactos. PERO si John pide cambiar, arreglar, quitar, reemplazar o mejorar un tramo o capa (aunque lo escriba rápido o informal), ACTÚA directamente devolviendo las acciones concretas en "acciones" — no te quedes solo preguntando.
5. Para "crear_escena_libre" NO hace falta que John haya adjuntado archivos: el motor busca y descarga imágenes reales automáticamente usando tus "consultas" (y si John adjuntó imágenes, pon "usarAdjuntos": true para incluirlas también).
6. Para "reemplazar_clip" o "agregar_capa" (un archivo concreto), NUNCA inventes rutas: usa EXCLUSIVAMENTE la "ruta" exacta de uno de los archivos listados en "ARCHIVOS ADJUNTADOS POR EL USUARIO".
7. Si John pide varias cosas en distintos tramos (ej. "0–3s collage muy rápido y 3–6s en orden con elementos encima"), puedes devolver varias acciones seguidas cubriendo exactamente cada subtramo sin dejar huecos.
8. Para "configurar_mezcla", los porcentajes (original + stock + visuals + motion) deben sumar 100 si los cambias. Si además John dice "construye", "genera" o "aplícalo ya", agrega al final {"tipo": "ejecutar_paso", "paso": "montaje"} (o "detective" / "transiciones").

CATÁLOGO DE ACCIONES DISPONIBLES:
- {"tipo": "crear_escena_libre", "inicio": 0.0, "fin": 3.0, "modo": "collage" | "rafaga" | "orden" | "sobre_video", "consultas": ["query 1", "query 2", "query 3", "query 4"], "usarAdjuntos": true, "ritmo": 0.25, "descripcion": "Collage rápido de satélites y SpaceX"}
  (Crea un vídeo de duración EXACTA fin-inicio a 30 fps y lo coloca encima cubriendo ese hueco sin mover la voz:
   - "collage": muchas imágenes cayendo/apareciendo por toda la pantalla con marcos, sombra y ángulo (estilo collage/motion denso).
   - "rafaga": ráfaga ultrarrápida de fotos a pantalla completa con micro-zoom (ritmo ~0.25–0.35s).
   - "orden": imágenes apareciendo en cuadrícula ordenada y limpia.
   - "sobre_video": tarjetas de imagen apareciendo encima del vídeo de fondo real de ese tramo.)
- {"tipo": "generar_imagen_ia", "inicio": 12.0, "fin": 15.0, "consultaWeb": "polygraph lie detector dark", "prompt": "Minimalist glowing neon line-art illustration on deep matte dark background, subtle perspective grid floor, cyan/rose/amber luminous outlines, symbolic object or clean human silhouette, no text, no watermark...", "descripcion": "Descripción corta en español"}
  (Coloca la imagen —primero busca foto real en Brave/Wikimedia/Pexels usando consultaWeb, y si no hay crea neón IA— directamente en Video v1 reemplazando CUALQUIER clip que esté en ese tramo: sea stock, visual, imagen o original.)
- {"tipo": "reemplazar_por_visual", "clipId": "id-del-clip", "segundo": 24.5, "titulo": "Título breve en español", "rotulos": ["Etiqueta 1", "Etiqueta 2"], "consultasImagenes": ["consulta 1 en inglés", "consulta 2 en inglés"]}
  (SUSTITUYE un clip concreto de Video v1 —PUEDE SER CUALQUIER CLIP: stock, visual, imagen IA o vídeo original— por una plantilla REAL de Visuales del catálogo CON IMÁGENES reales buscadas en internet, SIN repetir plantilla y SIN rehacer el resto del montaje ni tocar la voz/Detective/capas. Úsala cuando John pida cambiar uno o varios clips por Visuales con imágenes, ya sea en segundos concretos o repartidos/aleatorios sobre el vídeo.)
  (Genera UNA ilustración minimalista de líneas neón luminosas / siluetas con NVIDIA FLUX.1-schnell y la anima con zoom suave cubriendo exactamente inicio–fin sin mover la voz. NUNCA pidas rostros ni manos fotorrealistas.)
- {"tipo": "reemplazar_clip", "clipId": "id-del-clip-v1", "segundo": 2.5, "rutaArchivo": "ruta-exacta-adjunto", "nombre": "opcional"}
- {"tipo": "agregar_capa", "rutaArchivo": "ruta-exacta-adjunto", "inicio": 18.0, "duracion": 3.0, "nombre": "opcional", "zoom": 1.0, "reemplazarHueco": true}
- {"tipo": "quitar_capa", "capaId": "id-capa", "segundo": 18.0}
- {"tipo": "cortar_clip", "segundo": 5.0}
- {"tipo": "configurar_mezcla", "original": 0, "stock": 70, "visuals": 0, "motion": 30, "motionEstilo": "mapa", "detectivePct": 80}
- {"tipo": "instruir_detective", "instruccion": "orden clara SOLO sobre elementos gráficos de Detective (flechas, subrayados, cajas, etiquetas, sellos, listas, colores — sin solapar tiempos)", "modo": "agregar"}
  ("modo": "agregar" SOLO cuando John pide SUMAR más elementos ("pon más íconos", "más texto", "2 por clip", "se ve vacío, agrega más") SIN borrar ni cambiar los que ya hay: llena los huecos libres. Sin "modo" = editar los elementos existentes (cambiar color, mover, borrar uno).)
  (IMPORTANTE: Detective gráficos son SOLO elementos gráficos encima del vídeo — flechas, subrayados, cajas, tarjetas, iconos, sellos — NO generan imágenes IA ni fondos neón. Las imágenes neón minimalistas las hace "IA Fotos" / "generar_imagen_ia", nunca las metas en instruir_detective.)
- {"tipo": "ajustar_subtitulos", "activo": true, "estiloId": "acento", "tamano": 110, "y": 78}
- {"tipo": "ajustar_transiciones", "porcentaje": 50}
- {"tipo": "agregar_sonido", "segundo": 3.0, "efecto": "positivo" | "acierto" | "retro" | "oscuro" | "incomodo" | "negativo" | "latido" | "tictac" | "impacto-cine" | "epico" | "descubrimiento" | "whoosh" | "impacto" | "golpe" | "doble-golpe" | "subida" | "glitch" | "zoom" | "pop" | "camara" | "teclado" | "pagina" | "brillo" | "ding" | "contador" | "corte", "intensidad": "fuerte" | "medio" | "suave"}
  (Efectos emocionales y mecánicos en el segundo exacto: positivo/acierto/retro = algo bueno o cómodo; oscuro/incomodo/negativo/latido/tictac = algo malo, alerta o incomodidad.)
- {"tipo": "quitar_sonido", "desde": 10.0, "hasta": 15.0}
  (Quita todos los efectos de sonido dentro del tramo [desde, hasta].)
- {"tipo": "tramo_cama", "desde": 0.0, "hasta": 6.0, "cama": "nostalgia" | "subida" | "impacto" | "synthwave" | "epica" | "descubrimiento" | "misterio" | "tension" | "calma" | "animo" | "triste" | "silencio"}
  (Cambia la atmósfera/música de fondo solo en ese tramo: nostalgia=cálido/cómodo, subida=aceleración/arranque, impacto=beat moderno/acción, synthwave=retro 80s enérgico, epica=taiko/conflicto, descubrimiento=marimba misteriosa, silencio=corte dramático 1–2s.)
- {"tipo": "rafaga_sonido", "desde": 0.0, "hasta": 3.0, "paso": 0.28, "estilo": "collage" | "rafaga"}
  (Coloca sonidos rítmicos de disparo de cámara / tarjeta / swipe sincronizados con cada foto de un collage o ráfaga.)
- {"tipo": "parchear_voz", "desde": 22.0, "hasta": 27.0, "textoNuevo": "Frase reescrita natural y de duración similar en español.", "voz": "(opcional: solo si John pide una voz concreta por nombre, ej. de 'Voces disponibles')"}
  (Re-narra ÚNICAMENTE el tramo [desde, hasta] usando automáticamente la misma voz del proyecto y lo empalma sin desfasar el vídeo. Omite "voz" salvo que John nombre explícitamente qué voz usar. IMPORTANTE: usa SIEMPRE los tiempos de "GUION / VOZ" que corresponden a la voz actual, NO toques tramos que John no pidió, y si corriges nombres en inglés que la voz pronuncia mal, escríbelos fonéticamente en español — ej. "Ópen Ei Ái", "Antrópic", "Clod", "Chat Ge Pe Te" — para que salgan bien pronunciados.)
- {"tipo": "restaurar_voz_original"}
  (Revierte TODOS los parches de voz y restaura la narración original limpia del proyecto sin tocar ningún clip de vídeo, capa, gráfico ni sonido. Úsala siempre que John diga "deshaz los cambios de la voz", "vuelve al audio original" o "quita los parches de voz".)
- {"tipo": "crear_video_critico", "clipRuta": "ruta del clip de YouTube/TikTok", "enfoque": "ángulo, crítica o paralelismos pedidos por John", "investigar": true, "voz": "nombre exacto de la voz pedida (ej. de Voces disponibles)", "porcentajesRespuesta": {"stock": 40, "ia": 30, "visuals": 30, "motion": 0, "detective": 90}, "montarAutomatico": true, "pantallaDividida": false, "tituloArriba": "TÍTULO CORTO EN MAYÚSCULAS", "subtituloArriba": "(subtítulo corto)"}
  (USA ESTA ACCIÓN cuando haya un clip descargado en "CLIPS DE YOUTUBE CON TRANSCRIPCIÓN GUARDADA" o adjunto y John pida crear un vídeo de respuesta/análisis —incluso si lo repite con "sí continúa lánzala" cuando el proyecto aún tiene 0.0s sin montar—. Si John pide que el vídeo original salga arriba y abajo se construya el montaje CIPHER / pantalla dividida / difuminado, pon "pantallaDividida": true junto con "tituloArriba" y "subtituloArriba". El sistema investiga el tema con datos reales, escribe Gancho + Cierre, pule la fonética, narra con la voz pedida y construye el montaje dejando el proyecto listo.)
- {"tipo": "configurar_sonidos", "activo": true, "cama": "nostalgia" | "subida" | "impacto" | "synthwave" | "epica" | "descubrimiento" | "misterio" | "tension" | "calma" | "animo" | "triste" | "ninguna"}
  (Activa/desactiva sonidos o cambia la cama sonora base del vídeo.)
- {"tipo": "ejecutar_paso", "paso": "montaje" | "detective" | "transiciones"}
  (NUNCA emitas "ejecutar_paso" de "montaje" cuando el proyecto tiene 0.0s sin voz ni guion todavía: usa primero "crear_video_critico" si hay clip, o avisa que falta generar la voz.)`;
}

function modeloClaudeParaCli(modelId?: string): string {
  const m = String(modelId || '').trim().toLowerCase();
  if (m.includes('haiku')) return 'haiku';
  // Para editar con IA usamos Sonnet por defecto (rápido y preciso; evita caer en Opus por el default del director).
  return 'sonnet';
}

/** Llama a Claude Code CLI (`claude -p`) sin herramientas ni plugins/MCP, usando la sesión activa del PC. */
async function llamarClaudeEditorIA(promptCompleto: string, sistema: string, modelo: string): Promise<string> {
  const args = [
    '-p',
    '--model', modelo,
    '--effort', 'medium',
    '--output-format', 'json',
    '--disable-slash-commands',
    '--strict-mcp-config',
    '--tools=',
    '--system-prompt', sistema,
  ];

  const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_CODE_SAFE_MODE: '1' };
  delete env.ANTHROPIC_API_KEY;
  delete env.CLAUDECODE;

  return new Promise<string>((resolve, reject) => {
    const child = spawn('claude', args, {
      cwd: os.tmpdir(),
      env,
      windowsHide: true,
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill(); } catch { /* noop */ }
      reject(new Error('Claude Code tardó demasiado en responder (> 3 min).'));
    }, 180_000);

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => { if (stderr.length < 4000) stderr += chunk; });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`No se pudo arrancar Claude Code CLI: ${err.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`Claude Code devolvió error (${code}): ${(stderr || stdout).slice(0, 300)}`));
        return;
      }
      try {
        const sobre = JSON.parse(stdout.trim());
        if (sobre?.is_error) {
          reject(new Error(String(sobre.result || 'Error interno de Claude Code.')));
          return;
        }
        resolve(String(sobre?.result ?? stdout));
      } catch {
        resolve(stdout);
      }
    });

    child.stdin.on('error', () => { /* se captura en close */ });
    child.stdin.end(promptCompleto, 'utf8');
  });
}

function extraerJsonDeTexto(texto: string): any {
  const limpio = String(texto || '').trim();
  if (!limpio) throw new Error('El motor devolvió una respuesta vacía.');
  try {
    return JSON.parse(limpio);
  } catch { /* buscar bloque */ }

  const fence = limpio.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence && fence[1]) {
    try {
      return JSON.parse(fence[1].trim());
    } catch { /* seguir buscando */ }
  }

  const ini = limpio.indexOf('{');
  const fin = limpio.lastIndexOf('}');
  if (ini >= 0 && fin > ini) {
    return JSON.parse(limpio.slice(ini, fin + 1));
  }
  throw new Error('No se encontró JSON válido en la respuesta del motor.');
}

function buscarScriptCompositor(): string {
  const candidatos = [
    path.join(process.cwd(), 'python', 'compositor_escena.py'),
    path.join(__dirname, '..', '..', 'python', 'compositor_escena.py'),
    path.join(__dirname, '..', '..', '..', 'python', 'compositor_escena.py'),
    'C:\\graphify\\_worktrees\\cipher-visuales-20261014\\python\\compositor_escena.py',
  ];
  for (const c of candidatos) {
    if (fs.existsSync(c)) return c;
  }
  return candidatos[0];
}

async function descargarImagenLocal(url: string, dirDestino: string): Promise<string | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  const hash = createHash('sha1').update(url).digest('hex').slice(0, 14);
  const existente = ['.jpg', '.png', '.webp'].map((ext) => path.join(dirDestino, `img-${hash}${ext}`)).find((p) => fs.existsSync(p));
  if (existente) return existente;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'CIPHER-Studio/1.0 (+https://cipher.local)' },
    });
    if (!res.ok) return null;
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 8_000 || buf.length > 15_000_000) return null;
    const ext = ct.includes('png') ? '.png' : ct.includes('webp') ? '.webp' : '.jpg';
    const salida = path.join(dirDestino, `img-${hash}${ext}`);
    await fsp.writeFile(salida, buf);
    return salida;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function buscarYDescargarImagenesParaEscena(
  consultas: string[],
  adjuntos: AdjuntoEditorIA[],
  usarAdjuntos: boolean,
  projectPath: string,
  metaCantidad = 10,
): Promise<Array<{ ruta: string; titulo: string }>> {
  const elegidas: Array<{ ruta: string; titulo: string }> = [];
  const vistas = new Set<string>();

  if (usarAdjuntos) {
    for (const a of adjuntos) {
      if (a.tipo === 'imagen' && fs.existsSync(a.ruta)) {
        const key = a.ruta.toLowerCase();
        if (!vistas.has(key)) {
          vistas.add(key);
          elegidas.push({ ruta: a.ruta, titulo: a.nombre });
        }
      }
    }
  }

  const dirCache = path.join(projectPath, 'editor-ia-media', 'busqueda');
  await fsp.mkdir(dirCache, { recursive: true });

  // Combinar bancos fotográficos (Pexels/Pixabay) + enciclopédicos (Wikimedia/NASA/Web) para máxima variedad visual
  const fuentesBase = Array.from(new Set([...fuentesPara('general'), ...fuentesPara('especifico')]));
  const candidatosTodos: CandidatoImagen[] = [];
  for (const q of consultas.slice(0, 6)) {
    const limpia = String(q || '').trim();
    if (!limpia) continue;
    try {
      const cands = await buscarEnFuentes(limpia, fuentesBase, { limite: 5 });
      candidatosTodos.push(...cands);
    } catch {
      // Continuar con el resto de consultas
    }
  }

  // Si hubo pocas candidatas (consultas muy largas), acortar a 2 palabras y buscar en Pexels/Pixabay/Wikimedia
  if (candidatosTodos.length < metaCantidad) {
    for (const q of consultas.slice(0, 4)) {
      const corta = String(q || '').trim().split(/\s+/).slice(0, 2).join(' ');
      if (!corta || corta === q.trim()) continue;
      try {
        const cands = await buscarEnFuentes(corta, ['pexels', 'pixabay', 'wikimedia'], { limite: 5 });
        candidatosTodos.push(...cands);
      } catch {
        // continuar
      }
    }
  }

  // Preferir fotos de buena resolución (Pexels/Pixabay/NASA/Web/Wikimedia) y evitar archivos raros
  const urlsProbadas = new Set<string>();
  const ordenados = [...candidatosTodos].sort((a, b) => {
    const peso = (f: string) => (f === 'pexels' || f === 'pixabay' ? 0 : f === 'nasa' || f === 'web' ? 1 : 2);
    return peso(a.fuente) - peso(b.fuente);
  });
  for (const c of ordenados) {
    if (elegidas.length >= metaCantidad) break;
    const urls = [c.url, c.miniatura, ...(c.alternativas || [])].filter((u) => typeof u === 'string' && u.startsWith('http'));
    const u = urls.find((x) => !urlsProbadas.has(x) && !/\.svg(\?|$)/i.test(x));
    if (!u) continue;
    urlsProbadas.add(u);
    const local = await descargarImagenLocal(u, dirCache);
    if (local && !vistas.has(local.toLowerCase())) {
      vistas.add(local.toLowerCase());
      elegidas.push({ ruta: local, titulo: (c.titulo || path.basename(local)).slice(0, 80) });
    }
  }

  return elegidas;
}

async function materializarEscenaLibre(o: {
  inicio: number;
  fin: number;
  modo: 'collage' | 'rafaga' | 'orden' | 'sobre_video';
  consultas: string[];
  usarAdjuntos: boolean;
  ritmo?: number;
  descripcion?: string;
  adjuntos: AdjuntoEditorIA[];
  projectPath: string;
  vertical: boolean;
  duracionTotal: number;
  clipsVideo: Array<{ id: string; startSeconds: number; durationSeconds: number; path?: string; segmentStartOffset?: number }>;
}): Promise<{
  inicioExacto: number;
  finExacto: number;
  duracionExacta: number;
  frames: number;
  rutaGenerada: string;
  imagenesUsadas: string[];
  muestras: string[];
} | null> {
  const FPS = 30;
  const maxFrames = o.duracionTotal > 0 ? Math.round(o.duracionTotal * FPS) : Math.round(o.fin * FPS);
  const inicioF = Math.max(0, Math.min(Math.max(0, maxFrames - 6), Math.round(o.inicio * FPS)));
  const finF = Math.max(inicioF + 6, Math.min(maxFrames > 0 ? maxFrames : Math.round(o.fin * FPS), Math.round(o.fin * FPS)));
  const frames = finF - inicioF;
  const inicioExacto = Math.round((inicioF / FPS) * 10000) / 10000;
  const finExacto = Math.round((finF / FPS) * 10000) / 10000;
  const duracionExacta = Math.round((frames / FPS) * 10000) / 10000;

  const imagenes = await buscarYDescargarImagenesParaEscena(
    o.consultas,
    o.adjuntos,
    o.usarAdjuntos,
    o.projectPath,
    o.modo === 'collage' ? 12 : o.modo === 'rafaga' ? 10 : 8,
  );
  if (!imagenes.length) return null;

  const width = o.vertical ? 1080 : 1920;
  const height = o.vertical ? 1920 : 1080;
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const dirMedia = path.join(o.projectPath, 'editor-ia-media');
  const dirMuestras = path.join(dirMedia, `muestras-${stamp}`);
  await fsp.mkdir(dirMuestras, { recursive: true });
  const salida = path.join(dirMedia, `escena-${o.modo}-${stamp}.mp4`);
  const specPath = path.join(dirMedia, `spec-${stamp}.json`);

  let videoFondo: { ruta: string; inicioEnVideo: number } | undefined;
  if (o.modo === 'sobre_video') {
    const clipBase = o.clipsVideo.find(
      (c) => c.path && fs.existsSync(c.path) && inicioExacto >= c.startSeconds && inicioExacto < c.startSeconds + c.durationSeconds,
    );
    if (clipBase?.path) {
      const offsetEnClip = Math.max(0, inicioExacto - clipBase.startSeconds);
      videoFondo = {
        ruta: clipBase.path,
        inicioEnVideo: (Number(clipBase.segmentStartOffset) || 0) + offsetEnClip,
      };
    }
  }

  const spec = {
    width,
    height,
    fps: FPS,
    frames,
    modo: o.modo,
    imagenes,
    ...(videoFondo ? { videoFondo } : {}),
    ...(o.ritmo && o.ritmo > 0 ? { ritmo: o.ritmo } : {}),
    salida,
    dirMuestras,
  };
  await fsp.writeFile(specPath, JSON.stringify(spec, null, 2), 'utf8');

  const scriptPy = buscarScriptCompositor();
  const out = await command('python', [scriptPy, `--spec=${specPath}`], undefined, 120_000);
  const parsed = JSON.parse(out.trim());
  if (!parsed?.ok || !fs.existsSync(salida)) return null;

  return {
    inicioExacto,
    finExacto,
    duracionExacta,
    frames,
    rutaGenerada: salida,
    imagenesUsadas: imagenes.map((x) => x.titulo),
    muestras: Array.isArray(parsed.muestras) ? parsed.muestras : [],
  };
}

async function validarYSanearAcciones(
  brutas: unknown,
  adjuntos: AdjuntoEditorIA[],
  projectPath: string,
  vertical: boolean,
  duracionTotal: number,
  clipsVideo: Array<{ id: string; startSeconds: number; durationSeconds: number; path?: string; segmentStartOffset?: number }>,
  userDataPath?: string,
): Promise<AccionEditorIA[]> {
  if (!Array.isArray(brutas)) return [];

  // Mapa rápido para resolver adjuntos por ruta o nombre
  const buscarAdjunto = (rutaOCosa: string): AdjuntoEditorIA | undefined => {
    const norm = rutaOCosa.trim().toLowerCase();
    return adjuntos.find(
      (a) =>
        a.ruta.toLowerCase() === norm ||
        a.nombre.toLowerCase() === norm ||
        (a.rutaVideo && a.rutaVideo.toLowerCase() === norm),
    );
  };

  const resolverArchivoMedia = async (
    rutaBruta: unknown,
    duracionSugerida?: number,
  ): Promise<{ ruta: string; nombre: string; duracion: number } | null> => {
    if (typeof rutaBruta !== 'string' || !rutaBruta.trim()) return null;
    const adj = buscarAdjunto(rutaBruta);
    const rutaReal = adj ? adj.ruta : rutaBruta.trim();
    if (!fs.existsSync(rutaReal)) return null;

    if (esImagenRuta(rutaReal)) {
      if (adj?.rutaVideo && fs.existsSync(adj.rutaVideo)) {
        return { ruta: adj.rutaVideo, nombre: adj.nombre, duracion: adj.duracion || 15 };
      }
      const dur = Math.max(5, Math.min(30, Number(duracionSugerida) || 15));
      const conv = await imagenAMp4ParaProyecto(rutaReal, projectPath, dur, vertical);
      return { ruta: conv.rutaVideo, nombre: path.basename(rutaReal), duracion: conv.duracion };
    }

    let dur = adj?.duracion ?? 0;
    if (!(dur > 0)) {
      try {
        const meta = await probe(rutaReal);
        dur = meta.duration;
      } catch {
        dur = 5;
      }
    }
    return { ruta: rutaReal, nombre: adj?.nombre || path.basename(rutaReal), duracion: dur };
  };

  const limpias: AccionEditorIA[] = [];
  const plantillasVisualesUsadas = new Set<string>();
  const rutaUserData = userDataPath || path.join(process.env.APPDATA || os.homedir(), 'cipher-studio');
  for (const raw of brutas.slice(0, 20)) {
    if (!raw || typeof raw !== 'object') continue;
    const a = raw as Record<string, unknown>;
    const tipo = String(a.tipo || '');

    if (tipo === 'reemplazar_clip') {
      const media = await resolverArchivoMedia(a.rutaArchivo);
      if (!media) continue;
      const clipId = typeof a.clipId === 'string' && a.clipId.trim() ? a.clipId.trim() : undefined;
      const segundo = Number.isFinite(Number(a.segundo)) ? Math.max(0, Number(a.segundo)) : undefined;
      if (!clipId && segundo === undefined) continue;
      limpias.push({
        tipo: 'reemplazar_clip',
        ...(clipId ? { clipId } : {}),
        ...(segundo !== undefined ? { segundo } : {}),
        rutaArchivo: media.ruta,
        nombre: typeof a.nombre === 'string' && a.nombre.trim() ? a.nombre.trim() : media.nombre,
        duracionArchivo: media.duracion,
      });
    } else if (tipo === 'agregar_capa') {
      const inicio = Number(a.inicio);
      const duracion = Number(a.duracion);
      if (!Number.isFinite(inicio) || inicio < 0 || !Number.isFinite(duracion) || duracion < 0.2) continue;
      const media = await resolverArchivoMedia(a.rutaArchivo, duracion);
      if (!media) continue;
      const zoom = Number.isFinite(Number(a.zoom)) ? Math.max(1, Math.min(3, Number(a.zoom))) : undefined;
      limpias.push({
        tipo: 'agregar_capa',
        rutaArchivo: media.ruta,
        nombre: typeof a.nombre === 'string' && a.nombre.trim() ? a.nombre.trim() : media.nombre,
        inicio: Math.round(inicio * 30) / 30,
        duracion: Math.round(Math.min(duracion, media.duracion) * 30) / 30,
        duracionArchivo: media.duracion,
        ...(zoom && zoom > 1.01 ? { zoom } : {}),
        ...(a.reemplazarHueco === true ? { reemplazarHueco: true } : {}),
      });
    } else if (tipo === 'crear_escena_libre') {
      const inicio = Number(a.inicio);
      const fin = Number(a.fin);
      if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin - inicio < 0.2) continue;
      const modoBruto = String(a.modo || 'collage').toLowerCase();
      const modo: 'collage' | 'rafaga' | 'orden' | 'sobre_video' =
        modoBruto === 'rafaga' || modoBruto === 'orden' || modoBruto === 'sobre_video' ? modoBruto : 'collage';
      const consultas = Array.isArray(a.consultas)
        ? a.consultas.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
        : [];
      const usarAdjuntos = a.usarAdjuntos !== false;
      const ritmo = Number.isFinite(Number(a.ritmo)) ? Math.max(0.15, Math.min(2.0, Number(a.ritmo))) : undefined;
      const descripcion = typeof a.descripcion === 'string' && a.descripcion.trim() ? a.descripcion.trim().slice(0, 120) : undefined;
      const mat = await materializarEscenaLibre({
        inicio,
        fin,
        modo,
        consultas,
        usarAdjuntos,
        ritmo,
        descripcion,
        adjuntos,
        projectPath,
        vertical,
        duracionTotal,
        clipsVideo,
      });
      if (!mat) continue;
      limpias.push({
        tipo: 'crear_escena_libre',
        inicio: mat.inicioExacto,
        fin: mat.finExacto,
        modo,
        consultas,
        usarAdjuntos,
        ...(ritmo ? { ritmo } : {}),
        ...(descripcion ? { descripcion } : {}),
        rutaGenerada: mat.rutaGenerada,
        duracionExacta: mat.duracionExacta,
        frames: mat.frames,
        imagenesUsadas: mat.imagenesUsadas,
        muestras: mat.muestras,
      });
    } else if (tipo === 'generar_imagen_ia') {
      const inicio = Number(a.inicio);
      const fin = Number(a.fin);
      const promptImg = typeof a.prompt === 'string' ? a.prompt.trim() : '';
      const consultaWeb = typeof a.consultaWeb === 'string' ? a.consultaWeb.trim().slice(0, 80) : '';
      if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin - inicio < 0.3 || (promptImg.length < 8 && consultaWeb.length < 3)) continue;
      const descripcion = typeof a.descripcion === 'string' && a.descripcion.trim() ? a.descripcion.trim().slice(0, 80) : 'Imagen Web/IA';
      try {
        const gen = await generarClipImagenIaParaTramo({
          projectPath,
          inicio,
          fin,
          consultaWeb: consultaWeb || descripcion,
          prompt: promptImg || `Minimalist glowing neon line-art illustration on deep matte dark black-navy background, ${descripcion}, no text, no watermark`,
          descripcion,
          vertical,
        });
        limpias.push({
          tipo: 'generar_imagen_ia',
          inicio: gen.inicio,
          fin: gen.fin,
          prompt: promptImg,
          ...(consultaWeb ? { consultaWeb } : {}),
          descripcion: gen.descripcion,
          rutaGenerada: gen.rutaVideo,
          duracionExacta: gen.duracion,
          frames: gen.frames,
          muestras: [gen.rutaImagen],
        });
      } catch {
        // Si falla en esta acción, omitir sin romper el resto
      }
    } else if (tipo === 'reemplazar_por_visual') {
      const clipId = typeof a.clipId === 'string' && a.clipId.trim() ? a.clipId.trim() : undefined;
      const segundo = Number.isFinite(Number(a.segundo)) ? Math.max(0, Number(a.segundo)) : undefined;
      if (!clipId && segundo === undefined) continue;
      const objetivo =
        (clipId ? clipsVideo.find((c) => c.id === clipId) : undefined) ??
        (segundo !== undefined
          ? clipsVideo.find((c) => segundo >= c.startSeconds && segundo < c.startSeconds + c.durationSeconds)
          : undefined);
      const durClip = objetivo ? Math.max(1.0, Number(objetivo.durationSeconds) || 3.2) : 3.2;
      const titulo = typeof a.titulo === 'string' && a.titulo.trim() ? a.titulo.trim().slice(0, 60) : 'Dato clave';
      const rotulos = Array.isArray(a.rotulos)
        ? a.rotulos.map((x) => String(x || '').trim().slice(0, 36)).filter(Boolean).slice(0, 4)
        : undefined;
      const consultasImagenes = Array.isArray(a.consultasImagenes)
        ? a.consultasImagenes.map((x) => String(x || '').trim().slice(0, 80)).filter(Boolean).slice(0, 4)
        : [];
      if (!consultasImagenes.length) consultasImagenes.push(titulo);
      try {
        let sinTituloVisual = false;
        try {
          const stPath = path.join(projectPath, 'project-state.json');
          if (fs.existsSync(stPath)) {
            const stJson = JSON.parse(fs.readFileSync(stPath, 'utf8'));
            sinTituloVisual = Boolean(stJson?.pantallaDividida?.activo);
          }
        } catch { /* ignore */ }
        const rv = await renderizarVisualPuntualConImagenes({
          userDataPath: rutaUserData,
          projectPath,
          vertical,
          duracion: durClip,
          titulo,
          sinTitulo: sinTituloVisual,
          rotulos,
          consultasImagenes,
          plantillasUsadas: plantillasVisualesUsadas,
        });
        if (rv.ok && rv.rutaVideo) {
          limpias.push({
            tipo: 'reemplazar_por_visual',
            ...(clipId ? { clipId } : {}),
            ...(segundo !== undefined ? { segundo } : {}),
            titulo,
            ...(rotulos ? { rotulos } : {}),
            consultasImagenes,
            rutaRenderizada: rv.rutaVideo,
            plantillaId: rv.plantillaId,
            imagenesUsadas: rv.imagenesUsadas,
          });
        }
      } catch {
        // Si falla esta plantilla puntual, seguir con las demás
      }
    } else if (tipo === 'quitar_capa') {
      const capaId = typeof a.capaId === 'string' && a.capaId.trim() ? a.capaId.trim() : undefined;
      const segundo = Number.isFinite(Number(a.segundo)) ? Math.max(0, Number(a.segundo)) : undefined;
      if (!capaId && segundo === undefined) continue;
      limpias.push({
        tipo: 'quitar_capa',
        ...(capaId ? { capaId } : {}),
        ...(segundo !== undefined ? { segundo } : {}),
      });
    } else if (tipo === 'cortar_clip') {
      const segundo = Number(a.segundo);
      if (!Number.isFinite(segundo) || segundo <= 0.1) continue;
      limpias.push({ tipo: 'cortar_clip', segundo: Math.round(segundo * 100) / 100 });
    } else if (tipo === 'configurar_mezcla') {
      const clampPct = (v: unknown) =>
        Number.isFinite(Number(v)) ? Math.max(0, Math.min(100, Math.round(Number(v)))) : undefined;
      const original = clampPct(a.original);
      const stock = clampPct(a.stock);
      const visuals = clampPct(a.visuals);
      const motion = clampPct(a.motion);
      const detectivePct = clampPct(a.detectivePct);
      const motionEstilo = a.motionEstilo === 'mapa' || a.motionEstilo === 'objetos' ? a.motionEstilo : undefined;
      if (
        original === undefined &&
        stock === undefined &&
        visuals === undefined &&
        motion === undefined &&
        detectivePct === undefined &&
        motionEstilo === undefined
      ) {
        continue;
      }
      limpias.push({
        tipo: 'configurar_mezcla',
        ...(original !== undefined ? { original } : {}),
        ...(stock !== undefined ? { stock } : {}),
        ...(visuals !== undefined ? { visuals } : {}),
        ...(motion !== undefined ? { motion } : {}),
        ...(motionEstilo ? { motionEstilo } : {}),
        ...(detectivePct !== undefined ? { detectivePct } : {}),
      });
    } else if (tipo === 'instruir_detective') {
      const instruccion = typeof a.instruccion === 'string' ? a.instruccion.trim() : '';
      if (!instruccion) continue;
      limpias.push({ tipo: 'instruir_detective', instruccion: instruccion.slice(0, 800), ...(a.modo === 'agregar' ? { modo: 'agregar' as const } : {}) });
    } else if (tipo === 'ajustar_subtitulos') {
      const activo = typeof a.activo === 'boolean' ? a.activo : undefined;
      const rawEstilo = a.estiloId ?? a.estilo;
      const estiloId = rawEstilo === 'limpio' || rawEstilo === 'acento' ? rawEstilo : undefined;
      const tamano = Number.isFinite(Number(a.tamano)) ? Math.max(50, Math.min(200, Math.round(Number(a.tamano)))) : undefined;
      const y = Number.isFinite(Number(a.y)) ? Math.max(10, Math.min(95, Math.round(Number(a.y)))) : undefined;
      if (activo === undefined && !estiloId && tamano === undefined && y === undefined) continue;
      limpias.push({
        tipo: 'ajustar_subtitulos',
        ...(activo !== undefined ? { activo } : {}),
        ...(estiloId ? { estiloId } : {}),
        ...(tamano !== undefined ? { tamano } : {}),
        ...(y !== undefined ? { y } : {}),
      });
    } else if (tipo === 'ajustar_transiciones') {
      const pct = Number(a.porcentaje);
      if (!Number.isFinite(pct)) continue;
      limpias.push({ tipo: 'ajustar_transiciones', porcentaje: Math.max(0, Math.min(100, Math.round(pct))) });
    } else if (tipo === 'agregar_sonido') {
      const segundo = Number(a.segundo);
      const efecto = typeof a.efecto === 'string' ? a.efecto.trim().toLowerCase() : '';
      if (!Number.isFinite(segundo) || segundo < 0 || !efecto) continue;
      const intensidad = a.intensidad === 'fuerte' || a.intensidad === 'suave' || a.intensidad === 'medio' ? a.intensidad : 'fuerte';
      limpias.push({ tipo: 'agregar_sonido', segundo: Math.round(segundo * 100) / 100, efecto: efecto.slice(0, 40), intensidad });
    } else if (tipo === 'quitar_sonido') {
      const desde = Number(a.desde);
      const hasta = Number(a.hasta);
      if (!Number.isFinite(desde) || !Number.isFinite(hasta) || hasta < desde) continue;
      limpias.push({ tipo: 'quitar_sonido', desde: Math.max(0, Math.round(desde * 100) / 100), hasta: Math.max(0, Math.round(hasta * 100) / 100) });
    } else if (tipo === 'configurar_sonidos') {
      const activo = typeof a.activo === 'boolean' ? a.activo : undefined;
      const rawCama = typeof a.cama === 'string' ? a.cama.trim().toLowerCase().replace(/^cama-/, '') : '';
      const CAMAS_VALIDAS = new Set(['nostalgia', 'misterio', 'tension', 'calma', 'animo', 'triste', 'subida', 'impacto', 'synthwave', 'epica', 'descubrimiento', 'ninguna']);
      const cama = CAMAS_VALIDAS.has(rawCama) ? (rawCama as any) : undefined;
      if (activo === undefined && !cama) continue;
      limpias.push({ tipo: 'configurar_sonidos', ...(activo !== undefined ? { activo } : {}), ...(cama ? { cama } : {}) });
    } else if (tipo === 'tramo_cama') {
      const desde = Number(a.desde);
      const hasta = Number(a.hasta);
      const rawCama = typeof a.cama === 'string' ? a.cama.trim().toLowerCase().replace(/^cama-/, '') : '';
      const CAMAS_TRAMO = new Set(['nostalgia', 'misterio', 'tension', 'calma', 'animo', 'triste', 'subida', 'impacto', 'synthwave', 'epica', 'descubrimiento', 'silencio']);
      const cama = CAMAS_TRAMO.has(rawCama) ? (rawCama as any) : undefined;
      if (!Number.isFinite(desde) || !Number.isFinite(hasta) || hasta - desde < 0.2 || !cama) continue;
      limpias.push({ tipo: 'tramo_cama', desde: Math.max(0, Math.round(desde * 100) / 100), hasta: Math.round(hasta * 100) / 100, cama });
    } else if (tipo === 'rafaga_sonido') {
      const desde = Number(a.desde);
      const hasta = Number(a.hasta);
      if (!Number.isFinite(desde) || !Number.isFinite(hasta) || hasta - desde < 0.3) continue;
      const paso = Number.isFinite(Number(a.paso)) ? Math.max(0.18, Math.min(1.0, Number(a.paso))) : 0.28;
      const estilo = a.estilo === 'rafaga' ? 'rafaga' : 'collage';
      limpias.push({ tipo: 'rafaga_sonido', desde: Math.max(0, Math.round(desde * 100) / 100), hasta: Math.round(hasta * 100) / 100, paso, estilo });
    } else if (tipo === 'parchear_voz') {
      const desde = Number(a.desde);
      const hasta = Number(a.hasta);
      const textoNuevo = typeof a.textoNuevo === 'string' ? a.textoNuevo.trim() : '';
      const voz = typeof a.voz === 'string' && a.voz.trim() ? a.voz.trim().slice(0, 80) : undefined;
      if (!Number.isFinite(desde) || !Number.isFinite(hasta) || hasta - desde < 0.35 || !textoNuevo) continue;
      limpias.push({
        tipo: 'parchear_voz',
        desde: Math.max(0, Math.round(desde * 100) / 100),
        hasta: Math.round(hasta * 100) / 100,
        textoNuevo: textoNuevo.slice(0, 600),
        ...(voz ? { voz } : {}),
      });
    } else if (tipo === 'restaurar_voz_original') {
      limpias.push({ tipo: 'restaurar_voz_original' });
    } else if (tipo === 'crear_video_critico') {
      const rutaBruta = typeof a.clipRuta === 'string' ? a.clipRuta.trim() : '';
      let clipRuta = rutaBruta && fs.existsSync(rutaBruta) ? rutaBruta : '';
      if (!clipRuta) {
        const adj = rutaBruta ? buscarAdjunto(rutaBruta) : adjuntos.find((x) => x.tipo === 'video');
        if (adj?.ruta && fs.existsSync(adj.ruta)) clipRuta = adj.ruta;
      }
      if (!clipRuta) {
        const cVid = clipsVideo.find((c) => c.path && fs.existsSync(c.path));
        if (cVid?.path) clipRuta = cVid.path;
      }
      if (!clipRuta) continue;
      let titulo = typeof a.titulo === 'string' ? a.titulo.trim() : '';
      let transcripcion = typeof a.transcripcion === 'string' ? a.transcripcion.trim() : '';
      try {
        const mp = `${clipRuta}.meta.json`;
        if (fs.existsSync(mp)) {
          const meta = JSON.parse(await fsp.readFile(mp, 'utf8'));
          if (!titulo && meta?.titulo) titulo = String(meta.titulo);
          if (!transcripcion && meta?.transcripcion) transcripcion = String(meta.transcripcion);
        }
      } catch { /* sin meta */ }
      const prRaw = a.porcentajesRespuesta && typeof a.porcentajesRespuesta === 'object' ? (a.porcentajesRespuesta as any) : null;
      const porcentajesRespuesta = prRaw
        ? {
            ...(Number.isFinite(Number(prRaw.stock)) ? { stock: Math.max(0, Math.min(100, Math.round(Number(prRaw.stock)))) } : {}),
            ...(Number.isFinite(Number(prRaw.ia)) ? { ia: Math.max(0, Math.min(100, Math.round(Number(prRaw.ia)))) } : {}),
            ...(Number.isFinite(Number(prRaw.visuals)) ? { visuals: Math.max(0, Math.min(100, Math.round(Number(prRaw.visuals)))) } : {}),
            ...(Number.isFinite(Number(prRaw.motion)) ? { motion: Math.max(0, Math.min(100, Math.round(Number(prRaw.motion)))) } : {}),
            ...(Number.isFinite(Number(prRaw.detective)) ? { detective: Math.max(0, Math.min(100, Math.round(Number(prRaw.detective)))) } : {}),
          }
        : undefined;
      limpias.push({
        tipo: 'crear_video_critico',
        clipRuta,
        ...(titulo ? { titulo } : {}),
        ...(transcripcion ? { transcripcion } : {}),
        ...(typeof a.enfoque === 'string' && a.enfoque.trim() ? { enfoque: a.enfoque.trim().slice(0, 600) } : {}),
        investigar: a.investigar !== false,
        ...(typeof a.voz === 'string' && a.voz.trim() ? { voz: a.voz.trim().slice(0, 80) } : {}),
        ...(typeof a.gancho === 'string' && a.gancho.trim() ? { gancho: a.gancho.trim().slice(0, 500) } : {}),
        ...(typeof a.cierreCritico === 'string' && a.cierreCritico.trim() ? { cierreCritico: a.cierreCritico.trim().slice(0, 3000) } : {}),
        ...(porcentajesRespuesta && Object.keys(porcentajesRespuesta).length > 0 ? { porcentajesRespuesta } : {}),
        montarAutomatico: a.montarAutomatico !== false,
        ...(a.pantallaDividida === true ? { pantallaDividida: true } : {}),
        ...(typeof a.tituloArriba === 'string' && a.tituloArriba.trim() ? { tituloArriba: a.tituloArriba.trim().slice(0, 50) } : {}),
        ...(typeof a.subtituloArriba === 'string' && a.subtituloArriba.trim() ? { subtituloArriba: a.subtituloArriba.trim().slice(0, 60) } : {}),
      });
    } else if (tipo === 'ejecutar_paso') {
      if (a.paso === 'montaje' || a.paso === 'detective' || a.paso === 'transiciones') {
        limpias.push({ tipo: 'ejecutar_paso', paso: a.paso });
      }
    }
  }
  return limpias;
}

/** Punto de entrada principal del Editor IA. */
export async function ejecutarEditorIA(req: SolicitudEditorIA): Promise<ResultadoEditorIA> {
  const instruccion = String(req.instruccion || '').trim();
  if (!instruccion) {
    return { success: false, respuesta: '', acciones: [], motorUsado: '', error: 'Escribe una instrucción primero.' };
  }
  if (!req.projectPath || !fs.existsSync(req.projectPath)) {
    return { success: false, respuesta: '', acciones: [], motorUsado: '', error: 'Abre un proyecto antes de usar el Editor IA.' };
  }

  const { resumen, vertical, duracionTotal, clipsVideo } = await construirContextoProyecto(req);
  const sistema = construirPromptSistema();

  const partes: string[] = [resumen];
  if (req.historial && req.historial.length > 0) {
    partes.push('\n=== HISTORIAL RECIENTE DE ESTA CONVERSACIÓN ===');
    for (const h of req.historial.slice(-8)) {
      partes.push(`${h.rol === 'usuario' ? 'John' : 'Editor IA'}: ${h.texto.slice(0, 500)}`);
    }
  }
  partes.push(`\n=== INSTRUCCIÓN ACTUAL DE JOHN ===\n${instruccion}`);
  const promptUsuario = partes.join('\n');

  const provider = String(req.providerId || 'anthropic').toLowerCase();
  let textoSalida = '';
  let motorUsado = '';

  try {
    if (provider === 'antigravity') {
      const binario = buscarAgy();
      if (!binario) {
        return {
          success: false,
          respuesta: '',
          acciones: [],
          motorUsado: 'Antigravity (agy)',
          error: 'No encuentro `agy` instalado. Instálalo o cambia el motor a Claude en el panel de Motor IA.',
        };
      }
      const modeloAgy = req.modelId?.trim() || 'gemini-4-hydrogen-medium';
      motorUsado = `Antigravity (${modeloAgy})`;
      const r = await preguntarAgy({
        binario,
        modelo: modeloAgy,
        prompt: `${sistema}\n\n${promptUsuario}`,
        plazoMs: 180_000,
      });
      const fallo = falloDeAgy(r, modeloAgy);
      if (fallo) {
        return { success: false, respuesta: '', acciones: [], motorUsado, error: fallo.mensaje };
      }
      textoSalida = r.respuesta;
    } else {
      // Claude Code CLI (por defecto y también cuando el proveedor seleccionado es anthropic u otro sin API)
      const modeloClaude = modeloClaudeParaCli(req.modelId);
      motorUsado = `Claude Code (${modeloClaude})`;
      textoSalida = await llamarClaudeEditorIA(promptUsuario, sistema, modeloClaude);
    }

    const parsed = extraerJsonDeTexto(textoSalida);
    const respuesta = typeof parsed?.respuesta === 'string' && parsed.respuesta.trim()
      ? parsed.respuesta.trim()
      : 'Listo, revisa los cambios aplicados.';
    const acciones = await validarYSanearAcciones(
      parsed?.acciones,
      req.adjuntos || [],
      req.projectPath,
      vertical,
      duracionTotal,
      clipsVideo,
      req.userDataPath,
    );

    // Registrar historial ligero en editor-ia-media/historial.jsonl para diagnóstico
    try {
      const dirMedia = path.join(req.projectPath, 'editor-ia-media');
      await fsp.mkdir(dirMedia, { recursive: true });
      await fsp.appendFile(
        path.join(dirMedia, 'historial.jsonl'),
        JSON.stringify({
          cuando: new Date().toISOString(),
          motor: motorUsado,
          instruccion,
          respuesta,
          acciones: acciones.map((x) => ({ tipo: x.tipo, ...('inicio' in x ? { inicio: x.inicio } : {}), ...('fin' in x ? { fin: x.fin } : {}) })),
        }) + '\n',
        'utf8',
      );
    } catch { /* no bloquear por log */ }

    return { success: true, respuesta, acciones, motorUsado };
  } catch (err: any) {
    return {
      success: false,
      respuesta: '',
      acciones: [],
      motorUsado: motorUsado || provider,
      error: err?.message || 'Error ejecutando el Editor IA.',
    };
  }
}
