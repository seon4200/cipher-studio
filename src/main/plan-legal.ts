/**
 * ESTILOS NARRATIVOS · EL PLAN LEGAL POR ESCENAS (receta «legal-actos», «¿Qué pasaría legalmente si…?»).
 *
 * QUÉ HACE. Antes de escribir el guion, en unas 10 llamadas y un minuto y medio:
 *   1. ESCENAS CANDIDATAS (1 llamada): las escenas PRINCIPALES de la historia donde alguien hace algo por lo que la
 *      ley lo podría acusar, más de las que hacen falta (2 en 1 minuto, 3 en 3), cada una con su delito, quién lo
 *      hace y lo que la ley exige, con frases LITERALES del texto que el código comprueba.
 *   2. EL FISCAL CONTRARIO (1 por escena, todas a la vez): intenta tumbar cada una, con TODA la historia principal
 *      delante. Se quedan las mejores que aguantan, con delitos distintos, en el orden de la historia.
 *   3. LAS PENAS (una investigación por delito, a la vez, y 1 revisión): solo de la ley mexicana, con sus cifras
 *      comprobadas en su cita; si no, «cárcel y multa».
 *   4. EL GANCHO (1): dos ángulos (uno por versión del guion), el «Supongamos que…» y el giro del final.
 *   5. Con el guion escrito: la revisión por código, el verificador de hechos y una pasada de arreglos.
 *
 * DESDE EL 07-11-2026 ES ASÍ, Y NO POR ACTOS. La primera versión repartía la película entera en 3 o 4 actos con
 * un delito cada uno: 38 llamadas, 6 minutos y delitos mal elegidos (el fiscal solo veía su acto). John probó
 * esta receta con 4 vídeos (*¿Qué pasó ayer?*, *El lobo de Wall Street*, *La Máscara*, *21 Blackjack*) y dijo
 * «es mucho mejor, más rápida». La versión con actos está copiada en _respaldos/plan-legal-2026-11-07/version-actos.
 *
 * CADA REGLA SALE DE UN FALLO MEDIDO en esas pruebas (ver la memoria del plan legal). La de siempre: el modelo
 * propone, el código comprueba, y lo que no se puede comprobar se QUITA, nunca se inventa.
 *
 * NO IMPORTA ELECTRON. La IA y la investigación entran como funciones, como en `investigar.ts`.
 */
import fs from 'fs'
import path from 'path'
import type { PedirIA } from './investigar'
import type { Dosier } from '../shared/estilos-tipos'
import { caracteresPara } from '../shared/duracion-guion'
import type {
  AnguloLegal, BloqueFuente, Cumple, ElementoEscena, EscenaLegal, EstadoPlanLegal, MinutosLegal, ProgresoPlanLegal,
  TextoFuente, TipoCondicion
} from '../shared/plan-legal-tipos'
export type { AnguloLegal, BloqueFuente, ElementoEscena, EscenaLegal, EstadoPlanLegal, MinutosLegal, ProgresoPlanLegal, TextoFuente }

// ── Piezas sueltas ──────────────────────────────────────────────────────────────────────────

const norm = (s: unknown): string => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const palabrasDe = (s: unknown): string[] => norm(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
const str = (x: unknown): string => typeof x === 'string' ? x.trim() : typeof x === 'number' ? String(x) : ''
const arr = (x: unknown): any[] => Array.isArray(x) ? x : []
const pad = (n: number) => String(n).padStart(2, '0')
export const mmss = (s: number | null | undefined): string => s == null || !Number.isFinite(s) ? '' : `${pad(Math.floor(s / 60))}:${pad(Math.floor(s % 60))}`

/** Saca el objeto JSON de una respuesta aunque venga envuelta en ```json o con texto alrededor. Nunca lanza. */
export function jsonDe (texto: unknown): any {
  const t = String(texto ?? '').replace(/```(?:json)?/g, '')
  const a = t.indexOf('{'), b = t.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try { const j = JSON.parse(t.slice(a, b + 1)); return j && typeof j === 'object' && !Array.isArray(j) ? j : null } catch { return null }
}

/** Sin tope, una llamada a DeepSeek se quedó casi 10 minutos colgada mandando «keep-alive» (07-11-2026). */
export const PLAZO_IA_MS = 240000
/** Cuánto se espera antes de repetir una llamada que no respondió (un 429 de Gemini suele pasar en segundos). */
export const ESPERA_REINTENTO_MS = 15000
/**
 * El tope de UNA investigación de pena (búsquedas, páginas y su IA). MEDIDO el 07-11-2026: lo normal son 30-50 s, y
 * una vuelta con *El lobo de Wall Street* se quedó esperando para siempre en «Buscando en la ley la pena de…». Al
 * llegar al tope, esa pena se dice «cárcel y multa» y el plan sigue.
 */
export const PLAZO_INVESTIGAR_MS = 180000

type Pide = (sistema: string, prompt: string, max: number) => Promise<{ texto: string; proveedor: string }>
/** La IA con su plazo, su reintento y su cuenta de llamadas, la cancelación y el progreso. */
export type ContextoIA = { pide: Pide; parar: () => boolean; avisar: (p: ProgresoPlanLegal) => void }
type Ctx = ContextoIA
type OpcionesIA = { pedirIA: PedirIA; plazoMs?: number; control?: { cancelado: boolean }; avisar?: (p: ProgresoPlanLegal) => void; esperaReintentoMs?: number }

function conPlazo<T> (p: Promise<T>, ms: number, quien = 'La IA'): Promise<T> {
  return new Promise<T>((ok, mal) => {
    const t = setTimeout(() => mal(new Error(`${quien} tardó más de ${Math.round(ms / 1000)} s en responder.`)), ms)
    p.then(v => { clearTimeout(t); ok(v) }, e => { clearTimeout(t); mal(e) })
  })
}
function ctxDe (o: OpcionesIA, cuenta: EstadoPlanLegal['coste']): Ctx {
  return {
    pide: async (sistema, prompt, max) => {
      // UNA LLAMADA QUE FALLA SE REPITE UNA VEZ, tras una espera. MEDIDO el 07-11-2026 sin DeepSeek: Gemini dio
      // 429 (su límite por minuto) en la primera llamada del plan, y un minuto después las 4 claves respondían.
      const una = () => conPlazo(o.pedirIA(sistema, prompt, max), o.plazoMs ?? PLAZO_IA_MS)
      let r: Awaited<ReturnType<PedirIA>>
      try { r = await una() } catch (e) {
        if (o.control?.cancelado) throw e
        await new Promise(ok => setTimeout(ok, o.esperaReintentoMs ?? ESPERA_REINTENTO_MS))
        r = await una()
      }
      cuenta.llamadas++
      if (r.proveedor && !cuenta.proveedores.includes(r.proveedor)) cuenta.proveedores.push(r.proveedor)
      return { texto: r.texto, proveedor: r.proveedor }
    },
    parar: () => !!o.control?.cancelado,
    avisar: p => { try { o.avisar?.(p) } catch {} }
  }
}
export const contextoIA = (o: OpcionesIA, coste: EstadoPlanLegal['coste'] = { llamadas: 0, proveedores: [] }): ContextoIA => ctxDe(o, coste)

/** Pide un JSON y, si no se puede leer (cortado, con texto de más), lo pide una vez más. */
async function pedirJSON (ctx: Ctx, sistema: string, prompt: string, max: number): Promise<any> {
  const r = await ctx.pide(sistema, prompt, max)
  const j = jsonDe(r.texto)
  if (j) return j
  const r2 = await ctx.pide(sistema, prompt + '\n\nTU RESPUESTA ANTERIOR NO ERA UN JSON VÁLIDO, O VENÍA CORTADA. Devuelve SOLO el JSON, completo.', max)
  const j2 = jsonDe(r2.texto)
  if (j2) return j2
  throw new Error(`La IA (${r2.proveedor || 'sin proveedor'}) no devolvió un JSON legible.`)
}

// ── 1 · EL TEXTO DE ORIGEN EN BLOQUES ───────────────────────────────────────────────────────

export const SEGUNDOS_BLOQUE = 20
export const PALABRAS_BLOQUE = 50
/** Menos que esto no da para dos escenas con su historia. */
export const MIN_PALABRAS_FUENTE = 120
/** Lo que no se dice: marcas de Whisper y la censura de los subtítulos de YouTube («[ __ ]»). */
const RUIDO = /\[(?:m[uú]sica|music|aplausos|applause|risas|laughter|\s*_+\s*)\]/gi
const limpio = (t: unknown): string => str(t).replace(RUIDO, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()

/** La transcripción de Whisper ({start, text}) en bloques de ~20 s, con el segundo de inicio de cada uno. */
export function fuenteDeSegmentos (segmentos: unknown): TextoFuente {
  const grupos: Array<{ seg: number; t: string[] }> = []
  for (const s of arr(segmentos)) {
    const t = limpio(s?.text), start = Number(s?.start)
    if (!t || !Number.isFinite(start)) continue
    const ultimo = grupos[grupos.length - 1]
    if (!ultimo || start - ultimo.seg >= SEGUNDOS_BLOQUE) grupos.push({ seg: start, t: [t] })
    else ultimo.t.push(t)
  }
  return { bloques: grupos.map(g => ({ seg: g.seg, texto: g.t.join(' ') })), tieneTiempos: true }
}

/** Un guion pegado, sin tiempos, en bloques de 50 palabras. */
export function fuenteDeTexto (texto: unknown): TextoFuente {
  const w = limpio(texto).split(' ').filter(Boolean)
  const bloques: BloqueFuente[] = []
  for (let i = 0; i < w.length; i += PALABRAS_BLOQUE) bloques.push({ seg: null, texto: w.slice(i, i + PALABRAS_BLOQUE).join(' ') })
  return { bloques, tieneTiempos: false }
}

const cachePalabras = new WeakMap<TextoFuente, string[][]>()
function palabrasBloques (f: TextoFuente): string[][] {
  let p = cachePalabras.get(f)
  if (!p) { p = f.bloques.map(b => palabrasDe(b.texto)); cachePalabras.set(f, p) }
  return p
}
export const palabrasFuente = (f: TextoFuente): number => palabrasBloques(f).reduce((n, b) => n + b.length, 0)

/**
 * LAS POSICIONES NO SE LE PIDEN AL MODELO: se le pide una frase LITERAL y aquí se busca en qué bloque está.
 * Por trigramas de palabras, con al menos la mitad en común; si no, null (mejor sin posición que con una
 * equivocada). La frase puede cruzar al bloque siguiente; a igualdad gana el bloque donde empieza casi toda.
 */
export function buscarFrase (frase: unknown, f: TextoFuente, desde = 0): number | null {
  const q = palabrasDe(frase)
  if (q.length < 3) return null
  const tri = new Set(q.slice(0, -2).map((w, i) => w + ' ' + q[i + 1] + ' ' + q[i + 2]))
  const P = palabrasBloques(f)
  let mejor: { i: number; k: number; propio: number } | null = null
  for (let i = Math.max(0, desde); i < P.length; i++) {
    const w = [...P[i], ...(P[i + 1] || []).slice(0, 12)]
    let k = 0, propio = 0
    for (let j = 0; j + 2 < w.length; j++) if (tri.has(w[j] + ' ' + w[j + 1] + ' ' + w[j + 2])) { k++; if (j < P[i].length) propio++ }
    if (k && (!mejor || k > mejor.k || (k === mejor.k && propio > mejor.propio))) mejor = { i, k, propio }
  }
  return mejor && mejor.k >= Math.max(2, Math.ceil(tri.size * 0.5)) ? mejor.i : null
}

/**
 * LOS TROZOS NUMERADOS. Whisper no pone puntos, así que el texto se corta en trozos de 12 palabras y el modelo
 * cita NÚMEROS: la prueba es literal por construcción.
 */
export type Trozo = { id: number; bloque: number; texto: string }
export function trozosDe (f: TextoFuente, bloques: number[]): Trozo[] {
  const out: Trozo[] = []
  for (const b of bloques) {
    const w = (f.bloques[b]?.texto || '').split(/\s+/).filter(Boolean)
    for (let j = 0; j < w.length; j += 12) out.push({ id: out.length + 1, bloque: b, texto: w.slice(j, j + 12).join(' ') })
  }
  return out
}
const listaTrozos = (F: Trozo[]) => F.map(t => `T${t.id} ${t.texto}`).join('\n')
/** Uno o dos trozos que existan; los demás números no cuentan. */
export const citarTrozos = (F: Trozo[], ns: unknown): number[] =>
  (Array.isArray(ns) ? ns : [ns]).map(x => Number(String(x ?? '').replace(/\D/g, ''))).filter(n => n > 0 && F.some(t => t.id === n)).slice(0, 2)

// ── 2 · CUÁNTO Y QUÉ ─────────────────────────────────────────────────────────────────────────

/** Escenas del guion por duración: 2 en un minuto, 3 en tres. Se piden 2 de más para quedarse con las que aguanten. */
export const ESCENAS: Record<MinutosLegal, number> = { 1: 2, 3: 3 }
export const CANDIDATAS_DE_MAS = 2
/** Palabras del guion: la versión que John aprobó tenía unas 320 para minuto y medio; con su voz, ~3,6 por segundo. */
export const PALABRAS: Record<MinutosLegal, number> = { 1: 170, 3: 330 }
/** Las versiones del guion que se escriben: cada una con su ángulo, y John elige leyendo el inicio. */
export const VERSIONES = 2

export const SISTEMA_PLAN = 'Eres el planificador de guiones de Cipher para el estilo «¿Qué pasaría legalmente si…?». Respondes solo con JSON.'
const SISTEMA_FISCAL = 'Eres el FISCAL CONTRARIO de Cipher: el abogado que intenta tumbar una acusación. Ganas si demuestras que falta algo. Respondes solo con JSON.'
const SISTEMA_PENAS = 'Eres el revisor de penas de Cipher. Respondes solo con JSON.'
const SISTEMA_REVISOR = 'Eres el revisor de guiones de Cipher. Respondes solo con JSON.'

/** Hablar de otros sitios: el estilo habla de «la ley», sin geografía. */
const GEOGRAFIA = [/en la mayor[ií]a de (los )?(lugares|pa[ií]ses|sitios|estados)/i, /en casi ning[uú]n (lado|lugar|sitio|pa[ií]s)/i,
  /en (muchos|algunos|varios|casi todos los) (pa[ií]ses|lugares|estados)/i, /depende de la jurisdicci[oó]n/i, /seg[uú]n el pa[ií]s/i]
/** Una pena o una cita de otro país. MEDIDO con *El lobo de Wall Street*: salían multas en dólares de la ley de EE. UU. */
const DE_OTRO_PAIS = /d[oó]lar|\busd\b|u\.s\.c|estados unidos|united states|\bee\.? ?uu\b/i

// ── 3 · LAS ESCENAS CANDIDATAS ────────────────────────────────────────────────────────────────

export function promptEscenas (f: TextoFuente, minutos: MinutosLegal): string {
  return `LA IDEA: se toma la historia y se supone, de forma hipotética, que la ley alcanza a sus personajes. El guion cuenta SOLO las escenas principales donde alguien hace algo por lo que la ley lo podría acusar, y en cada una, de qué lo acusarían.

Propón ${ESCENAS[minutos] + CANDIDATAS_DE_MAS} ESCENAS de la historia principal (si el texto cuenta varias películas, solo la primera), de la mejor a la peor, donde alguien hace algo claramente acusable. Primero las del protagonista o su grupo. Si el protagonista casi no comete delitos (lo que hace es legal), valen los delitos que cometen CONTRA él o los que cometen otros en su historia. Las más fuertes y las más recordadas de la película, con delitos DISTINTOS.
Para cada escena:
- "escena": lo que pasa, en una o dos frases, solo con hechos del texto.
- "cita": copia LETRA POR LETRA un trozo del texto (8 a 15 palabras) donde se cuenta.
- "delito": el más fuerte que encaja, con su nombre; "acusado": quién lo hace, como lo dice el texto (si el texto no da un nombre para ese hecho: «la seguridad del casino», «el grupo»...).
- "elementos": lo que la ley exige para ese delito, y para cada uno "cita": el trozo LITERAL del texto que lo muestra. Vale lo que se deduce sin duda de los hechos (a quien le ponen algo en la bebida sin decírselo no consintió; quien aparece manejando una patrulla de la policía se la llevó). Si un elemento no está en el texto ni se deduce sin duda, NO uses ese delito.
- "consulta": una búsqueda para encontrar la pena en años en el Código Penal Federal de México (sin nombres de la película).
Además:
- "protagonista".
- "finHistoria": copia LETRA POR LETRA el trozo (8 a 15 palabras) donde termina la historia principal.
- "sorpresa": algo que en ESTA historia parece delito y la ley no castiga, en una frase, y "citaSorpresa": el trozo LITERAL del texto donde pasa. Solo si de verdad lo hay en esta historia; si no, "" en los dos.
Nada de geografía («en la mayoría de países»). Solo hechos del texto.
JSON: {"protagonista": "", "finHistoria": "", "escenas": [{"escena": "", "cita": "", "delito": "", "acusado": "", "elementos": [{"elemento": "", "cita": ""}], "consulta": ""}], "sorpresa": "", "citaSorpresa": ""}

TEXTO DE ORIGEN:
${f.bloques.map(b => b.texto).join('\n')}`
}

/** Una escena candidata, ya comprobada contra el texto. Aún sin fiscal ni pena. */
type Candidata = Omit<EscenaLegal, 'pena' | 'verificada' | 'fiscal'>

/**
 * Lo que propone el modelo, comprobado: una escena cuya cita no está en el texto, o que es de después del final de
 * la historia principal, se QUITA. La sorpresa también necesita su frase, y no puede hablar de otros países.
 */
export function leerEscenas (raw: any, f: TextoFuente): { protagonista: string; finBloque: number; sorpresa: string; candidatas: Candidata[]; avisos: string[] } {
  const avisos: string[] = []
  const finEncontrado = buscarFrase(raw?.finHistoria, f)
  const finBloque = finEncontrado ?? Math.max(0, f.bloques.length - 1)
  if (finEncontrado == null) avisos.push('La frase del final de la historia no está en el texto: se usa el final del texto.')
  let sorpresa = str(raw?.sorpresa)
  if (sorpresa && (buscarFrase(raw?.citaSorpresa, f) == null || /m[eé]xic|pa[ií]s/i.test(sorpresa) || GEOGRAFIA.some(re => re.test(sorpresa)))) {
    avisos.push(`La sorpresa no se usa (no está en el texto o habla de otros sitios): «${sorpresa}»`); sorpresa = ''
  }
  const candidatas: Candidata[] = []
  for (const e of arr(raw?.escenas)) {
    const delito = str(e?.delito)
    if (!delito) continue
    const bloque = buscarFrase(e?.cita, f)
    if (bloque == null) { avisos.push(`«${delito}» fuera: su frase no está en el texto.`); continue }
    if (bloque > finBloque) { avisos.push(`«${delito}» fuera: es de después del final de la historia principal.`); continue }
    const elementos: ElementoEscena[] = arr(e?.elementos).filter(x => x && str(x.elemento))
      .map(x => ({ elemento: str(x.elemento), cita: str(x.cita), comprobada: buscarFrase(x.cita, f) != null }))
    candidatas.push({ escena: str(e?.escena), cita: str(e?.cita), bloque, delito, acusado: str(e?.acusado) || str(raw?.protagonista), elementos, consulta: str(e?.consulta) || delito })
  }
  return { protagonista: str(raw?.protagonista), finBloque, sorpresa, candidatas, avisos }
}

// ── 4 · EL FISCAL CONTRARIO ──────────────────────────────────────────────────────────────────

/**
 * Uno por escena, todos a la vez: tarda lo mismo que uno solo y mira cada acusación con cuidado. MEDIDO: con uno
 * para todas, en *21 Blackjack* dejó pasar «lavado de dinero» de lo ganado contando cartas (que es legal) y
 * acusó de los golpes a quien solo avisó. Ve TODA la historia principal: con solo «su» trozo, en *¿Qué pasó
 * ayer?* tumbaba lo de drogar a los amigos porque la confesión estaba más adelante.
 */
export function promptFiscal (e: Candidata, F: Trozo[], sorpresa: string): string {
  return `LA ACUSACIÓN (de un guion hipotético): ${e.delito}, contra ${e.acusado}.
Escena: ${e.escena}
Elementos que plantean: ${e.elementos.map(x => `${x.elemento} («${x.cita}»)`).join('; ')}
${sorpresa ? 'YA SE SABE QUE EN ESTA HISTORIA ESTO NO ES DELITO: ' + sorpresa + '\n' : ''}
LA HISTORIA ENTERA, EN TROZOS NUMERADOS (lo único que vale como prueba):
${listaTrozos(F)}

- "autoria": ¿el texto muestra que el acusado HIZO la conducta? «sí» con "trozosAutoria"; vale un grupo y vale lo que se deduce sin duda. Quien solo avisa, pide o provoca no es el autor de lo que hacen otros: «no». «no se sabe» si el texto no lo dice ni se deduce.
- "falta": los elementos que el texto no muestra ni se deducen sin duda. Si el delito necesita OTRO delito antes (el lavado necesita dinero que venga de un delito; el encubrimiento, un delito que encubrir), ese otro delito tiene que estar en el texto: si lo que hizo antes es legal, falta. Lo que solo cambia cuánta pena hay no cuenta. Si la ley pide «A o B», basta uno.
- "desmiente": números de trozos que dicen lo CONTRARIO de un elemento de ESTA acusación. Un trozo sobre otra cosa no desmiente nada.
- "veredicto": «se sostiene» o «se cae». "motivo": una frase.
JSON: {"autoria": "sí", "trozosAutoria": [12], "falta": [], "desmiente": [], "veredicto": "se sostiene", "motivo": ""}`
}

/**
 * La decisión la pone el código: se cae solo si el fiscal lo dice Y da una razón concreta (sin autoría, un trozo
 * que lo desmiente o un elemento que falta). MEDIDO: dijo que el Mercedes «intacto» desmentía el robo de la
 * patrulla y en su propio motivo admitía que no. Un fiscal que no respondió no tumba nada.
 */
export type JuicioFiscal = { cae: boolean; por: string; motivo: string; tipo: '' | 'autoria' | 'desmiente' | 'falta'; falta: string[] }
export function juzgarFiscal (x: any, F: Trozo[]): JuicioFiscal {
  const motivo = str(x?.motivo)
  if (!x || !norm(x.veredicto).includes('cae')) return { cae: false, por: '', motivo, tipo: '', falta: [] }
  const autoria = norm(x.autoria).startsWith('si') && citarTrozos(F, x.trozosAutoria).length > 0
  const desmiente = citarTrozos(F, x.desmiente)
  const falta = arr(x.falta).map(str).filter(Boolean)
  const tipo: JuicioFiscal['tipo'] = !autoria ? 'autoria' : desmiente.length ? 'desmiente' : falta.length ? 'falta' : ''
  const por = tipo === 'autoria' ? 'sin autoría' : tipo === 'desmiente' ? `lo desmiente: «${desmiente.map(n => F.find(t => t.id === n)?.texto).join(' ')}»`
    : tipo === 'falta' ? 'falta: ' + falta.join('; ') : ''
  return { cae: !!tipo, por, motivo, tipo, falta: tipo === 'falta' ? falta : [] }
}

const SISTEMA_SEGUNDA = 'Eres el revisor de Cipher que comprueba si un fiscal tumbó bien una acusación. No tomas partido: miras la ley y el texto. Respondes solo con JSON.'

/**
 * LA SEGUNDA MIRADA. El fiscal no es estable: con *¿Qué pasó ayer?* (07-11-2026) una vuelta tumbó el «suministro
 * de drogas» porque «no consta que los amigos no consintieran», cuando Alan lo confiesa y ese delito ni siquiera lo
 * pide; otra vuelta lo sostuvo. Si faltan escenas, las tumbadas SOLO porque «falta» algo se miran otra vez, con una
 * pregunta por cada cosa que falta. Las tumbadas sin autoría o con un trozo que lo desmiente no vuelven.
 */
export function promptSegundaMirada (e: Candidata, falta: string[], F: Trozo[], sorpresa: string): string {
  return `LA ACUSACIÓN (de un guion hipotético): ${e.delito}, contra ${e.acusado}.
Escena: ${e.escena}
UN FISCAL LA TUMBÓ PORQUE FALTA: ${falta.map(x => `«${x}»`).join('; ')}
${sorpresa ? 'YA SE SABE QUE EN ESTA HISTORIA ESTO NO ES DELITO: ' + sorpresa + '\n' : ''}
LA HISTORIA ENTERA, EN TROZOS NUMERADOS (lo único que vale como prueba):
${listaTrozos(F)}

Comprueba su razón. En "faltas", una por CADA cosa que dice que falta:
- "falta": cuál es.
- "exige": ¿la ley pide de verdad eso para ESTE delito? «sí» o «no». Si este delito no lo pide, no puede faltar.
- "muestra": ¿el texto lo muestra, o se deduce sin duda de los hechos? Lo que los personajes dicen o hacen después (una confesión, una sorpresa, una queja) también lo muestra. «sí» con "trozos", o «no».
"veredicto": «se sostiene» si nada de eso falta de verdad; «se cae» si algo falta. "motivo": una frase.
JSON: {"faltas": [{"falta": "", "exige": "sí", "muestra": "no", "trozos": []}], "veredicto": "se cae", "motivo": ""}`
}

/** Vuelve solo si lo dice Y cada cosa que «faltaba» o no la pide la ley, o tiene un trozo que la muestra. */
export function juzgarSegundaMirada (x: any, F: Trozo[], falta: string[]): { vuelve: boolean; motivo: string } {
  const motivo = str(x?.motivo)
  const faltas = arr(x?.faltas)
  if (!x || !norm(x.veredicto).includes('sostiene') || !faltas.length || faltas.length < falta.length) return { vuelve: false, motivo }
  const bien = faltas.every(y => norm(y?.exige).trim() === 'no' || (norm(y?.muestra).startsWith('si') && citarTrozos(F, y?.trozos).length > 0))
  return { vuelve: bien, motivo }
}

// ── 5 · LAS PENAS ────────────────────────────────────────────────────────────────────────────

/** La investigación entra como función: en la app, `investigar.ts` con su buscador, su IA y su candado. */
export type Investigar = (o: { tema: string; tipoDeInformacion: string[] }) =>
  Promise<{ success: boolean; dosier?: Dosier; error?: string; cancelado?: boolean }>
export const TIPO_INFO_LEGAL = ['artículo y texto de la ley', 'pena de prisión en años o meses', 'condiciones y agravantes', 'multa']

const NUM = ['dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
  'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'cien', 'ciento', 'doscientos', 'trescientos', 'quinientos', 'mil',
  'mitad', 'tercio', 'tercera', 'cuartas']
/**
 * «1,000», «1.000» y «1 000» son la misma cifra. MEDIDO con *¿Qué pasó ayer?* (07-11-2026): «hasta 1,000 días
 * multa» se leía como «1» y «000», y la pena del robo de vehículo se tiraba.
 */
const sinMiles = (s: string): string => s.replace(/(\d)[.,\s](?=\d{3}(?!\d))/g, '$1')
const UNIDADES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce',
  'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco',
  'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve']
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos']
/** Un número en letra y sin tildes, como queda tras `norm`: 5 → «cinco», 1500 → «mil quinientos». */
export function enLetra (n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1e6) return String(n)
  if (n < 30) return UNIDADES[n]
  if (n < 100) return DECENAS[Math.floor(n / 10)] + (n % 10 ? ' y ' + UNIDADES[n % 10] : '')
  if (n === 100) return 'cien'
  if (n < 1000) return CENTENAS[Math.floor(n / 100)] + (n % 100 ? ' ' + enLetra(n % 100) : '')
  const m = Math.floor(n / 1000), r = n % 1000
  return (m === 1 ? 'mil' : enLetra(m) + ' mil') + (r ? ' ' + enLetra(r) : '')
}
const PALABRA_NUM: Record<string, number> = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  trece: 13, catorce: 14, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, cien: 100, doscientos: 200, trescientos: 300,
  quinientos: 500, mil: 1000 }
/** Las cifras de un texto, en número o en letra. */
export const cifras = (s: unknown): string[] => {
  const n = sinMiles(norm(s))
  return [...new Set([...(n.match(/\d+/g) || []), ...NUM.filter(w => new RegExp('\\b' + w + '\\b').test(n))])]
}
/** Una cifra está en la cita tal cual, o escrita de la otra forma (en número o en letra). */
const cifraEn = (x: string, c: string): boolean => {
  const hay = (w: string | number) => new RegExp('\\b' + w + '\\b').test(c)
  if (hay(x)) return true
  if (/^\d+$/.test(x)) return (Number(x) === 1 ? ['uno', 'un', 'una'] : [enLetra(Number(x))]).some(hay)
  return PALABRA_NUM[x] != null && hay(PALABRA_NUM[x])
}
const cifrasQueFaltan = (pena: string, cita: string) => { const c = sinMiles(norm(cita)); return cifras(pena).filter(x => !cifraEn(x, c)) }
const palabrasClave = (s: unknown) => palabrasDe(s).filter(w => w.length >= 4)
/** La condición tiene que estar en la cita: al menos el 60 % de sus palabras con contenido. */
const condicionEnCita = (cond: string, cita: string) => {
  const w = palabrasClave(cond); if (!w.length) return false
  const c = norm(cita); return w.filter(x => c.includes(x)).length / w.length >= 0.6
}
const cumpleDe = (v: unknown): Cumple => { const n = norm(v).trim(); return n.startsWith('si') ? 'sí' : n.startsWith('no se') ? 'no se sabe' : n === 'no' ? 'no' : 'no se sabe' }

export type DatoCandidato = { n: number; dato: string; cita: string; dominio: string }
export type PenaComprobada = { pena: string; verificada: boolean; cita?: string; fuente?: string; rechazo?: string; condicion?: string; condicionTipo?: TipoCondicion; cumple: Cumple; prueba?: string; avisoCondicion?: string; avisoPrueba?: string }

/**
 * La pena que propone el revisor, comprobada por código contra su cita:
 *   · una cita de un dominio .es, .gov, en dólares o de la ley de EE. UU. no vale (la pena de otro país);
 *   · si la cita SUMA años a otra pena y la propuesta la da como pena entera, no vale;
 *   · toda cifra de la pena tiene que estar en la cita;
 *   · la condición, también en la cita; y «la cumple» solo con una frase literal del texto.
 */
export function comprobarPena (e: any, datos: DatoCandidato[], f: TextoFuente): PenaComprobada {
  const out: PenaComprobada = { pena: '', verificada: false, cumple: 'no se sabe' }
  const d = datos.find(x => x.n === Number(e?.vale))
  const pena = str(e?.pena)
  if (d) {
    const faltan = cifrasQueFaltan(pena, d.cita)
    if (/\.(es|gov)$/.test(d.dominio) || DE_OTRO_PAIS.test(pena) || DE_OTRO_PAIS.test(d.cita)) out.rechazo = 'la pena es de otro país'
    else if (/agregar|sumar|aumentar|anadir/.test(norm(d.cita)) && !/sum|agreg|aument|anad|mas\b/.test(norm(pena))) out.rechazo = `la cita SUMA esa pena a otra y «${pena}» la da como pena entera`
    else if (!faltan.length && cifras(pena).length) { out.pena = pena; out.cita = d.cita; out.fuente = d.dominio; out.verificada = true }
    else out.rechazo = `«${pena}» trae cifras que la cita no dice: ${faltan.join(', ') || '(ninguna cifra)'}`
  }
  const cond = str(e?.condicion)
  if (cond && out.cita) {
    if (condicionEnCita(cond, out.cita)) {
      out.condicion = cond
      // A falta de respuesta, «grado»: es lo que no lleva a decir «sin esto no hay delito», que fue falso.
      out.condicionTipo = norm(e?.condicionTipo).startsWith('exist') ? 'existencia' : 'grado'
    } else out.avisoCondicion = `la condición «${cond}» no está en la cita`
  }
  let cumple = cumpleDe(e?.cumple ?? 'no se sabe')
  if (cumple === 'sí' && buscarFrase(e?.prueba, f) == null) { cumple = 'no se sabe'; out.avisoPrueba = `su prueba no está en el texto: «${str(e?.prueba)}»` }
  out.cumple = out.condicion ? cumple : (cumple === 'no' ? 'no' : 'sí')
  if (out.cumple === 'sí' && out.condicion && buscarFrase(e?.prueba, f) != null) out.prueba = str(e?.prueba)
  return out
}

function datosDeLasInvestigaciones (invs: Array<{ success: boolean; dosier?: Dosier }>): Array<DatoCandidato & { para: number }> {
  const datos: Array<DatoCandidato & { para: number }> = []
  invs.forEach((inv, k) => {
    if (!inv.success || !inv.dosier) return
    for (const x of arr(inv.dosier.datos)) {
      const ap = arr(x?.apoyos)[0]
      datos.push({ n: datos.length + 1, para: k + 1, dato: str(x?.dato), cita: str(ap?.cita), dominio: str(arr(inv.dosier.fuentes)[(Number(ap?.fuente) || 1) - 1]?.dominio) })
    }
  })
  return datos
}

export function promptPenas (escenas: Candidata[], datos: Array<DatoCandidato & { para: number }>): string {
  return `DELITOS:
${escenas.map((e, i) => `(${i + 1}) ${e.delito} — acusado: ${e.acusado} — ${e.escena}`).join('\n')}
DATOS INVESTIGADOS (cada uno con la CITA literal de su página; «para» dice para qué delito se buscó):
${datos.map(d => `[${d.n}] para (${d.para}): ${d.dato}\n    cita: «${d.cita.slice(0, 500)}»\n    fuente: ${d.dominio}`).join('\n')}

Para CADA delito: "vale": el número del dato cuya CITA da la pena de ESE delito en la LEY MEXICANA (federal o de un estado), con cifras. Nunca la de otro país: nada en dólares ni de Estados Unidos. Si hay varias, prefiere la de un código o una ley a la de una noticia. Si no hay, null. "pena": copiada de la cita con sus cifras; si la cita SUMA años a otra pena, dilo así. "condicion": si la cita pone una condición para esa pena, cópiala; si no, null. "condicionTipo": «existencia» si sin ella no hay delito, «grado» si solo cambia cuánta pena hay.
JSON: {"delitos": [{"n": 1, "vale": 2, "pena": "...", "condicion": null, "condicionTipo": null}]}`
}

// ── 6 · EL GANCHO, EL «SUPONGAMOS» Y EL GIRO ─────────────────────────────────────────────────

/**
 * Se escribe AL FINAL, con las escenas que aguantaron: el gancho de antes nombraba a veces un delito que el fiscal
 * había tumbado. Dos ángulos, uno por versión, para que John elija leyendo el inicio. El «Supongamos» no cuenta
 * escenas (repetía la primera), y el giro sale del final de la historia PRINCIPAL, con su frase literal: en *La
 * Máscara* lo sacó de la segunda película, y en *¿Qué pasó ayer?* se lo inventó.
 */
export function promptGancho (escenas: EscenaLegal[], FIN: Trozo[], sorpresa: string): string {
  return `ESCENAS DEL GUION:
${escenas.map((e, i) => `${i + 1}. ${e.escena} → ${e.delito} (${e.acusado})`).join('\n')}
${sorpresa ? 'ALGO QUE PARECE DELITO Y NO LO ES: ' + sorpresa + '\n' : ''}CÓMO TERMINA LA HISTORIA PRINCIPAL, EN TROZOS NUMERADOS:
${listaTrozos(FIN)}

- "angulos": ${VERSIONES} ángulos DISTINTOS para el guion, cada uno con:
  · "gancho": UNA pregunta en tercera persona que empiece por «¿Qué pasaría legalmente si», sobre UN SOLO hecho de esas escenas, de los más llamativos (máximo 18 palabras). Cada ángulo, un hecho distinto si se puede. Nunca sobre lo que parece delito y no lo es. Nunca «tú».
  · "supongamos": una frase que empiece por «Supongamos que» y diga cómo se abre la investigación: quién lo denuncia o qué lo delata. NO cuenta ninguna de las escenas.
- "giro": un hecho del FINAL (de esos trozos) que cambia la respuesta a la pregunta: que el que acusa también es culpable, que la prueba la dio él mismo, que lo salva otra cosa. Di SOLO lo que cuentan esos trozos, sin interpretarlo ni añadir nada. Nunca «no pasa nada» ni «nadie lo denuncia». Si no hay ninguno, "".
- "citaGiro": copia LETRA POR LETRA el trozo del texto (8 a 15 palabras) con ese hecho.
JSON: {"angulos": [{"gancho": "", "supongamos": ""}], "giro": "", "citaGiro": ""}`
}

const ganchoValido = (g: string) => /^¿\s*qu[eé] pasar[ií]a legalmente si/i.test(g) && !/(?<![a-z])(tu|te|tus|ti)(?![a-z])/.test(norm(g))

// ── 7 · PREPARAR EL PLAN ENTERO ───────────────────────────────────────────────────────────────

/**
 * Del texto de origen al plan listo para escribir. Un fallo en una investigación o en un fiscal no para nada: se
 * avisa. Solo para si no queda ninguna escena que aguante, porque sin delitos no hay guion de este estilo.
 */
export async function prepararEscenas (o: {
  fuente: TextoFuente; minutos: MinutosLegal; pedirIA: PedirIA; investigar: Investigar
  control?: { cancelado: boolean }; avisar?: (p: ProgresoPlanLegal) => void; plazoMs?: number; esperaReintentoMs?: number; ahora?: () => Date
  plazoInvestigarMs?: number
}): Promise<{ success: boolean; estado?: EstadoPlanLegal; error?: string; cancelado?: boolean }> {
  const f = o.fuente
  if (o.minutos !== 1 && o.minutos !== 3) return { success: false, error: 'El plan legal solo se hace para vídeos de 1 o 3 minutos.' }
  if (!f || !Array.isArray(f.bloques) || palabrasFuente(f) < MIN_PALABRAS_FUENTE) return { success: false, error: 'El texto de origen es demasiado corto para buscar escenas.' }
  const coste = { llamadas: 0, proveedores: [] as string[] }
  const ctx = ctxDe(o, coste)
  const cancelado = { success: false, cancelado: true, error: 'Cancelado.' }
  try {
    // 1 · Las escenas candidatas.
    ctx.avisar({ fase: 'escenas', detalle: 'Buscando las escenas donde se podría acusar a alguien' })
    const leido = leerEscenas(await pedirJSON(ctx, SISTEMA_PLAN, promptEscenas(f, o.minutos), 3500), f)
    const avisos = [...leido.avisos]
    if (!leido.candidatas.length) return { success: false, error: 'No encontré escenas donde se pueda acusar a alguien con lo que cuenta el vídeo. Prueba con otro vídeo.' }
    if (ctx.parar()) return cancelado

    // 2 · El fiscal contrario, uno por escena, a la vez, con la historia principal entera.
    ctx.avisar({ fase: 'fiscal', detalle: `El fiscal contrario revisa ${leido.candidatas.length} escenas` })
    const F = trozosDe(f, f.bloques.map((_, i) => i).filter(i => i <= leido.finBloque))
    const fiscales = await Promise.all(leido.candidatas.map(c => pedirJSON(ctx, SISTEMA_FISCAL, promptFiscal(c, F, leido.sorpresa), 800).catch(() => null)))
    leido.candidatas.forEach((c, i) => { if (!fiscales[i]) avisos.push(`El fiscal no respondió sobre «${c.delito}»: se queda sin revisar.`) })
    const juicios = leido.candidatas.map((_, i) => juzgarFiscal(fiscales[i], F))
    // Delitos distintos: la segunda escena con el mismo delito sobra (el *Lobo* salió con fraude, fraude y fraude).
    const claveDe = (d: string) => palabrasDe(d).join(' ')
    const aguantan = (): Array<Candidata & { fiscal: string }> => {
      const vistas = new Set<string>()
      return leido.candidatas.flatMap((c, i) => {
        if (juicios[i].cae || vistas.has(claveDe(c.delito))) return []
        vistas.add(claveDe(c.delito))
        return [{ ...c, fiscal: juicios[i].motivo }]
      })
    }
    let quedan = aguantan()
    // Si faltan escenas, la SEGUNDA MIRADA a las tumbadas solo porque «falta» algo (ver `promptSegundaMirada`).
    if (quedan.length < ESCENAS[o.minutos]) {
      const ya = new Set(quedan.map(q => claveDe(q.delito)))
      const otra = leido.candidatas.map((_, i) => i).filter(i => juicios[i].tipo === 'falta' && !ya.has(claveDe(leido.candidatas[i].delito)))
      if (otra.length && !ctx.parar()) {
        ctx.avisar({ fase: 'fiscal', detalle: `Segunda mirada a ${otra.length} escena(s) tumbada(s)` })
        const r = await Promise.all(otra.map(i => pedirJSON(ctx, SISTEMA_SEGUNDA, promptSegundaMirada(leido.candidatas[i], juicios[i].falta, F, leido.sorpresa), 900).catch(() => null)))
        otra.forEach((i, k) => {
          const s2 = juzgarSegundaMirada(r[k], F, juicios[i].falta)
          if (!s2.vuelve) return
          avisos.push(`«${leido.candidatas[i].delito}» vuelve: el fiscal decía que faltaba ${juicios[i].falta.join('; ')}, y la segunda mirada no lo ve${s2.motivo ? ` (${s2.motivo})` : ''}.`)
          juicios[i] = { cae: false, por: '', motivo: s2.motivo, tipo: '', falta: [] }
        })
        quedan = aguantan()
      }
    }
    const caidas = leido.candidatas.flatMap((c, i) => juicios[i].cae ? [`«${c.delito}» (${c.acusado}): ${juicios[i].por}${juicios[i].motivo ? ' · ' + juicios[i].motivo : ''}`] : [])
    const elegidas = quedan.slice(0, ESCENAS[o.minutos]).sort((a, b) => a.bloque - b.bloque)
    if (!elegidas.length) return { success: false, error: 'El fiscal contrario tumbó todas las escenas: en lo que cuenta el vídeo no hay delitos claros. Prueba con otro vídeo.\n· ' + caidas.join('\n· ') }
    if (ctx.parar()) return cancelado

    // 3 · Las penas: una investigación por delito, a la vez, y una revisión.
    ctx.avisar({ fase: 'penas', detalle: `Buscando en la ley la pena de ${elegidas.map(e => e.delito).join(', ')}` })
    const invs = await Promise.all(elegidas.map(e => conPlazo(o.investigar({
      tema: `Pena de prisión en años y multa en el Código Penal Federal de México, o en el de un estado mexicano, para el delito de ${e.delito}: ${e.consulta}.`,
      tipoDeInformacion: TIPO_INFO_LEGAL }), o.plazoInvestigarMs ?? PLAZO_INVESTIGAR_MS, 'La investigación').catch((err: any) => ({ success: false, error: err?.message || String(err) } as { success: boolean; error?: string; dosier?: Dosier; cancelado?: boolean }))))
    if (invs.some(r => r.cancelado) || ctx.parar()) return cancelado
    invs.forEach((r, k) => { if (!r.success) avisos.push(`No se pudo investigar la pena de «${elegidas[k].delito}» (${r.error || 'sin datos'}): se dice «cárcel y multa».`) })
    const datos = datosDeLasInvestigaciones(invs)
    const escenas: EscenaLegal[] = elegidas.map(e => ({ ...e, pena: 'cárcel y multa', verificada: false }))
    if (datos.length) {
      try {
        const rv = await pedirJSON(ctx, SISTEMA_PENAS, promptPenas(elegidas, datos), 1500)
        for (const x of arr(rv.delitos)) {
          const e = escenas[Number(x?.n) - 1]; if (!e) continue
          const c = comprobarPena({ ...x, cumple: 'no se sabe' }, datos, f)
          if (c.verificada) Object.assign(e, { pena: c.pena, verificada: true, fuente: c.fuente, citaPena: c.cita, condicion: c.condicion, condicionTipo: c.condicionTipo })
          else if (c.rechazo) avisos.push(`La pena de «${e.delito}» no se usa (${c.rechazo}): se dice «cárcel y multa».`)
        }
      } catch (err: any) { avisos.push('La revisión de las penas no respondió: se dice «cárcel y multa». ' + (err?.message || '')) }
    }
    if (ctx.parar()) return cancelado

    // 4 · El gancho, el «Supongamos» y el giro, con las escenas que quedaron.
    ctx.avisar({ fase: 'gancho', detalle: 'Escribiendo los dos ángulos y el giro del final' })
    const desdeFin = Math.max(0, leido.finBloque + 1 - Math.max(3, Math.ceil((leido.finBloque + 1) * 0.2)))
    const FIN = trozosDe(f, f.bloques.map((_, i) => i).filter(i => i >= desdeFin && i <= leido.finBloque))
    let angulos: AnguloLegal[] = [], giro = '', citaGiro = ''
    try {
      const g = await pedirJSON(ctx, SISTEMA_PLAN, promptGancho(escenas, FIN, leido.sorpresa), 900)
      angulos = arr(g.angulos).map(a => ({ gancho: str(a?.gancho), supongamos: str(a?.supongamos) })).filter(a => ganchoValido(a.gancho)).slice(0, VERSIONES)
      const bGiro = str(g.giro) ? buscarFrase(g.citaGiro, f, desdeFin) : null
      if (bGiro != null && bGiro <= leido.finBloque + 1) { giro = str(g.giro); citaGiro = str(g.citaGiro) }
      else if (str(g.giro)) avisos.push(`El giro no se usa: su frase no está al final de la historia («${str(g.giro)}»).`)
    } catch (err: any) { avisos.push('El gancho no salió: ' + (err?.message || err)) }
    // Sin gancho válido, uno de reserva con la primera escena: nunca se escribe sin la pregunta del estilo.
    if (!angulos.length) angulos = [{ gancho: `¿Qué pasaría legalmente si alguien hiciera esto: ${escenas[0].escena.replace(/[.¿?]+$/, '').toLowerCase()}?`, supongamos: 'Supongamos que alguien lo denuncia y la policía empieza a investigar.' }]

    const estado: EstadoPlanLegal = {
      version: 2, minutos: o.minutos, creado: (o.ahora ? o.ahora() : new Date()).toISOString(), fuente: f,
      protagonista: leido.protagonista, finBloque: leido.finBloque, escenas, caidas, sorpresa: leido.sorpresa,
      angulos, giro, citaGiro, avisos, coste
    }
    ctx.avisar({ fase: 'listo', detalle: `${escenas.length} escena(s) con delito y ${angulos.length} ángulo(s)` })
    return { success: true, estado }
  } catch (e: any) {
    ctx.avisar({ fase: 'error', detalle: e?.message || String(e) })
    return { success: false, error: e?.message || String(e) }
  }
}

// ── 8 · LOS TEXTOS DEL PLAN PARA LA REESCRITURA ─────────────────────────────────────────────

/** El ángulo de una versión: la A usa el primero, la B el segundo (o el primero si solo hay uno). */
export const anguloDe = (estado: EstadoPlanLegal, version: number): AnguloLegal =>
  estado.angulos[Math.max(0, Math.min(Math.floor(Number(version) || 0), estado.angulos.length - 1))]

function condicionDicha (e: EscenaLegal): string {
  if (!e.condicion) return ''
  return e.condicionTipo === 'existencia'
    ? ` La ley solo lo castiga «${e.condicion}»: dilo en pocas palabras, con «si…» si el texto no lo muestra.`
    : ` Esa pena depende de esto: «${e.condicion}». Si lo dices, en pocas palabras y sin tecnicismos («y más si…», «según lo que se llevó»); nunca digas que sin ella no hay delito.`
}

/**
 * El plan en dos versiones, como `datosDelDosier`: la del GUIONISTA (lo que tiene que contar) y la del REVISOR de
 * la reescritura (para que no tome las penas ni la parte hipotética por errores).
 */
export function textosDeVersion (estado: EstadoPlanLegal, version: number): { escritor: string; revisor: string } {
  const a = anguloDe(estado, version)
  const palabras = PALABRAS[estado.minutos]
  const escritor = ['EL PLAN DE ESTE GUION (lo preparó Cipher). Síguelo:',
    `- Protagonista: ${estado.protagonista}.`,
    `- El gancho (esta pregunta, tal cual o casi): ${a.gancho}`,
    `- Cómo se abre la investigación (una frase, sin contar todavía ninguna escena): ${a.supongamos}`,
    ...(estado.sorpresa ? [`- Sorpresa legal (si cabe, en una frase y junto a la escena donde pasa): ${estado.sorpresa}`] : []),
    ...estado.escenas.map((e, i) => `- Acto ${i + 1}: ${e.escena}\n  · Consecuencia legal: ${e.delito}, lo cometería ${e.acusado}. Por qué: ${e.elementos.map(x => `${x.elemento} («${x.cita}»)`).join('; ')}. Pena: ${e.pena}.${condicionDicha(e)}`),
    estado.giro ? `- Cierre: el giro es este hecho del final: ${estado.giro} (el texto dice: «${estado.citaGiro}»; no le añadas nada). Úsalo para darle la vuelta a la pregunta del gancho, que vuelve UNA sola vez, y respóndela aplicando la ley.`
      : '- Cierre: vuelve a la pregunta del gancho UNA sola vez y respóndela con la consecuencia legal más fuerte.',
    '- Nunca digas que no pasa nada ni que nadie lo denuncia: lo hipotético es que la ley actúa.',
    '', 'REGLAS DEL PLAN:',
    `- El guion tiene unas ${palabras} palabras en total, y como MÁXIMO ${Math.round(palabras * 1.15)}. Cuenta SOLO estas escenas: el resto de la película no entra.`,
    '- Usa SOLO estos delitos y estas penas. Di la pena con los años de prisión y «y multa»: nunca cantidades de dinero, que se hacen largas al oírlas. Si una pena dice «cárcel y multa», di exactamente eso, sin años.',
    '- No afirmes hechos que el texto no cuenta. Acusa el fiscal o la policía; el abogado defiende; el juez decide. El juez nunca acusa.',
    '- No nombres países, códigos ni artículos: di «la ley». Nunca le hables al espectador de tú.',
    '- Nunca digas «acto», «escena» ni «plan»: se cuenta la historia. La única pregunta del guion es la del gancho, al principio y al final.'].join('\n') + '\n'
  const revisor = ['PLAN LEGAL DE ESTE GUION (también es fuente: nada de esto es un error):',
    '- El guion SUPONE que la ley alcanza a los personajes: lo que hacen el fiscal, el abogado, el juez y la policía, y el «Supongamos que…», son hipotéticos a propósito.',
    '- Delitos y penas comprobados, que el guion dice tal cual:',
    ...estado.escenas.map((e, i) => `  ${i + 1}. ${e.delito} (${e.acusado}): ${e.pena}${e.condicion ? ` (${e.condicion})` : ''}`),
    ...(estado.sorpresa ? [`- Sorpresa legal comprobada: ${estado.sorpresa}`] : [])].join('\n')
  return { escritor, revisor }
}

// ── 9 · CON EL GUION ESCRITO ─────────────────────────────────────────────────────────────────

/**
 * Delitos con nombre propio, para ver que el guion no nombra ninguno fuera del plan (en las primeras pruebas se
 * coló «cómplice de una estafa» y «el soborno empeora su caso»).
 */
const DELITOS = [/estafa/, /fraude/, /soborno/, /cohecho/, /complic(e|idad)/, /lavado/, /encubri/, /homicidio/, /secuestro/, /extorsion/,
  /allanamiento/, /asociacion (delictuosa|ilicita)/, /contrabando/, /falsificacion/, /documento falso/, /evasion fiscal/, /defraudacion/,
  /falso testimonio/, /abuso de confianza/, /privacion ilegal/, /lesiones/, /dano en propiedad/, /\brobo\b/, /evasion de presos/,
  /resistencia/, /juego (ilegal|prohibido)/, /amenazas/, /acoso/, /portacion/]
  // Palabra entera por delante. MEDIDO (07-11-2026): «un colchón clavado en una estatua» contaba como «lavado».
  .map(re => new RegExp('(?<![a-z])(?:' + re.source + ')'))
/** Nombres del MISMO delito. MEDIDO con el *Lobo*: «no le interesan sus sobornos» se marcaba con un cohecho en el plan. */
const SINONIMOS: Array<[RegExp, string]> = [[/cohecho/, 'soborno'], [/soborno/, 'cohecho'], [/falsificacion/, 'documento falso'], [/documento falso/, 'falsificacion']]
/**
 * Lo que el guion SÍ puede nombrar: los delitos del plan, sus elementos, lo que cuenta cada escena (en el *Lobo*, «el
 * dinero del fraude bursátil» es el hecho del lavado, no otra acusación), sus sinónimos y la sorpresa.
 */
const permitidosDe = (estado: EstadoPlanLegal): string => {
  const base = norm([...estado.escenas.flatMap(e => [e.delito, e.escena, e.cita, e.condicion, ...e.elementos.map(x => x.elemento)]), estado.sorpresa].filter(Boolean).join(' | '))
  return [base, ...SINONIMOS.filter(([re]) => re.test(base)).map(([, otro]) => otro)].join(' | ')
}
const delitosFuera = (texto: string, permitido: string): string[] =>
  DELITOS.filter(re => re.test(norm(texto)) && !re.test(permitido)).map(re => (norm(texto).match(re) as RegExpMatchArray)[0])

/** Trigramas de palabras en común, sobre los de la más corta, sin el «¿Qué pasaría legalmente si» que comparten todas. */
export function parecido (a: string, b: string): number {
  const tri = (s: string) => {
    const w = norm(s).replace(/^¿?\s*que pasaria legalmente si\s*/, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
    return new Set(w.slice(0, -2).map((x, i) => x + ' ' + w[i + 1] + ' ' + w[i + 2]))
  }
  const A = tri(a), B = tri(b)
  if (!A.size || !B.size) return 0
  let k = 0; for (const x of A) if (B.has(x)) k++
  return k / Math.min(A.size, B.size)
}

const PROHIBIDAS_GUION = [...GEOGRAFIA, /\bel juez (lo |la |los |las )?acus/i, /\bjuez acusar/i]
/**
 * Las formas del «tú», sobre el texto sin tildes: con tilde, «tú» se le escapaba a `\b`. «imagina» sola no:
 * también es tercera persona («Stanley imagina que…»). «tuyo» se coló en una prueba («algo que no es tuyo»).
 */
const SEGUNDA = /(?<![a-z])(tu|tus|te|ti|tuyo|tuya|tuyos|tuyas|contigo|imaginate|imagina que eres|imagina por un momento)(?![a-z])/g
/** Lo que no se dice en voz alta: el guion cuenta la historia, no su plan. */
const META = /(?<![a-z])(acto|actos|escena|escenas)(?![a-z])/g
/** «El abogado dice… pero el juez…»: una frase con «abogado» y «juez» en ella o en la siguiente. */
export function formulaAbogadoJuez (g: string): number {
  const F = g.split(/(?<=[.!?…])\s+/)
  let k = 0
  for (let i = 0; i < F.length; i++) if (/abogad/i.test(F[i]) && (/\bjuez/i.test(F[i]) || /\bjuez/i.test(F[i + 1] || ''))) { k++; i++ }
  return k
}

export type RevisionGuionLegal = {
  palabras: number; segundos: number; caracteres: number; objetivoCaracteres: number
  mexico: number; segundaPersona: number; ejemplos2a: string[]; frasesLargas: number
  penasDichas: string[]; penasSinRespaldo: string[]; delitosFuera: string[]; prohibidas: string[]
  ganchoMal: string; preguntasAjenas: string[]; formula: number; meta: string[]
}
/** La revisión por código del guion de una versión contra su plan. No llama a la IA. */
export function revisarGuion (g: string, estado: EstadoPlanLegal, version = 0): RevisionGuionLegal {
  const gancho = anguloDe(estado, version)?.gancho || ''
  const palabras = g.split(/\s+/).filter(Boolean).length
  const segunda = norm(g).match(SEGUNDA) || []
  const frases = g.split(/(?<=[.!?…])\s+/).map(f => f.split(/\s+/).filter(Boolean).length)
  const penasDichas = g.match(/(de\s+\S+\s+(?:meses|años|días)\s+a\s+\S+\s+(?:meses|años|días)|hasta\s+\S+(?:\s+\S+){0,2}\s+(?:meses|años|días)|\S+\s+(?:meses|años)\s+(?:más|de cárcel|de prisión))/gi) || []
  const permitidas = cifras(estado.escenas.map(e => e.pena).join(' '))
  const preguntas = g.match(/¿[^?]*\?/g) || []
  return {
    palabras, segundos: Math.round(palabras / 3.6), caracteres: g.length, objetivoCaracteres: caracteresPara(estado.minutos),
    mexico: (norm(g).match(/mexic/g) || []).length, segundaPersona: segunda.length, ejemplos2a: [...new Set(segunda)],
    frasesLargas: frases.filter(n => n > 22).length, penasDichas,
    penasSinRespaldo: penasDichas.filter(x => cifras(x).some(y => !permitidas.includes(y))),
    delitosFuera: delitosFuera(g, permitidosDe(estado)),
    prohibidas: PROHIBIDAS_GUION.filter(re => re.test(g)).map(re => (g.match(re) as RegExpMatchArray)[0]),
    // La primera pregunta es el gancho (puede venir con otras palabras); las demás tienen que volver a él.
    ganchoMal: preguntas.length && /^¿\s*qu[eé] pasar[ií]a legalmente si/i.test(preguntas[0] ?? '') ? '' : (preguntas[0] || '(ninguna pregunta)'),
    preguntasAjenas: preguntas.slice(1).filter(q => Math.max(parecido(q, gancho), parecido(q, preguntas[0] ?? '')) < 0.4),
    formula: formulaAbogadoJuez(g),
    meta: [...new Set(norm(g).match(META) || [])]
  }
}
export function fallosDelGuion (r: RevisionGuionLegal, estado: EstadoPlanLegal): string[] {
  return [
    ...(r.formula > 1 ? [`la fórmula «el abogado dice… pero el juez…» sale ${r.formula} veces: déjala una vez como mucho y en las demás que actúe otro (la policía, el fiscal, o el propio ${estado.protagonista}).`] : []),
    ...r.delitosFuera.map(x => `nombra un delito que no está en el plan: «${x}». Quita esa acusación o cuéntalo solo como hecho, sin nombre de delito.`),
    ...r.prohibidas.map(x => `frase prohibida: «${x}»${/juez/i.test(x) ? ' (el juez no acusa: acusa el fiscal)' : ' (se habla de la ley, sin geografía)'}.`),
    ...(r.ganchoMal ? [`el guion no empieza con la pregunta «¿Qué pasaría legalmente si…?» (empieza: «${r.ganchoMal}»).`] : []),
    ...r.preguntasAjenas.map(x => `pregunta que no es la del gancho: «${x}». La única pregunta es la del gancho; esta va como afirmación.`),
    ...r.penasSinRespaldo.map(x => `pena que no está en el plan: «${x}».`),
    ...(r.segundaPersona ? [`le habla al espectador de tú (${r.ejemplos2a.join(', ')}): va en tercera persona.`] : []),
    ...(r.mexico ? ['nombra México: se dice «la ley».'] : []),
    ...(r.meta.length ? [`dice «${r.meta.join('», «')}»: se cuenta la historia, sin hablar de actos ni escenas.`] : [])
  ]
}

/** Un cambio del guion solo se aplica si su frase está UNA vez tal cual y no mete cifras nuevas. */
export function aplicarCambios (guion: string, cambios: unknown, cifrasPermitidas: string[]): { texto: string; aplicados: Array<{ original: string; nuevo: string }>; descartados: Array<{ original: string; nuevo: string; por: string }> } {
  let texto = guion
  const aplicados: Array<{ original: string; nuevo: string }> = [], descartados: Array<{ original: string; nuevo: string; por: string }> = []
  for (const x of arr(cambios).slice(0, 12)) {
    const original = typeof x?.original === 'string' ? x.original : '', nuevo = typeof x?.nuevo === 'string' ? x.nuevo.trim() : ''
    let por = ''
    const veces = original ? texto.split(original).length - 1 : 0
    if (!original.trim()) por = 'frase vacía'
    else if (original === nuevo) por = 'no cambia nada'
    else if (!veces) por = 'la frase no está tal cual en el guion'
    else if (veces > 1) por = `la frase sale ${veces} veces y no se sabe cuál`
    else if (nuevo.length > original.length * 2.5 + 40) por = 'reescribe de más'
    else if (cifras(nuevo).some(c => !cifras(original).includes(c) && !cifrasPermitidas.includes(c))) por = 'mete una cifra que no está en el plan'
    if (por) { descartados.push({ original, nuevo, por }); continue }
    // Con función: un «$» del texto nuevo no se toma por un patrón de reemplazo.
    texto = !nuevo && texto.split(original + ' ').length === 2 ? texto.replace(original + ' ', () => '') : texto.replace(original, () => nuevo)
    aplicados.push({ original, nuevo })
  }
  return { texto, aplicados, descartados }
}

/**
 * EL VERIFICADOR DE HECHOS. El escritor metía hechos de la película que el texto no cuenta («placa del techo», «le
 * vendan los ojos»): sin imágenes para ellos, y a veces falsos. Las frases van numeradas: la que se cambia es la de
 * ese número, sin copiar nada. Lo hipotético (fiscal, juez, penas, «supongamos que…») no se mira.
 */
export async function verificarHechos (guion: string, estado: EstadoPlanLegal, ctx: Ctx): Promise<{ texto: string; cambios: Array<{ frase: string; nueva: string; anadido: string; porque: string }>; descartados: Array<{ frase: string; por: string }> }> {
  const f = estado.fuente
  const partes = guion.split(/((?<=[.!?…])\s+)/)
  const frases = partes.map((p, k) => ({ p, k })).filter(x => x.k % 2 === 0 && x.p.trim())
  const historia: string[] = []
  for (let b = 0; b <= Math.min(estado.finBloque, f.bloques.length - 1); b++) historia.push(`B${b + 1} ${f.bloques[b].texto}`)
  const r = await pedirJSON(ctx, SISTEMA_REVISOR, `TEXTO DE ORIGEN (la historia, en bloques numerados; es lo único que cuenta qué pasó):
${historia.join('\n')}

EL GUION, EN FRASES NUMERADAS:
${frases.map((x, i) => `F${i + 1} ${x.p.trim()}`).join('\n')}

El guion cuenta una historia y le aplica la ley de forma HIPOTÉTICA. Lo hipotético NO se revisa: lo que hacen o dicen el fiscal, el abogado, el juez o la policía, los delitos, las penas, «supongamos que…» y la pregunta del gancho.
Revisa SOLO lo que el guion dice que PASÓ en la historia: lo que hizo o le pasó a un personaje, un objeto, un lugar, un detalle. Busca lo AÑADIDO: algo que ningún bloque cuenta. Algo dicho con otras palabras, resumido o simplificado NO es añadido.
Para cada frase con algo añadido:
- "f": su número.
- "anadido": las palabras EXACTAS de la frase que cuentan lo añadido.
- "nueva": la frase entera sin lo añadido, con el resto igual. Si sin eso la frase no tiene sentido, cuéntalo como lo dice el texto de origen.
- "porque": qué bloque lo contradice, o que ninguno lo cuenta.
Un guion bueno no tiene nada añadido, y {"frases": []} es una respuesta correcta y frecuente.
JSON: {"frases": [{"f": 3, "anadido": "...", "nueva": "...", "porque": "..."}]}`, 2000)
  const permitido = permitidosDe(estado)
  const cambios: Array<{ frase: string; nueva: string; anadido: string; porque: string }> = [], descartados: Array<{ frase: string; por: string }> = []
  for (const x of arr(r.frases).slice(0, 8)) {
    const k = Number(String(x?.f ?? '').replace(/\D/g, '')) - 1
    const fr = frases[k]
    if (!fr) continue
    const original = fr.p.trim(), nueva = str(x?.nueva), anadido = str(x?.anadido)
    const plano = palabrasDe(original).join(' '), planoA = palabrasDe(anadido).join(' ')
    let por = ''
    if (!nueva) por = 'sin frase nueva'
    else if (!planoA || !plano.includes(planoA)) por = 'lo «añadido» no está en la frase'
    else if (palabrasDe(nueva).join(' ').includes(planoA)) por = 'la frase nueva sigue diciéndolo'
    else if (nueva.length > original.length + 20) por = 'la frase nueva es más larga: no quita, añade'
    else if (cifras(original).some(c => !cifras(nueva).includes(c))) por = 'la frase nueva pierde una cifra (una pena)'
    else if (delitosFuera(nueva, permitido).length) por = 'la frase nueva nombra un delito fuera del plan'
    if (por) { descartados.push({ frase: original, por }); continue }
    partes[fr.k] = fr.p.replace(original, () => nueva)
    cambios.push({ frase: original, nueva, anadido, porque: str(x?.porque) })
  }
  return { texto: partes.join(''), cambios, descartados }
}

/**
 * Con el guion escrito por la reescritura: el verificador de hechos (si `verificar`), la revisión por código y, si
 * falla, UNA pasada de arreglos frase por frase. Nunca empeora: si tras los arreglos hay más fallos, se quedan fuera.
 */
export async function revisarGuionLegal (o: {
  guion: string; estado: EstadoPlanLegal; version?: number; pedirIA: PedirIA; verificar?: boolean
  control?: { cancelado: boolean }; avisar?: (p: ProgresoPlanLegal) => void; plazoMs?: number; esperaReintentoMs?: number
}): Promise<{
  guion: string; borrador: string; revisionBorrador: RevisionGuionLegal; revision: RevisionGuionLegal; fallos: string[]; fallosFinales: string[]
  hechos: Awaited<ReturnType<typeof verificarHechos>>['cambios']; arreglos: ReturnType<typeof aplicarCambios>['aplicados']; avisos: string[]
}> {
  const estado = o.estado, version = o.version ?? 0
  const ctx = ctxDe(o, estado.coste)
  const borrador = String(o.guion || '').trim()
  const avisos: string[] = []
  const rev0 = revisarGuion(borrador, estado, version)
  let guion = borrador
  let hechos: Awaited<ReturnType<typeof verificarHechos>>['cambios'] = []
  if (o.verificar !== false && borrador && !ctx.parar()) {
    ctx.avisar({ fase: 'revisar', detalle: 'Comprobando que el guion no añade hechos' })
    try {
      const v = await verificarHechos(guion, estado, ctx)
      guion = v.texto; hechos = v.cambios
      if (v.descartados.length) avisos.push(`${v.descartados.length} cambio(s) del verificador de hechos no se aplicaron: ${v.descartados.map(d => d.por).join('; ')}`)
    } catch (e: any) { avisos.push('El verificador de hechos no respondió: ' + (e?.message || e)) }
  }
  let rev = revisarGuion(guion, estado, version)
  const fallos = fallosDelGuion(rev, estado)
  let arreglos: ReturnType<typeof aplicarCambios>['aplicados'] = []
  if (fallos.length && !ctx.parar()) {
    ctx.avisar({ fase: 'revisar', detalle: `Arreglando ${fallos.length} fallo(s) del guion` })
    try {
      const r = await pedirJSON(ctx, SISTEMA_REVISOR, `GUION:\n${guion}\n\nPLAN QUE DEBÍA SEGUIR:\n${textosDeVersion(estado, version).escritor}\nFALLOS QUE ENCONTRÓ CIPHER:\n- ${fallos.join('\n- ')}\n\nCorrige SOLO las frases con fallo. Para cada una copia la frase original LETRA POR LETRA tal como está en el guion y escribe la nueva. La nueva no añade delitos, penas ni hechos que no estén en el plan, y mantiene el tono.\nJSON: {"arreglos": [{"original": "...", "nuevo": "..."}]}`, 1500)
      const ap = aplicarCambios(guion, r.arreglos, cifras(estado.escenas.map(e => e.pena).join(' ')))
      const revAp = revisarGuion(ap.texto, estado, version)
      if (fallosDelGuion(revAp, estado).length > fallos.length) avisos.push('Los arreglos del revisor dejaban el guion peor: no se aplicaron.')
      else { guion = ap.texto; arreglos = ap.aplicados; rev = revAp }
      if (ap.descartados.length) avisos.push(`${ap.descartados.length} arreglo(s) descartados: ${ap.descartados.map(d => d.por).join('; ')}`)
    } catch (e: any) { avisos.push('La pasada de arreglos no respondió: ' + (e?.message || e)) }
  }
  return { guion, borrador, revisionBorrador: rev0, revision: rev, fallos, fallosFinales: fallosDelGuion(rev, estado), hechos, arreglos, avisos }
}

// ── 10 · LA PUERTA DE LA APP ──────────────────────────────────────────────────────────────────

/** Lo que llega de la pantalla se mira antes de usarlo: un estado viejo (el de actos), roto o vacío no entra. */
export function esEstadoPlanLegal (x: any): x is EstadoPlanLegal {
  return !!x && typeof x === 'object' && x.version === 2 && (x.minutos === 1 || x.minutos === 3)
    && Array.isArray(x.fuente?.bloques) && x.fuente.bloques.length > 0
    && Array.isArray(x.escenas) && x.escenas.length > 0 && x.escenas.every((e: any) => e && typeof e.delito === 'string' && Array.isArray(e.elementos))
    && Array.isArray(x.angulos) && x.angulos.length > 0 && x.angulos.every((a: any) => a && typeof a.gancho === 'string')
    && !!x.coste && typeof x.coste.llamadas === 'number' && Array.isArray(x.coste.proveedores) && Array.isArray(x.avisos)
}

/**
 * LA PUERTA DE LA REESCRITURA. Es lo único que decide si el plan legal entra en `rewrite-transcript`:
 *   · una ficha SIN la receta «legal-actos» → `usar: false`, y la reescritura sale igual que siempre, aunque llegue
 *     un plan (se ignora);
 *   · con la receta y un plan válido → los textos del plan para esa versión (su ángulo);
 *   · con la receta y sin plan, con otra duración o desde una idea → error. El bloque de la ficha habla de «los actos
 *     del plan»: sin plan el guion saldría raro, y es mejor no escribirlo.
 */
export function planParaReescritura (o: { receta: unknown; planLegal: unknown; minutos: unknown; esIdea?: boolean; version?: unknown }): {
  usar: boolean; error?: string; escritor?: string; revisor?: string; estado?: EstadoPlanLegal; version?: number
} {
  if (o.receta !== 'legal-actos') return { usar: false }
  if (o.esIdea) return { usar: false, error: 'El estilo «¿Qué pasaría legalmente si…?» necesita una historia: empieza desde un enlace o un guion pegado, no desde una idea.' }
  if (!esEstadoPlanLegal(o.planLegal)) return { usar: false, error: 'Este estilo se escribe con el plan legal de escenas, y no llegó ninguno válido. Hazlo desde Crear con IA, con un enlace o un guion pegado.' }
  const estado = o.planLegal
  if (o.minutos !== estado.minutos) return { usar: false, error: `El plan legal se hizo para ${estado.minutos} minuto${estado.minutos > 1 ? 's' : ''} y se pide otra duración: vuelve a ${estado.minutos} o rehaz el plan.` }
  const version = Math.max(0, Math.floor(Number(o.version) || 0))
  return { usar: true, ...textosDeVersion(estado, version), estado, version }
}

/** El plan se guarda en el proyecto, junto al guion que lo use, como `investigacion.json`. */
export function guardarPlanLegal (carpetaProyecto: string, estado: EstadoPlanLegal): string {
  const ruta = path.join(carpetaProyecto, 'plan-legal.json')
  fs.writeFileSync(ruta + '.tmp', JSON.stringify(estado, null, 2), 'utf8')
  fs.renameSync(ruta + '.tmp', ruta)
  return ruta
}
