import { dentroDeSalida, leerPiezas, leerVotos, raizNoticias, type PiezaPanel } from '../tendencias';

/**
 * EL PUENTE TENDENCIAS → PUBLICAR.
 *
 * Las piezas que John marca como «Listas para subir» en el panel de Tendencias ya traen todo
 * lo que hace falta para un post: la imagen hecha, el titular, el cuerpo y la fuente. Antes
 * había que elegir el archivo a mano y volver a escribir el texto; este módulo los junta.
 *
 * No inventa datos ni duplica nada: lee las piezas de Noticias con el lector que ya existe y
 * los votos del almacén que ya existe, y se queda con las que están aprobadas.
 */

export interface PiezaLista {
  /** La clave con la que Tendencias la conoce; sirve para marcarla como subida después. */
  clave: string;
  titular: string;
  /** El texto completo del post: titular, cuerpo y fuente. */
  texto: string;
  fichero: string;
  dia: string;
  fuente: string | null;
}

/** El texto que va al post: titular, cuerpo y fuente, en ese orden y separados por líneas. */
export function textoDePieza(p: PiezaPanel): string {
  const titular = [p.gancho, p.resto].map(s => (s || '').trim()).filter(Boolean).join(' ');
  const cuerpo = (p.cuerpo || []).map(s => (s || '').trim()).filter(Boolean).join('\n\n');

  const partes: string[] = [];
  if (titular) partes.push(titular);
  if (cuerpo) partes.push(cuerpo);

  // La fuente va al final y con su enlace si lo hay: es lo que da crédito a quien publicó la
  // noticia, y publicar sin ella es justo lo que mete a una Página en problemas.
  const nombre = (p.fuente?.nombre || p.fuente?.titulo || p.credito || '').trim();
  if (nombre) partes.push('Fuente: ' + nombre + (p.fuente?.url ? '\n' + p.fuente.url : ''));

  return partes.join('\n\n');
}

/**
 * Las piezas marcadas como «aprobada» y cuya imagen sigue existiendo.
 *
 * `dentroDeSalida` no es paranoia de más: la ruta del fichero sale de una base de datos de
 * otro programa, y de ahí no se publica nada que no esté dentro de la carpeta de Noticias.
 */
export function piezasListas(userData: string): PiezaLista[] {
  const raiz = raizNoticias(userData);
  const { piezas } = leerPiezas(raiz);
  const votos = leerVotos(userData);

  return piezas
    .filter(p => votos[p.clave]?.estado === 'aprobada')
    .filter(p => p.existe && dentroDeSalida(raiz, p.fichero))
    .map(p => ({
      clave: p.clave,
      titular: [p.gancho, p.resto].map(s => (s || '').trim()).filter(Boolean).join(' '),
      texto: textoDePieza(p),
      fichero: p.fichero,
      dia: p.dia,
      fuente: p.fuente?.nombre || p.fuente?.titulo || null,
    }));
}
