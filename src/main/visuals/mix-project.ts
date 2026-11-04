import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { planLocalMix, sceneIdFrom, cuadrosDeEscena, type SourceMix, type MixSource } from '../../shared/local-mix'
import { MAX_VISUALS_CLIP_FRAMES } from '../../shared/build-plan'
import { atomicJson, claimProject } from '../build/storage'
import { probe, sha256, cutMedia } from '../build/media'
import { conConcurrencia } from './concurrencia'

/**
 * REPARTE UN INTERVALO EN TROZOS PAREJOS, SIN DEJAR RESTOS DIMINUTOS.
 *
 * Antes se cortaba con `Math.min(90, remaining)`: se llenaba un trozo de 3 segundos y lo que
 * sobraba se quedaba tal cual. Una escena de 3,3s salia como 3,0s + 0,3s, y en el timeline se
 * veian clips de 0,2 y 0,3 segundos que pasan tan rapido que no se leen.
 *
 * El stock no lo sufria porque su pase ya recorta cada clip a la duracion exacta de su escena;
 * era solo el camino de Visuales, y por eso en la revision del usuario "los visuales estan muy
 * cortos" mientras "los videos de stock estan bien".
 *
 * Ahora se elige CUANTOS trozos caben y se reparte el total entre ellos, asi que todos duran
 * casi lo mismo y ninguno es un resto:
 *
 *     3,3s -> un trozo de 3,3s          (antes: 3,0 + 0,3)
 *     4,3s -> dos de 2,17s              (antes: 3,0 + 1,3)
 *     6,0s -> dos de 3,0s               (antes: 3,0 + 3,0, ya estaba bien)
 *     8,8s -> tres de 2,93s             (antes: 3,0 + 3,0 + 2,8)
 *
 * Una escena mas corta que el minimo se deja entera: alargarla exigiria robarle tiempo a la
 * siguiente y descuadrar la narracion, que es peor que un clip corto.
 */
const MAX_TROZO = Math.round(3.5 * 30);   // 105 cuadros, el techo pedido
const IDEAL_TROZO = Math.round(2.8 * 30);  // 84 cuadros, el centro de la banda 2,2-3,5
export function repartirEnTrozos(total: number): number[] {
  if (total <= MAX_TROZO) return [total];
  // SE ELIGE EL NUMERO DE TROZOS QUE MAS ACERCA CADA UNO AL IDEAL, en vez de llenar hasta el
  // tope. Llenar al tope y partir lo que sobra es lo que dejaba los restos de 0,3s; y obligar
  // a no bajar nunca del minimo dejaba una escena de 4,3s como UN clip de 4,3s, que se pasa
  // del techo mas de lo que 2,15s se queda corto.
  let n = 1;
  let mejor = Infinity;
  for (let k = 1; k <= Math.ceil(total / 30); k++) {
    const desvio = Math.abs(total / k - IDEAL_TROZO);
    if (desvio < mejor) { mejor = desvio; n = k; }
  }
  const base = Math.floor(total / n);
  const sobra = total - base * n;
  // El sobrante se reparte de uno en uno, asi que entre trozos hay un cuadro de diferencia.
  return Array.from({ length: n }, (_, i) => base + (i < sobra ? 1 : 0));
}

/** Uses only saved, scene-associated local media. Never invokes a network stock provider. */
export async function buildLocalMix(projectPath: string, mix: SourceMix) {
  const release = await claimProject(projectPath)
  try {
    const state = JSON.parse(await fs.readFile(path.join(projectPath, 'project-state.json'), 'utf8'))
    const segments = state.localMixScenes?.length ? state.localMixScenes
      : state.newAudioSegments?.length ? state.newAudioSegments : state.transcriptSegments
    if (!Array.isArray(segments) || !segments.length) throw new Error('Faltan escenas temporizadas.')
    // LAS FRASES DE WHISPER NO SON CONTIGUAS Y EL MONTAJE EXIGE QUE LO SEAN.
    //
    // `planLocalMix` rechaza con "Las escenas deben tener IDs únicos y tiempos contiguos en
    // cuadros", y tiene razon: un video no puede tener agujeros. Pero Whisper entrega FRASES, y
    // entre frase y frase hay silencios. Medido en un proyecto real de 4,9 minutos: 69
    // segmentos con 2 discontinuidades, una de 0,04s -- puro redondeo -- y otra de 5,68s, que
    // es una pausa de verdad en la narracion.
    //
    // Hasta ahora esto solo funcionaba si el proyecto ya traia `localMixScenes`, que las
    // construye la interfaz. Por el camino automatico no habia ningun paso que lo hiciera, asi
    // que un proyecto recien transcrito no podia montarse.
    //
    // Cada escena se estira hasta donde empieza la siguiente, que es lo que haria un montador:
    // durante el silencio se queda en pantalla lo que ya estaba. La ultima conserva su final.
    const scenes = segments.map((s: any, i: number) => {
      const { primerCuadro, cuadros } = cuadrosDeEscena(segments, i)
      return { id: sceneIdFrom(s, i), startFrame: primerCuadro, frames: cuadros }
    })
    const id = randomUUID()
    const folder = path.join(projectPath, 'build', 'local-mix', id)
    // ── LOS CLIPS DE MOTION ─────────────────────────────────────────────────
    //
    // Se leen de su manifiesto, no de `project-state.json`. El estado lo
    // escriben ya el stock y los visuales durante la misma pasada, y meter
    // una tercera mano en el mismo fichero es como se pierde una escritura.
    // El manifiesto lo escribe solo Motion y solo se lee aqui.
    //
    // Si no existe, la lista queda vacia y la cuota de Motion se redistribuye
    // entre las demas fuentes, igual que cuando el stock no encuentra nada.
    let clipsDeMotion: Array<{ sceneId: string; maqueta: string; renderPath: string; sha256: string; frames: number }> = []
    try {
      const man = JSON.parse(await fs.readFile(path.join(projectPath, 'motion', 'manifiesto.json'), 'utf8'))
      clipsDeMotion = (man.clips || []).map((c: any) => ({
        sceneId: String(c.escena), maqueta: String(c.maqueta || ''),
        renderPath: String(c.ruta || ''), sha256: String(c.sha256 || ''),
        frames: Number(c.fotogramas) || 0,
      })).filter((c: any) => c.renderPath && c.frames > 0)
    } catch { /* sin manifiesto: Motion no entrega, y no es un error */ }
    const media = new Map<string, { file: string; offset: number; capacity: number; label?: string }>()
    const rejected: { sceneId: string; source: string; reason: string }[] = []
    const plan = await planLocalMix(scenes, mix, async (scene, source) => {
      const candidates: any[] = []
      // ── EL VIDEO ORIGINAL ENTRA CUANDO HAY EMPAREJAMIENTO, NO POR NO HABER REESCRITO ────
      //
      // La regla era `!state.aiScript?.trim()`: con guion reescrito, "Original" quedaba fuera
      // por completo. Era prudente pero demasiado amplia, y dejaba sin usar entre el 35% y el
      // 60% de material propio en el caso NORMAL -- el usuario reescribe el 95% de las veces.
      //
      // El motivo real del bloqueo estaba en la linea de abajo: se usaba `scene.startFrame/30`,
      // el segundo de la linea de tiempo NUEVA, que con otro guion apunta a otro momento. Ahora
      // se usa el `sourceStart` que el director calcula comparando ambos guiones, y el bloqueo
      // se mueve a donde corresponde: no hay emparejamiento, no hay original.
      //
      // El -1 significa "el original no trata esto" y se respeta: es lo que impide poner un
      // clip propio donde no viene a cuento. Medido sobre un guion reescrito por DeepSeek: de
      // 76 escenas, 73 encontraron momento y 3 dijeron que no -- y las tres eran contenido
      // que la reescritura habia añadido.
      if (source === 'original') {
        const empareja = (state.sourceMatches || []).find((x: any) => String(x.sceneId) === String(scene.id))
        // Sin guion reescrito el inicio de la escena YA es el momento del original, asi que
        // vale como respuesta y no hace falta que el director empareje nada.
        const segundo = empareja ? Number(empareja.sourceStart)
          : (state.aiScript?.trim() ? -1 : scene.startFrame / 30)
        const original = state.clips?.find((c: any) => c.type === 'video' && c.path)
        if (original && Number.isFinite(segundo) && segundo >= 0)
          candidates.push({ id: 'original:' + scene.id, path: original.path,
            sourceStart: segundo, availableFrames: scene.frames, label: 'de tu vídeo, desde ' + segundo.toFixed(1) + ' s' })
      }
      // Existing Stock is eligible only at the matching scene time; no global cache guessing.
      if (source === 'stock') {
        for (const clip of state.timelineVideoClips || []) {
          if (clip.category === 'stock' && clip.path && Math.round(clip.startSeconds * 30) === scene.startFrame)
            candidates.push({ id: clip.id, path: clip.path, sourceStart: 0,
              availableFrames: Math.round(clip.durationSeconds * 30),
              // De donde sale y por que: antes se llamaba solo "stock · 14" y no habia forma de saber que se busco.
              label: [clip.stockQuery ? '"' + clip.stockQuery + '"' : '', clip.stockProvider || '',
                clip.stockVerification?.encaja != null ? 'encaja ' + clip.stockVerification.encaja + '/10' : ''].filter(Boolean).join(' · ') })
        }
      }
      // Phase 2 must attach a real, validated Jev selection and rendered artifact.
      if (source === 'visuals') {
        for (const selection of state.visualsSelections || []) {
          if (selection.sceneId === scene.id && selection.selectionOrigin === 'jev-real' &&
              selection.jevRequestId && selection.chatgptResponseId && selection.renderPath && selection.sha256)
            // EL ID LLEVA LA ESCENA, y no es cosmetica: `media` se indexa por `source:id`, asi
            // que dos renders de la MISMA plantilla -- distinto texto y distintas imagenes --
            // colapsaban en una entrada. Una pisaba a la otra y la capacidad se contaba como si
            // fueran un solo fichero: medido, R15 se eligio en 5 escenas y solo 1 se coloco; las
            // otras 4 salieron con availableFrames 0 y la escena quedo pendiente con su clip ya
            // renderizado en disco. Cada render es un artefacto distinto y necesita clave propia.
            candidates.push({ id: selection.resourceId + '@' + selection.sceneId,
              path: selection.renderPath, sourceStart: 0,
              sha256: selection.sha256, availableFrames: selection.frames, label: 'plantilla ' + selection.resourceId })
        }
      }
      // ── MOTION IA ──────────────────────────────────────────────────────────
      //
      // Igual que `visuals`: los clips llegan YA RENDERIZADOS, uno por escena,
      // y aqui solo se recogen. Quien los hace es el motor de Motion, que se
      // ejecuta aparte (`motion.ts`) y deja un manifiesto con la ruta, el
      // sha256 y los fotogramas de cada uno.
      //
      // La clave lleva la escena por la misma razon que en `visuals`: `media`
      // se indexa por `source:id` y dos clips de la MISMA maqueta -- distinto
      // texto y distintos dibujos -- colapsarian en una sola entrada.
      if (source === 'motion') {
        for (const clip of clipsDeMotion) {
          // SE EMPAREJA POR ID, Y SOLO POR ID. El manifiesto de Motion trae el
          // mismo `id` de escena que el acta del director, que es del que sale
          // `sceneIdFrom`. Emparejar por posicion como respaldo parecia
          // prudente y no lo es: con un acta cuyos segmentos no se llamen
          // 0,1,2... colocaria cada clip en la escena equivocada sin dar un
          // solo error, porque el numero de clips cuadra igual.
          if (String(clip.sceneId) === String(scene.id) && clip.renderPath && clip.sha256)
            candidates.push({ id: 'motion:' + clip.maqueta + '@' + clip.sceneId,
              path: clip.renderPath, sourceStart: 0,
              sha256: clip.sha256, availableFrames: clip.frames,
              label: 'Motion ' + clip.maqueta })
        }
      }
      const accepted = []
      for (const candidate of candidates) {
        try {
          const meta = await probe(candidate.path)
          // LA TOLERANCIA ES DE MEDIO FOTOGRAMA, NO DE UNA MILESIMA.
          //
          // `meta.duration` es la duracion del CONTENEDOR, y un MP4 la guarda con la precision
          // de su escala de tiempo, no en fotogramas exactos. Medido sobre clips reales de esta
          // biblioteca:
          //
          //   101 fotogramas -> el contenedor dice 3,366016s   (101/30 = 3,366667)
          //   143 fotogramas -> el contenedor dice 4,766016s   (143/30 = 4,766667)
          //   123 fotogramas -> el contenedor dice 4,100000s   exacto
          //
          // Con `+ 0.001` el primero daba floor(100,98) = 100 y la escena se declaraba corta
          // por UN fotograma teniendo el clip completo al lado. Contado con ffprobe, esos
          // ficheros tienen 101 y 143 fotogramas de verdad.
          //
          // Medio fotograma es la tolerancia correcta: un clip cuya duracion cae a menos de eso
          // de N fotogramas TIENE N fotogramas. Mas estrecho castiga el redondeo del contenedor;
          // mas ancho reclamaria capacidad que no existe.
          const durationFrames = Math.floor(meta.duration * 30 + 0.5)
          const capacityFrames = Math.max(0, Math.min(durationFrames - Math.round((candidate.sourceStart || 0) * 30), candidate.availableFrames ?? durationFrames))
          if (candidate.sha256 && await sha256(candidate.path) !== candidate.sha256) throw new Error('El hash del recurso cambió.')
          // ── EL ENCUADRE SE RESUELVE RECORTANDO, NO RECHAZANDO ──────────────────────────
          //
          // Antes se exigia que la fuente YA viniera con la relacion de salida, con una
          // tolerancia del 1%, y se tiraba todo lo demas. Eso dejaba el video original fuera
          // por completo: medido, una grabacion de 1280x720 en un proyecto vertical se desvia
          // un 216%, asi que CADA candidato del original se rechazaba antes de cortarse.
          //
          // El usuario lo pidio en estos terminos: "los clips se deben ajustar al tamaño
          // predeterminado, se deben agrandar o hacer zoom y encuadrar bien para que encaje y
          // tenga sentido". Y `cutMedia` ya sabe hacerlo -- `scale=increase` mas `crop` --, solo
          // que nadie llegaba hasta ahi.
          //
          // Lo unico que sigue siendo motivo de rechazo es un fichero sin medidas legibles: de
          // ese no se puede recortar nada.
          if (!meta.width || !meta.height)
            throw new Error('El recurso no declara medidas de imagen; no se puede encuadrar.')
          const resourceId = String(candidate.id)
          media.set(source + ':' + resourceId, { file: candidate.path, offset: candidate.sourceStart || 0, capacity: capacityFrames, label: candidate.label })
          accepted.push({ id: resourceId, validated: true, compatible: true, capacityFrames })
        } catch (error: any) { rejected.push({ sceneId: scene.id, source, reason: String(error.message) }) }
      }
      return accepted
    })
    await fs.mkdir(folder, { recursive: true })
    const record: any = { ...plan, id, projectPath, createdAt: new Date().toISOString(),
      status: plan.pendingFrames ? 'pending' : 'rendering', rejected, clips: [] }
    const manifestPath = path.join(folder, 'plan.json')
    await atomicJson(manifestPath, record)
    if (plan.pendingFrames) return { success: false, plan: record, manifestPath,
      error: 'Faltan ' + (plan.pendingFrames / 30).toFixed(3) + ' segundos de recursos compatibles. No se modificó el timeline.' }
    // ── PRIMERO SE DECIDEN TODOS LOS CORTES, DESPUES SE HACEN ────────────────────────────────
    //
    // Este bucle llamaba a `cutMedia` dentro de los tres anidados, con `await`: 34 ffmpeg puestos
    // en fila india, cada uno esperando a que el anterior terminase. MEDIDO el 01-11-2026 en el
    // montaje de 82 s: 34 recortes en ~150 s, a 4,4 s cada uno, y ninguno depende del anterior.
    //
    // POR QUE NO BASTABA CON PONER UN `conConcurrencia` ALREDEDOR. El bucle llevaba estado que
    // sí es secuencial -- `used` (cuánto se ha consumido ya de esa fuente), `timelineFrame` y el
    // número que da nombre al clip --, y repartirlo tal cual habría dado offsets e identificadores
    // dependientes de quién terminara antes. Así que se parte en dos: una vuelta SIN entrada ni
    // salida que calcula todos los cortes con ese estado igual que antes, y después los recortes,
    // que ya son independientes.
    //
    // LO QUE NO CAMBIA, Y ES EL CHECKPOINT DE ESTO: el mismo montaje tiene que dar los mismos
    // identificadores, el mismo orden y los mismos sha256. `validateLocalMixExport` compara el
    // timeline con el plan posición a posición, así que un orden distinto se vería como "El
    // timeline no coincide con el plan local".
    interface Corte {
      clipId: string; output: string; fichero: string; desde: number; frames: number;
      nombre: string; startSeconds: number; durationSeconds: number;
      sceneId: string; resourceId: string; category: MixSource;
    }
    const consumed = new Map<string, number>()
    const cortes: Corte[] = []
    for (const scene of plan.scenes) {
      for (const placement of scene.placements) {
        const key = placement.source + ':' + placement.resourceId
        const source = media.get(key)!
        let timelineFrame = placement.startFrame
        let used = consumed.get(key) || 0
        for (const frames of repartirEnTrozos(placement.frames)) {
          if (used + frames > source.capacity) throw new Error('La fuente no cubre su intervalo asignado.')
          const clipId = id + '-' + cortes.length
          cortes.push({
            clipId, output: path.join(folder, clipId + '.mp4'), fichero: source.file,
            desde: source.offset + used / 30, frames,
            nombre: placement.source + ' · ' + scene.id + (source.label ? ' · ' + source.label : ''),
            startSeconds: timelineFrame / 30, durationSeconds: frames / 30,
            sceneId: scene.id, resourceId: placement.resourceId, category: placement.source as MixSource,
          })
          used += frames; timelineFrame += frames
        }
        consumed.set(key, used)
      }
    }
    const { resultados, errores } = await conConcurrencia(cortes, async corte =>
      // El tope de Visuales: los trozos ahora llegan a 3,5s y el de construccion son 3.
      cutMedia(corte.fichero, corte.output, corte.desde, corte.frames,
        // 'center' recorta llenando el cuadro; 'fit' metia barras negras y ademas no es
        // un encuadre valido cuando la fuente no trae ya la relacion de salida.
        state.aspectRatio || '9:16', undefined, undefined, 1, 'center', MAX_VISUALS_CLIP_FRAMES))
    // UN RECORTE QUE FALLA TUMBA EL MONTAJE, COMO ANTES. `conConcurrencia` guarda los errores en
    // vez de propagarlos -- le sirve a quien puede seguir sin esa pieza --, pero aquí un clip que
    // falta deja el timeline con un hueco que nadie detectaría hasta exportar.
    const falló = errores.find(e => e !== undefined)
    if (falló) throw falló
    record.clips = cortes.map((corte, i) => ({
      id: corte.clipId, localMixPlanId: id, name: corte.nombre,
      type: 'video', category: corte.category, path: corte.output, url: pathToFileURL(corte.output).href,
      startSeconds: corte.startSeconds, durationSeconds: corte.durationSeconds,
      sceneId: corte.sceneId, resourceId: corte.resourceId, sha256: resultados[i]!.sha256,
    }))
    record.status = 'complete'
    await atomicJson(manifestPath, record)
    return { success: true, plan: record, manifestPath, clips: record.clips }
  } finally { await release() }
}

/**
 * EL MISMO FOTOGRAMA, NO EL MISMO DECIMAL.
 *
 * Esta comprobacion exigia `!==` sobre segundos en coma flotante, y el 03-11-2026 bloqueo la
 * exportacion de un montaje perfecto: el clip 5 empezaba en 14.733333333333334 en el timeline
 * y en 14.733333333333333 en el plan. MEDIDO en ese proyecto: 12 de 50 tiempos diferian asi, y
 * la peor diferencia eran 2e-13 fotogramas; ninguna era real. El montaje se mide en
 * fotogramas, asi que se compara en fotogramas: medio fotograma de margen separa un redondeo
 * de un cambio de verdad, que siempre es de uno entero o mas.
 */
export const mismoFotograma = (a: unknown, b: unknown, fps = 30): boolean =>
  typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b) &&
  Math.abs(a - b) * fps < 0.5

export async function validateLocalMixExport(projectPath: string, clips: any[]) {
  const generated = clips.filter(c => c.localMixPlanId)
  if (!generated.length) return
  const id = generated[0].localMixPlanId
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) throw new Error('Plan local inválido.')
  const record = JSON.parse(await fs.readFile(path.join(projectPath, 'build', 'local-mix', id, 'plan.json'), 'utf8'))
  if (record.status !== 'complete' || record.pendingFrames) throw new Error('El montaje local tiene cobertura pendiente.')
  const video = clips.filter(c => c.type !== 'audio')
  if (video.length !== record.clips.length) throw new Error('El timeline no coincide con el plan local.')
  for (let i = 0; i < record.clips.length; i++) {
    const expected = record.clips[i]
    const actual = video[i]
    if (actual.id !== expected.id || actual.localMixPlanId !== id || actual.path !== expected.path ||
        !mismoFotograma(actual.startSeconds, expected.startSeconds) ||
        !mismoFotograma(actual.durationSeconds, expected.durationSeconds) ||
        actual.category !== expected.category || record.mix[actual.category] <= 0)
      throw new Error('Los tiempos o las fuentes del montaje local cambiaron; vuelve a planificar.')
    if (await sha256(expected.path) !== expected.sha256) throw new Error('Un clip local cambió desde el montaje.')
    const meta = await probe(expected.path)
    if (Math.abs(meta.duration - expected.durationSeconds) > 0.001) throw new Error('La duración del clip local cambió.')
  }
}
