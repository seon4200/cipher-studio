import { useState } from 'react'
import { Mic, Play, Square, Upload, Trash2, Sparkles, Sliders, Plus } from 'lucide-react'

/**
 * VOICE STUDIO -- LA CASA DE LA IA LOCAL DE VOCES.
 *
 * ESTO ES SOLO LA PARTE VISUAL, A PROPOSITO. John tiene una IA local de generacion de voces y
 * la vamos a enchufar aqui; mientras no llegue, este panel NO llama a nada. Cada accion pasa
 * por `sinMotor()`, que avisa en pantalla en vez de fingir que funciona.
 *
 * Se eligio asi en vez de dejar botones muertos porque ya hay un precedente en esta misma app:
 * el apartado "Crear" (idea / guion / URL) esta dibujado entero -- pestañas, duracion, musica
 * de fondo -- y su boton NO TIENE onClick. Parece terminado y no hace nada, y eso cuesta
 * tiempo cada vez que alguien lo prueba. Aqui el estado se dice.
 *
 * COMO SE ENCHUFA, cuando llegue la IA:
 *   1. un handler nuevo en `src/main/index.ts` (p.ej. `voice-studio-generar`)
 *   2. exponerlo en `src/preload/index.ts` y en `types.d.ts`
 *   3. sustituir las llamadas a `sinMotor` por el handler
 * La forma de los datos de aqui imita a la de ElevenLabs (voz con id y nombre, ajustes de
 * 0 a 100) para que el cambio sea mecanico.
 */

export type VozLocal = {
  id: string
  nombre: string
  idioma?: string
  etiqueta?: string
  muestras?: number
}

export type AjustesVoz = {
  estabilidad: number
  similitud: number
  estilo: number
  velocidad: number
}

export const AJUSTES_POR_DEFECTO: AjustesVoz = {
  estabilidad: 50,
  similitud: 75,
  estilo: 0,
  velocidad: 100,
}

function Deslizador({ etiqueta, valor, onChange, ayuda, min = 0, max = 100, sufijo = '%' }: {
  etiqueta: string; valor: number; onChange: (v: number) => void
  ayuda: string; min?: number; max?: number; sufijo?: string
}) {
  return (
    <div className="mb-3">
      <div className="flex items-center justify-between mb-1">
        <label className="text-[11px] text-slate-300 font-medium">{etiqueta}</label>
        <span className="text-[10px] text-slate-500 font-mono">{valor}{sufijo}</span>
      </div>
      <input
        type="range" min={min} max={max} value={valor}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full h-1 bg-[#3a3a3c] rounded-full appearance-none cursor-pointer accent-violet-500"
      />
      <p className="text-[9px] text-slate-600 mt-1 leading-snug">{ayuda}</p>
    </div>
  )
}

export default function VoiceStudio() {
  const [voces, setVoces] = useState<VozLocal[]>([])
  const [vozElegida, setVozElegida] = useState<string>('')
  const [texto, setTexto] = useState<string>('')
  const [ajustes, setAjustes] = useState<AjustesVoz>(AJUSTES_POR_DEFECTO)
  const [aviso, setAviso] = useState<string>('')

  // Mientras no haya IA enchufada, toda accion termina aqui y lo dice.
  const sinMotor = (que: string) => {
    setAviso(`${que}: el motor local todavia no esta conectado. Esta es la parte visual.`)
    setTimeout(() => setAviso(''), 4200)
  }

  const hayTexto = texto.trim().length > 0

  return (
    <div className="flex flex-col h-full bg-[#141416] text-slate-200 overflow-y-auto scrollbar-thin">
      {/* Cabecera */}
      <div className="px-4 py-3 border-b border-[#3a3a3c]/80 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-2">
          <Mic className="h-4 w-4 text-violet-400" />
          <span className="text-xs font-bold text-violet-300 uppercase tracking-wider">Voice Studio</span>
        </div>
        <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-950/40 border border-amber-700/30 text-amber-400 font-semibold">
          sin motor
        </span>
      </div>

      <div className="p-4 space-y-5">
        {/* ── Las voces ───────────────────────────────────────────────── */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[11px] font-bold text-slate-300 uppercase tracking-wide">Mis voces</h3>
            <button
              onClick={() => sinMotor('Clonar una voz')}
              className="text-[10px] px-2 py-1 rounded-lg bg-violet-900/40 hover:bg-violet-800/50 border border-violet-700/30 text-violet-300 font-semibold flex items-center gap-1 transition-all active:scale-95"
            >
              <Plus className="h-3 w-3" /> Clonar voz
            </button>
          </div>

          {voces.length === 0 ? (
            <div
              onClick={() => sinMotor('Subir muestras')}
              className="border border-dashed border-[#3a3a3c] rounded-xl p-5 text-center cursor-pointer hover:border-violet-700/40 hover:bg-violet-950/10 transition-all"
            >
              <Upload className="h-5 w-5 text-slate-600 mx-auto mb-2" />
              <p className="text-[11px] text-slate-400 font-medium">Todavia no hay voces</p>
              <p className="text-[9px] text-slate-600 mt-1 leading-relaxed">
                Arrastra muestras de audio para clonar una voz,<br />o conecta tu modelo local
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {voces.map(v => (
                <div key={v.id}
                  onClick={() => setVozElegida(v.id)}
                  className={`flex items-center justify-between p-2 rounded-lg text-xs cursor-pointer transition-all border ${
                    vozElegida === v.id
                      ? 'bg-violet-950/40 text-violet-300 border-violet-500/20'
                      : 'text-slate-300 border-transparent hover:bg-[#3a3a3c]'
                  }`}>
                  <div className="min-w-0 pr-2">
                    <div className="font-semibold truncate">{v.nombre}</div>
                    {v.idioma && <div className="text-[9px] text-slate-500">{v.idioma}{v.muestras ? ` · ${v.muestras} muestras` : ''}</div>}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button onClick={e => { e.stopPropagation(); sinMotor('Escuchar') }}
                      className="p-1 rounded hover:bg-[#4a4a4c]" title="Escuchar">
                      <Play className="h-3 w-3 text-slate-400" />
                    </button>
                    <button onClick={e => { e.stopPropagation(); setVoces(p => p.filter(x => x.id !== v.id)) }}
                      className="p-1 rounded hover:bg-red-950/40" title="Quitar">
                      <Trash2 className="h-3 w-3 text-slate-500" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── Ajustes ─────────────────────────────────────────────────── */}
        <section>
          <div className="flex items-center gap-1.5 mb-2">
            <Sliders className="h-3 w-3 text-slate-500" />
            <h3 className="text-[11px] font-bold text-slate-300 uppercase tracking-wide">Ajustes</h3>
          </div>
          <div className="bg-[#1C1C1E]/60 border border-[#3a3a3c] rounded-xl p-3">
            <Deslizador
              etiqueta="Estabilidad" valor={ajustes.estabilidad}
              onChange={v => setAjustes(a => ({ ...a, estabilidad: v }))}
              ayuda="Bajo: mas expresivo y variable. Alto: mas monotono y predecible."
            />
            <Deslizador
              etiqueta="Parecido a la voz" valor={ajustes.similitud}
              onChange={v => setAjustes(a => ({ ...a, similitud: v }))}
              ayuda="Cuanto se ciñe al timbre original de las muestras."
            />
            <Deslizador
              etiqueta="Estilo" valor={ajustes.estilo}
              onChange={v => setAjustes(a => ({ ...a, estilo: v }))}
              ayuda="Exagera la entonacion. Subirlo mucho suele hacerla mas lenta."
            />
            <Deslizador
              etiqueta="Velocidad" valor={ajustes.velocidad} min={50} max={150}
              onChange={v => setAjustes(a => ({ ...a, velocidad: v }))}
              ayuda="100 % es el ritmo natural del modelo."
            />
            <button
              onClick={() => setAjustes(AJUSTES_POR_DEFECTO)}
              className="w-full mt-1 text-[10px] py-1 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-[#3a3a3c] transition-all"
            >
              volver a los valores por defecto
            </button>
          </div>
        </section>

        {/* ── El texto ────────────────────────────────────────────────── */}
        <section>
          <h3 className="text-[11px] font-bold text-slate-300 uppercase tracking-wide mb-2">Texto</h3>
          <textarea
            value={texto}
            onChange={e => setTexto(e.target.value)}
            placeholder="Pega aqui el guion que quieres convertir en voz..."
            className="w-full min-h-[110px] bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl p-3 text-white text-xs font-sans resize-y focus:border-violet-500/50 focus:outline-none transition-colors"
          />
          <div className="flex items-center justify-between mt-1 text-[9px] text-slate-600">
            <span>{texto.length.toLocaleString('es-ES')} caracteres</span>
            {/* 16,5 car/seg: la mediana medida en 26 audios reales de John. */}
            <span>{texto.length ? `~${Math.round(texto.length / 16.5)} s de voz` : ''}</span>
          </div>
        </section>

        {/* ── Generar ─────────────────────────────────────────────────── */}
        <section className="space-y-2">
          <button
            onClick={() => sinMotor('Generar voz')}
            disabled={!hayTexto}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-violet-600/20 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Generar voz
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => sinMotor('Escuchar')}
              className="py-2 rounded-xl bg-[#1C1C1E] border border-[#3a3a3c] text-slate-300 text-[11px] font-semibold flex items-center justify-center gap-1.5 hover:bg-[#3a3a3c] transition-all"
            >
              <Play className="h-3 w-3" /> Escuchar
            </button>
            <button
              onClick={() => sinMotor('Parar')}
              className="py-2 rounded-xl bg-[#1C1C1E] border border-[#3a3a3c] text-slate-300 text-[11px] font-semibold flex items-center justify-center gap-1.5 hover:bg-[#3a3a3c] transition-all"
            >
              <Square className="h-3 w-3" /> Parar
            </button>
          </div>
        </section>

        {aviso && (
          <div className="p-2.5 rounded-xl bg-amber-950/25 border border-amber-800/40 text-[10px] text-amber-300 leading-relaxed">
            {aviso}
          </div>
        )}

        <p className="text-[9px] text-slate-600 text-center leading-relaxed pb-2">
          Aqui vivira tu IA local de voces.<br />
          Pasame el modelo y conecto estos botones.
        </p>
      </div>
    </div>
  )
}
