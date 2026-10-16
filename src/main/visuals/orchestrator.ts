import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { resolveOutputFormat } from '../../shared/build-plan';
import type { DirectorInput } from '../../shared/director';
import type { DirectorProviderId } from '../../shared/director-provider';
import type { VisualsAutomaticResult, VisualsProgress } from '../../shared/visuals';
import type { SiwcRuntime } from '../siwc/runtime';
import { loadLocalCandidates, shortlistLocalCandidates } from './local-catalog.ts';
import type { JevClient } from './jev';

type JsonRecord = Record<string, any>;
type Progress = (progress: VisualsProgress) => void;

const readJson = async (file: string): Promise<JsonRecord> => JSON.parse(await fs.readFile(file, 'utf8'));
const writeJson = async (file: string, value: unknown) => {
  const temp = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(temp, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(temp, file);
};
const safeProjectState = (value: JsonRecord) => value && typeof value === 'object' && !Array.isArray(value);

function normalizeSegments(state: JsonRecord) {
  const source = Array.isArray(state.localMixScenes) && state.localMixScenes.length ? state.localMixScenes
    : Array.isArray(state.newAudioSegments) && state.newAudioSegments.length
      ? state.newAudioSegments : state.transcriptSegments;
  if (!Array.isArray(source) || !source.length) throw Object.assign(new Error('El proyecto activo no tiene segmentos temporizados para Visuales.'), { code: 'SEGMENTS_MISSING' });
  const seen = new Set<string>();
  const segments = source.map((item: JsonRecord, index: number) => {
    const start = Number(item.start ?? item.startSeconds);
    const end = Number(item.end ?? item.endSeconds ?? (start + Number(item.durationSeconds || item.duration)));
    const text = typeof item.text === 'string' ? item.text.trim() : typeof item.narration === 'string' ? item.narration.trim() : '';
    if (!Number.isFinite(start) || start < 0 || !Number.isFinite(end) || end <= start || !text)
      throw Object.assign(new Error(`El segmento ${index + 1} no tiene narración, inicio y fin válidos.`), { code: 'SEGMENT_INVALID' });
    let id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `clip-${Math.round(start * 1000)}-${index + 1}`;
    if (seen.has(id)) throw Object.assign(new Error(`El segmento repite el ID ${id}.`), { code: 'SEGMENT_ID_DUPLICATE' });
    seen.add(id);
    return { id, text, start, end, duration: end - start, format: item.format || state.aspectRatio || '9:16' };
  });
  return segments;
}

export async function directVisualsFromProject(options: {
  userDataPath: string;
  sourceProjectPath: string | null;
  providerId: DirectorProviderId;
  modelId: string;
  siwc: SiwcRuntime;
  jev?: JevClient;
  onProgress?: Progress;
}): Promise<VisualsAutomaticResult> {
  const totalStarted = performance.now();
  const libraryRoot = path.join(options.userDataPath, 'visuals-library');
  const attemptsRoot = path.join(libraryRoot, 'test-projects');
  const attemptId = `direccion-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const projectPath = path.join(attemptsRoot, attemptId);
  const record: JsonRecord = { schemaVersion: 1, attemptId, createdAt: new Date().toISOString(), status: 'starting',
    simulated: false, inputSource: null, segments: [], decisions: [], metrics: { modelCatalogMs: null, modelInferenceMs: null,
      selectionMs: null, searchMs: null, downloadMs: null, preparationMs: null, renderMs: null, totalMs: null }, modelRequest: null };
  await fs.mkdir(projectPath, { recursive: true });
  const save = async () => {
    record.metrics.totalMs = Math.round(performance.now() - totalStarted);
    await writeJson(path.join(projectPath, 'visuals-attempt.json'), record);
  };
  try {
    if (options.providerId !== 'chatgpt') throw Object.assign(new Error('Visuales requiere ChatGPT como director. El proveedor seleccionado no se sustituirá ni se usará como fallback.'), { code: 'CHATGPT_REQUIRED' });
    if (!options.sourceProjectPath) throw Object.assign(new Error('Abre el proyecto de prueba con transcripción y segmentos temporizados.'), { code: 'PROJECT_REQUIRED' });
    const statePath = path.join(options.sourceProjectPath, 'project-state.json');
    const state = await readJson(statePath);
    if (!safeProjectState(state)) throw Object.assign(new Error('No se pudo leer el estado del proyecto seleccionado.'), { code: 'PROJECT_STATE_INVALID' });
    const segments = normalizeSegments(state);
    const scriptText = [state.aiScript, state.originalTranscriptText, ...segments.map((segment: any) => segment.text)]
      .find(value => typeof value === 'string' && value.trim())?.trim() || segments.map((segment: any) => segment.text).join(' ');
    record.inputSource = { projectName: path.basename(options.sourceProjectPath), segmentCount: segments.length,
      format: state.aspectRatio || segments[0].format, audioPathUsed: false };
    record.segments = segments;

    options.onProgress?.({ stage: 'chatgpt', message: 'Comprobando cuenta y catálogo de modelos ChatGPT.' });
    const authState = await options.siwc.getState();
    const profileId = authState.activeProfileId;
    const profile = profileId && authState.profiles.find(item => item.id === profileId && item.connected && item.planUsageEnabled);
    if (!profileId || !profile) throw Object.assign(new Error('Conecta una cuenta ChatGPT activa con permiso de uso del plan desde Visuales.'), { code: 'CHATGPT_ACCOUNT_REQUIRED' });
    const modelsStarted = performance.now();
    const models = await options.siwc.listModels(profileId);
    record.metrics.modelCatalogMs = Math.round(performance.now() - modelsStarted);
    const modelId = options.modelId.trim();
    if (!modelId || !models.some(model => model.slug === modelId))
      throw Object.assign(new Error('Elige en Cipher un modelo ChatGPT disponible para la cuenta activa.'), { code: 'CHATGPT_MODEL_REQUIRED' });

    const [{ chatGPTDirector }, { validateDirectorProposal }] = await Promise.all([
      import('../director/chatgpt'),
      import('../director/validate'),
    ]);

    const fps = 30;
    const input: DirectorInput = {
      schemaVersion: 1, scriptText, fps,
      scenes: segments.map((segment: any, index: number) => ({
        id: segment.id, phraseIndex: index, text: segment.text,
        // This private direction request does not enter the source quota planner.
        category: 'original', startFrame: Math.round(segment.start * fps),
        frames: Math.max(1, Math.round(segment.duration * fps)),
        contextBefore: segments.slice(Math.max(0, index - 2), index).map((item: any) => item.text),
        contextAfter: segments.slice(index + 1, index + 3).map((item: any) => item.text),
      })),
    };
    const metadata: { actualModelId?: string; providerRequestId?: string; providerResponseId?: string } = {};
    const modelStarted = performance.now();
    options.onProgress?.({ stage: 'chatgpt', message: `ChatGPT dirige ${segments.length} clips sin cambiar su segmentación.` });
    const proposal = await chatGPTDirector(options.siwc, profileId, modelId).propose(input, new AbortController().signal, value => Object.assign(metadata, value));
    const decisions = validateDirectorProposal(input, proposal);
    record.metrics.modelInferenceMs = Math.round(performance.now() - modelStarted);
    record.modelRequest = { provider: 'chatgpt', requestedModel: modelId, actualModel: metadata.actualModelId || null,
      requestId: metadata.providerRequestId || null, responseId: metadata.providerResponseId || null,
      durationMs: record.metrics.modelInferenceMs };
    record.decisions = decisions;
    const selectionStarted = performance.now();
    const catalogs = new Map<string, Awaited<ReturnType<typeof loadLocalCandidates>>>();
    record.structuredScenes = [];
    for (const scene of input.scenes) {
      const decision = decisions.find(item => item.id === scene.id)!;
      // EL PROYECTO DICE 'vertical'; EL INDICE DE PLANTILLAS DICE '9:16'. Pasar el valor crudo
      // descartaba las 40 plantillas EN SILENCIO -- `local-catalog.ts:50` compara
      // `template.format.aspectRatio !== aspectRatio`, y "9:16" nunca es "vertical". Las
      // imagenes no se filtran por aspecto, asi que seguian llegando: la firma era 8 imagenes
      // y 0 plantillas en TODAS las escenas, y parecia que Jev no encontraba nada adecuado.
      // `resolveOutputFormat` ya traduce los dos vocabularios y es la que usa el planificador.
      const format = resolveOutputFormat(state.aspectRatio || '9:16')?.aspectRatio ?? '9:16';
      const catalogKey = format + ':' + scene.frames;
      if (!catalogs.has(catalogKey)) catalogs.set(catalogKey,
        await loadLocalCandidates(options.userDataPath, format, scene.frames));
      const candidates = shortlistLocalCandidates(catalogs.get(catalogKey)!,
        decision.visualIntent + ' ' + (decision.visualProposal?.essentialElements || []).join(' '));
      record.structuredScenes.push({
        id: scene.id, startFrame: scene.startFrame, endFrame: scene.startFrame + scene.frames,
        frames: scene.frames, fps, start: scene.startFrame / fps,
        end: (scene.startFrame + scene.frames) / fps, duration: scene.frames / fps,
        visualIntent: decision.visualIntent, requirements: decision.visualProposal?.essentialElements || [],
        candidates, selection: null, pendingReason: candidates.length ? 'JEV_UNAVAILABLE' : 'NO_LOCAL_MATCH',
      });
    }
    record.metrics.selectionMs = Math.round(performance.now() - selectionStarted);
    if (!options.jev) throw Object.assign(new Error('No se inicializó el adaptador TypeSafe Jev.'), { code: 'JEV_UNAVAILABLE' });
    const jevModels = await options.jev.models();
    if (!jevModels.includes('jev-latest')) throw Object.assign(new Error('La cuenta TypeSafe no ofrece jev-latest; revisa su catálogo antes de elegir otro modelo.'), { code: 'JEV_MODEL_UNAVAILABLE' });
    for (const scene of record.structuredScenes) {
      if (!scene.candidates.length) continue;
      options.onProgress?.({ stage: 'jev', message: 'Jev evalúa candidatos locales de ' + scene.id });
      scene.selection = await options.jev.select({ id: scene.id, visualIntent: scene.visualIntent,
        requirements: scene.requirements }, scene.candidates, 'jev-latest');
      scene.pendingReason = scene.selection.candidate ? 'RENDER_INTEGRATION_PENDING' : 'NONE_ADEQUATE';
      await save();
    }
    record.status = 'selected-local-render-pending';
    record.blocker = 'Decisiones reales de Jev registradas por escena. Falta completar su preparación y render automático antes del montaje.';
    options.onProgress?.({ stage: 'jev', message: record.blocker });
    await save();
    return { success: false, simulated: false, projectPath, directedClips: decisions.length,
      modelRequest: { provider: 'chatgpt', requestedModel: modelId, actualModel: metadata.actualModelId,
        durationMs: record.metrics.modelInferenceMs, requestId: metadata.providerRequestId, responseId: metadata.providerResponseId },
      code: 'VISUALS_RENDER_PENDING', error: record.blocker };
  } catch (error: any) {
    record.status = 'blocked';
    record.blocker = String(error?.message || error);
    record.errorCode = typeof error?.code === 'string' ? error.code : 'VISUALS_DIRECTOR_FAILED';
    await save();
    return { success: false, simulated: false, projectPath, directedClips: record.decisions?.length || 0,
      modelRequest: record.modelRequest?.provider ? record.modelRequest : null,
      code: record.errorCode, error: record.blocker };
  }
}
