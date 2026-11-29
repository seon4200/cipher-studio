'use strict';
// SIWC protocol tests are isolated: loopback callbacks and all OpenAI endpoints are mocked.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
let temp, SiwcRuntime, SiwcError, normalizeDirectorPreference, leerJsonDelModelo;

before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-siwc-'));
  const compiled = spawnSync(process.execPath, [require.resolve('typescript/lib/tsc.js'), '--target', 'es2022',
    '--module', 'commonjs', '--moduleResolution', 'node', '--strict', '--skipLibCheck', '--esModuleInterop',
    '--rootDir', 'src', '--outDir', path.join(temp, 'compiled'), 'src/main/siwc/runtime.ts',
    'src/shared/director-provider.ts'], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  process.env.NODE_PATH = path.resolve(__dirname, '..', 'node_modules');
  require('node:module').Module._initPaths();
  ({ SiwcRuntime, SiwcError, leerJsonDelModelo } = require(path.join(temp, 'compiled/main/siwc/runtime.js')));
  ({ normalizeDirectorPreference } = require(path.join(temp, 'compiled/shared/director-provider.js')));
});
after(async () => { if (temp) await fs.rm(temp, { recursive: true, force: true }); });

function fakeSafeStorage() {
  const prefix = Buffer.from('TEST-CIPHER:');
  const key = Buffer.from('isolated-si-wc-test');
  const transform = value => Buffer.from(value.map((byte, index) => byte ^ key[index % key.length]));
  return {
    isEncryptionAvailable: () => true,
    encryptString: value => Buffer.concat([prefix, transform(Buffer.from(value))]),
    decryptString: value => {
      assert.ok(value.subarray(0, prefix.length).equals(prefix));
      return transform(value.subarray(prefix.length)).toString();
    },
  };
}

function fixture(t, options = {}) {
  const userDataPath = path.join(temp, `profile-${Math.random().toString(16).slice(2)}`);
  const calls = [];
  const state = { scopes: options.scopes || 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',
    expires: options.expires ?? 3600, catalogStatus: options.catalogStatus || 200,
    catalogErrorCode: options.catalogErrorCode || 'test_error', modelNetworkError: !!options.modelNetworkError,
    catalog: options.catalog || { models: [
      { slug: 'test-model-one', display_name: 'Test Model One', visibility: 'list' },
      { slug: 'hidden-model', display_name: 'Hidden', visibility: 'hide' },
    ] }, inference: options.inference || 'complete', refreshCount: 0, inferenceCount: 0 };
  const fetcher = async (url, init = {}) => {
    const href = String(url); calls.push({ url: href, init });
    if (href.endsWith('/api/accounts/oauth/token')) {
      const form = new URLSearchParams(init.body);
      if (form.get('grant_type') === 'refresh_token') {
        state.refreshCount++;
        return Response.json({ access_token: 'rotated-access-token', refresh_token: 'rotated-refresh-token',
          expires_in: 3600, scope: state.scopes });
      }
      return Response.json({ access_token: 'initial-access-token', refresh_token: 'initial-refresh-token',
        id_token: 'signed-id-token-test-only', expires_in: state.expires, scope: state.scopes });
    }
    if (href.endsWith('/v1/models')) {
      assert.equal(init.headers.Authorization, state.refreshCount ? 'Bearer rotated-access-token' : 'Bearer initial-access-token');
      if (state.modelNetworkError) throw new Error('fixture-network-failure');
      if (state.catalogStatus !== 200)
        return Response.json({ error: { code: state.catalogErrorCode } }, { status: state.catalogStatus });
      return Response.json(state.catalog, { status: state.catalogStatus });
    }
    if (href.endsWith('/v1/responses')) {
      state.inferenceCount++;
      assert.equal(init.headers.Authorization, 'Bearer initial-access-token');
      const request = JSON.parse(init.body);
      state.lastRequest = request;
      assert.equal(request.store, false);
      assert.equal(request.stream, true);
      assert.equal(request.model, 'test-model-one');
      assert.ok(!init.body.includes('C:\\private'));
      if (state.inference === 'late') {
        state.requestSignal = init.signal;
        return new Promise(resolve => { state.resolveLateResponse = resolve; });
      }
      if (state.inference === 'cancel') {
        const encoder = new TextEncoder();
        return new Response(new ReadableStream({ start(controller) {
          init.signal.addEventListener('abort', () => controller.error(init.signal.reason), { once: true });
          controller.enqueue(encoder.encode('data: {"type":"response.output_text.delta","delta":"{\\"scenes\\":["}\n\n'));
        } }), { headers: { 'Content-Type': 'text/event-stream', 'x-request-id': 'req-fixture-42' } });
      }
      const visualInput = request.instructions?.includes('evaluador visual editorial');
      const escenaValida = JSON.stringify({ scenes: [{ id: 'scene-one', visualIntent: 'Superficie lunar',
        visualProposal: { idea: 'Noche iluminada', visibleTarget: 'luna en el cielo', relation: 'literal', rationale: 'La frase nombra la luna.', essentialElements: ['luna visible'], optionalDetails: [] }, searchQueries: ['moon surface'], sourceStart: 1 }] });
      const proposal = state.inference === 'fenced-json' ? ['```json', escenaValida, '```'].join('\n')
        : state.inference === 'prose-json' ? ['Aquí tienes la propuesta:', escenaValida, 'Si necesitas cambios, dime.'].join('\n')
        : state.inference === 'truncated-json' ? escenaValida.slice(0, -12)
        : state.inference === 'empty-text' ? ''
        : state.inference === 'invalid-json' ? '{invalid-json' : visualInput
        ? JSON.stringify({ planId: 'plan-test', planRevision: 4, sceneId: 'scene-one', decision: 'choose',
            candidateId: 'pixabay:123', intervalId: 'window-mid', cropId: 'center', reason: 'La persona aparece en los tres tiempos y el encuadre la conserva.' })
        : JSON.stringify({ scenes: [{ id: 'scene-one', visualIntent: 'Superficie lunar',
          visualProposal: { idea: 'Noche iluminada', visibleTarget: 'luna en el cielo', relation: 'literal', rationale: 'La frase nombra la luna.', essentialElements: ['luna visible'], optionalDetails: [] }, searchQueries: ['moon surface'], sourceStart: 1 }] });
      const events = state.inference === 'partial'
        ? [{ type: 'response.incomplete', response: { id: 'resp-partial-1', model: 'test-model-one' } }]
        : [{ type: 'response.output_text.delta', delta: proposal },
          { type: 'response.completed', response: { id: 'resp-fixture-1', model: 'test-model-one',
            usage: { input_tokens: 9, output_tokens: 7, total_tokens: 16 } } }];
      const payload = events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('');
      return new Response(payload, { headers: { 'Content-Type': 'text/event-stream', 'x-request-id': 'req-fixture-42' } });
    }
    if (href === 'https://auth.openai.com/.well-known/openid-configuration')
      return Response.json({ issuer: 'https://auth.openai.com', jwks_uri: 'https://auth.openai.com/.well-known/jwks.json',
        revocation_endpoint: 'https://auth.openai.com/api/accounts/oauth/revoke' });
    if (href.endsWith('/api/accounts/oauth/revoke')) return new Response('', { status: 200 });
    throw new Error(`Unexpected mocked URL: ${href}`);
  };
  const runtime = new SiwcRuntime({ userDataPath, safeStorage: fakeSafeStorage(), fetcher,
    verifyToken: async (token, clientId, nonce) => {
      assert.equal(token, 'signed-id-token-test-only');
      assert.equal(clientId, 'oaiapp_test_registration');
      assert.ok(nonce.length > 10);
      return { sub: 'account-subject-test', email: 'director@example.test' };
    },
    openExternal: async value => {
      if (options.openExternal) return options.openExternal(value, state);
      const auth = new URL(value);
      state.authUrl = auth;
      const callback = new URL(auth.searchParams.get('redirect_uri'));
      callback.searchParams.set('code', 'authorization-code-test');
      callback.searchParams.set('state', auth.searchParams.get('state'));
      callback.searchParams.set('client_id', 'oaiapp_test_registration');
      callback.searchParams.set('scope', state.scopes);
      const result = await fetch(callback);
      assert.equal(result.status, 200);
    },
    timeoutMs: 3000,
  });
  t.after(async () => { await fs.rm(userDataPath, { recursive: true, force: true }); });
  return { runtime, userDataPath, calls, state };
}

async function connected(f) { return f.runtime.signIn(); }
const sampleInput = Object.freeze({ schemaVersion: 1, scriptText: 'La luna ilumina la noche.', fps: 30,
  scenes: Object.freeze([{ id: 'scene-one', phraseIndex: 0, text: 'La luna.', category: 'stock', startFrame: 0, frames: 90, contextBefore: [], contextAfter: [] }]) });

test('legacy projects keep DeepSeek defaults and preserve stale model IDs for explicit replacement', () => {
  assert.deepEqual(normalizeDirectorPreference(undefined, undefined), { providerId: 'nvidia', modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b' });
  assert.deepEqual(normalizeDirectorPreference('chatgpt', undefined), { providerId: 'chatgpt', modelId: '' });
  assert.deepEqual(normalizeDirectorPreference('chatgpt', 'removed-model'), { providerId: 'chatgpt', modelId: 'removed-model' });
  // Gemini y Claude YA no son "próximamente": se respetan, cada uno con su modelo por defecto.
  assert.deepEqual(normalizeDirectorPreference('gemini', 'fake'), { providerId: 'gemini', modelId: 'fake' });
  assert.deepEqual(normalizeDirectorPreference('gemini', undefined), { providerId: 'gemini', modelId: 'gemini-3.8-flash' });
  assert.deepEqual(normalizeDirectorPreference('anthropic', undefined), { providerId: 'anthropic', modelId: 'claude-opus-5-5' });
  // Un proveedor que no existe sigue cayendo en el de siempre, que es lo que protege a un
  // proyecto guardado con un nombre que ya no se reconoce.
  assert.deepEqual(normalizeDirectorPreference('inventado', 'x'), { providerId: 'nvidia', modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b' });
});

test('OAuth uses the official dynamic client flow, persisted host, loopback PKCE and explicit plan permission', async t => {
  const f = fixture(t, { scopes: 'openid profile email offline_access resource.invoke' });
  await assert.rejects(connected(f), error => error instanceof SiwcError && error.code === 'PERMISSION_REQUIRED');
  const state = await f.runtime.getState();
  assert.equal(state.profiles.length, 1);
  assert.equal(state.profiles[0].connected, true);
  assert.equal(state.profiles[0].planUsageEnabled, false);
  assert.equal(state.activeProfileId, 'oaiapp_test_registration');
  assert.equal(f.state.authUrl.searchParams.get('client_id'), 'dynamic_agent_client');
  assert.equal(f.state.authUrl.searchParams.get('agent_name_hint'), 'Cipher Studio');
  assert.equal(f.state.authUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(f.state.authUrl.searchParams.get('resource'), 'https://api.openai.com/v1');
  assert.match(f.state.authUrl.searchParams.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
  assert.ok(f.state.authUrl.searchParams.get('scope').includes('chatgpt.tokens.use.direct'));
  const stored = await fs.readFile(path.join(f.userDataPath, 'siwc', 'profile-store.bin'));
  assert.ok(stored.subarray(0, 12).equals(Buffer.from('TEST-CIPHER:')));
  assert.equal(stored.includes(Buffer.from('initial-access-token')), false);
  await assert.rejects(f.runtime.listModels(), error => error.code === 'PERMISSION_REQUIRED');
  assert.equal(f.calls.some(call => call.url.endsWith('/v1/models')), false);
});

test('closing the login flow cancels OAuth without creating a connected profile', async t => {
  let browserOpened;
  const opened = new Promise(resolve => { browserOpened = resolve; });
  const f = fixture(t, { openExternal: async value => { f.state.authUrl = new URL(value); browserOpened(); } });
  const pending = f.runtime.signIn();
  await opened;
  f.runtime.cancelSignIn();
  await assert.rejects(pending, error => error instanceof SiwcError && error.code === 'LOGIN_CANCELLED');
  const state = await f.runtime.getState();
  assert.equal(state.profiles.length, 0);
  assert.equal(state.activeProfileId, null);
});

test('catalog errors distinguish expired session, account/model permission, limits and network failure', async t => {
  const scenarios = [
    [{ catalogStatus: 401 }, 'SESSION_EXPIRED'],
    [{ catalogStatus: 403 }, 'ACCOUNT_MODEL'],
    [{ catalogStatus: 429, catalogErrorCode: 'subscription_sharing_usage_limit_exceeded' }, 'USAGE_LIMIT'],
    [{ modelNetworkError: true }, 'NETWORK'],
  ];
  for (const [options, expected] of scenarios) {
    const f = fixture(t, options);
    await connected(f);
    await assert.rejects(f.runtime.listModels(), error => error instanceof SiwcError && error.code === expected);
  }
});

test('SIWC visual evaluation sends bounded labeled images and accepts only supplied plan/candidate/window/crop IDs', async t => {
  const f = fixture(t); await connected(f);
  const dataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD';
  const input = { planId: 'plan-test', planRevision: 4, sceneId: 'scene-one',
    scriptText: 'Una frase anterior. Sigue practicando. Una frase posterior.', sceneText: 'Sigue practicando.',
    contextBefore: ['Una frase anterior.'], contextAfter: ['Una frase posterior.'],
    visualIntent: 'El esfuerzo repetido representa la idea de persistir.', searchQuery: 'person practicing a skill', sampleLayout: 'single-crop',
    proposal: { idea: 'Esfuerzo repetido', visibleTarget: 'persona practicando', relation: 'metaphorical',
      rationale: 'La práctica ilustra insistencia sin afirmarla como hecho.', essentialElements: ['persona practicando'], optionalDetails: [] },
    outputFormat: { aspectRatio: '9:16', width: 1080, height: 1920 }, clipDurationSeconds: 2.5,
    candidates: [{ id: 'pixabay:123', title: 'Training', tags: ['training'], width: 1920, height: 1080,
      durationSeconds: 10, intervals: [{ id: 'window-mid', startSeconds: 3, durationSeconds: 2.5 }],
      crops: [{ id: 'center', label: 'Centro' }] }],
    samples: [{ id: 'sample-1', candidateId: 'pixabay:123', intervalId: 'window-mid',
      cropId: 'center', timeSeconds: 3.5, dataUrl }, { id: 'sample-2', candidateId: 'pixabay:123', intervalId: 'window-mid',
      cropId: 'center', timeSeconds: 5, dataUrl }] };
  const result = await f.runtime.reviewStockVisual('oaiapp_test_registration', 'test-model-one', input,
    new AbortController().signal);
  assert.deepEqual({ decision: result.decision, candidateId: result.candidateId,
    intervalId: result.intervalId, cropId: result.cropId, planId: result.planId,
    planRevision: result.planRevision, actualModelId: result.actualModelId },
  { decision: 'choose', candidateId: 'pixabay:123', intervalId: 'window-mid', cropId: 'center',
    planId: 'plan-test', planRevision: 4, actualModelId: 'test-model-one' });
  const request = f.state.lastRequest;
  assert.equal(request.model, 'test-model-one'); assert.equal(request.store, false); assert.equal(request.stream, true);
  const visualRequest = JSON.parse(request.input[0].content[0].text);
  assert.equal(visualRequest.scriptText, input.scriptText); assert.equal(visualRequest.sceneText, input.sceneText);
  assert.equal(visualRequest.visualIntent, input.visualIntent); assert.equal(visualRequest.searchQuery, input.searchQuery);
  assert.equal(visualRequest.sampleLayout, 'single-crop');
  assert.deepEqual(visualRequest.contextBefore, input.contextBefore); assert.deepEqual(visualRequest.contextAfter, input.contextAfter);
  assert.equal(request.input[0].content.at(-1).type, 'input_image');
  assert.equal(request.input[0].content.some(item => item.type === 'input_image' && item.detail === 'low' && item.image_url === dataUrl), true);
  assert.ok(request.instructions.includes('Solo has visto fotogramas'));
  assert.ok(request.instructions.includes('Los essentialElements señalan lo necesario'));
  assert.ok(request.instructions.includes('metáfora fácil de entender'));
  const content = request.input[0].content;
  const imageLabels = content.filter((item, index) => item.type === 'input_text' && content[index + 1]?.type === 'input_image');
  assert.equal(imageLabels.length, 2);
  assert.ok(imageLabels.every(item => item.text.includes('encuadre exacto center') && item.text.includes('únicamente este recorte')));
});

test('SIWC refuses a crop without two distinct labeled sample times before making an inference', async t => {
  const f = fixture(t); await connected(f);
  const dataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQABAAD/2wBD';
  const input = { planId: 'plan-test', planRevision: 4, sceneId: 'scene-one', scriptText: 'Persistir.', sceneText: 'Persistir.',
    contextBefore: [], contextAfter: [], visualIntent: 'Seguir practicando.', searchQuery: 'person practicing',
    proposal: { idea: 'Esfuerzo', visibleTarget: 'persona practicando', relation: 'metaphorical', rationale: 'Representa persistir.',
      essentialElements: ['persona practicando'], optionalDetails: [] }, outputFormat: { aspectRatio: '9:16', width: 1080, height: 1920 },
    clipDurationSeconds: 2.5, sampleLayout: 'single-crop',
    candidates: [{ id: 'pixabay:123', width: 1920, height: 1080, durationSeconds: 8,
      intervals: [{ id: 'window-1', startSeconds: 1, durationSeconds: 2.5 }], crops: [{ id: 'left', label: 'Izquierda' }] }],
    samples: [{ id: 'only-one-time', candidateId: 'pixabay:123', intervalId: 'window-1', cropId: 'left', timeSeconds: 1.5, dataUrl }] };
  await assert.rejects(f.runtime.reviewStockVisual('oaiapp_test_registration', 'test-model-one', input, new AbortController().signal),
    error => error instanceof SiwcError && /dos tiempos/.test(error.message));
  assert.equal(f.state.inferenceCount, 0, 'invalid crop evidence must be rejected before SIWC inference');
});

test('model catalog uses the account slugs and inference accepts only a completed JSON proposal', async t => {
  const f = fixture(t);
  await connected(f);
  const models = await f.runtime.listModels('oaiapp_test_registration');
  assert.deepEqual(models, [{ slug: 'test-model-one', displayName: 'Test Model One' }]);
  const proposal = await f.runtime.propose('oaiapp_test_registration', models[0].slug, sampleInput, new AbortController().signal);
  assert.deepEqual(proposal, { scenes: [{ id: 'scene-one', visualIntent: 'Superficie lunar',
    visualProposal: { idea: 'Noche iluminada', visibleTarget: 'luna en el cielo', relation: 'literal', rationale: 'La frase nombra la luna.', essentialElements: ['luna visible'], optionalDetails: [] }, searchQueries: ['moon surface'], sourceStart: 1 }] });
  assert.equal(f.state.lastRequest.input[0].role, 'user');
  assert.ok(f.state.lastRequest.instructions.includes('metáfora'));
  assert.equal(f.state.lastRequest.input[0].content.includes('C:\\private'), false);
  assert.deepEqual(JSON.parse(f.state.lastRequest.input[0].content).scenes,
    [{ id: 'scene-one', text: 'La luna.', contextBefore: [], contextAfter: [], category: 'stock', startFrame: 0, frames: 90 }]);
  const after = await f.runtime.getState();
  assert.deepEqual(after.lastInference, { provider: 'chatgpt', model: 'test-model-one',
    completedAt: after.lastInference.completedAt, durationMs: after.lastInference.durationMs, status: 'completed',
    actualModelId: 'test-model-one', providerRequestId: 'req-fixture-42', providerResponseId: 'resp-fixture-1',
    inputTokens: 9, outputTokens: 7, totalTokens: 16 });
});

test('expired access tokens refresh once with the account registration and rotating token', async t => {
  const f = fixture(t, { expires: 0 });
  await connected(f);
  const [first, second] = await Promise.all([f.runtime.listModels(), f.runtime.listModels()]);
  assert.deepEqual(first, second);
  assert.equal(f.state.refreshCount, 1);
  const calls = f.calls.filter(call => call.url.endsWith('/api/accounts/oauth/token'));
  const refreshForm = new URLSearchParams(calls[1].init.body);
  assert.equal(refreshForm.get('grant_type'), 'refresh_token');
  assert.equal(refreshForm.get('client_id'), 'oaiapp_test_registration');
  assert.equal(refreshForm.get('refresh_token'), 'initial-refresh-token');
});

test('incomplete responses and cancellation never apply a proposal', async t => {
  const partial = fixture(t, { inference: 'partial' });
  await connected(partial);
  await assert.rejects(partial.runtime.propose('oaiapp_test_registration', 'test-model-one', sampleInput,
    new AbortController().signal), error => error.code === 'RESPONSE_PARTIAL');
  const partialRecord = (await partial.runtime.getState()).lastInference;
  assert.deepEqual(partialRecord, {
    provider: 'chatgpt', model: 'test-model-one', completedAt: partialRecord.completedAt,
    durationMs: partialRecord.durationMs, status: 'failed',
    actualModelId: 'test-model-one', providerRequestId: 'req-fixture-42', providerResponseId: 'resp-partial-1',
    errorCode: 'RESPONSE_PARTIAL' });

  const cancelled = fixture(t, { inference: 'cancel' });
  await connected(cancelled);
  const controller = new AbortController();
  const pending = cancelled.runtime.propose('oaiapp_test_registration', 'test-model-one', sampleInput, controller.signal);
  setTimeout(() => controller.abort(new Error('test-cancel')), 30);
  await assert.rejects(pending, /test-cancel/);
  const cancelledRecord = (await cancelled.runtime.getState()).lastInference;
  assert.equal(cancelledRecord.status, 'cancelled');
  assert.equal(cancelledRecord.model, 'test-model-one');
  assert.equal(cancelledRecord.providerRequestId, 'req-fixture-42');
  assert.equal(cancelledRecord.errorCode, 'CANCELLED');
});

test('un JSON envuelto en una cerca de código o entre frases se acepta; uno cortado o vacío no, y la respuesta queda guardada', async t => {
  for (const modo of ['fenced-json', 'prose-json']) {
    const f = fixture(t, { inference: modo });
    await connected(f);
    const proposal = await f.runtime.propose('oaiapp_test_registration', 'test-model-one', sampleInput, new AbortController().signal);
    assert.equal(proposal.scenes[0].id, 'scene-one', modo);
  }
  // Un JSON cortado a mitad NO se completa ni se aplica: una propuesta a medias metería escenas que el director no decidió.
  for (const modo of ['truncated-json', 'empty-text']) {
    const f = fixture(t, { inference: modo });
    await connected(f);
    await assert.rejects(f.runtime.propose('oaiapp_test_registration', 'test-model-one', sampleInput, new AbortController().signal),
      error => error.code === 'RESPONSE_INVALID' && /respuesta-invalida\.txt/.test(error.message), modo);
    const guardada = await fs.readFile(path.join(f.userDataPath, 'siwc', 'respuesta-invalida.txt'), 'utf8');
    assert.match(guardada, /modelo test-model-one · \d+ caracteres/, modo);
  }
});

test('malformed JSON and an uncancellable late response are discarded and recorded as failures', async t => {
  const invalid = fixture(t, { inference: 'invalid-json' });
  await connected(invalid);
  await assert.rejects(invalid.runtime.propose('oaiapp_test_registration', 'test-model-one', sampleInput,
    new AbortController().signal), error => error.code === 'RESPONSE_INVALID');
  assert.equal((await invalid.runtime.getState()).lastInference.errorCode, 'RESPONSE_INVALID');

  const late = fixture(t, { inference: 'late' });
  await connected(late);
  const controller = new AbortController();
  const pending = late.runtime.propose('oaiapp_test_registration', 'test-model-one', sampleInput, controller.signal);
  for (let i = 0; i < 100 && !late.state.resolveLateResponse; i++)
    await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(typeof late.state.resolveLateResponse, 'function', 'the mocked request reached the pending response');
  controller.abort(new Error('late-response-cancel'));
  assert.equal(late.state.requestSignal.aborted, true);
  const proposal = JSON.stringify({ scenes: [{ id: 'scene-one', visualIntent: 'Una idea tardía',
    visualProposal: { idea: 'Una idea tardía', visibleTarget: 'persona anotando una idea', relation: 'metaphorical', rationale: 'Una nota visible representa una idea que llega después.', essentialElements: ['persona escribiendo una nota'], optionalDetails: [] }, searchQueries: ['late response'], sourceStart: 0 }] });
  const events = [
    { type: 'response.output_text.delta', delta: proposal },
    { type: 'response.completed', response: { id: 'resp-too-late', model: 'test-model-one',
      usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } },
  ];
  late.state.resolveLateResponse(new Response(events.map(event => `data: ${JSON.stringify(event)}\n\n`).join(''),
    { headers: { 'Content-Type': 'text/event-stream', 'x-request-id': 'req-too-late' } }));
  await assert.rejects(pending, /late-response-cancel/);
  const lateRecord = (await late.runtime.getState()).lastInference;
  assert.equal(lateRecord.status, 'cancelled');
  assert.equal(lateRecord.errorCode, 'CANCELLED');
  assert.equal(lateRecord.providerResponseId, undefined);
  assert.equal(lateRecord.totalTokens, undefined);
});

test('disconnect revokes refresh token, removes local credentials and retains the registration identity', async t => {
  const f = fixture(t);
  await connected(f);
  const hostId = f.state.authUrl.searchParams.get('ext_agent_host_id');
  const result = await f.runtime.disconnect('oaiapp_test_registration');
  assert.equal(result.revocationConfirmed, true);
  assert.equal(result.state.activeProfileId, null);
  assert.equal(result.state.profiles[0].connected, false);
  assert.equal(result.state.profiles[0].id, 'oaiapp_test_registration');
  await assert.rejects(f.runtime.listModels('oaiapp_test_registration'), error => error.code === 'DISCONNECTED');
  const reconnected = await f.runtime.signIn('oaiapp_test_registration');
  assert.equal(reconnected.activeProfileId, 'oaiapp_test_registration');
  assert.equal(reconnected.profiles.length, 1);
  assert.equal(reconnected.profiles[0].connected, true);
  assert.equal(f.state.authUrl.searchParams.get('client_id'), 'oaiapp_test_registration');
  assert.equal(f.state.authUrl.searchParams.get('ext_agent_host_id'), hostId);
});

// ── UNA LLAVE DE CIERRE DE MÁS NO PUEDE COSTAR EL VÍDEO ENTERO ───────────────────────────────
//
// VISTO EN UNA PASADA REAL de John (22-10-2026, gpt-6-luna, 27 escenas): el modelo cerró CADA
// escena con dos llaves en vez de una — `..."sourceStart":0}}` seguido de `,{"id":"1"` —, 27
// llaves sobrantes en 27.931 caracteres. Las 27 escenas estaban COMPLETAS, con sus consultas,
// sus iconos y su `sourceStart`, y se perdió el vídeo entero por eso.
test('un cierre sobrante se poda y se lee lo que el modelo sí escribió', () => {
  const escena = n => '{"id":"' + n + '","visualIntent":"algo","searchQueries":["una","otra"],"sourceStart":0}';
  const roto = '{"scenes":[' + [0, 1, 2].map(n => escena(n) + '}').join(',') + ']}';
  assert.throws(() => JSON.parse(roto), 'el fixture tiene que ser JSON inválido de verdad');
  const leido = leerJsonDelModelo(roto);
  assert.equal(leido.scenes.length, 3);
  assert.deepEqual(leido.scenes.map(s => s.id), ['0', '1', '2']);
  assert.deepEqual(leido.scenes[1].searchQueries, ['una', 'otra'], 'no se puede perder nada por el camino');
});

test('un JSON CORTADO se sigue rechazando: completarlo inventaría escenas', () => {
  for (const cortado of ['{"scenes":[{"id":"0","visualIntent":"algo"',
                         '{"scenes":[{"id":"0","searchQueries":["una"',
                         '{"scenes":['])
    assert.throws(() => leerJsonDelModelo(cortado), /no contiene un JSON valido/);
});

// MEDIDO EN UNA PASADA REAL de John (24-10-2026, gpt-6-luna, 15 escenas): la respuesta
// terminaba en `}]】【。` — las 15 escenas COMPLETAS, el array CERRADO, y en el sitio del `}`
// que cierra el objeto raíz, tres caracteres CJK. Se perdió el vídeo entero y el montaje avisó
// de 67.467 segundos de recursos que faltaban.
test('basura pegada al final con el JSON ya completo: se recorta y se cierra el envoltorio', () => {
  const escena = n => '{"id":"' + n + '","visualIntent":"algo","searchQueries":["una"],"sourceStart":0}';
  const roto = '{"scenes":[' + [0, 1, 2].map(escena).join(',') + ']' + '】【。';
  assert.throws(() => JSON.parse(roto), 'el fixture tiene que ser JSON inválido de verdad');
  const leido = leerJsonDelModelo(roto);
  assert.equal(leido.scenes.length, 3, 'las tres escenas estaban enteras y no se pierde ninguna');
  assert.deepEqual(leido.scenes.map(s => s.id), ['0', '1', '2']);
});

test('la cola solo se perdona si el array YA estaba cerrado', () => {
  // Sin el `]`, alguna escena pudo quedarse a medias: cerrar el array ahí inventaría el final.
  const sinCerrar = '{"scenes":[{"id":"0","visualIntent":"algo"}】【。';
  assert.throws(() => leerJsonDelModelo(sinCerrar), /no contiene un JSON valido/);
});

test('una escena cortada CON basura detrás se sigue rechazando', () => {
  const cortado = '{"scenes":[{"id":"0","visualIntent":"a med】【。';
  assert.throws(() => leerJsonDelModelo(cortado), /no contiene un JSON valido/);
});

test('lo que ya era válido se lee igual que siempre', () => {
  assert.deepEqual(leerJsonDelModelo('{"scenes":[]}'), { scenes: [] });
  assert.deepEqual(leerJsonDelModelo(['```json', '{"a":1}', '```'].join(String.fromCharCode(10))), { a: 1 });
});
