/**
 * ESTILO «VÍDEOS CORTOS» — EL BLOQUE PARA EL GUIONISTA (fase 2 de docs/ESTILO-VIDEOS-CORTOS.md, 11-11-2026).
 *
 * John: reutilizar vídeos cortos que ya circulan, reescritos con SU estilo y su investigación, pero
 * CONTADOS EN OTRO ORDEN, y con un cierre que completa la idea (el tramo que en el montaje va con
 * stock, visuales y Motion a partes iguales).
 *
 * EL PROMPT MAESTRO NO SE TOCA (lista NO TOCAR; John eligió «bloque aparte»). Esto es un bloque que
 * se añade por el MISMO hueco que los datos investigados (`construirPrompt(..., datos)`), justo antes
 * de la transcripción, solo cuando se eligió este tipo de vídeo.
 *
 * POR QUÉ EL ORDEN LO ASIGNA EL PROGRAMA Y NO LA IA: la reescritura tiene prohibido devolver nada que
 * no sea el texto hablado (ni títulos ni notas), así que la IA no tiene dónde decir qué orden usó.
 * Para que cada propuesta lo diga, cada una lleva el suyo: A desde el final, B desde la mitad, C libre.
 *
 * EL CIERRE VA EN SU PROPIO PÁRRAFO, el último. No se marca con ninguna etiqueta (la voz la leería):
 * el párrafo es la marca, y es lo que la fase 3 usará para encontrarlo en la voz ya hecha.
 */

export type OrdenCortos = 'final' | 'mitad' | 'libre'
/** Una por propuesta, en este orden: A, B, C. */
export const ORDENES_CORTOS: readonly OrdenCortos[] = ['final', 'mitad', 'libre']

export const NOMBRE_ORDEN: Record<OrdenCortos, string> = {
  final: 'desde el final',
  mitad: 'desde la mitad',
  libre: 'orden libre',
}

/** El cierre: la cuarta parte del vídeo, nunca menos de 15 s ni más de 30 s (John, 11-11-2026). */
export const CIERRE_PARTE = 0.25
export const CIERRE_MIN_S = 15
export const CIERRE_MAX_S = 30

export function segundosDeCierre (segundosVideo: number): number {
  const t = Number.isFinite(segundosVideo) && segundosVideo > 0 ? segundosVideo : 60
  return Math.round(Math.min(CIERRE_MAX_S, Math.max(CIERRE_MIN_S, t * CIERRE_PARTE)))
}

/** Cómo se cuenta en cada orden. Frases para el guionista, en su idioma. */
const COMO: Record<OrdenCortos, string> = {
  final: 'EMPIEZA POR EL FINAL de la historia (el desenlace, el resultado o la conclusión del vídeo) y después vuelve atrás para contar cómo se llegó hasta ahí.',
  mitad: 'EMPIEZA POR LA MITAD de la historia (el momento de más tensión o el giro), después vuelve al principio para contar cómo empezó, y termina por el final.',
  libre: 'NO LA CUENTES EN EL ORDEN DEL ORIGINAL: elige tú el orden que más enganche (por ejemplo, empezar por el final o por el giro) y mantenlo claro para quien escucha.',
}

/**
 * El bloque que se añade al prompt. `segundosVideo` es lo que va a durar la voz: los minutos pedidos o,
 * con «como el original», lo que dura el original.
 */
export function bloqueVideosCortos (orden: OrdenCortos, segundosVideo: number): string {
  const cierre = segundosDeCierre(segundosVideo)
  return [
    'ESTILO «VÍDEOS CORTOS» (manda sobre cualquier indicación de orden o de arranque de arriba):',
    `- EL ORDEN: ${COMO[orden] || COMO.libre} El gancho del principio sale de ese punto de la historia: NO copies el arranque del original.`,
    '- LOS HECHOS DEL ORIGINAL NO CAMBIAN: ni nombres, ni cifras, ni lo que pasó. Solo cambian el orden y la forma de contarlo. Lo que añadas de la investigación tiene que ser de los datos que se te dan, nunca inventado.',
    `- EL CIERRE: el ÚLTIMO PÁRRAFO, separado del resto por una línea en blanco, completa la idea con lo investigado y dura unos ${cierre} segundos de voz. No lo anuncies («para terminar», «en conclusión»): empieza directamente con el dato o la idea.`,
    '- Todo el guion son párrafos de texto hablado. Nada de etiquetas, títulos ni la palabra «cierre».',
  ].join('\n')
}

// ── FASE 3: EL MONTAJE POR TRAMOS ─────────────────────────────────────────────────────────────
//
// CUERPO: original ~70 %, stock ~15 % (poco), y el resto Visuales y Motion (John, 9-11-2026).
// CIERRE: stock, Visuales y Motion a partes iguales, SIN ORIGINAL. Dos motivos: (1) John pidió que en
// el total el stock quede en ~20 %, y con original en el cierre saldría ~17 %; sin él, 0,75·15 +
// 0,25·34 ≈ 20 %; (2) el cierre es lo investigado, que el original no dice, así que el emparejamiento
// no le encontraría momento de todos modos.
export type MezclaCortos = { original: number; stock: number; visuals: number; motion: number }
export const MEZCLA_CUERPO: MezclaCortos = { original: 70, stock: 15, visuals: 8, motion: 7 }
export const MEZCLA_CIERRE: MezclaCortos = { original: 0, stock: 34, visuals: 33, motion: 33 }
/**
 * Si al cierre le falta material (sin stock verificado, sin Motion...), un reparto con ceros dejaría
 * segundos sin imagen y el montaje entero fallaría. Se prueba en este orden hasta que cubra todo.
 */
export const RESPALDOS_CIERRE: MezclaCortos[] = [
  { original: 25, stock: 25, visuals: 25, motion: 25 },
  MEZCLA_CUERPO,
]

/** Minúsculas, sin acentos ni signos: «¿Por qué?» y «por que» son las mismas dos palabras. */
export function palabrasNormalizadas (texto: string): string[] {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ\s]/g, ' ').split(/\s+/).filter(Boolean)
}

/** Cuántas palabras del principio del cierre se buscan en la voz, y cuántas tienen que coincidir. */
const MIRA = 6
const BASTAN = 4

/**
 * EN QUÉ ESCENA DE LA VOZ EMPIEZA EL CIERRE. Las escenas son las frases que Whisper sacó de la voz de
 * ElevenLabs: no traen la marca del párrafo, así que se busca el principio del cierre entre sus palabras.
 *
 * Primero, por las palabras: las 6 primeras del cierre, con al menos 4 en su sitio (Whisper oye mal
 * alguna). Si el cierre empieza pasada la mitad de una frase, cuenta desde la siguiente: así el cierre
 * no se come la cola del cuerpo. Si no aparecen, por la proporción de palabras desde el final.
 *
 * Devuelve el índice de la primera escena del cierre, o -1 si no hay cierre o el vídeo no da para dos
 * tramos (hace falta al menos una escena en cada uno).
 */
export function escenaDelCierre (textosEscenas: readonly string[], cierre: string): number {
  const n = textosEscenas.length
  const objetivo = palabrasNormalizadas(cierre)
  if (n < 2 || objetivo.length < 3) return -1
  const porEscena = textosEscenas.map(palabrasNormalizadas)
  const seguidas: Array<{ escena: number; pos: number }> = []
  porEscena.forEach((ps, escena) => ps.forEach((_, pos) => seguidas.push({ escena, pos })))
  const todas = porEscena.flat()
  const mira = objetivo.slice(0, MIRA)
  let mejor = -1, aciertos = 0
  for (let j = 0; j < todas.length; j++) {
    let a = 0
    for (let k = 0; k < mira.length && j + k < todas.length; k++) if (todas[j + k] === mira[k]) a++
    // A igualdad, la MÁS TARDÍA: el cierre es el final, y una frase hecha puede repetirse antes.
    if (a >= aciertos && a >= Math.min(BASTAN, mira.length)) { mejor = j; aciertos = a }
  }
  let escena: number
  if (mejor >= 0) {
    const { escena: e, pos } = seguidas[mejor]
    escena = pos > porEscena[e].length / 2 ? e + 1 : e
  } else {
    // Por proporción: se suman palabras desde el final hasta llegar a las del cierre.
    let cuenta = 0
    escena = n
    while (escena > 0 && cuenta < objetivo.length * 0.9) cuenta += porEscena[--escena].length
  }
  return escena >= 1 && escena <= n - 1 ? escena : -1
}

/** El último párrafo de un guion: el cierre, tal como lo pide el bloque. '' si el guion es un solo párrafo. */
export function cierreDelGuion (guion: string): string {
  const parrafos = String(guion || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
  return parrafos.length >= 2 ? parrafos[parrafos.length - 1] : ''
}
