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
 * de punta a punta y no amontonadas al principio. Las elegidas rotan barajadas, y nunca se
 * repite la misma en dos cortes seguidos mientras haya mas de una.
 *
 * `azar` se inyecta para poder probarlo sin depender de la suerte.
 */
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

  const barajar = (lista: string[]) => {
    const a = [...lista]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  let cola = barajar(elegidas)
  let anterior = ''
  const siguiente = () => {
    if (!cola.length) {
      cola = barajar(elegidas)
      if (cola[0] === anterior && cola.length > 1) {
        const k = Math.floor(azar() * (cola.length - 1)) + 1;
        [cola[0], cola[k]] = [cola[k], cola[0]]
      }
    }
    anterior = cola.shift()!
    return anterior
  }
  for (let n = 0; n < cuantas; n++) {
    const i = Math.min(cortes - 1, Math.floor(((n + 0.5) * cortes) / cuantas))
    asignadas[video[i].id + '->' + video[i + 1].id] = siguiente()
  }
  return asignadas
}
