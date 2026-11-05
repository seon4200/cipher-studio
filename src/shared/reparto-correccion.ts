/**
 * REPARTIR UN TEXTO CORREGIDO SOBRE LOS SEGMENTOS DE WHISPER, SIN MOVER NI UN TIEMPO.
 *
 * Vive en `shared` porque lo usan los dos lados: el proceso principal, al corregir la
 * transcripcion recien salida de Whisper, y la pantalla, cuando el usuario arregla a mano un
 * nombre en el cuadro de texto. Sin esto ultimo su arreglo se quedaria en el texto y no
 * llegaria al gancho, que sale de los segmentos.
 */

// ── 1b · LA CORRECCION, DE VUELTA A LOS SEGMENTOS ──────────────────────────────────────
//
// POR QUE HACE FALTA. La correccion se pide como TEXTO CORRIDO porque segmento a segmento ya
// se midio y no funciona (12 trozos de 14, cada texto corrido de su tiempo). Pero los
// segmentos son los que llevan los tiempos, y de ellos salen tres cosas: el GANCHO que el
// prompt manda conservar literal, el texto de cada escena que lee el director para buscar
// fotos, y los cortes del montaje cuando se usa el audio original. Si la correccion se queda
// solo en el texto corrido, esas tres siguen leyendo lo que Whisper oyo mal.
//
// COMO. Se alinean las PALABRAS de los dos textos. Las que coinciden son ANCLAS: ahi no hay
// nada que decidir. Entre dos anclas queda un HUECO --unas palabras crudas que la correccion
// cambio y las nuevas que las sustituyen-- y esas nuevas van al segmento de las crudas QUE
// REEMPLAZAN, no al del vecino. Eso es lo que hace que «que sus denazaré» -> «Jesús de
// Nazaret» se quede en su segmento en vez de saltar al anterior: medido, con la regla ingenua
// de «hereda del vecino de la izquierda» saltaba en 2 de 5 casos.
//
// MEDIDO sobre los cinco proyectos reales del disco: reparto correcto en 5 de 5, ni un tiempo
// movido y ni una palabra perdida. Y si algo no cuadra devuelve null y los segmentos se quedan
// como estaban: esto es una mejora, y una mejora que se cae no puede romper un proyecto.

type SegmentoTexto = { start?: number; end?: number; text?: string; [k: string]: unknown }

const palabraPlana = (w: string): string => String(w).normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]/g, '')

/**
 * Alineacion LCS EN BANDA. Los dos textos son casi iguales (medido x0,96), asi que dos
 * palabras que se correspondan nunca estan a mas de ANCHO posiciones. Limitar la banda baja el
 * coste de n*m a n*ANCHO y, mas importante, hace imposible emparejar el principio de un texto
 * con el final del otro.
 */
const ANCHO_BANDA = 40

function alinearPalabras (a: string[], b: string[]): Int32Array {
  const n = a.length, m = b.length
  let prev = new Int32Array(m + 2)
  const trazas: Uint8Array[] = []
  for (let i = 1; i <= n; i++) {
    const cur = new Int32Array(m + 2)
    const traza = new Uint8Array(m + 2) // 1 = emparejadas, 2 = sobra la cruda, 3 = sobra la nueva
    const lo = Math.max(1, i - ANCHO_BANDA), hi = Math.min(m, i + ANCHO_BANDA)
    for (let j = lo; j <= hi; j++) {
      if (a[i - 1] === b[j - 1]) { cur[j] = prev[j - 1] + 1; traza[j] = 1 }
      else if (prev[j] >= cur[j - 1]) { cur[j] = prev[j]; traza[j] = 2 }
      else { cur[j] = cur[j - 1]; traza[j] = 3 }
    }
    // Fuera de la banda la fila se queda plana: asi la vuelta atras no se encuentra un cero y
    // cree que ahi no habia nada que emparejar.
    for (let j = hi + 1; j <= m; j++) { cur[j] = cur[hi]; traza[j] = 3 }
    for (let j = 1; j < lo; j++) { cur[j] = prev[j]; traza[j] = 2 }
    trazas.push(traza); prev = cur
  }
  const pareja = new Int32Array(n).fill(-1)
  let i = n, j = m
  while (i > 0 && j > 0) {
    const t = trazas[i - 1][j]
    if (t === 1) { pareja[i - 1] = j - 1; i--; j-- }
    else if (t === 2) i--
    else j--
  }
  return pareja
}

/**
 * Corta el texto corregido y lo reparte sobre los segmentos, SIN MOVER NI UN TIEMPO.
 * Devuelve null si la alineacion no cuadra; entonces los segmentos se quedan crudos.
 */
export function repartirCorreccion (
  segmentos: ReadonlyArray<SegmentoTexto> | undefined,
  textoCorregido: string,
): SegmentoTexto[] | null {
  if (!Array.isArray(segmentos) || !segmentos.length) return null
  const nuevas = String(textoCorregido || '').trim().split(/\s+/).filter(Boolean)
  if (!nuevas.length) return null

  const crudas: string[] = [], deQuien: number[] = []
  segmentos.forEach((s, idx) => {
    for (const w of String(s.text || '').trim().split(/\s+/).filter(Boolean)) {
      crudas.push(w); deQuien.push(idx)
    }
  })
  if (!crudas.length) return null

  const pareja = alinearPalabras(crudas.map(palabraPlana), nuevas.map(palabraPlana))

  // SI LOS DOS TEXTOS NO COMPARTEN CASI TODAS SUS PALABRAS, esto no es una correccion sino
  // otro texto, y repartirlo seria inventarse de donde sale cada frase.
  let ancladas = 0
  for (let k = 0; k < pareja.length; k++) if (pareja[k] >= 0) ancladas++
  if (ancladas / crudas.length < 0.6) return null

  const destino = new Int32Array(nuevas.length).fill(-1)
  for (let k = 0; k < crudas.length; k++) if (pareja[k] >= 0) destino[pareja[k]] = deQuien[k]

  const letras = (idxs: number[]): number =>
    idxs.reduce((a, r) => a + palabraPlana(crudas[r]).length, 0)
  const crudaDe = (nueva: number): number => {
    for (let r = 0; r < pareja.length; r++) if (pareja[r] === nueva) return r
    return -1
  }

  let k = 0
  while (k < nuevas.length) {
    if (destino[k] >= 0) { k++; continue }
    let fin = k
    while (fin < nuevas.length && destino[fin] < 0) fin++
    // Las palabras crudas que caen entre las mismas dos anclas que este hueco: son las que la
    // correccion sustituyo, y su segmento es el que manda.
    let ri = 0, rf = crudas.length
    if (k > 0) { const idx = crudaDe(k - 1); if (idx >= 0) ri = idx + 1 }
    if (fin < nuevas.length) { const idx = crudaDe(fin); if (idx >= 0) rf = idx }
    const delHueco: number[] = []
    for (let r = ri; r < rf; r++) delHueco.push(r)

    if (!delHueco.length) {
      // Palabras añadidas donde no se quito nada: van con la ancla de antes, o con la de
      // despues si el hueco esta al principio del texto.
      const s = k > 0 ? destino[k - 1] : (fin < nuevas.length ? destino[fin] : 0)
      for (let q = k; q < fin; q++) destino[q] = s
    } else {
      // Si las crudas del hueco estaban repartidas entre dos segmentos, las nuevas se parten en
      // la misma proporcion de LETRAS: contar palabras daria saltos demasiado gruesos.
      const total = letras(delHueco) || 1
      let acum = 0, q = k
      for (let p = 0; p < delHueco.length; p++) {
        acum += palabraPlana(crudas[delHueco[p]]).length
        const hasta = p === delHueco.length - 1 ? fin : k + Math.round((acum / total) * (fin - k))
        for (; q < hasta && q < fin; q++) destino[q] = deQuien[delHueco[p]]
      }
      for (; q < fin; q++) destino[q] = deQuien[delHueco[delHueco.length - 1]]
    }
    k = fin
  }

  // Los cortes van SIEMPRE hacia delante: un destino que retrocede partiria un segmento en dos
  // trozos separados dentro del texto.
  for (let q = 0; q < destino.length; q++) if (destino[q] < 0) destino[q] = q > 0 ? destino[q - 1] : 0
  for (let q = 1; q < destino.length; q++) if (destino[q] < destino[q - 1]) destino[q] = destino[q - 1]

  const trozos: string[][] = segmentos.map(() => [])
  for (let q = 0; q < nuevas.length; q++) trozos[destino[q]].push(nuevas[q])

  // ── LOS CONTROLES ──
  // 1 · Ni se pierde ni se duplica ninguna palabra del texto corregido.
  if (trozos.reduce((a, t) => a + t.length, 0) !== nuevas.length) return null
  for (let idx = 0; idx < segmentos.length; idx++) {
    const antes = String(segmentos[idx].text || '').trim().split(/\s+/).filter(Boolean).length
    // 2 · Un segmento que tenia texto no puede quedarse vacio: de ahi salen los huecos en negro.
    if (antes && !trozos[idx].length) return null
    // 3 · Ni engordar o adelgazar de forma absurda: eso seria que la alineacion se perdio y
    //     volco medio texto en una frase.
    if (antes) { const r = trozos[idx].length / antes; if (r < 0.5 || r > 2) return null }
  }

  return segmentos.map((s, idx) => ({ ...s, text: trozos[idx].join(' ') }))
}

/**
 * CUANTAS PALABRAS CAMBIO DE VERDAD UNA CORRECCION.
 *
 * Contar palabra a palabra en su posicion engaña: partir «encambio» en «en cambio» desplaza
 * todo lo que va detras y saldrian decenas de «cambios» por un solo arreglo. Aqui se cuentan
 * las palabras nuevas que NO tienen pareja en el texto de antes. Las mayusculas y la
 * puntuacion no cuentan: no cambian lo que se oye ni lo que se busca.
 */
export function contarCambios (antes: string, despues: string): number {
  const a = String(antes || '').trim().split(/\s+/).filter(Boolean).map(palabraPlana)
  const b = String(despues || '').trim().split(/\s+/).filter(Boolean).map(palabraPlana)
  if (!b.length) return 0
  const pareja = alinearPalabras(a, b)
  const ancladas = new Set<number>()
  for (let k = 0; k < pareja.length; k++) if (pareja[k] >= 0) ancladas.add(pareja[k])
  let cambios = 0
  for (let j = 0; j < b.length; j++) if (!ancladas.has(j) && b[j]) cambios++
  return cambios
}

/** El texto que llevan los segmentos, corrido: para saber si el cuadro de texto y ellos dicen lo mismo. */
export function textoDeSegmentos (segmentos: ReadonlyArray<{ text?: string }> | undefined): string {
  return (segmentos || []).map(s => String(s.text || '')).join(' ').replace(/\s+/g, ' ').trim()
}
