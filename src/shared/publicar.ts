/**
 * Tipos que cruzan del proceso principal a la pantalla para el apartado Publicar.
 *
 * REGLA QUE GOBIERNA ESTE ARCHIVO: aquí NO hay ningún token, y no debe haberlo nunca.
 * El token de cada Página vive cifrado en el proceso principal y no sale de ahí. La
 * pantalla solo necesita saber el nombre, el id y si se puede publicar — y eso es todo
 * lo que este archivo deja viajar. Si algún día alguien añade aquí un campo `token`,
 * está rompiendo el diseño.
 */

/** Una Página tal y como la ve la pantalla: sin token. */
export interface PaginaPublicable {
  id: string;
  nombre: string;
  /** Facebook dice por Página qué puede hacer el dueño del token. Sin esto, publicar falla. */
  puedePublicar: boolean;
}

export interface EstadoPublicar {
  /** Hay Páginas guardadas y descifrables en este equipo. */
  conectado: boolean;
  /** El almacén de Windows está disponible. Si es false no se puede ni guardar ni leer. */
  cifradoDisponible: boolean;
  paginas: PaginaPublicable[];
  /** id de la Página marcada, o null. */
  activa: string | null;
  /** Permisos que concedió el token de verdad, leídos de Facebook. */
  permisos: string[];
  /**
   * Se puede publicar: foto y vídeo van por la misma puerta, `pages_manage_posts`.
   * Antes esto miraba `publish_video`, que Meta ya no da en este caso de uso, y el panel
   * avisaba de una carencia que no existía.
   */
  puedePublicar: boolean;
  /**
   * Páginas que Facebook listó pero de las que no dio token, por su nombre. Si esta lista no
   * está vacía, el panel lo dice: son Páginas tuyas que no vas a ver y hay que explicar por qué.
   */
  sinToken: string[];
  /** Cuándo se leyó la cuenta, en ISO. null si no hay nada guardado. */
  guardadoEn: string | null;
}

export const ESTADO_VACIO: EstadoPublicar = {
  conectado: false,
  cifradoDisponible: false,
  paginas: [],
  activa: null,
  permisos: [],
  puedePublicar: false,
  sinToken: [],
  guardadoEn: null,
};
