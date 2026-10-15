import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { getVisualsDemoState } from '../src/main/visuals/demo.ts';

const testTempRoot = process.env.CIPHER_VISUALS_TEST_TMP || os.tmpdir();

async function createSavedDemo(userDataPath, scenePaths) {
  const projectId = 'saved-demo';
  const libraryRoot = path.join(userDataPath, 'visuals-library');
  const projectPath = path.join(libraryRoot, 'test-projects', projectId);
  const clips = path.join(projectPath, 'clips');
  const scenes = path.join(projectPath, 'scenes');
  const previews = path.join(projectPath, 'previews');
  await Promise.all([clips, scenes, previews].map(directory => mkdir(directory, { recursive: true })));
  const files = {
    clipPath: path.join(clips, 'clip-01.mp4'),
    configPath: path.join(scenes, 'clip-01.json'),
    previewPath: path.join(previews, 'clip-01.jpg'),
    sequencePath: path.join(projectPath, 'sequence-3-clips.mp4'),
  };
  await Promise.all(Object.entries(files).map(([key, file]) => writeFile(file, key)));
  await writeFile(path.join(libraryRoot, 'test-projects', 'latest-test.json'), JSON.stringify({
    projectId,
    relativePath: path.join('test-projects', projectId),
  }));
  await writeFile(path.join(projectPath, 'visuals-project.json'), JSON.stringify({
    projectId,
    sequencePath: scenePaths.sequencePath || files.sequencePath,
    scenes: [{ id: 'clip-01', templateId: 'P01', durationSeconds: 3,
      clipPath: scenePaths.clipPath || files.clipPath,
      configPath: scenePaths.configPath || files.configPath,
      previewPath: scenePaths.previewPath || files.previewPath }],
  }));
  return { projectPath, files };
}

test('reopens the saved demo and remaps absolute paths from the legacy Electron data root', async () => {
  const root = await mkdtemp(path.join(testTempRoot, 'cipher-visuals-demo-reopen-'));
  const userDataPath = path.join(root, 'cipher-studio');
  const legacyProjectPath = path.join(root, 'Electron', 'visuals-library', 'test-projects', 'saved-demo');
  const legacy = {
    clipPath: path.join(legacyProjectPath, 'clips', 'clip-01.mp4'),
    configPath: path.join(legacyProjectPath, 'scenes', 'clip-01.json'),
    previewPath: path.join(legacyProjectPath, 'previews', 'clip-01.jpg'),
    sequencePath: path.join(legacyProjectPath, 'sequence-3-clips.mp4'),
  };
  try {
    const saved = await createSavedDemo(userDataPath, legacy);
    const reopened = await getVisualsDemoState(userDataPath);
    assert.ok(reopened);
    assert.equal(reopened.projectPath, saved.projectPath);
    assert.equal(reopened.sequencePath, saved.files.sequencePath);
    assert.equal(reopened.scenes.length, 1);
    assert.equal(reopened.scenes[0].clipPath, saved.files.clipPath);
    assert.equal(reopened.scenes[0].configPath, saved.files.configPath);
    assert.equal(reopened.scenes[0].previewPath, saved.files.previewPath);
    assert.equal(await readFile(reopened.scenes[0].configPath, 'utf8'), 'configPath');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('does not reopen a demo when a scene file points outside both project roots', async () => {
  const root = await mkdtemp(path.join(testTempRoot, 'cipher-visuals-demo-boundary-'));
  const userDataPath = path.join(root, 'cipher-studio');
  try {
    const saved = await createSavedDemo(userDataPath, {});
    const manifestPath = path.join(saved.projectPath, 'visuals-project.json');
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    manifest.scenes[0].clipPath = path.join(root, 'outside', 'clip-01.mp4');
    await writeFile(manifestPath, JSON.stringify(manifest));
    assert.equal(await getVisualsDemoState(userDataPath), null);
  } finally { await rm(root, { recursive: true, force: true }); }
});
