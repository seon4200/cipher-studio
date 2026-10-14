// No Electron, API credentials or user projects. Uses isolated temporary media.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawnSync, spawn } = require('node:child_process');
let temp, source, audio, model, storage, media, BuildRunner, direct;
const visualProposal = { idea: 'Esfuerzo', visibleTarget: 'persona practicando', relation: 'metaphorical', rationale: 'La acción ilustra la frase sin afirmarla como hecho.', essentialElements: ['persona practicando'], optionalDetails: [] };
const visualOptions = (planId, planRevision = 1, decision = 'choose') => ({ planId, planRevision,
  providerId: 'chatgpt', requestedModelId: 'gpt-6-luna', evaluate: async input => {
    const candidate = input.candidates[0], interval = candidate.intervals[1] || candidate.intervals[0], crop = candidate.crops[0];
    return { planId: input.planId, planRevision: input.planRevision, sceneId: input.sceneId, decision,
      candidateId: decision === 'choose' ? candidate.id : undefined, intervalId: decision === 'choose' ? interval.id : undefined,
      cropId: decision === 'choose' ? crop.id : undefined, reason: 'Respuesta simulada focalizada.', requestedModelId: 'gpt-6-luna',
      actualModelId: 'gpt-6-luna', evaluatedAt: new Date().toISOString(), durationMs: 12 };
  } });
const noop = () => {};

before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-1b-'));
  const compiler = process.env.CIPHER_TSC || require.resolve('typescript/lib/tsc.js');
  const compiled = spawnSync(process.execPath, [compiler, '--target', 'es2020', '--module', 'commonjs',
    '--moduleResolution', 'node', '--strict', '--noUnusedLocals', '--skipLibCheck', '--esModuleInterop',
    '--rootDir', 'src', '--outDir', path.join(temp, 'compiled'),
    'src/shared/build-plan.ts', 'src/main/build/runner.ts'], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  model = require(path.join(temp, 'compiled/shared/build-plan.js'));
  storage = require(path.join(temp, 'compiled/main/build/storage.js'));
  media = require(path.join(temp, 'compiled/main/build/media.js'));
  ({ BuildRunner } = require(path.join(temp, 'compiled/main/build/runner.js')));
  const { createSceneDirector } = require(path.join(temp, 'compiled/main/build/director.js'));
  direct = createSceneDirector({ id: 'recovery-test', propose: async input => ({
    scenes: input.scenes.map(s => ({ id: s.id, visualIntent: 'Oleaje en la costa', visualProposal,
      searchQueries: ['ocean waves', 'coastal surf'], keyword: 'ocean waves', sourceStart: s.startFrame / input.fps })),
  }) });
  source = path.join(temp, 'vídeo fuente #1.mp4');
  audio = path.join(temp, 'audio principal.wav');
  await media.command('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=30',
    '-t', '8', '-c:v', 'libx264', '-g', '120', '-pix_fmt', 'yuv420p', source]);
  await media.command('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-t', '6.2', audio]);
});
after(async () => { if (temp) await fs.rm(temp, { recursive: true, force: true }); });

async function input(name, weights = [100, 0, 0]) {
  const projectPath = path.join(temp, name);
  await fs.mkdir(projectPath, { recursive: true });
  return { projectPath, scriptText: 'Primera frase. Segunda frase.', audioPath: audio, audioDuration: 6.2,
    videoPath: source, weights, aspectRatio: '16:9', originalAudio: true,
    segments: [{ start: 0, end: 3.7, text: 'Primera frase.' }, { start: 4, end: 6, text: 'Segunda frase.' }] };
}
async function prepare(scene, spec, output, signal) {
  const result = await media.cutMedia(source, output, scene.sourceStart, scene.frames, spec.aspectRatio, signal, 160);
  return { ...result, path: output, sourcePath: source, provider: scene.category };
}

test('reopens a plan through an equivalent Windows folder alias and preserves its media paths', async () => {
  const spec = await input('path-alias', [100, 0, 0]);
  const built = await new BuildRunner({
    fingerprint: async () => 'path-alias-fingerprint',
    prepare: async (scene, _input, output) => ({ path: output, sha256: `hash-${scene.id}`,
      frames: scene.frames, duration: scene.frames / 30, sourcePath: source,
      sourceStart: scene.sourceStart, provider: 'original' }),
    validate: async (file, frames, _signal, hash) => ({ path: file, sha256: hash || 'unused', frames, duration: frames / 30 }),
  }).run(spec, 'new', null, noop);
  assert.equal(built.summary.status, 'complete');

  const alias = path.join(temp, 'path-alias-junction');
  await fs.symlink(spec.projectPath, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const reopened = await storage.loadPlan(alias);
  assert.equal(reopened.id, built.summary.id);
  assert.equal(reopened.projectPath, spec.projectPath);
  assert.equal(reopened.scenes.filter(scene => scene.result).length, built.summary.total);
  assert.ok(reopened.scenes.filter(scene => scene.result).every(scene =>
    path.resolve(scene.result.path).toLowerCase() ===
      path.resolve(spec.projectPath, 'materiales', 'builds', reopened.id, `${scene.id}.mp4`).toLowerCase()));

  const foreign = path.join(temp, 'path-alias-foreign');
  await fs.mkdir(path.join(foreign, 'build'), { recursive: true });
  await fs.copyFile(storage.planFile(spec.projectPath), storage.planFile(foreign));
  await assert.rejects(storage.loadPlan(foreign), /pertenece a otra carpeta/);
});

test('the allocator redistributes complete 2–3 s clips and previews the nearest feasible mix', async () => {
  const spec = await input('quotas');
  for (const duration of [2, 3, 4, 5, 6, 6.2, 20, 121.4]) {
    for (let stock = 0; stock <= 100; stock++) {
      const p = model.createPlan({ ...spec, audioDuration: duration, weights: [100-stock, stock, 0],
        segments: [{ start: 0, end: duration, text: 'Prueba' }] }, 'test-plan', 'hash', 1);
      model.validatePlan(p);
      assert.equal(p.scenes.reduce((n,s) => n+s.frames,0), Math.round(duration*30));
      assert.equal(p.stockFrames, model.previewAllocation(duration, [100-stock, stock, 0]).stockFrames);
      assert.ok(p.scenes.every(s=>s.frames>=60 && s.frames<=90));
    }
  }
  for (const duration of [1/30, 1.98, 3.02, 3.5, 119/30]) {
    const allocation = model.previewAllocation(duration, [30,70,0]);
    assert.equal(allocation.feasible, false, `duration ${duration} should not leave a sub-2 s residual`);
    assert.throws(() => model.validateInput({ ...spec, audioDuration: duration,
      segments: [{ start: 0, end: duration, text: 'Prueba' }] }), /No se puede cubrir|no hay reparto completo/);
  }
  const fiveSeconds = model.previewAllocation(5, [30,70,0]);
  assert.equal(fiveSeconds.feasible, true);
  assert.equal(fiveSeconds.stockFrames, 90);
  assert.equal(fiveSeconds.originalFrames, 60);
  assert.equal(fiveSeconds.stockClipCount, 1);
  assert.equal(fiveSeconds.originalClipCount, 1);
  assert.match(fiveSeconds.adjustmentMessage, /Stock 3\.00 s \/ Original 2\.00 s/);
  const fiveSecondPlan = model.createPlan({ ...spec, audioDuration: 5, weights: [30,70,0],
    segments: [{ start: 0, end: 5, text: 'Prueba' }] }, 'five-seconds', 'hash', 1);
  assert.deepEqual(fiveSecondPlan.scenes.map(s => [s.category, s.frames]), [['stock',90],['original',60]]);
  assert.ok(fiveSecondPlan.allocationMessage);

  const p = model.createPlan(spec, 'test-plan', 'hash', 1);
  assert.equal(p.scenes.at(-1).startFrame+p.scenes.at(-1).frames,186);
});

test('plan-only saves linked direction provenance, creates no media and continues without re-directing', async () => {
  const spec = await input('plan-only', [0,100,0]);
  let directionCalls = 0, mediaCalls = 0;
  const testDirect = async (scenes, _input, _signal, onMetadata) => {
    directionCalls++;
    onMetadata?.({ actualModelId: 'gpt-6-luna', providerRequestId: 'req-test-123', providerResponseId: 'resp-test-456' });
    return scenes.map(scene => ({ id: scene.id, visualIntent: 'Superficie lunar', visualProposal, searchQueries: ['moon surface'],
      keyword: 'moon surface', sourceStart: 0 }));
  };
  const firstRunner = new BuildRunner({ direct: testDirect,
    fingerprint: async () => 'plan-only-fingerprint',
    prepare: async () => { mediaCalls++; throw new Error('plan-only must stop before media'); } });
  const planned = await firstRunner.run(spec, 'plan-only', null, noop, testDirect,
    { providerId: 'chatgpt', requestedModelId: 'gpt-6-luna' });
  assert.equal(planned.success, true);
  assert.equal(planned.planOnly, true);
  assert.deepEqual(planned.clips, []);
  assert.equal(planned.summary.status, 'ready');
  assert.equal(planned.summary.completed, 0);
  assert.equal(planned.summary.directionOriginStatus, 'recorded');
  assert.equal(planned.summary.directionAttempts.length, 1);
  assert.equal(directionCalls, 1);
  assert.equal(mediaCalls, 0);

  const saved = await storage.loadPlan(spec.projectPath);
  assert.equal(saved.id, planned.summary.id);
  assert.equal(saved.revision, 1);
  assert.equal(saved.directionAttempts[0].planId, saved.id);
  assert.equal(saved.directionAttempts[0].planRevision, saved.revision);
  assert.equal(saved.directionAttempts[0].providerId, 'chatgpt');
  assert.equal(saved.directionAttempts[0].requestedModelId, 'gpt-6-luna');
  assert.equal(saved.directionAttempts[0].actualModelId, 'gpt-6-luna');
  assert.equal(saved.directionAttempts[0].providerRequestId, 'req-test-123');
  assert.equal(saved.directionAttempts[0].providerResponseId, 'resp-test-456');
  assert.equal(saved.directionAttempts[0].result, 'completed');
  assert.ok(saved.directionAttempts[0].startedAt && saved.directionAttempts[0].endedAt);
  assert.ok(saved.scenes.every(scene => scene.attempts.every(attempt => attempt.stage !== 'media')));
  assert.ok(saved.scenes.every(scene => scene.attempts.find(attempt => attempt.stage === 'direction')?.directionAttemptId === saved.directionAttempts[0].id));

  const reopenedSummary = await new BuildRunner({ fingerprint: async () => 'plan-only-fingerprint' }).inspect(spec.projectPath);
  assert.equal(reopenedSummary.id, saved.id);
  assert.equal(reopenedSummary.directionOriginStatus, 'recorded');
  assert.deepEqual(reopenedSummary.directionAttempts, saved.directionAttempts);

  const changedSelection = async () => { directionCalls++; throw new Error('saved direction should be reused after a provider/model change'); };
  const resumed = await new BuildRunner({ direct: changedSelection,
    fingerprint: async () => 'plan-only-fingerprint',
    prepare: async (scene, _input, output) => { mediaCalls++; return { path: output, sha256: `hash-${scene.id}`,
      frames: scene.frames, duration: scene.frames / 30, sourcePath: 'stock-fixture', sourceStart: 0, provider: 'fixture' }; },
    validate: async (file, frames, _signal, hash) => ({ path: file, sha256: hash || 'unused', frames, duration: frames / 30 }),
  }).run(spec, 'continue', saved.id, noop, changedSelection,
    { providerId: 'deepseek', requestedModelId: 'deepseek-chat' });
  assert.equal(resumed.success, true);
  assert.equal(directionCalls, 1, 'continuation must use the saved keywords');
  assert.equal(mediaCalls, saved.scenes.length);
  assert.equal(resumed.summary.status, 'complete');
  assert.deepEqual(resumed.summary.directionAttempts, saved.directionAttempts);
});

test('single-scene Stock review reuses the saved plan, performs no new direction and leaves other scenes pending', async () => {
  const spec = await input('single-stock-review', [0, 100, 0]);
  let directionCalls = 0, mediaCalls = [];
  const testDirect = async (scenes, _input, _signal, onMetadata) => {
    directionCalls++;
    onMetadata?.({ actualModelId: 'gpt-6-luna' });
    return scenes.map(scene => ({ id: scene.id, visualIntent: 'Práctica como esfuerzo', visualProposal,
      searchQueries: ['person practicing a skill'], keyword: 'person practicing a skill', sourceStart: 0 }));
  };
  const planned = await new BuildRunner({ direct: testDirect, fingerprint: async () => 'single-scene-fingerprint',
    prepare: async () => { throw new Error('plan-only must not prepare media'); } })
    .run(spec, 'plan-only', null, noop, testDirect, { providerId: 'chatgpt', requestedModelId: 'gpt-6-luna' });
  assert.equal(planned.summary.status, 'ready');
  const before = await storage.loadPlan(spec.projectPath);
  const scene = before.scenes.find(item => item.category === 'stock');
  assert.ok(scene);
  const otherIds = before.scenes.filter(item => item.id !== scene.id).map(item => item.id);
  const runner = new BuildRunner({
    direct: async () => { directionCalls++; throw new Error('scene-only must not call the director'); },
    fingerprint: async () => 'single-scene-fingerprint',
    prepare: async (selected, _input, output) => {
      mediaCalls.push(selected.id);
      return { path: output, sha256: `hash-${selected.id}`, frames: selected.frames,
        duration: selected.frames / 30, sourcePath: 'stock-preview-fixture', sourceStart: 1,
        provider: 'pixabay', candidate: 'pixabay:fixture', cropId: 'crop-center' };
    },
    validate: async (file, frames, _signal, hash) => ({ path: file, sha256: hash, frames, duration: frames / 30 }),
  });
  const result = await runner.run(spec, 'scene-only', before.id, noop,
    async () => { directionCalls++; throw new Error('scene-only must not direct'); },
    { providerId: 'chatgpt', requestedModelId: 'gpt-6-luna' },
    { expectedRevision: before.revision, targetSceneId: scene.id });
  assert.equal(result.sceneOnly, true);
  assert.equal(result.success, true);
  assert.deepEqual(result.clips, [], 'single-scene review must not return clips for timeline insertion');
  assert.equal(directionCalls, 1, 'the saved plan is reused without another direction request');
  assert.deepEqual(mediaCalls, [scene.id], 'only the explicitly selected scene is prepared');
  const afterPlan = await storage.loadPlan(spec.projectPath);
  assert.equal(afterPlan.id, before.id);
  assert.equal(afterPlan.revision, before.revision);
  assert.equal(afterPlan.scenes.find(item => item.id === scene.id).status, 'complete');
  assert.ok(otherIds.every(id => afterPlan.scenes.find(item => item.id === id).status === 'pending'));
  assert.ok(otherIds.every(id => afterPlan.scenes.find(item => item.id === id).attempts.filter(a => a.stage === 'media').length === 0));
  assert.deepEqual(afterPlan.directionAttempts, before.directionAttempts);
  assert.equal(afterPlan.status, 'incomplete');
  await assert.rejects(runner.run(spec, 'scene-only', before.id, noop, testDirect,
    { providerId: 'chatgpt', requestedModelId: 'gpt-6-luna' },
    { expectedRevision: before.revision + 1, targetSceneId: scene.id }), /revisión cambió/);
  assert.deepEqual(mediaCalls, [scene.id], 'a stale revision must be rejected before another media attempt');
});

test('a pending Stock review can be explicitly re-queried once without losing its first review or touching other scenes', async () => {
  const spec = await input('single-stock-review-recovery', [0, 100, 0]);
  const firstQuery = 'hand holding seed empty soil close up';
  const nextQuery = 'seedling emerging from soil';
  const plan = model.createPlan(spec, 'single-stock-recovery-plan', 'single-stock-recovery-fingerprint', 1);
  const scene = plan.scenes.find(item => item.category === 'stock');
  assert.ok(scene);
  scene.visualProposal = visualProposal;
  scene.searchQueries = [firstQuery]; scene.keyword = firstQuery;
  scene.stockSearches = [{ providerId: 'pixabay', query: firstQuery, encodedQuery: encodeURIComponent(firstQuery),
    requestedAt: '2026-10-11T17:41:58.000Z', completedAt: '2026-10-11T17:41:59.000Z',
    status: 'completed', cacheHit: false, candidatesReceived: 3, candidates: [] }];
  const firstReview = { planId: plan.id, planRevision: plan.revision, sceneId: scene.id, status: 'pending',
    method: 'siwc-vision', providerId: 'chatgpt', requestedModelId: 'gpt-6-luna',
    startedAt: '2026-10-11T17:41:59.000Z', endedAt: '2026-10-11T17:42:11.000Z', durationMs: 6162,
    reason: 'La propuesta visual no está respaldada por las muestras.', candidates: [], samples: [] };
  scene.stockVisualReviewHistory = [firstReview];
  scene.stockReviewRound = 2;
  scene.stockReviewStatus = undefined;
  scene.searchQueries = [nextQuery]; scene.keyword = nextQuery;
  scene.status = 'pending';
  scene.attempts.push({ stage: 'media', stockReviewRound: 1, startedAt: firstReview.startedAt,
    endedAt: firstReview.endedAt, error: { code: 'STOCK_REVIEW', message: firstReview.reason, retryable: false } });
  plan.status = 'incomplete';

  assert.equal(model.remainingStockSearchBudget(scene), 1);
  assert.equal(model.hasUnsearchedStockQueries(scene), true);
  assert.equal(model.stockSearchReformulationError(scene, [firstQuery])?.includes('ya se envió'), true);
  assert.equal(model.stockSearchReformulationError(scene, [nextQuery, 'hands planting a seed'])?.includes('quedan 1'), true);
  assert.equal(model.stockSearchReformulationError(scene, [nextQuery]), undefined);
  const beforeSummary = model.summarize(plan);
  assert.equal(beforeSummary.visualReviews.length, 1, 'the first SIWC review stays visible as history');
  assert.equal(beforeSummary.visualReviews[0].historical, true);
  assert.equal(beforeSummary.visualReviews[0].review.requestedModelId, 'gpt-6-luna');

  await storage.savePlan(plan);
  const otherIds = plan.scenes.filter(item => item.id !== scene.id).map(item => item.id);
  const mediaCalls = []; let directionCalls = 0;
  const runner = new BuildRunner({
    direct: async () => { directionCalls++; throw new Error('recovery must not call the director'); },
    fingerprint: async () => 'single-stock-recovery-fingerprint',
    prepare: async (selected, _input, output) => {
      mediaCalls.push(selected.id);
      return { path: output, sha256: 'recovery-hash',
        frames: selected.frames, duration: selected.frames / 30, sourcePath: 'stock-fixture',
        sourceStart: 0, provider: 'pixabay', candidate: 'pixabay:seedling', cropId: 'center' };
    },
    validate: async (file, frames, _signal, hash) => ({ path: file, sha256: hash, frames, duration: frames / 30 }),
  });
  const retried = await runner.run(spec, 'scene-only', plan.id, noop,
    async () => { directionCalls++; throw new Error('recovery must not call direction'); },
    { providerId: 'chatgpt', requestedModelId: 'gpt-6-luna' },
    { expectedRevision: plan.revision, targetSceneId: scene.id });
  assert.equal(retried.success, true, 'scene-only retry error: ' + retried.error);
  assert.deepEqual(mediaCalls, [scene.id]);
  assert.equal(directionCalls, 0);
  const reopened = await storage.loadPlan(spec.projectPath);
  const recoveredScene = reopened.scenes.find(item => item.id === scene.id);
  assert.equal(recoveredScene.status, 'complete');
  assert.equal(recoveredScene.attempts.filter(item => item.stage === 'media').length, 2);
  assert.equal(recoveredScene.attempts.at(-1).stockReviewRound, 2);
  assert.deepEqual(recoveredScene.stockVisualReviewHistory, [firstReview]);
  assert.ok(otherIds.every(id => reopened.scenes.find(item => item.id === id).status === 'pending'));
});

test('continue consumes a saved unsearched visual alternative after an interrupted pending review without directing again', async () => {
  const spec = await input('resume-stock-alternative', [0, 100, 0]);
  spec.audioDuration = 2.5;
  spec.segments = [{ start: 0, end: 2.5, text: 'El potencial empieza a crecer.' }];
  spec.aspectRatio = '9:16';
  const plan = model.createPlan(spec, 'resume-stock-alternative-plan', 'resume-stock-alternative-hash', 1);
  const scene = plan.scenes[0];
  const queries = ['hand holding seed', 'seedling emerging from soil'];
  scene.visualIntent = 'El crecimiento inicial representa potencial.';
  scene.visualProposal = visualProposal;
  scene.searchQueries = queries; scene.keyword = queries[0];
  scene.stockSearches = [{ providerId: 'pixabay', query: queries[0], encodedQuery: encodeURIComponent(queries[0]),
    requestedAt: '2026-10-11T18:00:00.000Z', completedAt: '2026-10-11T18:00:01.000Z',
    status: 'completed', cacheHit: false, candidatesReceived: 3, candidates: [] }];
  scene.stockReviewStatus = 'pending';
  scene.stockVisualReview = { planId: plan.id, planRevision: plan.revision, sceneId: scene.id,
    searchQuery: queries[0], status: 'pending', decision: 'pending', method: 'siwc-vision',
    providerId: 'chatgpt', requestedModelId: 'gpt-6-luna', startedAt: '2026-10-11T18:00:01.000Z',
    endedAt: '2026-10-11T18:00:02.000Z', reason: 'Primera consulta pendiente.', candidates: [], samples: [] };
  scene.attempts.push({ stage: 'media', stockReviewRound: 1, startedAt: '2026-10-11T18:00:00.000Z',
    endedAt: '2026-10-11T18:00:02.000Z', error: { code: 'STOCK_REVIEW', message: 'Primera consulta pendiente.', retryable: false } });
  plan.status = 'incomplete';
  await storage.savePlan(plan);
  let directCalls = 0;
  const directAgain = async () => { directCalls++; throw new Error('continue must reuse saved direction'); };
  const providers = require(path.join(temp, 'compiled/main/build/providers.js'));
  const previousFetch = global.fetch;
  const env = { PIXABAY_API_KEY: process.env.PIXABAY_API_KEY,
    PEXELS_API_KEY: process.env.PEXELS_API_KEY, COVERR_API_KEY: process.env.COVERR_API_KEY };
  process.env.PIXABAY_API_KEY = 'fixture-secret-never-persist';
  delete process.env.PEXELS_API_KEY; delete process.env.COVERR_API_KEY;
  const searched = [], candidateVideo = await fs.readFile(source);
  global.fetch = async url => {
    const parsed = new URL(String(url));
    if (parsed.hostname === 'pixabay.com') {
      const query = parsed.searchParams.get('q');
      searched.push(query);
      assert.equal(query, queries[1], 'continue must use only the saved, still-unsearched alternative');
      return Response.json({ totalHits: 1, hits: [{ id: 'resume-seedling', type: 'film', tags: 'seedling, soil, growing',
        pageURL: 'https://pixabay.com/videos/id-resume-seedling/', duration: 8,
        videos: { large: { url: 'https://cdn.pixabay.com/video/resume-seedling.mp4', width: 1920, height: 1080 },
          tiny: { url: 'https://cdn.pixabay.com/video/resume-seedling-preview.mp4', width: 320, height: 180 } } }] });
    }
    assert.equal(parsed.hostname, 'cdn.pixabay.com');
    return new Response(candidateVideo);
  };
  const runner = new BuildRunner({ direct: directAgain, fingerprint: async () => 'resume-stock-alternative-hash',
    prepare: providers.prepareScene,
    validate: async (file, frames, _signal, hash) => ({ path: file, sha256: hash || 'unused', frames, duration: frames / 30 }),
  });
  try {
    const result = await runner.run(spec, 'continue', plan.id, noop, directAgain, {
      providerId: 'chatgpt', requestedModelId: 'gpt-6-luna', visualProviderId: 'chatgpt', visualModelId: 'gpt-6-luna',
      evaluateVisual: async value => {
        assert.equal(value.visualIntent, scene.visualIntent);
        assert.equal(value.searchQuery, queries[1]);
        assert.equal(value.outputFormat.aspectRatio, '9:16');
        const candidate = value.candidates[0], interval = candidate.intervals[1], crop = candidate.crops.find(item => item.id === 'right');
        return { planId: value.planId, planRevision: value.planRevision, sceneId: value.sceneId, decision: 'choose',
          candidateId: candidate.id, intervalId: interval.id, cropId: crop.id,
          reason: 'Las muestras muestran el brote en el encuadre seleccionado.', requestedModelId: 'gpt-6-luna',
          actualModelId: 'gpt-6-luna', evaluatedAt: new Date().toISOString(), durationMs: 10 };
      },
    });
    assert.equal(result.success, true, result.error);
    assert.deepEqual(searched, [queries[1]]);
    assert.equal(directCalls, 0);
    const reopened = await storage.loadPlan(spec.projectPath);
    assert.equal(reopened.scenes[0].status, 'complete');
    assert.equal(reopened.scenes[0].result.candidate, 'pixabay:resume-seedling');
    assert.equal(reopened.scenes[0].stockVisualReviewHistory.length, 1);
    assert.equal(reopened.scenes[0].stockVisualReviewHistory[0].searchQuery, queries[0]);
    assert.equal(reopened.scenes[0].stockVisualReview.searchQuery, queries[1]);
    assert.equal(reopened.scenes[0].stockVisualReview.status, 'approved');
    assert.equal(reopened.scenes[0].attempts.filter(attempt => attempt.stage === 'media').length, 2);
  } finally {
    global.fetch = previousFetch;
    for (const [name, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

test('plan output format is frozen per version and ambiguous legacy formats are not guessed', async () => {
  const spec=await input('format-version',[100,0,0]);spec.aspectRatio='vertical';
  const plan=model.createPlan(spec,'format-plan','format-hash',1);
  assert.deepEqual(plan.outputFormat,{aspectRatio:'9:16',width:1080,height:1920});
  const old={...plan,schemaVersion:2};delete old.outputFormat;
  model.validatePlan(old);
  assert.deepEqual(model.summarize(old).outputFormat,{aspectRatio:'9:16',width:1080,height:1920});
  const ambiguous={...old,input:{...old.input,aspectRatio:'unspecified'}};
  assert.equal(model.summarize(ambiguous).outputFormat,undefined);
  assert.equal(model.resolveOutputFormat('unspecified'),null);
  assert.throws(()=>model.validatePlan({...plan,outputFormat:{aspectRatio:'16:9',width:1920,height:1080}}),/formato/);
});

test('fixed crops preserve proportions for portrait, landscape and matching sources', async () => {
  const portrait=path.join(temp,'portrait-source.mp4');
  await media.command('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=90x160:rate=30','-t','8',
    '-c:v','libx264','-pix_fmt','yuv420p',portrait]);
  const vertical=await media.cutMedia(source,path.join(temp,'horizontal-to-vertical.mp4'),1,60,'vertical',undefined,160,60,'center');
  const verticalMeta=await media.probe(path.join(temp,'horizontal-to-vertical.mp4'));
  assert.deepEqual([verticalMeta.width,verticalMeta.height],[160,284]);
  assert.ok(Math.abs(verticalMeta.width/verticalMeta.height-9/16)<0.003);
  assert.equal(vertical.sourceStart,1);assert.equal(vertical.duration,2);
  const matched=await media.cutMedia(source,path.join(temp,'matching-landscape.mp4'),1,60,'horizontal',undefined,160,60,'fit');
  const matchedMeta=await media.probe(path.join(temp,'matching-landscape.mp4'));
  assert.deepEqual([matchedMeta.width,matchedMeta.height],[160,90]);assert.equal(matched.cropId,'fit');
  const horizontal=await media.cutMedia(portrait,path.join(temp,'vertical-to-horizontal.mp4'),2,60,'horizontal',undefined,160,60,'center');
  const horizontalMeta=await media.probe(path.join(temp,'vertical-to-horizontal.mp4'));
  assert.deepEqual([horizontalMeta.width,horizontalMeta.height],[160,90]);
  assert.ok(Math.abs(horizontalMeta.width/horizontalMeta.height-16/9)<0.003);
  const clamped=await media.cutMedia(source,path.join(temp,'clamped-source.mp4'),7,60,'horizontal',undefined,160,60,'fit');
  assert.ok(clamped.sourceStart<=6.001);
  assert.equal(media.cropFrameFilter(270,480,'left'),
    'scale=270:480:force_original_aspect_ratio=increase,crop=270:480:0:(in_h-out_h)/2,setsar=1');
  assert.equal(media.cropFrameFilter(270,480,'center'),
    'scale=270:480:force_original_aspect_ratio=increase,crop=270:480:(in_w-out_w)/2:(in_h-out_h)/2,setsar=1');
  assert.equal(media.cropFrameFilter(270,480,'right'),
    'scale=270:480:force_original_aspect_ratio=increase,crop=270:480:in_w-out_w:(in_h-out_h)/2,setsar=1');
  assert.equal(media.cropFrameFilter(480,270,'fit'),
    'scale=480:270:force_original_aspect_ratio=decrease,pad=480:270:(ow-iw)/2:(oh-ih)/2,setsar=1');
});

test('failed directions retain their plan link and legacy plans remain unrecorded', async () => {
  const spec = await input('plan-only-failure', [0,100,0]);
  const failDirect = async () => {
    throw new media.BuildFailure('RESPONSE_INVALID', 'Propuesta inválida.', false);
  };
  const failed = await new BuildRunner({ direct: failDirect,
    fingerprint: async () => 'failed-plan-fingerprint' })
    .run(spec, 'plan-only', null, noop, failDirect,
      { providerId: 'chatgpt', requestedModelId: 'gpt-6-luna' });
  assert.equal(failed.planOnly, true);
  assert.equal(failed.success, false);
  assert.equal(failed.summary.directionOriginStatus, 'partial');
  assert.equal(failed.summary.directionAttempts.length, 1);
  assert.equal(failed.summary.directionAttempts[0].result, 'failed');
  assert.equal(failed.summary.directionAttempts[0].error.code, 'RESPONSE_INVALID');
  assert.ok(failed.summary.directionAttempts[0].planId === failed.summary.id);
  assert.ok(failed.summary.directionAttempts[0].planRevision === 1);

  const old = model.createPlan(spec, 'legacy-origin-plan', 'legacy-origin-hash', 1);
  delete old.directionOriginStatus; delete old.directionAttempts;
  assert.equal(model.summarize(old).directionOriginStatus, 'unrecorded');
  assert.deepEqual(model.summarize(old).directionAttempts, []);
});

test('real FFmpeg cuts align to frames, clamp source offsets and preserve the audio', async () => {
  const digest = await media.sha256(audio);
  for (const frames of [60, 90]) {
    const file = path.join(temp, `cut-${frames}.mp4`);
    const result = await media.cutMedia(source, file, 9999, frames, '16:9', undefined, 160);
    assert.equal(result.duration, frames/30);
    assert.ok(result.sourceStart+result.duration<=8.000001);
    await media.validateMedia(file,frames,undefined,result.sha256);
  }
  await assert.rejects(media.validateMedia(path.join(temp,'cut-60.mp4'),60,undefined,undefined,61), /fotogramas/);
  await assert.rejects(media.cutMedia(source,path.join(temp,'invalid.mp4'),0,91,'16:9'), /recorte válido/);
  assert.equal(await media.sha256(audio),digest);
  for (const aspect of ['horizontal','vertical','square']) {
    const spec=await input(`format-${aspect}`);spec.aspectRatio=aspect;
    model.validateInput(spec);
    const file=path.join(temp,`${aspect}.mp4`);
    await media.cutMedia(source,file,0,15,aspect,undefined,160);
    const meta=await media.probe(file);
    assert.equal(meta.width,160);
    assert.equal(meta.height,aspect==='square'?160:aspect==='vertical'?284:90);
  }
  const redSource=path.join(temp,'red-landscape.mp4');
  await media.command('ffmpeg',['-v','error','-f','lavfi','-i','color=c=red:s=160x90:r=30','-t','2',
    '-c:v','libx264','-pix_fmt','yuv420p',redSource]);
  const redPortrait=path.join(temp,'red-portrait.mp4');
  await media.cutMedia(redSource,redPortrait,0,60,'vertical',undefined,160,60);
  const raw=path.join(temp,'red-portrait.rgb');
  await media.command('ffmpeg',['-v','error','-i',redPortrait,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24',raw]);
  const pixels=await fs.readFile(raw);const width=160,height=284;
  for (const [x,y] of [[0,0],[width-1,0],[0,height-1],[width-1,height-1],[width/2,height/2]]) {
    const offset=(y*width+x)*3;
    assert.ok(pixels[offset]>200 && pixels[offset+1]<40 && pixels[offset+2]<40,
      `vertical crop has a black bar or unexpected distortion at ${x},${y}`);
  }
});

test('completed legacy plans with short scenes remain exportable without becoming new-plan defaults', async () => {
  const spec=await input('legacy-export',[30,70,0]);
  const plan=model.createPlan(spec,'legacy-short-plan','legacy-hash',1);
  plan.schemaVersion=1;plan.stockFrames=Math.round(plan.totalFrames*.7);plan.status='complete';
  const definitions=[['stock',90],['stock',40],['original',45],['original',11]];
  let cursor=0;
  plan.scenes=[];
  for(let index=0;index<definitions.length;index++){
    const [category,frames]=definitions[index];
    const id=`${plan.id}-s${String(index+1).padStart(5,'0')}`;
    const file=path.join(spec.projectPath,'materiales','builds',plan.id,`${id}.mp4`);
    const clip=await media.cutMedia(source,file,cursor/30,frames,spec.aspectRatio);
    plan.scenes.push({id,phraseIndex:0,text:'Prueba',startFrame:cursor,frames,category,
      sourceStart:cursor/30,status:'complete',attempts:[],rejectedCandidates:[],
      result:{...clip,path:file,sourcePath:source,provider:category}});
    cursor+=frames;
  }
  await storage.savePlan(plan);
  const runner=new BuildRunner();
  const clips=runner.clips(plan);
  assert.ok(clips.some(clip=>clip.durationSeconds<2));
  await runner.validateExport(spec.projectPath,clips);
});

test('incomplete legacy plans cannot resume with sub-2 s scenes', async () => {
  const spec=await input('legacy-resume',[30,70,0]);
  const plan=model.createPlan(spec,'legacy-incomplete-plan','legacy-hash',1);
  plan.schemaVersion=1;plan.stockFrames=Math.round(plan.totalFrames*.7);plan.status='paused';
  const definitions=[['stock',90],['stock',40],['original',45],['original',11]];let cursor=0;
  plan.scenes=definitions.map(([category,frames],index)=>{
    const scene={id:`${plan.id}-s${String(index+1).padStart(5,'0')}`,phraseIndex:0,text:'Primera frase.',
      startFrame:cursor,frames,category,sourceStart:cursor/30,status:'pending',attempts:[],rejectedCandidates:[]};
    cursor+=frames;return scene;
  });
  const preserved=path.join(spec.projectPath,'materiales','builds',plan.id,'preserved.txt');
  await fs.mkdir(path.dirname(preserved),{recursive:true});await fs.writeFile(preserved,'KEEP');
  await storage.savePlan(plan);
  const runner=new BuildRunner({fingerprint:async()=>plan.inputHash});
  await assert.rejects(runner.run(spec,'continue',plan.id,noop),/regla anterior de duración/);
  assert.equal((await storage.loadPlan(spec.projectPath)).status,'paused');
  assert.equal(await fs.readFile(preserved,'utf8'),'KEEP');
});

test('Stock failure persists its category; a fresh runner resumes only unfinished scenes', async () => {
  const spec = await input('resume', [30,70,0]);
  const preserved = path.join(spec.projectPath,'materiales','originales','existing.mp4');
  await fs.mkdir(path.dirname(preserved),{recursive:true}); await fs.writeFile(preserved,'DO NOT DELETE');
  let calls = [], fail = true;
  const deps = { direct, prepare: async (scene,...args) => {
    calls.push(scene.id);
    if (fail && scene.category==='stock') throw new media.BuildFailure('NETWORK','Fallo controlado',true);
    return prepare(scene,...args);
  } };
  const first = await new BuildRunner(deps).run(spec,'new',null,noop);
  assert.equal(first.success,false);
  const before = await storage.loadPlan(spec.projectPath);
  assert.ok(before.scenes.filter(s=>s.status!=='complete').every(s=>s.category==='stock'));
  const kept = before.scenes.filter(s=>s.status==='complete').map(s=>({id:s.id,hash:s.result.sha256}));
  calls=[]; fail=false;
  const runner = new BuildRunner(deps);
  const resumed = await runner.run(spec,'continue',before.id,noop);
  assert.equal(resumed.success,true);
  for (const item of kept) assert.ok(!calls.includes(item.id));
  const after = await storage.loadPlan(spec.projectPath);
  for (const item of kept) assert.equal(after.scenes.find(s=>s.id===item.id).result.sha256,item.hash);
  assert.deepEqual(after.scenes.map(s=>s.id),before.scenes.map(s=>s.id));
  assert.equal(await fs.readFile(preserved,'utf8'),'DO NOT DELETE');
  const expected=model.previewAllocation(spec.audioDuration,spec.weights);
  assert.equal(after.scenes.filter(s=>s.category==='stock').reduce((n,s)=>n+s.frames,0),expected.stockFrames);
  assert.ok(after.scenes.every(s=>s.frames>=60 && s.frames<=90));
  calls=[];
  await runner.run(spec,'continue',after.id,noop);
  assert.equal(calls.length,0);
  await runner.validateExport(spec.projectPath,resumed.clips);
  const changed=resumed.clips.map(c=>({...c})); changed[0].durationSeconds=4;
  await assert.rejects(runner.validateExport(spec.projectPath,changed),/modificado|huecos|duración/);
  const reordered=[...resumed.clips].reverse().map(c=>({...c}));let cursor=0;
  for(const clip of reordered){clip.startSeconds=cursor;cursor+=clip.durationSeconds;}
  await runner.validateExport(spec.projectPath,reordered);
});

test('cancel keeps completed outputs and rejects overlapping execution', async () => {
  const spec=await input('cancel'); let reached, release;
  const waiting=new Promise(resolve=>reached=resolve);
  const gate=new Promise(resolve=>release=resolve); let count=0;
  const runner=new BuildRunner({direct,prepare:async(scene,...args)=>{
    if(++count===2){reached();await gate;args[2].throwIfAborted();}
    return prepare(scene,...args);
  }});
  const work=runner.run(spec,'new',null,noop);
  await waiting;
  await assert.rejects(runner.run(spec,'new',null,noop),/activa/);
  runner.cancel(spec.projectPath);release();
  const result=await work;
  assert.equal(result.summary.status,'paused');assert.equal(result.summary.completed,1);
  const recovered=await new BuildRunner({direct,prepare}).run(spec,'continue',result.summary.id,noop);
  assert.equal(recovered.success,true);
});

test('a changed input or stale plan cannot overwrite a saved plan', async () => {
  const spec=await input('stale');const runner=new BuildRunner({direct,prepare});
  const first=await runner.run(spec,'new',null,noop);
  const before=await fs.readFile(storage.planFile(spec.projectPath),'utf8');
  await assert.rejects(runner.run({...spec,scriptText:'Changed'},'continue',first.summary.id,noop),/Cambió/);
  await assert.rejects(runner.run({...spec,aspectRatio:'vertical'},'continue',first.summary.id,noop),/Cambió/);
  await assert.rejects(runner.run(spec,'new','obsolete',noop),/plan cambió/);
  assert.equal(await fs.readFile(storage.planFile(spec.projectPath),'utf8'),before);
  const next=await runner.run({...spec,scriptText:'New plan'},'new',first.summary.id,noop);
  assert.notEqual(next.summary.id,first.summary.id);
  await runner.validateExport(spec.projectPath,first.clips); // archived versions remain usable
  await assert.rejects(runner.validateExport(spec.projectPath,[...next.clips,{id:'extra',type:'video'}]),/fuera del plan/);
});

test('Stock tries the next candidate after a corrupt download and records the discard', async () => {
  const spec=await input('provider',[0,100,0]);
  const plan=model.createPlan(spec,'provider-plan','hash',1),scene=plan.scenes[0];scene.keyword='forest';scene.visualProposal=visualProposal;
  const providers=require(path.join(temp,'compiled/main/build/providers.js'));
  const fetchBefore=global.fetch;const names=['PEXELS_API_KEY','PIXABAY_API_KEY','COVERR_API_KEY'];
  const env=Object.fromEntries(names.map(n=>[n,process.env[n]]));
  process.env.PEXELS_API_KEY='test-only';delete process.env.PIXABAY_API_KEY;delete process.env.COVERR_API_KEY;
  const bytes=await fs.readFile(source);const downloads=[];let visualCalls=0;
  const review=visualOptions('provider-plan');const evaluate=review.evaluate;
  review.evaluate=async value=>{visualCalls++;return evaluate(value);};
  global.fetch=async url=>{
    if(String(url).includes('api.pexels.com'))return Response.json({videos:[1,2].map(id=>({id,duration:8,tags:['forest','trees'],
      video_files:[{file_type:'video/mp4',width:160,height:90,link:`https://fixture.invalid/${id}`}]}))});
    downloads.push(String(url));return new Response(String(url).endsWith('/1')?'corrupt':bytes);
  };
  try {
    const result=await providers.prepareScene(scene,spec,path.join(temp,'provider-output.mp4'),new AbortController().signal,
      async id=>{scene.rejectedCandidates.push(id);}, undefined, new Set(), review);
    assert.deepEqual(downloads,['https://fixture.invalid/1','https://fixture.invalid/2','https://fixture.invalid/2']);
    assert.deepEqual(scene.rejectedCandidates,['pexels:1']);
    const chosenInterval=scene.stockVisualReview.candidates.find(item=>item.id===scene.stockVisualReview.chosenCandidateId)
      .intervals.find(item=>item.id===scene.stockVisualReview.chosenIntervalId);
    assert.equal(result.provider,'pexels');assert.equal(result.sourceStart,chosenInterval.startSeconds);assert.equal(result.cropId,'fit');assert.equal(scene.category,'stock');
    assert.equal(scene.stockVisualReview.playbackPreview.durationSeconds,scene.frames/30);
    assert.ok(scene.stockVisualReview.playbackPreview.relativePath.endsWith('-playback.mp4'));
    const selectedEvidence=scene.stockVisualReview.candidates.find(item=>item.id===scene.stockVisualReview.chosenCandidateId);
    assert.equal(selectedEvidence.sourceDownloaded,true);assert.ok(selectedEvidence.previewBytes>0);assert.ok(selectedEvidence.sourceBytes>0);
    assert.ok(selectedEvidence.previewMs>=0);assert.ok(selectedEvidence.sourceMs>=0);
    await media.validateMedia(result.path,scene.frames);
    assert.equal(visualCalls,1);
    plan.status='incomplete'; await storage.savePlan(plan);
    const reopened=await storage.loadPlan(spec.projectPath);
    assert.equal(reopened.scenes[0].stockVisualReview.chosenCandidateId,scene.stockVisualReview.chosenCandidateId);
    assert.equal(reopened.scenes[0].stockVisualReview.playbackPreview.sha256,scene.stockVisualReview.playbackPreview.sha256);
    const reopenedSummary=model.summarize(reopened);
    assert.equal(reopenedSummary.visualReviews.length,1);
    assert.equal(reopenedSummary.visualReviews[0].review.chosenIntervalId,scene.stockVisualReview.chosenIntervalId);
    const continued=await providers.prepareScene(scene,spec,path.join(temp,'provider-output-resumed.mp4'),new AbortController().signal,
      async id=>{scene.rejectedCandidates.push(id);}, undefined, new Set(), review);
    assert.equal(continued.sourceStart,chosenInterval.startSeconds);
    assert.equal(visualCalls,1,'approved review resumes without re-evaluating candidate images');
  } finally {
    global.fetch=fetchBefore;for(const name of names){if(env[name]===undefined)delete process.env[name];else process.env[name]=env[name];}
  }
});


test('scene-only comparison preserves historical review and writes a separate clip path', async () => {
  const spec = await input('scene-only-history-review', [0, 100, 0]);
  const plan = model.createPlan(spec, 'scene-only-history-plan', 'scene-only-history-fingerprint', 1);
  const scene = plan.scenes.find(item => item.category === 'stock');
  assert.ok(scene);
  scene.keyword = 'specific visible action';
  scene.searchQueries = [scene.keyword, 'alternate visible action'];
  scene.visualProposal = visualProposal;
  const priorReview = { planId: plan.id, planRevision: 1, sceneId: scene.id, status: 'rejected',
    method: 'siwc-vision', providerId: 'chatgpt', requestedModelId: 'gpt-6-luna',
    startedAt: '2026-10-12T15:00:00.000Z', endedAt: '2026-10-12T15:00:01.000Z',
    decision: 'reject', reason: 'La revisión histórica no encontró evidencia suficiente.', candidates: [], samples: [] };
  scene.stockVisualReviewHistory = [priorReview];
  scene.attempts.push({ stage: 'media', stockReviewRound: 1, startedAt: priorReview.startedAt,
    endedAt: priorReview.endedAt, error: { code: 'STOCK_REVIEW', message: priorReview.reason, retryable: false } });
  scene.status = 'pending';
  plan.status = 'incomplete';
  await storage.savePlan(plan);

  const previousOutput = path.join(spec.projectPath, 'materiales', 'builds', plan.id, scene.id + '.mp4');
  await fs.mkdir(path.dirname(previousOutput), { recursive: true });
  await fs.writeFile(previousOutput, 'previous-result-must-stay');
  let comparisonOutput;
  const clipDuration = scene.frames / plan.fps;
  const candidateId = 'pixabay:comparison-candidate';
  const intervalId = 'comparison-window-01';
  const cropId = 'fit';
  const review = { planId: plan.id, planRevision: 1, sceneId: scene.id, status: 'approved', method: 'siwc-vision',
    providerId: 'chatgpt', requestedModelId: 'gpt-6-luna', actualModelId: 'gpt-6-luna',
    startedAt: '2026-10-12T15:01:00.000Z', endedAt: '2026-10-12T15:01:01.000Z', durationMs: 1000,
    decision: 'choose', reason: 'La persona y la acción permanecen visibles en el mismo recorte en dos tiempos.',
    sampleLayout: 'single-crop', chosenCandidateId: candidateId, chosenIntervalId: intervalId, chosenCropId: cropId,
    candidates: [{ id: candidateId, providerId: 'pixabay', width: 1920, height: 1080, sourceDurationSeconds: 10,
      previewRelativePath: 'build/stock-preview-cache/comparison.mp4', previewSha256: 'a'.repeat(64),
      previewBytes: 100, previewMs: 1, previewCacheHit: true, downloadBytes: 100, downloadMs: 1, sourceDownloaded: false,
      intervals: [{ id: intervalId, startSeconds: 0, durationSeconds: clipDuration }],
      cropOptions: [{ id: cropId, label: 'Sin recorte adicional' }] }],
    samples: [0.2, clipDuration - 0.2].map((timeSeconds, index) => ({ id: 'sample-' + (index + 1),
      candidateId, intervalId, cropId, timeSeconds, relativePath: 'build/stock-previews/' + plan.id + '/' + scene.id + '/sample-' + (index + 1) + '.jpg',
      sha256: (index ? 'c' : 'b').repeat(64), bytes: 100, width: 270, height: 480 })),
    playbackPreview: { relativePath: 'build/stock-previews/' + plan.id + '/' + scene.id + '/review-playback.mp4',
      sha256: 'd'.repeat(64), bytes: 100, durationSeconds: clipDuration } };
  const runner = new BuildRunner({
    fingerprint: async () => 'scene-only-history-fingerprint',
    prepare: async (_scene, _input, output, _signal, _reject, _search, _used, visualOptions) => {
      comparisonOutput = output;
      await fs.mkdir(path.dirname(output), { recursive: true });
      await fs.writeFile(output, 'new-comparison-result');
      await visualOptions.onReview(review);
      return { path: output, sha256: 'e'.repeat(64), frames: scene.frames, duration: clipDuration,
        sourcePath: source, sourceStart: 0, provider: 'pixabay', candidate: candidateId, cropId };
    },
    validate: async (file, frames, _signal, hash) => ({ path: file, sha256: hash, frames, duration: frames / 30 }),
  });
  const result = await runner.run(spec, 'scene-only', plan.id, noop, undefined, undefined,
    { expectedRevision: plan.revision, targetSceneId: scene.id });
  assert.equal(result.success, true);
    assert.ok(comparisonOutput.includes(path.join('materiales', 'builds', plan.id, 'stock-review-comparisons', scene.id)));
  assert.notEqual(path.resolve(comparisonOutput), path.resolve(previousOutput));
  assert.equal(await fs.readFile(previousOutput, 'utf8'), 'previous-result-must-stay');
  assert.equal(await fs.readFile(comparisonOutput, 'utf8'), 'new-comparison-result');
  const reopened = await storage.loadPlan(spec.projectPath);
  const saved = reopened.scenes.find(item => item.id === scene.id);
  assert.deepEqual(saved.stockVisualReviewHistory[0], priorReview);
  assert.equal(saved.stockVisualReviewHistory.length, 1, 'the previous review remains archived exactly once');
  assert.deepEqual(saved.stockVisualReviewHistory[0], priorReview);
  assert.equal(saved.stockVisualReview.startedAt, review.startedAt, 'the new comparison is the active review');
    assert.ok(saved.result.path.includes(path.join('materiales', 'builds', plan.id, 'stock-review-comparisons', scene.id)));
  assert.equal(saved.attempts.filter(attempt => attempt.stage === 'media').length, 2);
  const safeResultPath = saved.result.path;
  saved.result.path = path.join(spec.projectPath, 'materiales', 'builds', plan.id,
    'stock-review-comparisons', 'other-scene', 'review-00000000-0000-4000-8000-000000000000.mp4');
  await storage.savePlan(reopened);
  await assert.rejects(storage.loadPlan(spec.projectPath), /fuera de su carpeta/);
  saved.result.path = safeResultPath;
  await storage.savePlan(reopened);
  assert.equal((await storage.loadPlan(spec.projectPath)).scenes.find(item => item.id === scene.id).result.path, safeResultPath);
});

test('Pixabay records sanitized candidates and reuses its 24-hour search cache', async t => {
  const spec = await input('pixabay-search-cache', [0, 100, 0]);
  const scene = model.createPlan(spec, 'pixabay-cache-plan', 'hash', 1).scenes[0];
  scene.visualIntent = 'Una persona habla consigo misma'; scene.visualProposal = visualProposal;
  scene.searchQueries = ['person speaking alone', 'person talking alone'];
  scene.keyword = scene.searchQueries[0];
  const providers = require(path.join(temp, 'compiled/main/build/providers.js'));
  const beforeFetch = global.fetch, previousKey = process.env.PIXABAY_API_KEY;
  const previousPexels = process.env.PEXELS_API_KEY, previousCoverr = process.env.COVERR_API_KEY;
  process.env.PIXABAY_API_KEY = 'fixture-secret-never-persist'; delete process.env.PEXELS_API_KEY; delete process.env.COVERR_API_KEY;
  const queries = [], searchUrls = [], savedEvidence = [], candidateVideo = await fs.readFile(source);
  let visualCalls = 0;
  const reviewOptions = visualOptions('pixabay-cache-plan', 1, 'pending');
  const evaluate = reviewOptions.evaluate;
  reviewOptions.evaluate = async value => { visualCalls++; return evaluate(value); };
  global.fetch = async url => {
    const parsed = new URL(String(url));
    if (parsed.pathname.startsWith('/api/videos/')) {
      assert.equal(parsed.hostname, 'pixabay.com');
      searchUrls.push(parsed);
      queries.push(parsed.searchParams.get('q'));
      assert.equal(parsed.searchParams.get('per_page'), '3');
      assert.equal(parsed.searchParams.get('page'), '1');
      assert.equal(parsed.searchParams.get('safesearch'), 'true');
      assert.equal(parsed.searchParams.get('lang'), 'en');
      return Response.json({ totalHits: 1, hits: [{ id: 'ambiguous-1', type: 'film',
        tags: 'person, alone, portrait', pageURL: 'https://pixabay.com/videos/id-ambiguous-1/', duration: 8,
        videos: { large: { url: '' }, medium: { url: 'https://cdn.pixabay.com/video/fixture.mp4', width: 1920, height: 1080 } } }] });
    }
    assert.equal(parsed.hostname, 'cdn.pixabay.com');
    return new Response(candidateVideo);
  };
  const record = async records => {
    savedEvidence.push(JSON.parse(JSON.stringify(records)));
    const byQuery = new Map((scene.stockSearches || []).map(item => [item.query, item]));
    for (const item of records) byQuery.set(item.query, JSON.parse(JSON.stringify(item)));
    scene.stockSearches = [...byQuery.values()];
  };
  const run = () => providers.prepareScene(scene, spec, path.join(temp, 'not-downloaded.mp4'),
    new AbortController().signal, async () => {}, record, new Set(), reviewOptions);
  try {
    await assert.rejects(run(), error => error.code === 'STOCK_REVIEW');
    assert.equal(visualCalls, 2, 'the second saved phrase receives one bounded visual evaluation after the first is pending');
    assert.deepEqual(queries, ['person speaking alone', 'person talking alone']);
    assert.equal(searchUrls.length, 2);
    assert.equal(scene.stockReviewStatus, 'pending');
    assert.equal(scene.stockVisualReviewHistory.length, 1);
    assert.equal(scene.stockVisualReviewHistory[0].searchQuery, 'person speaking alone');
    assert.equal(scene.stockVisualReview.searchQuery, 'person talking alone');
    assert.equal(scene.stockVisualReview.status, 'pending');
    assert.equal(scene.category, 'stock', 'query exhaustion never substitutes an Original clip');
    await assert.rejects(fs.access(path.join(temp, 'not-downloaded.mp4')));
    const firstSearchEvidence = savedEvidence.flat().find(item => item.query === 'person speaking alone');
    assert.equal(firstSearchEvidence.candidates[0].decision, 'pending-review');
    assert.deepEqual(firstSearchEvidence.parameters, { q: 'person speaking alone', lang: 'en', video_type: 'all',
      order: 'popular', page: 1, per_page: 3, safesearch: true });
    assert.equal(firstSearchEvidence.candidates[0].width, 1920, 'empty large URL falls back to medium');
    const evidenceText = JSON.stringify(savedEvidence);
    assert.ok(!evidenceText.includes('fixture-secret-never-persist'));
    assert.ok(!evidenceText.includes('cdn.pixabay.com/video/fixture.mp4'));

    const secondRecords = [];
    await assert.rejects(providers.prepareScene(scene, spec, path.join(temp, 'not-downloaded.mp4'),
      new AbortController().signal, async () => {}, async records => secondRecords.push(JSON.parse(JSON.stringify(records))), new Set(), reviewOptions),
    error => error.code === 'STOCK_REVIEW');
    assert.equal(searchUrls.length, 2, 'pending review does not repeat provider searches');
    assert.equal(visualCalls, 2, 'reopening a pending review does not repeat either SIWC evaluation');
    assert.equal(secondRecords.length, 0);
    const cacheDir = path.join(spec.projectPath, 'build', 'stock-search-cache');
    const cacheFiles = await fs.readdir(cacheDir);
    assert.equal(cacheFiles.length, 2);
    for (const file of cacheFiles) assert.ok(!(await fs.readFile(path.join(cacheDir, file), 'utf8')).includes('fixture-secret-never-persist'));
    assert.ok(!queries.some(query => query.includes('&')));
  } finally {
    global.fetch = beforeFetch;
    if (previousKey === undefined) delete process.env.PIXABAY_API_KEY; else process.env.PIXABAY_API_KEY = previousKey;
    if (previousPexels === undefined) delete process.env.PEXELS_API_KEY; else process.env.PEXELS_API_KEY = previousPexels;
    if (previousCoverr === undefined) delete process.env.COVERR_API_KEY; else process.env.COVERR_API_KEY = previousCoverr;
  }
});

test('stock build evaluates the next saved query after a visual rejection and preserves both review rounds', async () => {
  const spec = await input('stock-visual-query-fallback', [0, 100, 0]);
  spec.aspectRatio = '9:16';
  const plan = model.createPlan(spec, 'stock-query-fallback-plan', 'hash', 1);
  const scene = plan.scenes[0];
  scene.visualIntent = 'El potencial puede representarse como un crecimiento que empieza.';
  scene.visualProposal = { idea: 'Potencial que comienza a crecer', visibleTarget: 'una semilla en una mano',
    relation: 'metaphorical', rationale: 'La semilla representa una posibilidad que aún no ha crecido.',
    essentialElements: ['crecimiento inicial'], optionalDetails: ['semilla en una mano'] };
  scene.searchQueries = ['hand holding seed empty soil', 'seedling emerging from soil'];
  scene.keyword = scene.searchQueries[0];
  const providers = require(path.join(temp, 'compiled/main/build/providers.js'));
  const beforeFetch = global.fetch;
  const env = { PIXABAY_API_KEY: process.env.PIXABAY_API_KEY,
    PEXELS_API_KEY: process.env.PEXELS_API_KEY, COVERR_API_KEY: process.env.COVERR_API_KEY };
  process.env.PIXABAY_API_KEY = 'fixture-secret-never-persist';
  delete process.env.PEXELS_API_KEY; delete process.env.COVERR_API_KEY;
  const queries = [], evaluations = [], savedSearches = [], candidateVideo = await fs.readFile(source);
  global.fetch = async url => {
    const parsed = new URL(String(url));
    if (parsed.hostname === 'pixabay.com') {
      const query = parsed.searchParams.get('q');
      queries.push(query);
      assert.equal(parsed.searchParams.get('per_page'), '3');
      assert.equal(parsed.searchParams.get('page'), '1');
      const id = query === 'seedling emerging from soil' ? 'seedling-candidate' : 'seed-hand-candidate';
      return Response.json({ totalHits: 1, hits: [{ id, type: 'film',
        tags: query === 'seedling emerging from soil' ? 'seedling, soil, growing' : 'hand, seed, soil',
        pageURL: `https://pixabay.com/videos/id-${id}/`, duration: 8,
        videos: { large: { url: `https://cdn.pixabay.com/video/${id}.mp4`, width: 1920, height: 1080 },
          tiny: { url: `https://cdn.pixabay.com/video/${id}-preview.mp4`, width: 320, height: 180 } } }] });
    }
    assert.equal(parsed.hostname, 'cdn.pixabay.com');
    return new Response(candidateVideo);
  };
  const options = { planId: plan.id, planRevision: plan.revision, providerId: 'chatgpt', requestedModelId: 'gpt-6-luna',
    evaluate: async value => {
      evaluations.push(value);
      const decision = evaluations.length === 1 ? 'reject' : 'choose';
      const candidate = value.candidates.find(item => item.id === 'pixabay:seedling-candidate') || value.candidates[0];
      const interval = candidate.intervals[1] || candidate.intervals[0];
      const crop = candidate.crops.find(item => item.id === 'right') || candidate.crops[0];
      return { planId: value.planId, planRevision: value.planRevision, sceneId: value.sceneId, decision,
        candidateId: decision === 'choose' ? candidate.id : undefined,
        intervalId: decision === 'choose' ? interval.id : undefined, cropId: decision === 'choose' ? crop.id : undefined,
        reason: decision === 'reject' ? 'La primera metáfora no está respaldada por las muestras.' : 'El brote visible representa el crecimiento inicial.',
        requestedModelId: 'gpt-6-luna', actualModelId: 'gpt-6-luna', evaluatedAt: new Date().toISOString(), durationMs: 10 };
    } };
  try {
    const result = await providers.prepareScene(scene, spec, path.join(spec.projectPath, 'chosen-stock.mp4'),
      new AbortController().signal, async () => {}, async records => savedSearches.push(JSON.parse(JSON.stringify(records))),
      new Set(), options);
    assert.deepEqual(queries, ['hand holding seed empty soil', 'seedling emerging from soil']);
    assert.equal(evaluations.length, 2);
    const firstSampleIds = new Set(evaluations[0].samples.map(sample => sample.id));
    assert.ok(evaluations[1].samples.every(sample => !firstSampleIds.has(sample.id)), 'each review gets distinct sample IDs');
    assert.deepEqual(evaluations.map(value => value.searchQuery), queries);
    assert.ok(evaluations.every(value => value.visualIntent === scene.visualIntent));
    assert.ok(evaluations.every(value => value.proposal.visibleTarget === 'una semilla en una mano'));
    assert.ok(evaluations.every(value => value.outputFormat.aspectRatio === '9:16'));
    assert.ok(evaluations.every(value => value.candidates.length <= 3));
    assert.ok(evaluations.every(value => value.sampleLayout === 'single-crop' && value.samples.length <= 54));
    for (const value of evaluations) {
      const groups = new Map();
      for (const sample of value.samples) {
        const key = [sample.candidateId, sample.intervalId, sample.cropId].join('|');
        const times = groups.get(key) || new Set(); times.add(sample.timeSeconds); groups.set(key, times);
      }
      assert.ok([...groups.values()].every(times => times.size === 2), 'each exact crop must have two separate times');
    }
    assert.equal(scene.stockVisualReviewHistory.length, 1);
    assert.equal(scene.stockVisualReviewHistory[0].searchQuery, queries[0]);
    assert.equal(scene.stockVisualReviewHistory[0].decision, 'reject');
    assert.equal(scene.stockVisualReview.searchQuery, queries[1]);
    assert.equal(scene.stockVisualReview.status, 'approved');
    assert.equal(scene.stockVisualReview.chosenCandidateId, 'pixabay:seedling-candidate');
    assert.equal(scene.stockVisualReview.chosenCropId, 'right');
    assert.equal(scene.category, 'stock');
    assert.equal(result.provider, 'pixabay');
    assert.ok(result.duration >= 2 && result.duration <= 3);
    assert.equal((await media.probe(result.path)).width, 1080);
    assert.equal(savedSearches.flat().map(record => record.query).filter((value, index, all) => all.indexOf(value) === index).length, 2);
  } finally {
    global.fetch = beforeFetch;
    for (const [name, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

test('an empty provider response remains explicitly pending and can be reformulated', async () => {
  const spec = await input('pixabay-empty-results', [0, 100, 0]);
  const plan = model.createPlan(spec, 'pixabay-empty-plan', 'hash', 1);
  const scene = plan.scenes[0];
  scene.searchQueries = ['specific visible action']; scene.keyword = scene.searchQueries[0];
  scene.visualProposal = visualProposal;
  const providers = require(path.join(temp, 'compiled/main/build/providers.js'));
  const beforeFetch = global.fetch;
  const previousKey = process.env.PIXABAY_API_KEY;
  const previousPexels = process.env.PEXELS_API_KEY, previousCoverr = process.env.COVERR_API_KEY;
  process.env.PIXABAY_API_KEY = 'fixture-secret-never-persist';
  delete process.env.PEXELS_API_KEY; delete process.env.COVERR_API_KEY;
  const queries = [], saved = [];
  global.fetch = async url => {
    const parsed = new URL(String(url));
    assert.equal(parsed.hostname, 'pixabay.com');
    queries.push(parsed.searchParams.get('q'));
    return Response.json({ totalHits: 0, hits: [] });
  };
  try {
    await assert.rejects(providers.prepareScene(scene, spec, path.join(temp, 'empty-not-downloaded.mp4'),
      new AbortController().signal, async () => {}, async records => saved.push(JSON.parse(JSON.stringify(records))),
      new Set(), visualOptions('pixabay-empty-plan')), error => error.code === 'NO_STOCK');
    assert.deepEqual(queries, ['specific visible action']);
    assert.equal(scene.stockReviewStatus, 'pending');
    assert.equal(scene.stockVisualReview, undefined);
    assert.equal(saved.at(-1)[0].status, 'empty');
    assert.equal(model.summarize(plan).pending[0].stockReviewRequired, true);
  } finally {
    global.fetch = beforeFetch;
    if (previousKey === undefined) delete process.env.PIXABAY_API_KEY; else process.env.PIXABAY_API_KEY = previousKey;
    if (previousPexels === undefined) delete process.env.PEXELS_API_KEY; else process.env.PEXELS_API_KEY = previousPexels;
    if (previousCoverr === undefined) delete process.env.COVERR_API_KEY; else process.env.COVERR_API_KEY = previousCoverr;
  }
});
test('Stock never reuses a provider candidate already placed in another scene', async () => {
  const spec = await input('pixabay-duplicate-candidate', [0, 100, 0]);
  const scene = model.createPlan(spec, 'pixabay-duplicate-plan', 'hash', 1).scenes[0];
  scene.searchQueries = ['intense training']; scene.keyword = scene.searchQueries[0];
  const providers = require(path.join(temp, 'compiled/main/build/providers.js'));
  const beforeFetch = global.fetch, previousKey = process.env.PIXABAY_API_KEY;
  const previousPexels = process.env.PEXELS_API_KEY, previousCoverr = process.env.COVERR_API_KEY;
  process.env.PIXABAY_API_KEY = 'fixture-secret-never-persist'; delete process.env.PEXELS_API_KEY; delete process.env.COVERR_API_KEY;
  let downloads = 0, records;
  global.fetch = async url => {
    const parsed = new URL(String(url));
    if (parsed.hostname !== 'pixabay.com') downloads++;
    return Response.json({ totalHits: 1, hits: [{ id: 'already-used', type: 'film', tags: 'intense, training, cardio',
      pageURL: 'https://pixabay.com/videos/id-already-used/', duration: 8,
      videos: { large: { url: 'https://cdn.pixabay.com/video/used.mp4', width: 3840, height: 2160 } } }] });
  };
  try {
    await assert.rejects(providers.prepareScene(scene, spec, path.join(temp, 'duplicate-not-downloaded.mp4'),
      new AbortController().signal, async () => {}, async value => { records = JSON.parse(JSON.stringify(value)); },
      new Set(['pixabay:already-used']), visualOptions('pixabay-duplicate-plan')), error => error.code === 'STOCK_REVIEW');
    assert.equal(downloads, 0);
    assert.equal(scene.category, 'stock');
    assert.equal(records[0].candidates[0].decision, 'duplicate');
  } finally {
    global.fetch = beforeFetch;
    if (previousKey === undefined) delete process.env.PIXABAY_API_KEY; else process.env.PIXABAY_API_KEY = previousKey;
    if (previousPexels === undefined) delete process.env.PEXELS_API_KEY; else process.env.PEXELS_API_KEY = previousPexels;
    if (previousCoverr === undefined) delete process.env.COVERR_API_KEY; else process.env.COVERR_API_KEY = previousCoverr;
  }
});

test('completed plans persist Stock query evidence and report the source of pending review', async () => {
  const spec = await input('persist-stock-evidence', [0, 100, 0]);
  const plan = model.createPlan(spec, 'evidence-plan', 'hash', 1);
  const scene = plan.scenes[0];
  scene.visualIntent = 'Esfuerzo repetido'; scene.searchQueries = ['repeated effort']; scene.keyword = 'repeated effort';
  scene.stockReviewStatus = 'pending';
  scene.stockSearches = [{ providerId: 'pixabay', query: 'repeated effort', encodedQuery: 'repeated%20effort',
    requestedAt: new Date().toISOString(), completedAt: new Date().toISOString(), status: 'completed', cacheHit: false,
    parameters: { q: 'repeated effort', page: 1, per_page: 3, safesearch: true },
    totalHits: 1, candidatesReceived: 1, candidates: [{ providerId: 'pixabay', id: 'ant-1', responseRank: 1,
      evaluationOrder: 1, tags: ['ants', 'effort'], relevanceScore: 0, decision: 'pending-review', reasons: ['Metadatos débiles.'] }] }];
  await storage.savePlan(plan);
  const reopened = await storage.loadPlan(spec.projectPath);
  assert.equal(reopened.scenes[0].stockSearches[0].candidates[0].id, 'ant-1');
  assert.equal(reopened.scenes[0].stockReviewStatus, 'pending');
  assert.ok(model.summarize(reopened).pending.find(item => item.id === scene.id).stockReviewRequired);
});

test('damaged completed file is rebuilt without regenerating its neighbors', async () => {
  const spec=await input('corrupt');let calls=[];
  const deps={direct,prepare:async(scene,...args)=>{calls.push(scene.id);return prepare(scene,...args);}};
  const result=await new BuildRunner(deps).run(spec,'new',null,noop);
  await fs.writeFile(result.clips[1].path,'broken');calls=[];
  const resumed=await new BuildRunner(deps).run(spec,'continue',result.summary.id,noop);
  assert.equal(resumed.success,true);assert.deepEqual(calls,[result.clips[1].id]);
});

test('atomic writes serialize and recover the last valid JSON, keeping the original', async () => {
  const file=path.join(temp,'atomic','state.json');
  await storage.atomicJson(file,{n:0});
  await Promise.all([storage.atomicJson(file,{n:1}),storage.atomicJson(file,{n:2})]);
  assert.deepEqual(await storage.readJson(file),{n:2});
  await fs.writeFile(file,'{"incomplete":');
  assert.deepEqual(await storage.readJson(file),{n:1});
  assert.deepEqual(JSON.parse(await fs.readFile(file+'.before-1b','utf8')),{n:0});
});

test('abrupt process exit recovers persisted progress and releases a dead-process claim', async () => {
  const spec=await input('crash');
  const childScript=path.join(temp,'crash.cjs');
  await fs.writeFile(childScript,`
    const {BuildRunner}=require(${JSON.stringify(path.join(temp,'compiled/main/build/runner.js'))});
    const media=require(${JSON.stringify(path.join(temp,'compiled/main/build/media.js'))});
    const spec=${JSON.stringify(spec)};let count=0;
    const runner=new BuildRunner({prepare:async(scene,input,out,signal)=>{
      if(++count===2){process.stdout.write('CHECKPOINT\\n');await new Promise(()=>{});}
      const r=await media.cutMedia(input.videoPath,out,scene.sourceStart,scene.frames,input.aspectRatio,signal,160);
      return {...r,path:out,sourcePath:input.videoPath,provider:'original'};
    }});
    setInterval(()=>{},1000);
    runner.run(spec,'new',null,()=>{}).catch(e=>{console.error(e);process.exit(1);});
  `);
  const child=spawn(process.execPath,[childScript],{stdio:['ignore','pipe','pipe']});
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error('No checkpoint'));},20000);
    child.stdout.on('data',data=>{if(data.toString().includes('CHECKPOINT')){clearTimeout(timer);resolve();}});
    child.once('exit',code=>{clearTimeout(timer);reject(new Error('Child exited before checkpoint '+code));});
  });
  const exited=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGKILL');await exited;
  const runner=new BuildRunner({direct,prepare});const status=await runner.inspect(spec.projectPath);
  assert.equal(status.status,'paused');assert.equal(status.completed,1);
  const resumed=await runner.run(spec,'continue',status.id,noop);
  assert.equal(resumed.success,true);
});

test('new plans cannot request AI video, while a saved plan keeps completed AI media and blocks pending scenes', async () => {
  let directionCalls = 0, mediaCalls = 0;
  const noRemoteWork = async () => { directionCalls++; throw new Error('must not call the director'); };
  const runner = new BuildRunner({
    direct: noRemoteWork,
    fingerprint: async () => 'legacy-ai-plan-hash',
    prepare: async () => { mediaCalls++; throw new Error('must not start a media provider'); },
    validate: async (file, frames, _signal, hash) => ({ path: file, sha256: hash || 'existing-hash', frames, duration: frames / 30 }),
  });

  for (const mode of ['new', 'plan-only']) {
    const spec = await input(`ai-disabled-${mode}`, [0, 0, 100]);
    await assert.rejects(runner.run(spec, mode, null, noop), error => error.code === 'AI_MEDIA_UNAVAILABLE');
    assert.equal(await storage.loadPlan(spec.projectPath), null, `${mode} must reject before saving a plan`);
  }

  const spec = await input('legacy-ai-plan', [100, 0, 0]);
  const plan = model.createPlan(spec, 'legacy-ai-plan', 'legacy-ai-plan-hash', 1);
  plan.input.weights = [0, 0, 100];
  plan.stockFrames = 0;
  plan.aiFrames = plan.totalFrames;
  plan.schemaVersion = 4;
  for (const scene of plan.scenes) scene.category = 'ia';
  model.validatePlan(plan);
  const completed = plan.scenes[0];
  completed.status = 'complete';
  const completedPath = path.join(spec.projectPath, 'materiales', 'builds', plan.id, `${completed.id}.mp4`);
  completed.result = { path: completedPath, sha256: 'existing-hash', frames: completed.frames,
    duration: completed.frames / plan.fps, sourcePath: source, sourceStart: 0, provider: 'vibes' };
  completed.vibesExecution = { state: 'complete', planId: plan.id, planRevision: plan.revision,
    sceneId: completed.id, relativeJobRoot: `materiales/ia/vibes/builds/${plan.id}/${completed.id}`,
    relativePlanPath: `materiales/ia/vibes/builds/${plan.id}/${completed.id}/plan.json`,
    imagePromptHash: 'a'.repeat(64), startedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  plan.status = 'paused';
  await storage.savePlan(plan);

  const resumed = await runner.run(spec, 'continue', plan.id, noop);
  assert.equal(directionCalls, 0);
  assert.equal(mediaCalls, 0);
  assert.equal(resumed.summary.completed, 1);
  const saved = await storage.loadPlan(spec.projectPath);
  assert.equal(saved.scenes[0].status, 'complete');
  assert.deepEqual(saved.scenes[0].result, completed.result);
  assert.deepEqual(saved.scenes[0].vibesExecution, completed.vibesExecution);
  assert.ok(saved.scenes.slice(1).every(scene => scene.status === 'blocked' &&
    scene.error?.code === 'AI_MEDIA_UNAVAILABLE'));
});
