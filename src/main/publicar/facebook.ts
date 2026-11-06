/**
 * FACEBOOK · lectura de la cuenta para el apartado Publicar.
 *
 * Módulo puro: recibe el `fetcher` por parámetro igual que `src/main/youtube.ts`, así que
 * se prueba entero sin tocar la red (ver `tests/publicar-facebook.cjs`).
 *
 * Qué hace: con un token de usuario que John pega UNA vez, lee qué permisos concedió de
 * verdad y qué Páginas administra, cada una con su propio token de Página. Después el token
 * de usuario se tira: los tokens de Página que salen de un token de usuario de larga
 * duración no caducan, así que no hace falta guardarlo.
 *
 * Dos decisiones que no son cosméticas:
 *
 * 1. El token va en la cabecera `Authorization: Bearer`, no en la URL. Graph API acepta las
 *    dos formas, pero un token en la query string acaba en logs, en historiales y en
 *    cualquier proxy por medio.
 * 2. Se leen los permisos de verdad (`/me/permissions`) en vez de dar por hecho los que se
 *    pidieron en el login. Pedir no es tener: el usuario puede desmarcar permisos en la
 *    pantalla de Facebook y el login sigue saliendo bien.
 */

const VERSION = 'v25.0';
const GRAPH = 'https://graph.facebook.com/' + VERSION;

/**
 * El vídeo va por OTRO host. No es un capricho de Meta: graph-video está preparado para
 * aguantar subidas largas, y mandar un vídeo al host normal falla de formas raras.
 */
const GRAPH_VIDEO = 'https://graph-video.facebook.com/' + VERSION;

/** La tarea que Facebook exige, por Página, para poder publicar en ella. */
export const TAREA_PUBLICAR = 'CREATE_CONTENT';

/** Lo que necesita el apartado para imágenes. */
export const PERMISOS_IMAGEN = ['pages_show_list', 'pages_manage_posts', 'pages_read_engagement'];

/**
 * El permiso que abre la puerta de publicar, tanto una foto como un vídeo.
 *
 * MEDIDO el 5-11-2026 en el Depurador de tokens de Meta: un token recién generado para el
 * caso de uso «Administrar todos los aspectos de tu página» trae `pages_show_list`,
 * `pages_read_engagement`, `pages_manage_posts` y `public_profile` — y NINGÚN `publish_video`.
 * Meta ya no ofrece ese permiso en ese caso de uso; parece haber quedado para el vídeo en
 * directo, que va aparte como «Live Video API».
 *
 * Por eso el panel ya no mira `publish_video`: hacerlo dejaba un aviso de «sin permiso de
 * vídeo» que era falso, y un aviso que miente es peor que no tener aviso.
 */
export const PERMISO_PUBLICAR = 'pages_manage_posts';

export interface PaginaConToken {
  id: string;
  nombre: string;
  /** El Page Access Token. NUNCA sale del proceso principal. */
  token: string;
  tareas: string[];
}

export interface LecturaDeCuenta {
  permisos: string[];
  paginas: PaginaConToken[];
  /**
   * Páginas que Facebook listó SIN token de Página, por su nombre.
   *
   * Pasa, entre otros casos, cuando la Página pertenece a un portfolio comercial y el token
   * no tiene permiso para sacar su token. Antes estas Páginas se descartaban en silencio y
   * el usuario veía «solo una Página» sin ninguna explicación. Eso era un fallo: aquí no hay
   * fallbacks mudos.
   */
  sinToken: string[];
}

export type CodigoPublicar =
  | 'TOKEN_INVALIDO'      // Facebook dice que el token no vale (190) → volver a pegarlo
  | 'SIN_PAGINAS'         // el token es bueno pero no administra ninguna Página
  | 'FALTAN_PERMISOS'     // faltan permisos imprescindibles para publicar
  | 'TOKEN_MAL_FORMADO'   // lo pegado no tiene forma de token
  | 'LIMITE'              // Facebook está limitando las llamadas
  | 'RED'                 // no se pudo llegar a Facebook
  | 'HORA_INVALIDA'       // la hora de programación no vale
  | 'ARCHIVO'             // el archivo no se puede enviar
  | 'RESPUESTA_RARA';     // contestó algo que no se entiende

export class ErrorPublicar extends Error {
  constructor(readonly codigo: CodigoPublicar, mensaje: string, readonly reconectar = false) {
    super(mensaje);
    this.name = 'ErrorPublicar';
  }
}

/**
 * Comprueba que lo pegado tiene forma de token antes de gastar una llamada.
 * No valida que sea válido —eso solo lo sabe Facebook—, solo que no es una pegada sucia.
 */
export function limpiarToken(valor: unknown): string {
  if (typeof valor !== 'string') throw new ErrorPublicar('TOKEN_MAL_FORMADO', 'No se pegó ningún token.');
  const limpio = valor.trim();
  if (!limpio) throw new ErrorPublicar('TOKEN_MAL_FORMADO', 'El token está vacío.');
  if (limpio.length > 4096) throw new ErrorPublicar('TOKEN_MAL_FORMADO', 'Eso es demasiado largo para ser un token.');
  if (!/^[A-Za-z0-9._\-|]+$/.test(limpio)) {
    throw new ErrorPublicar('TOKEN_MAL_FORMADO',
      'El token tiene caracteres que no le corresponden. Cópialo otra vez, sin espacios ni saltos de línea.');
  }
  return limpio;
}

type Fetcher = typeof fetch;

/**
 * Una llamada a Graph con el token en la cabecera y los errores de Facebook traducidos.
 * Con `body` hace POST; sin él, GET. Subir una foto necesita bastante más tiempo que leer
 * una lista, por eso el plazo es regulable.
 */
async function pedir(url: string, token: string, f: Fetcher,
  extra?: { body?: BodyInit; timeoutMs?: number; metodo?: string }): Promise<any> {
  const plazo = extra?.timeoutMs ?? 20_000;
  let respuesta: Response;
  try {
    respuesta = await f(url, {
      method: extra?.metodo ?? (extra?.body ? 'POST' : 'GET'),
      headers: { Authorization: 'Bearer ' + token },
      body: extra?.body,
      signal: AbortSignal.timeout(plazo),
    });
  } catch (e: any) {
    const esTiempo = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    throw new ErrorPublicar('RED', esTiempo
      ? 'Facebook no contestó en ' + Math.round(plazo / 1000) + ' segundos.'
      : 'No se pudo llegar a Facebook. Mira la conexión.');
  }

  let cuerpo: any = null;
  try { cuerpo = await respuesta.json(); } catch { cuerpo = null; }

  const fallo = cuerpo?.error;
  if (fallo) {
    const codigo = Number(fallo.code);
    // 190: el token no vale o venció. 102: la sesión se cayó. Los dos se arreglan pegándolo de nuevo.
    if (codigo === 190 || codigo === 102) {
      throw new ErrorPublicar('TOKEN_INVALIDO',
        'Facebook rechazó el token (' + codigo + '). Saca uno nuevo y pégalo otra vez.', true);
    }
    // 4, 17, 32, 613: se pasó del límite de llamadas.
    if ([4, 17, 32, 613].includes(codigo)) {
      throw new ErrorPublicar('LIMITE', 'Facebook está limitando las llamadas. Prueba en unos minutos.');
    }
    throw new ErrorPublicar('RESPUESTA_RARA',
      'Facebook devolvió un error' + (fallo.message ? ': ' + fallo.message : ' sin explicación.'));
  }

  if (!respuesta.ok) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'Facebook respondió ' + respuesta.status + '.');
  }
  if (!cuerpo || typeof cuerpo !== 'object') {
    throw new ErrorPublicar('RESPUESTA_RARA', 'Facebook contestó algo que no se entiende.');
  }
  return cuerpo;
}

/** Los permisos CONCEDIDOS, no los pedidos. */
async function leerPermisos(token: string, f: Fetcher): Promise<string[]> {
  const cuerpo = await pedir(GRAPH + '/me/permissions', token, f);
  const filas = Array.isArray(cuerpo.data) ? cuerpo.data : [];
  return filas
    .filter((fila: any) => fila?.status === 'granted' && typeof fila?.permission === 'string')
    .map((fila: any) => fila.permission as string);
}

/**
 * Las Páginas con su token. Se siguen las páginas de resultados por si algún día hay
 * muchas; con un tope, para no quedarse dando vueltas si Facebook devuelve un `next` raro.
 */
async function leerPaginas(token: string, f: Fetcher): Promise<{ paginas: PaginaConToken[]; sinToken: string[] }> {
  let url: string | null = GRAPH + '/me/accounts?fields=id,name,access_token,tasks&limit=100';
  const paginas: PaginaConToken[] = [];
  const sinToken: string[] = [];

  for (let vuelta = 0; vuelta < 5 && url; vuelta++) {
    const cuerpo: any = await pedir(url, token, f);
    const filas = Array.isArray(cuerpo.data) ? cuerpo.data : [];
    for (const fila of filas) {
      if (!fila || typeof fila.id !== 'string') continue;
      const nombre = typeof fila.name === 'string' && fila.name.trim() ? fila.name : 'Página sin nombre (' + fila.id + ')';
      // Sin token de Página no se puede publicar en ella. Se anota con nombre y se cuenta;
      // descartarla sin decir nada dejaba al usuario viendo menos Páginas de las que tiene.
      if (typeof fila.access_token !== 'string' || !fila.access_token) {
        sinToken.push(nombre);
        continue;
      }
      paginas.push({
        id: fila.id,
        nombre,
        token: fila.access_token,
        tareas: Array.isArray(fila.tasks) ? fila.tasks.filter((t: any) => typeof t === 'string') : [],
      });
    }
    const siguiente = cuerpo?.paging?.next;
    url = typeof siguiente === 'string' && siguiente.startsWith('https://graph.facebook.com/') ? siguiente : null;
  }

  return { paginas, sinToken };
}

/**
 * Lee la cuenta entera de una vez: permisos y Páginas.
 * Lanza ErrorPublicar con un código que la pantalla sabe explicar.
 */
export async function leerCuenta(opciones: { userToken: string; fetcher?: Fetcher }): Promise<LecturaDeCuenta> {
  const token = limpiarToken(opciones.userToken);
  const f = opciones.fetcher || fetch;

  const permisos = await leerPermisos(token, f);
  const faltan = PERMISOS_IMAGEN.filter(p => !permisos.includes(p));
  if (faltan.length) {
    throw new ErrorPublicar('FALTAN_PERMISOS',
      'Al token le faltan permisos: ' + faltan.join(', ') + '. Vuelve a generarlo marcándolos.');
  }

  const { paginas, sinToken } = await leerPaginas(token, f);

  if (!paginas.length && !sinToken.length) {
    throw new ErrorPublicar('SIN_PAGINAS',
      'El token vale, pero esa cuenta no administra ninguna Página. La API solo publica en Páginas, no en perfiles.');
  }
  if (!paginas.length) {
    throw new ErrorPublicar('SIN_PAGINAS',
      'Facebook listó ' + sinToken.length + ' Página(s) — ' + sinToken.join(', ') +
      ' — pero no dio el token de ninguna. Suele pasar cuando pertenecen a un portfolio comercial: ' +
      'añade el permiso business_management al generar el token, o conecta el portfolio a la app.');
  }

  return { permisos, paginas, sinToken };
}

/** Si esta Página acepta publicaciones de este token. */
export function puedePublicarEn(pagina: Pick<PaginaConToken, 'tareas'>): boolean {
  return pagina.tareas.includes(TAREA_PUBLICAR);
}

/* ─────────────────────────── publicar una foto ─────────────────────────── */

/** Facebook no programa con menos de 10 minutos de margen. */
export const MINIMO_PROGRAMAR_MS = 10 * 60 * 1000;

/** Tope propio, para fallar con una frase clara en vez de con un error remoto confuso. */
export const MAXIMO_IMAGEN_BYTES = 25 * 1024 * 1024;

export interface ResultadoPublicacion {
  /** id de la foto o del vídeo subido. */
  idMedio: string | null;
  /** id del post en la Página. Facebook no siempre lo devuelve al programar. */
  idPost: string | null;
  /** Unix en segundos al que quedó programada, o null si salió al momento. */
  programadaPara: number | null;
}

/**
 * Pasa la hora elegida a lo que quiere Facebook, y de paso impide la hora imposible.
 *
 * NO valida el tope máximo a propósito: las fuentes se contradicen entre 30 días, 75 días y
 * 6 meses, así que cablear un número aquí sería inventarse una regla que mañana cambia. Si la
 * fecha es demasiado lejana, que lo diga Facebook con su propio mensaje, que será el correcto.
 */
export function validarProgramacion(cuandoMs: number, ahoraMs: number = Date.now()): number {
  if (!Number.isFinite(cuandoMs)) {
    throw new ErrorPublicar('HORA_INVALIDA', 'La fecha y la hora elegidas no se entienden.');
  }
  const margen = cuandoMs - ahoraMs;
  if (margen < MINIMO_PROGRAMAR_MS) {
    const minutos = Math.round(margen / 60000);
    throw new ErrorPublicar('HORA_INVALIDA',
      'Facebook no programa con menos de 10 minutos de margen, y esa hora está a ' +
      (minutos < 0 ? 'una hora que ya pasó' : minutos + ' minuto(s)') +
      '. Elige una más adelante, o publica ahora.');
  }
  return Math.floor(cuandoMs / 1000);
}

/**
 * Sube una imagen a una Página: al momento, o guardada para su hora.
 *
 * El archivo llega ya leído en bytes porque quien lo lee es el proceso principal; el token de
 * la Página sale del almacén cifrado y no pasa por la pantalla en ningún momento.
 */
export async function publicarFoto(o: {
  pageId: string;
  pageToken: string;
  archivo: { nombre: string; bytes: Uint8Array };
  mensaje?: string;
  /** Milisegundos epoch. null o ausente = publicar al momento. */
  programarPara?: number | null;
  ahora?: number;
  fetcher?: Fetcher;
}): Promise<ResultadoPublicacion> {
  const f = o.fetcher || fetch;

  if (!/^[0-9]{1,32}$/.test(o.pageId || '')) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'El identificador de la Página no tiene forma de serlo.');
  }
  const bytes = o.archivo?.bytes;
  if (!bytes || !bytes.length) {
    throw new ErrorPublicar('ARCHIVO', 'La imagen está vacía o no se pudo leer del disco.');
  }
  if (bytes.length > MAXIMO_IMAGEN_BYTES) {
    throw new ErrorPublicar('ARCHIVO',
      'La imagen pesa ' + Math.round(bytes.length / 1048576) + ' MB y el tope es ' +
      Math.round(MAXIMO_IMAGEN_BYTES / 1048576) + ' MB.');
  }

  // Se copia a un búfer propio en vez de pasar `bytes` directo. Dos motivos: TypeScript no
  // acepta un Uint8Array sobre ArrayBufferLike como parte de un Blob, y un Buffer de Node
  // puede ser una ventana sobre un búfer compartido más grande — mandarlo entero subiría
  // basura ajena pegada a la imagen.
  const copia = new Uint8Array(bytes.byteLength);
  copia.set(bytes);

  const form = new FormData();
  form.append('source', new Blob([copia]), o.archivo.nombre || 'imagen.jpg');

  const mensaje = typeof o.mensaje === 'string' ? o.mensaje.trim() : '';
  if (mensaje) form.append('message', mensaje);

  let programada: number | null = null;
  if (o.programarPara != null) {
    programada = validarProgramacion(o.programarPara, o.ahora ?? Date.now());
    // LOS DOS CAMPOS VAN SIEMPRE JUNTOS, y por eso se escriben en la misma rama.
    // Mandar scheduled_publish_time sin published=false publica al instante e ignora la hora
    // SIN avisar: es el fallo más silencioso de toda esta API, y aquí no puede ocurrir.
    form.append('published', 'false');
    form.append('scheduled_publish_time', String(programada));
  }

  // Subir tarda bastante más que leer una lista, de ahí los dos minutos.
  const cuerpo = await pedir(GRAPH + '/' + o.pageId + '/photos', o.pageToken, f,
    { body: form, timeoutMs: 120_000 });

  return {
    idMedio: typeof cuerpo.id === 'string' ? cuerpo.id : null,
    idPost: typeof cuerpo.post_id === 'string' ? cuerpo.post_id : null,
    programadaPara: programada,
  };
}

/* ─────────────────────────── lo que está programado ─────────────────────────── */

export interface Programada {
  id: string;
  /** El texto del post, recortado para la lista. */
  texto: string;
  /** Unix en segundos al que saldrá. */
  cuando: number;
  /** URL de la miniatura que da Facebook, o null. */
  miniatura: string | null;
  /** Nombre de la Página; lo rellena quien junta las de varias Páginas. */
  pagina?: string;
  /** Id de la Página: hace falta para saber con qué token cancelarla. */
  idPagina?: string;
}

/**
 * Lo que una Página tiene programado y todavía no ha salido.
 *
 * Esto es el corazón de la idea de John: CIPHER no guarda una lista propia de lo programado,
 * se la PIDE a Facebook cada vez. Así no hay dos verdades que puedan separarse — si borras
 * algo desde Business Suite, aquí deja de estar, y al revés.
 */
export async function leerProgramadas(o: {
  pageId: string;
  pageToken: string;
  fetcher?: Fetcher;
}): Promise<Programada[]> {
  const f = o.fetcher || fetch;
  if (!/^[0-9]{1,32}$/.test(o.pageId || '')) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'El identificador de la Página no tiene forma de serlo.');
  }

  const cuerpo = await pedir(
    GRAPH + '/' + o.pageId + '/scheduled_posts?fields=id,message,scheduled_publish_time,attachments{media}&limit=100',
    o.pageToken, f);

  const filas = Array.isArray(cuerpo.data) ? cuerpo.data : [];
  const salida: Programada[] = [];
  for (const fila of filas) {
    if (!fila || typeof fila.id !== 'string') continue;
    const cuando = Number(fila.scheduled_publish_time);
    salida.push({
      id: fila.id,
      texto: typeof fila.message === 'string' ? fila.message : '',
      cuando: Number.isFinite(cuando) ? cuando : 0,
      miniatura: fila?.attachments?.data?.[0]?.media?.image?.src ?? null,
    });
  }
  // De la más próxima a la más lejana: es el orden en que van a salir.
  return salida.sort((a, b) => a.cuando - b.cuando);
}

/**
 * Cancela una publicación programada. Esto BORRA el post en Facebook y no tiene vuelta atrás,
 * así que solo se llama desde un botón que el usuario pulsa a conciencia.
 */
export async function cancelarProgramada(o: {
  postId: string;
  pageToken: string;
  fetcher?: Fetcher;
}): Promise<void> {
  const f = o.fetcher || fetch;
  if (!/^[0-9_]{1,64}$/.test(o.postId || '')) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'Ese identificador de publicación no tiene forma de serlo.');
  }
  await pedir(GRAPH + '/' + o.postId, o.pageToken, f, { metodo: 'DELETE' });
}

/* ─────────────────────────── publicar un vídeo ─────────────────────────── */

/** Si Facebook devolviera siempre el mismo byte de inicio, no damos vueltas para siempre. */
const MAXIMO_BLOQUES = 4000;

export interface ProgresoSubida {
  enviados: number;
  total: number;
  bloque: number;
}

/**
 * Sube un vídeo a una Página en tres fases, que es como lo quiere Facebook:
 *
 *   start    → abre una sesión y dice qué trozo mandar primero
 *   transfer → se manda ese trozo; Facebook contesta cuál es el siguiente. Y así hasta el final.
 *   finish   → se cierra la sesión y AHÍ van el título, la descripción y la hora
 *
 * Partir el archivo no es una optimización: un export de CIPHER pesa cientos de megas y
 * mandarlo de una sola vez se cae a mitad de camino. Al ir por bloques, si la conexión falla
 * se sabe exactamente por qué byte iba.
 *
 * El archivo NO se carga entero en memoria: `leerTrozo` lee del disco solo el pedazo que toca.
 */
export async function publicarVideo(o: {
  pageId: string;
  pageToken: string;
  nombre: string;
  tamanoBytes: number;
  /** Devuelve los bytes del intervalo [desde, hasta). */
  leerTrozo: (desde: number, hasta: number) => Promise<Uint8Array>;
  titulo?: string;
  descripcion?: string;
  programarPara?: number | null;
  ahora?: number;
  fetcher?: Fetcher;
  onProgreso?: (p: ProgresoSubida) => void;
}): Promise<ResultadoPublicacion> {
  const f = o.fetcher || fetch;

  if (!/^[0-9]{1,32}$/.test(o.pageId || '')) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'El identificador de la Página no tiene forma de serlo.');
  }
  if (!Number.isFinite(o.tamanoBytes) || o.tamanoBytes <= 0) {
    throw new ErrorPublicar('ARCHIVO', 'El vídeo está vacío o no se pudo medir.');
  }

  // La hora se valida ANTES de subir un solo byte. Hacerlo al final significaría pasarse diez
  // minutos subiendo un archivo para que lo rechace por una hora mal puesta.
  let programada: number | null = null;
  if (o.programarPara != null) {
    programada = validarProgramacion(o.programarPara, o.ahora ?? Date.now());
  }

  const url = GRAPH_VIDEO + '/' + o.pageId + '/videos';

  // ── Fase 1: abrir la sesión ──
  const apertura = new FormData();
  apertura.append('upload_phase', 'start');
  apertura.append('file_size', String(o.tamanoBytes));
  const abierta = await pedir(url, o.pageToken, f, { body: apertura, timeoutMs: 60_000 });

  const sesion = typeof abierta.upload_session_id === 'string' ? abierta.upload_session_id : '';
  const idVideo = typeof abierta.video_id === 'string' ? abierta.video_id : null;
  if (!sesion) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'Facebook no abrió la sesión de subida del vídeo.');
  }

  let desde = Number(abierta.start_offset ?? 0);
  let hasta = Number(abierta.end_offset ?? 0);

  // ── Fase 2: los bloques ──
  let bloque = 0;
  while (desde < hasta) {
    if (++bloque > MAXIMO_BLOQUES) {
      throw new ErrorPublicar('RESPUESTA_RARA', 'La subida se alargó más allá de lo razonable y se paró.');
    }
    const trozo = await o.leerTrozo(desde, hasta);
    const copia = new Uint8Array(trozo.byteLength);
    copia.set(trozo);

    const envio = new FormData();
    envio.append('upload_phase', 'transfer');
    envio.append('upload_session_id', sesion);
    envio.append('start_offset', String(desde));
    envio.append('video_file_chunk', new Blob([copia]), o.nombre || 'video.mp4');

    const paso = await pedir(url, o.pageToken, f, { body: envio, timeoutMs: 300_000 });

    const siguiente = Number(paso.start_offset);
    if (!Number.isFinite(siguiente) || siguiente <= desde) {
      // Sin esta guarda, un Facebook que repitiera el offset dejaría la subida girando sola
      // y al usuario mirando una barra que no avanza, sin error y sin final.
      throw new ErrorPublicar('RESPUESTA_RARA',
        'La subida se quedó atascada en el byte ' + desde + ' de ' + o.tamanoBytes + '.');
    }
    desde = siguiente;
    hasta = Number.isFinite(Number(paso.end_offset)) ? Number(paso.end_offset) : hasta;

    o.onProgreso?.({ enviados: desde, total: o.tamanoBytes, bloque });
  }

  // ── Fase 3: cerrar, y solo aquí los datos del post ──
  const cierre = new FormData();
  cierre.append('upload_phase', 'finish');
  cierre.append('upload_session_id', sesion);

  const titulo = (o.titulo || '').trim();
  const descripcion = (o.descripcion || '').trim();
  if (titulo) cierre.append('title', titulo);
  if (descripcion) cierre.append('description', descripcion);
  if (programada != null) {
    // Los dos juntos, igual que en la foto y por el mismo motivo.
    cierre.append('published', 'false');
    cierre.append('scheduled_publish_time', String(programada));
  }

  const fin = await pedir(url, o.pageToken, f, { body: cierre, timeoutMs: 120_000 });

  return {
    idMedio: idVideo,
    idPost: typeof fin.post_id === 'string' ? fin.post_id : null,
    programadaPara: programada,
  };
}
