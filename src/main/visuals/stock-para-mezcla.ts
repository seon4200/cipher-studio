import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { cutMedia } from '../build/media';
import { revisarTramo } from './fotogramas-stock';
import { conConcurrencia } from './concurrencia';
import { assessStockCandidate } from '../build/stock-selection';
import { MAX_VISUALS_CLIP_FRAMES } from '../../shared/build-plan';
import { bajarDataUrl, verificadorSeguro } from './imagenes-escena';
import { MAX_CANDIDATAS_POR_LLAMADA, UMBRAL_ENCAJE, UMBRAL_RESCATE, type NecesidadVisual, type VerificacionImagenesInput, type VerificacionImagenesResult } from '../../shared/image-verification';

/**
 * STOCK DE VIDEO PARA LA MEZCLA, SIN QUE NADIE TENGA QUE APROBAR CLIP A CLIP.
 *
 * `mix-project.ts:9` lo dice en su cabecera: "Never invokes a network stock provider". El
 * mezclador solo REUTILIZA stock que ya este en el timeline en el segundo exacto de la escena.
 * En un proyecto recien dirigido no hay ninguno, asi que la cuota de stock -- el 30% de la
 * mezcla -- se quedaba vacia. Esto es el pase que la llena antes de mezclar.
 *
 * POR QUE NO SE PIDE REVISION HUMANA. El camino de construccion normal exige
 * VISUAL_REVIEW_REQUIRED (`providers.ts:377`): alguien mira el clip y lo aprueba. A 60 videos
 * de 5 minutos eso son ~2.160 aprobaciones al dia, que no es automatizable. Y el listón del
 * stock NO es el de las imagenes de plantilla: cuando un hueco pide "Einstein" y llega una
 * pared, eso es informacion falsa; el stock es ambiente, y un plano generico sobre el tema hace
 * su trabajo. Por eso aqui decide `assessStockCandidate`, que ya existia y es mas estricto que
 * la puerta de las imagenes: exige 0,67 de cobertura, dos terminos concretos como minimo, y
 * rechaza contradicciones (pide persona y las etiquetas dicen animal, etc.).
 *
 * SOLO SE ACEPTA `metadata-supported`. Lo que sale `pending-review` se descarta en vez de
 * colarse: la escena se queda sin stock y se dice, que es lo honesto.
 *
 * PEXELS NO SE USA AQUI, Y ESTA MEDIDO POR QUE: su API de video devuelve `tags: []` y no trae
 * `title`, asi que el evaluador no recibe NADA que juzgar y cae siempre a `pending-review`. No
 * es que el filtro sea duro: es que Pexels no da metadatos de video. Pixabay y Coverr si.
 *
 * MEDIDO con 12 consultas genericas contra Pixabay y Coverr: 52% de los candidatos en verde, y
 * 67% de las consultas con al menos uno. O sea, dos tercios del stock se llenan sin mirar nada.
 */

export interface EscenaStock {
  id: string;
  /** Segundo exacto en el que arranca, que es como `buildLocalMix` la encuentra. */
  startSeconds: number;
  durationSeconds: number;
  /** Las consultas que el director ya escribio para la escena. */
  consultas: string[];
  /**
   * LA RED DE SEGURIDAD, cuando la segunda consulta del director no servia de red.
   *
   * La escribe `red-de-seguridad.ts` y es el ULTIMO peldaño: se prueba justo antes de que la
   * escena se rinda, y solo entonces. Ver `escalones` y el bloque de rendirse.
   */
  rescate?: string;
  /** Que se oye y que debe verse: lo que el verificador compara con cada plano. Sin esto no se verifica. */
  contexto?: Omit<NecesidadVisual, 'consulta' | 'escenaId'>;
}

export interface ClipStock {
  id: string; sceneId: string; path: string; startSeconds: number; durationSeconds: number;
  proveedor: string; consulta: string; puntuacion: number; sha256: string;
  autor?: string; pagina?: string;
  /** La licencia que declaro la fuente, cuando la declara. Ver `Candidato.licencia`. */
  licencia?: string;
  /** Lo que el verificador VIO en la miniatura del plano y la nota que le dio (0-10). */
  verificacion?: { encaja: number; ve: string };
}

type Candidato = { proveedor: string; id: string; url: string; title: string; tags: string[];
  width: number; height: number; duracion: number; pagina?: string; autor?: string; miniatura?: string;
  /**
   * LA LICENCIA, CUANDO LA FUENTE LA DECLARA.
   *
   * Pixabay, Pexels y Coverr sirven una sola licencia para todo su catalogo, asi que no la
   * declaran por pieza. Wikimedia y el Internet Archive SI: alli conviven el dominio publico,
   * las Creative Commons que piden atribucion y las que prohiben el uso comercial o las obras
   * derivadas. Se guarda con el clip para que mas adelante se pueda saber QUE se uso y, si hace
   * falta, cambiarlo. Sin este dato, limpiar un video despues es imposible.
   */
  licencia?: string;
  /** La copia MAS PEQUEÑA del mismo plano, para mirarlo antes de bajarlo entero (ver abajo). */
  urlPrueba?: string };

/**
 * LAS CONSULTAS LARGAS NO ENCUENTRAN NADA, Y ESTA MEDIDO.
 *
 * "athlete standing running track" dio 0 verdes de 5; "city street walking people" dio 10 de 10.
 * Los bancos de stock indexan por conceptos sueltos, no por frases. Asi que ademas de la
 * consulta tal cual se prueba una version recortada a sus tres terminos mas concretos.
 */
const GENERICOS = new Set(['with', 'from', 'that', 'this', 'into', 'over', 'their', 'your',
  'about', 'before', 'after', 'while', 'being', 'very', 'more', 'most', 'some']);
function escalones(consultas: string[], rescate?: string): string[] {
  // PRIMERO LAS DOS DEL DIRECTOR, Y SOLO DESPUES LOS RECORTES.
  //
  // El orden importaba y estaba mal: se probaba la 1ª, luego un recorte de la 1ª, y solo
  // entonces la 2ª. Desde que el director escribe la 2ª deliberadamente generica
  // -- "antique clock", "night sky", "harbor boats" -- esa es la que rescata la escena, y se
  // estaba dejando para el cuarto intento detras de un recorte peor.
  const directas = consultas.map(c => String(c || '').trim()).filter(Boolean);
  const recortes: string[] = [];
  for (const limpia of directas) {
    const palabras = limpia.split(/\s+/).filter(w => w.length > 3 && !GENERICOS.has(w.toLowerCase()));
    if (palabras.length > 3) recortes.push(palabras.slice(0, 3).join(' '));
  }
  // LA RED DE SEGURIDAD VA LA ULTIMA, Y NO ES UN DESCUIDO. Ponerla antes le quitaria el sitio
  // a las consultas del director, y MEDIDO en el video de NVIDIA: de las 15 escenas de stock
  // cubiertas, 3 las cubrio la segunda consulta "rota" que esta red viene a complementar. Una
  // generica delante habria cambiado tres planos concretos buenos por tres de relleno.
  const todas = [...new Set([...directas, ...recortes])];
  const red = String(rescate || '').trim();
  return red && !todas.includes(red) ? [...todas, red] : todas;
}

/**
 * CUANTO SE BAJA DE CADA PLANO.
 *
 * El montaje sale a 1080x1920, asi que bajar 4K es tirar bytes. MEDIDO en un clip real de 10 s de
 * Pexels: 8,2 MB en 2160x3840 frente a 2,7 MB en 1080x1920 -- tres veces mas -- para acabar
 * escalandolo al mismo sitio. Y como la verificacion rechaza candidatos DESPUES de bajarlos, cada
 * rechazo tiraba esos 8 MB enteros.
 *
 * Se elige el fichero MAS PEQUEÑO que todavia cubra el lado corto de la salida. Por debajo de ese
 * lado el plano se AMPLIA, y la falta de nitidez se nota al lado de los textos de Canvas, que van
 * a 1080 nativo.
 *
 * `CIPHER_STOCK_LADO_MINIMO` sirve para medir otra cosa: a 540 son otros ~3x menos bytes, con el
 * plano ampliado al doble. No es el valor por defecto a proposito.
 */
function ladoMinimoStock(): number {
  const v = Number(process.env.CIPHER_STOCK_LADO_MINIMO);
  return Number.isFinite(v) && v >= 240 ? v : 1080;
}

/**
 * De los tamaños que ofrece un proveedor, el que conviene bajar.
 *
 * Primero la orientacion que toca; dentro de esa, el MAS PEQUEÑO que cubra el lado minimo. Si
 * ninguno llega -- un video que solo existe en 720 --, el mayor de los que hay: ampliar un poco es
 * mejor que no tener plano.
 */
/** La copia mas pequeña que ofrece el proveedor: la que se baja solo para MIRARLA. */
export function menorFichero<T extends { width?: unknown; height?: unknown }>(archivos: readonly T[]): T | undefined {
  const corto = (f: T) => Math.min(Number(f.width) || 0, Number(f.height) || 0) || Infinity;
  return [...archivos].sort((a, b) => corto(a) - corto(b))[0];
}

export function mejorFichero<T extends { width?: unknown; height?: unknown }>(archivos: readonly T[], vertical: boolean): T | undefined {
  const lado = ladoMinimoStock();
  const corto = (f: T) => Math.min(Number(f.width) || 0, Number(f.height) || 0);
  const esVertical = (f: T) => (Number(f.height) || 0) > (Number(f.width) || 0);
  const orienta = (f: T) => Math.abs(Number(esVertical(f)) - Number(vertical));
  return [...archivos].sort((a, b) =>
    orienta(a) - orienta(b)
    || Number(corto(b) >= lado) - Number(corto(a) >= lado)
    || (corto(a) >= lado ? corto(a) - corto(b) : corto(b) - corto(a)))[0];
}

/**
 * Baja la copia pequeña de un plano, la recorta como se montaria y mira sus tres fotogramas.
 *
 * Devuelve `encaja`, `no-encaja` o `no-se-pudo`. Lo ultimo NO descarta nada: si la copia pequeña
 * no se puede bajar o recortar, se sigue por el camino de siempre y se mira la buena. Esto es un
 * ATAJO para ahorrar descargas, no una puerta nueva por la que se pierdan planos.
 */
async function miraEnPequeno(o: {
  url: string; fetcher: typeof fetch; carpeta: string; escena: EscenaStock; consulta: string;
  ffmpeg: string; aspectRatio: string;
  verificar: (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;
}): Promise<'encaja' | 'no-encaja' | 'no-se-pudo'> {
  const base = path.join(o.carpeta, '.prueba-' + createHash('sha256').update(o.url).digest('hex').slice(0, 12));
  const crudo = base + '-crudo.mp4';
  const corte = base + '.mp4';
  try {
    const r = await o.fetcher(o.url, { signal: AbortSignal.timeout(45_000) });
    if (!r.ok) return 'no-se-pudo';
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length < 16 * 1024) return 'no-se-pudo';
    await fs.writeFile(crudo, bytes);
    await cutMedia(crudo, corte, 0, Math.round(o.escena.durationSeconds * 30),
      o.aspectRatio, undefined, undefined, 1, 'center', MAX_VISUALS_CLIP_FRAMES, true);
    const revision = await revisarTramo({ ffmpeg: o.ffmpeg, fichero: corte,
      inicio: 0, duracion: o.escena.durationSeconds,
      necesidad: { ...o.escena.contexto!, escenaId: o.escena.id, consulta: o.consulta },
      verificar: verificadorSeguro(o.verificar) });
    return revision.acepta ? 'encaja' : 'no-encaja';
  } catch (e) {
    // 'no-se-pudo' significa "mirare la copia buena": un verificador CAIDO no es eso, y
    // disfrazarlo mandaba al pase a bajar el fichero grande para chocar con el mismo muro.
    if ((e as { fatalVerificacion?: boolean })?.fatalVerificacion) throw e;
    return 'no-se-pudo';
  }
  finally { await fs.rm(crudo, { force: true }); await fs.rm(corte, { force: true }); }
}

/**
 * CUANTOS RESULTADOS PIDE CADA BUSQUEDA, Y POR QUE NO SON OCHO.
 *
 * Pedia 8, que es justo lo que el verificador mira (`MAX_CANDIDATAS_POR_LLAMADA`). Parecia
 * coherente y era un desperdicio: `seleccionarVerificados` ORDENA POR AFINIDAD y se queda con
 * los 8 mejores, asi que pedir mas no descarga ni una miniatura de mas ni gasta un token de
 * mas -- solo da mas donde elegir dentro de la MISMA peticion.
 *
 * Y la peticion es el recurso escaso de verdad. MEDIDO el 23-10-2026 con un video de 37
 * escenas: ~150 busquedas en un pase, Pexels respondiendo 429 "Throttle limit exceeded" y
 * Coverr 403; el pase acabo con 1 escena cubierta de 37 por quedarse solo con Pixabay. A 60
 * videos al dia ese muro llega siempre, asi que lo que hay que bajar es el NUMERO de llamadas
 * por candidato util, no la exigencia de concordancia.
 *
 * Los topes son los de cada API: Pixabay admite hasta 200 por pagina y Pexels hasta 80; Coverr
 * no documenta tope alto, asi que se le piden 50.
 */
const POR_PAGINA_PIXABAY = 80;
const POR_PAGINA_PEXELS = 80;
const POR_PAGINA_COVERR = 50;
/** Commons devuelve pocos por consulta; se piden mas por si alguno no trae miniatura. */
const POR_PAGINA_WIKIMEDIA = 20;
/**
 * EL INTERNET ARCHIVE: CATALOGO ENORME, PERO HAY QUE SABER PEDIRLE.
 *
 * MEDIDO el 23-10-2026 con los temas donde los bancos comerciales daban cero: "Los Alamos" 1.107
 * resultados, "airplane landing" 788, "Alan Turing" 271. Es la unica fuente que cubre lo
 * historico y lo documental, que es justo donde el stock comercial no existe.
 *
 * TRES COSAS QUE LO HACEN DISTINTO, y de ahi estos topes:
 *
 *   · La busqueda devuelve IDENTIFICADORES, no ficheros. Para saber que video hay dentro hace
 *     falta UNA PETICION MAS por candidato, asi que solo se piden los `ARCHIVE_A_MIRAR`
 *     primeros: con veinte serian veinte peticiones extra por consulta, y la peticion es el
 *     recurso escaso (ver `POR_PAGINA_PIXABAY`).
 *   · Hay piezas de 56 minutos y 315 MB -- programas enteros, a veces de YouTube re-subido --.
 *     Bajar eso para usar tres segundos es inviable, asi que se descartan por duracion y peso.
 *   · Cada item trae VARIOS tamaños del mismo video (13,4 MB y 5,5 MB del mismo material), y se
 *     coge el mas pequeño utilizable, igual que en Pixabay y Pexels.
 */
const ARCHIVE_A_MIRAR = 6;
const ARCHIVE_MAX_SEGUNDOS = 900;        // 15 minutos: mas alla es un programa, no un plano
const ARCHIVE_MAX_BYTES = 120 * 1048576; // bajar mas de esto para tres segundos no sale a cuenta

/** Commons pide un agente identificado con forma de contacto; sin el responde 403. */
const UA_COMMONS = 'CipherStudio/1.0 (editor de video; https://github.com/seon4200/cipher-studio)';

/**
 * LO MINIMO QUE PUEDE DURAR UN PLANO QUE SE VA A REPETIR.
 *
 * Antes se exigia que el plano cubriera la escena ENTERA y se tiraba todo lo demas ANTES de
 * mirarlo: en pasadas reales del usuario, "14 cortos para 6,3 s" y "8 cortos para 4,3 s" en
 * una sola consulta. Con los proveedores dando ocho candidatos utiles, ese era el descarte mas
 * caro de todos, y caia sobre planos que podian ser perfectos.
 *
 * Ahora un plano corto entra y se repite hasta cubrir la escena (ver `permitirBucle` en
 * `cutMedia`). El suelo esta en dos segundos porque por debajo el bucle SI canta: un plano de
 * un segundo repetido seis veces se lee como un error, no como ambiente.
 */
const MINIMO_PARA_REPETIR_S = 2;

/**
 * CUANTOS PLANOS SE TRAEN PARA UNA ESCENA LARGA.
 *
 * El pase paraba en el PRIMER plano aprobado de cada escena, asi que una escena de ocho
 * segundos cubierta por stock era un unico video corriendo ocho segundos. MEDIDO en un montaje
 * real de John: 17 de 35 trozos pasaban de 3,5 s, con `rachas del mismo recurso: 0` -- no eran
 * planos repetidos, era UN plano estirado. El mezclador ya sabe repartir una escena larga en
 * planos de 2 a 3,5 s (ver `local-mix.ts`), pero solo puede darle planos DISTINTOS si existen.
 *
 * El techo son dos por escena, y solo para las largas: cada plano de mas cuesta una descarga,
 * un recorte y una llamada de verificacion, y el objetivo es romper el bloque, no llenar el
 * video de cortes.
 */
const TOPE_PLANOS_POR_ESCENA = 2;

/**
 * CUANDO SE DEJA DE BUSCAR: CUATRO CONSULTAS SEGUIDAS SIN UN SOLO PLANO APROVECHABLE.
 *
 * Buscar un tema que no esta en los bancos cuesta MAS que encontrarlo. MEDIDO en el montaje del
 * 22-10-2026 (30 escenas, temas de interfaces de YouTube): una escena que encuentra plano tarda
 * de 10 a 32 s; una que no encuentra, de 31 a 64 s. El doble, porque antes de rendirse agotaba
 * su escalera entera de consultas. Las 16 escenas que no encontraron nada gastaron 104
 * consultas -- seis, siete y ocho cada una --, y cada consulta son cinco busquedas mas una
 * verificacion donde el modelo MIRA ocho planos: unos 10 s.
 *
 * Y NO HACIA FALTA NINGUNA DE ESAS: rastreando el registro, las escenas que SI se cubrieron lo
 * hicieron en el intento 1, 1, 1, 1, 3 y 3. Ninguna paso del tercero. Las escenas 0 y 3 dieron
 * cero aprobados en sus dos primeros intentos y cuajaron justo en el tercero, asi que el corte
 * va en el CUARTO: un intento de margen sobre lo medido.
 *
 * NO ES UN TOPE DE CONSULTAS, es un tope de consultas VACIAS SEGUIDAS, y la diferencia importa:
 * una escena que va encontrando candidatos aprobados -- aunque luego se caigan al bajarlos --
 * reinicia la cuenta y sigue buscando. Solo se rinde la que no encuentra NADA, que es el caso
 * que los partes describen una y otra vez: "ningun resultado quedo respaldado", nunca "encontre
 * pero no cuajo".
 */
const CONSULTAS_VACIAS_SEGUIDAS = 4;
const DURACION_PARA_SEGUNDO_PLANO_S = 4;

/**
 * UN PROVEEDOR AGOTADO NO SE VUELVE A LLAMAR EN ESTA PASADA.
 *
 * El aviso ya decia "no se usa en esta pasada" y era MENTIRA: se le seguia preguntando en cada
 * consulta. MEDIDO el 23-10-2026 en un video de 40 escenas: Coverr contesto 403 "Exceeded query
 * limit" y Pexels 429 "Throttle limit exceeded" en la primera decena, y aun asi recibieron las
 * ~160 peticiones restantes cada uno -- todas con la misma respuesta, cada una con su espera.
 *
 * Un 429 (vas muy rapido) o un 403/401 (cuota o clave) no cambian a mitad de pasada, asi que la
 * fuente se aparta y las demas siguen. Cada pase empieza con la lista limpia: el limite de
 * Pexels es por HORA, asi que mañana -- o dentro de un rato -- vuelve a servir.
 */
// LA MARCA DE «AGOTADO» ES DE TODA LA APP Y DURA UNA HORA (11-11-2026). Antes se borraba al empezar CADA pasada, y la
// fila de las pasadas (abajo) hacía que cada una volviera a preguntar a Pexels y recibiera otro 429: en la simulación,
// 7 peticiones pasaron a 13. El límite de Pexels es por hora, así que la marca caduca sola a la hora.
const AGOTADOS = new Map<string, number>();
const HORA_MS = 60 * 60 * 1000;
export function olvidarProveedoresAgotados(): void { AGOTADOS.clear(); }
function agotado(nombre: string): boolean {
  const hasta = AGOTADOS.get(nombre);
  if (hasta === undefined) return false;
  if (Date.now() < hasta) return true;
  AGOTADOS.delete(nombre);
  return false;
}
function apartar(nombre: string, estado: number): boolean {
  if (estado === 429 || estado === 403 || estado === 401) { AGOTADOS.set(nombre, Date.now() + HORA_MS); return true; }
  return false;
}

async function buscarPixabay(consulta: string, vertical: boolean, fetcher: typeof fetch, aviso?: (m: string) => void): Promise<Candidato[]> {
  if (!process.env.PIXABAY_API_KEY || agotado('pixabay')) return [];
  try {
    const r = await fetcher('https://pixabay.com/api/videos/?key=' +
      encodeURIComponent(process.env.PIXABAY_API_KEY) + '&q=' + encodeURIComponent(consulta) +
      '&per_page=' + POR_PAGINA_PIXABAY + '&safesearch=true&lang=en&video_type=all&order=popular', { signal: AbortSignal.timeout(20000) });
    if (!r.ok) {
      const fin = apartar('pixabay', r.status);
      aviso?.('pixabay respondió ' + r.status + (fin ? '; no se le vuelve a preguntar en esta pasada' : ': no se pudo buscar'));
      return [];
    }
    const d: any = await r.json();
    return (d.hits || []).map((h: any) => {
      // Pixabay entrega varios tamaños: se baja el mas pequeño que cubra la salida.
      const vs: any[] = Object.values(h.videos || {});
      const elegido = mejorFichero(vs.filter(v => v?.url), vertical);
      if (!elegido) return null;
      const prueba = menorFichero(vs.filter(v => v?.url));
      return { proveedor: 'pixabay', id: String(h.id), url: String(elegido.url),
        ...(prueba && prueba !== elegido && (prueba as any).url ? { urlPrueba: String((prueba as any).url) } : {}),
        title: '', tags: String(h.tags || '').split(',').map((s: string) => s.trim()).filter(Boolean),
        width: Number(elegido.width) || 0, height: Number(elegido.height) || 0,
        duracion: Number(h.duration) || 0, pagina: h.pageURL, autor: h.user,
        miniatura: elegido.thumbnail ? String(elegido.thumbnail) : undefined };
    }).filter(Boolean) as Candidato[];
  } catch { return []; }
}

async function buscarCoverr(consulta: string, fetcher: typeof fetch, aviso?: (m: string) => void): Promise<Candidato[]> {
  if (!process.env.COVERR_API_KEY || agotado('coverr')) return [];
  try {
    const r = await fetcher('https://api.coverr.co/videos?query=' + encodeURIComponent(consulta) +
      '&page_size=' + POR_PAGINA_COVERR + '&urls=true', { headers: { Authorization: 'Bearer ' + process.env.COVERR_API_KEY },
      signal: AbortSignal.timeout(20000) });
    // UN PROVEEDOR CON LA CUOTA AGOTADA NO ES "SIN RESULTADOS". Coverr respondia 403 "Exceeded query limit" y el pase
    // lo trataba como una busqueda vacia: el stock salia solo de Pixabay y nadie lo sabia.
    if (!r.ok) {
      const cuerpo: any = await r.json().catch(() => ({}));
      apartar('coverr', r.status);
      aviso?.('coverr respondió ' + r.status + (cuerpo?.message ? ': ' + String(cuerpo.message).slice(0, 80) : '') + '; no se usa en esta pasada');
      return [];
    }
    const d: any = await r.json();
    return ((d.hits || d.videos || []) as any[]).map(h => {
      const url = h.urls?.mp4_download || h.urls?.mp4 || h.urls?.mp4_preview;
      if (!url) return null;
      return { proveedor: 'coverr', id: String(h.id), url: String(url),
        title: String(h.title || ''), tags: Array.isArray(h.tags) ? h.tags.map(String) : [],
        width: Number(h.width) || 0, height: Number(h.height) || 0,
        duracion: Number(h.duration) || 0, pagina: h.urls?.share, autor: h.contributor_id,
        miniatura: String(h.poster || h.thumbnail || h.urls?.poster || '') || undefined };
    }).filter(Boolean) as Candidato[];
  } catch { return []; }
}

/**
 * WIKIMEDIA COMMONS: POCO MATERIAL, PERO DEL TEMA Y SIN CUOTA.
 *
 * MEDIDO el 23-10-2026 sobre los temas reales de los videos de John: los bancos comerciales se
 * quedaban sin nada justo donde mas falta hacia. Pixabay no tiene "cabina de avion con
 * pasajeros" -- devuelve vistas desde la ventanilla --, Pexels da 200 peticiones por hora y
 * Coverr tiene TRES videos para "sunflower field" (y uno es un elefante rosa).
 *
 * Commons devuelve pocos resultados -- cuatro por consulta -- pero son del tema y de verdad:
 * "Heliotropism in Helianthus annuus" (girasoles girando hacia el sol), "Airplane landing
 * batumi" en 2160x3840 VERTICAL, "Airplane evacuation". Y no tiene cuota de API que agotar.
 *
 * DECLARA LA LICENCIA PIEZA A PIEZA, a diferencia de los bancos comerciales: ahi conviven el
 * dominio publico, CC BY, CC BY-SA y alguna que prohibe el uso comercial. Se guarda con el clip
 * (ver `Candidato.licencia`) para poder saber despues que se uso.
 *
 * NO declara la duracion, asi que el candidato sale con `duracion: 0`, que en este modulo
 * significa "no se sabe" y deja pasar el plano: lo juzgan la miniatura y los tres fotogramas,
 * igual que a los demas.
 */
async function buscarWikimedia(consulta: string, fetcher: typeof fetch, aviso?: (m: string) => void): Promise<Candidato[]> {
  if (agotado('wikimedia')) return [];
  try {
    const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*'
      + '&generator=search&gsrnamespace=6&gsrlimit=' + POR_PAGINA_WIKIMEDIA
      + '&gsrsearch=' + encodeURIComponent(consulta + ' filemime:video/webm')
      + '&prop=imageinfo&iiprop=url|size|mime|extmetadata|user&iiurlwidth=480';
    const r = await fetcher(url, { headers: { 'User-Agent': UA_COMMONS }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) {
      const fin = apartar('wikimedia', r.status);
      aviso?.('wikimedia respondió ' + r.status + (fin ? '; no se le vuelve a preguntar en esta pasada' : ': no se pudo buscar'));
      return [];
    }
    const d: any = await r.json();
    const paginas: any[] = Object.values((d?.query?.pages) || {});
    return paginas.map(p => {
      const ii = (p.imageinfo || [])[0];
      if (!ii?.url || !/^video\//.test(String(ii.mime || ''))) return null;
      const meta = ii.extmetadata || {};
      const texto = (clave: string) => String(meta?.[clave]?.value ?? '')
        .replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();   // `Artist` viene en HTML
      const titulo = String(p.title || '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ');
      return { proveedor: 'wikimedia', id: String(p.pageid || p.title), url: String(ii.url),
        title: titulo, tags: titulo.split(/[^a-zA-Z0-9]+/).filter(Boolean),
        width: Number(ii.width) || 0, height: Number(ii.height) || 0,
        // Commons no declara la duracion: 0 significa "no se sabe" y deja que lo juzgue la mirada.
        duracion: 0, pagina: ii.descriptionurl,
        autor: texto('Artist') || String(ii.user || '') || undefined,
        licencia: texto('LicenseShortName') || texto('License') || undefined,
        miniatura: ii.thumburl ? String(ii.thumburl) : undefined };
    }).filter(Boolean) as Candidato[];
  } catch { return []; }
}

/** Segundos a partir de un `length` del Archive, que viene como "68.2" o como "1:08". */
function segundosDeArchive(valor: unknown): number {
  const t = String(valor ?? '').trim();
  if (!t) return 0;
  if (t.includes(':')) return t.split(':').reduce((n, parte) => n * 60 + (Number(parte) || 0), 0);
  return Number(t) || 0;
}

async function buscarArchive(consulta: string, fetcher: typeof fetch, aviso?: (m: string) => void): Promise<Candidato[]> {
  if (agotado('archive')) return [];
  try {
    const busqueda = 'https://archive.org/advancedsearch.php?q='
      + encodeURIComponent(consulta + ' AND mediatype:movies')
      + '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=licenseurl&fl%5B%5D=creator'
      + '&rows=' + ARCHIVE_A_MIRAR + '&output=json';
    const r = await fetcher(busqueda, { headers: { 'User-Agent': UA_COMMONS }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) {
      const fin = apartar('archive', r.status);
      aviso?.('archive respondió ' + r.status + (fin ? '; no se le vuelve a preguntar en esta pasada' : ': no se pudo buscar'));
      return [];
    }
    const d: any = await r.json();
    const docs: any[] = d?.response?.docs || [];
    // Los ficheros de cada item, en paralelo: es una peticion mas por candidato, y por eso son
    // pocos. Un item que falle no estorba a los demas.
    const porItem = await Promise.all(docs.map(async doc => {
      const ident = String(doc.identifier || '');
      if (!ident) return null;
      try {
        const m = await fetcher('https://archive.org/metadata/' + encodeURIComponent(ident),
          { headers: { 'User-Agent': UA_COMMONS }, signal: AbortSignal.timeout(20000) });
        if (!m.ok) return null;
        const meta: any = await m.json();
        const videos = (meta.files || []).filter((f: any) =>
          /\.mp4$/i.test(String(f.name || '')) &&
          segundosDeArchive(f.length) > 0 && segundosDeArchive(f.length) <= ARCHIVE_MAX_SEGUNDOS &&
          Number(f.size || 0) > 0 && Number(f.size) <= ARCHIVE_MAX_BYTES);
        if (!videos.length) return null;
        // El mas pequeño que sirva: el mismo material viene en varios pesos.
        const elegido = videos.reduce((a: any, b: any) => (Number(b.size) < Number(a.size) ? b : a));
        const base = 'https://archive.org/download/' + encodeURIComponent(ident) + '/';
        const titulo = String(doc.title || ident);
        return { proveedor: 'archive', id: ident, url: base + encodeURIComponent(String(elegido.name)),
          title: titulo, tags: titulo.split(/[^a-zA-Z0-9]+/).filter(Boolean),
          width: Number(elegido.width) || 0, height: Number(elegido.height) || 0,
          duracion: segundosDeArchive(elegido.length),
          pagina: 'https://archive.org/details/' + ident,
          autor: doc.creator ? String(doc.creator) : undefined,
          licencia: doc.licenseurl ? String(doc.licenseurl) : undefined,
          miniatura: 'https://archive.org/services/img/' + encodeURIComponent(ident) } as Candidato;
      } catch { return null; }
    }));
    return porItem.filter(Boolean) as Candidato[];
  } catch { return []; }
}

/**
 * PEXELS VUELVE, PORQUE EL MOTIVO DE SU EXCLUSION YA NO EXISTE.
 *
 * Estaba fuera por algo MEDIDO y cierto en su momento: su API de video devuelve `tags: []` y no
 * trae `title`, asi que el evaluador POR METADATOS no recibia nada que juzgar y todo caia a
 * `pending-review`. No era un filtro duro: es que Pexels no da metadatos de video.
 *
 * Pero ya no se juzga por metadatos, se juzga MIRANDO la imagen, y Pexels SI trae portada (`image`).
 * Con la verificacion visual su falta de etiquetas es irrelevante. MEDIDO el 2026-10-21: responde en
 * 0,4 s y devuelve portada en todos los resultados.
 *
 * Por eso solo entra cuando hay verificacion: sin ella volveria a no tener nada que juzgar.
 */
async function buscarPexels(consulta: string, vertical: boolean, fetcher: typeof fetch, aviso?: (m: string) => void): Promise<Candidato[]> {
  if (!process.env.PEXELS_API_KEY || agotado('pexels')) return [];
  try {
    const r = await fetcher('https://api.pexels.com/videos/search?query=' + encodeURIComponent(consulta) +
      '&per_page=' + POR_PAGINA_PEXELS + '&orientation=' + (vertical ? 'portrait' : 'landscape'),
      { headers: { Authorization: process.env.PEXELS_API_KEY, 'User-Agent': 'CipherStudio/1.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) {
      const fin = apartar('pexels', r.status);
      aviso?.('pexels respondió ' + r.status + (fin ? '; no se le vuelve a preguntar en esta pasada' : ': no se pudo buscar'));
      return [];
    }
    const d: any = await r.json();
    return ((d.videos || []) as any[]).map(v => {
      // Varios tamaños por video: se baja el mas pequeño que cubra la salida (ver `mejorFichero`).
      const files: any[] = (v.video_files || []).filter((f: any) => f?.link && /mp4/i.test(String(f.file_type || 'mp4')));
      const elegido = mejorFichero(files, vertical);
      if (!elegido) return null;
      const prueba = menorFichero(files);
      return { proveedor: 'pexels', id: String(v.id), url: String(elegido.link),
        ...(prueba && prueba !== elegido && prueba.link ? { urlPrueba: String(prueba.link) } : {}),
        // Sin etiquetas NI titulo: es lo que tiene Pexels, y por eso aqui manda lo que se VE.
        title: '', tags: [],
        width: Number(elegido.width) || 0, height: Number(elegido.height) || 0,
        duracion: Number(v.duration) || 0, pagina: v.url, autor: v.user?.name,
        miniatura: v.image ? String(v.image) : undefined };
    }).filter(Boolean) as Candidato[];
  } catch { return []; }
}

const palabras = (v: string) => new Set(String(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2));

/**
 * MIRA la miniatura de cada plano candidato junto a la frase y devuelve, de mejor a peor, los que
 * llegan al umbral. Un plano de stock se aprobaba por sus etiquetas ("el stock es ambiente"), y asi
 * salieron un globo terraqueo que mostraba Asia en una frase sobre Chad y el humo de un incendio
 * para "cae menos polvo del que se calculaba". Aqui se decide mirando.
 */
export async function seleccionarVerificados(o: { escena: EscenaStock; consulta: string; candidatos: Candidato[]; usados: Set<string>;
  verificar: (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>; fetcher: typeof fetch;
  /** Con que nota se aprueba. Por defecto `UMBRAL_ENCAJE`; el peldaño de rescate baja a `UMBRAL_RESCATE`. */
  umbral?: number;
}): Promise<Array<{ c: Candidato; a: { score: number }; ve: { encaja: number; ve: string } }>> {
  const umbral = o.umbral ?? UMBRAL_ENCAJE;
  const pedido = [...palabras(o.consulta)];
  const afinidad = (c: Candidato) => { const t = palabras(c.title + ' ' + c.tags.join(' ')); return pedido.length ? pedido.filter(p => t.has(p)).length / pedido.length : 0; };
  const validos = o.candidatos
    .filter(c => !o.usados.has(c.proveedor + ':' + c.id) && c.miniatura && (!c.duracion || c.duracion >= Math.min(o.escena.durationSeconds, MINIMO_PARA_REPETIR_S)))
    .sort((a, b) => afinidad(b) - afinidad(a));
  // ── LAS OCHO PLAZAS SE REPARTEN ENTRE PROVEEDORES, NO SE ADJUDICAN POR METADATOS ──────────
  //
  // Ordenar por afinidad y cortar en 8 dejaba a PEXELS FUERA SIEMPRE, y no por malo: su API de
  // video no devuelve `title` ni `tags` -- esta dicho tres funciones mas arriba --, asi que su
  // afinidad es 0,000 por definicion y nunca gana una plaza a un Pixabay con etiquetas.
  //
  // MEDIDO el 23-10-2026 con una consulta real ("hacker accessing computer"): 160 candidatos,
  // 80 de cada uno, y los 8 finalistas fueron 8 de Pixabay y 0 de Pexels. El video de 50
  // escenas acabo con 2 clips de stock. Y subir la pagina a 80 lo habia AGRAVADO: con 8+8
  // alguno de Pexels se colaba por puro azar; con 80+80, Pixabay copa las ocho.
  //
  // Repartiendo por turnos, cada fuente aporta sus mejores y el verificador -- que MIRA la
  // imagen y no las etiquetas -- decide entre material de las tres. La afinidad sigue mandando
  // DENTRO de cada proveedor, que es donde significa algo.
  const porProveedor = new Map<string, Candidato[]>();
  for (const c of validos) {
    const lista = porProveedor.get(c.proveedor);
    if (lista) lista.push(c); else porProveedor.set(c.proveedor, [c]);
  }
  const colas = [...porProveedor.values()];
  const utiles: Candidato[] = [];
  for (let vuelta = 0; utiles.length < MAX_CANDIDATAS_POR_LLAMADA && colas.some(q => q.length > vuelta); vuelta++)
    for (const cola of colas) {
      if (utiles.length >= MAX_CANDIDATAS_POR_LLAMADA) break;
      if (cola.length > vuelta) utiles.push(cola[vuelta]);
    }
  if (!utiles.length) return [];
  const bajadas = (await Promise.all(utiles.map(async c => ({ c, dataUrl: await bajarDataUrl([c.miniatura], o.fetcher) }))))
    .filter((x): x is { c: Candidato; dataUrl: string } => !!x.dataUrl);
  if (!bajadas.length) return [];
  const r = await verificadorSeguro(o.verificar)({
    necesidad: { ...o.escena.contexto!, escenaId: o.escena.id, consulta: o.consulta },
    candidatas: bajadas.map((x, k) => ({ id: 'c' + (k + 1), titulo: x.c.title || x.c.tags.slice(0, 6).join(', '), descripcion: '', fuente: x.c.proveedor, dataUrl: x.dataUrl })),
    // ── ESTO ES UN PLANO DE VIDEO, NO UNA FOTO DE PLANTILLA ────────────────────────────
    //
    // Se juzgaba con la vara de las fotos, que exige que la imagen SEA lo que dice la frase y
    // penaliza lo generico ("si valdria para otra frase, no pasa de 5"). Esa regla es correcta
    // para una foto con un rotulo al lado y equivocada para metraje de ambiente, que se ve unos
    // segundos mientras se narra.
    //
    // MEDIDO el 23-10-2026 sobre ocho escenas reales que se habian quedado SIN stock, con el
    // MISMO material y el MISMO umbral de 8: con la vara de la foto, 0 de 8; con la de video,
    // 5 de 8. Unos cables de red para "tu clave viajaba por los cables sin sobre" pasaban de 5 a
    // 9, y un avion para "viajo a Estados Unidos", de 5 a 9. Las otras tres siguen fuera porque
    // la frase nombra algo concreto -- Argentina, la Marina, un telefono fijo -- y un plano del
    // ambito no basta.
    medio: 'video',
  });
  return r.veredictos.filter(v => v.encaja >= umbral).sort((a, b) => b.encaja - a.encaja)
    .map(v => ({ c: bajadas[Number(v.id.slice(1)) - 1].c, a: { score: v.encaja / 10 }, ve: { encaja: v.encaja, ve: v.ve } }));
}

/**
 * Busca, descarga y recorta un clip de stock para cada escena que lo pida.
 *
 * Devuelve lo cubierto y lo que queda sin cubrir CON SU MOTIVO. Nunca rellena con algo que el
 * evaluador no haya respaldado: una escena sin stock creible se queda sin el y se dice.
 */
// LA FILA DE LAS PASADAS (11-11-2026, la pidió John: «que uno termine y siga el otro»). Todas las pasadas de stock de
// la app van UNA DETRÁS DE OTRA: así cada proyecto tiene la cuota entera y no compite con los demás por el mismo 429.
// Con la fila, borrar la marca de «agotado» al empezar cada pasada ya no pisa a nadie: la pasada anterior ha terminado.
// MEDIDO en la simulación de tres pasadas en paralelo (scratchpad sim-tres-stock.js): sin fila, cada 429 frenaba
// a unos y dejaba a otros sin Pexels, y los tres llegaban a 1 de 3 escenas.
let turnoStock: Promise<void> = Promise.resolve();
async function enTurnoDeStock<T>(trabajo: () => Promise<T>): Promise<T> {
  const anterior = turnoStock;
  let liberar!: () => void;
  turnoStock = new Promise<void>(r => { liberar = r; });
  await anterior.catch(() => {});
  try { return await trabajo(); } finally { liberar(); }
}

export async function traerStockParaEscenas(opciones: {
  escenas: EscenaStock[];
  carpeta: string;
  aspectRatio: string;
  fetcher?: typeof fetch;
  onProgress?: (mensaje: string) => void;
  /**
   * Para mirar TRES FOTOGRAMAS del clip ya recortado, que es lo que se vera de verdad. Sin ruta de
   * ffmpeg esa comprobacion se salta y vale lo que aprobo la miniatura, como hasta ahora.
   */
  ffmpeg?: string;
  /**
   * VERIFICACION VISUAL DE CADA PLANO. Con ella, un plano se acepta solo si su miniatura, MIRADA junto a la
   * frase, llega a UMBRAL_ENCAJE; y se deja de aprobar por etiquetas. Sin ella (o sin `contexto` en la escena)
   * se usa la aprobacion por metadatos de siempre.
   */
  verificar?: (input: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;
}): Promise<{ clips: ClipStock[]; pendientes: { sceneId: string; motivo: string }[] }> {
  return enTurnoDeStock(() => traerStockParaEscenasEnTurno(opciones));
}

async function traerStockParaEscenasEnTurno(opciones: Parameters<typeof traerStockParaEscenas>[0]): Promise<{ clips: ClipStock[]; pendientes: { sceneId: string; motivo: string }[] }> {
  const fetcher = opciones.fetcher || fetch;
  const vertical = opciones.aspectRatio === '9:16' || opciones.aspectRatio === 'vertical';
  await fs.mkdir(opciones.carpeta, { recursive: true });
  const clips: ClipStock[] = [];
  const pendientes: { sceneId: string; motivo: string }[] = [];
  // Un mismo plano no puede salir dos veces en el mismo video: se nota y parece un error.
  const usados = new Set<string>();
  // ── SI EL VERIFICADOR SE CAE, EL PASE NO SE TIRA A LA BASURA ──────────────────────────────
  //
  // MEDIDO (simulacion 22-10-2026): a +276 s la escena 2 estaba CUBIERTA y verificada, y un
  // AUTH_FAILED que escapo de otra escena mato el pase entero -- en pantalla, "se omite el
  // stock" y "Faltan 49,5 segundos", con el clip bueno en el suelo. La regla es "sin verificar
  // no se coloca nada", no "sin verificador se pierde tambien lo verificado".
  //
  // El primer fatal alza esta bandera con su motivo: su escena queda SIN plano, las que aun no
  // empezaron se rinden sin buscar -- seguir lanzando busquedas condenadas gasta cuota y tiempo
  // -- y lo ya aprobado SE CONSERVA. Nada revienta hacia fuera.
  let verificacionCaida: string | null = null;
  // Cada aviso de un proveedor se dice UNA vez, no en cada una de las 100 busquedas.
  const avisados = new Set<string>();
  const aviso = (m: string) => { if (!avisados.has(m)) { avisados.add(m); opciones.onProgress?.('stock: ' + m); } };

  // ── LAS ESCENAS, A LA VEZ ───────────────────────────────────────────────────────────────
  //
  // Iban UNA DETRAS DE OTRA, y cada una es buscar en tres sitios, bajar un video, recortarlo y
  // mirarlo: minutos. Catorce escenas en fila eran media hora para un video de un minuto. Los
  // visuales ya se buscaban en paralelo con este mismo ayudante; el stock no lo habia recibido.
  //
  // Cada escena devuelve LO SUYO en vez de empujarlo a una lista compartida: asi el orden del
  // resultado no depende de cual termine antes, que con varias a la vez cambia en cada pasada.
  const porEscena = await conConcurrencia(opciones.escenas, async escena => {
    const mios: ClipStock[] = [];
    const empezoEscena = Date.now();
    if (verificacionCaida)
      return { clips: mios, pendiente: { sceneId: escena.id,
        motivo: 'la verificación dejó de estar disponible: ' + verificacionCaida } };
    const peldanos = escalones(escena.consultas, escena.rescate);
    /**
     * ¿La red AÑADIO un peldaño? Se compara con la escalera sin ella en vez de mirar si la ultima
     * consulta coincide con la de rescate: `escalones` no la añade cuando ya estaba, y entonces
     * ese ultimo peldaño es del DIRECTOR y no puede llevarse el liston bajo del rescate.
     */
    const conRed = peldanos.length > escalones(escena.consultas).length;
    if (!peldanos.length)
      return { clips: mios, pendiente: { sceneId: escena.id, motivo: 'la escena no tiene consultas del director' } };
    // Una escena larga pide DOS planos para no quedarse en un bloque; una corta, uno.
    const planosQueBusca = escena.durationSeconds >= DURACION_PARA_SEGUNDO_PLANO_S
      ? TOPE_PLANOS_POR_ESCENA : 1;
    /** Ya se trajeron todos los planos que esta escena pedia: deja de buscar. */
    let completa = false;
    let ultimoFallo: string | null = null;
    /** Consultas seguidas que no dejaron ni un plano aprovechable (ver CONSULTAS_VACIAS_SEGUIDAS). */
    let vaciasSeguidas = 0;
    /** En que intento va la escena: sin este numero, el tope de arriba no se puede ajustar. */
    let intento = 0;
    for (let paso = 0; paso < peldanos.length; paso++) {
      const consulta = peldanos[paso];
      if (completa) break;
      intento++;
      /**
       * EL PELDAÑO DE RESCATE SE JUZGA CON SU PROPIO LISTON (ver `UMBRAL_RESCATE`).
       *
       * Es la consulta generica de la red de seguridad, el ultimo intento antes de rendirse.
       * Pedirle un 8 contra una frase que nombra cosas era pedirle que no fuera generica, que es
       * lo unico que se le pidio ser: MEDIDO el 02-11-2026, 183 resultados y 0 aprobados.
       */
      const esRescate = conRed && paso === peldanos.length - 1;
      opciones.onProgress?.('stock: buscando "' + consulta + '"'
        + (esRescate ? ' (rescate: aprueba desde ' + UMBRAL_RESCATE + '/10)' : ''));
      // LAS TRES A LA VEZ, no una detras de otra: cada una tarda ~0,5 s y esperarlas en fila
      // multiplicaba por tres el coste de cada consulta sin ganar nada.
      //
      // PEXELS SOLO CON VERIFICACION: no da etiquetas ni titulo, asi que sin alguien que MIRE el
      // plano no hay nada que juzgar y todo caeria a revision. Con verificacion, su falta de
      // metadatos da igual. Coverr volvio a responder (tuvo la cuota agotada varios dias).
      // WIKIMEDIA ENTRA SOLO CON VERIFICACION, por la misma razon que Pexels: sus titulos son
      // nombres de fichero ("Airplane landing batumi"), no etiquetas, asi que sin alguien que
      // MIRE el plano no hay metadatos que juzgar. Con verificacion eso da igual.
      const [dePixabay, deCoverr, dePexels, deWikimedia, deArchive] = await Promise.all([
        buscarPixabay(consulta, vertical, fetcher, aviso),
        buscarCoverr(consulta, fetcher, aviso),
        opciones.verificar ? buscarPexels(consulta, vertical, fetcher, aviso) : Promise.resolve([] as Candidato[]),
        opciones.verificar ? buscarWikimedia(consulta, fetcher, aviso) : Promise.resolve([] as Candidato[]),
        opciones.verificar ? buscarArchive(consulta, fetcher, aviso) : Promise.resolve([] as Candidato[]),
      ]);
      const candidatos = [...dePixabay, ...deCoverr, ...dePexels, ...deWikimedia, ...deArchive];
      // LA PUERTA, antes de descargar: no se gasta ancho de banda en lo que no vale.
      const verdesPorMetadatos = candidatos
        .filter(c => !usados.has(c.proveedor + ':' + c.id))
        .map(c => ({ c, a: assessStockCandidate(consulta, { title: c.title, tags: c.tags }) }))
        // EL CONTENIDO GENERADO POR IA PASA SI POR LO DEMAS ENCAJA.
        //
        // `assessStockCandidate` lo manda a revision con un motivo propio: "Las etiquetas
        // identifican contenido generado por IA". Medido sobre las 17 escenas de un proyecto
        // real, 14 candidatos de 343 salieron marcados asi. El usuario decidio explicitamente
        // que no le importa mientras encaje con lo que se busca, asi que se acepta cuando ESE
        // es el UNICO reparo; si ademas falla la pertinencia, sigue fuera.
        .filter(x => x.a.decision === 'metadata-supported' ||
          (x.a.reasons.length === 1 && /generado por IA/i.test(x.a.reasons[0])))
        // El plano tiene que dar para la escena entera; si no, al recortar se queda corto.
        .filter(x => !x.c.duracion || x.c.duracion >= Math.min(escena.durationSeconds, MINIMO_PARA_REPETIR_S))
        .sort((a, b) => b.a.score - a.a.score);
      // CON VERIFICACION se decide mirando cada plano; los metadatos solo ayudan a ordenar.
      let verdes: Array<{ c: Candidato; a: { score: number }; ve?: { encaja: number; ve: string } }> = verdesPorMetadatos;
      if (opciones.verificar && escena.contexto) {
        try {
          verdes = await seleccionarVerificados({ escena, consulta, candidatos, usados, verificar: opciones.verificar, fetcher,
            ...(esRescate ? { umbral: UMBRAL_RESCATE } : {}) });
        } catch (e) {
          // Un fatal del verificador no tumba el pase: esta escena queda sin plano con su motivo
          // y la bandera frena a las demas. Cualquier otro error sigue su camino de siempre.
          if (!(e as { fatalVerificacion?: boolean })?.fatalVerificacion) throw e;
          verificacionCaida = String((e as Error)?.message || e).slice(0, 160);
          break;
        }
      }
      // ── EL PARTE DE CADA CONSULTA, SIEMPRE, NO SOLO CUANDO NO QUEDA NADA ──────────────
      //
      // Antes solo se hablaba si no sobrevivia ninguno, asi que una escena que tardaba minutos
      // en descartar candidato tras candidato no decia NADA. Ahora cada consulta cuenta cuantos
      // trajo y por que se cayeron: sin esos numeros, "va lento" no se puede diagnosticar.
      const cortosDeDuracion = candidatos.filter(c => c.duracion && c.duracion < Math.min(escena.durationSeconds, MINIMO_PARA_REPETIR_S)).length;
      const yaUsados = candidatos.filter(c => usados.has(c.proveedor + ':' + c.id)).length;
      opciones.onProgress?.(`stock:   ${escena.id}: ${candidatos.length} resultados, `
        + `${verdes.length} aprobados`
        + (cortosDeDuracion ? `, ${cortosDeDuracion} cortos para ${escena.durationSeconds.toFixed(1)}s` : '')
        + (yaUsados ? `, ${yaUsados} ya usados` : '')
        + (!verdes.length && candidatos.length
          ? (opciones.verificar && escena.contexto ? ' — ninguno muestra lo que dice la frase'
            : ' — ninguno respaldado por sus metadatos') : ''));
      // La cuenta se reinicia en cuanto aparece UN candidato aprobado, aunque luego se caiga al
      // bajarlo: eso es una escena con material, y esas si merecen el resto de la escalera.
      vaciasSeguidas = verdes.length ? 0 : vaciasSeguidas + 1;

      for (const { c, a, ve } of verdes) {
        // ── SE RESERVA ANTES DE BAJARLO, NO DESPUES ───────────────────────────────────────
        //
        // Con las escenas en paralelo, entre elegir un plano y terminar de prepararlo caben
        // minutos, y en ese hueco otra escena lo elegiria tambien: el mismo plano saldria dos
        // veces en el video, que se nota y parece un error. Reservando aqui, la segunda escena
        // ya no lo ve. Si luego falla o no encaja, se suelta mas abajo para que otra lo pueda
        // aprovechar -- menos cuando es el PLANO el que no vale, que entonces no vale para nadie.
        const reserva = c.proveedor + ':' + c.id;
        if (usados.has(reserva)) continue;
        usados.add(reserva);
        /**
         * LA RESERVA POR CONTENIDO, no por identificador (ver donde se calcula el sha).
         *
         * Se declara aqui fuera para poder soltarla en el `catch`: si falla la MAQUINA -- la
         * descarga, el recorte -- ese video no se ha llegado a usar y tiene que volver al monton.
         */
        let mismoVideo: string | null = null;
        try {
          // ── SE MIRA EN UNA COPIA PEQUEÑA ANTES DE BAJAR LA BUENA ───────────────────────
          //
          // La comprobacion de los tres fotogramas es la que mas tiempo quito al stock, y no por
          // lo que cuesta en si -- una llamada de 2,2 s -- sino por lo que tira: un plano
          // rechazado se habia bajado ENTERO para nada. MEDIDO en un clip real de 10 s de
          // Pexels: 8,2 MB en 4K, 2,7 MB en 1080 y 0,4 MB en 360.
          //
          // Asi que primero se baja la copia pequeña y se miran AHI los fotogramas: el contenido
          // es el mismo, se ve igual de bien si el plano se va a otra cosa a mitad, y un rechazo
          // cuesta 0,4 MB en vez de 2,7. Solo si pasa se baja la buena.
          //
          // Cuando pasa, se baja dos veces (0,4 + 2,7): un 15% mas. Compensa en cuanto una de
          // cada siete se rechaza, y se rechazan muchas mas.
          let yaMirado = false;
          if (c.urlPrueba && opciones.ffmpeg && opciones.verificar && escena.contexto) {
            const previo = await miraEnPequeno({
              url: c.urlPrueba, fetcher, carpeta: opciones.carpeta, escena,
              consulta, ffmpeg: opciones.ffmpeg, verificar: opciones.verificar,
              aspectRatio: opciones.aspectRatio,
            });
            if (previo === 'no-encaja') {
              opciones.onProgress?.('stock: ' + escena.id + ' descarta ' + c.proveedor + ' sin bajarlo entero');
              continue;                                   // la reserva se queda: el plano no vale
            }
            yaMirado = previo === 'encaja';                // 'no-se-pudo' deja que lo mire luego
          }
          const r = await fetcher(c.url, { signal: AbortSignal.timeout(90000) });
          if (!r.ok) { usados.delete(reserva); continue; }
          const bytes = Buffer.from(await r.arrayBuffer());
          if (bytes.length < 16 * 1024) continue;
          const sha = createHash('sha256').update(bytes).digest('hex');
          // ── EL MISMO VIDEO NO SALE DOS VECES, AUNQUE EL BANCO LO LISTE CON OTRO ID ────────
          //
          // La reserva de arriba va por `proveedor:id`, y eso deja pasar el caso que de verdad se
          // ve en pantalla: el MISMO video listado con dos identificadores distintos. MEDIDO en el
          // montaje del 23-10-2026: el video `fdb3e0b7` entro en las escenas 8 y 9 -- seguidas --
          // y `a00682a9` en las 15 y 16, tambien seguidas. Son 10,6 s y 12,2 s del mismo plano
          // corriendo, que es justo lo que el reparto de fuentes y el techo de 3,5 s vienen a
          // evitar: ambos creian ver variedad porque los identificadores eran distintos.
          //
          // El sha de los BYTES descargados es lo unico que no miente. Se reserva aqui, que es el
          // primer momento en que se conoce, y se suelta en el `catch` si falla la maquina.
          mismoVideo = 'sha:' + sha;
          if (usados.has(mismoVideo)) {
            opciones.onProgress?.('stock: ' + escena.id + ' descarta ' + c.proveedor
              + ': es el mismo vídeo que ya salió en otra escena, con otro id');
            mismoVideo = null;                           // no era nuestro: no se suelta al salir
            continue;                                    // la reserva del id se queda: es un duplicado
          }
          usados.add(mismoVideo);
          const crudo = path.join(opciones.carpeta, sha.slice(0, 16) + '-crudo.mp4');
          await fs.writeFile(crudo, bytes);
          // Se recorta al formato y a la duracion EXACTA de la escena, igual que el camino
          // normal: `buildLocalMix` cuadra por segundos y un clip largo descuadraria el montaje.
          const destino = path.join(opciones.carpeta, escena.id + '-' + sha.slice(0, 8) + '.mp4');
          // EL TOPE DE VISUALES, NO EL DE CONSTRUCCION. Sin este argumento `cutMedia` usa su
          // valor por defecto -- 90 cuadros, 3 segundos -- y rechaza toda escena mas larga.
          //
          // Medido sobre 17 escenas reales: pasaron las de 2,76s (83 cuadros), 2,00s (60) y
          // 1,84s (55); se rechazaron las de 4,32s (130), 4,60s (138) y 4,40s (132). Tres
          // cubiertas de diecisiete, y el parte lo achacaba a falta de metadatos.
          //
          // El encuadre se recorta al centro llenando el cuadro, no se mete con barras negras:
          // 'center' usa scale=increase + crop, mientras que 'fit' rellenaria con negro.
          // `true`: un plano mas corto que la escena se repite en vez de tirarse.
          await cutMedia(crudo, destino, 0, Math.round(escena.durationSeconds * 30),
            opciones.aspectRatio, undefined, undefined, 1, 'center', MAX_VISUALS_CLIP_FRAMES, true);
          await fs.rm(crudo, { force: true });
          // ── Y AHORA SE MIRA EL CLIP YA RECORTADO ──────────────────────────────────────────
          //
          // La miniatura decidio que valia la pena bajarlo; esto comprueba que el TROZO que se va
          // a montar sigue mostrando lo que dice la frase. Un plano puede empezar bien y acabar en
          // otra cosa, y el espectador se queda mirando algo que no viene a cuento media escena.
          // Se queda con el PEOR de los tres fotogramas, no con la media.
          let revision: Awaited<ReturnType<typeof revisarTramo>> | undefined;
          if (!yaMirado && opciones.ffmpeg && opciones.verificar && escena.contexto) {
            revision = await revisarTramo({ ffmpeg: opciones.ffmpeg, fichero: destino,
              inicio: 0, duracion: escena.durationSeconds,
              necesidad: { ...escena.contexto, escenaId: escena.id, consulta },
              // POR EL CAMINO SEGURO: en crudo, un 401 de aqui salia como "descartado: 401" y se
              // seguia probando candidatos contra un verificador muerto, uno tras otro.
              verificar: verificadorSeguro(opciones.verificar) });
            if (!revision.acepta) {
              await fs.rm(destino, { force: true });
              // La reserva SE QUEDA: el plano no muestra lo que dice la frase, asi que tampoco
              // valdria para otra escena. Soltarlo seria invitar a bajarlo otra vez.
              opciones.onProgress?.('stock: ' + escena.id + ' descarta ' + c.proveedor + ': ' + revision.motivo);
              continue;                                      // se prueba el siguiente candidato
            }
          }
          mios.push({ id: 'stock-' + escena.id + '-' + sha.slice(0, 8), sceneId: escena.id,
            path: destino, startSeconds: escena.startSeconds, durationSeconds: escena.durationSeconds,
            proveedor: c.proveedor, consulta, puntuacion: a.score,
            sha256: createHash('sha256').update(await fs.readFile(destino)).digest('hex'),
            autor: c.autor, pagina: c.pagina, ...(c.licencia ? { licencia: c.licencia } : {}),
            ...(ve ? { verificacion: ve } : {}),
            // Que se vio en el tramo, segundo a segundo: la prueba de por que este plano entro.
            ...(revision?.fotogramas.length ? { fotogramas: revision.fotogramas, peorFotograma: revision.peor } : {}) });
          opciones.onProgress?.('stock: ' + escena.id + ' cubierta por ' + c.proveedor +
            ' (puntuacion ' + a.score.toFixed(2) + (ve ? '; se ve: ' + ve.ve : '') + ')');
          completa = mios.length >= planosQueBusca;
          if (completa) break;
          // Queda otro plano por traer para esta escena: se sigue con el siguiente candidato,
          // que ya esta verificado y descargado por el mismo camino.
          continue;
        } catch (error) {
          // UN VERIFICADOR CAIDO NO ES UN CANDIDATO MALO: antes esto lo trataba como fallo de
          // maquina y seguia probando candidatos contra un verificador muerto, 401 tras 401.
          if ((error as { fatalVerificacion?: boolean })?.fatalVerificacion) {
            usados.delete(reserva);                      // el plano no se llego a juzgar
            if (mismoVideo) usados.delete(mismoVideo);   // ni su contenido
            verificacionCaida = String((error as Error)?.message || error).slice(0, 160);
            break;
          }
          // EL CATCH MUDO COSTO HORAS. Decia "ningun resultado quedo respaldado por sus
          // metadatos" cuando la verdad era que el recorte fallaba por un tope de 3 segundos en
          // `validateMedia`. El motivo del fallo se dice, aunque se siga probando el siguiente.
          ultimoFallo = String((error as Error)?.message || error).slice(0, 120);
          // Aqui fallo la MAQUINA (descarga, recorte), no el plano: se suelta la reserva por si
          // a otra escena le sirve. Tambien la del contenido, por lo mismo.
          usados.delete(reserva);
          if (mismoVideo) usados.delete(mismoVideo);
          opciones.onProgress?.('stock:   ' + c.proveedor + ' descartado: ' + ultimoFallo);
        }
      }
      if (verificacionCaida) break;                      // sin verificador no hay mas que buscar
      // ── SE RINDE (ver CONSULTAS_VACIAS_SEGUIDAS) ─────────────────────────────────────
      if (vaciasSeguidas >= CONSULTAS_VACIAS_SEGUIDAS) {
        // ── ANTES DE RENDIRSE, LA RED DE SEGURIDAD ───────────────────────────────────────
        //
        // La escena se rinde a las cuatro consultas vacias seguidas, asi que un peldaño quinto
        // normal no se alcanza NUNCA. La red es justo eso -- el peldaño que solo tiene sentido
        // cuando todo lo demas fallo --, de modo que aqui se salta lo que quede de escalera y
        // se prueba. Si tampoco deja nada, entonces si se rinde, en la vuelta siguiente.
        if (conRed && paso < peldanos.length - 1) {
          opciones.onProgress?.('stock: ' + escena.id + ' agota las consultas del director; prueba la red de seguridad');
          paso = peldanos.length - 2;   // la vuelta siguiente coge la ultima
          vaciasSeguidas = 0;
          continue;
        }
        opciones.onProgress?.('stock: ' + escena.id + ' se rinde tras ' + vaciasSeguidas
          + ' consultas seguidas sin nada aprovechable; quedaban ' + (peldanos.length - intento)
          + ' por probar y no las va a necesitar');
        break;
      }
    }
    // El parte distingue "no habia nada" de "habia y fallo al traerlo", que son problemas
    // distintos y antes se confundian en el mismo mensaje.
    // Con UN plano la escena ya esta cubierta: el segundo es para que no sea un bloque, no un
    // requisito. Confundirlos reportaria "SIN plano" una escena que si tiene material.
    const cubierta = mios.length > 0;
    opciones.onProgress?.(`stock: ${escena.id} ${cubierta ? 'cubierta' : 'SIN plano'}`
      + (cubierta && mios.length > 1 ? ` con ${mios.length} planos` : '')
      + ` en ${Math.round((Date.now() - empezoEscena) / 1000)}s`
      + ` (intento ${intento} de ${peldanos.length})`);
    return { clips: mios, pendiente: cubierta ? null : { sceneId: escena.id,
      // El parte distingue "no habia nada" de "habia y fallo al traerlo", que son problemas
      // distintos y antes se confundian en el mismo mensaje.
      motivo: verificacionCaida
        ? 'la verificación dejó de estar disponible: ' + verificacionCaida
        : ultimoFallo
          ? 'habia candidatos pero ninguno se pudo preparar; ultimo fallo: ' + ultimoFallo
          : 'ningun resultado de ' + peldanos.length + ' consulta(s) quedo respaldado por sus metadatos' } };
  });

  for (const [i, r] of porEscena.resultados.entries()) {
    const error = porEscena.errores[i];
    if (error) {
      // Que una escena reviente no puede llevarse las demas: con todo en serie, esto paraba el
      // pase entero y el montaje se quedaba sin stock.
      pendientes.push({ sceneId: String(opciones.escenas[i]?.id ?? i),
        motivo: 'falló al preparar: ' + String((error as Error)?.message || error).slice(0, 120) });
      continue;
    }
    if (!r) continue;
    clips.push(...r.clips);
    if (r.pendiente) pendientes.push(r.pendiente);
  }
  if (verificacionCaida)
    opciones.onProgress?.('stock: la verificación se cayó a mitad del pase (' + verificacionCaida
      + '); se conservan ' + clips.length + ' clip(s) ya verificados y '
      + pendientes.length + ' escena(s) quedan sin plano');
  return { clips, pendientes };
}
