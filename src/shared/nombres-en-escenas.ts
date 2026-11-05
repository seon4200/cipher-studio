/**
 * A QUIEN SE NOMBRA, SE BUSCA · cada vez que se le nombra, no solo la primera.
 *
 * LA REGLA ES DE JOHN: «en caso de personas en imagenes si o si debe buscar y usar imagenes de
 * las personas o lugares mencionados». Y el director la tiene escrita en su instruccion: «UN
 * NOMBRE PROPIO CONOCIDO ES SIEMPRE "foto", Y LA CONSULTA LO LLEVA ESCRITO».
 *
 * MEDIDO el 04-11-2026 en dos videos reales con los mismos cinco personajes:
 *   - Gemini busco bien a los cinco la PRIMERA vez que se nombraban, y marco como "diagrama", sin
 *     una sola consulta, las cuatro siguientes: «Séneca te recuerda que el tiempo no te falta»,
 *     «Alejandro te empuja a intentarlo», «Nietzsche te da la llave...», «Jesús apunta...».
 *     Leyo la IDEA de la frase y no a quien nombra.
 *   - ChatGPT si las busco, salvo una: «Jesús apunta directo a tu ambición» se convirtio en
 *     «person surrounded by wealth», y salio un empresario con billetes rotulado «JESÚS».
 *
 * POR QUE EN CODIGO Y NO EN LA INSTRUCCION. La regla ya esta en la instruccion y el modelo se
 * la salta. Aqui no hay que adivinar nada: el propio director ya escribio, para la primera
 * mencion, las consultas buenas de esa persona y su nombre en español en `mustShow` («Un busto o
 * retrato identificado como Séneca»). Basta con reconocer el mismo nombre en otra frase y darle
 * esas consultas.
 *
 * LO QUE NO HACE: inventar consultas, ni tocar una escena que no nombra a nadie, ni cambiar la
 * escena de referencia. Si un nombre no tiene ninguna escena donde el director lo buscara, no
 * hay de donde sacar la consulta y se deja como estaba.
 */
import type { DirectorDecision, ImageSearchPlan } from './director'

export type EscenaConTexto = { readonly id: string; readonly text: string }
export type CambioDeNombre = {
  escena: string; nombre: string; porque: 'sin-buscar' | 'nombre-perdido'; consultas: string[]
}

const plano = (t: string): string => String(t || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Sin «y» ni «e»: esas unen a DOS personas («Nietzsche y Sun Tzu»), no forman un nombre.
const CONECTORES = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'von', 'van', 'da', 'di', 'le'])
// Lo que puede abrir un `mustShow` con mayuscula sin ser un nombre.
const NO_NOMBRES = new Set(['un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'retrato', 'retratos',
  'busto', 'representacion', 'representaciones', 'imagen', 'imagenes', 'foto', 'fotos', 'fotografia',
  'escena', 'dibujo', 'ilustracion', 'estatua', 'pintura', 'cuadro', 'grabado', 'mosaico', 'personaje'])

const palabras = (t: string): string[] => String(t || '').split(/[\s,.;:!?¡¿«»"()]+/).filter(Boolean)
const conMayuscula = (w: string): boolean => /^[A-ZÁÉÍÓÚÑÜ]/.test(w)

/**
 * Los nombres propios de un texto: palabras con mayuscula seguidas, unidas como mucho por un
 * conector («Jesús de Nazaret», «Alejandro Magno», «Sun Tzu»).
 */
export function nombresPropios (texto: string): string[] {
  // La puntuacion se conserva como corte: sin ella, «Jesús, Séneca, Alejandro Magno» salia
  // como UN nombre de cuatro palabras. MEDIDO en un acta real, y con ese nombre gigante cada
  // frase parecia nombrar a dos personas y no se arreglaba ninguna.
  const ws = String(texto || '').split(/(\s+|[,.;:!?¡¿«»"()]+)/).filter(x => x && !/^\s+$/.test(x))
  const out: string[] = []
  let actual: string[] = []
  const cierra = () => {
    while (actual.length && CONECTORES.has(plano(actual[actual.length - 1]))) actual.pop()
    if (actual.length) out.push(actual.join(' '))
    actual = []
  }
  for (const w of ws) {
    if (/^[,.;:!?¡¿«»"()]+$/.test(w)) { cierra(); continue }
    if (conMayuscula(w) && !NO_NOMBRES.has(plano(w))) actual.push(w)
    else if (actual.length && CONECTORES.has(plano(w))) actual.push(w)
    else cierra()
  }
  cierra()
  return [...new Set(out)]
}

/** Las formas con que puede volver a salir un nombre: entero, o cualquiera de sus palabras. */
function formasDe (nombre: string): string[][] {
  const ws = palabras(nombre)
  const formas = [ws]
  for (const w of ws) if (!CONECTORES.has(plano(w)) && (w.length >= 3 || ws.length === 1)) formas.push([w])
  return formas
}

/** ¿La frase nombra a esa persona? Con mayuscula, sin importar las tildes («Céneca» no vale). */
function nombra (frase: string, nombre: string): boolean {
  const ws = palabras(frase)
  return formasDe(nombre).some(forma => {
    for (let i = 0; i + forma.length <= ws.length; i++) {
      if (!conMayuscula(ws[i])) continue
      if (forma.every((f, k) => plano(ws[i + k]) === plano(f))) return true
    }
    return false
  })
}

/** Las palabras con mayuscula de unas consultas: es lo que dice A QUIEN buscan. */
const nombresDeConsultas = (qs: readonly string[]): Set<string> =>
  new Set(qs.flatMap(q => palabras(q).filter(conMayuscula).map(plano)))

export function asegurarNombres (
  escenas: readonly EscenaConTexto[], decisiones: readonly DirectorDecision[],
): { decisiones: DirectorDecision[]; cambios: CambioDeNombre[] } {
  // 1 · LAS REFERENCIAS: escenas donde el director SI busco a alguien con nombre. Solo las que
  //     nombran a UNA persona en `mustShow`: una de «cinco hombres» no es la foto de ninguno.
  const referencias = new Map<string, { escena: string; plan: ImageSearchPlan }>()
  decisiones.forEach((d) => {
    const plan = d?.imageSearch
    if (!plan || plan.kind === 'diagrama' || !plan.queries.length) return
    if (!plan.queries.some(q => palabras(q).some(conMayuscula))) return
    const nombres = nombresPropios(plan.mustShow)
    if (nombres.length !== 1) return
    if (!referencias.has(nombres[0])) referencias.set(nombres[0], { escena: d.id, plan })
  })
  if (!referencias.size) return { decisiones: [...decisiones], cambios: [] }

  const texto = new Map(escenas.map(e => [e.id, e.text]))
  const cambios: CambioDeNombre[] = []
  const salida = decisiones.map((d) => {
    const frase = texto.get(d.id) || ''
    const todos = [...referencias.entries()].filter(([n]) => nombra(frase, n))
    // «Jesús» y «Jesús de Nazaret» son la MISMA persona: comparten una palabra del nombre. Se
    // agrupan y manda la referencia que salio antes en el guion.
    const grupos: Array<[string, { escena: string; plan: ImageSearchPlan }]> = []
    for (const par of todos) {
      const suyas = new Set(palabras(par[0]).filter(w => !CONECTORES.has(plano(w))).map(plano))
      const mismo = grupos.find(([g]) => palabras(g).some(w => suyas.has(plano(w))))
      if (!mismo) grupos.push(par)
    }
    // Solo UNA persona en la frase: con dos, cual va en la foto lo decide la escena, no esto.
    if (grupos.length !== 1) return d
    const [nombre, ref] = grupos[0]
    if (ref.escena === d.id) return d
    const plan = d.imageSearch
    let porque: CambioDeNombre['porque'] | null = null
    if (!plan || plan.kind === 'diagrama' || !plan.queries.length) porque = 'sin-buscar'
    else {
      // Busca a alguien, pero ¿a ESE? Si sus consultas no comparten ni un nombre con las de
      // la referencia, el nombre se perdio por el camino (la persona rodeada de dinero).
      const deRef = nombresDeConsultas(ref.plan.queries)
      const propios = nombresDeConsultas(plan.queries)
      if (![...propios].some(n => deRef.has(n))) porque = 'nombre-perdido'
    }
    if (!porque) return d
    const consultas = [...ref.plan.queries]
    cambios.push({ escena: d.id, nombre, porque, consultas })
    return { ...d, imageSearch: { kind: 'foto' as const, queries: consultas, mustShow: ref.plan.mustShow } }
  })
  return { decisiones: salida, cambios }
}
