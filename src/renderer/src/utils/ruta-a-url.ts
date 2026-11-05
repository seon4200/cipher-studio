/**
 * Convierte una ruta de Windows en una URL `file:///` que Chromium carga de verdad.
 *
 * Concatenar la ruta a pelo NO carga si lleva espacios, acentos o '#': da
 * MEDIA_ELEMENT_ERROR. Y eso no es teoría — la ruta de John es
 * `C:\Users\John Benites\Music\...`, con un espacio en medio.
 *
 * No se usa `pathToFileURL` de Node: el preload va en SANDBOX y su `require('url')` devuelve
 * un polyfill de navegador SIN esa función — existe y revienta al llamarla.
 *
 * Esta versión escapa por segmentos dejando la unidad ("C:") intacta. Sobre-escapa
 * & + = [ ] respecto a pathToFileURL, y es inocuo: las dos formas cargan igual.
 *
 * OJO: hay una copia idéntica de esta función dentro de `main.tsx`, con su mismo comentario.
 * Se dejó ahí para no tocar ese archivo mientras tiene trabajo sin commitear. El día que se
 * toque, que importe esta y se borre la copia: dos versiones de esto acabarán divergiendo.
 */
export const rutaAUrl = (p: string): string =>
  'file:///' + p.replace(/\\/g, '/').split('/')
    .map((seg, i) => (i === 0 ? seg : encodeURIComponent(seg))).join('/');
