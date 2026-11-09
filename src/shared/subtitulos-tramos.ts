/**
 * DONDE NO VAN SUBTITULOS.
 *
 * John, 09-11-2026: «los subtitulos no tienen que ir en visuales y motion, solo en esos clips,
 * porque eso ya lleva informacion y los subtitulos lo hacen ver muy lleno». Las plantillas
 * (`visuals`) y Motion (`motion`) traen su propio rotulo; encima, el subtitulo sobra.
 *
 * Todo lo demas SI lleva subtitulos: original, stock, IA, Motion MAPA y cualquier clip que John
 * ponga a mano.
 * Por eso se nombra lo que se quita y no lo que se deja: un clip nuevo, de una categoria que hoy
 * no existe, sale con subtitulos sin que nadie tenga que acordarse de anadirla aqui.
 *
 * SE DECIDE CON EL TIMELINE TAL COMO ESTE. Si John borra un visual y pone un clip suyo en ese
 * hueco, el hueco pasa a llevar subtitulos solo, porque esto se recalcula con los clips que hay.
 *
 * LOS TIEMPOS SE CUENTAN IGUAL QUE EL EXPORT. El export pega los clips en el orden en que llegan
 * y le da a cada uno los fotogramas de su hueco arrastrando el redondeo (`frameTargets`, «P0» en
 * `export-video`). Aqui se hace la misma cuenta, asi el tramo que se calla cae justo encima del
 * clip que se ve en el MP4, y no medio fotograma antes o despues. Las transiciones no cambian la
 * duracion total (se comen la cola de un clip y la cabeza del siguiente), asi que el subtitulo
 * aparece o desaparece en el punto del corte.
 */

/** Las categorias que traen texto propio. */
export const CATEGORIAS_SIN_SUBTITULO: ReadonlySet<string> = new Set(['visuals', 'motion']);

export type TramoSinSubtitulo = { desde: number; hasta: number };

/** Lo poco que hace falta de un clip del timeline. */
export type ClipParaTramos = {
  path?: string | null;
  type?: string | null;
  category?: string | null;
  durationSeconds?: number | null;
  /** `motion:mapa@escena` en Motion mapa; `motion:M31@escena` en Motion objetos. */
  resourceId?: string | null;
  name?: string | null;
};

/**
 * MOTION MAPA SI LLEVA SUBTITULOS (John, 09-11-2026): el mapa es fondo con lugares, no un rotulo
 * que el subtitulo tape o repita. Motion OBJETOS (las maquetas M01, M31...) sigue sin ellos.
 * Se reconoce por el recurso que guarda el montaje (`motion:mapa@...`); el nombre del clip
 * («... · Motion mapa») es el respaldo para un clip que no lo traiga.
 */
export function esMotionMapa(c: ClipParaTramos): boolean {
  if (String(c.category ?? '').toLowerCase() !== 'motion') return false;
  const recurso = String(c.resourceId ?? '');
  if (recurso) return /^motion:mapa@/i.test(recurso);
  return /motion mapa\s*$/i.test(String(c.name ?? ''));
}

/** ¿Este clip trae su propio rotulo, y por tanto va sin subtitulos? */
export function llevaRotuloPropio(c: ClipParaTramos): boolean {
  return CATEGORIAS_SIN_SUBTITULO.has(String(c.category ?? '').toLowerCase()) && !esMotionMapa(c);
}

const FPS = 30;

/** Los mismos clips que pega el export (`videoOnly` en `export-video`), en el mismo orden. */
export function clipsQueSeVen<T extends ClipParaTramos>(clips: ReadonlyArray<T> | null | undefined): T[] {
  return (clips ?? []).filter((c) =>
    !!c && !!c.path && c.type !== 'audio' && c.type !== 'graphic' && c.category !== 'v2_overlay');
}

/**
 * Los tramos, en segundos del video final, donde el subtitulo no se pinta. Los tramos seguidos
 * se juntan en uno: dos visuales pegados son un solo silencio, no dos.
 */
export function tramosSinSubtitulo(clips: ReadonlyArray<ClipParaTramos> | null | undefined): TramoSinSubtitulo[] {
  const tramos: TramoSinSubtitulo[] = [];
  let idealAcum = 0;
  let framesAcum = 0;
  for (const c of clipsQueSeVen(clips)) {
    const slot = Number(c.durationSeconds);
    // Un clip sin hueco valido el export lo pega con su duracion natural, que aqui no se conoce.
    // No se inventa: se salta, igual que hace el export con su cuenta.
    if (!Number.isFinite(slot) || slot <= 0) continue;
    idealAcum += slot;
    const frames = Math.max(1, Math.round(idealAcum * FPS) - framesAcum);
    const desde = framesAcum / FPS;
    framesAcum += frames;
    const hasta = framesAcum / FPS;
    if (!llevaRotuloPropio(c)) continue;
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && Math.abs(ultimo.hasta - desde) < 1e-9) ultimo.hasta = hasta;
    else tramos.push({ desde, hasta });
  }
  return tramos;
}

/** ¿Cae el segundo `t` dentro de un tramo sin subtitulos? El final de cada tramo no cuenta. */
export function sinSubtituloEn(tramos: ReadonlyArray<TramoSinSubtitulo> | null | undefined, t: number): boolean {
  if (!tramos?.length) return false;
  for (const tramo of tramos) {
    if (t >= tramo.desde && t < tramo.hasta) return true;
  }
  return false;
}
