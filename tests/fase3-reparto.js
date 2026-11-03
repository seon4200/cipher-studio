/**
 * CHECKPOINT DE LA FASE 3 · el reparto, antes y después de dejar de esperar.
 *
 *   electron tests/fase3-reparto.js            vuelve a repartir y compara
 *   CIPHER_CONCURRENCIA=1 electron ...         lo mismo en fila india, para el "antes"
 *
 * QUE COMPRUEBA. `buildLocalMix` dejó de llamar a ffmpeg dentro del bucle y ahora calcula
 * todos los cortes primero y los hace a la vez. Eso sólo vale si produce EXACTAMENTE el mismo
 * montaje: mismo número de clips, en el mismo orden, con los mismos sha256. Un orden distinto
 * se vería como "El timeline no coincide con el plan local" al exportar, y un sha256 distinto
 * significa que algún corte salió de otro segundo.
 *
 * COMO LO COMPARA. El proyecto ya tiene un plan completo de la pasada anterior en
 * `build/local-mix/<id>/plan.json`. Se vuelve a repartir -- que escribe un plan NUEVO, sin
 * tocar el viejo -- y se comparan los dos. El identificador del clip lleva dentro el uuid del
 * plan, así que no puede coincidir; se compara por posición y por todo lo demás.
 *
 * NO CUESTA NADA. El reparto no llama a ningún modelo: usa el material que ya está en disco.
 * Con la mezcla sin stock de este proyecto tampoco sale a buscar vídeo.
 */
const { app, ipcMain, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')

app.setName('cipher-studio')
app.setPath('userData', path.join(app.getPath('appData'), 'cipher-studio'))

const RAIZ = path.resolve(__dirname, '..')
const PROYECTO = process.env.FASE3_PROYECTO ||
  path.join(app.getPath('appData'), 'cipher-studio', 'projects', 'ssssss-1793592827092')

const di = m => { console.log(m); try { fs.appendFileSync(process.env.FASE3_DIARIO || path.join(RAIZ, 'fase3.log'), m + '\n') } catch (e) {} }

function evento() {
  const win = BrowserWindow.getAllWindows().find(w => !w.isDestroyed())
  if (!win) throw new Error('la aplicación no abrió ninguna ventana')
  return { sender: win.webContents, senderFrame: win.webContents.mainFrame }
}
const llamar = (canal, arg, conVentana = true) => {
  const h = ipcMain._invokeHandlers.get(canal)
  if (!h) throw new Error('sin handler: ' + canal)
  return h(conVentana ? evento() : { sender: { send: () => {}, isDestroyed: () => false } }, arg)
}

/** El plan más reciente que haya en el proyecto, que es el "antes". */
function planAnterior() {
  const base = path.join(PROYECTO, 'build', 'local-mix')
  const carpetas = fs.readdirSync(base)
    .map(c => ({ c, f: path.join(base, c, 'plan.json') }))
    .filter(x => fs.existsSync(x.f))
    .map(x => ({ ...x, t: fs.statSync(x.f).mtimeMs }))
    .sort((a, b) => b.t - a.t)
  if (!carpetas.length) throw new Error('el proyecto no tiene ningún plan anterior con el que comparar')
  return JSON.parse(fs.readFileSync(carpetas[0].f, 'utf8'))
}

async function main() {
  const antes = planAnterior()
  di('plan anterior: ' + antes.clips.length + ' clips  (' + antes.id + ')')

  const estado = JSON.parse(fs.readFileSync(path.join(PROYECTO, 'project-state.json'), 'utf8'))
  const mezcla = {
    original: estado.timelineWeights?.[0] ?? 0, stock: estado.timelineWeights?.[1] ?? 0,
    visuals: estado.timelineWeights?.[3] ?? 0, motion: estado.timelineWeights?.[4] ?? 0,
  }
  di('mezcla: ' + JSON.stringify(mezcla))

  await llamar('load-project', { projectPath: PROYECTO }, false)
  const t0 = Date.now()
  const r = await llamar('local-mix-build', { projectPath: PROYECTO, mix: mezcla })
  const segundos = (Date.now() - t0) / 1000
  if (!r || !r.success) throw new Error('local-mix-build: ' + JSON.stringify(r))
  const ahora = r.clips || []
  di('reparto en ' + segundos.toFixed(1) + ' s  ·  ' + ahora.length + ' clips'
    + '  (concurrencia ' + (process.env.CIPHER_CONCURRENCIA || '4') + ')')

  // ── LA COMPARACION ────────────────────────────────────────────────────────────────────
  let fallos = 0
  if (ahora.length !== antes.clips.length) {
    di('DISTINTO número de clips: ' + antes.clips.length + ' -> ' + ahora.length); fallos++
  }
  const n = Math.min(ahora.length, antes.clips.length)
  for (let i = 0; i < n; i++) {
    const a = antes.clips[i], b = ahora[i]
    for (const campo of ['category', 'sceneId', 'startSeconds', 'durationSeconds', 'sha256']) {
      if (String(a[campo]) !== String(b[campo])) {
        di('clip ' + i + ' · ' + campo + ': ' + a[campo] + ' -> ' + b[campo]); fallos++
      }
    }
  }
  di(fallos ? 'NO COINCIDE: ' + fallos + ' diferencias' : 'IDENTICO: los ' + n + ' clips coinciden en orden, tiempos y sha256')
  return fallos ? 1 : 0
}

app.whenReady().then(async () => {
  require(path.join(RAIZ, 'dist-electron/main/index.js'))
  await new Promise(r => setTimeout(r, 2500))
  let code = 1
  try { code = await main() } catch (e) { di('EXCEPCION: ' + (e && e.stack || e)) }
  app.exit(code)
})
