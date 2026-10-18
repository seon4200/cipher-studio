// Contract shared by the renderer and the local execution engine. No provider secrets.
export const BUILD_FPS = 30;
export const MIN_CLIP_FRAMES = 2 * BUILD_FPS;
export const MAX_CLIP_FRAMES = 3 * BUILD_FPS;
/**
 * EL TOPE DE LOS CLIPS DE VISUALES, que no es el del camino de construccion normal.
 *
 * `MAX_CLIP_FRAMES` vale 3 segundos y lo usa el planificador de construccion -- cuenta de
 * clips, cuotas de stock, validacion de escenas -- asi que subirlo cambiaria ese camino entero.
 *
 * Visuales es otra cosa: sus escenas salen de las FRASES de la transcripcion y duran lo que
 * dure la frase. En un video real de 4,9 minutos iban de 1,00s a 8,77s, y las plantillas
 * declaran soportar de 1 a 15 segundos (`supportedByFillerSeconds`), verificado a 1,33 / 2,4 /
 * 2,73 / 3 y 6 segundos.
 *
 * Con el tope de 3 segundos, `cutMedia` rechazaba el recorte de CADA escena de mas de 90
 * cuadros con "El video fuente no permite un recorte valido de esta duracion", es decir casi
 * todas, y el montaje no podia cerrar nunca.
 */
export const MAX_VISUALS_CLIP_FRAMES = 15 * BUILD_FPS;
export type SourceKind = 'original' | 'stock' | 'ia';
export type SceneStatus = 'pending' | 'running' | 'complete' | 'failed' | 'blocked';
export type CanonicalAspectRatio = '9:16' | '16:9' | '1:1';
export interface OutputFormat { aspectRatio: CanonicalAspectRatio; width: number; height: number }
export function resolveOutputFormat(value: string): OutputFormat | null {
  const aspectRatio: CanonicalAspectRatio | null = value === '9:16' || value === 'vertical' ? '9:16' :
    value === '16:9' || value === 'horizontal' ? '16:9' : value === '1:1' || value === 'square' ? '1:1' : null;
  if (!aspectRatio) return null;
  const width = aspectRatio === '9:16' ? 1080 : 1920;
  const height = aspectRatio === '16:9' ? 1080 : aspectRatio === '9:16' ? 1920 : 1080;
  return { aspectRatio, width, height };
}
export interface BuildInput {
  projectPath: string;
  scriptText: string;
  audioPath: string;
  audioDuration: number;
  videoPath: string;
  weights: number[]; // Original, Stock, IA — screen time, not clip count
  aspectRatio: string;
  segments: { start: number; end: number; text: string }[];
  originalAudio: boolean;
}
export interface BuildIssue { code: string; message: string; retryable: boolean }
export type DirectionAttemptResult = 'running' | 'completed' | 'failed' | 'cancelled' | 'interrupted';
export type DirectionOriginStatus = 'unrecorded' | 'pending' | 'partial' | 'recorded' | 'not-required';
export interface PlanDirectionAttempt {
  id: string;
  planId: string;
  planRevision: number;
  sceneIds: string[];
  requestScenes?: { id: string; text: string; category: SourceKind; startFrame: number; frames: number; contextBefore: string[]; contextAfter: string[] }[]
  providerId: string;
  requestedModelId: string;
  actualModelId?: string;
  providerRequestId?: string;
  providerResponseId?: string;
  startedAt: string;
  endedAt?: string;
  result: DirectionAttemptResult;
  error?: BuildIssue;
}
export interface SceneAttempt {
  stage: 'direction' | 'media'; startedAt: string; endedAt?: string;
  directionAttemptId?: string;
  stockReviewRound?: number;
  error?: BuildIssue; candidate?: string;
}
export interface SceneResult {
  path: string; sha256: string; frames: number; duration: number;
  sourcePath: string; sourceStart: number; provider: string; candidate?: string; cropId?: string;
}
export type StockCandidateDecision = 'not-evaluated' | 'metadata-supported' | 'pending-review' | 'rejected' | 'duplicate';
export interface StockCandidateEvidence {
  providerId: string; id: string; responseRank: number; evaluationOrder?: number;
  pageUrl?: string; title?: string; tags?: string[]; type?: string; duration?: number;
  width?: number; height?: number; views?: number; downloads?: number; likes?: number;
  relevanceScore: number; decision: StockCandidateDecision; reasons: string[];
}
export interface StockSearchRecord {
  providerId: string; query: string; encodedQuery: string; requestedAt: string; completedAt: string;
  status: 'completed' | 'empty' | 'failed'; cacheHit: boolean; totalHits?: number;
  parameters?: Record<string, string | number | boolean>; durationMs?: number; responseBytes?: number; round?: number;
  candidatesReceived: number; candidates: StockCandidateEvidence[]; selectedCandidateId?: string; errorCode?: string;
}
export interface StockVisualSampleEvidence {
  id: string; candidateId: string; intervalId: string; cropId: string; timeSeconds: number;
  relativePath: string; sha256: string; bytes: number; width: number; height: number;
}
export interface StockVisualPlaybackEvidence { relativePath: string; sha256: string; bytes: number; durationSeconds: number; }
export interface StockVisualCandidateEvidence {
  id: string; providerId: string; title?: string; tags?: string[]; pageUrl?: string;
  width: number; height: number; sourceDurationSeconds: number;
  previewRelativePath: string; previewSha256: string; previewBytes: number; previewMs: number; previewCacheHit: boolean;
  sourceRelativePath?: string; sourceSha256?: string; sourceBytes?: number; sourceMs?: number; sourceCacheHit?: boolean;
  downloadBytes: number; downloadMs: number; sourceDownloaded: boolean;
  intervals: { id: string; startSeconds: number; durationSeconds: number }[];
  cropOptions: { id: string; label: string }[];
}
export interface StockVisualReview {
  planId: string; planRevision: number; sceneId: string;
  searchQuery?: string;
  status: 'preparing' | 'evaluating' | 'pending' | 'approved' | 'rejected';
  method: 'siwc-vision' | 'manual';
  providerId: string; requestedModelId: string; actualModelId?: string;
  providerRequestId?: string; providerResponseId?: string;
  /** Missing on historical triptych evidence; new reviews use exact individual crop images. */
  sampleLayout?: 'single-crop';
  startedAt: string; endedAt?: string; durationMs?: number;
  inputTokens?: number; outputTokens?: number; totalTokens?: number;
  decision?: 'choose' | 'reject' | 'pending';
  chosenCandidateId?: string; chosenIntervalId?: string; chosenCropId?: string;
  playbackPreview?: StockVisualPlaybackEvidence;
  reason: string; candidates: StockVisualCandidateEvidence[]; samples: StockVisualSampleEvidence[];
}
export interface BuildScene {
  id: string; phraseIndex: number; text: string;
  startFrame: number; frames: number; category: SourceKind;
  visualIntent?: string; visualProposal?: import('./director').VisualProposal; searchQueries?: string[]; stockSearches?: StockSearchRecord[]; stockVisualReview?: StockVisualReview; stockVisualReviewHistory?: StockVisualReview[]; stockReviewRound?: number;
  stockReviewStatus?: 'pending'; keyword?: string; sourceStart: number;
  vibesExecution?: VibesSceneExecution;
  status: SceneStatus; attempts: SceneAttempt[]; rejectedCandidates: string[];
  error?: BuildIssue; result?: SceneResult;
}
export interface VibesSceneExecution {
  /** Historical provenance retained when loading old projects; there is no Vibes execution route. */
  state: 'prepared' | 'image-running' | 'image-ready' | 'image-review-running' | 'image-rejected' |
    'motion-ready' | 'video-running' | 'video-ready' | 'video-review-running' | 'video-rejected' | 'complete' | 'pending-reconciliation' | 'failed';
  /** Bound to this immutable Cipher plan version and scene. */
  planId?: string;
  planRevision?: number;
  sceneId?: string;
  relativeJobRoot: string;
  relativePlanPath: string;
  stableJobId?: string;
  imagePromptHash: string;
  imageProfileId?: string;
  motionProfileId?: string;
  referenceMode?: 'profile-text-only';
  generatedImageSha256?: string
  motionPrompt?: string;
  imageBatchIds?: string[];
  imageContentItemId?: string;
  videoBatchIds?: string[];
  videoContentItemId?: string;
  review?: { providerId: string; requestedModelId: string; actualModelId?: string;
    providerRequestId?: string; providerResponseId?: string; decision: 'choose' | 'reject' | 'pending';
    candidateId?: string; intervalId?: string; cropId?: string; imageSha256?: string;
    reason: string; supportingGraphic?: string; supportingGraphicEntrance?: 'appears' | 'slides in and stops';
    sampleRelativePath?: string; sampleSha256?: string; sampleBytes?: number;
    evaluatedAt: string; durationMs: number;
    inputTokens?: number; outputTokens?: number; totalTokens?: number };
  videoReview?: { providerId: string; requestedModelId: string; actualModelId?: string;
    providerRequestId?: string; providerResponseId?: string; decision: 'choose' | 'reject' | 'pending';
    reason: string; intervalId?: string; cropId?: string; sourceStartSeconds?: number; evaluatedAt: string; durationMs: number;
    fullVideoSha256?: string;
    sampleEvidence?: { id: string; relativePath: string; sha256: string; bytes: number;
      timeSeconds: number; intervalId: string; cropId: string }[];
    inputTokens?: number; outputTokens?: number; totalTokens?: number };
  fullVideoRelativePath?: string;
  fullVideoSha256?: string;
  generatedImageRelativePath?: string;
  libraryRelativePath?: string;
  finalClipSha256?: string;
  startedAt: string;
  updatedAt: string;
}
export const MAX_STOCK_SEARCH_QUERIES_PER_SCENE = 2;
export function normalizeStockSearchQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
}
export function hasUnsearchedStockQueries(scene: Pick<BuildScene, 'searchQueries' | 'stockSearches'>): boolean {
  const used = new Set((scene.stockSearches || []).map(search => normalizeStockSearchQuery(search.query)));
  return (scene.searchQueries || []).some(query => !!normalizeStockSearchQuery(query) &&
    !used.has(normalizeStockSearchQuery(query)));
}
export function remainingStockSearchBudget(scene: Pick<BuildScene, 'stockSearches'>): number {
  const used = new Set((scene.stockSearches || []).map(search => normalizeStockSearchQuery(search.query)));
  return Math.max(0, MAX_STOCK_SEARCH_QUERIES_PER_SCENE - used.size);
}
export function stockSearchReformulationError(
  scene: Pick<BuildScene, 'stockSearches'>, queries: readonly string[],
): string | undefined {
  if (!queries.length || queries.length > MAX_STOCK_SEARCH_QUERIES_PER_SCENE ||
      queries.some(query => !query.trim() || query.trim().length > 100))
    return 'Escribe una o dos búsquedas distintas, de hasta 100 caracteres cada una.';
  const normalized = queries.map(normalizeStockSearchQuery);
  if (new Set(normalized).size !== normalized.length)
    return 'Las consultas nuevas deben ser distintas entre sí.';
  const used = new Set((scene.stockSearches || []).map(search => normalizeStockSearchQuery(search.query)));
  if (normalized.some(query => used.has(query)))
    return 'Esa consulta ya se envió para esta escena. Cambia el texto para conservar el presupuesto restante.';
  const remaining = Math.max(0, MAX_STOCK_SEARCH_QUERIES_PER_SCENE - used.size);
  if (normalized.length > remaining)
    return 'Solo quedan ' + remaining + ' consulta(s) para esta escena.';
  return undefined;
}
export interface BuildPlan {
  schemaVersion: 1 | 2 | 3 | 4; id: string; revision: number; projectPath: string;
  outputFormat?: OutputFormat;
  inputHash: string; input: BuildInput; fps: number; totalFrames: number;
  stockFrames: number; aiFrames?: number; createdAt: string; updatedAt: string;
  allocationMessage?: string;
  status: 'ready' | 'running' | 'paused' | 'incomplete' | 'complete';
  scenes: BuildScene[]; runId?: string; error?: BuildIssue;
  /** Optional to preserve legacy plans whose original provider/model were never recorded. */
  directionOriginStatus?: DirectionOriginStatus;
  directionAttempts?: PlanDirectionAttempt[];
}
export interface BuildSummary {
  id: string; projectPath: string; revision: number; status: BuildPlan['status']; total: number; outputFormat?: OutputFormat;
  completed: number; stockSeconds: number; originalSeconds: number; aiSeconds: number;
  requestedStockPercent: number; requestedAiPercent: number; obtainedStockSeconds: number; obtainedAiSeconds: number;
  allocationMessage?: string;
  directionOriginStatus: DirectionOriginStatus;
  directionAttempts: PlanDirectionAttempt[];
  visualReviews: { id: string; reviewNumber: number; historical: boolean; category: SourceKind; text: string;
    visualProposal?: import('./director').VisualProposal; searches: StockSearchRecord[];
    review: StockVisualReview; result?: SceneResult }[];
  pending: { id: string; category: SourceKind; text: string; visualIntent?: string; visualProposal?: import('./director').VisualProposal;
    searchQueries?: string[]; stockSearches?: StockSearchRecord[]; error?: BuildIssue; stockReviewRequired?: boolean; stockVisualReview?: StockVisualReview; stockReviewRound?: number;
    stockReviewCandidates?: string[] }[];
}

export interface BuildAllocationPreview {
  feasible: boolean;
  totalFrames: number;
  clipCount: number;
  stockFrames: number;
  originalFrames: number;
  aiFrames: number;
  stockClipCount: number;
  originalClipCount: number;
  aiClipCount: number;
  requestedStockFrames: number;
  requestedAiFrames: number;
  adjustmentMessage?: string;
  error?: string;
}

const formatSeconds = (frames: number) => `${(frames / BUILD_FPS).toFixed(2)} s`;

/** Chooses the closest time-based mix that can be divided into complete 2–3 s clips. */
export function previewAllocation(audioDuration: number, weights: number[], allowLegacyAi = false): BuildAllocationPreview {
  const totalFrames = Number.isFinite(audioDuration) ? Math.round(audioDuration * BUILD_FPS) : 0;
  const requestedStockFrames = Number.isFinite(weights?.[1]) ? Math.round(totalFrames * weights[1] / 100) : 0;
  const requestedAiFrames = Number.isFinite(weights?.[2]) ? Math.round(totalFrames * weights[2] / 100) : 0;
  const noAllocation = (error: string): BuildAllocationPreview => ({
    feasible: false, totalFrames, clipCount: 0, stockFrames: 0, originalFrames: 0, aiFrames: 0,
    stockClipCount: 0, originalClipCount: 0, aiClipCount: 0, requestedStockFrames, requestedAiFrames, error,
  });
  if (weights?.[2] > 0 && !allowLegacyAi)
    return noAllocation('La generación de vídeo IA no está disponible en esta versión. Los planes y medios IA existentes se conservan.');
  if (totalFrames < MIN_CLIP_FRAMES)
    return noAllocation('El audio dura ' + formatSeconds(totalFrames) + ', menos del mínimo de 2.00 s. No se puede cubrir con un clip válido.');
  const clipCount = Math.ceil(totalFrames / MAX_CLIP_FRAMES);
  if (clipCount > Math.floor(totalFrames / MIN_CLIP_FRAMES))
    return noAllocation('La duración total es ' + formatSeconds(totalFrames) + '. No se puede cubrir sin clips fuera de 2–3 s.');

  if (!(weights?.[2] > 0)) {
    const candidates: { stockFrames: number; stockClipCount: number; originalClipCount: number; distance: number; missingRequestedSource: number }[] = [];
    for (let stockClipCount = 0; stockClipCount <= clipCount; stockClipCount++) {
      const originalClipCount = clipCount - stockClipCount;
      const minStock = stockClipCount ? stockClipCount * MIN_CLIP_FRAMES : 0;
      const maxStock = stockClipCount ? stockClipCount * MAX_CLIP_FRAMES : 0;
      const minOriginal = originalClipCount ? originalClipCount * MIN_CLIP_FRAMES : 0;
      const maxOriginal = originalClipCount ? originalClipCount * MAX_CLIP_FRAMES : 0;
      const lower = Math.max(minStock, totalFrames - maxOriginal);
      const upper = Math.min(maxStock, totalFrames - minOriginal);
      if (lower > upper) continue;
      const stockFrames = Math.max(lower, Math.min(upper, requestedStockFrames));
      candidates.push({ stockFrames, stockClipCount, originalClipCount,
        distance: Math.abs(stockFrames - requestedStockFrames),
        missingRequestedSource: Number(weights[1] > 0 && stockClipCount === 0) +
          Number(weights[0] > 0 && originalClipCount === 0) });
    }
    candidates.sort((a, b) => a.distance - b.distance ||
      a.missingRequestedSource - b.missingRequestedSource || a.stockFrames - b.stockFrames);
    const chosen = candidates[0];
    if (!chosen) return noAllocation('La duración total de ' + formatSeconds(totalFrames) + ' no se puede dividir en clips completos de 2–3 s.');
    const originalFrames = totalFrames - chosen.stockFrames;
    const adjustmentMessage = chosen.stockFrames === requestedStockFrames ? undefined :
      'La mezcla solicitada es Stock ' + formatSeconds(requestedStockFrames) + ' / Original ' +
      formatSeconds(totalFrames - requestedStockFrames) + ' (' + weights[1] + ' % / ' + weights[0] +
      ' %), pero no permite clips completos de 2–3 s. El reparto viable más cercano es Stock ' +
      formatSeconds(chosen.stockFrames) + ' / Original ' + formatSeconds(originalFrames) +
      ' (' + (chosen.stockFrames / totalFrames * 100).toFixed(0) + ' % / ' +
      (originalFrames / totalFrames * 100).toFixed(0) + ' %). ¿Quieres construir con este reparto?';
    return { feasible: true, totalFrames, clipCount, stockFrames: chosen.stockFrames, originalFrames, aiFrames: 0,
      stockClipCount: chosen.stockClipCount, originalClipCount: chosen.originalClipCount, aiClipCount: 0,
      requestedStockFrames, requestedAiFrames: 0, adjustmentMessage };
  }

  const requested = [totalFrames - requestedStockFrames - requestedAiFrames, requestedStockFrames, requestedAiFrames];
  const categoryWeights = [weights[0], weights[1], weights[2]];
  const lowerFor = (count: number) => count * MIN_CLIP_FRAMES;
  const upperFor = (count: number) => count * MAX_CLIP_FRAMES;
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
  const allocations: Array<{ frames: number[]; counts: number[]; score: number }> = [];
  for (let originalCount = 0; originalCount <= clipCount; originalCount++) {
    for (let stockCount = 0; stockCount <= clipCount - originalCount; stockCount++) {
      const counts = [originalCount, stockCount, clipCount - originalCount - stockCount];
      if (counts.some((count, index) => categoryWeights[index] === 0 && count > 0)) continue;
      const lower = counts.map(lowerFor), upper = counts.map(upperFor);
      if (lower.reduce((sum, value) => sum + value, 0) > totalFrames ||
          upper.reduce((sum, value) => sum + value, 0) < totalFrames) continue;
      let lowShift = -totalFrames, highShift = totalFrames;
      for (let turn = 0; turn < 48; turn++) {
        const shift = (lowShift + highShift) / 2;
        const sum = requested.reduce((total, value, index) => total + clamp(value + shift, lower[index], upper[index]), 0);
        if (sum < totalFrames) lowShift = shift; else highShift = shift;
      }
      const raw = requested.map((value, index) => clamp(value + (lowShift + highShift) / 2, lower[index], upper[index]));
      const frames = raw.map(Math.floor);
      let remainder = totalFrames - frames.reduce((sum, value) => sum + value, 0);
      const fractions = raw.map((value, index) => ({ index, fraction: value - Math.floor(value) }))
        .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
      for (const item of fractions) if (remainder > 0 && frames[item.index] < upper[item.index]) {
        frames[item.index]++; remainder--;
      }
      if (remainder !== 0) continue;
      const missing = counts.reduce((sum, count, index) =>
        sum + Number(categoryWeights[index] > 0 && count === 0), 0);
      const distance = frames.reduce((sum, value, index) => sum + (value - requested[index]) ** 2, 0);
      allocations.push({ frames, counts, score: missing * 1e12 + distance });
    }
  }
  allocations.sort((a, b) => a.score - b.score || a.frames[1] - b.frames[1] || a.frames[2] - b.frames[2]);
  const chosen = allocations[0];
  if (!chosen) return noAllocation('La duración total de ' + formatSeconds(totalFrames) + ' no se puede dividir en clips de 2–3 s con este reparto.');
  const [originalFrames, stockFrames, aiFrames] = chosen.frames;
  const percent = (frames: number) => (frames / totalFrames * 100).toFixed(1);
  const changed = chosen.frames.some((frames, index) => frames !== requested[index]);
  const adjustmentMessage = changed
    ? 'La mezcla solicitada (Original ' + formatSeconds(requested[0]) + ', Stock ' + formatSeconds(requested[1]) +
      ', IA ' + formatSeconds(requested[2]) + ') se ajustó para cumplir clips de 2–3 s. Reparto viable más cercano: ' +
      'Original ' + formatSeconds(originalFrames) + ' (' + percent(originalFrames) + ' %), Stock ' +
      formatSeconds(stockFrames) + ' (' + percent(stockFrames) + ' %), IA ' + formatSeconds(aiFrames) +
      ' (' + percent(aiFrames) + ' %).'
    : undefined;
  return { feasible: true, totalFrames, clipCount, originalFrames, stockFrames, aiFrames,
    originalClipCount: chosen.counts[0], stockClipCount: chosen.counts[1], aiClipCount: chosen.counts[2],
    requestedStockFrames, requestedAiFrames, adjustmentMessage };
}
function distributeFrames(total: number, count: number) {
  if (!count) return [];
  const base = Math.floor(total / count), remainder = total % count;
  return Array.from({ length: count }, (_, index) => base + Number(index < remainder));
}

export function validateInput(input: BuildInput, allowLegacyAi = false) {
  if (!input.projectPath || !input.scriptText?.trim() || !input.audioPath)
    throw new Error('Selecciona proyecto, guion y audio principal.');
  if (!Number.isFinite(input.audioDuration) || input.audioDuration < 1 / BUILD_FPS)
    throw new Error('La duración del audio no es válida.');
  if (!['9:16', '16:9', '1:1', 'vertical', 'horizontal', 'square'].includes(input.aspectRatio))
    throw new Error('Formato no compatible.');
  if (!Array.isArray(input.weights) || input.weights.length !== 3 ||
      input.weights.some(w => !Number.isFinite(w) || w < 0 || w > 100) ||
      Math.abs(input.weights.reduce((a, b) => a + b, 0) - 100) > 0.0001)
    throw new Error('Original, Stock e IA deben sumar 100 %.');
  const allocation = previewAllocation(input.audioDuration, input.weights, allowLegacyAi);
  if (!allocation.feasible) throw new Error(allocation.error);
  if (input.weights[0] > 0 && !input.videoPath) throw new Error('Falta el vídeo original.');
  if (!input.segments?.length || input.segments.some(s =>
    !Number.isFinite(s.start) || !Number.isFinite(s.end) || s.start < 0 || s.end <= s.start))
    throw new Error('Transcribe el audio principal antes de construir.');
  for (let i = 1; i < input.segments.length; i++) {
    if (input.segments[i].start < input.segments[i - 1].start)
      throw new Error('Los segmentos de transcripción no están ordenados.');
  }
  if (input.audioDuration - input.segments[input.segments.length - 1].end > 10)
    throw new Error('La transcripción no cubre el audio. Vuelve a transcribir.');
}

export function createPlan(input: BuildInput, id: string, inputHash: string, revision: number): BuildPlan {
  validateInput(input);
  const totalFrames = Math.round(input.audioDuration * BUILD_FPS);
  const allocation = previewAllocation(input.audioDuration, input.weights);
  const durations = [
    distributeFrames(allocation.originalFrames, allocation.originalClipCount),
    distributeFrames(allocation.stockFrames, allocation.stockClipCount),
    distributeFrames(allocation.aiFrames, allocation.aiClipCount),
  ];
  const ordered: { categoryIndex: number; frames: number }[] = [];
  if (allocation.aiFrames === 0) {
    // Preserve the established two-source interleave exactly for existing
    // Original/Stock builds; adding IA must not reorder their timeline.
    const stockDurations = durations[1], originalDurations = durations[0];
    let stockIndex = 0, originalIndex = 0, cursor = 0, stockUsed = 0;
    while (stockIndex < stockDurations.length || originalIndex < originalDurations.length) {
      const hasStock = stockIndex < stockDurations.length;
      const hasOriginal = originalIndex < originalDurations.length;
      let stock = hasStock;
      if (hasStock && hasOriginal) {
        const stockFrames = stockDurations[stockIndex];
        const originalFrames = originalDurations[originalIndex];
        const stockError = Math.abs(stockUsed + stockFrames -
          (cursor + stockFrames) * allocation.stockFrames / totalFrames);
        const originalError = Math.abs(stockUsed -
          (cursor + originalFrames) * allocation.stockFrames / totalFrames);
        stock = stockError <= originalError;
      }
      const categoryIndex = stock ? 1 : 0;
      const frames = stock ? stockDurations[stockIndex++] : originalDurations[originalIndex++];
      ordered.push({ categoryIndex, frames });
      if (stock) stockUsed += frames;
      cursor += frames;
    }
  } else {
    const counts = [0, 0, 0];
    const usedFrames = [0, 0, 0];
    const targets = [allocation.originalFrames, allocation.stockFrames, allocation.aiFrames];
    let cursor = 0;
    while (durations.some((items, index) => counts[index] < items.length)) {
      const possible = [0, 1, 2].filter(index => counts[index] < durations[index].length);
      const categoryIndex = possible.sort((a, b) => {
        const nextA = durations[a][counts[a]], nextB = durations[b][counts[b]];
        const endA = cursor + nextA, endB = cursor + nextB;
        const errorA = Math.abs(usedFrames[a] + nextA - endA * targets[a] / totalFrames);
        const errorB = Math.abs(usedFrames[b] + nextB - endB * targets[b] / totalFrames);
        return errorA - errorB || a - b;
      })[0];
      const frames = durations[categoryIndex][counts[categoryIndex]++];
      ordered.push({ categoryIndex, frames });
      usedFrames[categoryIndex] += frames;
      cursor += frames;
    }
  }
  let cursor = 0;
  const scenes: BuildScene[] = ordered.map(({ categoryIndex, frames }, index) => {
    const category: SourceKind = categoryIndex === 0 ? 'original' : categoryIndex === 1 ? 'stock' : 'ia';
    const seconds = cursor / BUILD_FPS;
    let phraseIndex = 0;
    for (let j = 0; j < input.segments.length; j++) if (input.segments[j].start <= seconds) phraseIndex = j;
    const scene = { id: `${id}-s${String(index + 1).padStart(5, '0')}`,
      phraseIndex, text: input.segments[phraseIndex].text, startFrame: cursor, frames, category,
      sourceStart: seconds, status: 'pending' as const, attempts: [], rejectedCandidates: [] };
    cursor += frames;
    return scene;
  });
  const now = new Date().toISOString();
  const plan: BuildPlan = { schemaVersion: allocation.aiFrames > 0 ? 4 : 3,
    id, revision, projectPath: input.projectPath,
    outputFormat: resolveOutputFormat(input.aspectRatio)!, inputHash, input, fps: BUILD_FPS, totalFrames,
    stockFrames: allocation.stockFrames, ...(allocation.aiFrames > 0 ? { aiFrames: allocation.aiFrames } : {}),
    allocationMessage: allocation.adjustmentMessage,
    createdAt: now, updatedAt: now, status: 'ready', scenes,
    directionOriginStatus: 'pending', directionAttempts: [] };
  validatePlan(plan);
  return plan;
}
export function validatePlan(plan: BuildPlan) {
  validateInput(plan.input, plan.schemaVersion === 4);
  if (!/^[a-zA-Z0-9-]+$/.test(plan.id) || plan.projectPath !== plan.input.projectPath)
    throw new Error('La identidad del plan o del proyecto es inválida.');
  const allocatedSchema = plan.schemaVersion === 2 || plan.schemaVersion === 3 || plan.schemaVersion === 4;
  const allocation = allocatedSchema
    ? previewAllocation(plan.totalFrames / BUILD_FPS, plan.input.weights, plan.schemaVersion === 4) : null;
  const expectedFormat = resolveOutputFormat(plan.input.aspectRatio);
  if (![1, 2, 3, 4].includes(plan.schemaVersion) || plan.fps !== BUILD_FPS || !Number.isInteger(plan.totalFrames) ||
      plan.totalFrames !== Math.round(plan.input.audioDuration * BUILD_FPS) ||
      (plan.schemaVersion === 1 && plan.stockFrames !== Math.round(plan.totalFrames * plan.input.weights[1] / 100)) ||
      (allocatedSchema && (!allocation?.feasible || plan.stockFrames !== allocation.stockFrames ||
        (plan.schemaVersion === 4 ? plan.aiFrames !== allocation.aiFrames : (plan.input.weights[2] !== 0 || !!plan.aiFrames)) ||
        plan.scenes.length !== allocation.clipCount)))
    throw new Error('Versión o reloj del plan inválidos.');
  if ((plan.schemaVersion === 3 || plan.schemaVersion === 4) && (!expectedFormat || !plan.outputFormat ||
      plan.outputFormat.aspectRatio !== expectedFormat.aspectRatio || plan.outputFormat.width !== expectedFormat.width ||
      plan.outputFormat.height !== expectedFormat.height))
    throw new Error('El formato de salida guardado no coincide con el formato del plan.');
  const ids = new Set<string>(); let end = 0, stock = 0, ai = 0, original = 0;
  for (const scene of plan.scenes) {
    if (!scene.id.startsWith(`${plan.id}-s`) || !/^[a-zA-Z0-9-]+$/.test(scene.id) || ids.has(scene.id) || !Number.isInteger(scene.frames) ||
        scene.frames < (plan.schemaVersion >= 2 ? MIN_CLIP_FRAMES : 1) ||
        scene.frames > MAX_CLIP_FRAMES || scene.startFrame !== end ||
        !(plan.schemaVersion === 4 ? ['stock', 'original', 'ia'].includes(scene.category) : ['stock', 'original'].includes(scene.category)) ||
        !Number.isInteger(scene.phraseIndex) || !plan.input.segments[scene.phraseIndex] ||
        !Number.isFinite(scene.sourceStart) || scene.sourceStart < 0)
      throw new Error('Plan inválido: identidad, duración, fuente o cobertura.');
    ids.add(scene.id); end += scene.frames;
    if (scene.category === 'stock') stock += scene.frames;
    else if (scene.category === 'ia') ai += scene.frames;
    else original += scene.frames;
    if (scene.status === 'complete' && (!scene.result || scene.result.frames !== scene.frames ||
        Math.abs(scene.result.duration - scene.frames / plan.fps) > 0.001))
      throw new Error('Un resultado completo no coincide con el plan.');
    if (scene.vibesExecution) {
      const execution = scene.vibesExecution;
      const safeRelative = (value: string, suffix?: string) => {
        const normalized = value.replace(/\\/g, '/');
        return normalized.length > 0 && !normalized.startsWith('/') &&
          !normalized.split('/').some(part => part === '..' || part === '' || part.includes(':')) &&
          (!suffix || normalized.endsWith(suffix));
      };
      if (plan.schemaVersion !== 4 || scene.category !== 'ia' ||
          (execution.planId !== undefined && execution.planId !== plan.id) ||
          (execution.planRevision !== undefined && execution.planRevision !== plan.revision) ||
          (execution.sceneId !== undefined && execution.sceneId !== scene.id) ||
          !safeRelative(execution.relativeJobRoot) || !safeRelative(execution.relativePlanPath, '/plan.json') ||
          (execution.stableJobId !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(execution.stableJobId)) ||
          !/^[a-f0-9]{64}$/i.test(execution.imagePromptHash) ||
          (execution.generatedImageSha256 !== undefined && !/^[a-f0-9]{64}$/i.test(execution.generatedImageSha256)) ||
          (execution.fullVideoSha256 !== undefined && !/^[a-f0-9]{64}$/i.test(execution.fullVideoSha256)) ||
          (execution.finalClipSha256 !== undefined && !/^[a-f0-9]{64}$/i.test(execution.finalClipSha256)) ||
          !Number.isFinite(Date.parse(execution.startedAt)) || !Number.isFinite(Date.parse(execution.updatedAt)) ||
          !['prepared', 'image-running', 'image-ready', 'image-review-running', 'image-rejected', 'motion-ready',
            'video-running', 'video-ready', 'video-review-running', 'video-rejected', 'complete',
            'pending-reconciliation', 'failed'].includes(execution.state))
        throw new Error('El estado de ejecución Vibes no coincide con la escena IA o su plan.');
      for (const review of [execution.review, execution.videoReview]) if (review &&
          (review.providerId !== 'chatgpt' || !review.requestedModelId || !review.reason ||
            !['choose', 'reject', 'pending'].includes(review.decision) ||
            !Number.isFinite(Date.parse(review.evaluatedAt)) || !Number.isFinite(review.durationMs) || review.durationMs < 0))
        throw new Error('La evaluación Vibes no conserva una procedencia ChatGPT válida.');
      if (execution.review?.imageSha256 && !/^[a-f0-9]{64}$/i.test(execution.review.imageSha256))
        throw new Error('El hash de la imagen Vibes no es válido.');
      if (execution.videoReview?.fullVideoSha256 && !/^[a-f0-9]{64}$/i.test(execution.videoReview.fullVideoSha256))
        throw new Error('El hash del vídeo Vibes no es válido.');
    }
    const review = scene.stockVisualReview;
    if (review) {
      const relativeSafe = (value: string, prefix: string, suffix: string) => {
        const normalized = value.replace(/\\/g, '/');
        return normalized.startsWith(prefix) && normalized.endsWith(suffix) &&
          !normalized.split('/').some(part => part === '..' || part === '');
      };
      const candidateIds = new Set(review.candidates.map(candidate => candidate.id));
      const sampleKeys = new Set<string>();
      const hasInvalidSample = review.samples.some(sample => {
        const candidate = review.candidates.find(item => item.id === sample.candidateId);
        const interval = candidate?.intervals.find(item => item.id === sample.intervalId);
        const crop = candidate?.cropOptions.find(item => item.id === sample.cropId);
        const key = [sample.candidateId, sample.intervalId, sample.cropId, sample.timeSeconds].join('\u0000');
        if (!interval || !crop || sampleKeys.has(key) ||
            (review.sampleLayout === 'single-crop' && (sample.timeSeconds < interval.startSeconds ||
              sample.timeSeconds > interval.startSeconds + interval.durationSeconds + 0.000001))) return true;
        sampleKeys.add(key);
        return false;
      });
      const incompleteCropEvidence = review.sampleLayout === 'single-crop' && review.candidates.some(candidate =>
        candidate.intervals.some(interval => candidate.cropOptions.some(crop =>
          new Set(review.samples.filter(sample => sample.candidateId === candidate.id &&
            sample.intervalId === interval.id && sample.cropId === crop.id).map(sample => sample.timeSeconds)).size < 2)));
      if (review.planId !== plan.id || review.planRevision !== plan.revision || review.sceneId !== scene.id ||
          !['preparing', 'evaluating', 'pending', 'approved', 'rejected'].includes(review.status) ||
          !['siwc-vision', 'manual'].includes(review.method) || !review.providerId || !review.requestedModelId ||
          (review.sampleLayout !== undefined && review.sampleLayout !== 'single-crop') ||
          !Number.isFinite(Date.parse(review.startedAt)) ||
          (review.endedAt !== undefined && !Number.isFinite(Date.parse(review.endedAt))) ||
          review.candidates.length > 6 || new Set(review.candidates.map(candidate => candidate.providerId + ':' + candidate.id)).size !== review.candidates.length ||
          review.candidates.some(candidate => !candidate.id || !candidate.providerId ||
            !relativeSafe(candidate.previewRelativePath, 'build/stock-preview-cache/', '.mp4') ||
            !/^[a-f0-9]{64}$/i.test(candidate.previewSha256) ||
            (candidate.sourceRelativePath !== undefined && !relativeSafe(candidate.sourceRelativePath, 'build/stock-cache/', '.mp4')) ||
            (candidate.sourceSha256 !== undefined && !/^[a-f0-9]{64}$/i.test(candidate.sourceSha256)) ||
            !Number.isFinite(candidate.sourceDurationSeconds) || candidate.sourceDurationSeconds < 2 ||
            !Number.isInteger(candidate.previewBytes) || candidate.previewBytes < 1 ||
            !Number.isFinite(candidate.previewMs) || candidate.previewMs < 0 ||
            (candidate.sourceBytes !== undefined && (!Number.isInteger(candidate.sourceBytes) || candidate.sourceBytes < 0)) ||
            (candidate.sourceMs !== undefined && (!Number.isFinite(candidate.sourceMs) || candidate.sourceMs < 0)) ||
            typeof candidate.sourceDownloaded !== 'boolean' ||
            (candidate.sourceDownloaded && (!candidate.sourceRelativePath || !candidate.sourceSha256 ||
              candidate.sourceBytes === undefined || candidate.sourceMs === undefined)) ||
            !Number.isFinite(candidate.downloadBytes) || candidate.downloadBytes < 0 ||
            !Number.isFinite(candidate.downloadMs) || candidate.downloadMs < 0 ||
            new Set(candidate.intervals.map(interval => interval.id)).size !== candidate.intervals.length ||
            new Set(candidate.cropOptions.map(crop => crop.id)).size !== candidate.cropOptions.length) ||
          review.samples.some(sample => !relativeSafe(sample.relativePath, 'build/stock-previews/', '.jpg') ||
            !candidateIds.has(sample.candidateId) || !Number.isFinite(sample.timeSeconds) ||
            !Number.isInteger(sample.bytes) || sample.bytes < 1 || !/^[a-f0-9]{64}$/i.test(sample.sha256)) ||
          hasInvalidSample || incompleteCropEvidence)
        throw new Error('La evidencia visual guardada no corresponde al proyecto, plan o archivos permitidos.');
      if (review.playbackPreview && (!relativeSafe(review.playbackPreview.relativePath, 'build/stock-previews/', '.mp4') ||
          !/^[a-f0-9]{64}$/i.test(review.playbackPreview.sha256) || !Number.isInteger(review.playbackPreview.bytes) ||
          review.playbackPreview.bytes < 1 || !Number.isFinite(review.playbackPreview.durationSeconds) ||
          review.playbackPreview.durationSeconds < 2 || review.playbackPreview.durationSeconds > 3))
        throw new Error('La previsualización de reproducción no está validada.');
      if (review.status === 'approved' && (review.decision !== 'choose' ||
          !review.chosenCandidateId || !candidateIds.has(review.chosenCandidateId) ||
          !review.chosenIntervalId || !review.chosenCropId ||
          !review.candidates.some(candidate => candidate.id === review.chosenCandidateId &&
            candidate.intervals.some(interval => interval.id === review.chosenIntervalId) &&
            candidate.cropOptions.some(crop => crop.id === review.chosenCropId)) ||
          (review.sampleLayout === 'single-crop' && new Set(review.samples.filter(sample =>
            sample.candidateId === review.chosenCandidateId && sample.intervalId === review.chosenIntervalId &&
            sample.cropId === review.chosenCropId).map(sample => sample.timeSeconds)).size < 2)))
        throw new Error('La selección visual aprobada no coincide con sus candidatos, intervalos o recortes.');
    }
  }
  if (plan.directionOriginStatus !== undefined &&
      !['unrecorded', 'pending', 'partial', 'recorded', 'not-required'].includes(plan.directionOriginStatus))
    throw new Error('El estado del origen editorial no es válido.');
  if (plan.directionAttempts !== undefined) {
    if (!Array.isArray(plan.directionAttempts)) throw new Error('El registro de dirección del plan es inválido.');
    const attemptIds = new Set<string>();
    for (const attempt of plan.directionAttempts) {
      if (!attempt || !/^[a-zA-Z0-9-]+$/.test(attempt.id) || attemptIds.has(attempt.id) ||
          attempt.planId !== plan.id || attempt.planRevision !== plan.revision ||
          !Array.isArray(attempt.sceneIds) || !attempt.sceneIds.length ||
          attempt.sceneIds.some(id => !ids.has(id)) || typeof attempt.providerId !== 'string' || !attempt.providerId ||
          typeof attempt.requestedModelId !== 'string' || !attempt.requestedModelId ||
          !Number.isFinite(Date.parse(attempt.startedAt)) ||
          !['running', 'completed', 'failed', 'cancelled', 'interrupted'].includes(attempt.result) ||
          (attempt.result !== 'running' && !attempt.endedAt) ||
          (attempt.endedAt !== undefined && !Number.isFinite(Date.parse(attempt.endedAt))))
        throw new Error('Un intento de dirección no coincide con el plan o su revisión.');
      attemptIds.add(attempt.id);
    }
    for (const scene of plan.scenes) for (const sceneAttempt of scene.attempts) {
      if (sceneAttempt.directionAttemptId && !attemptIds.has(sceneAttempt.directionAttemptId))
        throw new Error('Una escena referencia un intento de dirección ausente.');
    }
  }
  if (!plan.scenes.length || end !== plan.totalFrames || stock !== plan.stockFrames ||
      (plan.schemaVersion === 4 ? ai !== plan.aiFrames : ai !== 0) ||
      original + stock + ai !== plan.totalFrames)
    throw new Error('El plan no cubre la duración o la mezcla solicitada.');
  if (plan.status === 'complete' && plan.scenes.some(s => s.status !== 'complete'))
    throw new Error('El proyecto tiene escenas pendientes.');
}

export function summarize(plan: BuildPlan): BuildSummary {
  return { id: plan.id, projectPath: plan.projectPath, revision: plan.revision, status: plan.status,
    total: plan.scenes.length, completed: plan.scenes.filter(s => s.status === 'complete').length,
    stockSeconds: plan.stockFrames / plan.fps,
    originalSeconds: plan.scenes.filter(s => s.category === 'original').reduce((sum, s) => sum + s.frames / plan.fps, 0),
    aiSeconds: (plan.aiFrames || 0) / plan.fps,
    outputFormat: plan.outputFormat || resolveOutputFormat(plan.input.aspectRatio) || undefined,
    requestedStockPercent: plan.input.weights[1], requestedAiPercent: plan.input.weights[2],
    obtainedStockSeconds: plan.scenes.filter(s => s.category === 'stock' && s.status === 'complete')
      .reduce((sum, s) => sum + s.frames / plan.fps, 0),
    obtainedAiSeconds: plan.scenes.filter(s => s.category === 'ia' && s.status === 'complete')
      .reduce((sum, s) => sum + s.frames / plan.fps, 0),
    allocationMessage: plan.allocationMessage,
    directionOriginStatus: plan.directionOriginStatus || 'unrecorded',
    directionAttempts: plan.directionAttempts || [],
    visualReviews: plan.scenes.flatMap(scene => {
      const history = scene.stockVisualReviewHistory || [];
      const reviews = [...history, ...(scene.stockVisualReview ? [scene.stockVisualReview] : [])];
      return reviews.map((review, index) => {
        const candidateIds = new Set(review.candidates.map(candidate => candidate.id));
        const searches = (scene.stockSearches || []).filter(search => !candidateIds.size ||
          search.candidates.some(candidate => candidateIds.has(candidate.providerId + ':' + candidate.id)));
        return {
          id: scene.id, reviewNumber: index + 1, historical: index < history.length,
          category: scene.category, text: scene.text, visualProposal: scene.visualProposal,
          searches, review, result: scene.result,
        };
      });
    }),
    pending: plan.scenes.filter(s => s.status !== 'complete').map(s => ({
      id: s.id, category: s.category, text: s.text, visualIntent: s.visualIntent, visualProposal: s.visualProposal,
      searchQueries: s.searchQueries, stockSearches: s.stockSearches, error: s.error, stockReviewRequired: s.stockReviewStatus === 'pending',
      stockVisualReview: s.stockVisualReview, stockReviewRound: s.stockReviewRound || 1,
      stockReviewCandidates: s.stockReviewStatus === 'pending' ? [...new Set((s.stockSearches || [])
        .flatMap(search => search.candidates.filter(candidate => candidate.decision === 'pending-review')
          .map(candidate => `${candidate.providerId}:${candidate.id}`)))] : undefined,
    })),
  };
}
