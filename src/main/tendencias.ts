/**
 * EL PANEL DE TENDENCIAS LEE LO QUE HACE CIPHER NOTICIAS · y no escribe nada en ella.
 *
 * Noticias es otro programa (C:\graphify\cipher-noticias) con su propia base SQLite, que su
 * motor escribe mientras CIPHER la lee. Por eso:
 *   - la base se abre en SOLO LECTURA y se cierra al terminar cada consulta;
 *   - lo que decide John (me gusta, no me gusta, algo falla, subida) NO va a esa base: va a un
 *     JSON propio de CIPHER en userData. Asi el motor de Noticias no tiene que saber nada del
 *     panel, y borrar o rehacer la base no se lleva los votos por delante sin avisar.
 *
 * `node:sqlite` se pide con `process.getBuiltinModule`, no con `import`: los tipos de Node del
 * proyecto (20.x) no lo conocen, y el empaquetador del proceso principal tampoco tiene por que.
 * El Node de Electron 44 (24.x) si lo trae; medido el 4-11-2026 sobre esta misma base.
 *
 * Este modulo NO importa `electron`: lo que necesita de el (carpeta de usuario, abrir el
 * explorador, portapapeles) se le pasa en `registrar`. Asi se prueba con node --test.
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import { spawn } from 'child_process'
import * as IA from './tendencias-ia'
import * as R from './replica'
import * as Y from './youtube'

export const RAIZ_NOTICIAS_POR_DEFECTO = 'C:/graphify/cipher-noticias'

/** Lo que el panel puede marcar. `revisar` es el estado de partida: aun no lo has visto. */
export const ESTADOS_VOTO = ['aprobada', 'rechazada', 'subida', 'revisar'] as const
export type EstadoVoto = typeof ESTADOS_VOTO[number]
export const MOTIVOS = ['la foto', 'el texto', 'el tema', 'el crédito', 'otra cosa'] as const

export type Voto = { estado: EstadoVoto; motivo: string | null; hora: string }
export type PiezaPanel = {
  clave: string; id: number; eventoId: number | null; version: number; versiones: number; dia: string; creada: string
  gancho: string; resto: string; cuerpo: string[]; acento: string | null
  fichero: string; url: string | null; existe: boolean
  credito: string; estadoMotor: string; motivoMotor: string | null
  fuente: { nombre: string | null; url: string | null; titulo: string | null; mediosDelEvento: number }
  categoria: string | null
  /** 'noticia' (Cipher Noticias) o 'cita' (el apartado de Citas, que sube a Desarrollo). */
  tipo: string
}

type Fila = Record<string, any>
type Base = { prepare (sql: string): { all (...a: any[]): Fila[]; get (...a: any[]): Fila | undefined }; exec (sql: string): void; close (): void }

/** Donde esta Noticias: variable de entorno, o el ajuste guardado, o el sitio de siempre. */
export function raizNoticias (userData: string): string {
  if (process.env.CIPHER_NOTICIAS_DIR) return process.env.CIPHER_NOTICIAS_DIR
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(userData, 'tendencias', 'ajustes.json'), 'utf8'))
    if (cfg && typeof cfg.raizNoticias === 'string' && cfg.raizNoticias) return cfg.raizNoticias
  } catch (e) { /* sin ajuste: el de por defecto */ }
  return RAIZ_NOTICIAS_POR_DEFECTO
}

export function rutaBase (raiz: string): string {
  return path.join(raiz, 'datos', 'noticias.sqlite')
}

function abrir (ruta: string): Base {
  const sqlite = (process as any).getBuiltinModule ? (process as any).getBuiltinModule('node:sqlite') : null
  if (!sqlite || !sqlite.DatabaseSync) throw new Error('Este Node no trae node:sqlite (hace falta Node 22.5 o más).')
  const db: Base = new sqlite.DatabaseSync(ruta, { readOnly: true })
  // El motor puede estar escribiendo: se espera un poco en vez de fallar a la primera.
  try { db.exec('PRAGMA busy_timeout = 3000') } catch (e) { /* no es grave */ }
  return db
}

/** El dia LOCAL de una fecha ISO: una pieza de las 00:18 UTC es de la tarde anterior en México. */
export function diaLocal (iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return String(iso || '').slice(0, 10)
  const m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0')
  return d.getFullYear() + '-' + m + '-' + dd
}

/** Los parrafos del texto largo, venga como lista de textos o de `{ parrafo }`. */
export function cuerpoDe (medidas: string | null): string[] {
  if (!medidas) return []
  try {
    const m = JSON.parse(medidas)
    const c = m && m.texto && Array.isArray(m.texto.cuerpo) ? m.texto.cuerpo : []
    return c.map((x: any) => typeof x === 'string' ? x : (x && typeof x.parrafo === 'string' ? x.parrafo : ''))
      .map((t: string) => t.trim()).filter(Boolean)
  } catch (e) { return [] }
}

/**
 * LA CLAVE DE UN VOTO. El numero de pieza solo no basta: si la base se rehace, el 13 pasa a
 * ser otra noticia y el voto se le pegaria. La huella del paquete cambia con el contenido.
 */
export function claveDe (f: Fila): string {
  return f.hash_paquete ? 'h:' + f.hash_paquete : 'p:' + f.id + ':' + path.basename(String(f.fichero || ''))
}

export function leerPiezas (raiz: string): { dias: Array<{ dia: string; n: number }>; piezas: PiezaPanel[]; aviso: string | null } {
  const ruta = rutaBase(raiz)
  if (!fs.existsSync(ruta)) throw new Error('No encuentro la base de Noticias en ' + ruta)
  const db = abrir(ruta)
  try {
    const filas = db.prepare(`SELECT p.id, p.evento_id, p.gancho, p.resto, p.acento, p.fichero, p.credito, p.medidas,
        p.hash_paquete, p.estado, p.motivo, p.creada, e.titulo AS evento_titulo, e.n_articulos
      FROM pieza p LEFT JOIN evento e ON e.id = p.evento_id ORDER BY p.creada DESC, p.id DESC`).all()
    const art = db.prepare(`SELECT a.url_canonica, a.titulo, f.nombre FROM articulo a LEFT JOIN fuente f ON f.id = a.fuente_id
      WHERE a.evento_id = ? ORDER BY a.nivel, a.id LIMIT 1`)
    // El día que el motor guarde la categoría (columna `categoria` en pieza), esa manda.
    const columnas = db.prepare('PRAGMA table_info(pieza)').all().map(c => String(c.name))
    const conCategoria = columnas.includes('categoria')
    const catDe = conCategoria ? db.prepare('SELECT categoria FROM pieza WHERE id = ?') : null
    // Una base anterior al apartado de Citas no tiene la columna: entonces todo es noticia.
    const tipoDe = columnas.includes('tipo') ? db.prepare('SELECT tipo FROM pieza WHERE id = ?') : null
    const piezas: PiezaPanel[] = filas.map(f => {
      const a = f.evento_id != null ? art.get(f.evento_id) : undefined
      const fichero = String(f.fichero || '')
      const existe = !!fichero && fs.existsSync(fichero)
      return {
        clave: claveDe(f), id: Number(f.id), eventoId: f.evento_id != null ? Number(f.evento_id) : null, version: 1, versiones: 1, dia: diaLocal(f.creada), creada: String(f.creada || ''),
        gancho: String(f.gancho || ''), resto: String(f.resto || ''), cuerpo: cuerpoDe(f.medidas),
        acento: f.acento || null, fichero, url: existe ? pathToFileURL(fichero).href : null, existe,
        credito: String(f.credito || ''), estadoMotor: String(f.estado || ''), motivoMotor: f.motivo || null,
        fuente: { nombre: a ? a.nombre || null : null, url: a ? a.url_canonica || null : null,
          titulo: a ? a.titulo || null : (f.evento_titulo || null), mediosDelEvento: Number(f.n_articulos || 0) },
        // Si la base no la guarda, va null y la pantalla usa la que clasificó CIPHER (cache aparte).
        categoria: catDe ? ((catDe.get(f.id) || {}).categoria || null) : null,
        tipo: tipoDe ? String((tipoDe.get(f.id) || {}).tipo || 'noticia') : 'noticia'
      }
    })
    // LA MISMA IMAGEN, UNA SOLA VEZ. Cuando el motor reintenta una pieza, guarda otra fila con el
    // MISMO paquete y el MISMO fichero: medido el 5-11-2026, 72 filas eran 55 imágenes. Se queda la
    // más reciente (van ordenadas de nueva a vieja); si no, un voto marcaría dos tarjetas a la vez.
    const vistas = new Set<string>()
    const unicas = piezas.filter(p => { if (vistas.has(p.clave)) return false; vistas.add(p.clave); return true })
    piezas.length = 0; piezas.push(...unicas)
    // VARIAS VERSIONES DEL MISMO EVENTO (otro color, otra foto) son imágenes distintas y se
    // muestran todas, pero numeradas: si no, en la rejilla parecen repetidas.
    const porEvento = new Map<number, PiezaPanel[]>()
    for (const p of piezas) if (p.eventoId != null) porEvento.set(p.eventoId, [...(porEvento.get(p.eventoId) || []), p])
    for (const lista of porEvento.values()) lista.slice().reverse().forEach((p, i, l) => { p.version = i + 1; p.versiones = l.length })
    const cuenta = new Map<string, number>()
    for (const p of piezas) cuenta.set(p.dia, (cuenta.get(p.dia) || 0) + 1)
    const dias = [...cuenta.entries()].sort((x, y) => y[0].localeCompare(x[0])).map(([dia, n]) => ({ dia, n }))
    // Antes de cerrar: por qué no hay piezas nuevas, si es que no las hay.
    return { dias, piezas, aviso: saludDelSondeo(db) }
  } finally { db.close() }
}

/**
 * LA SALUD DEL SONDEO · por qué no hay piezas nuevas, dicho donde John mira.
 *
 * Noticias deja constancia de cada llamada en su tabla `llamada`, pero el panel sólo leia `pieza`:
 * cuando el buscador llevaba dos dias rechazando TODAS las llamadas (5-11-2026, Serper sin saldo,
 * 35 rechazos seguidos), la pantalla ponia «Nada en este filtro» y «no hay eventos recientes»,
 * mensajes tranquilizadores, sin una palabra del motivo. El error no se tragaba: era invisible
 * desde aqui. Esto lo trae.
 *
 * Es SOLO LECTURA sobre la base que ya esta abierta y no cuesta una llamada. Si la tabla no existe
 * (base vieja) devuelve null en vez de reventar: un aviso que rompe el panel es peor que no tenerlo.
 */
export function saludDelSondeo (db: Base, ahoraMs = Date.now()): string | null {
  try {
    if (!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='llamada'").get()) return null
    const ultimo = db.prepare('SELECT proveedor, endpoint, estado, http, detalle, iniciado FROM llamada ORDER BY id DESC LIMIT 1').get()
    if (!ultimo || ultimo.estado === 'ok') return null
    const ultimoOk = db.prepare("SELECT iniciado FROM llamada WHERE estado = 'ok' ORDER BY id DESC LIMIT 1").get()
    const desde = ultimoOk ? String(ultimoOk.iniciado) : ''
    const seguidos = db.prepare(`SELECT COUNT(*) AS n FROM llamada WHERE estado <> 'ok'${desde ? ' AND iniciado > ?' : ''}`)
      .get(...(desde ? [desde] : [])) as { n: number }
    const horas = Math.round((ahoraMs - Date.parse(String(ultimo.iniciado))) / 3_600_000)
    const cuando = !Number.isFinite(horas) ? '' : horas < 1 ? ' (hace menos de 1 h)' : ` (hace ${horas} h)`
    const quien = [ultimo.proveedor, ultimo.endpoint].filter(Boolean).join(' ')
    const porque = String(ultimo.detalle || ultimo.estado || '').slice(0, 120)
    return `El sondeo de Noticias está fallando: ${seguidos.n} llamada${seguidos.n === 1 ? '' : 's'} rechazada${seguidos.n === 1 ? '' : 's'}`
      + `${desde ? ' desde la última que funcionó' : ''}. La última, ${quien}${ultimo.http ? ` HTTP ${ultimo.http}` : ''}: «${porque}»${cuando}.`
  } catch (e) { return null }
}

/** El aviso abriendo y cerrando la base, para quien no esté ya dentro de una consulta. */
export function avisoDelSondeo (raiz: string): string | null {
  const ruta = rutaBase(raiz)
  if (!fs.existsSync(ruta)) return null
  let db: Base | null = null
  try { db = abrir(ruta); return saludDelSondeo(db) } catch (e) { return null } finally { try { db?.close() } catch (e) { /* ya cerrada */ } }
}

// ── LOS VOTOS · un JSON de CIPHER, escrito entero y de golpe ─────────────────────────────
export function rutaVotos (userData: string): string {
  return path.join(userData, 'tendencias', 'votos.json')
}

export function leerVotos (userData: string): Record<string, Voto> {
  try {
    const v = JSON.parse(fs.readFileSync(rutaVotos(userData), 'utf8'))
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch (e) { return {} }
}

export function votar (userData: string, clave: string, estado: string, motivo?: string | null): Record<string, Voto> {
  if (!clave || typeof clave !== 'string') throw new Error('Falta la pieza')
  if (!(ESTADOS_VOTO as readonly string[]).includes(estado)) throw new Error('Estado no válido: ' + estado)
  if (motivo != null && !(MOTIVOS as readonly string[]).includes(motivo)) throw new Error('Motivo no válido: ' + motivo)
  const votos = leerVotos(userData)
  // Volver a «revisar» es deshacer: se borra el voto en vez de guardar un estado vacio.
  if (estado === 'revisar') delete votos[clave]
  else votos[clave] = { estado: estado as EstadoVoto, motivo: motivo ?? null, hora: new Date().toISOString() }
  const ruta = rutaVotos(userData)
  fs.mkdirSync(path.dirname(ruta), { recursive: true })
  // Escrito a un temporal y renombrado: un cierre a mitad no deja el fichero roto.
  const tmp = ruta + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(votos, null, 1), 'utf8')
  fs.renameSync(tmp, ruta)
  return votos
}

/** Solo se abre el explorador sobre una imagen que este DENTRO de la salida de Noticias. */
export function dentroDeSalida (raiz: string, fichero: string): boolean {
  const base = path.resolve(raiz, 'salida') + path.sep
  return path.resolve(fichero).toLowerCase().startsWith(base.toLowerCase())
}

// ── IDEAS NUEVAS · qué se está haciendo viral, medido en la base y no inventado ──────────
export type Idea = {
  clave: string; eventoId: number; titulo: string; texto: string; horas: number
  medios: number; sumados6h: number; diamante: boolean; motivo: string
  pieza: { clave: string; fichero: string; url: string | null } | null
  fuente: { nombre: string | null; url: string | null }
}

/**
 * LA VARA DEL DIAMANTE (decisión tomada el 5-11-2026, a revisar con datos de varios medios):
 * 3 medios o más cubriendo el mismo evento, 2 o más sumados en las últimas 6 horas, y el evento
 * con 24 horas o menos. Hoy las fuentes son oficiales y cada evento tiene 1 medio: ninguno lo es.
 */
export function esDiamante (medios: number, sumados6h: number, horas: number): { diamante: boolean; motivo: string } {
  if (horas > 24) return { diamante: false, motivo: 'tiene más de 24 h' }
  if (medios < 3) return { diamante: false, motivo: medios === 1 ? 'solo lo cuenta 1 medio' : `solo lo cuentan ${medios} medios` }
  if (sumados6h < 2) return { diamante: false, motivo: 'no se han sumado medios en las últimas 6 h' }
  return { diamante: true, motivo: `${medios} medios, ${sumados6h} en las últimas 6 h` }
}

export function leerIdeas (raiz: string, ahora = Date.now(), horasMax = 72): Idea[] {
  const ruta = rutaBase(raiz)
  if (!fs.existsSync(ruta)) throw new Error('No encuentro la base de Noticias en ' + ruta)
  const db = abrir(ruta)
  try {
    const desde = new Date(ahora - horasMax * 3_600_000).toISOString()
    const hace6 = new Date(ahora - 6 * 3_600_000).toISOString()
    const eventos = db.prepare(`SELECT e.id, e.titulo, MIN(a.primera_vista) AS primera, COUNT(DISTINCT a.fuente_id) AS medios,
        COUNT(DISTINCT CASE WHEN a.primera_vista >= ? THEN a.fuente_id END) AS sumados6h
      FROM evento e JOIN articulo a ON a.evento_id = e.id GROUP BY e.id HAVING primera >= ? ORDER BY medios DESC, primera DESC LIMIT 60`).all(hace6, desde)
    const art = db.prepare(`SELECT a.url_canonica, a.texto, f.nombre FROM articulo a LEFT JOIN fuente f ON f.id = a.fuente_id
      WHERE a.evento_id = ? ORDER BY a.nivel, LENGTH(a.texto) DESC LIMIT 1`)
    const pz = db.prepare('SELECT id, fichero, hash_paquete FROM pieza WHERE evento_id = ? ORDER BY id DESC LIMIT 1')
    return eventos.map(e => {
      const a = art.get(e.id) || {}
      const p = pz.get(e.id)
      const horas = Math.max(0, (ahora - Date.parse(e.primera)) / 3_600_000)
      const d = esDiamante(Number(e.medios), Number(e.sumados6h), horas)
      const existe = !!(p && p.fichero && fs.existsSync(p.fichero))
      return {
        clave: 'e:' + e.id, eventoId: Number(e.id), titulo: String(e.titulo || ''), texto: String(a.texto || '').slice(0, 8000),
        horas: +horas.toFixed(1), medios: Number(e.medios), sumados6h: Number(e.sumados6h), diamante: d.diamante, motivo: d.motivo,
        pieza: p ? { clave: claveDe(p), fichero: String(p.fichero || ''), url: existe ? pathToFileURL(p.fichero).href : null } : null,
        fuente: { nombre: a.nombre || null, url: a.url_canonica || null }
      }
    }).sort((x, y) => Number(y.diamante) - Number(x.diamante) || y.medios - x.medios || x.horas - y.horas)
  } finally { db.close() }
}

// ── HACER LA IMAGEN DE UNA IDEA · la hace el motor de Noticias, con su propio programa ───
// CIPHER no compone piezas de noticias: se lo pide a `bin/pieza.mjs`, que respeta el tope de
// créditos, las puertas de calidad y el registro de gasto de Noticias. Una a la vez.
let haciendoImagen = false
export type Lanzar = (orden: string, args: string[], cwd: string) => Promise<{ codigo: number; salida: string }>

export function lanzarNode (): Lanzar {
  return (orden, args, cwd) => new Promise(resolve => {
    let salida = ''
    const h = spawn(orden, args, { cwd, windowsHide: true })
    const corte = setTimeout(() => { try { h.kill() } catch (e) {} }, 6 * 60_000)
    h.stdout.on('data', (b: Buffer) => { salida += b.toString() })
    h.stderr.on('data', (b: Buffer) => { salida += b.toString() })
    h.on('error', (e: Error) => { clearTimeout(corte); resolve({ codigo: -1, salida: salida + '\n' + e.message }) })
    h.on('close', (c: number | null) => { clearTimeout(corte); resolve({ codigo: c ?? -1, salida }) })
  })
}

export async function hacerImagen (raiz: string, a: { eventoId: number; gancho: string; resto: string }, lanzar: Lanzar = lanzarNode()):
  Promise<{ success: boolean; piezaId?: number; error?: string; salida?: string }> {
  if (haciendoImagen) return { success: false, error: 'Ya se está haciendo otra imagen; espera a que termine' }
  if (!Number.isInteger(a.eventoId) || a.eventoId <= 0) return { success: false, error: 'Evento no válido' }
  if (!a.gancho || !a.resto) return { success: false, error: 'Falta el titular (escribe primero el ángulo)' }
  if (!fs.existsSync(path.join(raiz, 'bin', 'pieza.mjs'))) return { success: false, error: 'No encuentro el motor de Noticias en ' + raiz }
  haciendoImagen = true
  try {
    const r = await lanzar('node', [path.join('bin', 'pieza.mjs'), '--evento', String(a.eventoId), '--gancho', a.gancho, '--resto', a.resto], raiz)
    const m = /Pieza (\d+):/.exec(r.salida)
    if (r.codigo === 0 && m) return { success: true, piezaId: Number(m[1]), salida: r.salida.slice(-1500) }
    const no = /No hay pieza: (.+)/.exec(r.salida) || /(tope diario[^\n]+)/i.exec(r.salida)
    return { success: false, error: no ? no[1].trim() : 'El motor de Noticias no hizo la imagen (código ' + r.codigo + ')', salida: r.salida.slice(-1500) }
  } finally { haciendoImagen = false }
}

type Deps = {
  userData: () => string; mostrarEnCarpeta: (f: string) => void; copiar: (t: string) => void
  /** DeepSeek para clasificar, ángulos y réplicas. Se pasa para poder probar sin red. */
  pedir?: IA.Pedir
  lanzar?: Lanzar
}
type IpcLike = { handle (canal: string, fn: (e: any, a: any) => any): void }

export function registrar (ipc: IpcLike, deps: Deps): void {
  const pedir = () => deps.pedir || IA.pedirConRespaldo(process.env.DEEPSEEK_API_KEY, IA.clavesGemini())
  const envolver = (fn: (a: any) => Promise<any>) => async (_e: any, a: any) => {
    try { return { success: true, ...(await fn(a || {})) } } catch (e: any) { return { success: false, error: e?.message || String(e), code: e?.code } }
  }
  // La pestaña de Ideas enseña «no hay eventos recientes», que es verdad pero no dice por qué:
  // lleva el mismo aviso que la de Imágenes.
  ipc.handle('tendencias-ideas', envolver(async () => {
    const raiz = raizNoticias(deps.userData())
    // Los votos van también aquí para que la pantalla pueda esconder lo que ya se subió: una idea
    // cuya imagen está publicada ya no es trabajo pendiente y sólo estorba (John, 8-11-2026).
    return { ideas: leerIdeas(raiz), angulos: IA.leerCache(deps.userData(), 'angulos'), aviso: avisoDelSondeo(raiz), votos: leerVotos(deps.userData()) }
  }))
  ipc.handle('tendencias-categorias', envolver(async () => ({ categorias: IA.leerCache(deps.userData(), 'categorias') })))
  ipc.handle('tendencias-clasificar', envolver(async (a) => {
    const piezas = Array.isArray(a.piezas) ? a.piezas.slice(0, 400) : []
    return { categorias: await IA.clasificar(pedir(), deps.userData(), piezas) }
  }))
  ipc.handle('tendencias-angulo', envolver(async (a) => ({ angulo: await IA.escribirAngulo(pedir(), deps.userData(), String(a.clave), { titulo: String(a.titulo || ''), texto: String(a.texto || ''), medios: Number(a.medios || 1) }) })))
  ipc.handle('tendencias-hacer-imagen', async (_e, a) => hacerImagen(raizNoticias(deps.userData()), { eventoId: Number(a?.eventoId), gancho: String(a?.gancho || ''), resto: String(a?.resto || '') }, deps.lanzar))
  ipc.handle('replica-analizar', envolver(async (a) => ({ analisis: await R.analizar(pedir(), deps.userData(), String(a.dataUrl || '')) })))
  ipc.handle('replica-fotos', envolver(async (a) => ({ fotos: await R.fotosPara(pedir(), deps.userData(), a.casilla, String(a.referencia || '')) })))
  ipc.handle('replica-guardar', envolver(async (a) => R.guardar(deps.userData(), a)))
  ipc.handle('replica-listar', envolver(async () => ({ replicas: R.listar(deps.userData()).map(r => ({ ...r, variantes: r.variantes.map((v: any) => ({ ...v, url: pathToFileURL(v.fichero).href })) })) })))
  ipc.handle('replica-mostrar', async (_e, a) => {
    const base = path.resolve(R.carpetaReplicas(deps.userData())) + path.sep
    if (!a || !a.fichero || !path.resolve(a.fichero).toLowerCase().startsWith(base.toLowerCase()) || !fs.existsSync(a.fichero)) return { success: false, error: 'Esa réplica no existe' }
    deps.mostrarEnCarpeta(a.fichero); return { success: true }
  })
  ipc.handle('youtube-tendencias', envolver(async (a) => ({ videos: await Y.videosEnTendencia({ region: a.region || 'MX' }) })))
  ipc.handle('tendencias-listar', async () => {
    const raiz = raizNoticias(deps.userData())
    try {
      const { dias, piezas, aviso } = leerPiezas(raiz)
      return { success: true, raiz, dias, piezas, aviso, votos: leerVotos(deps.userData()) }
    } catch (e: any) {
      return { success: false, raiz, error: e.message, aviso: null, dias: [], piezas: [], votos: leerVotos(deps.userData()) }
    }
  })
  ipc.handle('tendencias-votar', async (_e, a: { clave: string; estado: string; motivo?: string | null }) => {
    try { return { success: true, votos: votar(deps.userData(), a && a.clave, a && a.estado, a && a.motivo) } }
    catch (e: any) { return { success: false, error: e.message } }
  })
  ipc.handle('tendencias-mostrar', async (_e, a: { fichero: string }) => {
    const raiz = raizNoticias(deps.userData())
    if (!a || !a.fichero || !dentroDeSalida(raiz, a.fichero) || !fs.existsSync(a.fichero)) return { success: false, error: 'Esa imagen no está en la salida de Noticias' }
    deps.mostrarEnCarpeta(a.fichero)
    return { success: true }
  })
  ipc.handle('tendencias-copiar', async (_e, a: { texto: string }) => {
    if (!a || typeof a.texto !== 'string') return { success: false }
    deps.copiar(a.texto)
    return { success: true }
  })
}
