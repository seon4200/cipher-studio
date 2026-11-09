/**
 * CAMBIAR UN CLIP DEL TIMELINE POR OTRO, CON ENCAJE AUTOMATICO.
 *
 * John, 09-11-2026: «no ajusto manual sino que se hace automatico». Arrastra un clip (de su PC o
 * de Descargas) ENCIMA de cualquier clip de la pista Video -- casi siempre el del intro -- y el
 * nuevo ocupa exactamente el hueco del de debajo: el mismo inicio y la misma duracion. La voz no
 * se toca, asi que nada de lo que viene despues se mueve.
 *
 * Tres casos, segun lo que dure el archivo nuevo frente al hueco:
 *   - IGUAL O MAS LARGO: se usa su principio, justo lo que cabe.
 *   - UN POCO MAS CORTO (hasta un 20 %): se RALENTIZA lo justo para llenar el hueco. A esa
 *     velocidad no se nota. Se guarda como `origDurationSeconds` (los segundos de ARCHIVO que
 *     cubre el clip), el campo que el reproductor ya usaba para clips estirados y que ahora
 *     tambien respeta el export.
 *   - MUCHO MAS CORTO: no se pone, y se dice por que. Un clip a camara lenta exagerada se ve mal,
 *     y congelar el ultimo fotograma varios segundos, peor.
 *
 * El clip nuevo entra SIN `localMixPlanId`: es un clip puesto a mano, y el export ya los acepta
 * (`validateLocalMixExport`). Va mudo como todos: el export solo saca la pista de voz.
 */

/** Lo mas lento que se deja ir un clip para llenar su hueco: un 20 % mas lento. */
export const MAX_RALENTI = 0.2;
/** Medio fotograma a 30 fps: la misma tolerancia que usa el resto del montaje. */
const MEDIO_FOTOGRAMA = 0.5 / 30;

export type ClipDeTimeline = {
  id: string;
  name: string;
  startSeconds: number;
  durationSeconds: number;
  type?: 'video' | 'audio' | 'graphic';
  path?: string;
  url?: string;
  origDurationSeconds?: number;
  segmentStartOffset?: number;
  segmentIndex?: number;
  text?: string;
  category?: string;
  thumbnailUrl?: string;
  [extra: string]: unknown;
};

export type ArchivoNuevo = {
  ruta: string;
  url: string;
  nombre: string;
  /** Duracion del archivo en segundos, medida (no la que diga el nombre). */
  duracion: number;
  thumbnailUrl?: string;
};

export type ResultadoEncaje =
  | { ok: true; clip: ClipDeTimeline; aviso: string | null }
  | { ok: false; motivo: string };

const seg = (n: number) => n.toFixed(1).replace('.', ',') + ' s';

export function encajarClip(viejo: ClipDeTimeline, nuevo: ArchivoNuevo, idNuevo: string): ResultadoEncaje {
  const hueco = Number(viejo.durationSeconds);
  const dura = Number(nuevo.duracion);
  if (!Number.isFinite(hueco) || hueco <= 0) return { ok: false, motivo: 'El clip de debajo no tiene una duración válida.' };
  if (!Number.isFinite(dura) || dura <= 0) return { ok: false, motivo: 'No se pudo medir cuánto dura «' + nuevo.nombre + '».' };
  if (!nuevo.ruta) return { ok: false, motivo: 'El archivo no tiene ruta en el disco.' };

  // Solo lo que hace falta del viejo: donde esta, cuanto dura y la frase que acompana (es lo que
  // la pantalla ensena). Nada de su origen: ni plan de montaje, ni consulta de stock, ni encuadre.
  const base: ClipDeTimeline = {
    id: idNuevo,
    name: nuevo.nombre,
    type: 'video',
    category: 'manual',
    path: nuevo.ruta,
    url: nuevo.url,
    startSeconds: viejo.startSeconds,
    durationSeconds: hueco,
    segmentStartOffset: 0,
    ...(viejo.text != null ? { text: viejo.text } : {}),
    ...(viejo.segmentIndex != null ? { segmentIndex: viejo.segmentIndex } : {}),
    ...(nuevo.thumbnailUrl ? { thumbnailUrl: nuevo.thumbnailUrl } : {}),
  };

  if (dura >= hueco - MEDIO_FOTOGRAMA) {
    return { ok: true, clip: base, aviso: null };
  }

  const falta = hueco - dura;
  if (dura >= hueco * (1 - MAX_RALENTI)) {
    // Un pelo menos que el archivo, para que el ultimo fotograma pedido exista de verdad.
    const cubre = Math.max(MEDIO_FOTOGRAMA, dura - MEDIO_FOTOGRAMA);
    const lento = Math.round((1 - cubre / hueco) * 100);
    return {
      ok: true,
      clip: { ...base, origDurationSeconds: cubre },
      aviso: '«' + nuevo.nombre + '» dura ' + seg(dura) + ' y el hueco ' + seg(hueco) +
        ': va un ' + lento + ' % más lento para llenarlo.',
    };
  }

  return {
    ok: false,
    motivo: '«' + nuevo.nombre + '» dura ' + seg(dura) + ' y el hueco ' + seg(hueco) + ': le faltan ' + seg(falta) +
      '. Más de un ' + Math.round(MAX_RALENTI * 100) + ' % se vería a cámara lenta. Usa un clip más largo, o suéltalo encima de un clip más corto.',
  };
}
