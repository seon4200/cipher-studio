// El tipo de error es el mismo de todo el apartado Publicar. Vive en facebook.ts por ser
// quien llegó primero; lo que importa es que haya UNO solo, porque `index.ts` decide con un
// `instanceof` si un fallo lleva código propio o es inesperado.
import { ErrorPublicar } from './facebook';

/**
 * YOUTUBE · conectar un canal y subir vídeos.
 *
 * Módulo puro: recibe el `fetcher` por parámetro igual que `facebook.ts`, así que se prueba
 * entero sin tocar la red.
 *
 * Dos diferencias con Facebook que explican por qué este archivo es distinto:
 *
 * 1. Facebook da un token por Página de una sola lectura. Google NO: el permiso se concede
 *    para UN canal, el que elijas en su pantalla. Para varios canales, varias conexiones.
 * 2. Facebook da tokens de Página que no caducan. Google da un `access_token` de una hora y
 *    un `refresh_token` permanente; hay que renovar antes de cada uso.
 */

const AUTORIZAR = 'https://accounts.google.com/o/oauth2/v2/auth';
const CANJEAR = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/youtube/v3';
const SUBIR = 'https://www.googleapis.com/upload/youtube/v3/videos';

/** Lo mínimo para subir. No se piden permisos de lectura que no hacen falta. */
export const ALCANCES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
];

/**
 * Google exige que cada bloque sea múltiplo de 256 KB, salvo el último. Si se manda un
 * tamaño que no lo es, la subida se rompe a mitad con un error que no lo explica.
 */
export const TAMANO_BLOQUE = 8 * 1024 * 1024;

export interface CanalDeYoutube {
  id: string;
  titulo: string;
}

export interface AccesoYoutube {
  accessToken: string;
  /** Solo llega la primera vez que el usuario concede el permiso. Hay que guardarlo. */
  refreshToken: string | null;
  /** Milisegundos epoch en los que el acceso deja de valer. */
  caducaEn: number;
}

type Fetcher = typeof fetch;

/** Traduce lo que devuelve Google a los mismos códigos que usa el resto del apartado. */
function fallar(cuerpo: any, estado: number): never {
  const codigo = cuerpo?.error?.code ?? estado;
  const mensaje = cuerpo?.error?.message || cuerpo?.error_description || cuerpo?.error || '';

  // invalid_grant es el que sale cuando el permiso venció o lo revocaste desde tu cuenta de
  // Google. Es el equivalente al 190 de Facebook: hay que volver a conectar el canal.
  if (cuerpo?.error === 'invalid_grant' || estado === 401) {
    throw new ErrorPublicar('TOKEN_INVALIDO',
      'Google rechazó el permiso de este canal. Vuelve a conectarlo.' + (mensaje ? ' (' + mensaje + ')' : ''), true);
  }
  if (estado === 403 && /quota|rateLimit|userRateLimit/i.test(String(mensaje))) {
    throw new ErrorPublicar('LIMITE', 'Se agotó la cuota diaria de YouTube. Prueba mañana.');
  }
  throw new ErrorPublicar('RESPUESTA_RARA',
    'YouTube respondió ' + codigo + (mensaje ? ': ' + mensaje : ' sin explicación.'));
}

async function pedir(url: string, f: Fetcher, init: RequestInit, plazoMs = 30_000): Promise<any> {
  let respuesta: Response;
  try {
    respuesta = await f(url, { ...init, signal: AbortSignal.timeout(plazoMs) });
  } catch (e: any) {
    const esTiempo = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    throw new ErrorPublicar('RED', esTiempo
      ? 'Google no contestó en ' + Math.round(plazoMs / 1000) + ' segundos.'
      : 'No se pudo llegar a Google. Mira la conexión.');
  }
  let cuerpo: any = null;
  try { cuerpo = await respuesta.json(); } catch { cuerpo = null; }
  if (!respuesta.ok) fallar(cuerpo, respuesta.status);
  return cuerpo ?? {};
}

/* ─────────────────────────── el permiso ─────────────────────────── */

/**
 * La dirección a la que se manda al usuario para que elija su canal y conceda el permiso.
 *
 * `access_type=offline` y `prompt=consent` no son opcionales: sin los dos, Google deja de
 * mandar el `refresh_token` a partir de la segunda vez, y entonces la conexión dura una hora
 * y se cae sin que nadie entienda por qué.
 */
export function urlDeAutorizacion(o: {
  clientId: string;
  redirectUri: string;
  challenge: string;
  state: string;
}): string {
  const p = new URLSearchParams({
    client_id: o.clientId,
    redirect_uri: o.redirectUri,
    response_type: 'code',
    scope: ALCANCES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: o.state,
    code_challenge: o.challenge,
    code_challenge_method: 'S256',
  });
  return AUTORIZAR + '?' + p.toString();
}

export async function canjearCodigo(o: {
  clientId: string;
  clientSecret: string;
  code: string;
  verifier: string;
  redirectUri: string;
  fetcher?: Fetcher;
  ahora?: number;
}): Promise<AccesoYoutube> {
  const f = o.fetcher || fetch;
  const cuerpo = await pedir(CANJEAR, f, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: o.clientId,
      client_secret: o.clientSecret,
      code: o.code,
      code_verifier: o.verifier,
      grant_type: 'authorization_code',
      redirect_uri: o.redirectUri,
    }).toString(),
  });

  if (typeof cuerpo.access_token !== 'string' || !cuerpo.access_token) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'Google no devolvió ningún permiso de acceso.');
  }
  return {
    accessToken: cuerpo.access_token,
    refreshToken: typeof cuerpo.refresh_token === 'string' ? cuerpo.refresh_token : null,
    caducaEn: (o.ahora ?? Date.now()) + Number(cuerpo.expires_in ?? 3600) * 1000,
  };
}

export async function refrescarAcceso(o: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  fetcher?: Fetcher;
  ahora?: number;
}): Promise<AccesoYoutube> {
  const f = o.fetcher || fetch;
  const cuerpo = await pedir(CANJEAR, f, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: o.clientId,
      client_secret: o.clientSecret,
      refresh_token: o.refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
  });

  if (typeof cuerpo.access_token !== 'string' || !cuerpo.access_token) {
    throw new ErrorPublicar('TOKEN_INVALIDO', 'Google no renovó el acceso de este canal. Vuelve a conectarlo.', true);
  }
  return {
    accessToken: cuerpo.access_token,
    // Al renovar NO vuelve a mandar el refresh_token: el que ya tienes sigue valiendo.
    refreshToken: typeof cuerpo.refresh_token === 'string' ? cuerpo.refresh_token : null,
    caducaEn: (o.ahora ?? Date.now()) + Number(cuerpo.expires_in ?? 3600) * 1000,
  };
}

/** El canal al que pertenece este permiso. Google devuelve UNO: el que se eligió al conceder. */
export async function canalDelAcceso(o: { accessToken: string; fetcher?: Fetcher }): Promise<CanalDeYoutube> {
  const f = o.fetcher || fetch;
  const cuerpo = await pedir(API + '/channels?part=snippet&mine=true', f, {
    headers: { Authorization: 'Bearer ' + o.accessToken },
  });

  const primero = Array.isArray(cuerpo.items) ? cuerpo.items[0] : null;
  if (!primero || typeof primero.id !== 'string') {
    throw new ErrorPublicar('SIN_PAGINAS',
      'Esa cuenta de Google no tiene ningún canal de YouTube. Crea uno y vuelve a conectar.');
  }
  return {
    id: primero.id,
    titulo: typeof primero.snippet?.title === 'string' ? primero.snippet.title : 'Canal sin nombre',
  };
}

/* ─────────────────────────── subir un vídeo ─────────────────────────── */

export interface ResultadoYoutube {
  idVideo: string | null;
  /** Unix en segundos al que quedó programado, o null si salió al momento. */
  programadaPara: number | null;
}

export interface ProgresoYoutube {
  enviados: number;
  total: number;
  bloque: number;
}

/** La hora tiene que estar en el futuro. YouTube no documenta un mínimo como el de Facebook. */
export function validarHoraYoutube(cuandoMs: number, ahoraMs: number = Date.now()): string {
  if (!Number.isFinite(cuandoMs)) {
    throw new ErrorPublicar('HORA_INVALIDA', 'La fecha y la hora elegidas no se entienden.');
  }
  if (cuandoMs <= ahoraMs) {
    throw new ErrorPublicar('HORA_INVALIDA', 'Esa hora ya pasó. Elige una más adelante, o publica ahora.');
  }
  return new Date(cuandoMs).toISOString();
}

/**
 * Sube un vídeo a YouTube por bloques.
 *
 * Son dos pasos, más simple que los tres de Facebook:
 *   1. Se abre una sesión con los datos del vídeo y Google devuelve una dirección en la
 *      cabecera `Location`.
 *   2. Se mandan los bytes a esa dirección por trozos. Mientras falte, contesta 308 con un
 *      `Range` que dice por dónde va; cuando termina, contesta 200 con el vídeo creado.
 *
 * El archivo no se carga entero en memoria: `leerTrozo` lee del disco lo que toca.
 */
export async function subirVideo(o: {
  accessToken: string;
  nombre: string;
  tamanoBytes: number;
  leerTrozo: (desde: number, hasta: number) => Promise<Uint8Array>;
  titulo: string;
  descripcion?: string;
  /** Milisegundos epoch. null o ausente = público al momento. */
  programarPara?: number | null;
  /** Obligatorio para YouTube: si el vídeo está hecho para niños. */
  paraNinos?: boolean;
  categoria?: string;
  tipoMime?: string;
  ahora?: number;
  fetcher?: Fetcher;
  onProgreso?: (p: ProgresoYoutube) => void;
}): Promise<ResultadoYoutube> {
  const f = o.fetcher || fetch;

  if (!Number.isFinite(o.tamanoBytes) || o.tamanoBytes <= 0) {
    throw new ErrorPublicar('ARCHIVO', 'El vídeo está vacío o no se pudo medir.');
  }
  const titulo = (o.titulo || '').trim();
  if (!titulo) {
    throw new ErrorPublicar('ARCHIVO', 'YouTube no acepta un vídeo sin título.');
  }

  // La hora se valida ANTES de subir un solo byte, igual que en Facebook: rechazarla al final
  // significaría tirar diez minutos de subida por una fecha mal puesta.
  let publicarEn: string | null = null;
  let programada: number | null = null;
  if (o.programarPara != null) {
    publicarEn = validarHoraYoutube(o.programarPara, o.ahora ?? Date.now());
    programada = Math.floor(o.programarPara / 1000);
  }

  const metadatos = {
    snippet: {
      title: titulo.slice(0, 100),
      description: (o.descripcion || '').slice(0, 5000),
      categoryId: o.categoria || '22',
    },
    status: {
      // Programar en YouTube es subirlo privado con su hora: él lo hace público solo.
      privacyStatus: publicarEn ? 'private' : 'public',
      ...(publicarEn ? { publishAt: publicarEn } : {}),
      selfDeclaredMadeForKids: !!o.paraNinos,
    },
  };

  // ── Paso 1: abrir la sesión ──
  let apertura: Response;
  try {
    apertura = await f(SUBIR + '?uploadType=resumable&part=snippet,status', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + o.accessToken,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(o.tamanoBytes),
        'X-Upload-Content-Type': o.tipoMime || 'video/mp4',
      },
      body: JSON.stringify(metadatos),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new ErrorPublicar('RED', 'No se pudo abrir la subida en YouTube. Mira la conexión.');
  }
  if (!apertura.ok) {
    let cuerpo: any = null;
    try { cuerpo = await apertura.json(); } catch { /* sin cuerpo */ }
    fallar(cuerpo, apertura.status);
  }

  const sesion = apertura.headers.get('location') || apertura.headers.get('Location');
  if (!sesion) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'YouTube no devolvió la dirección de subida.');
  }

  // ── Paso 2: los bloques ──
  let desde = 0;
  let bloque = 0;
  while (desde < o.tamanoBytes) {
    const hasta = Math.min(desde + TAMANO_BLOQUE, o.tamanoBytes);
    const trozo = await o.leerTrozo(desde, hasta);
    const copia = new Uint8Array(trozo.byteLength);
    copia.set(trozo);
    bloque++;

    let paso: Response;
    try {
      paso = await f(sesion, {
        method: 'PUT',
        headers: {
          'Content-Length': String(copia.byteLength),
          'Content-Range': 'bytes ' + desde + '-' + (desde + copia.byteLength - 1) + '/' + o.tamanoBytes,
        },
        body: copia,
        signal: AbortSignal.timeout(300_000),
      });
    } catch {
      throw new ErrorPublicar('RED',
        'Se cortó la subida en el byte ' + desde + ' de ' + o.tamanoBytes + '. No se envió entero.');
    }

    if (paso.status === 308) {
      // Falta más. Google dice por dónde va en el Range; si no lo manda, seguimos por donde
      // nos quedamos, que es lo que acabamos de enviar.
      const rango = paso.headers.get('range') || paso.headers.get('Range');
      const fin = rango ? Number(rango.split('-')[1]) : NaN;
      const siguiente = Number.isFinite(fin) ? fin + 1 : hasta;
      if (siguiente <= desde) {
        throw new ErrorPublicar('RESPUESTA_RARA', 'La subida se quedó atascada en el byte ' + desde + '.');
      }
      desde = siguiente;
      o.onProgreso?.({ enviados: desde, total: o.tamanoBytes, bloque });
      continue;
    }

    if (paso.ok) {
      let cuerpo: any = null;
      try { cuerpo = await paso.json(); } catch { cuerpo = null; }
      o.onProgreso?.({ enviados: o.tamanoBytes, total: o.tamanoBytes, bloque });
      return {
        idVideo: typeof cuerpo?.id === 'string' ? cuerpo.id : null,
        programadaPara: programada,
      };
    }

    let cuerpo: any = null;
    try { cuerpo = await paso.json(); } catch { /* sin cuerpo */ }
    fallar(cuerpo, paso.status);
  }

  throw new ErrorPublicar('RESPUESTA_RARA', 'La subida terminó sin que YouTube confirmara el vídeo.');
}
