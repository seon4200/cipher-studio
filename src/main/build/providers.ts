import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { performance } from 'node:perf_hooks';
import type { BuildInput, BuildScene, OutputFormat, SceneResult, StockCandidateEvidence, StockSearchRecord, StockVisualReview } from '../../shared/build-plan';
import { hasUnsearchedStockQueries, MAX_STOCK_SEARCH_QUERIES_PER_SCENE, MIN_CLIP_FRAMES, normalizeStockSearchQuery, resolveOutputFormat } from '../../shared/build-plan';
import type { VisualReviewInput, VisualReviewResult } from '../../shared/director';
import { BuildFailure, command, cropFrameFilter, cutMedia, probe, sha256 } from './media';
import { request } from './request';
import { readSearchCache, writeSearchCache } from './stock-search-cache';
import { assessStockCandidate, rankStockCandidates, sceneSearchQueries, type SearchCandidate } from './stock-selection';

type ProviderBatch = { totalHits?: number; candidates: SearchCandidate[]; cacheHit: boolean; requestMs?: number; responseBytes?: number };
type SearchWriter = (records: StockSearchRecord[]) => Promise<void>;

const splitTags = (value: unknown): string[] | undefined => {
  const values = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const clean = values.map(tag => String(tag).trim().slice(0, 100)).filter(Boolean).slice(0, 40);
  return clean.length ? clean : undefined;
};
const shortText = (value: unknown, length: number) => typeof value === 'string' ? value.trim().slice(0, length) || undefined : undefined;
const pageUrl = (value: unknown) => {
  try {
    const url = new URL(String(value));
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    url.search = ''; url.hash = '';
    return url.toString().slice(0, 500);
  } catch { return undefined; }
};
const safePixabayAssetUrl = (value: unknown) => {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && url.hostname.toLowerCase().endsWith('.pixabay.com') &&
      !url.username && !url.password && !url.search ? url.toString() : undefined;
  } catch { return undefined; }
};
const toCandidate = (value: any, provider: string, url: unknown, query: string, responseRank: number,
  dimensions: { width?: number; height?: number; duration?: number } = {}): SearchCandidate | null => {
  if (typeof value?.id !== 'string' && typeof value?.id !== 'number') return null;
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) return null;
  return {
    id: String(value.id), provider, url, width: Number(value.width || dimensions.width || 0),
    height: Number(value.height || dimensions.height || 0), duration: Number(value.duration || dimensions.duration) || undefined,
    pageUrl: pageUrl(value.pageURL || value.url || value.webformatURL),
    title: shortText(value.title || value.name, 240), tags: splitTags(value.tags),
    type: shortText(value.type, 80), views: Number.isFinite(value.views) ? value.views : undefined,
    downloads: Number.isFinite(value.downloads) ? value.downloads : undefined,
    likes: Number.isFinite(value.likes) ? value.likes : undefined, query, responseRank,
  };
};
const cacheKey = (query: string) => createHash('sha256').update(JSON.stringify({
  provider: 'pixabay', query, lang: 'en', video_type: 'all', order: 'popular', page: 1, per_page: 3, safesearch: true,
})).digest('hex');

async function searchPixabay(query: string, input: BuildInput, signal: AbortSignal): Promise<ProviderBatch> {
  const file = path.join(input.projectPath, 'build', 'stock-search-cache', `${cacheKey(query)}.json`);
  const cached = await readSearchCache<{ totalHits?: number; candidates: SearchCandidate[] }>(file);
  if (cached && Array.isArray(cached.value.candidates)) {
    return { totalHits: cached.value.totalHits, cacheHit: true, requestMs: 0, responseBytes: 0,
      candidates: cached.value.candidates.map(candidate => ({ ...candidate, query })) };
  }
  const apiKey = process.env.PIXABAY_API_KEY;
  if (!apiKey) throw new BuildFailure('CREDENTIALS', 'Pixabay no tiene credenciales configuradas.');
  const encoded = encodeURIComponent(query);
  const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(apiKey)}&q=${encoded}&lang=en&video_type=all&order=popular&page=1&per_page=3&safesearch=true`;
  const requestStarted = performance.now();
  const response = await request(url, signal);
  const bodyText = await response.text();
  const responseBytes = Number(response.headers.get('content-length')) || Buffer.byteLength(bodyText);
  const data: any = JSON.parse(bodyText);
  const candidates: SearchCandidate[] = (data.hits || []).slice(0, 3).flatMap((video: any, index: number) => {
    // Pixabay can return an empty large URL while medium is usable; choose the first usable rendition.
    const file = [video.videos?.large, video.videos?.medium, video.videos?.small, video.videos?.tiny]
      .find(item => typeof item?.url === 'string' && item.url);
    const candidate = toCandidate({ ...video, pageURL: video.pageURL, type: video.type }, 'pixabay', file?.url,
      query, index + 1, { width: file?.width, height: file?.height, duration: video.duration });
    if (!candidate) return [];
    const previewFile = [video.videos?.tiny, video.videos?.small, video.videos?.medium]
      .find(item => typeof item?.url === 'string' && item.url);
    candidate.previewUrl = previewFile?.url || candidate.url;
    return [candidate];
  });
  const totalHits = Number.isFinite(data.totalHits) ? data.totalHits : undefined;
  const cacheable = candidates.every(candidate => !!safePixabayAssetUrl(candidate.url));
  if (cacheable) await writeSearchCache(file, { totalHits, candidates: candidates.map(candidate => ({
    ...candidate, url: safePixabayAssetUrl(candidate.url)!,
  })) });
  return { totalHits, candidates, cacheHit: false, requestMs: Math.round(performance.now() - requestStarted), responseBytes };
}

async function searchPexels(query: string, aspectRatio: string, signal: AbortSignal): Promise<ProviderBatch> {
  const vertical = aspectRatio === '9:16' || aspectRatio === 'vertical';
  const response = await request(`https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=3`, signal,
    { headers: { Authorization: process.env.PEXELS_API_KEY! } });
  const data: any = await response.json();
  const candidates: SearchCandidate[] = [];
  for (const [index, video] of (data.videos || []).slice(0, 3).entries()) {
    const file = (video.video_files || []).filter((item: any) => item.file_type === 'video/mp4')
      .sort((a: any, b: any) => Math.abs((a.height > a.width ? 1 : 0) - Number(vertical)) -
        Math.abs((b.height > b.width ? 1 : 0) - Number(vertical)) || b.width - a.width)[0];
    const candidate = toCandidate({ ...video, pageURL: video.url, tags: video.tags }, 'pexels', file?.link,
      query, index + 1, { width: file?.width, height: file?.height, duration: video.duration });
    if (candidate) candidates.push(candidate);
  }
  return { totalHits: Number.isFinite(data.total_results) ? data.total_results : undefined, candidates, cacheHit: false };
}

async function searchCoverr(query: string, signal: AbortSignal): Promise<ProviderBatch> {
  const response = await request(`https://api.coverr.co/videos?query=${encodeURIComponent(query)}&page_size=3&urls=true`, signal,
    { headers: { Authorization: `Bearer ${process.env.COVERR_API_KEY}` } });
  const data: any = await response.json();
  const candidates: SearchCandidate[] = [];
  for (const [index, video] of (data.hits || data.videos || []).slice(0, 3).entries()) {
    const url = video.urls?.mp4_download || video.urls?.mp4 || video.download_url;
    const candidate = toCandidate({ ...video, id: video.id || video.slug, pageURL: video.url }, 'coverr', url,
      query, index + 1, { width: video.width || 1920, height: video.height || 1080, duration: video.duration });
    if (candidate) candidates.push(candidate);
  }
  return { totalHits: Number.isFinite(data.total) ? data.total : undefined, candidates, cacheHit: false };
}

async function searchNasa(query: string, signal: AbortSignal): Promise<ProviderBatch> {
  const response = await request(`https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=video&page_size=3`, signal);
  const data: any = await response.json();
  const candidates: SearchCandidate[] = [];
  for (const [index, video] of (data.collection?.items || []).slice(0, 2).entries()) {
    const id = video.data?.[0]?.nasa_id;
    if (!id) continue;
    const asset: any = await (await request(`https://images-api.nasa.gov/asset/${encodeURIComponent(id)}`, signal)).json();
    const file = (asset.collection?.items || []).find((item: any) => /^https:\/\//i.test(item.href || '') && /\.mp4(?:$|\?)/i.test(item.href));
    const candidate = toCandidate({ id, title: video.data?.[0]?.title, description: video.data?.[0]?.description,
      tags: video.data?.[0]?.keywords, pageURL: video.data?.[0]?.nasa_id ? `https://images.nasa.gov/details/${video.data[0].nasa_id}` : undefined },
    'nasa', file?.href, query, index + 1, { width: 1920, height: 1080 });
    if (candidate) candidates.push(candidate);
  }
  return { totalHits: Number.isFinite(data.collection?.metadata?.total_hits) ? data.collection.metadata.total_hits : undefined,
    candidates, cacheHit: false };
}

function evidenceFor(candidate: SearchCandidate, decision: StockCandidateEvidence['decision'], score: number,
  reasons: string[]): StockCandidateEvidence {
  return { providerId: candidate.provider, id: candidate.id, responseRank: candidate.responseRank,
    pageUrl: candidate.pageUrl, title: candidate.title, tags: candidate.tags, type: candidate.type,
    duration: candidate.duration, width: candidate.width, height: candidate.height, views: candidate.views,
    downloads: candidate.downloads, likes: candidate.likes, relevanceScore: score, decision, reasons };
}

async function searchStock(scene: BuildScene, input: BuildInput, signal: AbortSignal,
  onEvidence?: SearchWriter, usedCandidateIds: ReadonlySet<string> = new Set(), requestedQuery?: string) {
  const queries = requestedQuery ? [requestedQuery] : sceneSearchQueries(scene);
  if (!queries.length) throw new BuildFailure('NO_STOCK_QUERY', 'La escena no tiene consultas Stock guardadas.');
  const providers = [
    ...(process.env.PEXELS_API_KEY ? [{ id: 'pexels', search: (q: string) => searchPexels(q, input.aspectRatio, signal) }] : []),
    ...(process.env.PIXABAY_API_KEY ? [{ id: 'pixabay', search: (q: string) => searchPixabay(q, input, signal) }] : []),
    ...(process.env.COVERR_API_KEY ? [{ id: 'coverr', search: (q: string) => searchCoverr(q, signal) }] : []),
    ...(/\b(space|planet|solar|moon|nasa|galaxy|star|astronaut|rocket|earth|universe|satellite|mars)\b/i.test(queries.join(' '))
      ? [{ id: 'nasa', search: (q: string) => searchNasa(q, signal) }] : []),
  ];
  if (!providers.length) throw new BuildFailure('CREDENTIALS', 'Configura Pexels, Pixabay o Coverr. NASA se consulta solo para temas espaciales.');

  const records: StockSearchRecord[] = [];
  const entries: { candidate: SearchCandidate; evidence: StockCandidateEvidence }[] = [];
  const errors: string[] = [];
  for (const query of queries) {
    for (const provider of providers) {
      signal.throwIfAborted();
      const requestedAt = new Date().toISOString();
      const record: StockSearchRecord = { providerId: provider.id, query, encodedQuery: encodeURIComponent(query),
        requestedAt, completedAt: requestedAt, status: 'failed', cacheHit: false, candidatesReceived: 0, candidates: [] };
      record.parameters = provider.id === 'pixabay' ? { q: query, lang: 'en', video_type: 'all', order: 'popular', page: 1, per_page: 3, safesearch: true }
        : provider.id === 'pexels' ? { query, per_page: 3 }
          : provider.id === 'coverr' ? { query, page_size: 3, urls: true }
            : { q: query, media_type: 'video', page_size: 3 };
      records.push(record);
      try {
        const result = await provider.search(query);
        record.completedAt = new Date().toISOString(); record.cacheHit = result.cacheHit;
        record.durationMs = result.requestMs; record.responseBytes = result.responseBytes;
        record.round = (scene.stockReviewRound || 1);
        record.totalHits = result.totalHits; record.candidatesReceived = result.candidates.length;
        record.status = result.candidates.length ? 'completed' : 'empty';
        for (const candidate of result.candidates) {
          const assessment = assessStockCandidate(query, candidate);
          const evidence = evidenceFor(candidate, assessment.decision, assessment.score, assessment.reasons);
          record.candidates.push(evidence); entries.push({ candidate, evidence });
        }
      } catch (error) {
        signal.throwIfAborted();
        const code = error instanceof BuildFailure ? error.code : 'SEARCH_FAILED';
        record.completedAt = new Date().toISOString(); record.errorCode = code;
        errors.push(`${provider.id}: ${error instanceof Error ? error.message : 'Error de búsqueda.'}`);
      }
      await onEvidence?.(records);
    }
    // A single directed phrase is searched before visual review. The next phrase
    // is reserved for when this query has no usable sample or visual support.
    const queryHasUsableCandidate = entries.some(({ candidate, evidence }) => candidate.query === query &&
      evidence.decision === 'metadata-supported' && !usedCandidateIds.has(`${candidate.provider}:${candidate.id}`) &&
      !scene.rejectedCandidates.includes(`${candidate.provider}:${candidate.id}`));
    if (queryHasUsableCandidate) break;
  }
  if (!entries.length) {
    // A valid empty provider response is recoverable by an explicit, bounded query reformulation.
    // Keep auth/network failures as actionable errors instead of suggesting a search retry.
    if (records.some(record => record.status === 'empty')) {
      scene.stockReviewStatus = 'pending';
      await onEvidence?.(records);
    }
    const failureCodes = records.filter(record => record.status === 'failed').map(record => record.errorCode);
    if (failureCodes.length && failureCodes.every(code => code === 'CREDENTIALS'))
      throw new BuildFailure('CREDENTIALS', errors.join(' · ') || 'El proveedor rechazó sus credenciales.');
    if (failureCodes.length && failureCodes.every(code => code === 'RATE_LIMIT'))
      throw new BuildFailure('RATE_LIMIT', 'El proveedor limita peticiones. Continúa más tarde.', true);
    if (failureCodes.length && failureCodes.every(code => code === 'NETWORK' || code === 'TIMEOUT'))
      throw new BuildFailure('NETWORK', 'No se pudo conectar con ningún proveedor Stock.', true);
    if (errors.length) throw new BuildFailure('NO_STOCK', errors.join(' · ') || 'La búsqueda no devolvió candidatos.', true);
    throw new BuildFailure('NO_STOCK', 'La búsqueda no devolvió candidatos Stock.', true);
  }

  const ranked = rankStockCandidates(entries.map(entry => entry.candidate), input.aspectRatio);
  const evidenceByCandidate = new Map(entries.map(entry => [entry.candidate, entry.evidence]));
  ranked.forEach(({ candidate }, index) => { const evidence = evidenceByCandidate.get(candidate); if (evidence) evidence.evaluationOrder = index + 1; });
  const unique = new Set<string>();
  for (const { candidate } of ranked) {
    const id = `${candidate.provider}:${candidate.id}`;
    const evidence = evidenceByCandidate.get(candidate)!;
    if (usedCandidateIds.has(id)) {
      evidence.decision = 'duplicate'; evidence.reasons.push('Este recurso ya está asignado a otra escena del mismo plan.');
    } else if (scene.rejectedCandidates.includes(id)) {
      evidence.decision = 'rejected'; evidence.reasons.push('Este recurso ya falló al descargarse o validarse en un intento anterior.');
    } else if (unique.has(id)) {
      evidence.decision = 'duplicate'; evidence.reasons.push('El mismo ID apareció en más de una respuesta de búsqueda.');
    } else unique.add(id);
  }
  const eligible = ranked.filter(({ candidate }) => {
    const item = evidenceByCandidate.get(candidate)!;
    return item.decision === 'metadata-supported' || item.decision === 'pending-review';
  }).map(({ candidate }) => candidate).slice(0, 3);
  if (!eligible.length) {
    scene.stockReviewStatus = 'pending';
    await onEvidence?.(records);
    throw new BuildFailure('STOCK_REVIEW', 'La escena ' + scene.id +
      ' no tiene candidatos nuevos sin contradicciones claras. No se sustituirá por Original.', false);
  }
  scene.stockReviewStatus = undefined;
  return { candidates: eligible, records, evidenceByCandidate, onEvidence };
}

async function download(candidate: SearchCandidate, directory: string, signal: AbortSignal, preview = false) {
  await fs.mkdir(directory, { recursive: true });
  const key = createHash('sha256').update(candidate.provider + ':' + candidate.id + (preview ? ':preview' : '')).digest('hex');
  const file = path.join(directory, key + '.mp4');
  const started = performance.now();
  try {
    await probe(file, signal);
    return { file, bytes: (await fs.stat(file)).size, elapsedMs: 0, cacheHit: true };
  } catch { signal.throwIfAborted(); }
  const partial = file + '.' + randomUUID() + '.part';
  let size = 0;
  try {
    const response = await request(preview && candidate.previewUrl ? candidate.previewUrl : candidate.url, signal);
    if (!response.body) throw new BuildFailure('DOWNLOAD', 'El proveedor entregó un archivo vacío.', true);
    const limit = new Transform({ transform(chunk, _encoding, callback) {
      size += chunk.length;
      callback(size > (preview ? 64 : 512) * 1024 * 1024
        ? new BuildFailure('DOWNLOAD_SIZE', 'El candidato supera el límite de descarga para su preparación.') : null, chunk);
    } });
    await pipeline(Readable.fromWeb(response.body as any), limit, createWriteStream(partial), { signal });
    await probe(partial, signal);
    await fs.rename(partial, file);
    return { file, bytes: size, elapsedMs: Math.round(performance.now() - started), cacheHit: false };
  } finally { await fs.rm(partial, { force: true }); }
}

function visualCropOptions(sourceWidth: number, sourceHeight: number, format: { width: number; height: number }) {
  const sourceRatio = sourceWidth / sourceHeight;
  const targetRatio = format.width / format.height;
  if (Math.abs(sourceRatio - targetRatio) / targetRatio < 0.001)
    return [{ id: 'fit', label: 'Sin recorte adicional' }];
  return sourceRatio > targetRatio
    ? [{ id: 'left', label: 'Izquierda' }, { id: 'center', label: 'Centro' }, { id: 'right', label: 'Derecha' }]
    : [{ id: 'top', label: 'Arriba' }, { id: 'center', label: 'Centro' }, { id: 'bottom', label: 'Abajo' }];
}

async function makeCropSample(source: string, at: number, crop: { id: string; label: string },
  output: string, width: number, height: number, signal: AbortSignal) {
  await fs.mkdir(path.dirname(output), { recursive: true });
  // A sample is one exact crop. Never combine crop alternatives into an unlabeled collage.
  await command('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-ss', String(at), '-i', source,
    '-vf', cropFrameFilter(width, height, crop.id), '-frames:v', '1', '-q:v', '7', output], signal);
  const bytes = (await fs.stat(output)).size;
  return { bytes, sha256: await sha256(output, signal), dataUrl: 'data:image/jpeg;base64,' +
    (await fs.readFile(output)).toString('base64') };
}

async function makePlaybackPreview(source: string, input: BuildInput, scene: BuildScene, planId: string,
  candidateId: string, interval: { id: string; startSeconds: number }, cropId: string, reviewStartedAt: string, signal: AbortSignal) {
  const format = resolveOutputFormat(input.aspectRatio)!;
  const canvas = format.aspectRatio === '9:16' ? { width: 270 } : format.aspectRatio === '16:9' ? { width: 480 } : { width: 360 };
  const key = createHash('sha256').update([planId, scene.id, candidateId, interval.id, cropId, reviewStartedAt].join('|')).digest('hex');
  const file = path.join(input.projectPath, 'build', 'stock-previews', planId, scene.id, key + '-playback.mp4');
  const clip = await cutMedia(source, file, interval.startSeconds, scene.frames, format.aspectRatio,
    signal, canvas.width, MIN_CLIP_FRAMES, cropId);
  const info = await fs.stat(file);
  return { relativePath: path.relative(input.projectPath, file).split(path.sep).join('/'),
    sha256: await sha256(file, signal), bytes: info.size, durationSeconds: clip.duration };
}

async function cutChosenInterval(source: string, output: string, interval: { startSeconds: number },
  scene: BuildScene, format: OutputFormat, signal: AbortSignal, cropId: string) {
  const meta = await probe(source, signal);
  const duration = scene.frames / 30;
  if (interval.startSeconds < 0 || interval.startSeconds + duration > meta.duration + 0.000001)
    throw new BuildFailure('SOURCE_INTERVAL', 'El intervalo visual elegido no cabe en la duración real del archivo Stock.');
  const clip = await cutMedia(source, output, interval.startSeconds, scene.frames, format.aspectRatio,
    signal, format.width, MIN_CLIP_FRAMES, cropId);
  if (Math.abs(clip.sourceStart - interval.startSeconds) > 1 / 30 + 0.000001)
    throw new BuildFailure('SOURCE_INTERVAL', 'El recorte final no coincide con el intervalo que se evaluó.');
  return clip;
}

function candidateIntervals(candidateId: string, duration: number, clipDuration: number) {
  const latest = Math.max(0, duration - clipDuration);
  const starts = latest < 0.25 ? [0] : [...new Set([0, Math.round(latest * 500) / 1000, Math.round(latest * 1000) / 1000])];
  return starts.map((start, index) => ({ id: candidateId + '-window-' + String(index + 1).padStart(2, '0'),
    startSeconds: start, durationSeconds: clipDuration }));
}

type VisualReviewOptions = {
  planId: string; planRevision: number; providerId: string; requestedModelId: string;
  evaluate?: (input: VisualReviewInput, signal: AbortSignal) => Promise<VisualReviewResult>;
  onReview?: (review: StockVisualReview) => Promise<void>;
};

function searchQueryForReview(scene: BuildScene, review: StockVisualReview): string | undefined {
  if (review.searchQuery) return review.searchQuery;
  const candidateIds = new Set(review.candidates.map(candidate => candidate.id));
  return scene.stockSearches?.find(record => record.candidates.some(candidate =>
    candidateIds.has(`${candidate.providerId}:${candidate.id}`)))?.query;
}

function archiveVisualReview(scene: BuildScene, review: StockVisualReview) {
  scene.stockVisualReviewHistory ||= [];
  if (!scene.stockVisualReviewHistory.some(item => item.startedAt === review.startedAt))
    scene.stockVisualReviewHistory.push(review);
  if (scene.stockVisualReview?.startedAt === review.startedAt) delete scene.stockVisualReview;
}

function shouldTryNextStockQuery(error: unknown, scene: BuildScene, query: string): boolean {
  if (!(error instanceof BuildFailure)) return false;
  const review = scene.stockVisualReview;
  if (review?.searchQuery === query) {
    if (review.decision === 'reject' || review.decision === 'pending') return error.code === 'STOCK_REVIEW';
    if (review.status === 'pending' && review.reason === 'No se pudieron obtener muestras de candidatos para revisar.')
      return error.code === 'STOCK_REVIEW';
  }
  const records = (scene.stockSearches || []).filter(record => record.query === query);
  if (error.code === 'NO_STOCK')
    return records.some(record => record.status === 'empty' || record.status === 'completed');
  // No metadata-supported candidate is a query-specific outcome. It is safe to
  // try the next already-directed phrase, while provider/auth errors stop here.
  return error.code === 'STOCK_REVIEW' && review?.searchQuery !== query &&
    records.some(record => record.status === 'completed');
}

export async function prepareScene(scene: BuildScene, input: BuildInput, output: string, signal: AbortSignal,
  rejectCandidate: (id: string, reason: string) => Promise<void>, onSearchEvidence?: SearchWriter,
  usedCandidateIds: ReadonlySet<string> = new Set(), visualOptions?: VisualReviewOptions): Promise<SceneResult> {
  if (scene.category === 'original') {
    const clip = await cutMedia(input.videoPath, output, scene.sourceStart, scene.frames,
      input.aspectRatio, signal, undefined, MIN_CLIP_FRAMES);
    return { ...clip, path: output, sourcePath: input.videoPath, provider: 'original' };
  }
  if (!visualOptions) throw new BuildFailure('VISUAL_REVIEW_REQUIRED', 'La selección Stock requiere una revisión visual o aprobación manual.');
  if (scene.stockVisualReview?.status === 'pending' && scene.stockVisualReview.planId === visualOptions.planId &&
      scene.stockVisualReview.planRevision === visualOptions.planRevision && !hasUnsearchedStockQueries(scene))
    throw new BuildFailure('STOCK_REVIEW', scene.stockVisualReview.reason ||
      'La escena conserva una evaluación pendiente; revisa o cambia la consulta explícitamente.', false);

  const approvedReview = scene.stockVisualReview?.status === 'approved' &&
    scene.stockVisualReview.planId === visualOptions.planId &&
    scene.stockVisualReview.planRevision === visualOptions.planRevision ? scene.stockVisualReview : undefined;
  const searchedQueries = new Set((scene.stockSearches || []).map(record => normalizeStockSearchQuery(record.query)));
  const remainingQueryCount = Math.max(0, MAX_STOCK_SEARCH_QUERIES_PER_SCENE - searchedQueries.size);
  const approvedQuery = approvedReview?.searchQuery || (approvedReview &&
    scene.stockSearches?.find(record => record.selectedCandidateId === approvedReview.chosenCandidateId)?.query) ||
    (approvedReview ? scene.keyword : undefined);
  const queries = approvedQuery
    ? [approvedQuery]
    : sceneSearchQueries(scene).filter(query => !searchedQueries.has(normalizeStockSearchQuery(query)))
      .slice(0, remainingQueryCount);
  if (!queries.length)
    throw new BuildFailure('STOCK_QUERY_LIMIT', `No quedan consultas Stock nuevas dentro del límite de ${MAX_STOCK_SEARCH_QUERIES_PER_SCENE} por escena. La evidencia guardada se conserva; reformula la escena para una siguiente revisión.`, false);

  let lastError: unknown;
  for (const [index, query] of queries.entries()) {
    signal.throwIfAborted();
    const previousReview = scene.stockVisualReview;
    if (previousReview && previousReview.status !== 'approved' &&
        searchQueryForReview(scene, previousReview) !== query)
      archiveVisualReview(scene, previousReview);
    try {
      return await prepareStockSceneForQuery(scene, input, output, signal, rejectCandidate, onSearchEvidence,
        usedCandidateIds, visualOptions, query);
    } catch (error) {
      lastError = error;
      if (index === queries.length - 1 || !shouldTryNextStockQuery(error, scene, query)) throw error;
      const review = scene.stockVisualReview;
      if (review && review.status !== 'approved' && searchQueryForReview(scene, review) === query)
        archiveVisualReview(scene, review);
      delete scene.stockReviewStatus;
    }
  }
  throw lastError;
}

async function prepareStockSceneForQuery(scene: BuildScene, input: BuildInput, output: string, signal: AbortSignal,
  rejectCandidate: (id: string, reason: string) => Promise<void>, onSearchEvidence: SearchWriter | undefined,
  usedCandidateIds: ReadonlySet<string>, visualOptions: VisualReviewOptions, query: string): Promise<SceneResult> {
  const format = resolveOutputFormat(input.aspectRatio);
  if (!format) throw new BuildFailure('FORMAT_UNKNOWN', 'El formato del plan no es claro; elige uno antes de construir.');
  const clipDuration = scene.frames / 30;
  const results = await searchStock(scene, input, signal, onSearchEvidence, usedCandidateIds, query);
  const byId = new Map(results.candidates.map(candidate => [candidate.provider + ':' + candidate.id, candidate]));
  const alreadyApproved = scene.stockVisualReview?.status === 'approved';
  const reviewId = scene.stockVisualReview?.planId === visualOptions.planId &&
    scene.stockVisualReview.planRevision === visualOptions.planRevision ? scene.stockVisualReview : undefined;
  const chosenCandidateId = alreadyApproved ? reviewId?.chosenCandidateId : undefined;
  if (alreadyApproved && (!chosenCandidateId || !byId.has(chosenCandidateId)))
    throw new BuildFailure('STOCK_REVIEW_STALE', 'El candidato aprobado ya no está en la búsqueda guardada. Reformula la consulta de esta escena para continuar.', false);

  const review: StockVisualReview = alreadyApproved && reviewId ? reviewId : {
    planId: visualOptions.planId, planRevision: visualOptions.planRevision, sceneId: scene.id,
    searchQuery: query,
    status: 'preparing', method: visualOptions.evaluate ? 'siwc-vision' : 'manual',
    providerId: visualOptions.providerId, requestedModelId: visualOptions.requestedModelId,
    startedAt: new Date().toISOString(), reason: '', candidates: [], samples: [], sampleLayout: 'single-crop',
  };
  const reviewCandidates: VisualReviewInput['candidates'][number][] = [];
  const reviewSamples: VisualReviewInput['samples'][number][] = [];
  const previewFiles = new Map<string, string>();
  const evidences = new Map(results.candidates.map(candidate => [
    candidate.provider + ':' + candidate.id,
    results.evidenceByCandidate.get(candidate)!,
  ]));
  const previewDir = path.join(input.projectPath, 'build', 'stock-preview-cache');
  const sampleDir = path.join(input.projectPath, 'build', 'stock-previews', visualOptions.planId, scene.id);
  const reviewSampleNamespace = createHash('sha256').update(review.startedAt).digest('hex').slice(0, 12);
  const sourceDir = path.join(input.projectPath, 'build', 'stock-cache');
  const canvas = format.aspectRatio === '9:16' ? { width: 270, height: 480 } :
    format.aspectRatio === '16:9' ? { width: 480, height: 270 } : { width: 360, height: 360 };

  if (alreadyApproved && reviewId && chosenCandidateId) {
    const candidate = byId.get(chosenCandidateId);
    const savedCandidate = reviewId.candidates.find(item => item.id === chosenCandidateId);
    const interval = savedCandidate?.intervals.find(item => item.id === reviewId.chosenIntervalId);
    if (!candidate || !savedCandidate || !interval || !reviewId.chosenCropId)
      throw new BuildFailure('STOCK_REVIEW_STALE', 'El candidato o intervalo aprobado ya no está disponible en la búsqueda guardada.', false);
    const full = await download(candidate, sourceDir, signal);
    savedCandidate.sourceRelativePath = path.relative(input.projectPath, full.file).split(path.sep).join('/');
    savedCandidate.sourceSha256 = await sha256(full.file, signal);
    savedCandidate.sourceBytes = full.bytes; savedCandidate.sourceMs = full.elapsedMs;
    savedCandidate.sourceCacheHit = full.cacheHit; savedCandidate.sourceDownloaded = true;
    savedCandidate.downloadBytes += full.bytes; savedCandidate.downloadMs += full.elapsedMs;
    if (!reviewId.playbackPreview) reviewId.playbackPreview = await makePlaybackPreview(full.file, input, scene,
      visualOptions.planId, chosenCandidateId, interval, reviewId.chosenCropId, reviewId.startedAt, signal);
    await visualOptions.onReview?.(reviewId);
    const clip = await cutChosenInterval(full.file, output, interval, scene, format, signal, reviewId.chosenCropId);
    return { ...clip, path: output, sourcePath: full.file, provider: candidate.provider,
      candidate: chosenCandidateId, cropId: reviewId.chosenCropId };
  }

  for (const [candidateIndex, candidate] of results.candidates.entries()) {
    signal.throwIfAborted();
    const candidateId = candidate.provider + ':' + candidate.id;
    const candidateEvidence = evidences.get(candidateId)!;
    let preview;
    try {
      preview = await download(candidate, previewDir, signal, true);
      previewFiles.set(candidateId, preview.file);
    } catch (error) {
      signal.throwIfAborted();
      candidateEvidence.decision = 'rejected';
      const failureCode = error instanceof BuildFailure ? error.code : 'PREVIEW_FAILED';
      candidateEvidence.reasons.push('No se pudo preparar la vista previa: ' + failureCode + '.');
      await rejectCandidate(candidateId, failureCode);
      await results.onEvidence?.(results.records);
      continue;
    }
    const sourceMeta = await probe(preview.file, signal);
    if (sourceMeta.duration + 0.000001 < clipDuration) {
      candidateEvidence.decision = 'rejected';
      candidateEvidence.reasons.push('La fuente no contiene un intervalo de la duración asignada.');
      continue;
    }
    const intervals = candidateIntervals(candidateId, sourceMeta.duration, clipDuration);
    const cropOptions = visualCropOptions(sourceMeta.width, sourceMeta.height, format);
    const reviewCandidate = {
      id: candidateId, title: candidate.title, tags: candidate.tags,
      width: sourceMeta.width, height: sourceMeta.height, durationSeconds: sourceMeta.duration,
      intervals, crops: cropOptions,
    };
    reviewCandidates.push(reviewCandidate);
    const candidateSampleEvidence: StockVisualReview['samples'] = [];
    for (const interval of intervals) {
      // Two distinct points per exact crop; 3 candidates × 3 windows × 3 crops × 2 = 54 max.
      for (const crop of cropOptions) {
        for (const [timeIndex, fraction] of [0.15, 0.85].entries()) {
          const timeSeconds = Math.min(interval.startSeconds + clipDuration - 0.04,
            interval.startSeconds + clipDuration * fraction);
          const sampleId = candidateId + '-review-' + reviewSampleNamespace + '-sample-' + interval.id.slice(-2) + '-' + crop.id + '-' + String(timeIndex + 1);
          const fileName = createHash('sha256').update(sampleId).digest('hex') + '.jpg';
          const file = path.join(sampleDir, fileName);
          const rendered = await makeCropSample(preview.file, timeSeconds, crop, file,
            canvas.width, canvas.height, signal);
          const relativePath = path.relative(input.projectPath, file).split(path.sep).join('/');
          const sample = { id: sampleId, candidateId, intervalId: interval.id, cropId: crop.id,
            timeSeconds, dataUrl: rendered.dataUrl };
          reviewSamples.push(sample);
          candidateSampleEvidence.push({ ...sample, relativePath, sha256: rendered.sha256,
            bytes: rendered.bytes, width: canvas.width, height: canvas.height });
        }
      }
    }
    review.candidates.push({
      id: candidateId, providerId: candidate.provider, title: candidate.title, tags: candidate.tags,
      pageUrl: candidate.pageUrl, width: sourceMeta.width, height: sourceMeta.height,
      sourceDurationSeconds: sourceMeta.duration,
      previewRelativePath: path.relative(input.projectPath, preview.file).split(path.sep).join('/'),
      previewSha256: await sha256(preview.file, signal), previewBytes: preview.bytes,
      previewMs: preview.elapsedMs, previewCacheHit: preview.cacheHit,
      downloadBytes: preview.bytes, downloadMs: preview.elapsedMs, sourceDownloaded: false,
      intervals: intervals.map(({ id, startSeconds, durationSeconds }) => ({ id, startSeconds, durationSeconds })),
      cropOptions,
    });
    review.samples.push(...candidateSampleEvidence);
    await visualOptions.onReview?.(review);
    // The evaluator sees no provider URLs or credentials, only bounded labeled samples.
    if (candidateIndex >= 2) break;
  }

  if (!review.candidates.length || !reviewSamples.length) {
    review.status = 'pending'; review.reason = 'No se pudieron obtener muestras de candidatos para revisar.';
    review.endedAt = new Date().toISOString(); scene.stockVisualReview = review;
    scene.stockReviewStatus = 'pending'; await visualOptions.onReview?.(review);
    throw new BuildFailure('STOCK_REVIEW', review.reason, false);
  }



  if (!visualOptions.evaluate) {
    review.status = 'pending'; review.reason = 'El proveedor/modelo seleccionado no tiene una ruta visual disponible. Usa la revisión manual de los candidatos.';
    review.endedAt = new Date().toISOString(); scene.stockVisualReview = review;
    scene.stockReviewStatus = 'pending'; await visualOptions.onReview?.(review);
    throw new BuildFailure('STOCK_REVIEW', review.reason, false);
  }

  if (!scene.visualProposal) {
    review.status = 'pending'; review.reason = 'Este plan antiguo no guardó una propuesta visual; no se completarán sus datos por suposición. Revisa manualmente los candidatos.';
    review.endedAt = new Date().toISOString(); scene.stockVisualReview = review;
    scene.stockReviewStatus = 'pending'; await visualOptions.onReview?.(review);
    throw new BuildFailure('STOCK_REVIEW', review.reason, false);
  }
  review.status = 'evaluating'; review.reason = 'Evaluación visual en curso.';
  scene.stockVisualReview = review; await visualOptions.onReview?.(review);
  const inputFormat = { aspectRatio: format.aspectRatio, width: format.width, height: format.height };
  let result: VisualReviewResult;
  try {
    result = await visualOptions.evaluate({
      planId: visualOptions.planId, planRevision: visualOptions.planRevision, sceneId: scene.id,
      scriptText: input.scriptText,
      sceneText: scene.text,
      contextBefore: input.segments.slice(Math.max(0, scene.phraseIndex - 2), scene.phraseIndex).map(item => item.text),
      contextAfter: input.segments.slice(scene.phraseIndex + 1, scene.phraseIndex + 3).map(item => item.text),
      visualIntent: scene.visualIntent || '', searchQuery: query,
      proposal: { ...scene.visualProposal!, essentialElements: scene.visualProposal?.essentialElements || [],
        optionalDetails: scene.visualProposal?.optionalDetails || [] },
      outputFormat: inputFormat, clipDurationSeconds: clipDuration, sampleLayout: 'single-crop',
      candidates: reviewCandidates, samples: reviewSamples,
    }, signal);
  } catch (error) {
    signal.throwIfAborted();
    review.status = 'pending'; review.reason = error instanceof Error ? error.message : 'La evaluación visual falló.';
    review.endedAt = new Date().toISOString(); review.durationMs = Math.max(0, Date.parse(review.endedAt) - Date.parse(review.startedAt));
    scene.stockVisualReview = review; scene.stockReviewStatus = 'pending'; await visualOptions.onReview?.(review);
    throw new BuildFailure('STOCK_REVIEW', review.reason, false);
  }

  review.actualModelId = result.actualModelId; review.providerRequestId = result.providerRequestId;
  review.providerResponseId = result.providerResponseId; review.durationMs = result.durationMs;
  review.inputTokens = result.inputTokens; review.outputTokens = result.outputTokens; review.totalTokens = result.totalTokens;
  review.decision = result.decision; review.reason = result.reason; review.endedAt = result.evaluatedAt;
  if (result.decision !== 'choose' || !result.candidateId || !result.intervalId || !result.cropId) {
    review.status = result.decision === 'reject' ? 'rejected' : 'pending';
    scene.stockVisualReview = review; scene.stockReviewStatus = 'pending';
    await visualOptions.onReview?.(review);
    throw new BuildFailure('STOCK_REVIEW', 'La evaluación visual no aprobó un fragmento: ' + result.reason, false);
  }
  if (result.planId !== visualOptions.planId || result.planRevision !== visualOptions.planRevision ||
      result.sceneId !== scene.id || !reviewCandidates.some(candidate => candidate.id === result.candidateId &&
        candidate.intervals.some(interval => interval.id === result.intervalId) &&
        candidate.crops.some(crop => crop.id === result.cropId)))
    throw new BuildFailure('STOCK_REVIEW_STALE', 'La respuesta visual no pertenece a este plan, escena o candidato.', false);
  const selectedSampleTimes = new Set(reviewSamples.filter(sample => sample.candidateId === result.candidateId &&
    sample.intervalId === result.intervalId && sample.cropId === result.cropId).map(sample => sample.timeSeconds));
  if (selectedSampleTimes.size < 2)
    throw new BuildFailure('STOCK_REVIEW_STALE', 'La respuesta eligió un recorte sin muestras de dos tiempos distintos.', false);
  const selectedInterval = reviewCandidates.find(candidate => candidate.id === result.candidateId)!
    .intervals.find(interval => interval.id === result.intervalId)!;
  const selectedPreviewFile = previewFiles.get(result.candidateId);
  if (!selectedPreviewFile) throw new BuildFailure('STOCK_PREVIEW', 'No se guardó la muestra del candidato elegido.', false);
  review.playbackPreview = await makePlaybackPreview(selectedPreviewFile, input, scene, visualOptions.planId,
    result.candidateId, selectedInterval, result.cropId, review.startedAt, signal);
  review.status = 'approved'; review.chosenCandidateId = result.candidateId;
  review.chosenIntervalId = result.intervalId; review.chosenCropId = result.cropId;
  scene.stockVisualReview = review; scene.stockReviewStatus = undefined;
  const record = results.records.find(item => item.candidates.some(entry =>
    result.candidateId === entry.providerId + ':' + entry.id));
  if (record) record.selectedCandidateId = result.candidateId;
  await results.onEvidence?.(results.records); await visualOptions.onReview?.(review);
  const selected = byId.get(result.candidateId);
  if (!selected) throw new BuildFailure('STOCK_REVIEW_STALE', 'La respuesta visual eligió un candidato fuera de la búsqueda guardada.', false);
  const full = await download(selected, sourceDir, signal);
  const chosenEvidence = review.candidates.find(item => item.id === result.candidateId)!;
  chosenEvidence.sourceRelativePath = path.relative(input.projectPath, full.file).split(path.sep).join('/');
  chosenEvidence.sourceSha256 = await sha256(full.file, signal);
  chosenEvidence.sourceBytes = full.bytes; chosenEvidence.sourceMs = full.elapsedMs;
  chosenEvidence.sourceCacheHit = full.cacheHit; chosenEvidence.sourceDownloaded = true;
  chosenEvidence.downloadBytes += full.bytes; chosenEvidence.downloadMs += full.elapsedMs;
  const interval = chosenEvidence.intervals.find(item => item.id === result.intervalId)!;
  const clip = await cutChosenInterval(full.file, output, interval, scene, format, signal, result.cropId);
  await visualOptions.onReview?.(review);
  return { ...clip, path: output, sourcePath: full.file, provider: selected.provider,
    candidate: result.candidateId, cropId: result.cropId };
}
