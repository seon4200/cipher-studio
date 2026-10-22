import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { deflateSync } from 'node:zlib';
import { familiaDeMotor } from './contrato-motor.ts';
import { escribirIconoPng, iconosParaHuecos } from './icono-png.ts';
import type { VisualsDemoResult, VisualsDemoScene, VisualsProgress } from '../../shared/visuals';

type JsonRecord = Record<string, any>;

/**
 * UN PNG TRANSPARENTE, para los huecos que se quedan sin imagen.
 *
 * Un hueco sin llenar conservaba la imagen del EJEMPLO de la plantilla: el ala de mariposa de
 * P03, el personaje anime de R20. Medido en un video real, 6 de 104 huecos, y quien mira lo ve
 * como "siempre sale la misma imagen". Un hueco vacio se ve; una imagen equivocada, repetida y
 * de otro tema, dice algo falso.
 *
 * Se genera en vez de incluirlo como fichero porque es chico y asi no hay nada que instalar.
 */
export function pngTransparente(lado = 2): Buffer {
  const tabla = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabla[n] = c >>> 0;
  }
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = tabla[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const trozo = (tipo: string, datos: Buffer) => {
    const largo = Buffer.alloc(4); largo.writeUInt32BE(datos.length);
    const cuerpo = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
    const suma = Buffer.alloc(4); suma.writeUInt32BE(crc(cuerpo));
    return Buffer.concat([largo, cuerpo, suma]);
  };
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(lado, 0); cabecera.writeUInt32BE(lado, 4);
  cabecera[8] = 8; cabecera[9] = 6;               // 8 bits, RGBA
  const fila = Buffer.alloc(1 + lado * 4);          // filtro 0 + pixeles a cero = transparente
  const crudo = Buffer.concat(Array.from({ length: lado }, () => fila));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    trozo('IHDR', cabecera), trozo('IDAT', deflateSync(crudo)), trozo('IEND', Buffer.alloc(0))]);
}
type Progress = (progress: VisualsProgress) => void;
type Asset = { assetId: string; code: string; imagePath: string; category: string; integrity?: JsonRecord };

const readJson = async (file: string): Promise<JsonRecord> => JSON.parse(await fs.readFile(file, 'utf8'));
const writeJson = async (file: string, value: unknown) => {
  const temp = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(temp, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(temp, file);
};
const inside = (root: string, candidate: string) => {
  const relative = path.relative(root, candidate);
  return !!relative && !relative.startsWith('..') && !path.isAbsolute(relative);
};
const hashFile = async (file: string) => createHash('sha256').update(await fs.readFile(file)).digest('hex');
const safeVersion = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(value);

function runCommand(binary: string, args: string[], cwd: string, env: NodeJS.ProcessEnv, timeoutMs = 180_000) {
  const started = performance.now();
  return new Promise<{ durationMs: number; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(binary, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.setEncoding('utf8').on('data', value => { stdout = (stdout + value).slice(-64_000); });
    child.stderr.setEncoding('utf8').on('data', value => { stderr = (stderr + value).slice(-64_000); });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      const durationMs = Math.round(performance.now() - started);
      if (code === 0) resolve({ durationMs, stdout, stderr });
      else reject(new Error(`${path.basename(binary)} terminó con código ${String(code)}: ${stderr.trim().slice(-1400) || stdout.trim().slice(-1400)}`));
    });
  });
}

export async function resolveLibrary(userDataPath: string) {
  const libraryRoot = path.join(userDataPath, 'visuals-library');
  const pointer = await readJson(path.join(libraryRoot, 'active-resources.json'));
  if (!safeVersion(pointer.resourcesVersion) || !safeVersion(pointer.templateVersion))
    throw Object.assign(new Error('La biblioteca de Visuales aún no tiene una versión de plantillas activada.'), { code: 'LIBRARY_NOT_READY' });
  const resourceRelative = String(pointer.resourcesPath || '');
  const templateRelative = String(pointer.templatePath || '');
  const resourceRoot = path.resolve(libraryRoot, resourceRelative);
  const templateRoot = path.resolve(libraryRoot, templateRelative);
  if (!inside(libraryRoot, resourceRoot) || path.normalize(resourceRelative) !== path.join('versions', `resources-${pointer.resourcesVersion}`) ||
      !inside(libraryRoot, templateRoot) || path.normalize(templateRelative) !== path.join('versions', `templates-${pointer.templateVersion}`))
    throw Object.assign(new Error('El puntero de la biblioteca de Visuales no es seguro.'), { code: 'LIBRARY_POINTER_INVALID' });
  const [resourceIndex, templateIndex, installReport] = await Promise.all([
    readJson(path.join(resourceRoot, 'metadata', 'resource-index.json')),
    readJson(path.join(templateRoot, 'metadata', 'indice-plantillas.json')),
    readJson(path.join(templateRoot, 'install-report.json')),
  ]);
  const assets = new Map<string, Asset>();
  for (const asset of (resourceIndex.assets || []) as Asset[]) {
    if (typeof asset.assetId === 'string') assets.set(asset.assetId, asset);
    if (typeof asset.code === 'string') assets.set(asset.code, asset);
  }
  const ffmpegPath = String(installReport.ffmpegPath || '');
  if (!ffmpegPath || !(await fs.stat(ffmpegPath).catch(() => null))?.isFile())
    throw Object.assign(new Error('FFmpeg no está disponible en la biblioteca activa.'), { code: 'FFMPEG_MISSING' });
  const canvasRuntime = await readJson(path.join(templateRoot, 'node_modules', '@napi-rs', 'canvas', 'package.json')).catch(() => null);
  if (canvasRuntime?.version !== '0.1.100')
    throw Object.assign(new Error('Falta @napi-rs/canvas@0.1.100 en la biblioteca activa.'), { code: 'CANVAS_DEPENDENCY_MISSING' });
  return { libraryRoot, resourceRoot, templateRoot, pointer, assets, templates: templateIndex.templates as JsonRecord[], ffmpegPath };
}

async function resourcePathForCode(library: Awaited<ReturnType<typeof resolveLibrary>>, code: string, packageRoot: string) {
  const asset = library.assets.get(code);
  if (!asset || !['hero-core', 'support'].includes(asset.category)) throw new Error(`El recurso local ${code} no existe en el catálogo activo.`);
  const file = path.resolve(library.resourceRoot, asset.imagePath);
  if (!inside(library.resourceRoot, file)) throw new Error(`Ruta de recurso insegura: ${code}`);
  const actual = await hashFile(file);
  const expected = asset.integrity?.catalogRuntimeExpectedSha256;
  if (typeof expected !== 'string' || actual !== expected.toLowerCase()) throw new Error(`El recurso ${code} no coincide con su hash de catálogo.`);
  return { asset, file, relativePath: path.relative(packageRoot, file).replace(/\\/g, '/') };
}

export function splitTitle(value: string): [string, string] {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (!normalized || normalized.length > 120) throw new Error('El texto de escena debe tener entre 1 y 120 caracteres.');
  // EL CORTE ES UN PUNTO, NO UN FILTRO PALABRA A PALABRA.
  //
  // Antes se evaluaba CADA palabra por separado contra la mitad: la que no cabia se iba a la
  // segunda linea, pero la siguiente volvia a probarse contra la primera y, si era corta, se
  // colaba delante. El titulo salia con las palabras DESORDENADAS, que es peor que mal cortado
  // porque se lee como otra frase.
  //
  // Visto en un video real: "Abrir con una accion dificil realizada pese a la resistencia
  // inicial" se renderizo como "Abrir con una accion dificil pese a" / "realizada la
  // resistencia inicial" -- "realizada" se quedo atras y "pese a" se adelanto.
  //
  // Ahora se busca el punto de corte y a partir de ahi TODO va a la segunda linea.
  // SE ELIGE EL CORTE MAS EQUILIBRADO, no el ultimo que quepa en la mitad.
  //
  // Llenar la primera linea hasta la mitad y cortar ahi deja titulos ridiculos cuando la
  // segunda palabra es larga: "La motivacion se acaba" mide 22, la mitad es 11, y "motivacion"
  // no cabe, asi que salia ["La", "motivacion se acaba"] -- una palabra sola arriba.
  //
  // Se prueban todos los puntos de corte y gana el que deja las dos lineas mas parecidas. A
  // igualdad, se prefiere el que carga un poco mas la primera, que es como se maquetan los
  // titulares a dos lineas.
  const words = normalized.split(' ');
  let corte = 1;
  let mejor = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ').length;
    const b = words.slice(i).join(' ').length;
    const desequilibrio = Math.abs(a - b);
    if (desequilibrio < mejor) { mejor = desequilibrio; corte = i; }
  }
  const first = words.slice(0, corte).join(' ');
  const rest = words.slice(corte).join(' ');
  return [first, rest || first];
}

/**
 * ELIGE LOS ROTULOS DE UNA ESCENA entre varios candidatos, sin recortar nunca a mitad de frase.
 *
 * Prefiere los que CABEN enteros, en el orden recibido; solo si faltan acepta uno acortado por
 * palabras y sin conector colgando ("Cubierta de cierre" -> "Cubierta", no "Cubierta de").
 * Exportada para poder probarla: es donde se decide lo que el espectador lee.
 */
export function elegirRotulosPara(candidatos: string[], cantidad: number, tope: number): string[] {
  const vistos = new Set<string>();
  const norm = (t: string) => t.trim().replace(/\s+/g, ' ');
  const unicos = candidatos.map(norm).filter(t => {
    const k = t.toLowerCase();
    if (!t || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  const salida = unicos.filter(t => t.length <= tope).slice(0, cantidad);
  if (salida.length < cantidad) {
    for (const t of unicos.filter(x => x.length > tope)) {
      if (salida.length >= cantidad) break;
      let corto = t.slice(0, tope).replace(/\s+\S*$/, '').trim();
      while (/\s(y|e|o|u|de|del|la|el|los|las|un|una|en|con|para|a|al|por)$/i.test(corto))
        corto = corto.replace(/\s+\S+$/, '').trim();
      if (corto.length >= 4 && !salida.includes(corto)) salida.push(corto);
    }
  }
  return salida;
}

/**
 * ESCRIBE LOS TEXTOS FIJOS (`texts`) DE UNA PLANTILLA R.
 *
 * `texts` es un diccionario "lo que la plantilla dibuja" -> "lo que se muestra en su lugar": el
 * motor busca cada cadena que va a pintar y, si es una clave, pinta el valor (`mappedText`).
 * Los valores del preset son marcadores `ETIQUETA n`, y esos se rellenan con los rotulos del
 * director, por orden de clave.
 *
 * LOS SIMBOLOS NO SE TOCAN. R02, R03, R17 y R18 traen entradas como `"≠": "≠"` y `"?": "?"`:
 * son el signo que la plantilla dibuja, no un hueco de texto. Medido con el preset real: R03
 * pintaba "FRICCIÓN" donde iba el "≠", y R02 y R18 sustituian el "?" por un rotulo, porque
 * todas las entradas se trataban igual. Ademas el simbolo consumia el primer rotulo, que se
 * perdia para un hueco de verdad. Un simbolo es un valor sin una sola letra ni cifra.
 */
/**
 * LOS DOS TEXTOS DE EJEMPLO DE P35 QUE NADIE ESCRIBIA.
 *
 * P35 ("Documento con lupa") dibuja ademas de `labels` dos campos propios: `body`, la linea de
 * apoyo bajo el primer rotulo, y `formula`, el termino que la lupa amplia
 * (`text(q.formula||q.labels[1], ...)` en su motor). Los detecto el validador de tandas y se
 * confirmo renderizando: un clip sobre placas tectonicas con rotulos del director mostraba
 * "BROWN" dos veces -- en el documento y dentro de la lupa -- y "Universidad mencionada en el
 * audio". Es el texto del ejemplo de otro tema, el mismo fallo mudo que los pies de foto.
 *
 * `formula` vacia hace que el motor use `labels[1]`, que el pipeline ya escribe. `body` es la
 * linea de apoyo, asi que toma el pie de foto del director o queda en blanco.
 */
export function limpiarTextoDelEjemplo(escena: JsonRecord, pie: string): void {
  if (typeof escena.formula === 'string') escena.formula = '';
  if (typeof escena.body === 'string') escena.body = pie;
}

export function rellenarTextosFijos(texts: JsonRecord, candidatos: string[], tope = 24): void {
  const esSimbolo = (v: unknown) => { const s = String(v ?? '').trim(); return !!s && !/[\p{L}\p{N}]/u.test(s); };
  const claves = Object.keys(texts).filter(k => !esSimbolo(texts[k]));
  const elegidos = elegirRotulosPara(candidatos, claves.length, tope);
  for (let i = 0; i < claves.length; i++) {
    if (elegidos[i]) texts[claves[i]] = elegidos[i];
    else if (/^ETIQUETA\s*\d+$/i.test(String(texts[claves[i]])))
      texts[claves[i]] = '';   // fuera el marcador del preset
  }
}

/**
 * ESCRIBE UN RECURSO EN UN HUECO DECLARADO por `imageSlots`.
 *
 * Las rutas vienen del indice y son de dos formas, porque las dos familias de motor guardan
 * las imagenes distinto:
 *   P (p01-p10, p17-p35)  "images[0]", "supports[2]"   -> scene.images es un ARRAY de CODIGOS
 *   R (r01-r28)           "images.salida"              -> scene.images es un OBJETO de RUTAS
 *
 * Y UNA TERCERA, ESCALAR: "detailImage" -- un campo suelto con el codigo de la imagen, sin
 * indice ni clave. Solo la tiene P03 ("Del conjunto al detalle"), y la expresion de arriba no la
 * reconocia: devolvia `false`, la foto descargada se tiraba y el circulo del detalle se
 * quedaba SIEMPRE con el ala de mariposa del preset. Medido: 4 de 4 escenas de P03 en un video
 * real. El registro de la escena decia "cubierto por Pexels" porque anotaba lo descargado, no
 * lo colocado, asi que el fallo no se veia en ningun parte.
 *
 * SOLO ESCRIBE DONDE YA HAY ALGO. Ni crea indices nuevos ni claves nuevas: el preset define lo
 * que el motor sabe dibujar, y añadir un hueco que el motor no espera no pinta nada y ademas
 * no da error -- justo el tipo de fallo mudo que este proyecto persigue.
 */
export function fijarEnHueco(escena: JsonRecord, ruta: string, valor: string): boolean {
  if (/^[A-Za-z_]\w*$/.test(ruta)) {
    if (!Object.prototype.hasOwnProperty.call(escena, ruta) || typeof escena[ruta] !== 'string') return false;
    escena[ruta] = valor;
    return true;
  }
  const m = /^([A-Za-z_][\w]*)(?:\[(\d+)\]|\.([A-Za-z_][\w-]*))$/.exec(ruta);
  if (!m) return false;
  const [, contenedor, indice, clave] = m;
  const destino = escena[contenedor];
  if (indice !== undefined) {
    if (!Array.isArray(destino) || Number(indice) >= destino.length) return false;
    destino[Number(indice)] = valor;
    return true;
  }
  if (!destino || typeof destino !== 'object' || Array.isArray(destino)) return false;
  if (!Object.prototype.hasOwnProperty.call(destino, clave!)) return false;
  (destino as JsonRecord)[clave!] = valor;
  return true;
}

/**
 * ¿SIRVE ESTE RECURSO PARA ESTE HUECO?
 *
 * Los huecos declaran `kind` y no es decorativo: de los 59, 23 piden `photo`, 11 piden `cutout`
 * y 25 dicen `image`. Y los 309 recursos del catalogo son PNG RGBA -- recortes con
 * transparencia --, por eso los objetos flotan sobre las tarjetas.
 *
 * Mientras todo venga del catalogo da igual, porque todo es recorte. En cuanto entre una foto
 * descargada -- un rectangulo con fondo -- meterla en un hueco `cutout` se vera como un fallo
 * del motor. Esta puerta existe para que eso no pueda pasar, y se pone ANTES de que haya fotos,
 * no despues.
 */
function sirveParaElHueco(hueco: JsonRecord, esRecorte: boolean): boolean {
  const kind = String(hueco.kind || 'image');
  if (kind === 'cutout') return esRecorte;   // exige transparencia
  return true;                                // `photo` e `image` aceptan cualquiera
}

/**
 * ¿Es un PNG con canal alfa? Se lee la cabecera IHDR, que es barato y no miente: el byte 25 es
 * el tipo de color y 6 es RGBA, 4 es gris+alfa. El indice NO trae campo de transparencia --
 * se propuso y no se implemento -- asi que se mira el fichero.
 */
async function esRecorteConAlfa(file: string): Promise<boolean> {
  try {
    const fh = await fs.open(file, 'r');
    try {
      const buf = Buffer.alloc(26);
      await fh.read(buf, 0, 26, 0);
      if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return false;
      return buf[25] === 6 || buf[25] === 4;
    } finally { await fh.close(); }
  } catch { return false; }
}

/**
 * UNA ETIQUETA CORTA PARA UNA IMAGEN, sacada de sus propios metadatos.
 *
 * Hace falta porque colocar la imagen sin tocar su rotulo deja la escena MINTIENDO: medido, al
 * enlazar los huecos de P01 salio un libro rotulado "AGUA" y un abaco rotulado "LUZ", porque
 * `scene.labels` seguia siendo el del preset. La imagen y su rotulo son el mismo hueco a
 * efectos de sentido, aunque el indice los declare por separado.
 */
function etiquetaDe(asset: JsonRecord, maxChars = 14): string {
  const tags = Array.isArray(asset.tags)
    ? asset.tags.filter((t: unknown): t is string => typeof t === 'string' && !!t.trim())
      .map((t: string) => t.trim().replace(/\s+/g, ' ')) : [];
  // SE PREFIERE UNA ETIQUETA QUE QUEPA ENTERA. Recortar la primera dejaba restos como
  // "IDEAS Y" -- visto al mirar el render de P01 -- que se leen como un error de la app.
  const cabe = tags.find((t: string) => t.length <= maxChars);
  if (cabe) return cabe.toUpperCase();
  const crudo = tags[0] || String(asset.description || '').trim().replace(/\s+/g, ' ');
  if (!crudo) return '';
  // Si no cabe ninguna, se recorta por palabra y se tiran los conectores que queden sueltos
  // al final: "IDEAS Y" no es una etiqueta, "IDEAS" si.
  let corto = crudo.length <= maxChars ? crudo : crudo.slice(0, maxChars).replace(/\s+\S*$/, '');
  corto = corto.replace(/\s+(y|e|o|u|de|del|la|el|los|las|en|con|para|a|al)$/i, '').trim();
  return corto.toUpperCase();
}

/**
 * LA DURACION NO ES SIEMPRE 3 SEGUNDOS, Y CREERLO TENIA PARADO EL CANAL ENTERO.
 *
 * Las escenas salen de los segmentos de la transcripcion (`orchestrator.ts:108`), o sea de las
 * FRASES HABLADAS: duran 1,33s, 2,4s, 2,73s... casi nunca 3 exactos. Y mientras esto fijaba
 * `end: 3` a mano, `local-catalog.ts` solo ofrecia plantillas si la escena media 90 cuadros
 * justos. Resultado medido en una tirada real: 22 de 32 escenas con NO_TEMPLATE_AVAILABLE y
 * CERO clips renderizados.
 *
 * LAS DOS FAMILIAS SOPORTAN CUALQUIER DURACION -- medido a 1,33 / 2,4 / 2,73 / 3 / 6 segundos,
 * las cinco exactas -- pero LEEN CAMPOS DISTINTOS:
 *
 *     familia P (12 plantillas)   `scenes[0].end`
 *     familia R (28 plantillas)   `scenes[0].duration`
 *
 * El motor de R ademas normaliza el tiempo (`u = local * originalDuration / q.duration`), asi
 * que escala la animacion para que quepa entera. Por eso su indice declara
 * `supportedByFillerSeconds: [1, 15]`: era cierto.
 */
/**
 * EMPAREJA LOS ICONOS DEL DIRECTOR CON LAS RANURAS DE UNA PLANTILLA.
 *
 * El director responde ANTES de que Jev elija plantilla -- ese es el orden del orquestador --, asi
 * que cuando contesta todavia no existen estas ranuras y no puede rellenarlas por nombre. Lo que
 * si puede contestar mirando solo la frase son cuatro FUNCIONES: de que habla (`sujeto`), que se
 * le opone o viene despues (`contrario`), hacia donde va (`meta`) y que alternativas nombra
 * (`opcion1..3`). Cada ranura declara cual le toca, y el emparejamiento ocurre aqui.
 *
 * Asi no hace falta una segunda llamada al modelo despues de elegir plantilla: a 1.800 videos al
 * mes, esa llamada se nota.
 *
 * `respaldo` es la segunda funcion que acepta una ranura: R36 solo tiene la meta, y si la frase no
 * nombra ninguna vale el sujeto antes que dejar la ranura vacia.
 *
 * Una ranura sin icono NO es un fallo: se dibuja la figura de siempre.
 */
/**
 * Orden de importancia cuando hay que echar mano de otra funcion: lo que mas dice de la frase
 * primero. Es el mismo criterio que usa `iconosParaHuecos` para el suelo de iconos.
 */
const ORDEN_FUNCIONES = ['sujeto', 'meta', 'contrario', 'opcion1', 'opcion2', 'opcion3'] as const;

export function emparejarIconos(ranuras: readonly JsonRecord[],
  porFuncion?: Readonly<Record<string, string>>): Record<string, string> {
  const iconos: Record<string, string> = {};
  if (!porFuncion) return iconos;
  // ── PRIMERA VUELTA: cada ranura con LO SUYO ────────────────────────────────────────────────
  const gastados = new Set<string>();
  const pendientes: string[] = [];
  for (const r of ranuras) {
    const clave = typeof r.bindingKey === 'string' ? r.bindingKey : '';
    if (!clave) continue;
    const nombre = porFuncion[String(r.funcion ?? '')] || porFuncion[String(r.respaldo ?? '')] || '';
    if (nombre) { iconos[clave] = nombre; gastados.add(nombre); }
    else pendientes.push(clave);
  }
  // ── SEGUNDA VUELTA, SOLO SI LA PLANTILLA SE QUEDA MUDA DEL TODO ────────────────────────────
  //
  // El director contesta mirando la frase, sin saber que plantilla tocara, y cada plantilla pide
  // funciones distintas. MEDIDO en una pasada real (22-10-2026), escena 0: R48 pide `opcion1..3`
  // y el director habia dado `sujeto: plug` y `meta: bot` -- dos iconos buenos, del tema --, asi
  // que las tres ranuras quedaron vacias y la plantilla pinto su ESTRELLA de siempre. Esa
  // estrella es justo el relleno decorativo que la regla de la tanda prohibe: vale para
  // cualquier guion y por eso no vale para ninguno.
  //
  // SOLO cuando NO entro ni un icono. Si la plantilla ya recibio el suyo, las demas ranuras se
  // quedan vacias como siempre: mover el icono de la `meta` al hueco del `contrario` afirmaria
  // algo que el director no dijo -- en R46, que la meta es la reaccion al estimulo --, y eso es
  // peor que una ranura lisa. Aqui no hay nada que contradecir: o entra un icono del tema, o
  // entra la estrella de todos los videos.
  if (pendientes.length && !gastados.size) {
    // Sin repetir: el director puede nombrar el MISMO icono en dos funciones ("plug" como sujeto
    // y como meta), y dos piezas iguales en la misma plantilla se leen como un error de montaje.
    const sobrantes = [...new Set(ORDEN_FUNCIONES
      .map(f => porFuncion[f])
      .filter((n): n is string => !!n && !gastados.has(n)))];
    for (const clave of pendientes) {
      const nombre = sobrantes.shift();
      if (!nombre) break;                          // sin iconos que repartir: ranura vacia, como antes
      iconos[clave] = nombre;
      gastados.add(nombre);
    }
  }
  return iconos;
}

export async function createTestConfig(library: Awaited<ReturnType<typeof resolveLibrary>>, templateId: string,
  configPath: string, resourceCodes: string[], tituloNarrado?: string,
  imagenesElegidas?: (string | null)[],
  /** Fase 4: ficheros traidos de fuera, ya descargados y validados, por ruta de hueco. */
  imagenesExternas?: { slot: string; file: string }[],
  /** Duracion real de la escena en segundos. Sin esto se renderizan 3s fijos. */
  duracionSegundos?: number,
  /**
   * Los rotulos que escribio el director para ESTA escena.
   *
   * Sin ellos sobrevivian los del preset, y eso se veia: una escena sobre ciclismo britanico
   * salia rotulada FIJO / MOVIL / SMARTPHONE porque la plantilla venia de un ejemplo sobre la
   * evolucion del telefono. Los del catalogo (`etiquetaDe`) solo cubren los huecos que se
   * llenan con una imagen local; el resto se quedaba con el texto de otro tema.
   */
  rotulos?: string[],
  /**
   * Los textos sueltos que algunas plantillas dibujan y que NADIE escribia: el pie de foto
   * (`caption`) y el credito de la imagen (`credit`). Medido: 29 de 49 escenas de un video real
   * mostraban el pie del preset -- "Color, textura y patrón.", "Tres hitos del proceso." --, y
   * P17 mostraba "Agua: Klaus Ohlenschläger · CC BY", el credito de una foto que no se usaba.
   */
  extras?: { caption?: string; credito?: string; creditoUrl?: string;
    /**
     * Los iconos del director, POR FUNCION (`sujeto`, `contrario`, `meta`, `opcion1..3`), no por
     * ranura: cuando el director responde todavia no se ha elegido plantilla. El emparejamiento
     * con las ranuras de ESTA plantilla se hace aqui abajo.
     */
    iconosPorFuncion?: Readonly<Record<string, string>> }) {
  // Se acota a lo que el indice dice soportar. Fuera de ahi no esta medido, asi que no se pide.
  const segundos = Number.isFinite(Number(duracionSegundos)) && Number(duracionSegundos) > 0
    ? Math.min(15, Math.max(1, Number(duracionSegundos))) : 3;
  const template = library.templates.find(item => item.id === templateId);
  if (!template?.implementation) throw new Error(`Plantilla ${templateId} no existe en el índice activo.`);
  const implementation = template.implementation;
  const packageRoot = path.resolve(library.templateRoot, implementation.package);
  if (!inside(library.templateRoot, packageRoot)) throw new Error(`Paquete de plantilla inseguro: ${templateId}`);
  const presetPath = path.resolve(library.templateRoot, implementation.preset);
  const preset = await readJson(presetPath);
  let config: JsonRecord;
  if (familiaDeMotor(implementation) === 'R') {
    const base = await readJson(path.join(packageRoot, 'config-marca-blanca.json'));
    const scene = structuredClone(preset.scenes?.[0]);
    if (!scene) throw new Error(`El preset ${templateId} no contiene escena.`);
    // R lee `duration`, no `end`. Su renderer lo valida (`!Number.isFinite(q.duration)` lanza)
    // y lo usa para normalizar la animacion.
    scene.duration = segundos;
    config = { ...base, scenes: [scene] };
    const code = resourceCodes[0];
    if (code && scene.images && Object.keys(scene.images).length) {
      const imageKey = Object.keys(scene.images)[0];
      const resolved = await resourcePathForCode(library, code, packageRoot);
      scene.images[imageKey] = resolved.relativePath;
    }
  } else {
    config = structuredClone(preset);
    // P lee `end`. Se escribe tambien `duration` por si el preset lo trae, para que no queden
    // dos fuentes de verdad contradiciendose dentro del mismo fichero.
    config.scenes = (preset.scenes || []).slice(0, 1).map((scene: JsonRecord) => ({
      ...scene, start: 0, end: segundos,
      ...(scene.duration === undefined ? {} : { duration: segundos }) }));
    delete config.audio;
    if (!config.scenes.length) throw new Error(`El preset ${templateId} no contiene escena.`);
    const scene = config.scenes[0];
    const referencedCodes = [...new Set([...(scene.images || []), ...(scene.supports || [])].filter((value: unknown): value is string => typeof value === 'string'))];
    for (const code of resourceCodes) {
      if (!referencedCodes.includes(code) || !config.assets?.[code]) continue;
      const resolved = await resourcePathForCode(library, code, packageRoot);
      config.assets[code] = resolved.relativePath;
    }
  }
  config.fps = 30;
  const scene = config.scenes[0];
  // EL TITULO SALE DE LA NARRACION CUANDO SE PASA. Sin esto, el preset impone el suyo y el clip
  // dice algo que no tiene que ver con lo que se oye -- que es justo lo que pasaba en el ensayo
  // de tres clips. El orden importa: la narracion gana al preset, y el preset al nombre.
  scene.title = tituloNarrado ? splitTitle(tituloNarrado)
    : Array.isArray(scene.title) && scene.title.length === 2 ? scene.title
    : splitTitle(String(scene.name || template.name));

  // ── LOS ROTULOS Y TEXTOS DE LA PLANTILLA, ESCRITOS PARA ESTA ESCENA ────────────────────
  //
  // Lo que se veia antes, en un video real:
  //
  //   texts: { 'EMPEZAR': 'ETIQUETA 1' }                      el marcador del preset, intacto
  //   labels: ['FIJO','MOVIL','SMARTPHONE','Hablar desde casa']   en una escena sobre CICLISMO
  //
  // El segundo caso es el peor: la plantilla P06 venia de un ejemplo sobre la evolucion del
  // telefono y conservaba sus rotulos, asi que el espectador leia palabras de otro tema encima
  // del video. `etiquetaDe` solo escribe los rotulos de los huecos que se llenan con una
  // imagen del catalogo; todo lo demas sobrevivia del preset.
  //
  // Los rotulos del director se colocan PRIMERO y por posicion; despues, el enlazador de
  // imagenes puede afinar el de su hueco. Los que sobran del preset se vacian en vez de
  // dejarlos: un rotulo en blanco no dice nada, pero uno equivocado dice algo falso.
  // ── NUNCA SE RECORTA UN ROTULO A MITAD DE FRASE ─────────────────────────────────────────
  //
  // Medido en un video real: el director escribia "Título de la hipótesis" y "Cubierta de
  // cierre" como elementos visibles, y al recortarlos a 14 caracteres salian en pantalla como
  // "Título de la" y "Cubierta de" -- frases rotas dentro de una pildora. Y el rotulo del
  // director lo pisaba despues la etiqueta de la imagen del catalogo ("MEMORIA" sobre un
  // archivador para una escena de refugio antisismico).
  //
  // Ahora los candidatos se ordenan -- rotulos del director, luego elementos esenciales, luego
  // detalles opcionales --, se prefieren los que CABEN enteros, y solo si faltan se acepta uno
  // acortado, sin dejar un conector colgando. Un rotulo en blanco sigue siendo mejor que uno
  // equivocado, pero uno completo es mejor que ambos.
  const candidatosRotulo = (rotulos || []).filter(t => typeof t === 'string' && t.trim());
  const campoLabelsBase = (Array.isArray((template as JsonRecord).editableFields)
    ? (template as JsonRecord).editableFields as JsonRecord[] : [])
    .find(c => c.path === 'labels');
  const elegirRotulos = (cantidad: number, tope: number): string[] => elegirRotulosPara(candidatosRotulo, cantidad, tope);
  if (Array.isArray(scene.labels) && scene.labels.length) {
    const tope = Number.isFinite(Number(campoLabelsBase?.maxCharsPerItem))
      ? Number(campoLabelsBase!.maxCharsPerItem) : 14;
    const elegidos = elegirRotulos(scene.labels.length, tope);
    scene.labels = (scene.labels as unknown[]).map((previo, i) =>
      elegidos[i] ?? (typeof previo === 'string' ? '' : previo));
  }
  // `texts` es un diccionario con el texto del preset como valor -- 'ETIQUETA 1', 'ETIQUETA 2' --
  // y la clave es el rotulo fijo de la plantilla. Se escribe por orden de clave, con mas margen
  // que un rotulo: va dentro de una caja, no de una pildora.
  if (scene.texts && typeof scene.texts === 'object' && !Array.isArray(scene.texts))
    rellenarTextosFijos(scene.texts as JsonRecord, candidatosRotulo);
  // ── PIE DE FOTO Y CREDITO: se escriben para ESTA escena, o se dejan en blanco ───────────
  //
  // Un pie en blanco no dice nada; uno del preset habla de otro tema. Y un credito del preset
  // atribuye una foto que no esta en pantalla, que ademas es una atribucion FALSA. Cuando hay
  // una imagen externa colocada, el orquestador manda su autor y licencia reales.
  if (typeof scene.caption === 'string') scene.caption = String(extras?.caption || '').trim();
  if (typeof scene.credit === 'string') scene.credit = String(extras?.credito || '').trim();
  if (typeof scene.creditUrl === 'string') scene.creditUrl = String(extras?.creditoUrl || '').trim();
  limpiarTextoDelEjemplo(scene, String(extras?.caption || '').trim());

  // ── RANURAS DE ICONO ───────────────────────────────────────────────────────────────────
  //
  // Las plantillas que no llevan fotografia dibujan geometria abstracta -- barras, discos,
  // tarjetas -- que sale IDENTICA hable el guion de lo que hable. El icono es lo unico que las
  // ata al tema. MEDIDO en un video real: 10 de 32 escenas fueron diagramas, descritos como
  // "genericos, no comunican nada".
  //
  // SE EMPAREJA AQUI, y no en el orquestador, porque aqui ya esta resuelta la plantilla: cuando
  // una escena se replanifica a otra (`nueva.id`), esta funcion se vuelve a llamar con la nueva
  // y el emparejamiento se rehace solo, sin que el orquestador tenga que acordarse.
  //
  // El `respaldo` es la segunda funcion que acepta la ranura: en R36 la unica ranura es la meta,
  // y si la frase no nombra ninguna vale el sujeto antes que dejarla vacia.
  const ranurasIcono: JsonRecord[] = Array.isArray((template as JsonRecord).iconSlots)
    ? (template as JsonRecord).iconSlots as JsonRecord[] : [];
  const iconos = emparejarIconos(ranurasIcono, extras?.iconosPorFuncion);
  // SIN ICONOS NO SE ESCRIBE EL CAMPO. Comprobado renderizando las quince con el motor real: sin
  // `icons` salen identicas al pixel a como salian antes de que existieran las ranuras.
  if (Object.keys(iconos).length) scene.icons = iconos;

  // ── LOS HUECOS DECLARADOS ──────────────────────────────────────────────────────────────
  //
  // `imageSlots` existe en el indice desde la instalacion -- 34 de 40 plantillas, 59 huecos --
  // y hasta ahora NADIE lo usaba: `createTestConfig` solo sustituia codigos que el preset ya
  // mencionaba, asi que la imagen elegida para la escena no entraba y quedaba la del preset.
  // Medido: una narracion sobre examenes salia ilustrada con AGUA/LUZ/SUELO sobre una plantula.
  const huecos: JsonRecord[] = Array.isArray((template as JsonRecord).imageSlots)
    ? (template as JsonRecord).imageSlots as JsonRecord[] : [];
  const colocadas: { slot: string; code: string }[] = [];
  const rechazadas: { slot: string; code: string; motivo: string }[] = [];
  const externas: { slot: string; file: string }[] = [];
  // LOS HUECOS QUE SE QUEDAN VACIOS son el parte de faltantes: es lo que la busqueda externa
  // tiene que salir a cubrir, y lo que hay que contarle al director.
  const vacios: JsonRecord[] = [];
  const campos: JsonRecord[] = Array.isArray((template as JsonRecord).editableFields)
    ? (template as JsonRecord).editableFields as JsonRecord[] : [];
  const esR = familiaDeMotor(implementation) === 'R';
  for (let i = 0; i < huecos.length && i < (imagenesElegidas?.length ?? 0); i++) {
    const ruta = typeof huecos[i].path === 'string' ? String(huecos[i].path) : '';
    const code = imagenesElegidas![i];
    // `null` = Jev dijo que ninguna imagen encaja con ESTE hueco. Se deja vacio a proposito:
    // es lo que lo convierte en un faltante con nombre para la busqueda externa.
    if (!code || !ruta || !library.assets.has(code)) continue;
    const resuelto = await resourcePathForCode(library, code, packageRoot);
    // LA PUERTA DEL `kind`. Un hueco `cutout` con una foto rectangular se ve como un error.
    if (!sirveParaElHueco(huecos[i], await esRecorteConAlfa(resuelto.file))) {
      rechazadas.push({ slot: ruta, code, motivo: 'el hueco pide ' + String(huecos[i].kind) + ' y el recurso no lo es' });
      continue;
    }
    // P guarda CODIGOS en la escena y la ruta en `config.assets`; R guarda la RUTA directa.
    const valor = esR ? resuelto.relativePath : code;
    if (!esR) config.assets = { ...(config.assets || {}), [code]: resuelto.relativePath };
    if (!fijarEnHueco(scene, ruta, valor)) continue;
    colocadas.push({ slot: ruta, code });
    // Y SU ROTULO, si la plantilla declara `labels` como editable. El indice los separa en
    // `imageSlots` y `editableFields`, pero para quien mira el video son la misma cosa: la
    // imagen i va rotulada por labels[i]. Solo se escribe donde ya habia rotulo.
    const campoLabels = campos.find(c => c.path === 'labels' && c.type === 'string[]');
    if (campoLabels && Array.isArray(scene.labels) && i < scene.labels.length) {
      const tope = Number.isFinite(Number(campoLabels.maxCharsPerItem))
        ? Number(campoLabels.maxCharsPerItem) : 14;
      const texto = etiquetaDe(library.assets.get(code) as unknown as JsonRecord, tope);
      // Solo rellena un hueco: nunca pisa el rotulo que escribio el director para esa escena.
      if (texto && !String(scene.labels[i] || '').trim()) scene.labels[i] = texto;
    }
  }

  // ── FASE 4: LO QUE VINO DE FUERA ─────────────────────────────────────────────────────────
  //
  // Va DESPUES de las locales y solo a huecos que siguen vacios: el catalogo tiene preferencia
  // siempre. Estas imagenes no estan en `library.assets` -- no son del catalogo -- asi que se
  // colocan por RUTA, copiadas dentro del paquete para que el motor las encuentre.
  for (const externa of imagenesExternas || []) {
    const h = huecos.find(x => String(x.path) === externa.slot);
    if (!h || colocadas.some(c => c.slot === externa.slot)) continue;
    // YA NO SE VETA LA FOTO CON FONDO EN UN HUECO `cutout`. El veto dejaba esos huecos sin
    // llenar y, con ellos, el personaje anime del preset en pantalla. El usuario lo dijo
    // expresamente: "no me importa que las imagenes que buscas en internet tengan fondo". Los
    // huecos cutout declaran solo `contain`, asi que la foto cabe entera dentro del marco.
    const destino = path.join(packageRoot, 'externas', path.basename(externa.file));
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.copyFile(externa.file, destino);
    const rel = path.relative(packageRoot, destino).split(path.sep).join('/');
    const codigoExterno = 'ext-' + path.basename(externa.file, path.extname(externa.file)).slice(0, 12);
    const valorExterno = esR ? rel : codigoExterno;
    if (!esR) config.assets = { ...(config.assets || {}), [codigoExterno]: rel };
    if (fijarEnHueco(scene, externa.slot, valorExterno)) {
      colocadas.push({ slot: externa.slot, code: codigoExterno });
      externas.push({ slot: externa.slot, file: destino });
    }
  }

  for (let i = 0; i < huecos.length; i++) {
    const ruta = typeof huecos[i].path === 'string' ? String(huecos[i].path) : '';
    if (!colocadas.some(c => c.slot === ruta)) {
      vacios.push({ slot: ruta, role: huecos[i].role, kind: huecos[i].kind,
        required: !!huecos[i].required, fitModes: huecos[i].fitModes || null });
    }
  }

  // ── LOS HUECOS QUE SIGUEN VACIOS NO CONSERVAN LA IMAGEN DEL EJEMPLO ──────────────────────
  //
  // Solo cuando quien llama pidio elegir imagenes (`imagenesElegidas` viene, aunque sea con
  // todo null): el ensayo de demostracion de las plantillas SI quiere ver sus imagenes de
  // ejemplo, y ahi no se toca. La lista `vacios` se queda tal cual, porque es lo que dispara
  // la busqueda externa; esto solo decide como se PINTA lo que no se encontro.
  // ── Y SI NO HAY FOTO, UN ICONO ANTES QUE UN AGUJERO ─────────────────────────────────────
  //
  // Hasta ahora un hueco sin foto se llenaba con `_vacio.png` y en pantalla quedaba una tarjeta
  // vacia. MEDIDO en dos pasadas reales: 8 de 26 escenas marcadas `foto` acabaron asi en una, y
  // 7 de 22 en otra. Es el peor resultado posible: ni foto ni dibujo.
  //
  // Estas plantillas no declaran ranuras de icono -- ahi quien habla del tema es la foto --, asi
  // que se usan los del director por orden de importancia (`sujeto` primero). El icono se escribe
  // como IMAGEN y entra por el mismo camino que la foto, asi que no hay que tocar ningun motor.
  //
  // Si no hay icono, o la biblioteca no trae el catalogo, se vuelve al PNG transparente: esto
  // AÑADE una salida, no sustituye a la que habia.
  const iconosEnHuecos: { slot: string; icono: string }[] = [];
  if (imagenesElegidas !== undefined && vacios.length) {
    const nombres = iconosParaHuecos(vacios.length, extras?.iconosPorFuncion);
    const blanco = path.join(packageRoot, 'externas', '_vacio.png');
    await fs.mkdir(path.dirname(blanco), { recursive: true });
    await fs.writeFile(blanco, pngTransparente());
    const relBlanco = path.relative(packageRoot, blanco).split(path.sep).join('/');
    if (!esR) config.assets = { ...(config.assets || {}), _vacio: relBlanco };
    for (let i = 0; i < vacios.length; i++) {
      const v = vacios[i];
      if (!v.slot) continue;
      const nombre = nombres[i];
      if (nombre) {
        const fichero = path.join(packageRoot, 'externas', 'icono-' + nombre + '.png');
        if (await escribirIconoPng({ templateRoot: library.templateRoot, destino: fichero, nombre })) {
          const rel = path.relative(packageRoot, fichero).split(path.sep).join('/');
          const codigo = 'icono-' + nombre;
          if (!esR) config.assets = { ...(config.assets || {}), [codigo]: rel };
          if (fijarEnHueco(scene, String(v.slot), esR ? rel : codigo)) {
            // `contain` para que el icono se vea ENTERO: con `cover` un hueco alargado le corta
            // los lados, y medio icono no se reconoce.
            if (scene.fit && typeof scene.fit === 'object') (scene.fit as JsonRecord)[String(v.slot).split('.').pop()!] = 'contain';
            iconosEnHuecos.push({ slot: String(v.slot), icono: nombre });
            continue;
          }
        }
      }
      fijarEnHueco(scene, String(v.slot), esR ? relBlanco : '_vacio');
    }
  }

  const sourceCodes = [...new Set([...resourceCodes, ...colocadas.map(c => c.code)])]
    .filter(code => library.assets.has(code));
  const usedAssets: Asset[] = [];
  for (const code of sourceCodes) {
    const asset = library.assets.get(code)!;
    const inScene = (scene.images || []).includes?.(code) || Object.values(scene.images || {}).some(value => value === code);
    const inSupport = (scene.supports || []).includes?.(code);
    const inPackageMap = config.assets?.[code] && String(config.assets[code]).includes('resources-');
    if (inScene || inSupport || inPackageMap || familiaDeMotor(implementation) === 'R' && usedAssets.length === 0)
      usedAssets.push(asset);
  }
  await writeJson(configPath, config);
  return { template, implementation, packageRoot, configPath, config, usedAssets, colocadas, rechazadas, externas, vacios,
    huecos: huecos.length, iconos, ranurasIcono: ranurasIcono.length,
    // Que huecos de FOTO acabaron con un icono en vez de vacios: es la medida de cuanto trabaja
    // este suelo, y lo que hay que mirar para saber si la busqueda esta fallando demasiado.
    iconosEnHuecos };
}

export async function renderOne(library: Awaited<ReturnType<typeof resolveLibrary>>, configInfo: Awaited<ReturnType<typeof createTestConfig>>,
  outputPath: string, previewPath: string, progress?: (message: string) => void) {
  const { renderer } = configInfo.implementation;
  const rendererPath = path.resolve(library.templateRoot, renderer);
  if (!inside(library.templateRoot, rendererPath)) throw new Error('La ruta del renderer sale de la biblioteca.');
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1',
    PATH: `${path.dirname(library.ffmpegPath)}${path.delimiter}${process.env.PATH || ''}` };
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  progress?.('Canvas prepara la escena');
  const render = await runCommand(process.execPath, [rendererPath, configInfo.configPath, 'video', outputPath], configInfo.packageRoot, env);
  const outputStat = await fs.stat(outputPath);
  if (outputStat.size < 1024) throw new Error(`El motor ${configInfo.template.id} produjo un archivo vacío.`);
  progress?.('Canvas valida el video');
  const validationStarted = performance.now();
  await runCommand(library.ffmpegPath, ['-v', 'error', '-i', outputPath, '-f', 'null', '-'], configInfo.packageRoot, env);
  const validationMs = Math.round(performance.now() - validationStarted);
  const previewStarted = performance.now();
  // EL INSTANTE DE LA MINIATURA ERA FIJO -- `-ss 2.35` -- Y TUMBABA LAS ESCENAS CORTAS.
  //
  // Medido en una tirada real: 11 de 32 escenas quedaron como RENDER_FAILED con
  // "Non full-range YUV / ff_frame_thread_encoder_init failed". El video estaba BIEN; lo que
  // fallaba era buscar el segundo 2,35 en un clip de 1,33s, donde no hay fotograma. Y el fallo
  // de la miniatura tumbaba la escena entera.
  //
  // Es la misma suposicion de "todo dura 3 segundos" que tenia parado el canal, escondida en
  // otro sitio. Ahora se busca una fraccion de la duracion REAL.
  const segundosClip = Number(configInfo.config?.scenes?.[0]?.duration)
    || Number(configInfo.config?.scenes?.[0]?.end) || 3;
  const instante = Math.max(0.1, Math.min(segundosClip - 0.1, segundosClip * 0.78));
  await runCommand(library.ffmpegPath, ['-v', 'error', '-y', '-ss', instante.toFixed(2), '-i', outputPath,
    '-frames:v', '1', '-q:v', '2', previewPath], configInfo.packageRoot, env);
  const previewMs = Math.round(performance.now() - previewStarted);
  return { renderMs: render.durationMs, validationMs, previewMs, outputHash: await hashFile(outputPath) };
}

export async function buildSequence(library: Awaited<ReturnType<typeof resolveLibrary>>, clipPaths: string[],
  output: string, audio?: { file: string; seconds: number }) {
  // ANTES EXIGIA EXACTAMENTE TRES. Era el tope del ensayo fijo, no una propiedad del montaje:
  // el filtro `concat` acepta cualquier n, asi que el 3 solo impedia montar peliculas de otra
  // longitud. Ahora el numero sale de los clips que lleguen.
  if (clipPaths.length < 1) throw new Error('La secuencia necesita al menos un clip.');
  const args = ['-v', 'error', '-y'];
  for (const file of clipPaths) args.push('-i', file);
  if (audio) args.push('-i', audio.file);
  const cadena = clipPaths.map((_, i) => `[${i}:v]`).join('');
  args.push('-filter_complex', `${cadena}concat=n=${clipPaths.length}:v=1:a=0[v]`, '-map', '[v]');
  // EL AUDIO ENTRA COMO PISTA APARTE, no por el concat: los clips del motor NO tienen audio, y
  // meterlos en un concat con a=1 obligaria a fabricar silencio por clip. La narracion es una
  // sola pista continua que se mapea sobre el video ya concatenado.
  if (audio) {
    args.push('-map', `${clipPaths.length}:a`, '-c:a', 'aac', '-b:a', '192k',
      // `-t` y no `-shortest`: la duracion la mandan los clips, no el audio. Si la narracion es
      // mas larga, se corta; si es mas corta, el video no se acorta por ella.
      '-t', String(audio.seconds));
  } else args.push('-an');
  args.push('-c:v', 'libx264', '-threads', '4', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', output);
  const env = { ...process.env, PATH: `${path.dirname(library.ffmpegPath)}${path.delimiter}${process.env.PATH || ''}` };
  const result = await runCommand(library.ffmpegPath, args, path.dirname(output), env);
  const validationStarted = performance.now();
  await runCommand(library.ffmpegPath, ['-v', 'error', '-i', output, '-f', 'null', '-'], path.dirname(output), env);
  return { durationMs: result.durationMs, validationMs: Math.round(performance.now() - validationStarted) };
}

function demoFixtures() {
  return [
    { id: 'clip-01', narration: 'Para crecer, todo se conecta.', templateId: 'P01', resourceCodes: ['H061', 'H066', 'S036', 'H070'] },
    { id: 'clip-02', narration: 'El blanco de la crítica a la inteligencia artificial.', templateId: 'P17', resourceCodes: [] },
    { id: 'clip-03', narration: 'Tu idea principal, explicada visualmente.', templateId: 'R01', resourceCodes: ['H002'] },
  ];
}

export async function runVisualsDemo(userDataPath: string, onProgress?: Progress): Promise<VisualsDemoResult> {
  const totalStarted = performance.now();
  const stages: Record<string, number | null> = { selectionMs: 0, modelMs: null, searchMs: null, downloadMs: null,
    preparationMs: 0, previewMs: 0, renderMs: 0, validationMs: 0, saveMs: 0, cacheRepeatMs: null };
  let projectPath = '';
  try {
    const selectionStarted = performance.now();
    const library = await resolveLibrary(userDataPath);
    const fixtures = demoFixtures();
    stages.selectionMs = Math.round(performance.now() - selectionStarted);
    const projectId = `ensayo-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
    projectPath = path.join(library.libraryRoot, 'test-projects', projectId);
    const clipsDir = path.join(projectPath, 'clips');
    const scenesDir = path.join(projectPath, 'scenes');
    const previewsDir = path.join(projectPath, 'previews');
    await Promise.all([fs.mkdir(clipsDir, { recursive: true }), fs.mkdir(scenesDir, { recursive: true }), fs.mkdir(previewsDir, { recursive: true })]);
    const scenes: VisualsDemoScene[] = [];
    const clipData: JsonRecord[] = [];
    for (let index = 0; index < fixtures.length; index++) {
      const fixture = fixtures[index];
      const preparationStarted = performance.now();
      const configPath = path.join(scenesDir, `${fixture.id}.json`);
      const configInfo = await createTestConfig(library, fixture.templateId, configPath, fixture.resourceCodes);
      stages.preparationMs = (stages.preparationMs || 0) + Math.round(performance.now() - preparationStarted);
      const clipPath = path.join(clipsDir, `${fixture.id}.mp4`);
      const previewPath = path.join(previewsDir, `${fixture.id}.jpg`);
      onProgress?.({ stage: 'render', message: `Render Canvas ${index + 1}/3 · ${fixture.templateId}`, current: index, total: fixtures.length });
      const run = await renderOne(library, configInfo, clipPath, previewPath,
        message => onProgress?.({ stage: 'render', message: `${fixture.templateId}: ${message}`, current: index + 0.5, total: fixtures.length }));
      stages.renderMs = (stages.renderMs || 0) + run.renderMs;
      stages.previewMs = (stages.previewMs || 0) + run.previewMs;
      stages.validationMs = (stages.validationMs || 0) + run.validationMs;
      const resourceIds = configInfo.usedAssets.map(asset => asset.assetId);
      const scene: VisualsDemoScene = { id: fixture.id, narration: fixture.narration, templateId: fixture.templateId,
        resourceIds, title: configInfo.config.scenes[0].title, clipPath, previewPath,
        durationSeconds: 3, renderMs: run.renderMs };
      scenes.push(scene);
      clipData.push({ ...scene, configPath, packageRoot: configInfo.packageRoot, renderer: configInfo.implementation.renderer,
        selectionOrigin: 'simulated-fixture', resourceCodes: fixture.resourceCodes, outputHash: run.outputHash,
        sceneConfig: configInfo.config });
    }
    const sequencePath = path.join(projectPath, 'sequence-3-clips.mp4');
    onProgress?.({ stage: 'sequence', message: 'Validando y uniendo la secuencia de tres clips.', current: 0, total: 1 });
    const sequence = await buildSequence(library, scenes.map(scene => scene.clipPath), sequencePath);
    const sequenceMs = sequence.durationMs;
    stages.validationMs = (stages.validationMs || 0) + sequence.validationMs;
    const repeatStarted = performance.now();
    const first = clipData[0];
    const repeatInfo = await createTestConfig(library, first.templateId, first.configPath, first.resourceCodes);
    await renderOne(library, repeatInfo, first.clipPath, first.previewPath);
    stages.cacheRepeatMs = Math.round(performance.now() - repeatStarted);
    const beforeHashes = new Map<string, string>();
    for (const scene of scenes.filter(item => item.id !== 'clip-02')) beforeHashes.set(scene.id, await hashFile(scene.clipPath));
    const editable = clipData.find(item => item.id === 'clip-02')!;
    const editedTitle = ['El foco', 'de la crítica.'];
    const editedConfig = await readJson(editable.configPath);
    editedConfig.scenes[0].title = editedTitle;
    await writeJson(editable.configPath, editedConfig);
    const editStarted = performance.now();
    const editInfo = await createTestConfig(library, editable.templateId, editable.configPath, editable.resourceCodes);
    editInfo.config.scenes[0].title = editedTitle;
    await writeJson(editable.configPath, editInfo.config);
    await renderOne(library, editInfo, editable.clipPath, editable.previewPath);
    const otherClipsUnchanged = await Promise.all([...beforeHashes].map(async ([id, hash]) =>
      (await hashFile(scenes.find(scene => scene.id === id)!.clipPath)) === hash)).then(values => values.every(Boolean));
    if (!otherClipsUnchanged) throw new Error('La edición localizada alteró otro clip.');
    const finalScenes = scenes.map(scene => scene.id === 'clip-02' ? { ...scene, title: editedTitle,
      renderMs: Math.round(performance.now() - editStarted) } : scene);
    const sequenceSceneIds = ['clip-01', 'clip-02', 'clip-03'];
    const updatedSequence = await buildSequence(library, finalScenes.filter(scene => sequenceSceneIds.includes(scene.id)).map(scene => scene.clipPath), sequencePath);
    const manifest = { schemaVersion: 1, projectId, createdAt: new Date().toISOString(), testType: 'simulated-provider-real-canvas',
      source: { script: fixtures.map(item => item.narration).join(' '), segments: fixtures.map((item, index) => ({
        id: item.id, text: item.narration, start: index * 3, end: (index + 1) * 3, duration: 3,
        format: '9:16', contextBefore: index ? [fixtures[index - 1].narration] : [],
        contextAfter: index < fixtures.length - 1 ? [fixtures[index + 1].narration] : [],
      })) }, scenes: clipData.map(item => ({ id: item.id, narration: item.narration, templateId: item.templateId,
        resourceIds: item.resourceIds, resourceCodes: item.resourceCodes, title: item.id === 'clip-02' ? editedTitle : item.title,
        configPath: item.configPath, clipPath: item.clipPath, previewPath: item.previewPath,
        renderer: item.renderer, selectionOrigin: item.selectionOrigin, durationSeconds: 3 })),
      sequencePath, sequenceSceneIds, metrics: { ...stages, sequenceMs: sequenceMs + updatedSequence.durationMs,
        validationMs: (stages.validationMs || 0) + updatedSequence.validationMs, totalMs: Math.round(performance.now() - totalStarted), otherClipsUnchanged,
        providerCalls: 0, externalSearches: 0, downloads: 0, cacheNote: 'Repetición local de motor y assets; no representa caché de búsqueda externa.' } };
    const saveStarted = performance.now();
    await writeJson(path.join(projectPath, 'visuals-project.json'), manifest);
    await writeJson(path.join(library.libraryRoot, 'test-projects', 'latest-test.json'), { projectId, relativePath: path.relative(library.libraryRoot, projectPath).replace(/\\/g, '/') });
    stages.saveMs = Math.round(performance.now() - saveStarted);
    manifest.metrics = { ...manifest.metrics, ...stages, totalMs: Math.round(performance.now() - totalStarted) };
    await writeJson(path.join(projectPath, 'visuals-project.json'), manifest);
    const reopened = await getVisualsDemoState(userDataPath);
    if (!reopened?.scenes?.length || reopened.scenes.length !== 3) throw new Error('No se pudo reabrir el ensayo guardado.');
    onProgress?.({ stage: 'complete', message: 'Ensayo guardado y reabierto desde la biblioteca persistente.', current: 3, total: 3 });
    return { success: true, simulated: true, projectPath, sequencePath, scenes: finalScenes,
      stages: { ...stages, sequenceMs, editMs: manifest.metrics.totalMs, totalMs: Math.round(performance.now() - totalStarted) },
      totalMs: Math.round(performance.now() - totalStarted) };
  } catch (error: any) {
    return { success: false, simulated: true, projectPath: projectPath || undefined,
      error: String(error?.message || error), code: typeof error?.code === 'string' ? error.code : 'VISUALS_DEMO_FAILED' };
  }
}

export async function getVisualsDemoState(userDataPath: string): Promise<JsonRecord | null> {
  const libraryRoot = path.join(userDataPath, 'visuals-library');
  const pointer = await readJson(path.join(libraryRoot, 'test-projects', 'latest-test.json')).catch(() => null);
  if (typeof pointer?.relativePath !== 'string') return null;
  const projectPath = path.resolve(libraryRoot, pointer.relativePath);
  if (!inside(path.join(libraryRoot, 'test-projects'), projectPath)) throw new Error('El ensayo guardado tiene una ruta insegura.');
  const manifest = await readJson(path.join(projectPath, 'visuals-project.json')).catch(() => null);
  if (!manifest || !Array.isArray(manifest.scenes)) return null;
  const legacyProjectPath = path.join(path.dirname(userDataPath), 'Electron', 'visuals-library', 'test-projects', path.basename(projectPath));
  const resolveProjectFile = (value: unknown): string | null => {
    if (typeof value !== 'string' || !value) return null;
    const current = path.isAbsolute(value) ? path.resolve(value) : path.resolve(projectPath, value);
    if (inside(projectPath, current)) return current;
    const legacy = path.resolve(value);
    if (!inside(legacyProjectPath, legacy)) return null;
    const migrated = path.resolve(projectPath, path.relative(legacyProjectPath, legacy));
    return inside(projectPath, migrated) ? migrated : null;
  };
  const sequencePath = manifest.sequencePath ? resolveProjectFile(manifest.sequencePath) : null;
  if (manifest.sequencePath && (!sequencePath || !(await fs.stat(sequencePath).catch(() => null))?.isFile())) return null;
  const scenes = [];
  for (const scene of manifest.scenes) {
    const clipPath = resolveProjectFile(scene.clipPath);
    const configPath = resolveProjectFile(scene.configPath);
    const previewPath = resolveProjectFile(scene.previewPath);
    if (!clipPath || !configPath || !previewPath ||
        !(await fs.stat(clipPath).catch(() => null))?.isFile() ||
        !(await fs.stat(configPath).catch(() => null))?.isFile() ||
        !(await fs.stat(previewPath).catch(() => null))?.isFile()) return null;
    scenes.push({ ...scene, clipPath, configPath, previewPath });
  }
  return { ...manifest, projectPath, sequencePath: sequencePath || manifest.sequencePath || null, scenes };
}

export async function editVisualsDemoText(userDataPath: string, sceneId: string, text: string): Promise<JsonRecord> {
  const current = await getVisualsDemoState(userDataPath);
  if (!current) throw Object.assign(new Error('No hay un ensayo guardado para editar.'), { code: 'VISUALS_DEMO_NOT_FOUND' });
  const scene = current.scenes.find((item: JsonRecord) => item.id === sceneId);
  if (!scene) throw new Error('No se encontró el clip seleccionado en el ensayo.');
  const beforeHashes = new Map<string, string>();
  for (const other of current.scenes.filter((item: JsonRecord) => item.id !== sceneId)) beforeHashes.set(other.id, await hashFile(other.clipPath));
  const config = await readJson(scene.configPath);
  const title = splitTitle(text);
  config.scenes[0].title = title;
  await writeJson(scene.configPath, config);
  const library = await resolveLibrary(userDataPath);
  const template = library.templates.find(item => item.id === scene.templateId);
  if (!template?.implementation) throw new Error('La plantilla guardada ya no está en la biblioteca activa.');
  const packageRoot = path.resolve(library.templateRoot, template.implementation.package);
  // Reedicion de texto: la escena ya tiene sus imagenes colocadas en el config guardado, asi
  // que aqui no se vuelve a enlazar nada. `colocadas` va vacio porque esta pasada no coloca.
  const configInfo = { template, implementation: template.implementation, packageRoot, configPath: scene.configPath, config,
    usedAssets: [] as Asset[], colocadas: [] as { slot: string; code: string }[],
    rechazadas: [] as { slot: string; code: string; motivo: string }[],
    externas: [] as { slot: string; file: string }[],
    // Los iconos ya estan escritos en el config guardado: esta pasada solo reedita texto y no
    // los vuelve a emparejar, igual que no vuelve a enlazar las imagenes.
    vacios: [] as JsonRecord[], huecos: 0, iconos: {} as Record<string, string>, ranurasIcono: 0,
    iconosEnHuecos: [] as { slot: string; icono: string }[] };
  const edited = await renderOne(library, configInfo, scene.clipPath, scene.previewPath);
  const otherClipsUnchanged = await Promise.all([...beforeHashes].map(async ([id, hash]) => {
    const other = current.scenes.find((item: JsonRecord) => item.id === id);
    return !!other && (await hashFile(other.clipPath)) === hash;
  })).then(values => values.every(Boolean));
  if (!otherClipsUnchanged) throw new Error('La edición localizada modificó clips intactos.');
  const manifest = await readJson(path.join(current.projectPath, 'visuals-project.json'));
  manifest.scenes = manifest.scenes.map((item: JsonRecord) => item.id === sceneId ? { ...item, title, outputHash: edited.outputHash } : item);
  const sequence = Array.isArray(manifest.sequenceSceneIds) && manifest.sequenceSceneIds.includes(sceneId)
    ? await buildSequence(library, manifest.scenes.filter((item: JsonRecord) => manifest.sequenceSceneIds.includes(item.id)).map((item: JsonRecord) => item.clipPath), manifest.sequencePath)
    : null;
  manifest.lastLocalizedEdit = { sceneId, title, editedAt: new Date().toISOString(), renderMs: edited.renderMs,
    sequenceMs: sequence?.durationMs ?? null, sequenceValidationMs: sequence?.validationMs ?? null, otherClipsUnchanged };
  if (sequence) {
    manifest.metrics.sequenceMs = (Number(manifest.metrics.sequenceMs) || 0) + sequence.durationMs;
    manifest.metrics.validationMs = (Number(manifest.metrics.validationMs) || 0) + sequence.validationMs;
  }
  await writeJson(path.join(current.projectPath, 'visuals-project.json'), manifest);
  return { success: true, sceneId, title, clipPath: scene.clipPath, renderMs: edited.renderMs, otherClipsUnchanged };
}
