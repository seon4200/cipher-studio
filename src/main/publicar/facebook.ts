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

/** Una llamada a Graph con el token en la cabecera y los errores de Facebook traducidos. */
async function pedir(url: string, token: string, f: Fetcher): Promise<any> {
  let respuesta: Response;
  try {
    respuesta = await f(url, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e: any) {
    const esTiempo = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    throw new ErrorPublicar('RED', esTiempo
      ? 'Facebook no contestó en 20 segundos.'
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
