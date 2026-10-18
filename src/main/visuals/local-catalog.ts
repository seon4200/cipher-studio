import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { getVisualsReadiness } from './readiness.ts'

export interface LocalCandidate {
  id: string
  kind: 'image' | 'template'
  description: string
  tags: string[]
  available: true
  compatible: true
  renderStatus: 'image-hash-verified' | 'engine-contract-tested'
  file: string
  sha256: string
  requiredSlots?: number
}
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const read = async (file: string) => JSON.parse(await fs.readFile(file, 'utf8'))
const insideFile = (root: string, relative: string) => {
  if (typeof relative !== 'string' || path.isAbsolute(relative)) throw new Error('Ruta de catálogo inválida.')
  const file = path.resolve(root, relative)
  const rel = path.relative(root, file)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Ruta de catálogo fuera de la biblioteca.')
  return file
}
/** Catalog evidence is explicit: engine-contract-tested is NOT an individual render review. */
export async function loadLocalCandidates(userDataPath: string, aspectRatio: string, frames: number): Promise<LocalCandidate[]> {
  const readiness = await getVisualsReadiness({ userDataPath })
  const result: LocalCandidate[] = []
  if (readiness.library.path) {
    const index = await read(path.join(readiness.library.path, 'metadata', 'resource-index.json'))
    for (const asset of index.assets || []) {
      try {
        const file = insideFile(readiness.library.path, asset.imagePath)
        const bytes = await fs.readFile(file)
        const digest = hash(bytes)
        if (digest !== asset.integrity?.catalogRuntimeExpectedSha256 ||
            bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') continue
        result.push({ id: asset.assetId, kind: 'image', description: String(asset.description || ''),
          tags: Array.isArray(asset.tags) ? asset.tags.filter((t: unknown) => typeof t === 'string') : [],
          available: true, compatible: true, renderStatus: 'image-hash-verified', file, sha256: digest })
      } catch { /* Missing or changed assets are excluded, never guessed. */ }
    }
  }
  // ANTES SE EXIGIA `frames === 90`, es decir 3,00 segundos exactos, con el motivo "los motores
  // solo tienen contrato verificado de 3 segundos". Era cierto cuando se escribio y dejo de
  // serlo sin que nadie lo revisara: las escenas salen de las FRASES de la transcripcion y duran
  // 1,33s, 2,4s, 2,73s. Medido en una tirada real contra ChatGPT: 22 de 32 escenas morian aqui
  // con NO_TEMPLATE_AVAILABLE y el proyecto entero renderizaba CERO clips.
  //
  // Ahora esta verificado: las dos familias respetan la duracion pedida a 1,33 / 2,4 / 2,73 / 3
  // y 6 segundos, las cinco exactas, cada una por su campo (`end` en P, `duration` en R). Ver
  // la cabecera de `createTestConfig`.
  if (readiness.templates.path && frames >= 30 && frames <= 450 &&
      readiness.templates.renderReadyCount === readiness.templates.metadataCount) {
    const index = await read(path.join(readiness.templates.path, 'metadata', 'indice-plantillas.json'))
    for (const template of index.templates || []) {
      if (!template.enabled || !template.selectionEligible || template.format?.aspectRatio !== aspectRatio ||
          template.format?.fps !== 30) continue
      // LAS PLANTILLAS DE DATOS NO SE OFRECEN: nadie les da cifras.
      //
      // Una plantilla cuyos campos editables incluyen `values` es un grafico de barras, y el
      // director no produce numeros. Medido en un video real de 49 escenas: P09 ("Magnitudes a
      // la vista") salio 11 veces -- tres seguidas dos veces -- porque Jev la elige cada vez que
      // la narracion dice "magnitud" o "escala", y en pantalla quedaban las barras del preset,
      // 50 %, 30 %, 20 %, bajo el rotulo "VALORES DE EJEMPLO": datos inventados para una frase
      // que no tiene datos. Se vuelve a ofrecer el dia que el director pueda dar cifras reales.
      const editables: string[] = Array.isArray(template.editableFields)
        ? template.editableFields.map((e: any) => String(e?.path || '')) : [];
      if (editables.includes('values')) continue;
      try {
        const file = insideFile(readiness.templates.path, template.implementation.preset)
        const bytes = await fs.readFile(file)
        result.push({ id: template.id, kind: 'template', description: String(template.description || ''),
          tags: Array.isArray(template.tags) ? template.tags : [], available: true, compatible: true,
          renderStatus: 'engine-contract-tested', file, sha256: hash(bytes),
          requiredSlots: (template.imageSlots || []).filter((slot: any) => slot.required).length })
      } catch { /* Exclude unavailable presets. */ }
    }
  }
  return result
}
const tokens = (value: string) => new Set(value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 3))
/**
 * La lista breve que se le pasa a Jev.
 *
 * IMAGENES Y PLANTILLAS SE TRATAN DISTINTO, Y ESTA MEDIDO POR QUE.
 *
 * Las imagenes se describen por lo que MUESTRAN -- 1725 tokens distintos en las 309, cosas como
 * `laboratorio`, `energia`, `madera` -- asi que la coincidencia lexica contra una intencion
 * tematica FUNCIONA, y filtrar reduce ruido.
 *
 * Las plantillas se describen por lo que HACEN -- 212 tokens en las 40: `explicar`,
 * `protagonista`, `comparar` --. Una intencion editorial casi nunca comparte palabra con eso,
 * asi que el mismo filtro las dejaba fuera y Jev se quedaba sin nada que elegir.
 *
 * MEDIDO con A/B sobre las MISMAS 27 intenciones ya dirigidas por ChatGPT, cambiando solo el
 * tamaño de la lista:
 *     filtradas y cortadas a 3   ->   2 plantillas elegidas de 27   (7%)
 *     las 40 completas           ->  26 plantillas elegidas de 27   (96%)
 * Seis de esas escenas tenian CERO plantillas tras el filtro; con las 40, Jev eligio en las
 * seis con confianzas de 0,44 a 0,86. El filtro no estaba afinando: estaba matando de hambre.
 *
 * Por eso las plantillas van TODAS, ordenadas por coincidencia -- las pertinentes primero, pero
 * ninguna descartada -- y las imagenes siguen filtradas. Caben de sobra: Jev acepta 254
 * candidatos y aqui son 40 mas 8.
 */
export function shortlistLocalCandidates(catalog: LocalCandidate[], intent: string): LocalCandidate[] {
  const query = tokens(intent)
  const puntuar = (candidate: LocalCandidate) => {
    const words = tokens(candidate.description + ' ' + candidate.tags.join(' '))
    return [...query].filter(word => words.has(word)).length
  }
  const scored = catalog.map(candidate => ({ candidate, score: puntuar(candidate) }))
    .sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id))
  return [...scored.filter(x => x.candidate.kind === 'image' && x.score > 0).slice(0, 8),
    ...scored.filter(x => x.candidate.kind === 'template')].map(x => x.candidate)
}
export async function validateLocalChoice(
  candidates: LocalCandidate[], response: { candidateId: string | null; confidence?: number },
): Promise<LocalCandidate | null> {
  if (response.confidence !== undefined && (!Number.isFinite(response.confidence) || response.confidence < 0 || response.confidence > 1))
    throw new Error('La confianza de Jev debe estar entre 0 y 1.')
  if (response.candidateId === null) return null
  const selected = candidates.find(candidate => candidate.id === response.candidateId)
  if (!selected || !selected.available || !selected.compatible) throw new Error('Jev devolvió un ID fuera de los candidatos válidos.')
  const bytes = await fs.readFile(selected.file)
  if (hash(bytes) !== selected.sha256) throw new Error('El recurso elegido cambió desde la consulta del catálogo.')
  return selected
}
