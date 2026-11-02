/**
 * EL COLOR DE CADA FUENTE, EN UN SOLO SITIO.
 *
 * Estaba escrito a mano en tres sitios y los tres no coincidian, que es justo lo que John usa
 * para distinguir de un vistazo lo que lleva el montaje:
 *
 *   · el panel "Mix del montaje" (los deslizadores)  -> original VERDE, stock AZUL
 *   · el panel "Mix de Sincronizacion"               -> original AZUL,  stock VERDE  (cruzados)
 *   · la pista del timeline                          -> original VERDE / AZUL segun un modo,
 *                                                       y VISUALES sin color propio: caia a un
 *                                                       `else` que alternaba azul o violeta
 *                                                       segun la posicion par o impar del clip.
 *
 * Por eso un clip de visuales salia con el color del stock. Aqui se fija una tabla unica y los
 * tres sitios la usan: el porcentaje y el clip que produce ese porcentaje llevan SIEMPRE el
 * mismo color.
 */

export type FuenteDeClip = 'original' | 'stock' | 'visuals' | 'motion' | 'ia';

export interface ColorDeFuente {
  /** El punto redondo que acompaña al nombre en los paneles. */
  punto: string;
  /** El color del deslizador. */
  acento: string;
  /** El texto del porcentaje. */
  texto: string;
  /** El bloque del clip en la pista del timeline. */
  clip: string;
}

export const COLORES_DE_FUENTE: Record<FuenteDeClip, ColorDeFuente> = {
  original: { punto: 'bg-emerald-500', acento: 'accent-emerald-500', texto: 'text-emerald-400',
    clip: 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/35' },
  stock: { punto: 'bg-sky-500', acento: 'accent-sky-500', texto: 'text-sky-400',
    clip: 'bg-sky-500/25 border-sky-400/50 text-sky-300 hover:bg-sky-500/35' },
  visuals: { punto: 'bg-violet-500', acento: 'accent-violet-500', texto: 'text-violet-400',
    clip: 'bg-violet-500/25 border-violet-400/50 text-violet-300 hover:bg-violet-500/35' },
  // Motion IA en rosa: ni verde (original), ni azul (stock), ni violeta
  // (visuales), ni ambar (IA). Si comparte color con otra fuente, el panel y
  // la pista dejan de distinguirse de un vistazo, que es justo para lo que
  // existe esta tabla.
  motion: { punto: 'bg-rose-500', acento: 'accent-rose-500', texto: 'text-rose-400',
    clip: 'bg-rose-500/25 border-rose-400/50 text-rose-300 hover:bg-rose-500/35' },
  ia: { punto: 'bg-amber-500', acento: 'accent-amber-500', texto: 'text-amber-400',
    clip: 'bg-amber-600/25 border-amber-500/50 text-amber-300 hover:bg-amber-600/35' },
};

/** El color de un clip por su `category`, tolerando los nombres antiguos. */
export function colorDeClip(categoria: unknown): ColorDeFuente | null {
  const c = String(categoria ?? '').toLowerCase();
  if (c === 'original' || c === 'originales' || c === 'principal') return COLORES_DE_FUENTE.original;
  if (c === 'stock') return COLORES_DE_FUENTE.stock;
  if (c === 'visuals' || c === 'visuales') return COLORES_DE_FUENTE.visuals;
  if (c === 'motion') return COLORES_DE_FUENTE.motion;
  if (c === 'ia') return COLORES_DE_FUENTE.ia;
  return null;
}
