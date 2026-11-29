/**
 * ESTILOS NARRATIVOS · fase 3: LA FICHA Y EL DOSIER ENTRAN EN LA REESCRITURA.
 *
 * El prompt maestro tiene reglas de dos clases (ver docs/ESTILOS-NARRATIVOS.md, fase 3):
 *
 *   - LAS DE JOHN Y DE SU VOZ, que se quedan siempre: el rol, la cámara, México, las 22 palabras,
 *     el «no te repitas», el gancho probado, el cierre sin pedir comentarios y toda la parte 4.
 *   - LAS DE LA FORMA DE NARRAR, que con un estilo elegido sustituye la ficha: la parte 1, las
 *     frases puente, el efecto espejo y los bloques 2-4 de la estructura.
 *
 * EL GANCHO, DESDE EL 06-11-2026, ES EL DEL ESTILO (lo decidio John). Con «Mi estilo» el guion empieza
 * con las primeras palabras del video de origen; con un estilo, con el gancho de la ficha («¿Qué
 * pasaría legalmente si…?»), y del original no se copia ninguna frase. Por eso aqui se cambia la
 * regla 1 de la estructura y `promptConEstilo` no pasa el bloque del gancho probado.
 *
 * POR QUE SE RECORTA POR LINEAS Y NO CON MARCAS EN EL FICHERO. Con «Mi estilo» el prompt tiene que
 * salir letra por letra igual que hoy, y una marca metida en `prompt-maestro.txt` le llegaria al
 * modelo. Asi que se buscan las lineas que abren cada parte, y se exige que esten TODAS, una vez
 * y en su orden. Si John reescribe el prompt maestro y alguna no aparece, el estilo NO se aplica
 * y se dice por que: mezclar en silencio la forma de John con la del canal seria peor que no
 * escribir el guion.
 *
 * Aqui no hay red ni disco: todo es texto contra texto, y por eso se prueba entero en
 * `tests/prompt-estilo.cjs`.
 */
import type { Ficha } from '../shared/estilos-tipos'
import { construirPrompt, type MinutosGuion } from '../shared/duracion-guion'

/** Las lineas que abren cada parte del prompt maestro, en el orden en que tienen que aparecer. */
const MARCAS = [
  { clave: 'parte1', empieza: '1. Estilo y Tono' },
  { clave: 'parte2', empieza: '2. Mecánica de Narración' },
  { clave: 'puentes', empieza: '- Frases Puente' },
  { clave: 'espejo', empieza: '- El Efecto Espejo' },
  { clave: 'repetir', empieza: '- NO TE REPITAS' },
  { clave: 'parte3', empieza: '3. Estructura Obligatoria' },
  { clave: 'gancho', empieza: '1. El Gancho' },
  { clave: 'bloque2', empieza: '2. Planteamiento' },
  { clave: 'cierre', empieza: '5. Cierre' },
  { clave: 'parte4', empieza: '4. CÓMO SE ESCRIBE' }
] as const
type Clave = (typeof MARCAS)[number]['clave']

/** Lo unico que se conserva del cierre de John: lo que prohibe, no como suena. */
const REGLA_DEL_CIERRE = 'NO pidas comentarios'
/** Y del gancho de John, igual: la prohibicion del clickbait y la prueba de la primera frase. */
const REGLA_DEL_GANCHO = 'PROHIBIDO el clickbait'
/** Pasa en `construirPrompt` por `.replace`: dentro de un texto insertado se comeria la transcripcion. */
const MARCADOR = /\[\s*TRANSCRIPCI[OÓ]N\s*\]/gi
const MAX_TICS = 15
const MAX_DATOS = 40 // 20-11-2026: con 25 el revisor no veia los paralelos, que van al final de un dosier de 40
const MAX_DATO = 400

/**
 * EL «TÚ», SOLO EN LOS ESTILOS QUE LO USAN. La línea de la parte 1 manda hablarle de tú al
 * espectador, y la receta «legal-actos» («¿Qué pasaría legalmente si…?») va en TERCERA persona: John
 * lo corrigió el 07-11-2026 («imagina que eres Tim» estaba mal). Sin receta, la línea sale igual
 * que siempre.
 */
const COMO_SE_LE_HABLA = {
  tu: 'al espectador se le habla de tú.',
  tercera: 'se narra en TERCERA persona: nunca se le habla al espectador de tú ni se le pide que imagine ser el protagonista.'
}

const limpio = (t: unknown): string => String(t ?? '').replace(MARCADOR, '').replace(/\r/g, '').trim()
const enUnaLinea = (t: unknown): string => limpio(t).replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim()

export type Aplicado = { ok: true; plantilla: string } | { ok: false; motivo: string }

/**
 * La plantilla del prompt maestro con la forma de narrar de la ficha en lugar de la de John.
 * Devuelve la PLANTILLA, todavia con `[TRANSCRIPCIÓN]`: la duracion, el gancho y los datos los
 * pone despues `construirPrompt`, igual que con «Mi estilo».
 */
export function aplicarEstilo (plantilla: string, ficha: Pick<Ficha, 'bloquePrompt' | 'ticsQueNoSeCopian'> & { receta?: Ficha['receta'] }): Aplicado {
  const bloque = limpio(ficha?.bloquePrompt)
  if (bloque.split(/\s+/).filter(Boolean).length < 40) {
    return { ok: false, motivo: 'La ficha de estilo no tiene instrucciones para el guionista (el «bloque para el prompt» está vacío o casi). Corrígela o elige «Mi estilo».' }
  }
  const lineas = String(plantilla || '').split('\n')
  const donde = {} as Record<Clave, number>
  let desde = 0
  for (const m of MARCAS) {
    const i = lineas.findIndex((l, k) => k >= desde && l.trimStart().startsWith(m.empieza))
    const otra = i === -1 ? -1 : lineas.findIndex((l, k) => k > i && l.trimStart().startsWith(m.empieza))
    if (i === -1 || otra !== -1) {
      return { ok: false, motivo: `No se pudo aplicar el estilo: el prompt maestro cambió y no encuentro${i === -1 ? '' : ' una sola vez'} la línea que empieza por «${m.empieza}». Elige «Mi estilo», o hay que ajustar los estilos al prompt nuevo.` }
    }
    donde[m.clave] = i
    desde = i + 1
  }
  const lineaCierre = lineas.slice(donde.cierre, donde.parte4).join(' ')
  const k = lineaCierre.indexOf(REGLA_DEL_CIERRE)
  if (k === -1) {
    return { ok: false, motivo: `No se pudo aplicar el estilo: el cierre del prompt maestro ya no dice «${REGLA_DEL_CIERRE}…», y esa regla tiene que llegar al guion. Elige «Mi estilo».` }
  }
  const reglaCierre = lineaCierre.slice(k).replace(/\s+/g, ' ').trim()
  const lineasGancho = lineas.slice(donde.gancho, donde.bloque2).join(' ')
  const g = lineasGancho.indexOf(REGLA_DEL_GANCHO)
  if (g === -1) {
    return { ok: false, motivo: `No se pudo aplicar el estilo: el gancho del prompt maestro ya no dice «${REGLA_DEL_GANCHO}…», y esa regla tiene que llegar al guion. Elige «Mi estilo».` }
  }
  const reglaGancho = lineasGancho.slice(g).replace(/\s+/g, ' ').trim()

  const tics = (Array.isArray(ficha?.ticsQueNoSeCopian) ? ficha.ticsQueNoSeCopian : [])
    .map(t => enUnaLinea(t).replace(/[«»"]/g, '').slice(0, 80)).filter(Boolean).slice(0, MAX_TICS)

  const parte1 = [
    '1. Estilo y Tono (el estilo narrativo elegido para este vídeo):',
    bloque,
    '- Imitas la FORMA de narrar, nunca las palabras de nadie.' +
      (tics.length ? ' No uses estas frases ni muletillas, ni parecidas: ' + tics.map(t => `«${t}»`).join(', ') + '.' : ''),
    '- Si algo de este estilo choca con las partes 2, 3 y 4 de abajo, mandan ellas. El guion es texto corrido para leerlo en voz alta: sin títulos, ni subtítulos, ni números de bloque, y ' +
      (ficha?.receta === 'legal-actos' ? COMO_SE_LE_HABLA.tercera : COMO_SE_LE_HABLA.tu),
    ''
  ]
  const gancho = [
    '1. El gancho (los primeros segundos): el que describe el estilo de la parte 1, aunque el texto de origen empiece de otra forma.',
    '   · Del texto de origen NO se copia ninguna frase, tampoco la primera. De él salen el tema y los hechos; no sigas su orden, no reutilices sus frases y no inventes ningún dato que no esté en él o en los datos investigados.',
    `   · ${reglaGancho}`
  ]
  const desarrollo = [
    '2. El desarrollo: los bloques, su orden, su ritmo, las frases que los unen y cómo le hablas al espectador son los que describe el estilo de la parte 1. Cada bloque se nota por lo que dice, no por un rótulo.'
  ]
  const cierre = [`3. El cierre: el que describe el estilo de la parte 1. ${reglaCierre}`, '']

  const salida = [
    ...lineas.slice(0, donde.parte1),
    ...parte1,
    ...lineas.slice(donde.parte2, donde.puentes), // el titulo de la parte 2 y las 22 palabras
    ...lineas.slice(donde.repetir, donde.gancho), // «no te repitas» y el titulo de la 3
    ...gancho,
    ...desarrollo,
    ...cierre,
    ...lineas.slice(donde.parte4) // la voz de ElevenLabs y la linea de la transcripcion, intactas
  ]
  return { ok: true, plantilla: salida.join('\n') }
}

const duracionDicha = (s: number) => s < 120 ? `${Math.round(s)} segundos` : `${Math.round(s / 60)} minutos`

/**
 * EL ESTILO SE ADAPTA A LA DURACION, NO LA LIMITA (John, 06-11-2026: «los estilos que copie no deben
 * estar sujetos a tiempos»). Una ficha sacada de TikToks de 1:37 tiene que poder escribir un guion de
 * 15 min basado en el video original o en la idea. Sin este aviso el modelo estiraria un TikTok;
 * con el, conserva la forma y repite el patron en tramos (o, en corto, se queda con lo mas fuerte).
 */
export function bloqueAdaptacion (segundosEstilo: number | null | undefined, minutos: number | null, receta?: Ficha['receta'] | null): string {
  const origen = typeof segundosEstilo === 'number' && segundosEstilo > 0 ? segundosEstilo : null
  const destino = minutos ? minutos * 60 : null
  const lineas = [
    'EL ESTILO SE ADAPTA A LA DURACIÓN DE ESTE GUION:',
    `${origen ? `La ficha del estilo sale de vídeos de unos ${duracionDicha(origen)}, y este guion ` : 'Este guion '}${destino ? `dura unos ${duracionDicha(destino)}` : 'dura lo que dé el texto de origen'}. Conserva la forma del estilo de principio a fin: el gancho, el tono, el ritmo, cómo enlaza una idea con la siguiente y cómo cierra.`,
    // MEDIDO el 06-11-2026 con un resumen de *Yo, Robot* de 10 min: sin esta linea, a 3 min el guion
    // resumia la pelicula en orden (+80 % de largo y cortado a media frase).
    '- NO resumas el texto de origen en su orden ni lo cuentes como una sinopsis. De él salen la historia, los momentos y los hechos; la forma de contarlos es siempre la del estilo.'
  ]
  // CON EL PLAN LEGAL, LA ESTRUCTURA LA PONE EL PLAN (fase 4, 07-11-2026). Sus actos siguen la historia
  // EN SU ORDEN (regla 2 de John), así que «no la cuentes en su orden» y «escríbelo en tramos» chocaban
  // con él: con la ficha de John (vídeos de 97 s) y 3 minutos salían las dos.
  if (receta === 'legal-actos') {
    lineas[2] = '- La estructura la pone EL PLAN DE ESTE GUION: cuenta sus actos en su orden, con la forma del estilo. No es una sinopsis de la película entera: de lo que no está en el plan no se habla.'
    return lineas.join('\n') + '\n'
  }
  if (origen && destino && destino >= origen * 1.8) {
    const n = Math.min(12, Math.max(2, Math.round(destino / origen)))
    lineas.push(`- Este guion es más largo que los vídeos del estilo: cabe su patrón unas ${n} veces. Escríbelo en unos ${n} tramos seguidos, sin rótulos: cada tramo toma UN momento distinto del texto de origen y lo cuenta con la forma del estilo, con su propio giro. Avanza la historia de tramo en tramo; ninguno se estira con relleno ni repite lo ya dicho.`)
  }
  if (origen && destino && destino <= origen * 0.55) {
    lineas.push('- Este guion es más corto que los vídeos del estilo: quédate con el gancho y los giros más fuertes, y deja fuera el resto.')
  }
  return lineas.join('\n') + '\n'
}

/**
 * EL PROMPT CON UN ESTILO: la plantilla ya recortada, las reglas de duracion, la adaptacion del estilo a
 * esa duracion y los datos, SIN el bloque del gancho probado (que manda empezar con las palabras del
 * original). Con «Mi estilo» no se usa.
 */
export function promptConEstilo (plantillaEstilo: string, texto: string, minutos: MinutosGuion | null, datos?: string, segundosEstilo?: number | null, receta?: Ficha['receta'] | null): string {
  const extra = [bloqueAdaptacion(segundosEstilo, minutos, receta), datos || ''].filter(Boolean).join('\n')
  return construirPrompt(plantillaEstilo, texto, minutos, undefined, extra)
}

/**
 * LOS DATOS DEL DOSIER, LIMPIOS. Llegan del renderer por IPC, asi que no se da nada por bueno:
 * cada dato es una linea, sin corchetes (ver `MARCADOR`) y con un tope de largo.
 */
/** Quién cuenta un dato: los sitios de sus apoyos, sin «www.» ni el traductor de Google (es un intermediario). */
function mediosDe (dosier: unknown, x: unknown): string {
  const fuentes: any[] = dosier && typeof dosier === 'object' && Array.isArray((dosier as any).fuentes) ? (dosier as any).fuentes : []
  const apoyos: any[] = x && typeof x === 'object' && Array.isArray((x as any).apoyos) ? (x as any).apoyos : []
  const sitios = apoyos.map(a => String(fuentes.find(f => f && f.n === a?.fuente)?.dominio || '').replace(/^www\./, ''))
    .filter(s => s && !/translate\.google/.test(s))
  return [...new Set(sitios)].slice(0, 2).map(enUnaLinea).join(', ')
}

export function datosLimpios (dosier: unknown): Array<{ dato: string; unaFuente: boolean; medios?: string }> {
  const lista = dosier && typeof dosier === 'object' && Array.isArray((dosier as any).datos) ? (dosier as any).datos : []
  const vistos = new Set<string>()
  const out: Array<{ dato: string; unaFuente: boolean; medios?: string }> = []
  for (const x of lista) {
    const dato = enUnaLinea(x && typeof x === 'object' ? (x as any).dato : '').slice(0, MAX_DATO)
    if (dato.split(/\s+/).length < 3 || vistos.has(dato)) continue
    vistos.add(dato)
    out.push({ dato, unaFuente: !!(x as any).unaFuente, medios: mediosDe(dosier, x) })
    if (out.length >= MAX_DATOS) break
  }
  return out
}

/**
 * FASE 4 · LA PESTAÑA «💡 IDEA». No hay vídeo ni noticia: el texto de origen es UNA IDEA («¿qué pasaría
 * legalmente si…?»). John la quito el 05-11-2026 porque sin fuentes el modelo inventaba datos; vuelve
 * con una condicion: sin datos investigados no se escribe (`index.ts` lo rechaza antes de llamar).
 */
export const BLOQUE_IDEA = [
  'EL TEXTO DE ORIGEN ES SOLO LA IDEA DEL VÍDEO, NO UNA TRANSCRIPCIÓN:',
  '- De la idea salen el tema y el escenario. Todos los hechos, leyes, penas, cifras y nombres salen de los DATOS INVESTIGADOS de abajo: si no está ahí, no existe.',
  '- Si la idea es una hipótesis («¿qué pasaría si…?»), la respuesta se construye con esos datos reales: lo que dice la ley, lo que pasó en casos parecidos, lo que dice la ciencia. El escenario puede ser ficción; los datos, no.',
  // MEDIDO el 06-11-2026 con «un traje de Iron Man»: sin esta regla el guion aplicaba la pena de quien
  // construye aeropuertos al que vuela, y la definicion de dron a un traje con piloto dentro.
  '- CADA DATO SE APLICA SOLO A LO QUE DICE. Si una ley habla de drones, de aeropuertos o de cualquier cosa distinta de lo que pasa en tu escenario, no la uses como si hablara de él. Si ninguna ley encaja del todo, dilo así («la ley no previó algo así; lo más parecido es…»): esa duda también es un dato, y suele ser el mejor giro del guion.',
  '- ELIGE POCOS DATOS: los más fuertes, y solo los que caben en la duración pedida. En un minuto caben cuatro o cinco; el resto se queda fuera.',
  // Y esta, porque copiaba la redaccion de la ley: 5 frases de mas de 22 palabras en 1 min.
  '- Cuenta cada ley con tus palabras y en frases cortas: no copies su redacción jurídica.',
  '- Si los datos no alcanzan para la duración pedida, el guion es más corto: no se rellena con suposiciones.',
  ''
].join('\n')

/**
 * LOS ELEGIDOS, si la eleccion vale: numeros que existen en `datos`, sin repetir, con su encaje, y al
 * menos 2. Si no vale, null y el guionista recibe la lista entera, como antes.
 */
export function datosElegidos (dosier: unknown): Array<{ dato: string; unaFuente: boolean; encaje: 'directo' | 'analogia'; medios?: string }> | null {
  const crudo = dosier && typeof dosier === 'object' && Array.isArray((dosier as any).datos) ? (dosier as any).datos : []
  const eleccion = dosier && typeof dosier === 'object' ? (dosier as any).eleccion : null
  if (!eleccion || !Array.isArray(eleccion.datos)) return null
  const vistos = new Set<number>()
  const salida: Array<{ dato: string; unaFuente: boolean; encaje: 'directo' | 'analogia'; medios?: string }> = []
  for (const e of eleccion.datos) {
    const n = Number(e?.n)
    const encaje = e?.encaje === 'directo' || e?.encaje === 'analogia' ? e.encaje : null
    if (!Number.isInteger(n) || n < 1 || n > crudo.length || vistos.has(n) || !encaje) continue
    const dato = enUnaLinea(crudo[n - 1]?.dato).slice(0, MAX_DATO)
    if (dato.split(/\s+/).length < 3) continue
    vistos.add(n)
    salida.push({ dato, unaFuente: !!crudo[n - 1]?.unaFuente, encaje, medios: mediosDe(dosier, crudo[n - 1]) })
    if (salida.length >= MAX_DATOS) break
  }
  return salida.length >= 2 ? salida : null
}

/**
 * El dosier en dos versiones: la del guionista (que puede usarlos) y la del revisor (que no tiene
 * que tomarlos por errores). Sin datos, las dos son '' y la reescritura sale como siempre.
 * Con `idea`, el del guionista va precedido de `BLOQUE_IDEA`.
 */
export function datosDelDosier (dosier: unknown, o: { idea?: boolean } = {}): { escritor: string; revisor: string; n: number } {
  const datos = datosLimpios(dosier)
  if (!datos.length) return { escritor: '', revisor: '', n: 0 }
  const quien = (d: { medios?: string }) => d.medios ? ` (lo cuenta: ${d.medios})` : ''
  const lista = datos.map((d, i) => `${i + 1}. ${d.dato}${quien(d)}${d.unaFuente ? ' (solo lo cuenta un sitio: dilo con prudencia, sin escribir «según una fuente»)' : ''}`)
  // A QUIÉN SE NOMBRA (20-11-2026): sin el nombre del sitio, el guion y el revisor escribían «según una fuente» en cada frase.
  const DUENO = '- Cada dato dice qué sitio lo cuenta («lo cuenta: …»). Nómbralo solo en las cifras, las acusaciones y lo que se discute, cuatro o cinco veces en todo el guion, y como lo diría un locutor: «según la BBC», «según la agencia EFE», «según Naciones Unidas»; nunca con «.com», y un sitio que nadie conoce no se nombra. Nunca escribas «según una fuente».'
  // Con la ELECCION de la fase 4, el guionista solo ve los elegidos y su encaje. El revisor ve todos:
  // un dato bueno que el guion use no puede tomarse por error.
  const elegidos = datosElegidos(dosier)
  if (elegidos) {
    return {
      n: elegidos.length,
      escritor: (o.idea ? BLOQUE_IDEA + '\n' : '') + [
        'DATOS INVESTIGADOS QUE PUEDES USAR:',
        'Salen de páginas web leídas para este vídeo, cada uno se comprobó contra su página, y se eligieron para este guion. Cuéntalos en este orden; no hay otros.',
        DUENO,
        '- Fuera de la transcripción y de esta lista no hay ningún dato: no inventes cifras, fechas, leyes, penas ni nombres.',
        '- Si un dato de esta lista y la transcripción no coinciden, usa el de esta lista: está comprobado.',
        '- Los marcados «SOLO POR ANALOGÍA» hablan de algo parecido, no de lo que pasa en el guion: dilo así («lo más parecido es…», «la ley no previó esto, pero…»), nunca como si se aplicara. Y el final no puede dar por hecha esa pena.',
        ...elegidos.map((d, i) => `${i + 1}. ${d.dato}${d.encaje === 'analogia' ? ' (SOLO POR ANALOGÍA: habla de algo parecido, no de esto)' : ' (se aplica directamente)'}${quien(d)}${d.unaFuente ? ' (solo lo cuenta un sitio: dilo con prudencia, sin escribir «según una fuente»)' : ''}`),
        ''
      ].join('\n'),
      revisor: [
        'DATOS INVESTIGADOS (también son fuente: un dato del guion que sale de aquí NO es un error, y si no coincide con la transcripción vale el de esta lista, que está comprobado):',
        ...lista
      ].join('\n')
    }
  }
  return {
    n: datos.length,
    escritor: (o.idea ? BLOQUE_IDEA + '\n' : '') + [
      'DATOS INVESTIGADOS QUE PUEDES USAR:',
      'Salen de páginas web leídas para este vídeo, y cada uno se comprobó contra su página. Úsalos donde sirvan al guion: no hace falta meterlos todos.',
      DUENO,
      '- Fuera de la transcripción y de esta lista no hay ningún dato: no inventes cifras, fechas, leyes, penas ni nombres.',
      '- Si un dato de esta lista y la transcripción no coinciden, usa el de esta lista: está comprobado.',
      ...lista,
      ''
    ].join('\n'),
    revisor: [
      'DATOS INVESTIGADOS (también son fuente: un dato del guion que sale de aquí NO es un error, y si no coincide con la transcripción vale el de esta lista, que está comprobado):',
      ...lista
    ].join('\n')
  }
}
