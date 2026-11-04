/**
 * LAS TRANSICIONES LLEGAN HASTA EL VIDEO
 *
 * Se ejecuta con:   npm run test:transiciones
 *
 * Nace de un fallo que el usuario describio asi: «las selecciono y no se quedan; le doy a
 * crear y el video no sirve». Detras habia tres cosas distintas, y ninguna estaba en el
 * motor de exportacion, que funciona:
 *
 *   1 · `selectedTransitions` no se guardaba. Medido sobre los 97 proyectos del disco: la
 *       clave no existia en NINGUNO. Eso lo cubre `tests/persistencia.js`.
 *   2 · «Limpiar» dejaba el porcentaje en -1, y los botones viven detras de `> 0`: despues
 *       de limpiar, pulsar «crear» no hacia nada y nada lo decia.
 *   3 · Una transicion se guarda como `idA->idB`. Si el montaje se rehace, los ids cambian
 *       y el export las descarta en silencio. MEDIDO en un export real: 5 de 38 perdidas.
 *
 * Esta prueba cubre lo que ninguna cubria: que una transicion asignada DE VERDAD llegue al
 * mp4, y que una huerfana no rompa el export. Exporta dos veces con ffmpeg real, asi que
 * tarda; es el precio de comprobar el video y no solo las intenciones.
 *
 * NO USA LA RED NI NINGUNA CLAVE: el material son dos clips de color generados aqui.
 */
const { app, ipcMain, dialog } = require('electron')
const { execSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-tr-'))
const fallos = []
const ok = (cond, titulo, detalle) => {
  if (cond) console.log(`  OK    ${titulo}${detalle ? '\n          ' + detalle : ''}`)
  else { fallos.push(titulo); console.log(`  FALLO ${titulo}${detalle ? '\n          ' + detalle : ''}`) }
}

const llamar = (canal, arg) => {
  const h = ipcMain._invokeHandlers.get(canal)
  if (!h) throw new Error('sin handler: ' + canal)
  return h({ sender: { send: () => {} } }, arg)
}

/** Un clip de color solido, de `seg` segundos. Sirve para ver la transicion: en el corte
 *  seco el color cambia de golpe, y con transicion hay fotogramas mezclados en medio. */
function clipDeColor (nombre, color, seg) {
  const ruta = path.join(TMP, nombre)
  execSync(`ffmpeg -y -loglevel error -f lavfi -i color=c=${color}:s=1080x1920:r=30 ` +
           `-t ${seg} -c:v libx264 -pix_fmt yuv420p "${ruta}"`)
  return ruta
}

const clip = (id, ruta, inicio, dur) => ({
  id, name: id, type: 'video', category: 'stock', path: ruta,
  startSeconds: inicio, durationSeconds: dur, sourceStart: 0
})

async function principal () {
  console.log('\n=== PREPARANDO MATERIAL (sin red) ===')
  const rojo = clipDeColor('rojo.mp4', 'red', 2)
  const azul = clipDeColor('azul.mp4', 'blue', 2)
  ok(fs.existsSync(rojo) && fs.existsSync(azul), 'dos clips de color listos')

  const clips = [clip('A', rojo, 0, 2), clip('B', azul, 2, 2)]
  const salida = path.join(TMP, 'con-transicion.mp4')
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: salida })
  dialog.showMessageBox = async () => ({ response: 1 })

  // ── A) una transicion asignada llega al video ────────────────────────────────────
  console.log('\n=== A) UNA TRANSICION ASIGNADA LLEGA AL VIDEO ===')
  const r = await llamar('export-video', {
    clips, aspectRatio: 'vertical', resolution: '1080p', format: 'mp4', quality: 'media',
    assignedTransitions: { 'A->B': 'fade' }, transitionDuration: 0.5
  })
  ok(r && r.success === true, 'el export termina bien', 'error: ' + (r && r.error))
  ok(fs.existsSync(salida), 'el fichero existe')

  if (fs.existsSync(salida)) {
    const dur = parseFloat(execSync(
      `ffprobe -v error -show_entries format=duration -of csv=p=0 "${salida}"`).toString())
    // LA TRANSICION NO PUEDE ALARGAR NI ACORTAR EL VIDEO. El montaje reparte 15 fotogramas
    // quitando 7 al clip de antes y 8 al de despues: la suma se conserva. Si esto cambia,
    // la imagen se despega de la voz, que es el fallo mas caro de todos.
    ok(Math.abs(dur - 4) < 0.25, 'la transicion NO cambia la duracion total',
      `${dur.toFixed(3)}s de 4s esperados`)

    // EN MEDIO HAY MEZCLA. Se mira el pixel central a la mitad justo: con corte seco es
    // rojo o azul puro; con `fade` los dos canales conviven.
    const png = path.join(TMP, 'medio.png')
    execSync(`ffmpeg -y -loglevel error -ss 2.0 -i "${salida}" -frames:v 1 "${png}"`)
    const crudo = execSync(`ffmpeg -v error -i "${png}" -vf "crop=1:1:540:960" ` +
                           `-f rawvideo -pix_fmt rgb24 -`, { encoding: 'buffer' })
    const [R, G, B] = [crudo[0], crudo[1], crudo[2]]
    ok(R > 25 && B > 25, 'en el corte hay fotogramas MEZCLADOS, no un salto seco',
      `pixel central a los 2.0s: R=${R} G=${G} B=${B}`)
  }

  // ── B) una huerfana no rompe el export ───────────────────────────────────────────
  console.log('\n=== B) UNA TRANSICION HUERFANA NO ROMPE EL EXPORT ===')
  const salida2 = path.join(TMP, 'huerfana.mp4')
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: salida2 })
  const r2 = await llamar('export-video', {
    clips, aspectRatio: 'vertical', resolution: '1080p', format: 'mp4', quality: 'media',
    // `X->Y` no existe en el montaje: es justo lo que queda cuando se rehacen los clips
    assignedTransitions: { 'X->Y': 'fade' }, transitionDuration: 0.5
  })
  ok(r2 && r2.success === true, 'el export con una huerfana termina bien igual',
    'error: ' + (r2 && r2.error))
  if (fs.existsSync(salida2)) {
    const dur2 = parseFloat(execSync(
      `ffprobe -v error -show_entries format=duration -of csv=p=0 "${salida2}"`).toString())
    ok(Math.abs(dur2 - 4) < 0.25, 'y el video dura lo que tiene que durar',
      `${dur2.toFixed(3)}s`)
  }

  console.log('\n' + '─'.repeat(70))
  if (fallos.length) {
    console.log(`${fallos.length} FALLO(S):`)
    for (const f of fallos) console.log('  · ' + f)
  } else {
    console.log('SIN FALLOS: una transicion asignada llega al video y no le cambia la duracion.')
  }
  try { fs.rmSync(TMP, { recursive: true, force: true }) } catch (e) {}
  app.exit(fallos.length ? 1 : 0)
}

app.whenReady().then(() => {
  require(path.join(__dirname, '..', 'dist-electron', 'main', 'index.js'))
  setTimeout(() => { principal().catch(e => { console.error(e); app.exit(1) }) }, 1500)
})
