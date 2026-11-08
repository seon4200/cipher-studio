import { useEffect, useState } from 'react'
import { DURACIONES, etiquetaDeDuracion, caracteresPorSegundo, type MinutosGuion } from '../../shared/duracion-guion'
import EstilosNarrativos from './EstilosNarrativos'
import type { Dosier, FormatoEstilo, RecetaEstilo, ResumenEstilo } from '../../shared/estilos-tipos'
import type { EstadoPlanLegal } from '../../shared/plan-legal-tipos'

/**
 * CREAR IA: UN VIDEO ENTERO DESDE UN ENLACE, UNA NOTICIA O UN GUION.
 *
 * Antes este apartado era un dibujo: pestañas, duración y un botón sin onClick. Ahora es la
 * pantalla de un encadenado que vive en `main.tsx` (`crearRun`), y que llama a las MISMAS
 * piezas que los botones del editor -- descarga, Whisper con su corrección, la reescritura
 * con el prompt maestro, ElevenLabs y el montaje de mezcla --. Aquí no se decide nada de eso:
 * este fichero solo pinta y avisa.
 *
 * Decisiones de John (5-11-2026): se para UNA vez, en el guion, antes de gastar voz; salen
 * tres propuestas para elegir; Voice Studio y la música quedan como «próximamente» porque no
 * tienen motor; fuera Gráficos, el deslizador IA, el tono narrativo y la pestaña Idea (sin
 * fuentes, el modelo inventa datos).
 *
 * LA PESTAÑA IDEA VUELVE (6-11-2026, fase 4 de docs/ESTILOS-NARRATIVOS.md) con la condición que
 * faltaba: siempre se investiga, y sin datos comprobados no se escribe ningún guion.
 */

export type FuenteCrear = 'enlace' | 'tendencias' | 'guion' | 'idea'
export type NoticiaElegida = { clave: string; titulo: string; texto: string; origen: string }
export type PasoCrear = 'proyecto' | 'descargar' | 'transcribir' | 'plan' | 'guiones' | 'elegir' | 'voz' | 'montaje' | 'listo'
/** `avisos`: lo que la revisión del plan legal no pudo arreglar en esa propuesta. */
export type Propuesta = { texto: string; error?: string; avisos?: string[] }
export type EstadoCrear = {
  id: number
  fuente: FuenteCrear
  paso: PasoCrear
  /** Sube con cada cambio de paso y con cada reintento: es lo que impide lanzar un paso dos veces. */
  intento: number
  /** El proyecto que creó este encadenado. Si John abre otro, el encadenado se para. */
  proyecto: string | null
  /** El video descargado (solo con enlace). */
  video: string | null
  /** El texto de la noticia (solo desde Tendencias). */
  textoFuente: string
  minutos: MinutosGuion | null
  /** La voz ya está en el timeline: falta montar. */
  vozColocada: boolean
  /** Si hay error, el encadenado está parado en `paso`. */
  error: string
  /** Lo que se está haciendo ahora mismo, en palabras. */
  detalle: string
  propuestas: Propuesta[]
  elegida: number
  /** El guion elegido, ya editado por John. */
  texto: string
  puliendo: boolean
  cancelado: boolean
  /** Avisos que no paran nada (stock que no llegó, etc.). */
  avisos: string[]
  /** La ficha de estilo elegida al arrancar ('' = «Mi estilo»). Ver docs/ESTILOS-NARRATIVOS.md, fase 3. */
  estilo: EstiloElegido
  /** Investigar el tema en la web antes de escribir, y para qué país (leyes, penas, datos locales). */
  investigar: boolean
  pais: string
  /** Lo que salió de investigar. «Rehacer los 3» lo reutiliza: no se vuelve a pagar la búsqueda. */
  dosier: Dosier | null
  /**
   * EL PLAN LEGAL POR ESCENAS (solo con una ficha con la receta «legal-actos»). Lo hace el paso «plan», de una
   * vez (escenas, fiscal, penas, gancho y giro), y la reescritura escribe 2 versiones, cada una con su ángulo.
   * «Rehacer» lo reutiliza: la investigación no se vuelve a pagar.
   */
  planLegal: EstadoPlanLegal | null
}
export type EstiloElegido = { id: string; nombre: string; formato?: FormatoEstilo; receta?: RecetaEstilo }
export const MI_ESTILO: EstiloElegido = { id: '', nombre: '' }
/** Cualquier ficha vale para cualquier duración: la reescritura la adapta (John, 6-11-2026). */
export const estiloValeEn = (e: EstiloElegido) => !!e.id
/** Con «guion propio» y «como el original» no se reescribe nada: ni estilo ni investigación. */
export const seReescribe = (fuente: FuenteCrear, minutos: MinutosGuion | null) => !(fuente === 'guion' && minutos == null)
/** La ficha lleva el plan legal por escenas («¿Qué pasaría legalmente si…?»). */
export const conPlanLegal = (e: EstiloElegido | null | undefined) => e?.receta === 'legal-actos'
/**
 * Lo que el plan legal no permite (John, 07-11-2026): por ahora solo vídeos de 1 y 3 minutos, y solo desde
 * un enlace o un guion pegado. Desde Tendencias serían personas reales, y una idea no trae historia.
 * Con «guion propio, como el original» no se reescribe, así que la ficha no se usa y no bloquea.
 */
export function bloqueoPlanLegal (estilo: EstiloElegido, fuente: FuenteCrear, minutos: MinutosGuion | null): string {
  if (!conPlanLegal(estilo) || !seReescribe(fuente, minutos)) return ''
  if (fuente !== 'enlace' && fuente !== 'guion') return `El estilo «${estilo.nombre}» lleva el plan legal: solo se hace desde un enlace o un guion pegado.`
  if (minutos !== 1 && minutos !== 3) return 'El plan legal solo se hace para vídeos de 1 o 3 minutos: elige 1 min o 3 min.'
  return ''
}

export type FormatoCrear = 'vertical' | 'horizontal' | 'square'

const PASOS: Array<{ id: PasoCrear; etiqueta: string; solo?: FuenteCrear[]; planLegal?: true }> = [
  { id: 'proyecto', etiqueta: 'Proyecto' },
  { id: 'descargar', etiqueta: 'Descargar', solo: ['enlace'] },
  { id: 'transcribir', etiqueta: 'Transcribir', solo: ['enlace'] },
  { id: 'plan', etiqueta: 'Plan legal', planLegal: true },
  { id: 'guiones', etiqueta: '3 guiones' },
  { id: 'elegir', etiqueta: 'Tú eliges' },
  { id: 'voz', etiqueta: 'Voz' },
  { id: 'montaje', etiqueta: 'Montaje' },
  { id: 'listo', etiqueta: 'Listo' },
]

const FORMATOS: Array<{ id: FormatoCrear; etiqueta: string }> = [
  { id: 'vertical', etiqueta: '9:16' }, { id: 'horizontal', etiqueta: '16:9' }, { id: 'square', etiqueta: '1:1' },
]

const caja = 'bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl'
// Clases escritas enteras: Tailwind solo genera las que ve literales en el código.
const FONDO = { indigo: 'bg-indigo-600', emerald: 'bg-emerald-600', violet: 'bg-violet-600' } as const
const chip = (activo: boolean, color: keyof typeof FONDO = 'indigo') => `px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-all ${
  activo ? `${FONDO[color]} text-white shadow-sm` : 'text-slate-400 hover:text-slate-200 hover:bg-[#3a3a3c]/40'}`

type Pieza = { clave: string; gancho: string; resto: string; cuerpo: string[]; credito?: string; url?: string | null; existe?: boolean; dia?: string; fuente?: { url?: string | null; titulo?: string | null } }
type Idea = { clave: string; titulo: string; texto: string; horas: number; medios: number; diamante: boolean; fuente?: { url?: string | null } }

/** Lo mismo que copia el panel de Tendencias: gancho, cuerpo, crédito y fuente. */
export function textoDePieza (p: Pieza): string {
  return [p.gancho + ' ' + p.resto, ...(p.cuerpo || []), p.credito || '', p.fuente?.url ? 'Fuente: ' + p.fuente.url : '']
    .filter(Boolean).join('\n\n')
}

function ElegirNoticia ({ noticia, onNoticia }: { noticia: NoticiaElegida | null; onNoticia: (n: NoticiaElegida | null) => void }) {
  const [piezas, setPiezas] = useState<Pieza[]>([])
  const [ideas, setIdeas] = useState<Idea[]>([])
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [ver, setVer] = useState<'ideas' | 'imagenes'>('ideas')
  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const [a, b] = await Promise.all([window.electronAPI.tendenciasListar(), window.electronAPI.tendenciasIdeas()])
        if (!vivo) return
        if (a && a.success) setPiezas((a.piezas || []).slice().reverse())
        if (b && b.success) setIdeas(b.ideas || [])
        if ((!a || !a.success) && (!b || !b.success)) setError((a && a.error) || (b && b.error) || 'No se pudo leer Noticias')
      } catch (e: any) { if (vivo) setError(e?.message || 'No se pudo leer Noticias') }
      finally { if (vivo) setCargando(false) }
    })()
    return () => { vivo = false }
  }, [])

  if (noticia) {
    return (
      <div className={`${caja} p-4 mb-4`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold mb-1">Noticia elegida · {noticia.origen}</div>
            <div className="text-sm text-white font-medium">{noticia.titulo}</div>
            <div className="text-[11px] text-slate-400 mt-1 line-clamp-3 whitespace-pre-line">{noticia.texto.slice(0, 400)}</div>
          </div>
          <button onClick={() => onNoticia(null)} className="text-[11px] text-slate-400 hover:text-white border border-[#3a3a3c] rounded-lg px-2 py-1 flex-shrink-0">Cambiar</button>
        </div>
      </div>
    )
  }
  const lista = ver === 'ideas' ? ideas : piezas
  return (
    <div className={`${caja} p-2 mb-4`}>
      <div className="flex gap-1 mb-2">
        <button onClick={() => setVer('ideas')} className={chip(ver === 'ideas', 'emerald')}>💎 Ideas nuevas ({ideas.length})</button>
        <button onClick={() => setVer('imagenes')} className={chip(ver === 'imagenes', 'emerald')}>🖼️ Imágenes ({piezas.length})</button>
      </div>
      {cargando && <div className="text-[11px] text-slate-500 p-3">Leyendo Noticias…</div>}
      {error && <div className="text-[11px] text-rose-400 p-3">{error}</div>}
      {!cargando && !error && lista.length === 0 && <div className="text-[11px] text-slate-500 p-3">No hay nada todavía en esta lista.</div>}
      <div className="max-h-[260px] overflow-y-auto space-y-1 pr-1">
        {ver === 'ideas' && ideas.map(i => (
          <button key={i.clave} onClick={() => onNoticia({ clave: i.clave, titulo: i.titulo, origen: 'Ideas nuevas',
            texto: [i.titulo, i.texto, i.fuente?.url ? 'Fuente: ' + i.fuente.url : ''].filter(Boolean).join('\n\n') })}
            className="w-full text-left p-2 rounded-lg hover:bg-[#2c2c2e] border border-transparent hover:border-[#3a3a3c]">
            <div className="text-[12px] text-slate-200">{i.diamante ? '💎 ' : ''}{i.titulo}</div>
            <div className="text-[10px] text-slate-500">hace {Math.round(i.horas)} h · {i.medios} {i.medios === 1 ? 'medio' : 'medios'}</div>
          </button>
        ))}
        {ver === 'imagenes' && piezas.map(p => (
          <button key={p.clave} onClick={() => onNoticia({ clave: p.clave, titulo: p.gancho.replace(/[.!?…]+$/, ''), origen: 'Imágenes', texto: textoDePieza(p) })}
            className="w-full text-left p-2 rounded-lg hover:bg-[#2c2c2e] border border-transparent hover:border-[#3a3a3c] flex gap-2 items-center">
            {p.url && p.existe !== false ? <img src={p.url} className="w-10 h-12 object-cover rounded flex-shrink-0" /> : <div className="w-10 h-12 rounded bg-[#2c2c2e] flex-shrink-0" />}
            <div className="min-w-0">
              <div className="text-[12px] text-slate-200 truncate">{p.gancho} {p.resto}</div>
              <div className="text-[10px] text-slate-500">{p.dia || ''}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * CUÁNTO VA A DURAR LA VOZ, CON EL RITMO MEDIDO DE JOHN (`caracteresPorSegundo`). Hace falta
 * porque la reescritura se pasa en los cortos: MEDIDO el 5-11-2026, pedidos 30 s (543 car), las
 * tres propuestas salieron de 817 a 929 car, unos 45-50 s. Se enseña antes de gastar la voz.
 */
export function segundosDeVoz (caracteres: number): number {
  let s = caracteres / caracteresPorSegundo(0)
  if (s >= 90) s = caracteres / caracteresPorSegundo(120)
  if (s > 180) s = caracteres / caracteresPorSegundo(600)
  return Math.round(s)
}
const mmss = (s: number) => s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`

function Duracion ({ caracteres, minutos }: { caracteres: number; minutos: MinutosGuion | null }) {
  const s = segundosDeVoz(caracteres)
  const pedido = minutos ? minutos * 60 : 0
  const seVa = pedido > 0 && (s > pedido * 1.25 || s < pedido * 0.6)
  return <span className={seVa ? 'text-amber-300' : ''} title={pedido ? `Pedido: ${mmss(pedido)}` : undefined}>~{mmss(s)} de voz{seVa ? ` (pediste ${mmss(pedido)})` : ''}</span>
}

/**
 * EL ESTILO Y LA INVESTIGACIÓN (fase 3 de docs/ESTILOS-NARRATIVOS.md). La lista de fichas se pide
 * cada vez que se monta: al volver de «🎭 Estilos narrativos» ya trae la que se acaba de crear. Si la
 * ficha guardada como elegida ya no existe, vuelve a «Mi estilo» en vez de fallar al escribir.
 */
const elegidoDe = (f: ResumenEstilo): EstiloElegido => ({ id: f.id, nombre: f.nombre, formato: f.formato, ...(f.receta ? { receta: f.receta } : {}) })

function EstiloYDatos (p: CrearIAProps) {
  const [fichas, setFichas] = useState<ResumenEstilo[] | null>(null)
  useEffect(() => {
    let vivo = true
    window.electronAPI.estilosListar().then(r => { if (vivo) setFichas(r && r.success ? r.estilos : []) }).catch(() => { if (vivo) setFichas([]) })
    return () => { vivo = false }
  }, [])
  useEffect(() => {
    if (!fichas || !p.estilo.id) return
    const f = fichas.find(x => x.id === p.estilo.id)
    // La que ya no existe vuelve a «Mi estilo»; la que existe trae al día su nombre y su formato.
    if (!f) p.onEstilo(MI_ESTILO)
    else if (f.nombre !== p.estilo.nombre || f.formato !== p.estilo.formato || f.receta !== p.estilo.receta) p.onEstilo(elegidoDe(f))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fichas, p.estilo.id])
  const reescribe = seReescribe(p.fuente, p.duracion)
  // Con una idea no hay texto del que sacar los hechos: la investigación es obligatoria.
  const siempre = p.fuente === 'idea'
  const posible = reescribe
  // Con el plan legal, cada delito se investiga por su cuenta: la investigación del tema no se usa.
  const legal = posible && conPlanLegal(p.estilo)
  return (
    <div className="grid grid-cols-2 gap-3 mb-5">
      <div>
        <label className="block text-[11px] text-slate-500 mb-1.5">Estilo narrativo {!posible && <span className="text-slate-600">(tu guion tal cual: no se reescribe)</span>}</label>
        <select value={posible ? p.estilo.id : ''} disabled={!posible}
          onChange={e => { const f = (fichas || []).find(x => x.id === e.target.value); p.onEstilo(f ? elegidoDe(f) : MI_ESTILO) }}
          className={`w-full ${caja} rounded-lg p-2 text-[12px] text-slate-200 disabled:opacity-40`}>
          <option value="">Mi estilo (prompt maestro)</option>
          {(fichas || []).map(f => <option key={f.id} value={f.id}>{f.receta === 'legal-actos' ? '⚖ ' : ''}{f.nombre} · de vídeos {f.formato === 'corto' ? 'cortos' : 'largos'}</option>)}
        </select>
        <div className="text-[9px] text-slate-600 mt-1">
          {fichas && !fichas.length ? 'Todavía no hay fichas: créalas en «🎭 Estilos narrativos».'
            : legal ? <span className="text-amber-200/80">⚖ Plan legal: solo desde un enlace o un guion pegado, de 1 o 3 minutos. Cipher elige las escenas y los delitos, y tú eliges entre 2 versiones viendo su inicio.</span>
            : 'La ficha cambia la forma de narrar y se adapta a la duración que elijas, de 30 s a 15 min. Tus reglas de voz, las 22 palabras y el cierre se quedan.'}
        </div>
      </div>
      <div>
        <label className="block text-[11px] text-slate-500 mb-1.5">Datos reales</label>
        <label className={`flex items-center gap-2 ${caja} rounded-lg p-2 text-[12px] ${reescribe && !legal ? 'text-slate-200 cursor-pointer' : 'text-slate-600'}`}>
          <input type="checkbox" checked={reescribe && !legal && (p.investigar || siempre)} disabled={!reescribe || siempre || legal} onChange={e => p.onInvestigar(e.target.checked)} />
          🔎 Investigar el tema antes de escribir
        </label>
        {siempre && <div className="text-[9px] text-emerald-300/80 mt-1">Con una idea siempre se investiga: sin fuentes no se escribe.</div>}
        {legal ? (
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-[10px] text-slate-500">El plan investiga la pena de cada delito. País de las leyes</span>
            <input value={p.pais} onChange={e => p.onPais(e.target.value)} className="flex-1 min-w-0 bg-[#0D0D0F] border border-[#3a3a3c] rounded-md px-1.5 py-0.5 text-[11px] text-slate-200" />
          </div>
        ) : reescribe && (p.investigar || siempre) ? (
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-[10px] text-slate-500">País de las leyes y los datos</span>
            <input value={p.pais} onChange={e => p.onPais(e.target.value)} className="flex-1 min-w-0 bg-[#0D0D0F] border border-[#3a3a3c] rounded-md px-1.5 py-0.5 text-[11px] text-slate-200" />
          </div>
        ) : (
          <div className="text-[9px] text-slate-600 mt-1">Alrededor de 1 minuto y unos 3 centavos. Cada dato trae su fuente, comprobada.</div>
        )}
      </div>
    </div>
  )
}

/** Junto a las 3 propuestas: de dónde sale cada dato, para poder comprobarlo antes de gastar la voz. */
function FuentesDelDosier ({ d }: { d: Dosier }) {
  const [abierto, setAbierto] = useState(false)
  const usadas = d.fuentes.filter(f => f.usada)
  // Los elegidos para el guion (fase 4): solo esos los leyó el guionista.
  const elegidos = new Map((d.eleccion?.datos || []).map(e => [e.n, e.encaje]))
  return (
    <div className={`${caja} p-3 mb-3`}>
      <button onClick={() => setAbierto(!abierto)} className="w-full text-left text-[11px] text-emerald-300">
        {abierto ? '▾' : '▸'} 📚 {d.datos.length} datos investigados{elegidos.size ? ` · ${elegidos.size} elegidos para el guion` : ''} · {usadas.length} fuentes <span className="text-slate-500">({d.pais})</span>
      </button>
      {abierto && (
        <div className="mt-2 space-y-2">
          <div className="space-y-1">
            {d.datos.map((x, i) => (
              <div key={i} className={`text-[11px] text-slate-300 ${elegidos.size && !elegidos.has(i + 1) ? 'opacity-40' : ''}`}>
                {i + 1}. {x.dato} <span className="text-slate-500">[{Array.from(new Set(x.apoyos.map(a => a.fuente))).join(', ')}]</span>
                {elegidos.get(i + 1) === 'directo' && <span className="ml-1 px-1.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">elegido · se aplica</span>}
                {elegidos.get(i + 1) === 'analogia' && <span className="ml-1 px-1.5 rounded bg-indigo-500/15 text-indigo-300 text-[10px]">elegido · solo por analogía</span>}
                {x.unaFuente && <span className="ml-1 px-1.5 rounded bg-amber-500/15 text-amber-300 text-[10px]">una sola fuente</span>}
              </div>
            ))}
          </div>
          <div className="border-t border-[#3a3a3c] pt-2 space-y-0.5">
            {usadas.map(f => (
              <div key={f.n} className="text-[10px] text-slate-400 truncate" title={f.url}>[{f.n}] {f.titulo} <span className="text-slate-500 select-all">{f.url}</span></div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Progreso ({ run }: { run: EstadoCrear }) {
  // Un guion propio «como el original» no se reescribe: no pasa por los 3 guiones.
  const pasos = PASOS.filter(p => (!p.solo || p.solo.includes(run.fuente)) &&
    !(p.id === 'guiones' && run.fuente === 'guion' && run.minutos == null) &&
    (!p.planLegal || conPlanLegal(run.estilo)))
  const actual = pasos.findIndex(p => p.id === run.paso)
  return (
    <div className="flex items-center gap-1 mb-4 flex-wrap">
      {pasos.map((p, i) => {
        const hecho = i < actual || run.paso === 'listo'
        const ahora = i === actual && run.paso !== 'listo'
        return (
          <div key={p.id} className={`text-[10px] px-2 py-1 rounded-full border ${
            hecho ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
              : ahora ? (run.error ? 'bg-rose-600/20 border-rose-500/50 text-rose-300' : 'bg-indigo-600/30 border-indigo-400/60 text-indigo-200 animate-pulse')
                : 'border-[#3a3a3c] text-slate-600'}`}>
            {hecho ? '✓ ' : ahora && run.error ? '✕ ' : ''}{p.etiqueta}
          </div>
        )
      })}
    </div>
  )
}

// ── EL PLAN LEGAL JUNTO A LAS 2 PROPUESTAS ─────────────────────────────────────────────────────

/**
 * EL INICIO DE UN GUION (John, 07-11-2026: «solo debe poderse leer el mero intro o menos de la mitad»): las
 * frases que caben en el 40 % de sus palabras, y al menos dos. Para elegir rápido entre las 2 versiones.
 */
export function inicioDe (texto: string): string {
  const frases = texto.split(/(?<=[.!?…])\s+/).filter(Boolean)
  const tope = Math.max(25, Math.round(texto.split(/\s+/).filter(Boolean).length * 0.4))
  const out: string[] = []
  let n = 0
  for (const f of frases) {
    const w = f.split(/\s+/).filter(Boolean).length
    if (out.length >= 2 && n + w > tope) break
    out.push(f); n += w
  }
  return out.join(' ') + (out.length < frases.length ? ' …' : '')
}

/** De qué se acusa en el guion y de dónde sale cada pena, para comprobarlo antes de gastar la voz. */
function PlanDelGuion ({ e }: { e: EstadoPlanLegal }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <div className={`${caja} p-3 mb-3`}>
      <button onClick={() => setAbierto(!abierto)} className="w-full text-left text-[11px] text-amber-200">
        {abierto ? '▾' : '▸'} ⚖ Plan: {e.escenas.map(x => x.delito).join(' · ')} <span className="text-slate-500">({e.coste.llamadas} llamadas a la IA)</span>
      </button>
      {abierto && (
        <div className="mt-2 space-y-1.5 text-[11px] text-slate-300">
          {e.escenas.map((x, i) => (
            <div key={i}>
              <span className="text-white">{x.delito}</span> <span className="text-slate-500">({x.acusado})</span> · {x.pena}
              {x.fuente ? <span className="text-slate-500"> · {x.fuente}</span> : <span className="text-slate-500"> · sin cifra citada</span>}
              <div className="text-[10px] text-slate-500">{x.escena}</div>
            </div>
          ))}
          {e.sorpresa && <div className="text-[10px] text-emerald-300/80">Sorpresa: {e.sorpresa}</div>}
          {e.giro && <div className="text-[10px] text-indigo-300/80">Giro final: {e.giro}</div>}
          {e.caidas.length > 0 && <div className="text-[10px] text-slate-600">Tumbadas por el fiscal: {e.caidas.join(' · ')}</div>}
          {e.avisos.length > 0 && <div className="text-[10px] text-amber-300/70">{e.avisos.map((a, k) => <div key={k}>⚠ {a}</div>)}</div>}
        </div>
      )}
    </div>
  )
}

export type CrearIAProps = {
  fuente: FuenteCrear; onFuente: (f: FuenteCrear) => void
  enlace: string; onEnlace: (s: string) => void
  guionPropio: string; onGuionPropio: (s: string) => void
  idea: string; onIdea: (s: string) => void
  noticia: NoticiaElegida | null; onNoticia: (n: NoticiaElegida | null) => void
  duracion: MinutosGuion | null; onDuracion: (m: MinutosGuion | null) => void
  formato: FormatoCrear; onFormato: (f: FormatoCrear) => void
  estilo: EstiloElegido; onEstilo: (e: EstiloElegido) => void
  investigar: boolean; onInvestigar: (v: boolean) => void
  pais: string; onPais: (s: string) => void
  run: EstadoCrear | null
  /** Por qué no se puede arrancar, o '' si se puede. */
  bloqueo: string
  descarga: { fase: string; porcentaje?: number; detalle?: string } | null
  onCrear: () => void
  onElegir: (i: number) => void
  onEditar: (texto: string) => void
  onPulir: () => void
  onRehacer: () => void
  onSeguir: () => void
  onReintentar: () => void
  onCancelar: () => void
  onCerrar: () => void
}

export default function CrearIA (p: CrearIAProps) {
  const run = p.run
  const enMarcha = !!run && run.paso !== 'listo' && !run.error
  // Las fichas de estilo (fase 1 de docs/ESTILOS-NARRATIVOS.md) se gestionan aqui dentro.
  const [vista, setVista] = useState<'crear' | 'estilos'>('crear')

  if (run) {
    return (
      <div className="w-full max-w-3xl">
        <Progreso run={run} />
        {run.paso === 'elegir' && !run.error ? (
          <div>
            {run.estilo.id && <div className="text-[11px] text-indigo-300 mb-2">🎭 Escrito con el estilo «{run.estilo.nombre}»</div>}
            {run.propuestas.length > 1 && (
              <div className={`grid ${run.propuestas.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-2 mb-3`}>
                {run.propuestas.map((pr, i) => (
                  <button key={i} disabled={!!pr.error} onClick={() => p.onElegir(i)}
                    className={`text-left p-3 rounded-xl border text-[11px] leading-snug ${run.planLegal ? 'max-h-[240px]' : 'h-[120px]'} overflow-hidden transition-all ${
                      run.elegida === i ? 'border-indigo-400 bg-indigo-600/15 text-slate-100' : 'border-[#3a3a3c] bg-[#1C1C1E] text-slate-400 hover:border-slate-500'
                    } disabled:opacity-40`}>
                    <div className="font-bold text-[10px] uppercase tracking-wider mb-1 text-indigo-300">Propuesta {String.fromCharCode(65 + i)}</div>
                    {pr.texto && <div className="text-[10px] mb-1 text-slate-500"><Duracion caracteres={pr.texto.length} minutos={run.minutos} /></div>}
                    {pr.error ? <span className="text-rose-400">{pr.error}</span> : run.planLegal ? inicioDe(pr.texto) : pr.texto.slice(0, 220) + '…'}
                  </button>
                ))}
              </div>
            )}
            <textarea value={run.texto} onChange={e => p.onEditar(e.target.value)} disabled={run.puliendo}
              className={`w-full min-h-[260px] ${caja} p-4 text-white text-[13px] leading-relaxed font-sans resize-y mb-2 focus:border-indigo-500/50 focus:outline-none`} />
            <div className="text-[10px] text-slate-500 mb-3">{run.texto.length.toLocaleString('es-ES')} caracteres · <Duracion caracteres={run.texto.length} minutos={run.minutos} />. Puedes editarlo: la voz leerá exactamente este texto.</div>
            {run.avisos.length > 0 && <div className="text-[11px] text-amber-300 mb-3 space-y-1">{run.avisos.map((a, i) => <div key={i}>⚠ {a}</div>)}</div>}
            {run.dosier && run.dosier.datos.length > 0 && <FuentesDelDosier d={run.dosier} />}
            {run.planLegal && <PlanDelGuion e={run.planLegal} />}
            <div className="flex gap-2">
              <button onClick={p.onPulir} disabled={run.puliendo || !run.texto.trim()} className="px-3 py-2.5 rounded-xl border border-[#3a3a3c] text-[12px] text-slate-200 hover:bg-[#2c2c2e] disabled:opacity-40">
                {run.puliendo ? 'Puliendo…' : '✨ Pulir para la voz'}</button>
              {run.propuestas.length > 1 && <button onClick={p.onRehacer} disabled={run.puliendo} className="px-3 py-2.5 rounded-xl border border-[#3a3a3c] text-[12px] text-slate-200 hover:bg-[#2c2c2e] disabled:opacity-40">↻ Rehacer {run.propuestas.length === 2 ? 'las 2' : 'los 3'}</button>}
              <button onClick={p.onCancelar} className="px-3 py-2.5 rounded-xl border border-[#3a3a3c] text-[12px] text-slate-400 hover:bg-[#2c2c2e]">Cancelar</button>
              <button onClick={p.onSeguir} disabled={run.puliendo || !run.texto.trim()}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-[13px] font-medium disabled:opacity-40">
                Seguir: voz y montaje →</button>
            </div>
            <p className="text-center text-[10px] text-slate-600 mt-2">Al seguir se gastan créditos de ElevenLabs y el montaje tarda unos minutos.</p>
          </div>
        ) : (
          <div className={`${caja} p-6 text-center`}>
            {run.error ? (
              <>
                <div className="text-rose-300 text-sm font-medium mb-2">No se pudo terminar el paso «{PASOS.find(x => x.id === run.paso)?.etiqueta}»</div>
                <div className="text-[12px] text-slate-400 mb-4 whitespace-pre-line">{run.error}</div>
                <div className="flex gap-2 justify-center">
                  <button onClick={p.onReintentar} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-[12px]">↻ Reintentar este paso</button>
                  <button onClick={p.onCerrar} className="px-4 py-2 rounded-xl border border-[#3a3a3c] text-slate-300 text-[12px]">Seguir a mano en el editor</button>
                </div>
              </>
            ) : run.paso === 'listo' ? (
              <>
                <div className="text-emerald-300 text-sm font-medium mb-2">✓ Video montado</div>
                {run.avisos.length > 0 && <div className="text-[11px] text-amber-300 mb-3 space-y-1">{run.avisos.map((a, i) => <div key={i}>⚠ {a}</div>)}</div>}
                <button onClick={p.onCerrar} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-[12px]">Abrir en el editor</button>
              </>
            ) : (
              <>
                <div className="w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <div className="text-slate-200 text-sm mb-1">{run.detalle || 'Trabajando…'}</div>
                {run.paso === 'descargar' && p.descarga && typeof p.descarga.porcentaje === 'number' && (
                  <div className="w-64 mx-auto h-1.5 bg-[#3a3a3c] rounded-full mt-2 overflow-hidden"><div className="h-full bg-indigo-500" style={{ width: `${p.descarga.porcentaje}%` }} /></div>
                )}
                {run.cancelado
                  ? <div className="text-[11px] text-amber-300 mt-3">Se para al terminar este paso.</div>
                  : <button onClick={p.onCancelar} className="mt-4 px-3 py-1.5 rounded-lg border border-[#3a3a3c] text-[11px] text-slate-400 hover:bg-[#2c2c2e]">Cancelar</button>}
              </>
            )}
          </div>
        )}
      </div>
    )
  }

  if (vista === 'estilos') return <EstilosNarrativos onVolver={() => setVista('crear')} />

  return (
    <div className="w-full max-w-2xl">
      <div className="flex justify-end mb-2">
        <button onClick={() => setVista('estilos')} className="text-[11px] text-slate-400 hover:text-white border border-[#3a3a3c] rounded-lg px-2.5 py-1">🎭 Estilos narrativos</button>
      </div>
      <div className={`flex gap-1 mb-5 ${caja} p-1`}>
        {([
          { id: 'enlace', label: '🔗 Enlace de video' },
          { id: 'tendencias', label: '📰 Desde Tendencias' },
          { id: 'guion', label: '📄 Guion propio' },
          { id: 'idea', label: '💡 Idea' },
        ] as const).map(t => (
          <button key={t.id} onClick={() => p.onFuente(t.id)} disabled={enMarcha}
            className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
              p.fuente === t.id ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30' : 'text-slate-500 hover:text-slate-300 hover:bg-[#3a3a3c]/30'}`}>{t.label}</button>
        ))}
      </div>

      {p.fuente === 'enlace' && (
        <div className="mb-4">
          <input type="text" value={p.enlace} onChange={e => p.onEnlace(e.target.value)}
            placeholder="Pega el enlace de un video de YouTube, TikTok o Instagram…"
            className={`w-full ${caja} p-4 text-white text-sm font-sans focus:border-indigo-500/50 focus:outline-none`} />
          <div className="text-[10px] text-slate-500 mt-1.5">Lo descarga, lo transcribe con Whisper, corrige lo que oyó mal y escribe 3 guiones. Del original se copian como mucho sus primeras 5 palabras; con un estilo, ninguna: manda el gancho del estilo.</div>
        </div>
      )}
      {p.fuente === 'tendencias' && <ElegirNoticia noticia={p.noticia} onNoticia={p.onNoticia} />}
      {p.fuente === 'idea' && (
        <div className="mb-4">
          <textarea value={p.idea} onChange={e => p.onIdea(e.target.value)}
            placeholder="Escribe la idea del vídeo. Por ejemplo: ¿qué pasaría legalmente si te conviertes en el Hombre Araña y empiezas a arrestar criminales y a dañar propiedades ajenas?"
            className={`w-full min-h-[110px] ${caja} p-4 text-white text-sm font-sans resize-y focus:border-indigo-500/50 focus:outline-none`} />
          <div className="text-[10px] text-slate-500 mt-1.5">Sin vídeo de origen: Cipher investiga la idea en la web y escribe 3 guiones solo con datos comprobados. Si la investigación no saca ninguno, no escribe nada.</div>
        </div>
      )}
      {p.fuente === 'guion' && (
        <textarea value={p.guionPropio} onChange={e => p.onGuionPropio(e.target.value)} placeholder="Pega tu guion aquí. Con «como el original» se usa tal cual; con otra duración se ajusta a ella en 3 versiones."
          className={`w-full min-h-[160px] ${caja} p-4 text-white text-sm font-sans resize-y mb-4 focus:border-indigo-500/50 focus:outline-none`} />
      )}

      <div className="grid grid-cols-2 gap-3 mb-5">
        <div>
          <label className="block text-[11px] text-slate-500 mb-1.5">Duración {p.fuente === 'guion' && <span className="text-slate-600">{p.duracion == null ? '(tu guion tal cual)' : '(se ajusta tu guion)'}</span>}</label>
          <div className={`flex flex-wrap gap-1 ${caja} rounded-lg p-1`}>
            {DURACIONES.map(m => {
              // El plan legal, por ahora, solo para 1 y 3 minutos (John, 07-11-2026).
              const fuera = conPlanLegal(p.estilo) && m !== 1 && m !== 3
              return <button key={m} onClick={() => p.onDuracion(m)} disabled={fuera} title={fuera ? 'El plan legal solo se hace de 1 o 3 minutos' : undefined}
                className={`${chip(p.duracion === m)} disabled:opacity-30 disabled:cursor-not-allowed`}>{etiquetaDeDuracion(m)}</button>
            })}
            {p.fuente !== 'idea' && <button onClick={() => p.onDuracion(null)} className={chip(p.duracion === null)} title="Sin límite: la longitud la decide el texto de origen">como el original</button>}
          </div>
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1.5">Formato</label>
          <div className={`grid grid-cols-3 gap-1 ${caja} rounded-lg p-1`}>
            {FORMATOS.map(f => <button key={f.id} onClick={() => p.onFormato(f.id)} className={chip(p.formato === f.id, 'violet')}>{f.etiqueta}</button>)}
          </div>
        </div>
      </div>

      <EstiloYDatos {...p} />

      <button onClick={p.onCrear} disabled={!!p.bloqueo}
        className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-sm font-medium flex items-center justify-center gap-2 hover:from-indigo-500 hover:to-violet-500 transition-all shadow-lg shadow-indigo-600/20 disabled:opacity-40 disabled:cursor-not-allowed">
        ▶ Crear video
      </button>
      <p className="text-center text-[10px] text-slate-500 mt-2">{p.bloqueo || 'Crea un proyecto nuevo y se para una vez, en el guion, antes de gastar voz.'}</p>
    </div>
  )
}

/** El panel izquierdo de «Crear IA»: mezcla, voz y efectos, todos de verdad. */
export function AjustesCrear (p: {
  pesos: number[]; onPeso: (indice: number, valor: number) => void; hayVideo: boolean; bloqueado: boolean
  voces: any[]; vozId: string; onVoz: (id: string) => void
  transiciones: number; onTransiciones: (pct: number) => void
}) {
  // Los indices son los del editor: [Original, Stock, IA, Visuales, Motion]. IA no se ofrece.
  const filas: Array<{ i: number; nombre: string; color: string; rgb: string }> = [
    { i: 0, nombre: 'Original', color: 'bg-emerald-500', rgb: '16,185,129' },
    { i: 1, nombre: 'Stock', color: 'bg-sky-500', rgb: '14,165,233' },
    { i: 3, nombre: 'Visuales', color: 'bg-slate-300', rgb: '203,213,225' },
    { i: 4, nombre: 'Motion IA', color: 'bg-rose-500', rgb: '244,63,94' },
  ]
  const total = filas.reduce((t, f) => t + (p.pesos[f.i] || 0), 0)
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
      <div>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Mezcla del montaje</div>
        <div className="space-y-2.5">
          {filas.map(f => {
            const apagado = f.i === 0 && !p.hayVideo
            const v = apagado ? 0 : (p.pesos[f.i] || 0)
            return (
              <div key={f.i}>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${f.color} flex-shrink-0`} />
                  <span className="text-[11px] text-slate-400 w-16">{f.nombre}</span>
                  <input type="range" min={0} max={100} value={v} disabled={p.bloqueado || apagado}
                    onChange={e => p.onPeso(f.i, parseInt(e.target.value))}
                    className="flex-1 h-1 rounded-lg appearance-none cursor-pointer disabled:cursor-not-allowed"
                    style={{ background: `linear-gradient(to right, rgb(${f.rgb}) ${v}%, rgb(30, 41, 59) 0%)` }} />
                  <span className="font-mono text-[10px] text-slate-300 w-8 text-right">{v}%</span>
                </div>
                {apagado && <div className="text-[9px] text-slate-600 pl-4 mt-0.5">Solo con un enlace de video</div>}
              </div>
            )
          })}
          <div className={`text-right font-mono text-[10px] ${total === 100 ? 'text-slate-500' : 'text-rose-400'}`}>total {total}%</div>
        </div>
      </div>

      <div className="border-t border-[#3a3a3c] pt-3">
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Voz</div>
        <select value={p.vozId} onChange={e => p.onVoz(e.target.value)} disabled={p.bloqueado}
          className="w-full bg-[#0D0D0F] border border-[#3a3a3c] rounded-lg p-1.5 text-[11px] text-slate-300 mb-1">
          {p.voces.length === 0 && <option value="">Cargando voces de ElevenLabs…</option>}
          <optgroup label="ElevenLabs">
            {p.voces.map((v: any) => <option key={v.voice_id} value={v.voice_id}>{v.name}{v.is_my_voice ? ' (tuya)' : ''}</option>)}
          </optgroup>
          <optgroup label="Voice Studio">
            <option value="__voice_studio__" disabled>Voice Studio (próximamente)</option>
          </optgroup>
        </select>
        <div className="text-[9px] text-slate-600">Voice Studio se conecta cuando esté tu IA local de voces.</div>
      </div>

      <div className="border-t border-[#3a3a3c] pt-3">
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Efectos</div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] text-slate-300">Transiciones</span>
          <select value={p.transiciones} onChange={e => p.onTransiciones(Number(e.target.value))} disabled={p.bloqueado}
            className="bg-[#0D0D0F] border border-[#3a3a3c] rounded-md px-1.5 py-0.5 text-[10px] text-slate-300">
            {[0, 25, 50, 100].map(n => <option key={n} value={n}>{n === 0 ? 'ninguna' : n + ' % de los cortes'}</option>)}
          </select>
        </div>
        <div className="flex items-center justify-between opacity-50" title="CIPHER todavía no tiene sistema de música">
          <span className="text-[11px] text-slate-300">Música de fondo</span>
          <span className="text-[9px] text-slate-500">próximamente</span>
        </div>
      </div>
    </div>
  )
}
