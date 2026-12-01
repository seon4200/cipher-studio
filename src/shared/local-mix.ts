/** Local source allocation. All times are integer frames; no implicit fallback. */
// `motion` es la cuarta fuente: Motion IA. No es una plantilla mas de la
// biblioteca -- trae sus clips YA RENDERIZADOS, uno por escena, igual que
// `visuals`. Lo que la mezcla necesita de cada uno es lo mismo de siempre:
// una ruta, su sha256 y sus fotogramas.
export const MIX_SOURCES = ['original', 'stock', 'visuals', 'motion'] as const
export type MixSource = typeof MIX_SOURCES[number]
export type SourceMix = Record<MixSource, number>
export interface MixScene { id: string; startFrame: number; frames: number }
export interface MixResource {
  id: string
  /** Already validated by the media/catalog adapter, never a catalog-only promise. */
  validated: boolean
  compatible: boolean
  capacityFrames: number
  /** Still images/templates can be reused; finite footage is consumed across scenes. */
  reusable?: boolean
}
export interface MixTrace {
  configuredPercent: number
  initialFrames: number
  availableFrames: number
  usedFrames: number
  redistributedFrames: number
  resourceIds: string[]
}
export interface MixPlacement { source: MixSource; resourceId: string; startFrame: number; frames: number }
export interface MixScenePlan extends MixScene {
  trace: Record<MixSource, MixTrace>
  placements: MixPlacement[]
  pendingFrames: number
  reasons: string[]
}
export interface LocalMixPlan {
  schemaVersion: 1
  fps: number
  mix: SourceMix
  totalFrames: number
  pendingFrames: number
  scenes: MixScenePlan[]
}
export type ResolveMixResources = (scene: MixScene, source: MixSource) => Promise<MixResource[]>

/**
 * Una fuente AUSENTE vale cero.
 *
 * Los proyectos guardados antes de que existiera una fuente traen la mezcla
 * sin ella, y tratar eso como ilegible los rechaza a todos al lanzar. Lo
 * mismo valdra la proxima vez que se añada una.
 */
const parte = (mix: SourceMix, s: MixSource): number => Number(mix?.[s] ?? 0)

export function validateSourceMix(mix: SourceMix): void {
  if (!mix || MIX_SOURCES.some(s => !Number.isFinite(parte(mix, s)) || parte(mix, s) < 0 || parte(mix, s) > 100))
    throw new Error('Los porcentajes deben ser números entre 0 y 100.')
  const sum = MIX_SOURCES.reduce((n, s) => n + parte(mix, s), 0)
  if (Math.abs(sum - 100) > 1e-8) throw new Error('La mezcla suma ' + sum + ' %. Debe sumar 100 %.')
}

/** Largest remainder; stable tie order. A zero weight always receives zero. */
function apportion(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (!sum) return weights.map(() => 0)
  const exact = weights.map(w => total * w / sum)
  const result = exact.map(Math.floor)
  const order = weights.map((w, i) => ({ i, w, rest: exact[i] - result[i] }))
    .filter(x => x.w > 0).sort((a, b) => b.rest - a.rest || a.i - b.i)
  let remaining = total - result.reduce((a, b) => a + b, 0)
  for (let i = 0; remaining > 0; i++, remaining--) result[order[i % order.length].i]++
  return result
}

/**
 * EL TROZO MAS CORTO QUE SE LE PUEDE DAR A UNA FUENTE DENTRO DE UNA ESCENA.
 *
 * Dos segundos. Por debajo, el clip pasa tan rapido que no se lee, y el usuario lo señalo
 * mirando el montaje: "los visuales estan muy cortos, apenas 1,5 segundos o un segundo".
 */
const MIN_PLACEMENT_FRAMES = 60

/**
 * UNA FRASE ENTERA VA A UNA SOLA FUENTE, SALVO QUE SEA LARGUISIMA.
 *
 * Antes se repartia cada frase entre las tres fuentes segun los porcentajes siempre que cada trozo
 * llegara a dos segundos, y los trozos se colocaban en un orden FIJO: original, stock, visuales.
 * Medido en un video real de 27 escenas (Sahara/Amazonas): 10 escenas con mas de una fuente dentro
 * de la MISMA frase, y las 10 en el mismo orden sin excepcion -- original -> visual (8) u original ->
 * stock -> visual (2) --, decidido por una lista y no por el sentido. El original se cortaba a los
 * 2,5 s en mitad de su animacion para dar paso a un stock o a una plantilla. Cada frase queda con
 * dos o tres "personalidades" visuales, y eso es lo que se siente como un montaje mal logrado.
 *
 * Un video de referencia que gusta -- una plantilla por frase, siempre del mismo estilo -- hace lo
 * contrario: una frase, una idea visual. Los porcentajes se cumplen igual REPARTIENDO FRASES entre
 * fuentes (con 27 escenas el error es de unos pocos puntos); solo una frase tan larga que cada
 * trozo llegue a SEIS segundos se parte, que es lo unico que permite respetar la mezcla en un
 * video de una sola escena larga.
 */
const MIN_SPLIT_FRAMES = 180

/**
 * CUANTO SE PENALIZA A LA FUENTE QUE ACABA DE SALIR.
 *
 * Cuando una escena va ENTERA a una fuente, se elige por urgencia -- cuota pendiente dividida
 * entre el material que le queda de aqui al final --, y esa regla no mira que se puso en la
 * escena anterior. MEDIDO en un montaje real de John (35 escenas, mezcla 25/45/30): rachas de
 * hasta CUATRO escenas seguidas de la misma fuente, y solo 21 cambios en 34 transiciones. En
 * pantalla se ve como bloques de un color pegados, y lo que John pedia era variedad.
 *
 * La urgencia sigue mandando: esto solo baja un 20% a la que acaba de usarse, asi que decide
 * cuando dos fuentes estan cerca y NO cuando una de verdad necesita la escena. Una fuente
 * escasa con mucha cuota pendiente -- el stock -- sigue llevandose las escenas donde hay
 * material, que es lo que la subio del 10,6% al 46%.
 */
const PENALIZA_REPETIR = 0.9

/**
 * TOPE DURO A LAS RACHAS: EL MINIMO DE ESCENAS SEGUIDAS QUE SE LE CONSIENTEN A CUALQUIER FUENTE.
 *
 * Es el suelo del cupo que calcula `cupoDeEscenas` -- una fuente que pide poco se queda en este
 * uno, una que pide mucho sube --, y es DURO: cuando se alcanza, la fuente repetida sale de la
 * eleccion en vez de competir con una urgencia rebajada.
 *
 * `PENALIZA_REPETIR` sola no basta, y esta medido. En el montaje de 37 escenas de John la
 * urgencia del stock era VARIAS VECES la de visuales, asi que restarle un 10 % no le quitaba el
 * turno: salian rachas de cinco -- la secuencia empezaba "S5" y mas adelante traia "V5" --, que
 * es justo el "muchos clips de stock juntos, muchos de visuales juntos" del que se quejaba.
 *
 * Y NINGUNA ERA INEVITABLE: de las 15 repeticiones de aquel montaje, las 15 tenian otra fuente
 * con material para la escena ENTERA. No era el precio de los porcentajes, era que la regla no
 * miraba la alternativa.
 *
 * PERO ROMPERLAS TODAS NO ES GRATIS: a una fuente ESCASA -- el stock, que solo tiene material
 * en algunas escenas -- quitarle una donde si lo hay es quitarle cuota que no recuperara
 * despues. Por eso el tope solo aparta a la fuente repetida CUANDO NO VA APURADA, es decir
 * cuando le sobra material de aqui al final para cumplir su parte (`urgencia` < 1, el mismo
 * criterio que ya decide si una escena se reparte en planos). Asi se rompen las rachas que no
 * cuestan nada y se respetan las que pagaria la mezcla.
 *
 * MEDIDO sobre los 31 montajes guardados de John: la racha maxima mejora en 8 y NO empeora en
 * ninguno, las repeticiones mejoran en 12 y no empeoran en ninguno, ningun montaje queda con
 * cuadros sin cubrir, y el reparto final no se desvia de lo pedido mas de 3 puntos por fuente.
 */
const TOPE_RACHA_ESCENAS = 1

/**
 * EL CUPO DE CADA FUENTE: UNA FUENTE QUE PIDE MUCHO NO PUEDE ALTERNAR, Y ES ARITMETICA.
 *
 * Con tres fuentes, alternar de una en una le da a cada una un tercio del video: 33 %. Una que
 * pida 46 % NO PUEDE salir de una en una -- no hay escenas suficientes --, tiene que salir dos
 * veces seguidas cada tanto. MEDIDO: aplicar el tope de uno a ciegas en un montaje con stock
 * al 46 % lo bajaba a 40 %, cinco puntos, porque la regla le quitaba el turno justo donde lo
 * necesitaba.
 *
 * Asi que el cupo de escenas seguidas sale de lo que la fuente PIDE y de entre cuantas se
 * reparte: `porcentaje x fuentes vivas`, redondeado hacia arriba, nunca menos de
 * `TOPE_RACHA_ESCENAS`. Con tres fuentes: 20 % -> 1, 33 % -> 1, 46 % -> 2, 70 % -> 3. Asi la
 * mezcla se respeta POR CONSTRUCCION en vez de pagarse con desvio, y la fuente que pide poco
 * sigue sin derecho a encadenar.
 */
const cupoDeEscenas = (porcentaje: number, vivas: number) =>
  Math.max(TOPE_RACHA_ESCENAS, Math.ceil((porcentaje / 100) * Math.max(1, vivas)))

/**
 * EL TECHO DE UN PLANO EN PANTALLA: 3 SEGUNDOS (antes 3,5).
 *
 * `mix-project.ts` ya parte en bloques de 3,5 s lo que se DIBUJA en la pista, pero eso es solo
 * la pista: si la escena entera la cubre un unico recurso, los tres bloques son el MISMO video
 * corriendo seguido. MEDIDO en un montaje real de John (35 escenas): 17 trozos pasaban de
 * 3,5 s -- habia de 4, 5, 6 y 8 -- y `rachas del mismo recurso: 0` confirmo que no eran planos
 * repetidos, sino trozos largos cortados a ojo. En sus palabras: "muestra 6 u 8 segundos
 * seguidos de un mismo video y la regla no se respeta".
 */
const TECHO_PLANO_FRAMES = 90

/**
 * EL TECHO AHORA ES 3,0 s (antes 3,5 s). Para poder cumplirlo, una escena de 3,2 a 4 s se parte en dos planos de 1,6 a 2 s:
 * solo al PARTIR se baja del mínimo de 2 s hasta 1,5 s (decisión de John, 01-12-2026). El resto del montaje sigue con 2 s.
 */
const MIN_PLANO_PARTIDO_FRAMES = 45

export async function planLocalMix(
  scenes: MixScene[], mix: SourceMix, resolve: ResolveMixResources, fps = 30,
): Promise<LocalMixPlan> {
  validateSourceMix(mix)
  // ── LA MEZCLA SE NORMALIZA ANTES DE USARLA ────────────────────────────────
  //
  // Una fuente ausente valia cero para validar, pero seguia ausente para todo
  // lo demas: su traza salia con `configuredPercent: undefined`, y eso NO
  // sobrevive a guardar y volver a leer el plan -- `JSON.stringify` borra las
  // claves indefinidas y el plan leido deja de ser igual al guardado. Aqui se
  // rellena a cero una vez, y a partir de este punto todas las fuentes son un
  // numero.
  mix = Object.fromEntries(MIX_SOURCES.map(s2 => [s2, Number(mix?.[s2] ?? 0)])) as SourceMix
  if (!Number.isInteger(fps) || fps <= 0 || !scenes.length) throw new Error('FPS o escenas inválidos.')
  let cursor = 0
  const ids = new Set<string>()
  for (const scene of scenes) {
    if (!scene.id || ids.has(scene.id) || scene.startFrame !== cursor ||
      !Number.isSafeInteger(scene.frames) || scene.frames <= 0)
      throw new Error('Las escenas deben tener IDs únicos y tiempos contiguos en cuadros.')
    ids.add(scene.id)
    cursor += scene.frames
  }
  const totalFrames = cursor
  const remainingQuotas = apportion(totalFrames, MIX_SOURCES.map(s => mix[s]))
  const output: MixScenePlan[] = []
  const consumed = new Map<string, number>()
  /** La fuente que se ve al FINAL de la escena anterior, para no encadenar rachas. */
  let fuenteAnterior: MixSource | null = null
  /** Cuantas escenas seguidas termina llevandose `fuenteAnterior` (ver TOPE_RACHA_ESCENAS). */
  let rachaDeEscenas = 0
  // ── PASADA PREVIA: QUE HAY EN CADA ESCENA, ANTES DE REPARTIR NINGUNA ────────────────────
  //
  // Repartir escena a escena sin saber que viene despues da mal con una fuente ESCASA. Medido
  // con la disponibilidad real de un video de 49 escenas -- stock en 18 de ellas, 38,7 % del
  // video -- y una mezcla pedida de 27/31/42: las primeras escenas con stock se las llevaba
  // Visuales, que en ese momento tenia mas cuota pendiente, y cuando el stock por fin ganaba ya
  // quedaban pocas. Salio 10,9 % de stock cuando habia material para 31 %.
  //
  // Se consulta UNA vez cada escena y fuente -- las mismas llamadas de antes, en otro orden --,
  // se guarda, y de ahi sale cuanto material le queda a cada fuente de aqui al final.
  const candidatosPorEscena: Array<Record<MixSource, MixResource[]>> = []
  const validos = (candidatos: MixResource[]) => {
    const visto = new Set<string>()
    return candidatos.filter(r => {
      if (!r.id || visto.has(r.id) || !r.validated || !r.compatible ||
          !Number.isSafeInteger(r.capacityFrames) || r.capacityFrames <= 0) return false
      visto.add(r.id)
      return true
    })
  }
  for (const scene of scenes) {
    const porFuente = {} as Record<MixSource, MixResource[]>
    for (const source of MIX_SOURCES)
      porFuente[source] = mix[source] > 0 ? await resolve(scene, source) : []
    candidatosPorEscena.push(porFuente)
  }
  // restoDisponible[i][fuente]: cuadros que esa fuente puede dar desde la escena i hasta el final.
  const restoDisponible: Array<Record<MixSource, number>> = scenes.map(
    () => Object.fromEntries(MIX_SOURCES.map(x => [x, 0])) as Record<MixSource, number>)
  for (let i = scenes.length - 1; i >= 0; i--)
    for (const src of MIX_SOURCES) {
      const aqui = Math.min(scenes[i].frames, validos(candidatosPorEscena[i][src]).reduce((n, r) => n + r.capacityFrames, 0))
      restoDisponible[i][src] = aqui + (i + 1 < scenes.length ? restoDisponible[i + 1][src] : 0)
    }

  for (let indice = 0; indice < scenes.length; indice++) {
    const scene = scenes[indice]
    // ── PRIMERO SE MIRA QUE HAY EN ESTA ESCENA, DESPUES SE REPARTE ───────────────────────
    //
    // Antes se repartia y luego se consultaba la disponibilidad, asi que el reparto no sabia si
    // una fuente tenia material en la escena. Se reordena: es el mismo trabajo, en otro orden.
    // El stock se inspecciona primero; las fuentes excluidas no se consultan nunca.
    const resources = {} as Record<MixSource, MixResource[]>
    const disponible = {} as Record<MixSource, number>
    for (const source of MIX_SOURCES) {
      resources[source] = validos(candidatosPorEscena[indice][source]).map(r => ({ ...r, capacityFrames: r.reusable ? r.capacityFrames
        : Math.max(0, r.capacityFrames - (consumed.get(source + ':' + r.id) || 0)) }))
      disponible[source] = Math.min(scene.frames, resources[source].reduce((n, r) => n + r.capacityFrames, 0))
    }

    // Allocate from remaining global quotas: rounding cannot drift across scenes.
    //
    // LA CUOTA PENDIENTE SE DESCUENTA POR LO USADO, NO POR LO ASIGNADO (ver mas abajo). Puede
    // quedar negativa si una fuente recibio cuadros por redistribucion, y `apportion` no tolera
    // pesos negativos: se acotan a cero. Si todas estan agotadas -- el redondeo del final -- se
    // reparte segun la mezcla pedida.
    //
    // Y UNA FUENTE SIN MATERIAL EN ESTA ESCENA NO ENTRA EN EL REPARTO: su peso es cero. Antes
    // se le asignaba su parte, no se podia colocar, y pasaba a las demas como "redistribucion".
    const pendientes = remainingQuotas.map((q, i) => disponible[MIX_SOURCES[i]] > 0 ? Math.max(0, q) : 0)
    const respaldo = MIX_SOURCES.map(x => disponible[x] > 0 ? mix[x] : 0)
    let initial = apportion(scene.frames, pendientes.some(q => q > 0) ? pendientes : respaldo)
    //
    // PERO NO SE PARTE UNA ESCENA SI EL TROZO SALE DIMINUTO.
    //
    // Repartir cada escena segun los porcentajes es correcto cuando la escena es larga: con
    // una sola de 100 segundos al 30/70 salen 30s y 70s, y partir es la unica forma de
    // respetar la mezcla. Pero con escenas de 2 a 4 segundos -- que es lo que entrega la
    // transcripcion -- un 80/20 deja una esquirla del 20%:
    //
    //   escena de 2,53s -> stock 2,03s + visuales 0,50s
    //   escena de 2,13s -> stock 1,70s + visuales 0,43s
    //
    // Medido sobre un proyecto real de 110 escenas: 100 se partian en dos, y el montaje salia
    // con 132 clips de menos de 2 segundos y 80 de menos de uno. En el timeline pasan tan
    // rapido que no se leen.
    //
    // Cuando un trozo no llega al minimo, la escena entera va a UNA fuente: la que mas cuota
    // tiene pendiente ENTRE LAS QUE TIENEN MATERIAL para toda la escena. Antes se elegia solo
    // por cuota, asi que podia ganar el stock en una escena donde no habia ni un clip.
    /** El orden de los planos dentro de la escena, cuando se reparte en varios (ver abajo). */
    let ordenDeLaEscena: Array<{ source: MixSource; frames: number }> | null = null
    const hayEsquirla = initial.some(n => n > 0 && n < MIN_SPLIT_FRAMES)
    if (hayEsquirla) {
      const indices = MIX_SOURCES.map((_, i) => i)
      const conTodo = indices.filter(i => disponible[MIX_SOURCES[i]] >= scene.frames)
      const conAlgo = indices.filter(i => disponible[MIX_SOURCES[i]] > 0)
      const entre = conTodo.length ? conTodo : conAlgo.length ? conAlgo : indices
      // URGENCIA = cuota pendiente / material que le queda de aqui al final. Una fuente con
      // poco material y mucha cuota -- el stock -- tiene que quedarse con CADA escena donde lo
      // hay, o no llegara a su cuota; una con mucho material -- visuales, que vale para todas --
      // puede esperar. Elegir solo por cuota hacia justo lo contrario.
      const urgencia = (i: number) => Math.max(0, remainingQuotas[i]) / Math.max(1, restoDisponible[indice][MIX_SOURCES[i]])
      // La que acaba de salir pide un poco mas para repetir: asi se rompen las rachas sin
      // quitarle la escena a quien de verdad la necesita (ver PENALIZA_REPETIR).
      const urgenciaSinRacha = (i: number) =>
        urgencia(i) * (MIX_SOURCES[i] === fuenteAnterior ? PENALIZA_REPETIR : 1)
      // EL TOPE DURO (ver TOPE_RACHA_ESCENAS). Cuando la fuente repetida ya lleva su cupo de
      // escenas seguidas y NO va apurada, se la aparta de la eleccion y la escena va a otra que
      // tenga material para cubrirla ENTERA -- entrar con material parcial solo dejaria un
      // hueco. Si no hay ninguna asi, no se fuerza nada y vuelve a competir con todas.
      const apuradaLa = (f: MixSource) => urgencia(MIX_SOURCES.indexOf(f)) >= 1
      // El cupo se mide contra las fuentes que PIDEN algo, no contra las tres a secas: en una
      // mezcla de dos, alternar da la mitad a cada una y el cupo tiene que saberlo.
      const vivas = MIX_SOURCES.filter(f => mix[f] > 0).length
      const topeAlcanzado = fuenteAnterior !== null
        && rachaDeEscenas >= cupoDeEscenas(mix[fuenteAnterior], vivas)
        && !apuradaLa(fuenteAnterior)
      // QUIEN ENTRA tiene que poder cubrir la escena ENTERA: con material parcial solo dejaria
      // un hueco. Si no hay ninguna asi, no se fuerza nada y vuelve a competir con todas.
      const relevos = topeAlcanzado
        ? entre.filter(i => MIX_SOURCES[i] !== fuenteAnterior && disponible[MIX_SOURCES[i]] >= scene.frames)
        : []
      // `entre` NO se toca: el reparto en planos de mas abajo sigue contando con todas las
      // fuentes que tienen material. El tope decide quien se lleva la escena, no quien existe.
      const candidatas = relevos.length ? relevos : entre
      const mejor = candidatas.reduce((a, b) => {
        const ua = urgenciaSinRacha(a), ub = urgenciaSinRacha(b)
        return ub > ua || (ub === ua && remainingQuotas[b] > remainingQuotas[a]) ? b : a
      })
      initial = remainingQuotas.map((_, i) => i === mejor ? scene.frames : 0)
      // ── UNA ESCENA LARGA SE REPARTE EN PLANOS, NO SE DA ENTERA A UNA FUENTE ────────────
      //
      // Darla entera es lo correcto con dos o tres segundos: repartirla dejaria esquirlas que
      // no se leen. Pero con ocho segundos significa OCHO SEGUNDOS DEL MISMO PLANO, que es lo
      // que John veia en pantalla.
      //
      // CUANTOS PLANOS: los que hagan falta para que ninguno pase del techo (3,5 s), sin bajar
      // del minimo (2 s). Una escena de 8 s salen tres de 2,67; una de 4 s, dos de 2; una de
      // 3 s se queda entera como hasta ahora.
      //
      // QUIEN SE LLEVA CADA PLANO: se reparten por CUOTA PENDIENTE, no a partes iguales. Es la
      // diferencia que hace que esto no rompa la mezcla: repartir a partes iguales entre las
      // fuentes presentes hundia el stock del 41% al 30% pedido 45, porque solo tiene material
      // en 16 de las 35 escenas y necesita quedarse la mayor parte de aquellas donde lo hay.
      // Asi, una escena de 8 s con el stock muy pendiente puede salir stock-visuales-stock.
      //
      // Y SE INTERCALAN: dos planos seguidos de la misma fuente serian otra vez el mismo video
      // corriendo, asi que se ordenan alternando y la repetida queda separada.
      const planosTecho = Math.min(Math.ceil(scene.frames / TECHO_PLANO_FRAMES),
        Math.floor(scene.frames / MIN_PLANO_PARTIDO_FRAMES))
      // PERO NO SE REPARTE SI LA FUENTE QUE GANA VA APURADA.
      //
      // `urgencia` es cuota pendiente dividida entre el material que le queda de aqui al final.
      // Cuando llega a 1, esa fuente necesita TODO lo que le queda para cumplir su parte de la
      // mezcla -- es el caso del stock, que solo tiene material en algunas escenas --, y
      // cederle planos a otra le impide llegar. Ahi manda la mezcla: la escena va entera.
      //
      // Lo cubre `tests/local-mix.cjs`: "una fuente escasa se queda con cada escena donde hay
      // material y llega a su cuota", que es el arreglo que subio el stock del 10,6% al 31%.
      const apurada = urgencia(mejor) >= 1
      // ── NUNCA MAS PLANOS QUE CLIPS DISTINTOS ──────────────────────────────────────────────
      //
      // `disponible` cuenta CUADROS, y un recurso reutilizable -- una plantilla, un clip de
      // Motion -- declara capacidad para la escena ENTERA. Dividir cuadros entre el trozo decia
      // "tres planos" donde hay UN clip, y el bucle que coloca no tiene de donde sacar otro:
      // `yaEnLaEscena` solo PREFIERE los que no han salido, asi que vuelve a poner el mismo.
      //
      // MEDIDO en el video del 02-11-2026, escenas 7 y 8 -- 11 s, 4 planos, 3 clips distintos:
      //
      //     R27 -> stock -> R27 -> M06        M14 -> stock -> M14 -> R76
      //
      // La escena 2 del mismo video tenia 4 clips para sus 4 planos y no repitio ninguno, que
      // es la prueba de que el fallo es la cuenta y no el reparto.
      //
      // El reparto de UNA SOLA fuente ya se guarda de esto -- ver `distintos` mas abajo y la
      // prueba "con UN solo clip no se parte" --; a este se le olvido, y esa prueba no lo pilla
      // porque usa `stock: 100`, que con una sola fuente viva no entra aqui.
      //
      // CON 3 CLIPS PARA 4 PLANOS SE CORTAN TRES, de 3,67 s. Pasarse 0,17 s del techo es mejor
      // que ver el mismo clip dos veces en once segundos.
      const trozoMin = Math.floor(scene.frames / Math.max(1, planosTecho))
      const distintosDe = (i: number) =>
        resources[MIX_SOURCES[i]].filter(r => r.capacityFrames >= trozoMin).length
      const planos = Math.min(planosTecho, entre.reduce((n, i) => n + distintosDe(i), 0))
      if (planos >= 2 && entre.length >= 2 && !apurada) {
        const trozos = apportion(scene.frames, new Array(planos).fill(1))
        // Cuantos planos le tocan a cada fuente, segun lo que le queda por colocar. La que mas
        // urgencia tiene se lleva mas planos; una sin cuota pendiente no entra.
        const pesos = entre.map(i => Math.max(1, Math.round(urgenciaSinRacha(i) * 1000)))
        const cuantos = apportion(planos, pesos)
        // EL TOPE POR FUENTE SE QUEDA EN CUADROS, A PROPOSITO.
        //
        // Contarlo tambien en clips distintos aqui parecia lo coherente, y rompe la mezcla: con
        // `stock: 90` y UN solo clip, el stock pasa de dos planos a uno y la escena le da el
        // 33 % donde se pedia el 90 %. Lo cubre la prueba "los planos de una escena NO se
        // agrupan por fuente", y es la decision vieja del motor -- repetir un clip separado es
        // aceptable cuando es la UNICA forma de cumplir la mezcla.
        //
        // El tope del TOTAL (`planos`, arriba) ya quita el duplicado donde era gratuito: con
        // 32/34/34 y un clip por fuente, cuatro planos pasan a tres y a cada una le toca uno.
        const reparto = entre.map((i, k) => {
          const cabe = Math.floor(disponible[MIX_SOURCES[i]] / Math.max(1, trozos[0]))
          return { indice: i, planos: Math.min(cuantos[k], cabe) }
        }).filter(x => x.planos > 0)
        // NINGUNA FUENTE SE LLEVA TODOS LOS PLANOS DE LA ESCENA.
        //
        // Con una mezcla muy cargada hacia un lado, el reparto por cuota se los daba todos a la
        // misma, y entonces los planos salen seguidos y del mismo recurso: exactamente el bloque
        // de ocho segundos que esto venia a romper. Se le cede UNO a la siguiente con material.
        const dominante = reparto.find(x => x.planos === planos)
        if (dominante && reparto.length === 1) {
          // Un clip SUYO que cubra el plano, no la suma de sus cuadros: `disponible` sumaba dos
          // clips de medio trozo y daba por bueno un plano que ninguno de los dos puede llenar.
          const otra = entre.find(i => i !== dominante.indice && distintosDe(i) >= 1)
          if (otra !== undefined) { dominante.planos -= 1; reparto.push({ indice: otra, planos: 1 }) }
        }
        const asignados = reparto.reduce((n, x) => n + x.planos, 0)
        if (reparto.length >= 2 && asignados === planos) {
          // INTERCALADO: de mas planos a menos, repartiendo por rondas, de modo que la fuente
          // con dos planos no los reciba seguidos.
          const cola = [...reparto].sort((a, b) => b.planos - a.planos)
          const orden: number[] = []
          const quedan = cola.map(x => x.planos)
          while (orden.length < planos) {
            let puesto = false
            for (let k = 0; k < cola.length; k++) {
              if (!quedan[k]) continue
              if (orden.length && orden[orden.length - 1] === cola[k].indice && quedan.some((n, j) => n > 0 && j !== k)) continue
              orden.push(cola[k].indice); quedan[k]--; puesto = true
              break
            }
            if (!puesto) break
          }
          if (orden.length === planos) {
            initial = remainingQuotas.map(() => 0)
            orden.forEach((i, k) => { initial[i] += trozos[k] })
            ordenDeLaEscena = orden.map((i, k) => ({ source: MIX_SOURCES[i], frames: trozos[k] }))
          }
        }
      }
    }
    // ── Y SI LA ESCENA SIGUE YENDO ENTERA: SE PARTE EN PLANOS DE LA MISMA FUENTE ───────────
    //
    // El reparto de arriba necesita DOS FUENTES, y hay tres casos muy normales en que no las hay:
    // que solo una tenga material en la escena, que la que gana vaya apurada y no pueda ceder
    // planos, o que la mezcla este tan cargada hacia un lado que no haya ni esquirla que repartir.
    // En los tres, la escena iba entera a un UNICO recurso, y una escena de seis segundos son
    // SEIS SEGUNDOS DEL MISMO PLANO: la queja con la que empezo todo esto.
    //
    // Pero muchas veces hay material para evitarlo y se estaba tirando. MEDIDO en el montaje del
    // 23-10-2026: las escenas 8 (5,2 s), 9 (5,4 s) y 15 (6,1 s) tenian DOS clips de stock cada
    // una -- el buscador trae dos planos para toda escena de 4 s o mas -- y usaron UNO. Eran
    // 16,7 s de los 40,9 s que pasaban del techo, con el segundo clip ya en disco.
    //
    // PARTIR AQUI NO CUESTA CUOTA: los planos son de la MISMA fuente, asi que el reparto final no
    // se mueve ni un cuadro. Y el bucle que coloca ya prefiere los recursos que no han salido en
    // esta escena (ver `yaEnLaEscena`), asi que cada plano se lleva un clip distinto solo.
    //
    // CON UN SOLO CLIP NO SE PARTE: los dos trozos serian el mismo video otra vez, que es
    // exactamente lo que esto viene a evitar.
    if (!ordenDeLaEscena) {
      const seLoLlevaTodo = initial.findIndex(n => n === scene.frames)
      const planos = Math.min(Math.ceil(scene.frames / TECHO_PLANO_FRAMES),
        Math.floor(scene.frames / MIN_PLANO_PARTIDO_FRAMES))
      if (seLoLlevaTodo >= 0 && planos >= 2) {
        const fuente = MIX_SOURCES[seLoLlevaTodo]
        const cabenEnUno = Math.floor(scene.frames / planos)
        const distintos = resources[fuente].filter(r => r.capacityFrames >= cabenEnUno).length
        const cuantos = Math.min(planos, distintos)
        if (cuantos >= 2) {
          const trozos = apportion(scene.frames, new Array(cuantos).fill(1))
          ordenDeLaEscena = trozos.map(f => ({ source: fuente, frames: f }))
        }
      }
    }
    const trace = {} as Record<MixSource, MixTrace>
    for (const source of MIX_SOURCES) {
      const availableFrames = disponible[source]
      const initialFrames = initial[MIX_SOURCES.indexOf(source)]
      trace[source] = {
        configuredPercent: mix[source], initialFrames, availableFrames,
        usedFrames: Math.min(initialFrames, availableFrames), redistributedFrames: 0, resourceIds: [],
      }
    }
    const reasons: string[] = []
    // ── EL DEFICIT DE CUALQUIER FUENTE SE REPARTE, no solo el del stock ────────────────────
    //
    // Antes solo se redistribuia lo que el stock no podia dar. Valia mientras el reparto le
    // asignaba una parte a cada fuente CON O SIN material; ahora una fuente sin material en la
    // escena pesa cero y no recibe nada, asi que el unico deficit posible es el de una fuente
    // con material PARCIAL -- por ejemplo, Original con 650 cuadros de 1.000 asignados -- y ese
    // sobrante tambien tiene que ir a alguien. Lo cubre `tests/local-mix.cjs`: "capacity
    // exhaustion redistributes remaining shortage".
    let shortage = 0
    for (const src of MIX_SOURCES) {
      const falta = trace[src].initialFrames - trace[src].usedFrames
      if (falta > 0) { shortage += falta; reasons.push(src + ' insuficiente: ' + falta + ' cuadros.') }
    }
    while (shortage > 0) {
      const eligible = MIX_SOURCES
        .filter(s => mix[s] > 0 && trace[s].availableFrames > trace[s].usedFrames)
      if (!eligible.length) break
      const additions = apportion(shortage, eligible.map(s => mix[s]))
      let added = 0
      eligible.forEach((s, i) => {
        const amount = Math.min(additions[i], trace[s].availableFrames - trace[s].usedFrames)
        trace[s].usedFrames += amount
        trace[s].redistributedFrames += amount
        added += amount
        if (amount) reasons.push('Reasignados a ' + s + ': ' + amount + ' cuadros por capacidad compatible.')
      })
      if (!added) break
      shortage -= added
    }
    // LOS RESTOS SE FUNDEN ANTES DE REPARTIR ENTRE RECURSOS.
    //
    // La redistribucion por falta de capacidad puede dejar un sobrante de UN cuadro, y salia
    // como clip propio: medido, escenas con `visuals 0,03s`. Nadie ve tres centesimas; lo que
    // se ve es un parpadeo que parece un fallo del montaje.
    //
    // Se mueve sobre `usedFrames`, no sobre los placements ya armados, porque aqui se conoce
    // `availableFrames` -- la capacidad real de la fuente -- y sumarle cuadros a un recurso que
    // no los tiene hace estallar el montaje con "La fuente no cubre su intervalo asignado".
    const conUso = MIX_SOURCES.filter(x => trace[x].usedFrames > 0)
    if (conUso.length > 1) {
      const mayor = conUso.reduce((a, b) => (trace[b].usedFrames > trace[a].usedFrames ? b : a))
      for (const x of conUso) {
        if (x === mayor || trace[x].usedFrames >= MIN_PLACEMENT_FRAMES) continue
        const hueco = trace[mayor].availableFrames - trace[mayor].usedFrames
        const mueve = Math.min(trace[x].usedFrames, hueco)
        if (mueve > 0) {
          trace[x].usedFrames -= mueve
          trace[mayor].usedFrames += mueve
          reasons.push('Resto de ' + mueve + ' cuadros fundido en ' + mayor + ' para no dejar un clip diminuto.')
          if (trace[x].usedFrames === 0) continue
        }
        // SI EL MAYOR NO PUEDE ABSORBERLO, SE VA POR EL OTRO LADO: la escena entera a quien
        // si pueda con ella. Medido: el stock cubria 74 de 75 cuadros y no le cabia el 75,
        // asi que quedaba un clip de visuales de UN cuadro -- 0,03s -- en la pantalla.
        const entera = MIX_SOURCES.find(y => trace[y].availableFrames >= scene.frames)
        if (!entera) continue
        for (const y of MIX_SOURCES) trace[y].usedFrames = y === entera ? scene.frames : 0
        reasons.push('Escena entera a ' + entera + ': el reparto dejaba un clip de ' +
          trace[x].usedFrames + ' cuadros que nadie podia absorber.')
        break
      }
    }
    // ── LA CUOTA SE DESCUENTA POR LO USADO, NO POR LO ASIGNADO ─────────────────────────────
    //
    // Se descontaba `initial` al empezar la escena. Si el stock tenia asignados 46 cuadros y no
    // habia ni un clip, esos 46 salian igualmente de su cuota -- y de ahi pasaban a Original y
    // Visuales SIN descontarseles a ellos. Medido sobre un video real de 49 escenas:
    //
    //   cuota de stock pedida                 3.012 cuadros
    //   gastada en escenas SIN stock          1.958   (el 65 %)
    //   stock realmente colocado              1.054   (10,6 % del video, no el 31 % pedido)
    //   redistribuido: original 767, visuales 1.191 -- que no lo descontaron, siguieron
    //                  pareciendo "con cuota pendiente" y se llevaron las escenas siguientes
    //
    // Resultado: Visuales 54,5 % cuando se pidio 42 %. Reproducido offline con el planificador
    // y la disponibilidad real: 34,8 / 10,6 / 54,5, identico al video.
    //
    // Ahora se descuenta lo que de verdad se coloco, ya con la redistribucion y la fusion de
    // restos aplicadas. Lo que una fuente no pudo dar en una escena sigue pendiente para la
    // siguiente donde si tenga material.
    MIX_SOURCES.forEach((src, i) => { remainingQuotas[i] -= trace[src].usedFrames })
    const placements: MixPlacement[] = []
    let position = scene.startFrame
    // Cuando la escena se repartio en varios planos, se colocan EN SU ORDEN -- intercalados --
    // y no agrupados por fuente, que es lo que volveria a juntar dos planos de la misma.
    const porColocar: Array<{ source: MixSource; frames: number }> = ordenDeLaEscena
      && ordenDeLaEscena.every(x => trace[x.source].usedFrames > 0)
      ? ordenDeLaEscena
      : MIX_SOURCES.map(source => ({ source, frames: trace[source].usedFrames }))
    // Los recursos ya colocados EN ESTA ESCENA: dos planos de la misma fuente deben venir de
    // clips distintos cuando los haya, o serian el mismo video otra vez.
    const yaEnLaEscena = new Set<string>()
    for (const { source, frames: cuota } of porColocar) {
      let needed = cuota
      const disponiblesAqui = [
        ...resources[source].filter(r => !yaEnLaEscena.has(source + ':' + r.id)),
        ...resources[source].filter(r => yaEnLaEscena.has(source + ':' + r.id)),
      ]
      for (const resource of disponiblesAqui) {
        const frames = Math.min(needed, resource.capacityFrames)
        if (!needed) break
        if (!frames) continue
        yaEnLaEscena.add(source + ':' + resource.id)
        placements.push({ source, resourceId: resource.id, startFrame: position, frames })
        trace[source].resourceIds.push(resource.id)
        if (!resource.reusable) {
          const key = source + ':' + resource.id
          consumed.set(key, (consumed.get(key) || 0) + frames)
        }
        position += frames
        needed -= frames
      }
    }
    const pendingFrames = scene.frames - (position - scene.startFrame)
    if (pendingFrames) reasons.push('Cobertura pendiente: ' + pendingFrames + ' cuadros; no se usan fuentes excluidas.')
    // LA QUE SE VE AL FINAL, no la que mas cuadros se llevo.
    //
    // Antes se penalizaba a la fuente con mas cuadros en la escena. Con la escena repartida en
    // planos intercalados eso puede ser la PRIMERA: en un visuales-stock la que mas tiene es
    // visuales, pero lo que encadena bloques en pantalla es el ultimo plano de esta escena
    // contra el primero de la siguiente, que ahi es stock. Se mira el ultimo colocado --
    // `placements` va en orden de pantalla -- y de paso se lleva la cuenta de la racha.
    const ultimaEnPantalla = placements.length ? placements[placements.length - 1].source : null
    if (ultimaEnPantalla) {
      rachaDeEscenas = ultimaEnPantalla === fuenteAnterior ? rachaDeEscenas + 1 : 1
      fuenteAnterior = ultimaEnPantalla
    }
    output.push({ ...scene, trace, placements, pendingFrames, reasons })
  }
  return {
    schemaVersion: 1, fps, mix: { ...mix }, totalFrames,
    pendingFrames: output.reduce((n, s) => n + s.pendingFrames, 0), scenes: output,
  }
}

/**
 * EL IDENTIFICADOR DE UNA ESCENA, CALCULADO IGUAL EN TODAS PARTES.
 *
 * Habia dos reglas distintas sobre el mismo dato y no se cruzaban nunca, asi que el fallo solo
 * aparecia con segun que proyecto:
 *
 *   orchestrator.ts  exigia `typeof item.id === 'string'` y, si no, inventaba `clip-<ms>-<n>`
 *   mix-project.ts   tomaba `s.id` tal cual, fuera del tipo que fuera
 *
 * En un proyecto cuyos segmentos traian IDs de texto ("w-1") coincidian y todo funcionaba. En
 * uno cuyos segmentos traian IDs NUMERICOS -- 31, 26, 15, que es lo que entrega la
 * transcripcion -- el orquestador los descartaba y fabricaba "clip-73280-19", mientras el
 * mezclador buscaba "31". Medido: 0 de 69 escenas emparejadas, el video entero sin montar, y
 * los 69 clips ya renderizados y correctos en disco.
 *
 * Un numero es un identificador perfectamente valido. Lo unico que no se puede es leerlo de dos
 * formas, asi que esta es la unica.
 */
/**
 * DONDE EMPIEZA Y CUANTO DURA UNA ESCENA, EN CUADROS. El unico calculo valido.
 *
 * Cada escena se estira hasta donde empieza la siguiente -- durante el silencio se queda en
 * pantalla lo que ya estaba, que es lo que haria un montador -- y la ultima conserva su final.
 *
 * SE REDONDEA CADA EXTREMO Y LUEGO SE RESTA, nunca al contrario, porque las escenas tienen que
 * ser CONTIGUAS en cuadros: el final de una es el principio de la siguiente, y el planificador
 * rechaza el montaje si no cuadran. Restar en segundos y redondear la resta da otro numero
 * -- `round(a) - round(b)` no es `round(a - b)` -- y esa diferencia de UN cuadro costaba escenas
 * enteras: el reparto deja fuera a las fuentes que no cubren la escena completa, asi que un clip
 * de 86 cuadros en una escena de 87 no competia y se tiraba ya descargado.
 *
 * MEDIDO el 22-10-2026 sobre los segmentos de dos montajes reales: el pase de stock restaba en
 * segundos y discrepaba del montaje en 8 de 30 escenas en uno y en 2 de 21 en el otro. Las que
 * se quedaban cortas perdian su escena: 6,6 s de 72,7, nueve puntos de la mezcla.
 *
 * ESTA FUNCION EXISTE PARA QUE NO VUELVAN A SEPARARSE. Que cada lado tuviera su propia cuenta
 * ERA el fallo; compartirla es lo que lo cierra.
 */
export function cuadrosDeEscena(
  segmentos: Array<{ start?: unknown; end?: unknown }>, indice: number, fps = 30,
): { primerCuadro: number; cuadros: number } {
  const s = segmentos[indice] || {};
  const siguiente = segmentos[indice + 1];
  const primerCuadro = Math.round((Number(s.start) || 0) * fps);
  const ultimo = siguiente
    ? Math.round((Number(siguiente.start) || 0) * fps)
    : Math.round((Number(s.end) || 0) * fps);
  return { primerCuadro, cuadros: Math.max(1, ultimo - primerCuadro) };
}

export function sceneIdFrom(item: { id?: unknown }, index: number): string {
  const raw = item?.id
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw)
  return 'local-scene-' + (index + 1)
}
