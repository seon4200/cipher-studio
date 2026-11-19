// EL RITMO RÁPIDO DEL STOCK (13-11-2026).
//
// POR QUÉ. Medido sobre 17 vídeos virales de John en Facebook: un corte cada 0,3-1,7 s. Cipher deja
// cada clip de stock 2-3 s quieto, y a menudo dos trozos seguidos del mismo clip. John vio una prueba
// con su último vídeo (35 cortes → 92, 40 s de proceso para 80 s de vídeo) y pidió aplicarlo al stock.
//
// QUÉ HACE (desde el 18-11-2026). No busca material nuevo: cada clip de stock YA CORTADO hace un
// acercamiento suave y continuo (ver «ZOOM SUAVE» más abajo). Hasta el 18-11 se partía por dentro cada
// ~0,8 s con saltos de zoom (la «escalera»); `marcasDeRitmo` era de aquello y ya no se usa al montar.
// El fichero conserva su nombre y sus fotogramas exactos, así que el montaje, las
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

// ── ZOOM SUAVE (John, 18-11-2026: «los vídeos de stock deberían hacer zoom de forma suave, hace saltos») ──
//
// Antes (13-11) era la «escalera»: el clip se partía por dentro cada ~0,8 s y cada trozo SALTABA un paso
// más cerca (1,00 → 1,16 → 1,34 → 1,52). Al verlo en un vídeo entero, los saltos no quedaron bien. Ahora
// cada clip hace UN SOLO acercamiento continuo, sin cortes por dentro.
//
// Y CON `perspective`, NO CON `zoompan`. `zoompan` recorta en píxeles enteros y el plano tiembla al acercar
// despacio. MEDIDO con una foto quieta (temblor = cuánto cambia el desplazamiento de un fotograma al
// siguiente; 0 sería perfecto): zoompan 0,59-0,94 px, perspective 0,28-0,33 px, y un zoom ideal calculado en
// coma flotante 0,20-0,27 px (el suelo de la medida). `perspective` interpola por debajo del píxel.
//
/** [zoom inicial, zoom final] de cada clip: empieza en el plano entero. */
export const ZOOM_SUAVE: readonly [number, number] = [1.00, 1.20];   // 18-11: John pidió «un poco más rápido» (era 1,12)
/** Dónde mira el zoom: centrado, un poco por encima del medio, que es donde suele estar lo importante. */
const CENTRO_X = 0.5, CENTRO_Y = 0.45;

/** El filtro de ffmpeg del zoom suave para un clip de `frames` fotogramas (sale del mismo tamaño). */
export function filtroZoomSuave(frames: number): string {
  const [z0, z1] = ZOOM_SUAVE;
  const z = `(${z0}+${(z1 - z0).toFixed(4)}*in/${Math.max(1, frames - 1)})`;
  const x0 = `(W-W/${z})*${CENTRO_X}`, y0 = `(H-H/${z})*${CENTRO_Y}`, x1 = `(${x0}+W/${z})`, y1 = `(${y0}+H/${z})`;
  return `perspective=x0='${x0}':y0='${y0}':x1='${x1}':y1='${y0}':x2='${x0}':y2='${y1}':x3='${x1}':y3='${y1}'` +
    ':interpolation=cubic:sense=source:eval=frame';
}

/**
 * Da a un clip de stock ya cortado su zoom suave. Devuelve su nueva huella, o `null` si es demasiado corto
 * (menos de medio segundo: ahí no se aprecia y solo costaría tiempo).
 * Lanza si algo falla; el fichero original no se toca hasta que el nuevo está comprobado.
 * (`inicioSeg`, `palabras` y `giro` eran del ritmo con cortes; se conservan para no tocar a quien llama.)
 */
export async function aplicarRitmoRapido(o: {
  fichero: string; frames: number; inicioSeg: number; palabras: readonly number[]; giro?: number; signal?: AbortSignal;
}): Promise<{ sha256: string; cortes: number } | null> {
  if (o.frames < MINIMO_S * FPS) return null;
  const meta = await probe(o.fichero, o.signal);
  const parcial = o.fichero + '.ritmo.part.mp4';
  try {
    await command('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', o.fichero, '-vf', filtroZoomSuave(o.frames),
      '-an', '-frames:v', String(o.frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', parcial], o.signal);
    const hecho = await probe(parcial, o.signal);
    if (hecho.frames !== o.frames || hecho.width !== meta.width || hecho.height !== meta.height)
      throw new Error('el clip con ritmo rápido no salió con los mismos fotogramas (' + hecho.frames + ' de ' + o.frames + ')');
    await fs.rename(parcial, o.fichero);
    return { sha256: await sha256(o.fichero, o.signal), cortes: 1 };
  } finally { await fs.rm(parcial, { force: true }); }
}
