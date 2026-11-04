/**
 * EL GUION, ANTES DE GASTAR LA VOZ · avisos que no cuestan nada y un pulido que cuesta
 * tres milesimas de dolar.
 *
 * POR QUE EXISTE. El 03-11-2026 se locutaron guiones que no eran guiones: eran la
 * TRANSCRIPCION CRUDA de Whisper, metida tal cual por el boton «Usar Transcripcion» cuando
 * la reescritura fallo por saldo. Suenan trabados porque arrastran lo que Whisper oyo mal:
 *
 *   «te pusiste EL lado»   «donde NIO despierta»   «eliges VANDO»   «ME LUCINO»
 *
 * MEDIDO sobre los 97 proyectos del disco: de los ocho guiones mas largos, CINCO eran
 * identicos a su transcripcion. No es un caso raro; es lo normal cuando algo falla y nadie
 * avisa. Y cada intento de voz se paga en ElevenLabs, asi que el error sale caro dos veces.
 *
 * LAS DOS CAPAS, Y POR QUE EN ESTE ORDEN:
 *
 *   1 · `avisosDelGuion` no llama a nadie: compara textos. Es gratis y es la que de verdad
 *       habria evitado el dia de hoy.
 *   2 · El pulido si llama al modelo, y por eso va DESPUES: no tiene sentido pulir una
 *       transcripcion cruda cuando lo que toca es reescribirla.
 *
 * MEDIDO sobre guiones reales: el pulido toca 1 frase de 200 en un guion bien reescrito, y
 * 38 de 50 en una transcripcion cruda. Es una red de seguridad, no un maquillador.
 */

/** ~850 caracteres por minuto hablado. Sale de los guiones reales de este CIPHER. */
export const CARACTERES_POR_MINUTO = 850

export type AvisoGuion = {
  clave: 'es-transcripcion' | 'encabezado' | 'cortado' | 'corto' | 'largo' | 'vacio'
  texto: string
  /** `grave` lo para todo hasta que el usuario decida; `aviso` solo se enseña. */
  nivel: 'grave' | 'aviso'
}

/**
 * Lo que hay que mirar ANTES de gastar un solo credito de voz.
 * No llama a nadie: es texto contra texto.
 */
export function avisosDelGuion (
  guion: string,
  transcripcion?: string,
  minutos?: number | null
): AvisoGuion[] {
  const avisos: AvisoGuion[] = []
  const g = (guion || '').trim()

  if (!g) {
    return [{ clave: 'vacio', nivel: 'grave', texto: 'El guion está vacío.' }]
  }

  // ── EL AVISO QUE IMPORTA ──
  // Se comparan sin espacios ni signos: el boton «Usar Transcripcion» une los segmentos con
  // un espacio, asi que una comparacion literal no lo cazaria siempre.
  const pelar = (t: string) => t.toLowerCase().replace(/[\s.,;:!?¡¿"'()—–-]/g, '')
  if (transcripcion && transcripcion.trim()) {
    const a = pelar(g), b = pelar(transcripcion)
    if (a === b) {
      avisos.push({
        clave: 'es-transcripcion', nivel: 'grave',
        texto: 'Este guion es la transcripción tal cual, sin reescribir. Arrastra lo que ' +
               'Whisper oyó mal y la voz lo leerá igual. Pulsa «Reescribir» antes de generar.'
      })
    }
  }

  // Un encabezado es invisible al leer y clarisimo al oir: la voz dice «DIRECTOR dos puntos».
  // Lo escribio Gemini en una prueba real del respaldo.
  if (/^[\p{Lu}\s]{3,24}:/u.test(g)) {
    avisos.push({
      clave: 'encabezado', nivel: 'grave',
      texto: 'El guion empieza con un encabezado y la voz lo va a leer en alto. Quítalo.'
    })
  }

  // Si no termina en signo de cierre, lo mas probable es que el modelo se quedara sin techo.
  if (!/[.!?]["»)\]]?$/.test(g)) {
    avisos.push({
      clave: 'cortado', nivel: 'grave',
      texto: 'El guion no termina en punto: puede estar cortado a mitad de frase.'
    })
  }

  if (minutos && minutos > 0) {
    const esperado = minutos * CARACTERES_POR_MINUTO
    if (g.length < esperado * 0.5) {
      avisos.push({
        clave: 'corto', nivel: 'aviso',
        texto: `Se queda corto para ${minutos} min: ~${Math.round(g.length / CARACTERES_POR_MINUTO)} min de voz.`
      })
    } else if (g.length > esperado * 1.8) {
      avisos.push({
        clave: 'largo', nivel: 'aviso',
        texto: `Se pasa de largo para ${minutos} min: ~${Math.round(g.length / CARACTERES_POR_MINUTO)} min de voz.`
      })
    }
  }
  return avisos
}

/** Si algo de lo encontrado debe parar la generacion hasta que el usuario decida. */
export const hayAlgoGrave = (avisos: AvisoGuion[]): boolean =>
  avisos.some(a => a.nivel === 'grave')

// ── EL PULIDO ──────────────────────────────────────────────────────────────────────────

/**
 * La instruccion del pulido. Dice lo que SE TOCA y, con el mismo detalle, lo que NO:
 * sin esa segunda mitad el modelo reescribe el guion entero y se pierde el estilo.
 */
export const INSTRUCCION_PULIDO = [
  'Este guion lo va a LEER EN VOZ ALTA una voz sintética. Devuélvelo listo para locutar.',
  '',
  'CORRIGE:',
  '- artículos y preposiciones equivocados ("el" donde va "del", "a" donde va "ha")',
  '- concordancias rotas de género, número o tiempo verbal',
  '- erratas, palabras pegadas o partidas mal',
  '- cifras, siglas y símbolos escritos como NO se dicen:',
  '    2025 -> dos mil veinticinco · 80% -> ochenta por ciento · AI -> inteligencia artificial',
  '',
  'Y SOBRE TODO, LA PUNTUACIÓN, que es lo que la voz obedece:',
  '- COMAS donde hace falta respirar, y fuera las que la hacen entrecortarse',
  '- PUNTO Y SEGUIDO para separar ideas dentro de una misma parte',
  '- PUNTO Y APARTE (una línea en blanco) cada vez que cambia el bloque narrativo:',
  '    del gancho al planteamiento, al desarrollo, al aterrizaje y al cierre.',
  '    Da pausas largas y evita que el guion suene de carrerilla.',
  '- parte las frases demasiado largas en dos, sin cambiar las palabras',
  '',
  'NO HAGAS:',
  '- no reescribas frases que ya están bien, ni cambies el estilo o el orden de las ideas',
  '- no añadas ni quites contenido',
  '- no pongas títulos, encabezados, viñetas, comillas ni guiones de lista',
  '',
  'Responde ÚNICAMENTE con el guion, en párrafos separados por una línea en blanco.'
].join('\n')

/** Las palabras con peso de un texto, para comparar DOS versiones por su contenido. */
function palabrasDe (t: string): Set<string> {
  return new Set(
    (t || '').toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter(w => w.length > 4)
  )
}

export type ControlPulido = {
  vale: boolean
  motivo?: string
  perdidas: string[]
  nuevas: string[]
}

/**
 * EL CONTROL QUE HACE FIABLE AL PULIDO.
 *
 * Un pulido que ademas reescribe no se nota leyendo por encima: el texto sigue sonando
 * bien, pero ya no dice lo mismo. Asi que se comparan los VOCABULARIOS. Si el pulido se
 * invento ideas o se comio otras, aparecen palabras que antes no estaban o desaparecen las
 * que si. Unas pocas son normales --quitar una sigla, partir una palabra-- pero muchas
 * significan que el modelo hizo otra cosa, y entonces el pulido NO se acepta.
 *
 * Medido sobre un guion real: 0 perdidas y 0 nuevas en 4.500 caracteres.
 */
export function controlarPulido (antes: string, despues: string): ControlPulido {
  const d = (despues || '').trim()
  if (!d) return { vale: false, motivo: 'el pulido volvió vacío', perdidas: [], nuevas: [] }

  const a = palabrasDe(antes), b = palabrasDe(d)
  const perdidas = [...a].filter(w => !b.has(w))
  const nuevas = [...b].filter(w => !a.has(w))

  // El techo es proporcional: en un guion largo cambiar diez palabras es ruido, y en uno
  // corto es otra cosa. Un 6 % deja sitio a las siglas y a las cifras escritas en letra.
  const techo = Math.max(8, Math.ceil(a.size * 0.06))
  if (perdidas.length > techo) {
    return { vale: false, perdidas, nuevas,
      motivo: `el pulido se dejó ${perdidas.length} palabras por el camino` }
  }
  if (nuevas.length > techo) {
    return { vale: false, perdidas, nuevas,
      motivo: `el pulido añadió ${nuevas.length} palabras que no estaban` }
  }
  // Y que no se haya comido medio guion sin que el vocabulario lo delate.
  const proporcion = d.length / Math.max(1, antes.trim().length)
  if (proporcion < 0.75 || proporcion > 1.35) {
    return { vale: false, perdidas, nuevas,
      motivo: `el pulido cambió demasiado el tamaño (${Math.round(proporcion * 100)} % del original)` }
  }
  return { vale: true, perdidas, nuevas }
}

/** Lo que cambio el pulido, para poder enseñarlo en vez de pedir fe. */
export function resumenDelPulido (antes: string, despues: string): {
  parrafosAntes: number; parrafosDespues: number
  comasAntes: number; comasDespues: number
  caracteresAntes: number; caracteresDespues: number
} {
  const parrafos = (t: string) => t.split(/\n\s*\n/).filter(p => p.trim()).length
  const comas = (t: string) => (t.match(/,/g) || []).length
  return {
    parrafosAntes: parrafos(antes), parrafosDespues: parrafos(despues),
    comasAntes: comas(antes), comasDespues: comas(despues),
    caracteresAntes: antes.trim().length, caracteresDespues: despues.trim().length
  }
}
