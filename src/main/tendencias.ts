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

export const RAIZ_NOTICIAS_POR_DEFECTO = 'C:/graphify/cipher-noticias'

/** Lo que el panel puede marcar. `revisar` es el estado de partida: aun no lo has visto. */
export const ESTADOS_VOTO = ['aprobada', 'rechazada', 'subida', 'revisar'] as const
export type EstadoVoto = typeof ESTADOS_VOTO[number]
export const MOTIVOS = ['la foto', 'el texto', 'el tema', 'el crédito', 'otra cosa'] as const

export type Voto = { estado: EstadoVoto; motivo: string | null; hora: string }
export type PiezaPanel = {
  clave: string; id: number; dia: string; creada: string
  gancho: string; resto: string; cuerpo: string[]; acento: string | null
  fichero: string; url: string | null; existe: boolean
  credito: string; estadoMotor: string; motivoMotor: string | null
  fuente: { nombre: string | null; url: string | null; titulo: string | null; mediosDelEvento: number }
  categoria: string | null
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

export function leerPiezas (raiz: string): { dias: Array<{ dia: string; n: number }>; piezas: PiezaPanel[] } {
  const ruta = rutaBase(raiz)
  if (!fs.existsSync(ruta)) throw new Error('No encuentro la base de Noticias en ' + ruta)
  const db = abrir(ruta)
  try {
    const filas = db.prepare(`SELECT p.id, p.evento_id, p.gancho, p.resto, p.acento, p.fichero, p.credito, p.medidas,
        p.hash_paquete, p.estado, p.motivo, p.creada, e.titulo AS evento_titulo, e.n_articulos
      FROM pieza p LEFT JOIN evento e ON e.id = p.evento_id ORDER BY p.creada DESC, p.id DESC`).all()
    const art = db.prepare(`SELECT a.url_canonica, a.titulo, f.nombre FROM articulo a LEFT JOIN fuente f ON f.id = a.fuente_id
      WHERE a.evento_id = ? ORDER BY a.nivel, a.id LIMIT 1`)
    const piezas: PiezaPanel[] = filas.map(f => {
      const a = f.evento_id != null ? art.get(f.evento_id) : undefined
      const fichero = String(f.fichero || '')
      const existe = !!fichero && fs.existsSync(fichero)
      return {
        clave: claveDe(f), id: Number(f.id), dia: diaLocal(f.creada), creada: String(f.creada || ''),
        gancho: String(f.gancho || ''), resto: String(f.resto || ''), cuerpo: cuerpoDe(f.medidas),
        acento: f.acento || null, fichero, url: existe ? pathToFileURL(fichero).href : null, existe,
        credito: String(f.credito || ''), estadoMotor: String(f.estado || ''), motivoMotor: f.motivo || null,
        fuente: { nombre: a ? a.nombre || null : null, url: a ? a.url_canonica || null : null,
          titulo: a ? a.titulo || null : (f.evento_titulo || null), mediosDelEvento: Number(f.n_articulos || 0) },
        // La base de Noticias aun no guarda la categoria. El panel lo dice en vez de inventarla.
        categoria: null
      }
    })
    const cuenta = new Map<string, number>()
    for (const p of piezas) cuenta.set(p.dia, (cuenta.get(p.dia) || 0) + 1)
    const dias = [...cuenta.entries()].sort((x, y) => y[0].localeCompare(x[0])).map(([dia, n]) => ({ dia, n }))
    return { dias, piezas }
  } finally { db.close() }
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

type Deps = { userData: () => string; mostrarEnCarpeta: (f: string) => void; copiar: (t: string) => void }
type IpcLike = { handle (canal: string, fn: (e: any, a: any) => any): void }

export function registrar (ipc: IpcLike, deps: Deps): void {
  ipc.handle('tendencias-listar', async () => {
    const raiz = raizNoticias(deps.userData())
    try {
      const { dias, piezas } = leerPiezas(raiz)
      return { success: true, raiz, dias, piezas, votos: leerVotos(deps.userData()) }
    } catch (e: any) {
      return { success: false, raiz, error: e.message, dias: [], piezas: [], votos: leerVotos(deps.userData()) }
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
