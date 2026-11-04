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
        const msg = ultimoError || `yt-dlp termino con codigo ${codigo}`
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
