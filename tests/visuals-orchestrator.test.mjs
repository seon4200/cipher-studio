import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { directVisualsFromProject } from '../src/main/visuals/orchestrator.ts';

const digest = value => createHash('sha256').update(value).digest('hex');
const testTempRoot = process.env.CIPHER_VISUALS_TEST_TMP || os.tmpdir();

test('blocks before model inference when ChatGPT has no active account and keeps source project read-only', async () => {
  const userDataPath = await mkdtemp(path.join(testTempRoot, 'cipher-visuals-orchestrator-'));
  const sourceProjectPath = path.join(userDataPath, 'projects', 'isolated-input');
  await mkdir(sourceProjectPath, { recursive: true });
  const sourceFile = path.join(sourceProjectPath, 'project-state.json');
  const state = { aiScript: 'Un guion de prueba.', aspectRatio: '9:16', newAudioSegments: [
    { id: 'clip-a', start: 2, end: 5, text: 'La idea cambia con contexto.' },
  ] };
  const sourceBytes = Buffer.from(JSON.stringify(state));
  await writeFile(sourceFile, sourceBytes);
  let modelCalls = 0;
  try {
    const result = await directVisualsFromProject({
      userDataPath, sourceProjectPath, providerId: 'chatgpt', modelId: 'gpt-test',
      siwc: { getState: async () => ({ activeProfileId: null, profiles: [] }),
        listModels: async () => { modelCalls++; throw new Error('No debe consultar modelos.'); } },
    });
    assert.equal(result.success, false);
    assert.equal(result.simulated, false);
    assert.equal(result.code, 'CHATGPT_ACCOUNT_REQUIRED');
    assert.equal(modelCalls, 0);
    assert.equal(digest(await readFile(sourceFile)), digest(sourceBytes));
    const attempt = JSON.parse(await readFile(path.join(result.projectPath, 'visuals-attempt.json'), 'utf8'));
    assert.equal(attempt.status, 'blocked');
    assert.equal(attempt.segments.length, 1);
    assert.equal(attempt.segments[0].id, 'clip-a');
    assert.equal(attempt.segments[0].start, 2);
    assert.equal(attempt.segments[0].duration, 3);
  } finally { await rm(userDataPath, { recursive: true, force: true }); }
});

test('refuses a non-ChatGPT provider without calling it as a fallback', async () => {
  const userDataPath = await mkdtemp(path.join(testTempRoot, 'cipher-visuals-provider-'));
  let calls = 0;
  try {
    const result = await directVisualsFromProject({
      userDataPath, sourceProjectPath: null, providerId: 'deepseek', modelId: 'deepseek-chat',
      siwc: { getState: async () => { calls++; throw new Error('No debe llamar proveedores.'); },
        listModels: async () => { calls++; return []; } },
    });
    assert.equal(result.success, false);
    assert.equal(result.code, 'CHATGPT_REQUIRED');
    assert.equal(calls, 0);
  } finally { await rm(userDataPath, { recursive: true, force: true }); }
});
