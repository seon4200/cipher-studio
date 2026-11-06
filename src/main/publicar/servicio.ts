import fs from 'node:fs/promises';
import path from 'node:path';
import { cancelarProgramada, ErrorPublicar, leerCuenta, leerProgramadas, publicarFoto, publicarVideo,
  puedePublicarEn, PERMISO_PUBLICAR,
  type Programada, type ProgresoSubida, type ResultadoPublicacion } from './facebook';
import type { PaginasStore, RegistroPublicar } from './paginas-store';
import { ESTADO_VACIO, type EstadoPublicar } from '../../shared/publicar';

/**
 * SERVICIO DEL APARTADO PUBLICAR · la capa que ve `src/main/index.ts`.
 *
 * Existe por una razón concreta: index.ts tiene más de 8.400 líneas, y cada cosa que se le
 * añade ahí dentro es una cosa más que puede romperse al tocar otra. Aquí viven las cuatro
 * operaciones completas, de forma que en index.ts solo quedan cuatro handlers de tres líneas.
 *
 * Y una regla que se cumple en un único sitio, este: TODAS las funciones devuelven
 * `EstadoPublicar`, que por su tipo no puede llevar tokens. Mientras los handlers de IPC
 * devuelvan lo que sale de aquí, es imposible que un token llegue a la pantalla por descuido.
 */

/** Pasa el registro cifrado a lo que la pantalla puede ver. Aquí se caen los tokens. */
function aEstado(store: PaginasStore, registro: RegistroPublicar | null): EstadoPublicar {
  const cifradoDisponible = store.cifradoDisponible();
  if (!registro) return { ...ESTADO_VACIO, cifradoDisponible };

  return {
    conectado: registro.paginas.length > 0,
    cifradoDisponible,
    paginas: registro.paginas.map(p => ({
      id: p.id,
      nombre: p.nombre,
      puedePublicar: puedePublicarEn(p),
    })),
    activa: registro.activa,
    permisos: registro.permisos,
    puedePublicar: registro.permisos.includes(PERMISO_PUBLICAR),
    sinToken: registro.sinToken ?? [],
    guardadoEn: registro.guardadoEn,
  };
}

/** Lo que hay guardado. Si no hay nada, un estado vacío; si hay algo roto, lanza. */
export async function estadoActual(store: PaginasStore): Promise<EstadoPublicar> {
  return aEstado(store, await store.leer());
}

/**
 * Conecta con un token de usuario que se usa y se tira.
 *
 * El token de usuario NO se guarda: solo sirve para preguntar «¿qué Páginas administras?».
 * Los que se guardan son los de cada Página, que salidos de un token de usuario de larga
 * duración no caducan. Un secreto menos en disco.
 */
export async function conectar(store: PaginasStore, userToken: string): Promise<EstadoPublicar> {
  if (!store.cifradoDisponible()) {
    throw new ErrorPublicar('RESPUESTA_RARA',
      'El cifrado de Windows no está disponible en esta sesión, así que no se puede guardar el token. No se conecta nada.');
  }

  const lectura = await leerCuenta({ userToken });

  // Registro de diagnóstico. NUNCA imprime tokens: solo nombres, cuentas y permisos, que es
  // lo que hace falta para entender por qué aparecen más o menos Páginas de las esperadas.
  console.log('[publicar] permisos concedidos: ' + (lectura.permisos.join(', ') || '(ninguno)'));
  console.log('[publicar] Facebook devolvió ' + lectura.paginas.length + ' Página(s) con llave y ' +
    lectura.sinToken.length + ' sin llave.');
  for (const p of lectura.paginas) {
    console.log('[publicar]   con llave: "' + p.nombre + '" id=' + p.id +
      ' tareas=[' + p.tareas.join(',') + '] publicar=' + (puedePublicarEn(p) ? 'SI' : 'NO'));
  }
  for (const nombre of lectura.sinToken) {
    console.log('[publicar]   SIN llave: "' + nombre + '"');
  }

  // Se marca sola la primera Página donde se pueda publicar de verdad.
  const publicables = lectura.paginas.filter(puedePublicarEn);
  const activa = (publicables[0] || lectura.paginas[0]).id;

  const registro: RegistroPublicar = {
    version: 1,
    paginas: lectura.paginas,
    permisos: lectura.permisos,
    activa,
    guardadoEn: new Date().toISOString(),
    sinToken: lectura.sinToken,
  };
  await store.guardar(registro);
  return aEstado(store, registro);
}

export async function elegirActiva(store: PaginasStore, idPagina: string): Promise<EstadoPublicar> {
  if (typeof idPagina !== 'string' || !/^[0-9]{1,32}$/.test(idPagina)) {
    throw new ErrorPublicar('RESPUESTA_RARA', 'Ese identificador de Página no tiene forma de serlo.');
  }
  return aEstado(store, await store.marcarActiva(idPagina));
}

export async function desconectar(store: PaginasStore): Promise<EstadoPublicar> {
  await store.borrar();
  return aEstado(store, null);
}

export interface PeticionImagen {
  idPagina: string;
  /** Ruta en disco del archivo elegido. */
  ruta: string;
  mensaje?: string;
  /** Milisegundos epoch, o null para publicar al momento. */
  programarParaMs?: number | null;
}

/**
 * Publica (o programa) una imagen en una de las Páginas conectadas.
 *
 * El token sale del almacén cifrado aquí dentro y muere al terminar la llamada: ni se guarda
 * en una variable larga, ni vuelve a la pantalla, ni aparece en el registro.
 */
export async function publicarImagen(store: PaginasStore, p: PeticionImagen): Promise<ResultadoPublicacion> {
  const token = await store.tokenDe(p.idPagina);
  if (!token) {
    throw new ErrorPublicar('SIN_PAGINAS',
      'Esa Página no está entre las conectadas. Usa «Volver a leer» en la pestaña Páginas.');
  }

  let bytes: Buffer;
  try {
    bytes = await fs.readFile(p.ruta);
  } catch {
    throw new ErrorPublicar('ARCHIVO', 'No se pudo leer el archivo. ¿Lo moviste o lo borraste?');
  }

  const resultado = await publicarFoto({
    pageId: p.idPagina,
    pageToken: token,
    archivo: { nombre: path.basename(p.ruta), bytes },
    mensaje: p.mensaje,
    programarPara: p.programarParaMs ?? null,
  });

  console.log('[publicar] IMAGEN enviada a la Página ' + p.idPagina +
    (resultado.programadaPara ? ' · programada para ' + new Date(resultado.programadaPara * 1000).toISOString() : ' · al momento') +
    ' · post=' + (resultado.idPost || resultado.idMedio || '(sin id)'));

  return resultado;
}

/**
 * Todo lo que está programado en TODAS las Páginas conectadas, junto y ordenado por hora.
 *
 * Se pregunta a Facebook cada vez. CIPHER no lleva una lista propia: si llevara dos, acabarían
 * diciendo cosas distintas y habría que decidir cuál miente.
 */
export async function programadasDeTodas(store: PaginasStore): Promise<{ programadas: Programada[]; fallos: string[] }> {
  const registro = await store.leer();
  if (!registro) return { programadas: [], fallos: [] };

  const programadas: Programada[] = [];
  const fallos: string[] = [];
  for (const pagina of registro.paginas) {
    try {
      const suyas = await leerProgramadas({ pageId: pagina.id, pageToken: pagina.token });
      for (const p of suyas) programadas.push({ ...p, pagina: pagina.nombre, idPagina: pagina.id });
    } catch (e: any) {
      // Que una Página falle no puede dejarte sin ver las otras dos; se anota y se sigue.
      fallos.push(pagina.nombre + ': ' + String(e?.message || e));
    }
  }
  programadas.sort((a, b) => a.cuando - b.cuando);
  console.log('[publicar] programadas leídas de Facebook: ' + programadas.length +
    (fallos.length ? ' · ' + fallos.length + ' Página(s) con error' : ''));
  return { programadas, fallos };
}

/** Cancela una publicación programada. Hay que decir en qué Página está, por su token. */
export async function cancelarDePagina(store: PaginasStore, idPagina: string, idPost: string): Promise<void> {
  const token = await store.tokenDe(idPagina);
  if (!token) {
    throw new ErrorPublicar('SIN_PAGINAS', 'Esa Página no está entre las conectadas.');
  }
  await cancelarProgramada({ postId: idPost, pageToken: token });
  console.log('[publicar] cancelada la programada ' + idPost + ' de la Página ' + idPagina);
}

export interface PeticionVideo {
  idPagina: string;
  ruta: string;
  titulo?: string;
  descripcion?: string;
  programarParaMs?: number | null;
}

/**
 * Publica (o programa) un vídeo. A diferencia de la imagen, el archivo NO se carga entero en
 * memoria: se abre una vez y se va leyendo el trozo que Facebook pide en cada vuelta. Un
 * export de media hora puede pesar medio giga, y cargarlo entero sería tirar la app abajo.
 */
export async function publicarVideoDePagina(
  store: PaginasStore,
  p: PeticionVideo,
  onProgreso?: (progreso: ProgresoSubida) => void,
): Promise<ResultadoPublicacion> {
  const token = await store.tokenDe(p.idPagina);
  if (!token) {
    throw new ErrorPublicar('SIN_PAGINAS',
      'Esa Página no está entre las conectadas. Usa «Volver a leer» en la pestaña Páginas.');
  }

  const datos = await fs.stat(p.ruta).catch(() => null);
  if (!datos || !datos.isFile() || datos.size <= 0) {
    throw new ErrorPublicar('ARCHIVO', 'No se pudo leer el vídeo. ¿Lo moviste o lo borraste?');
  }
  const manejador = await fs.open(p.ruta, 'r').catch(() => null);
  if (!manejador) {
    throw new ErrorPublicar('ARCHIVO', 'No se pudo abrir el vídeo para leerlo.');
  }

  console.log('[publicar] VÍDEO: empieza la subida de "' + path.basename(p.ruta) + '" (' +
    Math.round(datos.size / 1048576) + ' MB) a la Página ' + p.idPagina);

  try {
    const resultado = await publicarVideo({
      pageId: p.idPagina,
      pageToken: token,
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
      onProgreso,
    });

    console.log('[publicar] VÍDEO enviado a la Página ' + p.idPagina +
      (resultado.programadaPara ? ' · programado para ' + new Date(resultado.programadaPara * 1000).toISOString() : ' · al momento') +
      ' · video=' + (resultado.idMedio || '(sin id)'));

    return resultado;
  } finally {
    // Pase lo que pase, el archivo se cierra: un descriptor abierto deja el vídeo bloqueado
    // en Windows y luego no se puede ni mover ni borrar.
    await manejador.close().catch(() => undefined);
  }
}
