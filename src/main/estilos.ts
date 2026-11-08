/**
 * ESTILOS NARRATIVOS · fase 1: la ficha del estilo de un canal.
 *
 * QUE HACE. De 5 a 10 videos de un canal se saca el texto, se miden el ritmo y las pausas con
 * los tiempos de cada palabra, y una IA escribe la FICHA: como engancha, como ordena, su tono,
 * sus puntos fuertes, hacia que temas tira, que tipo de datos usa y las muletillas que NO se
 * copian. Al terminar se borran los textos y los audios, tambien si falla o se cancela: solo
 * queda la ficha. El plan entero esta en docs/ESTILOS-NARRATIVOS.md.
 *
 * DE DONDE SALE EL TEXTO (medido el 05-11-2026 con yt-dlp 2026.10.26):
 *   - Los subtitulos automaticos del idioma original (`es-orig`) en formato json3 llegan CON
 *     puntos y mayusculas y con el tiempo de CADA palabra: 2.002 palabras en 5 s, sin bajar ni
 *     imagen ni audio. El plan decia «sin puntos ni comas»: eso era el formato vtt.
 *   - Pedir varios idiomas a la vez hace que YouTube conteste 429 en alguno. Por eso se pide
 *     primero solo el original, luego el español y, si no hay ninguno, solo el audio a Whisper.
 *
 * NO IMPORTA ELECTRON. Todo lo que toca la app (yt-dlp, Whisper, la IA) entra como funcion, y
 * asi este modulo se prueba entero con node, sin abrir CIPHER.
 */
import fs from 'fs'
import path from 'path'
import { spawn, ChildProcess } from 'child_process'

export const MIN_VIDEOS = 5
export const MAX_VIDEOS = 10
/** Un video de menos de 3 min es un corto: su forma de narrar es otra. */
export const MIN_SEGUNDOS = 180
/** La vara del «no te repitas» del prompt maestro: siete palabras seguidas ya son copia. */
export const N_COPIA = 7
/** Lo que se lee del canal: los mas recientes, que es donde esta su forma de hoy. */
export const LISTA_MAXIMA = 100

import type { VideoFuente, VideoElegible, Medidas, Ficha, Estilo, Progreso, ResumenEstilo, FormatoEstilo, ArchivoCarpeta, Lote, ResumenLote, VideoDeLote, RecetaEstilo, CambiosFicha } from '../shared/estilos-tipos'
export type { VideoFuente, VideoElegible, Medidas, Ficha, Estilo, Progreso, ResumenEstilo, FormatoEstilo, ArchivoCarpeta, Lote, ResumenLote, VideoDeLote, RecetaEstilo, CambiosFicha }

/** Las recetas que existen. Una ficha con otro valor (escrita a mano, o de una versión futura) se trata como sin receta. */
export const RECETAS: readonly RecetaEstilo[] = ['legal-actos']
export const esReceta = (x: unknown): x is RecetaEstilo => typeof x === 'string' && (RECETAS as readonly string[]).includes(x)
export type Palabra = { t: string; ms: number }
export type RespuestaIA = { texto: string; proveedor: string; tokensEntrada?: number; tokensSalida?: number }

// ── La entrada ──────────────────────────────────────────────────────────────────────────────

/** Los enlaces que trae lo pegado, sin repetir, en el orden en que llegan. */
export function enlacesDe (texto: string): string[] {
  const vistos: string[] = []
  for (const m of String(texto || '').match(/https:\/\/[^\s<>"']+/gi) || []) {
    const limpio = m.replace(/[),.;]+$/, '')
    if (!vistos.includes(limpio)) vistos.push(limpio)
  }
  return vistos
}

/** Un canal de YouTube: /@nombre, /channel/UC..., /c/... o /user/... (y no un video suyo). */
export function esCanal (url: string): boolean {
  try {
    const u = new URL(url)
    if (!/(^|\.)youtube\.com$/i.test(u.hostname)) return false
    const p = u.pathname
    if (/^\/(watch|shorts|live|embed|playlist)/i.test(p)) return false
    return /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)/i.test(p)
  } catch { return false }
}

/** La pestaña «Videos» del canal: sin directos ni cortos, que no son su forma de narrar. */
export function listaDeCanal (url: string): string {
  const u = new URL(url)
  const base = u.pathname.match(/^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)/i)
  return 'https://www.youtube.com/' + (base ? base[1] : u.pathname.replace(/^\//, '')) + '/videos'
}

const numero = (s: string | undefined): number | null => {
  const t = String(s ?? '').trim()
  if (!t || t === 'NA') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Lo que imprime `--print "%(id)s|%(duration)s|%(view_count)s|%(playlist_uploader)s|%(title)s"`. */
export function parsearLista (salida: string): VideoFuente[] {
  const videos: VideoFuente[] = []
  for (const linea of String(salida || '').split(/\r?\n/)) {
    const partes = linea.split('|')
    if (partes.length < 5 || !/^[\w-]{6,}$/.test(partes[0].trim())) continue
    const id = partes[0].trim()
    const canal = partes[3].trim()
    videos.push({
      id, url: 'https://www.youtube.com/watch?v=' + id,
      segundos: numero(partes[1]), vistas: numero(partes[2]),
      canal: canal && canal !== 'NA' ? canal : undefined,
      titulo: partes.slice(4).join('|').trim()
    })
  }
  return videos
}

/** Se marcan los MAX_VIDEOS mas vistos de los que duran 3 min o mas. John puede cambiarlo. */
export function elegirVideos (lista: VideoFuente[]): VideoElegible[] {
  const largos = lista.filter(v => (v.segundos ?? 0) >= MIN_SEGUNDOS)
  const marcados = new Set([...largos].sort((a, b) => (b.vistas ?? -1) - (a.vistas ?? -1))
    .slice(0, MAX_VIDEOS).map(v => v.id))
  return lista.map(v => (v.segundos ?? 0) >= MIN_SEGUNDOS
    ? { ...v, marcado: marcados.has(v.id) }
    : { ...v, marcado: false, motivo: v.segundos == null ? 'sin duración' : 'dura menos de 3 min' })
}

/** El id de YouTube de un enlace de video, o algo estable si no es de YouTube. */
export function idDeVideo (url: string): string {
  try {
    const u = new URL(url)
    const v = u.searchParams.get('v')
    if (v) return v
    const trozos = u.pathname.split('/').filter(Boolean)
    const ultimo = trozos[trozos.length - 1] || u.hostname
    return ultimo.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'video'
  } catch { return 'video' }
}

/**
 * Lo pegado en la caja: o UN canal (y entonces se lista), o de 5 a 10 videos sueltos. Mezclar
 * las dos cosas no se adivina: se pide que se elija.
 */
export function entradaDe (texto: string): { canal?: string; videos?: VideoFuente[]; error?: string } {
  const enlaces = enlacesDe(texto)
  if (!enlaces.length) return { error: `Pega el enlace de un canal de YouTube o de ${MIN_VIDEOS} a ${MAX_VIDEOS} vídeos suyos.` }
  if (enlaces.some(esCanal)) {
    if (enlaces.length > 1) return { error: 'Pega un canal o vídeos sueltos, no las dos cosas a la vez.' }
    return { canal: enlaces[0] }
  }
  if (enlaces.length > MAX_VIDEOS) return { error: `Como mucho ${MAX_VIDEOS} vídeos; has pegado ${enlaces.length}.` }
  return { videos: enlaces.map(url => ({ url, id: idDeVideo(url), titulo: url, segundos: null, vistas: null })) }
}

// ── El texto, con sus tiempos ───────────────────────────────────────────────────────────────

/** [Música], [Aplausos], (risas): no los dijo nadie. */
const RUIDO = /^[[(].*[\])]$/

/**
 * Las palabras de un json3 de YouTube con el ms en que empieza cada una. Los automaticos traen
 * `tOffsetMs` por palabra; los escritos a mano traen solo el inicio y la duracion de cada linea,
 * y entonces se reparten a partes iguales dentro de ella.
 */
export function palabrasDeJson3 (json: any): Palabra[] {
  const salida: Palabra[] = []
  for (const e of (json && Array.isArray(json.events)) ? json.events : []) {
    if (!Array.isArray(e.segs)) continue
    const inicio = Number(e.tStartMs) || 0
    const conTiempo = e.segs.some((s: any) => s.tOffsetMs != null)
    if (conTiempo) {
      for (const s of e.segs) {
        for (const t of String(s.utf8 || '').split(/\s+/)) {
          if (t && !RUIDO.test(t)) salida.push({ t, ms: inicio + (Number(s.tOffsetMs) || 0) })
        }
      }
    } else {
      const ts = e.segs.map((s: any) => String(s.utf8 || '')).join('').split(/\s+/)
        .filter((t: string) => t && !RUIDO.test(t))
      const dur = Number(e.dDurationMs) || 0
      ts.forEach((t: string, i: number) => salida.push({ t, ms: Math.round(inicio + (dur * i) / ts.length) }))
    }
  }
  return salida.sort((a, b) => a.ms - b.ms)
}

/** Las palabras de lo que devuelve Whisper: por palabra si las trae, si no repartidas. */
export function palabrasDeWhisper (datos: any): Palabra[] {
  const salida: Palabra[] = []
  for (const s of (datos && Array.isArray(datos.segments)) ? datos.segments : []) {
    if (Array.isArray(s.words) && s.words.length) {
      for (const w of s.words) {
        const t = String(w.word || '').trim()
        if (t) salida.push({ t, ms: Math.round((Number(w.start) || 0) * 1000) })
      }
    } else {
      const ts = String(s.text || '').split(/\s+/).filter(Boolean)
      const a = (Number(s.start) || 0) * 1000
      const b = (Number(s.end) || 0) * 1000
      ts.forEach((t, i) => salida.push({ t, ms: Math.round(a + ((b - a) * i) / ts.length) }))
    }
  }
  return salida
}

export function textoDe (palabras: Palabra[]): string {
  return palabras.map(p => p.t).join(' ').replace(/\s+([,.;:!?…])/g, '$1').trim()
}

/** Las de «tú» y «usted»: como le habla al que mira. */
const SEGUNDA = new Set(['tu', 'tus', 'te', 'ti', 'contigo', 'tuyo', 'tuya', 'tuyos', 'tuyas',
  'usted', 'ustedes', 'vosotros', 'vosotras', 'os', 'vuestro', 'vuestra'])

/**
 * LAS MEDIDAS SALEN DE LOS TIEMPOS. Una pausa es un salto de 1 s o mas entre el inicio de una
 * palabra y el de la siguiente: a 170 palabras/min cada una dura ~0,35 s, asi que es ~0,65 s
 * de silencio. Si el texto llega sin puntos (subtitulos viejos), lo que depende de la
 * puntuacion sale `null` en vez de una cifra falsa.
 */
export function medir (palabras: Palabra[]): Medidas {
  const n = palabras.length
  const ini = n ? palabras[0].ms : 0
  const fin = n ? palabras[n - 1].ms : 0
  const minutos = Math.max((fin - ini) / 60000, 1 / 60)
  let pausas = 0
  for (let i = 1; i < n; i++) if (palabras[i].ms - palabras[i - 1].ms >= 1000) pausas++
  const texto = textoDe(palabras)
  const signos = (texto.match(/[.!?…]/g) || []).length
  const puntuado = n > 0 && signos >= n / 60
  const frases = puntuado ? texto.split(/(?<=[.!?…])\s+/).filter(f => /\w/.test(f)) : []
  const largos = frases.map(f => f.split(/\s+/).filter(Boolean).length).sort((a, b) => a - b)
  const mediana = largos.length ? largos[Math.floor(largos.length / 2)] : null
  const preguntas = frases.filter(f => /\?\s*$/.test(f)).length
  const segunda = palabrasPlanas(texto).filter(p => SEGUNDA.has(p)).length
  const r1 = (x: number) => Math.round(x * 10) / 10
  return {
    segundos: Math.round(fin / 1000), palabras: n, ppm: Math.round(n / minutos),
    pausasPorMinuto: r1(pausas / minutos),
    palabrasPorFrase: mediana,
    preguntasPorCien: puntuado && frases.length ? r1((preguntas * 100) / frases.length) : null,
    preguntasPorMinuto: puntuado ? r1(preguntas / minutos) : null,
    segundaPersonaPorCien: n ? r1((segunda * 100) / n) : 0, puntuado
  }
}

/**
 * Los tiempos de los automaticos (ritmo y pausas) con la puntuacion de los escritos a mano
 * (largo de frase y preguntas), cuando los automaticos llegan sin puntos.
 */
export function medirConTexto (tiempos: Palabra[], puntuadas?: Palabra[]): Medidas {
  const m = medir(tiempos)
  if (!puntuadas || !puntuadas.length) return m
  const p = medir(puntuadas)
  return p.puntuado
    ? { ...m, palabrasPorFrase: p.palabrasPorFrase, preguntasPorCien: p.preguntasPorCien, preguntasPorMinuto: p.preguntasPorMinuto, puntuado: true }
    : m
}

/** Lo que dice en sus primeros 15 s: va a la IA, nunca a la ficha guardada. */
export function ganchoDe (palabras: Palabra[], ms = 15000): string {
  const ini = palabras.length ? palabras[0].ms : 0
  return textoDe(palabras.filter(p => p.ms - ini < ms))
}

/** La media de varias medidas, para la ficha. */
export function mediaDe (lista: Medidas[]): Medidas {
  const m = (f: (x: Medidas) => number | null) => {
    const v = lista.map(f).filter((x): x is number => typeof x === 'number')
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null
  }
  return {
    segundos: Math.round(m(x => x.segundos) || 0), palabras: Math.round(m(x => x.palabras) || 0),
    ppm: Math.round(m(x => x.ppm) || 0), pausasPorMinuto: m(x => x.pausasPorMinuto) || 0,
    palabrasPorFrase: m(x => x.palabrasPorFrase), preguntasPorCien: m(x => x.preguntasPorCien),
    preguntasPorMinuto: m(x => x.preguntasPorMinuto),
    segundaPersonaPorCien: m(x => x.segundaPersonaPorCien) || 0, puntuado: lista.every(x => x.puntuado)
  }
}

/** Un video de 25 min no cabe entero diez veces: se queda el principio y el final, que es donde mas se ve la forma. */
export function recortar (texto: string, max = 4000): string {
  const ps = texto.split(/\s+/).filter(Boolean)
  if (ps.length <= max) return texto
  const cola = Math.round(max / 4)
  return ps.slice(0, max - cola).join(' ') + ' […] ' + ps.slice(-cola).join(' ')
}

// ── Que la ficha no copie al canal ──────────────────────────────────────────────────────────

const SIN_TILDE: Record<string, string> = {
  á: 'a', à: 'a', ä: 'a', é: 'e', è: 'e', ë: 'e', í: 'i', ì: 'i', ï: 'i',
  ó: 'o', ò: 'o', ö: 'o', ú: 'u', ù: 'u', ü: 'u'
}

export function palabrasPlanas (texto: string): string[] {
  return String(texto || '').toLowerCase().replace(/[áàäéèëíìïóòöúùü]/g, c => SIN_TILDE[c] || c)
    .replace(/[^a-z0-9ñ]+/g, ' ').split(' ').filter(Boolean)
}

function ngramas (ps: string[], n: number): string[] {
  const s: string[] = []
  for (let i = 0; i + n <= ps.length; i++) s.push(ps.slice(i, i + n).join(' '))
  return s
}

export function huellasDe (textos: string[], n = N_COPIA): Set<string> {
  const h = new Set<string>()
  for (const t of textos) for (const g of ngramas(palabrasPlanas(t), n)) h.add(g)
  return h
}

/** Los trozos de `texto` que estan tal cual en el canal (sin contar tildes, mayusculas ni signos). */
export function trozosCopiados (texto: string, huellas: Set<string>, n = N_COPIA): string[] {
  const ps = palabrasPlanas(texto)
  const trozos: string[] = []
  let i = 0
  while (i + n <= ps.length) {
    if (huellas.has(ps.slice(i, i + n).join(' '))) {
      let j = i + n
      while (j < ps.length && huellas.has(ps.slice(j - n + 1, j + 1).join(' '))) j++
      trozos.push(ps.slice(i, j).join(' '))
      i = j
    } else i++
  }
  return trozos
}

/** Todo el texto de la ficha que va a usar el guionista. Las muletillas NO: estan para prohibirlas. */
export function textoVigilado (f: Ficha): string[] {
  return [...Object.values(f.forma), ...f.puntosFuertes, ...f.temas, ...f.tipoDeInformacion, f.bloquePrompt]
}

/** Quita las frases que copian, y solo esas. Devuelve cuantas quito. */
export function quitarCopias (f: Ficha, huellas: Set<string>): { ficha: Ficha; quitadas: number } {
  let quitadas = 0
  const limpia = (t: string) => t.split(/(?<=[.;:!?])\s+/).filter(fr => {
    const mala = trozosCopiados(fr, huellas).length > 0
    if (mala) quitadas++
    return !mala
  }).join(' ').trim()
  const lista = (xs: string[]) => xs.map(limpia).filter(Boolean)
  const forma = Object.fromEntries(Object.entries(f.forma).map(([k, v]) => [k, limpia(v)])) as Ficha['forma']
  return {
    ficha: {
      forma, puntosFuertes: lista(f.puntosFuertes), temas: lista(f.temas),
      tipoDeInformacion: lista(f.tipoDeInformacion), ticsQueNoSeCopian: f.ticsQueNoSeCopian,
      bloquePrompt: limpia(f.bloquePrompt)
    },
    quitadas
  }
}

// ── Lo que se le pide a la IA ───────────────────────────────────────────────────────────────

export const SISTEMA_FICHA = 'Eres analista de guiones de vídeo. Lees transcripciones de un canal y describes CÓMO narra, para que otro guionista escriba con esa forma sin copiar ni una frase. Respondes solo con JSON válido, sin markdown.'

const FORMA_JSON = '{"forma":{"gancho":"","estructura":"","ritmo":"","tono":"","puentes":"","espectador":"","cierre":""},"puntosFuertes":[""],"temas":[""],"tipoDeInformacion":[""],"ticsQueNoSeCopian":[""],"bloquePrompt":""}'

const minutosDe = (s: number | null) => s == null ? '¿? min' : (s < 90 ? s + ' s' : Math.round(s / 60) + ' min')
const vistasDe = (v: number | null) => v == null ? 'vistas desconocidas'
  : v >= 1e6 ? String(Math.round(v / 1e5) / 10).replace('.', ',') + ' M vistas'
    : v >= 1e3 ? Math.round(v / 1e3) + ' mil vistas' : v + ' vistas'

export function promptFicha (canal: string, videos: Array<{
  titulo: string; segundos: number | null; vistas: number | null; medidas: Medidas; gancho: string; texto: string
}>, formato: FormatoEstilo = 'largo'): string {
  const conDuracion = videos.map(v => v.segundos).filter((x): x is number => typeof x === 'number' && x > 0)
  const media = conDuracion.length ? Math.round(conDuracion.reduce((a, b) => a + b, 0) / conDuracion.length) : null
  const cabecera = [
    `Estas son ${videos.length} transcripciones del canal «${canal}». Son automáticas y pueden traer errores de oído. Cada una lleva su título, su duración, sus vistas y unas medidas tomadas de los tiempos de cada palabra.`,
    // Sin esta linea la IA describe un video corto como uno largo: bloques, puentes, un cierre largo.
    ...(formato === 'corto' ? [`Son vídeos CORTOS (TikTok, Reels o Facebook)${media ? `, de unos ${media} s de media` : ''}. Describe la forma de un vídeo corto: el gancho es lo que se oye en los primeros ${SEGUNDOS_GANCHO.corto} segundos, y el "bloquePrompt" es para guiones de 30 segundos a 1 minuto.`] : []),
    '',
    'Escribe la FICHA DEL ESTILO del canal: lo que se repite en todos o casi todos sus vídeos, no las manías de uno solo.',
    '',
    'REGLAS:',
    `1. DESCRIBE, NO CITES. Ninguna frase de la ficha puede copiar una de las transcripciones, ni siquiera ${N_COPIA} palabras seguidas. Si señalas un recurso, nómbralo («abre con una pregunta que el espectador no sabe responder»); no lo pegues.`,
    '2. Habla de la forma y del enfoque, no del tema de un vídeo concreto.',
    '3. Sé concreto y comprobable. «Cierra cada bloque con una pregunta que abre el siguiente» vale; «es dinámico y ameno» o «introducción, desarrollo y conclusión» no valen. Cada campo de "forma" lleva de 2 a 4 frases y al menos un patrón que se pueda medir (cuánto dura el gancho, cuántos bloques hay, cada cuánto pregunta). Toda cifra que escribas sale de las medidas que te doy o de contar en las transcripciones, nunca de este mensaje.',
    '4. "puntosFuertes": qué hace que este canal funcione. "temas": hacia qué temas y ángulos tira. "tipoDeInformacion": qué clase de datos usa (cifras, fechas, estudios, leyes, testimonios, casos, analogías…).',
    '5. "ticsQueNoSeCopian": su saludo, su despedida, el nombre que da a su audiencia, sus frases de marca y sus muletillas, escritos TAL CUAL. Sirven para prohibirlos. NO metas aquí la fórmula del formato --la pregunta o la frase con la que abren todos sus vídeos y que el "bloquePrompt" pide usar--: eso es el formato, no una muletilla.',
    '6. "bloquePrompt": instrucciones en segunda persona para un guionista («Abre con…», «Organiza…»), de 200 a 350 palabras. Sustituyen su forma de narrar: el gancho, los bloques, el ritmo, el tono, las frases puente y cómo le habla al espectador. No nombres al canal ni uses sus muletillas.',
    '   - No pidas un largo de frase ni una velocidad de habla: las frases son de 22 palabras como mucho, y la velocidad la pone la voz del autor.',
    '   - Describe el tono sin copiar sus expresiones: «coloquial y con humor negro» vale; citar sus frases hechas, no.',
    '   - No pidas instituciones, leyes, cifras ni personajes concretos: los datos del guion salen del texto de origen o de la investigación, nunca de la ficha.',
    '',
    'LAS REGLAS DEL AUTOR DEL VÍDEO NUEVO. Se quedan siempre, y el "bloquePrompt" NO puede contradecirlas:',
    '- Al espectador se le habla de TÚ, en español neutro para un público de México: nunca «vosotros», «os» ni giros de España.',
    '- Ninguna frase de más de 22 palabras.',
    '- El guion es texto corrido para leerlo en voz alta: sin títulos, ni números de bloque, ni encabezados. Los bloques se notan por lo que se dice, no por un rótulo.',
    '- Nada de clickbait ni de promesas que el vídeo no cumple.',
    '- El vídeo termina en la reflexión: el cierre no pide comentarios, ni suscribirse, ni seguir, ni compartir, y no da las gracias.',
    '- Ningún dato inventado.',
    'Si el canal hace algo de esa lista (habla de vosotros, pide suscribirse), descríbelo tal cual en "forma", pero en el "bloquePrompt" tradúcelo a estas reglas.',
    '',
    'Devuelve exactamente este JSON, con todos los campos llenos:',
    FORMA_JSON,
    '',
    'TRANSCRIPCIONES:'
  ]
  const cuerpo = videos.map((v, i) => {
    const m = v.medidas
    const medidas = [`${m.ppm} palabras/min`, `${m.pausasPorMinuto} pausas/min`,
      m.palabrasPorFrase != null ? `${m.palabrasPorFrase} palabras por frase` : null,
      m.preguntasPorMinuto != null ? `${m.preguntasPorMinuto} preguntas por minuto` : null,
      `${m.segundaPersonaPorCien} «tú/usted» cada 100 palabras`].filter(Boolean).join(' · ')
    return `\n=== Vídeo ${i + 1}: «${v.titulo}» · ${minutosDe(v.segundos)} · ${vistasDe(v.vistas)}\n` +
      `Medidas: ${medidas}\nPrimeros ${SEGUNDOS_GANCHO[formato]} s: «${v.gancho}»\n${recortar(v.texto)}`
  })
  return cabecera.join('\n') + cuerpo.join('\n')
}

export function promptCorregirCopias (fichaTexto: string, trozos: string[]): string {
  return [
    'Estas partes de tu ficha copian palabra por palabra frases del canal:',
    ...trozos.map(t => '- «' + t + '»'),
    '',
    'Reescríbelas con tus palabras, describiendo el recurso en vez de pegarlo, y devuelve la ficha ENTERA en el mismo JSON. No cambies nada más.',
    '',
    fichaTexto
  ].join('\n')
}

const texto = (x: any) => typeof x === 'string' ? x.trim() : ''
const textos = (x: any): string[] => Array.isArray(x) ? x.map(texto).filter(Boolean) : []

/** La ficha que devuelve la IA, o el motivo por el que no vale. */
export function leerFicha (respuesta: string): { ficha?: Ficha; error?: string } {
  const s = String(respuesta || '')
  const a = s.indexOf('{')
  const b = s.lastIndexOf('}')
  if (a < 0 || b <= a) return { error: 'la IA no devolvió JSON' }
  let j: any
  try { j = JSON.parse(s.slice(a, b + 1)) } catch { return { error: 'la IA devolvió un JSON roto' } }
  const fo = j && typeof j.forma === 'object' && j.forma ? j.forma : {}
  const ficha: Ficha = {
    forma: {
      gancho: texto(fo.gancho), estructura: texto(fo.estructura), ritmo: texto(fo.ritmo), tono: texto(fo.tono),
      puentes: texto(fo.puentes), espectador: texto(fo.espectador), cierre: texto(fo.cierre)
    },
    puntosFuertes: textos(j.puntosFuertes), temas: textos(j.temas), tipoDeInformacion: textos(j.tipoDeInformacion),
    ticsQueNoSeCopian: textos(j.ticsQueNoSeCopian), bloquePrompt: texto(j.bloquePrompt)
  }
  if (ficha.bloquePrompt.split(/\s+/).filter(Boolean).length < 60) return { error: 'la ficha llegó sin el bloque para el guionista' }
  const vacios = Object.entries(ficha.forma).filter(([, v]) => !v).map(([k]) => k)
  if (vacios.length > 2) return { error: 'la ficha llegó sin describir: ' + vacios.join(', ') }
  return { ficha }
}

// ── Donde se guarda ─────────────────────────────────────────────────────────────────────────

export const carpetaDe = (userData: string) => path.join(userData, 'estilos')
const ID_VALIDO = /^[a-z0-9][a-z0-9-]{0,80}$/

export function idDe (nombre: string, d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const base = palabrasPlanas(nombre).join('-').slice(0, 40).replace(/-+$/, '').replace(/ñ/g, 'n') || 'estilo'
  return `${base}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

function rutaDe (userData: string, id: string): string {
  if (!ID_VALIDO.test(String(id || ''))) throw new Error('id de estilo no válido')
  return path.join(carpetaDe(userData), id + '.json')
}

export function guardarEstilo (userData: string, e: Estilo): void {
  const ruta = rutaDe(userData, e.id)
  fs.mkdirSync(path.dirname(ruta), { recursive: true })
  const tmp = ruta + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(e, null, 2), 'utf8')
  fs.renameSync(tmp, ruta)
}

export function leerEstilo (userData: string, id: string): Estilo | null {
  try {
    const e = JSON.parse(fs.readFileSync(rutaDe(userData, id), 'utf8'))
    return e && e.version === 1 && e.ficha ? e : null
  } catch { return null }
}


export function listarEstilos (userData: string): ResumenEstilo[] {
  let ficheros: string[] = []
  try { ficheros = fs.readdirSync(carpetaDe(userData)).filter(f => f.endsWith('.json')) } catch { return [] }
  const salida: ResumenEstilo[] = []
  for (const f of ficheros) {
    const e = leerEstilo(userData, f.slice(0, -5))
    if (e) salida.push({ id: e.id, nombre: e.nombre, canal: e.canal, creado: e.creado, actualizado: e.actualizado, videos: e.videos.length, formato: e.formato || 'largo',
      // La receta tiene que llegar a la pantalla: sin ella, Crear IA no sabe que esta ficha va por el plan legal.
      ...(esReceta(e.ficha.receta) ? { receta: e.ficha.receta } : {}) })
  }
  return salida.sort((a, b) => b.actualizado.localeCompare(a.actualizado))
}

/** Renombrar o corregir la ficha a mano. Lo demas (videos, medidas) no se toca. */
export function actualizarEstilo (userData: string, id: string, cambios: { nombre?: string; ficha?: CambiosFicha }): Estilo | null {
  const e = leerEstilo(userData, id)
  if (!e) return null
  if (typeof cambios.nombre === 'string' && cambios.nombre.trim()) e.nombre = cambios.nombre.trim().slice(0, 80)
  const f = cambios.ficha
  if (f) {
    if (f.forma) {
      for (const k of Object.keys(e.ficha.forma) as Array<keyof Ficha['forma']>) {
        const v = (f.forma as any)[k]
        if (typeof v === 'string') e.ficha.forma[k] = v.trim()
      }
    }
    for (const k of ['puntosFuertes', 'temas', 'tipoDeInformacion', 'ticsQueNoSeCopian'] as const) {
      if (Array.isArray(f[k])) e.ficha[k] = textos(f[k])
    }
    if (typeof f.bloquePrompt === 'string' && f.bloquePrompt.trim()) e.ficha.bloquePrompt = f.bloquePrompt.trim()
    // La receta solo cambia si viene en los cambios: el editor de hoy no la manda, y guardar la
    // ficha desde él no debe quitársela. `null` (el interruptor apagado) la quita.
    if ('receta' in f) {
      if (esReceta(f.receta)) e.ficha.receta = f.receta
      else if (f.receta === null) delete e.ficha.receta
    }
  }
  e.actualizado = new Date().toISOString()
  guardarEstilo(userData, e)
  return e
}

export function borrarEstilo (userData: string, id: string): boolean {
  try { fs.rmSync(rutaDe(userData, id), { force: true }); return true } catch { return false }
}

/** Lo que quedo de un cierre a medias: textos y audios del canal que no deben quedarse. */
export function barrerTrabajo (userData: string): number {
  const dir = path.join(carpetaDe(userData), '_trabajo')
  let n = 0
  try {
    for (const d of fs.readdirSync(dir)) { fs.rmSync(path.join(dir, d), { recursive: true, force: true }); n++ }
  } catch {}
  return n
}

// ── yt-dlp ──────────────────────────────────────────────────────────────────────────────────

export class Control {
  cancelado = false
  private hijo: ChildProcess | null = null
  usar (h: ChildProcess | null) { this.hijo = h }
  cancelar () { this.cancelado = true; try { this.hijo?.kill() } catch {} }
}

export type Ejecutar = (args: string[], control: Control, plazoMs: number) =>
  Promise<{ codigo: number | null; salida: string; errores: string }>

/** Node para que yt-dlp resuelva YouTube entero (sin el, avisa de que pueden faltar formatos). */
export function buscarNode (): string | null {
  const dirs = String(process.env.PATH || '').split(path.delimiter).concat(['C:\\Program Files\\nodejs'])
  for (const d of dirs) {
    if (!d.trim()) continue
    const c = path.join(d.trim(), process.platform === 'win32' ? 'node.exe' : 'node')
    try { if (fs.statSync(c).isFile()) return c } catch {}
  }
  return null
}

export function ejecutorYtDlp (ytDlp: string): Ejecutar {
  return (args, control, plazoMs) => new Promise(resolve => {
    if (control.cancelado) return resolve({ codigo: null, salida: '', errores: 'cancelado' })
    const hijo = spawn(ytDlp, args, { windowsHide: true })
    control.usar(hijo)
    let salida = ''
    let errores = ''
    const reloj = setTimeout(() => { try { hijo.kill() } catch {} }, plazoMs)
    hijo.stdout.on('data', d => { salida += d.toString('utf8') })
    hijo.stderr.on('data', d => { errores += d.toString('utf8') })
    hijo.on('error', e => { clearTimeout(reloj); control.usar(null); resolve({ codigo: null, salida, errores: errores + e.message }) })
    hijo.on('close', c => { clearTimeout(reloj); control.usar(null); resolve({ codigo: c, salida, errores }) })
  })
}

const comunes = (node: string | null) => ['--encoding', 'utf-8', '--no-progress', ...(node ? ['--js-runtimes', 'node:' + node] : [])]

export async function listarCanal (url: string, ejecutar: Ejecutar, control: Control, node: string | null):
  Promise<{ canal: string; videos: VideoElegible[]; error?: string }> {
  const r = await ejecutar([...comunes(node), '--flat-playlist', '--playlist-end', String(LISTA_MAXIMA),
    '--print', '%(id)s|%(duration)s|%(view_count)s|%(playlist_uploader)s|%(title)s', listaDeCanal(url)], control, 120000)
  const lista = parsearLista(r.salida)
  if (!lista.length) {
    const error = (r.errores.match(/ERROR:.*$/m)?.[0] || 'El canal no devolvió vídeos.').slice(0, 300)
    return { canal: '', videos: [], error }
  }
  return { canal: lista.find(v => v.canal)?.canal || '', videos: elegirVideos(lista) }
}

const INFO = '__INFO__'

/**
 * El texto de UN video, en este orden: subtitulos del idioma original, subtitulos en español,
 * y solo el audio a Whisper. Todo cae en `trabajo`, que se borra al terminar.
 */
export async function sacarTexto (v: VideoFuente, n: number, trabajo: string, o: {
  ejecutar: Ejecutar; control: Control; node: string | null
  transcribir?: (rutaAudio: string) => Promise<any>
  avisar?: (m: string) => void
}): Promise<{ palabras: Palabra[]; puntuadas?: Palabra[]; fuente: 'subtitulos' | 'whisper'; info: Partial<VideoFuente> } | null> {
  const base = 'v' + n
  const info: Partial<VideoFuente> = {}
  const leerInfo = (salida: string) => {
    const l = salida.split(/\r?\n/).find(x => x.startsWith(INFO))
    if (!l) return
    const p = l.slice(INFO.length).split('|')
    if (p[0] && p[0] !== 'NA') info.canal = p[0]
    info.segundos = numero(p[1])
    info.vistas = numero(p[2])
    if (p.length > 3 && p.slice(3).join('|').trim()) info.titulo = p.slice(3).join('|').trim()
  }
  const json3 = (soloManual = false): Palabra[] | null => {
    const ficheros = fs.readdirSync(trabajo).filter(f => f.startsWith(base + '.') && f.endsWith('.json3'))
      .filter(f => !soloManual || !f.includes('-orig'))
      .sort((a, b) => Number(b.includes('-orig')) - Number(a.includes('-orig')))
    for (const f of ficheros) {
      try {
        const ps = palabrasDeJson3(JSON.parse(fs.readFileSync(path.join(trabajo, f), 'utf8')))
        if (ps.length >= 50) return ps
      } catch {}
    }
    return null
  }
  const imprimir = ['--print', INFO + '%(channel)s|%(duration)s|%(view_count)s|%(title)s']
  const intentos: Array<[string[], string]> = [
    [['--write-auto-subs'], '.*-orig'],
    [['--write-subs', '--write-auto-subs'], 'es,es-419,es-ES,es-MX']
  ]
  for (const [subs, idiomas] of intentos) {
    if (o.control.cancelado) return null
    const r = await o.ejecutar([...comunes(o.node), '--skip-download', '--no-simulate', ...subs, '--sub-langs', idiomas,
      '--sub-format', 'json3', '--no-playlist', '-o', path.join(trabajo, base + '.%(ext)s'), ...imprimir, v.url], o.control, 120000)
    leerInfo(r.salida)
    const ps = json3()
    if (ps) {
      // LOS AUTOMATICOS VIEJOS LLEGAN SIN PUNTOS. MEDIDO en 10 videos de un canal: los 2 recientes
      // traian puntos y los 8 antiguos no, y eran justo los mas vistos. Esos suelen tener
      // subtitulos escritos a mano: de ahi sale el texto, y de los automaticos los tiempos.
      if (idiomas === '.*-orig' && !medir(ps).puntuado && !o.control.cancelado) {
        await o.ejecutar([...comunes(o.node), '--skip-download', '--no-simulate', '--write-subs', '--sub-langs', 'es,es-419,es-ES,es-MX',
          '--sub-format', 'json3', '--no-playlist', '-o', path.join(trabajo, base + '.%(ext)s'), v.url], o.control, 120000)
        const manual = json3(true)
        if (manual && medir(manual).puntuado) return { palabras: ps, puntuadas: manual, fuente: 'subtitulos', info }
      }
      return { palabras: ps, fuente: 'subtitulos', info }
    }
    if (/HTTP Error 429/i.test(r.errores)) o.avisar?.('YouTube frena los subtítulos (429)')
  }
  if (!o.transcribir || o.control.cancelado) return null
  o.avisar?.('sin subtítulos: se baja solo el audio para Whisper')
  const r = await o.ejecutar([...comunes(o.node), '--no-simulate', '--no-playlist', '-f', 'ba/b',
    '-o', path.join(trabajo, base + '-audio.%(ext)s'), ...imprimir, v.url], o.control, 15 * 60000)
  leerInfo(r.salida)
  const audio = fs.readdirSync(trabajo).find(f => f.startsWith(base + '-audio.') && !/\.(part|ytdl)$/.test(f))
  if (!audio || o.control.cancelado) return null
  const ps = palabrasDeWhisper(await o.transcribir(path.join(trabajo, audio)))
  return ps.length >= 50 ? { palabras: ps, fuente: 'whisper', info } : null
}

// ── El encadenado ───────────────────────────────────────────────────────────────────────────

export class Cancelado extends Error { constructor () { super('cancelado') } }

type Leido = VideoFuente & { texto: 'subtitulos' | 'whisper'; medidas: Medidas; ganchos: Record<FormatoEstilo, string>; cuerpo: string }

/** Los primeros segundos que cuentan como gancho: en un TikTok es lo primero que se oye. */
export const SEGUNDOS_GANCHO: Record<FormatoEstilo, number> = { corto: 3, largo: 15 }
const ganchosDe = (ps: Palabra[]): Record<FormatoEstilo, string> =>
  ({ corto: ganchoDe(ps, SEGUNDOS_GANCHO.corto * 1000), largo: ganchoDe(ps, SEGUNDOS_GANCHO.largo * 1000) })

/** Corta si la mitad o más de los vídeos duran menos de 3 min. Sin duraciones, larga, como antes. */
export function formatoDe (segundos: Array<number | null | undefined>): FormatoEstilo {
  const s = segundos.filter((x): x is number => typeof x === 'number' && x > 0).sort((a, b) => a - b)
  if (!s.length) return 'largo'
  return s[Math.floor((s.length - 1) / 2)] < MIN_SEGUNDOS ? 'corto' : 'largo'
}

/**
 * LA FORMULA DEL FORMATO NO ES UNA MULETILLA. MEDIDO en la primera ficha de John (06-11-2026): puso
 * «¿Qué pasaría legalmente si…?» entre las muletillas prohibidas y a la vez el bloque pedia usarla,
 * asi que el guion recibia las dos ordenes. Es formula --y no saludo de marca-- si el bloque la pide Y
 * la dicen al arrancar la mitad o mas de los videos. «Hoy, en Canal» abre todos, pero el bloque no la
 * pide; «Suscríbete» puede salir en el bloque, pero no al arrancar: las dos se quedan prohibidas.
 */
export function formulaFuera (ficha: Ficha, cuerpos: string[], avisos: string[] = []): Ficha {
  const plano = (t: string) => palabrasPlanas(t).join(' ')
  const bloque = ' ' + plano(ficha.bloquePrompt) + ' '
  const arranques = cuerpos.map(c => ' ' + palabrasPlanas(c).slice(0, 25).join(' ') + ' ')
  const fuera: string[] = []
  const tics = ficha.ticsQueNoSeCopian.filter(t => {
    const p = plano(t)
    if (p.split(' ').length < 2) return true
    const enBloque = bloque.includes(' ' + p + ' ')
    const alArrancar = arranques.filter(a => a.includes(' ' + p + ' ')).length * 2 >= Math.max(1, arranques.length)
    if (enBloque && alArrancar) { fuera.push(t); return false }
    return true
  })
  if (fuera.length) avisos.push(`No se prohíbe${fuera.length > 1 ? 'n' : ''} ${fuera.map(t => `«${t}»`).join(' ni ')}: es la fórmula del formato, no una muletilla.`)
  return fuera.length ? { ...ficha, ticsQueNoSeCopian: tics } : ficha
}

/**
 * LA FICHA, DESDE LOS TEXTOS YA LEIDOS. La usan los dos caminos: los enlaces (`crearEstilo`) y la
 * carpeta (`crearEstiloDesdeLote`), asi que la prueba de que no copia y el guardado son los mismos.
 */
async function escribirFicha (o: {
  userData: string; id: string; nombre: string; canal?: string; leidos: Leido[]; avisos: string[]
  pedirIA: (sistema: string, prompt: string, maxTokens: number) => Promise<RespuestaIA>
  control: Control; avisar: (p: Progreso) => void; ahora: () => Date
}): Promise<{ estilo: Estilo } | { error: string }> {
  const { leidos, avisos, avisar } = o
  const canal = o.canal || leidos.find(v => v.canal)?.canal || 'el canal'
  const formato = formatoDe(leidos.map(v => v.segundos ?? v.medidas.segundos))
  avisar({ fase: 'ficha', detalle: `La IA lee ${leidos.length} vídeos` })
  const prompt = promptFicha(canal, leidos.map(v => ({
    titulo: v.titulo, segundos: v.segundos, vistas: v.vistas, medidas: v.medidas, gancho: v.ganchos[formato], texto: v.cuerpo
  })), formato)
  let r = await o.pedirIA(SISTEMA_FICHA, prompt, 4000)
  const tokens = { e: r.tokensEntrada || 0, s: r.tokensSalida || 0 }
  let leida = leerFicha(r.texto)
  if (!leida.ficha) {
    avisar({ fase: 'ficha', detalle: 'La ficha llegó mal (' + leida.error + '); se pide otra vez' })
    r = await o.pedirIA(SISTEMA_FICHA, prompt, 4000)
    tokens.e += r.tokensEntrada || 0; tokens.s += r.tokensSalida || 0
    leida = leerFicha(r.texto)
  }
  if (!leida.ficha) return { error: 'La IA no escribió una ficha válida: ' + leida.error }
  if (o.control.cancelado) throw new Cancelado()

  // LA PRUEBA DE QUE NO COPIA, ANTES DE BORRAR LOS TEXTOS: despues ya no se podria hacer.
  const huellas = huellasDe(leidos.map(v => v.cuerpo))
  let ficha = formulaFuera(leida.ficha, leidos.map(v => v.cuerpo), avisos)
  let copias = textoVigilado(ficha).flatMap(t => trozosCopiados(t, huellas))
  if (copias.length) {
    avisar({ fase: 'revision', detalle: `${copias.length} trozo(s) copiaban al canal; se piden con otras palabras` })
    const r2 = await o.pedirIA(SISTEMA_FICHA, promptCorregirCopias(JSON.stringify(ficha), copias), 4000)
    tokens.e += r2.tokensEntrada || 0; tokens.s += r2.tokensSalida || 0
    const otra = leerFicha(r2.texto)
    if (otra.ficha) ficha = otra.ficha
    copias = textoVigilado(ficha).flatMap(t => trozosCopiados(t, huellas))
    if (copias.length) {
      const q = quitarCopias(ficha, huellas)
      ficha = q.ficha
      avisos.push(`Se quitaron ${q.quitadas} frase(s) de la ficha que copiaban al canal.`)
    }
  }
  const momento = o.ahora().toISOString()
  const estilo: Estilo = {
    version: 1, id: o.id, nombre: (o.nombre || canal).trim().slice(0, 80), canal, creado: momento, actualizado: momento,
    // Ni el texto ni el gancho de cada video se guardan: solo de donde salio y sus medidas.
    videos: leidos.map(v => ({ url: v.url, id: v.id, titulo: v.titulo, segundos: v.segundos, vistas: v.vistas, canal: v.canal, texto: v.texto, medidas: v.medidas })),
    medidas: mediaDe(leidos.map(v => v.medidas)), ficha,
    modelo: { proveedor: r.proveedor, tokensEntrada: tokens.e || undefined, tokensSalida: tokens.s || undefined },
    avisos, formato
  }
  guardarEstilo(o.userData, estilo)
  avisar({ fase: 'listo', detalle: estilo.nombre })
  return { estilo }
}

export async function crearEstilo (o: {
  userData: string; nombre: string; canal?: string; videos: VideoFuente[]
  ejecutar: Ejecutar; control: Control; node: string | null
  pedirIA: (sistema: string, prompt: string, maxTokens: number) => Promise<RespuestaIA>
  transcribir?: (rutaAudio: string) => Promise<any>
  avisar?: (p: Progreso) => void
  ahora?: () => Date
}): Promise<{ success: boolean; estilo?: Estilo; error?: string; cancelado?: boolean }> {
  const avisar = (p: Progreso) => { try { o.avisar?.(p) } catch {} }
  const ahora = o.ahora || (() => new Date())
  const videos = o.videos.slice(0, MAX_VIDEOS)
  if (videos.length < MIN_VIDEOS) return { success: false, error: `Hacen falta ${MIN_VIDEOS} vídeos como mínimo; hay ${videos.length}.` }
  const id = idDe(o.nombre || o.canal || 'estilo', ahora())
  const trabajo = path.join(carpetaDe(o.userData), '_trabajo', id)
  const avisos: string[] = []
  try {
    fs.mkdirSync(trabajo, { recursive: true })
    const leidos: Leido[] = []
    for (let i = 0; i < videos.length; i++) {
      if (o.control.cancelado) throw new Cancelado()
      const v = videos[i]
      avisar({ fase: 'texto', hechos: i, total: videos.length, detalle: v.titulo || v.url })
      const r = await sacarTexto(v, i, trabajo, {
        ejecutar: o.ejecutar, control: o.control, node: o.node, transcribir: o.transcribir,
        avisar: m => avisar({ fase: 'texto', hechos: i, total: videos.length, detalle: m })
      })
      if (o.control.cancelado) throw new Cancelado()
      if (!r) { avisos.push(`Sin texto: «${v.titulo || v.url}»`); continue }
      const info = Object.fromEntries(Object.entries(r.info).filter(([, x]) => x != null && x !== ''))
      const texto = r.puntuadas || r.palabras
      leidos.push({ ...v, ...info, texto: r.fuente, medidas: medirConTexto(r.palabras, r.puntuadas), ganchos: ganchosDe(texto), cuerpo: textoDe(texto) })
    }
    if (leidos.length < MIN_VIDEOS) {
      return { success: false, error: `Solo se pudo leer el texto de ${leidos.length} vídeo(s); hacen falta ${MIN_VIDEOS}. ${avisos.join(' · ')}`.trim() }
    }
    const hecha = await escribirFicha({ userData: o.userData, id, nombre: o.nombre, canal: o.canal, leidos, avisos,
      pedirIA: o.pedirIA, control: o.control, avisar, ahora })
    if ('error' in hecha) return { success: false, error: hecha.error }
    const estilo = hecha.estilo
    return { success: true, estilo }
  } catch (e: any) {
    if (e instanceof Cancelado || o.control.cancelado) {
      avisar({ fase: 'cancelado' })
      return { success: false, cancelado: true, error: 'Cancelado.' }
    }
    avisar({ fase: 'error', detalle: e?.message || String(e) })
    return { success: false, error: e?.message || String(e) }
  } finally {
    // SE BORRA SIEMPRE: bien, mal o cancelado. Los textos y audios del canal no se quedan.
    try { fs.rmSync(trabajo, { recursive: true, force: true }) } catch {}
  }
}


// ── DESDE UNA CARPETA DE VIDEOS ─────────────────────────────────────────────────────────────
//
// John (06-11-2026): los vídeos de TikTok y Facebook los baja él a una carpeta, y aquí se
// transcriben, se revisan y se crea la ficha. Por qué así: listar un perfil de TikTok falla con
// muchas cuentas (MEDIDO: @nasa sí, @tiktok y @bbcnews no) y Facebook no deja listar una página.
//
// LO QUE SE GUARDA: solo el texto de Whisper, con el tiempo de cada palabra, en
// `<userData>/estilos/_cargas/<id>.json`. Se borra solo a los 5 días (`barrerCargas`). Los vídeos
// de John NO se copian ni se tocan: se leen donde están.

export const DIAS_CARGA = 5
const MIN_PALABRAS_CARGA = 20
export const carpetaCargas = (userData: string) => path.join(carpetaDe(userData), '_cargas')
const EXT_MEDIA = /\.(mp4|mov|m4v|webm|mkv|avi|mp3|m4a|wav|aac|ogg|opus|flac)$/i
const ID_LOTE = /^carga-\d{14}(-\d{1,3})?$/

type VideoGuardado = {
  ruta: string; nombre: string; segundos: number | null; palabras: Palabra[]
  /** Lo que arregló la corrección automática de Whisper: la base sobre la que John revisa. */
  autoCorregido?: string; cambiosAuto?: number
  /** Lo que corrigió John a mano: manda sobre todo lo demás. */
  corregido?: string; descartado?: boolean; error?: string
}
type LoteGuardado = { version: 1; id: string; carpeta: string; creado: string; videos: VideoGuardado[] }

/** Los vídeos y audios de una carpeta, sin entrar en subcarpetas, por orden de nombre. */
export function archivosDeCarpeta (carpeta: string, max = 60): ArchivoCarpeta[] {
  let nombres: string[] = []
  try { nombres = fs.readdirSync(carpeta) } catch { return [] }
  const salida: ArchivoCarpeta[] = []
  for (const nombre of nombres.sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))) {
    if (!EXT_MEDIA.test(nombre)) continue
    const ruta = path.join(carpeta, nombre)
    try {
      const st = fs.statSync(ruta)
      if (st.isFile() && st.size > 0) salida.push({ ruta, nombre, bytes: st.size })
    } catch {}
    if (salida.length >= max) break
  }
  return salida
}

function rutaLote (userData: string, id: string): string {
  if (!ID_LOTE.test(String(id || ''))) throw new Error('id de carga no válido')
  return path.join(carpetaCargas(userData), id + '.json')
}
function escribirLote (userData: string, l: LoteGuardado): void {
  const ruta = rutaLote(userData, l.id)
  fs.mkdirSync(path.dirname(ruta), { recursive: true })
  fs.writeFileSync(ruta + '.tmp', JSON.stringify(l), 'utf8')
  fs.renameSync(ruta + '.tmp', ruta)
}
function leerLoteGuardado (userData: string, id: string): LoteGuardado | null {
  try {
    const l = JSON.parse(fs.readFileSync(rutaLote(userData, id), 'utf8'))
    return l && l.version === 1 && Array.isArray(l.videos) ? l : null
  } catch { return null }
}
const seBorraDe = (creado: string) => new Date(Date.parse(creado) + DIAS_CARGA * 86400000).toISOString()
/** El texto que John ve al abrir un vídeo: el de Whisper, ya corregido por la IA si se pudo. */
const textoBase = (v: VideoGuardado) => v.autoCorregido ?? textoDe(v.palabras)
const usable = (v: VideoGuardado) => !v.descartado && !v.error && v.palabras.length >= MIN_PALABRAS_CARGA

/** Lo que ve la pantalla: el texto de cada vídeo, sin los tiempos de cada palabra. */
export function vistaDeLote (l: LoteGuardado): Lote {
  return {
    id: l.id, carpeta: l.carpeta, creado: l.creado, seBorra: seBorraDe(l.creado),
    videos: l.videos.map(v => ({
      ruta: v.ruta, nombre: v.nombre, segundos: v.segundos, palabras: v.palabras.length,
      texto: v.corregido ?? textoBase(v), corregido: v.corregido != null, descartado: !!v.descartado, error: v.error,
      corregidoPorIA: v.autoCorregido != null ? (v.cambiosAuto || 0) : 0
    }))
  }
}
export function leerLote (userData: string, id: string): Lote | null {
  const l = leerLoteGuardado(userData, id)
  return l ? vistaDeLote(l) : null
}
export function listarLotes (userData: string): ResumenLote[] {
  let ficheros: string[] = []
  try { ficheros = fs.readdirSync(carpetaCargas(userData)).filter(f => f.endsWith('.json')) } catch { return [] }
  const salida: ResumenLote[] = []
  for (const f of ficheros) {
    const l = leerLoteGuardado(userData, f.slice(0, -5))
    if (l) salida.push({ id: l.id, carpeta: l.carpeta, creado: l.creado, seBorra: seBorraDe(l.creado), videos: l.videos.length, validos: l.videos.filter(usable).length })
  }
  return salida.sort((a, b) => b.creado.localeCompare(a.creado))
}

/** Lo que John corrige a mano: el texto de un vídeo, o descartarlo. Los tiempos no se tocan. */
export function corregirLote (userData: string, id: string, cambios: Array<{ ruta: string; texto?: string; descartado?: boolean }>): Lote | null {
  const l = leerLoteGuardado(userData, id)
  if (!l) return null
  for (const c of Array.isArray(cambios) ? cambios : []) {
    const v = l.videos.find(x => x.ruta === c?.ruta)
    if (!v) continue
    if (typeof c.texto === 'string') {
      const t = c.texto.replace(/\s+/g, ' ').trim()
      v.corregido = t && t !== textoBase(v) ? t.slice(0, 60000) : undefined
    }
    if (typeof c.descartado === 'boolean') v.descartado = c.descartado
  }
  escribirLote(userData, l)
  return vistaDeLote(l)
}

export function borrarLote (userData: string, id: string): boolean {
  try { fs.rmSync(rutaLote(userData, id), { force: true }); return true } catch { return false }
}

/**
 * EL BARRIDO DE LOS 5 DIAS. Se mira la fecha de DENTRO del fichero, no la del disco: corregir un
 * texto reescribe el fichero y no puede alargarle la vida. Lo que no se puede leer se borra por
 * la fecha del disco, y un `.tmp` de un cierre a medias, siempre.
 */
export function barrerCargas (userData: string, ahora = new Date(), dias = DIAS_CARGA): number {
  const dir = carpetaCargas(userData)
  const limite = ahora.getTime() - dias * 86400000
  let n = 0
  let ficheros: string[] = []
  try { ficheros = fs.readdirSync(dir) } catch { return 0 }
  for (const f of ficheros) {
    const ruta = path.join(dir, f)
    try {
      let viejo = f.endsWith('.tmp')
      if (!viejo && f.endsWith('.json')) {
        const l = leerLoteGuardado(userData, f.slice(0, -5))
        const fecha = l ? Date.parse(l.creado) : fs.statSync(ruta).mtimeMs
        viejo = !Number.isFinite(fecha) || fecha < limite
      }
      if (viejo) { fs.rmSync(ruta, { force: true }); n++ }
    } catch {}
  }
  return n
}

const segundosDeWhisper = (datos: any): number | null => {
  const fin = Math.max(0, ...((datos && Array.isArray(datos.segments)) ? datos.segments : []).map((s: any) => Number(s?.end) || 0))
  return fin > 0 ? Math.round(fin) : null
}
const sello = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/**
 * TRANSCRIBIR LA CARPETA, uno por uno. El lote se guarda después de CADA vídeo: si Cipher se cierra
 * a mitad, lo transcrito no se pierde. Cancelar sí lo borra: cancelar es «no quiero esto».
 */
export async function transcribirLote (o: {
  userData: string; carpeta: string; archivos: string[]
  transcribir: (ruta: string) => Promise<any>
  /**
   * LA MISMA CORRECCION DE WHISPER QUE EL RESTO DE CIPHER (`corregirTranscripcion` en index.ts):
   * arregla lo que oyo mal --«sus denazaré» es «Jesús de Nazaret»-- antes de que John revise.
   * Devuelve null si no se aplico (sin clave, sin respuesta, o no paso su control): entonces se
   * queda el texto de Whisper. Nunca para la carga.
   */
  corregir?: (texto: string) => Promise<{ texto: string; cambios: number } | null>
  control: Control; avisar?: (p: Progreso) => void; ahora?: () => Date
}): Promise<{ success: boolean; lote?: Lote; error?: string; cancelado?: boolean }> {
  const avisar = (p: Progreso) => { try { o.avisar?.(p) } catch {} }
  const ahora = o.ahora || (() => new Date())
  const archivos = Array.from(new Set((o.archivos || []).filter(a => typeof a === 'string' && a)))
  if (archivos.length < MIN_VIDEOS || archivos.length > MAX_VIDEOS) {
    return { success: false, error: `Elige de ${MIN_VIDEOS} a ${MAX_VIDEOS} vídeos; hay ${archivos.length}.` }
  }
  let id = 'carga-' + sello(ahora())
  for (let k = 2; fs.existsSync(rutaLote(o.userData, id)) && k < 100; k++) id = 'carga-' + sello(ahora()) + '-' + k
  const lote: LoteGuardado = { version: 1, id, carpeta: o.carpeta, creado: ahora().toISOString(), videos: [] }
  try {
    for (let i = 0; i < archivos.length; i++) {
      if (o.control.cancelado) throw new Cancelado()
      const ruta = archivos[i]
      const nombre = path.basename(ruta)
      avisar({ fase: 'texto', hechos: i, total: archivos.length, detalle: nombre })
      let datos: any = null
      try { datos = await o.transcribir(ruta) } catch {}
      if (o.control.cancelado) throw new Cancelado()
      const palabras = datos ? palabrasDeWhisper(datos) : []
      const v: VideoGuardado = { ruta, nombre, segundos: datos ? segundosDeWhisper(datos) : null, palabras }
      if (!datos) v.error = 'Whisper no pudo transcribirlo'
      else if (palabras.length < MIN_PALABRAS_CARGA) v.error = `casi no se oye voz (${palabras.length} palabras)`
      else if (o.corregir) {
        avisar({ fase: 'texto', hechos: i, total: archivos.length, detalle: `${nombre}: se corrige lo que Whisper oyó mal` })
        const crudo = textoDe(palabras)
        let c: { texto: string; cambios: number } | null = null
        try { c = await o.corregir(crudo) } catch {}
        const t = c && typeof c.texto === 'string' ? c.texto.replace(/\s+/g, ' ').trim() : ''
        if (t && t !== crudo) { v.autoCorregido = t; v.cambiosAuto = Math.max(0, Number(c!.cambios) || 0) }
        if (o.control.cancelado) throw new Cancelado()
      }
      lote.videos.push(v)
      escribirLote(o.userData, lote)
    }
    avisar({ fase: 'listo', detalle: `${lote.videos.filter(usable).length} de ${archivos.length} vídeos con texto` })
    return { success: true, lote: vistaDeLote(lote) }
  } catch (e: any) {
    try { fs.rmSync(rutaLote(o.userData, id), { force: true }) } catch {}
    if (e instanceof Cancelado || o.control.cancelado) {
      avisar({ fase: 'cancelado' })
      return { success: false, cancelado: true, error: 'Cancelado.' }
    }
    avisar({ fase: 'error', detalle: e?.message || String(e) })
    return { success: false, error: e?.message || String(e) }
  }
}

/** El gancho con el texto corregido: tantas palabras como dijo en esos segundos según Whisper. */
function ganchosDeGuardado (v: VideoGuardado): Record<FormatoEstilo, string> {
  const texto = v.corregido || v.autoCorregido
  if (!texto) return ganchosDe(v.palabras)
  const ini = v.palabras.length ? v.palabras[0].ms : 0
  const corte = (seg: number) => v.palabras.filter(p => p.ms - ini < seg * 1000).length
  const ps = texto.split(/\s+/)
  return { corto: ps.slice(0, corte(SEGUNDOS_GANCHO.corto)).join(' '), largo: ps.slice(0, corte(SEGUNDOS_GANCHO.largo)).join(' ') }
}

/** La ficha desde una carga ya transcrita (y quizá corregida). La carga NO se borra: vive sus 5 días. */
export async function crearEstiloDesdeLote (o: {
  userData: string; idLote: string; nombre: string
  pedirIA: (sistema: string, prompt: string, maxTokens: number) => Promise<RespuestaIA>
  control: Control; avisar?: (p: Progreso) => void; ahora?: () => Date
}): Promise<{ success: boolean; estilo?: Estilo; error?: string; cancelado?: boolean }> {
  const avisar = (p: Progreso) => { try { o.avisar?.(p) } catch {} }
  const ahora = o.ahora || (() => new Date())
  const l = leerLoteGuardado(o.userData, o.idLote)
  if (!l) return { success: false, error: `Esa carga ya no existe: las transcripciones se borran a los ${DIAS_CARGA} días.` }
  const nombre = String(o.nombre || '').trim()
  if (!nombre) return { success: false, error: 'Ponle nombre a la ficha.' }
  const buenos = l.videos.filter(usable).slice(0, MAX_VIDEOS)
  if (buenos.length < MIN_VIDEOS) {
    return { success: false, error: `Hacen falta ${MIN_VIDEOS} vídeos con texto y sin descartar; esta carga tiene ${buenos.length}.` }
  }
  const leidos: Leido[] = buenos.map((v, i) => {
    const medidas = medir(v.palabras)
    return {
      url: v.ruta, id: 'archivo-' + (i + 1), titulo: v.nombre.replace(/\.[^.]+$/, ''),
      segundos: v.segundos ?? medidas.segundos, vistas: null,
      texto: 'whisper' as const, medidas, ganchos: ganchosDeGuardado(v), cuerpo: v.corregido || textoBase(v)
    }
  })
  try {
    const hecha = await escribirFicha({ userData: o.userData, id: idDe(nombre, ahora()), nombre, canal: nombre, leidos, avisos: [],
      pedirIA: o.pedirIA, control: o.control, avisar, ahora })
    if ('error' in hecha) { avisar({ fase: 'error', detalle: hecha.error }); return { success: false, error: hecha.error } }
    return { success: true, estilo: hecha.estilo }
  } catch (e: any) {
    if (e instanceof Cancelado || o.control.cancelado) {
      avisar({ fase: 'cancelado' })
      return { success: false, cancelado: true, error: 'Cancelado.' }
    }
    avisar({ fase: 'error', detalle: e?.message || String(e) })
    return { success: false, error: e?.message || String(e) }
  }
}
