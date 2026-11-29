import { useEffect, useRef, useState } from 'react'
import { DURACIONES, etiquetaDeDuracion, caracteresPorSegundo, type MinutosGuion } from '../../shared/duracion-guion'
import EstilosNarrativos from './EstilosNarrativos'
import type { Dosier, FormatoEstilo, RecetaEstilo, ResumenEstilo } from '../../shared/estilos-tipos'
import type { EstadoPlanLegal } from '../../shared/plan-legal-tipos'
import { NOMBRE_ORDEN, segundosDeCierre, type OrdenCortos } from '../../shared/videos-cortos'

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

/**
 * `archivo` (11-11-2026, fase 1 de docs/ESTILOS-VIDEOS-CORTOS.md): un vídeo que ya está en el PC (Descargas,
 * una grabación...). Va por el MISMO camino que un enlace, salvo la descarga: se pone en el proyecto, Whisper
 * lo transcribe, la corrección de siempre lo arregla y de ahí salen los 3 guiones.
 */
export type FuenteCrear = 'enlace' | 'archivo' | 'tendencias' | 'guion' | 'idea'
/** Las fuentes que traen un vídeo de origen: se transcribe y el original puede salir en el montaje. */
export const conVideoDeOrigen = (f: FuenteCrear | null | undefined) => f === 'enlace' || f === 'archivo'
/** El vídeo elegido del PC: la ruta real en disco y el nombre que se enseña. */
export type ArchivoCrear = { ruta: string; nombre: string; bytes?: number }
/** Lo que se acepta como vídeo del PC. Lo mismo que abre el reproductor de Cipher. */
export const EXTENSIONES_VIDEO = ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi']
export const esRutaDeVideo = (ruta: string) => EXTENSIONES_VIDEO.includes((ruta.split('.').pop() || '').toLowerCase())
export type NoticiaElegida = { clave: string; titulo: string; texto: string; origen: string }
export type PasoCrear = 'proyecto' | 'descargar' | 'transcribir' | 'plan' | 'guiones' | 'elegir' | 'voz' | 'montaje' | 'detective' | 'pegatinas' | 'listo'
/**
 * ESTILO DETECTIVE (docs/ESTILO-DETECTIVE.md, 14-11-2026): el montaje lo hace entero el motor de `detective/`
 * (tablero de corcho, transiciones de cámara, imágenes verificadas y sonidos). Solo desde un vídeo (enlace o del
 * PC) o un guion propio; Tendencias, Idea y la mezcla quedan congelados (John, 14-11-2026).
 * EL FORMATO SÍ SE ELIGE (20-11-2026, John: «sí, ponlo»): vertical u horizontal. Era solo horizontal, y los 40
 * planos nuevos del estilo solo existen en vertical. El cuadrado no vale: con él sale en vertical.
 */
export const detectiveEnVertical = (formato: FormatoCrear) => formato !== 'horizontal'
export const FUENTES_DETECTIVE: FuenteCrear[] = ['enlace', 'archivo', 'guion']
export const valeDetective = (f: FuenteCrear | null | undefined) => !!f && FUENTES_DETECTIVE.includes(f)
/** `avisos`: lo que la revisión del plan legal no pudo arreglar en esa propuesta. */
/** `orden`: con «Vídeos cortos», el orden en que esta propuesta cuenta la historia (A final, B mitad, C libre). */
export type Propuesta = { texto: string; error?: string; avisos?: string[]; orden?: OrdenCortos }
export type EstadoCrear = {
  id: number
  fuente: FuenteCrear
  paso: PasoCrear
  /** Sube con cada cambio de paso y con cada reintento: es lo que impide lanzar un paso dos veces. */
  intento: number
  /** El proyecto que creó este encadenado. Si John abre otro, el encadenado se para. */
  proyecto: string | null
  /** El video de origen: el descargado (con enlace) o el elegido del PC (con archivo, desde el primer paso). */
  video: string | null
  /** El enlace pegado al arrancar: se guarda para poder bajar el vídeo al seguir tras un apagón. */
  enlace?: string
  /** Este encadenado se reanudó tras un corte (ver `crear-ia-guardado.ts`): lo ya pagado no se repite. */
  reanudado?: boolean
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
  /**
   * ESTILO «VÍDEOS CORTOS» (docs/ESTILO-VIDEOS-CORTOS.md): solo con un vídeo de origen. Cada propuesta se
   * cuenta en otro orden y termina con un cierre del 25 % (15-30 s). Opcional: los guardados de antes no lo traen.
   */
  cortos?: boolean
  /** El paso de las imágenes (pegatinas) ya se hizo o se pidió en este vídeo, sea del tipo que sea. */
  imagenes?: boolean
  /** Estilo Detective: después de la voz, el motor de `detective/` en vez del montaje de mezcla. */
  detective?: boolean
  /** El Detective en vertical (1080×1920). Opcional: los guardados de antes no lo traen y siguen en horizontal. */
  detectiveVertical?: boolean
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
  if (!conVideoDeOrigen(fuente) && fuente !== 'guion') return `El estilo «${estilo.nombre}» lleva el plan legal: solo se hace desde un vídeo (enlace o de tu PC) o un guion pegado.`
  if (minutos !== 1 && minutos !== 3) return 'El plan legal solo se hace para vídeos de 1 o 3 minutos: elige 1 min o 3 min.'
  return ''
}

export type FormatoCrear = 'vertical' | 'horizontal' | 'square'

const PASOS: Array<{ id: PasoCrear; etiqueta: string; solo?: FuenteCrear[]; planLegal?: true; etiquetaArchivo?: string; cortos?: true; detective?: boolean }> = [
  { id: 'proyecto', etiqueta: 'Proyecto' },
  // Con un vídeo del PC no se descarga nada: el paso solo lo pone en el proyecto.
  { id: 'descargar', etiqueta: 'Descargar', solo: ['enlace', 'archivo'], etiquetaArchivo: 'Importar' },
  { id: 'transcribir', etiqueta: 'Transcribir', solo: ['enlace', 'archivo'] },
  { id: 'plan', etiqueta: 'Plan legal', planLegal: true },
  { id: 'guiones', etiqueta: '3 guiones' },
  { id: 'elegir', etiqueta: 'Tú eliges' },
  { id: 'voz', etiqueta: 'Voz' },
  { id: 'montaje', etiqueta: 'Montaje', detective: false },
  { id: 'detective', etiqueta: '🕵️ Detective', detective: true },
  // Solo «Vídeos cortos»: las imágenes recortadas encima de los clips del original (fase 5).
  { id: 'pegatinas', etiqueta: 'Pegatinas', cortos: true },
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
  // Con «Vídeos cortos», también: investigar el tema es parte del estilo (John, 9-11-2026).
  const cortos = p.cortos && conVideoDeOrigen(p.fuente)
  const siempre = p.fuente === 'idea' || cortos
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
        {siempre && <div className="text-[9px] text-emerald-300/80 mt-1">{cortos ? 'Con «Vídeos cortos» siempre se investiga: es de donde sale el cierre.' : 'Con una idea siempre se investiga: sin fuentes no se escribe.'}</div>}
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
    (!p.planLegal || conPlanLegal(run.estilo)) && (!p.cortos || !!run.cortos || !!run.imagenes) &&
    (p.detective === undefined || p.detective === !!run.detective))
  const actual = pasos.findIndex(p => p.id === run.paso)
  return (
    <div className="flex items-center gap-1 mb-4 flex-wrap">
      {/* Qué tipo de vídeo es ESTE, a la vista todo el rato: si dice «Normal», no lleva imágenes. */}
      {run.detective ? (
        <div className="text-[10px] px-2 py-1 rounded-full border font-semibold mr-1 bg-amber-600/20 border-amber-400/60 text-amber-300">
          🕵️ Detective · {run.detectiveVertical ? 'vertical' : 'horizontal'}
        </div>
      ) : conVideoDeOrigen(run.fuente) && (
        <div className={`text-[10px] px-2 py-1 rounded-full border font-semibold mr-1 ${run.cortos
          ? 'bg-emerald-600/20 border-emerald-400/60 text-emerald-300' : 'border-slate-500/60 text-slate-300'}`}>
          {run.cortos ? '✂️ Vídeos cortos · con imágenes' : 'Normal · sin imágenes'}
        </div>
      )}
      {pasos.map((p, i) => {
        const hecho = i < actual || run.paso === 'listo'
        const ahora = i === actual && run.paso !== 'listo'
        return (
          <div key={p.id} className={`text-[10px] px-2 py-1 rounded-full border ${
            hecho ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
              : ahora ? (run.error ? 'bg-rose-600/20 border-rose-500/50 text-rose-300' : 'bg-indigo-600/30 border-indigo-400/60 text-indigo-200 animate-pulse')
                : 'border-[#3a3a3c] text-slate-600'}`}>
            {hecho ? '✓ ' : ahora && run.error ? '✕ ' : ''}{run.fuente === 'archivo' && p.etiquetaArchivo ? p.etiquetaArchivo : p.etiqueta}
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

/**
 * ELEGIR UN VÍDEO DEL PC: con el botón (el diálogo de Windows) o soltándolo encima. Solo se guarda la RUTA:
 * el vídeo no se copia, se usa donde está, igual que «Importar» en el editor. Si John lo borra o lo mueve
 * antes de terminar, el paso «Importar» lo dice en vez de seguir sin él.
 */
function ElegirArchivo ({ archivo, onArchivo }: { archivo: ArchivoCrear | null; onArchivo: (a: ArchivoCrear | null) => void }) {
  const [encima, setEncima] = useState(false)
  const [aviso, setAviso] = useState('')
  const entrada = useRef<HTMLInputElement | null>(null)
  const tomar = (f: File | undefined | null) => {
    if (!f) return
    const ruta = window.electronAPI.rutaDeFichero(f) || (f as any).path || ''
    if (!ruta) { setAviso('No se pudo leer dónde está ese archivo. Prueba con el botón.'); return }
    if (!esRutaDeVideo(ruta)) { setAviso(`Eso no es un vídeo (${EXTENSIONES_VIDEO.join(', ')}).`); return }
    setAviso('')
    onArchivo({ ruta, nombre: f.name || ruta.replace(/\\/g, '/').split('/').pop() || 'video', bytes: f.size })
  }
  return (
    <div className="mb-4">
      <input ref={entrada} type="file" accept={EXTENSIONES_VIDEO.map(e => '.' + e).join(',')} className="hidden"
        onChange={e => { tomar(e.target.files?.[0]); e.target.value = '' }} />
      <div onDragOver={e => { e.preventDefault(); e.stopPropagation(); setEncima(true) }}
        onDragLeave={() => setEncima(false)}
        onDrop={e => { e.preventDefault(); e.stopPropagation(); setEncima(false); tomar(e.dataTransfer.files?.[0]) }}
        onClick={() => entrada.current?.click()}
        className={`${caja} p-5 text-center cursor-pointer transition-all ${encima ? 'border-indigo-400 bg-indigo-600/10' : 'hover:border-indigo-500/50'}`}>
        {archivo ? (
          <>
            <div className="text-sm text-white font-medium break-all">🎞️ {archivo.nombre}</div>
            <div className="text-[10px] text-slate-500 mt-1 break-all">{archivo.ruta}{archivo.bytes ? ` · ${(archivo.bytes / 1048576).toFixed(1)} MB` : ''}</div>
            <div className="text-[10px] text-indigo-300 mt-2">Pulsa o suelta otro para cambiarlo</div>
          </>
        ) : (
          <>
            <div className="text-sm text-slate-300">Suelta aquí un vídeo de tu PC</div>
            <div className="text-[10px] text-slate-500 mt-1">o pulsa para elegirlo (Descargas, una grabación…)</div>
          </>
        )}
      </div>
      {aviso && <div className="text-[11px] text-rose-300 mt-1.5">{aviso}</div>}
      <div className="text-[10px] text-slate-500 mt-1.5">Lo pone en el proyecto, lo transcribe con Whisper, corrige lo que oyó mal y escribe 3 guiones. El vídeo se usa donde está: no lo muevas hasta que termine.</div>
    </div>
  )
}

export type CrearIAProps = {
  fuente: FuenteCrear; onFuente: (f: FuenteCrear) => void
  enlace: string; onEnlace: (s: string) => void
  archivo: ArchivoCrear | null; onArchivo: (a: ArchivoCrear | null) => void
  cortos: boolean; onCortos: (v: boolean) => void
  /** Estilo Detective elegido (solo vale con enlace, vídeo del PC o guion propio). */
  detective: boolean; onDetective: (v: boolean) => void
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
  /** Poner (o rehacer) las imágenes de encima en el vídeo ya montado. */
  onPegatinas: () => void
  /** El reproductor está al lado (la pantalla de Crear IA ocupa menos de la mitad): las propuestas van en columna. */
  estrecho?: boolean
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
            {/* Mientras elige, puede encuadrar su vídeo: el reproductor está al lado y las herramientas, abajo. */}
            {conVideoDeOrigen(run.fuente) && (
              <div className="text-[11px] text-sky-300 bg-sky-500/10 border border-sky-500/30 rounded-lg px-3 py-2 mb-3">
                🎯 Mientras eliges, encuadra tu vídeo a la derecha con <b>Crop</b> y <b>Zoom</b> (barra de abajo). Lo que recortes se rellena solo con el mismo vídeo difuminado, y se aplica a todos los clips de tu vídeo.
              </div>
            )}
            {run.propuestas.length > 1 && (
              <div className={`grid ${p.estrecho ? 'grid-cols-1' : run.propuestas.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-2 mb-3`}>
                {run.propuestas.map((pr, i) => (
                  <button key={i} disabled={!!pr.error} onClick={() => p.onElegir(i)}
                    className={`text-left p-3 rounded-xl border text-[11px] leading-snug ${run.planLegal ? 'max-h-[240px]' : p.estrecho ? 'h-[76px]' : 'h-[120px]'} overflow-hidden transition-all ${
                      run.elegida === i ? 'border-indigo-400 bg-indigo-600/15 text-slate-100' : 'border-[#3a3a3c] bg-[#1C1C1E] text-slate-400 hover:border-slate-500'
                    } disabled:opacity-40`}>
                    <div className="font-bold text-[10px] uppercase tracking-wider mb-1 text-indigo-300">Propuesta {String.fromCharCode(65 + i)}{pr.orden ? <span className="normal-case text-amber-300"> · {NOMBRE_ORDEN[pr.orden]}</span> : null}</div>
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
                <div className="flex gap-2 justify-center flex-wrap">
                  {/* Un vídeo que salió «Normal» (o al que le fallaron las imágenes) las recibe aquí, sin rehacer voz ni montaje. */}
                  {conVideoDeOrigen(run.fuente) && (
                    <button onClick={p.onPegatinas} className="px-4 py-2 rounded-xl border border-emerald-500/60 text-emerald-300 text-[12px] hover:bg-emerald-600/15">
                      🖼️ {run.imagenes ? 'Volver a buscar las imágenes' : 'Poner imágenes encima de tu vídeo'}</button>
                  )}
                  <button onClick={p.onCerrar} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-[12px]">Abrir en el editor</button>
                </div>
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
  // Lo que de verdad se va a hacer: «Vídeos cortos» necesita un vídeo de origen y no se combina con el plan legal.
  const detectiveActivo = p.detective && valeDetective(p.fuente)
  const cortosActivo = p.cortos && !detectiveActivo && conVideoDeOrigen(p.fuente) && !conPlanLegal(p.estilo)

  return (
    <div className="w-full max-w-2xl">
      <div className="flex justify-end mb-2">
        <button onClick={() => setVista('estilos')} className="text-[11px] text-slate-400 hover:text-white border border-[#3a3a3c] rounded-lg px-2.5 py-1">🎭 Estilos narrativos</button>
      </div>
      <div className={`flex gap-1 mb-5 ${caja} p-1`}>
        {([
          { id: 'enlace', label: '🔗 Enlace de video' },
          { id: 'archivo', label: '📁 Vídeo de tu PC' },
          { id: 'tendencias', label: '📰 Desde Tendencias' },
          { id: 'guion', label: '📄 Guion propio' },
          { id: 'idea', label: '💡 Idea' },
        ] as const).map(t => (
          <button key={t.id} onClick={() => p.onFuente(t.id)} disabled={enMarcha || (p.detective && !valeDetective(t.id))}
            title={p.detective && !valeDetective(t.id) ? 'El estilo Detective se hace desde un vídeo o un guion propio' : undefined}
            className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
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
      {p.fuente === 'archivo' && <ElegirArchivo archivo={p.archivo} onArchivo={p.onArchivo} />}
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

      {/* EL TIPO DE VÍDEO, ARRIBA Y GRANDE (11-11-2026). Estaba más abajo, pequeño y en «Normal» de entrada: John
          hizo cuatro vídeos creyendo que eran «Vídeos cortos» y ninguno llevó imágenes. Ahora viene marcado. */}
      {valeDetective(p.fuente) && (
        <div className="mb-5">
          <div className={`grid ${conVideoDeOrigen(p.fuente) ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
            {conVideoDeOrigen(p.fuente) && <button onClick={() => { p.onDetective(false); p.onCortos(true) }} disabled={conPlanLegal(p.estilo)}
              title={conPlanLegal(p.estilo) ? 'No se combina con el plan legal' : undefined}
              className={`text-left p-3 rounded-xl border transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                cortosActivo ? 'border-emerald-400 bg-emerald-600/15' : 'border-[#3a3a3c] bg-[#1C1C1E] hover:border-slate-500'}`}>
              <div className={`text-[13px] font-semibold ${cortosActivo ? 'text-emerald-300' : 'text-slate-300'}`}>{cortosActivo ? '✓ ' : ''}✂️ Vídeos cortos</div>
              <div className="text-[10px] text-slate-400 mt-1 leading-snug">Con imágenes recortadas encima de tu vídeo, el guion en otro orden y un final con stock, Visuales y Motion.</div>
            </button>}
            <button onClick={() => { p.onDetective(false); p.onCortos(false) }}
              className={`text-left p-3 rounded-xl border transition-all ${
                !cortosActivo && !detectiveActivo ? 'border-indigo-400 bg-indigo-600/15' : 'border-[#3a3a3c] bg-[#1C1C1E] hover:border-slate-500'}`}>
              <div className={`text-[13px] font-semibold ${!cortosActivo && !detectiveActivo ? 'text-indigo-300' : 'text-slate-300'}`}>{!cortosActivo && !detectiveActivo ? '✓ ' : ''}Normal</div>
              <div className="text-[10px] text-slate-400 mt-1 leading-snug">Como siempre: sin imágenes encima, y el reparto de las barras de la izquierda.</div>
            </button>
            <button onClick={() => { p.onDetective(true); if (p.formato === 'square') p.onFormato('vertical') }}
              className={`text-left p-3 rounded-xl border transition-all ${
                detectiveActivo ? 'border-amber-400 bg-amber-600/15' : 'border-[#3a3a3c] bg-[#1C1C1E] hover:border-slate-500'}`}>
              <div className={`text-[13px] font-semibold ${detectiveActivo ? 'text-amber-300' : 'text-slate-300'}`}>{detectiveActivo ? '✓ ' : ''}🕵️ Detective</div>
              <div className="text-[10px] text-slate-400 mt-1 leading-snug">Tablero de corcho con pistas, fotos verificadas, transiciones de cámara y sonidos. En vertical u horizontal, y automático.</div>
            </button>
          </div>
          {detectiveActivo && <div className="text-[10px] text-amber-300/80 mt-1.5">
            Solo eliges el guion y el formato (9:16 o 16:9): el resto lo hace el estilo. La mezcla y las transiciones de la izquierda no cuentan. Buscar y verificar las imágenes tarda unos minutos por cada minuto de vídeo.
          </div>}
          {cortosActivo && <div className="text-[10px] text-emerald-300/80 mt-1.5">
            La propuesta A empieza por el final, la B por la mitad y la C elige el orden que más enganche. Termina con un cierre de {p.duracion ? `${segundosDeCierre(p.duracion * 60)} s` : 'la cuarta parte del vídeo (15-30 s)'}.
            {' '}El reparto lo pone el estilo (las barras no cuentan): ~70 % de tu vídeo y ~15 % de stock en el cuerpo. Las imágenes salen en vídeos verticales.
          </div>}
          {conPlanLegal(p.estilo) && <div className="text-[10px] text-amber-300/80 mt-1.5">Con el estilo del plan legal el vídeo se hace «Normal»: los dos deciden la estructura del guion.</div>}
        </div>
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
            {FORMATOS.map(f => <button key={f.id} onClick={() => p.onFormato(f.id)} disabled={detectiveActivo && f.id === 'square'}
              title={detectiveActivo && f.id === 'square' ? 'El estilo Detective sale en vertical u horizontal' : undefined}
              className={`${chip(detectiveActivo && p.formato === 'square' ? f.id === 'vertical' : p.formato === f.id, 'violet')} disabled:opacity-30 disabled:cursor-not-allowed`}>{f.etiqueta}</button>)}
          </div>
        </div>
      </div>

      <EstiloYDatos {...p} />

      <button onClick={p.onCrear} disabled={!!p.bloqueo}
        className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-sm font-medium flex items-center justify-center gap-2 hover:from-indigo-500 hover:to-violet-500 transition-all shadow-lg shadow-indigo-600/20 disabled:opacity-40 disabled:cursor-not-allowed">
        ▶ Crear video{detectiveActivo ? ' · 🕵️ Detective' : conVideoDeOrigen(p.fuente) ? (cortosActivo ? ' · ✂️ Vídeos cortos, con imágenes' : ' · Normal, sin imágenes') : ''}
      </button>
      <p className="text-center text-[10px] text-slate-500 mt-2">{p.bloqueo || 'Crea un proyecto nuevo y se para una vez, en el guion, antes de gastar voz.'}</p>
    </div>
  )
}

/** El panel izquierdo de «Crear IA»: mezcla, voz y efectos, todos de verdad. */
export function AjustesCrear (p: {
  pesos: number[]; onPeso: (indice: number, valor: number) => void; hayVideo: boolean; bloqueado: boolean
  voces: any[]; vocesClonadas?: any[]; vozId: string; onVoz: (id: string) => void
  /** El motor de voz, igual que en el editor: ElevenLabs o las voces clonadas de OmniVoice (PC de tarjeta gráfica). */
  motorVoz: 'elevenlabs' | 'omnivoice'; onMotorVoz: (m: 'elevenlabs' | 'omnivoice') => void
  estadoClonadas: 'cargando' | 'ok' | 'sin-conexion' | 'sin-configurar'; errorClonadas?: string; onActualizarClonadas: () => void
  /** Los mismos mandos de voz que el editor. La velocidad solo la obedece OmniVoice; el modelo y la estabilidad, ElevenLabs. */
  velocidad: number; onVelocidad: (v: number) => void
  estabilidad: number; onEstabilidad: (v: number) => void
  modelo: string; onModelo: (m: string) => void
  /** El estilo de Motion: mapa en las escenas con sitios (auto), todo sobre el mapamundi (mapa) u objetos. */
  estiloMotion: 'auto' | 'mapa' | 'objetos' | 'detective'; onEstiloMotion: (e: 'auto' | 'mapa' | 'objetos' | 'detective') => void
  transiciones: number; onTransiciones: (pct: number) => void
  /** El estilo de Visuales (docs/ESTILO-TABLERO.md). El tablero solo sale en vertical. */
  estiloVisuales: 'plantillas' | 'tablero'; onEstiloVisuales: (e: 'plantillas' | 'tablero') => void; vertical: boolean
  /** Estilo Detective: la mezcla, el estilo de Visuales y las transiciones no cuentan; la voz sí. */
  congelado?: boolean
  /** Intro personalizado (opcional): se aplica automáticamente al terminar de montar el vídeo. */
  introInstrucciones?: string
  onIntroInstrucciones?: (v: string) => void
  introAdjuntos?: Array<{ ruta: string; nombre: string; tipo: 'video' | 'imagen'; duracion: number }>
  onElegirAdjuntosIntro?: () => void
  onQuitarAdjuntoIntro?: (ruta: string) => void
  /** Imágenes IA realistas (NVIDIA FLUX.1-schnell) para momentos clave, 0–100%. */
  iaImagesPercent?: number
  onIaImagesPercent?: (v: number) => void
}) {
  const quieto = p.bloqueado || !!p.congelado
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
        {p.congelado && <div className="text-[10px] text-amber-300/80 mb-2">🕵️ Con el estilo Detective el montaje lo hace el estilo: estas barras no cuentan.</div>}
        <div className="space-y-2.5">
          {filas.map(f => {
            const apagado = f.i === 0 && !p.hayVideo
            const v = apagado ? 0 : (p.pesos[f.i] || 0)
            return (
              <div key={f.i}>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${f.color} flex-shrink-0`} />
                  <span className="text-[11px] text-slate-400 w-16">{f.nombre}</span>
                  <input type="range" min={0} max={100} value={v} disabled={quieto || apagado}
                    onChange={e => p.onPeso(f.i, parseInt(e.target.value))}
                    className="flex-1 h-1 rounded-lg appearance-none cursor-pointer disabled:cursor-not-allowed"
                    style={{ background: `linear-gradient(to right, rgb(${f.rgb}) ${v}%, rgb(30, 41, 59) 0%)` }} />
                  <span className="font-mono text-[10px] text-slate-300 w-8 text-right">{v}%</span>
                </div>
                {apagado && <div className="text-[9px] text-slate-600 pl-4 mt-0.5">Solo con un enlace de video</div>}
                {/* EL ESTILO DE VISUALES, aquí también (12-11-2026): John crea los vídeos desde esta pantalla, y el
                    selector solo estaba en el panel del editor, así que no había forma de elegir Tablero. */}
                {f.i === 3 && v > 0 && (
                  <div className="flex items-center gap-1.5 pl-4 mt-1.5">
                    <span className="text-[10px] text-slate-500 w-[52px]">Estilo</span>
                    {([['plantillas', 'Plantillas', 'Una plantilla distinta por escena'],
                       ['tablero', 'Tablero', 'Un solo tablero para todo el vídeo: fotos unidas por un hilo, con zoom']] as const).map(([id, nombre, ayuda]) => {
                      const sinTablero = id === 'tablero' && !p.vertical
                      const activo = (p.vertical ? p.estiloVisuales : 'plantillas') === id
                      return (
                        <button key={id} type="button" disabled={quieto || sinTablero} onClick={() => p.onEstiloVisuales(id)}
                          title={sinTablero ? 'De momento el tablero solo sale en vídeos verticales' : ayuda}
                          className={`flex-1 text-[10px] font-semibold rounded px-1 py-0.5 border transition-colors ${activo
                            ? 'bg-slate-300/20 border-slate-300 text-slate-100'
                            : 'bg-transparent border-slate-700 text-slate-400 hover:border-slate-500'} ${quieto || sinTablero ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                          {nombre}
                        </button>
                      )
                    })}
                  </div>
                )}
                {/* EL ESTILO DE MOTION, aquí también (18-11-2026): solo estaba en el editor, y desde esta pantalla
                    Motion iba siempre en Automático. Fuera de vertical el mapa no sale (es 1080 x 1920). */}
                {f.i === 4 && v > 0 && (
                  <div className="flex items-center gap-1.5 pl-4 mt-1.5">
                    <span className="text-[10px] text-slate-500 w-[52px]">Estilo</span>
                    {([['auto', 'Automático', 'La mezcla: Detective en las escenas con foto, mapa en las que nombran sitios y objetos en el resto'],
                       ['mapa', 'Mapa', 'Todas las escenas de Motion sobre el mapamundi'],
                       ['objetos', 'Objetos', 'Motion de siempre, con piezas dibujadas'],
                       ['detective', 'Detective', 'Todo Motion en estilo Detective: tablero de corcho y láminas de expediente, sin mezclarse con los otros (en horizontal, solo las escenas con foto)']] as const).map(([id, nombre, ayuda]) => {
                      // el mapa solo es vertical; Detective y Objetos valen en los dos formatos
                      const sinMapa = (id === 'mapa' || id === 'auto') && !p.vertical
                      const activo = (p.vertical || p.estiloMotion === 'detective' ? p.estiloMotion : 'objetos') === id
                      return (
                        <button key={id} type="button" disabled={quieto || sinMapa} onClick={() => p.onEstiloMotion(id)}
                          title={sinMapa ? 'De momento el mapa solo sale en vídeos verticales' : ayuda}
                          className={`flex-1 text-[10px] font-semibold rounded px-1 py-0.5 border transition-colors ${activo
                            ? 'bg-rose-500/20 border-rose-400 text-rose-100'
                            : 'bg-transparent border-slate-700 text-slate-400 hover:border-slate-500'} ${quieto || sinMapa ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                          {nombre}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
          <div className={`text-right font-mono text-[10px] ${total === 100 ? 'text-slate-500' : 'text-rose-400'}`}>total {total}%</div>
        </div>
      </div>

      <div className="border-t border-[#3a3a3c] pt-3">
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Voz</div>
        {/* EL MISMO APARTADO QUE EN EL EDITOR (18-11-2026): dos pestañas, y cada una con su lista. Las clonadas
            traen su luz de estado y un botón para volver a pedirlas sin cerrar CIPHER. */}
        <div className="grid grid-cols-2 gap-1 bg-[#0D0D0F] border border-[#3a3a3c] rounded-lg p-0.5 mb-1.5">
          {([['elevenlabs', 'ElevenLabs'], ['omnivoice', 'Voces clonadas']] as const).map(([id, nombre]) => (
            <button key={id} type="button" disabled={p.bloqueado} onClick={() => p.onMotorVoz(id)}
              className={`text-[10px] font-bold rounded-md py-1 transition-colors ${p.bloqueado ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${
                p.motorVoz === id ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/30' : 'text-slate-500 hover:text-slate-300 border border-transparent'}`}>
              {nombre}
            </button>
          ))}
        </div>
        {p.motorVoz === 'omnivoice' ? (
          <>
            <div className="flex items-start justify-between gap-2 text-[10px] mb-1.5">
              <div className="flex items-start gap-1.5 min-w-0">
                <span className={`mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                  p.estadoClonadas === 'ok' ? 'bg-emerald-500' : p.estadoClonadas === 'cargando' ? 'bg-amber-400 animate-pulse' : 'bg-rose-500'}`} />
                <span className={p.estadoClonadas === 'ok' ? 'text-emerald-400' : p.estadoClonadas === 'cargando' ? 'text-amber-300' : 'text-rose-400'}>
                  {p.estadoClonadas === 'ok' && `Conectado a la PC de tarjeta gráfica · ${(p.vocesClonadas || []).length} voces`}
                  {p.estadoClonadas === 'cargando' && 'Buscando la PC de tarjeta gráfica…'}
                  {p.estadoClonadas === 'sin-conexion' && 'Sin conexión. ¿Está encendida la PC de tarjeta gráfica y abierto el puente de OmniVoice?'}
                  {p.estadoClonadas === 'sin-configurar' && 'Falta configurar el puente de OmniVoice en el .env.'}
                </span>
              </div>
              <button type="button" onClick={p.onActualizarClonadas} disabled={p.estadoClonadas === 'cargando'} title={p.errorClonadas || 'Volver a pedir las voces clonadas'}
                className="flex-shrink-0 px-2 py-0.5 rounded border border-[#3a3a3c] text-slate-300 hover:bg-[#3a3a3c] disabled:opacity-40 cursor-pointer">
                Actualizar
              </button>
            </div>
            <select value={(p.vocesClonadas || []).some((v: any) => v.voice_id === p.vozId) ? p.vozId : ''} onChange={e => p.onVoz(e.target.value)}
              disabled={p.bloqueado || !(p.vocesClonadas || []).length}
              className="w-full bg-[#0D0D0F] border border-[#3a3a3c] rounded-lg p-1.5 text-[11px] text-slate-300 mb-1 disabled:opacity-50">
              {!(p.vocesClonadas || []).some((v: any) => v.voice_id === p.vozId) &&
                <option value="">{(p.vocesClonadas || []).length ? 'Elige una voz clonada' : 'Sin voces clonadas a la vista'}</option>}
              {(p.vocesClonadas || []).map((v: any) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
            </select>
            {/* OmniVoice acepta de 0,7 a 1,3: fuera de ahí el puente lo recorta. */}
            <div className="flex items-center gap-2 mt-1.5">
              <span className="text-[10px] text-slate-400 w-16">Velocidad</span>
              <input type="range" min={0.7} max={1.3} step={0.05} value={Math.min(1.3, Math.max(0.7, p.velocidad))} disabled={p.bloqueado}
                onChange={e => p.onVelocidad(parseFloat(e.target.value))} className="flex-1 h-1 rounded-lg appearance-none cursor-pointer bg-slate-800 disabled:cursor-not-allowed" />
              <span className="font-mono text-[10px] text-indigo-300 w-9 text-right">{Math.min(1.3, Math.max(0.7, p.velocidad)).toFixed(2)}x</span>
            </div>
          </>
        ) : (
          <>
          <select value={p.voces.some((v: any) => v.voice_id === p.vozId) ? p.vozId : ''} onChange={e => p.onVoz(e.target.value)} disabled={p.bloqueado}
            className="w-full bg-[#0D0D0F] border border-[#3a3a3c] rounded-lg p-1.5 text-[11px] text-slate-300 mb-1">
            {!p.voces.some((v: any) => v.voice_id === p.vozId) && <option value="">{p.voces.length ? 'Elige una voz' : 'Cargando voces de ElevenLabs…'}</option>}
            {p.voces.map((v: any) => <option key={v.voice_id} value={v.voice_id}>{v.name}{v.is_my_voice ? ' (tuya)' : ''}</option>)}
          </select>
          <div className="flex items-center gap-2 mt-1.5">
            <span className="text-[10px] text-slate-400 w-16">Estabilidad</span>
            <input type="range" min={0} max={100} value={p.estabilidad} disabled={p.bloqueado}
              onChange={e => p.onEstabilidad(parseInt(e.target.value))} className="flex-1 h-1 rounded-lg appearance-none cursor-pointer bg-slate-800 disabled:cursor-not-allowed" />
            <span className="font-mono text-[10px] text-indigo-300 w-9 text-right">{p.estabilidad}%</span>
          </div>
          <div className="flex items-center gap-2 mt-1.5">
            <span className="text-[10px] text-slate-400 w-16">Modelo</span>
            <select value={p.modelo} onChange={e => p.onModelo(e.target.value)} disabled={p.bloqueado}
              className="flex-1 bg-[#0D0D0F] border border-[#3a3a3c] rounded-md px-1.5 py-0.5 text-[10px] text-slate-300">
              <option value="Eleven Multilingual v2">Eleven Multilingual v2</option>
              <option value="Eleven English v1">Eleven English v1</option>
              <option value="Eleven Turbo v2">Eleven Turbo v2</option>
            </select>
          </div>
          </>
        )}
      </div>

      <div className="border-t border-[#3a3a3c] pt-3">
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Efectos</div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] text-slate-300">Transiciones</span>
          <select value={p.transiciones} onChange={e => p.onTransiciones(Number(e.target.value))} disabled={quieto}
            className="bg-[#0D0D0F] border border-[#3a3a3c] rounded-md px-1.5 py-0.5 text-[10px] text-slate-300">
            {[0, 25, 50, 100].map(n => <option key={n} value={n}>{n === 0 ? 'ninguna' : n + ' % de los cortes'}</option>)}
          </select>
        </div>
        {p.onIaImagesPercent && (
          <div className="flex items-center gap-2 mb-2" title="Genera fotografías fotorrealistas con NVIDIA FLUX.1-schnell para los momentos clave del guion">
            <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" />
            <span className="text-[10px] font-semibold text-amber-200 w-20 select-none">IA Imágenes</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={p.iaImagesPercent ?? 0}
              disabled={quieto}
              onChange={e => p.onIaImagesPercent?.(parseInt(e.target.value))}
              className="flex-1 h-1 rounded-lg appearance-none cursor-pointer bg-slate-800 accent-amber-400 disabled:cursor-not-allowed"
            />
            <span className="font-mono text-[10px] text-amber-300 font-bold w-8 text-right">{p.iaImagesPercent ?? 0}%</span>
          </div>
        )}
        <div className="flex items-center justify-between opacity-50" title="CIPHER todavía no tiene sistema de música">
          <span className="text-[11px] text-slate-300">Música de fondo</span>
          <span className="text-[9px] text-slate-500">próximamente</span>
        </div>
      </div>

      {p.onIntroInstrucciones && (
        <div className="border-t border-[#3a3a3c] pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider">✦ Intro personalizado (opcional)</span>
            {p.onElegirAdjuntosIntro && (
              <button
                type="button"
                onClick={p.onElegirAdjuntosIntro}
                disabled={p.bloqueado}
                className="px-2 py-0.5 rounded bg-[#242426] hover:bg-[#2c2c2e] border border-emerald-500/35 text-[10px] text-emerald-200 disabled:opacity-40"
              >
                + Clip / Imagen
              </button>
            )}
          </div>
          <textarea
            value={p.introInstrucciones || ''}
            onChange={e => p.onIntroInstrucciones?.(e.target.value)}
            disabled={p.bloqueado}
            rows={2}
            placeholder="Ej: Los primeros 3s muy rápidos estilo collage con imágenes del tema, y del 3 al 6 usa el clip adjunto…"
            className="w-full resize-none rounded-lg bg-[#0D0D0F] border border-[#3a3a3c] focus:border-emerald-500/60 focus:outline-none px-2 py-1.5 text-[11px] text-slate-200 placeholder-slate-500 disabled:opacity-50"
          />
          {p.introAdjuntos && p.introAdjuntos.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {p.introAdjuntos.map(a => (
                <span key={a.ruta} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#242426] border border-[#3a3a3c] text-[10px] text-slate-200 max-w-full">
                  <span className="truncate max-w-[130px]" title={a.ruta}>{a.tipo === 'imagen' ? '🖼️' : '🎬'} {a.nombre}</span>
                  {p.onQuitarAdjuntoIntro && (
                    <button type="button" onClick={() => p.onQuitarAdjuntoIntro?.(a.ruta)} disabled={p.bloqueado} className="text-slate-400 hover:text-rose-300">×</button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
