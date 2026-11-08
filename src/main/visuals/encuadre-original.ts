import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { probe } from '../build/media';

/**
 * LO QUE TRAE EL VÍDEO ORIGINAL ALREDEDOR DE LA IMAGEN: FRANJAS NEGRAS Y LA MARCA DE UN CANAL.
 *
 * Fase 1 del recorte y el encuadre (apartados 12, 13 y 15 de `C:\graphify\Cipher_Varios_Videos_A_La_Vez_Diseno.md`).
 * Aquí solo se MIRA el original y se dice qué hay; nadie corta nada todavía. El corte llega en la
 * fase 3, y vale igual para «Crear con IA» que para el editor principal, porque los dos montan con
 * la misma mezcla.
 *
 * TODO SALE DE FFMPEG, EN EL PC, Y NO CUESTA NADA. Ni una llamada a una IA:
 *   · Las franjas, con `cropdetect`, que da píxeles exactos. Una IA no es precisa con medidas.
 *   · La marca, comparando fotogramas: una marca sobreimpresa no se mueve en todo el vídeo, y lo
 *     demás sí. MEDIDO el 8-11-2026 con un vídeo de YouTube real: la IA vio la marca en 6 de 16
 *     fotogramas; comparando 30 fotogramas salió exacta en 6 s.
 *
 * Y LA REGLA DE LA CASA: SI HAY DUDA, NO SE TOCA NADA. Un recorte equivocado se come imagen en el
 * vídeo entero; no recortar deja las cosas como estaban hasta hoy.
 */

export interface Rect { x: number; y: number; w: number; h: number }

export interface Franjas {
  /** Lo que se queda, en píxeles del original. `null` = no se recorta nada. */
  recorte: Rect | null;
  /** Por qué se recorta o por qué no, en palabras. */
  motivo: string;
  /** Lo que dijo `cropdetect` en cada punto, para poder reconstruir la decisión. */
  muestras: (Rect | null)[];
}

export type Esquina = 'arriba-izquierda' | 'arriba-derecha' | 'abajo-izquierda' | 'abajo-derecha';

export interface Marca {
  /** La caja de la marca en píxeles del ORIGINAL ENTERO (no del recortado). `null` = no hay. */
  caja: Rect | null;
  esquina: Esquina | null;
  motivo: string;
  /** Píxeles quietos y con dibujo en la esquina elegida, a la escala de análisis. */
  pixeles: number;
}

export interface AnalisisOriginal {
  version: number;
  video: string;
  ancho: number;
  alto: number;
  duracion: number;
  franjas: Franjas;
  marca: Marca;
  ms: number;
}

/** Sube cuando cambie cómo se decide: un análisis guardado con otra versión se repite. */
export const VERSION_ANALISIS = 1;

// ── LAS FRANJAS ─────────────────────────────────────────────────────────────────────────────

/** Cinco puntos repartidos por el vídeo, lejos del principio y del final (créditos, fundidos). */
const PUNTOS_FRANJAS = [0.1, 0.3, 0.5, 0.7, 0.9];
/** Lo que se mira en cada punto. `reset=0` acumula: la franja es lo que no se ilumina NUNCA. */
const SEGUNDOS_POR_MUESTRA = 2;
/** Píxeles de diferencia admitidos entre muestras. MEDIDO: las 5 del vídeo real coinciden al píxel. */
const TOLERANCIA_PX = 4;
/** Ninguna franja puede pasar de la cuarta parte de su lado: más que eso no es un margen, es imagen. */
const MAX_FRACCION_POR_LADO = 0.25;
/** Por debajo del 1 % no merece la pena: es el borde suave de un vídeo sin franjas. */
const MIN_FRACCION_FRANJA = 0.01;

export interface Salida { stdout: Buffer; stderr: string; codigo: number | null }

/** Lanza un programa y devuelve TODO lo que dice: `cropdetect` habla por stderr y los fotogramas salen por stdout. */
export function ejecutar(programa: string, args: string[], signal?: AbortSignal, plazoMs = 60_000): Promise<Salida> {
  signal?.throwIfAborted();
  return new Promise((resolver, rechazar) => {
    const hijo = spawn(programa, args, { windowsHide: true, shell: false });
    const trozos: Buffer[] = [];
    let stderr = '';
    const parar = () => { hijo.kill(); };
    const plazo = setTimeout(parar, plazoMs);
    signal?.addEventListener('abort', parar, { once: true });
    hijo.stdout.on('data', (d: Buffer) => trozos.push(d));
    hijo.stderr.on('data', (d: Buffer) => { stderr += d.toString(); if (stderr.length > 400_000) stderr = stderr.slice(-200_000); });
    hijo.on('error', e => { clearTimeout(plazo); rechazar(e); });
    hijo.on('close', codigo => {
      clearTimeout(plazo); signal?.removeEventListener('abort', parar);
      if (signal?.aborted) rechazar(signal.reason || new Error('Cancelado'));
      else resolver({ stdout: Buffer.concat(trozos), stderr, codigo });
    });
  });
}

/** El último `crop=W:H:X:Y` que escribe `cropdetect`. Un fotograma entero en negro da medidas negativas: eso no vale. */
export function leerCropdetect(stderr: string): Rect | null {
  const todas = [...stderr.matchAll(/crop=(-?\d+):(-?\d+):(-?\d+):(-?\d+)/g)];
  const m = todas[todas.length - 1];
  if (!m) return null;
  const [w, h, x, y] = m.slice(1, 5).map(Number);
  return w > 0 && h > 0 && x >= 0 && y >= 0 ? { x, y, w, h } : null;
}

/**
 * DECIDE CON LAS MUESTRAS, Y SOLO SI TODAS DICEN LO MISMO.
 *
 * Una escena oscura engaña a `cropdetect`: en ese punto ve «franjas» que son imagen. Por eso se
 * exige que los cinco puntos coincidan. Una escena oscura en uno no basta para recortar el vídeo
 * entero.
 */
export function decidirFranjas(muestras: (Rect | null)[], ancho: number, alto: number): Franjas {
  const validas = muestras.filter((m): m is Rect => !!m);
  if (validas.length < muestras.length)
    return { recorte: null, motivo: `en ${muestras.length - validas.length} de ${muestras.length} puntos no se pudo medir (¿fotograma negro?)`, muestras };
  // ── CADA LADO SE DECIDE POR SU CUENTA ──────────────────────────────────────────────────────
  //
  // MEDIDO el 8-11-2026 con un vídeo real de YouTube («233114»): arriba y abajo daban 84 y 96 px
  // en los cinco puntos, pero en uno de ellos una escena oscura añadía 6 px a la izquierda. Pedir
  // que coincidiera la caja entera tiraba las franjas buenas por culpa de un lado que ni siquiera
  // tenía franja. Ahora un lado se recorta solo si sus cinco medidas coinciden, y por la MENOR de
  // ellas: la que seguro no se come imagen en ningún punto.
  const medidas = {
    izquierda: validas.map(m => m.x), derecha: validas.map(m => ancho - m.x - m.w),
    arriba: validas.map(m => m.y), abajo: validas.map(m => alto - m.y - m.h),
  };
  const corte: Record<keyof typeof medidas, number> = { izquierda: 0, derecha: 0, arriba: 0, abajo: 0 };
  const notas: string[] = [];
  for (const lado of Object.keys(medidas) as (keyof typeof medidas)[]) {
    const v = medidas[lado], menor = Math.min(...v), mayor = Math.max(...v);
    const total = lado === 'izquierda' || lado === 'derecha' ? ancho : alto;
    if (menor / total < MIN_FRACCION_FRANJA) continue;                 // sin franja en este lado
    if (mayor - menor > TOLERANCIA_PX) { notas.push(`${lado}: los puntos no coinciden (${menor}-${mayor} px), no se toca`); continue; }
    if (menor / total > MAX_FRACCION_POR_LADO) {
      notas.push(`${lado}: sería del ${Math.round(menor / total * 100)} %, demasiado para ser un margen`); continue;
    }
    corte[lado] = menor;
  }
  const conFranja = (Object.keys(corte) as (keyof typeof corte)[]).filter(l => corte[l] > 0);
  if (!conFranja.length) return { recorte: null, motivo: notas.length ? notas.join('; ') : 'sin franjas', muestras };
  // Pares, porque h264 con yuv420p no admite medidas impares. Se redondea HACIA DENTRO de la imagen.
  const x = Math.ceil(corte.izquierda / 2) * 2, y = Math.ceil(corte.arriba / 2) * 2;
  const w = Math.floor((ancho - corte.derecha - x) / 2) * 2, h = Math.floor((alto - corte.abajo - y) / 2) * 2;
  return { recorte: { x, y, w, h }, motivo: ['franjas en ' + conFranja.join(', '), ...notas].join('; '), muestras };
}

export async function detectarFranjas(video: string, o: { duracion: number; ancho: number; alto: number; signal?: AbortSignal }): Promise<Franjas> {
  const muestras = await Promise.all(PUNTOS_FRANJAS.map(async p => {
    const t = Math.max(0, Math.min(o.duracion * p, o.duracion - SEGUNDOS_POR_MUESTRA));
    const r = await ejecutar('ffmpeg', ['-hide_banner', '-nostdin', '-ss', t.toFixed(3), '-i', video,
      '-t', String(SEGUNDOS_POR_MUESTRA), '-an', '-vf', 'cropdetect=limit=24:round=2:reset=0', '-f', 'null', '-'], o.signal);
    return leerCropdetect(r.stderr);
  }));
  return decidirFranjas(muestras, o.ancho, o.alto);
}

// ── LA MARCA ────────────────────────────────────────────────────────────────────────────────

const FOTOGRAMAS_MARCA = 30;
/** Ancho al que se analiza. MEDIDO: a 480 px la marca del vídeo real dio 416 píxeles, de sobra para verla. */
const ANCHO_ANALISIS = 480;
/** Desviación de brillo por debajo de la cual un píxel «no se mueve» (0-255). */
const QUIETO = 6;
/** Contraste con el vecino para que un píxel quieto sea «dibujo» y no fondo liso. */
const DIBUJO = 18;
/** Una esquina necesita al menos esto para que haya marca, a la escala de análisis. */
const MIN_PIXELES_MARCA = 60;
/** Si más de esta parte del fotograma no se mueve, el vídeo es casi quieto y no se distingue la marca. */
const MAX_FRACCION_QUIETA = 0.4;

/**
 * Busca la marca en los fotogramas ya recortados (sin franjas), en gris y a 480 de ancho.
 * Es pura: recibe los fotogramas y devuelve la caja a esa escala. Así se prueba sin vídeos.
 */
export function buscarMarcaEnFotogramas(fotogramas: Uint8Array[], ancho: number, alto: number):
    { caja: Rect | null; esquina: Esquina | null; motivo: string; pixeles: number } {
  const n = fotogramas.length, total = ancho * alto;
  if (n < 5) return { caja: null, esquina: null, motivo: 'muy pocos fotogramas para comparar', pixeles: 0 };
  const media = new Float32Array(total), desviacion = new Float32Array(total);
  for (const f of fotogramas) for (let i = 0; i < total; i++) media[i] += f[i];
  for (let i = 0; i < total; i++) media[i] /= n;
  for (const f of fotogramas) for (let i = 0; i < total; i++) { const d = f[i] - media[i]; desviacion[i] += d * d; }
  let quietos = 0;
  const marca = new Uint8Array(total);
  for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++) {
    const i = y * ancho + x;
    const quieto = Math.sqrt(desviacion[i] / n) < QUIETO;
    if (!quieto) continue;
    quietos++;
    const dx = x > 0 ? Math.abs(media[i] - media[i - 1]) : 0;
    const dy = y > 0 ? Math.abs(media[i] - media[i - ancho]) : 0;
    if (Math.max(dx, dy) > DIBUJO) marca[i] = 1;
  }
  if (quietos / total > MAX_FRACCION_QUIETA)
    return { caja: null, esquina: null, motivo: `el ${Math.round(quietos / total * 100)} % de la imagen no se mueve: vídeo casi quieto, no se puede distinguir una marca`, pixeles: 0 };
  // Un píxel suelto es ruido; se queda el que tiene al menos dos vecinos marcados.
  const limpio = new Uint8Array(total);
  for (let y = 1; y < alto - 1; y++) for (let x = 1; x < ancho - 1; x++) {
    const i = y * ancho + x;
    if (!marca[i]) continue;
    let v = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && marca[i + dy * ancho + dx]) v++;
    if (v >= 2) limpio[i] = 1;
  }
  const zonas: Record<Esquina, [number, number, number, number]> = {
    'arriba-izquierda': [0, 0, Math.floor(ancho / 4), Math.floor(alto / 3)],
    'arriba-derecha': [Math.ceil(ancho * 3 / 4), 0, ancho, Math.floor(alto / 3)],
    'abajo-izquierda': [0, Math.ceil(alto * 2 / 3), Math.floor(ancho / 4), alto],
    'abajo-derecha': [Math.ceil(ancho * 3 / 4), Math.ceil(alto * 2 / 3), ancho, alto],
  };
  const cuenta = (x0: number, y0: number, x1: number, y1: number) => {
    let c = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) c += limpio[y * ancho + x];
    return c;
  };
  const centro = cuenta(Math.floor(ancho / 4), Math.floor(alto / 3), Math.ceil(ancho * 3 / 4), Math.ceil(alto * 2 / 3));
  const [esquina, pixeles] = (Object.entries(zonas) as [Esquina, [number, number, number, number]][])
    .map(([e, z]) => [e, cuenta(...z)] as [Esquina, number]).sort((a, b) => b[1] - a[1])[0];
  if (pixeles < MIN_PIXELES_MARCA) return { caja: null, esquina: null, motivo: 'no hay nada quieto con dibujo en las esquinas', pixeles };
  // Si el centro tiene tanto «dibujo quieto» como la esquina, no es una marca: es el decorado.
  if (centro * 3 > pixeles) return { caja: null, esquina: null, motivo: 'también hay cosas quietas en el centro: parece decorado, no marca', pixeles };
  const [x0, y0, x1, y1] = zonas[esquina];
  let cx0 = ancho, cy0 = alto, cx1 = -1, cy1 = -1;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (limpio[y * ancho + x]) {
    if (x < cx0) cx0 = x; if (x > cx1) cx1 = x; if (y < cy0) cy0 = y; if (y > cy1) cy1 = y;
  }
  // ── SI LO QUIETO SIGUE MÁS ALLÁ DE LA ESQUINA, ES UN TÍTULO, NO UNA MARCA ───────────────────
  //
  // MEDIDO el 8-11-2026 con un reel de Instagram: el título fijo «La combinación perfecta» cruza la
  // parte de arriba entera, y la esquina solo veía su final («ecta»). Una marca de canal cabe en su
  // esquina: si la caja toca el borde interior de la zona, lo quieto continúa fuera, y eso es texto
  // del propio vídeo.
  const derecha = esquina.endsWith('derecha'), arriba = esquina.startsWith('arriba');
  const tocaX = derecha ? cx0 <= x0 + 1 : cx1 >= x1 - 2;
  const tocaY = arriba ? cy1 >= y1 - 2 : cy0 <= y0 + 1;
  if (tocaX || tocaY)
    return { caja: null, esquina: null, motivo: 'lo quieto de la esquina sigue fuera de ella: parece un título o un rótulo del vídeo, no una marca', pixeles };
  // Un margen de 6 píxeles (a 480 de ancho): el borde de la marca suele ser una sombra suave.
  const m = 6;
  const caja = { x: Math.max(0, cx0 - m), y: Math.max(0, cy0 - m), w: 0, h: 0 };
  caja.w = Math.min(ancho, cx1 + 1 + m) - caja.x; caja.h = Math.min(alto, cy1 + 1 + m) - caja.y;
  return { caja, esquina, motivo: `marca ${esquina}`, pixeles };
}

export async function detectarMarca(video: string, o: { duracion: number; ancho: number; alto: number; recorte: Rect | null; signal?: AbortSignal }): Promise<Marca> {
  const r = o.recorte ?? { x: 0, y: 0, w: o.ancho, h: o.alto };
  const anchoA = ANCHO_ANALISIS, altoA = Math.max(2, Math.round(ANCHO_ANALISIS * r.h / r.w / 2) * 2);
  const bytes = anchoA * altoA;
  const tiempos = Array.from({ length: FOTOGRAMAS_MARCA }, (_, i) => o.duracion * (i + 0.5) / FOTOGRAMAS_MARCA);
  const fotogramas: Uint8Array[] = [];
  // De cuatro en cuatro: treinta ffmpeg a la vez ahogarían el PC mientras se monta otra cosa.
  for (let i = 0; i < tiempos.length; i += 4) {
    const lote = await Promise.all(tiempos.slice(i, i + 4).map(t => ejecutar('ffmpeg', ['-v', 'error', '-nostdin',
      '-ss', t.toFixed(3), '-i', video, '-frames:v', '1', '-an',
      '-vf', `crop=${r.w}:${r.h}:${r.x}:${r.y},scale=${anchoA}:${altoA},format=gray`, '-f', 'rawvideo', '-'], o.signal)));
    for (const s of lote) if (s.stdout.length === bytes) fotogramas.push(new Uint8Array(s.stdout));
  }
  const b = buscarMarcaEnFotogramas(fotogramas, anchoA, altoA);
  if (!b.caja) return { caja: null, esquina: null, motivo: b.motivo, pixeles: b.pixeles };
  // De la escala de análisis al original entero (con las franjas sumadas otra vez).
  const fx = r.w / anchoA, fy = r.h / altoA;
  const caja = { x: Math.round(r.x + b.caja.x * fx), y: Math.round(r.y + b.caja.y * fy),
    w: Math.round(b.caja.w * fx), h: Math.round(b.caja.h * fy) };
  return { caja, esquina: b.esquina, motivo: b.motivo, pixeles: b.pixeles };
}

// ── EL ANÁLISIS ENTERO, Y SU CACHÉ EN EL PROYECTO ──────────────────────────────────────────

export async function analizarOriginal(video: string, signal?: AbortSignal): Promise<AnalisisOriginal> {
  const comenzado = Date.now();
  const meta = await probe(video, signal);
  const base = { duracion: meta.duration, ancho: meta.width, alto: meta.height, signal };
  const franjas = await detectarFranjas(video, base);
  const marca = await detectarMarca(video, { ...base, recorte: franjas.recorte });
  return { version: VERSION_ANALISIS, video, ancho: meta.width, alto: meta.height, duracion: meta.duration,
    franjas, marca, ms: Date.now() - comenzado };
}

/**
 * Vive en `cache/`: se puede rehacer en unos segundos, así que no es material del proyecto. La
 * clave es el vídeo, su tamaño y su fecha: otro vídeo, o el mismo cambiado, se vuelve a mirar.
 */
export const rutaAnalisis = (proyecto: string) => path.join(proyecto, 'cache', 'encuadre', 'analisis-original.json');

export async function analisisDelProyecto(proyecto: string, video: string, signal?: AbortSignal): Promise<AnalisisOriginal> {
  const st = await fs.stat(video);
  const huella = `${path.resolve(video)}|${st.size}|${st.mtimeMs}`;
  const fichero = rutaAnalisis(proyecto);
  try {
    const guardado = JSON.parse(await fs.readFile(fichero, 'utf8'));
    if (guardado?.huella === huella && guardado?.analisis?.version === VERSION_ANALISIS) return guardado.analisis;
  } catch { /* no hay análisis guardado, o no se puede leer: se hace */ }
  const analisis = await analizarOriginal(video, signal);
  await fs.mkdir(path.dirname(fichero), { recursive: true });
  const parcial = fichero + '.' + process.pid + '.tmp';
  await fs.writeFile(parcial, JSON.stringify({ huella, analisis }, null, 1));
  await fs.rename(parcial, fichero);
  return analisis;
}
