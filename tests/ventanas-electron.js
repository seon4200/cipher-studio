/**
 * VARIAS VENTANAS DE VERDAD (fase 2 de «varios vídeos a la vez»).
 *
 *   npm run build   (o npx vite build)
 *   npx electron tests/ventanas-electron.js
 *
 * Abre Cipher compilado y lo maneja como lo haría John: pulsa «＋ Ventana», abre un proyecto en
 * cada ventana pulsando su tarjeta, guarda en las dos, intenta abrir en una el proyecto de la
 * otra, mira la tira de ventanas, cierra con un vídeo a medias, abre la tercera y la cuarta, y
 * comprueba que una ventana minimizada no va a cámara lenta.
 *
 * NO TOCA LOS DATOS DE JOHN. Las otras pruebas con Electron comparten su carpeta de datos y, al
 * abrir un proyecto, mueven su lista de proyectos (ver la memoria cipher-worktrees-runtime). Esta
 * corre con una carpeta de datos y un directorio de trabajo propios, en el temporal, y además no deja
 * borrar nada fuera de ellos: si una guarda fallara, «borrar todos» no podría llegar a lo de John.
 */
const { app, BrowserWindow, dialog, screen } = require('electron')
const fs = require('fs')
const os = require('os')
const path = require('path')

const RAIZ = path.join(__dirname, '..')
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ventanas-e2e-'))
const DATOS = path.join(T, 'userData')
const TRABAJO = path.join(T, 'cwd')
fs.mkdirSync(DATOS, { recursive: true })
fs.mkdirSync(TRABAJO, { recursive: true })

// La carpeta de datos propia: index.js hace setPath('userData') al cargarse; se ignora.
app.setPath('userData', DATOS)
const setPathOriginal = app.setPath.bind(app)
app.setPath = (nombre, valor) => { if (nombre !== 'userData') setPathOriginal(nombre, valor) }
process.chdir(TRABAJO)

// Red de seguridad: nada se borra fuera de la carpeta temporal de la prueba.
const dentro = (p) => path.resolve(String(p)).toLowerCase().startsWith(T.toLowerCase())
const bloqueados = []
const rmOriginal = fs.promises.rm.bind(fs.promises)
fs.promises.rm = (p, o) => dentro(p) ? rmOriginal(p, o) : (bloqueados.push(String(p)), Promise.reject(new Error('BLOQUEADO por la prueba: ' + p)))
const rmSyncOriginal = fs.rmSync.bind(fs)
fs.rmSync = (p, o) => { if (!dentro(p)) { bloqueados.push(String(p)); throw new Error('BLOQUEADO por la prueba: ' + p) } return rmSyncOriginal(p, o) }

const fallos = []
let n = 0
function ok(cond, que, detalle) {
  n++
  console.log(`  ${cond ? 'OK   ' : 'FALLO'} ${que}${detalle ? '\n          ' + detalle : ''}`)
  if (!cond) fallos.push(que)
}
const pausa = (ms) => new Promise(r => setTimeout(r, ms))
async function esperar(fn, ms, que) {
  const fin = Date.now() + ms
  while (Date.now() < fin) {
    try { const v = await fn(); if (v) return v } catch (e) { /* aún no */ }
    await pausa(100)
  }
  throw new Error('No llegó a tiempo: ' + que)
}
const ventanas = () => BrowserWindow.getAllWindows().filter(w => !w.isDestroyed() && !w.webContents.isOffscreen())
const js = (w, codigo) => w.webContents.executeJavaScript(codigo, true)
// Los alert() de la pantalla se apuntan en vez de abrir un diálogo que pararía la prueba.
const sinAlertas = (w) => js(w, 'window.__alertas = []; window.alert = (m) => window.__alertas.push(String(m)); true')
const alertas = (w) => js(w, 'window.__alertas || []')
async function lista(w) {
  await esperar(() => js(w, '!!document.querySelector("button")'), 15000, 'la pantalla de ' + w.id)
  await sinAlertas(w)
  return w
}
const tira = (w) => js(w, `[...document.querySelectorAll('[role=tablist] [role=tab]')].map(b => ({ nombre: b.textContent.trim(), esta: b.getAttribute('aria-selected') === 'true', trabajando: !!b.querySelector('.animate-spin') }))`)
const hayBotonVentana = (w) => js(w, `[...document.querySelectorAll('button')].some(b => b.textContent.includes('＋ Ventana'))`)
const pulsarBotonVentana = (w) => js(w, `(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('＋ Ventana') || b.getAttribute('aria-label') === 'Abrir otra ventana'); if (!b) return false; b.click(); return true })()`)
const abrirTarjeta = (w, nombre) => js(w, `(() => {
  const c = [...document.querySelectorAll('div.group')].filter(d => d.textContent.includes(${JSON.stringify(nombre)}))
    .sort((a, b) => a.textContent.length - b.textContent.length)[0];
  if (!c) return false; c.click(); return true })()`)
async function nuevaVentanaTras(accion) {
  const antes = new Set(ventanas().map(w => w.id))
  await accion()
  const nueva = await esperar(() => ventanas().find(w => !antes.has(w.id)), 10000, 'la ventana nueva')
  return lista(nueva)
}

async function prueba() {
  console.log('VARIAS VENTANAS — carpeta de la prueba: ' + T)
  const A = await lista(await esperar(() => ventanas()[0], 15000, 'la primera ventana'))

  console.log('\n=== Una ventana ===')
  ok(A.getTitle() === 'CIPHER Studio', 'sin proyecto, el título es «CIPHER Studio»', A.getTitle())
  ok(await hayBotonVentana(A), 'con una sola ventana se ve el botón «＋ Ventana»')
  ok((await tira(A)).length === 0, 'con una sola ventana no hay tira')

  console.log('\n=== La segunda ventana ===')
  A.setBounds({ x: 100, y: 80, width: 1100, height: 700 })
  const B = await nuevaVentanaTras(() => pulsarBotonVentana(A))
  ok(ventanas().length === 2, 'pulsar «＋ Ventana» abre otra ventana')
  const a = A.getNormalBounds(), b = B.getNormalBounds(), area = screen.getDisplayMatching(a).workArea
  const xEsperada = Math.max(area.x, Math.min(a.x + 36, area.x + area.width - a.width))
  const yEsperada = Math.max(area.y, Math.min(a.y + 36, area.y + area.height - a.height))
  ok(b.x === xEsperada && b.y === yEsperada && b.width === a.width && b.height === a.height,
    'la nueva sale 36 px desplazada, del mismo tamaño y dentro de la pantalla',
    `A ${a.x},${a.y} ${a.width}x${a.height} · B ${b.x},${b.y} ${b.width}x${b.height} · esperada ${xEsperada},${yEsperada}`)
  if (typeof B.webContents.getBackgroundThrottling === 'function')
    ok(B.webContents.getBackgroundThrottling() === false, 'la ventana nueva no se frena cuando está tapada')
  await esperar(async () => (await tira(A)).length === 2 && (await tira(B)).length === 2, 5000, 'la tira en las dos')
  const tA = await tira(A), tB = await tira(B)
  ok(tA.length === 2 && tB.length === 2, 'con dos ventanas, las dos muestran la tira con 2 pestañas', JSON.stringify(tA))
  ok(tA.filter(t => t.esta).length === 1 && tB.filter(t => t.esta).length === 1 && tA.findIndex(t => t.esta) !== tB.findIndex(t => t.esta),
    'cada ventana resalta la suya, y no la misma', `A ${JSON.stringify(tA)} · B ${JSON.stringify(tB)}`)

  console.log('\n=== Un proyecto en cada ventana ===')
  const crear = (w, nombre) => js(w, `window.electronAPI.createProject({ name: ${JSON.stringify(nombre)} })`)
  const pA = await crear(A, 'Prueba ventana A'), pB = await crear(A, 'Prueba ventana B')
  await js(A, 'window.electronAPI.closeProject()')
  ok(pA.success && pB.success, 'se crean dos proyectos', JSON.stringify({ a: pA.error, b: pB.error }))
  for (const w of [A, B]) { w.webContents.reload(); await pausa(300) }
  for (const w of [A, B]) await lista(w)
  await esperar(() => js(A, 'document.querySelectorAll("div.group").length >= 2'), 10000, 'la lista de proyectos')
  await esperar(() => js(B, 'document.querySelectorAll("div.group").length >= 2'), 10000, 'la lista de proyectos en B')
  ok(await abrirTarjeta(A, 'Prueba ventana A'), 'en A se pulsa la tarjeta del proyecto A')
  await esperar(() => A.getTitle().startsWith('Prueba ventana A'), 10000, 'el título de A')
  ok(await abrirTarjeta(B, 'Prueba ventana B'), 'en B se pulsa la tarjeta del proyecto B')
  await esperar(() => B.getTitle().startsWith('Prueba ventana B'), 10000, 'el título de B')
  ok(A.getTitle() === 'Prueba ventana A — CIPHER Studio' && B.getTitle() === 'Prueba ventana B — CIPHER Studio',
    'cada ventana lleva su proyecto en el título', `${A.getTitle()} | ${B.getTitle()}`)
  await esperar(async () => (await tira(A)).map(t => t.nombre).join('|') === 'Prueba ventana A|Prueba ventana B', 5000, 'los nombres en la tira')
  ok((await tira(B)).map(t => t.nombre).join('|') === 'Prueba ventana A|Prueba ventana B', 'la tira dice el proyecto de cada ventana', JSON.stringify(await tira(B)))

  console.log('\n=== Guardar en las dos ===')
  const guardar = (w, guion) => js(w, `(async () => { const r = await window.electronAPI.loadProjectState();
    return window.electronAPI.saveProjectState({ ...r.data, aiScript: ${JSON.stringify(guion)} }) })()`)
  const gA = await guardar(A, 'guion de la ventana A'), gB = await guardar(B, 'guion de la ventana B')
  ok(gA.success && gB.success, 'las dos guardan sin error', JSON.stringify({ a: gA.error, b: gB.error }))
  const enDisco = (p) => JSON.parse(fs.readFileSync(path.join(p, 'project-state.json'), 'utf8'))
  const dA = enDisco(pA.projectPath), dB = enDisco(pB.projectPath)
  ok(dA.aiScript === 'guion de la ventana A' && dB.aiScript === 'guion de la ventana B',
    'cada una guarda en SU proyecto', `A: «${dA.aiScript}» · B: «${dB.aiScript}»`)

  console.log('\n=== El mismo proyecto en dos ventanas ===')
  const doble = await js(B, `window.electronAPI.loadProject({ projectPath: ${JSON.stringify(pA.projectPath)} })`)
  ok(doble.success === false && /otra ventana/.test(doble.error || ''), 'abrir en B el proyecto de A se rechaza', doble.error)
  ok(B.getTitle().startsWith('Prueba ventana B'), 'y B sigue con el suyo', B.getTitle())

  console.log('\n=== Lo que no se deja hacer con otra ventana abierta ===')
  const todos = await js(A, 'window.electronAPI.deleteAllProjects()')
  ok(todos.success === false && /otra ventana/i.test(todos.error || ''), '«borrar todos» se rechaza', todos.error)
  ok(fs.existsSync(pA.projectPath) && fs.existsSync(pB.projectPath), 'y los dos proyectos siguen ahí')
  await js(B, 'window.electronAPI.marcarTrabajo(true)')
  await esperar(async () => (await tira(A)).some(t => t.trabajando), 5000, 'la marca de trabajo en la tira de A')
  const tTrabajo = await tira(A)
  ok(tTrabajo.length === 2 && !tTrabajo[0].trabajando && tTrabajo[1].trabajando, 'la tira de A marca que B tiene un vídeo en marcha', JSON.stringify(tTrabajo))
  const cache = await js(A, 'window.electronAPI.clearGlobalStockCache()')
  ok(cache.success === false && /Otra ventana/.test(cache.error || ''), 'vaciar la caché de stock desde A se rechaza mientras B trabaja', cache.error)

  console.log('\n=== Pasar de una ventana a otra con la tira ===')
  const foco = await js(A, `window.electronAPI.enfocarVentana(${B.webContents.id})`)
  ok(foco.success === true, 'pulsar la pestaña de B en A la trae delante', JSON.stringify(foco))
  const raro = await js(A, 'window.electronAPI.enfocarVentana(987654)')
  ok(raro.success === false, 'una ventana que no existe no rompe nada', raro.error)

  console.log('\n=== Cerrar una ventana con un vídeo a medias ===')
  const showOriginal = dialog.showMessageBoxSync
  let preguntas = 0, respuesta = 0
  dialog.showMessageBoxSync = () => { preguntas++; return respuesta }
  B.close()
  await pausa(800)
  ok(preguntas === 1 && !B.isDestroyed(), 'pregunta antes de cerrar, y «Seguir trabajando» la deja abierta', `preguntas: ${preguntas}`)
  respuesta = 1
  B.close()
  await esperar(() => B.isDestroyed(), 6000, 'que B se cierre')
  dialog.showMessageBoxSync = showOriginal
  ok(preguntas === 2, '«Cerrar esta ventana» la cierra')
  await esperar(async () => (await tira(A)).length === 0, 5000, 'la tira de A al quedar sola')
  ok(await hayBotonVentana(A), 'al quedar sola, A vuelve a mostrar el botón «＋ Ventana»')
  ok(A.getTitle() === 'Prueba ventana A — CIPHER Studio', 'A sigue con su proyecto', A.getTitle())
  const sigue = await js(A, 'window.electronAPI.loadProjectState()')
  ok(sigue.success && sigue.data && sigue.data.aiScript === 'guion de la ventana A', 'y lo que tenía A sigue intacto', sigue.data && sigue.data.aiScript)
  const cache2 = await js(A, 'window.electronAPI.clearGlobalStockCache()')
  ok(cache2.success === true, 'cerrada B, la caché de stock ya se puede vaciar', cache2.error)

  console.log('\n=== Tres ventanas como mucho ===')
  const C = await nuevaVentanaTras(() => pulsarBotonVentana(A))
  const D = await nuevaVentanaTras(() => pulsarBotonVentana(A))
  ok(ventanas().length === 3, 'se abren hasta 3 ventanas')
  await esperar(async () => (await tira(A)).length === 3, 5000, 'la tira con 3')
  ok((await tira(D)).length === 3, 'la tira muestra las 3', JSON.stringify(await tira(D)))
  const cuarta = await js(A, 'window.electronAPI.abrirVentana()')
  await pausa(500)
  ok(cuarta.success === false && /máximo/.test(cuarta.error || '') && ventanas().length === 3, 'la cuarta se rechaza con un aviso', cuarta.error)

  console.log('\n=== Una ventana minimizada no va a cámara lenta ===')
  C.minimize()
  await esperar(() => C.isMinimized(), 3000, 'que C se minimice')
  await pausa(500)
  const reloj = 'new Promise(r => { let n = 0; const t = setInterval(() => n++, 50); setTimeout(() => { clearInterval(t); r(n) }, 2000) })'
  const ticks = await js(C, reloj)
  ok(ticks >= 25, 'minimizada, sus relojes siguen a su ritmo', `${ticks} de unos 40 avisos en 2 s`)
  // Control: la misma medida con el freno puesto tiene que dar muchos menos; si no, esta prueba no distingue nada.
  C.webContents.setBackgroundThrottling(true)
  await pausa(300)
  const frenada = await js(C, reloj)
  C.webContents.setBackgroundThrottling(false)
  ok(frenada < ticks / 2, 'control: con el freno de Chromium puesto, la misma medida da muchos menos', `${frenada} avisos con freno, ${ticks} sin él`)

  ok((await alertas(A)).length === 0, 'A no ha mostrado ningún aviso de error', JSON.stringify(await alertas(A)))
  ok(bloqueados.length === 0, 'nada intentó borrar fuera de la carpeta de la prueba', bloqueados.join(', '))
}

app.whenReady().then(async () => {
  require(path.join(RAIZ, 'dist-electron/main/index.js'))
  try { await prueba() } catch (e) { fallos.push('la prueba se cortó: ' + e.message); console.log('  CORTADA: ' + e.stack) }
  console.log('\n' + '─'.repeat(70))
  console.log(fallos.length === 0 ? `TODO CORRECTO — ${n} comprobaciones.` : `${fallos.length} FALLO(S) de ${n}:\n  · ` + fallos.join('\n  · '))
  for (const w of BrowserWindow.getAllWindows()) { try { w.destroy() } catch (e) {} }
  try { rmSyncOriginal(T, { recursive: true, force: true }) } catch (e) {}
  app.exit(fallos.length ? 1 : 0)
}).catch(e => { console.error('LA PRUEBA NO PUDO EJECUTARSE:', e); app.exit(1) })
