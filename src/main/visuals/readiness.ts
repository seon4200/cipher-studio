import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { DirectorAuthState } from '../../shared/director-provider';
import type { VisualsReadiness } from '../../shared/visuals';

type JsonRecord = Record<string, any>;

const readJson = async (file: string): Promise<JsonRecord | null> => {
  try {
    const value = JSON.parse(await fs.readFile(file, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch { return null; }
};

const safeVersion = (value: unknown): string | null =>
  typeof value === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(value) ? value : null;

const isInside = (root: string, candidate: string) => {
  const relative = path.relative(root, candidate);
  return !!relative && !relative.startsWith('..') && !path.isAbsolute(relative);
};

const fileHash = async (file: string) => createHash('sha256').update(await fs.readFile(file)).digest('hex');

export async function getVisualsReadiness(options: {
  userDataPath: string;
  directorState?: DirectorAuthState | null;
  environment?: NodeJS.ProcessEnv;
}): Promise<VisualsReadiness> {
  const libraryRoot = path.join(options.userDataPath, 'visuals-library');
  const pointer = await readJson(path.join(libraryRoot, 'active-resources.json'));
  const version = safeVersion(pointer?.resourcesVersion);
  const resourceRelative = typeof pointer?.resourcesPath === 'string' ? pointer.resourcesPath : '';
  const versionRoot = path.resolve(libraryRoot, resourceRelative);
  const pointerIsSafe = !!version && isInside(libraryRoot, versionRoot) &&
    path.normalize(resourceRelative) === path.join('versions', `resources-${version}`);
  const resourceIndexPath = path.join(versionRoot, 'metadata', 'resource-index.json');
  const resourceIndex = pointerIsSafe ? await readJson(resourceIndexPath) : null;
  const assets: JsonRecord[] = Array.isArray(resourceIndex?.assets) ? resourceIndex.assets : [];
  const heroCore = assets.filter(asset => asset?.category === 'hero-core').length;
  const support = assets.filter(asset => asset?.category === 'support').length;

  let verifiedFiles = 0;
  let missingFiles = 0;
  if (pointerIsSafe && assets.length) {
    for (const asset of assets) {
      const rel = typeof asset?.imagePath === 'string' ? asset.imagePath : '';
      if (!/^images\/(hero-core|support)\/[A-Za-z0-9_-]+\.png$/.test(rel)) { missingFiles++; continue; }
      const file = path.resolve(versionRoot, rel);
      if (!isInside(versionRoot, file)) { missingFiles++; continue; }
      const expectedHash = asset?.integrity?.catalogRuntimeExpectedSha256 || asset?.integrity?.catalogRuntimeActualSha256;
      try {
        const stat = await fs.stat(file);
        const actualHash = await fileHash(file);
        if (stat.isFile() && stat.size >= 24 && typeof expectedHash === 'string' && actualHash === expectedHash.toLowerCase())
          verifiedFiles++;
        else missingFiles++;
      } catch { missingFiles++; }
    }
  } else if (assets.length) missingFiles = assets.length;

  const templateVersion = safeVersion(pointer?.templateVersion);
  const hasSeparateTemplateVersion = !!templateVersion;
  const templateRelative = typeof pointer?.templatePath === 'string' && pointer.templatePath
    ? pointer.templatePath : resourceRelative;
  const templateRoot = path.resolve(libraryRoot, templateRelative);
  const templatePointerIsSafe = hasSeparateTemplateVersion
    ? isInside(libraryRoot, templateRoot) && path.normalize(templateRelative) === path.join('versions', `templates-${templateVersion}`)
    : pointerIsSafe && templateRoot === versionRoot;
  const templateInstallReport = templatePointerIsSafe
    ? await readJson(path.join(templateRoot, 'install-report.json')) : null;
  const templateIndex = templatePointerIsSafe
    ? await readJson(path.join(templateRoot, 'metadata', 'indice-plantillas.json')) : null;
  const jevIndex = templatePointerIsSafe
    ? await readJson(path.join(templateRoot, 'metadata', 'indice-jev.json')) : null;
  const templates: JsonRecord[] = Array.isArray(templateIndex?.templates) ? templateIndex.templates : [];
  const missingFilesSet = new Set<string>();
  const missingPackagesSet = new Set<string>();
  let referencesVerifiedCount = 0;
  let renderReadyCount = 0;

  const safeFile = (root: string, relativePath: unknown): string | null => {
    if (typeof relativePath !== 'string' || !relativePath || path.isAbsolute(relativePath) ||
        relativePath.split(/[\\/]/).some(part => part === '..' || part === '.')) return null;
    const file = path.resolve(root, relativePath);
    return isInside(root, file) ? file : null;
  };
  const collectStrings = (value: unknown, output: string[] = []): string[] => {
    if (typeof value === 'string') output.push(value);
    else if (Array.isArray(value)) value.forEach(item => collectStrings(item, output));
    else if (value && typeof value === 'object') Object.values(value).forEach(item => collectStrings(item, output));
    return output;
  };
  const contractFor = (engine: string) => engine.includes('p01-p10') ? 'p-scenes:p01-p10'
    : engine.includes('p17-p35') ? 'p-scenes:p17-p35'
      : engine.includes('r01-r28') ? 'r-scenes:r01-r28' : `unknown:${engine}`;
  const contractTests: VisualsReadiness['templates']['contractSmokeTests'] =
    Array.isArray(templateInstallReport?.contractSmokeTests)
      ? templateInstallReport.contractSmokeTests.map((item: JsonRecord) => ({
        contract: String(item?.contract || ''), passed: item?.passed === true,
        durationMs: Number.isFinite(item?.durationMs) ? Number(item.durationMs) : null,
        error: typeof item?.error === 'string' ? item.error : null,
      })) : [];
  const canvasRuntime = await readJson(path.join(templateRoot, 'node_modules', '@napi-rs', 'canvas', 'package.json'));
  const canvasDependencyVersion = typeof canvasRuntime?.version === 'string' ? canvasRuntime.version : null;
  const expectedContracts = new Set(templates.map(template =>
    typeof template?.implementation?.engine === 'string' ? contractFor(template.implementation.engine) : 'unknown'));
  const passedContracts = new Set(contractTests.filter(item => item.passed).map(item => item.contract));
  const canvasDependencyReady = canvasDependencyVersion === '0.1.100';
  const reportedFfmpeg = typeof templateInstallReport?.ffmpegPath === 'string' ? templateInstallReport.ffmpegPath : '';
  let ffmpegAvailable = false;
  if (reportedFfmpeg) {
    try { const stat = await fs.stat(reportedFfmpeg); ffmpegAvailable = stat.isFile(); } catch { /* Missing runtime */ }
  }

  for (const template of templates) {
    const implementation = template?.implementation;
    if (!implementation || typeof implementation !== 'object') {
      missingFilesSet.add(`${template?.id || 'unknown'}:implementation`);
      continue;
    }
    const packageName = typeof implementation.package === 'string' ? implementation.package : '';
    const engineRel = typeof implementation.engine === 'string' ? implementation.engine : '';
    const rendererRel = typeof implementation.renderer === 'string' ? implementation.renderer : '';
    const presetRel = typeof implementation.preset === 'string' ? implementation.preset : '';
    let ready = true;
    const checkedRefs: string[] = [];
    for (const rel of [engineRel, rendererRel, presetRel]) {
      const file = safeFile(templateRoot, rel);
      if (!file) { ready = false; missingFilesSet.add(rel || `${template?.id || 'unknown'}:path`); continue; }
      try { await fs.access(file); checkedRefs.push(rel); }
      catch { ready = false; missingFilesSet.add(rel); }
    }
    const packageRoot = safeFile(templateRoot, packageName);
    if (!packageRoot) { ready = false; missingFilesSet.add(`${template?.id || 'unknown'}:package`); }
    if (ready && packageRoot) {
      const packageJsonPath = path.join(packageRoot, 'package.json');
      const packageJson = await readJson(packageJsonPath);
      if (packageJson?.dependencies?.['@napi-rs/canvas'] !== '0.1.100') {
        ready = false;
        missingPackagesSet.add(`${packageName}:@napi-rs/canvas@0.1.100`);
      }
      const presetFile = safeFile(templateRoot, presetRel);
      const preset = presetFile ? await readJson(presetFile) : null;
      if (!preset) { ready = false; missingFilesSet.add(presetRel); }
      else {
        for (const assetPath of [...new Set(collectStrings(preset).filter(value => value.startsWith('assets/')))]) {
          const assetFile = safeFile(packageRoot, assetPath);
          if (!assetFile) { ready = false; missingFilesSet.add(`${packageName}/${assetPath}`); continue; }
          try { await fs.access(assetFile); }
          catch { ready = false; missingFilesSet.add(`${packageName}/${assetPath}`); }
        }
      }
    }
    if (ready) {
      const engine = safeFile(templateRoot, engineRel)!;
      const expectedHash = implementation.engineSHA256;
      if (typeof expectedHash !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedHash) ||
          await fileHash(engine) !== expectedHash.toLowerCase()) {
        ready = false;
        missingFilesSet.add(`${engineRel}:sha256`);
      }
    }
    if (ready) referencesVerifiedCount++;
    else if (packageName) missingPackagesSet.add(packageName);
    if (!ready && typeof implementation.sourceArchive === 'string')
      missingPackagesSet.add(implementation.sourceArchive);
    const contract = contractFor(engineRel);
    if (ready && canvasDependencyReady && ffmpegAvailable && passedContracts.has(contract)) renderReadyCount++;
  }

  const directorState = options.directorState;
  const connectedProfileCount = directorState?.profiles?.filter(profile =>
    profile.connected && profile.planUsageEnabled).length || 0;
  const chatgptConnected = !!directorState?.activeProfileId &&
    !!directorState.profiles?.some(profile => profile.id === directorState.activeProfileId &&
      profile.connected && profile.planUsageEnabled);
  const environment = options.environment || process.env;
  const blockers: string[] = [];
  const jevIndexIdentifiesProvider = typeof jevIndex?.provider === 'string' &&
    !!jevIndex.provider.trim() && typeof jevIndex?.model === 'string' && !!jevIndex.model.trim();
  if (!assets.length || missingFiles || verifiedFiles !== assets.length)
    blockers.push('La biblioteca persistente no tiene todos los recursos instalados y validados.');
  if (!templates.length || referencesVerifiedCount !== templates.length)
    blockers.push(`Hay referencias de plantillas sin validar (${referencesVerifiedCount}/${templates.length || 40}).`);
  if (!canvasDependencyReady) blockers.push('Falta la dependencia exacta @napi-rs/canvas@0.1.100 en la biblioteca persistente.');
  if (!ffmpegAvailable) blockers.push('No se encontró un ejecutable FFmpeg válido para los motores del paquete.');
  const requiredContractsPassed = expectedContracts.size > 0 && [...expectedContracts].every(contract => passedContracts.has(contract));
  if (!requiredContractsPassed) blockers.push('Faltan renders de prueba correctos para uno o más contratos de motor Canvas.');
  if (renderReadyCount !== templates.length)
    blockers.push(`Las plantillas no están listas para render (${renderReadyCount}/${templates.length || 40}); se requieren referencias, dependencias y los tres renders de contrato.`);
  blockers.push(jevIndexIdentifiesProvider
    ? 'Cipher no tiene un adaptador Jev verificado y conectado.'
    : 'indice-jev.json no identifica el proveedor ni el modelo de Jev; tampoco hay adaptador Jev conectado.');
  blockers.push('Cipher todavía no tiene un adaptador de búsqueda y descarga de imágenes externas; Pexels está integrado solo para video.');
  if (!environment.PEXELS_API_KEY)
    blockers.push('Falta PEXELS_API_KEY si se elige Pexels como proveedor para el adaptador de imágenes pendiente.');
  if (!chatgptConnected)
    blockers.push('No hay una cuenta ChatGPT conectada y activa en Cipher para la direccion creativa.');

  const configuredProviders = [
    environment.PEXELS_API_KEY ? 'Pexels (integrado solo para video)' : null,
    environment.PIXABAY_API_KEY ? 'Pixabay (integrado solo para video)' : null,
    environment.COVERR_API_KEY ? 'Coverr (integrado solo para video)' : null,
  ].filter((value): value is string => !!value);

  return {
    generatedAt: new Date().toISOString(),
    readyForAutomaticRender: blockers.length === 0,
    library: {
      installed: !!assets.length && verifiedFiles === assets.length && missingFiles === 0,
      version,
      heroCore,
      support,
      verifiedFiles,
      missingFiles,
      path: pointerIsSafe ? versionRoot : null,
    },
    templates: {
      catalogVersion: typeof templateIndex?.catalogVersion === 'string' ? templateIndex.catalogVersion : null,
      version: templateVersion,
      path: templatePointerIsSafe ? templateRoot : null,
      metadataCount: templates.length,
      referencesVerifiedCount,
      renderReadyCount,
      canvasDependencyVersion,
      ffmpegAvailable,
      contractSmokeTests: contractTests,
      missingPackages: [...missingPackagesSet].sort(),
      missingFiles: [...missingFilesSet].sort(),
    },
    providers: {
      chatgpt: { connected: chatgptConnected, connectedProfileCount },
      deepseek: { configured: !!environment.DEEPSEEK_API_KEY, model: 'deepseek-chat' },
      jev: { identified: false, provider: null, model: null },
      externalImageSearch: { available: false, configuredProviders },
    },
    blockers,
  };
}
