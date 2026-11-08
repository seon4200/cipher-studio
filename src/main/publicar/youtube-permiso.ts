import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { ErrorPublicar } from './facebook';
import { urlDeAutorizacion } from './youtube';

/**
 * EL PERMISO DE GOOGLE · servidor local de un solo uso.
 *
 * Google no deja pegar un token a mano como Facebook: hay que pasar por su pantalla y recibir
 * la respuesta en una dirección propia. Para una app de escritorio esa dirección es un
 * servidor en el propio ordenador, que vive los segundos que dura el permiso y se cierra.
 *
 * Esta maquinaria es la misma que CIPHER ya usa para entrar en ChatGPT (src/main/siwc).
 * Se repite aquí en vez de compartirla porque aquella está casada con los parámetros de
 * OpenAI; lo que importa es que las tres defensas sean idénticas:
 *
 *   · puerto 0 → el sistema da uno libre, así que nunca choca con otro programa;
 *   · `state` de 32 bytes comparado con `timingSafeEqual`, para que una pestaña ajena no
 *     pueda colar su propia respuesta;
 *   · PKCE con S256 → el código que llega por la dirección local no sirve de nada sin el
 *     verificador, que no sale nunca de este proceso.
 */

const HOST = '127.0.0.1';
const CAMINO = '/youtube/callback';
const PLAZO_MS = 5 * 60 * 1000;

export interface PermisoDeGoogle {
  code: string;
  verifier: string;
  redirectUri: string;
}

export interface EsperaDePermiso {
  promesa: Promise<PermisoDeGoogle>;
  cancelar: () => void;
}

function pagina(titulo: string, cuerpo: string): string {
  return '<!doctype html><html lang="es"><meta charset="utf-8">'
    + '<title>' + titulo + '</title>'
    + '<body style="margin:0;display:flex;align-items:center;justify-content:center;'
    + 'height:100vh;background:#1c1c1e;color:#f1f5f9;'
    + 'font:15px system-ui,-apple-system,Segoe UI,sans-serif">'
    + '<div style="text-align:center;max-width:420px;padding:32px">'
    + '<div style="font-size:17px;font-weight:700;margin-bottom:10px">' + titulo + '</div>'
    + '<div style="color:#94a3b8;line-height:1.6">' + cuerpo + '</div>'
    + '</div></body></html>';
}

/**
 * Abre la pantalla de Google y espera la respuesta.
 *
 * Devuelve el código SIN canjear: quien llama decide cuándo cambiarlo por el token, porque
 * eso necesita el `client_secret` y ya es asunto del almacén.
 */
export function pedirPermiso(o: {
  clientId: string;
  abrirNavegador: (url: string) => Promise<void>;
  plazoMs?: number;
}): EsperaDePermiso {
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const servidor = createServer();

  let terminar!: (valor: PermisoDeGoogle) => void;
  let fallar!: (error: Error) => void;
  const promesa = new Promise<PermisoDeGoogle>((res, rej) => { terminar = res; fallar = rej; });

  let cerrado = false;
  let reloj: NodeJS.Timeout | undefined;
  const cerrar = (error?: Error, valor?: PermisoDeGoogle) => {
    if (cerrado) return;
    cerrado = true;
    if (reloj) clearTimeout(reloj);
    servidor.close();
    if (error) fallar(error); else terminar(valor!);
  };

  const arranque = new Promise<string>((res, rej) => {
    servidor.once('error', rej);
    servidor.listen(0, HOST, () => {
      const dir = servidor.address();
      if (!dir || typeof dir === 'string') {
        rej(new ErrorPublicar('RED', 'No se pudo abrir la dirección local para recibir el permiso de Google.'));
        return;
      }
      res('http://' + HOST + ':' + dir.port + CAMINO);
    });
  });

  const todo = (async () => {
    let redirectUri: string;
    try {
      redirectUri = await arranque;
    } catch (e) {
      cerrar(e instanceof ErrorPublicar ? e
        : new ErrorPublicar('RED', 'No se pudo abrir la dirección local para recibir el permiso de Google.'));
      return promesa;
    }

    servidor.on('request', (peticion, respuesta) => {
      const url = new URL(peticion.url || '/', redirectUri);
      if (peticion.method !== 'GET' || url.pathname !== CAMINO) {
        respuesta.writeHead(404).end('No encontrado.');
        return;
      }

      // El estado se compara ANTES de mirar cualquier otra cosa: si no es nuestro, lo que
      // venga detrás tampoco lo es.
      const devuelto = Buffer.from(url.searchParams.get('state') || '');
      const esperado = Buffer.from(state);
      if (devuelto.length !== esperado.length || !timingSafeEqual(devuelto, esperado)) {
        respuesta.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(pagina('Esta respuesta no es de CIPHER', 'Cierra esta ventana y vuelve a intentarlo desde la app.'));
        cerrar(new ErrorPublicar('TOKEN_INVALIDO', 'La respuesta de Google no correspondía a este intento. No se guardó nada.'));
        return;
      }

      const negado = url.searchParams.get('error');
      if (negado) {
        respuesta.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(pagina('Permiso no concedido', 'Puedes volver a CIPHER. No se subió nada.'));
        cerrar(new ErrorPublicar('FALTAN_PERMISOS', negado === 'access_denied'
          ? 'No concediste el permiso. El canal no quedó conectado.'
          : 'Google no pudo terminar la conexión (' + negado + ').'));
        return;
      }

      const code = url.searchParams.get('code');
      if (!code || code.length > 8192) {
        respuesta.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(pagina('Respuesta incompleta', 'Vuelve a CIPHER e inténtalo de nuevo.'));
        cerrar(new ErrorPublicar('RESPUESTA_RARA', 'Google devolvió una respuesta incompleta.'));
        return;
      }

      respuesta.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(pagina('Canal conectado', 'Ya puedes cerrar esta ventana y volver a CIPHER Studio.'));
      cerrar(undefined, { code, verifier, redirectUri });
    });

    reloj = setTimeout(
      () => cerrar(new ErrorPublicar('RED', 'La conexión con Google agotó el tiempo. Vuelve a intentarlo.')),
      o.plazoMs ?? PLAZO_MS,
    );
    reloj.unref();

    try {
      await o.abrirNavegador(urlDeAutorizacion({ clientId: o.clientId, redirectUri, challenge, state }));
    } catch {
      cerrar(new ErrorPublicar('RED', 'No se pudo abrir el navegador para conectar el canal.'));
    }
    return promesa;
  })();

  // `todo` adopta el estado de `promesa` (la devuelve), así que esperar una es esperar la otra.
  return {
    promesa: todo,
    cancelar: () => cerrar(new ErrorPublicar('FALTAN_PERMISOS', 'Conexión cancelada.')),
  };
}
