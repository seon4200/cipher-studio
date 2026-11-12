/**
 * DONDE CAEN LAS TRANSICIONES · una sola funcion para los dos sitios que las reparten.
 *
 * POR QUE SE SACO AQUI. El 03-11-2026 un video salio sin una sola transicion aunque John las
 * tenia elegidas. El boton «Construir montaje» --el del montaje con stock, Visuales y Motion,
 * el que de verdad se usa-- NO las repartia: solo lo hacia el camino viejo de «IA», que ya no
 * tiene boton. Y como el montaje crea clips nuevos con ids nuevos, las que hubiera de antes se
 * quedaban huerfanas. Habia que pulsar «Generar» DESPUES de construir, y nada lo decia.
 *
 * Ahora el montaje llama a esta misma funcion al terminar, y el boton «Generar» tambien: el
 * reparto no puede divergir entre los dos.
 */

export type ClipParaTransicion = { id: string; type?: string; startSeconds: number }

/**
 * Las transiciones del montaje, como `idA->idB` -> nombre.
 *
 * REPARTO UNIFORME: la transicion n cae en el corte (n + 0,5) * total / cantidad, asi quedan
 * de punta a punta y no amontonadas al principio.
 *
 * EL ORDEN, REGLA DE JOHN PARA TODO CIPHER (11-11-2026): «debe escoger todas las transiciones, y si el
 * vídeo es largo vuelve y se repiten; solo cambia el orden en que se inició: desde el inicio al fin, o
 * desde el fin hacia atrás». Antes se barajaban al azar en cada vuelta. Ahora se recorre la lista
 * ELEGIDA tal cual, sin saltarse ninguna; cada vídeo echa a suertes UNA cosa, el sentido (de la primera
 * a la última o de la última a la primera), y al acabarse la lista se vuelve a empezar en el mismo
 * sentido. Con más de una elegida, dos cortes seguidos nunca llevan la misma.
 *
 * `azar` se inyecta para poder probarlo sin depender de la suerte.
 */
/** El sentido de este vídeo: de la primera a la última elegida, o al revés. Mitad y mitad. */
export function sentidoDeTransiciones (azar: () => number = Math.random): 'adelante' | 'atras' {
  return azar() < 0.5 ? 'adelante' : 'atras'
}

export function repartirTransiciones (
  clips: ClipParaTransicion[],
  porcentaje: number,
  elegidas: string[],
  azar: () => number = Math.random
): Record<string, string> {
  const asignadas: Record<string, string> = {}
  if (!(porcentaje > 0) || !elegidas.length) return asignadas
  const video = clips
    .filter(c => c.type !== 'audio' && c.type !== 'graphic')
    .slice()
    .sort((a, b) => a.startSeconds - b.startSeconds)
  if (video.length < 2) return asignadas
  const cortes = video.length - 1
  const cuantas = Math.min(cortes, Math.round((Math.min(100, porcentaje) / 100) * cortes))
  if (cuantas <= 0) return asignadas

  // Sin repetidas en la lista (una repetida haría que dos cortes seguidos llevaran la misma).
  const lista = elegidas.filter((t, i) => t && elegidas.indexOf(t) === i)
  const orden = sentidoDeTransiciones(azar) === 'atras' ? lista.slice().reverse() : lista
  let k = 0
  const siguiente = () => orden[k++ % orden.length]
  for (let n = 0; n < cuantas; n++) {
    const i = Math.min(cortes - 1, Math.floor(((n + 0.5) * cortes) / cuantas))
    asignadas[video[i].id + '->' + video[i + 1].id] = siguiente()
  }
  return asignadas
}
