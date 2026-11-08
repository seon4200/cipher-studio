/**
 * PARTIR UN CLIP EN DOS (Ctrl+B).
 *
 * La segunda mitad tiene que EMPEZAR DONDE SE CORTÓ, no al principio del archivo. Antes se creaba
 * sin `segmentStartOffset` y el reproductor y el export la sacaban desde el segundo 0 del fichero:
 * partir un clip de 3 s en el 1,2 daba 1,2 s buenos y luego, en vez de los 1,8 s que seguían, se
 * repetía el principio. Visto el 08-11-2026 al revisar el export con clips movidos.
 *
 * Si el clip estaba estirado o acelerado (`origDurationSeconds` distinto de su duración), el corte
 * se cuenta en tiempo del ARCHIVO: el reproductor avanza `origDurationSeconds / durationSeconds`
 * segundos de archivo por cada segundo de timeline, así que cada mitad se lleva su parte.
 *
 * La segunda mitad es un clip nuevo con los mismos campos que antes (ni plan del montaje, ni
 * escena, ni sha256: no es un clip que haya construido el montaje, y el export la trata como
 * añadida a mano).
 */
export interface ClipPartible {
  id: string;
  name: string;
  startSeconds: number;
  durationSeconds: number;
  type?: any;
  path?: string;
  url?: string;
  category?: string;
  thumbnailUrl?: string;
  segmentStartOffset?: number;
  origDurationSeconds?: number;
}

export function partirClip<T extends ClipPartible>(clip: T, corte: number, nuevoId: string): { primera: T; segunda: ClipPartible } {
  const escala = clip.origDurationSeconds ? clip.origDurationSeconds / clip.durationSeconds : 1;
  const desde = Number(clip.segmentStartOffset) || 0;
  const primera: T = {
    ...clip,
    durationSeconds: corte,
    ...(clip.origDurationSeconds ? { origDurationSeconds: corte * escala } : {}),
  };
  const segunda: ClipPartible = {
    id: nuevoId,
    name: `${clip.name} (Part 2)`,
    startSeconds: clip.startSeconds + corte,
    durationSeconds: clip.durationSeconds - corte,
    type: clip.type,
    path: clip.path,
    url: clip.url,
    category: clip.category,
    thumbnailUrl: clip.thumbnailUrl,
    segmentStartOffset: desde + corte * escala,
    ...(clip.origDurationSeconds ? { origDurationSeconds: (clip.durationSeconds - corte) * escala } : {}),
  };
  return { primera, segunda };
}
