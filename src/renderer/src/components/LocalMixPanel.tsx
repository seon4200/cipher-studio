import { MIX_SOURCES, validateSourceMix, type SourceMix, type LocalMixPlan } from '../../../shared/local-mix'
export interface LocalMixState {
  enabled: boolean
  mix: SourceMix
  scenes: { id: string; text: string; start: number; end: number }[]
  plan?: LocalMixPlan
  manifestPath?: string
}
export const emptyLocalMix = (): LocalMixState => ({ enabled: false, mix: { original: 0, stock: 0, visuals: 100, motion: 0 }, scenes: [] })
export function LocalMixPanel({ value, onChange, onRun, busy, message }: {
  value: LocalMixState; onChange: (value: LocalMixState) => void; onRun: () => void; busy: boolean; message?: string
}) {
  let error = ''
  try { validateSourceMix(value.mix) } catch (e: any) { error = e.message }
  const labels = { original: 'Original', stock: 'Stock', visuals: 'Visuales', motion: 'Motion IA' }
  return <section className="border-b border-slate-700 p-3 text-xs space-y-3" aria-label="Mezcla de fuentes locales">
    <label className="flex gap-2 font-semibold"><input type="checkbox" checked={value.enabled} disabled={busy}
      onChange={e => onChange({ ...value, enabled: e.target.checked })} />Usar mezcla de fuentes locales</label>
    {value.enabled && <fieldset disabled={busy} className="space-y-3">
      {MIX_SOURCES.map(source => <label key={source} className="flex justify-between gap-2 items-center">
        {labels[source]}<span><input aria-label={labels[source] + ' porcentaje'} type="number" min={0} max={100}
          className="w-16 bg-slate-900 border border-slate-600 rounded p-1" value={value.mix[source]}
          onChange={e => onChange({ ...value, plan: undefined, mix: { ...value.mix, [source]: Number(e.target.value) } })} /> %</span>
      </label>)}
      <p role={error ? 'alert' : 'status'}>{error || 'Total: 100 %. Una fuente al 0 % queda excluida.'}</p>
      <label className="block">Guion local opcional: una escena de 3 segundos por línea.
        <textarea aria-label="Guion local temporizado" rows={5} className="mt-1 w-full bg-slate-900 border border-slate-600 rounded p-2"
          value={value.scenes.map(s => s.text).join('\n')}
          onChange={e => onChange({ ...value, plan: undefined, scenes: e.target.value.split('\n').map((text, i) => ({
            id: 'local-scene-' + (i + 1), text, start: i * 3, end: (i + 1) * 3,
          })) })} />
      </label>
      <p className="text-slate-400">{value.scenes.length ? value.scenes.length * 3 + ' segundos' : 'Se usarán los segmentos temporizados del proyecto.'}</p>
      <button disabled={!!error || busy} onClick={onRun} className="rounded bg-indigo-600 px-3 py-2 disabled:opacity-40">
        {busy ? 'Procesando mezcla…' : 'Planificar y montar fuentes locales'}
      </button>
    </fieldset>}
    {value.enabled && message && <p role="alert" className="text-amber-200">{message}</p>}
    {value.enabled && value.plan && <div role="status" className="space-y-2">
      <p>Plan: {value.plan.totalFrames / value.plan.fps} s. Pendiente: {value.plan.pendingFrames / value.plan.fps} s.</p>
      {value.plan.scenes.map(scene => <details key={scene.id}>
        <summary>{scene.id} · faltan {(scene.pendingFrames / value.plan!.fps).toFixed(3)} s</summary>
        {MIX_SOURCES.map(s => <p key={s}>{labels[s]} {scene.trace[s].configuredPercent}%:
          cuota {scene.trace[s].initialFrames / value.plan!.fps}s,
          disponible {scene.trace[s].availableFrames / value.plan!.fps}s,
          usado {scene.trace[s].usedFrames / value.plan!.fps}s,
          añadido {scene.trace[s].redistributedFrames / value.plan!.fps}s.
          Recursos: {scene.trace[s].resourceIds.join(', ') || 'ninguno'}.</p>)}
        {scene.reasons.map((reason, i) => <p key={i}>{reason}</p>)}
      </details>)}
    </div>}
  </section>
}
