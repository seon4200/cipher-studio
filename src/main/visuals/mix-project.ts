import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { planLocalMix, sceneIdFrom, cuadrosDeEscena, type SourceMix, type MixSource, type ResolveMixResources } from '../../shared/local-mix'
import { planPorTramos } from '../../shared/mix-tramos'
import { originalSinRepetir } from '../../shared/original-sin-repetir'
import { escenaDelCierre, MEZCLA_CIERRE, RESPALDOS_CIERRE } from '../../shared/videos-cortos'
import { MAX_VISUALS_CLIP_FRAMES } from '../../shared/build-plan'
import { atomicJson, claimProject } from '../build/storage'
import { probe, sha256, cutMedia } from '../build/media'
import { conConcurrencia } from './concurrencia'
import { encuadrarCortes } from './encuadre-corte'
import { aplicarRitmoRapido, ritmoDeStock } from './ritmo-rapido'
import { filtroDeVelocidad } from '../export-entrada'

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
const MAX_TROZO = Math.round(3.0 * 30);   // 90 cuadros, el techo pedido (antes 3,5 s)
const MIN_TROZO = Math.round(1.5 * 30);   // 45 cuadros: solo se baja de 2 s al partir una escena para respetar el techo
const IDEAL_TROZO = Math.round(2.5 * 30);  // 75 cuadros, el centro de la banda 2,0-3,0
export function repartirEnTrozos(total: number): number[] {
  if (total <= MAX_TROZO) return [total];
  // SE ELIGE EL NUMERO DE TROZOS QUE MAS ACERCA CADA UNO AL IDEAL, en vez de llenar hasta el
  // tope. Llenar al tope y partir lo que sobra es lo que dejaba los restos de 0,3s; y obligar
  // a no bajar nunca del minimo dejaba una escena de 4,3s como UN clip de 4,3s, que se pasa
  // del techo mas de lo que 2,15s se queda corto.
  let n = 1;
  let mejor = Infinity;
  for (let k = Math.ceil(total / MAX_TROZO); k <= Math.max(1, Math.floor(total / MIN_TROZO)); k++) {
    const desvio = Math.abs(total / k - IDEAL_TROZO);
    if (desvio < mejor) { mejor = desvio; n = k; }
  }
  const base = Math.floor(total / n);
  const sobra = total - base * n;
  // El sobrante se reparte de uno en uno, asi que entre trozos hay un cuadro de diferencia.
  return Array.from({ length: n }, (_, i) => base + (i < sobra ? 1 : 0));
}

/** Uses only saved, scene-associated local media. Never invokes a network stock provider. */
/**
 * `opciones.cierre`: el texto del cierre de un guion «Vídeos cortos». Con él, el cierre se monta con
 * `MEZCLA_CIERRE` (stock, Visuales y Motion a partes iguales) y el resto con `mix` (ver `mix-tramos.ts`).
 */
export async function buildLocalMix(projectPath: string, mix: SourceMix, opciones?: { cierre?: string }) {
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
    // ── EL MISMO TROZO DEL ORIGINAL NO SALE DOS VECES (11-11-2026, ver `original-sin-repetir.ts`) ──
    // Si el director empareja varias frases con el mismo segundo, cada una sigue desde donde acabó la
    // anterior. Sin duración legible del original no se pone tope por el final (lo mide después el corte).
    const inicioOriginal = await (async () => {
      const original = state.clips?.find((c: any) => c.type === 'video' && c.path)
      if (!original || !Array.isArray(state.sourceMatches) || !state.sourceMatches.length) return new Map<string, number>()
      const duracion = await probe(original.path).then(m => m.duration).catch(() => 0)
      const porEscena = new Map<string, number>(state.sourceMatches.map((x: any) => [String(x.sceneId), Number(x.sourceStart)]))
      const mapa = originalSinRepetir(scenes.filter(s => porEscena.has(String(s.id)))
        .map(s => ({ sceneId: String(s.id), sourceStart: porEscena.get(String(s.id))!, frames: s.frames })), duracion)
      const movidas = [...mapa].filter(([k, v]) => v !== porEscena.get(k)).length
      if (movidas) console.log('[local-mix-build] original sin repetir: ' + movidas + ' escena(s) siguen desde otro punto o se quedan sin original')
      return mapa
    })()
    const resolver: ResolveMixResources = async (scene, source) => {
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
        // Con emparejamiento, el segundo SIN REPETIR (ver `originalSinRepetir`, arriba).
        const segundo = empareja ? (inicioOriginal.get(String(scene.id)) ?? Number(empareja.sourceStart))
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
              sha256: selection.sha256, availableFrames: selection.frames,
              // Con el estilo Tablero el clip ya no es la plantilla que eligio Jev: se dice lo que es.
              label: selection.estilo === 'tablero' ? 'tablero' : 'plantilla ' + selection.resourceId })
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
    }
    // ── «VÍDEOS CORTOS»: EL CUERPO Y EL CIERRE CON SU PROPIO REPARTO (fase 3 de docs/ESTILO-VIDEOS-CORTOS.md) ──
    // Solo si llega el texto del cierre y se encuentra en la voz. Si no, todo el vídeo con `mix`, como siempre.
    const desdeCierre = opciones?.cierre ? escenaDelCierre(segments.map((s: any) => String(s?.text ?? '')), opciones.cierre) : -1
    const plan = desdeCierre > 0
      ? await planPorTramos(scenes, [
          { nombre: 'cuerpo', desdeEscena: 0, mix },
          { nombre: 'cierre', desdeEscena: desdeCierre, mix: MEZCLA_CIERRE, respaldos: RESPALDOS_CIERRE },
        ], resolver)
      : await planLocalMix(scenes, mix, resolver)
    if (opciones?.cierre && desdeCierre <= 0)
      console.warn('[local-mix-build] «vídeos cortos»: no se encontró el cierre en la voz; se monta todo con el reparto del cuerpo')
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
    // EL ENCUADRE DE LOS CLIPS DEL ORIGINAL, DECIDIDO ANTES DE CORTAR: sin franjas, centrado en lo
    // importante de cada plano y apartado de la marca. Nunca lanza; lo que no se pueda encuadrar
    // no esta en el mapa y se corta como hoy. Ver `encuadre-corte.ts`.
    const encuadres = await encuadrarCortes(projectPath, cortes, state.aspectRatio || '9:16', folder)
    const { resultados, errores } = await conConcurrencia(cortes, async corte =>
      // El tope de Visuales: los trozos llegan a 3 s (igual que el de construccion).
      cutMedia(corte.fichero, corte.output, corte.desde, corte.frames,
        // 'center' recorta llenando el cuadro; 'fit' metia barras negras y ademas no es
        // un encuadre valido cuando la fuente no trae ya la relacion de salida.
        state.aspectRatio || '9:16', undefined, undefined, 1, 'center', MAX_VISUALS_CLIP_FRAMES,
        false, encuadres.get(corte.clipId)))
    // UN RECORTE QUE FALLA TUMBA EL MONTAJE, COMO ANTES. `conConcurrencia` guarda los errores en
    // vez de propagarlos -- le sirve a quien puede seguir sin esa pieza --, pero aquí un clip que
    // falta deja el timeline con un hueco que nadie detectaría hasta exportar.
    const falló = errores.find(e => e !== undefined)
    if (falló) throw falló
    // ── EL RITMO RAPIDO DEL STOCK (13-11-2026) ──────────────────────────────────────────────
    //
    // Cada clip de stock ya cortado se parte POR DENTRO en trozos de ~0,8 s con cambio de encuadre.
    // El fichero conserva nombre y fotogramas, asi que el plan, las transiciones y el export no
    // cambian; solo cambia su huella. Un clip que no se pueda partir se queda como estaba: esto
    // nunca tumba el montaje. Ver `ritmo-rapido.ts`.
    if (ritmoDeStock((state as any).stockRitmo) === 'rapido') {
      const palabras: number[] = ((state as any).newAudioSegments || []).flatMap((s: any) => s?.words || [])
        .map((w: any) => Number(w?.start)).filter((n: number) => Number.isFinite(n))
      const ritmo = await conConcurrencia(cortes, async (corte, i) => corte.category !== 'stock' ? null
        : aplicarRitmoRapido({ fichero: corte.output, frames: corte.frames, inicioSeg: corte.startSeconds, palabras, giro: i }))
      let partidos = 0
      ritmo.resultados.forEach((r, i) => { if (r && resultados[i]) { resultados[i]!.sha256 = r.sha256; partidos++ } })
      const fallidos = ritmo.errores.filter(e => e !== undefined).length
      console.log('[local-mix-build] zoom suave del stock: ' + partidos + ' clip(s)' + (fallidos ? ', ' + fallidos + ' se quedan como estaban' : ''))
      ;(record as any).ritmoStock = { partidos, fallidos }
    }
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

/**
 * LO QUE SE COMPRUEBA ANTES DE EXPORTAR UN MONTAJE: QUE LOS FICHEROS ESTÉN SANOS Y QUE NO HAYA
 * HUECOS, NO QUE NADIE HAYA TOCADO EL TIMELINE.
 *
 * Antes se exigía el MISMO orden, el mismo número de clips y los mismos tiempos que el plan, y
 * cualquier edición a mano daba "Los tiempos o las fuentes del montaje local cambiaron; vuelve a
 * planificar". MEDIDO el 08-11-2026 en el vídeo de Noah: John movió UN clip de stock (sin querer)
 * del segundo 13 al 2 y el vídeo, listo y "muy logrado" en sus palabras, ya no se podía exportar.
 * Arrastrar y mover clips es una función de Cipher (lista NO TOCAR); el export no debe castigarla.
 *
 * Lo que sí sigue parando el export, porque estropearía el vídeo:
 *   · un clip del montaje cuyo fichero cambió o se dañó (sha256 y duración del plan);
 *   · un clip, del montaje o añadido, cuyo fichero no existe o dura menos que su hueco;
 *   · un clip del montaje repetido, o uno que dice ser del montaje y el plan no conoce;
 *   · HUECOS O SOLAPES: el export pega los clips uno tras otro (`concat`), así que un hueco
 *     adelantaría todo lo que viene después y la imagen se desfasaría de la voz.
 * Mover, añadir de la biblioteca y quitar clips se permite. La construcción antigua
 * (`runner.validateExport`) ya comprobaba así: ordena por tiempo y exige continuidad.
 */
export async function validateLocalMixExport(projectPath: string, clips: any[]) {
  const generated = clips.filter(c => c.localMixPlanId)
  if (!generated.length) return
  const id = generated[0].localMixPlanId
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) throw new Error('Plan local inválido.')
  if (generated.some(c => c.localMixPlanId !== id))
    throw new Error('El timeline mezcla clips de dos montajes distintos. Quédate con una versión y vuelve a exportar.')
  const record = JSON.parse(await fs.readFile(path.join(projectPath, 'build', 'local-mix', id, 'plan.json'), 'utf8'))
  if (record.status !== 'complete' || record.pendingFrames) throw new Error('El montaje local tiene cobertura pendiente.')
  const delPlan = new Map<string, any>((record.clips || []).map((c: any) => [String(c.id), c]))
  // LOS MISMOS CLIPS QUE PEGA EL EXPORT (`videoOnly` en `export-video`), en el orden del timeline.
  const video = clips.filter(c => c.path && c.type !== 'audio' && c.type !== 'graphic' && c.category !== 'v2_overlay')
    .sort((a, b) => Number(a.startSeconds) - Number(b.startSeconds))
  const quien = (c: any, i: number) => 'el clip ' + (i + 1) + ' («' + String(c.name || c.id).slice(0, 50) + '»)'
  const vistos = new Set<string>()
  let finAnterior = 0
  for (let i = 0; i < video.length; i++) {
    const c = video[i]
    const inicio = Number(c.startSeconds), dura = Number(c.durationSeconds)
    if (!Number.isFinite(inicio) || !Number.isFinite(dura) || dura <= 0)
      throw new Error('No se puede exportar: ' + quien(c, i) + ' no tiene tiempos válidos.')
    if (!mismoFotograma(inicio, finAnterior)) {
      const s = Math.abs(inicio - finAnterior).toFixed(2).replace('.', ',')
      throw new Error('No se puede exportar: ' + (inicio > finAnterior
        ? 'hay un hueco de ' + s + ' s ' + (i ? 'entre el clip ' + i + ' y ' + quien(c, i) : 'antes de ' + quien(c, 0))
        : quien(c, i) + ' se monta ' + s + ' s encima del anterior') + '. Junta los clips y vuelve a exportar.')
    }
    finAnterior = inicio + dura
    let fichero: number
    if (c.localMixPlanId) {
      const esperado = delPlan.get(String(c.id))
      if (!esperado) throw new Error('No se puede exportar: ' + quien(c, i) + ' dice ser del montaje, pero el montaje no lo tiene. Vuelve a construirlo.')
      if (vistos.has(String(c.id))) throw new Error('No se puede exportar: ' + quien(c, i) + ' está dos veces.')
      vistos.add(String(c.id))
      if (c.path !== esperado.path || c.category !== esperado.category || !(record.mix[c.category] > 0))
        throw new Error('No se puede exportar: ' + quien(c, i) + ' ya no es el que construyó el montaje. Vuelve a construirlo.')
      if (await sha256(esperado.path) !== esperado.sha256) throw new Error('No se puede exportar: el archivo de ' + quien(c, i) + ' cambió desde el montaje.')
      fichero = (await probe(esperado.path)).duration
      if (Math.abs(fichero - esperado.durationSeconds) > 0.001) throw new Error('No se puede exportar: la duración del archivo de ' + quien(c, i) + ' cambió.')
    } else {
      // AÑADIDO A MANO (de la biblioteca, o la segunda mitad de un corte con Ctrl+B): basta con que
      // el fichero exista y se pueda leer.
      try { fichero = (await probe(c.path)).duration }
      catch { throw new Error('No se puede exportar: el archivo de ' + quien(c, i) + ' no existe o no se puede leer.') }
    }
    // Más corto que su hueco, el export congelaría el último fotograma. Medio fotograma de margen,
    // el mismo que en el resto del montaje. Un clip ralentizado al encajarlo (`encajar-clip.ts`)
    // solo necesita `origDurationSeconds` de archivo, no `dura`: lo demás lo pone la cámara lenta.
    const necesita = filtroDeVelocidad(c) ? Number(c.origDurationSeconds) : dura
    if (necesita > fichero - (Number(c.segmentStartOffset) || 0) + 0.5 / 30)
      throw new Error('No se puede exportar: ' + quien(c, i) + ' ocupa ' + dura.toFixed(2).replace('.', ',') +
        ' s y su archivo solo da para ' + Math.max(0, fichero - (Number(c.segmentStartOffset) || 0)).toFixed(2).replace('.', ',') + ' s.')
  }
  // QUITAR CLIPS NO PUEDE DEJAR LA VOZ SIN IMAGEN: el export corta con `-shortest`, así que un
  // vídeo más corto que el montaje se comería el final de la narración. Más largo sí vale.
  const finPlan = (record.clips || []).reduce((m: number, c: any) => Math.max(m, Number(c.startSeconds) + Number(c.durationSeconds)), 0)
  if (finAnterior < finPlan && !mismoFotograma(finAnterior, finPlan))
    throw new Error('No se puede exportar: la imagen acaba en el segundo ' + finAnterior.toFixed(1).replace('.', ',') +
      ' y la voz sigue hasta el ' + finPlan.toFixed(1).replace('.', ',') + '. Añade o alarga un clip al final.')
}
