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
    | 'cifras' | 'frase-larga' | 'se-oye-otra-cosa' | 'siglas'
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
  minutos?: number | null,
  /** La voz elegida es una clonada de OmniVoice: se le avisa de lo que ESA voz lee mal. */
  vozClonada = false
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
    // 30 s llega como 0.5: «0.5 min» y «~1 min de voz» no le dicen nada a nadie.
    const cuanto = (min: number) => min < 1 ? `${Math.round(min * 60)} s` : `${Math.round(min)} min`
    if (g.length < esperado * 0.5) {
      avisos.push({
        clave: 'corto', nivel: 'aviso',
        texto: `Se queda corto para ${cuanto(minutos)}: ~${cuanto(g.length / CARACTERES_POR_MINUTO)} de voz.`
      })
    } else if (g.length > esperado * 1.8) {
      avisos.push({
        clave: 'largo', nivel: 'aviso',
        texto: `Se pasa de largo para ${cuanto(minutos)}: ~${cuanto(g.length / CARACTERES_POR_MINUTO)} de voz.`
      })
    }
  }

  // ── LO QUE SE OYE MAL AUNQUE EL TEXTO ESTE BIEN ──────────────────────────────────────
  //
  // MEDIDO el 4-11-2026 sobre un video real de 182 s con la voz clonada de John: el audio
  // traia 1,2 s de silencio EN TOTAL, con 62 puntos en el guion. La voz no respira nunca, y
  // lo que se oye son palabras atropelladas. Estas tres comprobaciones no llaman a nadie y
  // habrian avisado de las tres causas antes de gastar un credito de ElevenLabs.

  // 1 · CIFRAS. El sintetizador decide solo si "435" es "cuatrocientos treinta y cinco" o
  // "cuatro tres cinco", y no avisa de lo que eligio. `INSTRUCCION_PULIDO` ya manda
  // escribirlas en palabras, pero el pulido hay que pedirlo a mano y nadie recuerda.
  const cifras = [...g.matchAll(/\b\d[\d.,]*\b/g)].map(m => m[0])
  if (cifras.length) {
    avisos.push({
      clave: 'cifras', nivel: 'aviso',
      texto: `Hay ${cifras.length} número(s) en cifra (${cifras.slice(0, 6).join(', ')}` +
        `${cifras.length > 6 ? '…' : ''}). La voz decide sola cómo leerlos. Escríbelos en palabras.`
    })
  }

  // 2 · FRASES LARGAS. Sin sitio donde respirar, la voz acelera. MEDIDO en ese mismo video:
  // los cuatro tramos mas rapidos (hasta 5,4 palabras/s frente a 3,7 de media) eran las
  // frases de mas de 20 palabras. El tope de 22 deja pasar la frase larga normal.
  const largas = g.split(/(?<=[.?!])\s+/)
    .map(f => f.trim()).filter(f => f.split(/\s+/).length > 22)
  if (largas.length) {
    avisos.push({
      clave: 'frase-larga', nivel: 'aviso',
      texto: `${largas.length} frase(s) de más de 22 palabras: la voz las lee atropelladas. ` +
        `La primera empieza «${largas[0].slice(0, 46)}…».`
    })
  }

  // 3 · LO QUE SE OYE COMO OTRA PALABRA. El articulo acabado en vocal se funde con la
  // palabra siguiente y forma otra real. MEDIDO con la voz de John: «la tensión con Irán»
  // se oye «la atención» -- lo oyo el, lo transcribe asi Whisper small, y NO lo arregla
  // ninguna pausa (se probo con 2,25 s de silencio delante y sigue igual). Lo que si
  // funciona es reescribir: «las tensiones», «hay tensión».
  //
  // La lista es corta A PROPOSITO: solo lo COMPROBADO contra la voz real. Añadir pares a
  // ojo llenaria el guion de avisos falsos. Cuando aparezca uno nuevo, se mide y se añade.
  const CONFUSIONES: { busca: RegExp; suena: string; arreglo: string }[] = [
    { busca: /\bla\s+tensi[óo]n\b/gi, suena: 'la atención', arreglo: '«las tensiones» o «hay tensión»' }
  ]
  // Con la voz clonada, dos mas. MEDIDO el 18-11-2026 en un noticiero de 110 s.
  if (vozClonada) {
    CONFUSIONES.push(
      { busca: /\bno\s+est[áa]\s+probad[oa]\b/gi, suena: 'no está aprobado', arreglo: '«no hay pruebas»' },
      { busca: /\balto\s+el\s+fuego\b/gi, suena: 'alto del fuego', arreglo: '«la tregua»' }
    )
  }
  for (const c of CONFUSIONES) {
    const n = (g.match(c.busca) || []).length
    if (n) {
      avisos.push({
        clave: 'se-oye-otra-cosa', nivel: 'aviso',
        texto: `«${(g.match(c.busca) || [])[0]}» se oye como «${c.suena}». Comprobado con esta voz. ` +
          `Escribe ${c.arreglo}.`
      })
    }
  }

  // 4 · SIGLAS, SOLO CON LA VOZ CLONADA. MEDIDO el 18-11-2026: «NBC» se oyo «de MBC» y «CNN»
  // deformo la palabra siguiente; con el nombre de las letras («ene be ce») salen limpias.
  // Se dejan fuera «EFE», que se lee bien, y las palabras cortas que se escriben en mayusculas
  // para dar enfasis: un aviso que salta sin motivo se ignora a la semana.
  if (vozClonada) {
    const NO_SON_SIGLAS = new Set(['EFE', 'NO', 'SÍ', 'SI', 'YA', 'TÚ', 'TU', 'YO', 'NI', 'ES', 'EL', 'LA', 'LO',
      'UN', 'UNA', 'MUY', 'MÁS', 'TODO', 'NADA', 'HOY', 'AQUÍ', 'ESTO', 'ESO', 'NUNCA', 'SOLO', 'TODOS'])
    const siglas = [...new Set((g.match(/(?<![\p{L}\p{N}])[A-ZÁÉÍÓÚÑ]{2,5}(?![\p{L}\p{N}])/gu) || []))]
      .filter(s => !NO_SON_SIGLAS.has(s))
    if (siglas.length) {
      avisos.push({
        clave: 'siglas', nivel: 'aviso',
        texto: `Hay siglas (${siglas.slice(0, 6).join(', ')}${siglas.length > 6 ? '…' : ''}) y la voz clonada ` +
          'las deforma. Escribe el nombre completo, o el nombre de las letras: «ene be ce», «ge te a seis».'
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
  '    Más de 22 palabras seguidas la voz las lee atropelladas: medido, 5,4 palabras por',
  '    segundo frente a 3,7 de media.',
  '',
  'PON PAUSAS DE VERDAD, que es lo único que esta voz obedece:',
  '- al final de cada PÁRRAFO escribe  <break time="0.5s" />  y entre ideas dentro del',
  '  párrafo,  <break time="0.3s" />',
  '- MEDIDO el 4-11-2026 con la voz de este CIPHER: el mismo párrafo pasa de 0,23 s a 2,25 s',
  '  de silencio, y de 4,01 a 3,32 palabras por segundo. Los espacios, los saltos de línea y',
  '  bajar la velocidad NO hacen nada: sólo la etiqueta.',
  '- NO la pongas en todos los puntos. Demasiadas aceleran la voz y meten ruido.',
  '- NADA de puntos suspensivos para pausar: añaden duda y nerviosismo a la voz.',
  '',
  'Y CAMBIA LO QUE SE OYE COMO OTRA PALABRA:',
  '- un artículo acabado en vocal se funde con la palabra siguiente y forma otra real.',
  '  COMPROBADO con esta voz: «la tensión» se oye «la atención», y ninguna pausa lo arregla.',
  '  Se escribe «las tensiones» o «hay tensión». Mismo sentido, y se entiende.',
  '- si al leer en alto una pareja de palabras puede ser otra, cámbiala. Es lo ÚNICO en lo',
  '  que puedes tocar las palabras: en todo lo demás se respetan tal cual.',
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
/**
 * UNA ETIQUETA DE PAUSA NO ES CONTENIDO: ES UNA INSTRUCCION PARA LA VOZ.
 *
 * `<break time="0.4s" />` ocupa 22 caracteres y no se oye. Contarla aqui haria que el control
 * rechazara justo lo que `INSTRUCCION_PULIDO` manda poner -- medido: cinco etiquetas en un
 * parrafo corto lo dejan en el 155 % del original, por encima del techo del 135 %. Se quitan
 * antes de medir, en los dos lados.
 */
const sinEtiquetas = (t: string): string =>
  (t || '').replace(/<break\s[^>]*\/?>/gi, ' ').replace(/\s+/g, ' ').trim()

export function controlarPulido (antes: string, despues: string): ControlPulido {
  const d = sinEtiquetas(despues)
  if (!d) return { vale: false, motivo: 'el pulido volvió vacío', perdidas: [], nuevas: [] }

  const a = palabrasDe(sinEtiquetas(antes)), b = palabrasDe(d)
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
  const proporcion = d.length / Math.max(1, sinEtiquetas(antes).length)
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

// ── LA VOZ CLONADA SE ESCRIBE DISTINTO ───────────────────────────────────────────────
//
// La parte 4 del prompt maestro esta medida contra la voz de ElevenLabs. La voz clonada de
// OmniVoice (la que llega por el puente, `omnivoice:`) falla en otros sitios. MEDIDO el 18 y
// el 19-11-2026 con «Voz Noticias» y comprobado oyendo el audio con Whisper:
//
//   «NBC» se oyo «de MBC» · «CNN» deformo la palabra siguiente · «Jensen Huang» detras de
//   «Shenzhen» salio «Shenzhen Huang» · «no menciona a Ucrania» perdio la «a» · y un punto
//   deja 0,12-0,16 s de silencio, ponga lo que ponga la puntuacion.
//
// Por eso, cuando la voz elegida es clonada, la parte 4 se CAMBIA ENTERA por este bloque. El
// fichero `prompt-maestro.txt` no se toca: con una voz de ElevenLabs el prompt sale letra por
// letra igual que antes (lo clava tests/guion-para-voz.cjs).

/** Como empieza la linea que abre la parte 4. `prompt-estilo.ts` busca esta misma linea. */
const ABRE_PARTE_4 = '4. CÓMO SE ESCRIBE'
const ABRE_TRANSCRIPCION = 'Transcripción a reescribir:'

export const BLOQUE_VOZ_CLONADA = [
  '4. CÓMO SE ESCRIBE PARA QUE LA VOZ LO LEA BIEN',
  '   (Este guion lo va a leer mi VOZ CLONADA. Todo esto está medido contra ella. No es ortografía: es que suene.)',
  '- LOS NÚMEROS, EN PALABRAS, también los años y los días: "cuatrocientos treinta y cinco", "mil novecientos cuarenta y cinco", "diecisiete de noviembre". Nunca una cifra.',
  '- NADA DE SÍMBOLOS: "ochenta por ciento", no "80%".',
  '- NINGUNA SIGLA EN MAYÚSCULAS EN TODO EL GUION: ni "ONU", ni "OTAN", ni "FBI", ni "IA". Si tienen nombre completo, se escribe el nombre: "Naciones Unidas", "inteligencia artificial", "Corte Penal Internacional". Si algo solo se conoce por sus siglas, ESCRIBE EL NOMBRE DE LAS LETRAS: "la cadena ene be ce", "la cadena ce ene ene", "ge te a seis". MEDIDO: "NBC" se oyó "de MBC", y "CNN" deformó la palabra siguiente. Única excepción: "EFE", que se lee bien tal cual.',
  '  · UNA SIGLA NO SE BORRA: SE TRADUCE. Si el texto de origen nombra algo por sus siglas y eso importa en la historia, sigue en el guion con su nombre o con el nombre de sus letras ("GTA 6" es "ge te a seis"). No lo quites para ahorrarte el problema.',
  '- NOMBRES EXTRANJEROS. Se escriben como son ("Shenzhen", "Xi Jinping", "Nvidia"): escritos "como suenan" salen peor. Pero NUNCA DOS NOMBRES EXTRANJEROS DIFÍCILES EN LA MISMA FRASE: el primero contamina al segundo. MEDIDO: "Jensen Huang" salió "Shenzhen Huang". Si hay tres personas, una frase corta para cada una.',
  '- PAREJAS DE PALABRAS QUE SE FUNDEN. Una palabra acabada en vocal se pega a la siguiente y se oye otra cosa. MEDIDO: "la tensión" se oye "la atención"; "no está probado", "no está aprobado"; "alto el fuego", "alto del fuego". Escribe "las tensiones", "no hay pruebas", "la tregua".',
  '- UNA "A" SUELTA ENTRE DOS VOCALES SE PIERDE. MEDIDO: "no menciona a Ucrania" se oyó "no menciona Ucrania". Dale la vuelta a la frase: "en la declaración no aparece Ucrania".',
  '- LAS PAUSAS NO SALEN DE LA PUNTUACIÓN. MEDIDO: esta voz deja poco más de una décima de segundo en un punto y casi nada en una coma, se escriba como se escriba. No intentes crear pausas con puntos suspensivos, rayas ni dos puntos, y NO escribas etiquetas como <break>. Lo que sí sirve: frases cortas que acaban en punto, y un punto y aparte cada vez que cambia el bloque narrativo.',
  ''
].join('\n')

/**
 * La plantilla del prompt con la parte 4 de la voz clonada en lugar de la de ElevenLabs.
 * Si el prompt maestro cambio y la parte 4 ya no se encuentra, el bloque se añade igualmente
 * justo antes de la transcripcion y dice que manda el: un guion sin estas reglas se oye mal.
 */
export function plantillaParaVozClonada (plantilla: string): { plantilla: string; sustituida: boolean } {
  const lineas = String(plantilla || '').split('\n')
  const i4 = lineas.findIndex(l => l.trimStart().startsWith(ABRE_PARTE_4))
  let iT = -1
  for (let k = lineas.length - 1; k >= 0; k--) {
    if (lineas[k].trimStart().startsWith(ABRE_TRANSCRIPCION)) { iT = k; break }
  }
  if (i4 !== -1 && iT > i4) {
    return { sustituida: true,
      plantilla: [...lineas.slice(0, i4), BLOQUE_VOZ_CLONADA, ...lineas.slice(iT)].join('\n') }
  }
  const aviso = 'ATENCIÓN: las reglas de voz que siguen MANDAN sobre cualquier otra regla de voz escrita más arriba.\n'
  const corte = iT === -1 ? lineas.length : iT
  return { sustituida: false,
    plantilla: [...lineas.slice(0, corte), aviso + BLOQUE_VOZ_CLONADA, ...lineas.slice(corte)].join('\n') }
}
