/**
 * UNA PASADA DE VERDAD, DE 30 SEGUNDOS, CON LAS CUATRO FUENTES.
 *
 * Se ejecuta con:   npx electron tests/prueba-motion-30s.js
 *
 * POR QUE EXISTE. Motion entro como cuarta fuente de la mezcla y hasta ahora solo se habia
 * medido por piezas: el puente contra las actas, `buildLocalMix` contra un manifiesto de
 * mentira, el validador contra mezclas imposibles. Nadie habia visto el VIDEO que sale de
 * juntar original + stock + visuales + Motion en la misma pasada.
 *
 * QUE HACE. Lo mismo que hace la interfaz, en el mismo orden y con los MISMOS handlers:
 *
 *     create-project      la carpeta y el estado inicial
 *     (estado)            el video importado y las frases de Whisper
 *     load-project        deja el proyecto como activo (lo exigen los handlers)
 *     visuals-run-automatic   el director escribe el acta y renderiza visuales
 *     motion-prepare      Motion monta y parte sus clips, uno por escena
 *     local-mix-build     el reparto real entre las cuatro fuentes
 *     export-video        el mp4
 *
 * LO QUE NO HACE, Y POR QUE. No reescribe el guion ni clona la voz. La prueba es VISUAL: con
 * el guion reescrito la narracion seria otra y no habria con que comparar. Ademas, sin
 * `aiScript` el video original entra en su propio segundo (ver `mix-project.ts`), que es
 * justo lo que se quiere mirar aqui.
 *
 * LA TRANSCRIPCION NO SE VUELVE A PEDIR. El audio de este recorte ya lo transcribio Whisper
 * cuando se monto el video: se leen esas frases tal cual, recortadas a los 30 s. Es la misma
 * salida que daria `start-transcription` sobre el mismo audio, sin esperar los minutos que
 * tarda el modelo.
 *
 * CUESTA DINERO: el director hace sus llamadas y el stock busca y verifica.
 */
const { app, ipcMain, BrowserWindow } = require('electron')
const fs = require('fs')
const os = require('os')
const path = require('path')

// ── EL userData SE FIJA AQUI, NO EN index.js ─────────────────────────────────────────────
//
// `index.js` hace `app.setName('cipher-studio')` y `app.setPath('userData', ...)` en sus
// lineas 33-34, pero esta prueba lo carga DENTRO de `app.whenReady()`, o sea despues de que
// Electron haya arrancado. Y Electron, lanzado como `electron tests/<fichero>.js`, resuelve
// el appPath a `tests/`, que no tiene package.json: la app se llama "Electron" y su userData
// es `AppData\Roaming\Electron`.
//
// Eso no se queda en un nombre. El cifrado de `safeStorage` en Windows usa la llave AES que
// vive en el `Local State` del userData, y se ata al PRIMER userData que ve. Con el de
// "Electron", `jev/key.bin` -- que es formato v10, cifrado con la llave de `cipher-studio` --
// deja de poder descifrarse, y la pasada termina en "Windows no pudo descifrar la clave Jev
// para este usuario." MEDIDO el 31-10-2026: la clave esta perfectamente bien; era la prueba
// la que miraba la cerradura equivocada.
app.setName('cipher-studio')
app.setPath('userData', path.join(app.getPath('appData'), 'cipher-studio'))

const RAIZ = path.resolve(__dirname, '..')
const MOTION = 'C:\\graphify\\objetos-vivos-argentina'
const ENTRADA = process.env.PRUEBA_VIDEO || ''
const SALIDA = process.env.PRUEBA_SALIDA || path.join(os.tmpdir(), 'cipher-motion-30s.mp4')
const MARCA = 'zz-motion-30s'
// Las cuatro, para ver las cuatro. Suma 100.
// LA CLAVE JEV SI SE DESCIFRA. Medido el 31-10-2026 con `safeStorage` sobre el
// `jev/key.bin` real (138 bytes, 107 caracteres de clave): descifra. Una medicion anterior
// dijo lo contrario, y estaba leyendo otro fichero. Asi que `visuals` puede ir por encima de
// cero, y con ello el orquestador elige plantilla y renderiza en vez de pararse en el acta.
// Con `visuals: 0` la pasada sigue valiendo: se pide solo el acta, que es lo unico que
// Motion necesita, y es mucho mas corta y mas barata.
const MEZCLA = JSON.parse(process.env.PRUEBA_MEZCLA ||
  '{"original":20,"stock":20,"visuals":0,"motion":60}')

const t0 = Date.now()
// EN WINDOWS, ELECTRON NO ESCRIBE EN LA CONSOLA que lo lanzo: el proceso se desengancha y
// `console.log` se pierde. Sin fichero esta prueba es ciega -- no se sabe si el director
// tarda o se colgo -- asi que cada linea se escribe tambien en disco, al momento.
const DIARIO = process.env.PRUEBA_DIARIO || path.join(os.tmpdir(), 'cipher-motion-30s.log')
try { fs.writeFileSync(DIARIO, '') } catch (e) {}
const di = m => {
  const l = '[' + String(Math.round((Date.now() - t0) / 1000)).padStart(4) + 's] ' + m
  console.log(l)
  try { fs.appendFileSync(DIARIO, l + '\n') } catch (e) {}
}

/** Un evento que pasa por `requireCipherWindow`: tiene que venir de la ventana de verdad. */
function eventoDeLaVentana() {
  // LA PRIMERA VIVA, NO LA PRIMERA DE LA LISTA. Durante el render de Visuales se abren
  // ventanas offscreen, y si la principal se cierra, `getAllWindows()[0]` devuelve una de
  // esas: `requireCipherWindow` la rechaza con "no procede de la ventana principal" y no hay
  // forma de saber por que. Se deja dicho en el diario cuantas hay y como estan.
  const todas = BrowserWindow.getAllWindows()
  const win = todas.find(w => !w.isDestroyed())
  if (!win) throw new Error('no queda ninguna ventana viva (habia ' + todas.length + ')')
  if (todas.length !== 1) di('   (ventanas abiertas: ' + todas.length + ')')
  return { sender: win.webContents, senderFrame: win.webContents.mainFrame }
}
function llamar(canal, arg, conVentana = true) {
  const h = ipcMain._invokeHandlers.get(canal)
  if (!h) throw new Error('sin handler: ' + canal)
  const ev = conVentana ? eventoDeLaVentana()
    : { sender: { send: () => {}, isDestroyed: () => false } }
  return h(ev, arg)
}

/** Las frases de Whisper de este mismo audio, recortadas al trozo que se prueba. */
function frases(segundos) {
  const crudo = JSON.parse(fs.readFileSync(path.join(MOTION, 'v14', 'a14.json'), 'utf8'))
  return crudo.segments
    .filter(s => Number(s.end) <= segundos + 0.5)
    .map((s, i) => ({ id: i, start: Number(s.start), end: Number(s.end), text: String(s.text || '').trim() }))
}

async function main() {
  if (!ENTRADA || !fs.existsSync(ENTRADA)) throw new Error('falta el video de entrada: PRUEBA_VIDEO')
  const duracion = 30

  di('proyecto nuevo')
  const p = await llamar('create-project', { name: MARCA }, false)
  if (!p || !p.projectPath) throw new Error('create-project: ' + JSON.stringify(p))
  const proyecto = p.projectPath
  di('   ' + proyecto)

  // ── EL ESTADO QUE DEJARIA LA INTERFAZ TRAS IMPORTAR Y TRANSCRIBIR ──────────────────────
  const fichero = path.join(proyecto, 'project-state.json')
  const estado = JSON.parse(fs.readFileSync(fichero, 'utf8'))
  const seg = frases(duracion)
  estado.clips = [{
    id: 'entrada', name: path.basename(ENTRADA), path: ENTRADA, type: 'video',
    durationSeconds: duracion, duration: '00:00:30:00', size: '',
  }]
  estado.transcriptSegments = seg
  estado.originalTranscriptText = seg.map(s => s.text).join(' ')
  estado.transcriptionStatus = 'Transcripción completada'
  estado.aiScript = ''                       // sin reescritura: ver la cabecera
  estado.sourceMix = { ...MEZCLA }
  estado.timelineWeights = [MEZCLA.original, MEZCLA.stock, 0, MEZCLA.visuals, MEZCLA.motion]
  estado.durationSeconds = duracion
  // VERTICAL, Y DICHO EN EL ESTADO. El proyecto nace en 16:9 y el export obedece al plan, no
  // al parametro: sin esto los clips de Motion -- que son 1080x1920 -- salian RECORTADOS
  // dentro de un 1920x1080. `resolveOutputFormat` acepta 'vertical' y '9:16' por igual.
  estado.aspectRatio = 'vertical'
  estado.formatSelectionConfirmed = true
  fs.writeFileSync(fichero, JSON.stringify(estado, null, 2))
  di('estado escrito: ' + seg.length + ' frases, mezcla ' +
     Object.entries(MEZCLA).map(([k, v]) => k + ' ' + v + '%').join(' / '))
  for (const s of seg) di('   ' + s.start.toFixed(2) + '-' + s.end.toFixed(2) + '  ' + s.text.slice(0, 56))

  di('abriendo el proyecto')
  const l = await llamar('load-project', { projectPath: proyecto }, false)
  if (!l || !l.success) throw new Error('load-project: ' + JSON.stringify(l))

  // EL DIRECTOR DE VISUALES NO ACEPTA DEEPSEEK. `orchestrator.ts` lo rechaza con
  // CHATGPT_REQUIRED: solo ChatGPT (por inicio de sesion), Claude o Gemini (por clave).
  // Gemini es el unico sin coste, asi que es el de por defecto para probar.
  const DIRECTOR = process.env.PRUEBA_DIRECTOR || 'gemini'
  // EL .env NO SE LEE SOLO. `visuals-run-automatic` mira `process.env.ANTHROPIC_API_KEY` pero
  // no llama a `loadEnv()`; quien lo hace es `director-state`, que la interfaz consulta al
  // abrir el panel. Sin esta llamada el director dice que falta una clave que si esta puesta.
  const ds = await llamar('director-state')
  di('entorno cargado: deepseek ' + (ds && ds.deepseekConfigured ? 'si' : 'no')
     + ' | anthropic ' + (process.env.ANTHROPIC_API_KEY ? 'si' : 'no')
     + ' | gemini ' + (process.env.GEMINI_API_KEY ? 'si' : 'no'))

  di('EL DIRECTOR (' + DIRECTOR + ') — escribe el acta y renderiza visuales')
  // SOLO LAS CONSULTAS. `orchestrator.ts` guarda el acta -- segmentos y decisiones -- y
  // vuelve ANTES de tocar Jev. Es el camino que ya existia para un montaje 100% stock, y
  // resulta ser exactamente lo que Motion pide: titulares, rotulos y pies.
  const SOLO = MEZCLA.visuals <= 0
  const v = await llamar('visuals-run-automatic', { providerId: DIRECTOR, soloConsultas: SOLO })
  di('   director: ' + JSON.stringify({ success: v && v.success, code: v && v.code, error: v && v.error }).slice(0, 220))
  // EL ACTA LA ESCRIBE EL DIRECTOR EN SU PROPIA CARPETA y devuelve la ruta en `projectPath`
  // de su resultado: `visuals-library/test-projects/direccion-<fecha>-<id>`. No esta en el
  // proyecto, y buscarla alli fue justo el fallo que escondia a Motion.
  const carpetaActa = (v && v.projectPath) || proyecto
  const acta = path.join(carpetaActa, 'visuals-attempt.json')
  di('   acta: ' + (fs.existsSync(acta) ? 'escrita en ' + path.basename(carpetaActa) : 'NO ESCRITA'))
  const hayActa = fs.existsSync(acta)

  di('MOTION — monta y parte sus clips')
  let m = { success: true, clips: [], omitido: 'no se llamo: sin acta' }
  if (!hayActa) {
    // DESISTIR ANTES NO SIRVE: `esperarConsultas` borra el corte al entrar, porque en la
    // aplicacion quien desiste es el renderer MIENTRAS la espera ya corre. Aqui es secuencial,
    // asi que llamar a Motion sin acta solo compra 22 minutos de espera a nada.
    di('   no se llama: sin acta del director no hay titulares que poner')
  } else {
    m = await llamar('motion-prepare', { projectPath: proyecto, mix: MEZCLA, buscar: false, actaDir: carpetaActa })
  }
  di('   motion: ' + JSON.stringify({ success: m && m.success, clips: m && m.clips && m.clips.length,
    omitido: m && m.omitido, error: m && m.error }).slice(0, 220))

  di('LA MEZCLA — reparto real entre las cuatro')
  const r = await llamar('local-mix-build', { projectPath: proyecto, mix: MEZCLA })
  if (!r || !r.success) throw new Error('local-mix-build: ' + JSON.stringify(r).slice(0, 400))
  di('   ' + (r.clips ? r.clips.length : 0) + ' clips en el timeline')
  const porFuente = {}
  for (const esc of (r.plan && r.plan.scenes) || []) {
    const partes = (esc.placements || []).map(x => {
      porFuente[x.source] = (porFuente[x.source] || 0) + x.frames
      return x.source + ' ' + (x.frames / 30).toFixed(1) + 's'
    })
    di('   escena ' + esc.id + ': ' + (partes.join(' + ') || 'SIN FUENTE'))
  }
  const total = Object.values(porFuente).reduce((a, b) => a + b, 0) || 1
  di('   reparto real: ' + Object.entries(porFuente)
    .map(([k, n]) => k + ' ' + Math.round(n * 100 / total) + '%').join(' | '))

  // EL EXPORT PREGUNTA DONDE GUARDAR. `dialog.showSaveDialog` espera a que alguien pulse, y
  // aqui no hay nadie: se le da la respuesta de antemano. Es lo unico que se finge en toda
  // la pasada, y solo porque es la mano del usuario, no codigo de CIPHER.
  require('electron').dialog.showSaveDialog = async () => ({ canceled: false, filePath: SALIDA })
  di('EXPORTANDO')
  const e = await llamar('export-video', {
    // 'vertical', NO '9:16'. `dimensionesDeExport` solo reconoce 'vertical', 'square' y
    // 'horizontal'; CUALQUIER otro valor -- la forma canonica incluida -- cae en horizontal
    // sin avisar, y los clips de Motion salen recortados dentro de un 1920x1080.
    clips: r.clips, aspectRatio: 'vertical', resolution: '1080p', format: 'mp4', quality: 'alta',
    assignedTransitions: {}, transitionDuration: 0.5, ajustesVideo: estado.ajustesVideo || {},
    projectPath: proyecto,
  }, false)
  di('   export: ' + JSON.stringify({ success: e && e.success, path: e && (e.outputPath || e.path),
    error: e && e.error }).slice(0, 300))
  // `export-video` NO DEVUELVE LA RUTA: escribe donde dijo el cuadro de guardar, que aqui ya
  // apunta a SALIDA. Asi que el fichero se comprueba en disco, no en la respuesta.
  if (fs.existsSync(SALIDA)) {
    di('VIDEO: ' + SALIDA + '  (' + (fs.statSync(SALIDA).size / 1048576).toFixed(1) + ' MB)')
  } else {
    di('sin video: el export dijo que si pero no hay fichero en ' + SALIDA)
  }
  di('carpeta del proyecto: ' + proyecto)
  return 0
}

app.whenReady().then(async () => {
  require(path.join(RAIZ, 'dist-electron/main/index.js'))
  await new Promise(r => setTimeout(r, 2500))
  let code = 1
  try { code = await main() } catch (e) { di('EXCEPCION: ' + (e && e.stack || e)) }
  app.exit(code ? 1 : 0)
})
