import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createTestConfig, renderOne, fijarEnHueco } from './demo.ts';
import { familiaDeMotor } from './contrato-motor.ts';

/**
 * VALIDADOR DE TANDAS DE PLANTILLAS.
 *
 * Existe porque la puerta de preparacion de Cipher (`readiness.ts`) comprueba el MOTOR, no cada
 * plantilla: una plantilla con un preset mal formado, un texto que nadie escribe o un hueco que
 * no se puede rellenar la pasa y falla -- o sale mal sin avisar -- el dia que Jev la elige. Y la
 * puerta es todo-o-nada: una mala entre 400 deja a Cipher sin ninguna.
 *
 * Dos tramos:
 *   ESTATICO  segundos, sin render: estructura, hashes, textos que el pipeline no escribe,
 *             huecos que no se pueden rellenar, descripciones.
 *   RENDER    renderiza cada plantilla con el CODIGO REAL de produccion (`createTestConfig` y
 *             `renderOne`, no una copia) en cuatro casos -- huecos vacios, huecos llenos a 3 s,
 *             a 1,33 s y a 6 s -- y mide duracion exacta, formato, audio y tiempo. Deja una hoja
 *             de contacto por plantilla para mirar lo que ninguna medida ve.
 *
 * Una "tanda" es una carpeta con la MISMA forma que una version instalada, pero solo con lo
 * nuevo: `metadata/indice-plantillas.json`, `presets/` y `packages/`.
 */
type JsonRecord = Record<string, any>;

export type Nivel = 'error' | 'aviso';
export interface Hallazgo { id: string; nivel: Nivel; codigo: string; mensaje: string }

export const CANVAS_EXACTO = '0.1.100';
// El fondo negro que usan TODAS las plantillas R de Cipher (`assets/fondo-negro.png` de r01-r28).
// Es un requisito de aspecto, no un detalle: una tanda con otro fondo no casa con el resto del catalogo.
export const FONDO_NEGRO_SHA256 = '48c14c66fc50eb2602b3e7a9a1052b33b91db3201750916defb2c12c959c37c6';
// Las unicas claves de texto de la escena que el pipeline escribe (demo.ts: createTestConfig).
export const CLAVES_ESCRITAS = ['title', 'labels', 'texts', 'caption', 'credit', 'creditUrl'];
// `body` y `formula` son de P35: Cipher los limpia (`limpiarTextoDelEjemplo`), pero una plantilla
// nueva no debe depender de ellos. Se aceptan sin error; no se recomiendan.
const CLAVES_HEREDADAS = ['body', 'formula'];
// Claves de la escena que no son texto visible ni se miran como tal.
//
// `icons` va aquí y NO en `CLAVES_ESCRITAS`. Sus valores son nombres del catálogo de lucide
// ("wrench", "users"), no texto que se lea en pantalla, así que mirarlos como texto daba un
// aviso CLAVE_LEIDA_NO_ESCRITA a toda plantilla con ranuras de icono — las veinte de la tanda
// 001 incluidas. Y es falso: `demo.ts` escribe la clave (`scene.icons = iconos`, tras
// `emparejarIconos`), sólo que no es una de las seis claves de TEXTO. Ponerlo en
// `CLAVES_ESCRITAS` lo habría callado también, pero a costa de que los mensajes de error
// dijeran que Cipher «escribe texto» en `icons`, que no es verdad.
const CLAVES_ESTRUCTURALES = new Set(['id', 'start', 'end', 'duration', 'images', 'supports', 'detailImage',
  'fit', 'crop', 'accent', 'icons', ...CLAVES_ESCRITAS, ...CLAVES_HEREDADAS]);
const KINDS = new Set(['photo', 'image', 'cutout']);
const FITS = new Set(['contain', 'cover']);
const MARCADOR = /^ETIQUETA\s*\d+$/i;
const esSimbolo = (v: unknown) => { const s = String(v ?? '').trim(); return !!s && !/[\p{L}\p{N}]/u.test(s); };
const tieneLetras = (v: string) => /\p{L}/u.test(v);
const pareceFrase = (v: string) => /\p{L}{2,}\s+\p{L}{2,}/u.test(v);

const leerJson = async (file: string): Promise<JsonRecord | null> => {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return null; }
};
const existe = async (file: string) => !!(await fs.stat(file).catch(() => null));
const sha256 = async (file: string) => createHash('sha256').update(await fs.readFile(file)).digest('hex');
const rutaSegura = (raiz: string, rel: unknown): string | null => {
  if (typeof rel !== 'string' || !rel || path.isAbsolute(rel) || rel.split(/[\\/]/).some(p => p === '..' || p === '.')) return null;
  const f = path.resolve(raiz, rel);
  const r = path.relative(raiz, f);
  return r && !r.startsWith('..') && !path.isAbsolute(r) ? f : null;
};
const cadenas = (v: unknown, salida: string[] = []): string[] => {
  if (typeof v === 'string') salida.push(v);
  else if (Array.isArray(v)) v.forEach(x => cadenas(x, salida));
  else if (v && typeof v === 'object') Object.values(v).forEach(x => cadenas(x, salida));
  return salida;
};

export async function cargarIndice(raiz: string): Promise<JsonRecord[]> {
  const indice = await leerJson(path.join(raiz, 'metadata', 'indice-plantillas.json'));
  if (!indice || !Array.isArray(indice.templates))
    throw new Error('No encuentro `metadata/indice-plantillas.json` con una lista `templates` en ' + raiz);
  return indice.templates;
}

/** TRAMO ESTATICO: todo lo que se puede saber sin renderizar. */
export async function validarEstatico(raiz: string, entradas: JsonRecord[],
  opciones: {
    catalogo?: JsonRecord[]; fondoEstandar?: string;
    /**
     * MODO ACTUALIZAR: la tanda SUSTITUYE plantillas que ya estan instaladas.
     *
     * Sin esto, un id que ya existe es un error -- y con razon, porque una tanda nueva que reusa
     * un id pisaria una plantilla que hay videos usando. Pero tambien dejaba sin forma de CAMBIAR
     * una plantilla instalada: ni corregir un fallo del motor ni añadirle una ranura.
     *
     * En este modo un id repetido se espera, y la plantilla del catalogo que lleva ese id se
     * excluye de las comprobaciones que comparan contra "lo ya instalado": si no, cada plantilla
     * chocaria consigo misma (misma descripcion, mismos ficheros).
     */
    actualiza?: boolean;
  } = {}): Promise<Hallazgo[]> {
  const h: Hallazgo[] = [];
  const err = (id: string, codigo: string, mensaje: string) => h.push({ id, nivel: 'error', codigo, mensaje });
  const aviso = (id: string, codigo: string, mensaje: string) => h.push({ id, nivel: 'aviso', codigo, mensaje });

  const vistos = new Set<string>();
  const descripciones = new Map<string, string>();
  // En modo actualizar, las plantillas del catalogo que la tanda sustituye NO cuentan como "lo ya
  // instalado": comparar una plantilla con la version anterior de si misma da choques falsos.
  const idsDeLaTanda = new Set(entradas.map(t => String(t?.id)));
  const catalogoAjeno = (opciones.catalogo || []).filter(t => !(opciones.actualiza && idsDeLaTanda.has(String(t?.id))));
  for (const t of catalogoAjeno) if (t?.description) descripciones.set(String(t.description).trim().toLowerCase(), String(t.id));
  const idsCatalogo = new Set(catalogoAjeno.map(t => String(t?.id)));
  const idsSustituidos = new Set((opciones.catalogo || []).map(t => String(t?.id)).filter(id => idsDeLaTanda.has(id)));
  const cacheMotor = new Map<string, string | null>();
  const cacheHash = new Map<string, string>();

  for (const t of entradas) {
    const id = String(t?.id || '(sin id)');
    // ── IDENTIDAD ───────────────────────────────────────────────────────────────────────
    if (!t?.id || typeof t.id !== 'string') { err(id, 'CAMPO_FALTA', 'Falta `id`.'); continue; }
    if (vistos.has(id)) err(id, 'ID_DUPLICADO', 'El id aparece dos veces en esta tanda.');
    vistos.add(id);
    if (idsCatalogo.has(id)) err(id, 'ID_YA_INSTALADO', 'Ese id ya existe en el catálogo instalado; un id nuevo no puede reutilizarse.');
    // Que una plantilla se SUSTITUYA se dice siempre, aunque se haya pedido: es lo que distingue
    // "añado veinte" de "cambio veinte que ya hay vídeos usando".
    else if (idsSustituidos.has(id)) aviso(id, 'SUSTITUYE', 'Sustituye a la plantilla instalada con ese mismo id.');
    for (const campo of ['name', 'description']) if (!String(t[campo] || '').trim()) err(id, 'CAMPO_FALTA', `Falta \`${campo}\`.`);
    if (t.enabled !== true) aviso(id, 'NO_HABILITADA', '`enabled` no es true: no se ofrecerá.');
    if (t.selectionEligible !== true) aviso(id, 'NO_ELEGIBLE', '`selectionEligible` no es true: Jev no la verá.');
    const f = t.format || {};
    if (f.width !== 1080 || f.height !== 1920 || f.fps !== 30 || f.aspectRatio !== '9:16')
      err(id, 'FORMATO', 'El formato debe ser 1080×1920, 30 fps, aspectRatio "9:16" (el canal entero asume 30 fps).');

    // ── CATALOGO: lo unico que ve Jev ───────────────────────────────────────────────────
    const desc = String(t.description || '').trim();
    if (desc.length > 140) aviso(id, 'DESCRIPCION_LARGA', `La descripción tiene ${desc.length} caracteres; Jev la recibe en cada escena. Máx. recomendado: 140.`);
    const clave = desc.toLowerCase();
    if (desc && descripciones.has(clave)) err(id, 'DESCRIPCION_REPETIDA', `Idéntica a la de ${descripciones.get(clave)}: para Jev son la misma plantilla.`);
    else if (desc) descripciones.set(clave, id);
    const tags = Array.isArray(t.tags) ? t.tags.filter((x: unknown) => typeof x === 'string' && x.trim()) : [];
    if (tags.length < 4) aviso(id, 'TAGS_POCOS', `Tiene ${tags.length} tags. Jev solo ve \`description\` y \`tags\`: pon al menos 4 que distingan esta plantilla de sus vecinas.`);

    // ── IMPLEMENTACION ──────────────────────────────────────────────────────────────────
    const impl = t.implementation;
    if (!impl || typeof impl !== 'object') { err(id, 'CAMPO_FALTA', 'Falta `implementation`.'); continue; }
    const familia = familiaDeMotor(impl);
    if (!familia) {
      err(id, 'CONTRATO_NO_RECONOCIDO', '`implementation.configContract` debe ser "r-scenes" o "p-scenes" (y `package` un nombre seguro: letras, cifras, ".", "_", "-").');
      continue;
    }
    const archivos: Record<string, string | null> = {};
    for (const campo of ['engine', 'renderer', 'preset']) {
      const f2 = rutaSegura(raiz, impl[campo]);
      if (!f2) { err(id, 'RUTA_INSEGURA', `\`implementation.${campo}\` debe ser una ruta relativa sin ".." ni "." dentro de la tanda.`); archivos[campo] = null; continue; }
      if (!(await existe(f2))) { err(id, 'ARCHIVO_AUSENTE', `No existe \`${impl[campo]}\`.`); archivos[campo] = null; continue; }
      archivos[campo] = f2;
    }
    const paquete = rutaSegura(raiz, impl.package);
    if (!paquete || !(await existe(paquete))) { err(id, 'ARCHIVO_AUSENTE', `No existe el paquete \`${String(impl.package)}\`.`); continue; }
    if (archivos.engine && !path.resolve(archivos.engine).startsWith(paquete + path.sep))
      err(id, 'MOTOR_FUERA_DEL_PAQUETE', 'El motor debe estar dentro de `implementation.package`.');

    const pkg = await leerJson(path.join(paquete, 'package.json'));
    if (pkg?.dependencies?.['@napi-rs/canvas'] !== CANVAS_EXACTO)
      err(id, 'PAQUETE_SIN_CANVAS', `\`${String(impl.package)}/package.json\` debe declarar exactamente "@napi-rs/canvas": "${CANVAS_EXACTO}" (sin ^ ni ~).`);

    if (archivos.engine) {
      const esperado = String(impl.engineSHA256 || '');
      if (!/^[a-f0-9]{64}$/i.test(esperado)) err(id, 'HASH_MOTOR', '`implementation.engineSHA256` debe ser el sha256 (64 hex) del fichero del motor.');
      else {
        if (!cacheHash.has(archivos.engine)) cacheHash.set(archivos.engine, await sha256(archivos.engine));
        if (cacheHash.get(archivos.engine) !== esperado.toLowerCase())
          err(id, 'HASH_MOTOR', `El sha256 del motor no coincide (declarado ${esperado.slice(0, 12)}…, real ${cacheHash.get(archivos.engine)!.slice(0, 12)}…). Recalcúlalo tras cada cambio del motor.`);
      }
    }
    const baseR = familia === 'R' ? await leerJson(path.join(paquete, 'config-marca-blanca.json')) : null;
    if (familia === 'R' && !baseR)
      err(id, 'BASE_R_AUSENTE', 'Un paquete R debe traer `config-marca-blanca.json`: Cipher lo usa como base de cada escena (createTestConfig lo lee del paquete).');
    if (baseR) {
      // El fondo lo declara la BASE (`background`), igual que en r01-r28, y debe ser el fondo negro comun.
      const fondo = rutaSegura(paquete, baseR.background);
      const esperadoFondo = (opciones.fondoEstandar ?? FONDO_NEGRO_SHA256).toLowerCase();
      if (!fondo || !(await existe(fondo)))
        err(id, 'FONDO_AUSENTE', '`config-marca-blanca.json` debe declarar `background: "assets/fondo-negro.png"` y ese fichero debe existir: es el fondo negro común a todas las plantillas.');
      else {
        if (!cacheHash.has(fondo)) cacheHash.set(fondo, await sha256(fondo));
        if (cacheHash.get(fondo) !== esperadoFondo)
          err(id, 'FONDO_DISTINTO', `El fondo no es el fondo negro común (sha256 ${cacheHash.get(fondo)!.slice(0, 12)}…, debe ser ${esperadoFondo.slice(0, 12)}…). Copia \`assets/fondo-negro.png\` de r01-r28 sin modificarlo.`);
      }
    }

    // ── PRESET ──────────────────────────────────────────────────────────────────────────
    const preset = archivos.preset ? await leerJson(archivos.preset) : null;
    const escena = preset?.scenes?.[0];
    if (!preset || !escena) { err(id, 'PRESET_INVALIDO', 'El preset no se puede leer o no tiene `scenes[0]`.'); continue; }
    if (preset.audio) aviso(id, 'PRESET_CON_AUDIO', 'El preset trae `audio`: Cipher lo elimina porque la narración va aparte; quítalo.');
    if (familia === 'P' && (!preset.assets || typeof preset.assets !== 'object'))
      err(id, 'PRESET_INVALIDO', 'Un preset P necesita el mapa `assets` (código -> ruta): sus escenas guardan códigos.');
    for (const a of [...new Set([...cadenas(preset), ...(familia === 'R' ? cadenas(await leerJson(path.join(paquete, 'config-marca-blanca.json'))) : [])]
      .filter(v => v.startsWith('assets/')))]) {
      const f2 = rutaSegura(paquete, a);
      if (!f2 || !(await existe(f2))) err(id, 'ASSET_AUSENTE', `El preset usa \`${a}\` y no existe en el paquete.`);
    }
    const d = t.duration || {};
    if (familia === 'R' && !(Array.isArray(d.supportedByFillerSeconds) && d.supportedByFillerSeconds[0] <= 1 && d.supportedByFillerSeconds[1] >= 15))
      aviso(id, 'DURACION_NO_DECLARADA', 'Declara `duration.supportedByFillerSeconds: [1, 15]` si la plantilla aguanta de 1 a 15 s (el render lo comprueba).');

    // ── CAMPOS EDITABLES ────────────────────────────────────────────────────────────────
    const editables: JsonRecord[] = Array.isArray(t.editableFields) ? t.editableFields : [];
    const rutasEditables = new Set(editables.map(e => String(e?.path || '').split(/[.[]/)[0]));
    if (!rutasEditables.has('title')) aviso(id, 'TITLE_NO_DECLARADO', '`title` no está en `editableFields`.');
    if (rutasEditables.has('values')) aviso(id, 'VALORES_NO_OFRECIDA', 'Declara `values` editable: Cipher NO ofrece plantillas con datos numéricos (nadie da cifras), así que esta no se elegirá nunca.');
    const labelsDecl = editables.find(e => e?.path === 'labels');
    if (Array.isArray(escena.labels) && escena.labels.length && !labelsDecl)
      aviso(id, 'LABELS_NO_DECLARADO', 'La escena tiene `labels` pero no están en `editableFields`.');
    if (labelsDecl && !Number.isFinite(Number(labelsDecl.maxCharsPerItem)))
      aviso(id, 'LABELS_SIN_TOPE', '`labels` no declara `maxCharsPerItem`; Cipher asumirá 14.');

    // ── TEXTO QUE NADIE ESCRIBE (el fallo mudo: sale el texto del ejemplo) ───────────────
    if (escena.texts && typeof escena.texts === 'object' && !Array.isArray(escena.texts)) {
      for (const [k, v] of Object.entries(escena.texts)) {
        if (typeof v !== 'string' || MARCADOR.test(v) || esSimbolo(v)) continue;
        err(id, 'TEXTS_VALOR_REAL', `\`texts["${k}"]\` vale "${v}". El valor por defecto debe ser un marcador "ETIQUETA n" (Cipher lo rellena o lo vacía) o un símbolo sin letras ni cifras ("≠", "?"). Una palabra real SOBREVIVE en pantalla cuando no hay rótulo.`);
      }
    }
    if (!cacheMotor.has(archivos.engine || '')) cacheMotor.set(archivos.engine || '', archivos.engine ? await fs.readFile(archivos.engine, 'utf8') : null);
    const motor = cacheMotor.get(archivos.engine || '') || '';
    for (const [k, v] of Object.entries(escena)) {
      if (CLAVES_ESTRUCTURALES.has(k)) continue;
      const textos = cadenas(v).filter(tieneLetras);
      if (!textos.length) continue;
      // Solo importa si el MOTOR la dibuja: el resto son metadatos (topic, origin, use...).
      const leida = new RegExp(`\\.${k}(?![\\w$])|\\[['"]${k}['"]\\]`).test(motor);
      if (!leida) continue;
      // Texto que ES parte del diseno (como el pie "VALORES DE EJEMPLO" de P09) se declara en
      // `fixedElements`; asi queda dicho, y no se confunde con un resto del ejemplo.
      const fijos = (Array.isArray(t.fixedElements) ? t.fixedElements.join(' ') : '').toLowerCase();
      if (textos.every(x => fijos.includes(x.toLowerCase())))
        aviso(id, 'TEXTO_FIJO', `\`${k}\` es texto fijo del diseño y está declarado en \`fixedElements\`: saldrá igual en todos los vídeos.`);
      else if (textos.some(pareceFrase))
        err(id, 'TEXTO_NO_ESCRITO', `El motor dibuja \`${k}\` (valor "${textos.find(pareceFrase)!.slice(0, 40)}") y Cipher solo escribe ${CLAVES_ESCRITAS.join(', ')}. Ese texto del ejemplo saldrá siempre en pantalla. Usa una de esas claves.`);
      else aviso(id, 'CLAVE_LEIDA_NO_ESCRITA', `El motor lee \`${k}\` ("${textos[0].slice(0, 30)}") y Cipher no la escribe. Si es texto visible, muévelo a una de: ${CLAVES_ESCRITAS.join(', ')}.`);
    }

    // ── HUECOS DE IMAGEN ────────────────────────────────────────────────────────────────
    const huecos: JsonRecord[] = Array.isArray(t.imageSlots) ? t.imageSlots : [];
    const declaradas = new Set<string>();
    for (const s of huecos) {
      const ruta = String(s?.path || '');
      declaradas.add(ruta);
      // La prueba es la FUNCION REAL de Cipher sobre una copia de la escena.
      if (!fijarEnHueco(structuredClone(escena), ruta, '__sonda__'))
        err(id, 'HUECO_NO_ESCRIBIBLE', `El hueco \`${ruta}\` no se puede rellenar: debe ser \`images[n]\`, \`supports[n]\`, \`images.clave\` o un campo de texto como \`detailImage\`, y debe EXISTIR ya en el preset (Cipher no crea huecos).`);
      if (!KINDS.has(s?.kind)) err(id, 'HUECO_KIND', `El hueco \`${ruta}\` tiene kind "${String(s?.kind)}"; use photo, image o cutout.`);
      else if (s.kind === 'cutout') aviso(id, 'HUECO_CUTOUT', `El hueco \`${ruta}\` es cutout: exige PNG con transparencia y los bancos casi nunca los dan. Prefiere photo o image.`);
      // `fitModes` solo lo lee el parte de huecos vacios, y los 29 huecos P instalados no lo traen:
      // faltar es un aviso, pero si viene tiene que decir algo valido.
      if (s?.fitModes === undefined) aviso(id, 'HUECO_FIT_AUSENTE', `El hueco \`${ruta}\` no declara \`fitModes\` ("contain" y/o "cover").`);
      else if (!Array.isArray(s.fitModes) || !s.fitModes.length || s.fitModes.some((x: unknown) => !FITS.has(x as string)))
        err(id, 'HUECO_FIT', `El hueco \`${ruta}\` tiene \`fitModes\` inválido: use "contain" y/o "cover".`);
      if (typeof s?.required !== 'boolean') aviso(id, 'HUECO_REQUIRED', `El hueco \`${ruta}\` no declara \`required\` (true/false).`);
    }
    // Una imagen del preset sin hueco declarado NO se puede sustituir: sale SIEMPRE la del ejemplo.
    const presentes: string[] = [];
    if (escena.images && typeof escena.images === 'object')
      Array.isArray(escena.images) ? escena.images.forEach((_: unknown, i: number) => presentes.push(`images[${i}]`))
        : Object.keys(escena.images).forEach(k => presentes.push(`images.${k}`));
    if (Array.isArray(escena.supports)) escena.supports.forEach((_: unknown, i: number) => presentes.push(`supports[${i}]`));
    if (typeof escena.detailImage === 'string') presentes.push('detailImage');
    const sinHueco = presentes.filter(p => !declaradas.has(p));
    if (sinHueco.length)
      err(id, 'IMAGEN_SIN_HUECO', `El preset trae imágenes en ${sinHueco.join(', ')} que no están declaradas en \`imageSlots\`: no se pueden sustituir y saldrá siempre la del ejemplo. Decláralas, o quítalas del preset si el motor no las necesita.`);
  }
  return h;
}

// ───────────────────────────────── TRAMO DE RENDER ──────────────────────────────────────────

export interface EscenarioRender { nombre: string; segundos: number; lleno: boolean }
export const ESCENARIOS: EscenarioRender[] = [
  { nombre: 'vacío 3 s', segundos: 3, lleno: false },
  { nombre: 'lleno 3 s', segundos: 3, lleno: true },
  { nombre: 'lleno 1,33 s', segundos: 1.33, lleno: true },
  { nombre: 'lleno 6 s', segundos: 6, lleno: true },
];
export interface ResultadoEscenario {
  nombre: string; ok: boolean; ms: number; frames: number | null; error?: string;
}
export interface ResultadoRender { id: string; escenarios: ResultadoEscenario[]; hoja: string | null }

function ejecutar(bin: string, args: string[], env: NodeJS.ProcessEnv, timeoutMs = 120_000) {
  return new Promise<{ code: number | null; out: string; err: string }>((resolve, reject) => {
    const c = spawn(bin, args, { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; let er = '';
    const timer = setTimeout(() => c.kill(), timeoutMs);
    c.stdout.setEncoding('utf8').on('data', v => { out = (out + v).slice(-60_000); });
    c.stderr.setEncoding('utf8').on('data', v => { er = (er + v).slice(-60_000); });
    c.once('error', e => { clearTimeout(timer); reject(e); });
    c.once('close', code => { clearTimeout(timer); resolve({ code, out, err: er }); });
  });
}

/** Mide el MP4 con ffmpeg: cuadros, tamaño, fps y si trae audio. */
export async function inspeccionarVideo(ffmpeg: string, mp4: string) {
  const r = await ejecutar(ffmpeg, ['-hide_banner', '-i', mp4, '-map', '0', '-f', 'null', '-'], process.env);
  const frames = [...r.err.matchAll(/frame=\s*(\d+)/g)].pop();
  const tam = /Video:[^\n]*?(\d{3,5})x(\d{3,5})/.exec(r.err);
  const fps = /(\d+(?:\.\d+)?)\s*fps/.exec(r.err);
  return { frames: frames ? Number(frames[1]) : null, ancho: tam ? Number(tam[1]) : null,
    alto: tam ? Number(tam[2]) : null, fps: fps ? Number(fps[1]) : null, audio: /Stream #\d+:\d+[^\n]*Audio:/.test(r.err) };
}

/** Las imagenes de prueba se dibujan con el mismo canvas del paquete: nada que descargar. */
async function crearFixtures(canvasDir: string, carpeta: string) {
  const { createCanvas } = createRequire(path.join(canvasDir, 'x.js'))('@napi-rs/canvas');
  await fs.mkdir(carpeta, { recursive: true });
  const foto = createCanvas(1200, 1500); const c = foto.getContext('2d');
  const g = c.createLinearGradient(0, 0, 1200, 1500); g.addColorStop(0, '#3a6ea5'); g.addColorStop(1, '#e8a33d');
  c.fillStyle = g; c.fillRect(0, 0, 1200, 1500);
  for (let i = 0; i < 9; i++) { c.fillStyle = `hsla(${i * 40},70%,${35 + i * 4}%,0.7)`; c.beginPath(); c.arc(150 + i * 110, 300 + (i % 3) * 320, 130, 0, Math.PI * 2); c.fill(); }
  const recorte = createCanvas(900, 1200); const r = recorte.getContext('2d');
  r.fillStyle = '#d94f70'; r.beginPath(); r.ellipse(450, 640, 360, 520, 0, 0, Math.PI * 2); r.fill();
  r.fillStyle = '#fff'; r.beginPath(); r.arc(450, 420, 120, 0, Math.PI * 2); r.fill();
  const fotoFile = path.join(carpeta, 'foto-prueba.jpg'); const recFile = path.join(carpeta, 'recorte-prueba.png');
  await fs.writeFile(fotoFile, foto.toBuffer('image/jpeg')); await fs.writeFile(recFile, recorte.toBuffer('image/png'));
  return { foto: fotoFile, recorte: recFile };
}

const ROTULOS = ['EXPLICACIÓN COMPLETA', 'MAGNITUDES 14C', 'ENERGÍA ALTA', 'TIERRA FIRME', 'PLACAS ACTIVAS', 'FRICCIÓN'];
const TITULO = 'La placa tectónica se mueve muy despacio bajo el mar';

export async function validarConRender(raiz: string, entradas: JsonRecord[], opciones: {
  canvasDir: string; ffmpeg: string; trabajo: string; salida: string; paralelo?: number;
  alProgreso?: (mensaje: string) => void;
}): Promise<{ resultados: ResultadoRender[]; hallazgos: Hallazgo[] }> {
  const hallazgos: Hallazgo[] = [];
  const resultados: ResultadoRender[] = [];
  const err = (id: string, codigo: string, mensaje: string) => hallazgos.push({ id, nivel: 'error', codigo, mensaje });
  const aviso = (id: string, codigo: string, mensaje: string) => hallazgos.push({ id, nivel: 'aviso', codigo, mensaje });
  await fs.mkdir(opciones.trabajo, { recursive: true });
  await fs.mkdir(path.join(opciones.salida, 'hojas'), { recursive: true });
  const fx = await crearFixtures(opciones.canvasDir, path.join(opciones.trabajo, 'fixtures'));

  // La misma "biblioteca" que arma Cipher, pero apuntando a la tanda. Sin catalogo de imagenes:
  // los huecos se llenan con las imagenes de prueba por ruta, como las externas.
  const biblioteca: any = { libraryRoot: raiz, resourceRoot: raiz, templateRoot: raiz, pointer: {},
    assets: new Map(), templates: entradas, ffmpegPath: opciones.ffmpeg };
  process.env.NODE_PATH = [opciones.canvasDir, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);

  // Lo que el render escribe dentro de los paquetes (externas/_vacio.png y las fotos copiadas)
  // se retira al terminar: la tanda debe quedar como llego.
  const paquetes = [...new Set(entradas.map(t => rutaSegura(raiz, t?.implementation?.package)).filter((p): p is string => !!p))];
  const antes = new Map<string, Set<string> | null>();
  for (const p of paquetes) {
    const ext = path.join(p, 'externas');
    antes.set(p, fsSync.existsSync(ext) ? new Set(fsSync.readdirSync(ext)) : null);
  }

  const procesar = async (t: JsonRecord) => {
    const id = String(t.id);
    const res: ResultadoRender = { id, escenarios: [], hoja: null };
    const previas: string[] = [];
    const huecos: JsonRecord[] = Array.isArray(t.imageSlots) ? t.imageSlots : [];
    for (const [i, esc] of ESCENARIOS.entries()) {
      const dir = path.join(opciones.trabajo, id, String(i));
      await fs.mkdir(dir, { recursive: true });
      const mp4 = path.join(dir, 'c.mp4'); const jpg = path.join(dir, 'p.jpg');
      const ini = Date.now();
      const out: ResultadoEscenario = { nombre: esc.nombre, ok: false, ms: 0, frames: null };
      try {
        const externas = esc.lleno ? huecos.map(s => ({ slot: String(s.path), file: s.kind === 'cutout' ? fx.recorte : fx.foto })) : [];
        const info = await createTestConfig(biblioteca, id, path.join(dir, 'cfg.json'), [], TITULO,
          // `imagenesElegidas` presente es lo que activa la neutralizacion de huecos vacios, igual que en produccion.
          huecos.map(() => null), externas, esc.segundos, esc.lleno ? ROTULOS : [],
          esc.lleno ? { caption: 'Un pie de foto de prueba.', credito: 'Foto: Autora de Prueba · Pexels', creditoUrl: 'pexels.com/prueba' } : {});
        await renderOne(biblioteca, info, mp4, jpg);
        const v = await inspeccionarVideo(opciones.ffmpeg, mp4);
        out.frames = v.frames; out.ok = true;
        const esperados = Math.round(esc.segundos * 30);
        if (v.frames === null) aviso(id, 'RENDER_SIN_MEDIDA', `[${esc.nombre}] no pude contar los cuadros.`);
        else if (Math.abs(v.frames - esperados) > 1) { out.ok = false; err(id, 'DURACION_INEXACTA', `[${esc.nombre}] salieron ${v.frames} cuadros y se pedían ${esperados}. La plantilla debe respetar la duración que pide Cipher (1–15 s).`); }
        else if (v.frames !== esperados) aviso(id, 'DURACION_1_CUADRO', `[${esc.nombre}] ${v.frames} cuadros frente a ${esperados} esperados (1 de diferencia).`);
        if (v.ancho !== 1080 || v.alto !== 1920 || (v.fps !== null && v.fps !== 30)) { out.ok = false; err(id, 'FORMATO_VIDEO', `[${esc.nombre}] el vídeo es ${v.ancho}×${v.alto} a ${v.fps} fps; debe ser 1080×1920 a 30.`); }
        if (v.audio) { out.ok = false; err(id, 'VIDEO_CON_AUDIO', `[${esc.nombre}] el clip trae pista de audio; Cipher pone la narración aparte.`); }
        previas.push(jpg);
      } catch (e) {
        out.error = String((e as Error).message || e).slice(0, 600);
        err(id, 'RENDER_FALLA', `[${esc.nombre}] ${out.error}`);
      }
      out.ms = Date.now() - ini;
      res.escenarios.push(out);
    }
    const lento = res.escenarios.find(e => e.nombre === 'lleno 3 s');
    if (lento && lento.ok && lento.ms > 40_000) aviso(id, 'RENDER_LENTO', `Un clip de 3 s tardó ${(lento.ms / 1000).toFixed(0)} s. Con 110 escenas por vídeo el coste se multiplica; las R actuales tardan ~4 s.`);
    if (previas.length) {
      const hoja = path.join(opciones.salida, 'hojas', `${id}.jpg`);
      const r = await ejecutar(opciones.ffmpeg, ['-v', 'error', '-y', ...previas.flatMap(p => ['-i', p]),
        '-filter_complex', previas.map((_, i) => `[${i}:v]scale=270:-1[s${i}]`).join(';') + ';' + previas.map((_, i) => `[s${i}]`).join('') + `hstack=${previas.length}[v]`,
        '-map', '[v]', '-frames:v', '1', '-q:v', '3', hoja], process.env);
      if (r.code === 0) res.hoja = hoja;
    }
    return res;
  };

  const cola = [...entradas]; let hechas = 0;
  const n = Math.max(1, Math.min(opciones.paralelo ?? 3, 8));
  await Promise.all(Array.from({ length: n }, async () => {
    while (cola.length) {
      const t = cola.shift()!;
      resultados.push(await procesar(t));
      opciones.alProgreso?.(`render ${++hechas}/${entradas.length}: ${t.id}`);
    }
  }));

  for (const p of paquetes) {
    const ext = path.join(p, 'externas');
    const previo = antes.get(p);
    if (!fsSync.existsSync(ext)) continue;
    for (const nombre of fsSync.readdirSync(ext)) if (!previo?.has(nombre)) fsSync.rmSync(path.join(ext, nombre), { recursive: true, force: true });
    if (previo === null && !fsSync.readdirSync(ext).length) fsSync.rmdirSync(ext);
  }
  resultados.sort((a, b) => a.id.localeCompare(b.id));
  return { resultados, hallazgos };
}

// ───────────────────────────────── ENTORNO E INFORME ────────────────────────────────────────

/** Busca @napi-rs/canvas 0.1.100 donde un paquete lo encontraria. Devuelve la carpeta node_modules. */
export async function localizarCanvas(raiz: string, explicito?: string): Promise<{ dir: string | null; version: string | null; probados: string[] }> {
  const candidatos = [explicito, path.join(raiz, 'node_modules'), path.join(raiz, '..', 'node_modules'),
    ...(process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter) : [])].filter((x): x is string => !!x).map(x => path.resolve(x));
  for (const dir of candidatos) {
    const p = await leerJson(path.join(dir, '@napi-rs', 'canvas', 'package.json'));
    if (p?.version === CANVAS_EXACTO) return { dir, version: p.version, probados: candidatos };
  }
  return { dir: null, version: null, probados: candidatos };
}

export async function ffmpegDisponible(ffmpeg: string): Promise<boolean> {
  try { return (await ejecutar(ffmpeg, ['-version'], process.env, 15_000)).code === 0; } catch { return false; }
}

export function informeMarkdown(datos: { tanda: string; fecha: string; hallazgos: Hallazgo[]; ids: string[];
  render: ResultadoRender[] | null }): string {
  const errores = datos.hallazgos.filter(x => x.nivel === 'error');
  const avisos = datos.hallazgos.filter(x => x.nivel === 'aviso');
  const L: string[] = [];
  L.push(`# Validación de la tanda \`${path.basename(datos.tanda)}\``, '', `Fecha: ${datos.fecha}`, '',
    `**${datos.ids.length} plantillas · ${errores.length} errores · ${avisos.length} avisos** — ${errores.length ? '❌ NO ENTREGAR todavía' : '✅ sin errores'}`, '');
  L.push('| plantilla | errores | avisos | render |', '|---|---|---|---|');
  for (const id of datos.ids) {
    const e = errores.filter(x => x.id === id).length; const a = avisos.filter(x => x.id === id).length;
    const r = datos.render?.find(x => x.id === id);
    const rr = r ? r.escenarios.map(s => (s.ok ? '✔' : '✘')).join(' ') : '—';
    L.push(`| ${id} | ${e || '·'} | ${a || '·'} | ${rr} |`);
  }
  if (errores.length) { L.push('', '## Errores (hay que corregirlos)', ''); for (const x of errores) L.push(`- **${x.id}** \`${x.codigo}\` — ${x.mensaje}`); }
  if (avisos.length) { L.push('', '## Avisos (revisar)', ''); for (const x of avisos) L.push(`- **${x.id}** \`${x.codigo}\` — ${x.mensaje}`); }
  if (datos.render?.some(r => r.hoja)) L.push('', '## Hojas de contacto', '',
    'Una por plantilla en `hojas/<ID>.jpg`, con cuatro fotogramas: vacío 3 s · lleno 3 s · lleno 1,33 s · lleno 6 s.',
    '**Mírelas**: ninguna medida detecta una imagen del ejemplo que sigue ahí, un rótulo que se sale de su caja o un marco roto en el hueco vacío.');
  return L.join('\n') + '\n';
}

export const trabajoTemporal = () => path.join(os.tmpdir(), 'validar-tanda-' + Date.now());
