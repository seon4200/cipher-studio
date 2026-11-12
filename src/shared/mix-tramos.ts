/**
 * EL MONTAJE POR TRAMOS (fase 3 de docs/ESTILO-VIDEOS-CORTOS.md, 11-11-2026).
 *
 * `planLocalMix` reparte UN vídeo con UNOS porcentajes. «Vídeos cortos» necesita dos: unos para el
 * cuerpo y otros para el cierre. En vez de tocar `planLocalMix`, que monta todos los vídeos de John,
 * se le llama una vez por tramo y se juntan los dos planes. Funciona porque cada tramo es CONTIGUO y
 * porque ningún recurso se comparte entre escenas (el original, el stock, Visuales y Motion llevan
 * cada uno su escena en el id), así que lo consumido en un tramo no falta en el otro.
 *
 * `planLocalMix` exige que las escenas empiecen en el fotograma 0, así que cada tramo se le pasa
 * desplazado a 0, el resolvedor ve los fotogramas REALES (el stock se empareja por el segundo exacto)
 * y el plan vuelve a su sitio al terminar.
 */
import { planLocalMix, type LocalMixPlan, type MixScene, type ResolveMixResources, type SourceMix } from './local-mix'

export interface TramoMezcla {
  /** Índice de la primera escena del tramo. El primero tiene que ser 0. */
  desdeEscena: number
  mix: SourceMix
  /** Si con `mix` quedan segundos sin cubrir, se prueban estos en orden. */
  respaldos?: SourceMix[]
  nombre: string
}

export interface PlanPorTramos extends LocalMixPlan {
  tramos: Array<{ nombre: string; desdeEscena: number; startFrame: number; frames: number; mixPedida: SourceMix; mixUsada: SourceMix; respaldo: number }>
}

export async function planPorTramos (scenes: MixScene[], tramos: TramoMezcla[], resolve: ResolveMixResources, fps = 30): Promise<PlanPorTramos> {
  if (!tramos.length || tramos[0].desdeEscena !== 0) throw new Error('El primer tramo tiene que empezar en la primera escena.')
  for (let i = 1; i < tramos.length; i++)
    if (!(tramos[i].desdeEscena > tramos[i - 1].desdeEscena && tramos[i].desdeEscena < scenes.length))
      throw new Error('Los tramos tienen que ir en orden y tener al menos una escena cada uno.')
  // Las respuestas del resolvedor se guardan: probar un respaldo no repite las mismas comprobaciones
  // (cada candidato se mide con ffprobe y algunos se hashean).
  const cache = new Map<string, ReturnType<ResolveMixResources>>()
  const resolver: ResolveMixResources = (scene, source) => {
    const k = scene.id + '|' + source
    if (!cache.has(k)) cache.set(k, resolve(scene, source))
    return cache.get(k)!
  }
  const planes: LocalMixPlan[] = []
  const info: PlanPorTramos['tramos'] = []
  for (let t = 0; t < tramos.length; t++) {
    const tramo = tramos[t]
    const propias = scenes.slice(tramo.desdeEscena, t + 1 < tramos.length ? tramos[t + 1].desdeEscena : scenes.length)
    const offset = propias[0].startFrame
    const desplazadas = propias.map(s => ({ ...s, startFrame: s.startFrame - offset }))
    const conFotogramaReal: ResolveMixResources = (scene, source) => resolver({ ...scene, startFrame: scene.startFrame + offset }, source)
    const intentos = [tramo.mix, ...(tramo.respaldos || [])]
    let plan: LocalMixPlan | null = null
    let usado = 0
    for (let i = 0; i < intentos.length; i++) {
      plan = await planLocalMix(desplazadas, intentos[i], conFotogramaReal, fps)
      usado = i
      if (!plan.pendingFrames) break
    }
    const p = plan!
    planes.push({
      ...p,
      scenes: p.scenes.map(s => ({
        ...s, startFrame: s.startFrame + offset,
        placements: s.placements.map(pl => ({ ...pl, startFrame: pl.startFrame + offset })),
        reasons: usado ? [...s.reasons, `tramo «${tramo.nombre}»: sin material para su reparto, se usó el respaldo ${usado}`] : s.reasons,
      })),
    })
    info.push({ nombre: tramo.nombre, desdeEscena: tramo.desdeEscena, startFrame: offset, frames: p.totalFrames,
      mixPedida: tramo.mix, mixUsada: intentos[usado], respaldo: usado })
  }
  return {
    // `mix` del plan es la del PRIMER tramo: es la que mira la comprobación del export (que cada clip sea de
    // una fuente con porcentaje), y el cuerpo lleva todas las fuentes que puede usar el cierre.
    ...planes[0],
    totalFrames: planes.reduce((n, p) => n + p.totalFrames, 0),
    pendingFrames: planes.reduce((n, p) => n + p.pendingFrames, 0),
    scenes: planes.flatMap(p => p.scenes),
    tramos: info,
  }
}
