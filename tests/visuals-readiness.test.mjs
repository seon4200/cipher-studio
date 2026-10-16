import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { getVisualsReadiness } from '../src/main/visuals/readiness.ts';

const json = value => JSON.stringify(value, null, 2);
const hash = value => createHash('sha256').update(value).digest('hex');
const testTempRoot = process.env.CIPHER_VISUALS_TEST_TMP || os.tmpdir();

test('reports persisted resources and exact blockers without claiming Jev or missing engines', async () => {
  const userDataPath = await mkdtemp(path.join(testTempRoot, 'cipher-visuals-readiness-'));
  try {
    const libraryRoot = path.join(userDataPath, 'visuals-library');
    const version = 'test-1';
    const versionRoot = path.join(libraryRoot, 'versions', `resources-${version}`);
    const metadata = path.join(versionRoot, 'metadata');
    await mkdir(metadata, { recursive: true });
    const engineBytes = Buffer.from('real test engine');
    const enginePath = path.join(versionRoot, 'packages', 'ready', 'engine.cjs');
    await mkdir(path.dirname(enginePath), { recursive: true });
    await mkdir(path.join(versionRoot, 'images', 'hero-core'), { recursive: true });
    await mkdir(path.join(versionRoot, 'images', 'support'), { recursive: true });
    const packageRoot = path.join(versionRoot, 'packages', 'ready');
    await mkdir(path.join(versionRoot, 'node_modules', '@napi-rs', 'canvas'), { recursive: true });
    const ffmpegPath = path.join(versionRoot, 'ffmpeg.exe');
    await writeFile(ffmpegPath, 'ffmpeg test executable marker');
    await writeFile(path.join(versionRoot, 'node_modules', '@napi-rs', 'canvas', 'package.json'), json({ version: '0.1.100' }));
    await writeFile(enginePath, engineBytes);
    await writeFile(path.join(path.dirname(enginePath), 'render.cjs'), 'renderer');
    await writeFile(path.join(path.dirname(enginePath), 'preset.json'), '{}');
    await writeFile(path.join(packageRoot, 'package.json'), json({ dependencies: { '@napi-rs/canvas': '0.1.100' } }));
    await writeFile(path.join(versionRoot, 'images', 'hero-core', 'hero.png'), Buffer.alloc(32, 1));
    await writeFile(path.join(versionRoot, 'images', 'support', 'support.png'), Buffer.alloc(32, 1));

    const resources = [
      { assetId: 'hero-1', category: 'hero-core', imagePath: 'images/hero-core/hero.png',
        integrity: { catalogRuntimeExpectedSha256: hash(Buffer.alloc(32, 1)) } },
      { assetId: 'support-1', category: 'support', imagePath: 'images/support/support.png',
        integrity: { catalogRuntimeExpectedSha256: hash(Buffer.alloc(32, 1)) } },
    ];
    await writeFile(path.join(metadata, 'resource-index.json'), json({
      schemaVersion: '1.0', assets: resources,
    }));
    await writeFile(path.join(versionRoot, 'install-report.json'), json({ hashesVerified: 2, ffmpegPath,
      contractSmokeTests: [{ contract: 'unknown:packages/ready/engine.cjs', passed: true, durationMs: 25 }] }));
    const readyTemplate = {
      id: 'P01',
      implementation: {
        package: 'packages/ready',
        engine: 'packages/ready/engine.cjs',
        engineSHA256: hash(engineBytes),
        renderer: 'packages/ready/render.cjs',
        preset: 'packages/ready/preset.json',
        sourceArchive: 'ready.zip',
      },
    };
    const missingTemplate = {
      id: 'R01',
      implementation: {
        package: 'packages/missing',
        engine: 'packages/missing/scene.js',
        engineSHA256: 'a'.repeat(64),
        renderer: 'packages/missing/render.cjs',
        preset: 'presets/R01.json',
        sourceArchive: 'missing.zip',
      },
    };
    await writeFile(path.join(metadata, 'indice-plantillas.json'), json({
      catalogVersion: 'test-1', templates: [readyTemplate, missingTemplate],
    }));
    await writeFile(path.join(metadata, 'indice-jev.json'), json({
      catalogVersion: 'test-1', rules: [], templates: [],
    }));
    await writeFile(path.join(libraryRoot, 'active-resources.json'), json({
      resourcesVersion: version,
      resourcesPath: path.join('versions', `resources-${version}`),
    }));

    const result = await getVisualsReadiness({
      userDataPath,
      directorState: {
        activeProfileId: 'profile-1',
        profiles: [{ id: 'profile-1', email: 'hidden', connected: true, planUsageEnabled: true, expiresAt: null }],
        lastInference: null,
      },
      environment: { DEEPSEEK_API_KEY: 'configured', PEXELS_API_KEY: 'configured-but-video-only' },
    });

    assert.equal(result.library.installed, true, JSON.stringify(result.library));
    assert.equal(result.library.verifiedFiles, 2);
    assert.equal(result.library.heroCore, 1);
    assert.equal(result.library.support, 1);
    assert.equal(result.templates.metadataCount, 2);
    assert.equal(result.templates.renderReadyCount, 1);
    assert.equal(result.templates.referencesVerifiedCount, 1);
    assert.equal(result.templates.canvasDependencyVersion, '0.1.100');
    assert.equal(result.templates.ffmpegAvailable, true);
    assert.deepEqual(result.templates.missingPackages, ['missing.zip', 'packages/missing']);
    assert.equal(result.providers.chatgpt.connected, true);
    assert.equal(result.providers.deepseek.configured, true);
    assert.equal(result.providers.jev.identified, true);
    assert.equal(result.providers.jev.provider, 'TypeSafe');
    assert.equal(result.providers.jev.keyStored, false);
    assert.equal(result.providers.externalImageSearch.available, false);
    assert.ok(result.providers.externalImageSearch.configuredProviders.includes('Pexels (integrado solo para video)'));
    assert.equal(result.blockers.some(message => message.includes('búsqueda y descarga de imágenes') || message.includes('PEXELS_API_KEY')), false);
    assert.equal(result.readyForAutomaticRender, false);
    assert.ok(result.blockers.some(message => message.includes('Jev')));
    assert.ok(result.templates.missingFiles.includes('packages/missing/scene.js'));
  } finally {
    await rm(userDataPath, { recursive: true, force: true });
  }
});

test('rejects a catalog pointer that escapes the Cipher library root', async () => {
  const userDataPath = await mkdtemp(path.join(testTempRoot, 'cipher-visuals-pointer-'));
  try {
    const libraryRoot = path.join(userDataPath, 'visuals-library');
    await mkdir(libraryRoot, { recursive: true });
    await writeFile(path.join(libraryRoot, 'active-resources.json'), json({
      resourcesVersion: 'v1',
      resourcesPath: path.join('..', 'outside'),
    }));
    const result = await getVisualsReadiness({ userDataPath, environment: {} });
    assert.equal(result.library.installed, false);
    assert.equal(result.library.path, null);
    assert.equal(result.templates.metadataCount, 0);
  } finally {
    await rm(userDataPath, { recursive: true, force: true });
  }
});
