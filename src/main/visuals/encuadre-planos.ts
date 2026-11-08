import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ejecutar, type AnalisisOriginal, type Rect } from './encuadre-original';
import { clavesGemini, conClaveGemini } from '../gemini-claves';

/**
 * DÓNDE ESTÁ LO IMPORTANTE EN CADA PLANO DEL ORIGINAL.
 *
 * Fase 2 del recorte y el encuadre (apartados 13, 15 y 16 de `C:\graphify\Cipher_Varios_Videos_A_La_Vez_Diseno.md`).
 * Un clip del original horizontal que va a un vídeo vertical solo enseña una franja de un 27 % del
 * ancho, y hoy esa franja es siempre la del centro. Aquí se decide, PLANO A PLANO, en qué punto
 * (0 a 100) está lo importante. Todavía no se corta nada: el corte llega en la fase 3.
 *
 * TRES COSAS QUE SALIERON DE LA DEMO DEL 8-11-2026 Y MANDAN AQUÍ:
 *   · Hay que mirar cada PLANO, no cada clip. Los 5 clips de la demo tenían 15 planos, y el montaje
 *     de hoy ya enseñaba un lavabo la mitad de un clip. FFmpeg encuentra los cortes gratis.
 *   · Se pregunta por un PUNTO de 0 a 100 sobre una regla dibujada bajo el fotograma, no por
 *     «izquierda, centro o derecha»: con las tres zonas la cara caía entre dos y salía cortada.
 *   · Primero Gemini Flash-Lite (gratis, 15 de 15 en 5 s), luego DeepSeek pensando (15 de 15 en
 *     40 s, unos céntimos) y, si los dos fallan, el centro, que es lo de hoy. Lo decidió John el
 *     8-11-2026. Jev no, por saldo.
 *
 * VALE PARA LOS DOS SENTIDOS. Original horizontal y vídeo vertical: la regla va debajo y el punto
 * es horizontal (`x`). Original vertical y vídeo horizontal: la regla va a la derecha y el punto es
 * vertical (`y`). Si la forma del original y la del vídeo coinciden, no se pregunta nada.
 */

export interface Plano {
  /** Segundos desde el principio del clip (no del original). */
  desde: number;
  hasta: number;
}
export type Eje = 'x' | 'y';
export type FuentePunto = 'gemini' | 'deepseek' | 'centro';
export interface PlanoConPunto extends Plano {
  /** De 0 a 100 sobre el eje del encuadre. 50 es el centro, lo de hoy. */
  punto: number;
  fuente: FuentePunto;
  /** Qué dijo la IA que se ve, para poder revisar la decisión. */
  ve?: string;
}

export interface Gasto {
  llamadas: number;
  fallos: number;
  entrada: number;
  salida: number;
  /** Ya va incluido en `salida`; se apunta aparte para ver cuánto se va en pensar. */
  pensamiento: number;
  ms: number;
}
export interface GastoEncuadre {
  gemini: Gasto;
  deepseek: Gasto;
  /**
   * Calculado con la tabla oficial de DeepSeek en hora punta (8-11-2026). OJO: lo medido contra el
   * saldo con imágenes salió unas 3 veces más (ver la nota de tarifas). Gemini es gratis.
   */
  usdEstimado: number;
  avisos: string[];
}

/** Sube cuando cambie cómo se decide: un encuadre guardado con otra versión se repite. */
export const VERSION_ENCUADRE = 1;

// ── LA FORMA DEL VÍDEO ──────────────────────────────────────────────────────────────────────

/** Ancho entre alto del vídeo que sale. Las mismas palabras que entiende `cutMedia`. */
export function proporcionDe(formato: string): number {
  if (formato === '9:16' || formato === 'vertical') return 9 / 16;
  if (formato === '1:1' || formato === 'square') return 1;
  return 16 / 9;
}

/**
 * Sobre qué eje hay que elegir, y qué parte del original cabe.
 * La misma tolerancia del 1 % que usa `cutMedia` para decir que dos formas «encajan».
 */
export function ejeDelEncuadre(fuente: { w: number; h: number }, formato: string): { eje: Eje | null; fraccion: number } {
  const sr = fuente.w / fuente.h, tr = proporcionDe(formato);
  if (Math.abs(sr - tr) / tr < 0.01) return { eje: null, fraccion: 1 };
  return sr > tr ? { eje: 'x', fraccion: tr / sr } : { eje: 'y', fraccion: sr / tr };
}

// ── LOS PLANOS ──────────────────────────────────────────────────────────────────────────────

/** Cuánto tiene que cambiar la imagen para que FFmpeg diga «corte». MEDIDO en la demo: 0,35 acertó los cortes de los 4 planos revisados a ojo. */
const UMBRAL_CORTE = 0.35;
/** Un plano de menos de esto (6 fotogramas) se une al anterior: moverle el encuadre se vería como un salto. */
const PLANO_MINIMO_S = 0.2;
/** Un clip con más planos que esto es un montaje muy picado: se juntan los más cortos. La demo tuvo 5 como mucho. */
const MAX_PLANOS_POR_CLIP = 8;

/** Los instantes que `showinfo` escribe para cada fotograma que pasó el `select` de corte. */
export function leerCortes(stderr: string): number[] {
  return [...stderr.matchAll(/pts_time:\s*(-?\d+(?:\.\d+)?)/g)].map(m => Number(m[1])).filter(Number.isFinite);
}

export function planosDesdeCortes(cortes: number[], duracion: number, minimo = PLANO_MINIMO_S, maximo = MAX_PLANOS_POR_CLIP): Plano[] {
  const dentro = [...new Set(cortes.filter(c => c > minimo && c < duracion - minimo).map(c => Number(c.toFixed(3))))].sort((a, b) => a - b);
  const bordes = [0, ...dentro, duracion];
  const planos: Plano[] = [];
  for (let i = 0; i < bordes.length - 1; i++) {
    const desde = bordes[i], hasta = bordes[i + 1];
    if (planos.length && hasta - desde < minimo) { planos[planos.length - 1].hasta = hasta; continue; }
    planos.push({ desde, hasta });
  }
  const largo = (p: Plano) => p.hasta - p.desde;
  // Se junta el más corto con su vecino más corto, hasta que queden `maximo`.
  while (planos.length > maximo) {
    let k = 0;
    for (let i = 1; i < planos.length; i++) if (largo(planos[i]) < largo(planos[k])) k = i;
    const j = k === 0 ? 1 : k === planos.length - 1 ? k - 1 : largo(planos[k - 1]) <= largo(planos[k + 1]) ? k - 1 : k + 1;
    const a = Math.min(j, k), b = Math.max(j, k);
    planos.splice(a, 2, { desde: planos[a].desde, hasta: planos[b].hasta });
  }
  return planos;
}

const filtroRecorte = (r: Rect | null) => (r ? `crop=${r.w}:${r.h}:${r.x}:${r.y},` : '');

/**
 * Parte un trozo del original por sus cortes. Si FFmpeg falla, el clip entero es un solo plano:
 * así el encuadre sigue y, como mucho, se queda como hoy.
 */
export async function detectarPlanos(video: string, o: { desde: number; duracion: number; recorte: Rect | null; signal?: AbortSignal }): Promise<Plano[]> {
  const r = await ejecutar('ffmpeg', ['-hide_banner', '-nostdin', '-ss', o.desde.toFixed(3), '-t', o.duracion.toFixed(3), '-i', video,
    '-an', '-vf', `${filtroRecorte(o.recorte)}scale=480:-2,select='gt(scene,${UMBRAL_CORTE})',showinfo`, '-f', 'null', '-'], o.signal);
  if (r.codigo !== 0) return [{ desde: 0, hasta: o.duracion }];
  return planosDesdeCortes(leerCortes(r.stderr), o.duracion);
}

// ── EL FOTOGRAMA CON SU REGLA ───────────────────────────────────────────────────────────────

/** Lo largo del fotograma que se manda. La demo mandó 640 de ancho y Gemini leyó la regla en los 15. */
const LADO_IMAGEN = 640;
const BANDA_REGLA = 40;

function letraParaLaRegla(): string | null {
  const win = process.env.WINDIR || 'C:\\Windows';
  const candidatas = [path.join(win, 'Fonts', 'arialbd.ttf'), path.join(win, 'Fonts', 'arial.ttf'),
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf'];
  return candidatas.find(f => existsSync(f)) ?? null;
}
/** Dentro de una cadena de filtros, la ruta va entre comillas simples y con los dos puntos protegidos. */
const rutaEnFiltro = (f: string) => "'" + f.replace(/\\/g, '/').replace(/:/g, '\\:') + "'";

/** Los filtros que dibujan la regla de 0 a 100: debajo para el eje x, a la derecha para el y. */
export function filtroRegla(eje: Eje, recorte: Rect, letra: string | null): { filtro: string; ancho: number; alto: number } {
  const marcas: string[] = [];
  const texto = (q: number, x: number, y: number) => letra
    ? [`drawtext=fontfile=${rutaEnFiltro(letra)}:text=${q}:x=${x}:y=${y}:fontsize=20:fontcolor=white`] : [];
  if (eje === 'x') {
    const ancho = LADO_IMAGEN, alto = Math.max(2, Math.round(LADO_IMAGEN * recorte.h / recorte.w / 2) * 2);
    for (let q = 0; q <= 100; q += 10) {
      const px = Math.round(q / 100 * ancho);
      marcas.push(`drawbox=x=${Math.max(0, Math.min(ancho - 3, px - 1))}:y=${alto}:w=3:h=12:color=white:t=fill`);
      const mitad = q < 10 ? 6 : q < 100 ? 12 : 17;
      marcas.push(...texto(q, Math.max(0, Math.min(ancho - 2 * mitad, px - mitad)), alto + 15));
    }
    return { filtro: [`scale=${ancho}:${alto}`, `pad=${ancho}:${alto + BANDA_REGLA}:0:0:black`, ...marcas].join(','), ancho, alto: alto + BANDA_REGLA };
  }
  const alto = LADO_IMAGEN, ancho = Math.max(2, Math.round(LADO_IMAGEN * recorte.w / recorte.h / 2) * 2);
  const banda = BANDA_REGLA + 16;
  for (let q = 0; q <= 100; q += 10) {
    const py = Math.round(q / 100 * alto);
    marcas.push(`drawbox=x=${ancho}:y=${Math.max(0, Math.min(alto - 3, py - 1))}:w=12:h=3:color=white:t=fill`);
    marcas.push(...texto(q, ancho + 16, Math.max(0, Math.min(alto - 20, py - 9))));
  }
  return { filtro: [`scale=${ancho}:${alto}`, `pad=${ancho + banda}:${alto}:0:0:black`, ...marcas].join(','), ancho: ancho + banda, alto };
}

/** Un fotograma del original sin franjas, con la regla, en JPEG. `t` en segundos del original. */
export async function fotogramaConRegla(video: string, t: number, eje: Eje, recorte: Rect, signal?: AbortSignal): Promise<Buffer> {
  const { filtro } = filtroRegla(eje, recorte, letraParaLaRegla());
  const r = await ejecutar('ffmpeg', ['-v', 'error', '-nostdin', '-ss', Math.max(0, t).toFixed(3), '-i', video, '-frames:v', '1', '-an',
    '-vf', filtroRecorte(recorte) + filtro, '-f', 'image2pipe', '-c:v', 'mjpeg', '-q:v', '4', '-'], signal);
  // Un JPEG empieza por FF D8. Sin eso no hay imagen que mandar y ese plano se queda en el centro.
  if (r.codigo !== 0 || r.stdout.length < 100 || r.stdout[0] !== 0xff || r.stdout[1] !== 0xd8)
    throw new Error('FFmpeg no sacó el fotograma del segundo ' + t.toFixed(2) + ': ' + r.stderr.slice(-200));
  return r.stdout;
}

// ── LA PREGUNTA ─────────────────────────────────────────────────────────────────────────────

const nombreFormato = (formato: string) => {
  const p = proporcionDe(formato);
  return p < 1 ? 'VERTICAL (9:16)' : p === 1 ? 'CUADRADO (1:1)' : 'HORIZONTAL (16:9)';
};

/**
 * LA MISMA PREGUNTA DE LA PRUEBA DE LOS CUATRO (8-11-2026), palabra por palabra en el eje x con el
 * vídeo vertical. Gemini acertó los 15 planos con ella; cambiarla obliga a medir otra vez.
 */
export function instrucciones(eje: Eje, fraccion: number, formato: string): string {
  const pct = Math.round(fraccion * 100);
  const lo = 'el CENTRO de lo importante: la cara de la persona que habla o actúa (si hay varias, la principal), ' +
    'o el objeto del que va la escena. Mira la cara, no el cuerpo.';
  if (eje === 'x')
    return `Cada imagen es un fotograma de un vídeo horizontal que se publicará en ${nombreFormato(formato)}: en ${nombreFormato(formato).split(' ')[0].toLowerCase()} solo cabe una franja de un ${pct} % del ancho. Debajo de cada imagen hay una regla de 0 a 100.\n` +
      `Para cada imagen di en qué punto de la regla está ${lo}`;
  return `Cada imagen es un fotograma de un vídeo vertical que se publicará en ${nombreFormato(formato)}: en ${nombreFormato(formato).split(' ')[0].toLowerCase()} solo cabe una franja de un ${pct} % del alto. A la derecha de cada imagen hay una regla de 0 (arriba) a 100 (abajo).\n` +
    `Para cada imagen di en qué punto de la regla está ${lo}`;
}
const pedirJSON = (eje: Eje) => `\nResponde SOLO con JSON: {"escenas":[{"id":"p1","${eje}":55,"ve":"qué se ve, en una frase"}]}`;

/**
 * Lo que contestó la IA, tratado como dato NO confiable: solo valen los ids preguntados, una vez
 * cada uno, con un número de 0 a 100. Lo demás se ignora y ese plano pasa al siguiente proveedor.
 */
export function leerPuntos(texto: string, ids: readonly string[], eje: Eje): Map<string, { punto: number; ve?: string }> {
  const salida = new Map<string, { punto: number; ve?: string }>();
  const limpio = String(texto ?? '').replace(/```(?:json)?/gi, '').trim();
  let crudo: any;
  try { crudo = JSON.parse(limpio); }
  catch {
    const m = limpio.match(/\{[\s\S]*\}/);
    if (!m) return salida;
    try { crudo = JSON.parse(m[0]); } catch { return salida; }
  }
  const lista = Array.isArray(crudo) ? crudo : crudo?.escenas;
  if (!Array.isArray(lista)) return salida;
  for (const e of lista) {
    const id = String(e?.id ?? '');
    if (!ids.includes(id) || salida.has(id)) continue;
    const bruto = e?.[eje] ?? e?.punto;
    const v = typeof bruto === 'number' ? bruto : typeof bruto === 'string' && bruto.trim() ? Number(bruto) : NaN;
    if (!Number.isFinite(v) || v < 0 || v > 100) continue;
    salida.set(id, { punto: Math.round(v), ...(typeof e?.ve === 'string' && e.ve.trim() ? { ve: e.ve.trim().slice(0, 200) } : {}) });
  }
  return salida;
}

interface Pregunta { id: string; jpeg: Buffer }
type Respuestas = Map<string, { punto: number; ve?: string }>;

const conCodigo = (mensaje: string, code: string) => Object.assign(new Error(mensaje), { code });
const dormir = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** Una llamada HTTP con plazo. Si el que corta es el plazo, es PROVIDER_BUSY (no quema la clave). */
async function llamar(fetcher: typeof fetch, url: string, init: RequestInit, plazoMs: number, signal?: AbortSignal):
    Promise<{ estado: number; cuerpo: string }> {
  const plazo = AbortSignal.timeout(plazoMs);
  const s = signal ? AbortSignal.any([signal, plazo]) : plazo;
  try {
    const r = await fetcher(url, { ...init, signal: s });
    return { estado: r.status, cuerpo: await r.text() };
  } catch (e) {
    if (signal?.aborted) throw signal.reason ?? e;
    if (plazo.aborted) throw conCodigo(`no respondió en ${Math.round(plazoMs / 1000)} s`, 'PROVIDER_BUSY');
    throw conCodigo('fallo de red: ' + (e instanceof Error ? e.message : String(e)), 'NETWORK');
  }
}

/** El mismo vocabulario de los verificadores: solo USAGE_LIMIT y AUTH_FAILED son culpa de la clave. */
function codigoHttp(estado: number, cuerpo: string): string {
  if (estado === 401 || estado === 403) return 'AUTH_FAILED';
  // El 402 de DeepSeek es «sin saldo».
  if (estado === 402 || estado === 429) return 'USAGE_LIMIT';
  if (estado === 404) return 'MODEL_UNAVAILABLE';
  if (estado >= 500) return 'NETWORK';
  // Gemini contesta 400 a una clave mal escrita.
  if (estado === 400 && /api.?key/i.test(cuerpo)) return 'AUTH_FAILED';
  return 'RESPONSE_INVALID';
}

// ── GEMINI ──

const MODELO_GEMINI = 'gemini-3.5-flash-lite';
/** La prueba mandó los 15 planos en una sola llamada y tardó 5 s. */
const LOTE_GEMINI = 15;
/** Las llamadas sanas tardan segundos; con cuentas cansadas se han visto 122 s en el verificador. */
const PLAZO_GEMINI_MS = 150_000;
const REINTENTOS_429 = 3;

/**
 * EL HUECO ENTRE LLAMADAS A GEMINI, el mismo criterio que el verificador: el nivel gratuito limita
 * por minuto y por cuenta sin decir cuánto, así que 1,2 s repartidos entre las cuentas que haya.
 */
let ultimaGemini = 0;
let colaGemini: Promise<void> = Promise.resolve();
function turnoGemini(esperaMs: number): Promise<void> {
  const t = colaGemini.then(async () => {
    const falta = esperaMs - (Date.now() - ultimaGemini);
    if (falta > 0) await dormir(falta);
    ultimaGemini = Date.now();
  });
  colaGemini = t.catch(() => {});
  return t;
}

// ── DEEPSEEK ──

const URL_DEEPSEEK = 'https://api.deepseek.com/chat/completions';
const MODELO_DEEPSEEK = 'deepseek-flash';
/** De 4 en 4 y a la vez, como en la prueba: 15 planos en 40 s. */
const LOTE_DEEPSEEK = 4;
/**
 * DEEPSEEK PIENSA ANTES DE CONTESTAR, Y ESO SALE DEL MISMO PRESUPUESTO. MEDIDO en la demo: un lote
 * de 4 escribió 13.334 tokens; con 8.000 la respuesta llegaba vacía y cortada. La salida se paga
 * por lo que se escribe, no por el tope, así que subirlo no cuesta.
 */
const TOPE_DEEPSEEK = 16_000;
/** MEDIDO en la demo: un lote de 4 tardó 90 s. */
const PLAZO_DEEPSEEK_MS = 240_000;
/** A veces termina de pensar y no escribe nada (ver el verificador de DeepSeek): se vuelve a preguntar. */
const REINTENTOS_VACIA = 2;
/** Tabla oficial, hora punta, USD por millón de tokens (8-11-2026). */
const USD_ENTRADA_DEEPSEEK = 0.30, USD_SALIDA_DEEPSEEK = 1.20;

const gastoVacio = (): Gasto => ({ llamadas: 0, fallos: 0, entrada: 0, salida: 0, pensamiento: 0, ms: 0 });

export interface OpcionesPregunta {
  eje: Eje;
  fraccion: number;
  formato: string;
  signal?: AbortSignal;
  /** Para decir en voz alta lo que pasa. Nunca lleva una clave. */
  avisar?: (mensaje: string) => void;
  /** Las claves salen de aquí (por defecto, del entorno de Cipher). */
  entorno?: NodeJS.ProcessEnv;
  /** Para pruebas: sustituye a `fetch`. */
  fetcher?: typeof fetch;
  /** Para pruebas: quita el hueco entre llamadas a Gemini. */
  esperaGeminiMs?: number;
}

/**
 * Pregunta el punto de cada imagen: Gemini primero, DeepSeek lo que Gemini no contestó y el centro
 * lo que no contestó ninguno. Nunca falla por culpa de un proveedor: en el peor caso, todo al centro.
 */
export async function preguntarPuntos(preguntas: Pregunta[], o: OpcionesPregunta):
    Promise<{ respuestas: Map<string, { punto: number; ve?: string; fuente: FuentePunto }>; gasto: GastoEncuadre }> {
  const entorno = o.entorno ?? process.env;
  const fetcher = o.fetcher ?? fetch;
  const gasto: GastoEncuadre = { gemini: gastoVacio(), deepseek: gastoVacio(), usdEstimado: 0, avisos: [] };
  const avisar = (m: string) => { gasto.avisos.push(m); o.avisar?.(m); };
  const respuestas = new Map<string, { punto: number; ve?: string; fuente: FuentePunto }>();
  const texto = instrucciones(o.eje, o.fraccion, o.formato) + pedirJSON(o.eje);
  const lotes = (lista: Pregunta[], n: number) => Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, i * n + n));
  const apuntar = (lote: Pregunta[], leidas: Respuestas, fuente: FuentePunto) => {
    for (const p of lote) { const r = leidas.get(p.id); if (r && !respuestas.has(p.id)) respuestas.set(p.id, { ...r, fuente }); }
  };

  // ── 1. GEMINI ──
  const claves = clavesGemini(entorno);
  let geminiVivo = claves.length > 0;
  if (!geminiVivo && preguntas.length) avisar('Encuadre: no hay claves de Gemini; se pregunta a DeepSeek.');
  const modeloGemini = entorno.CIPHER_GEMINI_MODELO_ENCUADRE || MODELO_GEMINI;
  const esperaGemini = o.esperaGeminiMs ?? Math.max(150, Math.round(1_200 / Math.max(1, claves.length)));
  await enParalelo(geminiVivo ? lotes(preguntas, LOTE_GEMINI) : [], 2, async lote => {
    if (!geminiVivo) return;
    const parts: unknown[] = [{ text: texto }];
    for (const p of lote) {
      parts.push({ text: `La siguiente imagen es la ${p.id}.` });
      parts.push({ inline_data: { mime_type: 'image/jpeg', data: p.jpeg.toString('base64') } });
    }
    const cuerpo = JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json' } });
    const t0 = Date.now();
    try {
      const leido = await conClaveGemini({ entorno, avisar, codigoDe: e => String((e as any)?.code ?? 'NETWORK'),
        tarea: async clave => {
          for (let intento = 0; ; intento++) {
            await turnoGemini(esperaGemini);
            gasto.gemini.llamadas++;
            const r = await llamar(fetcher, `https://generativelanguage.googleapis.com/v1beta/models/${modeloGemini}:generateContent`, {
              method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': clave }, body: cuerpo,
            }, PLAZO_GEMINI_MS, o.signal).catch(e => { throw conCodigo('Gemini ' + e.message, e.code ?? 'NETWORK'); });
            if (r.estado === 200) {
              let j: any;
              try { j = JSON.parse(r.cuerpo); } catch { throw conCodigo('Gemini no devolvió una respuesta legible.', 'RESPONSE_INVALID'); }
              const u = j?.usageMetadata ?? {};
              gasto.gemini.entrada += Number(u.promptTokenCount) || 0;
              gasto.gemini.salida += (Number(u.candidatesTokenCount) || 0) + (Number(u.thoughtsTokenCount) || 0);
              gasto.gemini.pensamiento += Number(u.thoughtsTokenCount) || 0;
              return leerPuntos((j?.candidates?.[0]?.content?.parts ?? []).map((x: any) => x?.text ?? '').join(''), lote.map(p => p.id), o.eje);
            }
            gasto.gemini.fallos++;
            const codigo = codigoHttp(r.estado, r.cuerpo);
            if (codigo === 'USAGE_LIMIT' && intento < REINTENTOS_429) { await dormir(2_000 * (intento + 1)); continue; }
            throw conCodigo(`Gemini respondió ${r.estado}: ${r.cuerpo.replace(/\s+/g, ' ').slice(0, 160)}`, codigo);
          }
        } });
      apuntar(lote, leido, 'gemini');
      if (leido.size < lote.length) avisar(`Encuadre: Gemini contestó ${leido.size} de ${lote.length} planos; los demás van a DeepSeek.`);
    } catch (e) {
      if (o.signal?.aborted) throw e;
      const codigo = String((e as any)?.code ?? '');
      // Sin claves que sirvan, no tiene sentido seguir llamando: el resto de lotes van directos a DeepSeek.
      if (codigo === 'AUTH_FAILED' || codigo === 'USAGE_LIMIT') geminiVivo = false;
      avisar(`Encuadre: Gemini falló (${codigo || 'error'}); ${lote.length} planos van a DeepSeek. ${e instanceof Error ? e.message.slice(0, 160) : ''}`);
    } finally { gasto.gemini.ms += Date.now() - t0; }
  });

  // ── 2. DEEPSEEK, SOLO LO QUE FALTA ──
  const faltan = preguntas.filter(p => !respuestas.has(p.id));
  const claveDeepseek = entorno.DEEPSEEK_API_KEY;
  if (faltan.length && !claveDeepseek) avisar(`Encuadre: falta DEEPSEEK_API_KEY; ${faltan.length} planos se quedan en el centro.`);
  let deepseekVivo = !!claveDeepseek;
  const modeloDeepseek = entorno.CIPHER_DEEPSEEK_MODELO_VISION || MODELO_DEEPSEEK;
  await enParalelo(deepseekVivo ? lotes(faltan, LOTE_DEEPSEEK) : [], 4, async lote => {
    if (!deepseekVivo) return;
    const contenido: unknown[] = [{ type: 'text', text: texto }];
    for (const p of lote) {
      contenido.push({ type: 'text', text: `La siguiente imagen es la ${p.id}.` });
      contenido.push({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + p.jpeg.toString('base64') } });
    }
    const cuerpo = JSON.stringify({ model: modeloDeepseek, max_tokens: TOPE_DEEPSEEK, messages: [{ role: 'user', content: contenido }] });
    const t0 = Date.now();
    try {
      for (let intento = 0, enBlanco = 0; ; intento++) {
        gasto.deepseek.llamadas++;
        const r = await llamar(fetcher, URL_DEEPSEEK, { method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer ' + claveDeepseek }, body: cuerpo },
          PLAZO_DEEPSEEK_MS, o.signal).catch(e => { throw conCodigo('DeepSeek ' + e.message, e.code ?? 'NETWORK'); });
        if (r.estado === 200) {
          let j: any;
          try { j = JSON.parse(r.cuerpo); } catch { throw conCodigo('DeepSeek no devolvió una respuesta legible.', 'RESPONSE_INVALID'); }
          gasto.deepseek.entrada += Number(j?.usage?.prompt_tokens) || 0;
          gasto.deepseek.salida += Number(j?.usage?.completion_tokens) || 0;
          gasto.deepseek.pensamiento += Number(j?.usage?.completion_tokens_details?.reasoning_tokens) || 0;
          const contenidoTexto = String(j?.choices?.[0]?.message?.content ?? '');
          if (!contenidoTexto.trim() && enBlanco < REINTENTOS_VACIA) {
            enBlanco++; gasto.deepseek.fallos++;
            avisar(`Encuadre: DeepSeek se quedó en blanco (${j?.choices?.[0]?.finish_reason ?? '?'}); se le vuelve a preguntar.`);
            continue;
          }
          const leido = leerPuntos(contenidoTexto, lote.map(p => p.id), o.eje);
          apuntar(lote, leido, 'deepseek');
          if (leido.size < lote.length) { gasto.deepseek.fallos++; avisar(`Encuadre: DeepSeek contestó ${leido.size} de ${lote.length} planos; los demás, al centro.`); }
          return;
        }
        gasto.deepseek.fallos++;
        if (r.estado === 429 && intento < REINTENTOS_429) { await dormir(2_000 * (intento + 1)); continue; }
        throw conCodigo(`DeepSeek respondió ${r.estado}: ${r.cuerpo.replace(/\s+/g, ' ').slice(0, 160)}`, codigoHttp(r.estado, r.cuerpo));
      }
    } catch (e) {
      if (o.signal?.aborted) throw e;
      const codigo = String((e as any)?.code ?? '');
      if (codigo === 'AUTH_FAILED' || codigo === 'USAGE_LIMIT') deepseekVivo = false;
      avisar(`Encuadre: DeepSeek falló (${codigo || 'error'}); ${lote.length} planos se quedan en el centro. ${e instanceof Error ? e.message.slice(0, 160) : ''}`);
    } finally { gasto.deepseek.ms += Date.now() - t0; }
  });

  // ── 3. EL CENTRO, LO DE HOY ──
  for (const p of preguntas) if (!respuestas.has(p.id)) respuestas.set(p.id, { punto: 50, fuente: 'centro' });
  gasto.usdEstimado = Number(((gasto.deepseek.entrada * USD_ENTRADA_DEEPSEEK + gasto.deepseek.salida * USD_SALIDA_DEEPSEEK) / 1e6).toFixed(5));
  return { respuestas, gasto };
}

async function enParalelo<T, R>(items: T[], n: number, f: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const salida = new Array<R>(items.length);
  let siguiente = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (siguiente < items.length) { const k = siguiente++; salida[k] = await f(items[k], k); }
  }));
  return salida;
}

// ── TODO JUNTO: LOS CLIPS DE UN MONTAJE ─────────────────────────────────────────────────────

export interface ClipAEncuadrar {
  id: string;
  /** Segundo del original donde empieza el clip, el MISMO que usará el corte. */
  desde: number;
  duracion: number;
}
export interface EncuadreClip {
  id: string;
  eje: Eje | null;
  fraccion: number;
  planos: PlanoConPunto[];
}
export interface ResultadoEncuadre {
  clips: EncuadreClip[];
  gasto: GastoEncuadre;
  ms: number;
}
export type OpcionesEncuadre = Omit<OpcionesPregunta, 'eje' | 'fraccion'>;

/**
 * Parte cada clip en planos, saca un fotograma con regla de cada plano y pregunta dónde está lo
 * importante. Los clips de un montaje se preguntan juntos: 15 planos por llamada a Gemini da igual
 * de qué clip sean.
 */
export async function encuadrarClips(video: string, analisis: Pick<AnalisisOriginal, 'ancho' | 'alto' | 'franjas'>,
    clips: ClipAEncuadrar[], o: OpcionesEncuadre): Promise<ResultadoEncuadre> {
  const comenzado = Date.now();
  const recorte = analisis.franjas.recorte ?? { x: 0, y: 0, w: analisis.ancho, h: analisis.alto };
  const { eje, fraccion } = ejeDelEncuadre(recorte, o.formato);
  const gastoNulo: GastoEncuadre = { gemini: gastoVacio(), deepseek: gastoVacio(), usdEstimado: 0, avisos: [] };
  if (!eje) return { clips: clips.map(c => ({ id: c.id, eje: null, fraccion, planos: [{ desde: 0, hasta: c.duracion, punto: 50, fuente: 'centro' }] })),
    gasto: gastoNulo, ms: Date.now() - comenzado };

  // De cuatro en cuatro, como la marca: muchos FFmpeg a la vez ahogarían el PC mientras se monta.
  const planosPorClip = await enParalelo(clips, 4, c => detectarPlanos(video, { desde: c.desde, duracion: c.duracion, recorte, signal: o.signal }));
  const preguntas: (Pregunta & { clip: number; plano: number })[] = [];
  const todos = planosPorClip.flatMap((ps, clip) => ps.map((p, plano) => ({ clip, plano, p })));
  const fotos = await enParalelo(todos, 4, async ({ clip, p }) => {
    try { return await fotogramaConRegla(video, clips[clip].desde + (p.desde + p.hasta) / 2, eje, recorte, o.signal); }
    catch (e) { if (o.signal?.aborted) throw e; return null; }
  });
  todos.forEach(({ clip, plano }, i) => { const jpeg = fotos[i]; if (jpeg) preguntas.push({ id: 'p' + (i + 1), jpeg, clip, plano }); });
  const { respuestas, gasto } = await preguntarPuntos(preguntas, { ...o, eje, fraccion });
  const sinFoto = todos.length - preguntas.length;
  if (sinFoto) gasto.avisos.push(`Encuadre: ${sinFoto} planos sin fotograma; se quedan en el centro.`);

  const salida: EncuadreClip[] = clips.map((c, clip) => ({ id: c.id, eje, fraccion, planos: planosPorClip[clip].map((p, plano) => {
    const pregunta = preguntas.find(q => q.clip === clip && q.plano === plano);
    const r = pregunta ? respuestas.get(pregunta.id) : undefined;
    return { ...p, punto: r?.punto ?? 50, fuente: r?.fuente ?? 'centro', ...(r?.ve ? { ve: r.ve } : {}) };
  }) }));
  return { clips: salida, gasto, ms: Date.now() - comenzado };
}

// ── DEL PUNTO A LA VENTANA ──────────────────────────────────────────────────────────────────

/**
 * Lo que tiene que quedar entre lo importante y el borde de la ventana para poder apartar la marca.
 * La demo usó 90 px en una ventana de 510 (un 18 %): menos, y la cara queda pegada al borde.
 */
const MARGEN_SUJETO = 0.18;

/**
 * La ventana del original que se ve, en píxeles del ORIGINAL ENTERO: centrada en el punto, sin
 * salirse del recorte y, si se puede sin dejar lo importante pegado al borde, sin la marca.
 * Si apartar la marca cortaría a la persona, manda la persona: la marca se queda.
 */
export function ventanaDelPlano(punto: number, eje: Eje, recorte: Rect, formato: string, marca?: Rect | null): Rect {
  const tr = proporcionDe(formato);
  const p = Math.max(0, Math.min(100, punto)) / 100;
  // Un eje se mueve y el otro se queda entero. Medidas pares: h264 con yuv420p no admite impares.
  const enX = eje === 'x';
  const lado = enX ? Math.min(recorte.w, Math.floor(recorte.h * tr / 2) * 2) : Math.min(recorte.h, Math.floor(recorte.w / tr / 2) * 2);
  const inicio = enX ? recorte.x : recorte.y, largo = enX ? recorte.w : recorte.h;
  const centro = inicio + p * largo;
  const encajar = (v: number) => Math.max(inicio, Math.min(inicio + largo - lado, Math.round(v)));
  let a = encajar(centro - lado / 2);
  if (marca) {
    const m0 = enX ? marca.x : marca.y, m1 = m0 + (enX ? marca.w : marca.h);
    // La marca solo estorba si cae dentro de la ventana en el eje que se mueve (en el otro, la ventana es entera).
    const otro0 = enX ? marca.y : marca.x, otro1 = otro0 + (enX ? marca.h : marca.w);
    const dentroOtro = enX ? otro1 > recorte.y && otro0 < recorte.y + recorte.h : otro1 > recorte.x && otro0 < recorte.x + recorte.w;
    if (dentroOtro && a < m1 && a + lado > m0) {
      const margen = MARGEN_SUJETO * lado;
      const opciones = [m0 - lado, m1].map(v => Math.round(v))
        .filter(v => v >= inicio && v + lado <= inicio + largo && centro - v >= margen && v + lado - centro >= margen)
        .sort((u, w) => Math.abs(u - a) - Math.abs(w - a));
      if (opciones.length) a = opciones[0];
    }
  }
  return enX ? { x: a, y: recorte.y, w: lado, h: recorte.h } : { x: recorte.x, y: a, w: recorte.w, h: lado };
}

// ── LA CACHÉ EN EL PROYECTO ─────────────────────────────────────────────────────────────────

export const carpetaPlanos = (proyecto: string) => path.join(proyecto, 'cache', 'encuadre', 'planos');
export const rutaGasto = (proyecto: string) => path.join(proyecto, 'cache', 'encuadre', 'gasto.jsonl');

/**
 * Como `encuadrarClips`, pero lo ya preguntado no se vuelve a preguntar: rehacer el montaje o
 * cambiar un clip no repite las llamadas. La clave es el vídeo (ruta, tamaño y fecha), el trozo,
 * el recorte y el formato. Lo que se quedó en el centro POR UN FALLO no se guarda: la próxima vez
 * se vuelve a intentar. Y cada pasada que pregunta deja su gasto en `cache/encuadre/gasto.jsonl`.
 */
export async function encuadreDelProyecto(proyecto: string, video: string, analisis: Pick<AnalisisOriginal, 'ancho' | 'alto' | 'franjas'>,
    clips: ClipAEncuadrar[], o: OpcionesEncuadre): Promise<ResultadoEncuadre & { deCache: number }> {
  const st = await fs.stat(video);
  const huella = `${path.resolve(video)}|${st.size}|${st.mtimeMs}`;
  const r = analisis.franjas.recorte;
  const claveDe = (c: ClipAEncuadrar) => createHash('sha256').update([VERSION_ENCUADRE, huella, c.desde.toFixed(3), c.duracion.toFixed(3),
    r ? `${r.x}:${r.y}:${r.w}:${r.h}` : 'entero', proporcionDe(o.formato).toFixed(4)].join('|')).digest('hex').slice(0, 24);
  const carpeta = carpetaPlanos(proyecto);
  const guardados = new Map<string, EncuadreClip>();
  await Promise.all(clips.map(async c => {
    try {
      const g = JSON.parse(await fs.readFile(path.join(carpeta, claveDe(c) + '.json'), 'utf8'));
      if (g?.version === VERSION_ENCUADRE && Array.isArray(g?.encuadre?.planos)) guardados.set(c.id, { ...g.encuadre, id: c.id });
    } catch { /* no estaba: se pregunta */ }
  }));
  const faltan = clips.filter(c => !guardados.has(c.id));
  const nuevo = faltan.length ? await encuadrarClips(video, analisis, faltan, o) : null;
  if (nuevo) {
    await fs.mkdir(carpeta, { recursive: true });
    await Promise.all(nuevo.clips.map(async (e, i) => {
      if (e.eje && e.planos.some(p => p.fuente === 'centro')) return;
      const fichero = path.join(carpeta, claveDe(faltan[i]) + '.json');
      const parcial = fichero + '.' + process.pid + '.tmp';
      await fs.writeFile(parcial, JSON.stringify({ version: VERSION_ENCUADRE, huella, encuadre: e }, null, 1));
      await fs.rename(parcial, fichero);
    }));
    const preguntados = nuevo.gasto.gemini.llamadas + nuevo.gasto.deepseek.llamadas;
    if (preguntados) {
      const planos = nuevo.clips.reduce((n, c) => n + c.planos.length, 0);
      const linea = { fecha: new Date().toISOString(), clips: faltan.length, planos, ms: nuevo.ms,
        porFuente: Object.fromEntries((['gemini', 'deepseek', 'centro'] as const).map(f => [f, nuevo.clips.reduce((n, c) => n + c.planos.filter(p => p.fuente === f).length, 0)])),
        gemini: nuevo.gasto.gemini, deepseek: nuevo.gasto.deepseek, usdEstimado: nuevo.gasto.usdEstimado, avisos: nuevo.gasto.avisos };
      await fs.appendFile(rutaGasto(proyecto), JSON.stringify(linea) + '\n').catch(() => {});
    }
  }
  const porId = new Map(nuevo?.clips.map(c => [c.id, c]) ?? []);
  return {
    clips: clips.map(c => guardados.get(c.id) ?? porId.get(c.id)!),
    gasto: nuevo?.gasto ?? { gemini: gastoVacio(), deepseek: gastoVacio(), usdEstimado: 0, avisos: [] },
    ms: nuevo?.ms ?? 0,
    deCache: guardados.size,
  };
}
