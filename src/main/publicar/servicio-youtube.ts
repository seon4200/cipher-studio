import fs from 'node:fs/promises';
import path from 'node:path';
import { ErrorPublicar } from './facebook';
import { canalDelAcceso, canjearCodigo, refrescarAcceso, subirVideo,
  type ProgresoYoutube, type ResultadoYoutube } from './youtube';
import { pedirPermiso, type EsperaDePermiso } from './youtube-permiso';
import type { CanalesStore, RegistroYoutube } from './canales-store';
import { YOUTUBE_VACIO, type EstadoYoutube } from '../../shared/publicar';

/**
 * SERVICIO DE YOUTUBE · la capa que ve `src/main/index.ts`.
 *
 * Misma regla que en el servicio de Facebook, y por el mismo motivo: TODO lo que sale de aquí
 * es `EstadoYoutube`, que por su tipo no puede llevar el secreto de la app ni el permiso
 * permanente de un canal. Mientras los handlers devuelvan lo que sale de aquí, no hay forma
 * de que un secreto llegue a la pantalla por descuido.
 */

function aEstado(store: CanalesStore, registro: RegistroYoutube | null): EstadoYoutube {
  const cifradoDisponible = store.cifradoDisponible();
  if (!registro) return { ...YOUTUBE_VACIO, cifradoDisponible };

  return {
    cifradoDisponible,
    credenciales: !!registro.clientId && !!registro.clientSecret,
    cliente: registro.clientId || null,
    conectado: registro.canales.length > 0,
    canales: registro.canales.map(c => ({ id: c.id, titulo: c.titulo, conectadoEn: c.conectadoEn })),
    activo: registro.activo,
    guardadoEn: registro.guardadoEn,
  };
}

export async function estadoActual(store: CanalesStore): Promise<EstadoYoutube> {
  return aEstado(store, await store.leer());
}

export async function guardarCredenciales(store: CanalesStore, clientId: string, clientSecret: string): Promise<EstadoYoutube> {
  if (!store.cifradoDisponible()) {
    throw new ErrorPublicar('RESPUESTA_RARA',
      'El cifrado de Windows no está disponible en esta sesión, así que no se puede guardar el secreto de Google. No se configura nada.');
  }
  const registro = await store.guardarCredenciales(clientId, clientSecret);
  console.log('[youtube] credenciales guardadas - canales que siguen conectados: ' + registro.canales.length);
  return aEstado(store, registro);
}

/* --------------------------- conectar un canal --------------------------- */

/** La espera en curso, para poder cancelarla desde la pantalla. */
let enCurso: EsperaDePermiso | null = null;

export function cancelarConexion(): void {
  enCurso?.cancelar();
  enCurso = null;
}

/**
 * Conecta UN canal: abre la pantalla de Google, recibe el permiso y lo guarda.
 *
 * Aquí está la diferencia grande con Facebook, y conviene tenerla clara: Facebook da todas tus
 * Páginas de una sola lectura. Google concede el permiso para el canal que elijas en SU
 * pantalla, y `channels.list?mine=true` devuelve ese y solo ese. Para tener dos canales en
 * CIPHER hay que pasar por aquí dos veces, eligiendo uno distinto cada vez.
 */
export async function conectarCanal(
  store: CanalesStore,
  abrirNavegador: (url: string) => Promise<void>,
): Promise<EstadoYoutube> {
  const registro = await store.leer();
  if (!registro) {
    throw new ErrorPublicar('FALTAN_PERMISOS',
      'Primero hay que guardar el ID de cliente y el secreto de tu app de Google.');
  }
  if (enCurso) {
    throw new ErrorPublicar('RESPUESTA_RARA',
      'Ya hay una conexión de Google esperando. Termínala en el navegador o cancélala.');
  }

  const espera = pedirPermiso({ clientId: registro.clientId, abrirNavegador });
  enCurso = espera;
  let permiso;
  try {
    permiso = await espera.promesa;
  } finally {
    enCurso = null;
  }

  const acceso = await canjearCodigo({
    clientId: registro.clientId,
    clientSecret: registro.clientSecret,
    code: permiso.code,
    verifier: permiso.verifier,
    redirectUri: permiso.redirectUri,
  });

  // Sin refresh_token la conexión duraría una hora. Es exactamente lo que pasa si en Google
  // Cloud la pantalla de consentimiento sigue en pruebas, así que se dice cuál es el arreglo.
  if (!acceso.refreshToken) {
    throw new ErrorPublicar('FALTAN_PERMISOS',
      'Google no dio un permiso permanente, así que la conexión duraría una hora. '
      + 'Entra en Google Cloud, Pantalla de consentimiento, y ponla "En producción"; '
      + 'o quita el acceso de CIPHER en tu cuenta de Google y vuelve a conectar.', true);
  }

  const canal = await canalDelAcceso({ accessToken: acceso.accessToken });
  const siguiente = await store.anadirCanal({
    id: canal.id,
    titulo: canal.titulo,
    refreshToken: acceso.refreshToken,
    conectadoEn: new Date().toISOString(),
  });

  console.log('[youtube] canal conectado: "' + canal.titulo + '" id=' + canal.id +
    ' - total conectados: ' + siguiente.canales.length);
  return aEstado(store, siguiente);
}

export async function elegirActivo(store: CanalesStore, idCanal: string): Promise<EstadoYoutube> {
  if (typeof idCanal !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(idCanal)) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'Ese identificador de canal no tiene forma de serlo.');
  }
  return aEstado(store, await store.marcarActivo(idCanal));
}

export async function quitarCanal(store: CanalesStore, idCanal: string): Promise<EstadoYoutube> {
  const siguiente = await store.quitarCanal(idCanal);
  console.log('[youtube] canal quitado: ' + idCanal + ' - quedan ' + siguiente.canales.length);
  return aEstado(store, siguiente);
}

export async function desconectar(store: CanalesStore): Promise<EstadoYoutube> {
  await store.borrar();
  console.log('[youtube] desconectado: se borraron las credenciales y todos los canales.');
  return aEstado(store, null);
}

/* --------------------------- subir --------------------------- */

/**
 * Un acceso recién hecho para ese canal.
 *
 * Se pide siempre, antes de cada subida, en vez de guardar el de la vez anterior: dura una
 * hora, y comprobar si el guardado sigue vivo cuesta lo mismo que pedir uno nuevo.
 */
async function accesoDe(store: CanalesStore, idCanal: string): Promise<string> {
  const permiso = await store.permisoDe(idCanal);
  if (!permiso) {
    throw new ErrorPublicar('SIN_PAGINAS', 'Ese canal no está entre los conectados. Vuelve a conectarlo.');
  }
  const acceso = await refrescarAcceso({
    clientId: permiso.clientId,
    clientSecret: permiso.clientSecret,
    refreshToken: permiso.refreshToken,
  });
  return acceso.accessToken;
}

export interface PeticionVideoYoutube {
  idCanal: string;
  ruta: string;
  titulo: string;
  descripcion?: string;
  programarParaMs?: number | null;
  paraNinos?: boolean;
}

/**
 * Sube (o programa) un vídeo en uno de los canales conectados.
 *
 * El archivo NO se carga entero en memoria: se abre una vez y se lee el trozo que toca en cada
 * vuelta, igual que en la subida de Facebook.
 */
export async function subirVideoACanal(
  store: CanalesStore,
  p: PeticionVideoYoutube,
  onProgreso?: (progreso: ProgresoYoutube) => void,
): Promise<ResultadoYoutube> {
  const accessToken = await accesoDe(store, p.idCanal);

  const datos = await fs.stat(p.ruta).catch(() => null);
  if (!datos || !datos.isFile() || datos.size <= 0) {
    throw new ErrorPublicar('ARCHIVO', 'No se pudo leer el vídeo. ¿Lo moviste o lo borraste?');
  }
  const manejador = await fs.open(p.ruta, 'r').catch(() => null);
  if (!manejador) {
    throw new ErrorPublicar('ARCHIVO', 'No se pudo abrir el vídeo para leerlo.');
  }

  console.log('[youtube] empieza la subida de "' + path.basename(p.ruta) + '" (' +
    Math.round(datos.size / 1048576) + ' MB) al canal ' + p.idCanal);

  try {
    const resultado = await subirVideo({
      accessToken,
      nombre: path.basename(p.ruta),
      tamanoBytes: datos.size,
      leerTrozo: async (desde, hasta) => {
        const largo = Math.max(0, hasta - desde);
        const buffer = Buffer.alloc(largo);
        const { bytesRead } = await manejador.read(buffer, 0, largo, desde);
        return bytesRead === largo ? buffer : buffer.subarray(0, bytesRead);
      },
      titulo: p.titulo,
      descripcion: p.descripcion,
      programarPara: p.programarParaMs ?? null,
      paraNinos: p.paraNinos,
      onProgreso,
    });

    console.log('[youtube] vídeo enviado al canal ' + p.idCanal +
      (resultado.programadaPara
        ? ' - programado para ' + new Date(resultado.programadaPara * 1000).toISOString()
        : ' - público al momento') +
      ' - video=' + (resultado.idVideo || '(sin id)'));

    return resultado;
  } catch (e: any) {
    console.log('[youtube] FALLO la subida al canal ' + p.idCanal + ': ' +
      (e?.codigo ? '[' + e.codigo + '] ' : '') + String(e?.message || e));
    throw e;
  } finally {
    await manejador.close().catch(() => undefined);
  }
}
