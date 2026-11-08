import type { SourceMix } from '../../shared/local-mix';

/**
 * LA MEZCLA SE VALIDA AL ARRANCAR, NO A LOS VEINTE MINUTOS.
 *
 * Una combinacion imposible se descubria a mitad de pasada: stock al 70 % sin UNA sola clave de
 * proveedor de video buscaba, esperaba y terminaba en "Faltan N segundos"; original al 100 % en
 * un proyecto sin video original, igual. El encargo del 22-10-2026 lo pide con estas palabras:
 * "una validacion al inicio de cada lanzamiento que rechace combinaciones imposibles".
 *
 * AQUI SOLO SE RECHAZA LO IMPOSIBLE -- lo que ninguna espera ni reintento puede arreglar. Lo
 * DEGRADADO (un verificador caido, una cuenta agotada) no se rechaza: el pase lo contiene, lo
 * cuenta y la cuota se redistribuye. Y visuales > 0 no se valida aqui porque el orquestador ya
 * rechaza temprano sus imposibles con mensajes propios (proveedor, modelo, biblioteca).
 *
 * Devuelve el MOTIVO del rechazo, o null si la mezcla puede intentarse.
 */
export function validarMezcla(state: unknown, mix: SourceMix, entorno: NodeJS.ProcessEnv = process.env,
  opciones: { motionEstilo?: string } = {}): string | null {
  const st = (state ?? {}) as Record<string, unknown>;
  const partes: Array<[string, unknown]> = [['original', (mix as Record<string, unknown>)?.original],
    ['stock', (mix as Record<string, unknown>)?.stock], ['visuals', (mix as Record<string, unknown>)?.visuals],
    // AUSENTE VALE CERO, NO ILEGIBLE. Los proyectos guardados antes de que
    // existiera Motion traen la mezcla con tres fuentes, y exigir la cuarta
    // los rechazaba a todos al lanzar. Una fuente que no esta es una fuente
    // que no se usa.
    ['motion', (mix as Record<string, unknown>)?.motion ?? 0]];
  for (const [nombre, v] of partes) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 100)
      return 'la mezcla trae un porcentaje ilegible en "' + nombre + '" (' + String(v) + '); corrige los porcentajes antes de lanzar';
  }
  const suma = partes.reduce((t, [, v]) => t + Number(v), 0);
  if (Math.round(suma) !== 100)
    return 'los porcentajes de la mezcla suman ' + suma + ' y tienen que sumar 100';

  const stock = Number((mix as Record<string, unknown>).stock) || 0;
  if (stock > 0 && !entorno.PIXABAY_API_KEY && !entorno.COVERR_API_KEY && !entorno.PEXELS_API_KEY)
    return 'la mezcla pide ' + stock + '% de stock pero no hay NINGUNA clave de proveedor de vídeo en el .env '
      + '(PIXABAY_API_KEY, COVERR_API_KEY o PEXELS_API_KEY); añade una o pon el stock a 0';

  const original = Number((mix as Record<string, unknown>).original) || 0;
  const hayVideoOriginal = Array.isArray(st.clips)
    && (st.clips as Array<Record<string, unknown>>).some(c => c?.type === 'video' && c?.path);
  if (original > 0 && !hayVideoOriginal)
    return 'la mezcla pide ' + original + '% del vídeo original pero el proyecto no tiene ningún vídeo importado; '
      + 'importa el vídeo o pon el original a 0';

  // ── MOTION IA ────────────────────────────────────────────────────────────
  //
  // Lo imposible aqui es que el motor no este: Motion no vive en la
  // biblioteca de plantillas, es un proyecto aparte que se ejecuta con Python
  // y deja los clips ya renderizados. Sin esa carpeta no hay espera ni
  // reintento que lo arregle, asi que se rechaza al arrancar en vez de
  // terminar en "Faltan N segundos".
  //
  // Lo DEGRADADO no se rechaza: que Motion llene menos ranuras de las que
  // pide una maqueta no es un imposible -- el clip sale igual y la cuota se
  // redistribuye como con las demas fuentes.
  const motion = Number((mix as Record<string, unknown>).motion) || 0;
  if (motion > 0 && !entorno.MOTION_DIR)
    return 'la mezcla pide ' + motion + '% de Motion IA pero no está configurada la carpeta del motor '
      + '(MOTION_DIR en el .env); añádela o pon Motion a 0';

  // ── MOTION MAPA ──────────────────────────────────────────────────────────
  //
  // Con estilo Mapa o Automático lo imposible es que el mapamundi no este
  // configurado (MAPA_DIR). Que este y falle (DeepSeek, el tope, un clip) es
  // DEGRADADO: `motion-mapa.ts` usa objetos y lo avisa. Fuera de vertical el
  // mapa no se usa todavia (va con objetos), asi que ahi no hace falta.
  const estilo = String(opciones.motionEstilo || 'objetos');
  const aspecto = String(st.aspectRatio || '').toLowerCase();
  const vertical = aspecto === '' || aspecto === 'vertical' || aspecto === '9:16';
  if (motion > 0 && (estilo === 'mapa' || estilo === 'auto') && vertical && !entorno.MAPA_DIR)
    return 'Motion está en estilo ' + (estilo === 'auto' ? 'Automático' : 'Mapa') + ' pero no está configurada la carpeta del mapamundi '
      + '(MAPA_DIR en el .env); añádela o pon Motion en Objetos';

  return null;
}
