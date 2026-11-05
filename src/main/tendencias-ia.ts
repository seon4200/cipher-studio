/**
 * LO QUE EL PANEL DE TENDENCIAS LE PIDE A DEEPSEEK · clasificar, escribir el ángulo de un video,
 * redactar un titular para hacer la imagen, y mirar una imagen de referencia.
 *
 * Todo devuelve JSON y todo se GUARDA en userData/tendencias (cache): lo que ya se pagó una vez
 * no se vuelve a pagar al reabrir el panel. Cada llamada anota tokens y coste estimado en
 * gasto.jsonl para poder cuadrar con el saldo.
 *
 * La llamada de red se recibe como parámetro (`pedir`) para poder probarlo entero sin red.
 */
import fs from 'fs'
import path from 'path'

export const MODELO_TEXTO = 'deepseek-v4-pro'
export const MODELO_VISION = 'deepseek-flash'
// USD por token, medidos contra el saldo (ver la memoria «Costes de 100 imágenes al día").
const TARIFA: Record<string, number> = { 'deepseek-v4-pro': 0.056 / 1e6, 'deepseek-flash': 1.32 / 1e6 }

export const CATEGORIAS = ['ciencia', 'salud', 'biología', 'cultura general', 'psicología', 'filosofía', 'religión',
  'emprendimiento', 'negocios', 'sociales', 'legales', 'chismes'] as const
export type Categoria = typeof CATEGORIAS[number]
/** La página donde se sube cada categoría (decisión de John del 4-11-2026). */
export const PAGINA_DE: Record<Categoria, string> = {
  'ciencia': 'Seria', 'salud': 'Seria', 'biología': 'Seria', 'cultura general': 'Seria', 'legales': 'Seria',
  'emprendimiento': 'Emprende', 'negocios': 'Emprende',
  'psicología': 'Mente y espíritu', 'filosofía': 'Mente y espíritu', 'religión': 'Mente y espíritu',
  'sociales': 'Social', 'chismes': 'Chismes'
}
export const PAGINAS = ['Seria', 'Emprende', 'Mente y espíritu', 'Social', 'Chismes'] as const
/** Nunca se aprueban solas: las revisa John siempre. */
export const DE_RIESGO = new Set<string>(['chismes', 'religión', 'legales'])

export type Mensaje = { role: 'system' | 'user'; content: any }
export type Pedir = (cuerpo: any) => Promise<{ status: number; json: any }>

export function pedirDeepSeek (apiKey: string | undefined, fetcher: typeof fetch = fetch): Pedir {
  return async (cuerpo) => {
    if (!apiKey) throw new Error('Falta DEEPSEEK_API_KEY en el .env de CIPHER')
    const r = await fetcher('https://api.deepseek.com/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
      body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(120_000)
    })
    return { status: r.status, json: await r.json().catch(() => ({})) }
  }
}

/**
 * EL MISMO RESPALDO QUE LA REESCRITURA: si DeepSeek falla por clave, saldo, cuota o caída
 * (401, 402, 429, 5xx o sin red), se le pide lo mismo a Gemini. Medido el 5-11-2026: la clave de
 * DeepSeek del .env de CIPHER daba 401 y el panel se quedaba sin clasificar ni réplicas.
 * Gemini recibe el mismo mensaje traducido (texto e imágenes en línea) y pide JSON.
 */
export const MODELO_GEMINI = 'gemini-3-flash-preview'
const FALLOS_QUE_PASAN_A_GEMINI = (s: number) => s === 0 || s === 401 || s === 402 || s === 429 || s >= 500

export function cuerpoParaGemini (cuerpo: any): any {
  const sistema = (cuerpo.messages || []).filter((m: Mensaje) => m.role === 'system').map((m: Mensaje) => String(m.content)).join('\n\n')
  const partes: any[] = []
  for (const m of (cuerpo.messages || []).filter((x: Mensaje) => x.role !== 'system')) {
    const lista = Array.isArray(m.content) ? m.content : [{ type: 'text', text: String(m.content) }]
    for (const p of lista) {
      if (p.type === 'text') partes.push({ text: p.text })
      else if (p.type === 'image_url') {
        const d = /^data:([^;]+);base64,(.+)$/.exec(String(p.image_url?.url || ''))
        if (d) partes.push({ inline_data: { mime_type: d[1], data: d[2] } })
      }
    }
  }
  return {
    ...(sistema ? { systemInstruction: { parts: [{ text: sistema }] } } : {}),
    contents: [{ role: 'user', parts: partes }],
    generationConfig: { temperature: cuerpo.temperature ?? 0.3, maxOutputTokens: 8192, responseMimeType: 'application/json' }
  }
}

/** Las claves de Gemini del .env: GEMINI_API_KEY y GEMINI_API_KEY_2 … _9, en ese orden. */
export function clavesGemini (env: Record<string, string | undefined> = process.env): string[] {
  return ['GEMINI_API_KEY', ...Array.from({ length: 8 }, (_, i) => 'GEMINI_API_KEY_' + (i + 2))].map(k => env[k]).filter((v): v is string => !!v)
}

export function pedirConRespaldo (deepseekKey: string | undefined, geminiKeys: string[] | string | undefined, fetcher: typeof fetch = fetch,
  esperar: (ms: number) => Promise<void> = ms => new Promise(r => setTimeout(r, ms))): Pedir {
  const ds = pedirDeepSeek(deepseekKey, fetcher)
  const claves = (Array.isArray(geminiKeys) ? geminiKeys : geminiKeys ? [geminiKeys] : []).filter(Boolean)
  return async (cuerpo) => {
    let r: { status: number; json: any }
    try { r = deepseekKey ? await ds(cuerpo) : { status: 401, json: { error: 'sin clave' } } } catch (e: any) { r = { status: 0, json: { error: e?.message } } }
    if (r.status === 200 || !claves.length || !FALLOS_QUE_PASAN_A_GEMINI(r.status)) return r
    // Gemini saturado (503) se reintenta con espera; una clave sin cuota (429) pasa a la siguiente.
    let ultimo: { status: number; j: any } = { status: 0, j: {} }
    let k = 0
    for (let intento = 0; intento < Math.max(3, claves.length) && k < claves.length; intento++) {
      const g = await fetcher('https://generativelanguage.googleapis.com/v1beta/models/' + MODELO_GEMINI + ':generateContent?key=' + encodeURIComponent(claves[k]), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpoParaGemini(cuerpo)), signal: AbortSignal.timeout(150_000)
      }).catch((e: any) => ({ status: 0, json: async () => ({ error: e?.message }) } as any))
      const j: any = await g.json().catch(() => ({}))
      ultimo = { status: g.status || 0, j }
      const texto = (j?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('')
      if (g.status === 200 && texto) {
        const u = j?.usageMetadata || {}
        return { status: 200, json: { proveedor: 'gemini', respaldoDe: r.status, intentos: intento + 1, choices: [{ message: { content: texto } }],
          usage: { prompt_tokens: u.promptTokenCount ?? null, completion_tokens: u.candidatesTokenCount ?? null, total_tokens: null } } }
      }
      if (g.status === 429 || g.status === 401 || g.status === 403) { k++; continue }
      if (g.status === 503 || g.status === 500 || g.status === 0) { await esperar(2000 * (intento + 1)); continue }
      break
    }
    return { status: ultimo.status, json: { proveedor: 'gemini', respaldoDe: r.status, error: ultimo.j?.error, choices: [] } }
  }
}

/** Saca el primer objeto JSON de una respuesta, aunque venga con ```json o texto alrededor. */
export function jsonDe (texto: string): any {
  const t = String(texto || '').replace(/```json|```/g, '').trim()
  try { return JSON.parse(t) } catch (e) { /* sigue */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}')
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)) } catch (e) { /* nada */ } }
  return null
}

export async function pedirJson (pedir: Pedir, userData: string, para: string, modelo: string, mensajes: Mensaje[], maxTokens = 1500, reintento = false): Promise<any> {
  const { status, json } = await pedir({ model: modelo, messages: mensajes, temperature: 0.3, max_tokens: maxTokens, stream: false,
    thinking: { type: 'disabled' }, response_format: { type: 'json_object' } })
  const u = json && json.usage ? json.usage : {}
  const porGemini = json && json.proveedor === 'gemini'
  anotarGasto(userData, { para, modelo: porGemini ? MODELO_GEMINI : modelo, proveedor: porGemini ? 'gemini' : 'deepseek',
    ...(porGemini ? { respaldoDe: json.respaldoDe } : {}), status, entrada: u.prompt_tokens ?? null, salida: u.completion_tokens ?? null,
    usd: !porGemini && u.total_tokens ? +(u.total_tokens * (TARIFA[modelo] ?? 0)).toFixed(6) : null })
  if (status === 402) throw new Error('DeepSeek se quedó sin saldo (402) y no hay respaldo de Gemini. Recarga en platform.deepseek.com')
  if (status === 401) throw new Error('La clave de DeepSeek de CIPHER no es válida (401) y no hay respaldo de Gemini. Revisa DEEPSEEK_API_KEY en el .env')
  if (status !== 200) throw new Error((porGemini ? 'Gemini (respaldo)' : 'DeepSeek') + ' respondió ' + status + ': ' + JSON.stringify(json?.error || json).slice(0, 160))
  const v = jsonDe(json?.choices?.[0]?.message?.content || '')
  if (v) return v
  // UNA RESPUESTA CORTADA SE PIDE OTRA VEZ, UNA SOLA. Medido el 5-11-2026: Gemini devolvió un JSON a
  // medias (se le acabaron los tokens pensando) en 1 de 4 casillas de una réplica.
  if (!reintento) return pedirJson(pedir, userData, para, modelo, mensajes, maxTokens, true)
  throw new Error((porGemini ? 'Gemini (respaldo)' : 'DeepSeek') + ' devolvió algo que no es JSON, dos veces')
}

export function anotarGasto (userData: string, fila: Record<string, any>): void {
  try {
    const f = path.join(userData, 'tendencias', 'gasto.jsonl')
    fs.mkdirSync(path.dirname(f), { recursive: true })
    fs.appendFileSync(f, JSON.stringify({ hora: new Date().toISOString(), ...fila }) + '\n')
  } catch (e) { /* el registro no puede tumbar la llamada */ }
}

// ── CACHE en un JSON por tipo ────────────────────────────────────────────────────────────
export function leerCache (userData: string, nombre: string): Record<string, any> {
  try { const v = JSON.parse(fs.readFileSync(path.join(userData, 'tendencias', nombre + '.json'), 'utf8')); return v && typeof v === 'object' ? v : {} }
  catch (e) { return {} }
}
export function guardarCache (userData: string, nombre: string, datos: Record<string, any>): void {
  const f = path.join(userData, 'tendencias', nombre + '.json')
  fs.mkdirSync(path.dirname(f), { recursive: true })
  fs.writeFileSync(f + '.tmp', JSON.stringify(datos, null, 1), 'utf8')
  fs.renameSync(f + '.tmp', f)
}

// ── 1 · CLASIFICAR ───────────────────────────────────────────────────────────────────────
export function categoriaValida (c: any): Categoria | null {
  const t = String(c || '').trim().toLowerCase()
  return (CATEGORIAS as readonly string[]).includes(t) ? t as Categoria : null
}

/**
 * Clasifica las piezas que aún no tienen categoría, de 40 en 40, y las guarda en la cache.
 * Cuando el motor de Noticias guarde su propia categoría, esa manda y esto ya no se llama.
 */
export async function clasificar (pedir: Pedir, userData: string, piezas: Array<{ clave: string; gancho: string; resto: string }>): Promise<Record<string, Categoria>> {
  const cache = leerCache(userData, 'categorias')
  const faltan = piezas.filter(p => !categoriaValida(cache[p.clave]))
  for (let i = 0; i < faltan.length; i += 40) {
    const lote = faltan.slice(i, i + 40)
    const v = await pedirJson(pedir, userData, 'clasificar', MODELO_TEXTO, [
      { role: 'system', content: 'Clasificas titulares de noticias para páginas de redes. Categorías posibles (usa EXACTAMENTE una de estas palabras): ' + CATEGORIAS.join(', ') +
        '. «chismes» es farándula y famosos; «legales» es leyes, juicios y política; «sociales» es sociedad, educación, encuestas. Devuelve JSON {"c": {"<n>": "<categoría>"}}.' },
      { role: 'user', content: lote.map((p, k) => k + ': ' + p.gancho + ' ' + p.resto).join('\n') }
    ], 1200)
    lote.forEach((p, k) => { const c = categoriaValida(v?.c?.[String(k)]); if (c) cache[p.clave] = c })
    guardarCache(userData, 'categorias', cache)
  }
  const salida: Record<string, Categoria> = {}
  for (const p of piezas) { const c = categoriaValida(cache[p.clave]); if (c) salida[p.clave] = c }
  return salida
}

// ── 2 · EL ÁNGULO DE UNA IDEA, Y SU TITULAR PARA HACER LA IMAGEN ─────────────────────────
export type Angulo = { angulo: string; gancho: string; resto: string; porque: string }

export async function escribirAngulo (pedir: Pedir, userData: string, clave: string, idea: { titulo: string; texto: string; medios: number }): Promise<Angulo> {
  const cache = leerCache(userData, 'angulos')
  if (cache[clave] && cache[clave].angulo) return cache[clave]
  const v = await pedirJson(pedir, userData, 'angulo', MODELO_TEXTO, [
    { role: 'system', content: 'Eres el editor de una página de videos cortos en español para audiencia latina (México). Voz: engancha, entretiene e informa, con la verdad. ' +
      'Usa SOLO hechos del texto. Devuelve JSON {"angulo": "una frase: de qué iría el video y por qué alguien se quedaría a verlo", ' +
      '"gancho": "2 a 6 palabras con su signo final", "resto": "una frase de 12 a 24 palabras que empieza con mayúscula y completa el gancho", ' +
      '"porque": "una línea: por qué esto puede interesar hoy"}. Nada sexual, nada que denigre a nadie, sin violencia explícita.' },
    { role: 'user', content: 'TÍTULO: ' + idea.titulo + '\nMEDIOS QUE LO CUBREN: ' + idea.medios + '\nTEXTO:\n' + String(idea.texto || '').slice(0, 6000) }
  ], 700)
  const a: Angulo = { angulo: String(v.angulo || '').trim(), gancho: String(v.gancho || '').trim(), resto: String(v.resto || '').trim(), porque: String(v.porque || '').trim() }
  if (!a.angulo || !a.gancho || !a.resto) throw new Error('DeepSeek no devolvió el ángulo completo')
  // El punto suelto, evitado en origen: el gancho cierra con su signo y el resto va en mayúscula.
  if (!/[.!?…]$/.test(a.gancho)) a.gancho += '.'
  a.resto = a.resto.charAt(0).toUpperCase() + a.resto.slice(1)
  cache[clave] = a
  guardarCache(userData, 'angulos', cache)
  return a
}
