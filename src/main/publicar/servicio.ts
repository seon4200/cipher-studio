import { ErrorPublicar, leerCuenta, puedePublicarEn, PERMISO_PUBLICAR } from './facebook';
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
