/**
 * ¿ES GENÉRICA DE VERDAD LA SEGUNDA CONSULTA DEL DIRECTOR?
 *
 * El prompt del director (`director-instrucciones.ts`) ya lo pide con estas palabras: "La
 * SEGUNDA es deliberadamente GENÉRICA y común, de 2-3 palabras, del tipo que cualquier banco de
 * imágenes tiene a miles: 'city street walking', 'team meeting office', 'hands typing keyboard'.
 * Es la red de seguridad, así que NO la hagas específica ni le añadas detalles de la escena".
 *
 * MEDIDO sobre las 87 actas guardadas (2.247 escenas con dos consultas): se cumple el 78 % de
 * las veces. El 22 % restante NO está repartido, está concentrado -- de 72 actas con ocho o más
 * escenas, tres están al 0 % y siete por debajo del 25 %, mientras 49 están entre el 76 y el
 * 100 %. El vídeo de NVIDIA del 01-11-2026 es uno de los del 0 %: su segunda consulta para la
 * escena 5 era "Jensen Huang Chris Malachowsky Curtis Priem", tres nombres propios.
 *
 * POR QUE IMPORTA QUE ESTE AQUI Y NO DENTRO DE QUIEN LA USA. Esta regla la van a mirar dos
 * sitios -- la vara que mide las actas y el validador que las corrige -- y una regla copiada en
 * dos sitios se separa a la primera corrección. Si la vara y el validador no comparten
 * exactamente este fichero, la medición deja de decir nada sobre lo que hace el código.
 *
 * LO QUE ESTA FUNCION NO HACE: no juzga si la consulta es BUENA. "person thinking" pasa y
 * "hands typing keyboard" pasa, y las dos son relleno si la escena habla de un volcán. Sólo
 * comprueba que sea del tipo que un banco de stock tiene a miles, que es para lo que existe la
 * segunda consulta: no acertar, sino no volver con las manos vacías.
 */

/** Por qué una consulta NO es genérica. `null` cuando sí lo es. */
export type MotivoNoGenerica =
  | 'vacia'
  | 'palabras'        // no son 2 o 3
  | 'anio'            // lleva un año: 1993, 2024
  | 'nombre-propio'   // Jensen, Denny's, NVIDIA
  | 'cifra';          // un número suelto que ata la consulta a un dato

/**
 * Palabras que empiezan por mayúscula sin ser nombre propio. La lista es corta a propósito:
 * una consulta genérica del tipo que pide el prompt va en minúsculas, así que una mayúscula es
 * señal de nombre propio salvo en la primera palabra, donde puede ser sólo el estilo de quien
 * escribe.
 */
const ARRANQUES_CORRIENTES = new Set([
  'a', 'an', 'the', 'city', 'team', 'hands', 'person', 'people', 'office', 'street', 'work',
  'business', 'group', 'man', 'woman', 'child', 'young', 'old', 'close', 'aerial', 'night',
  'day', 'empty', 'modern', 'abstract', 'happy', 'sad', 'busy', 'open', 'dark', 'bright',
]);

const ANIO = /\b(1[89]|20)\d{2}\b/;
const CIFRA = /\d/;

/**
 * CUANTAS PALABRAS SE ADMITEN, Y POR QUE NO SON LAS 2-3 QUE DICE EL PROMPT.
 *
 * El prompt pide "2-3 palabras" y a renglón seguido da como ejemplo MEDIDO de éxito "city
 * street walking people", que son cuatro. Se contradice, y la medición le da la razón al
 * ejemplo, no a la cifra: de las 469 segundas consultas que fallaban el corte de 3 palabras,
 * 354 son de cuatro y la mayoría son del tipo que cualquier banco tiene a miles -- "hand
 * writing study notes", "restaurant busser clearing tables", "woman walking onto running
 * track". Cortarlas por largas marcaría como rotas 354 consultas sanas.
 *
 * Lo que de verdad rompe la red de seguridad es el nombre propio y el año, no el tamaño. El
 * tope se queda en CINCO como freno a la consulta precisa disfrazada de genérica, que es lo
 * que aparece a partir de seis.
 */
const PALABRAS_MIN = 2;
const PALABRAS_MAX = 5;

/** Un acrónimo —NVIDIA, NASA, NV1— es nombre propio aunque vaya en la primera palabra. */
function esAcronimo(palabra: string): boolean {
  const letras = palabra.replace(/[^A-Za-z]/g, '');
  return letras.length >= 2 && letras === letras.toUpperCase();
}

function pareceNombrePropio(palabra: string, primera: boolean): boolean {
  if (esAcronimo(palabra)) return true;
  // Un posesivo inglés —"Denny's", "McDonald's"— es siempre un nombre.
  if (/['’]s\b/.test(palabra) && /^[A-Z]/.test(palabra)) return true;
  if (!/^[A-Z]/.test(palabra)) return false;
  return !(primera && ARRANQUES_CORRIENTES.has(palabra.toLowerCase().replace(/[^a-z]/g, '')));
}

/** El motivo por el que la consulta no sirve como red de seguridad, o `null` si sirve. */
export function motivoNoGenerica(consulta: unknown): MotivoNoGenerica | null {
  const texto = String(consulta ?? '').trim();
  if (!texto) return 'vacia';
  // EL ORDEN DE ESTAS COMPROBACIONES ES EL MOTIVO QUE SE INFORMA, así que va de la causa real
  // a la circunstancial. Mirando primero el tamaño, "Denny's restaurant Portland Oregon" se
  // contaba como "4 palabras" y escondía sus tres nombres propios, que es lo que de verdad la
  // deja sin resultados. La primera medición, del 02-11-2026, estaba sesgada justo por eso.
  if (ANIO.test(texto)) return 'anio';
  const palabras = texto.split(/\s+/).filter(Boolean);
  for (const [i, palabra] of palabras.entries())
    if (pareceNombrePropio(palabra, i === 0)) return 'nombre-propio';
  if (CIFRA.test(texto)) return 'cifra';
  if (palabras.length < PALABRAS_MIN || palabras.length > PALABRAS_MAX) return 'palabras';
  return null;
}

/** Atajo legible para quien sólo quiere el sí o el no. */
export function esGenerica(consulta: unknown): boolean {
  return motivoNoGenerica(consulta) === null;
}
