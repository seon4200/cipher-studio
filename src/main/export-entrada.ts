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
