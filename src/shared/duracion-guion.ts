/**
 * CUÁNTO DEBE DURAR UN GUION, Y CÓMO SE ORGANIZA EN CADA DURACIÓN.
 *
 * El prompt maestro de John (`src/prompt-maestro.txt`) no dice en ningún sitio cuánto debe
 * durar el guion. MEDIDO sobre 69 proyectos: cuando reescribe de verdad, multiplica el texto
 * por 4 o 5 -- un vídeo de 83 s produjo 5.666 caracteres, que son 6,5 minutos de voz, y
 * ElevenLabs cortó a los 40 s sin terminar.
 *
 * La causa no es relleno de palabras: es estructura de más. El prompt pide CINCO actos
 * obligatorios, que caben en cinco minutos y no caben en uno. Este módulo le dice al modelo
 * cuántos caracteres tiene y cómo repartirlos.
 *
 * Nada de esto toca el estilo de John. Su prompt se mantiene palabra por palabra; lo que se
 * añade son las cifras y el andamiaje.
 */

// 0.5 = 30 SEGUNDOS. Lo pidio John el 5-11-2026 para el apartado «Crear IA». Va en minutos
// como los demas para que todo lo que ya hace cuentas con esto (techo de tokens, avisos de
// longitud) siga valiendo sin un caso aparte.
export const DURACIONES = [0.5, 1, 3, 5, 8, 15] as const;
export type MinutosGuion = (typeof DURACIONES)[number];

/**
 * CARACTERES POR SEGUNDO, MEDIDOS EN 26 AUDIOS REALES DE JOHN.
 *
 * Se sacaron de `transcriptSegments` contra la duración de cada audio:
 *
 *   cortos  (< 90 s)    11 audios   mediana 18,1   rango 16,2-22,9
 *   medios  (90-180 s)  12 audios   mediana 15,4   rango 13,8-17,5
 *   largos  (> 180 s)    3 audios   mediana 16,5   rango 12,6-18,6
 *
 * Habla MÁS RÁPIDO en los cortos, así que una media global desviaría los tiempos. Cada
 * duración usa el ritmo de su banda.
 */
export function caracteresPorSegundo(segundos: number): number {
  if (segundos < 90) return 18.1;
  if (segundos <= 180) return 15.4;
  return 16.5;
}

export function caracteresPara(minutos: MinutosGuion): number {
  const segundos = minutos * 60;
  return Math.round(segundos * caracteresPorSegundo(segundos));
}

type Plan = {
  bloques: string;
  gancho: string;
  bucles: string;
  datos: string;
  espejo: string;
  extra: string;
};

/**
 * LO QUE ESCALA CON LA DURACIÓN NO SON LOS ACTOS: ES CUÁNTAS VECES SE VUELVE A ENGANCHAR.
 *
 * Dos instrucciones del prompt están escritas en absoluto y deberían ser relativas:
 *
 *  - "El Gancho Orgánico (Los primeros 15 segundos)" -- 15 s fijos son el 25 % de un vídeo de
 *    un minuto y el 0,8 % de uno de treinta.
 *  - "Cada sección debe abrir un nuevo bucle de curiosidad" -- con cinco secciones son
 *    siempre cinco bucles, dure lo que dure.
 *
 * Aquí se corrigen las dos: el gancho se mide en proporción y los bucles salen de un ritmo de
 * uno cada ~90 segundos.
 */
const PLANES: Record<MinutosGuion, Plan> = {
  // 30 s son ~540 caracteres: unas seis frases. Ni siquiera caben los tres bloques del minuto,
  // asi que el enigma y el nucleo van juntos y el cierre es la ultima frase del giro.
  0.5: {
    bloques: 'DOS bloques, no cinco: (1) Gancho con el dato, (2) Giro y cierre. A esta ' +
      'duración no hay sitio para planteamiento ni aterrizaje: cada frase tiene que empujar ' +
      'a la siguiente.',
    gancho: '2 a 3 segundos: la primera frase',
    bucles: 'UN solo bucle de curiosidad: se abre en la primera frase y se cierra en la última',
    datos: 'UN dato real, y ese dato ES el gancho',
    espejo: 'una vez, en el giro',
    extra: 'Sin llamada a la acción: el cierre es la última frase del giro, y se acaba ahí.',
  },
  1: {
    bloques: 'TRES bloques, no cinco: (1) Gancho y enigma juntos, (2) Núcleo, (3) Cierre. ' +
      'A esta duración cada acto tendría dos frases, y dos frases no son un acto: el ' +
      'Planteamiento va dentro del gancho y el Aterrizaje dentro del cierre.',
    gancho: '3 a 5 segundos',
    bucles: 'UN solo bucle de curiosidad: se abre en el gancho y se cierra en el núcleo',
    datos: 'UN dato real, y ese dato ES el gancho',
    espejo: 'una vez, en el cierre',
    extra: 'Sin llamada a la acción elaborada: una frase y fuera.',
  },
  3: {
    bloques: 'CUATRO bloques: (1) Gancho, (2) Enigma, (3) Núcleo, (4) Cierre con el ' +
      'aterrizaje dentro.',
    gancho: '5 a 8 segundos',
    bucles: 'DOS bucles',
    datos: 'DOS datos reales',
    espejo: 'dos veces',
    extra: '',
  },
  5: {
    bloques: 'LOS CINCO ACTOS tal como están escritos arriba. Esta es la duración para la ' +
      'que se diseñó la estructura y caben con holgura.',
    gancho: '10 a 15 segundos',
    bucles: 'TRES o CUATRO bucles',
    datos: 'TRES datos reales',
    espejo: 'tres veces',
    extra: '',
  },
  8: {
    bloques: 'Los cinco actos, con el Desarrollo Analítico partido en DOS MÓDULOS. Cada ' +
      'módulo tiene su propio mini-gancho al empezar y su recompensa al terminar.',
    gancho: '10 a 15 segundos',
    bucles: 'CINCO o SEIS bucles, uno cada ~80 segundos',
    datos: 'CUATRO o CINCO datos reales',
    espejo: 'una vez por módulo, y una en el cierre',
    extra: 'SUBE LA TENSIÓN ENTRE EL MINUTO 3 Y EL 5: ahí es donde se cae la atención en ' +
      'vídeo largo. Mete ahí una revelación o un giro, que salga de los datos: nunca de la imaginación. Y añade UNA recapitulación ' +
      'corta ("hasta aquí, lo que sabemos es...") para recoger a quien se distrajo.',
  },
  15: {
    bloques: 'Los cinco actos, con el Desarrollo Analítico partido en CUATRO o CINCO ' +
      'MÓDULOS. Cada módulo abre con su mini-gancho, cierra con un dato o un giro, y ese ' +
      'cierre abre el siguiente. Sin esos módulos son miles de palabras seguidas sin ' +
      'estructura interna, y ahí es donde se pierde la gente.',
    gancho: '15 a 20 segundos',
    bucles: 'NUEVE o DIEZ bucles, uno cada ~90 segundos',
    datos: 'SIETE u OCHO datos reales',
    espejo: 'una vez por módulo, y una en el cierre',
    extra: 'SUBE LA TENSIÓN ENTRE EL MINUTO 3 Y EL 5. Y mete una RECAPITULACIÓN corta cada ' +
      'cinco minutos aproximadamente.',
  },
};

/**
 * LOS PILARES DEL ESTILO DE JOHN, CONTADOS.
 *
 * Su prompt los nombra pero no los cuantifica, así que el modelo los aplicaba a ojo. El que
 * más le importa, y lo dijo explícitamente: el dato real NO es adorno, es la puerta de
 * entrada que genera la intriga.
 */
function reglasDeEstilo(plan: Plan): string {
  return [
    `- DATOS REALES: ${plan.datos} como mínimo. Cada bloque abre con un dato verificable sacado del texto`,
    '  original o de los datos investigados -- una cifra, un hallazgo, un hecho comprobable. ESE DATO ES LA INTRIGA, NO EL',
    '  ADORNO: se suelta antes de explicarlo, para que la explicación se vuelva necesaria.',
    // UN SUELO, NO UN TECHO. `plan.espejo` decia «dos veces» o «una vez, en el cierre», y el
    // prompt de John dice «nunca dos frases seguidas sin señalar al espectador»: ganaba el techo.
    '- EFECTO ESPEJO ("Tú"): más o menos una de cada cuatro frases le habla al espectador y devuelve el',
    '  dato a su vida. Nunca para reñirlo, darle consejos ni decirle lo que pensó.',
    '- NEURO-TRADUCCIÓN: todo concepto técnico se traduce a algo visible ANTES de seguir.',
    '  Nunca dejes un término sin aterrizar.',
    '- ORACIONES CORTAS: máximo 18 palabras por frase en el gancho y en los cierres de bloque.',
    // «Una obligatoria» empujaba a las de ejemplo del prompt, que el modelo copiaba tal cual.
    '- FRASES PUENTE: entre bloque y bloque, una frase TUYA que convierta el dato en algo que le',
    '  afecta al que mira. Nunca copies las de ejemplo.',
    '- DISONANCIA COGNITIVA: cada bucle cuestiona una creencia del espectador, no se limita a',
    '  prometer información.',
  ].join('\n');
}

/** El bloque de reglas que se inyecta en el prompt según el botón de Tiempos. */
/** «30 segundos», «1 minuto», «3 minutos». */
export function nombreDeDuracion(minutos: MinutosGuion): string {
  if (minutos < 1) return `${Math.round(minutos * 60)} segundos`;
  return `${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}`;
}

/** Corto, para botones: «30 s», «1 min». */
export function etiquetaDeDuracion(minutos: MinutosGuion): string {
  return minutos < 1 ? `${Math.round(minutos * 60)} s` : `${minutos} min`;
}

export function reglasDeDuracion(minutos: MinutosGuion): string {
  const plan = PLANES[minutos];
  const car = caracteresPara(minutos);
  const lineas = [
    '',
    '=== LONGITUD Y ORGANIZACIÓN (OBLIGATORIO) ===',
    '',
    `DURACIÓN OBJETIVO: ${nombreDeDuracion(minutos)} hablados.`,
    `LONGITUD: ${car.toLocaleString('es-ES')} caracteres, con un margen del 10 % arriba o abajo.`,
    'ES UN LÍMITE DURO, NO UNA SUGERENCIA. Si no cabe todo lo que quieres contar, recorta',
    'contenido; no recortes el gancho ni el cierre.',
    '',
    `ESTRUCTURA PARA ESTA DURACIÓN: ${plan.bloques}`,
    '',
    `GANCHO: ${plan.gancho}. La instrucción de "los primeros 15 segundos" que aparece arriba se`,
    'sustituye por esta, que es la que corresponde a la duración pedida.',
    '',
    `BUCLES DE CURIOSIDAD: ${plan.bucles}. La instrucción de "uno por sección" se sustituye por`,
    'esta. CIERRA TODOS LOS QUE ABRAS: un bucle sin cerrar se nota y se castiga.',
    '',
    reglasDeEstilo(plan),
  ];
  if (plan.extra) lineas.push('', plan.extra);
  lineas.push('');
  return lineas.join('\n');
}

/**
 * EL VÍDEO DE ORIGEN YA FUNCIONÓ, ASÍ QUE SU GANCHO NO SE TIRA.
 *
 * Es la regla que puso John: si pasa el audio de un vídeo, ese vídeo es un diamante. Tirar su
 * gancho para inventar otro es tirar la prueba.
 *
 * El prompt hace hoy lo contrario -- "REESCRIBIRLO POR COMPLETO" y "Inicia directamente con la
 * afirmación más disruptiva que encuentres en el texto original" --, o sea, autoriza a
 * descartar el gancho probado y buscarse otro.
 *
 * El grado de fidelidad lo decidió él: las primeras palabras tal cual, las siguientes con un
 * cambio ligero, y de ahí en adelante escritura normal.
 */
/**
 * ¿EL TEXTO ESTÁ EN ESPAÑOL? (11-11-2026). Un vídeo en inglés, ruso o chino no puede copiar su arranque LITERAL en un
 * guion en español: la reescritura lo pega tal cual. MEDIDO: el arranque de la guerra de los Cien Años («Just imagine…»)
 * se mandaba literal al guionista. Heurística sin llamadas: palabras comunes de español frente a inglés, y letras no latinas.
 */
export function esEspanol(texto: string): boolean {
  const t = String(texto || '');
  if (!t.trim()) return true;
  const noLatinas = (t.match(/[Ѐ-ӿ぀-ヿ一-鿿؀-ۿ]/g) || []).length;
  const letras = (t.match(/[A-Za-zÁÉÍÓÚÑáéíóúñüЀ-ӿ぀-ヿ一-鿿؀-ۿ]/g) || []).length;
  if (letras && noLatinas / letras > 0.3) return false;
  const palabras = t.toLowerCase().match(/[a-záéíóúñü]+/g) || [];
  const es = new Set(['de', 'la', 'que', 'el', 'en', 'y', 'los', 'las', 'por', 'con', 'para', 'una', 'un', 'es', 'se', 'no', 'lo', 'del', 'su', 'al', 'como', 'pero', 'más']);
  const en = new Set(['the', 'and', 'of', 'that', 'with', 'is', 'are', 'for', 'this', 'to', 'in', 'it', 'was', 'you', 'they', 'not', 'but', 'from']);
  const aciertosEs = palabras.filter(w => es.has(w)).length;
  const aciertosEn = palabras.filter(w => en.has(w)).length;
  return aciertosEn < 2 || aciertosEs >= aciertosEn;
}

export function bloqueGanchoProbado(ganchoOriginal: string): string {
  // CINCO PALABRAS COMO MUCHO, regla de John (05-11-2026): «el intro del video solo debe usarse
  // unas 5 palabras a lo mucho». Antes entraban los primeros 15 s enteros -- 40 a 60 palabras --
  // y el modelo calcaba el original desde ahi. MEDIDO en dos videos reales, con las mismas dos
  // pasadas: la copia literal del original fuera del gancho bajo de 70-76 % a 25-30 % (pareja) y
  // de 56-30 % a 1-18 % (borracho), y las frases que le hablan al espectador subieron en la pareja
  // de 11-7 % a 25-20 %. Ningun dato inventado en ninguna.
  const limpio = ganchoOriginal.trim().split(/\s+/).filter(Boolean).slice(0, 5).join(' ');
  if (!limpio) return '';
  // OTRO IDIOMA (11-11-2026): el arranque NO se pega literal en un guion en español. Se pide su jugada, traducida.
  // Se mide con el arranque ENTERO (unos 15 s), no con las cinco palabras: en cinco palabras no hay pruebas.
  if (!esEspanol(ganchoOriginal)) return [
    '',
    '=== EL VÍDEO ORIGINAL ESTÁ EN OTRO IDIOMA ===',
    'El texto de origen está en otro idioma. Escribe TODO el guion en español. Si su arranque funciona, copia la',
    'JUGADA (una pregunta, un dato sorprendente, una frase corta que engancha), no las palabras: tradúcela e',
    'invéntala en español, sin copiar ni una frase del original.',
  ].join('\n');
  return [
    '',
    '=== ESTE VÍDEO YA FUNCIONÓ: SU GANCHO SE RESPETA ===',
    '',
    'El texto de origen es la transcripción de un vídeo que ya demostró funcionar. Su arranque',
    'es una jugada probada, y sustituirla por una idea tuya es tirar la prueba a la basura.',
    '',
    'ESTE ES EL ARRANQUE REAL, LITERAL:',
    `"${limpio}"`,
    '',
    'CÓMO SE USA:',
    // Esto sustituye a «las siguientes cambian ligeramente: mismo orden de revelacion» y a «lo
    // que el original narra se conserva entero... tu aportacion es el tono». Las dos frenaban el
    // «REESCRIBIRLO POR COMPLETO» del prompt de John: el modelo obedecia a la que va mas cerca de
    // la transcripcion y el guion salia el original con otras palabras.
    '- EMPIEZA EL GUION CON ESAS PALABRAS, IDÉNTICAS. Son como mucho cinco, y son lo ÚNICO que se',
    '  copia del original.',
    '- DESDE LA PALABRA SIGUIENTE, EL GUION ES TUYO: tu esencia, tu estructura y tus frases, las de',
    '  este prompt. No sigas el orden del original ni reutilices sus frases.',
    '- La transcripción es la MATERIA PRIMA: de ella sale el tema y salen los hechos. Los datos, las',
    '  cifras y los nombres se respetan, y no se inventa ninguno que no esté en ella.',
    '',
  ].join('\n');
}

/**
 * LAS PRIMERAS PALABRAS DEL VÍDEO, SACADAS DE LOS SEGMENTOS QUE YA ESTÁN GUARDADOS.
 *
 * No hace falta nada nuevo: `transcriptSegments` trae cada frase con su inicio y su fin. Se
 * cogen las frases completas que caben en los primeros `segundos`, nunca un corte a mitad de
 * frase, porque media frase no es un gancho.
 */
export function ganchoDeSegmentos(
  segmentos: ReadonlyArray<{ start?: number; startSeconds?: number; text?: string }> | undefined,
  segundos = 15,
): string {
  if (!Array.isArray(segmentos) || !segmentos.length) return '';
  const dentro: string[] = [];
  for (const s of segmentos) {
    const inicio = Number(s.start ?? s.startSeconds);
    if (!Number.isFinite(inicio)) continue;
    if (inicio > segundos) break;
    const t = typeof s.text === 'string' ? s.text.trim() : '';
    if (t) dentro.push(t);
  }
  // Si la primera frase ya pasa del tope, se devuelve esa sola: vale más una frase entera
  // fuera de tiempo que ninguna.
  if (!dentro.length) {
    const primera = segmentos.find(s => typeof s.text === 'string' && s.text.trim());
    return primera && typeof primera.text === 'string' ? primera.text.trim() : '';
  }
  return dentro.join(' ');
}

/**
 * Pega las reglas y el gancho en la plantilla, justo antes de la línea de la transcripción.
 *
 * `datos` (fase 3 de docs/ESTILOS-NARRATIVOS.md) es el dosier ya escrito para el guionista, y va
 * el ÚLTIMO: el bloque del gancho dice que no hay más datos que los de la transcripción, y el
 * dosier lo amplía. Sin `datos` el prompt sale letra por letra como antes; lo clava
 * `tests/prompt-estilo.cjs` contra una copia congelada de este fichero.
 */
export function construirPrompt(
  plantilla: string,
  texto: string,
  minutos: MinutosGuion | null,
  ganchoOriginal?: string,
  datos?: string,
): string {
  const añadidos = [
    minutos ? reglasDeDuracion(minutos) : '',
    ganchoOriginal ? bloqueGanchoProbado(ganchoOriginal) : '',
    datos || '',
  ].filter(Boolean).join('\n');
  if (!añadidos) return plantilla.replace('[TRANSCRIPCIÓN]', texto);
  // El marcador vive en la ÚLTIMA línea de la plantilla ("Transcripción a reescribir:
  // [TRANSCRIPCIÓN]"). Las reglas van justo antes, para que el modelo las lea con el estilo
  // todavía fresco y antes de ver el texto.
  const marca = 'Transcripción a reescribir:';
  const i = plantilla.lastIndexOf(marca);
  const conReglas = i === -1
    ? `${plantilla}\n${añadidos}`
    : `${plantilla.slice(0, i)}${añadidos}\n${plantilla.slice(i)}`;
  return conReglas.replace('[TRANSCRIPCIÓN]', texto);
}
