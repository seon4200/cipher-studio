/**
 * LA ENTRADA DE FFMPEG DE UN CLIP DEL TIMELINE, DESDE EL SEGUNDO DEL ARCHIVO DONDE EMPIEZA.
 *
 * El export normalizaba cada clip con `-i archivo`, siempre desde el segundo 0. Eso estaba bien
 * mientras ningún clip empezaba a mitad de su archivo, pero la segunda mitad de un corte con Ctrl+B
 * sí lo hace (`segmentStartOffset`): salía repitiendo el principio. Visto el 08-11-2026.
 *
 * `-ss` va DELANTE de `-i`: busca rápido y, al recodificar, FFmpeg corta en el fotograma exacto.
 * Sin desplazamiento la entrada es la de siempre, carácter a carácter.
 */
export function entradaDeClip(ruta: string, desde?: number): string {
  const ss = Number(desde) > 0 ? `-ss ${Number(desde).toFixed(3)} ` : '';
  return `${ss}-i "${ruta.replace(/"/g, '\\"')}"`;
}

/**
 * LA VELOCIDAD DE UN CLIP ESTIRADO. `origDurationSeconds` son los segundos de ARCHIVO que cubre el
 * clip; `durationSeconds`, los del timeline. El reproductor ya avanzaba a `orig / dur`, pero el
 * export lo ignoraba y congelaba el ultimo fotograma. Ahora, el clip que se ralentiza al encajarlo
 * (`encajar-clip.ts`, hasta un 20 %) sale igual de lento en el MP4.
 *
 * Solo dentro de una banda sensata (de la mitad al doble): fuera de ella el dato no es un estirado
 * que nadie haya pedido, y antes de este cambio ningun proyecto lo traia (medido: 0 de 74).
 * Sin el campo, o con la misma duracion, devuelve '' y el comando sale caracter a caracter igual.
 */
export function filtroDeVelocidad(clip: { durationSeconds?: unknown; origDurationSeconds?: unknown }): string {
  const dur = Number(clip?.durationSeconds);
  const orig = Number(clip?.origDurationSeconds);
  if (!(dur > 0) || !(orig > 0)) return '';
  const factor = dur / orig; // > 1 = mas lento
  if (Math.abs(factor - 1) < 0.01 || factor < 0.5 || factor > 2) return '';
  return `,setpts=${factor.toFixed(6)}*PTS`;
}
