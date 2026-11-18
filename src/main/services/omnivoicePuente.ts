/**
 * Cliente del puente OmniVoice para el proceso main de CIPHER (Electron, Node 20+).
 *
 * CIPHER corre en una PC y OmniVoice en otra (la PC de tarjeta gráfica). Este módulo le pide la voz
 * al puente (puente.py) por la red local y devuelve el WAV listo para guardar.
 * No tiene dependencias: usa fetch y Buffer de Node.
 *
 * Configuración en el .env de CIPHER:
 *   OMNIVOICE_PUENTE_URL=http://192.168.1.38:8765
 *   OMNIVOICE_PUENTE_TOKEN=<el valor "token" de puente-config.json en la PC de tarjeta gráfica>
 *
 * Las voces de OmniVoice usan ids con el prefijo "omnivoice:" para convivir con las de
 * ElevenLabs en el mismo selector de CIPHER:
 *   omnivoice:auto            voz automática
 *   omnivoice:mujer           voz por atributos (mujer, tono medio)
 *   omnivoice:hombre          voz por atributos (hombre, tono medio)
 *   omnivoice:<id-guardada>   clon de una voz guardada en la PC de tarjeta gráfica (p. ej. omnivoice:seon-2)
 */

export const PREFIJO_OMNIVOICE = 'omnivoice:'

export interface PuenteConfig {
  url: string
  token: string
}

/** Misma forma que las voces de ElevenLabs que ya usa el selector de CIPHER. */
export interface VozOmniVoice {
  voice_id: string
  name: string
  category: 'omnivoice'
  preview_url: string
  seconds?: number
}

export interface ProgresoPuente {
  id: string
  state: 'queued' | 'generating' | 'ready' | 'error' | 'cancelled'
  message: string
  part: number
  parts: number
  seconds?: number
  sample_rate?: number
}

export interface PedidoVoz {
  text: string
  voiceId: string
  speed?: number
  steps?: 16 | 32
  seed?: number
  gainDb?: number
}

export interface OpcionesGeneracion {
  /** Se llama cada vez que cambia el progreso (cola, parte 1/3, generando...). */
  alProgresar?: (progreso: ProgresoPuente) => void
  /** Permite cancelar desde CIPHER; el puente detiene la toma en la GPU. */
  signal?: AbortSignal
  /** Tiempo máximo total. Por defecto 30 minutos. */
  timeoutMs?: number
  /** 'mp3' (por defecto, igual que ElevenLabs y ~3 veces más liviano) o 'wav' (sin pérdida). */
  formato?: 'mp3' | 'wav'
}

export interface ResultadoVoz {
  audio: Buffer
  formato: 'mp3' | 'wav'
  segundos: number
  sampleRate: number
}

export function configPuenteDesdeEnv(env: Record<string, string | undefined> = process.env): PuenteConfig | null {
  const url = (env.OMNIVOICE_PUENTE_URL || '').trim().replace(/\/+$/, '')
  const token = (env.OMNIVOICE_PUENTE_TOKEN || '').trim()
  return url && token ? { url, token } : null
}

export function esVozOmniVoice(voiceId?: string | null): boolean {
  return typeof voiceId === 'string' && voiceId.startsWith(PREFIJO_OMNIVOICE)
}

/** Traduce un id "omnivoice:..." a los campos que entiende el puente. */
export function pedidoDesdeVoz(voiceId: string): Record<string, string> {
  const clave = voiceId.slice(PREFIJO_OMNIVOICE.length)
  if (clave === 'auto') return { mode: 'auto' }
  if (clave === 'mujer') return { mode: 'design', gender: 'female', pitch: 'medium pitch' }
  if (clave === 'hombre') return { mode: 'design', gender: 'male', pitch: 'medium pitch' }
  if (/^[a-z0-9-]{1,60}$/.test(clave)) return { mode: 'clone', voice_id: clave }
  throw new Error(`Voz de OmniVoice no reconocida: ${voiceId}`)
}

interface OpcionesLlamada {
  metodo?: string
  cuerpo?: unknown
  timeoutMs?: number
  binario?: boolean
}

async function llamar(cfg: PuenteConfig, ruta: string, opciones: OpcionesLlamada = {}): Promise<any> {
  const { metodo = 'GET', cuerpo, timeoutMs = 15000, binario = false } = opciones
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers: Record<string, string> = { Authorization: `Bearer ${cfg.token}` }
    if (cuerpo !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetch(cfg.url + ruta, {
      method: metodo,
      headers,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: controller.signal,
    })
    if (!res.ok) {
      let detalle = ''
      try {
        detalle = (await res.json())?.error || ''
      } catch {
        // respuesta sin JSON
      }
      if (res.status === 401) throw new Error('El puente OmniVoice rechazó el token. Revisa OMNIVOICE_PUENTE_TOKEN en el .env.')
      if (res.status === 403) throw new Error('El puente OmniVoice solo acepta equipos de la red local.')
      throw new Error(detalle || `El puente OmniVoice respondió ${res.status}.`)
    }
    return binario ? Buffer.from(await res.arrayBuffer()) : await res.json()
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`El puente OmniVoice (${cfg.url}) no respondió a tiempo.`)
    }
    if (err instanceof TypeError) {
      throw new Error(
        `No se pudo conectar con el puente OmniVoice en ${cfg.url}. ` +
          '¿Está encendida la PC de tarjeta gráfica y abierto el puente (Puente_Iniciar.cmd)? ' +
          `(${err.message})`,
      )
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export async function estadoPuente(cfg: PuenteConfig): Promise<any> {
  return llamar(cfg, '/api/health')
}

/** Voces para el selector: las guardadas en la PC de tarjeta gráfica más las automáticas. */
export async function vocesOmniVoice(cfg: PuenteConfig): Promise<VozOmniVoice[]> {
  // Corto a propósito: si la PC de tarjeta gráfica está apagada, no debe frenar la lista de ElevenLabs.
  const guardadas: any[] = await llamar(cfg, '/api/voices', { timeoutMs: 4000 })
  const voz = (id: string, name: string, seconds?: number): VozOmniVoice => ({
    voice_id: PREFIJO_OMNIVOICE + id,
    name,
    category: 'omnivoice',
    preview_url: '',
    ...(seconds ? { seconds } : {}),
  })
  return [
    ...guardadas.map((v) => voz(v.id, `OmniVoice · ${v.name} (clon)`, v.seconds)),
    voz('auto', 'OmniVoice · Automática'),
    voz('mujer', 'OmniVoice · Mujer'),
    voz('hombre', 'OmniVoice · Hombre'),
  ]
}

const pausa = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Pide la voz al puente, espera a que termine y descarga el WAV. */
export async function generarVozOmniVoice(
  cfg: PuenteConfig,
  pedido: PedidoVoz,
  opciones: OpcionesGeneracion = {},
): Promise<ResultadoVoz> {
  const { alProgresar, signal, timeoutMs = 30 * 60 * 1000, formato = 'mp3' } = opciones
  const speed = Math.min(1.3, Math.max(0.7, Number(pedido.speed) || 1))
  const cuerpo = {
    ...pedidoDesdeVoz(pedido.voiceId),
    text: pedido.text,
    speed,
    steps: pedido.steps ?? 32,
    seed: pedido.seed ?? 42,
    gain_db: pedido.gainDb ?? 0,
  }

  let estado: ProgresoPuente = await llamar(cfg, '/api/tts', { metodo: 'POST', cuerpo })
  const id = estado.id
  alProgresar?.(estado)
  const cancelar = () => llamar(cfg, `/api/tts/${id}/cancel`, { metodo: 'POST' }).catch(() => undefined)
  const limite = Date.now() + timeoutMs
  let fallosSeguidos = 0
  let ultimoMensaje = estado.message

  while (estado.state === 'queued' || estado.state === 'generating') {
    if (signal?.aborted) {
      await cancelar()
      throw new Error('Generación de voz cancelada.')
    }
    if (Date.now() > limite) {
      await cancelar()
      throw new Error('OmniVoice tardó demasiado y se canceló el pedido.')
    }
    await pausa(1000)
    try {
      estado = await llamar(cfg, `/api/tts/${id}`)
      fallosSeguidos = 0
    } catch (err) {
      // Un corte breve de red no debe tirar una generación larga.
      if (++fallosSeguidos >= 10) throw err
      continue
    }
    if (estado.message !== ultimoMensaje) {
      ultimoMensaje = estado.message
      alProgresar?.(estado)
    }
  }

  if (estado.state !== 'ready') {
    throw new Error(estado.message || 'OmniVoice no pudo generar la voz.')
  }
  const audio: Buffer = await llamar(cfg, `/api/tts/${id}/audio?format=${formato}`, { binario: true, timeoutMs: 120000 })
  return { audio, formato, segundos: estado.seconds ?? 0, sampleRate: estado.sample_rate ?? 24000 }
}
