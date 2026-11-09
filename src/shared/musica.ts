/**
 * LA PISTA DE MUSICA (John, 09-11-2026): «el apartado de audio solo audio, para la musica».
 *
 * Una musica por proyecto, en su propia pista debajo de la voz. Empieza con el video; si es mas
 * corta, se repite; si es mas larga, se corta donde acaba la voz, con un fundido al final. Va
 * baja (15 % por defecto) y, con `bajarAlHablar`, se aparta todavia mas cuando hay voz, para que
 * la narracion se entienda siempre.
 *
 * LA VOZ NO SE MUEVE NI UN FOTOGRAMA: la musica se suma encima de la pista de voz ya montada y el
 * resultado dura lo que dura la voz. Sin musica, el export no hace nada nuevo.
 */
export type PistaMusica = {
  ruta: string;
  nombre: string;
  /** Duracion del archivo en segundos, medida al ponerla. Solo es para pintar la pista. */
  duracion: number;
  /** 0 a 1. */
  volumen: number;
  /** Bajarla sola mientras hay voz (ducking). */
  bajarAlHablar: boolean;
};

export const VOLUMEN_MUSICA_POR_DEFECTO = 0.15;
/** Segundos de fundido al final del video. */
export const FUNDIDO_FINAL = 1.5;

/** Lo que se carga de un proyecto: cualquier cosa rara se queda en «sin musica». */
export function musicaValida(valor: unknown): PistaMusica | null {
  const m = valor as Partial<PistaMusica> | null | undefined;
  if (!m || typeof m.ruta !== 'string' || !m.ruta.trim()) return null;
  const volumen = Number(m.volumen);
  return {
    ruta: m.ruta,
    nombre: typeof m.nombre === 'string' && m.nombre ? m.nombre : m.ruta.split(/[\\/]/).pop() || 'musica',
    duracion: Number.isFinite(Number(m.duracion)) && Number(m.duracion) > 0 ? Number(m.duracion) : 0,
    volumen: Number.isFinite(volumen) ? Math.max(0, Math.min(1, volumen)) : VOLUMEN_MUSICA_POR_DEFECTO,
    bajarAlHablar: m.bajarAlHablar !== false,
  };
}

/**
 * El filtro de FFmpeg que mezcla la musica (entrada 1, en bucle) con el video (entrada 0).
 * `duracionVideo` en segundos; `hayVoz` = el video trae pista de audio.
 *
 * Con voz:   [voz] + [musica a su volumen, apartandose cuando hay voz, con fundido] -> amix
 *            `duration=first`: dura lo que la voz. `normalize=0`: la voz NO baja al mezclar.
 * Sin voz:   solo la musica, cortada a lo que dura el video.
 */
export function filtroDeMusica(m: Pick<PistaMusica, 'volumen' | 'bajarAlHablar'>, duracionVideo: number, hayVoz: boolean): string {
  const vol = Math.max(0, Math.min(1, Number(m.volumen) || 0)).toFixed(3);
  const d = Math.max(0.1, duracionVideo);
  const fundido = Math.min(FUNDIDO_FINAL, d / 2);
  const inicioFundido = Math.max(0, d - fundido).toFixed(3);
  const musica = `[1:a]atrim=0:${d.toFixed(3)},asetpts=PTS-STARTPTS,volume=${vol},afade=t=out:st=${inicioFundido}:d=${fundido.toFixed(3)}`;
  if (!hayVoz) return `${musica}[a]`;
  if (!m.bajarAlHablar) return `${musica}[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]`;
  // La voz se parte en dos: una suena, la otra solo «avisa» al compresor de cuando hay voz.
  return `[0:a]asplit=2[voz][guia];${musica}[m];` +
    `[m][guia]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=400[mb];` +
    `[voz][mb]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]`;
}
