/**
 * VARIAS CLAVES DE SERPER, Y SE PASA A LA SIGUIENTE CUANDO UNA SE QUEDA SIN CRÉDITOS (11-11-2026).
 *
 * John tiene tres cuentas de Serper, cada una con su clave: «apenas se acaben los créditos de una cuenta,
 * usa la otra, y luego la otra». Medido ese día: la búsqueda web de imágenes se había quedado parada porque
 * la única clave respondía `400 {"message":"Not enough credits"}`, y además en el `.env` las tres claves
 * estaban con el MISMO nombre, así que solo valía una.
 *
 * En el `.env`, como las de Gemini (`gemini-claves.ts`):
 *     SERPER_API_KEY=...
 *     SERPER_API_KEY_2=...
 *     SERPER_API_KEY_3=...
 * o `SERPER_API_KEYS` con varias separadas por comas. El orden es el de preferencia.
 *
 * QUÉ CUENTA COMO «SIN CRÉDITOS»: el 400 que dice «credits», un 402, y también un 401/403 (clave mala o
 * cuenta cerrada: tampoco va a funcionar a la siguiente). Esa clave se aparta durante una hora y se prueba
 * la siguiente CON LA MISMA BÚSQUEDA, así que quien llama ni se entera. Pasada la hora se vuelve a probar:
 * si John recargó esa cuenta, vuelve a usarse sola.
 *
 * Lo que NO aparta una clave: un fallo de red o un 5xx (Serper caído) o un 429 (demasiado deprisa): con
 * otra clave pasaría lo mismo, así que se devuelve tal cual y quien llama decide (pasar a Brave).
 */

/** Las claves, en orden y sin repetir. `SERPER_API_KEY_2`, `_3`… hasta el primer hueco, como Gemini. */
export function clavesSerper (entorno: Record<string, string | undefined> = process.env): string[] {
  const crudas: string[] = []
  if (entorno.SERPER_API_KEY) crudas.push(entorno.SERPER_API_KEY)
  for (let i = 2; i < 50; i++) {
    const v = entorno['SERPER_API_KEY_' + i]
    if (!v) break
    crudas.push(v)
  }
  for (const v of String(entorno.SERPER_API_KEYS || '').split(',')) crudas.push(v)
  const vistas = new Set<string>()
  return crudas.map(v => String(v).trim().replace(/^["']|["']$/g, '')).filter(v => v && !vistas.has(v) && !!vistas.add(v))
}

/** Cuánto se aparta una clave sin créditos antes de volver a probarla. */
export const PAUSA_SIN_CREDITOS_MS = 60 * 60 * 1000
const apartadas = new Map<string, number>()

/** Solo para las pruebas: olvidar qué claves estaban apartadas. */
export function olvidarClavesApartadas (): void { apartadas.clear() }

export function sinCreditos (estado: number, cuerpo: string): boolean {
  if (estado === 402 || estado === 401 || estado === 403) return true
  return estado === 400 && /credit/i.test(cuerpo)
}

/**
 * Hace la petición con la primera clave que no esté apartada; si responde «sin créditos», aparta esa clave
 * y repite con la siguiente. Devuelve la respuesta buena, la última respuesta de error que no es de créditos,
 * o `null` si no queda ninguna clave (todas sin créditos) o la red falló.
 */
export async function conClaveSerper (
  claves: readonly string[],
  pedir: (clave: string) => Promise<Response>,
  o: { avisar?: (m: string) => void; ahora?: () => number } = {},
): Promise<Response | null> {
  const ahora = o.ahora || Date.now
  const vivas = claves.filter(c => (apartadas.get(c) ?? 0) <= ahora())
  if (!vivas.length) { if (claves.length) o.avisar?.('Serper: las ' + claves.length + ' claves están sin créditos'); return null }
  for (const clave of vivas) {
    const n = claves.indexOf(clave) + 1
    let r: Response
    try { r = await pedir(clave) } catch { return null }
    if (r.ok) return r
    const cuerpo = await r.clone().text().catch(() => '')
    if (!sinCreditos(r.status, cuerpo)) return r
    apartadas.set(clave, ahora() + PAUSA_SIN_CREDITOS_MS)
    const siguiente = vivas[vivas.indexOf(clave) + 1]
    o.avisar?.(`Serper: la clave ${n} de ${claves.length} se quedó sin créditos (${r.status})` +
      (siguiente ? `; se pasa a la ${claves.indexOf(siguiente) + 1}` : '; no quedan más'))
  }
  return null
}
