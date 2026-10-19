import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  cargarIndice, validarEstatico, validarConRender, inspeccionarVideo, localizarCanvas, ffmpegDisponible,
  CANVAS_EXACTO, type Hallazgo,
} from './validar-tanda.ts';
import { createTestConfig, renderOne } from './demo.ts';
import { contratoDeMotor } from './contrato-motor.ts';
import { getVisualsReadiness } from './readiness.ts';

/**
 * INSTALADOR DE TANDAS DE PLANTILLAS.
 *
 * Mete una tanda validada en la biblioteca de Cipher como una VERSION NUEVA, junto a las plantillas
 * que ya estan, y la activa cambiando el puntero. Nada se sobrescribe: la version anterior queda
 * intacta en disco y `revertirTanda` devuelve el puntero con un comando.
 *
 * POR QUE ES MAS QUE COPIAR FICHEROS. La puerta de preparacion de Cipher (`readiness.ts`) es
 * TODO-O-NADA: si UNA plantilla del catalogo no esta lista, no se ofrece NINGUNA. Y exige, por cada
 * paquete de motor, una prueba de contrato escrita en `install-report.json`. Este instalador:
 *
 *   1. valida la tanda con el validador (estatico + render de 4 casos) y se niega si hay errores;
 *   2. arma la version nueva en una carpeta de trabajo (`.instalando-...`), sin tocar la activa;
 *   3. renderiza un clip por paquete DESDE LA CARPETA INSTALADA, con el codigo de produccion, y
 *      escribe esas pruebas de contrato en `install-report.json`;
 *   4. renombra la carpeta de trabajo (un solo paso) y solo entonces cambia el puntero;
 *   5. comprueba con la propia puerta de Cipher que TODAS las plantillas quedan listas y, si no,
 *      devuelve el puntero al instante.
 *
 * LAS CARPETAS `externas/` NO SE ARRASTRAN. El pipeline copia ahi cada imagen externa que coloca y
 * nunca las borra: la version instalada llevaba 741 ficheros de pruebas anteriores. La version
 * nueva empieza con ellas vacias.
 */
type JsonRecord = Record<string, any>;

export interface OpcionesInstalar {
  /** Carpeta de la tanda: `metadata/indice-plantillas.json`, `presets/` y `packages/`. */
  tanda: string;
  /** Carpeta de datos de Cipher (la que contiene `visuals-library/`). */
  userData: string;
  /** Version a crear; por defecto `AAAA-MM-DD.n` con la n libre mas baja. */
  version?: string;
  /** Si es false deja la version lista pero NO cambia el puntero. */
  activar?: boolean;
  ffmpeg?: string;
  paralelo?: number;
  alProgreso?: (mensaje: string) => void;
  /** Para pruebas: sustituyen al render real. */
  dependencias?: {
    validarRender?: boolean;
    humo?: (ctx: ContextoHumo) => Promise<ResultadoHumo>;
    ffmpegDisponible?: (ruta: string) => Promise<boolean>;
  };
}
export interface ContextoHumo { biblioteca: any; plantilla: JsonRecord; carpeta: string; ffmpeg: string }
export interface ResultadoHumo {
  passed: boolean; durationMs: number; width: number | null; height: number | null; fps: number | null;
  frames: number | null; previewPath: string; outputPath: string; error?: string;
}
export interface ResultadoInstalacion {
  version: string; ruta: string; plantillasNuevas: string[]; total: number; activada: boolean;
  pruebasDeContrato: { contrato: string; plantilla: string; ok: boolean }[];
  preparacion: { metadataCount: number; renderReadyCount: number } | null;
  avisos: string[];
}
export class ErrorInstalacion extends Error {
  constructor(public codigo: string, mensaje: string, public detalle: string[] = []) { super(mensaje); }
}

const leerJson = async (f: string): Promise<JsonRecord> => JSON.parse(await fs.readFile(f, 'utf8'));
const escribirJson = async (f: string, v: unknown) => {
  const tmp = f + '.' + process.pid + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(v, null, 2) + '\n', 'utf8');
  await fs.rename(tmp, f);                       // un solo paso: nadie lee un fichero a medio escribir
};
const existe = async (f: string) => !!(await fs.stat(f).catch(() => null));
const versionSegura = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(v);
const sha256 = async (f: string) => createHash('sha256').update(await fs.readFile(f)).digest('hex');

async function ficheros(raiz: string, rel = ''): Promise<string[]> {
  const salida: string[] = [];
  for (const e of await fs.readdir(path.join(raiz, rel), { withFileTypes: true })) {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) salida.push(...await ficheros(raiz, r)); else salida.push(r);
  }
  return salida;
}

/** `AAAA-MM-DD.n` con la n mas baja que no exista ya como carpeta de plantillas. */
export async function siguienteVersion(libraryRoot: string, fecha = new Date()): Promise<string> {
  const dia = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  for (let n = 1; n < 1000; n++) {
    const v = `${dia}.${n}`;
    if (!(await existe(path.join(libraryRoot, 'versions', `templates-${v}`)))) return v;
  }
  throw new ErrorInstalacion('SIN_VERSION', 'No encuentro un número de versión libre para hoy.');
}

/** ¿Hay una Cipher abierta? Solo avisa: el puntero se lee al iniciar una pasada y se cambia de golpe. */
function cipherAbierta(): boolean {
  if (process.platform !== 'win32') return false;
  try {
    const r = spawnSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
    return /"(cipher[^"]*|electron)\.exe"/i.test(r.stdout || '');
  } catch { return false; }
}

/** Una prueba de contrato REAL: renderiza un clip desde la carpeta instalada, como lo hace Cipher. */
async function humoReal(ctx: ContextoHumo): Promise<ResultadoHumo> {
  const { biblioteca, plantilla, carpeta, ffmpeg } = ctx;
  const id = String(plantilla.id);
  await fs.mkdir(path.join(carpeta, 'clips'), { recursive: true });
  await fs.mkdir(path.join(carpeta, 'previews'), { recursive: true });
  const salida = path.join(carpeta, 'clips', id + '.mp4');
  const preview = path.join(carpeta, 'previews', id + '.jpg');
  const ini = Date.now();
  try {
    const info = await createTestConfig(biblioteca, id, path.join(carpeta, id + '.json'), [], undefined, undefined, undefined, 3);
    await renderOne(biblioteca, info, salida, preview);
    const v = await inspeccionarVideo(ffmpeg, salida);
    const ok = v.frames === 90 && v.ancho === 1080 && v.alto === 1920 && (v.fps === null || v.fps === 30) && !v.audio;
    return { passed: ok, durationMs: Date.now() - ini, width: v.ancho, height: v.alto, fps: v.fps, frames: v.frames,
      previewPath: preview, outputPath: salida, error: ok ? undefined : `salió ${v.frames} cuadros, ${v.ancho}x${v.alto}, audio=${v.audio}` };
  } catch (e) {
    return { passed: false, durationMs: Date.now() - ini, width: null, height: null, fps: null, frames: null,
      previewPath: preview, outputPath: salida, error: String((e as Error).message).slice(0, 500) };
  }
}

export async function instalarTanda(o: OpcionesInstalar): Promise<ResultadoInstalacion> {
  const dicho = o.alProgreso || (() => {});
  const avisos: string[] = [];
  const libraryRoot = path.join(o.userData, 'visuals-library');
  const punteroFile = path.join(libraryRoot, 'active-resources.json');
  if (!(await existe(punteroFile))) throw new ErrorInstalacion('SIN_BIBLIOTECA', `No hay biblioteca de Visuales en ${libraryRoot}.`);
  const puntero = await leerJson(punteroFile);
  if (!versionSegura(puntero.templateVersion)) throw new ErrorInstalacion('PUNTERO_INVALIDO', 'El puntero no tiene una versión de plantillas válida.');
  const actualRel = path.join('versions', `templates-${puntero.templateVersion}`);
  if (path.normalize(String(puntero.templatePath || '')) !== actualRel)
    throw new ErrorInstalacion('PUNTERO_INVALIDO', `templatePath debe ser exactamente ${actualRel}.`);
  const actualRoot = path.join(libraryRoot, actualRel);
  const indiceActual = await leerJson(path.join(actualRoot, 'metadata', 'indice-plantillas.json'));
  const informeActual = await leerJson(path.join(actualRoot, 'install-report.json'));
  const nodeModules = path.join(actualRoot, 'node_modules');
  const canvas = await localizarCanvas(actualRoot, nodeModules);
  if (!canvas.dir) throw new ErrorInstalacion('SIN_CANVAS', `La versión activa no tiene @napi-rs/canvas@${CANVAS_EXACTO}.`);
  const ffmpeg = o.ffmpeg || String(informeActual.ffmpegPath || '');
  const hayFfmpeg = o.dependencias?.ffmpegDisponible ?? ffmpegDisponible;
  if (!ffmpeg || !(await hayFfmpeg(ffmpeg))) throw new ErrorInstalacion('SIN_FFMPEG', `No puedo ejecutar ffmpeg (${ffmpeg || 'sin ruta'}).`);

  // ── 1. VALIDAR LA TANDA: sin esto no se toca nada ─────────────────────────────────────────
  const tanda = path.resolve(o.tanda);
  const nuevas = await cargarIndice(tanda);
  dicho(`tanda: ${nuevas.length} plantillas (${nuevas[0]?.id} … ${nuevas.at(-1)?.id}); instaladas hoy: ${indiceActual.templates.length}`);
  dicho('validación estática…');
  const hallazgos: Hallazgo[] = await validarEstatico(tanda, nuevas, { catalogo: indiceActual.templates });
  const errores = hallazgos.filter(h => h.nivel === 'error');
  if (errores.length) throw new ErrorInstalacion('TANDA_NO_VALIDA', `La tanda tiene ${errores.length} errores; no se instala nada.`,
    errores.map(h => `${h.id} ${h.codigo}: ${h.mensaje}`));
  if (o.dependencias?.validarRender !== false) {
    dicho(`validación con render (${nuevas.length} plantillas × 4 casos)…`);
    const trabajoVal = await fs.mkdtemp(path.join(os.tmpdir(), 'instalar-val-'));
    try {
      const r = await validarConRender(tanda, nuevas, { canvasDir: canvas.dir, ffmpeg, trabajo: trabajoVal,
        salida: path.join(trabajoVal, 'salida'), paralelo: o.paralelo ?? 3 });
      const e2 = r.hallazgos.filter(h => h.nivel === 'error');
      if (e2.length) throw new ErrorInstalacion('TANDA_NO_VALIDA', `El render de la tanda tiene ${e2.length} errores; no se instala nada.`,
        e2.map(h => `${h.id} ${h.codigo}: ${h.mensaje}`));
    } finally { await fs.rm(trabajoVal, { recursive: true, force: true }); }
  }

  // ── 2. ARMAR LA VERSION NUEVA EN UNA CARPETA DE TRABAJO ───────────────────────────────────
  const version = o.version ?? await siguienteVersion(libraryRoot);
  if (!versionSegura(version)) throw new ErrorInstalacion('VERSION_INVALIDA', `Versión no válida: ${version}`);
  const destino = path.join(libraryRoot, 'versions', `templates-${version}`);
  if (await existe(destino)) throw new ErrorInstalacion('VERSION_EXISTE', `Ya existe ${destino}; una versión instalada no se sobrescribe.`);
  const trabajo = path.join(libraryRoot, 'versions', `.instalando-templates-${version}`);
  await fs.rm(trabajo, { recursive: true, force: true });
  dicho('copiando la versión activa (sin las carpetas externas/)…');
  await fs.cp(actualRoot, trabajo, { recursive: true, filter: src => {
    const p = path.relative(actualRoot, src).split(path.sep);
    return !(p[0] === 'packages' && p[2] === 'externas' && p.length > 3);
  } });
  try {
    for (const dirPaquete of await fs.readdir(path.join(trabajo, 'packages')))
      await fs.mkdir(path.join(trabajo, 'packages', dirPaquete, 'externas'), { recursive: true });

    dicho('añadiendo la tanda…');
    const ficherosTanda: { path: string; sha256: string; bytes: number }[] = [];
    for (const rel of await ficheros(tanda)) {
      const p = rel.split(path.sep);
      const esPaquete = p[0] === 'packages' && p.length >= 3, esPreset = p[0] === 'presets' && p.length === 2;
      if (!esPaquete && !esPreset) continue;                                     // metadata/ y LEEME.md no se copian tal cual
      if (esPaquete && p[2] === 'externas') continue;
      const dest = path.join(trabajo, rel);
      if (await existe(dest)) throw new ErrorInstalacion('CONFLICTO', `${rel} ya existe en la versión activa: una tanda no pisa archivos instalados.`);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.copyFile(path.join(tanda, rel), dest);
      ficherosTanda.push({ path: rel.split(path.sep).join('/'), sha256: await sha256(dest), bytes: (await fs.stat(dest)).size });
    }
    for (const t of nuevas) await fs.mkdir(path.join(trabajo, String(t.implementation.package), 'externas'), { recursive: true });

    const ahora = new Date().toISOString();
    const nombreTanda = path.basename(tanda);
    const indice = { ...indiceActual, catalogVersion: version,
      counts: { ...(indiceActual.counts || {}), entries: indiceActual.templates.length + nuevas.length },
      tandasInstaladas: [...(indiceActual.tandasInstaladas || []), { tanda: nombreTanda, ids: nuevas.map(t => t.id), instaladaEn: ahora, version }],
      templates: [...indiceActual.templates, ...nuevas] };
    await escribirJson(path.join(trabajo, 'metadata', 'indice-plantillas.json'), indice);
    // La vista Jev no la lee la app, pero se mantiene al dia para que el catalogo no mienta.
    const jevFile = path.join(trabajo, 'metadata', 'indice-jev.json');
    const jevActual = (await existe(jevFile)) ? await leerJson(jevFile) : { rules: indiceActual.selectionRules || [] };
    await escribirJson(jevFile, { ...jevActual, catalogVersion: version,
      templates: indice.templates.map((t: JsonRecord) => ({ id: t.id, name: t.name, description: t.description, motion: t.motion,
        family: t.family, imageSlots: t.imageSlots, editableFields: t.editableFields, fixedElements: t.fixedElements, constraints: t.constraints })) });

    // ── 3. PRUEBAS DE CONTRATO: un clip por paquete, desde la carpeta instalada ─────────────
    const carpetaHumo = path.join(libraryRoot, 'test-projects', `instalacion-${version}`);
    await fs.mkdir(carpetaHumo, { recursive: true });
    const biblioteca: any = { libraryRoot, resourceRoot: path.resolve(libraryRoot, String(puntero.resourcesPath || '')), templateRoot: trabajo,
      pointer: puntero, assets: new Map(), templates: indice.templates, ffmpegPath: ffmpeg };
    const representantes = new Map<string, JsonRecord>();
    for (const t of indice.templates as JsonRecord[]) {
      const c = contratoDeMotor(t.implementation);
      if (!representantes.has(c)) representantes.set(c, t);
    }
    const humo = o.dependencias?.humo ?? humoReal;
    const pruebas: JsonRecord[] = [];
    for (const [contrato, t] of representantes) {
      dicho(`prueba de contrato ${contrato} con ${t.id}…`);
      const r = await humo({ biblioteca, plantilla: t, carpeta: carpetaHumo, ffmpeg });
      pruebas.push({ contract: contrato, engine: t.implementation.engine, renderer: t.implementation.renderer, templateId: t.id,
        passed: r.passed, durationMs: r.durationMs, durationSeconds: 3, width: r.width, height: r.height, fps: r.fps, frames: r.frames,
        engineSHA256: t.implementation.engineSHA256, previewPath: r.previewPath, outputPath: r.outputPath, ...(r.error ? { error: r.error } : {}) });
    }
    const falladas = pruebas.filter(p => !p.passed);
    if (falladas.length) throw new ErrorInstalacion('PRUEBA_DE_CONTRATO', 'Una prueba de contrato falló en la carpeta instalada; no se activa nada.',
      falladas.map(p => `${p.contract} (${p.templateId}): ${p.error}`));

    await escribirJson(path.join(trabajo, 'install-report.json'), { ...informeActual,
      catalogVersion: version, templateCount: indice.templates.length, uniqueTemplateIds: new Set(indice.templates.map((t: JsonRecord) => t.id)).size,
      referencesVerified: indice.templates.length,
      engineContracts: [...new Set(indice.templates.map((t: JsonRecord) => `${contratoDeMotor(t.implementation).split(':')[0]}:${t.implementation.engine}`))],
      importedAt: ahora, contractSmokeTests: pruebas, smokeTestProjectPath: carpetaHumo, staticValidation: 'passed',
      renderSmokeTests: `passed: ${pruebas.length} engine/renderer contracts (${pruebas.map(p => p.templateId).join('/')}); la tanda ${nombreTanda} se validó plantilla por plantilla en 4 casos`,
      tandas: [...(informeActual.tandas || []), { tanda: nombreTanda, ids: nuevas.map(t => t.id), importedAt: ahora, files: ficherosTanda }],
      activated: false });
    await fs.rename(trabajo, destino);                                          // ── 4. un solo paso
    dicho(`versión ${version} creada`);

    const pruebasResumen = pruebas.map(p => ({ contrato: p.contract, plantilla: p.templateId, ok: !!p.passed }));
    if (o.activar === false) {
      return { version, ruta: destino, plantillasNuevas: nuevas.map(t => t.id), total: indice.templates.length, activada: false,
        pruebasDeContrato: pruebasResumen, preparacion: null, avisos };
    }

    // ── 5. ACTIVAR CON RED DE SEGURIDAD ───────────────────────────────────────────────────
    if (cipherAbierta()) avisos.push('Parece que Cipher está abierta. Ciérrala y vuelve a abrirla para que lea la versión nueva.');
    const anterior = path.join(libraryRoot, 'active-resources.previous.json');
    await escribirJson(anterior, { ...puntero, guardadoEn: ahora, motivo: `antes de activar templates-${version}` });
    await escribirJson(path.join(libraryRoot, `active-resources.antes-de-${version}.json`), puntero);
    await escribirJson(punteroFile, { ...puntero, templateVersion: version, templatePath: path.join('versions', `templates-${version}`).split(path.sep).join('/'),
      templateStatus: 'validated-contract-samples', activatedAt: ahora });
    const prep = await getVisualsReadiness({ userDataPath: o.userData });
    const t = prep.templates;
    if (t.metadataCount !== indice.templates.length || t.renderReadyCount !== t.metadataCount || t.missingFiles.length || t.missingPackages.length) {
      await escribirJson(punteroFile, puntero);                                  // la puerta de Cipher dijo que no: se deshace al instante
      throw new ErrorInstalacion('PUERTA_DE_CIPHER', `La preparación de Cipher quedó en ${t.renderReadyCount}/${t.metadataCount}; se devolvió el puntero a ${puntero.templateVersion}.`,
        [...t.missingFiles, ...t.missingPackages]);
    }
    const informe = await leerJson(path.join(destino, 'install-report.json'));
    await escribirJson(path.join(destino, 'install-report.json'), { ...informe, activated: true });
    return { version, ruta: destino, plantillasNuevas: nuevas.map(x => x.id), total: indice.templates.length, activada: true,
      pruebasDeContrato: pruebasResumen, preparacion: { metadataCount: t.metadataCount, renderReadyCount: t.renderReadyCount }, avisos };
  } catch (e) {
    // Cualquier fallo antes del renombrado deja la version activa intacta y sin restos.
    if (!(await existe(destino))) await fs.rm(trabajo, { recursive: true, force: true });
    throw e;
  }
}

/** Devuelve el puntero a la version que estaba activa antes de la ultima instalacion. */
export async function revertirTanda(userData: string): Promise<{ restaurada: string; desde: string }> {
  const libraryRoot = path.join(userData, 'visuals-library');
  const anterior = path.join(libraryRoot, 'active-resources.previous.json');
  if (!(await existe(anterior))) throw new ErrorInstalacion('SIN_COPIA', 'No hay un puntero anterior guardado (active-resources.previous.json).');
  const guardado = await leerJson(anterior);
  const actual = await leerJson(path.join(libraryRoot, 'active-resources.json'));
  if (!versionSegura(guardado.templateVersion) || !(await existe(path.join(libraryRoot, 'versions', `templates-${guardado.templateVersion}`))))
    throw new ErrorInstalacion('SIN_VERSION', `La versión anterior (${guardado.templateVersion}) ya no está en disco.`);
  const { guardadoEn, motivo, ...limpio } = guardado;
  void guardadoEn; void motivo;
  await escribirJson(path.join(libraryRoot, 'active-resources.json'), { ...limpio, activatedAt: new Date().toISOString() });
  return { restaurada: guardado.templateVersion, desde: actual.templateVersion };
}

