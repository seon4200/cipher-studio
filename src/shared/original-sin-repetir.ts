/**
 * EL MISMO TROZO DEL ORIGINAL NO SALE DOS VECES (11-11-2026).
 *
 * John, tras su vídeo de los inmigrantes: «uno, dos clips se repiten, eso no me agradó». MEDIDO en ese
 * montaje: el director emparejó CUATRO frases con el segundo 71,6 del original, dos con el 0,0 y dos con
 * el 41,96, y el montaje cortaba cada vez desde el mismo punto: la misma imagen, dos veces en 30 s.
 *
 * El emparejamiento no está mal: varias frases del guion nuevo hablan de lo mismo que ese momento. Lo que
 * faltaba es no volver a cortar desde el mismo sitio. Aquí, en el orden del vídeo, cada escena que pide un
 * trozo ya usado SIGUE desde donde terminó el anterior (el momento de al lado, que sigue siendo del mismo
 * tema). Si ya no queda original por delante, la escena se queda sin original (-1) y la cubre otra fuente:
 * mejor eso que repetir.
 *
 * Se decide ANTES de repartir: el reparto no sabe aún qué escenas se llevará el original, así que se
 * reserva cada trozo para todas las que lo piden. Una escena que al final va a stock deja su trozo
 * reservado sin usar; el coste es que otra empiece un segundo o dos más adelante, nunca una repetición.
 */
export interface PeticionOriginal {
  sceneId: string
  /** El segundo del original que pidió el emparejamiento; -1 o ausente = no hay original para esta escena. */
  sourceStart: number
  /** Lo que dura la escena, en fotogramas. */
  frames: number
}

/** Medio fotograma: dos trozos que solo se tocan por redondeo no se solapan. */
const HOLGURA_S = 0.5 / 30

export function originalSinRepetir (peticiones: readonly PeticionOriginal[], duracionOriginal: number, fps = 30): Map<string, number> {
  const usados: Array<[number, number]> = []
  const fuera = new Map<string, number>()
  const dura = Number.isFinite(duracionOriginal) && duracionOriginal > 0 ? duracionOriginal : Infinity
  for (const p of peticiones) {
    const largo = p.frames / fps
    let desde = Number(p.sourceStart)
    if (!Number.isFinite(desde) || desde < 0) { fuera.set(p.sceneId, -1); continue }
    // Se avanza hasta un hueco libre. Cada salto deja `desde` al final de un trozo usado, así que
    // termina en, como mucho, tantas vueltas como trozos haya.
    for (let vueltas = 0; vueltas <= usados.length; vueltas++) {
      const choca = usados.find(([a, b]) => desde < b - HOLGURA_S && desde + largo > a + HOLGURA_S)
      if (!choca) break
      desde = choca[1]
    }
    const libre = !usados.some(([a, b]) => desde < b - HOLGURA_S && desde + largo > a + HOLGURA_S)
    if (!libre || desde + largo > dura + HOLGURA_S) { fuera.set(p.sceneId, -1); continue }
    usados.push([desde, desde + largo])
    fuera.set(p.sceneId, Math.round(desde * 1000) / 1000)
  }
  return fuera
}
