import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { resolveOutputFormat } from '../../shared/build-plan';
import type { DirectorInput } from '../../shared/director';
import type { DirectorProviderId } from '../../shared/director-provider';
import type { VisualsAutomaticResult, VisualsProgress } from '../../shared/visuals';
import type { SiwcRuntime } from '../siwc/runtime';
import { loadLocalCandidates, shortlistLocalCandidates, type LocalCandidate } from './local-catalog.ts'
import { sceneIdFrom } from '../../shared/local-mix';
import { resolveLibrary, createTestConfig, renderOne } from './demo';
import { cubrirHuecosFuera } from './buscar-externo';
import { comprobarVerificacion, cubrirHuecosVerificados, dependenciasProduccion, necesidadDeHueco, ordenarObtenidas, resolverImagenesDeEscena,
  verificarDelCatalogo, type EscenaParaImagenes } from './imagenes-escena';
import { conConcurrencia, topeConfigurado } from './concurrencia';
import type { VerificacionImagenesInput, VerificacionImagenesResult } from '../../shared/image-verification';
import { normalizarVerificadorFotos } from '../../shared/image-verification';
import { sha256 } from '../build/media';
import type { JevClient } from './jev';
import { estiloDeVisuales, renderTablero, partirFrase, datoDe, iconoParaPieza, nombresDeIconos, UMBRAL_FOTO_TABLERO, type PiezaTablero } from './tablero';
import { resolverImagen } from './resolver-imagenes';

type JsonRecord = Record<string, any>;
type Progress = (progress: VisualsProgress) => void;

const readJson = async (file: string): Promise<JsonRecord> => JSON.parse(await fs.readFile(file, 'utf8'));
const writeJson = async (file: string, value: unknown) => {
  const temp = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(temp, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(temp, file);
};
const safeProjectState = (value: JsonRecord) => value && typeof value === 'object' && !Array.isArray(value);

function normalizeSegments(state: JsonRecord) {
  const source = Array.isArray(state.localMixScenes) && state.localMixScenes.length ? state.localMixScenes
    : Array.isArray(state.newAudioSegments) && state.newAudioSegments.length
      ? state.newAudioSegments : state.transcriptSegments;
  if (!Array.isArray(source) || !source.length) throw Object.assign(new Error('El proyecto activo no tiene segmentos temporizados para Visuales.'), { code: 'SEGMENTS_MISSING' });
  const seen = new Set<string>();
  const segments = source.map((item: JsonRecord, index: number) => {
    const start = Number(item.start ?? item.startSeconds);
    const propio = Number(item.end ?? item.endSeconds ?? (start + Number(item.durationSeconds || item.duration)));
    // LA ESCENA LLEGA HASTA DONDE EMPIEZA LA SIGUIENTE, igual que en el mezclador.
    //
    // Whisper entrega FRASES y entre frase y frase hay silencio, pero un video no puede tener
    // agujeros. Si aqui se renderiza la duracion de la frase y alli se monta la duracion
    // estirada, el clip sale mas corto que su hueco. Medido en un proyecto de 4,9 minutos: 22
    // escenas sin cubrir -- 21 cortas por uno a tres cuadros de puro redondeo, y una corta por
    // 171 de 201, que era una pausa de 5,68s en la narracion.
    //
    // Durante el silencio se queda en pantalla lo que ya estaba, que es lo que haria cualquier
    // montador. La ultima escena conserva su propio final.
    const siguiente = source[index + 1] as JsonRecord | undefined;
    const inicioSiguiente = siguiente ? Number(siguiente.start ?? siguiente.startSeconds) : NaN;
    const end = Number.isFinite(inicioSiguiente) && inicioSiguiente > start ? inicioSiguiente : propio;
    const text = typeof item.text === 'string' ? item.text.trim() : typeof item.narration === 'string' ? item.narration.trim() : '';
    if (!Number.isFinite(start) || start < 0 || !Number.isFinite(end) || end <= start || !text)
      throw Object.assign(new Error(`El segmento ${index + 1} no tiene narración, inicio y fin válidos.`), { code: 'SEGMENT_INVALID' });
    // UNA SOLA REGLA, COMPARTIDA CON EL MEZCLADOR. Ver `sceneIdFrom` en shared/local-mix.
    const id = sceneIdFrom(item, index);
    if (seen.has(id)) throw Object.assign(new Error(`El segmento repite el ID ${id}.`), { code: 'SEGMENT_ID_DUPLICATE' });
    seen.add(id);
    return { id, text, start, end, duration: end - start, format: item.format || state.aspectRatio || '9:16' };
  });
  return segments;
}

/** Techo absoluto para la respuesta del director, sea cual sea el proveedor. */
const TOPE_DIRECTOR_MS = 20 * 60_000;

/**
 * LAS PLANTILLAS QUE AUN NO ROMPEN LA VARIEDAD DEL VIDEO.
 *
 * Jev decide cada escena con una pregunta independiente, asi que se queda con la plantilla cuya
 * descripcion le parece mas adecuada -- y tiene favoritas. MEDIDO en un montaje de 49 escenas con
 * 40 plantillas disponibles: 15 distintas, una de ellas ONCE veces, y la misma tres seguidas dos
 * veces. Añadir plantillas al catalogo no lo arregla: las favoritas seguirian ganando.
 *
 * Se quitan dos cosas: las que salieron en las ultimas `recientes` escenas, y las que ya llegaron
 * al tope del video. El tope escala con el montaje -- dos veces lo que tocaria si se repartieran
 * por igual, y nunca menos de dos -- y se calcula sobre el conjunto entre el que SE ELIGE, no
 * sobre el catalogo entero: cuando solo caben las que se sostienen sin foto, el reparto justo es
 * entre esas.
 *
 * DEVUELVE VACIO cuando no queda ninguna, y eso es a proposito: cada sitio decide su salvaguarda.
 * La de los dos de aqui es la misma -- se dan todas --, porque una estructura repetida es mejor
 * que ninguna; pero quien llame tiene que decirlo, no heredarlo por accidente.
 *
 * ESTA FUNCION EXISTE PORQUE FALTABA EN UN SITIO. La eleccion inicial la hacia y la re-eleccion
 * por falta de imagenes no, asi que esa segunda puerta dejaba pasar lo que la primera frenaba:
 * MEDIDO el 23-10-2026, R46 salio siete veces en 21 escenas -- dos por la eleccion inicial, que
 * era EXACTAMENTE su tope, y cinco por la re-eleccion, sin control. Compartir el codigo es lo que
 * evita que vuelvan a separarse.
 */
/**
 * CUANTAS VECES SE LE CONSIENTE A UNA PLANTILLA SALIR EN EL MISMO VIDEO.
 *
 * REGLA DE JOHN (03-11-2026): «si tiene suficientes plantillas podría siempre coger plantillas
 * variadas; en caso de que el video sea largo, si puede empezar a repetir».
 *
 * Antes era `max(2, ceil(escenas / candidatas * 2))`, y con 30 escenas y 111 candidatas eso
 * calcula 1 y el suelo lo sube a 2. El suelo estaba para el caso contrario -- pocas plantillas --,
 * pero con poco material la division YA da 2 o 3 por si sola, asi que no hacia falta: lo unico
 * que hacia era doblar plantillas cuando sobraban. MEDIDO en el video de 30 escenas: 22 distintas
 * con 8 reusos, teniendo 111 candidatas por escena.
 *
 * Sin el suelo ni el x2 la regla dice lo que John pedia:
 *
 *      30 escenas · 111 candidatas  ->  1    no repite ninguna
 *     100 escenas · 111 candidatas  ->  1    sigue sin repetir
 *      30 escenas ·  20 candidatas  ->  2    empieza a repetir
 *     300 escenas · 111 candidatas  ->  3
 *
 * EL DENOMINADOR ES EL CATALOGO, NO EL CONJUNTO DEL QUE SE ELIGE AHORA. La re-eleccion lo
 * calculaba sobre sus `aprovechan` -- 5 plantillas --, y `ceil(30/5*2)` da 12: el tope se
 * inflaba y dejaba de valer. Es el fallo por el que R47 salio TRES veces en el video del
 * 03-11-2026 teniendo el tope en 2.
 */
export const topeDeReuso = (escenasDelVideo: number, candidatasDelCatalogo: number): number =>
  Math.max(1, Math.ceil(escenasDelVideo / Math.max(1, candidatasDelCatalogo)));

export function plantillasFrescas<T extends { id?: unknown }>(
  candidatas: T[], recientes: Set<string>, uso: Map<string, number>, tope: number,
): T[] {
  return candidatas.filter(c =>
    !recientes.has(String(c.id)) && (uso.get(String(c.id)) || 0) < tope);
}

/**
 * CUANTAS ESCENAS SEGUIDAS NO PUEDE REPETIRSE UNA PLANTILLA.
 *
 * Cinco, y la cifra esta medida: sobre 6 actas reales (147 escenas), con el tope en 1 y la
 * salvaguarda puesta, pasar de 3 a 5 sube las plantillas distintas del 92 % al 93 % sin coste.
 * Ampliarla MAS si cuesta, y era lo que yo daba por gratis: a 8 escenas las estructuras mal
 * valoradas pasan de 1 a 5, y a 12 a 8. La ventana se queda corta a proposito.
 */
const VENTANA_SIN_REPETIR = 5;

/**
 * CUANDO SE LE CONSIENTE REPETIR AUNQUE HAYA FRESCAS: LA SALVAGUARDA.
 *
 * Prohibir el segundo uso a secas sale caro y esta medido: en las 8 actas guardadas, SIN
 * EXCEPCION, dejaba entre 1 y 5 escenas con una estructura que Jev valoraba por debajo del 10 %.
 * En el video de 30 escenas, la escena 19 pasaba de una plantilla al 90 % a otra al 5 %.
 *
 * Asi que el tope cede cuando la alternativa fresca es MUCHO peor: si no llega a un tercio de la
 * confianza de la mejor disponible, se repite. Medido sobre las mismas 147 escenas: las
 * repeticiones bajan de 27 a 15, las distintas suben del 82 % al 90 %, y las estructuras por
 * debajo del 10 % se quedan en CERO. Con 0,25 en vez de 0,33 salen 11 repeticiones y 93 %
 * distintas, al precio de 1 escena floja en 147.
 */
const FRACCION_PARA_CEDER = 0.33;

/**
 * ENTRE QUE PLANTILLAS SE RE-ELIGE CUANDO FALTAN IMAGENES.
 *
 * Jev eligio la plantilla ANTES de saber que imagenes habria. Si tras buscar y verificar quedan
 * huecos sin una imagen que muestre lo que dice la frase, un marco vacio -- o una imagen
 * equivocada para taparlo -- es justo lo que no se quiere, asi que se vuelve a elegir entre las
 * que se llenan con las imagenes que SI hay.
 *
 * Tres criterios, en este orden:
 *
 *   1. QUE QUEPAN: no piden mas imagenes de las que hay, y no es la que se acaba de descartar.
 *   2. QUE APROVECHEN: de esas, las que usan TODAS las imagenes conseguidas. Con dos buenas
 *      fotos no se tira una para poner un diagrama.
 *   3. QUE NO REPITAN: el mismo filtro de variedad que la eleccion inicial (ver
 *      `plantillasFrescas`). ESTE FALTABA, y es el fallo que esta funcion viene a cerrar.
 *
 * La salvaguarda, explicita: si la variedad deja el conjunto vacio se devuelven las del paso 2,
 * porque una estructura repetida es mejor que ninguna. Y si no hay ninguna que quepa, se
 * devuelve vacio y quien llama se queda con la plantilla que ya tenia.
 */
/**
 * LA BARAJA QUE SE LE ENSEÑA A JEV: TODAS, Y LAS DE HUECO DE IMAGEN DELANTE.
 *
 * REGLA DE JOHN (23-10-2026): una plantilla con hueco de imagen nunca se queda fuera de la baraja,
 * y va primero. Antes, una escena que el director marcaba `kind: 'diagrama'` solo veia las
 * plantillas SIN hueco, y la correlacion medida en un video real fue del 100 %: 23 escenas de
 * diagrama, 23 plantillas sin hueco, cero imagenes. Jev sigue pudiendo descartarlas -- para eso
 * elige --, pero ahora puede verlas.
 *
 * El orden es ESTABLE: dentro de cada grupo se respeta el que ya traian, que es el que lleva la
 * variedad de `plantillasFrescas`. Solo se mira SI hay hueco, no cuantos: una de tres huecos no
 * tiene por que ir por delante de una de uno.
 */
export function barajaConHuecoPrimero<T extends { id?: unknown }>(
  frescas: readonly T[], todas: readonly T[], huecosDe: (c: { id?: unknown }) => number,
): T[] {
  const base = frescas.length ? frescas : todas;
  return [...base].sort((a, b) => Math.sign(huecosDe(b)) - Math.sign(huecosDe(a)));
}

/**
 * ¿SE SALE A BUSCAR IMAGEN FUERA PARA ESTA ESCENA?
 *
 * Dos condiciones y ninguna es el `kind` del director. Aqui habia un tercer corte, `!esDiagrama`,
 * que impedia buscar en una escena de diagrama AUNQUE su plantilla tuviera hueco. Lo justificaba
 * una medicion de siete pasadas en la que esas escenas "acababan SIEMPRE sin imagen", y esa
 * medicion es anterior a la vara por clases: hoy una cualidad sin nombre propio acepta una foto
 * corriente del ambito.
 *
 * MEDIDO en el video del 23-10-2026: de las 23 escenas de diagrama, 9 conservaban consulta de
 * stock -- generica a proposito, que es justo lo que la clase B acepta -- y el corte les impedia
 * usarla. Las otras 14 no traen ninguna consulta y siguen sin buscar, porque no hay con que.
 */
export function seBuscaImagenFuera(
  plantilla: { huecos: readonly unknown[] } | undefined,
  decision: { imageSearch?: { queries?: readonly unknown[] }; searchQueries?: readonly unknown[] } | undefined,
): boolean {
  if (!plantilla || !plantilla.huecos.length) return false;
  return !!(decision?.imageSearch?.queries?.length || decision?.searchQueries?.length);
}

export function candidatasParaReeleccion<T extends { id?: unknown; kind?: unknown; requiredSlots?: unknown }>(
  candidatas: T[], idDescartada: unknown, imagenesConseguidas: number,
  recientes: Set<string>, uso: Map<string, number>, tope: number,
): T[] {
  const huecos = (c: T) => Number(c.requiredSlots ?? 0);
  const caben = candidatas.filter(c => c.kind === 'template'
    && String(c.id) !== String(idDescartada) && huecos(c) <= imagenesConseguidas);
  const mas = caben.reduce((m, c) => Math.max(m, huecos(c)), -1);
  const aprovechan = caben.filter(c => huecos(c) === mas);
  // EL TOPE LLEGA DE FUERA, calculado sobre el catalogo entero. Calcularlo aqui sobre
  // `aprovechan` -- cinco plantillas -- lo inflaba a 12 y dejaba de frenar nada (ver
  // `topeDeReuso`). La salvaguarda de siempre: si no deja nada, se devuelven las que aprovechan,
  // porque una estructura repetida es mejor que ninguna.
  const frescas = plantillasFrescas(aprovechan, recientes, uso, tope);
  return frescas.length ? frescas : aprovechan;
}

export async function directVisualsFromProject(options: {
  userDataPath: string;
  sourceProjectPath: string | null;
  providerId: DirectorProviderId;
  modelId: string;
  siwc: SiwcRuntime;
  jev?: JevClient;
  /**
   * LA CLAVE DE JEV SALE DEL ALMACEN CIFRADO, NO DEL `.env`.
   *
   * Jev ya estaba dentro de Cipher eligiendo plantilla, y su clave vive donde la dejo
   * `scripts/set-jev-key.ps1`: `%APPDATA%/cipher-studio/jev/key.bin`, cifrada con `safeStorage`.
   * Pedir ademas una copia en texto plano en el `.env` seria un segundo sitio del que fiarse y
   * una segunda forma de que se desincronice. La resuelve `index.ts`, que es quien tiene el
   * almacen, y la pasa por aqui.
   */
  claveJev?: string | null;
  /** Fase 4. Por defecto activa; se apaga para medir solo con catalogo local. */
  buscarFuera?: boolean;
  /**
   * VERIFICACION VISUAL de cada imagen antes de colocarla (por defecto activa). Un modelo con vision
   * MIRA la imagen junto a la frase; si ninguna encaja, el hueco queda vacio. Se apaga solo para
   * medir con el flujo anterior (la primera imagen que pase un filtro de palabras).
   */
  verificarImagenes?: boolean;
  /**
   * SOLO LAS CONSULTAS: dirige y para, sin elegir plantilla ni renderizar nada.
   *
   * El stock busca con las consultas que escribe el director, pero el director solo corria dentro
   * de la pasada de visuales. Con la mezcla en stock 100 / visuales 0 no arrancaba nadie, el pase
   * de stock esperaba ocho minutos unas consultas que no iban a llegar, y el montaje acababa con
   * "Faltan 49,533 segundos de recursos compatibles". MEDIDO en un proyecto real, y escrito tres
   * veces en el registro: "stock omitido: no hay escenas con consultas del director".
   *
   * Para un video 100% stock no hace falta nada mas del pipeline de visuales.
   */
  soloConsultas?: boolean;
  /** Para pruebas: sustituye la llamada a ChatGPT. */
  verificador?: (input: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;
  onProgress?: Progress;
}): Promise<VisualsAutomaticResult> {
  const totalStarted = performance.now();
  const libraryRoot = path.join(options.userDataPath, 'visuals-library');
  const attemptsRoot = path.join(libraryRoot, 'test-projects');
  const attemptId = `direccion-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const projectPath = path.join(attemptsRoot, attemptId);
  const record: JsonRecord = { schemaVersion: 1, attemptId, createdAt: new Date().toISOString(), status: 'starting',
    simulated: false, inputSource: null, segments: [], decisions: [], metrics: { modelCatalogMs: null, modelInferenceMs: null,
      selectionMs: null, searchMs: null, downloadMs: null, preparationMs: null, renderMs: null, totalMs: null }, modelRequest: null };
  await fs.mkdir(projectPath, { recursive: true });
  const save = async () => {
    record.metrics.totalMs = Math.round(performance.now() - totalStarted);
    await writeJson(path.join(projectPath, 'visuals-attempt.json'), record);
  };
  try {
    // ── QUIEN DIRIGE Y QUIEN MIRA LAS IMAGENES ────────────────────────────────────────────────
    //
    // Dos proveedores, y la diferencia entre ellos no es de tamaño sino de forma: ChatGPT entra por
    // inicio de sesion (una cuenta, un catalogo de modelos que se consulta) y Claude por clave de
    // API (como DeepSeek o Pexels). Por eso la comprobacion de credenciales se bifurca aqui y no
    // dentro del bucle de escenas.
    //
    // Y SON DOS TRABAJOS DISTINTOS, no uno. Dirigir es UNA llamada por video y es la decision
    // dificil. Mirar las imagenes son ~54 llamadas en un video de dos minutos y ~135 en uno de
    // cinco, y es trabajo repetitivo. MEDIDO: fue esa segunda tanda la que agoto el credito de
    // ChatGPT tres veces y dejo pasadas de 20 minutos sin terminar. Poder dirigir con un modelo y
    // verificar con otro es lo que evita que una cuenta sin saldo tumbe el trabajo entero.
    const conClaude = options.providerId === 'anthropic';
    const conGemini = options.providerId === 'gemini';
    // ANTIGRAVITY: la suscripcion de John por el programa oficial `agy` (ver `director/agy.ts`). No
    // entra por clave ni por la sesion de CIPHER: basta con que `agy` este instalado y John haya
    // entrado una vez con su cuenta. Solo dirige; las imagenes las siguen mirando DeepSeek o Jev.
    const conAntigravity = options.providerId === 'antigravity';
    const conNvidia = options.providerId === 'nvidia';
    /** Quien dirige, tal como lo anotan el acta y el resultado. */
    const quienDirige = conClaude ? 'anthropic' : conGemini ? 'gemini' : conAntigravity ? 'antigravity' : conNvidia ? 'nvidia' : 'chatgpt';
    // Por clave de API los dos, frente al inicio de sesion de ChatGPT. Gemini es ademas el unico
    // camino sin coste: su nivel gratuito cubre los modelos Flash y su clave no pide tarjeta.
    const porClave = conClaude || conGemini;
    if (options.providerId !== 'chatgpt' && !porClave && !conAntigravity && !conNvidia)
      throw Object.assign(new Error('Visuales requiere NVIDIA, ChatGPT, Claude, Gemini o Antigravity como director. El proveedor seleccionado no se sustituirá ni se usará como fallback.'), { code: 'CHATGPT_REQUIRED' });
    if (!options.sourceProjectPath) throw Object.assign(new Error('Abre el proyecto de prueba con transcripción y segmentos temporizados.'), { code: 'PROJECT_REQUIRED' });
    const statePath = path.join(options.sourceProjectPath, 'project-state.json');
    const state = await readJson(statePath);
    if (!safeProjectState(state)) throw Object.assign(new Error('No se pudo leer el estado del proyecto seleccionado.'), { code: 'PROJECT_STATE_INVALID' });
    const segments = normalizeSegments(state);
    const scriptText = [state.aiScript, state.originalTranscriptText, ...segments.map((segment: any) => segment.text)]
      .find(value => typeof value === 'string' && value.trim())?.trim() || segments.map((segment: any) => segment.text).join(' ');
    record.inputSource = { projectName: path.basename(options.sourceProjectPath), segmentCount: segments.length,
      format: state.aspectRatio || segments[0].format, audioPathUsed: false };
    record.segments = segments;

    let profileId = '';
    let modelId = '';
    if (porClave) {
      const clave = conClaude ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY';
      // Con CIPHER_CLAUDE_TRANSPORTE=cli Claude va por el comando `claude` de la PC: no hay clave que pedir.
      const claudePorCli = conClaude && process.env.CIPHER_CLAUDE_TRANSPORTE === 'cli';
      if (!claudePorCli && !process.env[clave]) throw Object.assign(new Error('Falta ' + clave + ' en el archivo .env para dirigir con ' + (conClaude ? 'Claude' : 'Gemini') + '.'), { code: 'CLAUDE_KEY_REQUIRED' });
      const { MODELO_DIRECTOR_POR_DEFECTO } = conClaude ? await import('../director/anthropic') : await import('../director/gemini');
      modelId = options.modelId.trim() || process.env[conClaude ? 'CIPHER_CLAUDE_MODELO_DIRECTOR' : 'CIPHER_GEMINI_MODELO_DIRECTOR'] || MODELO_DIRECTOR_POR_DEFECTO;
      options.onProgress?.({ stage: 'director', message: (conClaude ? 'Claude' : 'Gemini') + ' dirige con ' + modelId + '.' });
    } else if (conAntigravity) {
      const { buscarAgy, INSTALAR_AGY } = await import('../director/agy');
      if (!buscarAgy()) throw Object.assign(new Error('No encuentro agy, el programa de Antigravity. Instálalo en PowerShell con: '
        + INSTALAR_AGY + ' y después escribe agy una vez para entrar con tu cuenta.'), { code: 'AGY_REQUIRED' });
      const { esModeloAntigravity, DEFAULT_ANTIGRAVITY_MODEL } = await import('../../shared/director-provider');
      // Solo Carbon e Hydrogen (decision de John). Otro modelo no se respeta: se dice y se usa Carbon.
      const pedido = options.modelId.trim();
      modelId = esModeloAntigravity(pedido) ? pedido : DEFAULT_ANTIGRAVITY_MODEL;
      if (pedido && pedido !== modelId)
        options.onProgress?.({ stage: 'director', message: '«' + pedido + '» no es Carbon ni Hydrogen; se dirige con ' + modelId + '.' });
      options.onProgress?.({ stage: 'director', message: 'Antigravity dirige con ' + modelId + ' (tu suscripción, por el programa agy).' });
    } else if (conNvidia) {
      if (!process.env.NVIDIA_API_KEY)
        throw Object.assign(new Error('Falta NVIDIA_API_KEY en el archivo .env para dirigir con NVIDIA.'), { code: 'NVIDIA_KEY_REQUIRED' });
      const { esModeloNvidia, DEFAULT_NVIDIA_MODEL } = await import('../../shared/director-provider');
      const pedido = options.modelId.trim();
      modelId = esModeloNvidia(pedido) ? pedido : DEFAULT_NVIDIA_MODEL;
      options.onProgress?.({ stage: 'director', message: 'NVIDIA dirige con ' + modelId + '.' });
    } else {
      options.onProgress?.({ stage: 'director', message: 'Comprobando cuenta y catálogo de modelos ChatGPT.' });
      const authState = await options.siwc.getState();
      profileId = authState.activeProfileId || '';
      const profile = profileId && authState.profiles.find(item => item.id === profileId && item.connected && item.planUsageEnabled);
      if (!profileId || !profile) throw Object.assign(new Error('Conecta una cuenta ChatGPT activa con permiso de uso del plan desde Visuales.'), { code: 'CHATGPT_ACCOUNT_REQUIRED' });
      const modelsStarted = performance.now();
      const models = await options.siwc.listModels(profileId);
      record.metrics.modelCatalogMs = Math.round(performance.now() - modelsStarted);
    // SI NO LLEGA MODELO, SE USA EL PRIMERO DE LA CUENTA. La interfaz fuerza ChatGPT para
    // Visuales, pero con el selector en DeepSeek -- que es como arranca cada proyecto nuevo --
    // mandaba el modelo VACIO, y el montaje moria con CHATGPT_MODEL_REQUIRED. Dos intentos de un
    // usuario real fallaron asi. Pedirle que elija un modelo cuando ya se le pidio que no tocara
    // el selector era contradictorio: el catalogo esta aqui mismo, descargado.
    //
    // Un modelo EXPLICITO que no existe sigue siendo un error: eso es una eleccion, no un hueco.
      const pedido = options.modelId.trim();
      modelId = pedido || (models[0]?.slug ?? '');
      if (!modelId || !models.some(model => model.slug === modelId))
        throw Object.assign(new Error('Elige en Cipher un modelo ChatGPT disponible para la cuenta activa.'), { code: 'CHATGPT_MODEL_REQUIRED' });
      if (!pedido) options.onProgress?.({ stage: 'director', message: 'Sin modelo elegido: se usa ' + modelId + '.' });
    }
    const verificarImagenes = options.verificarImagenes !== false;
    // Con Claude, el que MIRA las imagenes es un modelo aparte del que dirige: ver el comentario
    // de `conClaude` arriba. Con ChatGPT se sigue usando el mismo, como hasta hoy.
    const delDirector = async () => conClaude
      ? (await import('./verificador-claude')).crearVerificadorClaude()
      : conGemini ? (await import('./verificador-gemini')).crearVerificadorGemini()
      // Antigravity solo DIRIGE: no tiene verificador propio. Si ni DeepSeek ni Jev pueden mirar,
      // esto lo dice en vez de caer en silencio a ChatGPT.
      : (conAntigravity || conNvidia) ? async (_entrada: VerificacionImagenesInput): Promise<VerificacionImagenesResult> => {
          throw Object.assign(new Error('Con ' + (conNvidia ? 'NVIDIA' : 'Antigravity') + ' dirigiendo, las imágenes las miran DeepSeek o Jev, y ninguno está disponible: revisa DEEPSEEK_API_KEY o la clave de Jev.'), { code: 'VERIFICADOR_REQUIRED' });
        }
      : (entrada: VerificacionImagenesInput) => options.siwc.verifyImages(profileId, modelId, entrada, new AbortController().signal);
    // ── LA MISMA POLITICA QUE EL STOCK (eleccion de John, 22-10-2026) ─────────────────────────
    //
    // Con DEEPSEEK_API_KEY, las imagenes las mira DeepSeek y el proveedor del director queda de
    // RESERVA. VISTO EN VIVO el mismo dia: el stock ya iba blindado asi, pero los visuales
    // seguian atados a Gemini -- 5 claves muertas en el .env -- y el preflight murio en 2 s con
    // AUTH_FAILED: pase bloqueado y montaje con "Faltan 49,5 segundos" al lado de un DeepSeek
    // perfectamente sano.
    // EL TITULAR LO ELIGE EL PROYECTO, igual que en el stock (`verificadorParaStock` en index.ts).
    // Antes el unico camino era "si hay DEEPSEEK_API_KEY, mira DeepSeek", sin sitio donde
    // cambiarlo. La reserva y lo que pasa si el titular se cae no cambian.
    const elegido = normalizarVerificadorFotos((state as { verificadorFotosId?: unknown }).verificadorFotosId);
    const crearJev = async (avisa: (m: string) => void) =>
      (await import('./verificador-jev')).crearVerificadorJev({ avisar: avisa, apiKey: options.claveJev ?? undefined });
    const hayJev = !!options.claveJev;
    const titular = elegido === 'jev'
      ? { nombre: 'Jev', hay: hayJev, falta: 'la clave de Jev (guárdala con scripts/set-jev-key.ps1)', crear: crearJev }
      : { nombre: 'DeepSeek', hay: !!process.env.DEEPSEEK_API_KEY, falta: 'DEEPSEEK_API_KEY en el .env',
          crear: async (avisa: (m: string) => void) => (await import('./verificador-deepseek')).crearVerificadorDeepseek({ avisar: avisa }) };

    const verificar = options.verificador ?? await (async () => {
      if (titular.hay) {
        try {
          const avisa = (m: string) => options.onProgress?.({ stage: 'director', message: m });
          let principal = await titular.crear(avisa);
          if (elegido === 'jev' && process.env.DEEPSEEK_API_KEY) {
            try {
              await comprobarVerificacion(principal);
            } catch (errJev: any) {
              avisa('Jev no tiene saldo o falló (' + String(errJev?.message || errJev).slice(0, 90) + '); cambio automático a DeepSeek.');
              principal = await (await import('./verificador-deepseek')).crearVerificadorDeepseek({ avisar: avisa });
            }
          }
          // "Los dos" es MEDIR, no cambiar: decide DeepSeek y Jev solo se anota. Si Jev falta o se
          // cae, se sigue con DeepSeek solo y el video sale exactamente igual.
          // SE ANOTA SIEMPRE, no solo en "los dos": sin esto, con un verificador solo no queda ni
          // un token guardado y "¿cuanto costo este video?" no se puede contestar. Sin sombra,
          // `verificadorLosDos` se comporta como el titular a secas.
          let sombra: Awaited<ReturnType<typeof crearJev>> | undefined;
          if (elegido === 'ambos' && hayJev) {
            try {
              sombra = await crearJev(avisa);
              avisa('Las imágenes las miran los dos y decide DeepSeek; lo de cada uno se anota en medicion-verificadores.jsonl.');
            } catch (e) {
              sombra = undefined;
              avisa('Jev no puede acompañar la medición (' + String((e as Error)?.message || e).slice(0, 120) + '); mira DeepSeek solo.');
            }
          } else if (elegido === 'ambos') {
            avisa('Falta la clave de Jev, así que no hay con quién comparar; mira DeepSeek solo. Se guarda con scripts/set-jev-key.ps1.');
          }
          principal = (await import('./verificador-los-dos')).verificadorLosDos({
            decide: principal, sombra, nombreDecide: sombra ? 'deepseek' : titular.nombre.toLowerCase(),
            nombreSombra: 'jev', carpeta: options.sourceProjectPath ?? undefined, avisar: avisa });
          const nombreReserva = conClaude ? 'Claude' : conGemini ? 'Gemini' : 'ChatGPT';
          const reserva = (conAntigravity || conNvidia) ? undefined : await delDirector().catch(() => undefined);
          avisa('Las imágenes las verifica ' + titular.nombre + (reserva ? ' (reserva: ' + nombreReserva + ')' : '') + '.');
          return (await import('./verificador-con-reserva')).verificadorConReserva({
            principal, reserva, avisar: avisa, nombrePrincipal: titular.nombre, nombreReserva });
        } catch (e) {
          options.onProgress?.({ stage: 'director', message: titular.nombre + ' no está disponible ('
            + String((e as Error)?.message || e).slice(0, 120) + '); las imágenes las verifica el proveedor del director.' });
        }
      } else {
        options.onProgress?.({ stage: 'director', message: 'Falta ' + titular.falta + ', así que '
          + titular.nombre + ' no puede mirar las imágenes; las verifica el proveedor del director.' });
      }
      return delDirector();
    })();
    // ANTES DE GASTAR NI UN MINUTO: comprobar que el modelo sabe mirar imagenes y que su respuesta cumple el contrato.
    if (verificarImagenes) {
      options.onProgress?.({ stage: 'director', message: 'Comprobando que el modelo puede verificar imágenes.' });
      await comprobarVerificacion(verificar);
    }

    const [{ chatGPTDirector }, { validateDirectorProposal }] = await Promise.all([
      import('../director/chatgpt'),
      import('../director/validate'),
    ]);

    const fps = 30;
    // ── EL GUION ORIGINAL VIAJA CUANDO LAS ESCENAS NO SON SUYAS ──────────────────────────
    //
    // `normalizeSegments` prefiere `newAudioSegments` -- los tiempos de la voz generada --
    // sobre `transcriptSegments`, que son los del video grabado. Cuando manda la voz nueva, el
    // inicio de cada escena YA NO es un momento del original, y sin la transcripcion original
    // delante el director no tiene con que emparejar: medido, devolvia el inicio de la escena
    // en las 110 de 110.
    //
    // Si las escenas vienen de la propia transcripcion original no se manda: seria repetirle
    // lo que ya tiene, y el inicio de la escena ya es la respuesta correcta.
    const vieneDeVozNueva = Array.isArray(state.newAudioSegments) && state.newAudioSegments.length > 0;
    const originalLineas = Array.isArray(state.transcriptSegments) ? state.transcriptSegments as JsonRecord[] : [];
    const sourceTranscript = vieneDeVozNueva && originalLineas.length
      ? originalLineas.map(x => ({ startSeconds: Number(x.start) || 0,
          endSeconds: Number(x.end) || 0, text: String(x.text || '').trim() }))
        .filter(x => x.text && x.endSeconds > x.startSeconds)
      : undefined;
    const input: DirectorInput = {
      schemaVersion: 1, scriptText, fps,
      ...(sourceTranscript?.length ? { sourceTranscript } : {}),
      scenes: segments.map((segment: any, index: number) => ({
        id: segment.id, phraseIndex: index, text: segment.text,
        // This private direction request does not enter the source quota planner.
        category: 'original', startFrame: Math.round(segment.start * fps),
        // SE REDONDEAN LOS BORDES, NO LA DURACION, porque es lo que hace el mezclador y los
        // dos tienen que dar el mismo numero.
        //
        // `planLocalMix` calcula `round(fin*30) - round(inicio*30)`; aqui se calculaba
        // `round((fin-inicio)*30)`. Con inicio 1,02 y fin 4,38 uno da 101 cuadros y el otro
        // 100, asi que el clip renderizado salia UN CUADRO mas corto que su hueco y la escena
        // quedaba pendiente. Medido sobre un video real de 69 escenas: 23 escenas cortas por
        // uno o dos cuadros, 29 cuadros en total -- menos de un segundo en cinco minutos, y
        // suficiente para que el montaje entero se negara a cerrar.
        //
        // Los bordes mandan: si dos escenas vecinas no comparten frontera exacta, no hay
        // contiguidad posible por mucho que cada duracion parezca correcta.
        frames: Math.max(1, Math.round(segment.end * fps) - Math.round(segment.start * fps)),
        contextBefore: segments.slice(Math.max(0, index - 2), index).map((item: any) => item.text),
        contextAfter: segments.slice(index + 1, index + 3).map((item: any) => item.text),
      })),
    };
    const metadata: { actualModelId?: string; providerRequestId?: string; providerResponseId?: string } = {};
    const modelStarted = performance.now();
    options.onProgress?.({ stage: 'director', message: `${conClaude ? 'Claude' : conGemini ? 'Gemini' : conAntigravity ? 'Antigravity' : conNvidia ? 'NVIDIA' : 'ChatGPT'} dirige ${segments.length} clips sin cambiar su segmentación.` });
    const director = conClaude ? (await import('../director/anthropic')).anthropicDirector({ modelo: modelId })
      : conGemini ? (await import('../director/gemini')).geminiDirector({ modelo: modelId,
          // Los reintentos y el cambio de modelo se VEN: si se dirigio con otro, hay que saberlo.
          alProgreso: mensaje => options.onProgress?.({ stage: 'director', message: mensaje }) })
      : conAntigravity ? (await import('../director/antigravity')).antigravityDirector({ modelo: modelId,
          // Cada parte se anota (tiempo, cupo, fallo) en el proyecto: asi se comparan Carbon e Hydrogen.
          registro: options.sourceProjectPath ? path.join(options.sourceProjectPath, 'antigravity-llamadas.jsonl') : undefined,
          alProgreso: mensaje => options.onProgress?.({ stage: 'director', message: mensaje }) })
      : conNvidia ? (await import('../director/nvidia')).nvidiaDirector({ modelo: modelId,
          registro: options.sourceProjectPath ? path.join(options.sourceProjectPath, 'nvidia-llamadas.jsonl') : undefined,
          alProgreso: mensaje => options.onProgress?.({ stage: 'director', message: mensaje }) })
      : chatGPTDirector(options.siwc, profileId, modelId);
    // ── UN TECHO PARA CUALQUIER PROVEEDOR ──────────────────────────────────────────────────
    //
    // Aqui se pasaba un `AbortController` recien creado que NADIE abortaba nunca, asi que una
    // llamada que no vuelve dejaba la pasada esperando para siempre. MEDIDO en una pasada real
    // con Gemini: cinco minutos con la carpeta de la tirada vacia, sin acta y sin que saltara el
    // reintento -- porque los reintentos solo saltan ante un ERROR, y un cuelgue no lo es.
    //
    // Gemini tiene ademas su propio plazo POR INTENTO, que es el que le deja reintentar y bajar
    // de modelo. Esto de aqui es el techo de ultimo recurso, generoso a proposito: un guion largo
    // puede tardar minutos legitimamente, y cortar antes de tiempo seria peor que esperar.
    const proposal = await director.propose(input, AbortSignal.timeout(TOPE_DIRECTOR_MS),
      value => Object.assign(metadata, value));
    const decisions = validateDirectorProposal(input, proposal);
    // ── LA RED DE SEGURIDAD DEL STOCK ──────────────────────────────────────────────────────
    //
    // Una llamada, en lote, y solo si hay escenas cuya segunda consulta no sirve de red. MEDIDO
    // sobre las 87 actas guardadas: el director cumple el 91 % de las veces, asi que la mayoria
    // de las pasadas no gastan nada aqui. No lanza: sin red se sigue como hasta hoy.
    {
      const { ponerRedDeSeguridad } = await import('./red-de-seguridad');
      const puestas = await ponerRedDeSeguridad(decisions as any,
        { avisar: m => options.onProgress?.({ stage: 'director', message: m }) });
      if (puestas) record.redDeSeguridad = puestas;
    }
    // ── LA RED DE ICONOS (FASE 4) ──────────────────────────────────────────────────────────
    //
    // Misma forma que la de arriba: una llamada, en lote, y solo si hay escenas sin NINGUN icono.
    // MEDIDO sobre 1987 escenas de 71 actas reales: 975 (49,1 %) no traen ninguno, y de esas 137
    // son de `diagrama` -- sin foto posible --, asi que su plantilla pinta la geometria de siempre
    // y nada dice de que se habla. No lanza: sin iconos se sigue como hasta hoy.
    //
    // LOS NOMBRES SE VALIDAN CONTRA EL CATALOGO INSTALADO, no contra una lista escrita aqui. Por
    // eso se resuelve la biblioteca antes de tiempo, en su propio try: si fallara, mas abajo
    // fallara igual y con su mensaje, y aqui solo significa pedir sin poder validar del todo.
    {
      const { ponerRedDeIconos } = await import('./red-de-iconos');
      let nombresValidos: ReadonlySet<string> | undefined;
      try {
        const { nombresDeIconos } = await import('./icono-png');
        const previa = await resolveLibrary(options.userDataPath);
        nombresValidos = await nombresDeIconos(previa.templateRoot);
      } catch { nombresValidos = undefined; }
      const frases: Record<string, string> = {};
      for (const s of segments) frases[String(s.id)] = String(s.text || '');
      const puestos = await ponerRedDeIconos(decisions as any, frases,
        { nombresValidos, avisar: m => options.onProgress?.({ stage: 'director', message: m }) });
      if (puestos) record.redDeIconos = puestos;
    }
    // Lo que el verificador necesita saber de una escena: que se oye, que quiere el director y que debe verse.
    const escenaImagenes = (sceneId: string): EscenaParaImagenes => {
      const i = segments.findIndex((s: JsonRecord) => s.id === sceneId);
      const d = decisions.find(x => x.id === sceneId);
      return { id: sceneId, frase: String(segments[i]?.text || ''),
        contextoAntes: segments.slice(Math.max(0, i - 2), Math.max(0, i)).map((s: JsonRecord) => String(s.text)),
        contextoDespues: segments.slice(i + 1, i + 3).map((s: JsonRecord) => String(s.text)),
        intencion: String(d?.visualIntent || ''), relacion: d?.visualProposal?.relation === 'metaphorical' ? 'metaphorical' : 'literal',
        elementos: [...(d?.visualProposal?.essentialElements || [])], imageSearch: d?.imageSearch,
        searchQueries: [...(d?.searchQueries || [])] };
    };
    record.metrics.modelInferenceMs = Math.round(performance.now() - modelStarted);
    record.modelRequest = { provider: quienDirige, requestedModel: modelId, actualModel: metadata.actualModelId || null,
      requestId: metadata.providerRequestId || null, responseId: metadata.providerResponseId || null,
      durationMs: record.metrics.modelInferenceMs };
    record.decisions = decisions;

    // ═══ LAS CONSULTAS SE GUARDAN YA, SIN ESPERAR AL RENDER ════════════════════════════════
    //
    // MEDIDO en una pasada real: el pase de stock dijo "no hay escenas con consultas del
    // director" y se salto entero. Ejecutado despues a mano sobre el MISMO proyecto, encontro las
    // 32 escenas. La diferencia era CUANDO se leyo el fichero: el stock lee `visualsSelections`
    // del disco, y hasta ahora eso se escribia AL FINAL de los visuales.
    //
    // Asi que el stock no esperaba por capricho: esperaba porque los datos no existian. Esto no es
    // solo velocidad -- que tambien, porque permite lanzarlo en paralelo --, es que sin esto el
    // stock NO FUNCIONA aunque vaya despues.
    //
    // ES SEGURO ESCRIBIRLAS A MEDIAS. `mix-project.ts` solo acepta una seleccion que traiga
    // `renderPath` y `sha256`, es decir, el clip ya renderizado; una entrada sin eso la ignora por
    // completo. Y al final de la pasada estas mismas entradas se reemplazan por las definitivas.
    try {
      const estadoPrevio = await readJson(statePath);
      const previas = Array.isArray(estadoPrevio.visualsSelections) ? estadoPrevio.visualsSelections as JsonRecord[] : [];
      const conRender = new Map(previas.filter(x => x.renderPath).map(x => [String(x.sceneId), x]));
      estadoPrevio.visualsSelections = decisions.map(d => {
        // Si una escena YA tenia un clip renderizado de una pasada anterior, no se pisa: el
        // montaje lo esta usando.
        const hecha = conRender.get(String(d.id));
        if (hecha) return hecha;
        const e = escenaImagenes(String(d.id));
        return { sceneId: String(d.id), visualIntent: d.visualIntent, searchQueries: [...(d.searchQueries || [])],
          imageSearch: d.imageSearch ?? null, relacion: e.relacion, elementos: e.elementos,
          // Sin `renderPath` a proposito: esto son las CONSULTAS, no un clip. El mezclador la ignora.
          selectionOrigin: 'consultas-del-director' };
      });
      // ── Y LOS EMPAREJAMIENTOS CON EL VIDEO ORIGINAL, QUE SON DEL DIRECTOR IGUAL ──────────
      //
      // `sourceMatches` dice, por escena, en que segundo del video original se habla de lo mismo.
      // Lo decide el director (`sourceStart`), asi que se sabe YA; se guardaba solo al final, con
      // las selecciones renderizadas.
      //
      // Eso dejaba la fuente ORIGINAL sin nada en cuanto los visuales no renderizaban: con la
      // mezcla en visuales 0, el pase para en cuanto escribe las consultas y nunca llegaba a la
      // linea de abajo. Y sin emparejamiento, con un guion reescrito, el mezclador decide "el
      // original no trata esto" y descarta la escena. Es el mismo fallo que tenia el stock.
      const deOtrasPasadas = Array.isArray(estadoPrevio.sourceMatches) ? estadoPrevio.sourceMatches as JsonRecord[] : [];
      const ahoraEmparejadas = new Set(decisions.map(d => String(d.id)));
      estadoPrevio.sourceMatches = [
        ...deOtrasPasadas.filter(x => !ahoraEmparejadas.has(String(x.sceneId))),
        ...(decisions as JsonRecord[]).map(d => ({ sceneId: String(d.id), sourceStart: Number(d.sourceStart) }))
          .filter(x => Number.isFinite(x.sourceStart)),
      ];
      estadoPrevio.sourceMatchesFrom = sourceTranscript?.length ? 'emparejado' : 'tiempos-propios';
      await writeJson(statePath, estadoPrevio);
      record.consultasGuardadas = { escenas: decisions.length, en: new Date().toISOString() };
      options.onProgress?.({ stage: 'director', message: 'Consultas y emparejamientos guardados: el stock y el vídeo original ya pueden usarse.' });
    } catch (e: any) {
      // Que esto falle no puede tumbar la pasada: el stock se quedaria sin buscar, como antes.
      options.onProgress?.({ stage: 'director', message: 'No se pudieron guardar las consultas para el stock: ' + String(e?.message || e).slice(0, 120) });
    }
    // ── SE PARA AQUI CUANDO EL MONTAJE NO LLEVA VISUALES ──────────────────────────────────
    //
    // Un video 100% stock necesita del director UNA cosa: las consultas, que acaban de quedar
    // escritas. Elegir plantilla, buscar imagenes y renderizar catorce clips que nadie va a usar
    // costaria varios minutos y unas cuantas llamadas al modelo para tirarlo todo despues.
    if (options.soloConsultas) {
      record.status = 'solo-consultas';
      record.metrics.totalMs = Math.round(performance.now() - totalStarted);
      await save();
      options.onProgress?.({ stage: 'director', message: 'Consultas listas: el stock ya puede buscar (no se renderizan visuales).' });
      return { success: true, simulated: false, projectPath, directedClips: decisions.length,
        visualsRendered: 0, visualsTotal: 0, persistedTo: statePath,
        modelRequest: { provider: quienDirige, requestedModel: modelId,
          actualModel: metadata.actualModelId, durationMs: record.metrics.modelInferenceMs,
          requestId: metadata.providerRequestId, responseId: metadata.providerResponseId },
        code: 'VISUALS_QUERIES_ONLY', error: null } as any;
    }

    const selectionStarted = performance.now();
    // EL FORMATO CANONICO, UNA VEZ. El proyecto dice 'vertical' y el indice de plantillas
    // '9:16'; `resolveOutputFormat` traduce y es la que usa el planificador.
    const formatoCanonico = resolveOutputFormat(state.aspectRatio || '9:16')?.aspectRatio ?? '9:16';
    const claveCatalogo = (frames: number) => formatoCanonico + ':' + frames;
    const catalogs = new Map<string, Awaited<ReturnType<typeof loadLocalCandidates>>>();
    record.structuredScenes = [];
    for (const scene of input.scenes) {
      const decision = decisions.find(item => item.id === scene.id)!;
      const catalogKey = claveCatalogo(scene.frames);
      if (!catalogs.has(catalogKey)) catalogs.set(catalogKey,
        await loadLocalCandidates(options.userDataPath, formatoCanonico, scene.frames));
      const candidates = shortlistLocalCandidates(catalogs.get(catalogKey)!,
        decision.visualIntent + ' ' + (decision.visualProposal?.essentialElements || []).join(' '));
      record.structuredScenes.push({
        id: scene.id, startFrame: scene.startFrame, endFrame: scene.startFrame + scene.frames,
        frames: scene.frames, fps, start: scene.startFrame / fps,
        end: (scene.startFrame + scene.frames) / fps, duration: scene.frames / fps,
        visualIntent: decision.visualIntent, requirements: decision.visualProposal?.essentialElements || [],
        candidates, selection: null, pendingReason: candidates.length ? 'JEV_UNAVAILABLE' : 'NO_LOCAL_MATCH',
      });
    }
    record.metrics.selectionMs = Math.round(performance.now() - selectionStarted);
    if (!options.jev) throw Object.assign(new Error('No se inicializó el adaptador TypeSafe Jev.'), { code: 'JEV_UNAVAILABLE' });
    const jevModels = await options.jev.models();
    if (!jevModels.includes('jev-latest')) throw Object.assign(new Error('La cuenta TypeSafe no ofrece jev-latest; revisa su catálogo antes de elegir otro modelo.'), { code: 'JEV_MODEL_UNAVAILABLE' });
    // ═══ SELECCION, RENDER Y PERSISTENCIA ═══════════════════════════════════════════════
    //
    // Los tres van JUNTOS y no por gusto: `mix-project.ts:43-49` solo acepta una seleccion que
    // traiga sceneId, selectionOrigin 'jev-real', jevRequestId, chatgptResponseId, renderPath y
    // sha256. Es decir, EXIGE EL ARTEFACTO RENDERIZADO. Una seleccion sin clip no entra al
    // montaje, y hace bien: asi no se puede fingir una fase 2 cerrada sin pixeles detras.
    const library = await resolveLibrary(options.userDataPath);
    const clipsDir = path.join(projectPath, 'clips');
    const scenesDir = path.join(projectPath, 'scenes');
    const prevDir = path.join(projectPath, 'previews');
    await Promise.all([fs.mkdir(clipsDir, { recursive: true }), fs.mkdir(scenesDir, { recursive: true }),
      fs.mkdir(prevDir, { recursive: true })]);
    const selecciones: JsonRecord[] = [];
    // ── EL ESTILO DE VISUALES LO ELIGE EL PROYECTO (12-11-2026) ───────────────────────────────
    //
    // «plantillas» es lo de siempre y es lo que sale sin el campo. Con «tablero», toda la pasada
    // corre IGUAL -- director, Jev, fotos, verificacion, y el clip de plantilla de cada escena --
    // y al final los clips se vuelven a dibujar como piezas de un mismo tablero. Se hace asi, y
    // no saltandose la plantilla, para que un fallo del tablero deje lo que ya habia en vez de
    // un video sin visuales. Ver `tablero.ts` y docs/ESTILO-TABLERO.md.
    const estiloVisuales = estiloDeVisuales((state as { visualsEstilo?: unknown }).visualsEstilo);
    const piezasTablero: PiezaTablero[] = [];
    // Para que el icono de cada pieza acompañe y no se repita: ver `iconoParaPieza`.
    const iconosUsadosTablero = new Map<string, number>();
    let catalogoIconosTablero: Set<string> | null = null;
    let renderMs = 0;
    // ANTI-REPETICION ENTRE ESCENAS: un clip generico repetido cinco veces se nota. El conjunto
    // viaja por toda la pasada, no por escena.
    const externasUsadas = new Set<string>();
    // Los recursos del catalogo ya colocados en ESTE video. Ver el descarte por repeticion.
    const recursosUsados = new Set<string>();
    // Que plantillas salieron ya en ESTE video, para no repetirlas seguidas ni abusar de ellas.
    const historialPlantillas: string[] = [];
    const usoPlantillas = new Map<string, number>();
    /**
     * LAS PLANTILLAS QUE DE VERDAD SE MONTARON, EN ORDEN DE ESCENA.
     *
     * `historialPlantillas` lleva el orden de la FASE 1, y para la fase 2 eso no sirve: cuando la
     * fase 2 llega a la escena 0, el historial ya tiene las elecciones de las 21 escenas, asi que
     * sus "tres ultimas" son las del final del video, no las vecinas de la escena 0. Este array
     * se llena en la fase 2, escena por escena y con la plantilla FINAL -- la replanificada
     * cuando la hubo --, que es lo que el espectador ve seguido.
     */
    const finalesEnOrden: string[] = [];
    // Temas del guion como ultimo peldaño de busqueda, para escenas abstractas cuyas consultas
    // propias no devuelven nada pertinente.
    const temasRespaldo = [...new Set((decisions as JsonRecord[])
      .flatMap(d => (d.searchQueries || []) as string[]).filter(Boolean))].slice(0, 3);

    // ═══ FASE 1: QUE PLANTILLA LLEVA CADA ESCENA ══════════════════════════════════════════
    //
    // VA PRIMERO, Y ESE ES EL ARREGLO. La plantilla elegida DICE CUANTAS FOTOS PIDE, y sin ese
    // numero hay que buscar a ciegas: MEDIDO, pedir dos por escena bajo 56 imagenes para colocar
    // 23 -- 33 tiradas -- y eso se comio entera la ganancia de buscar en paralelo. Las plantillas
    // de esa misma pasada pedian 27 huecos (19 escenas con 0, 11 con 1, 5 con 2, 2 con 3): 27 es
    // lo que hay que buscar, ni uno mas.
    //
    // VA EN SERIE porque la VARIEDAD depende del orden: cada escena descarta las plantillas de las
    // tres anteriores. Y puede ir en serie porque es BARATO: MEDIDO, 1 a 1,8 s por llamada a Jev,
    // frente a los 12 s de cada busqueda. El cuello de botella nunca fue este.
    interface PlantillaElegida { elegido: JsonRecord; esDiagrama: boolean; huecos: JsonRecord[] }
    const plantillaPorEscena = new Map<string, PlantillaElegida>();
    for (const scene of record.structuredScenes) {
      if (!scene.candidates.length) continue;
      // ── PREGUNTA 1: LA ESTRUCTURA. Obligatoria, sin escapatoria ────────────────────────
      //
      // Mezclar imagenes y plantillas en una sola pregunta le daba a Jev por donde escaparse:
      // medido sobre las mismas 27 intenciones, 17 plantillas elegidas mezclando contra 26
      // preguntando solo por plantillas. Una estructura imperfecta es mejor que ninguna; una
      // imagen equivocada no.
      const todasLasPlantillas = scene.candidates.filter((c: JsonRecord) => c.kind === 'template');
      // ── VARIEDAD: Jev ELIGE SIN SABER QUE ELIGIO EN LA ESCENA ANTERIOR ───────────────────
      //
      // Cada pregunta es independiente, asi que se queda con las pocas plantillas cuya
      // descripcion le parece mas adecuada. Medido en un video real de 49 escenas con 40
      // plantillas disponibles: 15 distintas, una de ellas 11 veces, y la misma tres seguidas
      // dos veces. Añadir plantillas no lo arregla solo: las favoritas seguirian ganando.
      //
      // Se le quitan las que salieron en las ultimas tres escenas y las que ya llegaron al tope
      // del video. Si eso lo deja sin nada se le dan todas, porque una estructura repetida es
      // mejor que ninguna. El tope escala con el video: dos veces lo que tocaria si se
      // repartieran por igual, y nunca menos de dos.
      const tope = topeDeReuso(record.structuredScenes.length, todasLasPlantillas.length);
      const frescas = plantillasFrescas(todasLasPlantillas,
        new Set(historialPlantillas.slice(-VENTANA_SIN_REPETIR)), usoPlantillas, tope);
      // ── LAS PLANTILLAS CON HUECO ENTRAN SIEMPRE, Y VAN PRIMERO ────────────────────────────
      //
      // REGLA DE JOHN (23-10-2026). Aqui, cuando el director marcaba `kind: 'diagrama'`, se
      // BORRABAN de la baraja todas las plantillas con hueco y a Jev solo se le enseñaban las que
      // no lo tienen. MEDIDO en un video real de 32 escenas, la correlacion fue del 100 %:
      //
      //     el director dijo FOTO      ->  plantilla CON hueco:  9   SIN hueco:  0
      //     el director dijo DIAGRAMA  ->  plantilla CON hueco:  0   SIN hueco: 23
      //
      // Las 39 plantillas con hueco del catalogo no se podian ni considerar en 23 de 32 escenas, y
      // el video salio con imagen solo en las 9 de "foto". Ahora Jev las ve TODAS y las de hueco
      // van delante; sigue pudiendo descartarlas si no encajan, que para eso elige.
      //
      // Lo que justificaba el corte era que esas escenas "acababan SIEMPRE sin imagen", medido
      // sobre siete pasadas. Esa medicion es ANTERIOR a la vara por clases: hoy una cualidad sin
      // nombre propio acepta una foto corriente del ambito, y las 9 escenas de diagrama que
      // conservan consulta de stock pueden buscar con ella.
      //
      // El riesgo conocido es que una escena de diagrama se lleve un hueco que nadie llena. No
      // queda en blanco: lo tapa un icono (`iconosEnHuecos`), el respaldo que ya existia.
      const esDiagrama = decisions.find(d => d.id === scene.id)?.imageSearch?.kind === 'diagrama';
      const huecosDe = (c: { id?: unknown }) => {
        const t = (library.templates as JsonRecord[]).find(x => String(x.id) === String(c.id));
        return Array.isArray(t?.imageSlots) ? (t!.imageSlots as unknown[]).length : 0;
      };
      // `scene` es un JsonRecord, asi que sus candidatas llegan sin tipo; en tiempo de ejecucion
      // SON `LocalCandidate`, igual que en la re-eleccion de mas abajo.
      const plantillas = barajaConHuecoPrimero<LocalCandidate>(
        frescas as LocalCandidate[], todasLasPlantillas as LocalCandidate[], huecosDe);
      if (!plantillas.length) {
        scene.pendingReason = 'NO_TEMPLATE_AVAILABLE';
        scene.pendingDetail = 'No hay ninguna plantilla disponible para ' + scene.frames + ' cuadros.';
        await save(); continue;
      }
      options.onProgress?.({ stage: 'jev', message: 'Jev elige estructura para ' + scene.id });
      const peticion = { id: scene.id, visualIntent: scene.visualIntent, requirements: scene.requirements };
      scene.selection = await options.jev.select(peticion, plantillas, 'jev-latest', { exigirEleccion: true });
      // ── LA SALVAGUARDA: SI LA FRESCA ES MUCHO PEOR, SE CONSIENTE REPETIR ──────────────────
      //
      // El filtro de variedad corre ANTES de preguntar, asi que aqui no se sabe que habria
      // elegido Jev con la baraja entera. Se le pregunta otra vez, y solo entonces se compara
      // (ver `FRACCION_PARA_CEDER`).
      //
      // LA SEGUNDA LLAMADA CASI NUNCA SE HACE, y el filtro es exacto: si la confianza de la
      // fresca ya llega a la fraccion, no puede perder la comparacion -- la otra no pasa de 1 --,
      // asi que no hay nada que preguntar. En el video de 30 escenas eso dejaba unas 6 llamadas
      // de mas, a 1-1,8 s cada una: unos 9 s sobre una pasada de 818 s.
      const apartadas = frescas.length < todasLasPlantillas.length;
      if (apartadas && (scene.selection?.confidence ?? 0) < FRACCION_PARA_CEDER) {
        const baraja = barajaConHuecoPrimero<LocalCandidate>(
          todasLasPlantillas as LocalCandidate[], todasLasPlantillas as LocalCandidate[], huecosDe);
        const conTodas = await options.jev.select(peticion, baraja, 'jev-latest', { exigirEleccion: true });
        const fresca = scene.selection?.confidence ?? 0, mejor = conTodas?.confidence ?? 0;
        if (conTodas?.candidate && mejor > 0 && fresca / mejor < FRACCION_PARA_CEDER) {
          scene.cedidaPorVariedad = { fresca: String(scene.selection?.candidate?.id ?? ''),
            confianzaFresca: fresca, repetida: String(conTodas.candidate.id), confianzaRepetida: mejor };
          scene.selection = conTodas;
        }
      }
      const elegido = scene.selection?.candidate;
      if (!elegido) { scene.pendingReason = 'NONE_ADEQUATE'; await save(); continue; }
      // Ya no lo decide el director: lo decide la estructura que salio. Una escena de diagrama con
      // una plantilla de hueco SI puede acabar con foto, y una de foto con una sin hueco no.
      if (!huecosDe(elegido))
        scene.sinFotoPosible = { motivo: 'la estructura elegida no lleva hueco de imagen'
          + (esDiagrama ? ' y el director marcó la escena como diagrama' : ''), candidatas: plantillas.length };
      historialPlantillas.push(String(elegido.id));
      usoPlantillas.set(String(elegido.id), (usoPlantillas.get(String(elegido.id)) || 0) + 1);
      // SE DECLARA CUANDO LA ELECCION FUE POR OBLIGACION. Antes el sistema prefería callar; al
      // exigir una estructura siempre, hay que poder distinguir "encaja" de "era la menos mala".
      scene.estructuraPorObligacion = (scene.selection.confidence ?? 0) < 0.25;
      const idxPlantilla = (library.templates as JsonRecord[]).find(t => t.id === elegido.id);
      plantillaPorEscena.set(String(scene.id), { elegido, esDiagrama,
        huecos: Array.isArray(idxPlantilla?.imageSlots) ? idxPlantilla!.imageSlots as JsonRecord[] : [] });
    }
    await save();

    // ═══ BUSCAR LAS IMAGENES ANTES, Y DE VARIAS ESCENAS A LA VEZ ═══════════════════════════
    //
    // MEDIDO en una pasada real de 37 escenas: 13,0 min en total y 7,3 -- el 56% -- fueron 35
    // busquedas hechas UNA DETRAS DE OTRA, a 12 s cada una. El director es una sola llamada y el
    // render va por Canvas escena a escena; esto era lo unico grande que se podia solapar.
    //
    // SE PUEDE ADELANTAR porque la busqueda NO depende de la plantilla: `necesidadDeHueco` solo
    // usa la frase, el contexto y el elemento esencial i. El `slot` sirve para COLOCAR la imagen,
    // no para encontrarla. Jev puede seguir eligiendo estructura despues, en serie, que es lo que
    // mantiene la variedad entre escenas.
    //
    // CUANTAS BUSCAR LO DICE LA PLANTILLA, no una suposicion: la fase 1 ya eligio, y cada
    // plantilla declara sus huecos. Una escena de diagrama pide 0 y no entra; una de un solo hueco
    // busca UNA. Asi desaparecen las 33 descargas tiradas que medimos.
    const previasPorEscena = new Map<string, Awaited<ReturnType<typeof resolverImagenesDeEscena>>>();
    if (verificarImagenes && options.buscarFuera !== false) {
      const aBuscar = (record.structuredScenes as JsonRecord[]).filter(s => {
        return seBuscaImagenFuera(plantillaPorEscena.get(String(s.id)),
          decisions.find(x => x.id === s.id));
      });
      if (aBuscar.length) {
        const tope = topeConfigurado();
        const huecosTotales = aBuscar.reduce((n, s: JsonRecord) => n + plantillaPorEscena.get(String(s.id))!.huecos.length, 0);
        options.onProgress?.({ stage: 'search', message: `Buscando ${huecosTotales} imágenes de ${aBuscar.length} escenas, ${tope} a la vez.` });
        const comenzado = performance.now();
        const { errores } = await conConcurrencia(aBuscar, async (s: JsonRecord) => {
          const previas = await resolverImagenesDeEscena({
            escena: escenaImagenes(String(s.id)), cuantas: plantillaPorEscena.get(String(s.id))!.huecos.length,
            vertical: formatoCanonico === '9:16',
            deps: dependenciasProduccion({ carpeta: path.join(projectPath, 'externas'), vertical: formatoCanonico === '9:16',
              yaUsadas: externasUsadas, verificar, alProgreso: m => options.onProgress?.({ stage: 'search', message: s.id + ': ' + m }) }),
          });
          previasPorEscena.set(String(s.id), previas);
          return previas;
        }, { alTerminar: (hechas, total) => options.onProgress?.({ stage: 'search', message: `imágenes: ${hechas} de ${total} escenas` }) });
        record.metrics.searchMs = Math.round(performance.now() - comenzado);
        const fallidas = errores.filter(Boolean).length;
        options.onProgress?.({ stage: 'search', message: `Imágenes resueltas en ${(record.metrics.searchMs / 1000).toFixed(0)} s`
          + (fallidas ? ` (${fallidas} escenas se buscarán de nuevo al montarlas)` : '') });
      }
    }

    for (const scene of record.structuredScenes) {
      if (!scene.candidates.length) continue;
      // La plantilla ya se eligio en la FASE 1, antes de buscar. Volver a preguntarselo a Jev
      // costaria una llamada por escena y podria devolver OTRA, dejando las imagenes buscadas para
      // una estructura que ya no es la suya. Las escenas sin plantilla ya quedaron con su motivo.
      const yaElegida = plantillaPorEscena.get(String(scene.id));
      if (!yaElegida) continue;
      const { elegido } = yaElegida;

      // ── PREGUNTA 2: LAS IMAGENES, UNA POR HUECO Y POR SU PAPEL ─────────────────────────
      //
      // ANTES SE RELLENABA POR POSICION -- imagenes[0] al primer hueco, imagenes[1] al segundo --
      // con el filtro lexico de la escena entera. Eso llenaba SIEMPRE todos los huecos, asi que
      // el parte de faltantes salia vacio y la busqueda externa no tenia nada que cubrir. Era un
      // falso negativo: los huecos estaban llenos, no bien llenos.
      //
      // Cada hueco declara su PAPEL -- "protagonista o resultado", "factor de apoyo 1",
      // "estado inicial", 43 distintos -- y ese papel es la pregunta. Aqui "ninguna" SI es una
      // respuesta valida, y es la que convierte un hueco en un faltante con nombre.
      const plantillaIdx = (library.templates as JsonRecord[]).find(t => t.id === elegido.id);
      const huecosPlantilla: JsonRecord[] = Array.isArray(plantillaIdx?.imageSlots)
        ? plantillaIdx!.imageSlots as JsonRecord[] : [];
      const catalogoImagenes = (catalogs.get(claveCatalogo(scene.frames)) || [])
        .filter(c => c.kind === 'image');
      const imagenes: (string | null)[] = huecosPlantilla.map(() => null);
      const decisionesHueco: JsonRecord[] = [];
      // Se engancha AQUI, no al final: es la misma lista que se va rellenando, y asi una escena
      // que reviente despues conserva su parte de huecos en vez de salir muda.
      scene.decisionesHueco = decisionesHueco;
      /**
       * EL CATALOGO LOCAL, DESPUES DE LA WEB Y SOLO POR LO QUE LA WEB NO TRAJO.
       *
       * REGLA DE JOHN (02-11-2026). Antes esto corria PRIMERO, para los huecos de todas las
       * escenas, y la web completaba despues. MEDIDO sobre las 28 pasadas reales completas
       * guardadas desde el 22-10-2026:
       *
       *     catalogo local   599 huecos  ->    3 llenos   (0,5 %)
       *     busqueda web     596 huecos  ->  417 llenos   (70 %)
       *
       * Eran 599 llamadas a Jev -- unas 21 por video, en serie dentro del bucle de escenas --
       * para colocar tres imagenes, y la web llenaba el 70 % de esos mismos huecos despues. No es
       * que el catalogo se use mal: son 309 imagenes editoriales de otros temas, y lo dice el
       * comentario de `UMBRAL_LOCAL` mas abajo -- cuando el guion no va de eso, lo honesto es
       * declarar el hueco vacio. Resulta que eso es el 99,5 % de las veces.
       *
       * Asi que se invierte el orden y el catalogo queda de RESPALDO: solo se le pregunta por los
       * huecos que la web dejo vacios (179 de 596, el 30 %). Las tres veces que gana, sigue
       * ganando; las otras 596, no se gasta la llamada.
       *
       * DE PROPINA, ARREGLA UN DESALINEO. `cubrirHuecosVerificados` usa `previas[i]` para el hueco
       * i de la lista que recibe, y esa lista eran los huecos que el catalogo habia dejado vacios:
       * si el catalogo llenaba el hueco 0, la imagen ya resuelta para el elemento 0 se aplicaba al
       * hueco 1. Ahora la web los recibe todos y en su orden, asi que i es i.
       */
      const elegirDelCatalogo = async (yaCubiertos: ReadonlySet<string>) => {
      // Se comprueba al entrar en esta fase (ver JEV_UNAVAILABLE), pero TypeScript no puede
      // estrecharlo dentro de un cierre: se toma aqui, con el mismo error que alli.
      const jev = options.jev;
      if (!jev) throw Object.assign(new Error('No se inicializó el adaptador TypeSafe Jev.'), { code: 'JEV_UNAVAILABLE' });
      for (const [indiceHueco, hueco] of huecosPlantilla.entries()) {
        const papel = String(hueco.role || '');
        if (yaCubiertos.has(String(hueco.path))) {
          decisionesHueco.push({ slot: hueco.path, role: papel, elegida: null, propuesta: null,
            confianza: null, motivo: 'CUBIERTA_DESDE_LA_WEB', candidatos: 0 });
          continue;
        }
        const cortos = shortlistLocalCandidates(catalogoImagenes,
          scene.visualIntent + ' ' + papel + ' ' + (scene.requirements || []).join(' '));
        if (!cortos.length) {
          decisionesHueco.push({ slot: hueco.path, role: papel, elegida: null, motivo: 'SIN_CANDIDATOS' });
          continue;
        }
        options.onProgress?.({ stage: 'jev', message: 'Jev busca imagen para ' + scene.id + ' · ' + papel });
        const rh = await jev.select(
          { id: scene.id + '#' + String(hueco.path), visualIntent: scene.visualIntent + ' — ' + papel,
            requirements: [papel] }, cortos, 'jev-latest');

        // ── EL CATALOGO NO GANA POR SER EL CATALOGO ──────────────────────────────────────
        //
        // La regla era "el catalogo tiene preferencia siempre", y eso convertia una eleccion
        // floja en un veto contra una foto correcta de internet. Medido sobre un video real de
        // 69 escenas: de 121 huecos, Jev dijo "ninguna" en 71 -- o sea que SABE cuando no
        // encaja -- y de las 50 que eligio, el 38% iba por debajo de 0,50 de confianza y el 12%
        // por debajo de 0,30, con un minimo de 0,10.
        //
        // Lo que se veia en pantalla: un guion sobre disciplina ilustrado con una URNA
        // ELECTORAL ("Urna translucida con papeleta en blanco", etiquetas Democracia) y una
        // HUCHA ("Alcancia ceramica con ranura", etiquetas Ahorro). El catalogo son 309
        // imagenes editoriales de otros temas; cuando el guion no va de eso, lo honesto es
        // declarar el hueco vacio y dejar que la busqueda externa traiga lo que corresponde.
        const UMBRAL_LOCAL = 0.5;
        let elegidaId = rh?.candidate ? rh.candidate.id : null;
        let motivoDescarte: string | null = null;
        if (elegidaId && (rh?.confidence ?? 0) < UMBRAL_LOCAL) {
          motivoDescarte = 'CONFIANZA_BAJA';
          elegidaId = null;
        }

        // ── Y NO SE REPITE EL MISMO RECURSO EN EL MISMO VIDEO ────────────────────────────
        //
        // Medido en el mismo video: 50 huecos cubiertos con solo 24 recursos distintos. La
        // hucha salio OCHO veces y la urna SEIS. Repetir la imagen equivocada la vuelve mas
        // visible, no menos, y quien lo mira lo lee como un fallo de la aplicacion.
        if (elegidaId && recursosUsados.has(elegidaId)) {
          motivoDescarte = 'YA_USADA_EN_ESTE_VIDEO';
          elegidaId = null;
        }
        // ── LA IMAGEN DEL CATALOGO TAMBIEN SE MIRA ───────────────────────────────────────
        //
        // Jev elige por la DESCRIPCION de la imagen, no por lo que muestra. Asi paso un busto con
        // una bombilla por "la selva crece sobre un suelo pobre". Con verificacion visual, la
        // elegida se mira junto a la frase y se descarta si no la muestra.
        let verificacionLocal: JsonRecord | null = null;
        if (elegidaId && verificarImagenes) {
          const cat = catalogoImagenes.find(c => c.id === elegidaId);
          if (cat) {
            options.onProgress?.({ stage: 'jev', message: 'Se mira la imagen del catálogo para ' + scene.id + ' · ' + papel });
            verificacionLocal = await verificarDelCatalogo({ escena: escenaImagenes(scene.id), indiceHueco, archivo: cat.file,
              titulo: cat.id, descripcion: cat.description, ffmpeg: library.ffmpegPath, verificar });
            if (!verificacionLocal.acepta) { motivoDescarte = 'VERIFICACION_VISUAL'; elegidaId = null; }
          }
        }
        if (elegidaId) recursosUsados.add(elegidaId);
        imagenes[indiceHueco] = elegidaId;
        decisionesHueco.push({ slot: hueco.path, role: papel,
          // `elegida` es lo que ENTRA de verdad. Lo que Jev propuso y se descarto queda
          // aparte, para que el parte diga por que un hueco salio vacio teniendo candidato.
          elegida: elegidaId,
          propuesta: rh?.candidate ? rh.candidate.id : null,
          confianza: rh?.confidence ?? null,
          motivo: motivoDescarte || (rh?.candidate ? null : 'NINGUNA_ADECUADA'),
          candidatos: cortos.length, ...(verificacionLocal ? { verificacion: verificacionLocal } : {}) });
      }
      };

      try {
        options.onProgress?.({ stage: 'render', message: 'Canvas renderiza ' + scene.id + ' con ' + elegido.id });
        // LA DURACION DE LA ESCENA VIAJA HASTA EL RENDER. Sin este argumento se renderizaban
        // 3 segundos fijos aunque la frase durase 1,33, y el clip no cuadraba con lo que se oye.
        // EL TITULO QUE SE VE ES EL QUE ESCRIBIO EL DIRECTOR, no su instruccion interna.
        // `visualIntent` dice "Abrir con una accion dificil..." -- una acotacion de guion -- y
        // se estaba renderizando tal cual sobre el video. Si el director no mando titulo de
        // pantalla, se cae a lo de antes en vez de dejar el clip sin nada.
        const copia = decisions.find(d => d.id === scene.id);
        const tituloPantalla = String(copia?.onScreenTitle || scene.visualIntent);
        // SI EL DIRECTOR NO MANDA ROTULOS, SE CAE A `essentialElements`, NO A BLANCO.
        //
        // Medido en la primera tirada con rotulos propios: el director los manda a veces
        // -- R24 salio con {'APRENDER': 'TRABAJO', 'HACER': 'CONTENIDO'} -- y a veces no, y
        // entonces la plantilla quedaba con SEIS rotulos vacios, que se ve tan roto como los
        // heredados del preset.
        //
        // `essentialElements` ya existe en el contrato y es exactamente esto: de uno a tres
        // elementos visuales "realmente necesarios para comprender la idea", escritos por quien
        // dirigio la escena. Sirven de rotulo sin costar una llamada mas.
        // ── LOS CANDIDATOS DE ROTULO, EN ORDEN DE PREFERENCIA ───────────────────────────────
        //
        // Antes: los rotulos del director, o si no habia ninguno los `essentialElements`. Dos
        // problemas medidos en un video real. Los elementos esenciales DESCRIBEN la imagen
        // ("Título de la hipótesis", "Cubierta de cierre"), no la rotulan, y al recortarlos a 14
        // caracteres salian como "Título de la" y "Cubierta de". Y si el director mandaba solo
        // uno, el resto de huecos de rotulo quedaba en blanco y la plantilla pinta una pildora
        // vacia.
        //
        // Ahora se pasa la lista completa -- rotulos, elementos, detalles -- y `createTestConfig`
        // elige los que CABEN enteros, en ese orden.
        const rotulosPantalla = [
          ...((copia?.onScreenLabels || []) as string[]),
          ...((copia?.visualProposal?.essentialElements || []) as string[]),
          ...((copia?.visualProposal?.optionalDetails || []) as string[]),
        ];
        const pieDeFoto = String(copia?.onScreenCaption || '');
        // Los iconos van por FUNCION y el emparejamiento con las ranuras lo hace
        // `createTestConfig`, que es quien tiene resuelta la plantilla. Si la escena se
        // replanifica a otra, se rehace solo en la llamada de abajo.
        const iconosDelDirector = copia?.icons;
        let info = await createTestConfig(library, elegido.id,
          path.join(scenesDir, scene.id + '.json'), [], tituloPantalla, imagenes,
          undefined, Number(scene.duration), rotulosPantalla,
          { caption: pieDeFoto, iconosPorFuncion: iconosDelDirector });

        let cubiertosExternos: JsonRecord[] = [];
        // ── FASE 4: LA WEB VA PRIMERO, Y VA POR TODOS LOS HUECOS ─────────────────────────
        //
        // Hasta el 02-11-2026 el catalogo local elegia antes y esto solo completaba lo que el
        // catalogo hubiera dejado vacio -- "el catalogo tiene preferencia siempre". MEDIDO sobre
        // 28 pasadas reales: el catalogo llenaba 3 de 599 huecos y la web 417 de 596, asi que la
        // preferencia se la llevaba quien casi nunca acierta. Ahora los huecos entran vacios aqui
        // (ver `elegirDelCatalogo`), la web los ve todos, y el catalogo responde despues por lo
        // que quede.
        // Aqui habia un corte por `esDiagrama`: aunque la plantilla tuviera hueco, no se salia a
        // buscar. Cae con la regla de arriba -- si la estructura trae hueco, se intenta llenarlo --
        // y lo que no se encuentre lo tapa un icono. Una escena sin ninguna consulta no llega aqui.
        if ((info.vacios || []).length && options.buscarFuera !== false) {
          const consultas = (decisions.find(d => d.id === scene.id)?.searchQueries || []).filter(Boolean);
          const avisar = (m: string) => options.onProgress?.({ stage: 'search', message: scene.id + ': ' + m });
          // CON VERIFICACION (lo normal): consultas precisas del director, varias fuentes y un modelo con
          // vision que MIRA cada candidata junto a la frase. Sin ella, el flujo de antes (solo para medir).
          const fuera: { cubiertos: any[]; pendientes: { slot: string; role: string; motivo: string }[]; detalle?: any[] } = verificarImagenes
            ? await cubrirHuecosVerificados({
              escena: escenaImagenes(scene.id), vertical: formatoCanonico === '9:16',
              // Lo que la fase en paralelo ya resolvio para esta escena; el hueco i usa la previa i.
              previas: previasPorEscena.get(String(scene.id)),
              huecos: (info.vacios as JsonRecord[]).map(h => ({ slot: String(h.slot), role: String(h.role || ''), kind: String(h.kind || 'image') })),
              deps: dependenciasProduccion({ carpeta: path.join(projectPath, 'externas'), vertical: formatoCanonico === '9:16',
                yaUsadas: externasUsadas, verificar, alProgreso: avisar }),
            })
            : await cubrirHuecosFuera({
              faltantes: (info.vacios as JsonRecord[]).map(h => ({
                slot: String(h.slot), role: String(h.role || ''), kind: String(h.kind || 'image'),
                consultas: consultas as string[],
              })),
              carpeta: path.join(projectPath, 'externas'),
              vertical: formatoCanonico === '9:16',
              temasDeRespaldo: temasRespaldo,
              yaUsadas: externasUsadas,
              onProgress: avisar,
            });
          scene.busquedaExterna = { cubiertos: fuera.cubiertos.length, pendientes: fuera.pendientes };
          cubiertosExternos = fuera.cubiertos;
          // LA PRUEBA DE CADA IMAGEN: que se vio en ella, con que nota, y por que se descarto lo demas.
          if (fuera.detalle) scene.verificacionImagenes = fuera.detalle.map((d: JsonRecord) => ({
            slot: d.slot, role: d.role,
            elegida: d.resultado.elegida ? { fuente: d.resultado.elegida.fuente, id: d.resultado.elegida.id, encaja: d.resultado.elegida.encaja,
              ve: d.resultado.elegida.ve, titulo: d.resultado.elegida.titulo, consulta: d.resultado.elegida.consulta,
              pagina: d.resultado.elegida.pagina, autor: d.resultado.elegida.autor, licencia: d.resultado.elegida.licencia } : null,
            motivo: d.resultado.motivo || null, intentos: d.resultado.intentos }));
        }
        // ── Y DESPUES EL CATALOGO, SOLO POR LO QUE LA WEB NO TRAJO ──────────────────────
        //
        // Ver `elegirDelCatalogo`: 599 huecos por el catalogo daban 3 imagenes, y la web
        // llenaba 417 de esos mismos huecos despues. Preguntar primero a quien acierta el
        // 70 % y dejar al otro de respaldo ahorra la llamada en los huecos ya cubiertos.
        await elegirDelCatalogo(new Set(cubiertosExternos.map(c => String(c.slot))));
        // EL SEGUNDO ARMADO SE HACE SI LLENO CUALQUIERA DE LOS DOS, no solo la web.
        if (cubiertosExternos.length || imagenes.some(x => x)) {
          // SEGUNDO ARMADO con lo traido. Se rehace la configuracion entera en vez de
          // parchearla: asi el render usa un unico config coherente y no dos mitades.
          // El credito de la imagen es el de la que de verdad entra; el de las que no, no. Se
          // calcula con lo ya descargado porque el credito se escribe en la misma pasada.
          const primera = cubiertosExternos[0];
          const credito = primera ? [primera.autor ? 'Foto: ' + primera.autor : '', primera.proveedor]
            .filter(Boolean).join(' · ') : '';
          info = await createTestConfig(library, elegido.id,
            path.join(scenesDir, scene.id + '.json'), [], tituloPantalla, imagenes,
            cubiertosExternos.map(c => ({ slot: c.slot, file: c.file })), Number(scene.duration),
            rotulosPantalla, { caption: pieDeFoto, credito: credito, creditoUrl: primera?.pagina || '',
              iconosPorFuncion: iconosDelDirector });
          // SE REGISTRA LO COLOCADO, NO LO DESCARGADO. Antes se anotaba `cubiertosExternos`, que
          // es lo que llego a disco: una foto que el enlazador no pudo escribir en la
          // plantilla -- como `detailImage` de P03 -- constaba como "cubierta por Pexels" y el
          // fallo no se veia en ningun sitio. Ahora cada descarga se contrasta con lo que
          // `createTestConfig` dice haber puesto.
          const puestas = new Set((info.externas || []).map((e: JsonRecord) => String(e.slot)));
          scene.imagenesExternas = cubiertosExternos.filter(c => puestas.has(c.slot))
            .map(c => ({ slot: c.slot, proveedor: c.proveedor,
              idRemoto: c.idRemoto, consulta: c.consulta, autor: c.autor, licencia: c.licencia,
              // QUEDA POR ESCRITO si la imagen viene de un archivo con licencia o de la web abierta.
              // Es el dato que hace falta para revisar despues que se publica y que no.
              licenciaConocida: c.licenciaConocida !== false, pagina: c.pagina, sha256: c.sha256 }));
          scene.externasNoColocadas = cubiertosExternos.filter(c => !puestas.has(c.slot))
            .map(c => ({ slot: c.slot, proveedor: c.proveedor, consulta: c.consulta,
              motivo: 'se descargo pero el enlazador no pudo escribirla en ese hueco' }));
        }

        // ── SI FALTAN IMAGENES QUE CONCUERDEN, SE CAMBIA DE ESTRUCTURA: NO SE RELLENA ────────
        //
        // Jev eligio la plantilla ANTES de saber que imagenes habria. Si tras buscar y verificar quedan
        // huecos sin una imagen que muestre lo que dice la frase, un marco vacio -- o una imagen
        // equivocada para llenarlo -- es justo lo que no se quiere. Se vuelve a elegir estructura entre
        // las que se llenan con las imagenes que SI hay: las mismas imagenes, otra plantilla.
        let plantillaFinal = elegido;
        // La re-eleccion tambien vale ya para una escena de diagrama: su estructura pudo salir con
        // hueco, asi que un hueco vacio aqui es la misma señal que en cualquier otra escena.
        if (verificarImagenes && (info.vacios || []).length) {
          const obtenidas = ordenarObtenidas(huecosPlantilla, info.colocadas || [], imagenes, info.externas || []);
          // ── Y AQUI TAMBIEN SE MIRA LA VARIEDAD ────────────────────────────────────────────
          //
          // Esto faltaba, y se notaba en pantalla. La fase 1 descarta las plantillas de las tres
          // escenas anteriores y pone un tope por video; esta re-eleccion no hacia ni lo uno ni
          // lo otro, asi que Jev -- que decide cada escena por separado y tiene favoritas -- se
          // quedaba con la misma una y otra vez.
          //
          // MEDIDO en el montaje del 23-10-2026 (21 escenas, 60 plantillas, tope de la fase 1 = 2):
          // R46 salio SIETE veces. Dos por la fase 1, que es EXACTAMENTE su tope -- el filtro de
          // alli funciono al cien por cien --, y cinco por aqui, sin control, incluidas tres
          // escenas seguidas. Esas siete escenas eran 39,7 s de 116,6: un tercio del video con el
          // mismo dibujo.
          //
          // Y SE AGRAVA CUANDO NO HAY FOTOS: con alguna imagen, `mejores` son las pocas plantillas
          // que la usan y sale variado de casualidad (14 escenas replanificadas -> 11 plantillas
          // distintas en otro montaje). Con CERO imagenes, `mejores` son las 21 que se sostienen
          // sin foto y Jev elige libremente: 9 escenas -> solo 4 distintas.
          //
          // El tope se calcula sobre el conjunto entre el que SE ELIGE AQUI, no sobre el catalogo
          // entero, y la salvaguarda es la de siempre: si el filtro no deja nada, se le dan todas,
          // porque una estructura repetida es mejor que ninguna.
          const mejores = candidatasParaReeleccion<LocalCandidate>(scene.candidates, elegido.id,
            obtenidas.length, new Set(finalesEnOrden.slice(-VENTANA_SIN_REPETIR)), usoPlantillas,
            topeDeReuso(record.structuredScenes.length,
              (scene.candidates as JsonRecord[]).filter(c => c.kind === 'template').length));
          if (mejores.length) {
            options.onProgress?.({ stage: 'jev', message: scene.id + ': faltan imágenes que concuerden; Jev elige otra estructura para ' + obtenidas.length + ' imagen(es).' });
            const nuevaSel = await options.jev.select({ id: scene.id, visualIntent: scene.visualIntent, requirements: scene.requirements },
              mejores, 'jev-latest', { exigirEleccion: true });
            const nueva = nuevaSel?.candidate;
            if (nueva) {
              const tpl = (library.templates as JsonRecord[]).find(t => t.id === nueva.id);
              const huecosNuevos: JsonRecord[] = Array.isArray(tpl?.imageSlots) ? tpl!.imageSlots as JsonRecord[] : [];
              const codigos = huecosNuevos.map((_, i) => obtenidas[i]?.codigo ?? null);
              const externasNuevas = huecosNuevos.flatMap((h, i) => obtenidas[i]?.archivo ? [{ slot: String(h.path), file: String(obtenidas[i].archivo) }] : []);
              const primera = cubiertosExternos.find(c => externasNuevas.some(e => path.basename(e.file) === path.basename(String(c.file))));
              info = await createTestConfig(library, nueva.id, path.join(scenesDir, scene.id + '.json'), [], tituloPantalla, codigos,
                externasNuevas.length ? externasNuevas : undefined, Number(scene.duration), rotulosPantalla,
                { caption: pieDeFoto, credito: primera ? [primera.autor ? 'Foto: ' + primera.autor : '', primera.proveedor].filter(Boolean).join(' · ') : '',
                  creditoUrl: primera?.pagina || '', iconosPorFuncion: iconosDelDirector });
              scene.replanificada = { de: elegido.id, a: nueva.id, imagenes: obtenidas.length, huecosAntes: huecosPlantilla.length,
                motivo: 'faltaban imágenes que concordaran con la frase' };
              // El conteo tiene que seguir a la plantilla que SE MONTA: la que se abandona suelta
              // su hueco y la que entra ocupa uno. Sin esto, el tope contaria elecciones que no
              // llegaron a pantalla y frenaria plantillas que en realidad no se han usado.
              usoPlantillas.set(String(elegido.id), Math.max(0, (usoPlantillas.get(String(elegido.id)) || 0) - 1));
              usoPlantillas.set(String(nueva.id), (usoPlantillas.get(String(nueva.id)) || 0) + 1);
              plantillaFinal = nueva;
            }
          }
        }

        // Queda apuntada para que las tres escenas siguientes no repitan lo que esta ya monta.
        finalesEnOrden.push(String(plantillaFinal.id));

        const clipPath = path.join(clipsDir, scene.id + '.mp4');
        const r = await renderOne(library, info, clipPath, path.join(prevDir, scene.id + '.jpg'));
        renderMs += r.renderMs;
        const huella = await sha256(clipPath);
        scene.pendingReason = null;
        scene.render = { clipPath, sha256: huella, renderMs: r.renderMs,
          colocadas: info.colocadas, huecos: info.huecos };
        // ── EL PARTE DE FALTANTES DE ESTE CLIP ──────────────────────────────────────────
        //
        // Lo que la busqueda externa tiene que salir a cubrir, hueco por hueco, con su PAPEL y
        // su TIPO: el papel dice QUE buscar ("factor de apoyo 1", "estado inicial") y el tipo
        // dice QUE FORMA sirve -- un hueco `cutout` necesita transparencia y una foto de stock
        // no vale. Sin estos dos datos, buscar fuera seria adivinar.
        scene.faltantes = (info.vacios || []).map((h: JsonRecord) => ({
          slot: h.slot, role: h.role, kind: h.kind, required: h.required, fitModes: h.fitModes,
          consulta: [scene.visualIntent, h.role].filter(Boolean).join(' · '),
        }));
        scene.rechazadasPorTipo = info.rechazadas || [];
        selecciones.push({
          sceneId: scene.id,
          selectionOrigin: 'jev-real',
          jevRequestId: scene.selection.providerRequestId || scene.selection.localRequestId,
          chatgptResponseId: metadata.providerResponseId || record.modelRequest?.responseId || null,
          resourceId: plantillaFinal.id,
          renderPath: clipPath,
          sha256: huella,
          frames: scene.frames,
          confidence: scene.selection.confidence,
          startFrame: scene.startFrame,
          visualIntent: scene.visualIntent,
          // LAS CONSULTAS DEL DIRECTOR VIAJAN HASTA EL PROYECTO. Vivian solo en el acta de la
          // tirada, asi que el pase de stock -- que corre despues y desde otro sitio -- no tenia
          // con que buscar y se quedaba mirando `visualIntent`, que esta en español y describe la
          // intencion, no lo que se ve. Estas estan en ingles y las escribio quien dirigio.
          searchQueries: (decisions.find(d => d.id === scene.id)?.searchQueries || []) as string[],
          imagesPlaced: info.colocadas,
          // EL SUELO, POR ESCRITO. `iconos` son las ranuras propias de la plantilla; `iconosEnHuecos`
          // son huecos de FOTO que se quedaron sin imagen y los cubrió un icono; `huecosVacios` es lo
          // que ni siquiera eso pudo tapar. Esos tres números son los que dicen si de verdad no queda
          // ninguna escena en blanco, y cuánto está fallando la búsqueda.
          iconos: info.iconos,
          iconosEnHuecos: info.iconosEnHuecos,
          huecosVacios: info.vacios.length - info.iconosEnHuecos.length,
          verificacionImagenes: scene.verificacionImagenes ?? null,
          replanificada: scene.replanificada ?? null,
          // Lo que el pase de stock necesita para VERIFICAR cada plano contra la frase: que debe verse, y las consultas precisas.
          relacion: escenaImagenes(scene.id).relacion,
          elementos: escenaImagenes(scene.id).elementos,
          imageSearch: escenaImagenes(scene.id).imageSearch ?? null,
        });
        // ── LA PIEZA DE ESTA ESCENA EN EL TABLERO ───────────────────────────────────────────
        //
        // Los mismos datos que acaba de usar la plantilla: el titulo, los rotulos, el icono y las
        // fotos YA verificadas. REGLA DE JOHN (12-11-2026): cada pieza lleva imagen E icono. Por
        // eso, si la plantilla elegida no tenia hueco de foto y nadie salio a buscar, aqui se
        // busca UNA con el mismo buscador y el mismo verificador. Si la escena ya busco y no
        // encontro nada que concordara, no se repite la busqueda: daria lo mismo y cuesta.
        if (estiloVisuales === 'tablero') {
          try {
            // `path.resolve` y no `path.join`: la misma foto llega como `externas/x.jpg` desde la plantilla y
            // con barras de Windows desde la busqueda previa. Sin normalizar, el `Set` las tomaba por dos y la
            // pieza salia con LA MISMA foto dos veces (visto en el primer video real, 12-11-2026).
            const absoluta = (f: unknown) => path.resolve(projectPath, String(f));
            const previas = previasPorEscena.get(String(scene.id)) || [];
            const fotos = [...new Set([
              ...((info.externas || []) as JsonRecord[]).map(e => e?.file).filter(Boolean).map(absoluta),
              ...previas.map(r => r?.elegida?.file).filter(Boolean).map(absoluta),
            ])];
            // ── SIEMPRE UNA FOTO (regla de John, 12-11-2026) ──────────────────────────────────
            //
            // Si la pasada normal no dejo ninguna -- la plantilla no tenia hueco, o el verificador las
            // descarto por no llegar a 8 --, se busca UNA mas con el mismo buscador y el mismo
            // verificador, aceptando la nota del tablero (`UMBRAL_FOTO_TABLERO`). Va en su propio
            // `try`: si la busqueda falla, la pieza sale igualmente, con su icono.
            if (!fotos.length && verificarImagenes && options.buscarFuera !== false) {
              try {
                const escenaT = escenaImagenes(scene.id);
                const consultasT = escenaT.imageSearch?.queries?.length ? [...escenaT.imageSearch.queries] : escenaT.searchQueries;
                const r = await resolverImagen({ necesidad: necesidadDeHueco(escenaT, 0), consultas: consultasT, vertical: formatoCanonico === '9:16' },
                  dependenciasProduccion({ carpeta: path.join(projectPath, 'externas'), vertical: formatoCanonico === '9:16',
                    yaUsadas: externasUsadas, verificar,
                    alProgreso: (m: string) => options.onProgress?.({ stage: 'search', message: scene.id + ' (tablero): ' + m }) }),
                  { umbral: UMBRAL_FOTO_TABLERO });
                if (r.elegida) fotos.push(absoluta(r.elegida.file));
                scene.tableroBusqueda = { umbral: UMBRAL_FOTO_TABLERO, encaja: r.elegida?.encaja ?? null, ve: r.elegida?.ve ?? null,
                  fuente: r.elegida?.fuente ?? null, pagina: r.elegida?.pagina ?? null, motivo: r.motivo || null };
              } catch (e: any) {
                if (e?.fatalVerificacion) throw e;
                scene.tableroBusqueda = { umbral: UMBRAL_FOTO_TABLERO, error: String(e?.message || e).slice(0, 200) };
              }
            }
            if (!catalogoIconosTablero) catalogoIconosTablero = await nombresDeIconos(library.templateRoot);
            piezasTablero.push({ id: String(scene.id), frames: Number(scene.frames), frase: partirFrase(tituloPantalla),
              fotos: fotos.slice(0, 2), dato: datoDe(rotulosPantalla),
              icono: iconoParaPieza({ iconos: iconosDelDirector, consultas: escenaImagenes(scene.id).searchQueries || [],
                usados: iconosUsadosTablero, catalogo: catalogoIconosTablero }) });
          } catch (e: any) {
            if (e?.fatalVerificacion) throw e;
            // Sin pieza, esta escena se queda con su clip de plantilla; las demas siguen.
            scene.tableroPendiente = String(e?.message || e).slice(0, 300);
          }
        }
      } catch (e: any) {
        // SIN VERIFICAR NO SE SIGUE: si la verificacion visual no esta disponible, seguir colocando
        // imagenes a ciegas es exactamente lo que este paso existe para evitar.
        if (e?.fatalVerificacion) throw e;
        // UN FALLO DE RENDER NO TUMBA LA PASADA NI SE DISFRAZA: la escena queda pendiente con
        // su motivo y las demas siguen.
        scene.pendingReason = 'RENDER_FAILED';
        scene.pendingDetail = String(e?.message || e);
      }
      await save();
    }
    record.metrics.renderMs = renderMs || null;

    // ── ESTILO TABLERO: LOS CLIPS SE VUELVEN A DIBUJAR, TODOS JUNTOS ──────────────────────────
    //
    // Todos a la vez y no escena a escena porque el tablero es UNO: cada clip ensena tambien las
    // piezas vecinas, las que ya se contaron y las que esperan en penumbra, y eso no se sabe hasta
    // tener la lista entera. Cada clip sale con los MISMOS fotogramas que el de plantilla al que
    // sustituye, asi que el montaje no nota el cambio.
    //
    // SI FALLA, NO SE TOCA NADA: `selecciones` sigue apuntando a los clips de plantilla, que ya
    // estan renderizados y validados. De momento solo en vertical (el lienzo es 1080 x 1920).
    if (estiloVisuales === 'tablero' && piezasTablero.length) {
      if (formatoCanonico !== '9:16') {
        record.tablero = { omitido: 'el tablero solo sale en vertical; se dejan las plantillas' };
        options.onProgress?.({ stage: 'render', message: 'El estilo Tablero solo sale en vídeos verticales: se dejan las plantillas.' });
      } else {
        try {
          options.onProgress?.({ stage: 'render', message: 'Tablero: se dibujan ' + piezasTablero.length + ' piezas' });
          const t = await renderTablero({ piezas: piezasTablero, carpeta: projectPath, templateRoot: library.templateRoot,
            ffmpegPath: library.ffmpegPath, alProgreso: m => options.onProgress?.({ stage: 'render', message: m }) });
          const porEscena = new Map(t.clips.map(c => [c.id, c]));
          for (const s of selecciones) {
            const c = porEscena.get(String(s.sceneId));
            if (!c) continue;
            // El de plantilla queda apuntado: es la vuelta atras si se quiere comparar o deshacer.
            s.plantillaRenderPath = s.renderPath; s.plantillaSha256 = s.sha256;
            s.renderPath = c.clipPath; s.sha256 = c.sha256; s.estilo = 'tablero'; s.tableroFotos = c.conFoto;
          }
          for (const scene of record.structuredScenes) {
            const c = porEscena.get(String(scene.id));
            if (c && scene.render) scene.render = { ...scene.render, tablero: { clipPath: c.clipPath, sha256: c.sha256, fotos: c.conFoto } };
          }
          const sinFoto = t.clips.filter(c => !c.conFoto).length;
          record.tablero = { piezas: t.clips.length, conFoto: t.clips.length - sinFoto, sinFoto, renderMs: t.ms };
          options.onProgress?.({ stage: 'render', message: 'Tablero listo: ' + t.clips.length + ' piezas, ' + (t.clips.length - sinFoto) + ' con foto' +
            (sinFoto ? ' y ' + sinFoto + ' sin foto (van con icono)' : '') + '.' });
        } catch (e: any) {
          record.tablero = { error: String(e?.message || e).slice(0, 400) };
          options.onProgress?.({ stage: 'render', message: 'El tablero no se pudo dibujar; se dejan las plantillas. ' + String(e?.message || e).slice(0, 160) });
        }
      }
      await save();
    }

    // ── LO QUE CIERRA EL PUNTO 4 DE LA FASE 2: la seleccion se escribe EN EL PROYECTO ──────
    //
    // Hasta aqui todo vivia en el acta del intento, que la app no lee. `visualsSelections`
    // aparecia UNA sola vez en todo src/ y era una LECTURA: nadie la escribia. Esto es el
    // productor que faltaba.
    // EL EMPAREJAMIENTO CON EL ORIGINAL SE GUARDA PARA TODAS LAS ESCENAS, hayan renderizado
    // o no. Precisamente las que NO tienen Visual son las que mas probabilidad tienen de
    // cubrirse con material propio, asi que colgarlo de `visualsSelections` -- que solo existe
    // cuando hubo render -- las dejaria fuera.
    const emparejamientos = (decisions as JsonRecord[])
      .map(d => ({ sceneId: String(d.id), sourceStart: Number(d.sourceStart) }))
      .filter(x => Number.isFinite(x.sourceStart));
    if (selecciones.length || emparejamientos.length) {
      const estado = await readJson(statePath);
      if (selecciones.length) {
        const previas = Array.isArray(estado.visualsSelections) ? estado.visualsSelections : [];
        // Se reemplazan las de las mismas escenas y se conservan las demas: redirigir una escena
        // no puede borrar el trabajo de las otras.
        const tocadas = new Set(selecciones.map(x => x.sceneId));
        estado.visualsSelections = [...previas.filter((x: JsonRecord) => !tocadas.has(x.sceneId)), ...selecciones];
      }
      if (emparejamientos.length) {
        // `sourceStart` es -1 cuando el original no trata ese tema, y ese -1 hay que
        // conservarlo: es lo que impide poner un clip propio donde no viene a cuento.
        estado.sourceMatches = emparejamientos;
        estado.sourceMatchesFrom = sourceTranscript?.length ? 'emparejado' : 'tiempos-propios';
      }
      await writeJson(statePath, estado);
      record.persistedTo = statePath;
    }

    const completas = selecciones.length;
    const total = record.structuredScenes.length;
    record.status = completas === total ? 'complete' : completas ? 'partial' : 'selected-none';
    record.blocker = completas === total ? null
      : completas + ' de ' + total + ' escenas con Visual renderizado; el resto queda pendiente con su motivo.';
    await save();
    if (completas) {
      return { success: true, simulated: false, projectPath, directedClips: decisions.length,
        visualsRendered: completas, visualsTotal: total, persistedTo: statePath,
        modelRequest: { provider: quienDirige, requestedModel: modelId, actualModel: metadata.actualModelId,
          durationMs: record.metrics.modelInferenceMs, requestId: metadata.providerRequestId,
          responseId: metadata.providerResponseId },
        code: completas === total ? 'VISUALS_READY' : 'VISUALS_PARTIAL', error: record.blocker } as any;
    }
    return { success: false, simulated: false, projectPath, directedClips: decisions.length,
      modelRequest: { provider: quienDirige, requestedModel: modelId, actualModel: metadata.actualModelId,
        durationMs: record.metrics.modelInferenceMs, requestId: metadata.providerRequestId, responseId: metadata.providerResponseId },
      code: 'VISUALS_RENDER_PENDING', error: record.blocker };
  } catch (error: any) {
    record.status = 'blocked';
    record.blocker = String(error?.message || error);
    record.errorCode = typeof error?.code === 'string' ? error.code : 'VISUALS_DIRECTOR_FAILED';
    await save();
    return { success: false, simulated: false, projectPath, directedClips: record.decisions?.length || 0,
      modelRequest: record.modelRequest?.provider ? record.modelRequest : null,
      code: record.errorCode, error: record.blocker };
  }
}
