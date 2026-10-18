/** Local source allocation. All times are integer frames; no implicit fallback. */
export const MIX_SOURCES = ['original', 'stock', 'visuals'] as const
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

export function validateSourceMix(mix: SourceMix): void {
  if (!mix || MIX_SOURCES.some(s => !Number.isFinite(mix[s]) || mix[s] < 0 || mix[s] > 100))
    throw new Error('Los porcentajes deben ser números entre 0 y 100.')
  const sum = MIX_SOURCES.reduce((n, s) => n + mix[s], 0)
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

export async function planLocalMix(
  scenes: MixScene[], mix: SourceMix, resolve: ResolveMixResources, fps = 30,
): Promise<LocalMixPlan> {
  validateSourceMix(mix)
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
  for (const scene of scenes) {
    // Allocate from remaining global quotas: rounding cannot drift across scenes.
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
    // Cuando un trozo no llega al minimo, la escena entera va a UNA fuente: la que mas lejos
    // esta de su cuota. Asi los porcentajes se cumplen REPARTIENDO ESCENAS en vez de
    // trocearlas, que es como se monta un video de verdad.
    let initial = apportion(scene.frames, remainingQuotas)
    const hayEsquirla = initial.some(n => n > 0 && n < MIN_PLACEMENT_FRAMES)
    if (hayEsquirla) {
      // La fuente con mas cuota pendiente se lleva la escena completa.
      let mejor = 0
      for (let i = 1; i < remainingQuotas.length; i++)
        if (remainingQuotas[i] > remainingQuotas[mejor]) mejor = i
      initial = remainingQuotas.map((_, i) => i === mejor ? scene.frames : 0)
    }
    initial.forEach((n, i) => { remainingQuotas[i] -= n })
    const resources = {} as Record<MixSource, MixResource[]>
    const trace = {} as Record<MixSource, MixTrace>
    // Stock is inspected first; excluded sources are never queried.
    for (const source of ['stock', 'original', 'visuals'] as const) {
      const candidates = mix[source] > 0 ? await resolve(scene, source) : []
      const seen = new Set<string>()
      resources[source] = candidates.filter(r => {
        if (!r.id || seen.has(r.id) || !r.validated || !r.compatible ||
            !Number.isSafeInteger(r.capacityFrames) || r.capacityFrames <= 0) return false
        seen.add(r.id)
        return true
      }).map(r => ({ ...r, capacityFrames: r.reusable ? r.capacityFrames
        : Math.max(0, r.capacityFrames - (consumed.get(source + ':' + r.id) || 0)) }))
      const availableFrames = Math.min(scene.frames, resources[source].reduce((n, r) => n + r.capacityFrames, 0))
      const initialFrames = initial[MIX_SOURCES.indexOf(source)]
      trace[source] = {
        configuredPercent: mix[source], initialFrames, availableFrames,
        usedFrames: Math.min(initialFrames, availableFrames), redistributedFrames: 0, resourceIds: [],
      }
    }
    const reasons: string[] = []
    let shortage = trace.stock.initialFrames - trace.stock.usedFrames
    if (shortage) reasons.push('Stock insuficiente: ' + shortage + ' cuadros.')
    while (shortage > 0) {
      const eligible = (['original', 'visuals'] as const)
        .filter(s => mix[s] > 0 && trace[s].availableFrames > trace[s].usedFrames)
      if (!eligible.length) break
      const additions = apportion(shortage, eligible.map(s => mix[s]))
      let added = 0
      eligible.forEach((s, i) => {
        const amount = Math.min(additions[i], trace[s].availableFrames - trace[s].usedFrames)
        trace[s].usedFrames += amount
        trace[s].redistributedFrames += amount
        added += amount
        if (amount) reasons.push('Stock → ' + s + ': ' + amount + ' cuadros por capacidad compatible.')
      })
      if (!added) break
      shortage -= added
    }
    const placements: MixPlacement[] = []
    let position = scene.startFrame
    for (const source of MIX_SOURCES) {
      let needed = trace[source].usedFrames
      for (const resource of resources[source]) {
        const frames = Math.min(needed, resource.capacityFrames)
        if (!needed) break
        if (!frames) continue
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
    // LOS RESTOS SE FUNDEN EN EL PLACEMENT MAYOR DE LA ESCENA.
    //
    // La redistribucion por falta de capacidad puede dejar un sobrante de UN cuadro, y salia
    // como un clip propio: medido, escenas con `visuals 0,03s`. Nadie ve 0,03 segundos; lo
    // que se ve es un parpadeo que parece un fallo del montaje.
    //
    // Se funde en el trozo mas largo de la MISMA escena y se recolocan los inicios, asi que la
    // escena sigue siendo contigua y dura exactamente lo mismo.
    if (placements.length > 1) {
      const grandes = placements.filter(x => x.frames >= MIN_PLACEMENT_FRAMES)
      if (grandes.length) {
        const mayor = grandes.reduce((a, b) => (b.frames > a.frames ? b : a))
        const restos = placements.filter(x => x !== mayor && x.frames < MIN_PLACEMENT_FRAMES)
        if (restos.length) {
          for (const r of restos) {
            mayor.frames += r.frames
            trace[r.source].usedFrames -= r.frames
            trace[mayor.source].usedFrames += r.frames
          }
          const vivos = placements.filter(x => !restos.includes(x))
          placements.length = 0
          placements.push(...vivos)
          let p = scene.startFrame
          for (const x of placements) { x.startFrame = p; p += x.frames }
          position = p
        }
      }
    }
    const pendingFrames = scene.frames - (position - scene.startFrame)
    if (pendingFrames) reasons.push('Cobertura pendiente: ' + pendingFrames + ' cuadros; no se usan fuentes excluidas.')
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
export function sceneIdFrom(item: { id?: unknown }, index: number): string {
  const raw = item?.id
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw)
  return 'local-scene-' + (index + 1)
}
