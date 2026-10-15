import { useState } from 'react';
import { hasUnsearchedStockQueries, remainingStockSearchBudget, stockSearchReformulationError } from '../../../shared/build-plan';
import type { BuildSummary } from '../../../shared/build-plan';

type Choice = { candidateId: string; intervalId: string; cropId: string };
type ReviewParams = { projectPath: string; planId: string; revision: number; sceneId: string;
  candidateId: string; intervalId: string; cropId: string };
type SearchParams = { projectPath: string; planId: string; revision: number; sceneId: string; queries: string[] };

export function BuildStatus({ summary, busy, canContinue, reason, error, onContinue, onPlanOnly, onCancel,
  onPreview, onPlaybackPreview, onResolveStockReview, onReformulateSearch, onReviewStockScene, outputFormatLocked = true }: {
  summary: BuildSummary | null; busy: boolean; canContinue: boolean; reason: string; error: string;
  onContinue: () => void; onPlanOnly: () => void; onCancel: () => void;
  onPreview: (params: { projectPath: string; planId: string; revision: number; sceneId: string; sampleId: string }) => Promise<string | null>;
  onPlaybackPreview: (params: { projectPath: string; planId: string; revision: number; sceneId: string }) => Promise<string | null>;
  onResolveStockReview: (params: ReviewParams) => Promise<void>;
  onReformulateSearch: (params: SearchParams) => Promise<void>;
  onReviewStockScene: (params: { projectPath: string; planId: string; revision: number; sceneId: string }) => Promise<void>;
  outputFormatLocked?: boolean;
}) {
  const originStatus = summary?.directionOriginStatus || 'unrecorded';
  const providerLabel = (id: string) => id === 'chatgpt' ? 'ChatGPT' : id === 'deepseek' ? 'DeepSeek' : id;
  const attemptLabel = (result: string) => ({ running: 'en curso', completed: 'completada', failed: 'fallida',
    cancelled: 'cancelada', interrupted: 'interrumpida' } as Record<string, string>)[result] || result;
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [playbackPreviews, setPlaybackPreviews] = useState<Record<string, string>>({});
  const [working, setWorking] = useState<string | null>(null);
  const [sceneTestId, setSceneTestId] = useState('');
  const testableStockScenes = summary?.pending.filter(scene => scene.category === 'stock' && scene.visualProposal &&
    scene.searchQueries?.length && !scene.stockVisualReview && hasUnsearchedStockQueries(scene) &&
    (!scene.stockSearches?.length || (scene.stockReviewRound || 1) > 1)) || [];
  const selectedTestScene = testableStockScenes.find(scene => scene.id === sceneTestId) || testableStockScenes[0];
  const setChoice = (sceneId: string, choice: Choice) => setChoices(previous => ({ ...previous, [sceneId]: choice }));
  const loadPreview = async (params: { projectPath: string; planId: string; revision: number; sceneId: string; sampleId: string }) => {
    if (previews[params.sampleId]) return;
    const dataUrl = await onPreview(params);
    if (dataUrl) setPreviews(previous => ({ ...previous, [params.sampleId]: dataUrl }));
  };
  const loadPlaybackPreview = async (params: { projectPath: string; planId: string; revision: number; sceneId: string }) => {
    if (playbackPreviews[params.sceneId]) return;
    const dataUrl = await onPlaybackPreview(params);
    if (dataUrl) setPlaybackPreviews(previous => ({ ...previous, [params.sceneId]: dataUrl }));
  };
  return <div className="mt-3 rounded-xl border border-slate-700 p-3 text-xs text-slate-300 space-y-2" aria-live="polite">
    <p>Original, Stock e IA se reparten por tiempo · clips de 2–3 s. La generación automática de vídeo IA desde Construir está desactivada; los planes y medios IA ya guardados se conservan. Visuales ofrece un ensayo Canvas independiente de Construir; Gráficos sigue siendo una capa superpuesta.</p>
    {summary && <>
      <p>{summary.completed}/{summary.total} clips guardados · {
        { ready: 'Plan listo; medios pendientes', running: 'En ejecución', paused: 'Pausado', incomplete: 'Pendiente', complete: 'Montaje completo' }[summary.status]}</p>
      <p>Mezcla solicitada: Original {Math.max(0, 100 - summary.requestedStockPercent - summary.requestedAiPercent)} % /
        Stock {summary.requestedStockPercent} % / IA {summary.requestedAiPercent} %.
        Plan: Original {summary.originalSeconds.toFixed(2)} s / Stock {summary.stockSeconds.toFixed(2)} s /
        IA {summary.aiSeconds.toFixed(2)} s. Obtenido: Stock {summary.obtainedStockSeconds.toFixed(2)} s /
        IA {summary.obtainedAiSeconds.toFixed(2)} s.</p>
      {summary.outputFormat
        ? <p>Formato fijado por este plan: {summary.outputFormat.aspectRatio} · {summary.outputFormat.width}×{summary.outputFormat.height}{outputFormatLocked ? ' · bloqueado; cambia creando una nueva versión' : ''}</p>
        : <p className="text-amber-300">Este plan antiguo no contiene un formato verificable. Elige un formato y crea una nueva versión antes de construir.</p>}
      {summary.allocationMessage && <p className="text-amber-300">{summary.allocationMessage}</p>}
      {testableStockScenes.length > 0 && summary.status !== 'complete' && <details open className="rounded-lg border border-indigo-800 p-2">
        <summary className="cursor-pointer text-indigo-200">Prueba visual de una escena Stock</summary>
        <p className="mt-1 text-slate-400">Usa este plan y su formato fijado. Solo buscará y evaluará la escena elegida; si se acepta, guardará su clip dentro del plan. No crea un plan, no ejecuta las demás escenas y no modifica la timeline.</p>
        <label className="mt-2 block">Escena
          <select value={selectedTestScene?.id || ''} onChange={event => setSceneTestId(event.target.value)}
            className="ml-2 max-w-full rounded bg-slate-900 border border-slate-600 px-2 py-1">
            {testableStockScenes.map(scene => <option key={scene.id} value={scene.id}>{scene.id.slice(-6)} · {scene.text.trim()}</option>)}
          </select>
        </label>
        {selectedTestScene?.visualProposal && <div className="mt-1 text-slate-400">
          {selectedTestScene.visualProposal.idea} · {selectedTestScene.visualProposal.relation === 'literal' ? 'literal' : 'metáfora'} · {selectedTestScene.visualProposal.rationale}
        </div>}
        {selectedTestScene && <button disabled={busy || working !== null} onClick={async () => {
          setWorking(selectedTestScene.id);
          try { await onReviewStockScene({ projectPath: summary.projectPath, planId: summary.id,
            revision: summary.revision, sceneId: selectedTestScene.id }); }
          finally { setWorking(null); }
        }} className="mt-2 rounded bg-indigo-700 px-3 py-2 disabled:opacity-40">
          {working === selectedTestScene.id ? 'Evaluando solo esta escena…' : 'Evaluar solo esta escena Stock'}
        </button>}
      </details>}
      {summary.visualReviews.length > 0 && <details>
        <summary className="cursor-pointer text-indigo-300">Decisiones visuales guardadas ({summary.visualReviews.length})</summary>
        <div className="mt-2 space-y-3">{summary.visualReviews.map(item => {
          const review = item.review;
          const interval = review.candidates.find(candidate => candidate.id === review.chosenCandidateId)
            ?.intervals.find(option => option.id === review.chosenIntervalId);
          return <section key={item.id + '-' + item.reviewNumber} className="rounded-lg border border-slate-700 p-2 space-y-1">
            <div><b>{item.id}</b> · {item.text} · evaluación {item.reviewNumber}{item.historical ? ' · intento anterior' : ''}</div>
            {item.visualProposal && <div className="text-slate-400">{item.visualProposal.idea} · {item.visualProposal.relation === 'literal' ? 'literal' : 'metáfora'} · {item.visualProposal.rationale}
              {item.visualProposal.essentialElements?.length
                ? <div>Esencial: {item.visualProposal.essentialElements.join(', ')}{item.visualProposal.optionalDetails?.length ? ' · Opcional: ' + item.visualProposal.optionalDetails.join(', ') : ' · Sin detalles opcionales'}</div>
                : <div>Propuesta histórica: se determina lo esencial desde la narración; su composición no es un requisito.</div>}</div>}
            <div>{review.method === 'siwc-vision' ? 'Evaluación visual automática' : 'Revisión manual'} · {review.providerId} · {review.actualModelId || review.requestedModelId}</div>
            <div className="text-slate-400">{review.chosenCandidateId || 'Sin candidato elegido'}{interval ? ' · ' + interval.startSeconds.toFixed(2) + '–' + (interval.startSeconds + interval.durationSeconds).toFixed(2) + ' s' : ''}{review.chosenCropId ? ' · encuadre ' + review.chosenCropId : ''}</div>
            <div>{review.reason}</div>
            {item.searches.length > 0 && <details><summary className="cursor-pointer text-slate-400">Búsquedas guardadas ({item.searches.length})</summary>
              <div className="mt-1 space-y-1">{item.searches.map((search, index) => <div key={search.providerId + search.query + index}>
                {search.providerId} · “{search.query}” · {search.status}{search.cacheHit ? ' · caché' : ''} · {search.candidatesReceived} resultados · {search.responseBytes ?? '—'} bytes · {search.durationMs ?? '—'} ms
              </div>)}</div>
            </details>}
            <details><summary className="cursor-pointer text-slate-400">Comparar candidatos y fotogramas</summary>
              <div className="mt-1 space-y-2">{review.candidates.map(candidate => <div key={candidate.id} className="rounded border border-slate-700 p-2">
                <div>{candidate.providerId}:{candidate.id} · {candidate.title || 'Sin título'} · {candidate.width}×{candidate.height} · {candidate.sourceDurationSeconds.toFixed(2)} s</div>
                <div className="text-slate-500">{candidate.tags?.join(', ')}</div>
                <div className="space-y-1">{review.samples.filter(sample => sample.candidateId === candidate.id).map(sample => {
                  const sampleInterval = candidate.intervals.find(option => option.id === sample.intervalId);
                  const sampleCrop = candidate.cropOptions.find(option => option.id === sample.cropId);
                  const range = sampleInterval
                    ? `${sampleInterval.startSeconds.toFixed(2)}–${(sampleInterval.startSeconds + sampleInterval.durationSeconds).toFixed(2)} s`
                    : sample.intervalId;
                  const cropLabel = sampleCrop ? `${sampleCrop.label} (${sample.cropId})` : sample.cropId;
                  return <div key={sample.id} className="inline-block align-top m-1">
                  <button onClick={() => loadPreview({ projectPath: summary.projectPath, planId: summary.id,
                    revision: summary.revision, sceneId: item.id, sampleId: sample.id })}
                    aria-label={`${candidate.id} · intervalo ${range} · encuadre ${cropLabel} · muestra ${sample.timeSeconds.toFixed(2)} s`}
                    title={`${candidate.id} · intervalo ${range} · encuadre ${cropLabel} · instante de origen ${sample.timeSeconds.toFixed(2)} s`}
                    className="rounded border border-slate-600 p-1 text-slate-400">{range} · {cropLabel} · t={sample.timeSeconds.toFixed(2)} s · ver</button>
                  {previews[sample.id] && <img src={previews[sample.id]} alt={'Muestra visual de ' + candidate.id + ' en ' + sample.timeSeconds.toFixed(2) + ' segundos'}
                    className="mt-1 w-64 max-w-full rounded border border-slate-700" />}
                </div>})}</div>
              </div>)}</div>
            </details>
            <div className="text-slate-500">{review.sampleLayout === 'single-crop'
              ? 'Cada muestra es el recorte exacto indicado y se compara en dos tiempos del intervalo. Las muestras no prueban por sí solas toda la reproducción.'
              : 'Evidencia histórica de paneles combinados; no identifica de forma inequívoca el recorte elegido.'} Reproduce este preview para comprobar el fragmento completo de {review.playbackPreview?.durationSeconds.toFixed(2) || '—'} s.</div>
            <button disabled={!review.playbackPreview} onClick={() => loadPlaybackPreview({ projectPath: summary.projectPath,
              planId: summary.id, revision: summary.revision, sceneId: item.id })}
              className="rounded border border-slate-600 px-2 py-1 disabled:opacity-40">Cargar reproducción del fragmento</button>
            {playbackPreviews[item.id] && <video controls preload="metadata" src={playbackPreviews[item.id]}
              className="mt-1 max-h-64 max-w-full rounded border border-slate-700" />}
          </section>;
        })}</div>
      </details>}
      <details>
        <summary className="cursor-pointer text-slate-400">Origen de la dirección</summary>
        {originStatus === 'unrecorded'
          ? <p className="mt-1">Origen no registrado. Este plan es anterior al registro de proveedor y modelo.</p>
          : originStatus === 'not-required'
            ? <p className="mt-1">No se necesitó una solicitud de dirección para este plan.</p>
            : <>
              <p className="mt-1">Estado: {originStatus === 'recorded' ? 'registrado' : originStatus === 'partial' ? 'parcial' : 'pendiente'}.</p>
              <ul className="mt-1 space-y-1">{summary.directionAttempts.map(attempt =>
                <li key={attempt.id}>
                  {providerLabel(attempt.providerId)} · solicitado {attempt.requestedModelId}
                  {attempt.actualModelId ? ' · devuelto ' + attempt.actualModelId : ''}
                  {attempt.providerRequestId ? ' · solicitud ' + attempt.providerRequestId : ''}
                  {attempt.providerResponseId ? ' · respuesta ' + attempt.providerResponseId : ''}
                  {' · ' + attemptLabel(attempt.result) + ' · ' + new Date(attempt.startedAt).toLocaleString()}
                  {attempt.endedAt ? '–' + new Date(attempt.endedAt).toLocaleTimeString() : ''}
                  {attempt.error ? ' · ' + attempt.error.code : ''}
                </li>)}</ul>
            </>}
      </details>
      {summary.pending.some(item => item.error || item.stockReviewRequired) && <details>
        <summary className="cursor-pointer text-amber-300">Escenas que necesitan atención</summary>
        <div className="space-y-3 mt-2">{summary.pending.filter(item => item.error || item.stockReviewRequired).map(scene => {
          const review = scene.stockVisualReview;
          const candidate = review?.candidates.find(item => item.id === (choices[scene.id]?.candidateId || review.chosenCandidateId)) ||
            review?.candidates[0];
          const interval = candidate?.intervals.find(item => item.id === (choices[scene.id]?.intervalId || review?.chosenIntervalId)) ||
            candidate?.intervals[0];
          const crop = candidate?.cropOptions.find(item => item.id === (choices[scene.id]?.cropId || review?.chosenCropId)) ||
            candidate?.cropOptions[0];
          const choice = candidate && interval && crop ? { candidateId: candidate.id, intervalId: interval.id, cropId: crop.id } : null;
          const key = scene.id;
          const remainingSearches = remainingStockSearchBudget(scene);
          const requestedQueries = (queries[scene.id] ?? (scene.searchQueries || []).join('\n'))
            .split(/\r?\n/).map(value => value.trim()).filter(Boolean);
          const reformulationError = stockSearchReformulationError(scene, requestedQueries);
          return <section key={scene.id} className="rounded-lg border border-slate-700 p-2 space-y-2">
            <div><b>{scene.id}</b> · {scene.text}</div>
            {scene.visualProposal && <div className="text-slate-300">
              <div><span className="text-indigo-300">Idea:</span> {scene.visualProposal.idea}</div>
              <div><span className="text-indigo-300">Busca:</span> {scene.visualProposal.visibleTarget} · {scene.visualProposal.relation === 'literal' ? 'literal' : 'metáfora'}</div>
              {scene.visualProposal.essentialElements?.length
                ? <div><span className="text-indigo-300">Esencial:</span> {scene.visualProposal.essentialElements.join(', ')} · <span className="text-indigo-300">Opcional:</span> {scene.visualProposal.optionalDetails?.join(', ') || 'sin detalles opcionales'}</div>
                : <div className="text-slate-400">Propuesta histórica: el criterio esencial se deriva de la narración; los detalles de composición no son obligatorios.</div>}
              <div className="text-slate-400">{scene.visualProposal.rationale}</div>
            </div>}
            {scene.stockSearches?.length ? <details><summary className="cursor-pointer text-slate-400">Consultas y evaluación por metadatos ({scene.stockSearches.length})</summary>
              <div className="mt-1 space-y-2">{scene.stockSearches.map((search, index) => <div key={search.providerId + search.query + index} className="rounded border border-slate-700 p-2">
                <div>{search.providerId} · “{search.query}” · {search.status}{search.cacheHit ? ' · caché' : ''} · {search.candidatesReceived} resultados · {search.responseBytes ?? '—'} bytes · {search.durationMs ?? '—'} ms</div>
                {search.candidates.map(candidate => <div key={candidate.providerId + ':' + candidate.id} className="ml-2 text-slate-400">
                  #{candidate.responseRank}{candidate.evaluationOrder ? ' / evaluación ' + candidate.evaluationOrder : ''} · {candidate.providerId}:{candidate.id} · {candidate.decision} · relevancia {candidate.relevanceScore.toFixed(2)} · {candidate.title || candidate.tags?.join(', ') || 'sin descripción'}
                  {candidate.reasons.length ? ' · ' + candidate.reasons.join('; ') : ''}
                </div>)}
              </div>)}</div>
            </details> : null}
            {scene.error?.message && <p className="text-amber-300">{scene.error.message}</p>}
            {review && <>
              <p className="text-slate-400">
                {review.method === 'siwc-vision' ? 'Evaluación automática de fotogramas' : 'Revisión manual disponible'}
                {review.requestedModelId ? ' · ' + review.providerId + ' · ' + review.requestedModelId : ''}
                {review.actualModelId ? ' · modelo devuelto ' + review.actualModelId : ''}
                {review.durationMs !== undefined ? ' · ' + review.durationMs + ' ms' : ''}
              </p>
              {review.reason && <p>{review.reason}</p>}
              {review.inputTokens !== undefined && <p className="text-slate-500">Tokens reportados: {review.inputTokens} entrada / {review.outputTokens || 0} salida.</p>}
              <p className="text-slate-500">Las muestras representan fotogramas en los tiempos indicados; no confirman por sí solas la reproducción completa del tramo.</p>
              <div className="space-y-2">{review.candidates.map(item => {
                const samples = review.samples.filter(sample => sample.candidateId === item.id);
                const chosen = choice?.candidateId === item.id;
                return <div key={item.id} className={'rounded border p-2 ' + (chosen ? 'border-indigo-500' : 'border-slate-700')}>
                  <div className="font-semibold">{item.providerId}:{item.id} · {item.title || 'Sin título'}</div>
                  <div className="text-slate-500">{item.width}×{item.height} · {item.sourceDurationSeconds.toFixed(2)} s · {item.tags?.join(', ')}</div>
                  <div className="text-slate-500">Preview: {item.previewBytes} bytes · {item.previewMs} ms · caché {item.previewCacheHit ? 'sí' : 'no'}.
                    {item.sourceDownloaded ? ' Fuente final: ' + item.sourceBytes + ' bytes · ' + item.sourceMs + ' ms · caché ' + (item.sourceCacheHit ? 'sí' : 'no') + '.' : ' La fuente completa se descarga solo tras elegir este candidato.'}</div>
                  <details className="mt-1"><summary className="cursor-pointer text-slate-400">Muestras de este candidato ({samples.length})</summary>
                    <div className="space-y-1">{samples.map(sample => {
                      const sampleInterval = item.intervals.find(option => option.id === sample.intervalId);
                      const sampleCrop = item.cropOptions.find(option => option.id === sample.cropId);
                      const range = sampleInterval
                        ? `${sampleInterval.startSeconds.toFixed(2)}–${(sampleInterval.startSeconds + sampleInterval.durationSeconds).toFixed(2)} s`
                        : sample.intervalId;
                      const cropLabel = sampleCrop ? `${sampleCrop.label} (${sample.cropId})` : sample.cropId;
                      return <div key={sample.id} className="inline-block align-top m-1">
                      <button onClick={() => loadPreview({ projectPath: summary.projectPath, planId: summary.id,
                        revision: summary.revision, sceneId: scene.id, sampleId: sample.id })}
                        aria-label={`${item.id} · intervalo ${range} · encuadre ${cropLabel} · muestra ${sample.timeSeconds.toFixed(2)} s`}
                        title={`${item.id} · intervalo ${range} · encuadre ${cropLabel} · instante de origen ${sample.timeSeconds.toFixed(2)} s`}
                        className="rounded border border-slate-600 p-1 text-slate-400">
                        {range} · {cropLabel} · t={sample.timeSeconds.toFixed(2)} s · ver
                      </button>
                      {previews[sample.id] && <img src={previews[sample.id]} alt={'Fotogramas de ' + item.id + ' a ' +
                        sample.timeSeconds.toFixed(2) + ' segundos'} className="mt-1 w-64 max-w-full rounded border border-slate-700" />}
                    </div>})}</div>
                  </details>
                  <button disabled={working !== null} onClick={() => setChoice(scene.id, {
                    candidateId: item.id, intervalId: item.intervals[0]?.id || '',
                    cropId: item.cropOptions[0]?.id || '',
                  })} className="mt-1 rounded border border-slate-600 px-2 py-1 disabled:opacity-50">
                    {chosen ? 'Candidato seleccionado' : 'Elegir este candidato'}
                  </button>
                  {chosen && <>
                    <label className="ml-2">Intervalo
                      <select value={choice?.intervalId} onChange={event => setChoice(scene.id, { ...choice!, intervalId: event.target.value })}
                        className="ml-1 rounded bg-slate-900 border border-slate-600 px-1">
                        {item.intervals.map(option => <option key={option.id} value={option.id}>
                          {option.startSeconds.toFixed(2)}–{(option.startSeconds + option.durationSeconds).toFixed(2)} s
                        </option>)}
                      </select>
                    </label>
                    <label className="ml-2">Encuadre
                      <select value={choice?.cropId} onChange={event => setChoice(scene.id, { ...choice!, cropId: event.target.value })}
                        className="ml-1 rounded bg-slate-900 border border-slate-600 px-1">
                        {item.cropOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                      </select>
                    </label>
                  </>}
                </div>;
              })}</div>
              {choice && <button disabled={working !== null || busy} onClick={async () => {
                setWorking(key);
                try { await onResolveStockReview({ projectPath: summary.projectPath, planId: summary.id,
                  revision: summary.revision, sceneId: scene.id, ...choice }); }
                finally { setWorking(null); }
              }} className="rounded bg-emerald-800 px-2 py-1.5 disabled:opacity-50">
                Aprobar manualmente candidato, intervalo y encuadre
              </button>}
              {review.status === 'pending' && <div className="border-t border-slate-700 pt-2">
                <label className="block text-slate-400">Reformular búsqueda · búsquedas restantes: {remainingSearches} (hasta 3 candidatos cada una)
                  <textarea value={queries[scene.id] ?? (scene.searchQueries || []).join('\n')}
                    onChange={event => setQueries(previous => ({ ...previous, [scene.id]: event.target.value }))}
                    className="mt-1 block w-full rounded bg-slate-950 border border-slate-700 p-2" rows={2} />
                </label>
                <p className="text-slate-500">Guardar la consulta conserva este intento. Después vuelve a evaluar solo esta escena para iniciar la búsqueda y revisar los candidatos.</p>
                {reformulationError && <p className="text-amber-300">{reformulationError}</p>}
                <button disabled={working !== null || busy || (scene.stockReviewRound || 1) >= 2 || !!reformulationError}
                  onClick={async () => {
                    setWorking(key);
                    try { await onReformulateSearch({ projectPath: summary.projectPath, planId: summary.id,
                      revision: summary.revision, sceneId: scene.id, queries: requestedQueries });
                      setSceneTestId(scene.id); }
                    finally { setWorking(null); }
                  }} className="mt-1 rounded border border-indigo-500 px-2 py-1.5 disabled:opacity-40">
                  {(scene.stockReviewRound || 1) >= 2 ? 'Ronda adicional agotada' : 'Guardar reformulación'}
                </button>
              </div>}
            </>}
            {!review && <span className="text-slate-400">Sin muestras guardadas; revisa el error de la escena.</span>}
            {!review && scene.stockReviewRequired && <div className="border-t border-slate-700 pt-2">
              <p className="text-amber-300">La búsqueda no dejó candidatos revisables. Puedes reformularla explícitamente; no se sustituirá por Original.</p>
              <label className="block text-slate-400">Reformular búsqueda · búsquedas restantes: {remainingSearches} (hasta 3 candidatos cada una)
                <textarea value={queries[scene.id] ?? (scene.searchQueries || []).join('\n')}
                  onChange={event => setQueries(previous => ({ ...previous, [scene.id]: event.target.value }))}
                  className="mt-1 block w-full rounded bg-slate-950 border border-slate-700 p-2" rows={2} />
              </label>
              {reformulationError && <p className="text-amber-300">{reformulationError}</p>}
              <button disabled={working !== null || busy || (scene.stockReviewRound || 1) >= 2 || !!reformulationError}
                onClick={async () => {
                  setWorking(key);
                  try { await onReformulateSearch({ projectPath: summary.projectPath, planId: summary.id,
                    revision: summary.revision, sceneId: scene.id, queries: requestedQueries });
                    setSceneTestId(scene.id); }
                  finally { setWorking(null); }
                }} className="mt-1 rounded border border-indigo-500 px-2 py-1.5 disabled:opacity-40">
                {(scene.stockReviewRound || 1) >= 2 ? 'Ronda adicional agotada' : 'Guardar reformulación'}
              </button>
            </div>}
          </section>;
        })}</div>
      </details>}
      {!busy && <button disabled={!canContinue} onClick={onContinue}
        className="rounded bg-emerald-800 px-3 py-2 disabled:opacity-40">
        {summary.status === 'complete' ? 'Restaurar montaje guardado' : summary.status === 'ready' ? 'Construir medios pendientes' : 'Continuar pendientes'}
      </button>}
    </>}
    {!busy && <button disabled={!canContinue} onClick={onPlanOnly}
      className="rounded border border-indigo-500 px-3 py-2 text-indigo-200 disabled:opacity-40">
      Solo planificar
    </button>}
    {busy && <button onClick={onCancel} className="rounded bg-slate-700 px-3 py-2">Cancelar y conservar avance</button>}
    {!busy && reason && <p className="text-amber-300">{reason}</p>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
  </div>;
}
