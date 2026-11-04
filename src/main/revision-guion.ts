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
  'Te paso el TEXTO completo y el GANCHO (su arranque). Devuelve los DOS corregidos.',
  '',
  'CORRIGE SIEMPRE QUE LO VEAS:',
  '1. Palabras mal oídas -> la que tiene sentido ahí ("los juegos del ámbito" -> "los Juegos del',
  '   Hambre"; "me lucino" -> "alucino"; "nio" -> "Neo"; "vando" -> "bando"; "encambio" -> "en cambio").',
  '2. Artículos o preposiciones comidos ("te pusiste el lado" -> "te pusiste del lado").',
  '3. ¿? FALSOS: si lo que va entre ¿? es parte de una afirmación, quítalos y puntúa como frase',
  '   normal. "¿Por qué...?" que explica algo es "Porque...", "¿Cuándo...?" que no pregunta es',
  '   "Cuando...". Deja los ¿? SOLO en preguntas de verdad.',
  '4. Nombres propios con mayúscula. Puntuación mínima para que se lea bien.',
  '',
  'NO cambies el sentido, NO mejores el estilo, NO añadas ni quites ideas. El GANCHO corregido',
  'debe ser exactamente el arranque del TEXTO corregido.',
  '',
  'Responde SOLO este JSON: {"texto":"...","gancho":"..."}'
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

// ── 2 · EL GUION COMPLETO ──────────────────────────────────────────────────────────────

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
  '5. Un dato, cifra o nombre que CONTRADICE la transcripción.',
  '',
  'NO es un error: una frase reescrita con otras palabras, una pregunta retórica que sí',
  'pregunta, frases cortas, el tono, el estilo. NO los toques.',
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

export type Arreglo = { fragmento: string; correccion: string; motivo: string }

/**
 * Aplica SOLO los arreglos que se pueden comprobar. Es la pieza que hace seguro al revisor:
 * medido, sin ella un revisor «no cambia nada» 35 veces de 36 y la pantalla se llena de ruido.
 */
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
