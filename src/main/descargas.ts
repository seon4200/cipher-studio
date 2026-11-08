/**
 * EL MOTOR DE DESCARGA · de un enlace de TikTok, Facebook o Instagram a un fichero tuyo.
 *
 * DE DONDE SALE. La herramienta es el `yt-dlp.exe` que ya estaba verificado por SHA-256 en
 * `cipher-download-lab`, probado contra las cuatro redes. Lo que NO se reutiliza es su
 * lanzador de PowerShell: guarda en `downloads/<plataforma>/<intento>` --no en las carpetas
 * del usuario--, lleva rutas absolutas de esa maquina, y despues de bajar el video lo
 * DECODIFICA ENTERO y saca tres capturas para auditarlo. Eso es un laboratorio de pruebas;
 * aqui solo hace falta el video.
 *
 * DONDE CAEN LOS FICHEROS. En `userData`, nunca en el repositorio: el repo se sincroniza y
 * un mp4 bajado de una red social no tiene por que viajar en el.
 *
 *   <userData>/descargas/ideas/2026-11-04/20261104-1530-tiktok.mp4
 *   <userData>/descargas/intros/2026-11-04/...
 *
 * El dia va en la carpeta y la fecha entera en el nombre. Es redundante a proposito: asi el
 * fichero sigue diciendo cuando se bajo aunque lo saques de su carpeta.
 */
import path from 'path'
import fs from 'fs'
import { spawn } from 'child_process'

/** Las dos gavetas. El renderer manda una de estas dos y nada mas. */
export const CARPETAS = { ideas: 'ideas', intros: 'intros' } as const
export type Carpeta = keyof typeof CARPETAS

export type ProgresoDescarga = {
  fase: 'preparando' | 'descargando' | 'listo' | 'error'
  porcentaje?: number
  detalle?: string
}

/**
 * De donde se saca el nombre de la red: del host, no de lo que diga la pagina.
 * `www.tiktok.com` -> `tiktok`. Si no se reconoce, se queda `web`, que es honesto.
 */
export function redDe (url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
    // `youtu.be` no contiene «youtube», y `fb.watch` no contiene «facebook»: los enlaces
    // cortos que de verdad reparten las redes no llevan su nombre entero. Lo caza su prueba.
    const CORTOS: Record<string, string> = {
      'youtu.be': 'youtube', 'fb.watch': 'facebook', 'vm.tiktok.com': 'tiktok',
      'instagr.am': 'instagram', 't.co': 'twitter', 'x.com': 'twitter'
    }
    if (CORTOS[host]) return CORTOS[host]
    for (const red of ['tiktok', 'instagram', 'facebook', 'youtube', 'twitter', 'vimeo']) {
      if (host.includes(red)) return red
    }
    return host.split('.')[0].replace(/[^a-z0-9]/g, '') || 'web'
  } catch { return 'web' }
}

/** El dia, para la carpeta: 2026-11-04. En hora local, que es la del usuario. */
export function diaDe (d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/**
 * El nombre del fichero: fecha, hora y red.
 *
 * LA HORA NO ES UN ADORNO. Con la fecha sola, dos descargas del mismo dia se llamarian
 * igual y la segunda machacaria a la primera o se quedaria sin bajar. Los segundos entran
 * por lo mismo: dos enlaces seguidos caen dentro del mismo minuto.
 */
export function nombreDe (url: string, d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const fecha = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
  const hora = `${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
  return `${fecha}-${hora}-${redDe(url)}`
}

/** La carpeta de hoy dentro de la gaveta elegida. Se crea si no existe. */
export function carpetaDestino (userData: string, carpeta: Carpeta, d = new Date()): string {
  const destino = path.join(userData, 'descargas', CARPETAS[carpeta], diaDe(d))
  fs.mkdirSync(destino, { recursive: true })
  return destino
}

/**
 * Donde vive `yt-dlp`. Se mira primero junto a la app --para cuando CIPHER se empaquete-- y
 * despues el laboratorio, que es donde esta hoy y donde se verifico su firma.
 */
export function buscarYtDlp (userData: string): string | null {
  const candidatos = [
    path.join(userData, 'tools', 'yt-dlp', 'yt-dlp.exe'),
    path.join('C:', 'graphify', 'cipher-download-lab', 'tools', 'yt-dlp', 'yt-dlp.exe')
  ]
  for (const c of candidatos) { if (fs.existsSync(c)) return c }
  return null
}

/** Lo que se acepta como enlace. Igual de estricto que el lanzador del laboratorio. */
export function enlaceValido (url: string): boolean {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url.trim())) return false
  try { new URL(url.trim()); return true } catch { return false }
}

// ── LO QUE DICE YT-DLP, DICHO PARA QUIEN DESCARGA ─────────────────────────────────────────
//
// yt-dlp responde en ingles y para programadores: «[Instagram] DeuAh7mgqCf: This content isn't
// available to everyone: It can't be seen by certain audiences». Eso llegaba tal cual a la caja
// roja de DESCARGAS (04-11-2026) y no decia ni que habia pasado ni que hacer.
//
// Aqui solo se traducen los casos que se conocen; uno desconocido se enseña como viene, porque
// inventarle una causa seria peor que no explicarlo. El original se conserva al final, corto, por
// si hay que buscarlo.

const NOMBRE_RED: Record<string, string> = {
  instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube',
  twitter: 'X (Twitter)', vimeo: 'Vimeo',
}

type Caso = { busca: RegExp; dice: (red: string) => string }

const CASOS: Caso[] = [
  { // AMBIGUO A PROPOSITO: Instagram dice «rate-limit reached OR login required» sin aclarar cual.
    // Decir «restringida» seria afirmar algo que no dijo.
    busca: /rate.?limit.*(login|log in)|(login|log in).*rate.?limit/i,
    dice: red => `${red} no dejó descargarla: o la publicación está restringida y pide una cuenta iniciada, o está frenando las descargas. Espera unos minutos y, si sigue igual, prueba con otro enlace.` },
  { // Restringido por edad o por audiencia: hace falta una cuenta iniciada.
    busca: /isn'?t available to everyone|can'?t be seen by certain audiences|age.?restricted|confirm your age|inappropriate for some users|login required|log ?in to|sign in to|requires? (a )?login|restricted video|cookies.*(authenticat|needed)/i,
    dice: red => `Esta publicación de ${red} está restringida (por edad o porque su autor la limitó a ciertas audiencias) y solo se ve con una cuenta iniciada. Cipher descarga sin sesión, así que no se puede bajar. Prueba con otro enlace.` },
  { // Cuenta o video privados.
    busca: /private (video|account|post)|this account is private|is private/i,
    dice: red => `Esta publicación de ${red} es privada: solo la ven quienes siguen a esa cuenta, y Cipher no puede descargarla.` },
  { // Borrado o inexistente.
    busca: /video unavailable|has been removed|no longer available|does not exist|not found|404|deleted/i,
    dice: red => `Esta publicación de ${red} ya no existe o fue retirada. Comprueba el enlace.` },
  { // La red esta frenando: hay que esperar.
    busca: /429|too many requests|rate.?limit|temporarily (blocked|unavailable)|try again later/i,
    dice: red => `${red} está frenando las descargas por haber hecho muchas seguidas. Espera unos minutos y vuelve a intentarlo.` },
  { // El enlace no es de un video.
    busca: /unsupported url|no video (formats )?found|there is no video in this post|no media found/i,
    dice: red => `Ese enlace de ${red} no lleva a un vídeo que se pueda descargar (puede ser una foto, un perfil o una lista).` },
]

/**
 * El mensaje que ve el usuario. `red` es la de `redDe(url)`; si no se conoce, se dice «la red».
 */
export function explicarErrorDescarga (linea: string, red: string): string {
  const original = String(linea || '').replace(/^ERROR:\s*/i, '').trim()
  const nombre = NOMBRE_RED[red] || 'la red'
  for (const c of CASOS) if (c.busca.test(original)) {
    const corto = original.length > 140 ? original.slice(0, 140) + '…' : original
    return c.dice(nombre) + ' (detalle: ' + corto + ')'
  }
  return original || 'La descarga falló sin decir por qué.'
}

export type ResultadoDescarga = {
  success: boolean
  filePath?: string
  carpeta?: string
  error?: string
}

/**
 * Baja un video. `avisar` recibe el progreso segun llega, para que la interfaz no parezca
 * colgada en un video de 80 MB.
 */
export function descargar (opciones: {
  url: string
  carpeta: Carpeta
  userData: string
  ffmpeg?: string
  avisar?: (p: ProgresoDescarga) => void
}): Promise<ResultadoDescarga> {
  const { url, carpeta, userData, avisar } = opciones
  const diga = (p: ProgresoDescarga) => { try { avisar && avisar(p) } catch (e) {} }

  return new Promise((resolve) => {
    const limpio = String(url || '').trim()
    if (!enlaceValido(limpio)) {
      return resolve({ success: false, error: 'El enlace tiene que empezar por https://' })
    }
    if (!(carpeta in CARPETAS)) {
      return resolve({ success: false, error: 'Carpeta desconocida: ' + carpeta })
    }
    const yt = buscarYtDlp(userData)
    if (!yt) {
      return resolve({ success: false, error: 'No se encuentra yt-dlp.exe' })
    }

    const ahora = new Date()
    const destino = carpetaDestino(userData, carpeta, ahora)
    const base = nombreDe(limpio, ahora)
    diga({ fase: 'preparando', detalle: base })

    const args = [
      '--no-playlist',          // un enlace es UN video, aunque apunte a una lista
      '--no-overwrites',
      '--newline',              // el progreso, linea a linea, para poder leerlo
      '--progress',
      '--retries', '2',
      '--fragment-retries', '2',
      // bv+ba/b: la mejor imagen con el mejor sonido y, si vienen juntos, el mejor de los dos
      '--format', 'bv+ba/b',
      // ...PERO 1080 COMO MUCHO. Sin esto YouTube daba 4K en AV1: MEDIDO el 06-11-2026, un video de
      // 13 min pesaba 515 MB en 4K y 94 MB en 1080p, y el montaje no necesita mas. `res` es el LADO
      // CORTO, asi que un vertical de TikTok sigue en 1080x1920 (con `height<=1080` bajaria a 720).
      '-S', 'res:1080',
      '--output', path.join(destino, base + '.%(ext)s'),
      '--print', 'after_move:__RUTA__%(filepath)s'
    ]
    if (opciones.ffmpeg) args.push('--ffmpeg-location', opciones.ffmpeg)
    // EL ENLACE VA COMO ARGUMENTO, NO DENTRO DE UNA ORDEN DE CONSOLA. Con `spawn` y una
    // lista de argumentos no hay interprete que pueda leer nada raro dentro de la direccion.
    args.push(limpio)

    const proc = spawn(yt, args, { windowsHide: true })
    let rutaFinal = ''
    let ultimoError = ''

    const mirar = (texto: string) => {
      for (const linea of texto.split(/\r?\n/)) {
        if (!linea.trim()) continue
        if (linea.startsWith('__RUTA__')) { rutaFinal = linea.slice(8).trim(); continue }
        const pct = linea.match(/\[download\]\s+(\d{1,3}(?:\.\d)?)%/)
        if (pct) {
          diga({ fase: 'descargando', porcentaje: parseFloat(pct[1]), detalle: base })
        } else if (/^ERROR/i.test(linea)) {
          ultimoError = linea.trim()
        }
      }
    }
    proc.stdout.on('data', d => mirar(String(d)))
    proc.stderr.on('data', d => mirar(String(d)))

    proc.on('error', (e) => {
      diga({ fase: 'error', detalle: e.message })
      resolve({ success: false, error: 'No se pudo lanzar yt-dlp: ' + e.message })
    })

    proc.on('close', (codigo) => {
      // SI `--print` NO DIJO NADA, SE MIRA EL DISCO. Hay extractores que no pasan por
      // `after_move`, y entonces el video esta bajado pero nadie sabria decir donde.
      if (!rutaFinal) {
        try {
          const hallado = fs.readdirSync(destino).find(f => f.startsWith(base))
          if (hallado) rutaFinal = path.join(destino, hallado)
        } catch (e) {}
      }
      if (codigo === 0 && rutaFinal && fs.existsSync(rutaFinal)) {
        diga({ fase: 'listo', porcentaje: 100, detalle: path.basename(rutaFinal) })
        resolve({ success: true, filePath: rutaFinal, carpeta: destino })
      } else {
        // Lo que ve el usuario va traducido; el original de yt-dlp sigue al final, entre
        // parentesis, para poder buscarlo. Uno que no se conoce se enseña tal cual.
        const msg = ultimoError
          ? explicarErrorDescarga(ultimoError, redDe(limpio))
          : `yt-dlp termino con codigo ${codigo}`
        diga({ fase: 'error', detalle: msg })
        resolve({ success: false, error: msg })
      }
    })
  })
}

/** Lo que ya hay bajado, lo mas nuevo primero, para poder enseñarlo sin volver a la red. */
export function listar (userData: string, carpeta: Carpeta): Array<{
  nombre: string; ruta: string; dia: string; bytes: number
}> {
  const raiz = path.join(userData, 'descargas', CARPETAS[carpeta])
  const salida: Array<{ nombre: string; ruta: string; dia: string; bytes: number }> = []
  let dias: string[] = []
  try { dias = fs.readdirSync(raiz).sort().reverse() } catch { return salida }
  for (const dia of dias) {
    let ficheros: string[] = []
    try { ficheros = fs.readdirSync(path.join(raiz, dia)).sort().reverse() } catch { continue }
    for (const f of ficheros) {
      // Los `.info.json` y los restos a medio bajar no son videos del usuario.
      // Las miniaturas (.thumb.jpg) las genera el listado al lado del video: no son
      // descargas del usuario y no deben salir como si lo fueran.
      if (/\.(json|part|ytdl)$/i.test(f) || /\.thumb\.jpg$/i.test(f)) continue
      const ruta = path.join(raiz, dia, f)
      let bytes = 0
      try { bytes = fs.statSync(ruta).size } catch (e) {}
      salida.push({ nombre: f, ruta, dia, bytes })
    }
  }
  return salida
}
