// Isolated atomic plan persistence checks. No user project or media is touched.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

let temp, storage;

before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-build-storage-'));
  const compiler = process.env.CIPHER_TSC || require.resolve('typescript/lib/tsc.js');
  const compiled = spawnSync(process.execPath, [compiler, '--target', 'es2020', '--module', 'commonjs',
    '--moduleResolution', 'node', '--strict', '--noUnusedLocals', '--skipLibCheck', '--esModuleInterop',
    '--rootDir', 'src', '--outDir', path.join(temp, 'compiled'),
    'src/shared/build-plan.ts', 'src/main/build/storage.ts'],
  { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  storage = require(path.join(temp, 'compiled/main/build/storage.js'));
});

after(async () => { if (temp) await fs.rm(temp, { recursive: true, force: true }); });

function eperm(source, destination) {
  const error = new Error(`EPERM: operation not permitted, rename '${source}' -> '${destination}'`);
  error.code = 'EPERM';
  return error;
}

test('retries a transient EPERM and commits the new plan with a last-good backup', async () => {
  const project = path.join(temp, 'transient');
  const file = path.join(project, 'build', 'plan.json');
  await fs.mkdir(path.dirname(file), { recursive: true });
  const oldPlan = { revision: 1, scenes: [{ id: 'done', status: 'complete' }] };
  const newPlan = { revision: 2, scenes: [{ id: 'done', status: 'complete' }, { id: 'next', status: 'pending' }] };
  await fs.writeFile(file, JSON.stringify(oldPlan));

  const nativeRename = fs.rename;
  let denied = 2;
  let attempts = 0;
  fs.rename = async (source, destination) => {
    if (path.resolve(destination) === path.resolve(file) && denied > 0) {
      denied--;
      attempts++;
      throw eperm(source, destination);
    }
    if (path.resolve(destination) === path.resolve(file)) attempts++;
    return nativeRename(source, destination);
  };
  try { await storage.atomicJson(file, newPlan); }
  finally { fs.rename = nativeRename; }

  assert.equal(attempts, 3);
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), newPlan);
  assert.deepEqual(JSON.parse(await fs.readFile(`${file}.bak`, 'utf8')), oldPlan);
  assert.deepEqual(JSON.parse(await fs.readFile(`${file}.before-1b`, 'utf8')), oldPlan);
  const leftovers = (await fs.readdir(path.dirname(file))).filter(name => /^plan\.json\..*\.tmp(?:\.bak)?$/.test(name));
  assert.deepEqual(leftovers, []);
});

test('preserves the completed temp and previous plan if replacement remains denied', async () => {
  const project = path.join(temp, 'persistent');
  const file = path.join(project, 'build', 'plan.json');
  await fs.mkdir(path.dirname(file), { recursive: true });
  const oldPlan = { revision: 1, scenes: [{ id: 'done', status: 'complete' }] };
  const newPlan = { revision: 2, scenes: [{ id: 'done', status: 'complete' }, { id: 'next', status: 'pending' }] };
  await fs.writeFile(file, JSON.stringify(oldPlan));

  const nativeRename = fs.rename;
  let attempts = 0;
  fs.rename = async (source, destination) => {
    if (path.resolve(destination) === path.resolve(file)) {
      attempts++;
      throw eperm(source, destination);
    }
    return nativeRename(source, destination);
  };
  try {
    await assert.rejects(storage.atomicJson(file, newPlan), error => error.code === 'EPERM');
  } finally { fs.rename = nativeRename; }

  assert.equal(attempts, 6);
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), oldPlan);
  assert.deepEqual(JSON.parse(await fs.readFile(`${file}.bak`, 'utf8')), oldPlan);
  const leftovers = (await fs.readdir(path.dirname(file))).filter(name => /^plan\.json\.[a-f0-9-]+\.tmp$/.test(name));
  assert.equal(leftovers.length, 1);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(path.dirname(file), leftovers[0]), 'utf8')), newPlan);
});
