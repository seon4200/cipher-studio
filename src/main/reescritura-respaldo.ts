/**
 * EL RESPALDO DE LA REESCRITURA · cuando DeepSeek no puede, el guion sigue.
 *
 * POR QUE EXISTE. El 03-11-2026 la cuenta de DeepSeek se quedo sin saldo y la reescritura
 * del guion se paro en seco: `402 Insufficient Balance`, y con ella el video entero. No
 * habia nada roto en el codigo -- simplemente esa fase llamaba a UN proveedor y, si ese
 * decia que no, no habia segunda puerta.
 *
 * QUE SE CONSIDERA MOTIVO PARA CAMBIAR DE PUERTA, Y QUE NO. Solo los fallos que NO mejoran
 * reintentando con el mismo proveedor:
 *
 *   402  sin saldo          · 429  cuota agotada     · 5xx  el servicio esta caido
 *
 * Un 400 NO entra: significa que la peticion esta mal hecha, y mandarsela a otro modelo
 * solo cambia quien la rechaza. Un 401 tampoco: la clave es mala y hay que arreglarla, no
 * taparla -- si se cayera a Gemini en silencio, una clave caducada podria pasar semanas sin
 * que nadie se entere y pagando en el sitio equivocado.
 *
 * DEEPSEEK SIGUE SIENDO EL PRINCIPAL. Esto no cambia de modelo: solo evita que un saldo
 * agotado pueda tumbar un video a mitad. En cuanto DeepSeek vuelve, vuelve solo.
 */

/**
 * LOS MODELOS DE RESPALDO, EN ORDEN DE PREFERENCIA.
 *
 * No es uno solo, y eso lo decidio una medicion del 03-11-2026 contra la cuenta real:
 *
 *   gemini-2.5-pro          404 · «no longer available to new users»
 *   gemini-2.5-flash        404 · lo mismo
 *   gemini-3.1-pro-preview  429 · existe, pero esa clave no tenia cuota
 *   gemini-3-flash-preview  200 · respondio
 *
 * Google retira modelos sin avisar, asi que fijar uno es dejar el respaldo a merced de una
 * fecha. Se prueban en orden y se pasa al siguiente con la MISMA clave ante un 404 --el
 * modelo ya no esta-- y ante un 429 que no sea del ultimo: ver `pasaAlSiguienteModelo`.
 *
 * El pro va primero a proposito: el guion es la pieza de la que cuelga todo el video.
 */
export const MODELOS_RESPALDO = ['gemini-3.1-pro-preview', 'gemini-3-flash-preview'] as const

/**
 * SI UN FALLO DE GEMINI PASA AL SIGUIENTE MODELO, CON LA MISMA CLAVE.
 *   · 404: ese modelo ya no esta.
 *   · 429 en un modelo que no es el ultimo. MEDIDO el 07-11-2026 clave por clave: las 4 claves
 *     validas dan 429 en gemini-3.1-pro-preview y 200 en gemini-3-flash-preview. La cuota es
 *     POR MODELO, no por clave. Antes un 429 del pro hacia rotar la clave y nunca se probaba el
 *     flash, asi que con DeepSeek caido Cipher no escribia nada.
 * El 429 del ultimo modelo SI sale fuera: entonces es la clave la que no puede, y de eso se
 * encarga la rotacion de las nueve.
 */
export function pasaAlSiguienteModelo (status: number, modelo: string): boolean {
  if (status === 404) return true
  return status === 429 && modelo !== MODELOS_RESPALDO[MODELOS_RESPALDO.length - 1]
}

/** El primero de la lista, para los mensajes. */
export const MODELO_RESPALDO = MODELOS_RESPALDO[0]

/**
 * Si este fallo justifica cambiar de proveedor.
 * Lo que se le pasa es el codigo HTTP; 0 o negativo significa que ni se pudo llegar.
 */
export function tocaRespaldo (status: number): boolean {
  if (status === 402) return true          // sin saldo
  if (status === 429) return true          // cuota agotada
  if (status >= 500 && status <= 599) return true   // el servicio esta caido
  return false
}

/** Para que el registro diga POR QUE se cambio de puerta, y no solo que se cambio. */
export function motivoDe (status: number): string {
  if (status === 402) return 'DeepSeek sin saldo'
  if (status === 429) return 'DeepSeek sin cuota'
  if (status >= 500) return `DeepSeek caido (${status})`
  return `DeepSeek ${status}`
}

/**
 * LO QUE GEMINI PIENSA SALE DEL MISMO TOPE QUE LO QUE ESCRIBE. MEDIDO el 07-11-2026 con el
 * flash y el plan de actos de *La Mascara* (tope 6000): penso 4.884 tokens, escribio 1.112 y la
 * respuesta salio cortada; en otra vuelta penso 5.760 y escribio 236. Con `thinkingLevel: 'low'`
 * penso 0, escribio 2.159 y salio entera en 10 s. Ademas se le deja un margen para pensar, para
 * que `maxTokens` siga siendo lo que se puede ESCRIBIR, como en DeepSeek.
 */
export const MARGEN_PENSAR = 2048

/** El cuerpo de una peticion a Gemini, con el papel de sistema donde Gemini lo espera. */
export function cuerpoGemini (sistema: string, prompt: string, maxTokens: number) {
  return {
    // Gemini no tiene un turno `system` como DeepSeek: va en su propio campo.
    systemInstruction: { parts: [{ text: sistema }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: maxTokens + MARGEN_PENSAR, thinkingConfig: { thinkingLevel: 'low' } }
  }
}

/**
 * UN 503 DE GEMINI («mucha demanda») SE PASA ESPERANDO. MEDIDO el 07-11-2026: con un prompt
 * largo (la transcripcion de 44 minutos) dio 503, 503 y a los 40 s respondio; las llamadas
 * cortas, mientras, respondian. Ni es la clave ni el modelo, asi que no se rota: se espera y se
 * repite la misma peticion. Cualquier otra respuesta sale tal cual.
 */
export const ESPERAS_503_MS = [20000, 40000]
export async function conReintento503<T extends { status: number }> (pedir: () => Promise<T>, o: {
  esperas?: number[]; dormir?: (ms: number) => Promise<void>; avisar?: (m: string) => void
} = {}): Promise<T> {
  const dormir = o.dormir || ((ms: number) => new Promise<void>(ok => setTimeout(ok, ms)))
  let r = await pedir()
  for (const ms of o.esperas || ESPERAS_503_MS) {
    if (r.status !== 503) break
    try { o.avisar && o.avisar(`Gemini con mucha demanda (503): se reintenta en ${Math.round(ms / 1000)} s`) } catch (e) {}
    await dormir(ms)
    r = await pedir()
  }
  return r
}

/** El texto que trae una respuesta de Gemini, o cadena vacia si no trae ninguno. */
export function textoDeGemini (data: any): string {
  const partes = data?.candidates?.[0]?.content?.parts
  if (!Array.isArray(partes)) return ''
  return partes.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('').trim()
}

export type ResultadoReescritura = {
  success: boolean
  data?: string
  error?: string
  /** Quien lo escribio al final. La interfaz lo necesita para poder decirlo. */
  proveedor?: 'deepseek' | 'gemini'
  /** Por que se cambio de puerta, si se cambio. */
  motivoRespaldo?: string
}

/**
 * Pide el guion a DeepSeek y, solo si el fallo es de los que no mejoran reintentando,
 * se lo pide a Gemini.
 *
 * Las dos llamadas se reciben como parametros para que esta decision se pueda probar
 * entera sin tocar la red ni gastar un centimo.
 */
export async function reescribirConRespaldo (o: {
  pedirADeepSeek: () => Promise<{ status: number; texto?: string; cuerpo?: string }>
  pedirAGemini: () => Promise<{ texto?: string; error?: string }>
  haygemini: boolean
  avisar?: (mensaje: string) => void
}): Promise<ResultadoReescritura> {
  const diga = (m: string) => { try { o.avisar && o.avisar(m) } catch (e) {} }

  let principal: { status: number; texto?: string; cuerpo?: string }
  try {
    principal = await o.pedirADeepSeek()
  } catch (e: any) {
    // Ni se pudo llegar: cuenta como servicio caido, que si justifica la segunda puerta.
    principal = { status: 0, cuerpo: e?.message || 'sin respuesta' }
  }

  if (principal.status === 200 && principal.texto) {
    return { success: true, data: principal.texto, proveedor: 'deepseek' }
  }

  // UNA RESPUESTA CORRECTA PERO VACIA ES PEOR QUE UN FALLO. Si se dejara pasar, el video
  // seguiria adelante con un guion en blanco y saldria mudo; aqui cuenta como caida, que
  // es lo unico que hace entrar al respaldo.
  const vacia = principal.status === 200 && !principal.texto

  // Un fallo que NO es de saldo, cuota ni caida se devuelve tal cual: taparlo con otro
  // proveedor escondería el problema de verdad.
  const cambiar = principal.status === 0 || vacia || tocaRespaldo(principal.status)
  if (!cambiar) {
    return {
      success: false,
      error: `Error de API DeepSeek (${principal.status}): ${principal.cuerpo || ''}`
    }
  }

  const motivo = principal.status === 0
    ? 'No se pudo hablar con DeepSeek'
    : vacia ? 'DeepSeek respondio sin guion'
    : motivoDe(principal.status)

  if (!o.haygemini) {
    return {
      success: false,
      error: `${motivo}, y no hay GEMINI_API_KEY configurada para seguir. ` +
             `Recarga la cuenta de DeepSeek o añade una clave de Gemini al .env.`
    }
  }

  diga(`${motivo}: el guion pasa a ${MODELO_RESPALDO}`)
  const respaldo = await o.pedirAGemini()
  if (respaldo.texto) {
    return { success: true, data: respaldo.texto, proveedor: 'gemini', motivoRespaldo: motivo }
  }
  // SI LOS DOS FALLAN, SE DICEN LOS DOS. Con solo el segundo mensaje, quien lo lee cree que
  // el problema es Gemini y se pone a mirar donde no es.
  return {
    success: false,
    error: `${motivo}. El respaldo con ${MODELO_RESPALDO} tampoco pudo: ${respaldo.error || 'sin respuesta'}`
  }
}
