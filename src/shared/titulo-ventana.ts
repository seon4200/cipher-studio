/**
 * EL TÍTULO DE CADA VENTANA DE CIPHER (fase 2 de «varios vídeos a la vez»).
 *
 * La pantalla pone el nombre del proyecto en el título de su ventana. El proceso principal lo lee
 * de ahí para la tira de ventanas de la barra de arriba. Los dos lados usan estas dos funciones,
 * para que el formato no se desajuste.
 */
const SUFIJO = ' — CIPHER Studio';
export const TITULO_SIN_PROYECTO = 'CIPHER Studio';

/** El título de una ventana con ese proyecto abierto, o sin ninguno (pantalla de proyectos). */
export const tituloDeVentana = (nombreProyecto: string | null | undefined): string =>
  nombreProyecto && nombreProyecto.trim() ? nombreProyecto.trim() + SUFIJO : TITULO_SIN_PROYECTO;

/** El nombre del proyecto que dice un título, o `null` si la ventana no tiene proyecto. */
export const nombreDeTitulo = (titulo: string | null | undefined): string | null =>
  titulo && titulo.endsWith(SUFIJO) && titulo.length > SUFIJO.length ? titulo.slice(0, -SUFIJO.length) : null;

/** Lo que la tira de ventanas sabe de cada una. */
export type VentanaCipher = { id: number; nombre: string | null; trabajando: boolean };
/** Lo que recibe cada ventana: la lista entera y cuál es ella. */
export type EstadoVentanas = { yo: number; ventanas: VentanaCipher[] };
