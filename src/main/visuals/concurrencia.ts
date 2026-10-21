/**
 * HACER VARIAS COSAS A LA VEZ, CON TOPE Y SIN PERDER EL ORDEN.
 *
 * POR QUE EXISTE. MEDIDO en una pasada real de 37 escenas: 13,0 min en total, de los cuales 7,3
 * -- el 56% -- fueron 35 busquedas de imagen hechas UNA DETRAS DE OTRA, a 12 s cada una. Ni el
 * director (1 llamada) ni el render (va escena a escena por Canvas) se acercan a eso.
 *
 * POR QUE HAY UN TOPE, aunque el objetivo sea la velocidad. No es por ahorrar dinero: lanzar
 * treinta llamadas de golpe hace que los servidores devuelvan "demasiadas peticiones", y entonces
 * hay que esperar y repetir. El tope es el acelerador, no el freno; se ajusta midiendo, no a ojo.
 *
 * EL ORDEN DE SALIDA ES EL DE ENTRADA aunque terminen desordenadas: quien lo use indexa por
 * posicion y un resultado traspapelado seria una imagen en la escena equivocada.
 */

export interface OpcionesConcurrencia {
  /** Cuantas a la vez. `CIPHER_CONCURRENCIA` lo cambia sin tocar codigo. */
  tope?: number;
  /** Se llama al terminar cada una, para poder informar del avance. */
  alTerminar?: (hechas: number, total: number) => void;
}

export const TOPE_POR_DEFECTO = 4;

export function topeConfigurado(o: OpcionesConcurrencia = {}): number {
  const pedido = o.tope ?? (Number(process.env.CIPHER_CONCURRENCIA) || TOPE_POR_DEFECTO);
  return Math.max(1, Math.min(Math.round(pedido), 16));
}

/**
 * Aplica `fn` a cada elemento con como mucho `tope` en vuelo.
 *
 * SI UNA FALLA DE FORMA FATAL, NO SE LANZAN MAS. `fatalVerificacion` significa "esto no va a
 * funcionar si se repite" (credito agotado, modelo sin vision, sesion caducada): seguir lanzando
 * treinta llamadas condenadas solo gasta cuota y tiempo. Las que ya estaban en vuelo se dejan
 * terminar -- abortarlas no devuelve nada -- y despues se propaga el error.
 *
 * Un fallo NORMAL de un elemento no tumba a los demas: se guarda y se sigue, igual que cuando esto
 * se hacia en serie dentro de un try por escena.
 */
export async function conConcurrencia<T, R>(
  items: readonly T[],
  fn: (item: T, indice: number) => Promise<R>,
  o: OpcionesConcurrencia = {},
): Promise<{ resultados: (R | undefined)[]; errores: (unknown | undefined)[] }> {
  const tope = topeConfigurado(o);
  // `.fill` a proposito: `new Array(n)` deja HUECOS, no `undefined`, y `map`/`filter`/`forEach` se
  // saltan los huecos. Quien reciba esto indexa por posicion y espera una lista densa.
  const resultados = new Array<R | undefined>(items.length).fill(undefined);
  const errores = new Array<unknown | undefined>(items.length).fill(undefined);
  let siguiente = 0;
  let hechas = 0;
  let fatal: unknown;

  const obrero = async (): Promise<void> => {
    for (;;) {
      if (fatal !== undefined) return;
      const i = siguiente++;
      if (i >= items.length) return;
      try { resultados[i] = await fn(items[i], i); }
      catch (e) {
        errores[i] = e;
        if ((e as { fatalVerificacion?: boolean })?.fatalVerificacion && fatal === undefined) fatal = e;
      }
      o.alTerminar?.(++hechas, items.length);
    }
  };

  await Promise.all(Array.from({ length: Math.min(tope, items.length) }, obrero));
  if (fatal !== undefined) throw fatal;
  return { resultados, errores };
}
