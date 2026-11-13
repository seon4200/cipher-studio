// EL RITMO RÁPIDO DEL STOCK (13-11-2026).
//
// POR QUÉ. Medido sobre 17 vídeos virales de John en Facebook: un corte cada 0,3-1,7 s. Cipher deja
// cada clip de stock 2-3 s quieto, y a menudo dos trozos seguidos del mismo clip. John vio una prueba
// con su último vídeo (35 cortes → 92, 40 s de proceso para 80 s de vídeo) y pidió aplicarlo al stock.
//
// QUÉ HACE. No busca material nuevo: cada clip de stock YA CORTADO se parte por dentro en trozos de
// ~0,8 s, en la palabra que suena, y cada trozo se acerca un paso más que el anterior (la «escalera»),
// siempre centrado y con un empuje corto. El fichero conserva su nombre y sus fotogramas exactos, así que el montaje, las
// transiciones y el export no se enteran: para ellos sigue siendo UN clip.
//
// LO QUE NO HACE. No da imágenes distintas: sigue siendo la misma toma más cerca o más lejos. Para el
// ritmo de sus virales hace falta además más material por frase; eso es otro trabajo.
//
// SI FALLA, SE QUEDA EL CLIP DE SIEMPRE. Se escribe aparte, se comprueba que tiene los mismos
// fotogramas y sólo entonces sustituye al original.
import fs from 'node:fs/promises';
import { command, probe, sha256 } from '../build/media';

export type RitmoStock = 'rapido' | 'normal';
/** Rápido salvo que el proyecto diga `stockRitmo: 'normal'` o el entorno `CIPHER_RITMO_STOCK=0`. */
export const ritmoDeStock = (v: unknown, env: NodeJS.ProcessEnv = process.env): RitmoStock =>
  v === 'normal' || env.CIPHER_RITMO_STOCK === '0' ? 'normal' : 'rapido';

const FPS = 30;
export const OBJETIVO_S = 0.8;
export const MINIMO_S = 0.5;

/**
 * DÓNDE SE CORTA DENTRO DEL CLIP, en fotogramas desde su inicio: [0, …, frames].
 * Cada ~0,8 s, en la palabra más cercana (a menos de 0,3 s), sin dejar trozos de menos de 0,5 s.
 * Un clip de menos de un segundo no se parte.
 */
export function marcasDeRitmo(inicioSeg: number, frames: number, palabras: readonly number[]): number[] {
  const fin = inicioSeg + frames / FPS, marcas = [inicioSeg];
  let pide = inicioSeg + OBJETIVO_S;
  while (pide < fin - MINIMO_S) {
    const ultima = marcas[marcas.length - 1];
    let cerca: number | undefined;
    for (const p of palabras) {
      if (p <= ultima + MINIMO_S || p >= fin - MINIMO_S) continue;
      if (cerca === undefined || Math.abs(p - pide) < Math.abs(cerca - pide)) cerca = p;
    }
    const m = cerca !== undefined && Math.abs(cerca - pide) < 0.3 ? cerca : pide;
    marcas.push(m); pide = m + OBJETIVO_S;
  }
  const cuadros = [...new Set(marcas.map(m => Math.max(0, Math.min(frames, Math.round((m - inicioSeg) * FPS)))))];
  return [...cuadros.filter(c => c < frames), frames];
}

// ── LA ESCALERA (elegida por John el 13-11-2026 sobre una muestra de cuatro formas) ─────────────
//
// La primera versión saltaba de encuadre en cada corte: más cerca, a un lado, más lejos. John:
// «con algunos vídeos se mira raro». Dos causas: se iba a los lados A CIEGAS, sin saber qué había
// en el plano, y pasaba de cerca a lejos y otra vez a cerca. Ahora cada corte da UN PASO MÁS CERCA,
// siempre centrado, y la escalera vuelve a empezar en el clip siguiente. Las otras dos que vio (un
// golpe de zoom en cada palabra, y entrar y salir suave) quedaron fuera.
//
// [zoom inicial, zoom final]. El primero es el plano entero; dentro de cada peldaño hay un empuje corto.
const ESCALERA: readonly (readonly [number, number])[] = [[1.00, 1.05], [1.16, 1.21], [1.34, 1.39], [1.52, 1.57]];
/** Dónde mira el zoom: centrado, un poco por encima del medio, que es donde suele estar lo importante. */
const CENTRO_X = 0.5, CENTRO_Y = 0.45;

/**
 * El filtro de ffmpeg que parte el clip por `cuadros` y da a cada trozo su peldaño.
 * `giro` ya no cambia nada (cada clip empieza en el plano entero); se conserva para no tocar a quien llama.
 */
export function filtroDeRitmo(cuadros: readonly number[], ancho: number, alto: number, _giro = 0): string {
  const n = cuadros.length - 1;
  const partes = [`[0:v]split=${n}${Array.from({ length: n }, (_, k) => `[a${k}]`).join('')}`];
  for (let k = 0; k < n; k++) {
    const a = cuadros[k], b = cuadros[k + 1], N = b - a, [z0, z1] = ESCALERA[k % ESCALERA.length], cx = CENTRO_X, cy = CENTRO_Y;
    partes.push(`[a${k}]trim=start_frame=${a}:end_frame=${b},setpts=PTS-STARTPTS,scale=${Math.round(ancho * 1.5)}:${Math.round(alto * 1.5)},` +
      `zoompan=z='${z0}+(${z1}-${z0})*on/${N}':x='(iw-iw/zoom)*${cx}':y='(ih-ih/zoom)*${cy}':d=1:s=${ancho}x${alto}:fps=${FPS}[b${k}]`);
  }
  partes.push(`${Array.from({ length: n }, (_, k) => `[b${k}]`).join('')}concat=n=${n}:v=1:a=0[v]`);
  return partes.join(';');
}

/**
 * Parte por dentro un clip ya cortado. Devuelve su nueva huella, o `null` si no había nada que partir.
 * Lanza si algo falla; el fichero original no se toca hasta que el nuevo está comprobado.
 */
export async function aplicarRitmoRapido(o: {
  fichero: string; frames: number; inicioSeg: number; palabras: readonly number[]; giro?: number; signal?: AbortSignal;
}): Promise<{ sha256: string; cortes: number } | null> {
  const cuadros = marcasDeRitmo(o.inicioSeg, o.frames, o.palabras);
  if (cuadros.length < 3) return null;
  const meta = await probe(o.fichero, o.signal);
  const parcial = o.fichero + '.ritmo.part.mp4';
  try {
    await command('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', o.fichero, '-filter_complex', filtroDeRitmo(cuadros, meta.width, meta.height, o.giro || 0),
      '-map', '[v]', '-an', '-frames:v', String(o.frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', parcial], o.signal);
    const hecho = await probe(parcial, o.signal);
    if (hecho.frames !== o.frames || hecho.width !== meta.width || hecho.height !== meta.height)
      throw new Error('el clip con ritmo rápido no salió con los mismos fotogramas (' + hecho.frames + ' de ' + o.frames + ')');
    await fs.rename(parcial, o.fichero);
    return { sha256: await sha256(o.fichero, o.signal), cortes: cuadros.length - 1 };
  } finally { await fs.rm(parcial, { force: true }); }
}
