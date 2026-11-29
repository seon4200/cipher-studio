/**
 * ANTES Y DESPUES DE REESCRIBIR · corregir lo que Whisper oyo mal, y revisar el guion entero.
 *
 * POR QUE EXISTE. El 03-11-2026 un video de Instagram de 18,6 s salio con un guion que
 * empezaba «¿Viste a los juegos EL ÁMBITO y te pusiste EL LADO de la resistencia?». No fue el
 * reescritor: fue que el prompt le ORDENA conservar el arranque del video original «tal cual,
 * identico» --la regla del gancho probado, que es buena--, y ese arranque se sacaba de la
 * transcripcion EN BRUTO. En un video de 18 s, el gancho de 15 s es casi toda la
 * transcripcion, asi que el modelo copio obediente cada error de Whisper.
 *
 * LAS DOS PIEZAS, Y LO QUE LAS DECIDIO:
 *
 * 1 · LA CORRECCION DE LA TRANSCRIPCION, antes de reescribir. Se corrige el TEXTO y el GANCHO
 *     como texto corrido, y los segmentos NO SE TOCAN. MEDIDO: corregir segmento a segmento
 *     devolvia 12 trozos de 14 --juntaba frases-- y cada texto quedaba corrido de su tiempo,
 *     ademas de no ser estable (4 arreglos una pasada, 0 la siguiente). Como texto corrido:
 *     6 de 6 pasadas correctas en dos proyectos reales, tamaño x0,96.
 *
 * 2 · LA REVISION DEL GUION COMPLETO, despues de reescribir. Devuelve ARREGLOS verificables,
 *     no un guion nuevo, y cada uno se comprueba en codigo. MEDIDO con la primera instruccion:
 *     35 de 36 «arreglos» copiaban la frase sin cambiarla, el unico aplicado era un cambio de
 *     estilo --su propio motivo decia «No hay error grave»-- y el error real se quedo sin
 *     arreglar. Con la instruccion de abajo («si no puedes decir que esta mal, no lo
 *     incluyas»): arregla el error real, CERO cambios en un guion bueno, 3 de 3 pasadas
 *     identicas, 2 s. DeepSeek pensando acerto lo mismo en 80 s; Gemini flash ademas adivino
 *     palabras que la persona no dijo.
 *
 * NINGUNA DE LAS DOS BLOQUEA. Si fallan o lo que devuelven no pasa el control, se sigue con
 * lo que habia: son mejoras, y una mejora que se cae no puede dejar a nadie sin guion.
 */

// ── 1 · LA TRANSCRIPCION ───────────────────────────────────────────────────────────────

export const INSTRUCCION_CORRECCION = [
  'Eres corrector de transcripciones automáticas (Whisper) de vídeos en español.',
  'Whisper OYE MAL: confunde palabras que suenan parecido, se come artículos y preposiciones,',
  'y parte una frase larga poniendo ¿? a cada trozo aunque sea una afirmación.',
  '',
  // YA NO SE PIDE EL GANCHO APARTE (04-11-2026). Sale de los segmentos corregidos, y pedirlo
  // solo añadia un sitio por donde fallar: MEDIDO, en 2 de 3 pasadas el modelo devolvia el
  // video entero como gancho (x1,77) y el control tiraba un texto corregido perfecto. Sin esa
  // parte: 6 de 6 pasadas validas en tres proyectos.
  'Te paso el TEXTO completo. Devuélvelo corregido, entero y en el mismo orden.',
  '',
  'CORRIGE SIEMPRE QUE LO VEAS:',
  '1. Palabras mal oídas -> la que tiene sentido ahí ("los juegos del ámbito" -> "los Juegos del',
  '   Hambre"; "me lucino" -> "alucino"; "nio" -> "Neo"; "vando" -> "bando"; "encambio" -> "en cambio").',
  '2. Artículos o preposiciones comidos ("te pusiste el lado" -> "te pusiste del lado").',
  '3. ¿? FALSOS: si lo que va entre ¿? es parte de una afirmación, quítalos y puntúa como frase',
  '   normal. "¿Por qué...?" que explica algo es "Porque...", "¿Cuándo...?" que no pregunta es',
  '   "Cuando...". Deja los ¿? SOLO en preguntas de verdad.',
  '   EXCEPCIÓN: LA PRIMERA FRASE DEL TEXTO NO SE TOCA. Si el texto empieza con una pregunta,',
  '   SIGUE SIENDO UNA PREGUNTA, aunque te parezca que introduce una explicación. Ese arranque',
  '   es el gancho del vídeo y su trabajo es abrir una pregunta en la cabeza de quien mira.',
  '4. NOMBRES RECONSTRUIDOS. Si unas palabras corrientes que juntas NO SIGNIFICAN NADA están',
  '   donde debería ir un nombre de persona, lugar u obra --delante de "dijo", "escribió",',
  '   "afirmó", "contó", o como autor de una cita-- es un nombre que Whisper oyó por trozos:',
  '   recompónlo ("que sus denazaré dijo" -> "Jesús de Nazaret dijo"; "son su dijo" -> "Sun Tzu',
  '   dijo"). Si reconoces la cita, el nombre es el de quien la dijo. Si NO reconoces de quién',
  '   se habla, déjalo como está: no inventes un nombre.',
  '5. Nombres propios con mayúscula. Puntuación mínima para que se lea bien.',
  '',
  'NO cambies el sentido, NO mejores el estilo, NO añadas ni quites ideas.',
  '',
  'Responde SOLO este JSON: {"texto":"..."}'
].join('\n')

const plano = (t: string) => (t || '').replace(/\s+/g, ' ').trim()

export type ControlCorreccion = { vale: boolean; motivo?: string }

/**
 * Lo que se le exige a una correccion antes de usarla en lugar de la transcripcion.
 * Corregir es cambiar palabras sueltas: el tamaño apenas se mueve (medido x0,95-0,98).
 */
export function validarCorreccion (
  textoOriginal: string, ganchoOriginal: string,
  corregido: { texto?: unknown; gancho?: unknown } | null | undefined
): ControlCorreccion {
  const texto = plano(String(corregido?.texto ?? ''))
  const gancho = plano(String(corregido?.gancho ?? ''))
  if (!texto) return { vale: false, motivo: 'la corrección volvió vacía' }
  const r = texto.length / Math.max(1, plano(textoOriginal).length)
  if (r < 0.8 || r > 1.25) {
    return { vale: false, motivo: `cambió demasiado el tamaño (x${r.toFixed(2)}): eso es reescribir` }
  }
  if (plano(ganchoOriginal)) {
    if (!gancho) return { vale: false, motivo: 'el gancho volvió vacío' }
    const rg = gancho.length / plano(ganchoOriginal).length
    if (rg < 0.7 || rg > 1.35) return { vale: false, motivo: `el gancho cambió de tamaño (x${rg.toFixed(2)})` }
    // EL GANCHO TIENE QUE SER EL ARRANQUE DEL TEXTO. Si no lo es, el prompt mandaria
    // conservar literal una frase que el resto del guion no continua.
    const cabeza = gancho.slice(0, 40).toLowerCase()
    if (!texto.toLowerCase().startsWith(cabeza)) {
      return { vale: false, motivo: 'el gancho corregido no es el arranque del texto corregido' }
    }
  }
  return { vale: true }
}

// ── 1b · LA CORRECCION, DE VUELTA A LOS SEGMENTOS ──
// Vive en `shared/reparto-correccion`: la usa tambien la pantalla.
export { repartirCorreccion } from '../shared/reparto-correccion'

// ── 2 · EL GUION COMPLETO ──────────────────────────────────────────────────────────────

// MEDIDO el 05-11-2026: la regla 5 vieja («Un dato, cifra o nombre que CONTRADICE la
// transcripcion») devolvia el guion al video original frase por frase. En un guion real hizo 10
// «arreglos» cuyo motivo era siempre «la transcripcion dice X»: le quito el «tu» al espectador en
// 4 («Tu mente trabaja» -> «Nuestra mente funciona»), metio la frase puente que el prompt prohibe
// copiar («y aqui es donde») y un error de Whisper («quedaba aprobada» -> «te ha probado»). La
// copia literal del original paso del 74 % al 100 %. Con esta: 0 arreglos en 3 de 3 pasadas sobre
// ese mismo guion, y sigue arreglando los errores de verdad (6 de 6, medido el 04-11-2026).
export const INSTRUCCION_REVISION = [
  'Eres el revisor final de un guion que se va a LOCUTAR. Te paso la TRANSCRIPCIÓN de la que',
  'sale y el GUION. Tu trabajo es encontrar ERRORES, no opinar sobre el estilo.',
  '',
  'Es un ERROR, y debes corregirlo:',
  '1. Una frase que no tiene sentido o no se entiende al oírla.',
  '2. Una falsa pregunta: algo entre ¿? que es una afirmación. Ej: «¿Por qué esta vez es la',
  '   realidad en la que vives?» cuando explica una causa es «Porque esta vez es la realidad...».',
  '3. Restos de mala transcripción («el ámbito» por «el Hambre», «me lucino» por «alucino»).',
  '4. Concordancia rota, o artículo/preposición equivocados («el lado» por «del lado»).',
  '5. Un DATO que contradice la transcripción: otra cantidad, otra fecha, otra persona, otro',
  '   lugar o un hecho al revés. «cien» y «100» son el MISMO dato escrito de otra forma: eso no',
  '   es una contradicción.',
  '',
  'LA TRANSCRIPCIÓN ES AUTOMÁTICA Y TRAE ERRORES DE OÍDO. Sirve para comprobar DATOS, no para',
  'copiar cómo se escribe algo. Si el guion escribe un nombre, una frase o una puntuación distinto',
  'que la transcripción, y lo del guion tiene sentido, EL GUION ESTÁ BIEN. Nunca cambies el guion',
  'para que se parezca a la transcripción: «Sun Tzu» no se cambia por «son su», «Friedrich» no se',
  'cambia por «Frederick», «Te leo en los comentarios» no se cambia por «tené unos comentarios», y',
  'una cita con ¿? no pierde sus ¿? porque la transcripción no los tenga.',
  '',
  'NO es un error: una frase reescrita con otras palabras, una pregunta retórica que sí',
  'pregunta, frases cortas, el tono, el estilo. Tampoco un número escrito en letras (va así a',
  'propósito, porque se locuta) ni una palabra distinta para lo mismo («asientos» o «escaños»).',
  'NO los toques.',
  '',
  'REGLA DE ORO: un arreglo solo existe si "correccion" es DISTINTA de "fragmento" y puedes',
  'decir en "motivo" qué está mal. Si no, no lo incluyas. Un guion bueno tiene CERO arreglos,',
  'y devolver {"arreglos":[]} es una respuesta correcta y frecuente.',
  '',
  'Responde SOLO este JSON:',
  '{"arreglos":[{"fragmento":"<copia EXACTA del guion>","correccion":"<cómo debe quedar>",',
  '  "motivo":"<qué está mal>"}]}',
  'Fragmento: lo más corto posible pero único. Como mucho 10 arreglos.'
].join('\n')

// ── 3 · LO REAL (20-11-2026, prompt maestro «el guionista con conciencia») ────────────────────────────
// El revisor de arriba solo caza lo que CONTRADICE la transcripcion. MEDIDO con un guion real de Libia: dejaba pasar
// «hoy se venden esclavos» (era 2017), «el petróleo ahora tiene otros dueños» (eran licencias de exploración) y
// «primero se elimina al que estorba» (un culpable sin fuente). Este mira cinco cosas y cambio 8 a 18 frases por guion.
export const MULETILLAS_PROHIBIDAS = ['y aquí es donde', 'piensa en eso un segundo', 'presta atención', 'conecta los puntos',
  'no es una conspiración, es un patrón', 'no es una opinión, es un dato', 'esto lo cambia todo', 'la próxima vez que', 'pero esa no es toda la historia']
export function instruccionReal (muletillas: readonly string[] = MULETILLAS_PROHIBIDAS): string {
  return [
    "Eres el revisor de un guion INFORMATIVO que se va a locutar. Te paso las FUENTES (la transcripción del vídeo de origen y los datos investigados, cada uno comprobado contra su página) y el GUION. Tu trabajo es que todo lo que dice sea REAL. Busca SOLO estos cinco errores:",
    "1. Afirma un hecho, una cifra, una fecha, una intención o una consecuencia que no está en las fuentes, o dice MÁS de lo que dicen (por ejemplo «el petróleo ahora tiene otros dueños» cuando las fuentes hablan de licencias de exploración). Corrección: lo que sí dicen las fuentes, o la misma idea como pregunta.",
    "   · Un hecho que SÍ está en las fuentes, aunque esté dicho con otras palabras, está BIEN: no lo toques y NO le añadas quién lo dice. Añadir «según…» a una frase no arregla nada y no es un arreglo.",
    "2. Cuenta como de hoy algo que pasó en un año concreto, o pone mal una fecha. Si los datos investigados y la transcripción no coinciden en una fecha o una cifra, vale la de los datos investigados. Corrección: con su fecha.",
    "3. Une dos hechos como causa y efecto, o afirma un patrón, un plan, un complot o un culpable, sin que ninguna fuente lo diga («primero se elimina al que estorba», «es el mismo patrón», «la secuencia tiene dueños», «no es una teoría»). Corrección: la misma idea como pregunta, o como una coincidencia que al narrador le llama la atención.",
    "4. Usa una de estas frases o una parecida: [TICS]. Corrección: la frase sin esa muletilla.",
    "5. Riñe al espectador, le da un consejo o le dice lo que pensó o lo que le hicieron («la próxima vez que…», «pregúntate…», «nos enseñaron a mirar hacia otro lado»). Corrección: una pregunta o un dato.",
    "NO toques nada más: ni el estilo, ni el «tú», ni las opiniones dichas como del narrador («yo creo», «a mí me recuerda»: no las conviertas en preguntas), ni las comparaciones de la vida diaria, ni los números escritos en letras. Una frase bien no se toca.",
    "REGLA DE ORO: cada arreglo dice qué regla rompe y por qué. Si no puedes decirlo, no lo incluyas.",
    "Responde SOLO este JSON: {\"arreglos\":[{\"fragmento\":\"<copia EXACTA del guion, lo más corta posible pero única>\",\"correccion\":\"<cómo debe quedar>\",\"motivo\":\"<regla 1 a 5 y por qué>\"}]}",
    "Como mucho 20 arreglos.",
  ].join('\n').split('[TICS]').join(muletillas.map(t => '«' + t + '»').join(', '))
}

export type Arreglo = { fragmento: string; correccion: string; motivo: string }

/**
 * Aplica SOLO los arreglos que se pueden comprobar. Es la pieza que hace seguro al revisor:
 * medido, sin ella un revisor «no cambia nada» 35 veces de 36 y la pantalla se llena de ruido.
 */
const planoMin = (t: string): string => String(t || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** ¿La frase le habla al que mira? Las formas del «tú» que usa John en sus guiones. */
const hablaAlEspectador = (t: string): boolean =>
  /(^|[^a-zñ])(tu|tus|te|ti|tuyo|tuya|tuyos|tuyas|contigo)([^a-zñ]|$)/.test(planoMin(t))
// Las frases puente del prompt maestro que el modelo copiaba tal cual en vez de escribir las suyas.
/** La frase sin sus «según …» y sin signos: para ver si un arreglo solo añade quién lo dice. */
const sinSegun = (t: string): string => planoMin(t).replace(/,?\s*segun\s+[^.,;:!?]*/g, '').replace(/[^a-z0-9n]+/g, '')
const PUENTES_PROHIBIDOS = ['pero esa no es toda la historia', 'y aqui es donde', 'lo que los libros no te dicen',
  'lo que los noticieros no te dicen']

export function aplicarArreglos (guion: string, arreglos: unknown): {
  texto: string; aplicados: Arreglo[]; descartados: Array<{ arreglo: Arreglo; por: string }>
} {
  let texto = guion
  const aplicados: Arreglo[] = []
  const descartados: Array<{ arreglo: Arreglo; por: string }> = []
  const lista = Array.isArray(arreglos) ? arreglos : []
  for (const bruto of lista) {
    const a: Arreglo = {
      fragmento: String((bruto as any)?.fragmento ?? ''),
      correccion: String((bruto as any)?.correccion ?? ''),
      motivo: String((bruto as any)?.motivo ?? '')
    }
    let por = ''
    if (!a.fragmento.trim()) por = 'fragmento vacío'
    else if (!a.correccion.trim()) por = 'corrección vacía: borraría texto'
    else if (a.fragmento === a.correccion) por = 'no cambia nada'
    else {
      const veces = texto.split(a.fragmento).length - 1
      if (veces === 0) por = 'el fragmento no está tal cual en el guion'
      else if (veces > 1) por = `el fragmento aparece ${veces} veces y no se sabe cuál`
      // Un arreglo cambia una frase; uno que la triplica esta escribiendo otra cosa.
      else if (a.correccion.length > a.fragmento.length * 2.5 + 40) por = 'la corrección reescribe de más'
      else if (!a.motivo.trim()) por = 'sin motivo: si no se puede decir qué está mal, no es un error'
      // TRES COSAS QUE UN ARREGLO NO PUEDE HACER, digan lo que digan las instrucciones. Son las
      // tres que se midieron rompiendo guiones buenos, y ninguna arregla un error de verdad:
      // quitarle el «tú» al espectador (es el Efecto Espejo de John), pasar a cifra un numero
      // escrito en letras (la voz lo lee mal) y meter una frase puente que el prompt prohibe copiar.
      else if (hablaAlEspectador(a.fragmento) && !hablaAlEspectador(a.correccion)) por = 'le quita el «tú» al espectador'
      else if (/\d/.test(a.correccion) && !/\d/.test(a.fragmento)) por = 'pasa a cifra un número escrito en letras'
      // MEDIDO el 20-11-2026: el revisor de lo real lo metió 28 veces en un guion. No dice quién; solo estorba al oírlo.
      else if (/seg[uú]n (una )?fuentes?\b/i.test(planoMin(a.correccion)) && !/seg[uú]n (una )?fuentes?\b/i.test(planoMin(a.fragmento))) por = 'mete «según una fuente»'
      // Y tampoco uno que SOLO añade quién lo dice («…, según la BBC»): MEDIDO, 18 de 18 arreglos de un guion eran eso.
      else if (/segun/.test(planoMin(a.correccion)) && !/segun/.test(planoMin(a.fragmento)) && sinSegun(a.correccion) === sinSegun(a.fragmento)) por = 'solo añade «según…»'
      else if (/\.(com|org|net|es|mx)\b/i.test(a.correccion) && !/\.(com|org|net|es|mx)\b/i.test(a.fragmento)) por = 'mete una dirección web, que la voz leería tal cual'
      else if (PUENTES_PROHIBIDOS.some(f => planoMin(a.correccion).includes(f) && !planoMin(a.fragmento).includes(f)))
        por = 'mete una frase puente que el prompt prohíbe copiar'
    }
    if (por) { descartados.push({ arreglo: a, por }); continue }
    texto = texto.replace(a.fragmento, a.correccion)
    aplicados.push(a)
  }
  return { texto, aplicados, descartados }
}

/** Saca el JSON de una respuesta aunque venga envuelta en ```json. Nunca lanza. */
export function leerJSON (texto: string): any {
  try { return JSON.parse(String(texto || '').replace(/```json|```/g, '').trim()) } catch { return null }
}
