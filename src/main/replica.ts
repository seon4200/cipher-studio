/**
 * RÉPLICA DE REFERENCIA · John sube algo que funcionó; CIPHER entiende la idea y hace una versión
 * PROPIA con fotos nuevas. Es lo que se hizo a mano el 4-11-2026 con el meme de «Evangélicos cuando».
 *
 *   1 · analizar  → DeepSeek mira la referencia: formato, idea, textos, casillas y riesgos.
 *   2 · fotos     → por cada casilla, busca en las fuentes de siempre (web, Wikimedia, Pexels…)
 *                   y DeepSeek elige mirando la referencia AL LADO, para que no sea la misma foto.
 *   3 · componer  → lo hace la PANTALLA con canvas (sin Python ni librerías nuevas) y la guarda
 *                   aquí con `guardar`.
 *
 * Las reglas que no se negocian (de John, y de lo que salió mal ese día): nunca una foto del
 * original, nunca su marca de agua, nunca caras reconocibles de víctimas reales como remate, y lo
 * que critica a un grupo se suaviza a una postura («Algunos…»). Religión, guerra y política salen
 * siempre marcadas para revisión.
 */
import fs from 'fs'
import path from 'path'
import { createHash } from 'crypto'
import { MODELO_VISION, pedirJson, type Pedir } from './tendencias-ia'
import { buscarEnFuentes, type CandidatoImagen, type FuenteImagen } from './visuals/fuentes-imagen'

export const FORMATOS = ['meme-2x2', 'foto-texto'] as const
export type Formato = typeof FORMATOS[number]
export type Casilla = { lugar: string; muestra: string; consulta: string; rotulo: string | null; personas: boolean }
export type Analisis = {
  formato: Formato; idea: string; tono: string; titulo: string; casillas: Casilla[]
  cambiar: string[]; riesgo: string[]; textosOriginales: string[]
}
export type Foto = { dataUrl: string; fuente: string; autor: string | null; pagina: string | null; licencia: string | null; licenciaConocida: boolean; motivo: string }

const LUGARES: Record<Formato, string[]> = { 'meme-2x2': ['arriba-izquierda', 'arriba-derecha', 'abajo-izquierda', 'abajo-derecha'], 'foto-texto': ['principal'] }

export const INSTRUCCION_ANALISIS = `Miras una imagen de REFERENCIA (un meme o una publicación que funcionó) para hacer una versión PROPIA con fotos nuevas.
Devuelve JSON:
{"formato": "meme-2x2" si son 4 viñetas en cuadrícula con título arriba, o "foto-texto" si es una foto con texto encima o debajo,
 "idea": "la idea o el chiste en una frase",
 "tono": "sátira | informativo | humor | emotivo | otro",
 "titulo": "el texto de arriba para la versión nueva (si critica a un grupo entero, conviértelo en una postura: «Algunos …»)",
 "textosOriginales": ["todos los textos que se leen en la referencia, literales"],
 "casillas": [{"lugar": "arriba-izquierda|arriba-derecha|abajo-izquierda|abajo-derecha|principal",
               "muestra": "qué debe verse en la foto NUEVA, en español",
               "consulta": "búsqueda en INGLÉS para encontrar esa foto",
               "rotulo": "texto encima de esa viñeta o null",
               "personas": true si la foto nueva debería llevar personas}],
 "cambiar": ["lo que NO puede pasar a la versión nueva: marcas de agua, logos de canales, víctimas reales reconocibles, fotos con derechos claros"],
 "riesgo": ["religión", "guerra", "política", "salud", "menores", ... los temas sensibles que toca]}
Reglas para las casillas nuevas: si la referencia usa víctimas reales (guerra, desastre, delito) como remate, la foto nueva muestra la situación SIN caras reconocibles (de espaldas, de lejos, o el lugar vacío). Nada sexual, nada que denigre.`

export function analisisValido (v: any): Analisis {
  const formato: Formato = (FORMATOS as readonly string[]).includes(v?.formato) ? v.formato : 'foto-texto'
  const lugares = LUGARES[formato]
  const casillas: Casilla[] = (Array.isArray(v?.casillas) ? v.casillas : []).map((c: any, i: number) => ({
    lugar: lugares.includes(c?.lugar) ? c.lugar : lugares[i] || lugares[0],
    muestra: String(c?.muestra || '').trim(), consulta: String(c?.consulta || '').trim(),
    rotulo: c?.rotulo ? String(c.rotulo).trim() : null, personas: !!c?.personas
  })).filter((c: Casilla) => c.consulta)
  // Una casilla por lugar, en el orden del formato.
  const porLugar = lugares.map(l => casillas.find(c => c.lugar === l)).filter(Boolean) as Casilla[]
  if (porLugar.length !== lugares.length) throw new Error(`La referencia no se entendió bien: esperaba ${lugares.length} casilla(s) y salieron ${porLugar.length}`)
  return {
    formato, casillas: porLugar, idea: String(v?.idea || ''), tono: String(v?.tono || ''), titulo: String(v?.titulo || '').trim(),
    cambiar: Array.isArray(v?.cambiar) ? v.cambiar.map(String) : [], riesgo: Array.isArray(v?.riesgo) ? v.riesgo.map(String) : [],
    textosOriginales: Array.isArray(v?.textosOriginales) ? v.textosOriginales.map(String) : []
  }
}

export async function analizar (pedir: Pedir, userData: string, referenciaDataUrl: string): Promise<Analisis> {
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(referenciaDataUrl)) throw new Error('La referencia tiene que ser una imagen JPG, PNG o WEBP')
  const v = await pedirJson(pedir, userData, 'replica-analizar', MODELO_VISION, [{ role: 'user', content: [
    { type: 'text', text: INSTRUCCION_ANALISIS },
    { type: 'image_url', image_url: { url: referenciaDataUrl } }
  ] }], 1500)
  return analisisValido(v)
}

/** Baja una imagen como data URL (para que la vea DeepSeek y la pinte el canvas sin «tainted»). */
export async function aDataUrl (url: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const r = await fetcher(url, { signal: AbortSignal.timeout(15_000), headers: { 'User-Agent': 'Mozilla/5.0 CIPHER Studio' } })
    const tipo = (r.headers.get('content-type') || '').split(';')[0]
    if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(tipo)) return null
    const b = Buffer.from(await r.arrayBuffer())
    if (b.length < 8000 || b.length > 12 * 1024 * 1024) return null
    return 'data:' + tipo + ';base64,' + b.toString('base64')
  } catch (e) { return null }
}

/**
 * Busca y elige las DOS mejores fotos de una casilla (la A y la B). DeepSeek ve la referencia
 * primero: así puede decir «esta es la misma foto» y descartarla. Si con la búsqueda exacta no
 * sirve ninguna, se prueba una segunda, más corta (3 palabras) y con Openverse además.
 */
export async function fotosPara (pedir: Pedir, userData: string, casilla: Casilla, referenciaDataUrl: string,
  o: { fuentes?: FuenteImagen[]; fetcher?: typeof fetch; buscar?: typeof buscarEnFuentes } = {}): Promise<Foto[]> {
  const fuentes: FuenteImagen[] = o.fuentes || ['web', 'wikimedia', 'pexels', 'pixabay']
  const buscar = o.buscar || buscarEnFuentes
  const simple = casilla.consulta.split(/\s+/).slice(0, 3).join(' ')
  const intentos: Array<[string, FuenteImagen[]]> = [[casilla.consulta, fuentes]]
  if (simple && simple !== casilla.consulta) intentos.push([simple, [...fuentes, 'openverse']])
  const vistos = new Set<string>()
  let motivo = 'No encontré fotos para «' + casilla.muestra + '» (' + casilla.consulta + ')'
  for (const [q, fs] of intentos) {
    const cands = (await buscar(q, fs, { limite: 8, fetcher: o.fetcher })).filter(c => (c.width || 0) === 0 || (c.width >= 400 && c.height >= 300))
    const bajadas: Array<{ c: CandidatoImagen; mini: string }> = []
    for (const c of cands) {
      if (bajadas.length >= 6) break
      const id = createHash('sha1').update(c.url).digest('hex')
      if (vistos.has(id)) continue
      vistos.add(id)
      const mini = await aDataUrl(c.miniatura || c.url, o.fetcher)
      if (mini) bajadas.push({ c, mini })
    }
    if (!bajadas.length) continue
    const v = await pedirJson(pedir, userData, 'replica-elegir', MODELO_VISION, [{ role: 'user', content: [
      { type: 'text', text: `La PRIMERA imagen es la REFERENCIA (no se puede usar). Las siguientes son candidatas numeradas desde 0.
Busco: ${casilla.muestra}. ${casilla.personas ? 'Puede llevar personas, pero si es un tema de guerra, desastre o delito, SIN caras reconocibles.' : 'Mejor sin personas reconocibles.'}
Descarta: la MISMA foto que la referencia o un recorte suyo, marcas de agua visibles, logos de canales, texto grande encima, ilustraciones, capturas, collages, contenido sexual o violencia explícita.
Devuelve JSON {"orden": [los números de las que sirven, de mejor a peor, máximo 2], "motivos": {"<n>": "por qué sirve"}}. Si ninguna sirve, "orden": [].` },
      { type: 'image_url', image_url: { url: referenciaDataUrl } },
      ...bajadas.map(b => ({ type: 'image_url', image_url: { url: b.mini } }))
    ] }], 500)
    const orden: number[] = (Array.isArray(v?.orden) ? v.orden : []).map(Number).filter((n: number) => Number.isInteger(n) && n >= 0 && n < bajadas.length)
    if (!orden.length) { motivo = 'Ninguna foto sirvió para «' + casilla.muestra + '»: prueba a cambiar la búsqueda'; continue }
    const salida: Foto[] = []
    for (const n of orden.slice(0, 2)) {
      const { c, mini } = bajadas[n]
      const grande = (c.url && c.url !== c.miniatura ? await aDataUrl(c.url, o.fetcher) : null) || mini
      salida.push({ dataUrl: grande, fuente: c.fuente, autor: c.autor || null, pagina: c.pagina || null, licencia: c.licencia || null,
        licenciaConocida: !!c.licenciaConocida, motivo: String(v?.motivos?.[String(n)] || '') })
    }
    return salida
  }
  throw new Error(motivo)
}

// ── GUARDAR Y LISTAR LO QUE YA SE HIZO ───────────────────────────────────────────────────
export function carpetaReplicas (userData: string): string { return path.join(userData, 'tendencias', 'replicas') }

export function guardar (userData: string, d: { id?: string; variante: string; jpgDataUrl: string; meta: any }): { id: string; fichero: string } {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(d.jpgDataUrl || ''))
  if (!m) throw new Error('La réplica tiene que llegar como JPG')
  if (!/^[A-Z]$/.test(String(d.variante))) throw new Error('Variante no válida')
  const id = d.id && /^[a-z0-9-]{6,40}$/.test(d.id) ? d.id : 'rep-' + Date.now().toString(36)
  const dir = path.join(carpetaReplicas(userData), id)
  fs.mkdirSync(dir, { recursive: true })
  const fichero = path.join(dir, 'version-' + d.variante + '.jpg')
  fs.writeFileSync(fichero, Buffer.from(m[1], 'base64'))
  const metaF = path.join(dir, 'meta.json')
  let meta: any = {}
  try { meta = JSON.parse(fs.readFileSync(metaF, 'utf8')) } catch (e) { /* nueva */ }
  meta = { ...meta, ...d.meta, id, actualizada: new Date().toISOString(), variantes: { ...(meta.variantes || {}), [d.variante]: path.basename(fichero) } }
  fs.writeFileSync(metaF, JSON.stringify(meta, null, 1), 'utf8')
  return { id, fichero }
}

export function listar (userData: string): any[] {
  const raiz = carpetaReplicas(userData)
  if (!fs.existsSync(raiz)) return []
  return fs.readdirSync(raiz).flatMap(id => {
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(raiz, id, 'meta.json'), 'utf8'))
      const variantes = Object.entries(meta.variantes || {}).map(([v, f]) => ({ variante: v, fichero: path.join(raiz, id, String(f)) }))
        .filter(x => fs.existsSync(x.fichero))
      return variantes.length ? [{ ...meta, id, variantes }] : []
    } catch (e) { return [] }
  }).sort((a, b) => String(b.actualizada).localeCompare(String(a.actualizada)))
}
