/**
 * LO QUE EL PROGRAMA DECIDE SOLO: qué estilo y a qué altura.
 *
 * Las dos reglas salen de MEDIR, no de opinar.
 *
 * EL ESTILO. El estilo con acento solo trabaja si hay cifras que pintar. Contadas las cifras en
 * tres vídeos reales de John (07-11-2026):
 *     vídeo de dinero      41 bloques, 6 con cifra  (15 %)  -> el rojo se nota
 *     vídeo de relaciones  73 bloques, 1 con cifra  ( 1 %)  -> el rojo no aparece casi nunca
 *     vídeo narrativo     148 bloques, 1 con cifra  ( 1 %)  -> igual
 * Con un 1 % los dos estilos se ven idénticos, así que no hay por qué encender el acento. El
 * corte en el 10 % acierta en los tres.
 *
 * LA ALTURA. Las plantillas (`visuals`) y los gráficos (`motion`) traen su propio rótulo, y el
 * subtítulo se les echa encima. Medida la tinta de 50 renders reales de plantilla a 1080x1920,
 * por franjas del alto:
 *     50-85 %  ....  47-81 % de tinta   (ahí vive el contenido de la plantilla)
 *     85-90 %  ....  22 %
 *     90-95 %  ....   8,4 %             <- el hueco
 *     95-100 % ....   1 %               (pero ahí pisa la interfaz de TikTok y Shorts)
 * El sitio de siempre (78 %) cae donde las plantillas pintan el 59 % de los píxeles: por eso en
 * una escena de plantilla el subtítulo salía encima de los rótulos. Cuando el vídeo lleva
 * plantillas o motion, la altura automática baja al 90 %, que es el hueco de verdad.
 */

import type { ConfigSubtitulos } from './subtitulos-estilo';
import type { BloqueSubtitulo } from './subtitulos-bloques';

/** Lo poco que hace falta saber de un clip del montaje. */
export type ClipDelMontaje = { category?: string | null; durationSeconds?: number | null };

/** A partir de esta proporción de bloques con cifra, el acento merece la pena. */
export const UMBRAL_CIFRAS = 0.10;
/** A partir de esta proporción de metraje con rótulo propio, el subtítulo se baja. */
export const UMBRAL_PLANTILLAS = 0.25;
/** Las dos alturas medidas: la de siempre y la del hueco de las plantillas. */
export const ALTURA_NORMAL = 78;
export const ALTURA_BAJO_PLANTILLAS = 90;

/** Categorías de clip que dibujan texto suyo y por tanto estorban al subtítulo. */
const CON_ROTULO_PROPIO = new Set(['visuals', 'motion']);

export type DecisionAutomatica = {
  /**
   * Si hay texto, los subtítulos se ENCIENDEN solos. Esto faltaba: lo automático elegía bien el
   * estilo y la altura pero dejaba la casilla sin marcar, así que John abría un vídeo de fuera,
   * veía «Automático · casi no hay cifras» en el panel... y ni un subtítulo en pantalla.
   */
  activo: boolean;
  estiloId: ConfigSubtitulos['estiloId'];
  y: number;
  /** Para poder enseñar en el panel POR QUÉ se decidió así. */
  motivo: string;
};

export function decidirAutomatico(
  bloques: ReadonlyArray<BloqueSubtitulo>,
  clips: ReadonlyArray<ClipDelMontaje>,
  /**
   * Con los subtitulos fuera de visuales y Motion (09-11-2026) ya no hay rotulos que pisar: el
   * motivo para bajarlos al 90 % desaparece y van al sitio de siempre.
   */
  soloSobreVideo = false,
): DecisionAutomatica | null {
  if (!bloques.length) return null;

  const conCifra = bloques.filter((b) => b.lineas.some((l) => l.some((p) => p.fuerte))).length;
  const proporcionCifras = conCifra / bloques.length;
  // EL ROJO SE QUEDA COMO ESTABA (13-11-2026). Se quito unas horas -- John habia dicho «solo letra
  // normal» -- y al ver el tamaño pequeño aclaro: «dejalo con rojo y blanco igual, a veces palabras
  // grandes y luego pequeñas». Lo que no queria era la caligrafia ni el tamaño, no el rojo.
  const estiloId: ConfigSubtitulos['estiloId'] = proporcionCifras >= UMBRAL_CIFRAS ? 'acento' : 'limpio';

  let total = 0;
  let conRotulo = 0;
  for (const c of clips ?? []) {
    const dur = Number(c?.durationSeconds) || 0;
    if (dur <= 0) continue;
    total += dur;
    if (CON_ROTULO_PROPIO.has(String(c?.category ?? '').toLowerCase())) conRotulo += dur;
  }
  const proporcionPlantillas = total > 0 ? conRotulo / total : 0;
  const bajarlo = !soloSobreVideo && proporcionPlantillas >= UMBRAL_PLANTILLAS;
  const y = bajarlo ? ALTURA_BAJO_PLANTILLAS : ALTURA_NORMAL;

  const pc = (n: number) => Math.round(n * 100) + ' %';
  const motivo =
    (estiloId === 'acento'
      ? `${pc(proporcionCifras)} de los bloques llevan cifras: se marca la palabra fuerte.`
      : `Casi no hay cifras (${pc(proporcionCifras)}): el acento no se notaría.`) +
    ' ' +
    (bajarlo
      ? `${pc(proporcionPlantillas)} del vídeo son plantillas con rótulo propio: el bloque baja para no pisarlas.`
      : soloSobreVideo && proporcionPlantillas > 0
        ? 'Encima de visuales y Motion no salen: el bloque va donde siempre.'
        : 'Sin plantillas que pisar: el bloque va donde siempre.');

  return { activo: true, estiloId, y, motivo };
}

/**
 * Aplica la decisión SIN tocar nada de lo que John haya puesto a mano.
 * Lo automático gobierna cuatro cosas: encenderlos, el estilo, la altura y el centrado. Los
 * colores que John haya elegido NO se tocan: eligió un color, no una automatización. Y en cuanto
 * toca la casilla de «Mostrar subtítulos», `auto` se apaga: si los quitó, se quedan quitados.
 */
export function aplicarAutomatico(config: ConfigSubtitulos, decision: DecisionAutomatica): ConfigSubtitulos {
  // ENCENDERLOS NO DEPENDE DE `auto`. Si hay texto, hay subtítulos: en el panel ya no existe un
  // interruptor para quitarlos. Atarlo a `auto` costó un fallo feo el 07-11: John eligió el
  // estilo Rojo ANTES de que lo automático los encendiera, ese clic apagó `auto`, y `activo` se
  // quedó congelado en false. Resultado: «Subtítulos listos · 42 bloques» en el panel y el vídeo
  // sin una letra, sin forma de encenderlos.
  //
  // SALVO QUE JOHN LOS HAYA APAGADO A MANO (14-11-2026): «la opción de subtítulos debe poder activarse
  // o desactivarse manualmente». Ahora el panel SÍ tiene interruptor, así que aquel fallo no puede
  // repetirse -- siempre hay con qué encenderlos --, y un apagado a mano manda sobre lo automático.
  const activo = config.apagados === true ? false : decision.activo;
  if (!config.auto) {
    return config.activo === activo ? config : { ...config, activo };
  }
  if (config.activo === activo && config.estiloId === decision.estiloId
    && config.y === decision.y && config.x === 50) return config;
  return { ...config, activo, estiloId: decision.estiloId, y: decision.y, x: 50 };
}
