/**
 * EL REPARTO DE HORAS DE UNA TANDA
 *
 * Nace de un caso real del 8-11-2026. John programó 15 citas «la primera a las 19:00 y luego cada
 * hora». La cuenta estaba bien y el resultado era inservible:
 *
 *     9/11   19:00 20:00 21:00 22:00 23:00          ← 5 a buena hora
 *     10/11  00:00 01:00 02:00 03:00 04:00 05:00    ← SIETE de madrugada
 *            06:00 07:00 08:00 09:00
 *
 * Siete publicaciones salían entre medianoche y las seis, sin nadie delante. Sumar el intervalo
 * sin mirar el reloj es correcto en aritmética y falso en la práctica.
 *
 * Aquí el reparto salta las horas muertas: cuando a la siguiente le tocaría caer fuera de la
 * ventana, se va a la apertura del día siguiente.
 *
 * LA PRIMERA SIEMPRE SE RESPETA, caiga donde caiga. Si alguien elige a propósito las 3 de la
 * mañana, es su decisión; la ventana es para las que coloca el programa, no para la que se pide.
 *
 * Sin dependencias de Node a propósito: lo usan la pantalla y las pruebas.
 */

export interface VentanaPublicacion {
  /** Primera hora a la que se puede publicar (0-23). */
  desde: number;
  /** Primera hora a la que YA NO se publica (0-23). Con 23, la última sale a las 22:xx. */
  hasta: number;
}

/** De 7 de la mañana a 11 de la noche. Fuera de ahí una publicación se pierde. */
export const VENTANA_POR_DEFECTO: VentanaPublicacion = { desde: 7, hasta: 23 };

export function ventanaValida(v: VentanaPublicacion | null | undefined): boolean {
  if (!v) return false;
  const enteros = Number.isInteger(v.desde) && Number.isInteger(v.hasta);
  return enteros && v.desde >= 0 && v.desde <= 23 && v.hasta >= 1 && v.hasta <= 24 && v.desde < v.hasta;
}

/** Mueve un instante a la ventana: si está dentro no lo toca; si no, a la próxima apertura. */
export function dentroDeVentana(ms: number, v: VentanaPublicacion): number {
  const d = new Date(ms);
  const h = d.getHours();
  if (h >= v.desde && h < v.hasta) return ms;
  if (h < v.desde) {
    d.setHours(v.desde, 0, 0, 0);
    return d.getTime();
  }
  // Ya cerró: a la apertura del día siguiente.
  d.setDate(d.getDate() + 1);
  d.setHours(v.desde, 0, 0, 0);
  return d.getTime();
}

/**
 * Las horas de una tanda, en el orden en que se enviarán.
 *
 * Con `ventana` en null reparte a secas, que es el comportamiento de siempre.
 */
export function repartirHoras(
  baseMs: number,
  cuantas: number,
  cadaMinutos: number,
  ventana: VentanaPublicacion | null = VENTANA_POR_DEFECTO,
): number[] {
  if (!Number.isFinite(baseMs) || cuantas <= 0) return [];
  const paso = Math.max(1, Math.round(cadaMinutos)) * 60_000;
  const v = ventanaValida(ventana) ? ventana! : null;
  const horas: number[] = [];
  let t = baseMs;
  for (let i = 0; i < cuantas; i++) {
    // La primera se respeta tal cual; a partir de ahí manda la ventana.
    if (i > 0 && v) t = dentroDeVentana(t, v);
    horas.push(t);
    t += paso;
  }
  return horas;
}

/** Cuántas caerían fuera de la ventana si se repartieran a secas. Para poder avisarlo antes. */
export function cuantasEnHoraMuerta(baseMs: number, cuantas: number, cadaMinutos: number,
  ventana: VentanaPublicacion = VENTANA_POR_DEFECTO): number {
  return repartirHoras(baseMs, cuantas, cadaMinutos, null)
    .filter((ms) => { const h = new Date(ms).getHours(); return h < ventana.desde || h >= ventana.hasta; })
    .length;
}
