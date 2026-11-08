import { useEffect, useState } from 'react'
import type { ArchivoCarpeta, Dosier, Estilo, Ficha, Lote, Progreso, ProgresoInvestigacion, ResumenEstilo, ResumenLote, VideoElegible } from '../../shared/estilos-tipos'

/**
 * ESTILOS NARRATIVOS · la pantalla de la fase 1 (docs/ESTILOS-NARRATIVOS.md).
 *
 * Crear, leer, corregir, renombrar y borrar FICHAS DE ESTILO. Una ficha sale de 5 a 10 videos
 * de un canal: como engancha, como ordena, su tono, sus puntos fuertes, hacia que temas tira,
 * que datos usa y las muletillas que no se copian. Toda la logica esta en `main/estilos.ts`;
 * aqui solo se pinta. Se usa en Crear IA («Estilo narrativo»). Desde el 06-11-2026 tambien sale de
 * una carpeta de videos (TikTok, Facebook...), transcritos con Whisper y guardados 5 dias.
 */

const caja = 'bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl'
const boton = 'px-3 py-2 rounded-xl border border-[#3a3a3c] text-[12px] text-slate-200 hover:bg-[#2c2c2e] disabled:opacity-40'
const principal = 'px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-[12px] font-medium disabled:opacity-40'
const campo = 'w-full bg-[#0D0D0F] border border-[#3a3a3c] rounded-lg p-2 text-[12px] text-slate-200 leading-relaxed font-sans resize-y focus:border-indigo-500/50 focus:outline-none'

const MIN = 5
const MAX = 10

// ── LO QUE SE ESTA CREANDO VIVE FUERA DEL COMPONENTE ─────────────────────────────────────
// Crear una ficha tarda unos 2 minutos. Si John vuelve a Crear video y entra otra vez, el
// componente se monta de nuevo: el progreso y el resultado tienen que seguir ahi.
const almacen = {
  corriendo: false,
  /** Transcribir una carpeta o escribir una ficha: los dos avisan por el mismo canal. */
  trabajo: 'ficha' as 'ficha' | 'transcribir',
  progreso: null as Progreso | null,
  resultado: null as null | { success: boolean; error?: string; cancelado?: boolean; estilo?: Estilo; lote?: Lote },
  oyentes: new Set<() => void>()
}
const avisar = () => { for (const f of almacen.oyentes) f() }
let enganchado = false
function engancharProgreso () {
  if (enganchado || !window.electronAPI?.onEstilosProgreso) return
  enganchado = true
  window.electronAPI.onEstilosProgreso(p => { almacen.progreso = p; avisar() })
}
async function correr (trabajo: 'ficha' | 'transcribir', tarea: () => Promise<NonNullable<typeof almacen.resultado>>) {
  almacen.corriendo = true
  almacen.trabajo = trabajo
  almacen.progreso = null
  almacen.resultado = null
  avisar()
  try {
    almacen.resultado = await tarea()
  } catch (e: any) {
    almacen.resultado = { success: false, error: e?.message || String(e) }
  } finally {
    almacen.corriendo = false
    avisar()
  }
}
function lanzar (nombre: string, canal: string, videos: VideoElegible[]) {
  return correr('ficha', () => window.electronAPI.estilosCrear({
    nombre, canal: canal || undefined,
    videos: videos.map(v => ({ url: v.url, id: v.id, titulo: v.titulo, segundos: v.segundos, vistas: v.vistas, canal: v.canal }))
  }))
}

const mmss = (s: number | null) => s == null ? '¿?' : s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const vistas = (v: number | null) => v == null ? '' : v >= 1e6 ? (Math.round(v / 1e5) / 10).toLocaleString('es-ES') + ' M' : v >= 1e3 ? Math.round(v / 1e3) + ' mil' : String(v)
const fecha = (iso: string) => { try { return new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }) } catch { return iso } }
const palabras = (t: string) => t.trim() ? t.trim().split(/\s+/).length : 0

const FORMA: Array<{ k: keyof Ficha['forma']; etiqueta: string }> = [
  { k: 'gancho', etiqueta: 'Gancho' }, { k: 'estructura', etiqueta: 'Estructura' }, { k: 'ritmo', etiqueta: 'Ritmo' },
  { k: 'tono', etiqueta: 'Tono' }, { k: 'puentes', etiqueta: 'Frases puente' }, { k: 'espectador', etiqueta: 'Cómo le habla al espectador' },
  { k: 'cierre', etiqueta: 'Cierre' }
]
const LISTAS: Array<{ k: 'puntosFuertes' | 'temas' | 'tipoDeInformacion' | 'ticsQueNoSeCopian'; etiqueta: string; ayuda: string }> = [
  { k: 'puntosFuertes', etiqueta: 'Puntos fuertes', ayuda: 'Qué hace que el canal funcione.' },
  { k: 'temas', etiqueta: 'Hacia dónde tira', ayuda: 'Temas y ángulos.' },
  { k: 'tipoDeInformacion', etiqueta: 'Tipo de información', ayuda: 'Qué clase de datos usa.' },
  { k: 'ticsQueNoSeCopian', etiqueta: 'Muletillas que NO se copian', ayuda: 'Saludo, despedida y frases de marca: están para prohibirlas.' }
]

/** Una ficha abierta: se lee y se corrige a mano. */
function FichaAbierta ({ estilo, onGuardado, onBorrado, onCerrar }: {
  estilo: Estilo; onGuardado: (e: Estilo) => void; onBorrado: () => void; onCerrar: () => void
}) {
  const [nombre, setNombre] = useState(estilo.nombre)
  const [ficha, setFicha] = useState<Ficha>(estilo.ficha)
  const [listas, setListas] = useState<Record<string, string>>(() =>
    Object.fromEntries(LISTAS.map(l => [l.k, estilo.ficha[l.k].join('\n')])))
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [verVideos, setVerVideos] = useState(false)
  const m = estilo.medidas

  // La receta se guarda sola con su interruptor: no cuenta como cambio pendiente.
  const sinReceta = (f: Ficha) => { const { receta: _r, ...resto } = f; return JSON.stringify(resto) }
  const cambiado = nombre !== estilo.nombre || sinReceta(ficha) !== sinReceta(estilo.ficha) ||
    LISTAS.some(l => listas[l.k] !== estilo.ficha[l.k].join('\n'))

  // EL PLAN LEGAL POR ACTOS (receta «legal-actos»). Se guarda al momento y no toca nada más de la
  // ficha; «Guardar cambios» no la manda, así que tampoco la quita (main/estilos.ts, `actualizarEstilo`).
  const cambiarReceta = async (activar: boolean) => {
    setGuardando(true); setAviso('')
    const r = await window.electronAPI.estilosActualizar({ id: estilo.id, cambios: { ficha: { receta: activar ? 'legal-actos' : null } } })
    setGuardando(false)
    if (r.success && r.estilo) { onGuardado(r.estilo); setAviso(activar ? '✓ Plan legal activado' : '✓ Plan legal quitado') }
    else setAviso(r.error || 'No se pudo cambiar')
  }

  const guardar = async () => {
    setGuardando(true); setAviso('')
    const cambios: Partial<Ficha> = { forma: ficha.forma, bloquePrompt: ficha.bloquePrompt }
    for (const l of LISTAS) (cambios as any)[l.k] = listas[l.k].split('\n').map(x => x.trim()).filter(Boolean)
    const r = await window.electronAPI.estilosActualizar({ id: estilo.id, cambios: { nombre, ficha: cambios } })
    setGuardando(false)
    if (r.success && r.estilo) { onGuardado(r.estilo); setAviso('✓ Guardado') } else setAviso(r.error || 'No se pudo guardar')
  }
  const borrar = async () => {
    if (!window.confirm(`¿Borrar la ficha «${estilo.nombre}»? No se puede deshacer.`)) return
    const r = await window.electronAPI.estilosBorrar({ id: estilo.id })
    if (r.success) onBorrado(); else setAviso('No se pudo borrar')
  }

  return (
    <div className="space-y-3">
      <div className={`${caja} p-4`}>
        <div className="flex items-center gap-2 mb-2">
          <input value={nombre} onChange={e => setNombre(e.target.value)} className={`${campo} text-[14px] font-medium`} />
          <button onClick={onCerrar} className={boton}>← Lista</button>
        </div>
        <div className="text-[11px] text-slate-400">
          {estilo.canal} · {estilo.videos.length} vídeos · creada {fecha(estilo.creado)}
          {' · '}<span className="text-indigo-300">ficha {estilo.formato === 'corto' ? 'corta' : 'larga'}, de vídeos de unos {mmss(estilo.medidas.segundos)}: se adapta a la duración que elijas</span>
          {estilo.modelo?.tokensEntrada ? ` · ${estilo.modelo.proveedor}, ${estilo.modelo.tokensEntrada.toLocaleString('es-ES')} tokens leídos` : ` · ${estilo.modelo?.proveedor || ''}`}
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {[`${m.ppm} palabras/min`, `${m.pausasPorMinuto} pausas/min`,
            m.palabrasPorFrase != null ? `${m.palabrasPorFrase} palabras por frase` : null,
            m.preguntasPorMinuto != null ? `${m.preguntasPorMinuto} preguntas/min` : null,
            `${m.segundaPersonaPorCien} «tú» cada 100 palabras`, `vídeos de ${mmss(m.segundos)} de media`]
            .filter(Boolean).map(t => <span key={t as string} className="text-[10px] px-2 py-0.5 rounded-full bg-[#2c2c2e] text-slate-300">{t}</span>)}
        </div>
        {estilo.avisos.length > 0 && <div className="text-[11px] text-amber-300 mt-2 space-y-0.5">{estilo.avisos.map((a, i) => <div key={i}>⚠ {a}</div>)}</div>}
        <button onClick={() => setVerVideos(v => !v)} className="text-[10px] text-slate-500 hover:text-slate-300 mt-2">{verVideos ? '▾' : '▸'} De qué vídeos sale</button>
        {verVideos && (
          <div className="mt-1 space-y-0.5">
            {estilo.videos.map(v => (
              <div key={v.url} className="text-[10px] text-slate-400 truncate">
                · {v.titulo} <span className="text-slate-600">({mmss(v.segundos)}{v.vistas != null ? ', ' + vistas(v.vistas) + ' vistas' : ''}{v.texto === 'whisper' ? ', por Whisper' : ''})</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={`${caja} p-4`}>
        <label className={`flex items-start gap-3 ${guardando ? 'opacity-60' : 'cursor-pointer'}`}>
          <input type="checkbox" checked={estilo.ficha.receta === 'legal-actos'} disabled={guardando} onChange={e => { void cambiarReceta(e.target.checked) }} className="mt-0.5" />
          <div>
            <div className="text-[12px] text-slate-100 font-medium">⚖ Plan legal (escenas acusables)</div>
            <div className="text-[10px] text-slate-500 leading-relaxed">Para «¿Qué pasaría legalmente si…?». Antes de escribir, Cipher busca las escenas de la historia donde se podría acusar a alguien, intenta tumbar cada acusación con un fiscal contrario e investiga la pena de las que aguantan. Escribe 2 versiones y tú eliges leyendo solo su inicio. El guion va en tercera persona, con «supongamos que…». Solo desde un enlace o un guion pegado, de 1 o 3 minutos.</div>
          </div>
        </label>
      </div>

      <div className={`${caja} p-4`}>
        <div className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Lo que leerá el guionista</div>
        <div className="text-[10px] text-slate-500 mb-2">Sustituye a tu forma de narrar cuando elijas este estilo. Tu base (5 palabras del original, frases cortas, cierre sin pedir nada, reglas de la voz) se queda siempre. · {palabras(ficha.bloquePrompt)} palabras</div>
        <textarea value={ficha.bloquePrompt} onChange={e => setFicha({ ...ficha, bloquePrompt: e.target.value })} className={`${campo} min-h-[160px]`} />
      </div>

      <div className={`${caja} p-4 space-y-3`}>
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Cómo narra</div>
        {FORMA.map(f => (
          <div key={f.k}>
            <label className="block text-[11px] text-slate-400 mb-1">{f.etiqueta}</label>
            <textarea value={ficha.forma[f.k]} onChange={e => setFicha({ ...ficha, forma: { ...ficha.forma, [f.k]: e.target.value } })} className={`${campo} min-h-[64px]`} />
          </div>
        ))}
      </div>

      <div className={`${caja} p-4 grid grid-cols-2 gap-3`}>
        {LISTAS.map(l => (
          <div key={l.k}>
            <label className="block text-[11px] text-slate-400">{l.etiqueta}</label>
            <div className="text-[9px] text-slate-600 mb-1">{l.ayuda} Una por línea.</div>
            <textarea value={listas[l.k]} onChange={e => setListas({ ...listas, [l.k]: e.target.value })} className={`${campo} min-h-[110px]`} />
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button onClick={borrar} className={`${boton} text-rose-300`}>Borrar ficha</button>
        <span className="flex-1 text-[11px] text-slate-400">{aviso}</span>
        <button onClick={guardar} disabled={!cambiado || guardando || !nombre.trim()} className={principal}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
      </div>
    </div>
  )
}

/**
 * NUEVA FICHA, por dos caminos:
 *   - 📁 DESDE UNA CARPETA: John baja los vídeos (TikTok, Facebook, lo que sea) a una carpeta; se
 *     transcriben con Whisper, se revisan uno por uno y de ahí sale la ficha. Las transcripciones
 *     se guardan 5 días y se borran solas.
 *   - 🔗 ENLACES DE YOUTUBE: un canal o de 5 a 10 vídeos; se leen sus subtítulos sin bajarlos.
 */
let ultimoModo: 'carpeta' | 'enlaces' = 'carpeta'

function NuevaFicha ({ onCreada, onCerrar }: { onCreada: (e: Estilo) => void; onCerrar: () => void }) {
  const [modo, setModoLocal] = useState(ultimoModo)
  const setModo = (m: 'carpeta' | 'enlaces') => { ultimoModo = m; setModoLocal(m) }
  const [, setTick] = useState(0)

  useEffect(() => {
    engancharProgreso()
    const f = () => setTick(t => t + 1)
    almacen.oyentes.add(f)
    return () => { almacen.oyentes.delete(f) }
  }, [])
  // Cuando termina bien, se abre la ficha. El resultado se consume una sola vez.
  useEffect(() => {
    const r = almacen.resultado
    if (!almacen.corriendo && r && r.success && r.estilo) { almacen.resultado = null; cargaAbierta = null; onCreada(r.estilo) }
  })

  const p = almacen.progreso
  if (almacen.corriendo) {
    const transcribiendo = almacen.trabajo === 'transcribir'
    const pct = transcribiendo ? (p?.fase === 'texto' && p.total ? Math.round(((p.hechos || 0) / p.total) * 100) : 3)
      : p?.fase === 'texto' && p.total ? Math.round(((p.hechos || 0) / p.total) * 80)
        : p?.fase === 'ficha' ? 85 : p?.fase === 'revision' ? 95 : 3
    return (
      <div className={`${caja} p-6 text-center`}>
        <div className="w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <div className="text-slate-200 text-sm mb-1">
          {p?.fase === 'texto' ? `${transcribiendo ? 'Transcribiendo' : 'Leyendo'} el vídeo ${(p.hechos || 0) + 1} de ${p.total}` : p?.fase === 'ficha' ? 'La IA está escribiendo la ficha'
            : p?.fase === 'revision' ? 'Revisando que la ficha no copie al canal' : 'Empezando…'}
        </div>
        <div className="text-[11px] text-slate-500 truncate">{p?.detalle || ''}</div>
        <div className="w-64 mx-auto h-1.5 bg-[#3a3a3c] rounded-full mt-3 overflow-hidden"><div className="h-full bg-indigo-500 transition-all" style={{ width: `${pct}%` }} /></div>
        <div className="text-[10px] text-slate-600 mt-2">
          {transcribiendo ? 'Whisper los transcribe uno por uno: unos 15-20 s por vídeo corto, y bastante más si casi no tiene voz.' : 'Tarda unos 2 minutos con 10 vídeos.'} Puedes salir de esta pantalla: sigue sola.
        </div>
        <button onClick={() => window.electronAPI.estilosCancelar()} className={`${boton} mt-4`}>Cancelar</button>
        {transcribiendo && <div className="text-[10px] text-slate-600 mt-1">Cancelar para al terminar el vídeo en curso, y no guarda nada.</div>}
      </div>
    )
  }

  const fallo = almacen.resultado && !almacen.resultado.success ? almacen.resultado : null
  return (
    <div className={`${caja} p-4 space-y-3`}>
      <div className="flex items-center justify-between">
        <div className="text-[12px] text-white font-medium">Nueva ficha de estilo</div>
        <button onClick={onCerrar} className={boton}>← Lista</button>
      </div>
      <div className="flex gap-1 bg-[#0D0D0F] border border-[#3a3a3c] rounded-lg p-1">
        <button onClick={() => setModo('carpeta')} className={`flex-1 py-1.5 rounded-md text-[11px] font-medium ${modo === 'carpeta' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}>📁 Desde una carpeta (TikTok, Facebook…)</button>
        <button onClick={() => setModo('enlaces')} className={`flex-1 py-1.5 rounded-md text-[11px] font-medium ${modo === 'enlaces' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}>🔗 Enlaces de YouTube</button>
      </div>
      {fallo && <div className="text-[11px] text-rose-300">{fallo.cancelado ? 'Cancelado: no se guardó nada.' : fallo.error}</div>}
      {modo === 'carpeta' ? <DesdeCarpeta /> : <DesdeEnlaces />}
    </div>
  )
}

/** Pegar un canal o videos de YouTube, elegir de 5 a 10, y crear la ficha. */
function DesdeEnlaces () {
  const [texto, setTexto] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [error, setError] = useState('')
  const [canal, setCanal] = useState('')
  const [videos, setVideos] = useState<VideoElegible[] | null>(null)
  const [nombre, setNombre] = useState('')

  const buscar = async () => {
    setBuscando(true); setError(''); setVideos(null)
    try {
      const r = await window.electronAPI.estilosVideos({ texto })
      if (!r.success || !r.videos) { setError(r.error || 'No se encontraron vídeos.'); return }
      setVideos(r.videos); setCanal(r.canal || '')
      if (!nombre.trim() && r.canal) setNombre(r.canal)
    } catch (e: any) { setError(e?.message || String(e)) } finally { setBuscando(false) }
  }
  const marcados = (videos || []).filter(v => v.marcado)
  const alternar = (id: string) => setVideos(vs => (vs || []).map(v => v.id !== id || v.motivo ? v
    : (!v.marcado && marcados.length >= MAX) ? v : { ...v, marcado: !v.marcado }))

  return (
    <>
      <textarea value={texto} onChange={e => setTexto(e.target.value)} placeholder={`Pega el enlace de un canal de YouTube (https://www.youtube.com/@canal) o de ${MIN} a ${MAX} vídeos suyos, uno por línea.`}
        className={`${campo} min-h-[70px]`} />
      <div className="flex items-center gap-2">
        <button onClick={buscar} disabled={buscando || !texto.trim()} className={boton}>{buscando ? 'Buscando…' : '🔎 Buscar vídeos'}</button>
        <span className="text-[10px] text-slate-500">Con un canal se marcan sus {MAX} vídeos más vistos de 3 min o más. Puedes cambiarlos.</span>
      </div>
      {error && <div className="text-[11px] text-rose-300">{error}</div>}

      {videos && (
        <>
          <div className="max-h-[280px] overflow-y-auto space-y-0.5 pr-1">
            {videos.map(v => (
              <label key={v.id} className={`flex items-center gap-2 p-1.5 rounded-lg text-[11px] ${v.motivo ? 'opacity-40' : 'hover:bg-[#2c2c2e] cursor-pointer'}`}>
                <input type="checkbox" checked={v.marcado} disabled={!!v.motivo} onChange={() => alternar(v.id)} />
                <span className="flex-1 truncate text-slate-200">{v.titulo}</span>
                <span className="text-slate-500 flex-shrink-0">{v.motivo || [mmss(v.segundos), v.vistas != null ? vistas(v.vistas) + ' vistas' : ''].filter(Boolean).join(' · ')}</span>
              </label>
            ))}
          </div>
          <div className={`text-[11px] ${marcados.length < MIN ? 'text-amber-300' : 'text-slate-400'}`}>
            {marcados.length} de {MAX} elegidos{marcados.length < MIN ? ` · hacen falta ${MIN} como mínimo` : ''}
          </div>
          <div className="flex items-center gap-2">
            <input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Nombre de la ficha" className={campo} />
            <button onClick={() => void lanzar(nombre.trim() || canal, canal, marcados)} disabled={marcados.length < MIN || !(nombre.trim() || canal)}
              className={`${principal} flex-shrink-0`}>Crear la ficha</button>
          </div>
          <div className="text-[10px] text-slate-600">Lee los subtítulos sin bajar los vídeos; si alguno no tiene, baja solo su audio para Whisper. Al terminar se borran los textos y los audios: solo queda la ficha.</div>
        </>
      )}
    </>
  )
}

const megas = (b: number) => b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB'
const carpetaCorta = (ruta: string) => ruta.replace(/\\/g, '/').split('/').filter(Boolean).slice(-2).join('/')

// La carga abierta sobrevive a que la pantalla se desmonte (mientras la IA escribe la ficha): si
// falla, John vuelve a ella en vez de a «Elegir carpeta».
let cargaAbierta: Lote | null = null

/** Elegir la carpeta, marcar de 5 a 10 y transcribir; o abrir una carga de los últimos 5 días. */
function DesdeCarpeta () {
  const [archivos, setArchivos] = useState<Array<ArchivoCarpeta & { marcado: boolean }> | null>(null)
  const [carpeta, setCarpeta] = useState('')
  const [lotes, setLotes] = useState<ResumenLote[]>([])
  const [lote, setLoteLocal] = useState<Lote | null>(cargaAbierta)
  const setLote = (l: Lote | null) => { cargaAbierta = l; setLoteLocal(l) }
  const [error, setError] = useState('')
  const recargarLotes = async () => {
    try { const r = await window.electronAPI.estilosLotes(); setLotes(r.lotes || []) } catch (e) { /* sin lista solo no se ven las viejas */ }
  }
  useEffect(() => { void recargarLotes() }, [])
  // Al terminar de transcribir se abre la carga para revisarla. Se consume una sola vez.
  useEffect(() => {
    const r = almacen.resultado
    if (!almacen.corriendo && r && r.success && r.lote) { almacen.resultado = null; setLote(r.lote); void recargarLotes() }
  })

  if (lote) return <LoteAbierto lote={lote} onCambio={setLote} onCerrar={() => { setLote(null); void recargarLotes() }} />

  const elegir = async () => {
    setError('')
    const r = await window.electronAPI.estilosElegirCarpeta()
    if (r.cancelado) return
    if (!r.success || !r.archivos) { setError(r.error || 'No se pudo leer la carpeta.'); setArchivos(null); return }
    setCarpeta(r.carpeta || '')
    setArchivos(r.archivos.map((a, i) => ({ ...a, marcado: i < MAX })))
  }
  const marcados = (archivos || []).filter(a => a.marcado)
  const alternar = (ruta: string) => setArchivos(as => (as || []).map(a => a.ruta !== ruta ? a
    : (!a.marcado && marcados.length >= MAX) ? a : { ...a, marcado: !a.marcado }))
  const abrir = async (id: string) => {
    const r = await window.electronAPI.estilosLote({ id })
    if (r.success && r.lote) setLote(r.lote); else { setError(r.error || 'No se pudo abrir'); void recargarLotes() }
  }
  const borrar = async (l: ResumenLote) => {
    if (!window.confirm(`¿Borrar ya las transcripciones de «${carpetaCorta(l.carpeta)}»? Tus vídeos no se tocan.`)) return
    await window.electronAPI.estilosLoteBorrar({ id: l.id })
    void recargarLotes()
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <button onClick={() => void elegir()} className={boton}>📁 Elegir carpeta</button>
        <span className="text-[10px] text-slate-500">Baja tú los vídeos (con Descargas o como quieras) a una carpeta. Se transcriben con Whisper, los revisas y de ahí sale la ficha.</span>
      </div>
      {error && <div className="text-[11px] text-rose-300">{error}</div>}

      {archivos && (
        <>
          <div className="text-[10px] text-slate-500 truncate" title={carpeta}>{carpeta} · {archivos.length} vídeo{archivos.length === 1 ? '' : 's'}</div>
          <div className="max-h-[240px] overflow-y-auto space-y-0.5 pr-1">
            {archivos.map(a => (
              <label key={a.ruta} className="flex items-center gap-2 p-1.5 rounded-lg text-[11px] hover:bg-[#2c2c2e] cursor-pointer">
                <input type="checkbox" checked={a.marcado} onChange={() => alternar(a.ruta)} />
                <span className="flex-1 truncate text-slate-200">{a.nombre}</span>
                <span className="text-slate-500 flex-shrink-0">{megas(a.bytes)}</span>
              </label>
            ))}
          </div>
          <div className={`text-[11px] ${marcados.length < MIN ? 'text-amber-300' : 'text-slate-400'}`}>
            {marcados.length} de {MAX} elegidos{marcados.length < MIN ? ` · hacen falta ${MIN} como mínimo` : marcados.length < MAX ? ' · con vídeos cortos, 10 dan una ficha mejor' : ''}
          </div>
          <button onClick={() => void correr('transcribir', () => window.electronAPI.estilosTranscribir({ archivos: marcados.map(a => a.ruta) }))}
            disabled={marcados.length < MIN} className={principal}>🎙 Transcribir {marcados.length} vídeos</button>
          <div className="text-[10px] text-slate-600">Whisper los transcribe y la IA corrige lo que oyó mal (unos 3 s por vídeo). Tus vídeos no se copian ni se tocan: se guarda solo el texto, y se borra solo a los 5 días.</div>
        </>
      )}

      {lotes.length > 0 && (
        <div className="border-t border-[#3a3a3c] pt-2">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Transcripciones guardadas (se borran solas a los 5 días)</div>
          {lotes.map(l => (
            <div key={l.id} className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-[#2c2c2e]">
              <button onClick={() => void abrir(l.id)} className="flex-1 text-left min-w-0">
                <div className="text-[11px] text-slate-200 truncate">{carpetaCorta(l.carpeta)}</div>
                <div className="text-[10px] text-slate-500">{l.validos} de {l.videos} con texto · {fecha(l.creado)} · se borra el {fecha(l.seBorra)}</div>
              </button>
              <button onClick={() => void borrar(l)} className="text-[10px] text-slate-500 hover:text-rose-300 px-2">Borrar</button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/** Una carga transcrita: leer y corregir cada texto, descartar vídeos y crear la ficha. */
function LoteAbierto ({ lote, onCambio, onCerrar }: { lote: Lote; onCambio: (l: Lote) => void; onCerrar: () => void }) {
  const deLote = (l: Lote) => Object.fromEntries(l.videos.map(v => [v.ruta, v.texto]))
  const [textos, setTextos] = useState<Record<string, string>>(() => deLote(lote))
  const [abierto, setAbierto] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [aviso, setAviso] = useState('')
  const sinGuardar = lote.videos.filter(v => !v.error && textos[v.ruta] !== v.texto)
  const utiles = lote.videos.filter(v => !v.error && !v.descartado)
  const cortos = utiles.filter(v => v.segundos != null && v.segundos < 180).length

  const guardar = async (extra: Array<{ ruta: string; descartado?: boolean }> = []): Promise<boolean> => {
    setAviso('')
    const cambios = [...sinGuardar.map(v => ({ ruta: v.ruta, texto: textos[v.ruta] })), ...extra]
    const r = await window.electronAPI.estilosLoteCorregir({ id: lote.id, cambios })
    if (r.success && r.lote) { onCambio(r.lote); setTextos(deLote(r.lote)); return true }
    setAviso(r.error || 'No se pudo guardar'); return false
  }
  const crear = async () => {
    if (sinGuardar.length && !(await guardar())) return
    await correr('ficha', () => window.electronAPI.estilosCrearDesdeLote({ id: lote.id, nombre: nombre.trim() }))
  }

  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[12px] text-slate-200 truncate" title={lote.carpeta}>📁 {carpetaCorta(lote.carpeta)}</div>
          <div className="text-[10px] text-slate-500">{utiles.length} de {lote.videos.length} vídeos útiles · se borra el {fecha(lote.seBorra)}</div>
        </div>
        <button onClick={onCerrar} className={boton}>← Volver</button>
      </div>
      <div className="text-[10px] text-slate-500">La IA ya corrigió lo que Whisper oyó mal (la marca «IA» dice cuántas palabras). Abre cada uno y arregla lo que quede; un vídeo de música o sin voz, descártalo. El ritmo y las pausas salen de los tiempos de Whisper; lo que corrijas cambia el texto que lee la IA.</div>
      <div className="space-y-1 max-h-[360px] overflow-y-auto pr-1">
        {lote.videos.map(v => (
          <div key={v.ruta} className={`rounded-lg border border-[#3a3a3c] p-2 ${v.descartado || v.error ? 'opacity-50' : ''}`}>
            <button onClick={() => setAbierto(abierto === v.ruta ? null : v.ruta)} disabled={!!v.error} className="w-full text-left flex items-center gap-2">
              <span className="text-slate-600 text-[10px]">{abierto === v.ruta ? '▾' : '▸'}</span>
              <span className="flex-1 truncate text-[11px] text-slate-200">{v.nombre}</span>
              <span className="text-[10px] text-slate-500 flex-shrink-0">
                {v.error ? <span className="text-rose-300">{v.error}</span> : `${mmss(v.segundos)} · ${v.palabras} palabras`}
                {v.corregidoPorIA > 0 && !v.corregido && <span className="ml-1 px-1.5 rounded bg-indigo-500/15 text-indigo-300" title="La corrección automática arregló lo que Whisper oyó mal">IA: {v.corregidoPorIA} palabra{v.corregidoPorIA === 1 ? '' : 's'}</span>}
                {v.corregido && <span className="ml-1 px-1.5 rounded bg-emerald-500/15 text-emerald-300">corregido por ti</span>}
                {textos[v.ruta] !== v.texto && <span className="ml-1 px-1.5 rounded bg-amber-500/15 text-amber-300">sin guardar</span>}
                {v.descartado && <span className="ml-1 px-1.5 rounded bg-slate-500/20 text-slate-300">descartado</span>}
              </span>
            </button>
            {abierto === v.ruta && !v.error && (
              <div className="mt-2 space-y-1">
                <textarea value={textos[v.ruta] ?? ''} onChange={e => setTextos({ ...textos, [v.ruta]: e.target.value })} className={`${campo} min-h-[120px]`} />
                <button onClick={() => void guardar([{ ruta: v.ruta, descartado: !v.descartado }])} className="text-[10px] text-slate-400 hover:text-white">
                  {v.descartado ? '↩ Volver a usarlo' : '✕ Descartar este vídeo'}</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {sinGuardar.length > 0 && <button onClick={() => void guardar()} className={boton}>Guardar correcciones ({sinGuardar.length})</button>}
      {aviso && <div className="text-[11px] text-rose-300">{aviso}</div>}
      <div className="flex items-center gap-2">
        <input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Nombre de la ficha (el canal)" className={campo} />
        <button onClick={() => void crear()} disabled={utiles.length < MIN || !nombre.trim()} className={`${principal} flex-shrink-0`}>Crear la ficha</button>
      </div>
      <div className={`text-[10px] ${utiles.length < MIN ? 'text-amber-300' : 'text-slate-600'}`}>
        {utiles.length < MIN ? `Hacen falta ${MIN} vídeos útiles; hay ${utiles.length}.`
          : `Son vídeos ${cortos * 2 >= utiles.length ? 'cortos' : 'largos'}. La ficha se podrá usar con cualquier duración, de 30 s a 15 min: la reescritura la adapta.`}
      </div>
    </div>
  )
}

// ── FASE 2: PROBAR LA INVESTIGACION ──────────────────────────────────────────────────────
// La investigacion entra en el guion en la fase 3. Hasta entonces se prueba aqui: un tema,
// un pais y, si se quiere, la ficha cuyo «tipo de información» guía las búsquedas.
const investigacion = {
  corriendo: false,
  progreso: null as ProgresoInvestigacion | null,
  resultado: null as null | { success: boolean; error?: string; cancelado?: boolean; dosier?: Dosier },
  oyentes: new Set<() => void>()
}
let enganchadaInvestigacion = false
function engancharInvestigacion () {
  if (enganchadaInvestigacion || !window.electronAPI?.onInvestigarProgreso) return
  enganchadaInvestigacion = true
  window.electronAPI.onInvestigarProgreso(p => { investigacion.progreso = p; for (const f of investigacion.oyentes) f() })
}
async function lanzarInvestigacion (tema: string, pais: string, idEstilo: string) {
  investigacion.corriendo = true
  investigacion.progreso = null
  investigacion.resultado = null
  for (const f of investigacion.oyentes) f()
  try {
    investigacion.resultado = await window.electronAPI.investigarTema({ tema, pais, idEstilo: idEstilo || undefined })
  } catch (e: any) {
    investigacion.resultado = { success: false, error: e?.message || String(e) }
  } finally {
    investigacion.corriendo = false
    for (const f of investigacion.oyentes) f()
  }
}

/** El dosier en texto, con los enlaces: para pegarlo donde haga falta. */
function dosierEnTexto (d: Dosier): string {
  return [
    `Tema: ${d.tema}`, `País: ${d.pais}`, '',
    ...d.datos.map((x, i) => `${i + 1}. ${x.dato} [${x.apoyos.map(a => a.fuente).join(', ')}]${x.unaFuente ? ' (una sola fuente)' : ''}`),
    '', 'Fuentes:',
    ...d.fuentes.filter(f => f.usada).map(f => `[${f.n}] ${f.titulo} · ${f.url}`)
  ].join('\n')
}

function ProbarInvestigacion ({ fichas }: { fichas: ResumenEstilo[] }) {
  const [tema, setTema] = useState('')
  const [pais, setPais] = useState('México')
  const [idEstilo, setIdEstilo] = useState('')
  const [abierto, setAbierto] = useState<number | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [, setTick] = useState(0)
  useEffect(() => {
    engancharInvestigacion()
    const f = () => setTick(t => t + 1)
    investigacion.oyentes.add(f)
    return () => { investigacion.oyentes.delete(f) }
  }, [])

  const p = investigacion.progreso
  const r = investigacion.resultado
  const d = r && r.success ? r.dosier : undefined

  if (investigacion.corriendo) {
    const pct = p?.fase === 'busquedas' ? 5 : p?.fase === 'web' && p.total ? 10 + Math.round(((p.hechos || 0) / p.total) * 25)
      : p?.fase === 'paginas' && p.total ? 35 + Math.round(((p.hechos || 0) / p.total) * 25) : p?.fase === 'datos' ? 70 : 3
    return (
      <div className={`${caja} p-6 text-center`}>
        <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <div className="text-slate-200 text-sm mb-1">
          {p?.fase === 'busquedas' ? 'La IA decide qué buscar' : p?.fase === 'web' ? `Buscando ${(p.hechos || 0) + 1} de ${p.total}`
            : p?.fase === 'paginas' ? `Leyendo páginas: ${p.hechos} de ${p.total}` : p?.fase === 'datos' ? 'La IA saca los datos y se comprueba cada cita' : 'Empezando…'}
        </div>
        <div className="text-[11px] text-slate-500 truncate">{p?.detalle || ''}</div>
        <div className="w-64 mx-auto h-1.5 bg-[#3a3a3c] rounded-full mt-3 overflow-hidden"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} /></div>
        <div className="text-[10px] text-slate-600 mt-2">Tarda alrededor de 1 minuto.</div>
        <button onClick={() => window.electronAPI.investigarCancelar()} className={`${boton} mt-4`}>Cancelar</button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className={`${caja} p-4 space-y-2`}>
        <div className="text-[12px] text-white font-medium">Investigar un tema</div>
        <textarea value={tema} onChange={e => setTema(e.target.value)} placeholder="El tema o la idea del vídeo. Por ejemplo: ¿qué pasaría legalmente si te conviertes en el Hombre Araña y empiezas a arrestar criminales y a dañar propiedades ajenas?"
          className={`${campo} min-h-[80px]`} />
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-slate-500 mb-1">País para leyes y datos locales</label>
            <input value={pais} onChange={e => setPais(e.target.value)} className={campo} />
          </div>
          <div>
            <label className="block text-[10px] text-slate-500 mb-1">Buscar el tipo de datos de una ficha (opcional)</label>
            <select value={idEstilo} onChange={e => setIdEstilo(e.target.value)} className={campo}>
              <option value="">Ninguna</option>
              {fichas.map(f => <option key={f.id} value={f.id}>{f.nombre}</option>)}
            </select>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => void lanzarInvestigacion(tema.trim(), pais.trim(), idEstilo)} disabled={tema.trim().split(/\s+/).length < 3} className={principal}>🔎 Investigar</button>
          <span className="text-[10px] text-slate-500">De 4 a 6 búsquedas (Serper y, si falla, Brave). Cada dato trae una cita literal de su página, y se comprueba que la cita está ahí.</span>
        </div>
        {r && !r.success && <div className="text-[11px] text-rose-300">{r.cancelado ? 'Cancelado.' : r.error}</div>}
      </div>

      {d && (
        <div className={`${caja} p-4 space-y-3`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[12px] text-white font-medium">{d.datos.length} datos comprobados · {d.fuentes.filter(f => f.usada).length} fuentes</div>
              <div className="text-[10px] text-slate-500">
                {d.coste.busquedas} búsquedas · {d.coste.paginas} páginas leídas · {d.descartados} datos descartados
                {d.coste.tokensEntrada ? ` · ${d.coste.tokensEntrada.toLocaleString('es-ES')} tokens leídos (${d.coste.proveedor})` : ''}
              </div>
            </div>
            <button onClick={() => { void navigator.clipboard.writeText(dosierEnTexto(d)); setCopiado(true); setTimeout(() => setCopiado(false), 1500) }} className={boton}>
              {copiado ? '✓ Copiado' : '📋 Copiar dosier'}</button>
          </div>
          {d.avisos.length > 0 && <div className="text-[11px] text-amber-300 space-y-0.5">{d.avisos.map((a, i) => <div key={i}>⚠ {a}</div>)}</div>}
          <div className="text-[10px] text-slate-500">Búsquedas: {d.busquedas.join(' · ')}</div>
          <div className="space-y-1">
            {d.datos.map((x, i) => (
              <div key={i} className="rounded-lg border border-[#3a3a3c] p-2">
                <button onClick={() => setAbierto(abierto === i ? null : i)} className="w-full text-left">
                  <div className="text-[12px] text-slate-200">{i + 1}. {x.dato}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {x.apoyos.map(a => '[' + a.fuente + '] ' + (d.fuentes[a.fuente - 1]?.dominio || '')).filter((v, k, xs) => xs.indexOf(v) === k).join(' · ')}
                    {x.unaFuente && <span className="ml-1 px-1.5 rounded bg-amber-500/15 text-amber-300">una sola fuente</span>}
                    <span className="ml-1 text-slate-600">{abierto === i ? '▾ citas' : '▸ citas'}</span>
                  </div>
                </button>
                {abierto === i && x.apoyos.map((a, k) => (
                  <div key={k} className="text-[11px] text-slate-400 mt-1 pl-2 border-l border-emerald-500/40">«{a.cita}» <span className="text-slate-600">[{a.fuente}]</span></div>
                ))}
              </div>
            ))}
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Fuentes</div>
            {d.fuentes.map(f => (
              <div key={f.n} className={`text-[10px] truncate ${f.usada ? 'text-slate-300' : 'text-slate-600'}`} title={f.url}>
                [{f.n}] {f.usada ? '✓' : '·'} {f.titulo} <span className="text-slate-500 select-all">{f.url}</span>{f.deFragmentos ? ' (no se dejó leer: solo sus fragmentos)' : ''}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default function EstilosNarrativos ({ onVolver }: { onVolver: () => void }) {
  const [lista, setLista] = useState<ResumenEstilo[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState<Estilo | null>(null)
  const [nueva, setNueva] = useState(almacen.corriendo)
  const [error, setError] = useState('')
  const [pestana, setPestana] = useState<'fichas' | 'investigar'>(investigacion.corriendo ? 'investigar' : 'fichas')

  const recargar = async () => {
    try {
      const r = await window.electronAPI.estilosListar()
      setLista(r.estilos || [])
    } catch (e: any) { setError(e?.message || String(e)) } finally { setCargando(false) }
  }
  useEffect(() => { void recargar() }, [])

  const abrir = async (id: string) => {
    const r = await window.electronAPI.estilosLeer({ id })
    if (r.success && r.estilo) setAbierto(r.estilo); else setError(r.error || 'No se pudo abrir')
  }

  return (
    <div className="w-full max-w-3xl">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-sm text-white font-medium">🎭 Estilos narrativos</div>
          <div className="text-[11px] text-slate-500">La forma de narrar de un canal, sacada de 5 a 10 vídeos suyos. Se usa en Crear IA, en «Estilo narrativo».</div>
        </div>
        <button onClick={onVolver} className={boton}>← Crear video</button>
      </div>
      <div className={`flex gap-1 mb-3 ${caja} p-1`}>
        <button onClick={() => setPestana('fichas')} className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium ${pestana === 'fichas' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}>🎭 Fichas de estilo</button>
        <button onClick={() => setPestana('investigar')} className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium ${pestana === 'investigar' ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}>🔎 Investigar un tema (prueba)</button>
      </div>

      {pestana === 'investigar' ? (
        <ProbarInvestigacion fichas={lista} />
      ) : abierto ? (
        <FichaAbierta key={abierto.id + abierto.actualizado} estilo={abierto}
          onGuardado={e => { setAbierto(e); void recargar() }}
          onBorrado={() => { setAbierto(null); void recargar() }}
          onCerrar={() => setAbierto(null)} />
      ) : nueva ? (
        <NuevaFicha onCreada={e => { setNueva(false); setAbierto(e); void recargar() }} onCerrar={() => setNueva(false)} />
      ) : (
        <div className={`${caja} p-2`}>
          <div className="flex items-center justify-between p-2">
            <span className="text-[11px] text-slate-400">{cargando ? 'Leyendo…' : `${lista.length} ficha${lista.length === 1 ? '' : 's'}`}</span>
            <button onClick={() => setNueva(true)} className={principal}>＋ Nueva ficha</button>
          </div>
          {error && <div className="text-[11px] text-rose-300 p-2">{error}</div>}
          {!cargando && lista.length === 0 && <div className="text-[11px] text-slate-500 p-3">Todavía no hay ninguna. Crea la primera desde una carpeta de vídeos o con un canal de YouTube.</div>}
          {lista.map(e => (
            <button key={e.id} onClick={() => void abrir(e.id)} className="w-full text-left p-2 rounded-lg hover:bg-[#2c2c2e] border border-transparent hover:border-[#3a3a3c]">
              <div className="text-[12px] text-slate-200">{e.nombre}</div>
              <div className="text-[10px] text-slate-500">{e.canal} · {e.videos} vídeos · de vídeos {e.formato === 'corto' ? 'cortos' : 'largos'} · {fecha(e.actualizado)}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
