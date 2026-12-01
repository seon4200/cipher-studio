// LO PRIMERO: sin ventanas negras al lanzar ffmpeg, yt-dlp, python... (ver `ocultar-consolas.ts`).
import './ocultar-consolas'
import { app, BrowserWindow, ipcMain, dialog, safeStorage, shell, clipboard, screen } from 'electron'
import { registrar as registrarTendencias, RAIZ_NOTICIAS_POR_DEFECTO, votar as votarTendencias } from './tendencias'
import { piezasListas as piezasListasDeTendencias } from './publicar/tendencias-puente'
import { guardarCola, leerCola, type ColaGuardada } from './publicar/cola-store'
import { construirPrompt, caracteresPara, type MinutosGuion } from '../shared/duracion-guion'
import path from 'path'
import { construirAjustes, type AjustesVideo } from './ajustes-video'
import { spawn, exec } from 'child_process'
import { once } from 'events'
import { createHash } from 'crypto'
import fs from 'fs'
import { pathToFileURL } from 'url'
import { getVideoDuration, generateVideoThumbnail, formatTimeMinutesSeconds } from './services/ffmpeg'
import { configPuenteDesdeEnv, esVozOmniVoice, generarVozOmniVoice, vocesOmniVoice } from './services/omnivoicePuente'
import { fal } from '@fal-ai/client'
import { BuildRunner } from './build/runner'
import { createSceneDirector } from './build/director'
import { deepseekDirector } from './director/deepseek'
import { chatGPTDirector } from './director/chatgpt'
import { SiwcError, SiwcRuntime } from './siwc/runtime'
import { DEFAULT_DEEPSEEK_MODEL } from '../shared/director-provider'
import { atomicJson, readJson, projectBusy, claimProject, loadPlan, savePlan } from './build/storage'
import { stockSearchReformulationError } from '../shared/build-plan'
import { ProjectLocationStore } from './project-location'
import { getVisualsReadiness } from './visuals/readiness'
import { editVisualsDemoText, getVisualsDemoState, runVisualsDemo } from './visuals/demo'
import { directVisualsFromProject } from './visuals/orchestrator'
import { buildLocalMix, validateLocalMixExport } from './visuals/mix-project'
import { prepararStockParaMezcla } from './visuals/preparar-stock'
import { comprobarVerificacion } from './visuals/imagenes-escena'
import { normalizarVerificadorFotos } from '../shared/image-verification'
import { configurarRegistroClaves, estadoClaves } from './gemini-claves'
import { JevClient } from './visuals/jev'
import { JevKeyStore } from './visuals/jev-key-store'
import { PaginasStore } from './publicar/paginas-store'
import { CanalesStore } from './publicar/canales-store'
import { estadoActual as estadoDeYoutube, guardarCredenciales as guardarCredencialesYoutube,
  conectarCanal as conectarCanalYoutube, cancelarConexion as cancelarConexionYoutube,
  elegirActivo as elegirCanalYoutube, quitarCanal as quitarCanalYoutube,
  desconectar as desconectarYoutube, subirVideoACanal } from './publicar/servicio-youtube'
import { ErrorPublicar } from './publicar/facebook'
import { conectar as conectarPublicar, desconectar as desconectarPublicar,
  elegirActiva as elegirActivaPublicar, estadoActual as estadoDePublicar,
  publicarImagen as publicarImagenEnPagina,
  publicarVideoDePagina as publicarVideoEnPagina,
  programadasDeTodas, cancelarDePagina } from './publicar/servicio'
import { cutMedia, probe } from './build/media'
import { entradaDeClip, filtroDeVelocidad } from './export-entrada'
import { guardarCrear, leerCrear, cerrarCrear, montajeCortado, descartarMontajeCortado } from './crear-ia-guardado'
import { crearRegistro, mismaCarpeta } from './ventanas'
import { nombreDeTitulo, type EstadoVentanas } from '../shared/titulo-ventana'
import { randomUUID } from 'crypto'
// Keep persistent projects, SIWC profiles, and the Visuales library under the
// same userData folder in dev and packaged launches.
app.setName('cipher-studio')
app.setPath('userData', path.join(app.getPath('appData'), 'cipher-studio'))
const buildRunner = new BuildRunner()
const siwc = new SiwcRuntime({ userDataPath: app.getPath('userData'), safeStorage, openExternal: value => shell.openExternal(value) })
const projectLocations = new ProjectLocationStore(app.getPath('userData'))
const jevKeyStore = new JevKeyStore(app.getPath('userData'), safeStorage)
const jev = new JevClient(() => jevKeyStore.readForRequest())
const paginasPublicar = new PaginasStore(app.getPath('userData'), safeStorage)
const canalesYoutube = new CanalesStore(app.getPath('userData'), safeStorage)

// Construir "file:///" concatenando la ruta FALLA con espacios, acentos y '#'. Medido en un
// Chromium real con webSecurity:false, cargando un video desde
// ".../prueba url/acentuacion nandu/video de prueba #1.mp4":
//   file:///<ruta>          -> MEDIA_ELEMENT_ERROR: Format error
//   file:///encodeURI(...)  -> MEDIA_ELEMENT_ERROR (no escapa '#', que corta la URL como ancla)
//   pathToFileURL(...)      -> CARGA
// Hoy no se nota porque el proyecto vive en C:\Proyectos\mi-app\cipher-studio, sin espacios
// ni acentos. En C:\Users\Jose\... o "Archivos de programa" no se reproduciria NADA.
// Hace el replace de barras por dentro, asi que las llamadas ya no lo necesitan.
const urlDeRuta = (p: string) => pathToFileURL(p).href

// Helper to manually load .env file in main process from multiple potential paths
let envLoaded = false
function loadEnv(force = false) {
  if (envLoaded && !force) return
  const possiblePaths = [
    path.join(process.cwd(), '.env'),
    path.join(process.cwd(), 'cipher-studio', '.env'),
    path.join(app.getAppPath(), '.env'),
    path.join(__dirname, '.env'),
    path.join(__dirname, '..', '.env'),
    path.join(__dirname, '../..', '.env'),
  ]
  
  let loaded = false
  for (const envPath of possiblePaths) {
    if (fs.existsSync(envPath)) {
      console.log(`[loadEnv] Cargando variables de entorno desde: ${envPath}`)
      try {
        const lines = fs.readFileSync(envPath, 'utf8').split('\n')
        for (const line of lines) {
          const match = line.match(/^\s*([^#=]+)\s*=\s*(.*)?\s*$/)
          if (match) {
            const key = match[1].trim()
            let val = match[2] ? match[2].trim() : ''
            if (val.startsWith('"') && val.endsWith('"')) {
              val = val.substring(1, val.length - 1)
            } else if (val.startsWith("'") && val.endsWith("'")) {
              val = val.substring(1, val.length - 1)
            }
            process.env[key] = val
          }
        }
        loaded = true
        break // Stop at the first found .env file
      } catch (err: any) {
        console.error(`[loadEnv] Error al leer el archivo ${envPath}: ${err.message}`)
      }
    }
  }
  if (!loaded) {
    console.warn(`[loadEnv] Advertencia: No se pudo encontrar ningún archivo .env en las rutas buscadas.`)
  }
  envLoaded = true
  // ── LAS CUENTAS DE GEMINI, Y CUALES ESTAN EN PAUSA ───────────────────────────────────────
  //
  // Cipher usa varias cuentas y pasa sola a la siguiente cuando una agota su límite. La marca se
  // guarda en `userData` para que un reinicio no vuelva a chocar contra la agotada: con nueve
  // cuentas eso serían nueve choques, con su espera cada uno, antes de acertar.
  //
  // En el fichero va la HUELLA de cada clave, nunca la clave. Aquí tampoco se imprime ninguna.
  try {
    configurarRegistroClaves(path.join(app.getPath('userData'), 'gemini-claves.json'))
    const estado = estadoClaves()
    if (estado.length) {
      const enPausa = estado.filter(c => c.estado !== 'disponible')
      console.log(`[gemini] ${estado.length} cuenta(s) configurada(s); `
        + (enPausa.length ? `${enPausa.length} en pausa: ` + enPausa.map(c => `#${c.posicion} (${c.estado})`).join(', ')
          : 'todas disponibles'))
    }
  } catch { /* saber esto es util, pero nunca puede impedir que la aplicacion arranque */ }
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.promises.access(p);
    return true;
  } catch {
    return false;
  }
}

// Load env variables at startup
loadEnv()

process.env.DIST = path.join(__dirname, '../..')
process.env.PUBLIC = app.isPackaged ? path.join(process.env.DIST, 'dist') : path.join(process.env.DIST, 'public')

// ── LAS VENTANAS DE CIPHER Y EL PROYECTO DE CADA UNA ───────────────────────────────────────
// Antes había UNA ventana (`win`) y UN proyecto para toda la app (`activeProjectPath`). Ahora
// cada ventana lleva el suyo (ver `ventanas.ts`); con una sola ventana todo se comporta como antes.
// La ventana oculta de los gráficos NO se registra: no es una ventana de Cipher.
const registro = crearRegistro<BrowserWindow | null>()
/**
 * EL HUECO SIN VENTANA. Las pruebas con Electron (tests/persistencia.js, materiales, gráficos…) llaman
 * a los canales con un `sender` de mentira que no es ninguna ventana. Esas peticiones comparten este
 * hueco, que se comporta como el proyecto global de antes. No es una ventana de Cipher: los canales
 * que exigen `requireCipherWindow` siguen rechazándolas.
 */
const SIN_VENTANA = -1
registro.registrar(SIN_VENTANA, null)
/** El hueco de quien pregunta: el de su ventana si es de Cipher, el de SIN_VENTANA si no. */
const idDe = (sender: Electron.WebContents): number =>
  sender && typeof sender.id === 'number' && registro.ventana(sender.id) ? sender.id : SIN_VENTANA
/** La ventana de Cipher que hizo la petición, o null si no es una de las nuestras. */
const ventanaDe = (sender: Electron.WebContents): BrowserWindow | null =>
  sender && typeof sender.id === 'number' ? registro.ventana(sender.id) : null
/** El proyecto abierto en la ventana que hizo la petición (antes, `activeProjectPath`). */
const proyectoDe = (sender: Electron.WebContents): string | null => registro.proyectoDe(idDe(sender))
/**
 * Esta ventana abre `ruta` (crear, cargar o abrir proyecto). Antes: «el proyecto activo pasa a ser
 * este, y el anterior de TODA la app se cancela y se limpia». Ahora el anterior es el de ESTA
 * ventana, y un proyecto que ya está en otra ventana no se abre aquí: se le da el foco a esa (si
 * no, las dos guardarían una encima de la otra). Devuelve el error para el usuario, o null.
 */
async function abrirEnVentana(sender: Electron.WebContents, ruta: string): Promise<string | null> {
  const r = registro.fijarProyecto(idDe(sender), ruta)
  if (!r.ok) {
    const otra = registro.ventana(r.otraVentana)
    if (otra && !otra.isDestroyed()) { if (otra.isMinimized()) otra.restore(); otra.focus() }
    return 'Ese proyecto ya está abierto en otra ventana de Cipher: te llevo a ella.'
  }
  if (r.anterior && !mismaCarpeta(r.anterior, ruta)) { buildRunner.cancel(r.anterior); await cleanupProjectTemp(r.anterior) }
  return null
}
/**
 * La ventana sobre la que sale un diálogo: la que lo pidió; si quien pide no es una ventana (las pruebas
 * con remitente de mentira), la primera de Cipher, que es lo que hacía antes la ventana única.
 */
const ventanaParaDialogo = (sender: Electron.WebContents): BrowserWindow | null => ventanaDe(sender) ?? registro.primera()
/** Un diálogo de abrir encima de la ventana que lo pidió. */
const dialogoAbrir = (sender: Electron.WebContents, opciones: Electron.OpenDialogOptions) => {
  const w = ventanaParaDialogo(sender)
  return w ? dialog.showOpenDialog(w, opciones) : dialog.showOpenDialog(opciones)
}
const preload = path.join(__dirname, '../preload/index.js')
const url = process.env.VITE_DEV_SERVER_URL
const indexHtml = path.join(process.env.DIST, 'dist/index.html')

// ── FASE 2: VARIAS VENTANAS ──────────────────────────────────────────────────────────────────
/** Como mucho tres ventanas: lo que aguantan las APIs (Gemini, Pexels, ChatGPT), no el PC. Ver el diseño, apartado 6. */
const MAX_VENTANAS = 3
/** Las ventanas que tienen un vídeo en marcha (Crear con IA, montaje, export…): las avisa la pantalla. */
const trabajando = new Set<number>()
/** Cuántas ventanas de Cipher de verdad hay (sin contar el hueco de las pruebas). */
const ventanasAbiertas = () => registro.ids().length
/** El proyecto que dice el título de cada ventana (lo pone la pantalla): para la tira de ventanas. */
const nombresVentana = new Map<number, string | null>()
const estadoVentanas = (yo: number): EstadoVentanas => ({
  yo, ventanas: registro.ids().map(id => ({ id, nombre: nombresVentana.get(id) ?? null, trabajando: trabajando.has(id) })),
})
/** LA TIRA DE VENTANAS: cada ventana recibe la lista entera cuando se abre, se cierra, cambia de proyecto o
 *  empieza o acaba un vídeo cualquiera de ellas. */
function avisarVentanas() {
  for (const id of registro.ids()) {
    const w = registro.ventana(id)
    if (w && !w.isDestroyed()) w.webContents.send('ventanas-cambiaron', estadoVentanas(id))
  }
}

function createWindow(desde?: BrowserWindow | null) {
  // La nueva sale un poco desplazada de la que la pidió, para que se vea que son dos, sin salirse
  // de la pantalla. Si aquella estaba maximizada, esta también (como Chrome con Ctrl+N).
  const viva = desde && !desde.isDestroyed() ? desde : null
  const base = viva ? viva.getNormalBounds() : null
  let junto: Electron.Rectangle | null = null
  if (base) {
    const area = screen.getDisplayMatching(base).workArea
    const ancho = Math.min(base.width, area.width), alto = Math.min(base.height, area.height)
    junto = {
      width: ancho, height: alto,
      x: Math.max(area.x, Math.min(base.x + 36, area.x + area.width - ancho)),
      y: Math.max(area.y, Math.min(base.y + 36, area.y + area.height - alto)),
    }
  }
  const win = new BrowserWindow({
    title: 'CIPHER Studio',
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      // Una ventana tapada o minimizada sigue a su ritmo: Chromium frena las páginas ocultas, y un
      // montaje que va en otra ventana no debe ir más lento por no estar delante.
      backgroundThrottling: false,
    },
    width: junto ? junto.width : 1280,
    height: junto ? junto.height : 800,
    ...(junto ? { x: junto.x, y: junto.y } : {}),
    backgroundColor: '#0f172a',
  })
  if (viva?.isMaximized()) win.maximize()
  // El id se guarda ahora: cuando la ventana ya se cerró, su webContents no se puede leer.
  const id = win.webContents.id
  registro.registrar(id, win)
  avisarVentanas()
  // La pantalla pone el proyecto en el título (`tituloDeVentana`); de ahí sale el nombre de la tira.
  win.on('page-title-updated', (_e, titulo) => {
    const nombre = nombreDeTitulo(titulo)
    if (nombresVentana.get(id) === nombre) return
    nombresVentana.set(id, nombre)
    avisarVentanas()
  })

  // Test send message from Main to Renderer
  win.webContents.on('did-finish-load', () => {
    if (!win.isDestroyed()) win.webContents.send('main-process-message', (new Date()).toLocaleString())
  })

  let isClosing = false
  win.on('close', (e) => {
    if (!isClosing) {
      // UN VÍDEO A MEDIAS NO SE CIERRA SIN PREGUNTAR (fase 2): lo hecho queda en su proyecto y, con
      // la fase 0, al abrirlo se ofrece seguir; pero cerrar sin querer para el trabajo.
      if (trabajando.has(id)) {
        const respuesta = dialog.showMessageBoxSync(win, {
          type: 'warning', buttons: ['Seguir trabajando', 'Cerrar esta ventana'], defaultId: 0, cancelId: 0,
          title: 'Hay un vídeo a medias',
          message: 'Esta ventana tiene un vídeo en marcha. Si la cierras, se para.',
          detail: 'Lo que ya está hecho se queda guardado en su proyecto. Al volver a abrirlo, Cipher te ofrece seguir donde se quedó.',
        })
        if (respuesta === 0) { e.preventDefault(); return }
      }
      e.preventDefault()
      // Solo los temporales del proyecto de ESTA ventana: los de otra ventana siguen en uso.
      const proyecto = registro.proyectoDe(id)
      if (proyecto) {
        cleanupProjectTemp(proyecto);
      }
      win.webContents.send('save-before-close')
      isClosing = true

      // Fallback timeout: if renderer doesn't reply in 4 seconds, destroy window anyway
      setTimeout(() => {
        if (!win.isDestroyed()) {
          win.destroy()
        }
      }, 4000)
    }
  })
  win.on('closed', () => { registro.quitar(id); trabajando.delete(id); nombresVentana.delete(id); avisarVentanas() })

  if (url) {
    win.loadURL(url)
  } else {
    win.loadFile(indexHtml)
  }
}

function getBancoClipsPath(): string {
  const cwd = process.cwd()
  if (path.basename(cwd) === 'cipher-studio') {
    return path.join(cwd, 'banco-clips')
  } else {
    return path.join(cwd, 'cipher-studio', 'banco-clips')
  }
}

async function writeDebugLog(message: string) {
  try {
    const cwd = process.cwd();
    let targetPath = '';
    if (path.basename(cwd) === 'cipher-studio') {
      targetPath = path.join(cwd, 'generation-debug.log');
    } else {
      targetPath = path.join(cwd, 'cipher-studio', 'generation-debug.log');
    }
    const dir = path.dirname(targetPath);
    if (!(await exists(dir))) {
      await fs.promises.mkdir(dir, { recursive: true });
    }
    const time = new Date().toISOString();
    await fs.promises.appendFile(targetPath, `[${time}] ${message}\n`, 'utf8');
  } catch (e) {
    console.error('Error writing to debug log:', e);
  }
}

async function initClipFolders() {
  const bankDir = getBancoClipsPath()
  const folders = [
    '',
    'originales',
    'stock',
    'veo3',
    'thumbnails'
  ]
  for (const f of folders) {
    const dirPath = path.join(bankDir, f)
    if (!(await exists(dirPath))) {
      await fs.promises.mkdir(dirPath, { recursive: true })
      console.log(`[initClipFolders] Carpeta creada: ${dirPath}`)
    }
  }
}

app.whenReady().then(async () => {
  await initClipFolders()
  // Textos y audios de un estilo que quedaron de un cierre a medias: no se quedan en disco.
  try {
    const S = await import('./estilos')
    S.barrerTrabajo(app.getPath('userData'))
    // Las transcripciones de una carpeta viven 5 dias: se barren al arrancar y cada 6 horas.
    const barrer = () => {
      try {
        const n = S.barrerCargas(app.getPath('userData'))
        if (n) void writeDebugLog(`[ESTILOS] ${n} carga(s) de más de ${S.DIAS_CARGA} días borradas`)
      } catch (e) {}
    }
    barrer()
    setInterval(barrer, 6 * 3600 * 1000)
  } catch (e) {}
  createWindow()
})

app.on('window-all-closed', () => {
  // Si hay un lote de graficos en curso, la ventana offscreen puede ser la ULTIMA viva y
  // destruirla dispara esto en mitad del render. Medido en el experimento: la app se cerro
  // sola y el proceso salio con codigo 0, como si todo hubiera ido bien.
  if (loteGraficosActivo) return
  if (process.platform !== 'darwin') app.quit()
})

app.on('second-instance', () => {
  // Abrir Cipher otra vez lleva a la primera ventana que sigue abierta, como antes.
  const win = registro.primera()
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

app.on('activate', () => {
  // Solo ventanas de Cipher: `getAllWindows` incluía la ventana oculta de los gráficos.
  const w = registro.primera()
  if (w && !w.isDestroyed()) {
    w.focus()
  } else {
    createWindow()
  }
})

// El modelo de Whisper, en UN solo sitio. Estaba escrito a mano en los TRES sitios que lo
// invocan —start-transcription, generate-voice y regenerate-graphics— y cambiarlo eran tres
// ediciones. Olvidar una no rompe nada visible: la app seguiria funcionando y transcribiendo
// con dos modelos distintos segun el camino, y el sintoma seria una calidad inconsistente que
// nadie podria atribuir a esto. Es el mismo patron que ya mordio con los dos botones de "Usar
// Audio Original" y con las dos vias de carga de proyecto.
//
// 'base' esta elegido POR MEDICION sobre maestro.m4a (286s), no por intuicion. Con umbral
// fijo de -10.8 dB de max_volume para los tres, derivado del segmento transcrito mas flojo:
//
//   tiny             45.6s   70 segmentos   33.02s de voz perdida (11.5%)   9 huecos >1s
//   base             77.6s   46 segmentos    8.26s (2.9%)                   2 huecos >1s
//   large-v3-turbo  272.1s   59 segmentos   12.52s (4.4%)                   3 huecos >1s
//
// large-v3-turbo esta DESCARTADO POR DATOS, no por coste: pierde MAS voz que base y tarda
// 3.5x mas. No es un intercambio, es peor en las dos dimensiones. Que nadie lo reproponga
// pensando que mas grande es mejor.
const MODELO_WHISPER = 'base';

// ─── Whisper: por que nunca se le pasa el fichero del usuario tal cual ──────────────────
//
// Whisper bautiza su salida con el nombre del fichero de ENTRADA: le das `pelicula.mp4` y
// escribe `pelicula.json` en --output_dir. No hay manera de pedirle otro nombre.
//
// Eso convierte el nombre que el usuario le puso a su video en parte de una ruta que
// nosotros tenemos que poder escribir. Un video bajado de redes trae el titulo entero por
// nombre —207 caracteres el que lo destapo, 28-10-2026— y la carpeta de transcripciones
// ocupaba otros 63: 276 en total, por encima del limite de 260 de Windows (esa maquina
// tiene LongPathsEnabled = 0). Medido escribiendo ficheros de verdad: 190 caracteres de
// nombre pasan, 191 ya no.
//
// Y fallaba de la peor manera posible. Whisper TRANSCRIBE entero y bien, revienta al
// escribir con un FileNotFoundError de Python, y aun asi SALE CON CODIGO 0. Los tres
// sitios miraban el codigo de salida, veian un 0, buscaban el JSON, no estaba, y decian
// "no se genero el archivo esperado": un mensaje cierto que no apunta a nada. El traceback
// que lo explicaba se tiraba, porque nadie leia stderr cuando la cosa iba mal.
//
// Asi que a whisper no se le da el fichero del usuario: se le da un ENLACE DURO de nombre
// corto en una carpeta corta. Un enlace duro no copia bytes —es otra entrada de directorio
// al mismo contenido—, asi que da igual que el video pese dos gigas. Si no se puede
// enlazar (el caso real es que origen y destino caigan en discos distintos) se copia, que
// es lento pero funciona; y si tampoco, se usa la ruta original, que deja las cosas como
// estaban antes y no empeora nada.
//
// Lo que NO cambia: sigue sin haber fallback silencioso. Si no hay JSON el error sube, y
// ahora lleva pegadas las ultimas lineas de stderr, que es donde Python dice la verdad.
type ResultadoWhisper =
  | { ok: true; datos: any }
  | { ok: false; error: string }

async function transcribirConWhisper(
  rutaEntrada: string,
  opciones: { wordTimestamps?: boolean; onLinea?: (linea: string) => void } = {}
): Promise<ResultadoWhisper> {
  const dir = path.join(app.getPath('temp'), 'cipher-whisper')
  await fs.promises.mkdir(dir, { recursive: true })

  // Nombre corto y determinista: el mismo fichero da siempre el mismo enlace, asi que dos
  // intentos seguidos no dejan basura acumulada.
  const huella = createHash('sha256').update(rutaEntrada).digest('hex').slice(0, 12)
  const corta = path.join(dir, huella + path.extname(rutaEntrada))
  let entrada = rutaEntrada
  try { await fs.promises.rm(corta, { force: true }) } catch (e) {}
  try {
    await fs.promises.link(rutaEntrada, corta)
    entrada = corta
  } catch (e) {
    try {
      await fs.promises.copyFile(rutaEntrada, corta)
      entrada = corta
    } catch (e2) {}
  }

  const salida = path.join(dir, path.basename(entrada, path.extname(entrada)) + '.json')
  try { await fs.promises.rm(salida, { force: true }) } catch (e) {}

  const args = [
    // Entrecomillado: con shell:true una ruta con espacios se partiria en varios argumentos.
    `"${entrada}"`,
    // SIN `--language`: Whisper detecta el idioma (inglés, ruso, chino...). Forzar «Spanish» en un vídeo en otro idioma
    // lo estropea; MEDIDO el 11-11-2026 con el vídeo en inglés, forzado y automático dan el mismo inglés, pero con un
    // audio ruso o chino forzar español daría texto sin sentido.
    '--model', MODELO_WHISPER,
    '--output_format', 'json',
    '--output_dir', `"${dir}"`
  ]
  if (opciones.wordTimestamps) args.push('--word_timestamps', 'True')

  let errores = ''
  const codigo = await new Promise<number | null>((resolve) => {
    const proceso = spawn('whisper', args, {
      shell: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
    })
    let pendiente = ''
    proceso.stdout.on('data', (d) => {
      pendiente += d.toString()
      const lineas = pendiente.split('\n')
      pendiente = lineas.pop() || ''
      for (const l of lineas) if (l.trim()) opciones.onLinea?.(l.trim())
    })
    proceso.stderr.on('data', (d) => {
      const trozo = d.toString()
      errores += trozo
      if (trozo.trim()) opciones.onLinea?.(trozo.trim())
    })
    proceso.on('close', (c) => resolve(c))
    proceso.on('error', (e: any) => { errores += String(e?.message || e); resolve(null) })
  })

  const limpiar = async () => {
    if (entrada === corta) { try { await fs.promises.rm(corta, { force: true }) } catch (e) {} }
    try { await fs.promises.rm(salida, { force: true }) } catch (e) {}
  }

  if (!(await exists(salida))) {
    const cola = errores.trim().split('\n').slice(-6).join('\n').trim()
    await limpiar()
    return {
      ok: false,
      // Un 0 aqui no significa que fuera bien: significa que Python reviento despues de
      // transcribir. Por eso el codigo de salida no manda y lo que manda es stderr.
      error: (codigo === 0 || codigo === null
        ? 'Whisper terminó sin escribir la transcripción.'
        : `Whisper falló con código de salida ${codigo}.`)
        + (cola ? ` Dijo: ${cola}` : '')
    }
  }

  try {
    const datos = JSON.parse(await fs.promises.readFile(salida, 'utf8'))
    await limpiar()
    return { ok: true, datos }
  } catch (err: any) {
    await limpiar()
    return { ok: false, error: `Error al procesar el archivo de salida de Whisper: ${err.message}` }
  }
}

// IPC listener for Whisper local transcription
ipcMain.on('start-transcription', async (event, filePath) => {
  if (!(await exists(filePath))) {
    event.reply('transcription-update', {
      status: 'error',
      error: `El archivo de audio no existe en la ruta: ${filePath}`
    })
    return
  }

  // Notify renderer that the Whisper process is starting
  event.reply('transcription-update', {
    status: 'starting',
    message: 'Conectando con Whisper local y cargando modelo...'
  })

  const resultado = await transcribirConWhisper(filePath, {
    // TIEMPOS POR PALABRA. Este era el UNICO de los cinco sitios que transcriben que NO los
    // pedia, y es justo el del video importado. Medido el 07-11-2026 sobre tres proyectos del
    // disco: 0 de 172 segmentos de `transcriptSegments` traian `words`. Sin ellos, los
    // subtitulos de un video de fuera reparten el tiempo de cada frase entre sus palabras por
    // su longitud -- funciona, pero es un calculo, no una medicion.
    wordTimestamps: true,
    // Whisper escupe el avance por stdout y la carga del modelo por stderr; las dos cosas
    // se enseñaban al usuario como progreso y se siguen enseñando.
    onLinea: (linea) => event.reply('transcription-update', { status: 'progress', message: linea })
  })

  if (resultado.ok) {
    event.reply('transcription-update', { status: 'success', result: resultado.datos })
  } else {
    event.reply('transcription-update', { status: 'error', error: resultado.error })
  }
})

// (Aquí vivía `let activeProjectPath`: UN proyecto para toda la app. Ahora es el de cada ventana: `proyectoDe(event.sender)`.)

function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')           // Replace spaces with -
    .replace(/[^\w\-]+/g, '')       // Remove all non-word chars
    .replace(/\-\-+/g, '-')         // Replace multiple - with single -
    .replace(/^-+/, '')             // Trim - from start
    .replace(/-+$/, '')             // Trim - from end
}

async function getProjectsDir(): Promise<string> {
  return projectLocations.getProjectsDirectory();
}

// ── Estructura de un proyecto ────────────────────────────────────────────────────
// MATERIALES: lo que el proyecto NECESITA para funcionar. No se borra NUNCA de forma
//   automatica. originales/ no se recupera sin reimportar el video (banco-clips/
//   originales esta vacio); ia/ y pista-v2/ costaron dinero; stock/ es re-cortable pero
//   lo referencia el timeline.
// CACHE: lo que se regenera solo. Es lo unico que caduca.
// La carpeta `temp/` desaparece como concepto: su nombre invitaba a borrarla, y el
// propio codigo lo hacia — destruia los clips del usuario al abrir el proyecto.
//
// Los nombres describen el CONTENIDO, no el proveedor ni la funcion que los pidio:
//   ia/       era 'minimax', nombre de proveedor, y el proveedor ya cambio una vez.
//   pista-v2/ era 'sync-perfecta', nombre de funcion. Guarda una MEZCLA de stock e IA
//             cortada para la pista secundaria, asi que no puede colgar de ia/.
const SUB_MATERIALES = ['audio', 'voices', 'originales', 'stock', 'ia', 'pista-v2'];

// 'graficos' SALIO de SUB_CACHE a proposito y no debe volver. Los MOV de los graficos son
// regenerables, si — pero caros: 1.65 MB y ~1.6s de render cada uno, 31s para los 19 de un
// proyecto tipico. Estando aqui, cleanupProjectTemp los borraba al cerrar el proyecto, y el
// valor de esa cache es justo el RE-EXPORT: borrarla al cerrar la anulaba entera.
// No sube a materiales/ porque no es irreemplazable, solo caro de regenerar.
// La carpeta la crea quien la llena: renderGraphicClip, con su propio mkdir recursive, igual
// que hace extraerAudioMaestro. initProjectDirs ya NO la crea.
// Consecuencia asumida: desde aqui NADA borra cache/graficos salvo borrar el proyecto
// entero. La caducidad es la PIEZA B; el barrido de huerfanos por hash, la pieza 5.
const SUB_CACHE = ['thumbnails'];

const dirMat = (proj: string, sub?: string) =>
  sub ? path.join(proj, 'materiales', sub) : path.join(proj, 'materiales');
const dirCache = (proj: string, sub?: string) =>
  sub ? path.join(proj, 'cache', sub) : path.join(proj, 'cache');

// path.relative en vez de startsWith: `C:\p\proyecto-copia` empieza por `C:\p\proyecto`
// y daria un falso "esta dentro".
const dentroDelProyecto = (p: string, proj: string) => {
  const rel = path.relative(proj, p);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
};

// Las que el codigo usa hoy. Una categoria fuera de esta lista no es una errata inocua: el
// clip deja de aparecer en la vista que le toca y no lo dice nadie.
const CATEGORIAS_CONOCIDAS = new Set([
  'original', 'stock', 'ia', 'vacio', 'v2_overlay', 'v2_base', 'cloned'
]);

// De que subcarpeta de materiales/ viene. Decide que puede hacer el usuario: originales no
// vuelve (banco-clips/originales esta vacio), stock es re-cortable, ia y pista-v2 costaron
// dinero.
const origenDe = (p: string, projPath: string | null) => {
  if (!p) return 'sin ruta';
  if (!projPath || !dentroDelProyecto(p, projPath)) return 'externo';
  const rel = path.relative(dirMat(projPath), p);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return 'otro';
  const sub = rel.split(path.sep)[0];
  return SUB_MATERIALES.includes(sub) ? sub : 'otro';
};

// Tres estados, porque "falta" y "esta fuera pero existe" no son lo mismo y no pueden dar el
// mismo mensaje: lo primero esta roto AHORA, lo segundo funciona hoy y se rompe el dia que el
// usuario mueva el fichero. El v1Clip del video importado vive en el segundo estado a
// proposito (decision cerrada: no se copia, se avisa).
async function auditarClips(clips: any[], projPath: string | null) {
  const faltan: any[] = [], fuera: any[] = [], sinRuta: any[] = [], categorias: any[] = [];
  const graficos: any[] = [];

  for (const c of clips || []) {
    // G0: los clips 'graphic' NO son material de video y se resuelven ANTES que nada. No
    // tienen path —se construyen sin el en main.tsx:2642 y :2489— asi que sin esta rama
    // caerian en sinRuta, hayProblema se volveria true y la guarda bloquearia el export
    // diciendo "faltan 19 de N clips" con los 19 perfectamente correctos.
    //
    // Vive AQUI y no en la guarda del export porque auditarClips tiene DOS llamadores: la
    // guarda y load-project. Arreglarlo en la guarda dejaria el mismo falso positivo
    // esperando en el aviso al abrir (pieza 2). Es el patron de las dos vias de carga otra
    // vez: cerrar una puerta y dejar la otra abierta.
    //
    // El bucket solo lleva identidad. Cuando la pieza 1 renderice los MOV, la pregunta
    // "¿tengo los 19?" nace en la COBERTURA 2 de la pieza 3, que es donde esta la
    // informacion para contestarla. Fijar aqui la forma de ese dato seria adivinar.
    if (c && c.type === 'graphic') {
      graficos.push({ id: c && c.id, name: (c && c.name) || '(sin nombre)' });
      continue;
    }

    if (c && c.category && !CATEGORIAS_CONOCIDAS.has(c.category)) {
      categorias.push({ id: c.id, name: c.name, category: c.category });
    }
    const ficha = {
      id: c && c.id, name: (c && c.name) || '(sin nombre)', path: c && c.path,
      tipo: c && c.type, origen: origenDe(c && c.path, projPath)
    };
    // Un clip de timeline sin ruta se descarta en el export sin decir nada: el DIAG de A1 ya
    // los contaba como "sin path excluidos". Cuenta como ausencia, no como caso aparte.
    if (!c || !c.path) { sinRuta.push(ficha); continue; }
    if (!(await exists(c.path))) faltan.push(ficha);
    else if (projPath && !dentroDelProyecto(c.path, projPath)) fuera.push(ficha);
  }

  const porOrigen: Record<string, { faltan: number; fuera: number }> = {};
  const anotar = (o: string, campo: 'faltan' | 'fuera') => {
    if (!porOrigen[o]) porOrigen[o] = { faltan: 0, fuera: 0 };
    porOrigen[o][campo]++;
  };
  for (const f of faltan) anotar(f.origen, 'faltan');
  for (const f of fuera) anotar(f.origen, 'fuera');

  return {
    faltan, fuera, sinRuta, categorias, porOrigen, graficos,
    // total es lo AUDITADO como material. Si contase los graficos, el mensaje de la guarda
    // mentiria: "faltan 3 de 25" en un proyecto de 6 videos y 19 graficos.
    total: (clips || []).length - graficos.length,
    totalGraficos: graficos.length,
    hayProblema: faltan.length > 0 || sinRuta.length > 0
  };
}

// Miniatura de un clip: mismo nombre base con extension .jpg, en cache/thumbnails.
// Sustituye a los replace() de cadena, que asumian separador '/' y que el fragmento
// aparecia exactamente una vez.

// Solo cache/. materiales/ no se toca aqui jamas.
async function cleanupProjectTemp(projectPath: string) {
  buildRunner.cancel(projectPath);
  const base = dirCache(projectPath);
  if (!(await exists(base))) return;
  let n = 0;
  for (const sub of SUB_CACHE) {
    const p = path.join(base, sub);
    if (await exists(p)) {
      try { await fs.promises.rm(p, { recursive: true, force: true }); n++; }
      catch (e) { console.error(`[cleanupProjectTemp] no se pudo borrar ${p}:`, e); }
    }
  }
  console.log(`[cleanupProjectTemp] ${n} carpeta(s) de cache en ${base}. materiales/ intacto.`);
}

async function initProjectDirs(projectPath: string) {
  const folders = [
    'materiales', ...SUB_MATERIALES.map(s => path.join('materiales', s)),
    'cache', ...SUB_CACHE.map(s => path.join('cache', s))
  ];
  for (const f of folders) {
    const dir = path.join(projectPath, f);
    if (!(await exists(dir))) {
      await fs.promises.mkdir(dir, { recursive: true });
    }
  }
}

async function sanitizeProjectState(parsed: any) {
  return parsed;
}

// Project Management Handlers
ipcMain.handle('list-projects', async () => {
  try {
    const projectsDir = await getProjectsDir();
    const items = await fs.promises.readdir(projectsDir);
    const projectsList: any[] = [];
    
    for (const item of items) {
      const projectPath = path.join(projectsDir, item);
      const stat = await fs.promises.stat(projectPath);
      if (stat.isDirectory()) {
        const stateFile = path.join(projectPath, 'project-state.json');
        if (await exists(stateFile)) {
          try {
            const raw = await fs.promises.readFile(stateFile, 'utf8');
            const data = JSON.parse(raw);
            projectsList.push({
              id: data.id || item,
              name: data.name || item,
              durationSeconds: data.durationSeconds || 0,
              date: data.date || stat.mtimeMs,
              projectPath: projectPath,
              thumbnailUrl: data.thumbnailUrl || ''
            });
          } catch (e) {
            console.error(`Error al leer project-state.json en ${item}:`, e);
          }
        }
      }
    }
    
    projectsList.sort((a, b) => b.date - a.date);
    return { success: true, projects: projectsList };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('create-project', async (event, { name }) => {
  try {
    const projectsDir = await getProjectsDir();
    const id = `${slugify(name || 'Nuevo Proyecto')}-${Date.now()}`;
    const projectPath = path.join(projectsDir, id);

    await initProjectDirs(projectPath);
    
    const initialState = {
      id,
      name,
      date: Date.now(),
      durationSeconds: 0,
      clips: [],
      timelineVideoClips: [],
      transcriptionStatus: '',
      transcriptSegments: [],
      aiScript: '',
      originalTranscriptText: '',
      voiceModel: 'Eleven English v1',
      voiceSpeaker: 'Rachel',
      voiceSpeed: 1.0,
      voiceStability: 50,
      generatedVoices: [],
      timelineWeights: [30, 70, 0],
      directorProviderId: "deepseek",
      directorModelId: "deepseek-chat",
      transitionsPercent: 0
    };
    
    const stateFile = path.join(projectPath, 'project-state.json');
    await atomicJson(stateFile, initialState);
    await projectLocations.rememberProject(projectPath);

    // El anterior se limpia cuando el nuevo YA existe. Antes se limpiaba primero, asi que
    // si la creacion fallaba te quedabas sin el viejo y sin el nuevo.
    // El proyecto pasa a ser el de ESTA ventana; el anterior de esta ventana se cancela y se limpia
    // (antes, el de toda la app). Si ya está abierto en otra ventana, no se abre aquí.
    const yaAbierto = await abrirEnVentana(event.sender, projectPath);
    if (yaAbierto) return { success: false, error: yaAbierto };

    console.log(`[create-project] Proyecto creado en: ${projectPath}`);
    return { success: true, data: initialState, projectPath };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('load-project', async (event, { projectPath }) => {
  try {
    const stateFile = path.join(projectPath, 'project-state.json');
    if (!(await exists(stateFile))) {
      return { success: false, error: 'No se encontró el estado del proyecto en la carpeta seleccionada.' };
    }

    const parsed = await sanitizeProjectState(await readJson<any>(stateFile));

    // Se crean las carpetas que falten, pero NO se limpia el temp del proyecto que se
    // ABRE: ahi viven sus clips. Antes era initProjectDirs -> cleanup -> initProjectDirs,
    // o sea borrar los clips y recrear las carpetas vacias. Por eso al reabrir un
    // proyecto no se veia nada: lo destruia el propio acto de abrirlo.
    await initProjectDirs(projectPath);
    await projectLocations.rememberProject(projectPath);

    // La limpieza del ANTERIOR va DESPUES de que el nuevo este cargado. Antes iba
    // primero, asi que una carga fallida destruia el viejo sin abrir el nuevo.
    // El proyecto pasa a ser el de ESTA ventana; el anterior de esta ventana se cancela y se limpia
    // (antes, el de toda la app). Si ya está abierto en otra ventana, no se abre aquí.
    const yaAbierto = await abrirEnVentana(event.sender, projectPath);
    if (yaAbierto) return { success: false, error: yaAbierto };

    // La auditoria se calcula AQUI, en el backend, y no en el frontend: hay dos caminos de
    // carga en main.tsx y es el patron que ya mordio una vez —arreglar uno y dejar el otro
    // vivo. Se devuelve; la PIEZA 2 sera quien la muestre.
    const auditoria = await auditarClips(
      [...(parsed.clips || []), ...(parsed.timelineVideoClips || [])], projectPath);
    if (auditoria.hayProblema || auditoria.categorias.length) {
      await writeDebugLog(`[LOAD-AUDIT] ${projectPath}: faltan=${auditoria.faltan.length} ` +
        `fuera=${auditoria.fuera.length} sinRuta=${auditoria.sinRuta.length} ` +
        `categoriasRaras=${auditoria.categorias.length}`);
    }

    console.log(`[load-project] Proyecto cargado desde: ${projectPath}`);
    return { success: true, data: parsed, projectPath, auditoria };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('close-project', async (event) => {
  try {
    // Cierra el proyecto de ESTA ventana; los de otras ventanas siguen abiertos.
    const proyecto = proyectoDe(event.sender);
    if (proyecto) {
      await cleanupProjectTemp(proyecto);
      console.log(`[close-project] Proyecto cerrado y temporales limpiados: ${proyecto}`);
      registro.fijarProyecto(idDe(event.sender), null);
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

// En Windows el antivirus o el indexador retienen un handle un instante y rm devuelve
// EPERM. Reintentar lo resuelve: medido aqui, una carpeta que fallo con EPERM se borro sin
// problema al reintentarla despues. NO es el atributo ReadOnly ni la ACL heredada — ambos
// estan presentes en carpetas que se borran a la primera.
const OPCIONES_BORRADO = { recursive: true, force: true, maxRetries: 10, retryDelay: 150 };

// Extrae la pista de audio del video fuente a materiales/audio/, para que el proyecto no
// dependa de un fichero de FUERA de su carpeta. Medido: los ficheros externos que
// referenciaban los proyectos pesaban 45.9 MB de media; la pista sola de un video de 286 s
// son ~4.4 MB. Se extrae el audio, no se copia el video.
// Extrae la pista de audio a materiales/audio/maestro.m4a. Vive en UNA funcion porque tiene
// DOS llamadores: el boton "Usar Audio Original" y la sincronia perfecta. Cuando el codigo
// solo estaba en el handler, la sincronia perfecta abrio una tercera puerta al mismo bug.
async function extraerAudioMaestro(videoPath: string, projPath: string) {
  const destDir = dirMat(projPath, 'audio');
  if (!(await exists(destDir))) await fs.promises.mkdir(destDir, { recursive: true });
  const destino = path.join(destDir, 'maestro.m4a');

  // -vn quita el video. Se recodifica a AAC en vez de -c:a copy porque la pista de origen
  // puede venir en un formato que el <audio> del renderer no reproduzca.
  const cmd = `ffmpeg -y -i "${videoPath.replace(/"/g, '\\"')}" -vn -c:a aac -b:a 128k ` +
    `-movflags +faststart "${destino.replace(/"/g, '\\"')}"`;
  await new Promise<void>((res, rej) => {
    exec(cmd, { maxBuffer: 1024 * 1024 * 50 }, (err) => err ? rej(err) : res());
  });
  if (!(await exists(destino))) throw new Error('ffmpeg no genero el audio.');

  const durationSeconds = await getVideoDuration(destino);
  const { size } = await fs.promises.stat(destino);
  await writeDebugLog(`[AUDIO-MAESTRO] ${(size / 1048576).toFixed(1)} MB, ` +
    `${durationSeconds.toFixed(2)}s extraidos de ${videoPath}`);

  return { path: destino, durationSeconds, url: urlDeRuta(destino) };
}

ipcMain.handle('extract-master-audio', async (event, { videoPath }) => {
  try {
    const activo = proyectoDe(event.sender);
    if (!activo) return { success: false, error: 'No hay proyecto activo.' };
    if (!videoPath || !(await exists(videoPath))) {
      return { success: false, error: `El video no existe: ${videoPath}` };
    }
    // url file:/// en vez del blob: del renderer, que muere con la pagina que lo creo.
    const r = await extraerAudioMaestro(videoPath, activo);
    return { success: true, path: r.path, durationSeconds: r.durationSeconds, url: r.url };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

// Las NUEVE combinaciones de formato y resolucion, en UN SOLO SITIO. Estaban en linea dentro
// de export-video y ahora las comparte con el lote de graficos.
//
// No es cosmetico: el WxH entra en el hash del MOV. Si el lote y el export calcularan el
// tamano por separado y alguien tocara uno de los dos, la cache fallaria SIEMPRE y sin
// sintoma — se re-renderizarian los 19 graficos en cada export y nada lo diria. Peor todavia
// seria acertar con el tamano equivocado: un MOV de 1080 escalado a 4K.
export function dimensionesDeExport(aspectRatio?: string, resolution?: string):
    { ancho: number; alto: number } {
  if (aspectRatio === 'vertical') {
    if (resolution === '4K') return { ancho: 2160, alto: 3840 };
    if (resolution === '720p') return { ancho: 720, alto: 1280 };
    return { ancho: 1080, alto: 1920 };
  }
  if (aspectRatio === 'square') {
    if (resolution === '4K') return { ancho: 2160, alto: 2160 };
    if (resolution === '720p') return { ancho: 720, alto: 720 };
    return { ancho: 1080, alto: 1080 };
  }
  // horizontal, y tambien CUALQUIER valor desconocido: es el comportamiento del bloque
  // original, cuyo ultimo `else` no comprobaba nada. Igual con la resolucion: el ultimo
  // `else` era 1080p, asi que un valor raro cae ahi y no revienta.
  if (resolution === '4K') return { ancho: 3840, alto: 2160 };
  if (resolution === '720p') return { ancho: 1280, alto: 720 };
  return { ancho: 1920, alto: 1080 };
}

// ── Render de graficos (via G) ──────────────────────────────────────────────────────
// La pagina (dist/grafico.html) ya expone __montar, __setT y __listo desde 993de27. Esto es
// la mitad que faltaba: la ventana offscreen, el lazo cerrado y el pipe a ffmpeg.

// ACOPLADO a grafico.tsx. Las dos constantes de aqui abajo son copias de valores que vive
// en la pagina, y no hay nada que las mantenga sincronizadas: si cambia una, HAY QUE
// CAMBIAR LA OTRA A MANO o el lazo cerrado deja de cuadrar y todos los frames agotan los
// intentos.
//   SONDA_ALTO  <->  const SONDA_ALTO de grafico.tsx
//   SONDA_FPS   <->  el 30 FIJO de `Math.round((t * 30) % 255)` en __setT
// SONDA_FPS NO es el fps del render: la pagina codifica la sonda con 30 fijo, asi que a
// 60 fps la sonda sigue avanzando de 30 en 30 por segundo. Usar el fps real aqui era un
// bug: coincidian solo cuando fps valia 30.
const SONDA_ALTO = 8;
const SONDA_FPS = 30;
const MAX_INTENTOS_FRAME = 5;  // medido: nunca hicieron falta mas de 2
const MAX_INTENTOS_CAPTURA = 6;
const ESPERA_REINTENTO_CAPTURA_MS = 100;

let ventanaGraficos: BrowserWindow | null = null;

// DOS banderas, y no una, porque responden a preguntas distintas:
//   loteGraficosActivo — "¿hay trabajo de graficos vivo, para que window-all-closed no mate la
//                         app?". Se ANIDA: renderGraphicClip la guarda y la restaura porque
//                         corre dentro del lote, y esta en true tambien durante un render
//                         suelto.
//   loteEnCurso        — "¿hay ya un LOTE?". Es exclusion mutua plana: o hay lote o no lo hay,
//                         nunca anidada.
// Colapsarlas obligaria a que una de las dos mintiera: usar loteGraficosActivo como exclusion
// haria que un renderGraphicClip individual bloqueara un lote entero.
let loteGraficosActivo = false;
let loteEnCurso = false;

// Canoniza un valor a una cadena estable: claves ordenadas alfabeticamente en TODOS los
// niveles, y null/undefined colapsan a la misma cadena. Sin esto, `extra` —un objeto libre
// que viene del modelo— cambiaria la clave segun el orden en que llegaran sus claves, y el
// mismo grafico daria dos hashes.
const canonizar = (v: any): string => {
  if (v === null || v === undefined) return 'null';
  if (Array.isArray(v)) return '[' + v.map(canonizar).join(',') + ']';
  if (typeof v === 'object') {
    return '{' + Object.keys(v).sort()
      .map(k => JSON.stringify(k) + ':' + canonizar(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
};

// NUNCA JSON.stringify(graphicData). Ese objeto nace de TRES formas distintas —el objeto
// crudo de DeepSeek con el orden que traiga (:3847), un literal de ocho claves (:2774) y uno
// de seis (:3611)— asi que el mismo grafico daria hashes distintos segun por donde entrase.
//
// Se proyectan SOLO las seis claves que lee AnimatedGraphic (AnimatedGraphic.tsx:78), en un
// orden fijo escrito AQUI. graphicStart y graphicEnd viven dentro de graphicData en dos de
// las tres formas, pero el componente NO las lee: quedan fuera POR CONSTRUCCION, sin un
// delete que se pueda olvidar. Es la decision cerrada de que el tiempo de inicio no entra en
// la clave — si entrara, mover un clip 0.1s re-renderizaria un fichero byte a byte identico.
function hashGrafico(graphicData: any, ancho: number, alto: number,
                     duracion: number, fps: number): string {
  const g = graphicData || {};
  const partes = [
    canonizar(g.type), canonizar(g.value), canonizar(g.label),
    canonizar(g.unit), canonizar(g.emoji), canonizar(g.extra),
    // La duracion SI entra: 2s y 3s son animaciones distintas, no la misma estirada.
    String(ancho), String(alto), String(duracion), String(fps)
  ];
  return createHash('sha1').update(partes.join('|')).digest('hex').slice(0, 12);
}

async function obtenerVentanaGraficos(ancho: number, alto: number): Promise<BrowserWindow> {
  const altoTotal = alto + SONDA_ALTO;

  if (ventanaGraficos && !ventanaGraficos.isDestroyed()) {
    const [w, h] = ventanaGraficos.getContentSize();
    if (w !== ancho || h !== altoTotal) ventanaGraficos.setContentSize(ancho, altoTotal);
    return ventanaGraficos;
  }

  const v = new BrowserWindow({
    show: false,
    width: ancho, height: altoTotal,
    useContentSize: true, frame: false,
    // transparent + backgroundColor con alfa 0: sin esto la ventana compone sobre un fondo
    // OPACO y el bitmap sale con alfa 255 en todas partes. El pix_fmt del MOV seguiria
    // diciendo 'argb' —el contenedor lo declara igual— pero el alpha estaria PERDIDO, que es
    // la unica razon de usar qtrle. Medido con el test: 100% de pixeles opacos sin esto.
    // Que la pagina ponga `background: transparent` NO basta: eso es el contenido, no la
    // ventana.
    transparent: true,
    backgroundColor: '#00000000',
    // contextIsolation:false es la configuracion MEDIDA en el experimento: executeJavaScript
    // ve las __montar/__setT que define la propia pagina. No hay preload ni node aqui.
    webPreferences: { offscreen: true, nodeIntegration: false, contextIsolation: false }
  });

  const urlDev = process.env.VITE_DEV_SERVER_URL;
  if (urlDev) await v.loadURL(new URL('grafico.html', urlDev).toString());
  else await v.loadFile(path.join(process.env.DIST!, 'dist/grafico.html'));

  // OBLIGATORIO y no cosmetico: al CREARLA, Windows recorta la ventana al area de trabajo.
  // Medido: pedir 1080x1928 daba 1080x1032 y los MOV salian cortados por la mitad sin que
  // nada lo dijera. setContentSize DESPUES de cargar si lo aplica. enableLargerThanScreen
  // no sirve — es solo macOS, tambien medido.
  v.setContentSize(ancho, altoTotal);

  await v.webContents.executeJavaScript('window.__listo()');
  ventanaGraficos = v;
  return v;
}

// El lote lo cierra quien lo abrio. Una sola ventana para todos los graficos: medido sobre
// 19 ciclos seguidos, no se degrada (reintentos 1.32 al principio y 1.32 al final), asi que
// reciclarla periodicamente no compra nada.
//
// PUNTA SUELTA hasta que exista la PIEZA 2: hoy no la llama NADIE, asi que la ventana queda
// viva despues del render. Si en ese estado el usuario cierra la ventana principal,
// 'window-all-closed' NO se dispara —la offscreen sigue contando como ventana— y la app NO
// se cierra: se queda como proceso huerfano sin interfaz. La pieza 2 tiene que llamar a
// esto en su finally.
// export: todavia no la llama nadie y sin el `export` tsc la rechaza con TS6133. Es ademas
// la superficie que consumira la PIEZA 2.
export function cerrarVentanaGraficos() {
  if (ventanaGraficos && !ventanaGraficos.isDestroyed()) ventanaGraficos.destroy();
  ventanaGraficos = null;
}


async function capturarPaginaConReintentos(webContents: BrowserWindow['webContents']) {
  let ultimoError: unknown;
  for (let intento = 1; intento <= MAX_INTENTOS_CAPTURA; intento++) {
    try {
      return await webContents.capturePage();
    } catch (error) {
      ultimoError = error;
      const mensaje = error instanceof Error ? error.message : String(error);
      if (!mensaje.includes('UnknownVizError') || intento === MAX_INTENTOS_CAPTURA) throw error;
      await writeDebugLog(`[GRAFICO] capturePage UnknownVizError; reintento ${intento}/${MAX_INTENTOS_CAPTURA - 1} en ${ESPERA_REINTENTO_CAPTURA_MS} ms`);
      await new Promise(resolve => setTimeout(resolve, ESPERA_REINTENTO_CAPTURA_MS));
    }
  }
  throw ultimoError;
}
/**
 * Renderiza un grafico a un .mov con alpha. Devuelve la ruta, o null si falla: se pierde ese
 * grafico, nunca el export.
 *
 * TODAVIA SIN CACHE POR HASH — cada llamada renderiza. Es el paso siguiente.
 */export async function renderGraphicClip(
  graphicData: any,
  opciones: {
    ancho?: number; alto?: number; fps?: number; duracion?: number;
    modo?: 'overlay' | 'pantalla';
    /** El proyecto donde se guarda (antes se leía del proyecto activo global). */
    proyecto?: string | null;
  } = {}
): Promise<string | null> {
  const ancho = opciones.ancho ?? 1080;
  const alto = opciones.alto ?? 1920;
  const fps = opciones.fps ?? 30;
  const duracion = opciones.duracion ?? 2;
  const modo = opciones.modo ?? 'overlay';
  const totalFrames = Math.round(duracion * fps);

  const proyecto = opciones.proyecto ?? null;
  if (!proyecto) {
    await writeDebugLog('[GRAFICO] Sin proyecto activo: no se renderiza.');
    return null;
  }

  // initProjectDirs ya NO crea cache/graficos —salio de SUB_CACHE en 7dd9b64 para que
  // cleanupProjectTemp deje de borrarla—, asi que la crea quien la llena. Verificado.
  const destDir = dirCache(proyecto, 'graficos');
  await fs.promises.mkdir(destDir, { recursive: true });

  // El nombre ES el hash: no hay indice que mantener ni que pueda desincronizarse del disco.
  const hash = hashGrafico(graphicData, ancho, alto, duracion, fps);
  const destino = path.join(destDir, `${hash}.mov`);

  // ACIERTO. Se exige tamano > 0: un MOV de 0 bytes de un render interrumpido existe pero no
  // es un acierto, seria un hueco en el video.
  try {
    const st = await fs.promises.stat(destino);
    if (st.size > 0) {
      await writeDebugLog(`[GRAFICO] ACIERTO ${hash} — ${graphicData?.type} — ` +
        `${(st.size / 1048576).toFixed(2)} MB — sin renderizar`);
      return destino;
    }
    await writeDebugLog(`[GRAFICO] ${hash} estaba a 0 bytes: no cuenta, se re-renderiza.`);
  } catch (e) { /* no existe: se renderiza */ }

  const yaHabiaLote = loteGraficosActivo;
  loteGraficosActivo = true;

  let ff: ReturnType<typeof spawn> | null = null;
  const t0 = Date.now();
  let intentosTotales = 0;
  let framesEnElTope = 0;

  try {
    const v = await obtenerVentanaGraficos(ancho, alto);
    await v.webContents.executeJavaScript(
      `window.__montar(${JSON.stringify(graphicData)}, ` +
      `${JSON.stringify({ ancho, alto, modo })})`);

    // Que el bitmap mida lo pedido NO se da por hecho: es exactamente el fallo silencioso
    // que se midio. Si no cuadra se aborta antes de escribir un MOV cortado.
    const sonda0 = await capturarPaginaConReintentos(v.webContents);
    const tam = sonda0.getSize();
    if (tam.width !== ancho || tam.height !== alto + SONDA_ALTO) {
      throw new Error(`la ventana mide ${tam.width}x${tam.height} y se pidio ` +
        `${ancho}x${alto + SONDA_ALTO}: el MOV saldria recortado`);
    }

    // Patron NUEVO en este codigo: todo lo demas invoca ffmpeg con exec y una cadena. Aqui
    // hace falta spawn porque los frames entran por stdin y exec bufferea la salida entera.
    // El bitmap es BGRA (no RGBA) y qtrle es el unico codec verificado que conserva alpha.
    ff = spawn('ffmpeg', [
      '-y',
      '-f', 'rawvideo', '-pix_fmt', 'bgra',
      '-s', `${ancho}x${alto}`, '-r', String(fps),
      '-i', 'pipe:0',
      '-an', '-c:v', 'qtrle', '-pix_fmt', 'argb',
      destino
    ]);

    // stderr es donde ffmpeg dice POR QUE murio. Ninguna llamada del proyecto lo lee hoy;
    // sin esto un fallo seria "codigo 1" y nada mas. Se acota para no crecer sin limite.
    let stderr = '';
    ff.stderr!.on('data', (d) => {
      stderr += d.toString();
      if (stderr.length > 64000) stderr = stderr.slice(-64000);
    });

    const salida = new Promise<void>((resolve, reject) => {
      ff!.on('error', (e) => reject(new Error('no se pudo lanzar ffmpeg: ' + e.message)));
      ff!.on('close', (code) => code === 0
        ? resolve()
        : reject(new Error(`ffmpeg salio con codigo ${code}. stderr:\n` + stderr.slice(-1500))));
    });

    const bytesSonda = SONDA_ALTO * ancho * 4;
    const offSonda = (Math.floor(SONDA_ALTO / 2) * ancho + Math.floor(ancho / 2)) * 4;

    for (let i = 0; i < totalFrames; i++) {
      const t = i / fps;
      // SONDA_FPS y no fps: la pagina codifica con 30 fijo. Ver el comentario del acoplado.
      const esperado = Math.round((t * SONDA_FPS) % 255);
      await v.webContents.executeJavaScript(`window.__setT(${t})`);

      // LAZO CERRADO. Medido: solo ~68% de los frames llega correcto a la primera captura;
      // sin esta comprobacion uno de cada tres MOV llevaria el frame equivocado.
      let frame: Buffer | null = null;
      for (let intento = 1; intento <= MAX_INTENTOS_FRAME; intento++) {
        const img = await capturarPaginaConReintentos(v.webContents);
        const raw = img.toBitmap();   // Electron 43+: copia del bitmap en sRGB
        intentosTotales++;
        // Los TRES canales, no solo uno: la sonda es gris, asi que B, G y R tienen que
        // valer lo mismo Y coincidir con lo esperado. Cuesta igual y descarta ruido.
        const b = raw[offSonda], g = raw[offSonda + 1], r = raw[offSonda + 2];
        if (b === esperado && g === esperado && r === esperado) {
          // toBitmap() ya devuelve una copia propia; se conserva una vista de sus bytes estables.
          // El subarray descarta la franja de la sonda, que no viaja a ffmpeg.
          frame = raw.subarray(bytesSonda);
          if (intento === MAX_INTENTOS_FRAME) framesEnElTope++;
          break;
        }
      }
      if (!frame) {
        throw new Error(`el frame ${i} no llego tras ${MAX_INTENTOS_FRAME} intentos ` +
          `(se esperaba sonda=${esperado})`);
      }

      // Backpressure: si el pipe se llena, write devuelve false y hay que esperar a 'drain'.
      if (!ff.stdin!.write(frame)) await once(ff.stdin!, 'drain');
    }

    ff.stdin!.end();
    await salida;

    const { size } = await fs.promises.stat(destino);
    // framesEnElTope aparte de la media: un maximo de 5 suelto es ruido, pero veinte frames
    // rozando el tope es un tipo de grafico a punto de fallar entero.
    await writeDebugLog(`[GRAFICO] RENDER ${hash} — ${graphicData?.type} — ` +
      `${totalFrames}f ${ancho}x${alto} — ${(size / 1048576).toFixed(2)} MB — ` +
      `${Date.now() - t0} ms — ${(intentosTotales / totalFrames).toFixed(2)} intentos/frame — ` +
      `${framesEnElTope} frame(s) en el tope de ${MAX_INTENTOS_FRAME}`);
    return destino;

  } catch (e: any) {
    // Se pierde ESTE grafico, no el export. Y se dice por que.
    await writeDebugLog(`[GRAFICO] FALLO (${graphicData?.type}): ${e?.stack || e?.message || String(e)}`);
    try { ff?.kill(); } catch {}
    try { await fs.promises.unlink(destino); } catch {}
    return null;
  } finally {
    loteGraficosActivo = yaHabiaLote;
  }
}

/**
 * Renderiza una lista de graficos con UNA sola ventana offscreen. Devuelve un array
 * POSICIONAL: rutas[i] es null si ese grafico falto, y los huecos NO desplazan a los demas.
 * La PIEZA 3 necesita saber CUAL falto para poder decir "esperaba 19, compuse 17".
 */
export async function renderGraphicClipsLote(
  peticiones: { graphicData: any; duracion?: number }[],
  opciones: { aspectRatio?: string; resolution?: string;
              fps?: number; modo?: 'overlay' | 'pantalla';
              /** El proyecto de la ventana que pidió el lote, AHORA (antes, el proyecto activo global). */
              proyecto?: () => string | null } = {},
  emitirProgreso?: (p: { index: number; total: number; paragraph: string; type: string }) => void
) {
  // El lote no sabe de pixeles: recibe lo mismo que el export —formato y resolucion, que el
  // frontend ya tiene como estado persistido— y el tamano lo decide la funcion compartida.
  const { ancho, alto } = dimensionesDeExport(opciones.aspectRatio, opciones.resolution);
  const fps = opciones.fps ?? 30;
  const modo = opciones.modo ?? 'overlay';
  const total = peticiones.length;

  // Guarda de exclusion mutua. VA ANTES DEL try, y eso es lo que la hace correcta: si
  // estuviera dentro, el `finally` del lote rechazado llamaria a cerrarVentanaGraficos() y
  // DESTRUIRIA la ventana del lote que si esta trabajando — justo el destrozo que se quiere
  // evitar. El que llega tarde no toca nada.
  // Se rechaza en el acto, sin esperar ni encolar, y con la misma forma que la cancelacion por
  // falta de proyecto: asi quien lo consuma no necesita distinguir casos.
  if (loteEnCurso) {
    await writeDebugLog(`[GRAFICOS-LOTE] RECHAZADO: ya hay un lote en curso (${total} pedidos).`);
    return {
      rutas: new Array(total).fill(null) as (string | null)[], total,
      renderizados: 0, aciertos: 0, fallos: 0, sinIntentar: total,
      cancelado: true, motivo: 'ya hay un lote en curso'
    };
  }

  // Se captura AL EMPEZAR y en local. renderGraphicClip recibe el proyecto en CADA
  // llamada, asi que sin esto un cambio de proyecto a mitad de un lote de 19 mandaria los MOV
  // restantes a cache/graficos del proyecto NUEVO, mezclando dos proyectos en disco.
  // Se CANCELA y no se bloquea: bloquear el cambio de proyecto 50 s se siente como que la app
  // se rompio, y cancelar no pierde trabajo — los MOV ya escritos siguen en cache/graficos y
  // la siguiente generacion los reutiliza en ~2 ms por el hash.
  const proyectoActual = () => (opciones.proyecto ? opciones.proyecto() : null);
  const proyectoDelLote = proyectoActual();

  const rutas: (string | null)[] = new Array(total).fill(null);
  let aciertos = 0, renderizados = 0, fallos = 0, intentados = 0;
  let cancelado = false, motivo = '';

  loteGraficosActivo = true;
  loteEnCurso = true;
  const t0 = Date.now();

  try {
    if (!proyectoDelLote) {
      cancelado = true;
      motivo = 'no hay proyecto activo';
    }

    for (let i = 0; i < total && !cancelado; i++) {
      if (proyectoActual() !== proyectoDelLote) {
        cancelado = true;
        motivo = `el proyecto cambio a mitad: ${path.basename(proyectoDelLote!)} -> ` +
          `${proyectoActual() ? path.basename(proyectoActual()!) : '(ninguno)'}`;
        break;
      }

      const duracion = peticiones[i].duracion ?? 2;

      // SOLO para el texto del progreso. Un acierto de cache tarda ~2 ms, asi que anunciar
      // "renderizando" seria mentira y la barra saltaria sin explicacion. La AUTORIDAD sobre
      // si hay acierto es renderGraphicClip: si esto se equivocara, lo unico erroneo seria
      // una palabra en un mensaje.
      const hash = hashGrafico(peticiones[i].graphicData, ancho, alto, duracion, fps);
      let cacheado = false;
      try {
        const st = await fs.promises.stat(
          path.join(dirCache(proyectoDelLote!, 'graficos'), `${hash}.mov`));
        cacheado = st.size > 0;
      } catch (e) { /* no esta: se renderiza */ }

      // index en BASE 0: el frontend hace `data.index + 1` (main.tsx:1403). Es el patron de
      // :3135 (`index: item.index - 1`), NO el de :4121, que manda base 1 y produce el
      // off-by-one anotado como deuda BAJA. Copiado del que esta bien.
      emitirProgreso?.({
        index: i, total,
        paragraph: cacheado
          ? `Gráfico ${i + 1} de ${total}: reutilizado de la caché`
          : `Renderizando gráfico ${i + 1} de ${total}...`,
        type: 'Gráficos'
      });

      intentados++;
      const ruta = await renderGraphicClip(peticiones[i].graphicData,
        { ancho, alto, fps, duracion, modo, proyecto: proyectoDelLote });

      rutas[i] = ruta;                      // POSICIONAL: el hueco se queda en su sitio
      if (!ruta) fallos++;
      else if (cacheado) aciertos++;
      else renderizados++;
    }
  } finally {
    // Cierra la punta suelta de la PIEZA 1: la ventana offscreen no la cerraba nadie y quedaba
    // viva tras el render. Va ANTES de bajar la bandera a proposito: destruirla con
    // loteGraficosActivo todavia en true es lo que evita que window-all-closed mate la app si
    // resultara ser la ultima ventana viva.
    cerrarVentanaGraficos();
    loteGraficosActivo = false;
    loteEnCurso = false;
  }

  // Los "sin intentar" se dicen SIEMPRE que los haya: sin ese numero, un lote cancelado deja
  // "19 pedidos — 3 renderizados, 2 de cache, 0 fallidos" y faltan 14 sin explicar. Con el,
  // los sumandos cuadran con el total.
  const sinIntentar = total - intentados;
  await writeDebugLog(`[GRAFICOS-LOTE] ${total} pedidos — ${renderizados} renderizados, ` +
    `${aciertos} de cache, ${fallos} fallidos` +
    (sinIntentar > 0 ? `, ${sinIntentar} sin intentar` : '') +
    ` — ${((Date.now() - t0) / 1000).toFixed(1)}s` +
    (cancelado ? ` — CANCELADO: ${motivo}` : ''));

  return { rutas, total, renderizados, aciertos, fallos, sinIntentar, cancelado, motivo };
}

ipcMain.handle('render-graphics-batch', async (event,
    { graficos, aspectRatio, resolution, fps, modo }) => {
  try {
    const r = await renderGraphicClipsLote(graficos || [],
      { aspectRatio, resolution, fps, modo, proyecto: () => proyectoDe(event.sender) },
      (p) => event.sender.send('generation-progress', p));
    return { success: true, ...r };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('delete-project', async (event, { projectPath }) => {
  let release: (() => Promise<void>) | undefined;
  try {
    // Un proyecto abierto en OTRA ventana no se borra desde esta (aquella seguiría guardando en él).
    const enVentana = registro.ventanaConProyecto(projectPath);
    if (enVentana !== null && enVentana !== idDe(event.sender))
      throw new Error('Ese proyecto está abierto en otra ventana de Cipher. Ciérralo allí antes de borrarlo.');
    if (buildRunner.isRunning(projectPath) || await projectBusy(projectPath))
      throw new Error('Cancela la construcción y espera a que se detenga antes de eliminar el proyecto.');
    release = await claimProject(projectPath);
    // Si era el de esta ventana, deja de serlo (antes: el proyecto activo global pasaba a null).
    registro.olvidarProyecto(projectPath);
    if (await exists(projectPath)) {
      await fs.promises.rm(projectPath, OPCIONES_BORRADO);
      console.log(`[delete-project] Carpeta de proyecto eliminada: ${projectPath}`);
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  } finally { await release?.(); }
});

ipcMain.handle('delete-all-projects', async (event) => {
  // Con otra ventana con un proyecto abierto, no: le borraríamos el proyecto debajo.
  if (registro.otrasConProyecto(idDe(event.sender)).some(id => id !== SIN_VENTANA))
    return { success: false, error: 'Hay otra ventana de Cipher con un proyecto abierto. Ciérrala antes de borrar todos los proyectos.' };
  if (buildRunner.hasActiveRuns()) return { success: false, error: 'Hay una construcción activa. Cancélala antes de eliminar proyectos.' };
  const projectsDir = await getProjectsDir();
  let items: string[] = [];
  try {
    items = await fs.promises.readdir(projectsDir);
  } catch (err: any) {
    return { success: false, error: err.message };
  }

  const fallidos: { nombre: string; error: string }[] = [];
  let borrados = 0;
  for (const item of items) {
    const projectPath = path.join(projectsDir, item);
    let release: (() => Promise<void>) | undefined;
    try {
      if (!(await fs.promises.stat(projectPath)).isDirectory()) continue;
      if (await projectBusy(projectPath)) throw new Error('Otra instancia está construyendo este proyecto.');
      release = await claimProject(projectPath);
      await fs.promises.rm(projectPath, OPCIONES_BORRADO);
      borrados++;
    } catch (err: any) {
      // Un proyecto que no se deja borrar NO puede impedir que se borren los demas.
      // Antes un solo throw salia del bucle entero y dejaba el resto intacto en silencio.
      fallidos.push({ nombre: item, error: err.code || err.message });
    } finally { await release?.(); }
  }
  // Se limpia SIEMPRE, tambien con fallos: los que si se borraron ya no existen.
  registro.fijarProyecto(idDe(event.sender), null);
  console.log(`[delete-all-projects] ${borrados} borrados, ${fallidos.length} fallidos`);

  if (fallidos.length === 0) return { success: true, borrados };
  return {
    success: false, borrados, fallidos,
    error: `Se borraron ${borrados} proyecto(s). ${fallidos.length} no se pudieron borrar: ` +
      fallidos.map(f => `${f.nombre} (${f.error})`).join(', ')
  };
});

ipcMain.handle('clear-global-stock-cache', async (event) => {
  // El banco de stock es de todas las ventanas: vaciarlo mientras otra monta un vídeo le quita los
  // clips que está a punto de usar.
  if ([...trabajando].some(id => id !== idDe(event.sender)))
    return { success: false, error: 'Otra ventana de Cipher está haciendo un vídeo. Espera a que termine para vaciar la caché de stock.' };
  try {
    const stockDir = path.join(getBancoClipsPath(), 'stock');
    if (await exists(stockDir)) {
      await fs.promises.rm(stockDir, { recursive: true, force: true });
      await fs.promises.mkdir(stockDir, { recursive: true });
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('save-project-state', async (event, state) => {
  try {
    const activo = proyectoDe(event.sender); // el de ESTA ventana (antes, el global)
    const targetPath = state.projectPath || activo || process.cwd();
    if (state.projectPath && state.projectPath !== activo)
      throw new Error('No se puede guardar un estado antiguo sobre otro proyecto.');
    const existing = await readJson<any>(path.join(targetPath, 'project-state.json')).catch(() => null);
    if (existing?.id && existing.id !== state.id) throw new Error('La identidad del proyecto no coincide.');
    const filePath = path.join(targetPath, 'project-state.json');
    const sanitized = await sanitizeProjectState(state);
    // ── LO QUE ESCRIBE EL PROCESO PRINCIPAL NO SE PISA ────────────────────────────────────
    //
    // Este guardado REEMPLAZA el fichero entero con lo que manda el renderer, y el renderer no
    // conoce los campos que el orquestador escribe directamente en disco: `visualsSelections`
    // y `sourceMatches` no aparecen ni una vez en main.tsx.
    //
    // Resultado medido: una tirada completa -- 49 de 49 escenas dirigidas y renderizadas, acta
    // con `status: complete` y `persistedTo` apuntando a este mismo fichero -- quedaba con
    // `visualsSelections: 0`, porque el guardado que hace la interfaz justo despues la borraba.
    // Los clips seguian en disco; lo que se perdia era saber que existian, y con ello quince
    // minutos de render y una llamada al director.
    //
    // Estos campos se conservan del fichero cuando el estado entrante no los trae. No es un
    // parche: son datos que el renderer no gestiona y no tiene por que mandar.
    for (const campo of ['visualsSelections', 'sourceMatches', 'sourceMatchesFrom', 'stockAutoState'])
      if (existing && existing[campo] !== undefined && (sanitized as any)[campo] === undefined)
        (sanitized as any)[campo] = existing[campo];
    sanitized.date = Date.now();
    await atomicJson(filePath, sanitized);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('load-project-state', async (event) => {
  try {
    const activo = proyectoDe(event.sender);
    if (activo) {
      const stateFile = path.join(activo, 'project-state.json');
      if (await exists(stateFile)) {
        const parsed = await sanitizeProjectState(await readJson<any>(stateFile));
        return { success: true, data: parsed };
      }
    }
    // Backward compatibility fallback to process.cwd()
    const filePath = path.join(process.cwd(), 'project-state.json');
    if (await exists(filePath)) {
      const parsed = await sanitizeProjectState(await readJson<any>(filePath));
      return { success: true, data: parsed };
    }
    return { success: false, error: 'No se encontró proyecto activo.' };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

ipcMain.on('ready-to-close', (event) => {
  // Se cierra la ventana que ya guardó, no "la ventana": con dos, cerrar una no toca la otra.
  const win = ventanaDe(event.sender)
  if (win && !win.isDestroyed()) {
    win.destroy();
  }
});

// FASE 2: «＋ Ventana». Otra ventana de Cipher, con su propio proyecto (fase 1), hasta tres.
ipcMain.handle('abrir-ventana', async (event) => {
  try {
    requireCipherWindow(event);
    if (ventanasAbiertas() >= MAX_VENTANAS)
      return { success: false, error: `Ya hay ${MAX_VENTANAS} ventanas de Cipher abiertas, que es el máximo. Cierra una para abrir otra.` };
    createWindow(ventanaDe(event.sender));
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

// FASE 2: la pantalla avisa cuando ESTA ventana empieza o acaba un vídeo (Crear con IA, montaje,
// export, voz, transcripción). Sirve para preguntar antes de cerrarla y para no dejar vaciar la
// caché de stock desde otra.
ipcMain.handle('marcar-trabajo', async (event, enMarcha: unknown) => {
  const id = idDe(event.sender);
  if (id === SIN_VENTANA) return { success: false };
  const antes = trabajando.has(id);
  if (enMarcha === true) trabajando.add(id); else trabajando.delete(id);
  if (antes !== trabajando.has(id)) avisarVentanas();
  return { success: true };
});

// FASE 2, la tira de ventanas: lo que pide cada ventana al abrirse (después le llegan los cambios) y
// pulsar otra ventana en la tira, que la trae delante.
ipcMain.handle('ventanas-lista', async (event) => estadoVentanas(idDe(event.sender)));
ipcMain.handle('enfocar-ventana', async (event, id: unknown) => {
  try {
    requireCipherWindow(event);
    const w = typeof id === 'number' ? registro.ventana(id) : null;
    if (!w || w.isDestroyed()) return { success: false, error: 'Esa ventana ya no está abierta.' };
    if (w.isMinimized()) w.restore();
    w.focus();
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('save-project-as', async (event, state) => {
  try {
    const win = ventanaParaDialogo(event.sender);
    if (!win) return { success: false, error: 'Ventana no disponible' };
    const { filePath, canceled } = await dialog.showSaveDialog(win, {
      title: 'Guardar Proyecto Como',
      defaultPath: proyectoDe(event.sender) ? path.join(proyectoDe(event.sender)!, 'project-state.json') : path.join(process.cwd(), 'project-state.json'),
      filters: [{ name: 'JSON Project', extensions: ['json'] }]
    });
    if (canceled || !filePath) {
      return { success: false, error: 'Guardado cancelado por el usuario' };
    }
    const sanitized = await sanitizeProjectState(state);
    sanitized.date = Date.now();
    await atomicJson(filePath, sanitized);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('open-project', async (event) => {
  try {
    const win = ventanaParaDialogo(event.sender);
    if (!win) return { success: false, error: 'Ventana no disponible' };
    const { filePaths, canceled } = await dialog.showOpenDialog(win, {
      title: 'Abrir Proyecto',
      defaultPath: await getProjectsDir(),
      filters: [{ name: 'JSON Project', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (canceled || !filePaths || filePaths.length === 0) {
      return { success: false, error: 'Carga cancelada' };
    }
    const filePath = filePaths[0];
    const projectPath = path.dirname(filePath);
    
    const parsed = await sanitizeProjectState(await readJson<any>(filePath));

    // Mismo criterio que load-project: NO se limpia el temp del proyecto que se abre,
    // y el anterior se limpia solo cuando el nuevo ya esta cargado.
    await initProjectDirs(projectPath);
    await projectLocations.rememberProject(projectPath);

    // El proyecto pasa a ser el de ESTA ventana; el anterior de esta ventana se cancela y se limpia
    // (antes, el de toda la app). Si ya está abierto en otra ventana, no se abre aquí.
    const yaAbierto = await abrirEnVentana(event.sender, projectPath);
    if (yaAbierto) return { success: false, error: yaAbierto };

    return { success: true, data: parsed, projectPath };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});



function cleanMarkdown(text: string): string {
  if (!text) return '';
  const lines = text.split('\n');
  const cleanedLines: string[] = [];
  const sectionKeywords = [
    'gancho', 'enigma', 'desarrollo', 'aterrizaje', 'cierre', 
    'título', 'titulo', 'guión', 'guion', 'script', 'sección', 'seccion', 
    'introducción', 'introduccion', 'conclusión', 'conclusion', 
    'escena', 'paso', 'bloque', 'parte', 'fase'
  ];

  for (let line of lines) {
    let trimmed = line.trim();
    if (!trimmed) continue;

    // Skip lines that are conversational filler from the assistant
    const lowerTrimmed = trimmed.toLowerCase();
    if (
      lowerTrimmed.startsWith('aquí tienes') ||
      lowerTrimmed.startsWith('aqui tienes') ||
      lowerTrimmed.startsWith('este guion') ||
      lowerTrimmed.startsWith('este guió') ||
      lowerTrimmed.startsWith('he reescrito') ||
      lowerTrimmed.startsWith('explicación del estilo') ||
      lowerTrimmed.startsWith('explicacion del estilo') ||
      lowerTrimmed.startsWith('estilo utilizado') ||
      lowerTrimmed.startsWith('espero que') ||
      lowerTrimmed.startsWith('nota:') ||
      lowerTrimmed.startsWith('importante:')
    ) {
      continue;
    }

    // 1. Remove markdown headings
    if (trimmed.startsWith('#')) {
      const headingText = trimmed.replace(/^#+\s*/, '').trim();
      const lowerHeading = headingText.toLowerCase();
      const isStructural = sectionKeywords.some(keyword => lowerHeading.includes(keyword)) || headingText.length < 25;
      if (isStructural) {
        continue;
      }
      trimmed = headingText;
    }

    // 2. Remove list bullets at start (e.g. "- ", "* ", "+ ")
    trimmed = trimmed.replace(/^[-*+]\s+/, '');

    // 3. Remove numbered list prefixes (e.g. "1. ", "12. ")
    trimmed = trimmed.replace(/^\d+\.\s+/, '');

    // 4. Remove bold/italic label prefixes like "**Gancho:**" or "**Desarrollo:**"
    trimmed = trimmed.replace(/^\*+([^*:]+)\*+:\s*/, '');

    // 5. Remove bold/italic markup anywhere
    trimmed = trimmed.replace(/\*\*|__|\*|_/g, '');

    // 6. Remove bracketed text/directions like [Música], (Risas)
    trimmed = trimmed.replace(/\[[^\]]+\]/g, '');
    trimmed = trimmed.replace(/\([^)]+\)/g, '');

    // Clean up spaces
    trimmed = trimmed.replace(/\s+/g, ' ').trim();

    if (trimmed.length > 0) {
      cleanedLines.push(trimmed);
    }
  }

  return cleanedLines.join('\n\n');
}

// ── LA CORRECCION DE LA TRANSCRIPCION, EN UN SOLO SITIO ─────────────────────────────────
//
// POR QUE ESTA AQUI Y NO DENTRO DE LA REESCRITURA. Hasta el 04-11-2026 esto vivia dentro de
// `rewrite-transcript`: corregia, reescribia con el texto bueno y TIRABA la correccion. Asi
// que el texto corregido no llegaba a nada mas, y lo que Whisper oyo mal seguia en el estado
// guardado. Comprobado en un proyecto real: el disco todavia decia «que sus denazaré» despues
// de reescribir.
//
// Y de la transcripcion guardada sale mas de lo que parece: el GANCHO que el prompt manda
// conservar literal, el texto de cada escena que lee el director para buscar fotos, los
// cortes del montaje cuando se usa el audio original, y los graficos cuando no se reescribe.
// Corrigiendo una vez aqui, y guardando el resultado, todas esas leen ya la version buena.
//
// NO BLOQUEA NUNCA. Sin clave, si el modelo falla, si el control no pasa o si el reparto sobre
// los segmentos no cuadra, se devuelve la transcripcion tal cual: es una mejora, y una mejora
// que se cae no puede dejar a nadie sin transcripcion.
async function corregirTranscripcion (
  segmentos: Array<{ start?: number; end?: number; text?: string }>,
  textoCorrido: string,
  gancho: string,
): Promise<{
  aplicada: boolean; motivo?: string; texto: string; gancho: string
  segmentos: Array<{ start?: number; end?: number; text?: string }>; cambios: number
}> {
  const sinTocar = { aplicada: false, texto: textoCorrido, gancho, segmentos, cambios: 0 }
  loadEnv()
  const clave = process.env.DEEPSEEK_API_KEY
  if (!clave) return { ...sinTocar, motivo: 'no hay DEEPSEEK_API_KEY' }
  if (!textoCorrido.trim()) return { ...sinTocar, motivo: 'la transcripción está vacía' }

  const RV = await import('./revision-guion')
  try {
    const r = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clave}` },
      body: JSON.stringify({
        model: 'deepseek-v4-pro', temperature: 0,
        max_tokens: Math.min(8000, Math.ceil(textoCorrido.length / 2) + 600),
        stream: false, thinking: { type: 'disabled' },
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: RV.INSTRUCCION_CORRECCION + '\n\nTEXTO:\n' + textoCorrido }]
      })
    })
    if (!r.ok) throw new Error(`DeepSeek ${r.status}`)
    const data = (await r.json()) as any
    const c = RV.leerJSON(String(data?.choices?.[0]?.message?.content || ''))
    // Solo se controla el TEXTO: el gancho ya no se le pide al modelo.
    const control = RV.validarCorreccion(textoCorrido, '', c)
    if (!control.vale) return { ...sinTocar, motivo: control.motivo }

    const texto = String(c.texto).trim()
    // Los segmentos son lo que de verdad lee el resto de Cipher. Si el texto corregido no se
    // puede repartir sobre ellos sin mover un tiempo, NO se aplica nada: dejar el texto
    // corrido corregido y los segmentos crudos seria la peor de las tres opciones, porque las
    // dos versiones dirian cosas distintas y nadie sabria cual esta leyendo.
    const nuevos = RV.repartirCorreccion(segmentos, texto)
    if (!nuevos) return { ...sinTocar, motivo: 'la corrección no se pudo repartir sobre los segmentos' }

    // Cuantas palabras cambiaron DE VERDAD, para poder enseñarlo en vez de pedir fe.
    const { contarCambios } = await import('../shared/reparto-correccion')
    const cambios = contarCambios(textoCorrido, texto)
    // EL GANCHO CORREGIDO SE SACA DEL TEXTO CORREGIDO, no se le pide al modelo. El crudo empieza
    // por el gancho, asi que basta partirlo en dos trozos --gancho y resto-- y repartir sobre
    // ellos lo corregido: el primer trozo es el gancho, con sus arreglos y sin una palabra de
    // mas. Solo lo necesita la reescritura cuando el texto no paso por aqui al salir de Whisper.
    let ganchoCorregido = gancho
    if (gancho) {
      const plano = (t: string) => t.replace(/\s+/g, ' ').trim()
      const g = plano(gancho), todo = plano(textoCorrido)
      const dos = todo.startsWith(g) && todo.length > g.length
        ? RV.repartirCorreccion([{ text: g }, { text: todo.slice(g.length) }], texto) : null
      if (!dos) return { ...sinTocar, motivo: 'no se pudo sacar el gancho del texto corregido' }
      ganchoCorregido = String(dos[0].text || '').trim()
    }
    return {
      aplicada: true, texto,
      gancho: ganchoCorregido,
      segmentos: nuevos as Array<{ start?: number; end?: number; text?: string }>,
      cambios,
    }
  } catch (e: any) {
    return { ...sinTocar, motivo: e?.message || 'sin respuesta' }
  }
}

// EL BOTON DE CORREGIR, Y LO QUE SE LLAMA SOLO AL TERMINAR WHISPER.
ipcMain.handle('corregir-transcripcion', async (_event, { segmentos }) => {
  const segs = Array.isArray(segmentos) ? segmentos : []
  if (!segs.length) return { success: false, error: 'no hay transcripción que corregir' }
  const textoCorrido = segs.map((s: any) => String(s?.text || '')).join(' ').replace(/\s+/g, ' ').trim()
  // Sin gancho: aqui no hace falta. Sale despues de los segmentos corregidos, y calcularlo
  // seria un sitio mas por donde una correccion buena podria acabar tirada.
  const r = await corregirTranscripcion(segs, textoCorrido, '')
  await writeDebugLog(`[CORRECCION] ${r.aplicada
    ? r.cambios + ' palabra(s) corregida(s) en ' + segs.length + ' segmentos'
    : 'no aplicada (' + r.motivo + ')'}`)
  return { success: true, aplicada: r.aplicada, motivo: r.motivo,
    texto: r.texto, segmentos: r.segmentos, cambios: r.cambios }
})

// IPC handle for rewriting transcription using DeepSeek API
// EL BOTON DE TIEMPOS LLEGA AQUI.
//
// Antes este handler solo recibia el texto, y el prompt no decia en ningun sitio cuanto debia
// durar el guion: MEDIDO, reescribia a 4-5x y un video de 83 s salia con 6,5 minutos de voz.
// Ahora recibe los minutos que pidio el usuario y, en el camino A, el arranque real del video
// de origen, que es un gancho ya probado y no se tira.
//
// `payload` admite la forma vieja (una cadena suelta) para no romper ninguna llamada antigua.
ipcMain.handle('rewrite-transcript', async (_event, payload) => {
  const esObjeto = payload && typeof payload === 'object'
  const text: string = esObjeto ? String(payload.text || '') : String(payload || '')
  const minutos: MinutosGuion | null = esObjeto && payload.minutos ? payload.minutos : null
  const ganchoOriginal: string = esObjeto ? String(payload.ganchoOriginal || '') : ''
  // Lo pone el renderer cuando el texto que manda ya es el corregido y guardado.
  const yaCorregida: boolean = esObjeto ? payload.yaCorregida === true : false
  // La voz elegida es una clonada de OmniVoice: cambia la parte 4 del prompt (ver mas abajo).
  const vozClonada: boolean = esObjeto ? payload.vozClonada === true : false
  try {
    let promptPath = path.join(process.cwd(), 'src/prompt-maestro.txt')
    if (!(await exists(promptPath))) {
      const possiblePaths = [
        path.join(app.getAppPath(), 'src/prompt-maestro.txt'),
        path.join(__dirname, '../../src/prompt-maestro.txt'),
        path.join(__dirname, '../prompt-maestro.txt'),
        path.join(process.cwd(), 'prompt-maestro.txt')
      ]
      for (const p of possiblePaths) {
        if (await exists(p)) {
          promptPath = p
          break
        }
      }
    }

    if (!(await exists(promptPath))) {
      return { success: false, error: 'No se encontró el archivo prompt-maestro.txt en cipher-studio/src' }
    }

    const hoyDicho = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
    // [HOY] lo pone aqui (20-11-2026): sin la fecha el guionista adivinaba el año de «este año».
    const promptLeido = (await fs.promises.readFile(promptPath, 'utf8')).split('[HOY]').join(hoyDicho)
    // ── LA VOZ CLONADA LLEVA SUS PROPIAS REGLAS DE ESCRITURA (20-11-2026) ──
    // La parte 4 del prompt maestro esta medida contra ElevenLabs. Con una voz de OmniVoice se
    // cambia entera por la medida contra esa voz (siglas con el nombre de las letras, un nombre
    // extranjero por frase, sin etiquetas de pausa). El fichero no se toca, y va ANTES del estilo:
    // `aplicarEstilo` conserva la parte 4 tal cual le llega, asi que vale para cualquier estilo.
    let promptTemplate = promptLeido
    if (vozClonada) {
      const VZ = await import('./guion-para-voz')
      const pv = VZ.plantillaParaVozClonada(promptLeido)
      promptTemplate = pv.plantilla
      await writeDebugLog(`[REESCRITURA] voz clonada: ${pv.sustituida ? 'la parte 4 es la de OmniVoice' : 'no encontre la parte 4 del prompt maestro; el bloque de OmniVoice va añadido'}`)
    }

    // ── EL ESTILO NARRATIVO Y LOS DATOS INVESTIGADOS (fase 3 de docs/ESTILOS-NARRATIVOS.md) ──
    // Sin estilo y sin dosier no se entra aqui y el prompt sale por la misma linea de siempre.
    // Se comprueba ANTES de la correccion: un estilo que no se puede aplicar no paga nada.
    const idEstilo: string = esObjeto && typeof payload.idEstilo === 'string' ? payload.idEstilo.trim() : ''
    // Fase 4: el texto es solo una IDEA. Sin datos investigados no se escribe nada (ver abajo).
    const esIdea: boolean = esObjeto ? payload.esIdea === true : false
    let plantillaEstilo = ''
    let segundosEstilo: number | null = null
    let datos = { escritor: '', revisor: '', n: 0 }
    let PE: typeof import('./prompt-estilo') | null = null
    // EL PLAN LEGAL POR ACTOS: solo con una ficha con la receta «legal-actos» (ver `planParaReescritura`).
    let PL: typeof import('./plan-legal') | null = null
    let planLegal: { estado: import('./plan-legal').EstadoPlanLegal; escritor: string; revisor: string; version: number } | null = null
    if (idEstilo || esIdea || (esObjeto && payload.dosier)) {
      PE = await import('./prompt-estilo')
      if (idEstilo) {
        const S = await import('./estilos')
        const estilo = S.leerEstilo(app.getPath('userData'), idEstilo)
        if (!estilo) return { success: false, error: 'No encuentro la ficha de estilo elegida (¿se borró?). Elige otra o «Mi estilo».' }
        // CUALQUIER FICHA VALE PARA CUALQUIER DURACION (John, 06-11-2026): no se rechaza, se adapta.
        // Para eso el prompt necesita saber cuanto duraban los videos de los que sale.
        segundosEstilo = typeof estilo.medidas?.segundos === 'number' ? estilo.medidas.segundos : null
        const aplicado = PE.aplicarEstilo(promptTemplate, estilo.ficha)
        if (!aplicado.ok) return { success: false, error: aplicado.motivo }
        plantillaEstilo = aplicado.plantilla
        // Sin la receta, `usar` es false y no cambia nada (lo clava tests/plan-legal.cjs). Con ella, o
        // llega un plan completo, o no se escribe: el bloque de la ficha habla de «los actos del plan».
        if (estilo.ficha.receta) {
          PL = await import('./plan-legal')
          // `versionLegal`: cada propuesta lleva su ángulo (la 0, el primero; la 1, el segundo).
          const pl = PL.planParaReescritura({ receta: estilo.ficha.receta, planLegal: esObjeto ? payload.planLegal : null, minutos, esIdea,
            version: esObjeto ? payload.versionLegal : 0 })
          if (pl.error) return { success: false, error: pl.error }
          if (pl.usar && pl.estado) planLegal = { estado: pl.estado, escritor: pl.escritor || '', revisor: pl.revisor || '', version: pl.version || 0 }
        }
      }
      // Con el plan legal, el guionista recibe el plan (sus delitos y penas ya investigados) y no el dosier.
      datos = planLegal ? { escritor: planLegal.escritor, revisor: planLegal.revisor, n: 0 }
        : PE.datosDelDosier(esObjeto ? payload.dosier : null, { idea: esIdea })
      if (esIdea && !datos.n) {
        return { success: false, error: 'Con una idea, el guion solo se escribe con datos investigados, y no hay ninguno. Reintenta la investigación o cambia la idea.' }
      }
    }

    // ── ESTILO «VÍDEOS CORTOS» (fase 2 de docs/ESTILO-VIDEOS-CORTOS.md) ──
    // Un bloque más por el mismo hueco que los datos investigados: otro orden, los hechos intactos y el
    // cierre en el último párrafo. El prompt maestro no se toca (John, 11-11-2026, «bloque aparte»).
    // No se combina con el plan legal: los dos deciden la estructura entera del guion.
    if (esObjeto && payload.videosCortos && typeof payload.videosCortos === 'object') {
      if (planLegal) return { success: false, error: '«Vídeos cortos» no se combina con el plan legal: elige una de las dos.' }
      const VC = await import('../shared/videos-cortos')
      const orden = (VC.ORDENES_CORTOS as readonly string[]).includes(payload.videosCortos.orden) ? payload.videosCortos.orden as import('../shared/videos-cortos').OrdenCortos : 'libre'
      const segundos = minutos ? minutos * 60 : Number(payload.videosCortos.segundosOriginal) || 60
      datos = { ...datos, escritor: [datos.escritor, VC.bloqueVideosCortos(orden, segundos)].filter(Boolean).join('\n') }
      await writeDebugLog(`[REESCRITURA] vídeos cortos: orden ${orden}, cierre de ${VC.segundosDeCierre(segundos)} s`)
    }

    // ── LO QUE WHISPER OYO MAL SE CORRIGE ANTES DE REESCRIBIR ──
    // El prompt manda conservar el arranque del video «identico». Si ese arranque llega en
    // bruto, el modelo copia obediente cada error de Whisper: medido el 03-11-2026, un guion
    // empezo con «los juegos EL ÁMBITO» y «te pusiste EL LADO».
    //
    // DESDE EL 04-11-2026 LA CORRECCION YA NO VIVE AQUI. Se hace una sola vez al terminar
    // Whisper (`corregir-transcripcion`) y se GUARDA, para que la lean tambien el gancho, el
    // director y el montaje. Si lo que llega viene de ahi, `yaCorregida` lo dice y no se paga
    // una segunda llamada. Lo que sigue cubre los dos casos que no pasan por Whisper: un texto
    // escrito o pegado a mano, y los proyectos de antes de este cambio.
    let textoUsado = text
    let ganchoUsado = ganchoOriginal
    let correccion: { aplicada: boolean; motivo?: string } = { aplicada: false }
    if (yaCorregida) {
      correccion = { aplicada: true }
      await writeDebugLog('[REESCRITURA] la transcripcion ya venia corregida y guardada: no se vuelve a corregir')
    } else if (text.trim()) {
      const segmentosFalsos = [{ start: 0, end: 0, text }]
      const r = await corregirTranscripcion(segmentosFalsos, text, ganchoOriginal)
      if (r.aplicada) {
        textoUsado = r.texto
        if (ganchoOriginal) ganchoUsado = r.gancho
        correccion = { aplicada: true }
      } else {
        correccion = { aplicada: false, motivo: r.motivo }
      }
      await writeDebugLog(`[REESCRITURA] transcripcion ${correccion.aplicada ? 'CORREGIDA' : 'en bruto (' + correccion.motivo + ')'}`)
    }

    // Lo usa EL REVISOR DEL GUION COMPLETO, mas abajo: la correccion se fue de aqui, el
    // revisor no.
    const RV = await import('./revision-guion')
    loadEnv()
    const claveDeepSeek = process.env.DEEPSEEK_API_KEY
    const pedirJSON = async (contenido: string, maxTokens: number): Promise<any> => {
      const r = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${claveDeepSeek}` },
        body: JSON.stringify({ model: 'deepseek-v4-pro', temperature: 0, max_tokens: maxTokens,
          stream: false, thinking: { type: 'disabled' }, response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: contenido }] })
      })
      if (!r.ok) throw new Error(`DeepSeek ${r.status}`)
      const data = (await r.json()) as any
      return RV.leerJSON(String(data?.choices?.[0]?.message?.content || ''))
    }

    // CON UN ESTILO, EL GANCHO ES EL DEL ESTILO (John, 06-11-2026): no se pasa el del original.
    const finalPrompt = plantillaEstilo && PE
      ? PE.promptConEstilo(plantillaEstilo, textoUsado, minutos, datos.escritor, segundosEstilo, planLegal ? 'legal-actos' : null)
      : datos.escritor
        ? construirPrompt(promptTemplate, textoUsado, minutos, ganchoUsado, datos.escritor)
        : construirPrompt(promptTemplate, textoUsado, minutos, ganchoUsado)
    await writeDebugLog(`[REESCRITURA] ${text.length} car de origen | duracion pedida: ${
      minutos ? minutos + ' min' : 'sin limite'} | gancho probado: ${
      plantillaEstilo ? 'no, manda el del estilo' : ganchoOriginal ? ganchoOriginal.length + ' car' : 'no'} | prompt final: ${finalPrompt.length} car${
      plantillaEstilo ? ' | estilo: ' + idEstilo : ''}${datos.n ? ' | dosier: ' + datos.n + ' datos' : ''}${
      planLegal ? ' | plan legal: ' + planLegal.estado.escenas.length + ' escenas, ángulo ' + (planLegal.version + 1) : ''}`)

    loadEnv() // Refresh env
    const apiKey = process.env.DEEPSEEK_API_KEY
    if (!apiKey) {
      return { success: false, error: 'No se configuró DEEPSEEK_API_KEY en el archivo .env' }
    }

    const SISTEMA = 'Eres un guionista experto. Tu única tarea es reescribir la transcripción siguiendo el estilo solicitado. IMPORTANTE: Entrega ÚNICAMENTE el texto corrido del guion final resultante que será hablado de forma continua frente a la cámara. Está estrictamente PROHIBIDO incluir títulos, encabezados, viñetas, formato markdown, saludos, introducciones, notas o comentarios adicionales. Empieza a responder directamente con el primer párrafo del guion.'
    const TECHO = minutos ? Math.min(8000, Math.max(1000, Math.ceil(caracteresPara(minutos) / 2))) : 8000

    const R = await import('./reescritura-respaldo')
    const G = await import('./gemini-claves')

    const resultado = await R.reescribirConRespaldo({
      haygemini: G.clavesGemini().length > 0,
      avisar: (m) => { void writeDebugLog('[REESCRITURA] ' + m) },
      pedirADeepSeek: async () => {
        const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-v4-pro',
        messages: [
          { role: 'system', content: SISTEMA },
          { role: 'user', content: finalPrompt }
        ],
        temperature: 0.7,
        // EL TECHO SE AJUSTA A LO QUE SE PIDIO.
        // 8000 fijos son ~24.000-32.000 caracteres: no frenaban nada, y por eso un guion de
        // un minuto salia con 5.666. Con un limite proporcional el modelo no puede irse a 5x
        // aunque quiera. En español cunde ~3,5 caracteres por token, asi que dividir entre 2
        // deja holgura de sobra para que nunca corte a mitad de frase.
        max_tokens: TECHO,
        thinking: { type: 'disabled' },
        stream: false
      })
    })
        if (!response.ok) {
          return { status: response.status, cuerpo: await response.text() }
        }
        const data = (await response.json()) as any
        const texto = data?.choices?.[0]?.message?.content
        // Una respuesta 200 SIN texto no es un exito: se trata como caida para que el
        // respaldo entre, en vez de devolver un guion vacio que nadie puede usar.
        return texto ? { status: 200, texto } : { status: 0, cuerpo: 'respuesta sin contenido' }
      },
      pedirAGemini: async () => {
        try {
          // Se reutiliza la rotacion que ya existe: con nueve claves, una en pausa o
          // rechazada no deja el guion sin escribir.
          const texto = await G.conClaveGemini<string>({
            codigoDe: (e: any) => String(e?.code || e?.status || ''),
            tarea: async (clave: string) => {
              let ultimo = ''
              // Un 404 es «ese modelo ya no existe», y un 429 del pro es que ESE modelo no tiene
              // cuota (el flash si, con la misma clave): se prueba el siguiente de la lista.
              // Cualquier otro fallo sale fuera, para que la rotacion de claves lo vea.
              for (const modelo of R.MODELOS_RESPALDO) {
                const r = await R.conReintento503(() => fetch(
                  `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${clave}`,
                  { method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(R.cuerpoGemini(SISTEMA, finalPrompt, TECHO)) }),
                  { avisar: (m) => { void writeDebugLog('[REESCRITURA] ' + m) } })
                if (R.pasaAlSiguienteModelo(r.status, modelo)) { ultimo = `${modelo}: ${r.status === 404 ? 'retirado' : 'sin cuota'}`; continue }
                if (!r.ok) {
                  const cuerpo = await r.text()
                  throw Object.assign(new Error(`Gemini ${r.status}: ${cuerpo.slice(0, 160)}`),
                    { code: r.status === 429 ? 'RATE_LIMIT' : r.status === 401 || r.status === 403 ? 'AUTH_FAILED' : 'ERROR', status: r.status })
                }
                const t = R.textoDeGemini(await r.json())
                if (t) { await writeDebugLog(`[REESCRITURA] respaldo con ${modelo}`); return t }
                ultimo = `${modelo}: sin texto`
              }
              throw Object.assign(new Error('Ningun modelo de respaldo respondio. ' + ultimo), { code: 'ERROR' })
            }
          })
          return { texto }
        } catch (e: any) {
          return { error: e?.message || 'fallo desconocido' }
        }
      }
    })

    if (!resultado.success || !resultado.data) {
      return { success: false, error: resultado.error || 'No se pudo reescribir el guion.' }
    }
    if (resultado.proveedor === 'gemini') {
      await writeDebugLog(`[REESCRITURA] guion escrito por ${R.MODELO_RESPALDO} (${resultado.motivoRespaldo})`)
    }
    let guionFinal = cleanMarkdown(resultado.data)

    // ── EL REVISOR DEL GUION COMPLETO ──
    // Devuelve ARREGLOS, no un guion nuevo, y `aplicarArreglos` comprueba cada uno: el
    // fragmento tiene que estar tal cual, cambiar algo y traer motivo. MEDIDO: sin ese filtro
    // 35 de 36 «arreglos» copiaban la frase sin cambiarla. Con el: arregla el error real
    // («¿Por qué esta vez...?» -> «Porque esta vez...») y en un guion bueno no toca nada.
    let revision: { aplicados: Array<{ fragmento: string; correccion: string; motivo: string }>; descartados: number } =
      { aplicados: [], descartados: 0 }
    if (claveDeepSeek && guionFinal.trim()) {
      try {
        // Con dosier, el revisor lo ve tambien: si no, «corregiria» un dato comprobado solo por no
        // estar en la transcripcion. Sin dosier la cadena es la de siempre.
        const rv = await pedirJSON(RV.INSTRUCCION_REVISION + '\n\nTRANSCRIPCIÓN:\n' + textoUsado +
          (datos.revisor ? '\n\n' + datos.revisor : '') + '\n\nGUION:\n' + guionFinal, 4000)
        const hecho = RV.aplicarArreglos(guionFinal, rv?.arreglos)
        guionFinal = hecho.texto
        revision = { aplicados: hecho.aplicados, descartados: hecho.descartados.length }
        await writeDebugLog(`[REVISION] ${hecho.aplicados.length} arreglos aplicados, ${hecho.descartados.length} descartados` +
          hecho.aplicados.map(a => `\n   «${a.fragmento}» -> «${a.correccion}» (${a.motivo})`).join(''))
      } catch (e: any) {
        await writeDebugLog(`[REVISION] no se pudo revisar: ${e?.message || e}`)
      }
    }

    // ── EL REVISOR DE LO REAL (20-11-2026): solo con «Mi estilo», el prompt maestro «el guionista con conciencia» ──
    // Ve la transcripcion y el dosier entero, y sus arreglos pasan por `aplicarArreglos`, como los del revisor de
    // arriba. Si falla, el guion sale como lo dejo el revisor y se apunta por que.
    if (claveDeepSeek && guionFinal.trim() && !plantillaEstilo) {
      try {
        const rr = await pedirJSON(RV.instruccionReal() + '\n\nHOY ES ' + hoyDicho + '.\n\nFUENTES:\nTRANSCRIPCIÓN DEL VÍDEO DE ORIGEN:\n' + textoUsado +
          (datos.revisor ? '\n\n' + datos.revisor : '') + '\n\nGUION:\n' + guionFinal, 5000)
        const real = RV.aplicarArreglos(guionFinal, rr?.arreglos)
        guionFinal = real.texto
        await writeDebugLog(`[REVISION-REAL] ${real.aplicados.length} arreglos aplicados, ${real.descartados.length} descartados` +
          real.aplicados.map(a => `\n   «${a.fragmento}» -> «${a.correccion}» (${a.motivo})`).join(''))
      } catch (e: any) {
        await writeDebugLog(`[REVISION-REAL] no se pudo revisar: ${e?.message || e}`)
      }
    }

    // ── EL PLAN LEGAL: VERIFICADOR DE HECHOS, REVISIÓN POR CÓDIGO Y ARREGLOS (solo con el plan) ──
    // Va después del revisor de siempre y nunca deja el guion peor (ver `revisarGuionLegal`). Si falla,
    // el guion sale como lo dejó el revisor y se apunta por qué.
    let revisionLegal: { fallos: string[]; fallosFinales: string[]; hechos: number; arreglos: number; avisos: string[] } | null = null
    if (planLegal && PL && guionFinal.trim()) {
      try {
        const r = await PL.revisarGuionLegal({ guion: guionFinal, estado: planLegal.estado, version: planLegal.version, pedirIA: pedirIAEstilo })
        guionFinal = r.guion
        revisionLegal = { fallos: r.fallos, fallosFinales: r.fallosFinales, hechos: r.hechos.length, arreglos: r.arreglos.length, avisos: r.avisos }
        await writeDebugLog(`[PLAN LEGAL] guion revisado: ${r.hechos.length} hecho(s) añadido(s) quitado(s), ${r.arreglos.length} arreglo(s), quedan ${r.fallosFinales.length} fallo(s)` +
          r.hechos.map(h => `\n   hecho: «${h.anadido}» (${h.porque})`).join('') + r.fallosFinales.map(f => '\n   queda: ' + f).join(''))
      } catch (e: any) {
        await writeDebugLog(`[PLAN LEGAL] no se pudo revisar el guion: ${e?.message || e}`)
      }
    }

    return { success: true, data: guionFinal, proveedor: resultado.proveedor, correccion, revision, ...(revisionLegal ? { revisionLegal } : {}) }
  } catch (err: any) {
    return { success: false, error: err.message || 'Error desconocido al reescribir con DeepSeek' }
  }
})

// ── PULIR EL GUION PARA LA VOZ ─────────────────────────────────────────────────────────
// Una voz sintetica obedece la puntuacion: la coma es una pausa corta, el punto media y el
// punto y aparte LARGA. Un guion en un solo bloque se locuta de carrerilla por muy bien
// escrito que este. Esto corrige eso, mas los articulos, las concordancias y las cifras y
// siglas que la voz leeria mal (2025, AI, %).
//
// MEDIDO sobre guiones reales: toca 1 frase de 200 en un guion bien reescrito y 38 de 50 en
// una transcripcion cruda. Cuesta ~3.000 tokens, la milesima parte de repetir una locucion.
//
// El resultado NO se acepta a ciegas: `controlarPulido` compara los vocabularios y, si el
// modelo reescribio en vez de pulir, se devuelve el guion original intacto.
ipcMain.handle('pulir-guion', async (_event, { guion }) => {
  const V = await import('./guion-para-voz')
  const texto = String(guion || '').trim()
  if (!texto) return { success: false, error: 'No hay guion que pulir.' }
  try {
    loadEnv()
    const apiKey = process.env.DEEPSEEK_API_KEY
    if (!apiKey) return { success: false, error: 'No se configuró DEEPSEEK_API_KEY en el .env' }

    const r = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'deepseek-v4-pro',
        messages: [{ role: 'user', content: V.INSTRUCCION_PULIDO + '\n\nGUION:\n' + texto }],
        // temperatura 0: pulir no es una tarea creativa, y con 0,7 cada pasada daba un
        // resultado distinto sobre el mismo guion.
        temperature: 0, max_tokens: 8000, thinking: { type: 'disabled' }, stream: false
      })
    })
    if (!r.ok) {
      return { success: false, error: `Error de API DeepSeek (${r.status}): ${(await r.text()).slice(0, 200)}` }
    }
    const data = (await r.json()) as any
    const pulido = cleanMarkdown(String(data?.choices?.[0]?.message?.content || '')).trim()

    const control = V.controlarPulido(texto, pulido)
    if (!control.vale) {
      await writeDebugLog(`[PULIDO] rechazado: ${control.motivo}`)
      return { success: false, error: `El pulido no se aplicó porque ${control.motivo}. El guion queda como estaba.` }
    }
    const resumen = V.resumenDelPulido(texto, pulido)
    await writeDebugLog(`[PULIDO] parrafos ${resumen.parrafosAntes}->${resumen.parrafosDespues}, ` +
      `comas ${resumen.comasAntes}->${resumen.comasDespues}, ${resumen.caracteresAntes}->${resumen.caracteresDespues} car.`)
    return { success: true, data: pulido, resumen }
  } catch (e: any) {
    return { success: false, error: e?.message || 'No se pudo pulir el guion.' }
  }
})

// Los avisos NO llaman a nadie: son texto contra texto, y por eso se pueden pedir siempre.
ipcMain.handle('avisos-del-guion', async (_event, { guion, transcripcion, minutos, vozClonada }) => {
  const V = await import('./guion-para-voz')
  const avisos = V.avisosDelGuion(String(guion || ''), String(transcripcion || ''), minutos ?? null, vozClonada === true)
  return { success: true, avisos, hayAlgoGrave: V.hayAlgoGrave(avisos) }
})

// IPC handle to get all voices from ElevenLabs API
async function vocesElevenLabs (): Promise<{ success: boolean; voices?: any[]; error?: string }> {
  try {
    loadEnv();
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      return { success: false, error: 'ELEVENLABS_API_KEY no está configurado en el archivo .env.' };
    }

    console.log('[get-elevenlabs-voices] Solicitando voces a ElevenLabs...');
    const response = await fetch('https://api.elevenlabs.io/v1/voices', {
      method: 'GET',
      headers: {
        'xi-api-key': apiKey,
        'accept': 'application/json'
      }
    });

    if (!response.ok) {
      const errText = await response.text();
      return { success: false, error: `Error de ElevenLabs API (${response.status}): ${errText}` };
    }

    const data = await response.json();
    let voices = data.voices || [];

    // ── LAS VOCES PROPIAS DELANTE, Y NINGUNA INVENTADA ───────────────────────────────
    //
    // Aqui habia un ID escrito a mano, 'c9cmyX6CFsCvEKNVoCZ1', de una cuenta que no es la
    // del usuario. Cuando no aparecia en la cuenta -- el caso NORMAL -- el codigo no se
    // limitaba a ignorarlo: FABRICABA una entrada falsa llamada "Clon de mi Voz (Mi voz)" y
    // la ponia la primera. El desplegable mostraba una voz que no existe, el frontend la
    // elegia por defecto, y generar devolvia 404 voice_not_found contra ElevenLabs.
    //
    // MEDIDO el 24/10/2026 en la cuenta de John: 22 voces, una propia ("Seon bent",
    // tDYvpb7y7ngPciLqgHBy) y 21 de la biblioteca. El ID escrito a mano no estaba en ninguna.
    //
    // Ahora la lista son las voces que ElevenLabs devuelve y nada mas. Las propias -- las que
    // no son 'premade' -- van delante, porque son las que el usuario quiere casi siempre.
    const esPropia = (v: any) => v.category && v.category !== 'premade';
    voices = [...voices.filter(esPropia).map((v: any) => ({ ...v, is_my_voice: true })),
              ...voices.filter((v: any) => !esPropia(v))];

    return { success: true, voices };
  } catch (err: any) {
    console.error('[get-elevenlabs-voices] Error:', err);
    return { success: false, error: err.message || 'Error al conectar con la API de ElevenLabs.' };
  }
}

// ── LAS VOCES DE OMNIVOICE, AL LADO DE LAS DE ELEVENLABS (16-11-2026) ──────────────────────
//
// OmniVoice es la voz clonada que corre en la PC de tarjeta gráfica (192.168.1.38); se le
// pide por el puente de esa PC (puente.py, puerto 8765). Sus voces llegan con el prefijo
// «omnivoice:».
// Desde el 18-11-2026 cada motor tiene su lista: aquí solo ElevenLabs, y las clonadas en
// 'omnivoice-voces', que la pantalla puede volver a pedir sin cerrar CIPHER.
ipcMain.handle('get-elevenlabs-voices', async () => vocesElevenLabs());

ipcMain.handle('omnivoice-voces', async () => {
  loadEnv();
  const cfg = configPuenteDesdeEnv();
  if (!cfg) return { configurado: false, conectado: false, voces: [] };
  try {
    const voces = (await vocesOmniVoice(cfg)).map(v => ({ ...v, is_my_voice: v.name.endsWith('(clon)') }));
    console.log(`[omnivoice-voces] ${voces.length} voces por el puente`);
    return { configurado: true, conectado: true, voces };
  } catch (e: any) {
    console.warn(`[omnivoice-voces] sin conexión: ${e?.message || e}`);
    return { configurado: true, conectado: false, voces: [], error: e?.message || 'El puente no responde.' };
  }
});

// Lo que se hace con una voz ya generada, venga de ElevenLabs o de OmniVoice: guardarla en el
// proyecto, transcribirla con Whisper (3 intentos, error visible si fallan) y poner el texto
// del guion sobre esos tiempos. Es el código de siempre de generate-voice, movido sin cambios.
async function guardarYTranscribirVoz (event: Electron.IpcMainInvokeEvent, buffer: Buffer, text: string) {
  // Ensure directory exists
  const activo = proyectoDe(event.sender);
  const voicesDir = activo 
    ? dirMat(activo, 'voices')
    : path.join(app.getPath('userData'), 'generated-voices')
  if (!(await exists(voicesDir))) {
    await fs.promises.mkdir(voicesDir, { recursive: true })
  }

  // Save MP3 to local folder
  const filename = `voice-${Date.now()}.mp3`
  const filePath = path.join(voicesDir, filename)
  await fs.promises.writeFile(filePath, buffer)
  console.log(`[generate-voice] Archivo de voz guardado localmente en: ${filePath}`)

  // Get exact duration of the generated audio
  const durationSeconds = await getVideoDuration(filePath)

  // Generate base64 data URL for preview
  const base64Audio = buffer.toString('base64')
  const audioUrl = `data:audio/mp3;base64,${base64Audio}`

  console.log(`[generate-voice] Transcribiendo el audio generado con Whisper (hasta 3 intentos)...`)
  let newAudioSegments: any[] = []
  let whisperSuccess = false
  let whisperErrorMsg = ''

  for (let attempt = 1; attempt <= 3; attempt++) {
    console.log(`[generate-voice] Intento de transcripción ${attempt}/3...`)
    const resultado = await transcribirConWhisper(filePath, { wordTimestamps: true })

    if (resultado.ok && resultado.datos && Array.isArray(resultado.datos.segments)) {
      newAudioSegments = resultado.datos.segments.map((seg: any) => ({
        start: seg.start,
        end: seg.end,
        text: seg.text,
        words: (seg.words || []).map((w: any) => ({
          word: w.word,
          start: w.start,
          end: w.end
        }))
      }))
      whisperSuccess = true
      console.log(`[generate-voice] Transcripción Whisper exitosa en el intento ${attempt}.`)
      break
    }

    whisperErrorMsg = resultado.ok
      ? 'La respuesta de Whisper no contiene la lista de segmentos esperada.'
      : resultado.error
    console.error(`[generate-voice] Intento ${attempt} fallido: ${whisperErrorMsg}`)
    if (attempt < 3) {
      console.log(`[generate-voice] Esperando 2 segundos antes del siguiente intento...`)
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
  }

  if (!whisperSuccess) {
    const fullErrMsg = `No se pudo transcribir el audio. Verifica que Whisper esté instalado correctamente. (Detalle: ${whisperErrorMsg})`
    console.error(`[generate-voice] ${fullErrMsg}`)
    return { success: false, error: fullErrMsg }
  }

  // ── LO QUE DICE LA VOZ YA SE SABE: ES EL GUION ──────────────────────────────────
  //
  // De esta segunda pasada de Whisper solo hacen falta los TIEMPOS. Su texto es lo que
  // Whisper cree haber oido, y al reescuchar una voz sintetica rompe justo los nombres:
  // MEDIDO el 04-11-2026 en cinco videos reales, del 12 al 16 % de las escenas llegaban
  // al director con palabras que el guion no tenia -- «Y Sun Tzu dijo» como «y es un
  // chudijo», «Séneca» como «Céneca», «amígdala» como «amigda la» --, y el director no
  // buscaba a quien no reconocia: Sun Tzu se quedo sin imagen en su escena.
  //
  // Asi que el texto del guion, el mismo que se acaba de mandar a ElevenLabs, se reparte
  // sobre esos segmentos sin mover un tiempo. Medido en los cinco: aceptado en 5 de 5,
  // tiempos intactos, y los nombres reconocibles de 6 a 10 y de 12 a 19. `words` se deja
  // como lo oyo Whisper: son los tiempos por palabra, y esos si son de verdad.
  // Si el reparto no cuadra se queda lo que oyo Whisper, que es lo de siempre.
  try {
    const { repartirCorreccion } = await import('../shared/reparto-correccion')
    const leido = String(text || '').replace(/<break\s[^>]*\/?>/gi, ' ').replace(/\s+/g, ' ').trim()
    const conGuion = leido ? repartirCorreccion(newAudioSegments, leido) : null
    if (conGuion) {
      newAudioSegments = conGuion
      await writeDebugLog(`[VOZ] texto del guion puesto sobre ${conGuion.length} segmentos de la voz (tiempos de Whisper)`)
    } else {
      await writeDebugLog('[VOZ] el guion no cuadró con lo que oyó Whisper: se queda su texto')
    }
  } catch (e: any) {
    await writeDebugLog(`[VOZ] no se pudo poner el guion sobre la voz: ${e?.message || e}`)
  }

  return { success: true, filePath, audioUrl, durationSeconds, newAudioSegments }
}

// IPC handle for ElevenLabs voice generation
ipcMain.handle('generate-voice', async (event, { text, model, voiceId, speed, stability }) => {
  try {
    loadEnv() // ensure env variables are loaded

    // ── VOZ DE OMNIVOICE: se pide al puente de la PC de tarjeta gráfica ──
    // El camino de ElevenLabs de abajo no cambia. Lo de después de tener el audio es el mismo
    // para los dos (guardarYTranscribirVoz): Whisper con 3 intentos y el guion sobre los tiempos.
    if (esVozOmniVoice(voiceId)) {
      const cfg = configPuenteDesdeEnv()
      if (!cfg) {
        return { success: false, error: 'Elegiste una voz de OmniVoice, pero faltan OMNIVOICE_PUENTE_URL y OMNIVOICE_PUENTE_TOKEN en el .env.' }
      }
      try {
        // Las pausas <break .../> son de ElevenLabs: OmniVoice las leería en voz alta.
        const leible = String(text || '').replace(/<break\s[^>]*\/?>/gi, ' ').replace(/[ \t]+/g, ' ').trim()
        console.log(`[generate-voice] OmniVoice por el puente ${cfg.url}: voz «${voiceId}», ${leible.length} caracteres, velocidad ${speed ?? 1}`)
        const r = await generarVozOmniVoice(cfg, { text: leible, voiceId, speed: typeof speed === 'number' ? speed : 1 },
          { alProgresar: pr => console.log(`[generate-voice] OmniVoice: ${pr.message}`) })
        console.log(`[generate-voice] OmniVoice: ${r.segundos} s de audio, ${r.audio.byteLength} bytes`)
        return await guardarYTranscribirVoz(event, r.audio, text)
      } catch (e: any) {
        console.error(`[generate-voice] OmniVoice falló: ${e?.message || e}`)
        return { success: false, error: e?.message || 'OmniVoice no pudo generar la voz.' }
      }
    }

    const apiKey = process.env.ELEVENLABS_API_KEY
    if (!apiKey) {
      const errMessage = 'Error: ELEVENLABS_API_KEY no está configurado en el archivo .env o no pudo ser leído.'
      console.error(`[generate-voice] ${errMessage}`)
      return { success: false, error: errMessage }
    }

    // SIN VOZ ELEGIDA SE PARA AQUI, no se cae en un ID ajeno.
    // El respaldo era 'c9cmyX6CFsCvEKNVoCZ1', una voz de otra cuenta: el usuario recibia un
    // 404 de ElevenLabs en vez de saber que no habia elegido voz.
    const targetVoiceId = typeof voiceId === 'string' ? voiceId.trim() : '';
    if (!targetVoiceId) {
      return { success: false, error: 'Elige una voz antes de generar: no hay ninguna seleccionada.' };
    }

    // Map model selection to model_id
    let modelId = 'eleven_multilingual_v2'
    if (model === 'Eleven English v1') {
      modelId = 'eleven_monolingual_v1'
    } else if (model === 'Eleven Turbo v2') {
      modelId = 'eleven_turbo_v2'
    }

    const cleanStability = typeof stability === 'number' ? stability / 100 : 0.5

    console.log(`[generate-voice] Iniciando proceso de generación de voz:`)
    console.log(`  - Texto a procesar: "${text.substring(0, 60)}${text.length > 60 ? '...' : ''}" (longitud: ${text.length} caracteres)`)
    console.log(`  - Modelo seleccionado: "${model}" => API Model ID: "${modelId}"`)
    console.log(`  - Voice ID seleccionado: "${targetVoiceId}"`)
    console.log(`  - Estabilidad: ${stability}% (procesada: ${cleanStability})`)
    const maskedKey = apiKey.substring(0, 6) + '...' + apiKey.substring(apiKey.length - 6)
    console.log(`  - API Key de ElevenLabs: ${maskedKey} (longitud: ${apiKey.length} caracteres)`)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => {
      console.error(`[generate-voice] Solicitud abortada: Superó el tiempo de espera de 40 segundos.`)
      controller.abort()
    }, 40000)

    try {
      console.log(`[generate-voice] Enviando solicitud POST a https://api.elevenlabs.io/v1/text-to-speech/${targetVoiceId}...`)
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${targetVoiceId}`, {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          'accept': 'audio/mpeg'
        },
        body: JSON.stringify({
          text: text,
          model_id: modelId,
          voice_settings: {
            stability: cleanStability,
            similarity_boost: 0.75
          }
        }),
        signal: controller.signal
      })
      
      clearTimeout(timeoutId)
      console.log(`[generate-voice] Respuesta recibida de ElevenLabs. Status: ${response.status} (${response.statusText})`)

      if (!response.ok) {
        const errText = await response.text()
        const errMessage = `Error de API ElevenLabs (${response.status}): ${errText}`
        console.error(`[generate-voice] La API retornó un error: ${errMessage}`)
        return { success: false, error: errMessage }
      }

      const arrayBuffer = await response.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)
      console.log(`[generate-voice] Buffer de audio recibido. Tamaño: ${buffer.byteLength} bytes`)

      return await guardarYTranscribirVoz(event, buffer, text)
    } catch (fetchErr: any) {
      clearTimeout(timeoutId)
      let fetchErrMsg = fetchErr.message || 'Error de conexión'
      if (fetchErr.name === 'AbortError') {
        fetchErrMsg = 'La conexión con ElevenLabs excedió el tiempo límite de espera de 40 segundos.'
      }
      console.error(`[generate-voice] Excepción durante el fetch: ${fetchErrMsg}`, fetchErr)
      return { success: false, error: `Error de red/conexión: ${fetchErrMsg}` }
    }
  } catch (err: any) {
    const errMessage = err.message || 'Error desconocido en ElevenLabs TTS'
    console.error(`[generate-voice] Excepción general: ${errMessage}`, err)
    return { success: false, error: errMessage }
  }
})

ipcMain.handle('generate-minimax-video', async (event, { prompt }) => {
  try {
    loadEnv(true);
    const apiKey = process.env.FAL_KEY;
    if (!apiKey) {
      return { success: false, error: 'FAL_KEY no está configurado en el archivo .env.' };
    }

    console.log('[generate-minimax-video] Iniciando generación en fal.ai con prompt:', prompt);
    process.env.FAL_KEY = apiKey;

    const result = await fal.subscribe("fal-ai/minimax/video-01", {
      input: {
        prompt: prompt
      }
    }) as any;

    const downloadUrl = result?.video?.url || result?.data?.video?.url;
    if (!downloadUrl) {
      return { success: false, error: `fal.ai no devolvió una URL de video: ${JSON.stringify(result)}` };
    }

    console.log(`[generate-minimax-video] Descargando video desde fal.ai: ${downloadUrl}`);

    // 4. Download file
    const downloadRes = await fetch(downloadUrl);
    if (!downloadRes.ok) {
      return { success: false, error: `Error al descargar el archivo de video: ${downloadRes.statusText}` };
    }

    const arrayBuffer = await downloadRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Save to temp folder
    const activo = proyectoDe(event.sender);
    const targetDir = activo
      ? dirMat(activo, 'ia')
      : path.join(process.cwd(), 'cipher-studio', 'banco-clips', 'ia');
      
    if (!(await exists(targetDir))) {
      await fs.promises.mkdir(targetDir, { recursive: true });
    }

    const filename = `ia-${Date.now()}.mp4`;
    const filePath = path.join(targetDir, filename);
    await fs.promises.writeFile(filePath, buffer);

    const durationSeconds = await getVideoDuration(filePath);

    // Generate thumbnail
    const thumbFilename = `thumb-${path.basename(filename, '.mp4')}.jpg`;
    // La miniatura va al MISMO proyecto que el clip (antes se releía el global tras la descarga).
    const thumbDir = activo
      ? dirCache(activo, 'thumbnails')
      : path.join(process.cwd(), 'cipher-studio', 'banco-clips', 'thumbnails');

    if (!(await exists(thumbDir))) {
      await fs.promises.mkdir(thumbDir, { recursive: true });
    }

    const thumbPath = path.join(thumbDir, thumbFilename);
    let thumbnailUrl = '';
    try {
      await generateVideoThumbnail(filePath, thumbPath);
      thumbnailUrl = urlDeRuta(thumbPath);
    } catch (e) {
      console.error('[generate-minimax-video] Error generating thumbnail:', e);
    }

    return {
      success: true,
      filePath,
      durationSeconds,
      thumbnailUrl,
      name: filename
    };
  } catch (err: any) {
    console.error('[generate-minimax-video] Excepción:', err);
    return { success: false, error: err.message || 'Error desconocido al generar video con fal.ai/MiniMax.' };
  }
});

// IPC handle for loading clips in a category folder of banco-clips
ipcMain.handle('load-bank-clips', async (event, { category }) => {
  try {
    const isTempCategory = ['originales', 'ia', 'stock'].includes(category.toLowerCase())
    const activo = proyectoDe(event.sender);
    const useActiveProj = !!(activo && isTempCategory)
    const baseDir = useActiveProj ? activo! : getBancoClipsPath()
    const dirPath = useActiveProj ? dirMat(baseDir, category) : path.join(baseDir, category)
    const thumbnailDir = useActiveProj ? dirCache(baseDir, 'thumbnails') : path.join(baseDir, 'thumbnails')

    if (!(await exists(dirPath))) {
      await fs.promises.mkdir(dirPath, { recursive: true })
    }
    if (!(await exists(thumbnailDir))) {
      await fs.promises.mkdir(thumbnailDir, { recursive: true })
    }

    const files = await fs.promises.readdir(dirPath)
    const bankClips: any[] = []

    for (const file of files) {
      const filePath = path.join(dirPath, file)
      const stat = await fs.promises.stat(filePath)
      
      // We only accept common video formats
      if (stat.isFile() && /\.(mp4|mkv|avi|mov|webm)$/i.test(file)) {
        const durationSeconds = await getVideoDuration(filePath)
        const durationStr = formatTimeMinutesSeconds(durationSeconds)

        // Find or generate thumbnail
        const thumbnailName = `${path.basename(file, path.extname(file))}.jpg`
        const thumbnailPath = path.join(thumbnailDir, thumbnailName)
        let thumbnailUrl = ''

        if (await exists(thumbnailPath)) {
          try {
            thumbnailUrl = `data:image/jpeg;base64,${(await fs.promises.readFile(thumbnailPath)).toString('base64')}`
          } catch (e) {
            console.error(`[load-bank-clips] Error al leer miniatura para ${file}:`, e)
          }
        } else {
          try {
            await generateVideoThumbnail(filePath, thumbnailPath)
            if (await exists(thumbnailPath)) {
              thumbnailUrl = `data:image/jpeg;base64,${(await fs.promises.readFile(thumbnailPath)).toString('base64')}`
            }
          } catch (e) {
            console.error(`[load-bank-clips] Error al generar miniatura para ${file}:`, e)
          }
        }

        bankClips.push({
          id: `bank-${category}-${file}`,
          name: file,
          path: filePath,
          url: urlDeRuta(filePath),
          duration: durationStr,
          durationSeconds,
          type: 'video',
          size: `${(stat.size / (1024 * 1024)).toFixed(1)} MB`,
          thumbnailUrl
        })
      }
    }

    return { success: true, clips: bankClips }
  } catch (err: any) {
    console.error(`[load-bank-clips] Error: ${err.message}`)
    return { success: false, error: err.message }
  }
})

// Manual bank slicing is separate from the durable build outputs and never empties
// materiales/originales. Each batch gets unique names, including its thumbnails.
ipcMain.handle('cut-video-clips', async (event, { videoPath, timestamps, aspectRatio = '16:9' }) => {
  try {
    const project = proyectoDe(event.sender);
    const bankDir = project ? dirMat(project, 'originales') : path.join(getBancoClipsPath(), 'originales');
    const batch = randomUUID();
    const source = await probe(videoPath);
    const starts: number[] = timestamps?.length ? timestamps :
      Array.from({ length: Math.ceil(source.duration / 3) }, (_, i) => i * 3);
    const clips: any[] = [];
    for (let i = 0; i < starts.length; i++) {
      if (proyectoDe(event.sender) !== project) throw new Error('El proyecto cambió; los segmentos terminados se conservaron.');
      const start = starts[i];
      if (!Number.isFinite(start) || start < 0 || start >= source.duration)
        throw new Error('El intervalo de corte está fuera del vídeo fuente.');
      const frames = Math.min(90, Math.floor((source.duration - start) * 30 + 0.000001));
      if (frames < 1) continue;
      const file = path.join(bankDir, `bank-${batch}-${i}.mp4`);
      const result = await cutMedia(videoPath, file, start, frames, aspectRatio);
      clips.push({ id: `bank-${batch}-${i}`, name: path.basename(file), path: file,
        url: urlDeRuta(file), durationSeconds: result.duration,
        duration: formatTimeMinutesSeconds(result.duration), type: 'video', category: 'original',
        size: `${((await fs.promises.stat(file)).size / (1024 * 1024)).toFixed(2)} MB`, thumbnailUrl: '' });
    }
    return { success: true, clips };
  } catch (e: any) { return { success: false, error: e.message }; }
});

// IPC handle to read a local file and return its buffer/bytes (used to bypass Electron local file security policies)
ipcMain.handle('read-file-as-blob', async (_event, { filePath }) => {
  try {
    if (!(await exists(filePath))) {
      return { success: false, error: `File not found at: ${filePath}` }
    }
    const buffer = await fs.promises.readFile(filePath)
    return { success: true, buffer }
  } catch (err: any) {
    console.error(`[read-file-as-blob] Error reading file ${filePath}:`, err.message)
    return { success: false, error: err.message }
  }
})

ipcMain.handle('generate-thumbnail', async (_event, videoPath: string) => {
  try {
    const thumbDir = path.join(getBancoClipsPath(), 'thumbnails');
    if (!(await exists(thumbDir))) {
      await fs.promises.mkdir(thumbDir, { recursive: true });
    }
    const thumbName = `thumb_${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
    const thumbPath = path.join(thumbDir, thumbName);
    await generateVideoThumbnail(videoPath, thumbPath);
    if (await exists(thumbPath)) {
      const base64 = (await fs.promises.readFile(thumbPath)).toString('base64');
      return { success: true, thumbnail: `data:image/jpeg;base64,${base64}` };
    }
    return { success: false };
  } catch (e) {
    console.error('[generate-thumbnail] Error:', e);
    return { success: false };
  }
});

// IPC handle for deleting a clip inside a category folder of banco-clips
ipcMain.handle('delete-bank-clip', async (event, { category, file }) => {
  try {
    const isTempCategory = ['originales', 'ia', 'stock'].includes(category.toLowerCase())
    const activo = proyectoDe(event.sender);
    const useActiveProj = !!(activo && isTempCategory)
    const baseDir = useActiveProj ? activo! : getBancoClipsPath()
    const filePath = useActiveProj ? path.join(dirMat(baseDir, category), file) : path.join(baseDir, category, file)
    
    if (await exists(filePath)) {
      await fs.promises.unlink(filePath)
    }
    const thumbnailName = `${path.basename(file, path.extname(file))}.jpg`
    const thumbnailPath = useActiveProj 
      ? path.join(dirCache(baseDir, 'thumbnails'), thumbnailName) 
      : path.join(baseDir, 'thumbnails', thumbnailName)
    if (await exists(thumbnailPath)) {
      await fs.promises.unlink(thumbnailPath)
    }
    return { success: true }
  } catch (err: any) {
    console.error(`[delete-bank-clip] Error: ${err.message}`)
    return { success: false, error: err.message }
  }
})

// El encuadre del usuario (recorte, zoom, espejo, fondo) vive en `ajustes-video.ts`: lo usan el export y las pegatinas.

// IPC handle for exporting video (single clip or concatenating multiple clips) with aspect ratio crop
// ── ESTILOS NARRATIVOS (fase 1): LA FICHA DEL ESTILO DE UN CANAL ───────────────────────
// Toda la logica vive en `estilos.ts`, que se prueba sin abrir CIPHER. Aqui solo se le dan las
// piezas de verdad: el yt-dlp de Descargas, el mismo Whisper y DeepSeek con Gemini de respaldo,
// igual que la reescritura. Solo se crea un estilo a la vez. Plan: docs/ESTILOS-NARRATIVOS.md.
let estiloEnCurso: import('./estilos').Control | null = null

async function pedirIAEstilo (sistema: string, prompt: string, maxTokens: number) {
  loadEnv()
  const R = await import('./reescritura-respaldo')
  const G = await import('./gemini-claves')
  const apiKey = process.env.DEEPSEEK_API_KEY
  let uso: { e?: number; s?: number } = {}
  const r = await R.reescribirConRespaldo({
    haygemini: G.clavesGemini().length > 0,
    avisar: (m) => { void writeDebugLog('[ESTILOS] ' + m) },
    pedirADeepSeek: async () => {
      if (!apiKey) return { status: 0, cuerpo: 'falta DEEPSEEK_API_KEY' }
      const res = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: 'deepseek-v4-pro', temperature: 0.3, max_tokens: maxTokens,
          response_format: { type: 'json_object' }, thinking: { type: 'disabled' }, stream: false,
          messages: [{ role: 'system', content: sistema }, { role: 'user', content: prompt }]
        })
      })
      if (!res.ok) return { status: res.status, cuerpo: await res.text() }
      const d = (await res.json()) as any
      uso = { e: d?.usage?.prompt_tokens, s: d?.usage?.completion_tokens }
      const texto = d?.choices?.[0]?.message?.content
      return texto ? { status: 200, texto } : { status: 0, cuerpo: 'respuesta sin contenido' }
    },
    pedirAGemini: async () => {
      try {
        const texto = await G.conClaveGemini<string>({
          codigoDe: (e: any) => String(e?.code || e?.status || ''),
          tarea: async (clave: string) => {
            let ultimo = ''
            for (const modelo of R.MODELOS_RESPALDO) {
              const res = await R.conReintento503(() => fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${clave}`,
                { method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(R.cuerpoGemini(sistema, prompt, maxTokens)) }),
                { avisar: (m) => { void writeDebugLog('[ESTILOS] ' + m) } })
              // Como en la reescritura: un 429 del pro pasa al flash con la misma clave.
              if (R.pasaAlSiguienteModelo(res.status, modelo)) { ultimo = `${modelo}: ${res.status === 404 ? 'retirado' : 'sin cuota'}`; continue }
              if (!res.ok) {
                const cuerpo = await res.text()
                throw Object.assign(new Error(`Gemini ${res.status}: ${cuerpo.slice(0, 160)}`),
                  { code: res.status === 429 ? 'RATE_LIMIT' : res.status === 401 || res.status === 403 ? 'AUTH_FAILED' : 'ERROR', status: res.status })
              }
              const t = R.textoDeGemini(await res.json())
              if (t) return t
              ultimo = `${modelo}: sin texto`
            }
            throw Object.assign(new Error('Ningun modelo de respaldo respondio. ' + ultimo), { code: 'ERROR' })
          }
        })
        return { texto }
      } catch (e: any) {
        return { error: e?.message || 'fallo desconocido' }
      }
    }
  })
  if (!r.success || !r.data) throw new Error(r.error || 'La IA no respondió.')
  const deDeepSeek = r.proveedor !== 'gemini'
  return {
    texto: r.data, proveedor: r.proveedor || 'deepseek',
    tokensEntrada: deDeepSeek ? uso.e : undefined, tokensSalida: deDeepSeek ? uso.s : undefined
  }
}

/** Lo que llega del renderer se rehace: solo enlaces https, y solo los campos que se usan. */
function videosDeEstilo (videos: any): Array<{ url: string; id: string; titulo: string; segundos: number | null; vistas: number | null; canal?: string }> {
  if (!Array.isArray(videos)) return []
  return videos.filter((v: any) => v && typeof v.url === 'string' && /^https:[/][/]/i.test(v.url)).map((v: any) => ({
    url: v.url, id: String(v.id || ''), titulo: String(v.titulo || v.url),
    segundos: typeof v.segundos === 'number' ? v.segundos : null,
    vistas: typeof v.vistas === 'number' ? v.vistas : null,
    canal: typeof v.canal === 'string' ? v.canal : undefined
  }))
}

ipcMain.handle('estilos-listar', async () => {
  const S = await import('./estilos')
  return { success: true, estilos: S.listarEstilos(app.getPath('userData')) }
})

ipcMain.handle('estilos-leer', async (_e, { id }) => {
  const S = await import('./estilos')
  const estilo = S.leerEstilo(app.getPath('userData'), String(id || ''))
  return estilo ? { success: true, estilo } : { success: false, error: 'No existe ese estilo.' }
})

ipcMain.handle('estilos-actualizar', async (_e, { id, cambios }) => {
  const S = await import('./estilos')
  try {
    const estilo = S.actualizarEstilo(app.getPath('userData'), String(id || ''), cambios || {})
    return estilo ? { success: true, estilo } : { success: false, error: 'No existe ese estilo.' }
  } catch (e: any) { return { success: false, error: e?.message || String(e) } }
})

ipcMain.handle('estilos-borrar', async (_e, { id }) => {
  const S = await import('./estilos')
  return { success: S.borrarEstilo(app.getPath('userData'), String(id || '')) }
})

// Lo pegado: un canal se lista (con sus 10 mas vistos marcados) y los videos sueltos van tal cual.
ipcMain.handle('estilos-videos', async (_e, { texto }) => {
  const S = await import('./estilos')
  const entrada = S.entradaDe(String(texto || ''))
  if (entrada.error) return { success: false, error: entrada.error }
  if (entrada.videos) return { success: true, canal: '', videos: entrada.videos.map(v => ({ ...v, marcado: true })) }
  const D = await import('./descargas')
  const yt = D.buscarYtDlp(app.getPath('userData'))
  if (!yt) return { success: false, error: 'No se encuentra yt-dlp.exe' }
  const r = await S.listarCanal(entrada.canal as string, S.ejecutorYtDlp(yt), new S.Control(), S.buscarNode())
  return r.error ? { success: false, error: r.error } : { success: true, canal: r.canal, videos: r.videos }
})

ipcMain.handle('estilos-crear', async (event, { nombre, canal, videos }) => {
  if (estiloEnCurso) return { success: false, error: 'Ya se está creando un estilo: espera a que termine o cancélalo.' }
  const S = await import('./estilos')
  const D = await import('./descargas')
  const ud = app.getPath('userData')
  const yt = D.buscarYtDlp(ud)
  if (!yt) return { success: false, error: 'No se encuentra yt-dlp.exe' }
  const control = new S.Control()
  estiloEnCurso = control
  try {
    const r = await S.crearEstilo({
      userData: ud, nombre: String(nombre || ''), canal: typeof canal === 'string' && canal ? canal : undefined,
      videos: videosDeEstilo(videos), ejecutar: S.ejecutorYtDlp(yt), control, node: S.buscarNode(),
      pedirIA: pedirIAEstilo,
      // Si Whisper falla, ese video se queda sin texto y se avisa; no tumba la ficha entera.
      transcribir: async (ruta) => {
        const w = await transcribirConWhisper(ruta, { wordTimestamps: true })
        if (!w.ok) { await writeDebugLog('[ESTILOS] Whisper: ' + w.error); return null }
        return w.datos
      },
      avisar: (p) => { try { event.sender.send('estilos-progreso', p) } catch (e) {} }
    })
    await writeDebugLog(`[ESTILOS] ${r.success ? 'ficha ' + r.estilo?.id + ' (' + r.estilo?.videos.length + ' videos)' : 'sin ficha: ' + r.error}`)
    return r
  } finally {
    estiloEnCurso = null
  }
})

ipcMain.handle('estilos-cancelar', async () => {
  estiloEnCurso?.cancelar()
  return { success: true }
})

// ── ESTILOS NARRATIVOS: DESDE UNA CARPETA DE VIDEOS ─────────────────────────────────────
// John baja los videos (TikTok, Facebook...) a una carpeta; aqui se transcriben con Whisper, se
// guardan 5 dias para revisarlos y de ahi sale la ficha. La logica vive en `estilos.ts`.
//
// SOLO SE TRANSCRIBE LO QUE SALIO DEL DIALOGO: el renderer no puede mandar una ruta cualquiera.
let carpetaDeEstilo: { carpeta: string; rutas: Set<string> } | null = null

ipcMain.handle('estilos-elegir-carpeta', async (event) => {
  const S = await import('./estilos')
  const r = await dialogoAbrir(event.sender, { title: 'La carpeta con los vídeos del estilo', properties: ['openDirectory'] })
  if (r.canceled || !r.filePaths[0]) return { success: false, cancelado: true }
  const carpeta = r.filePaths[0]
  const archivos = S.archivosDeCarpeta(carpeta)
  carpetaDeEstilo = { carpeta, rutas: new Set(archivos.map(a => a.ruta)) }
  if (!archivos.length) return { success: false, carpeta, error: 'En esa carpeta no hay vídeos ni audios (mp4, mov, webm, mp3, m4a…).' }
  return { success: true, carpeta, archivos }
})

ipcMain.handle('estilos-transcribir', async (event, { archivos }) => {
  if (estiloEnCurso) return { success: false, error: 'Ya se está creando un estilo: espera a que termine o cancélalo.' }
  const elegida = carpetaDeEstilo
  if (!elegida) return { success: false, error: 'Elige primero la carpeta.' }
  const lista = (Array.isArray(archivos) ? archivos : []).filter((a: unknown): a is string => typeof a === 'string' && elegida.rutas.has(a))
  const S = await import('./estilos')
  const control = new S.Control()
  estiloEnCurso = control
  try {
    const r = await S.transcribirLote({
      userData: app.getPath('userData'), carpeta: elegida.carpeta, archivos: lista, control,
      // Si Whisper falla, ese video queda marcado y se sigue con los demas.
      transcribir: async (ruta) => {
        const w = await transcribirConWhisper(ruta, { wordTimestamps: true })
        if (!w.ok) { await writeDebugLog('[ESTILOS] Whisper: ' + w.error); return null }
        return w.datos
      },
      // La misma correccion que al terminar Whisper en un proyecto. Sobre un solo segmento, como
      // hace la reescritura con un texto pegado: aqui no hay segmentos que repartir.
      corregir: async (texto) => {
        const c = await corregirTranscripcion([{ start: 0, end: 0, text: texto }], texto, '')
        if (!c.aplicada) { await writeDebugLog('[ESTILOS] correccion no aplicada: ' + c.motivo); return null }
        return { texto: c.texto, cambios: c.cambios }
      },
      avisar: (p) => { try { event.sender.send('estilos-progreso', p) } catch (e) {} }
    })
    await writeDebugLog(r.success && r.lote
      ? `[ESTILOS] carpeta transcrita: ${r.lote.videos.filter(v => !v.error).length} de ${r.lote.videos.length} con texto (${r.lote.id})`
      : `[ESTILOS] carpeta sin transcribir: ${r.error}`)
    return r
  } finally {
    estiloEnCurso = null
  }
})

ipcMain.handle('estilos-lotes', async () => {
  const S = await import('./estilos')
  return { success: true, lotes: S.listarLotes(app.getPath('userData')) }
})

ipcMain.handle('estilos-lote', async (_e, { id }) => {
  const S = await import('./estilos')
  try {
    const lote = S.leerLote(app.getPath('userData'), String(id || ''))
    return lote ? { success: true, lote } : { success: false, error: 'Esa carga ya no existe (se borran a los 5 días).' }
  } catch (e: any) { return { success: false, error: e?.message || String(e) } }
})

ipcMain.handle('estilos-lote-corregir', async (_e, { id, cambios }) => {
  const S = await import('./estilos')
  try {
    const lote = S.corregirLote(app.getPath('userData'), String(id || ''), Array.isArray(cambios) ? cambios : [])
    return lote ? { success: true, lote } : { success: false, error: 'Esa carga ya no existe.' }
  } catch (e: any) { return { success: false, error: e?.message || String(e) } }
})

ipcMain.handle('estilos-lote-borrar', async (_e, { id }) => {
  const S = await import('./estilos')
  try { return { success: S.borrarLote(app.getPath('userData'), String(id || '')) } } catch (e) { return { success: false } }
})

ipcMain.handle('estilos-crear-lote', async (event, { id, nombre }) => {
  if (estiloEnCurso) return { success: false, error: 'Ya se está creando un estilo: espera a que termine o cancélalo.' }
  const S = await import('./estilos')
  const control = new S.Control()
  estiloEnCurso = control
  try {
    const r = await S.crearEstiloDesdeLote({
      userData: app.getPath('userData'), idLote: String(id || ''), nombre: String(nombre || ''),
      pedirIA: pedirIAEstilo, control,
      avisar: (p) => { try { event.sender.send('estilos-progreso', p) } catch (e) {} }
    })
    await writeDebugLog(r.success && r.estilo
      ? `[ESTILOS] ficha «${r.estilo.nombre}» desde una carpeta (${r.estilo.formato}, ${r.estilo.videos.length} videos)`
      : `[ESTILOS] sin ficha desde la carpeta: ${r.error}`)
    return r
  } finally {
    estiloEnCurso = null
  }
})

// ── ESTILOS NARRATIVOS (fase 2): INVESTIGAR EL TEMA ─────────────────────────────────────
// La logica vive en `investigar.ts`. El buscador es Serper y, si falla, Brave, como las fotos.
// Cada dato del dosier trae una cita literal de su pagina, y el codigo comprueba que esta ahi.
// `ventana`: quién la pidió. Con varias ventanas (fase 2), cancelar en una no corta la de la otra.
let investigacionEnCurso: { cancelado: boolean; ventana: number } | null = null

ipcMain.handle('investigar-tema', async (event, { tema, pais, idEstilo, projectPath, minutos, breve }) => {
  if (investigacionEnCurso) return { success: false, error: 'Ya hay una investigación en marcha: espera a que termine o cancélala.' }
  const I = await import('./investigar')
  const S = await import('./estilos')
  loadEnv()
  const estilo = idEstilo ? S.leerEstilo(app.getPath('userData'), String(idEstilo)) : null
  const control = { cancelado: false, ventana: idDe(event.sender) }
  investigacionEnCurso = control
  try {
    const r = await I.investigar({
      tema: String(tema || ''), pais: typeof pais === 'string' ? pais : undefined,
      // Sin estilo es «Mi estilo», el prompt maestro: siempre con paralelos y siguiendo el dinero (20-11-2026).
      tipoDeInformacion: estilo ? estilo.ficha.tipoDeInformacion : I.TIPOS_MI_ESTILO,
      vinculo: estilo ? estilo.ficha.vinculo === true : true,
      minutos: typeof minutos === 'number' ? minutos : null,
      breve: breve === true,
      buscar: I.buscadorWeb({ serper: (await import('./claves-serper')).clavesSerper(), brave: process.env.BRAVE_API_KEY,
        avisar: (m) => { void writeDebugLog('[INVESTIGAR] ' + m) } }),
      pedirIA: pedirIAEstilo, control,
      avisar: (p) => { try { event.sender.send('investigar-progreso', p) } catch (e) {} }
    })
    // Solo se guarda en el proyecto ABIERTO: una ruta cualquiera que llegue del renderer no vale.
    if (r.success && r.dosier && typeof projectPath === 'string' && projectPath && projectPath === proyectoDe(event.sender)) {
      try { I.guardarDosier(projectPath, r.dosier) } catch (e: any) { await writeDebugLog('[INVESTIGAR] no se pudo guardar: ' + (e?.message || e)) }
    }
    await writeDebugLog(r.success && r.dosier
      ? `[INVESTIGAR] ${r.dosier.datos.length} datos de ${r.dosier.fuentes.length} paginas (${r.dosier.coste.busquedas} busquedas, ${r.dosier.descartados} descartados)`
      : `[INVESTIGAR] sin dosier: ${r.error}`)
    return r
  } finally {
    investigacionEnCurso = null
  }
})

ipcMain.handle('investigar-cancelar', async (event) => {
  if (investigacionEnCurso && investigacionEnCurso.ventana === idDe(event.sender)) investigacionEnCurso.cancelado = true
  return { success: true }
})

// ── ESTILOS NARRATIVOS (fase 4): ELEGIR LOS DATOS QUE ENCAJAN ─────────────────────────────
// Una vez por video, antes de los 3 guiones: pocos datos, y de cada uno si se aplica directamente
// o solo por analogia. Si falla, Crear IA sigue con todos y lo avisa. Ver `elegirDatos`.
ipcMain.handle('elegir-datos', async (_e, { tema, dosier, minutos }) => {
  const I = await import('./investigar')
  loadEnv()
  try {
    const r = await I.elegirDatos({ tema: String(tema || ''), minutos: typeof minutos === 'number' ? minutos : null, dosier, pedirIA: pedirIAEstilo })
    await writeDebugLog(r.success && r.eleccion
      ? `[INVESTIGAR] elegidos ${r.eleccion.datos.length} datos para el guion (${r.eleccion.datos.filter(d => d.encaje === 'analogia').length} por analogia)`
      : `[INVESTIGAR] sin elegir datos: ${r.error}`)
    return r
  } catch (e: any) {
    await writeDebugLog('[INVESTIGAR] sin elegir datos: ' + (e?.message || e))
    return { success: false, error: e?.message || String(e) }
  }
})

// ── ESTILOS NARRATIVOS · EL PLAN LEGAL POR ESCENAS (receta «legal-actos») ─────────────────────
// La logica vive en `plan-legal.ts` y se prueba sin abrir Cipher (tests/plan-legal.cjs). Aqui solo se le dan
// las piezas de verdad: la IA de los estilos (DeepSeek con Gemini de respaldo) y la misma investigacion, con el
// MISMO candado que `investigar-tema`: un plan que investiga y una investigacion del tema no van a la vez.
// UN SOLO PASO desde el 07-11-2026 (antes, con actos, eran cuatro y John elegia el angulo a mitad): escenas,
// fiscal, penas, gancho y giro. Despues, `rewrite-transcript` con `planLegal` y `versionLegal` (0 o 1).
let planLegalEnCurso: { cancelado: boolean; ventana: number } | null = null

async function guardarPlanLegalSiToca (projectPath: unknown, estado: any, activo: string | null) {
  // Solo en el proyecto abierto en la ventana que lo pidió (antes, el proyecto activo global).
  if (typeof projectPath !== 'string' || !projectPath || projectPath !== activo) return
  try {
    const PL = await import('./plan-legal')
    PL.guardarPlanLegal(projectPath, estado)
  } catch (e: any) { await writeDebugLog('[PLAN LEGAL] no se pudo guardar: ' + (e?.message || e)) }
}

ipcMain.handle('plan-legal-preparar', async (event, { segmentos, texto, minutos, pais, projectPath }) => {
  if (planLegalEnCurso || investigacionEnCurso) return { success: false, error: 'Ya hay un plan legal o una investigación en marcha: espera a que termine o cancélalo.' }
  const PL = await import('./plan-legal')
  const I = await import('./investigar')
  loadEnv()
  // Con la transcripcion de Whisper, por segmentos (cada bloque con su segundo); con un guion pegado, el texto.
  const fuente = Array.isArray(segmentos) && segmentos.length ? PL.fuenteDeSegmentos(segmentos) : PL.fuenteDeTexto(String(texto || ''))
  const control = { cancelado: false, ventana: idDe(event.sender) }
  planLegalEnCurso = control
  investigacionEnCurso = control
  try {
    const buscar = I.buscadorWeb({ serper: (await import('./claves-serper')).clavesSerper(), brave: process.env.BRAVE_API_KEY,
      avisar: (m) => { void writeDebugLog('[PLAN LEGAL] ' + m) } })
    const r = await PL.prepararEscenas({
      fuente, minutos: Number(minutos) as 1 | 3, pedirIA: pedirIAEstilo, control,
      investigar: (o) => I.investigar({ tema: o.tema, pais: typeof pais === 'string' ? pais : undefined, tipoDeInformacion: o.tipoDeInformacion, buscar, pedirIA: pedirIAEstilo, control }),
      avisar: (p) => { try { event.sender.send('plan-legal-progreso', p) } catch (e) {} }
    })
    if (r.success && r.estado) await guardarPlanLegalSiToca(projectPath, r.estado, proyectoDe(event.sender))
    await writeDebugLog(r.success && r.estado
      ? `[PLAN LEGAL] ${r.estado.escenas.map(e => `${e.delito} (${e.acusado}): ${e.pena}`).join(' | ')} · ${r.estado.angulos.length} ángulo(s) · giro: ${r.estado.giro ? 'sí' : 'no'} · ${r.estado.coste.llamadas} llamadas` +
        (r.estado.caidas.length ? '\n   tumbadas: ' + r.estado.caidas.join(' | ') : '') + (r.estado.avisos.length ? '\n   avisos: ' + r.estado.avisos.join(' | ') : '')
      : `[PLAN LEGAL] sin plan: ${r.error}`)
    return r
  } finally {
    planLegalEnCurso = null
    investigacionEnCurso = null
  }
})

ipcMain.handle('plan-legal-cancelar', async (event) => {
  if (planLegalEnCurso && planLegalEnCurso.ventana === idDe(event.sender)) planLegalEnCurso.cancelado = true
  return { success: true }
})

// ── DESCARGAR UN VIDEO DE UNA RED SOCIAL ──────────────────────────────────────────────
// La herramienta y las carpetas viven en `descargas.ts`; aqui solo se enchufa al renderer
// y se le pasa el progreso segun llega, que en un video de 80 MB es la diferencia entre
// una ventana viva y una que parece colgada.
ipcMain.handle('descargar-video', async (event, { url, carpeta }) => {
  const D = await import('./descargas')
  return D.descargar({
    url, carpeta, userData: app.getPath('userData'),
    avisar: (p) => { try { event.sender.send('descarga-progreso', p) } catch (e) {} }
  })
})

ipcMain.handle('listar-descargas', async (_e, { carpeta }) => {
  const D = await import('./descargas')
  try {
    // UN VIDEO QUE NO SE PUEDE VER NI USAR NO SIRVE DE NADA. A la lista se le anaden las
    // tres cosas que la interfaz necesita para tratarlo como a cualquier otro clip: su
    // miniatura, cuanto dura y una url que el reproductor pueda abrir. La duracion y la
    // miniatura salen de ffmpeg, asi que si un fichero esta a medio bajar o corrupto se
    // queda sin ellas en vez de tumbar la lista entera.
    const items = D.listar(app.getPath('userData'), carpeta)
    const conDatos = await Promise.all(items.map(async (it) => {
      let durationSeconds = 0, thumbnailUrl: string | null = null
      try { durationSeconds = await getVideoDuration(it.ruta) } catch (e) {}
      try {
        // La miniatura se guarda JUNTO al video, con su mismo nombre. Asi no hay que
        // regenerarla en cada apertura del panel, y se va con el video si se borra la
        // carpeta del dia. El `.jpg` no se cuela en la lista: `listar` filtra por extension.
        const miniatura = it.ruta.replace(/\.[^.]+$/, '') + '.thumb.jpg'
        if (!fs.existsSync(miniatura)) await generateVideoThumbnail(it.ruta, miniatura)
        if (fs.existsSync(miniatura)) thumbnailUrl = pathToFileURL(miniatura).href
      } catch (e) {}
      return { ...it, durationSeconds, thumbnailUrl, url: pathToFileURL(it.ruta).href }
    }))
    return { success: true, items: conDatos }
  } catch (e: any) { return { success: false, error: e.message, items: [] } }
})

ipcMain.handle('abrir-carpeta-descargas', async (_e, { carpeta }) => {
  const D = await import('./descargas')
  const ruta = D.carpetaDestino(app.getPath('userData'), carpeta)
  shell.openPath(ruta)
  return { success: true, ruta }
})

// PANEL DE TENDENCIAS: lee Cipher Noticias en solo lectura y guarda los votos en userData.
registrarTendencias(ipcMain, { userData: () => app.getPath('userData'), mostrarEnCarpeta: f => shell.showItemInFolder(f), copiar: t => clipboard.writeText(t) })

ipcMain.handle('export-video', async (event, { clips, aspectRatio: requestedAspectRatio, resolution, format, quality, assignedTransitions, transitionDuration, ajustesVideo, pantallaDividida, projectPath, subtitulos, segmentosVoz, segmentosOriginal, musica, capas, sonidos }) => {
  try {
    if (projectPath) requireBuildProject(event.sender, projectPath);
    let aspectRatio = requestedAspectRatio;
    const activo = proyectoDe(event.sender); // el proyecto de la ventana que exporta
    if (activo) {
      await validateLocalMixExport(activo, clips);
      const planFormat = await buildRunner.validateExport(activo, clips);
      if (planFormat) aspectRatio = planFormat.aspectRatio;
    }
    // Mapeo de nombres internos de transiciones a nombres de FFmpeg xfade.
    // Los 38 nombres internos apuntan a 38 destinos DISTINTOS. Antes colapsaban en 21
    // (circleopen salia 5 veces, pixelize 4), asi que un video con las 38 asignadas
    // mostraba solo 21 efectos. El sorteo del frontend siempre fue correcto: el colapso
    // estaba aqui. Los nombres internos NO se pueden renombrar: hay previews CSS y dos
    // paneles del frontend que dependen de ellos; solo cambia el destino.
    // Los 38 destinos se probaron ejecutando xfade de verdad sobre un tail/head reales:
    // 38 de 38 dan 15 frames exactos en este build (ffmpeg 8.1.1).
    // Nota: algunas asignaciones son aproximaciones, no equivalencias. xfade tiene un solo
    // desenfoque (hblur) y una sola rotacion (radial), pero el mapa tiene dos nombres de
    // blur y cuatro rotacionales. Ya pasaba antes: estos nombres vienen de transiciones GL
    // que xfade no reproduce. Quedan 20 destinos sin usar por si hay que afinar alguno:
    // coverleft/right/up/down, revealleft/right/up/down, wipedown, wipetl/tr/bl/br,
    // slideup, horzopen/close, diagbr, hrslice, vuslice, vdwind.
    const XFADE_MAP: Record<string, string> = {
      'fade': 'fade', 'dissolve': 'dissolve', 'morph': 'smoothup',
      'CrossZoom': 'circleopen', 'pixelize': 'pixelize', 'GlitchDisplace': 'diagtl',
      'ripple': 'smoothleft', 'crosswarp': 'diagtr', 'fadegrayscale': 'fadegrays',
      'fadecolor': 'fadeblack', 'burn': 'fadewhite', 'luma': 'distance',
      'flyeye': 'hlslice', 'randomsquares': 'rectcrop', 'wipeUp': 'wipeup',
      'LinearBlur': 'hblur', 'colorphase': 'fadefast', 'rotate_scale_fade': 'zoomin',
      'multiply_blend': 'vertclose', 'kaleidoscope': 'circlecrop', 'powerKaleido': 'circleclose',
      'TVStatic': 'hrwind', 'static_wipe': 'wipeleft', 'SimpleZoom': 'vertopen',
      'SimpleZoomOut': 'squeezev', 'zoomInOut': 'squeezeh', 'StereoViewer': 'slideright',
      'displacement': 'slidedown', 'DirectionalScaled': 'slideleft', 'HSVfade': 'smoothdown',
      'StaticFade': 'hlwind', 'parametric_glitch': 'diagbl', 'mosaic_transition': 'vdslice',
      'ButterflyWaveScrawler': 'smoothright', 'old_tv_lost_signal': 'vuwind', 'DefocusBlur': 'fadeslow',
      'directionalwipe': 'wiperight', 'Revolve_Left': 'radial'
    };
    const mapTransition = (name: string): string => XFADE_MAP[name] || 'fade';
    const trDuration = typeof transitionDuration === 'number' ? transitionDuration : 0.5;
    const hasTransitions = assignedTransitions && Object.keys(assignedTransitions).length > 0;
    await writeDebugLog(`[EXPORT] Transiciones asignadas: ${hasTransitions ? Object.keys(assignedTransitions).length : 0}, duracion: ${trDuration}s, primer mapa de test: ${mapTransition('fade')}`);
    // Los diálogos del export salen encima de la ventana que exporta.
    const win = ventanaParaDialogo(event.sender)
    if (!win) return { success: false, error: 'Ventana no disponible' }

    // ANTES del dialogo de guardar: preguntar donde guardar y despues decir que el video
    // saldra incompleto es peor que no avisar. Hoy los clips cuyo fichero no esta se
    // descartan en silencio y el video sale mas corto sin que nada lo diga.
    const auditoria = await auditarClips(clips, proyectoDe(event.sender));
    if (auditoria.hayProblema) {
      const ausentes = [...auditoria.faltan, ...auditoria.sinRuta];
      const lista = ausentes.slice(0, 6)
        .map((c: any) => `  - ${c.name} [${c.origen}]`).join('\n');
      const resto = ausentes.length > 6 ? `\n  ...y ${ausentes.length - 6} mas` : '';
      const irrecuperable = auditoria.porOrigen['originales'] || auditoria.porOrigen['ia'] ||
                            auditoria.porOrigen['pista-v2'];

      const { response } = await dialog.showMessageBox(win, {
        type: 'warning',
        title: 'Faltan materiales',
        message: `Faltan ${ausentes.length} de ${auditoria.total} clips. El video saldra incompleto.`,
        detail: lista + resto +
          '\n\nLos clips que faltan se descartan al exportar: el video durara menos de lo que ' +
          'marca el timeline.' +
          (irrecuperable ? '\n\nHay material de originales/ia/pista-v2, que no se regenera solo.' : ''),
        buttons: ['Cancelar', 'Exportar de todas formas'],
        defaultId: 0,
        cancelId: 0
      });

      await writeDebugLog(`[EXPORT-AUDIT] faltan=${auditoria.faltan.length} ` +
        `sinRuta=${auditoria.sinRuta.length} fuera=${auditoria.fuera.length} ` +
        `categoriasRaras=${auditoria.categorias.length} ` +
        `respuesta=${response === 1 ? 'continuar' : 'cancelar'}`);

      if (response !== 1) {
        return { success: false, error: 'Exportacion cancelada: faltan materiales.' };
      }
    } else if (auditoria.fuera.length) {
      // FUERA pero existe NO bloquea: hoy exporta perfectamente. Solo queda dicho.
      await writeDebugLog(`[EXPORT-AUDIT] ${auditoria.fuera.length} clip(s) fuera del ` +
        `proyecto pero presentes: se exporta con normalidad.`);
    }

    const ext = format === 'mov' ? 'mov' : 'mp4';
    const filterName = format === 'mov' ? 'QuickTime Movie' : 'MP4 Video';

    const { filePath, canceled } = await dialog.showSaveDialog(win, {
      title: 'Exportar Video',
      defaultPath: path.join(app.getPath('downloads'), `export.${ext}`),
      filters: [{ name: filterName, extensions: [ext] }]
    })

    if (canceled || !filePath) {
      return { success: false, error: 'Exportación cancelada por el usuario' }
    }

    const exportStart = Date.now();
    const videoClipsOnly = clips.filter((c: any) => c.path && c.type !== 'graphic' && c.type !== 'audio');
    await writeDebugLog(`[EXPORT] Iniciando exportacion: ${videoClipsOnly.length} clips de video, aspect=${aspectRatio}, res=${resolution}, quality=${quality}`);

    if (!clips || clips.length === 0) {
      return { success: false, error: 'No hay clips en el Timeline para exportar.' }
    }

    // Determine target resolution width and height
    const { ancho: targetW, alto: targetH } = dimensionesDeExport(aspectRatio, resolution);

    // Determine crop & scale filter. Se guarda SIN el envoltorio -vf "..." para poder
    // componer sobre la cadena sin cirugia de strings.
    let baseVF = ''
    if (aspectRatio === 'vertical') {
      baseVF = `crop=w='min(iw,ih*9/16)':h='min(ih,iw*16/9)':x='(iw-ow)/2':y='(ih-oh)/2',scale=${targetW}:${targetH}`
    } else if (aspectRatio === 'square') {
      baseVF = `crop=w='min(iw,ih)':h='min(ih,iw)':x='(iw-ow)/2':y='(ih-oh)/2',scale=${targetW}:${targetH}`
    } else { // horizontal
      baseVF = `crop=w='min(iw,ih*16/9)':h='min(ih,iw*9/16)':x='(iw-ow)/2':y='(ih-oh)/2',scale=${targetW}:${targetH}`
    }

    // Se calcula UNA vez: la geometria depende del formato de salida, no del clip.
    const cadenaAjustes = construirAjustes(ajustesVideo as AjustesVideo | undefined, targetW, targetH)

    // Antes esto se hacia con filterStr.slice(0, -1) + ',algo"', que asume que la cadena
    // termina en un filtro simple: con el overlay etiquetado de cadenaAjustes esa cirugia
    // dejaria de ser fiable.
    const construirVF = (extra = '', conAjustes = false) =>
      `-vf "${baseVF}${conAjustes ? cadenaAjustes : ''}${extra}"`
    const filterStr = construirVF()

    // Determine quality options
    let crf = 23
    let preset = 'fast'
    if (quality === 'high') {
      crf = 18
      preset = 'medium'
    } else if (quality === 'low') {
      crf = 28
      preset = 'ultrafast'
    }

    const escapedOut = filePath.replace(/"/g, '\\"')

    if (clips.length === 1) {
      const videoPath = clips[0].path
      if (!videoPath || !(await exists(videoPath))) {
        return { success: false, error: `El archivo original no existe o no tiene ruta: ${clips[0].name}` }
      }
      const escapedVideo = videoPath.replace(/"/g, '\\"')
      const ffmpegCmd = `ffmpeg -y -i "${escapedVideo}" ${filterStr} -c:v libx264 -preset ${preset} -crf ${crf} -pix_fmt yuv420p -c:a aac "${escapedOut}"`
      
      await new Promise<void>((resolve, reject) => {
        exec(ffmpegCmd, { maxBuffer: 1024 * 1024 * 50 }, (err) => {
          if (err) reject(err)
          else resolve()
        })
      })
    } else {
      const videoOnly = clips.filter((c: any) =>
        c.path && c.type !== 'audio' && c.type !== 'graphic' && c.category !== 'v2_overlay'
      );

      // Se comprueba ANTES de normalizar nada: si el ajuste no va a aplicarse a ningun clip,
      // exportar seria gastar minutos en un video que sale sin el, y en silencio.
      if (cadenaAjustes) {
        const nOrig = videoOnly.filter((c: any) =>
          (c.category || '').toLowerCase().startsWith('original')).length;
        // SIN CLIPS PROPIOS NO SE BLOQUEA. El recorte, el zoom y el espejo solo se aplican a los
        // clips 'original', asi que con cero el video sale IGUAL con ajuste o sin el: no hay nada
        // que el usuario pierda. Bloquear solo servia para obligarle a buscar dos botones.
        // MEDIDO el 05-11-2026: un recorte heredado de otro proyecto (ver la puesta a cero al
        // crear proyecto) impedia exportar un video hecho solo de stock, visuales y motion.
        if (nOrig === 0)
          await writeDebugLog(`[EXPORT] hay ajustes de encuadre pero 0 de ${videoOnly.length} clips son 'original': no se aplican a nada y se exporta igual`);
        else
          await writeDebugLog(`[EXPORT] Ajustes de encuadre activos en ${nOrig} de ${videoOnly.length} clips (solo 'original')`);
      }

      // A1: mapear transiciones asignadas a pares de indices consecutivos de videoOnly (solo lectura + logs)
      const transitionByIndex: Record<number, string> = {};
      if (hasTransitions) {
        const consumedKeys = new Set<string>();
        for (let i = 0; i < videoOnly.length - 1; i++) {
          const key = `${videoOnly[i].id}->${videoOnly[i + 1].id}`;
          const assigned = assignedTransitions[key];
          if (assigned) {
            transitionByIndex[i] = mapTransition(assigned);
            consumedKeys.add(key);
          }
        }
        await writeDebugLog(`[EXPORT-TR] Pares con transicion: ${Object.keys(transitionByIndex).length} de ${videoOnly.length - 1} cortes. Detalle: ${Object.entries(transitionByIndex).slice(0, 10).map(([i, t]) => `${i}:${t}`).join(', ')}`);

        // Diagnostico: distingue los 3 modos de fallo posibles del mapeo
        const totalKeys = Object.keys(assignedTransitions);
        const orphanKeys = totalKeys.filter((k) => !consumedKeys.has(k));
        const isSorted = videoOnly.every((c: any, i: number) =>
          i === 0 || (c.startSeconds ?? 0) >= (videoOnly[i - 1].startSeconds ?? 0)
        );
        const overlayCount = clips.filter((c: any) => c.category === 'v2_overlay').length;
        const noPathCount = clips.filter((c: any) => !c.path && c.type !== 'audio' && c.type !== 'graphic').length;
        await writeDebugLog(`[EXPORT-TR] DIAG huerfanas: ${orphanKeys.length}/${totalKeys.length} | ordenado por startSeconds: ${isSorted} | v2_overlay excluidos: ${overlayCount} | sin path excluidos: ${noPathCount}`);
        if (orphanKeys.length > 0) {
          await writeDebugLog(`[EXPORT-TR] DIAG primeras huerfanas: ${orphanKeys.slice(0, 4).join(' | ')}`);
          await writeDebugLog(`[EXPORT-TR] DIAG primeros ids videoOnly: ${videoOnly.slice(0, 5).map((c: any) => c.id).join(' | ')}`);
        }
      }

      const audioClip = clips.find((c: any) => c.type === 'audio' && c.path);

      if (videoOnly.length === 0) {
        return { success: false, error: 'No hay clips de video validos para exportar.' };
      }

      await writeDebugLog(`[EXPORT] Normalizando ${videoOnly.length} clips a ${targetW}x${targetH}...`);
      const normStart = Date.now();

      const bankDir = getBancoClipsPath();
      // CARPETA PROPIA POR EXPORTACIÓN (12-11-2026). Antes todas las exportaciones usaban `temp_export` con los mismos
      // nombres (norm_0001.mp4...): con dos a la vez se pisaban los archivos, y una borraba lo que usaba la otra.
      // MEDIDO en el registro del 12-11, 20:54: «Error recortando body 1… No such file» y el export salió SIN transiciones.
      const normDir = path.join(bankDir, 'temp_export', randomUUID());
      if (!(await exists(normDir))) {
        await fs.promises.mkdir(normDir, { recursive: true });
      }

      // P0: cada clip normalizado debe durar EXACTAMENTE su slot del timeline.
      // Los archivos en disco duran mas que su slot (los 'original' hasta +0.167s por el
      // -ss/-t con -c copy de FASE 3, que no corta en puntos arbitrarios), y al concatenar
      // el error se acumula: medido, 2.758s de deriva del video respecto al audio maestro.
      // Se calcula en frames enteros arrastrando el error acumulado, para que la suma total
      // cuadre con el timeline en vez de que cada clip redondee por su cuenta.
      const FPS = 30;
      const frameTargets: number[] = [];
      let idealAcum = 0;
      let framesAcum = 0;
      for (let i = 0; i < videoOnly.length; i++) {
        const slot = Number(videoOnly[i].durationSeconds);
        if (!Number.isFinite(slot) || slot <= 0) {
          frameTargets.push(0); // 0 = sin recorte, se usa el comando de siempre (degradacion elegante)
          continue;
        }
        idealAcum += slot;
        const frames = Math.round(idealAcum * FPS) - framesAcum;
        frameTargets.push(frames > 0 ? frames : 1);
        framesAcum += frameTargets[i];
      }
      const sinSlot = frameTargets.filter(f => f === 0).length;
      await writeDebugLog(`[EXPORT] P0 recorte por slot: ${framesAcum} frames = ${(framesAcum / FPS).toFixed(3)}s (suma de slots: ${idealAcum.toFixed(3)}s, clips sin slot valido: ${sinSlot})`);

      // El tpad sostiene el ultimo frame por si el archivo es MAS CORTO que su slot
      // (medido: 1 de 79 clips, -0.018s). El -frames:v recorta despues al valor exacto.
      // setsar=1 es obligatorio antes de cualquier xfade: si un clip trae SAR != 1:1 el
      // filtro falla o da artefactos aunque las dimensiones coincidan.
      //
      // B1: el clonado del ultimo frame cubre el desfase entre el slot y el metraje real.
      // Estaba en 1s, y con desfases mayores el clip salia corto, el video se acortaba y el
      // -shortest del concat recortaba el AUDIO. Medido: 3.24s de narracion perdidos.
      // Subir el tope no cuesta nada porque tpad solo genera los frames que -frames:v llega
      // a consumir: con un desfase de 3s, un tope de 10s produce lo mismo que uno de 5s.
      // El desfase es el silencio tras la ultima palabra transcrita, una propiedad de la
      // GRABACION y no de su duracion: medido en 26 proyectos, tres videos fuente distintos
      // dan -0.07s, +0.06s y +3.11s con independencia de que duren 199s o 286s. El maximo
      // conocido es 4.09s, asi que 10s deja un margen de 2.4x.
      // El tope existe porque ante un desfase enorme (medido: 645s, por segmentos de
      // transcripcion obsoletos) clonar un frame 11 minutos seria peor que el fallo.
      const MAX_CLONADO = 10; // segundos de frame congelado, como maximo

      // P3: se indexa POR POSICION, no se compacta. Si un clip falla, su hueco queda vacio
      // en vez de desplazar a todos los siguientes. Es el mismo error que ya se corrigio en
      // FASE 4 de la generacion (results[item.index - 1] posicional): compactar rompe la
      // correspondencia con transitionByIndex, que se indexa contra videoOnly. A4 tendra que
      // intercalar body_i con transition_i, asi que necesita esa correspondencia intacta.
      const normPorIndice: (string | undefined)[] = new Array(videoOnly.length);
      for (let i = 0; i < videoOnly.length; i++) {
        const clip = videoOnly[i];
        if (!(await exists(clip.path))) continue;

        // B1: si el slot supera al tope de clonado, comprobar que hay metraje para llenarlo.
        // Un desfase mayor que MAX_CLONADO exige, por definicion, un slot mayor que
        // MAX_CLONADO, asi que esta condicion es completa. Los clips normales duran 2-4s,
        // de modo que en un export sano esto son CERO ffprobe.
        const slotSeg = frameTargets[i] > 0 ? frameTargets[i] / FPS : 0;
        if (slotSeg > MAX_CLONADO) {
          const real = await new Promise<number>((resolve) => {
            exec(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${clip.path.replace(/"/g, '\\"')}"`,
              (err, stdout) => resolve(err ? 0 : (parseFloat(String(stdout).trim().replace(',', '.')) || 0)));
          });
          // Lo que queda de archivo DESDE donde empieza el clip (la segunda mitad de un Ctrl+B no empieza en 0).
          const desfase = slotSeg - (real - (Number(clip.segmentStartOffset) || 0));
          if (real > 0 && desfase > MAX_CLONADO) {
            await writeDebugLog(`[EXPORT] AVISO B1: clip ${i} (${path.basename(clip.path)}) tiene un slot de ` +
              `${slotSeg.toFixed(1)}s pero solo ${real.toFixed(1)}s de metraje. Faltan ${desfase.toFixed(1)}s que NO ` +
              `se clonan (tope ${MAX_CLONADO}s): el video quedara mas corto que el audio y el -shortest recortara ` +
              `el final. Causa tipica: los segmentos de la transcripcion no cubren todo el audio (deuda A).`);
          }
        }

        event.sender.send('export-progress', {
          step: 'normalizing', 
          current: i + 1, 
          total: videoOnly.length, 
          message: `Normalizando clip ${i + 1} de ${videoOnly.length}...` 
        });
        const normPath = path.join(normDir, `norm_${String(i).padStart(4, '0')}.mp4`);
        const escapedNorm = normPath.replace(/"/g, '\\"');
        try {
          await new Promise<void>((resolve, reject) => {
            const frames = frameTargets[i];
            // Los ajustes solo tocan los clips del usuario: cuando aplica el crop, el stock
            // y la IA todavia NO existen (se descargan al construir). Es ademas lo que ya
            // hace el preview, asi que preview y archivo coinciden por construccion.
            const conAjustes = (clip.category || '').toLowerCase().startsWith('original');
            // Un clip ralentizado al encajarlo (`encajar-clip.ts`) sale igual de lento que en el
            // preview. Sin `origDurationSeconds` esto es '' y el comando queda como siempre.
            const velocidad = filtroDeVelocidad(clip);
            const vf = frames > 0
              ? construirVF(`${velocidad},tpad=stop_mode=clone:stop_duration=${MAX_CLONADO},setsar=1`, conAjustes)
              : construirVF(`${velocidad},setsar=1`, conAjustes);
            const trim = frames > 0 ? `-frames:v ${frames} ` : '';
            // Desde el segundo del archivo donde empieza el clip: ver `export-entrada.ts`.
            const cmd = `ffmpeg -y ${entradaDeClip(clip.path, clip.segmentStartOffset)} ${vf} -r 30 -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -an ${trim}"${escapedNorm}"`;
            exec(cmd, { maxBuffer: 1024 * 1024 * 50 }, (err) => {
              if (err) reject(err); else resolve();
            });
          });
          normPorIndice[i] = normPath;
        } catch (normErr: any) {
          await writeDebugLog(`[EXPORT] Error normalizando clip ${i}: ${normErr.message}`);
        }
      }

      // Aplanar SI es correcto aqui: esta lista solo se recorre en orden (concat y limpieza),
      // nadie indexa dentro de ella. La correspondencia por posicion vive en normPorIndice.
      const normalizedPaths = normPorIndice.filter((p): p is string => !!p);
      const huecos = videoOnly.length - normalizedPaths.length;
      await writeDebugLog(`[EXPORT] Normalizacion: ${((Date.now() - normStart) / 1000).toFixed(1)}s — ` +
        `${normalizedPaths.length} clips` +
        (huecos > 0 ? ` | ${huecos} huecos: esos cortes van secos y sus transiciones se descartan` : ''));

      if (normalizedPaths.length === 0) {
        return { success: false, error: 'No se pudo normalizar ningun clip.' };
      }

      // ═══ A2: material para las transiciones (tails/heads) ═══
      // Por cada par con transicion se generan dos ficheros de 15 frames (0.5s a 30fps):
      //   tail_i = ultimos 7 frames reales del clip i + 8 clonados
      //   head_j = 7 clonados + primeros 8 frames reales del clip j
      // El reparto 7+8 sale de que 0.25s son 7.5 frames y no puede ser fraccionario.
      // Se conserva la aritmetica: (frames_A - 7) + 15 + (frames_B - 8) = frames_A + frames_B
      // A2 SOLO genera estos ficheros. El recorte de bodies y el intercalado son de A4, para
      // que entre fase y fase el export siga saliendo exactamente igual que hoy.
      const FRAMES_TR = 15, FRAMES_TAIL = 7, FRAMES_HEAD = 8;
      const MIN_FRAMES_TR = 30; // clips de menos de 1s: corte seco, sin transicion
      const tempExtraPaths: string[] = [];

      // A4: bodies (por defecto, el norm entero sin recortar) y transiciones que A3 dejo
      // realmente en disco, ambos POR INDICE (P3). transicionPorIndice es la UNICA fuente
      // de verdad para recortar y para insertar: se rellena solo si el render de A3
      // termino bien, asi que nunca se recorta un body para una transicion que no existe.
      const bodyPorIndice: (string | undefined)[] = normPorIndice.slice();
      const transicionPorIndice: (string | undefined)[] = new Array(videoOnly.length);

      // Interruptor de emergencia: CIPHER_SIN_TRANSICIONES=1 en el .env apaga TODO el
      // pipeline (A2, A3 y A4) sin revertir nada: no se generan tails/heads ni transiciones
      // y el concat sale con los norms enteros, como antes del Proyecto A.
      // loadEnv(true) relee el .env en cada export: para alternar basta editar el valor
      // (1 = apagado, 0 = encendido), sin reabrir la app.
      loadEnv(true);
      const transicionesActivas = process.env.CIPHER_SIN_TRANSICIONES !== '1';
      if (!transicionesActivas) {
        await writeDebugLog('[EXPORT] Pipeline de transiciones DESACTIVADO por CIPHER_SIN_TRANSICIONES=1');
      }

      if (transicionesActivas && hasTransitions && Object.keys(transitionByIndex).length > 0) {
        const trStart = Date.now();

        const buildSegment = async (i: number, kind: 'tail' | 'head') => {
          // normPorIndice es la fuente de verdad: si ese clip fallo, su hueco esta vacio y
          // no hay tail/head que generar. Evita ademas 2 consultas al disco por par.
          const src = normPorIndice[i];
          if (!src) return null;
          const F = frameTargets[i];
          if (!F || F < MIN_FRAMES_TR) return null;
          const out = path.join(normDir, `${kind}_${String(i).padStart(4, '0')}.mp4`);
          const chain = kind === 'tail'
            ? `trim=start_frame=${F - FRAMES_TAIL},setpts=PTS-STARTPTS,tpad=stop=${FRAMES_HEAD}:stop_mode=clone,setsar=1`
            : `trim=end_frame=${FRAMES_HEAD},setpts=PTS-STARTPTS,tpad=start=${FRAMES_TAIL}:start_mode=clone,setsar=1`;
          const cmd = `ffmpeg -y -i "${src.replace(/"/g, '\\"')}" -vf "${chain}" -r 30 ` +
            `-c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -an -frames:v ${FRAMES_TR} ` +
            `"${out.replace(/"/g, '\\"')}"`;
          try {
            await new Promise<void>((resolve, reject) => {
              exec(cmd, { maxBuffer: 1024 * 1024 * 50 }, (err) => { if (err) reject(err); else resolve(); });
            });
            tempExtraPaths.push(out);
            return out;
          } catch (e: any) {
            await writeDebugLog(`[EXPORT-A2] Error generando ${kind}_${i}: ${e.message}`);
            return null;
          }
        };

        let pares = 0, descartados = 0;
        for (const key of Object.keys(transitionByIndex)) {
          const i = Number(key);
          const tail = await buildSegment(i, 'tail');
          const head = await buildSegment(i + 1, 'head');
          if (tail && head) pares++; else descartados++;
        }
        await writeDebugLog(`[EXPORT-A2] Tails/heads: ${pares} pares listos, ${descartados} descartados ` +
          `(clip corto o error) — ${tempExtraPaths.length} ficheros en ${((Date.now() - trStart) / 1000).toFixed(1)}s`);

        // ═══ A3: mini-renders xfade ═══
        // Cada par produce un transition_i.mp4 de 15 frames: xfade da
        // durA + durB - duracion = 0.5 + 0.5 - 0.5 = 0.5s exactos, justo lo que A4 insertara.
        // offset=0 SIEMPRE: ambos inputs duran ya exactamente la transicion, asi que no hay
        // error que se pueda acumular de un par al siguiente.
        // Igual que A2, esto SOLO genera ficheros: la lista de concat no se toca hasta A4.
        // Verificado antes de escribirlo, sobre clips reales: los 21 nombres destino del
        // XFADE_MAP existen en el build de ffmpeg, y la cadena norm -> tail/head -> xfade
        // da 15 frames exactos con SAR 1:1 y el mismo pix_fmt que los bodies (~0.26s/render).
        const a3Start = Date.now();
        const fallosPorNombre: Record<string, number> = {};
        let trOk = 0, trFallidas = 0;
        const clavesTr = Object.keys(transitionByIndex);

        for (let n = 0; n < clavesTr.length; n++) {
          const i = Number(clavesTr[n]);
          const tail = path.join(normDir, `tail_${String(i).padStart(4, '0')}.mp4`);
          const head = path.join(normDir, `head_${String(i + 1).padStart(4, '0')}.mp4`);
          // A2 pudo descartar el par por clip corto o por error; ese corte ira seco.
          if (!(await exists(tail)) || !(await exists(head))) { trFallidas++; continue; }

          const nombre = transitionByIndex[i];
          const out = path.join(normDir, `transition_${String(i).padStart(4, '0')}.mp4`);

          event.sender.send('export-progress', {
            step: 'transitions',
            current: n + 1,
            total: clavesTr.length,
            message: `Generando transicion ${n + 1} de ${clavesTr.length}...`
          });

          const cmd = `ffmpeg -y -i "${tail.replace(/"/g, '\\"')}" -i "${head.replace(/"/g, '\\"')}" ` +
            `-filter_complex "[0][1]xfade=transition=${nombre}:duration=${(FRAMES_TR / 30).toFixed(3)}:offset=0" ` +
            `-r 30 -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -an ` +
            `-frames:v ${FRAMES_TR} "${out.replace(/"/g, '\\"')}"`;
          try {
            await new Promise<void>((resolve, reject) => {
              exec(cmd, { maxBuffer: 1024 * 1024 * 50 }, (err) => { if (err) reject(err); else resolve(); });
            });
            tempExtraPaths.push(out);
            transicionPorIndice[i] = out; // A4: registra la transicion por indice
            trOk++;
          } catch (e: any) {
            // Un xfade puede fallar si este build no soporta ese nombre. Se agrupa POR NOMBRE
            // para poder corregir el XFADE_MAP en vez de perder el corte en silencio.
            fallosPorNombre[nombre] = (fallosPorNombre[nombre] ?? 0) + 1;
            trFallidas++;
          }
        }

        const detalleFallos = Object.entries(fallosPorNombre)
          .sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(', ');
        await writeDebugLog(`[EXPORT-A3] Transiciones renderizadas: ${trOk} de ${clavesTr.length} ` +
          `(${trFallidas} sin render, esos cortes quedaran secos) en ` +
          `${((Date.now() - a3Start) / 1000).toFixed(1)}s` +
          (detalleFallos ? ` | fallos por nombre: ${detalleFallos}` : ''));

        // ═══ A4: recortar los bodies e intercalar ═══
        // Aritmetica que conserva la duracion, par a par:
        //   con transicion: (f_i − 7) + 15 + (f_{i+1} − 8) = f_i + f_{i+1}
        //   corte seco:      f_i            +  f_{i+1}     = f_i + f_{i+1}
        // MIN_FRAMES_TR = 30 garantiza que un body nunca queda por debajo de 15 frames.
        const a4Start = Date.now();
        let recortados = 0;
        let a4Fallo = false;
        for (let i = 0; i < videoOnly.length && !a4Fallo; i++) {
          const src = normPorIndice[i];
          if (!src) continue;
          const F = frameTargets[i];
          const quitaFin = transicionPorIndice[i] ? FRAMES_TAIL : 0;                // transicion DESPUES
          const quitaIni = (i > 0 && transicionPorIndice[i - 1]) ? FRAMES_HEAD : 0; // transicion ANTES
          if (quitaIni + quitaFin === 0) continue; // sin vecinas: el norm va tal cual, sin re-encode
          const bodyFrames = F - quitaIni - quitaFin;
          const out = path.join(normDir, `body_${String(i).padStart(4, '0')}.mp4`);
          const cmd = `ffmpeg -y -i "${src.replace(/"/g, '\\"')}" ` +
            `-vf "trim=start_frame=${quitaIni}:end_frame=${F - quitaFin},setpts=PTS-STARTPTS,setsar=1" ` +
            `-r 30 -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -an -frames:v ${bodyFrames} ` +
            `"${out.replace(/"/g, '\\"')}"`;
          try {
            await new Promise<void>((resolve, reject) => {
              exec(cmd, { maxBuffer: 1024 * 1024 * 50 }, (err) => { if (err) reject(err); else resolve(); });
            });
            tempExtraPaths.push(out);
            bodyPorIndice[i] = out;
            recortados++;
          } catch (e: any) {
            await writeDebugLog(`[EXPORT-A4] Error recortando body ${i}: ${e.message}`);
            a4Fallo = true;
          }
        }

        // Contabilidad ANTES de concatenar: si no cuadra, ni hace falta abrir el video.
        let framesBodies = 0, framesTr = 0, nTr = 0, sinSlot = 0, acumF = 0;
        const puntos: string[] = [];
        for (let i = 0; i < videoOnly.length; i++) {
          const F = frameTargets[i];
          if (bodyPorIndice[i]) {
            if (F > 0) {
              const qF = transicionPorIndice[i] ? FRAMES_TAIL : 0;
              const qI = (i > 0 && transicionPorIndice[i - 1]) ? FRAMES_HEAD : 0;
              framesBodies += F - qI - qF;
            } else sinSlot++;
          }
          acumF += F;
          if (transicionPorIndice[i]) {
            framesTr += FRAMES_TR; nTr++;
            // [indice] segundo nombre — el indice es el mismo de EXPORT-TR y del timeline
            puntos.push(`[${i}] ${((acumF - FRAMES_TAIL) / FPS).toFixed(1)}s ${transitionByIndex[i]}`);
          }
        }
        const totalA4 = framesBodies + framesTr;
        const cuadra = totalA4 === framesAcum;

        if (a4Fallo || !cuadra) {
          // Degradacion todo-o-nada: recorte e insercion son inseparables (un body sin
          // recortar junto a una transicion insertada sumaria frames y desincronizaria el
          // audio, que es lo unico intocable). Se vuelve al export clasico: norms enteros,
          // cero transiciones. El video sale correcto, sin fundidos.
          for (let k = 0; k < videoOnly.length; k++) {
            bodyPorIndice[k] = normPorIndice[k];
            transicionPorIndice[k] = undefined;
          }
          await writeDebugLog(`[EXPORT-A4] AVISO: ${a4Fallo ? 'fallo un recorte' : `DESCUADRE (${totalA4} vs ${framesAcum})`} — se exporta SIN transiciones (corte seco en todos los cortes)`);
        } else {
          await writeDebugLog(`[EXPORT-A4] bodies: ${bodyPorIndice.filter(b => !!b).length} (${recortados} recortados) = ${framesBodies} frames | ` +
            `transiciones: ${nTr} = ${framesTr} frames | TOTAL ${totalA4} = objetivo P0 ${framesAcum} OK` +
            (sinSlot > 0 ? ` | ${sinSlot} clips sin slot fuera de la cuenta` : '') +
            ` — ${((Date.now() - a4Start) / 1000).toFixed(1)}s`);
          if (puntos.length > 0) {
            await writeDebugLog(`[EXPORT-A4] transiciones en: ${puntos.join(', ')}`);
          }
        }
      }

      const tempTxtPath = path.join(bankDir, `temp_concat_${Date.now()}.txt`);
      const lineaConcat = (p: string) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'\n`;
      // A4: se intercala body_i + transition_i recorriendo INDICES (P3): un clip fallido es
      // un hueco y no desplaza nada. Con el interruptor apagado, sin transiciones asignadas
      // o tras una degradacion, bodyPorIndice contiene los norms enteros y transicionPorIndice
      // esta vacio, asi que esto es identico al export de siempre.
      let fileContent = '';
      for (let i = 0; i < videoOnly.length; i++) {
        const body = bodyPorIndice[i];
        if (!body) continue;
        fileContent += lineaConcat(body);
        const tr = transicionPorIndice[i];
        if (tr) fileContent += lineaConcat(tr);
      }
      await fs.promises.writeFile(tempTxtPath, fileContent, 'utf8');
      const escapedTxt = tempTxtPath.replace(/"/g, '\\"');

      event.sender.send('export-progress', { 
        step: 'concatenating', 
        current: videoOnly.length, 
        total: videoOnly.length, 
        message: 'Concatenando clips y mezclando audio...' 
      });

      await writeDebugLog(`[EXPORT] Concatenando...`);
      const concatStart = Date.now();

      let ffmpegCmd = '';
      if (audioClip && audioClip.path && (await exists(audioClip.path))) {
        const escapedAudio = audioClip.path.replace(/"/g, '\\"');
        ffmpegCmd = `ffmpeg -y -f concat -safe 0 -i "${escapedTxt}" -i "${escapedAudio}" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 128k -shortest -movflags +faststart "${escapedOut}"`;
      } else {
        ffmpegCmd = `ffmpeg -y -f concat -safe 0 -i "${escapedTxt}" -c:v copy -an -movflags +faststart "${escapedOut}"`;
      }

      await new Promise<void>((resolve, reject) => {
        exec(ffmpegCmd, { maxBuffer: 1024 * 1024 * 50 }, async (err) => {
          try { await fs.promises.unlink(tempTxtPath); } catch (e) {}
          for (const np of normalizedPaths) {
            try { await fs.promises.unlink(np); } catch (e) {}
          }
          // A2: tails/heads. Sin esto se acumulan Y ademas impiden el rmdir de normDir.
          for (const tp of tempExtraPaths) {
            try { await fs.promises.unlink(tp); } catch (e) {}
          }
          try { await fs.promises.rmdir(normDir); } catch (e) {}
          if (err) reject(err); else resolve();
        });
      });

      await writeDebugLog(`[EXPORT] Concat: ${((Date.now() - concatStart) / 1000).toFixed(1)}s`);
    }

    // ─── CAPAS: los videos de las pistas de arriba (09-11-2026), pegados encima del montaje ───
    // Antes de la musica y de los subtitulos. El audio se copia: la voz no se toca. Sin capas no
    // se llama. Si falla, el video ya esta entero y sale sin ellas.
    if (Array.isArray(capas) && capas.length) {
      event.sender.send('export-progress', {
        step: 'layers', current: videoClipsOnly.length, total: videoClipsOnly.length,
        message: 'Pegando los videos de encima...'
      });
      try {
        const { pegarCapas } = await import('./capas-export');
        // Las transiciones manuales de las capas usan el MISMO mapa que las del montaje.
        const r = await pegarCapas({ entrada: filePath, capas, mapaTransicion: mapTransition, avisar: (m) => { void writeDebugLog(m); } });
        await writeDebugLog(r.ok
          ? `[EXPORT] Capas pegadas en ${r.segundos?.toFixed(1)}s — ${r.motivo}`
          : `[EXPORT] AVISO: el video se exporto SIN las capas de encima — ${r.motivo}`);
      } catch (e: any) {
        await writeDebugLog(`[EXPORT] AVISO: fallo al pegar las capas — ${e.message}`);
      }
    }

    // ─── PEGATINAS: las imágenes recortadas de «Vídeos cortos», encima de los clips del original ───
    // Después de las capas (van por encima de todo) y antes de la música y los subtítulos. Se leen del
    // proyecto (`pegatinas/manifiesto.json`); sin manifiesto, o apagadas, no se llama. Si falla, sale sin ellas.
    if (projectPath) {
      try {
        const P = await import('./visuals/pegatinas');
        const man = await P.leerPegatinas(projectPath);
        if (man && man.activo && man.pegatinas.length) {
          event.sender.send('export-progress', { step: 'layers', current: videoClipsOnly.length, total: videoClipsOnly.length, message: 'Pegando las imágenes de encima...' });
          const r = await P.pegarPegatinas({ entrada: filePath, projectPath, avisar: (m) => { void writeDebugLog(m); } });
          await writeDebugLog(r.ok ? `[EXPORT] Pegatinas en ${r.segundos?.toFixed(1)}s — ${r.motivo}` : `[EXPORT] AVISO: el video se exporto SIN pegatinas — ${r.motivo}`);
        }
      } catch (e: any) {
        await writeDebugLog(`[EXPORT] AVISO: fallo al pegar las pegatinas — ${e.message}`);
      }
    }

    // ─── DETECTIVE GRÁFICOS (28-11-2026): elementos gráficos encima del montaje ───
    if (projectPath) {
      try {
        const DG = await import('./visuals/detective-graficos');
        const man = await DG.leerDetectiveGraficos(projectPath);
        const hayClipsGraficos = Array.isArray(clips) && clips.some((c: any) => c && c.type === 'graphic');
        if (man && man.elementos && man.elementos.length && hayClipsGraficos) {
          event.sender.send('export-progress', { step: 'layers', current: videoClipsOnly.length, total: videoClipsOnly.length, message: 'Pegando los elementos Detective...' });
          const r = await DG.pegarDetectiveGraficos({ entrada: filePath, projectPath, clips, avisar: (m) => { void writeDebugLog(m); } });
          await writeDebugLog(r.ok ? `[EXPORT] Detective gráficos en ${r.segundos?.toFixed(1)}s — ${r.motivo}` : `[EXPORT] AVISO: el video se exporto SIN Detective gráficos — ${r.motivo}`);
        }
      } catch (e: any) {
        await writeDebugLog(`[EXPORT] AVISO: fallo al pegar Detective gráficos — ${e.message}`);
      }
    }

    // ─── SONIDOS (18-11-2026): efectos en los cambios y una cama, medidos contra la voz ───
    // Van ANTES de la musica y de los subtitulos: cada sonido se mide contra la voz limpia. Con el
    // interruptor apagado no se llama. Si falla, el video ya esta entero y sale sin sonidos.
    if (sonidos && projectPath) {
      event.sender.send('export-progress', {
        step: 'sounds', current: videoClipsOnly.length, total: videoClipsOnly.length,
        message: 'Poniendo los sonidos...'
      });
      try {
        const { ponerSonidos } = await import('./sonidos-export');
        const r = await ponerSonidos({ entrada: filePath, projectPath, clips, assignedTransitions,
          conMusica: !!(musica && musica.ruta), avisar: (m) => { void writeDebugLog(m); } });
        await writeDebugLog(r.ok
          ? `[EXPORT] Sonidos puestos en ${r.segundos?.toFixed(1)}s — ${r.motivo}`
          : `[EXPORT] AVISO: el video se exporto SIN sonidos — ${r.motivo}`);
      } catch (e: any) {
        await writeDebugLog(`[EXPORT] AVISO: fallo la pasada de sonidos — ${e.message}`);
      }
    }

    // ─── MUSICA: la pista a2 (09-11-2026), sumada encima de la voz ya montada ───
    // Va ANTES de los subtitulos, que copian el audio tal cual. Sin musica no se llama y el
    // archivo sale como siempre. Si falla, el video ya esta entero y sale sin musica.
    if (musica && musica.ruta) {
      event.sender.send('export-progress', {
        step: 'music', current: videoClipsOnly.length, total: videoClipsOnly.length,
        message: 'Mezclando la musica...'
      });
      try {
        const { mezclarMusica } = await import('./musica-export');
        const r = await mezclarMusica({ entrada: filePath, musica, avisar: (m) => { void writeDebugLog(m); } });
        await writeDebugLog(r.ok
          ? `[EXPORT] Musica mezclada en ${r.segundos?.toFixed(1)}s`
          : `[EXPORT] AVISO: el video se exporto SIN musica — ${r.motivo}`);
      } catch (e: any) {
        await writeDebugLog(`[EXPORT] AVISO: fallo la mezcla de musica — ${e.message}`);
      }
    }

    // ─── PANTALLA DIVIDIDA (YouTube arriba + CIPHER abajo difuminados en el centro + cabecera negra) ───
    if (pantallaDividida?.activo && pantallaDividida?.rutaYoutube && fs.existsSync(pantallaDividida.rutaYoutube) && requestedAspectRatio === 'vertical') {
      event.sender.send('export-progress', {
        step: 'subtitling', current: videoClipsOnly.length, total: videoClipsOnly.length,
        message: 'Componiendo Pantalla Dividida con difuminado central...'
      });
      try {
        const tmpSplit = filePath.replace(/(\.[^.]+)$/, '.split-tmp$1');
        const iniYt = Math.max(0, Number(pantallaDividida.inicioYoutube) || 0);
        const hflip = pantallaDividida.espejo ? 'hflip,' : '';
        const escTxt = (s: string) =>
          String(s || '')
            .replace(/\\/g, '\\\\')
            .replace(/:/g, '\\:')
            .replace(/'/g, "\\'")
            .replace(/%/g, '\\%');
        const tit = escTxt(String(pantallaDividida.tituloArriba || '').trim().toUpperCase().slice(0, 40));
        const sub = escTxt(String(pantallaDividida.subtituloArriba || '').trim().slice(0, 50));

        const filtros: string[] = [
          'color=c=black:s=1080x1920:r=30[bg]',
          // Abajo: montaje CIPHER (1080x1000 en y=920) con difuminado suave de 90px en el borde superior
          `[0:v]scale=1080:1000:force_original_aspect_ratio=increase,crop=1080:1000,format=yuva420p,geq=lum='p(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='if(lt(Y,90),255*Y/90,255)'[bot]`,
          // Arriba: vídeo YouTube (1080x820 en y=270) sincronizado desde iniYt con difuminado superior e inferior
          `[1:v]${hflip}scale=1080:820:force_original_aspect_ratio=increase,crop=1080:820,tpad=start_duration=${iniYt.toFixed(3)}:start_mode=clone,format=yuva420p,geq=lum='p(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='if(lt(Y,70),255*Y/70,if(gt(Y,H-110),255*(H-Y)/110,255))'[top]`,
          '[bg][bot]overlay=0:920:shortest=1[m1]',
          '[m1][top]overlay=0:270:shortest=1[m2]',
        ];
        let lastLabel = '[m2]';
        if (tit) {
          filtros.push(`${lastLabel}drawtext=text='${tit}':fontcolor=white:fontsize=54:x=(w-text_w)/2:y=95[m3]`);
          lastLabel = '[m3]';
        }
        if (sub) {
          filtros.push(`${lastLabel}drawtext=text='${sub}':fontcolor=0xdddddd:fontsize=34:x=(w-text_w)/2:y=168[m4]`);
          lastLabel = '[m4]';
        }
        filtros.push(`${lastLabel}format=yuv420p[vout]`);

        const { command: runCmd } = await import('./build/media');
        await runCmd(
          'ffmpeg',
          [
            '-y', '-v', 'error',
            '-i', filePath,
            '-i', pantallaDividida.rutaYoutube,
            '-filter_complex', filtros.join(';'),
            '-map', '[vout]',
            '-map', '0:a?',
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
            '-c:a', 'copy',
            '-movflags', '+faststart',
            tmpSplit,
          ],
          undefined,
          600_000,
        );
        if (fs.existsSync(tmpSplit) && fs.statSync(tmpSplit).size > 50_000) {
          await fs.promises.rename(tmpSplit, filePath);
          await writeDebugLog('[EXPORT] Pantalla Dividida compuesta con éxito.');
        }
      } catch (e: any) {
        await writeDebugLog(`[EXPORT] AVISO: falló la pasada de Pantalla Dividida — ${e?.message || e}`);
      }
    }

    // ─── SUBTITULOS: la ultima pasada, encima de todo ───
    // Va DESPUES del concat a proposito: dentro de cada clip, cada transicion se llevaria el
    // texto por delante. Si estan apagados no se hace nada y el archivo sale igual que siempre.
    if (subtitulos?.activo) {
      event.sender.send('export-progress', {
        step: 'subtitling', current: videoClipsOnly.length, total: videoClipsOnly.length,
        message: 'Grabando subtitulos...'
      });
      try {
        const { grabarSubtitulos } = await import('./subtitulos-export');
        // Fuera de visuales y Motion (John, 09-11-2026): se calcula con los clips que llegan al
        // export, en su orden y con su misma cuenta de fotogramas. Un solo clip se pega tal cual,
        // sin esa cuenta, y nunca es un visual: ahi no se calla nada.
        const { tramosSinSubtitulo } = await import('../shared/subtitulos-tramos');
        const { subtitulosSoloSobreVideo } = await import('../shared/subtitulos-estilo');
        // Sobre un video de encima SI salen, aunque debajo haya un visual: se resta lo que tapan.
        const { capasValidas } = await import('../shared/capas');
        // Encima de un plano del Detective con stock (20-11-2026) NO salen: ya lleva su titulo (`sinSubtitulos`).
        const { tramosSinSubtitulosConCapas } = await import('../shared/stock-detective');
        const ocultarEn = subtitulosSoloSobreVideo(subtitulos)
          ? tramosSinSubtitulosConCapas(clips.length > 1 ? tramosSinSubtitulo(clips) : [], capasValidas(capas)) : [];
        const r = await grabarSubtitulos({
          entrada: filePath,
          config: subtitulos,
          segmentosVoz, segmentosOriginal,
          ocultarEn,
          userDataPath: app.getPath('userData'),
          avisar: (m) => { void writeDebugLog(m); },
        });
        await writeDebugLog(r.ok
          ? `[EXPORT] Subtitulos grabados en ${r.segundos?.toFixed(1)}s — ${r.motivo}`
          : `[EXPORT] AVISO: el video se exporto SIN subtitulos — ${r.motivo}`);
      } catch (e: any) {
        // Un fallo aqui NO puede costarle a John el video entero: ya esta exportado y entero.
        await writeDebugLog(`[EXPORT] AVISO: fallo la pasada de subtitulos — ${e.message}`);
      }
    }

    event.sender.send('export-progress', {
      step: 'done',
      current: videoClipsOnly.length,
      total: videoClipsOnly.length,
      message: 'Exportacion completada'
    });

    const exportEnd = Date.now();
    const exportSeconds = ((exportEnd - exportStart) / 1000).toFixed(1);
    const fileStats = await fs.promises.stat(filePath);
    const fileSizeMB = (fileStats.size / (1024 * 1024)).toFixed(1);
    await writeDebugLog(`[EXPORT] Completado en ${exportSeconds}s — archivo: ${fileSizeMB}MB — calidad: ${quality}`);

    return { success: true, filePath }
  } catch (err: any) {
    console.error(`[export-video] Error: ${err.message}`)
    return { success: false, error: err.message }
  }
})

// 1B: the renderer supplies the captured project, never an implicit mutable target.
/** El proyecto pedido tiene que ser el abierto en la ventana que lo pide (antes, el proyecto activo global). */
function requireBuildProject(sender: Electron.WebContents, projectPath: string) {
  const activo = proyectoDe(sender)
  if (!activo || path.resolve(projectPath || '') !== path.resolve(activo))
    throw new Error('El proyecto activo cambió. Vuelve a abrir el proyecto solicitado.');
}
ipcMain.handle('get-build-state', async (event, { projectPath }) => {
  try { requireBuildProject(event.sender, projectPath); return { success: true, summary: await buildRunner.inspect(projectPath) }; }
  catch (e: any) { return { success: false, error: e.message }; }
});
ipcMain.handle('cancel-build', async (event, { projectPath }) => {
  try { requireBuildProject(event.sender, projectPath); buildRunner.cancel(projectPath); return { success: true }; }
  catch (e: any) { return { success: false, error: e.message }; }
});

function resolveStockEvidencePath(projectPath: string, relativePath: string, prefix: string, suffix: string) {
  const normalized = relativePath.replace(/\\/g, '/');
  if (!normalized.startsWith(prefix) || !normalized.endsWith(suffix) ||
      normalized.split('/').some(part => !part || part === '.' || part === '..'))
    throw new Error('La ruta de evidencia visual no es válida.');
  const root = path.resolve(projectPath), file = path.resolve(root, ...normalized.split('/'));
  const relative = path.relative(root, file);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative))
    throw new Error('La ruta de evidencia sale del proyecto activo.');
  return file;
}

ipcMain.handle('get-stock-review-preview', async (event, params) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    const plan = await loadPlan(params.projectPath);
    if (!plan || plan.id !== params.planId || plan.revision !== params.revision)
      throw new Error('El plan cambió. Actualiza la lista de revisión.');
    const scene = plan.scenes.find(item => item.id === params.sceneId);
    const sample = scene?.stockVisualReview?.samples.find(item => item.id === params.sampleId);
    if (!sample) throw new Error('La muestra ya no pertenece a la escena actual.');
    const file = resolveStockEvidencePath(params.projectPath, sample.relativePath, 'build/stock-previews/', '.jpg');
    const bytes = await fs.promises.readFile(file);
    if (bytes.length !== sample.bytes || createHash('sha256').update(bytes).digest('hex') !== sample.sha256)
      throw new Error('La vista previa cambió o está dañada.');
    return { success: true, dataUrl: 'data:image/jpeg;base64,' + bytes.toString('base64') };
  } catch (error: any) { return { success: false, error: error.message }; }
});

ipcMain.handle('get-stock-review-playback-preview', async (event, params) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    const plan = await loadPlan(params.projectPath);
    if (!plan || plan.id !== params.planId || plan.revision !== params.revision)
      throw new Error('El plan cambió. Actualiza la lista de revisión.');
    const scene = plan.scenes.find(item => item.id === params.sceneId);
    const playback = scene?.stockVisualReview?.playbackPreview;
    if (!playback) throw new Error('Este plan todavía no tiene una previsualización reproducible del fragmento.');
    const file = resolveStockEvidencePath(params.projectPath, playback.relativePath, 'build/stock-previews/', '.mp4');
    const bytes = await fs.promises.readFile(file);
    if (bytes.length !== playback.bytes || bytes.length > 12 * 1024 * 1024 ||
        createHash('sha256').update(bytes).digest('hex') !== playback.sha256)
      throw new Error('La previsualización de reproducción cambió o está dañada.');
    return { success: true, dataUrl: 'data:video/mp4;base64,' + bytes.toString('base64') };
  } catch (error: any) { return { success: false, error: error.message }; }
});

ipcMain.handle('resolve-stock-review', async (event, params) => {
  let release: (() => Promise<void>) | undefined;
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    release = await claimProject(params.projectPath);
    const plan = await loadPlan(params.projectPath);
    if (!plan || plan.id !== params.planId || plan.revision !== params.revision)
      throw new Error('El plan cambió. Vuelve a revisar los candidatos del plan activo.');
    const scene = plan.scenes.find(item => item.id === params.sceneId);
    const review = scene?.stockVisualReview;
    const candidate = review?.candidates.find(item => item.id === params.candidateId);
    const interval = candidate?.intervals.find(item => item.id === params.intervalId);
    const crop = candidate?.cropOptions.find(item => item.id === params.cropId);
    if (!scene || scene.category !== 'stock' || !review || review.status !== 'pending' || !candidate || !interval || !crop)
      throw new Error('El candidato, intervalo o encuadre no está disponible en esta revisión.');
    const sourceRelativePath = candidate.sourceRelativePath || candidate.previewRelativePath;
    const source = resolveStockEvidencePath(params.projectPath, sourceRelativePath,
      sourceRelativePath.startsWith('build/stock-cache/') ? 'build/stock-cache/' : 'build/stock-preview-cache/', '.mp4');
    const fileBytes = await fs.promises.readFile(source);
    const expectedSourceHash = candidate.sourceSha256 || candidate.previewSha256;
    if (createHash('sha256').update(fileBytes).digest('hex') !== expectedSourceHash)
      throw new Error('El archivo fuente de la vista previa cambió. Reformula la búsqueda antes de aprobar.');
    review.status = 'approved'; review.method = 'manual'; review.decision = 'choose';
    review.chosenCandidateId = candidate.id; review.chosenIntervalId = interval.id; review.chosenCropId = crop.id;
    review.reason = 'Aprobado manualmente tras revisar las muestras; el vídeo completo debe comprobarse al reproducir el montaje.';
    review.endedAt = new Date().toISOString();
    scene.stockReviewStatus = undefined; scene.status = 'pending'; delete scene.error;
    await savePlan(plan);
    return { success: true, summary: await buildRunner.inspect(params.projectPath) };
  } catch (error: any) { return { success: false, error: error.message }; }
  finally { await release?.(); }
});

ipcMain.handle('reformulate-stock-search', async (event, params) => {
  let release: (() => Promise<void>) | undefined;
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    release = await claimProject(params.projectPath);
    const plan = await loadPlan(params.projectPath);
    if (!plan || plan.id !== params.planId || plan.revision !== params.revision)
      throw new Error('El plan cambió. Actualiza antes de reformular.');
    const scene = plan.scenes.find(item => item.id === params.sceneId);
    if (!scene || scene.category !== 'stock' || scene.status === 'complete' || scene.stockReviewStatus !== 'pending')
      throw new Error('Solo se pueden reformular escenas Stock pendientes.');
    if ((scene.stockReviewRound || 1) >= 2)
      throw new Error('Esta escena ya agotó su ronda adicional de búsqueda. Usa la revisión manual.');
    const queries = Array.isArray(params.queries) ? params.queries.map((value: unknown) =>
      typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '') : [];
    const validationError = stockSearchReformulationError(scene, queries);
    if (validationError) throw new Error(validationError);
    scene.stockVisualReviewHistory ||= [];
    if (scene.stockVisualReview) scene.stockVisualReviewHistory.push(scene.stockVisualReview);
    scene.stockVisualReview = undefined; scene.stockReviewStatus = undefined;
    scene.stockReviewRound = (scene.stockReviewRound || 1) + 1;
    scene.searchQueries = queries; scene.keyword = queries[0]; scene.status = 'pending'; delete scene.error;
    await savePlan(plan);
    return { success: true, summary: await buildRunner.inspect(params.projectPath) };
  } catch (error: any) { return { success: false, error: error.message }; }
  finally { await release?.(); }
});
function requireCipherWindow(event: Electron.IpcMainInvokeEvent) {
  // Cualquier ventana de Cipher REGISTRADA (antes, solo la única que había), y solo desde su marco
  // principal. La ventana oculta de los gráficos no está registrada: sigue sin poder usar esto.
  const win = ventanaDe(event.sender)
  if (!win || win.isDestroyed() || event.sender !== win.webContents || event.senderFrame !== event.sender.mainFrame)
    throw new Error('La solicitud no procede de una ventana de Cipher.');
}
function siwcErrorResult(error: any) {
  return { success: false, code: error instanceof SiwcError ? error.code : 'AUTH_FAILED',
    error: error instanceof Error ? error.message : 'No se pudo completar la operación de ChatGPT.' };
}
// ── ANTIGRAVITY: ¿ESTA agy Y RESPONDE? ───────────────────────────────────────────────────────
// Sin `probar` solo busca el programa y mira su version, que no gasta cupo. Con `probar`, una
// pregunta de una palabra por el mismo camino que el director. Ver `director/agy.ts`.
ipcMain.handle('antigravity-comprobar', async (event, params?: { probar?: boolean; modelo?: string }) => {
  try {
    requireCipherWindow(event);
    const { comprobarAgy } = await import('./director/agy');
    const { MODELOS_ANTIGRAVITY, DEFAULT_ANTIGRAVITY_MODEL } = await import('../shared/director-provider');
    const elegido = MODELOS_ANTIGRAVITY.find(m => m.id === params?.modelo)
      ?? MODELOS_ANTIGRAVITY.find(m => m.id === DEFAULT_ANTIGRAVITY_MODEL)!;
    const estado = await comprobarAgy({ modelo: elegido.id, nombreModelo: elegido.nombre, probar: params?.probar === true,
      registro: path.join(app.getPath('userData'), 'antigravity-llamadas.jsonl') });
    return { success: true, ...estado };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('nvidia-comprobar', async (event, params?: { probar?: boolean; modelo?: string }) => {
  try {
    requireCipherWindow(event); loadEnv(true);
    const { comprobarNvidia } = await import('./director/nvidia');
    const { MODELOS_NVIDIA, DEFAULT_NVIDIA_MODEL } = await import('../shared/director-provider');
    const elegido = MODELOS_NVIDIA.find(m => m.id === params?.modelo)
      ?? MODELOS_NVIDIA.find(m => m.id === DEFAULT_NVIDIA_MODEL)!;
    const estado = await comprobarNvidia({ modelo: elegido.id, nombreModelo: elegido.nombre, probar: params?.probar === true,
      registro: path.join(app.getPath('userData'), 'nvidia-llamadas.jsonl') });
    return { success: true, ...estado };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('director-state', async event => {
  try {
    requireCipherWindow(event); loadEnv();
    return { success: true, state: await siwc.getState(), deepseekConfigured: !!process.env.DEEPSEEK_API_KEY };
  } catch (error: any) { return siwcErrorResult(error); }
});
ipcMain.handle('director-connect', async (event, profileId?: string) => {
  try { requireCipherWindow(event); return { success: true, state: await siwc.signIn(profileId) }; }
  catch (error: any) { return { ...siwcErrorResult(error), state: await siwc.getState().catch(() => null) }; }
});
ipcMain.handle('director-cancel-login', async event => {
  try { requireCipherWindow(event); siwc.cancelSignIn(); return { success: true }; }
  catch (error: any) { return siwcErrorResult(error); }
});
ipcMain.handle('director-select-account', async (event, profileId: string) => {
  try { requireCipherWindow(event); return { success: true, state: await siwc.selectProfile(profileId) }; }
  catch (error: any) { return siwcErrorResult(error); }
});
ipcMain.handle('director-models', async (event, profileId?: string) => {
  try { requireCipherWindow(event); return { success: true, models: await siwc.listModels(profileId) }; }
  catch (error: any) { return siwcErrorResult(error); }
});
ipcMain.handle('get-visuals-readiness', async (event) => {
  try {
    requireCipherWindow(event);
    const directorState = await siwc.getState();
    return { success: true, readiness: await getVisualsReadiness({
      userDataPath: app.getPath('userData'),
      directorState,
    }) };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
/**
 * EL PASE DE STOCK, APARTE PARA PODER LANZARLO EN PARALELO. La espera de las consultas del
 * director (con su tope y su forma de cortarla) vive en `visuals/esperar-consultas.ts`.
 */
/**
 * LO QUE HACE EL PASE DE STOCK, DICHO EN LA PANTALLA **Y** EN LA CONSOLA.
 *
 * Estos mensajes solo iban a la pantalla. Desde fuera -- mirando ficheros -- lo unico que se ve es
 * que aparecen clips, y entre uno y otro pueden pasar minutos en los que el pase esta buscando y
 * descartando sin tocar el disco: una escena cuyas ocho miniaturas rechaza el verificador no deja
 * NI UN fichero.
 *
 * Esa ceguera costo tres diagnosticos equivocados en un mismo dia: dos veces "esta colgado"
 * cuando trabajaba, y una "esta descargando" cuando no. Con el segundo delante no vuelve a pasar.
 */
function avisadorDeStock(event: Electron.IpcMainInvokeEvent): (mensaje: string) => void {
  const arrancado = Date.now();
  return mensaje => {
    const seg = Math.round((Date.now() - arrancado) / 1000);
    console.log(`[stock +${String(seg).padStart(4)}s] ${mensaje}`);
    if (!event.sender.isDestroyed()) event.sender.send('visuals-progress', { stage: 'stock', message: mensaje });
  };
}

/**
 * EL VERIFICADOR CON EL QUE SE MIRA EL STOCK.
 *
 * La politica la eligio John el 22-10-2026 ("automatico con reserva"): si hay DEEPSEEK_API_KEY,
 * el stock verifica con DeepSeek -- MEDIDO: 4-6 s por lote de 8 miniaturas y cero errores en la
 * prueba de flujo, frente a 21-168 s y 401 intermitentes de Gemini con las cuentas degradadas --
 * y el proveedor con el que se dirigio el proyecto queda de RESERVA: un fallo definitivo de
 * DeepSeek (sin saldo, clave rechazada) lo aparta la pasada entera; un bache manda solo esa
 * llamada a la reserva. Sin DEEPSEEK_API_KEY todo sigue como siempre: verifica el proveedor del
 * director, para que un video no mezcle criterios.
 *
 * Antes este bloque vivia COPIADO en `pasarStock` y en `local-mix-build`; ahora es uno.
 */
async function verificadorParaStock(estadoProyecto: any, avisar: (m: string) => void): Promise<((i: any) => Promise<any>) | undefined> {
  const modelo = typeof estadoProyecto.directorModelId === 'string' ? estadoProyecto.directorModelId : '';
  // El proveedor del director, el comportamiento de siempre. `hablar` va apagado cuando esto solo
  // es la reserva: sus avisos de "falta tal clave; se omite" serian mentira con DeepSeek delante.
  const delDirector = async (hablar?: (m: string) => void): Promise<((i: any) => Promise<any>) | undefined> => {
    if (estadoProyecto.directorProviderId === 'anthropic' || estadoProyecto.directorProviderId === 'gemini') {
      const conClaude = estadoProyecto.directorProviderId === 'anthropic';
      const clave = conClaude ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY';
      if (!process.env[clave]) { hablar?.('falta ' + clave + ', así que no se puede verificar el stock; se omite'); return undefined; }
      return conClaude
        ? (await import('./visuals/verificador-claude')).crearVerificadorClaude()
        : (await import('./visuals/verificador-gemini')).crearVerificadorGemini();
    }
    // ANTIGRAVITY SOLO DIRIGE: no tiene verificador de fotos que sirva de reserva. Las fotos las
    // miran DeepSeek o Jev, como siempre; si ninguno puede, se dice (no se cae a ChatGPT).
    if (estadoProyecto.directorProviderId === 'antigravity' || estadoProyecto.directorProviderId === 'nvidia') {
      hablar?.('con ' + (estadoProyecto.directorProviderId === 'nvidia' ? 'NVIDIA' : 'Antigravity') + ' dirigiendo, las fotos del stock las miran DeepSeek o Jev, y ninguno está disponible; se omite');
      return undefined;
    }
    const auth = await siwc.getState();
    const perfil = auth.activeProfileId;
    if (estadoProyecto.directorProviderId === 'chatgpt' && modelo && perfil &&
        auth.profiles.some((p: any) => p.id === perfil && p.connected && p.planUsageEnabled))
      return (entrada: any) => siwc.verifyImages(perfil, modelo, entrada, new AbortController().signal);
    hablar?.('sin una cuenta ChatGPT activa y el modelo con el que se dirigió el proyecto no se puede verificar el stock; se omite');
    return undefined;
  };

  // EL TITULAR LO ELIGE EL PROYECTO, no la presencia de una clave. Antes el unico camino era "si
  // hay DEEPSEEK_API_KEY, mira DeepSeek", sin ningun sitio donde cambiarlo. Lo demas -- la prueba
  // de admision, la reserva y lo que pasa si se cae -- sigue exactamente igual para los dos.
  const elegido = normalizarVerificadorFotos(estadoProyecto.verificadorFotosId);
  // LA CLAVE DE JEV SALE DEL ALMACEN CIFRADO, no del `.env`: es la misma que ya usa `JevClient`
  // para elegir plantilla, guardada por `scripts/set-jev-key.ps1`. Pedir una copia en texto plano
  // en el `.env` seria un segundo sitio del que fiarse y una segunda forma de desincronizarse.
  const claveJev = await jevKeyStore.readForRequest().catch(() => null);
  const crearJev = async () => (await import('./visuals/verificador-jev')).crearVerificadorJev({ avisar, apiKey: claveJev ?? undefined });
  const titular = elegido === 'jev'
    ? { nombre: 'Jev', hay: !!claveJev, falta: 'la clave de Jev (guárdala con scripts/set-jev-key.ps1)', crear: crearJev }
    : { nombre: 'DeepSeek', hay: !!process.env.DEEPSEEK_API_KEY, falta: 'DEEPSEEK_API_KEY en el .env',
        crear: async () => (await import('./visuals/verificador-deepseek')).crearVerificadorDeepseek({ avisar }) };

  if (titular.hay) {
    try {
      let principal = await titular.crear();
      let nombreTitular = titular.nombre;
      try {
        await comprobarVerificacion(principal);          // la prueba inicial, como a cualquier otro
      } catch (errTit: any) {
        if (elegido === 'jev' && process.env.DEEPSEEK_API_KEY) {
          avisar('stock: Jev falló (' + String(errTit?.message || errTit).slice(0, 90) + '); cambio automático a DeepSeek.');
          principal = await (await import('./visuals/verificador-deepseek')).crearVerificadorDeepseek({ avisar });
          nombreTitular = 'DeepSeek';
          await comprobarVerificacion(principal);
        } else {
          throw errTit;
        }
      }
      // "Los dos" es MEDIR, no cambiar: decide DeepSeek, que es lo de siempre, y Jev solo se anota.
      // Si Jev no esta o no pasa su prueba, se sigue con DeepSeek solo y el video sale igual.
      // SE ANOTA SIEMPRE, no solo en "los dos". Con un verificador solo, Cipher no guardaba ni un
      // token: a la pregunta "¿cuanto costo este video?" no habia forma de contestar mas que
      // estimando. `verificadorLosDos` sin sombra se comporta como el titular a secas y escribe
      // igual su linea, asi que anotar no cuesta nada y no haberlo hecho si costaba.
      const carpetaMedicion = typeof estadoProyecto.projectPath === 'string' ? estadoProyecto.projectPath : undefined;
      let sombra: Awaited<ReturnType<typeof crearJev>> | undefined;
      if (elegido === 'ambos' && claveJev) {
        try {
          sombra = await crearJev();
          await comprobarVerificacion(sombra);
          avisar('stock: miran los dos y decide DeepSeek; lo de cada uno se anota en medicion-verificadores.jsonl');
        } catch (e: any) {
          sombra = undefined;
          avisar('stock: Jev no puede acompañar la medición (' + String(e?.message || e).slice(0, 120) + '); mira DeepSeek solo');
        }
      } else if (elegido === 'ambos') {
        avisar('stock: falta la clave de Jev, así que no hay con quién comparar; mira DeepSeek solo. Se guarda con scripts/set-jev-key.ps1');
      }
      principal = (await import('./visuals/verificador-los-dos')).verificadorLosDos({
        decide: principal, sombra, nombreDecide: sombra ? 'deepseek' : nombreTitular.toLowerCase(),
        nombreSombra: 'jev', carpeta: carpetaMedicion, avisar });
      const reserva = await delDirector().catch(() => undefined);
      const nombreReserva = estadoProyecto.directorProviderId === 'anthropic' ? 'Claude'
        : estadoProyecto.directorProviderId === 'chatgpt' ? 'ChatGPT' : 'Gemini';
      avisar('stock: verifica ' + nombreTitular + (reserva ? ' (reserva: ' + nombreReserva + ')' : ''));
      return (await import('./visuals/verificador-con-reserva')).verificadorConReserva({
        principal, reserva, avisar, nombrePrincipal: nombreTitular, nombreReserva });
    } catch (error: any) {
      // Caido ANTES de empezar (sin saldo, sin red): se dice y se sigue como siempre.
      avisar('stock: ' + titular.nombre + ' no está disponible (' + String(error?.message || error).slice(0, 120) + '); se sigue con el proveedor del director');
    }
  } else {
    avisar('stock: falta ' + titular.falta + ', así que ' + titular.nombre + ' no puede mirar las fotos; se sigue con el proveedor del director');
  }
  const candidato = await delDirector(avisar);
  if (!candidato) return undefined;
  await comprobarVerificacion(candidato);
  return candidato;
}

async function pasarStock(projectPath: string, mix: any, avisar: (m: string) => void) {
  // EL STOCK SOLO SE USA SI SE PUEDE VERIFICAR MIRANDOLO. La eleccion del verificador (DeepSeek
  // con reserva, o el proveedor del director) vive en `verificadorParaStock`.
  let verificar: ((i: any) => Promise<any>) | undefined;
  try {
    const estadoProyecto = JSON.parse(await fs.promises.readFile(path.join(projectPath, 'project-state.json'), 'utf8'));
    verificar = await verificadorParaStock(estadoProyecto, avisar);
  } catch (error: any) {
    avisar('la verificación visual no está disponible (' + String(error?.message || error).slice(0, 160) + '); se omite el stock');
  }
  // La ruta de ffmpeg sale de la biblioteca de Visuales, que la tiene verificada en su informe.
  // Con ella, cada clip se mira en TRES FOTOGRAMAS del tramo que se va a montar.
  const ffmpegStock = await (async () => {
    try { return (await (await import('./visuals/demo')).resolveLibrary(app.getPath('userData'))).ffmpegPath; }
    catch { return undefined; }
  })();
  const prep = await prepararStockParaMezcla(projectPath, mix, avisar, verificar, ffmpegStock);
  if (prep.omitido) console.log('[stock] omitido: ' + prep.omitido);
  return prep;
}

ipcMain.handle('stock-prepare', async (event, params) => {
  try {
    requireCipherWindow(event);
    requireBuildProject(event.sender, params.projectPath);
    loadEnv();
    const avisar = avisadorDeStock(event);
    const comenzado = Date.now();
    // LO IMPOSIBLE SE RECHAZA AQUI, antes de esperar nada: ver `visuals/validar-mezcla.ts`.
    {
      const st = JSON.parse(await fs.promises.readFile(path.join(params.projectPath, 'project-state.json'), 'utf8'));
      const motivo = (await import('./visuals/validar-mezcla')).validarMezcla(st, params.mix);
      if (motivo) { avisar('stock: mezcla rechazada: ' + motivo); return { success: false, error: motivo }; }
    }
    // El tope cubre el del director con margen (antes eran 8 min y el director puede tardar mas
    // LEGITIMAMENTE: visto en vivo "[stock +480s] ... se omite" con el director aun trabajando).
    const { esperarConsultas, ESPERA_CONSULTAS_MS } = await import('./visuals/esperar-consultas');
    if (!await esperarConsultas(params.projectPath, ESPERA_CONSULTAS_MS, avisar)) {
      avisar('stock: el director no dejó consultas a tiempo; se omite');
      return { success: true, clips: [], omitido: 'sin consultas del director' };
    }
    const prep = await pasarStock(params.projectPath, params.mix, avisar);
    return { success: true, clips: prep.clips, pendientes: prep.pendientes, omitido: prep.omitido,
      durationMs: Date.now() - comenzado };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});

ipcMain.handle('motion-prepare', async (event, params) => {
  try {
    requireCipherWindow(event);
    requireBuildProject(event.sender, params.projectPath);
    loadEnv();
    const avisar = avisadorDeStock(event);
    const comenzado = Date.now();
    // EL ESTILO DE MOTION (objetos, mapa o auto). Sin el, objetos: el camino de siempre no
    // cambia. Ver `visuals/motion-mapa.ts` y docs/MOTION-MAPA.md.
    const { estiloDeMotion, noEsVertical } = await import('./visuals/motion-mapa');
    const estilo = estiloDeMotion(params?.motionEstilo);
    let horizontal = false;
    // LO IMPOSIBLE SE RECHAZA AQUI, igual que con el stock: ver `visuals/validar-mezcla.ts`.
    {
      const st = JSON.parse(await fs.promises.readFile(path.join(params.projectPath, 'project-state.json'), 'utf8'));
      horizontal = noEsVertical(st?.aspectRatio);
      const motivo = (await import('./visuals/validar-mezcla')).validarMezcla(st, params.mix, process.env, { motionEstilo: estilo });
      if (motivo) { avisar('motion: mezcla rechazada: ' + motivo); return { success: false, error: motivo }; }
    }
    // ── EL ACTA NO VIVE EN LA CARPETA DEL PROYECTO ────────────────────────────────────────
    //
    // `orchestrator.ts` la escribe en `visuals-library/test-projects/direccion-<fecha>-<id>/`,
    // una carpeta nueva por pasada, y devuelve esa ruta en `projectPath` de su resultado. Este
    // handler la construia con la carpeta del PROYECTO, asi que el fichero nunca estaba: el
    // director terminaba bien y Motion informaba de "sin acta del director". Quien lanza manda
    // la carpeta en `actaDir`; sin ella se mira la del proyecto, que es lo que habia.
    const carpetaActa = String(params?.actaDir || params.projectPath);
    const acta = path.join(carpetaActa, 'visuals-attempt.json');
    // Motion lee el ACTA del director, asi que espera lo mismo que el stock espera a sus
    // consultas: sin acta no hay ni titulares ni rotulos que poner.
    //
    // SI EL ACTA YA ESTA, NO SE ESPERA. `esperarConsultas` vigila las CONSULTAS DE STOCK en el
    // estado, que es otra cosa: un acta sin consultas -- porque el director no propuso ninguna
    // busqueda -- dejaba a Motion veinte minutos mirando un fichero que no le incumbe, con su
    // propia acta ya escrita al lado.
    if (!fs.existsSync(acta)) {
      const { esperarConsultas, ESPERA_CONSULTAS_MS } = await import('./visuals/esperar-consultas');
      if (!await esperarConsultas(params.projectPath, ESPERA_CONSULTAS_MS, avisar) && !fs.existsSync(acta)) {
        avisar('motion: el director no dejó acta a tiempo; se omite');
        return { success: true, clips: [], omitido: 'sin acta del director' };
      }
    }
    const opcionesMotion = {
      motionDir: String(process.env.MOTION_DIR || ''),
      acta,
      destino: path.join(params.projectPath, 'motion'),
      buscar: !!params.buscar,
      // SIEMPRE SE MIRAN. Buscar cuesta dinero y se pide a proposito; mirar cuesta una llamada
      // barata por tanda y es lo que separa una foto que viene a cuento de una que solo comparte
      // una palabra con la frase. Las otras dos fuentes ya lo hacian.
      mirar: true,
      python: process.env.MOTION_PYTHON || 'python',
      alProgreso: avisar,
    };
    if (estilo === 'objetos') {
      const { prepararMotion } = await import('./visuals/motion');
      const clips = await prepararMotion(opcionesMotion);
      return { success: true, clips, durationMs: Date.now() - comenzado };
    }
    // MAPA O AUTO: un pase por proyecto (F12); un segundo clic se rechaza en vez de lanzar otro.
    const M = await import('./visuals/motion-mapa');
    if (!M.tomarTurno(params.projectPath)) {
      avisar('motion: ya hay una pasada de Motion con mapa en este proyecto');
      return { success: false, error: 'ya hay una pasada de Motion con mapa en este proyecto' };
    }
    try {
      const clips = await M.prepararMotionConEstilo({
        estilo, horizontal, motion: opcionesMotion,
        mapaDir: String(process.env.MAPA_DIR || ''),
        estado: path.join(params.projectPath, 'project-state.json'),
        claveDeepSeek: process.env.DEEPSEEK_API_KEY,
        motionPaquete: process.env.MAPA_MOTION_PAQUETE || undefined,
        node: process.env.MAPA_NODE || 'node',
      });
      return { success: true, clips, durationMs: Date.now() - comenzado };
    } finally { M.soltarTurno(params.projectPath); }
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});

// El renderer espera al director ANTES que al stock: cuando sabe que termino sin dejar
// consultas, corta la espera del stock aqui en vez de dejarla agotar su tope entero.
ipcMain.handle('stock-desistir', async (event, params) => {
  try {
    requireCipherWindow(event);
    (await import('./visuals/esperar-consultas')).desistirDeConsultas(String(params?.projectPath || ''));
    return { success: true };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});

ipcMain.handle('local-mix-build', async (event, params) => {
  try {
    requireCipherWindow(event);
    requireBuildProject(event.sender, params.projectPath);
    loadEnv();
    // LO IMPOSIBLE SE RECHAZA AL ARRANCAR, no a los veinte minutos: ver `visuals/validar-mezcla.ts`.
    {
      const st = JSON.parse(await fs.promises.readFile(path.join(params.projectPath, 'project-state.json'), 'utf8'));
      const motivo = (await import('./visuals/validar-mezcla')).validarMezcla(st, params.mix);
      if (motivo) return { success: false, error: motivo };
    }
    // EL STOCK SE TRAE ANTES DE MEZCLAR. `buildLocalMix` solo reutiliza lo que ya este en el
    // timeline en el segundo exacto -- "Never invokes a network stock provider", y eso no se
    // toca --, asi que sin este pase la cuota de stock se quedaba vacia en un proyecto recien
    // dirigido. Si falla, la mezcla sigue adelante con lo que haya: es un complemento.
    try {
      // EL STOCK SOLO SE USA SI SE PUEDE VERIFICAR MIRANDOLO. El verificador sale de la cuenta ChatGPT activa y del
      // modelo con el que se dirigio el proyecto; sin cuenta, modelo con vision o con la prueba inicial fallida, no
      // hay stock (la cuota la reparte el planificador entre las otras fuentes) y se dice por que.
      const avisar = avisadorDeStock(event);
      // La eleccion del verificador (DeepSeek con reserva, o el proveedor del director) vive en
      // `verificadorParaStock`: antes este bloque estaba copiado aqui y en `pasarStock`.
      let verificar: ((i: any) => Promise<any>) | undefined;
      try {
        const estadoProyecto = JSON.parse(await fs.promises.readFile(path.join(params.projectPath, 'project-state.json'), 'utf8'));
        verificar = await verificadorParaStock(estadoProyecto, avisar);
      } catch (error: any) {
        avisar('la verificación visual no está disponible (' + String(error?.message || error).slice(0, 160) + '); se omite el stock');
      }
      // LA RUTA DE FFMPEG SALE DE LA BIBLIOTECA DE VISUALES, que es la que la tiene verificada en
      // su informe de instalación. Con ella, cada clip de stock se mira en tres fotogramas DEL
      // TRAMO que se va a montar, no solo en la portada del proveedor. Si no se puede resolver, esa
      // comprobación se salta y vale lo que aprobó la miniatura.
      const ffmpegStock = await (async () => {
        try { return (await (await import('./visuals/demo')).resolveLibrary(app.getPath('userData'))).ffmpegPath; }
        catch { return undefined; }
      })();
      const prep = await prepararStockParaMezcla(params.projectPath, params.mix, avisar, verificar, ffmpegStock);
      if (prep.omitido) console.log('[local-mix-build] stock omitido: ' + prep.omitido);
    } catch (error: any) {
      console.warn('[local-mix-build] el pase de stock fallo, se mezcla sin el: ' + String(error?.message || error));
    }
    // «Vídeos cortos»: el texto del cierre, para montarlo con su propio reparto (ver `mix-tramos.ts`).
    return await buildLocalMix(params.projectPath, params.mix,
      { cierre: typeof params.cierre === 'string' && params.cierre.trim() ? params.cierre : undefined });
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
// ─── DETECTIVE CON STOCK (20-11-2026, docs/ESTILO-DETECTIVE.md): un plano del Detective encima de cada clip de stock ───
// Solo el proyecto abierto en esta ventana, como el montaje. Va DESPUÉS del montaje y no lo toca: devuelve capas.
ipcMain.handle('stock-detective-preparar', async (event, params: { projectPath: string; actaDir?: string }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    loadEnv();
    const S = await import('./visuals/stock-detective');
    const r = await S.prepararStockDetective({ projectPath: params.projectPath, actaDir: params.actaDir, avisar: (m) => {
      void writeDebugLog('[STOCK-DETECTIVE] ' + m);
      try { event.sender.send('stock-detective-progreso', m) } catch (e) { /* ventana cerrada */ }
    } });
    await writeDebugLog('[STOCK-DETECTIVE] ' + (r.ok ? 'hecho: ' : 'AVISO: ') + r.motivo);
    return { success: r.ok, error: r.ok ? undefined : r.motivo, motivo: r.motivo,
      capas: r.manifiesto?.capas || [], credito: r.manifiesto?.credito || '' };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
// ─── PEGATINAS (fase 5 de docs/ESTILO-VIDEOS-CORTOS.md): imágenes recortadas encima de los clips del original ───
// Solo el proyecto abierto en esta ventana, como el montaje. Se preparan DESPUÉS del montaje.
ipcMain.handle('pegatinas-preparar', async (event, params: { projectPath: string }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    loadEnv();
    const P = await import('./visuals/pegatinas');
    const r = await P.prepararPegatinas({ projectPath: params.projectPath, avisar: (m) => {
      void writeDebugLog('[PEGATINAS] ' + m);
      try { event.sender.send('pegatinas-progreso', m) } catch (e) { /* ventana cerrada */ }
    } });
    if (r.manifiesto) await writeDebugLog(`[PEGATINAS] ${r.motivo} · ${r.manifiesto.coste.segundos} s · DeepSeek ${r.manifiesto.coste.deepseekTokens} + flash ${r.manifiesto.coste.flashTokens} tokens · ${r.manifiesto.coste.busquedasWeb} búsquedas web` +
      (r.manifiesto.sinImagen.length ? ' · sin imagen: ' + r.manifiesto.sinImagen.map(s => s.sceneId + ' (' + s.motivo + ')').join(', ') : ''));
    return { success: r.ok, error: r.ok ? undefined : r.motivo, motivo: r.motivo, manifiesto: r.manifiesto };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('pegatinas-leer', async (event, params: { projectPath: string }) => {
  try {
    requireCipherWindow(event);
    return { success: true, manifiesto: await (await import('./visuals/pegatinas')).leerPegatinas(String(params?.projectPath || '')) };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('pegatinas-activar', async (event, params: { projectPath: string; activo: boolean }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    return { success: true, manifiesto: await (await import('./visuals/pegatinas')).activarPegatinas(params.projectPath, params.activo === true) };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
// ─── DETECTIVE GRÁFICOS (28-11-2026): elementos gráficos encima del montaje (`detective/elementos/graficos.py`) ───
ipcMain.handle('detective-graficos-preparar', async (event, params: { projectPath: string; pct: number; instrucciones?: string; director?: 'claude' | 'reglas' }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    loadEnv();
    const DG = await import('./visuals/detective-graficos');
    const r = await DG.prepararDetectiveGraficos({
      projectPath: params.projectPath,
      pct: Number(params.pct) || 0,
      instrucciones: params.instrucciones,
      director: params.director,
      avisar: (m) => {
        void writeDebugLog('[DETECTIVE-GRAFICOS] ' + m);
        try { event.sender.send('detective-graficos-progreso', m); } catch (e) { /* ventana cerrada */ }
      },
    });
    await writeDebugLog('[DETECTIVE-GRAFICOS] ' + (r.ok ? 'hecho: ' : 'AVISO: ') + r.motivo);
    return { success: r.ok, error: r.ok ? undefined : r.motivo, motivo: r.motivo, manifiesto: r.manifiesto, catalogo: DG.leerCatalogoDetectiveGraficos() };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('detective-graficos-leer', async (event, params: { projectPath: string }) => {
  try {
    requireCipherWindow(event);
    const DG = await import('./visuals/detective-graficos');
    return {
      success: true,
      manifiesto: await DG.leerDetectiveGraficos(String(params?.projectPath || '')),
      catalogo: DG.leerCatalogoDetectiveGraficos(),
    };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('detective-graficos-redibujar', async (event, params: { projectPath: string; manifiesto?: any; soloIds?: string[] }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    const DG = await import('./visuals/detective-graficos');
    const r = await DG.redibujarDetectiveGraficos({
      projectPath: params.projectPath,
      manifiesto: params.manifiesto,
      soloIds: Array.isArray(params.soloIds) ? params.soloIds : undefined,
      avisar: (m) => {
        void writeDebugLog('[DETECTIVE-GRAFICOS] ' + m);
        try { event.sender.send('detective-graficos-progreso', m); } catch (e) { /* ventana cerrada */ }
      },
    });
    return { success: r.ok, error: r.ok ? undefined : r.motivo, motivo: r.motivo, manifiesto: r.manifiesto };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('detective-graficos-instruir', async (event, params: { projectPath: string; instrucciones: string; manifiesto?: any }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    const DG = await import('./visuals/detective-graficos');
    const r = await DG.instruirDetectiveGraficos({
      projectPath: params.projectPath,
      instrucciones: String(params.instrucciones || ''),
      manifiesto: params.manifiesto,
      avisar: (m) => {
        void writeDebugLog('[DETECTIVE-GRAFICOS] ' + m);
        try { event.sender.send('detective-graficos-progreso', m); } catch (e) { /* ventana cerrada */ }
      },
    });
    await writeDebugLog('[DETECTIVE-GRAFICOS] instruir: ' + (r.ok ? 'hecho: ' : 'AVISO: ') + r.motivo);
    return { success: r.ok, error: r.ok ? undefined : r.motivo, motivo: r.motivo, manifiesto: r.manifiesto };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
// Guarda los elementos Detective en el proyecto donde se pidieron aunque John ya haya abierto otro (no se pierden).
ipcMain.handle('detective-graficos-guardar-en-proyecto', async (event, params: { projectPath: string; versionId?: string; clips: any[] }) => {
  try {
    requireCipherWindow(event);
    const ruta = path.join(String(params.projectPath || ''), 'project-state.json');
    if (!params.projectPath || !fs.existsSync(ruta)) return { success: false, error: 'No existe el proyecto.' };
    const estado = JSON.parse(await fs.promises.readFile(ruta, 'utf8'));
    const clips = Array.isArray(params.clips) ? params.clips : [];
    const conGraficos = (lista: any[]) => [...(Array.isArray(lista) ? lista : []).filter((c: any) => c?.type !== 'graphic'), ...clips];
    estado.timelineVideoClips = conGraficos(estado.timelineVideoClips);
    if (Array.isArray(estado.timelineVersions)) {
      estado.timelineVersions = estado.timelineVersions.map((v: any) =>
        v?.id === (params.versionId || estado.activeVersionId) ? { ...v, timelineVideoClips: conGraficos(v.timelineVideoClips) } : v);
    }
    const tmp = ruta + '.' + Date.now() + '.tmp';
    await fs.promises.writeFile(tmp, JSON.stringify(estado), 'utf8');
    await fs.promises.rename(tmp, ruta);
    await writeDebugLog('[DETECTIVE-GRAFICOS] guardado en proyecto no activo: ' + params.projectPath + ' (' + clips.length + ' elementos)');
    return { success: true };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('detective-graficos-agregar', async (event, params: { projectPath: string; instrucciones: string; pct?: number; manifiesto?: any }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    const DG = await import('./visuals/detective-graficos');
    const r = await DG.agregarDetectiveGraficos({
      projectPath: params.projectPath,
      instrucciones: String(params.instrucciones || ''),
      pct: typeof params.pct === 'number' ? params.pct : undefined,
      manifiesto: params.manifiesto,
      avisar: (m) => {
        void writeDebugLog('[DETECTIVE-GRAFICOS] ' + m);
        try { event.sender.send('detective-graficos-progreso', m); } catch (e) { /* ventana cerrada */ }
      },
    });
    await writeDebugLog('[DETECTIVE-GRAFICOS] agregar: ' + (r.ok ? 'hecho: ' : 'AVISO: ') + r.motivo);
    return { success: r.ok, error: r.ok ? undefined : r.motivo, motivo: r.motivo, manifiesto: r.manifiesto };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
// ─── EDITOR IA POR INSTRUCCIONES (Módulo A): src/main/editor-ia.ts ───
ipcMain.handle('editor-ia-ejecutar', async (event, params: import('./editor-ia').SolicitudEditorIA) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    const EIA = await import('./editor-ia');
    const r = await EIA.ejecutarEditorIA({ ...params, userDataPath: app.getPath('userData') });
    await writeDebugLog(`[EDITOR-IA] ${r.motorUsado}: ${r.success ? `${r.acciones.length} acciones` : 'ERROR: ' + r.error}`);
    return r;
  } catch (error: any) {
    return { success: false, respuesta: '', acciones: [], motorUsado: '', error: String(error?.message || error) };
  }
});
ipcMain.handle('editor-ia-elegir-archivos', async (event, params?: { projectPath?: string; vertical?: boolean }) => {
  try {
    requireCipherWindow(event);
    const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const res = await dialog.showOpenDialog(win as any, {
      title: 'Adjuntar clips o imágenes para el Editor IA',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Vídeos e imágenes', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'png', 'jpg', 'jpeg', 'webp'] },
        { name: 'Vídeos', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v'] },
        { name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] },
      ],
    });
    if (res.canceled || !res.filePaths.length) return { success: true, archivos: [] };
    const EIA = await import('./editor-ia');
    const archivos = await EIA.inspeccionarAdjuntosEditorIA(res.filePaths, params?.projectPath, Boolean(params?.vertical));
    return { success: true, archivos };
  } catch (error: any) {
    return { success: false, archivos: [], error: String(error?.message || error) };
  }
});
ipcMain.handle('editor-ia-inspeccionar-archivos', async (event, params: { rutas: string[]; projectPath?: string; vertical?: boolean }) => {
  try {
    requireCipherWindow(event);
    const EIA = await import('./editor-ia');
    const archivos = await EIA.inspeccionarAdjuntosEditorIA(params?.rutas || [], params?.projectPath, Boolean(params?.vertical));
    return { success: true, archivos };
  } catch (error: any) {
    return { success: false, archivos: [], error: String(error?.message || error) };
  }
});
// ─── IMÁGENES IA REALISTAS (NVIDIA FLUX.1-schnell): src/main/visuals/imagenes-ia.ts ───
ipcMain.handle('imagenes-ia-preparar', async (event, params: { projectPath: string; pct: number; clips?: any[]; vertical?: boolean; proveedor?: string; modelo?: string }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    loadEnv();
    const IA = await import('./visuals/imagenes-ia');
    const r = await IA.prepararImagenesIaParaProyecto({
      projectPath: params.projectPath,
      pct: params.pct,
      clips: params.clips,
      vertical: params.vertical,
      proveedor: params.proveedor,
      modelo: params.modelo,
      avisar: (m) => {
        void writeDebugLog('[IMAGENES-IA] ' + m);
        try { event.sender.send('imagenes-ia-progreso', m); } catch { /* ventana cerrada */ }
      },
    });
    await writeDebugLog('[IMAGENES-IA] ' + (r.ok ? 'hecho: ' : 'AVISO: ') + r.motivo);
    return { success: r.ok, motivo: r.motivo, generadas: r.generadas, error: r.ok ? undefined : r.motivo };
  } catch (error: any) {
    return { success: false, generadas: [], error: String(error?.message || error) };
  }
});
// ─── SONIDOS EN PREVIEW Y EDICIÓN POR SEGUNDO: src/main/sonidos-export.ts ───
ipcMain.handle('sonidos-preparar-preview', async (event, params: { projectPath: string; clips: any[]; assignedTransitions?: Record<string, string> | null; conMusica?: boolean }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    const SE = await import('./sonidos-export');
    const r = await SE.prepararPreviewSonidos(params);
    return { success: r.ok, rutaPreview: r.rutaPreview, cantidad: r.cantidad, cama: r.cama, motivo: r.motivo, error: r.ok ? undefined : r.motivo };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
ipcMain.handle('sonidos-aplicar-cambios', async (event, params: { projectPath: string; cambios: import('./sonidos-export').CambioSonidoPersonalizado; clips: any[]; assignedTransitions?: Record<string, string> | null; conMusica?: boolean }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    const SE = await import('./sonidos-export');
    const r = await SE.aplicarCambiosSonidos(params);
    await writeDebugLog('[SONIDOS] cambios aplicados: ' + r.motivo);
    return { success: r.ok, rutaPreview: r.rutaPreview, cantidad: r.cantidad, cama: r.cama, motivo: r.motivo, error: r.ok ? undefined : r.motivo };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
// ─── MÓDULO D: PARCHE DE VOZ POR TRAMO: src/main/parche-voz.ts ───
ipcMain.handle('voz-parchear-tramo', async (event, params: import('./parche-voz').SolicitudParcheVoz) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    loadEnv();
    const PV = await import('./parche-voz');
    const r = await PV.parchearTramoDeVoz(params);
    await writeDebugLog(`[PARCHE-VOZ] ${r.success ? `OK ${r.tA}s–${r.tB}s` : 'ERROR: ' + r.error}`);
    return r;
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
// ─── MOMENTOS CLAVE DE YOUTUBE (Fase 2): src/main/momentos-clave.ts ───
ipcMain.handle('momentos-analizar', async (event, params: { url: string; minSegundos?: number; maxSegundos?: number; cantidad?: number; proveedor?: string; modelo?: string }) => {
  try {
    requireCipherWindow(event);
    loadEnv();
    const MC = await import('./momentos-clave');
    const r = await MC.analizarMomentosYoutube({
      url: String(params?.url || ''),
      userData: app.getPath('userData'),
      minSegundos: params?.minSegundos,
      maxSegundos: params?.maxSegundos,
      cantidad: params?.cantidad,
      proveedor: params?.proveedor,
      modelo: params?.modelo,
      avisar: (m) => { try { event.sender.send('momentos-progreso', m); } catch { /* ventana cerrada */ } },
    });
    await writeDebugLog(`[MOMENTOS] analizar ${r.success ? `OK (${r.momentos?.length ?? 0} momentos)` : 'ERROR: ' + r.error}`);
    return r;
  } catch (error: any) {
    return { success: false, url: String(params?.url || ''), error: String(error?.message || error) };
  }
});
ipcMain.handle('momentos-descargar', async (event, params: { url: string; inicio: number; fin: number; titulo?: string; motivo?: string; transcripcion?: string; verificar?: string[] }) => {
  try {
    requireCipherWindow(event);
    loadEnv();
    const MC = await import('./momentos-clave');
    const r = await MC.descargarTramoMomento({
      url: String(params?.url || ''),
      inicio: Number(params?.inicio),
      fin: Number(params?.fin),
      titulo: params?.titulo,
      motivo: params?.motivo,
      transcripcion: params?.transcripcion,
      verificar: params?.verificar,
      userData: app.getPath('userData'),
      avisar: (m) => { try { event.sender.send('momentos-progreso', m); } catch { /* ventana cerrada */ } },
    });
    await writeDebugLog(`[MOMENTOS] descargar ${r.success ? `OK ${r.item?.nombre}` : 'ERROR: ' + r.error}`);
    return r;
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
ipcMain.handle('momentos-listar', async (event) => {
  try {
    requireCipherWindow(event);
    const MC = await import('./momentos-clave');
    const items = MC.listarMomentosDescargados(app.getPath('userData'));
    return { success: true, items };
  } catch (error: any) {
    return { success: false, items: [], error: String(error?.message || error) };
  }
});
ipcMain.handle('momentos-generar-guion-critico', async (event, params: { titulo: string; transcripcion: string; duracionFragmento: number; instruccionUsuario?: string; investigar?: boolean; proveedor?: string; modelo?: string }) => {
  try {
    requireCipherWindow(event);
    loadEnv();
    const MC = await import('./momentos-clave');
    const r = await MC.generarGuionCriticoMomento({
      titulo: String(params?.titulo || ''),
      transcripcion: String(params?.transcripcion || ''),
      duracionFragmento: Number(params?.duracionFragmento) || 60,
      instruccionUsuario: params?.instruccionUsuario,
      investigar: params?.investigar !== false,
      proveedor: params?.proveedor,
      modelo: params?.modelo,
      avisar: (m) => { try { event.sender.send('momentos-progreso', m); } catch { /* ventana cerrada */ } },
    });
    await writeDebugLog(`[MOMENTOS] guion-critico ${r.success ? `OK (${r.datosInvestigados ?? 0} datos)` : 'ERROR: ' + r.error}`);
    return r;
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
ipcMain.handle('momentos-ensamblar-comentario', async (event, params: { projectPath: string; rutaGanchoAudio: string; rutaClipVideo: string; rutaCierreAudio: string; espejo?: boolean }) => {
  try {
    requireCipherWindow(event);
    requireBuildProject(event.sender, params.projectPath);
    const MC = await import('./momentos-clave');
    const r = await MC.ensamblarAudioComentarioCritico(params);
    await writeDebugLog(`[MOMENTOS] ensamblar ${r.success ? `OK ${r.durTotal}s` : 'ERROR: ' + r.error}`);
    return r;
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
ipcMain.handle('momentos-editar-clip', async (event, params: Omit<import('./momentos-clave').OpcionesEditarClipMomento, 'userData'>) => {
  try {
    requireCipherWindow(event);
    const MC = await import('./momentos-clave');
    const r = await MC.editarClipMomento({
      ...params,
      userData: app.getPath('userData'),
    });
    await writeDebugLog(`[MOMENTOS] editar-clip ${r.success ? `OK ${r.item?.nombre}` : 'ERROR: ' + r.error}`);
    return r;
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
ipcMain.handle('momentos-elegir-local', async (event) => {
  try {
    requireCipherWindow(event);
    const win = BrowserWindow.fromWebContents(event.sender);
    const opts = {
      title: 'Elegir vídeo corto (TikTok, Instagram, Facebook o MP4)',
      properties: ['openFile' as const],
      filters: [{ name: 'Vídeos', extensions: ['mp4', 'mov', 'mkv', 'webm', 'm4v'] }],
    };
    const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    if (r.canceled || !r.filePaths?.length) return { success: false, canceled: true };
    return { success: true, ruta: r.filePaths[0] };
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
ipcMain.handle('momentos-importar-corto', async (event, params: { url?: string; rutaLocal?: string; usarWhisper?: boolean; recortarRelleno?: boolean }) => {
  try {
    requireCipherWindow(event);
    loadEnv();
    const MC = await import('./momentos-clave');
    const r = await MC.importarVideoCortoConWhisper({
      url: params?.url,
      rutaLocal: params?.rutaLocal,
      userData: app.getPath('userData'),
      usarWhisper: Boolean(params?.usarWhisper),
      recortarRelleno: params?.recortarRelleno !== false,
      transcribir: params?.usarWhisper
        ? async (rutaAudio: string) => {
            const rw = await transcribirConWhisper(rutaAudio, { wordTimestamps: false });
            if (!rw.ok) return { ok: false, error: rw.error || 'Error en Whisper' };
            if (!rw.datos) return { ok: false, error: 'Whisper no devolvió datos.' };
            const segs = Array.isArray(rw.datos.segments)
              ? rw.datos.segments.map((s: any) => ({
                  start: Number(s.start) || 0,
                  end: Number(s.end) || 0,
                  text: String(s.text || '').trim(),
                }))
              : [];
            return { ok: true, segmentos: segs, texto: String(rw.datos.text || '').trim() };
          }
        : undefined,
      avisar: (m) => { try { event.sender.send('momentos-progreso', m); } catch { /* ventana cerrada */ } },
    });
    await writeDebugLog(`[MOMENTOS] importar-corto ${r.success ? `OK ${r.item?.nombre}` : 'ERROR: ' + r.error}`);
    return r;
  } catch (error: any) {
    return { success: false, error: String(error?.message || error) };
  }
});
// ─── ESTILO DETECTIVE (docs/ESTILO-DETECTIVE.md): el vídeo entero lo hace el motor de Python de `detective/` ───
// Solo el proyecto abierto en esta ventana, como el montaje. Va DESPUÉS de la voz: usa sus palabras con tiempo.
ipcMain.handle('detective-crear', async (event, params: { projectPath: string; vozPath: string; segmentos: any[]; guion: string; vertical?: boolean }) => {
  try {
    requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath);
    loadEnv();
    const D = await import('./visuals/detective');
    const comenzado = Date.now();
    const r = await D.crearDetective({
      projectPath: params.projectPath, vozPath: String(params.vozPath || ''),
      segmentos: Array.isArray(params.segmentos) ? params.segmentos : [], guion: String(params.guion || ''),
      vertical: params.vertical === true,
      avisar: (m) => { try { event.sender.send('detective-progreso', m) } catch (e) { /* ventana cerrada */ } },
    });
    await writeDebugLog(`[DETECTIVE] ${r.ok ? 'hecho' : 'FALLO'} (${params.vertical === true ? 'vertical' : 'horizontal'}) en ${Math.round((Date.now() - comenzado) / 1000)} s — ${r.motivo}` +
      (r.resultado ? ` · ${r.resultado.piezas} piezas, ${r.resultado.sin_material.length} sin material, fotos de prensa: ${r.resultado.fotos_de_prensa.join(', ') || 'ninguna'}` : ''));
    return { success: r.ok, error: r.ok ? undefined : r.motivo, resultado: r.resultado };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('detective-cancelar', async (event) => {
  try {
    requireCipherWindow(event);
    return { success: (await import('./visuals/detective')).cancelarDetective() };
  } catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
// ─── SEGUIR TRAS UN APAGÓN: «Crear con IA» y el montaje cortado (ver `crear-ia-guardado.ts`) ───
// Solo el proyecto abierto en esta ventana: el mismo candado que el montaje.
ipcMain.handle('crear-ia-guardar', async (event, params: { projectPath: string; estado: any }) => {
  try { requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath); await guardarCrear(params.projectPath, params.estado); return { success: true }; }
  catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('crear-ia-leer', async (event, params: { projectPath: string }) => {
  try { requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath); return { success: true, estado: await leerCrear(params.projectPath) }; }
  catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('crear-ia-cerrar', async (event, params: { projectPath: string; como: 'descartado' | 'listo' }) => {
  try { requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath); await cerrarCrear(params.projectPath, params.como === 'listo' ? 'listo' : 'descartado'); return { success: true }; }
  catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('montaje-cortado', async (event, params: { projectPath: string }) => {
  try { requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath); return { success: true, cortado: await montajeCortado(params.projectPath) }; }
  catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('montaje-cortado-descartar', async (event, params: { projectPath: string; id: string }) => {
  try { requireCipherWindow(event); requireBuildProject(event.sender, params.projectPath); await descartarMontajeCortado(params.projectPath, params.id); return { success: true }; }
  catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
// ─── APARTADO PUBLICAR · Facebook ─────────────────────────────────────────────────
// Los cuatro canales devuelven EstadoPublicar, que por su tipo NO puede llevar tokens: el
// Page Access Token se queda en el almacén cifrado y no cruza nunca al renderer. Y los
// cuatro pasan por requireCipherWindow, porque manejan un secreto.
function errorPublicarResult(error: any) {
  const codigo = error instanceof ErrorPublicar ? error.codigo : 'RESPUESTA_RARA';
  const mensaje = error instanceof Error ? error.message : 'No se pudo completar la operación de Publicar.';
  // Todo fallo deja huella. Antes solo se registraba el éxito, y un envío que no salía no
  // dejaba ni una línea: imposible de diagnosticar sin estar delante de la pantalla.
  console.error('[publicar] FALLO ' + codigo + ': ' + mensaje);
  if (!(error instanceof ErrorPublicar) && error instanceof Error && error.stack) {
    console.error('[publicar] ' + error.stack.split('\n').slice(0, 4).join(' | '));
  }
  return {
    success: false,
    codigo,
    reconectar: error instanceof ErrorPublicar ? error.reconectar : false,
    error: mensaje,
  };
}
ipcMain.handle('publicar-estado', async event => {
  try { requireCipherWindow(event); return { success: true, estado: await estadoDePublicar(paginasPublicar) }; }
  catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('publicar-conectar', async (event, params: { userToken?: string }) => {
  try { requireCipherWindow(event); return { success: true, estado: await conectarPublicar(paginasPublicar, String(params?.userToken ?? '')) }; }
  catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('publicar-activa', async (event, params: { idPagina?: string }) => {
  try { requireCipherWindow(event); return { success: true, estado: await elegirActivaPublicar(paginasPublicar, String(params?.idPagina ?? '')) }; }
  catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('publicar-desconectar', async event => {
  try { requireCipherWindow(event); return { success: true, estado: await desconectarPublicar(paginasPublicar) }; }
  catch (error: any) { return errorPublicarResult(error); }
});
// Elegir la imagen con el diálogo de Windows. Devuelve solo la ruta y el tamaño: los bytes
// los lee el proceso principal en el momento de enviar, no se pasean por la pantalla.
ipcMain.handle('publicar-elegir-imagen', async event => {
  try {
    requireCipherWindow(event);
    // El diálogo se abre donde Noticias deja las piezas de Tendencias, que es de donde John
    // saca las imágenes. Si esa carpeta no existe, se abre donde toque por defecto.
    const piezasDeTendencias = path.join(RAIZ_NOTICIAS_POR_DEFECTO, 'salida', 'piezas');
    const elegido = await dialogoAbrir(event.sender, {
      title: 'Elegir las imágenes que se van a publicar',
      properties: ['openFile', 'multiSelections'],
      defaultPath: fs.existsSync(piezasDeTendencias) ? piezasDeTendencias : undefined,
      filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'] }],
    });
    return await medirElegidos(elegido);
  } catch (error: any) { return errorPublicarResult(error); }
});
// Lo programado NO lo guarda CIPHER: se le pregunta a Facebook cada vez que abres la pestaña.
// Dos listas acabarían diciendo cosas distintas; con una sola, la de Facebook, no hay duda.
ipcMain.handle('publicar-programadas', async event => {
  try {
    requireCipherWindow(event);
    return { success: true, ...(await programadasDeTodas(paginasPublicar)) };
  } catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('publicar-cancelar', async (event, params: { idPagina?: string; idPost?: string }) => {
  try {
    requireCipherWindow(event);
    await cancelarDePagina(paginasPublicar, String(params?.idPagina ?? ''), String(params?.idPost ?? ''));
    return { success: true };
  } catch (error: any) { return errorPublicarResult(error); }
});
// La cola sobrevive al cierre de la app: se guarda en la carpeta de datos de usuario y se
// recupera al abrir el apartado. Sin esto, preparar veinte piezas y cerrar CIPHER las perdía.
ipcMain.handle('publicar-cola-leer', async event => {
  try {
    requireCipherWindow(event);
    return { success: true, ...(await leerCola(app.getPath('userData'))) };
  } catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('publicar-cola-guardar', async (event, params: { cola?: ColaGuardada }) => {
  try {
    requireCipherWindow(event);
    if (!params?.cola) throw new ErrorPublicar('RESPUESTA_RARA', 'No llegó ninguna cola que guardar.');
    await guardarCola(app.getPath('userData'), params.cola);
    return { success: true };
  } catch (error: any) { return errorPublicarResult(error); }
});
// Las piezas que John marcó como «Listas para subir» en Tendencias, con su texto ya armado.
ipcMain.handle('publicar-piezas-listas', async event => {
  try {
    requireCipherWindow(event);
    return { success: true, ...piezasListasDeTendencias(app.getPath('userData')) };
  } catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('publicar-imagen', async (event, params: { idPagina?: string; ruta?: string; mensaje?: string; programarParaMs?: number | null; clave?: string }) => {
  try {
    requireCipherWindow(event);
    const resultado = await publicarImagenEnPagina(paginasPublicar, {
      idPagina: String(params?.idPagina ?? ''),
      ruta: String(params?.ruta ?? ''),
      mensaje: typeof params?.mensaje === 'string' ? params.mensaje : '',
      programarParaMs: typeof params?.programarParaMs === 'number' ? params.programarParaMs : null,
    });
    // Si venía de Tendencias, queda marcada como subida: así el contador se mueve solo y no
    // se vuelve a publicar la misma por despiste. Que esto falle NO tumba la publicación —
    // el post ya salió — pero se registra, que no es lo mismo que callarlo.
    if (typeof params?.clave === 'string' && params.clave) {
      try {
        votarTendencias(app.getPath('userData'), params.clave, 'subida');
      } catch (e: any) {
        console.error('[publicar] el post salió pero no se pudo marcar "' + params.clave +
          '" como subida en Tendencias: ' + String(e?.message || e));
      }
    }
    return { success: true, resultado };
  } catch (error: any) { return errorPublicarResult(error); }
});
// El mismo tope que usa Meta en su subida masiva. No es capricho: una tanda mayor tarda
// tanto que la probabilidad de que algo se tuerza a mitad se vuelve alta.
const MAXIMO_EN_TANDA = 50

/** Pasa lo que devuelve el diálogo a una lista medida, descartando lo que ya no esté. */
async function medirElegidos(elegido: Electron.OpenDialogReturnValue) {
  if (elegido.canceled || !elegido.filePaths.length) return { success: true, cancelado: true, archivos: [] }
  const rutas = elegido.filePaths.slice(0, MAXIMO_EN_TANDA)
  const archivos: Array<{ ruta: string; nombre: string; bytes: number }> = []
  for (const ruta of rutas) {
    const datos = await fs.promises.stat(ruta).catch(() => null)
    if (datos && datos.isFile() && datos.size > 0) {
      archivos.push({ ruta, nombre: path.basename(ruta), bytes: datos.size })
    }
  }
  return {
    success: true,
    cancelado: false,
    archivos,
    // Si el usuario marcó más de 50, se le dice cuántos quedaron fuera en vez de recortar
    // en silencio y que luego no le cuadren las cuentas.
    sobrantes: Math.max(0, elegido.filePaths.length - rutas.length),
  }
}

// ─── El título sale del propio vídeo ──────────────────────────────────────────────
// Se cortan los primeros segundos de audio y SOLO eso va a Whisper. Transcribir el vídeo
// entero para quedarse con una frase sería tirar minutos de procesador, y además es lo que
// permite que esto corra mientras CIPHER está montando otro vídeo sin pelearse con él.
const SEGUNDOS_PARA_TITULO = 15
const LARGO_MAXIMO_TITULO = 90

function primeraFrase(texto: string): string {
  const limpio = (texto || '').replace(/\s+/g, ' ').trim()
  if (!limpio) return ''
  const corte = limpio.search(/[.!?](\s|$)/)
  let frase = corte > 0 ? limpio.slice(0, corte + 1) : limpio
  if (frase.length > LARGO_MAXIMO_TITULO) {
    // Se recorta por palabra entera: un título cortado a mitad de palabra queda feo y encima
    // se publica así, que es peor.
    const recorte = frase.slice(0, LARGO_MAXIMO_TITULO)
    const espacio = recorte.lastIndexOf(' ')
    frase = (espacio > 20 ? recorte.slice(0, espacio) : recorte).trim() + '…'
  }
  return frase
}

ipcMain.handle('publicar-titulo-del-video', async (event, params: { ruta?: string }) => {
  const ruta = String(params?.ruta ?? '')
  let audio = ''
  try {
    requireCipherWindow(event)
    if (!ruta || !fs.existsSync(ruta)) throw new ErrorPublicar('ARCHIVO', 'No encuentro ese vídeo en el disco.')

    const dir = path.join(app.getPath('temp'), 'cipher-publicar')
    await fs.promises.mkdir(dir, { recursive: true })
    audio = path.join(dir, 'titulo-' + randomUUID() + '.m4a')

    const cmd = 'ffmpeg -y -i "' + ruta.replace(/"/g, '\\"') + '" -t ' + SEGUNDOS_PARA_TITULO +
      ' -vn -c:a aac -b:a 96k "' + audio.replace(/"/g, '\\"') + '"'
    await new Promise<void>((resolve, reject) => {
      exec(cmd, { maxBuffer: 1024 * 1024 * 10 }, err => (err ? reject(err) : resolve()))
    })

    const r = await transcribirConWhisper(audio)
    if (!r.ok) throw new ErrorPublicar('ARCHIVO', 'Whisper no pudo con ese audio: ' + r.error)

    const texto = typeof r.datos?.text === 'string'
      ? r.datos.text
      : Array.isArray(r.datos?.segments) ? r.datos.segments.map((s: any) => s?.text || '').join(' ') : ''
    const titulo = primeraFrase(texto)
    if (!titulo) {
      throw new ErrorPublicar('ARCHIVO',
        'No se entendió ninguna frase en los primeros ' + SEGUNDOS_PARA_TITULO + ' segundos. ¿Lleva voz?')
    }

    console.log('[publicar] título sacado del audio: "' + titulo + '"')
    return { success: true, titulo }
  } catch (error: any) {
    return errorPublicarResult(error)
  } finally {
    if (audio) { try { await fs.promises.rm(audio, { force: true }) } catch (e) { /* ya no existe */ } }
  }
})
// Una miniatura para la fila: un fotograma del segundo 1, pequeño. Es solo para que John
// reconozca el vídeo de un vistazo en una lista de cuarenta; no se envía a Facebook.
ipcMain.handle('publicar-miniatura-video', async (event, params: { ruta?: string }) => {
  try {
    requireCipherWindow(event)
    const ruta = String(params?.ruta ?? '')
    if (!ruta || !fs.existsSync(ruta)) throw new ErrorPublicar('ARCHIVO', 'No encuentro ese vídeo en el disco.')

    const dir = path.join(app.getPath('temp'), 'cipher-publicar', 'miniaturas')
    await fs.promises.mkdir(dir, { recursive: true })
    // Nombre determinista: el mismo vídeo reutiliza su miniatura en vez de generar una nueva
    // cada vez que se vuelve a elegir la carpeta.
    const huella = createHash('sha256').update(ruta).digest('hex').slice(0, 16)
    const destino = path.join(dir, huella + '.jpg')

    if (!fs.existsSync(destino)) {
      const cmd = 'ffmpeg -y -ss 1 -i "' + ruta.replace(/"/g, '\\"') +
        '" -frames:v 1 -vf "scale=200:-1" -q:v 4 "' + destino.replace(/"/g, '\\"') + '"'
      await new Promise<void>((resolve, reject) => {
        exec(cmd, { maxBuffer: 1024 * 1024 * 10 }, err => (err ? reject(err) : resolve()))
      })
    }
    if (!fs.existsSync(destino)) throw new ErrorPublicar('ARCHIVO', 'No se pudo sacar un fotograma del vídeo.')
    return { success: true, miniatura: destino }
  } catch (error: any) { return errorPublicarResult(error) }
});
ipcMain.handle('publicar-elegir-video', async event => {
  try {
    requireCipherWindow(event);
    const elegido = await dialogoAbrir(event.sender, {
      title: 'Elegir los vídeos que se van a publicar',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Vídeos', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi'] }],
    });
    return await medirElegidos(elegido);
  } catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('publicar-video', async (event, params: { idPagina?: string; ruta?: string; titulo?: string; descripcion?: string; programarParaMs?: number | null }) => {
  try {
    requireCipherWindow(event);
    const resultado = await publicarVideoEnPagina(paginasPublicar, {
      idPagina: String(params?.idPagina ?? ''),
      ruta: String(params?.ruta ?? ''),
      titulo: typeof params?.titulo === 'string' ? params.titulo : '',
      descripcion: typeof params?.descripcion === 'string' ? params.descripcion : '',
      programarParaMs: typeof params?.programarParaMs === 'number' ? params.programarParaMs : null,
    }, progreso => {
      // La barra de la pantalla se mueve con esto. Si la ventana ya no está, se deja caer:
      // la subida sigue su curso igualmente.
      // A la ventana que pidió publicar (antes, a «la ventana»).
      if (!event.sender.isDestroyed()) event.sender.send('publicar-progreso', progreso);
    });
    return { success: true, resultado };
  } catch (error: any) { return errorPublicarResult(error); }
});
// ─── APARTADO PUBLICAR · YouTube ─────────────────────────────────────
// Misma regla que en los de Facebook: todo devuelve EstadoYoutube, que por su tipo no puede
// llevar el secreto de la app ni el permiso permanente de un canal. Y todos pasan por
// requireCipherWindow, porque manejan secretos.
ipcMain.handle('youtube-estado', async event => {
  try { requireCipherWindow(event); return { success: true, estado: await estadoDeYoutube(canalesYoutube) }; }
  catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('youtube-credenciales', async (event, params: { clientId?: string; clientSecret?: string }) => {
  try {
    requireCipherWindow(event);
    const estado = await guardarCredencialesYoutube(canalesYoutube,
      String(params?.clientId ?? ''), String(params?.clientSecret ?? ''));
    return { success: true, estado };
  } catch (error: any) { return errorPublicarResult(error); }
});
// Abre la pantalla de Google en el navegador del sistema y espera la vuelta en un servidor
// local de un solo uso. El navegador es el del sistema a propósito: una ventana de Electron
// para iniciar sesión es justo lo que Google rechaza, y además así la sesión de Google del
// usuario no pasa por dentro de CIPHER.
ipcMain.handle('youtube-conectar', async event => {
  try {
    requireCipherWindow(event);
    const estado = await conectarCanalYoutube(canalesYoutube, url => shell.openExternal(url));
    return { success: true, estado };
  } catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('youtube-conectar-cancelar', async event => {
  try { requireCipherWindow(event); cancelarConexionYoutube(); return { success: true }; }
  catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('youtube-activo', async (event, params: { idCanal?: string }) => {
  try { requireCipherWindow(event); return { success: true, estado: await elegirCanalYoutube(canalesYoutube, String(params?.idCanal ?? '')) }; }
  catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('youtube-quitar', async (event, params: { idCanal?: string }) => {
  try { requireCipherWindow(event); return { success: true, estado: await quitarCanalYoutube(canalesYoutube, String(params?.idCanal ?? '')) }; }
  catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('youtube-desconectar', async event => {
  try { requireCipherWindow(event); return { success: true, estado: await desconectarYoutube(canalesYoutube) }; }
  catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('youtube-video', async (event, params: { idCanal?: string; ruta?: string; titulo?: string; descripcion?: string; programarParaMs?: number | null; paraNinos?: boolean }) => {
  try {
    requireCipherWindow(event);
    const resultado = await subirVideoACanal(canalesYoutube, {
      idCanal: String(params?.idCanal ?? ''),
      ruta: String(params?.ruta ?? ''),
      titulo: typeof params?.titulo === 'string' ? params.titulo : '',
      descripcion: typeof params?.descripcion === 'string' ? params.descripcion : '',
      programarParaMs: typeof params?.programarParaMs === 'number' ? params.programarParaMs : null,
      paraNinos: params?.paraNinos === true,
    }, progreso => {
      if (!event.sender.isDestroyed()) event.sender.send('youtube-progreso', progreso);
    });
    return { success: true, resultado };
  } catch (error: any) { return errorPublicarResult(error); }
});
ipcMain.handle('visuals-run-demo', async event => {
  try {
    requireCipherWindow(event);
    return await runVisualsDemo(app.getPath('userData'), progress => {
      if (!event.sender.isDestroyed()) event.sender.send('visuals-progress', progress);
    });
  } catch (error: any) {
    return { success: false, simulated: true, code: 'VISUALS_DEMO_FAILED', error: String(error?.message || error) };
  }
});
ipcMain.handle('visuals-demo-state', async event => {
  try { requireCipherWindow(event); return { success: true, data: await getVisualsDemoState(app.getPath('userData')) }; }
  catch (error: any) { return { success: false, error: String(error?.message || error) }; }
});
ipcMain.handle('visuals-demo-edit-text', async (event, params: { sceneId?: string; text?: string }) => {
  try {
    requireCipherWindow(event);
    if (typeof params?.sceneId !== 'string' || params.sceneId.length > 100 ||
        typeof params?.text !== 'string' || params.text.length > 120)
      throw new Error('El cambio debe incluir el ID de clip y un texto de hasta 120 caracteres.');
    return { ...await editVisualsDemoText(app.getPath('userData'), params.sceneId, params.text) };
  } catch (error: any) { return { success: false, code: error?.code || 'VISUALS_EDIT_FAILED', error: String(error?.message || error) }; }
});
ipcMain.handle('visuals-run-automatic', async (event, params: { providerId?: string; modelId?: string; soloConsultas?: boolean }) => {
  try {
    requireCipherWindow(event);
    const providerId = params?.providerId === 'chatgpt' ? 'chatgpt'
      : params?.providerId === 'anthropic' ? 'anthropic'
      : params?.providerId === 'gemini' ? 'gemini'
      : params?.providerId === 'antigravity' ? 'antigravity'
      : params?.providerId === 'nvidia' ? 'nvidia' : 'deepseek';
    return await directVisualsFromProject({
      userDataPath: app.getPath('userData'), sourceProjectPath: proyectoDe(event.sender),
      providerId, modelId: typeof params?.modelId === 'string' ? params.modelId : '', siwc, jev,
      // La misma clave que ya usa Jev para elegir plantilla: ver `claveJev` en el orquestador.
      claveJev: await jevKeyStore.readForRequest().catch(() => null),
      // Un montaje 100% stock solo necesita las consultas del director; renderizar visuales que
      // nadie va a usar costaria minutos y llamadas al modelo para tirarlas despues.
      soloConsultas: params?.soloConsultas === true,
      onProgress: progress => {
        // Tambien por consola, por lo mismo que el stock: desde fuera solo se ven clips aparecer.
        console.log(`[visuales ${progress.stage}] ${progress.message}`);
        if (!event.sender.isDestroyed()) event.sender.send('visuals-progress', progress);
      },
    });
  } catch (error: any) {
    return { success: false, simulated: false, code: 'VISUALS_DIRECTOR_FAILED', error: String(error?.message || error) };
  }
});
ipcMain.handle('director-disconnect', async (event, profileId?: string) => {
  try { requireCipherWindow(event); return { success: true, ...(await siwc.disconnect(profileId)) }; }
  catch (error: any) { return siwcErrorResult(error); }
});
ipcMain.handle('generate-timeline-assets', async (event, params) => {
  try {
    requireCipherWindow(event);
    requireBuildProject(event.sender, params.projectPath);
    if (params.audioStartSeconds !== 0) throw new Error('El audio principal debe empezar en cero.');
    const providerId = params.director?.providerId;
    const modelId = params.director?.modelId;
    let selectedDirector: ReturnType<typeof createSceneDirector>;
    if (providerId === 'deepseek') {
      loadEnv(true);
      if (modelId !== DEFAULT_DEEPSEEK_MODEL) throw new Error('El modelo de DeepSeek seleccionado no está disponible.');
      selectedDirector = createSceneDirector(deepseekDirector);
    } else if (providerId === 'nvidia') {
      loadEnv(true);
      const { nvidiaDirector } = await import('./director/nvidia');
      selectedDirector = createSceneDirector(nvidiaDirector({ modelo: modelId }));
    } else if (providerId === 'chatgpt') {
      const profileId = params.director?.profileId;
      if (typeof profileId !== 'string' || !profileId || typeof modelId !== 'string' || !modelId)
        throw new SiwcError('MODEL_UNAVAILABLE', 'Selecciona una cuenta y un modelo de ChatGPT disponibles.');
      const catalog = await siwc.listModels(profileId);
      if (!catalog.some(item => item.slug === modelId))
        throw new SiwcError('MODEL_UNAVAILABLE', 'El modelo guardado ya no está disponible para esta cuenta. Elige otro.');
      selectedDirector = createSceneDirector(chatGPTDirector(siwc, profileId, modelId));
    } else {
      throw new SiwcError('MODEL_UNAVAILABLE', 'Este proveedor todavía no está conectado.');
    }
    return await buildRunner.run({ projectPath: params.projectPath, scriptText: params.scriptText,
      audioPath: params.audioPath, audioDuration: params.audioDuration, videoPath: params.videoPath || '',
      weights: params.weights, aspectRatio: params.aspectRatio,
      segments: params.newAudioSegments, originalAudio: params.originalAudio },
       params.mode === 'continue' ? 'continue' : params.mode === 'plan-only' ? 'plan-only' :
         params.mode === 'scene-only' ? 'scene-only' : 'new', params.expectedPlanId || null, progress => {
        if (!event.sender.isDestroyed() && proyectoDe(event.sender) === params.projectPath)
          event.sender.send('generation-progress', { ...progress, requestId: params.requestId });
      }, selectedDirector, { providerId, requestedModelId: modelId,
        visualProviderId: providerId === 'chatgpt' ? 'chatgpt' : 'manual',
        visualModelId: modelId,
        evaluateVisual: providerId === 'chatgpt'
          ? (visualInput, signal) => siwc.reviewStockVisual(params.director!.profileId!, modelId!, visualInput, signal)
           : undefined },
       { expectedRevision: params.expectedPlanRevision, targetSceneId: params.targetSceneId });
  } catch (e: any) { return { success: false, code: e?.code || 'BUILD_ERROR', error: e.message }; }
});

ipcMain.handle('regenerate-graphics', async (_event, params: any) => {
  const { clips, graphicsPercent } = params;
  const logMessage = async (msg: string) => {
    console.log(msg);
    await writeDebugLog(msg);
  };
  try {
    await logMessage('[regenerate-graphics] Iniciando...');
    loadEnv(true);
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) return { success: false, error: 'No se configuró DEEPSEEK_API_KEY en el archivo .env' };

    const totalClips = clips.length;
    let audioSegs = params.audioSegments || [];

    if (params.audioPath && params.audioPath.length > 0) {
      try {
        await logMessage('[REGEN] Re-transcribiendo audio con word_timestamps...');
        const resultado = await transcribirConWhisper(
          params.audioPath, { wordTimestamps: true });

        if (resultado.ok && resultado.datos &&
            Array.isArray(resultado.datos.segments)) {
          audioSegs = resultado.datos.segments.map((seg: any) => ({
            start: seg.start,
            end: seg.end,
            text: seg.text,
            words: (seg.words || []).map((w: any) => ({
              word: w.word,
              start: w.start,
              end: w.end
            }))
          }));
          await logMessage('[REGEN] Re-transcripcion exitosa: ' +
            audioSegs.length + ' segmentos con word_timestamps');
        } else if (!resultado.ok) {
          // Antes este fallo era mudo del todo: se seguia con los segmentos viejos y nadie
          // se enteraba de que la re-transcripcion no habia ocurrido.
          await logMessage('[REGEN] Re-transcripcion fallida: ' + resultado.error);
        }
      } catch (err: any) {
        await logMessage('[REGEN] Error re-transcribiendo: ' + err.message);
      }
    }
    const totalPhrases = audioSegs.length > 0 ? audioSegs.length : totalClips;
    const targetGraphicsCount = Math.min(
      totalPhrases,
      Math.round((graphicsPercent / 100) * totalPhrases)
    );
    console.log('[DEBUG_REGEN] clips.length:', clips.length,
      'audioSegs.length:', audioSegs.length,
      'graphicsPercent:', graphicsPercent,
      'primer clip phraseIdx:', clips[0]?.phraseIdx,
      'targetGraphicsCount:', targetGraphicsCount);
    console.log(`[regenerate-graphics] Clips totales: ${totalClips}, Gráficos a generar: ${targetGraphicsCount}`);

    let generatedClips = clips.map((c: any) => ({ ...c }));
    const clipsRef = generatedClips;

    if (targetGraphicsCount <= 0) {
      return { success: true, clips: generatedClips };
    }

    // Usar audioSegments para contexto de frases
    const stopWords = ['el','la','los','las','un','una','de','del','al','en','y','a','que','se','es','por','con','su','sus','lo','le','les','me','te','nos','para','como','pero','mas','más','si','no','ya'];
    
    // Procesar en secciones para distribucion uniforme
    const allPhrases: any[] = [];
    const sectionSize = Math.ceil(audioSegs.length / targetGraphicsCount);
    
    for (let s = 0; s < targetGraphicsCount; s++) {
      const sStart = s * sectionSize;
      const sEnd = Math.min(sStart + sectionSize, audioSegs.length);
      if (sStart >= audioSegs.length) break;
      const sectionSegs = audioSegs.slice(sStart, sEnd);
      
      const sectionFragmentos = sectionSegs.map((seg: any, idx: number) => {
        const phraseNum = sStart + idx + 1;
        const duration = (seg.end - seg.start).toFixed(2);
        const wordsStr = seg.words && seg.words.length > 0
          ? seg.words.slice(0, 5).map((w: any) => {
              const rel = Math.max(0, parseFloat((w.start - seg.start).toFixed(2)));
              return w.word.trim() + '=' + rel + 's';
            }).join(', ')
          : '';
        return '[Frase ' + phraseNum + '] "' + seg.text + '" (dur:' + duration + 
          's' + (wordsStr ? ', palabras:' + wordsStr : '') + ')';
      }).join('\n');

      const sectionPrompt = 'Eres un motion designer.\nElige EXACTAMENTE 1 frase de esta seccion para un grafico impactante.\n' +
        'TIPO A si hay datos: contador, barra_horizontal, flecha_crecimiento, barras_comparativas, ranking_top3, lista_numerada, pasos_proceso.\n' +
        'TIPO B si no hay datos: decorativo_emoji con emoji especifico y label, o frase_clave con texto impactante.\n' +
        'graphicStart: timestamp de la palabra clave (relativo al inicio de la frase). graphicEnd = graphicStart + 2.0\n' +
        'Responde SOLO JSON.\nFRASES:\n' + sectionFragmentos + '\n' +
        'FORMATO: {"phrases":[{"phraseIndex":' + (sStart+1) + ',"graphic":{"type":"decorativo_emoji","value":null,"label":"Concepto","unit":"","emoji":"🔥","extra":null,"graphicStart":0.5,"graphicEnd":2.5}},{"phraseIndex":' + (sStart+2) + ',"graphic":null}]}';

      try {
        const dsResp = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: 'deepseek-v4-pro',
            messages: [
              { role: 'system', content: 'Responde UNICAMENTE con JSON valido.' },
              { role: 'user', content: sectionPrompt }
            ],
            temperature: 0.3,
            max_tokens: 8000,
            thinking: { type: 'disabled' }
          })
        });
        if (dsResp.ok) {
          const dsData = (await dsResp.json()) as any;
          let content = (dsData?.choices?.[0]?.message?.content || '').trim();
          if (content.includes('{')) content = content.substring(content.indexOf('{'), content.lastIndexOf('}')+1);
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed.phrases)) {
            allPhrases.push(...parsed.phrases);
          }
        } else {
          const errBody = await dsResp.text().catch(() => '');
          await logMessage('[REGEN] DeepSeek HTTP ' + dsResp.status + ': ' + errBody.slice(0, 300));
        }
      } catch (err: any) {
        await logMessage('[REGEN] Error seccion ' + s + ': ' + err.message);
      }
    }

    if (allPhrases.length > 0) {
      const parsed = { phrases: allPhrases };
      if (Array.isArray(parsed.phrases)) {
        // Limitar al numero exacto pedido
        let gCount = 0;
        const limitedPhrases = parsed.phrases.map((p: any) => {
          if (p.graphic !== null && p.graphic !== undefined) {
            gCount++;
            if (gCount > targetGraphicsCount) return { ...p, graphic: null };
          }
          return p;
        });
        
        // Asignar graficos a clips usando phraseIdx
        limitedPhrases.forEach((p: any) => {
          if (!p.graphic) return;
          const phraseIdx = p.phraseIndex - 1;
          const seg = audioSegs[phraseIdx];
          
          // Calcular graphicStart con word_timestamps
          let graphicStart = p.graphic.graphicStart || 0.3;
          if (seg && seg.words && seg.words.length > 0) {
            const segStart = seg.start || 0;
            const keyWord = seg.words.find((w: any) => {
                const clean = w.word.trim().toLowerCase().replace(/[^a-záéíóúñ]/g, '');
                return clean.length > 2 && !stopWords.includes(clean);
              });
            if (keyWord) {
              const relative = Math.max(0, parseFloat((keyWord.start - segStart).toFixed(2)));
              const phraseDuration = seg.end - seg.start;
              graphicStart = Math.min(relative, phraseDuration * 0.7);
            }
          }
          
          const absoluteStart = seg ? seg.start + graphicStart : graphicStart;
          const durSec = Math.min(2.0, (p.graphic.graphicEnd || graphicStart + 2) - (p.graphic.graphicStart || 0));
          
          // Encontrar clips de esta frase por phraseIdx
          const phraseClips = clipsRef.filter((c: any) => c.phraseIdx === phraseIdx);
          const targetClip = phraseClips[0] || clipsRef.find((c: any) => {
            const clipStart = c.startSeconds || 0;
            return seg && clipStart >= seg.start - 0.5 && clipStart <= seg.end;
          });
          
          if (targetClip) {
            targetClip.graphicData = p.graphic;
            targetClip.graphicData.graphicStart = graphicStart;
            targetClip.graphicData.graphicEnd = graphicStart + durSec;
            targetClip.graphicAbsoluteStart = absoluteStart;
            targetClip.graphicDuration = durSec;
          }
        });
      }
    }
    return { success: true, clips: generatedClips };
  } catch (err: any) {
    console.error('Error en regenerate-graphics:', err);
    // Fallback: asignar gráficos simulados en base al porcentaje
    const targetGraphicsCount = Math.round((graphicsPercent / 100) * clips.length);
    const generatedClips = clips.map((c: any, idx: number) => {
      const copy = { ...c };
      if (idx < targetGraphicsCount) {
        copy.graphicData = {
          type: 'frase_clave',
          value: 'CLAVE ' + (idx + 1),
          label: 'Concepto clave'
        };
      }
      return copy;
    });
    return { success: true, clips: generatedClips };
  }
});

ipcMain.handle('generate-perfect-sync', async (event, {
  videoPath,
  transcriptSegments,
  syncWeights,
  aspectRatio,
  audioPath,
  iaStyle,
  activeProjectPath: projPath
}) => {
  const logMessage = async (msg: string) => {
    console.log(msg);
    await writeDebugLog(msg);
  };

  try {
    await logMessage('[generate-perfect-sync] Iniciando...');
    loadEnv(true);
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) return { success: false, error: 'No DEEPSEEK_API_KEY' };
    const pexelsApiKey = process.env.PEXELS_API_KEY;
    const falApiKey = process.env.FAL_KEY;
    if (falApiKey) process.env.FAL_KEY = falApiKey;

    if (!videoPath || !(await exists(videoPath))) {
      return { success: false, error: 'No se encontró el video: ' + videoPath };
    }

    const duracionTotal = await getVideoDuration(videoPath);
    await logMessage('[FASE 1] Duración total: ' + duracionTotal + 's');

    const stockWeight = syncWeights[1] ?? 35;
    const iaWeight = syncWeights[2] ?? 25;
    const segs = transcriptSegments || [];
    const BATCH_SIZE = 25;

    let totalVisualClipsCount = 0;
    segs.forEach((seg: any) => {
      const dur = seg.end - seg.start;
      totalVisualClipsCount += dur > 4.0 ? Math.ceil(dur / 3.0) : 1;
    });

    let targetStockClips = Math.round((stockWeight / 100) * totalVisualClipsCount);
    let targetIaClips = Math.round((iaWeight / 100) * totalVisualClipsCount);
    if (targetStockClips + targetIaClips > totalVisualClipsCount) {
      const sum = targetStockClips + targetIaClips;
      targetStockClips = Math.floor((targetStockClips / sum) * totalVisualClipsCount);
      targetIaClips = totalVisualClipsCount - targetStockClips;
    }
    const targetVacioSlots = totalVisualClipsCount - targetStockClips - targetIaClips;

    await logMessage('[FASE 1] Total: ' + totalVisualClipsCount +
      ' Stock: ' + targetStockClips + ' IA: ' + targetIaClips +
      ' Vacíos: ' + targetVacioSlots);

    // FASE 2 — DeepSeek en lotes
    let phrasesDecision: any[] = [];

    for (let batchStart = 0; batchStart < segs.length; batchStart += BATCH_SIZE) {
      const batchEnd = Math.min(batchStart + BATCH_SIZE, segs.length);
      const batchSegs = segs.slice(batchStart, batchEnd);

      const batchVisualCount = batchSegs.reduce((acc: number, seg: any) => {
        const dur = seg.end - seg.start;
        return acc + (dur > 4.0 ? Math.ceil(dur / 3.0) : 1);
      }, 0);

      const batchStock = Math.round((targetStockClips / totalVisualClipsCount) * batchVisualCount);
      const batchIa = Math.round((targetIaClips / totalVisualClipsCount) * batchVisualCount);
      const batchVacio = batchVisualCount - batchStock - batchIa;

      const batchFragmentos = batchSegs.map((seg: any, idx: number) => {
        const phraseNum = batchStart + idx + 1;
        const dur = seg.end - seg.start;
        const count = dur > 4.0 ? Math.ceil(dur / 3.0) : 1;
        return '[Frase ' + phraseNum + '] "' + seg.text + '" (' +
          Number(seg.start).toFixed(1) + 's-' + Number(seg.end).toFixed(1) +
          's, ' + dur.toFixed(2) + 's). Requiere ' + count + ' sub-clip(s).';
      }).join('\n');

      const batchPrompt = 'Eres un editor de video experto.\n' +
        'El video original corre en v1. Los clips de stock e IA van en v2 como overlay.\n' +
        'Para cada frase decide si poner un clip encima del video original o dejarlo solo.\n' +
        'SOLO usa tipos: stock, ia, vacio.\n' +
        'vacio = se ve solo el video original sin overlay.\n' +
        'De ' + batchVisualCount + ' sub-clips asigna exactamente:\n' +
        '- ' + batchStock + ' de tipo stock\n' +
        '- ' + batchIa + ' de tipo ia\n' +
        '- ' + batchVacio + ' de tipo vacio\n' +
        'Para stock: keyword en inglés corta para Pexels.\n' +
        'Para ia: prompt descriptivo en inglés.\n' +
        'Para vacio: no necesita keyword ni prompt.\n' +
        'FRASES:\n' + batchFragmentos + '\n' +
        'Responde SOLO JSON:\n' +
        '{"phrases":[{"phraseIndex":1,"visualClips":[{"type":"stock","keyword":"example","duration":2.5}]}]}';

      event.sender.send('generation-progress', {
        index: batchStart,
        total: segs.length,
        paragraph: 'Analizando frases ' + (batchStart+1) + '-' + batchEnd + '...',
        type: 'DeepSeek'
      });

      try {
        await logMessage('[FASE 2] Lote ' + (Math.floor(batchStart/BATCH_SIZE)+1));
        const dsResp = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
          body: JSON.stringify({
            model: 'deepseek-v4-pro',
            messages: [
              { role: 'system', content: 'Responde UNICAMENTE con JSON valido.' },
              { role: 'user', content: batchPrompt }
            ],
            temperature: 0.2,
            max_tokens: 8000,
            thinking: { type: 'disabled' }
          })
        });
        if (dsResp.ok) {
          const dsData = (await dsResp.json()) as any;
          let content = (dsData?.choices?.[0]?.message?.content || '').trim();
          if (content.includes('{')) {
            content = content.substring(content.indexOf('{'), content.lastIndexOf('}')+1);
          }
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed.phrases)) {
            phrasesDecision.push(...parsed.phrases);
          }
        } else {
          const errBody = await dsResp.text().catch(() => '');
          await logMessage('[FASE 2] DeepSeek HTTP ' + dsResp.status + ': ' + errBody.slice(0, 300));
        }
      } catch (err: any) {
        await logMessage('[FASE 2] Error lote: ' + err.message);
      }
    }

    // Forzar porcentajes post-DeepSeek
    const allDecided: any[] = [];
    phrasesDecision.forEach((p: any) => {
      (p.visualClips || p.clips || []).forEach((vc: any) => allDecided.push(vc));
    });
    const currentVacio = allDecided.filter((c: any) => c.type === 'vacio').length;
    if (currentVacio < targetVacioSlots * 0.8) {
      const deficit = targetVacioSlots - currentVacio;
      const step = Math.floor(allDecided.length / (deficit + 1)) || 1;
      let converted = 0;
      phrasesDecision.forEach((p: any) => {
        (p.visualClips || p.clips || []).forEach((vc: any, idx: number) => {
          if (converted < deficit && vc.type === 'stock') {
            const gi = phrasesDecision.indexOf(p) * 3 + idx;
            if (gi % step === 0) { vc.type = 'vacio'; converted++; }
          }
        });
      });
      await logMessage('[POST-DS] Vacíos forzados: ' + converted);
    }

    // FASE 3 — Generar clips físicos para v2
    const outDir = projPath
      ? dirMat(projPath, 'pista-v2')
      : path.join(getBancoClipsPath(), 'sync-perfecta');
    if (!(await exists(outDir))) {
      await fs.promises.mkdir(outDir, { recursive: true });
    }

    const v2Clips: any[] = [];
    let globalClipIdx = 0;

    for (let phraseIdx = 0; phraseIdx < segs.length; phraseIdx++) {
      const seg = segs[phraseIdx];
      const phraseDuration = seg.end - seg.start;
      const phraseStart = seg.start;
      const numClips = phraseDuration > 4.0 ? Math.ceil(phraseDuration / 3.0) : 1;

      const match = phrasesDecision.find((p: any) =>
        p && (p.phraseIndex === phraseIdx + 1 || p.index === phraseIdx + 1));
      let visualClips = match?.visualClips || match?.clips;

      if (!Array.isArray(visualClips) || visualClips.length === 0) {
        visualClips = Array(numClips).fill(null).map(() => ({
          type: 'vacio', duration: phraseDuration / numClips
        }));
      }

      let clipOffset = 0;
      for (let ci = 0; ci < visualClips.length; ci++) {
        const vc = visualClips[ci];
        const clipStart = phraseStart + clipOffset;
        const clipDur = parseFloat((vc.duration || (phraseDuration / numClips)).toFixed(2));
        clipOffset += clipDur;

        if (vc.type === 'vacio' || vc.type === 'original') continue;

        const clipNum = ++globalClipIdx;
        event.sender.send('generation-progress', {
          index: clipNum,
          total: targetStockClips + targetIaClips,
          paragraph: 'Generando clip ' + clipNum + ' de ' + (targetStockClips + targetIaClips) + '...',
          type: vc.type === 'ia' ? 'IA' : 'Stock'
        });

        const clipName = 'sync_clip_' + clipNum + '.mp4';
        const clipPath = path.join(outDir, clipName);
        const escapedClip = clipPath.replace(/"/g, '\\"');
        let success = false;

        if (vc.type === 'ia') {
          try {
            let promptFinal = vc.prompt || 'cinematic video clip';
            if (iaStyle === 'cartoon') promptFinal += ', 3D cartoon Pixar style';
            else if (iaStyle === 'bw') promptFinal += ', black and white film noir';
            const result = await fal.subscribe('fal-ai/minimax/video-01', {
              input: { prompt: promptFinal }
            }) as any;
            const dlUrl = result?.video?.url || result?.data?.video?.url;
            if (!dlUrl) throw new Error('No URL fal.ai');
            const dlRes = await fetch(dlUrl);
            const buf = await dlRes.arrayBuffer();
            const tempPath = path.join(outDir, 'temp_ia_' + clipNum + '.mp4');
            await fs.promises.writeFile(tempPath, Buffer.from(buf));
            await new Promise<void>((resolve, reject) => {
              const cmd = 'ffmpeg -y -ss 0 -i "' + tempPath + '" -t ' + clipDur + ' -c:v libx264 -c:a aac "' + escapedClip + '"';
              exec(cmd, (err) => { if (err) reject(err); else resolve(); });
            });
            try { await fs.promises.unlink(tempPath); } catch(e) {}
            success = true;
          } catch (e: any) {
            await logMessage('[FASE 3] Error IA clip ' + clipNum + ': ' + e.message);
          }
        }

        if (vc.type === 'stock' || (!success && vc.type !== 'ia')) {
          try {
            if (!pexelsApiKey) throw new Error('No PEXELS_API_KEY');
            const isVert = aspectRatio === '9:16' || aspectRatio === 'vertical';
            const orient = isVert ? 'portrait' : 'landscape';
            const pUrl = 'https://api.pexels.com/videos/search?query=' +
              encodeURIComponent(vc.keyword || 'broll') + '&per_page=5&orientation=' + orient;
            const pRes = await fetch(pUrl, { headers: { 'Authorization': pexelsApiKey } });
            const pData = await pRes.json() as any;
            const vid = pData?.videos?.[0];
            if (!vid) throw new Error('No video Pexels');
            const files = vid.video_files || [];
            const best = files.find((f: any) => f.quality === 'hd' || f.width >= 720) || files[0];
            const dlUrl = best?.link;
            if (!dlUrl) throw new Error('No link Pexels');
            const stockDir = path.join(getBancoClipsPath(), 'stock');
            if (!(await exists(stockDir))) await fs.promises.mkdir(stockDir, { recursive: true });
            const rawPath = path.join(stockDir, 'pexels_' + vid.id + '_raw.mp4');
            if (!(await exists(rawPath))) {
              const dlRes = await fetch(dlUrl);
              const buf = await dlRes.arrayBuffer();
              await fs.promises.writeFile(rawPath, Buffer.from(buf));
            }
            const filter = isVert
              ? 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setpts=0.8*PTS'
              : 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setpts=0.8*PTS';
            const escapedRaw = rawPath.replace(/"/g, '\\"');
            await new Promise<void>((resolve, reject) => {
              const cmd = 'ffmpeg -y -ss 0 -i "' + escapedRaw + '" -vf "' + filter + '" -t ' + clipDur + ' -an "' + escapedClip + '"';
              exec(cmd, (err) => { if (err) reject(err); else resolve(); });
            });
            success = true;
          } catch (e: any) {
            await logMessage('[FASE 3] Error Stock clip ' + clipNum + ': ' + e.message);
          }
        }

        if (success && await exists(clipPath)) {
          const duration = await getVideoDuration(clipPath);
          const thumbPath = clipPath.replace('.mp4', '.jpg');
          let thumbnailUrl = '';
          try {
            await generateVideoThumbnail(clipPath, thumbPath);
            if (await exists(thumbPath)) {
              thumbnailUrl = 'data:image/jpeg;base64,' +
                (await fs.promises.readFile(thumbPath)).toString('base64');
            }
          } catch(e) {}
          v2Clips.push({
            id: 'sync-v2-' + clipNum,
            name: clipName,
            startSeconds: clipStart,
            durationSeconds: duration || clipDur,
            type: 'video',
            category: vc.type,
            path: clipPath,
            url: urlDeRuta(clipPath),
            thumbnailUrl
          });
        }
      }
    }

    // FASE 4 — Ensamblar
    const v1Clip = {
      id: 'v1-original-' + Date.now(),
      name: path.basename(videoPath),
      startSeconds: 0,
      durationSeconds: duracionTotal,
      type: 'video',
      category: 'original',
      path: videoPath,
      url: urlDeRuta(videoPath)
    };

    // El clip de audio tiene que vivir DENTRO del proyecto. Si el frontend ya mando el audio
    // maestro extraido se reutiliza; si mando el video del usuario —lo que pasa cuando no se
    // ha pulsado "Usar Audio Original"— se extrae aqui. Sin esto el clip de tipo audio era el
    // .mp4 entero del usuario y el proyecto volvia a depender de un fichero externo.
    let audioFinal = audioPath;
    let audioDuracion = duracionTotal;
    let audioExterno = false;

    if (!projPath) {
      audioExterno = true;
      await logMessage('[FASE 4] Sin proyecto activo: el audio se queda fuera.');
    } else if (!audioFinal || !dentroDelProyecto(audioFinal, projPath)) {
      event.sender.send('generation-progress', {
        index: 0, total: 1,
        paragraph: 'Extrayendo el audio del proyecto...',
        type: 'Audio'
      });
      try {
        const extraido = await extraerAudioMaestro(audioFinal || videoPath, projPath);
        audioFinal = extraido.path;
        audioDuracion = extraido.durationSeconds || duracionTotal;
      } catch (e: any) {
        // No se aborta: a estas alturas ya se han generado los clips y gastado dinero en IA.
        // Se sigue con el audio externo, pero se dice. Avisarlo en la UI es cosa de PIEZA A.
        audioExterno = true;
        await logMessage('[FASE 4] No se pudo extraer el audio, queda fuera: ' + e.message);
      }
    }

    const audioClip = {
      id: 'audio-sync-' + Date.now(),
      name: 'Voz - Audio Original',
      startSeconds: 0,
      durationSeconds: audioDuracion,
      type: 'audio',
      path: audioFinal || videoPath,
      url: urlDeRuta(audioFinal || videoPath)
    };

    await logMessage('[generate-perfect-sync] Completado. v2Clips: ' + v2Clips.length);

    return {
      success: true,
      v1Clip,
      v2Clips,
      audioClip,
      // Para PIEZA A: el audio no se pudo meter dentro y el proyecto depende de un externo.
      audioExterno
    };

  } catch (err: any) {
    return { success: false, error: err.message };
  }
});
