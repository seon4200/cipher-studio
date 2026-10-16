import React, { useEffect, useState } from 'react';
import type { DirectorProviderId } from '../../../shared/director-provider';
import type { VisualsAutomaticResult, VisualsDemoResult, VisualsProgress, VisualsReadiness } from '../../../shared/visuals';

interface Props {
  readiness: VisualsReadiness | null;
  readinessLoading: boolean;
  readinessError: string | null;
  sourceProjectName: string | null;
  hasSourceProject: boolean;
  segmentCount: number;
  aspectRatio: string;
  providerId: DirectorProviderId;
  modelId: string;
  demoState: any;
  demoResult: VisualsDemoResult | null;
  automaticResult: VisualsAutomaticResult | null;
  progress: VisualsProgress | null;
  busy: boolean;
  accountBusy: boolean;
  error: string | null;
  toFileUrl: (filePath: string) => string;
  onRefresh: () => void;
  onRunAutomatic: () => void;
  onRunDemo: () => void;
  onReloadDemo: () => void;
  onConnectChatGPT: () => void;
  onEditText: (sceneId: string, text: string) => Promise<{ success: boolean; otherClipsUnchanged?: boolean; error?: string }>;
  onClose: () => void;
}

const Status = ({ ready, children }: { ready: boolean; children: React.ReactNode }) => (
  <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${ready
    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
    : 'border-amber-500/30 bg-amber-500/10 text-amber-200'}`}>
    {children}
  </span>
);

export function VisualsStudioPanel(props: Props) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editMessages, setEditMessages] = useState<Record<string, string>>({});
  const scenes = Array.isArray(props.demoState?.scenes) ? props.demoState.scenes : [];
  const templatesReady = !!props.readiness && props.readiness.templates.renderReadyCount === props.readiness.templates.metadataCount && props.readiness.templates.metadataCount > 0;

  useEffect(() => {
    const values: Record<string, string> = {};
    for (const scene of scenes) values[scene.id] = Array.isArray(scene.title) ? scene.title.join(' ') : '';
    setDrafts(values);
  }, [props.demoState]);

  const progressPercent = props.progress?.total && props.progress.current != null
    ? Math.min(100, Math.round((props.progress.current / props.progress.total) * 100)) : 0;
  const applyTextEdit = async (sceneId: string) => {
    setEditMessages(previous => ({ ...previous, [sceneId]: 'Renderizando solo este clip…' }));
    const result = await props.onEditText(sceneId, drafts[sceneId] || '');
    setEditMessages(previous => ({ ...previous, [sceneId]: result.success
      ? `Guardado. Otros clips intactos: ${result.otherClipsUnchanged ? 'sí' : 'no'}.`
      : result.error || 'No se pudo aplicar el cambio.' }));
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="visuals-studio-title"
        className="flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#111319] shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="visuals-studio-title" className="text-lg font-bold text-white">Visuales</h2>
              <Status ready={!!props.readiness?.readyForAutomaticRender}>
                {props.readiness?.readyForAutomaticRender ? 'Flujo automático listo' : 'Selección real bloqueada'}
              </Status>
            </div>
            <p className="mt-1 text-xs text-slate-400">Dirección, selección y Canvas desde Cipher. No cambia las cuotas ni monta el audio.</p>
          </div>
          <button onClick={props.onClose} aria-label="Cerrar Visuales" className="rounded-lg px-2 py-1 text-xl text-slate-400 hover:bg-white/10 hover:text-white">×</button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {props.readinessError && <p role="alert" className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">{props.readinessError}</p>}
          {props.error && <p role="alert" className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">{props.error}</p>}

          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-black/20 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Proyecto de entrada</p>
              <p className="mt-1 truncate text-sm font-semibold text-white">{props.sourceProjectName || 'Sin proyecto abierto'}</p>
              <p className="mt-1 text-[11px] text-slate-400">{props.segmentCount} segmentos · {props.aspectRatio} · lectura de solo entrada</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-black/20 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">ChatGPT · director</p>
              <p className="mt-1 text-sm font-semibold text-white">{props.readiness?.providers.chatgpt.connected ? 'Cuenta activa en Cipher' : 'Sin cuenta activa'}</p>
              {!props.readiness?.providers.chatgpt.connected && <button onClick={props.onConnectChatGPT} disabled={props.accountBusy}
                className="mt-2 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
                {props.accountBusy ? 'Conectando…' : 'Conectar con ChatGPT'}
              </button>}
            </div>
            <div className="rounded-xl border border-slate-800 bg-black/20 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Jev · selector local</p>
              <p className="mt-1 text-sm font-semibold text-amber-200">TypeSafe · Jev</p>
              <p className="mt-1 text-[10px] text-slate-400">{props.readiness?.providers.jev.keyStored ? 'Clave guardada; validación real y montaje pendientes.' : 'Falta ingresar una clave mediante el mecanismo seguro.'}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-black/20 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Catálogo y Canvas</p>
              <p className="mt-1 text-sm font-semibold text-white">{props.readiness?.library.verifiedFiles || 0} imágenes · {props.readiness?.templates.referencesVerifiedCount || 0}/40 referencias</p>
              <p className="mt-1 text-[10px] text-slate-400">{props.readiness?.templates.contractSmokeTests.filter(item => item.passed).length || 0} contratos con render probado</p>
            </div>
          </div>

          <section className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">Flujo automático real</h3>
                <p className="mt-1 max-w-3xl text-xs text-slate-400">Cipher lee los segmentos del proyecto abierto y conserva sus IDs, narración y tiempos. ChatGPT dirige; Jev consulta los catálogos; Canvas renderiza. Los resultados se guardan en un ensayo aparte.</p>
              </div>
              <button onClick={props.onRunAutomatic} disabled={props.busy || !props.hasSourceProject || props.segmentCount === 0}
                className="rounded-lg border border-indigo-500/40 bg-indigo-600/20 px-3 py-2 text-xs font-semibold text-indigo-100 hover:bg-indigo-600/35 disabled:cursor-not-allowed disabled:opacity-40">
                {props.busy ? 'Procesando…' : 'Probar con proveedores conectados'}
              </button>
            </div>
            {!props.hasSourceProject || props.segmentCount === 0
              ? <p className="mt-3 text-[11px] text-amber-200">Abre un proyecto que ya tenga segmentos temporizados. Visuales no volverá a segmentar el guion.</p>
              : null}
            <div className="mt-3 flex flex-wrap gap-2 text-[10px]">
              <Status ready={!!props.readiness?.providers.chatgpt.connected}>ChatGPT: {props.readiness?.providers.chatgpt.connected ? props.modelId || 'conectado' : 'requiere cuenta'}</Status>
              <Status ready={false}>Jev: adaptador TypeSafe · validación pendiente</Status>
              <span className="text-slate-400">Recursos locales · búsqueda externa reservada para fase 4</span>
              <Status ready={templatesReady}>Canvas: {templatesReady ? 'motores probados' : 'pendiente'}</Status>
            </div>
            {props.automaticResult && <div role="status" className="mt-3 rounded-lg border border-slate-700 bg-black/20 p-3 text-xs text-slate-300">
              <p className="font-semibold text-white">{props.automaticResult.success ? 'Flujo completado' : 'Flujo detenido con bloqueo explícito'}</p>
              <p className="mt-1">{props.automaticResult.error || `${props.automaticResult.directedClips || 0} clips dirigidos.`}</p>
              {props.automaticResult.modelRequest && <p className="mt-1 text-[10px] text-slate-500">ChatGPT: {props.automaticResult.modelRequest.actualModel || props.automaticResult.modelRequest.requestedModel} · {(props.automaticResult.modelRequest.durationMs / 1000).toFixed(2)} s · solicitud {props.automaticResult.modelRequest.requestId || 'sin ID'}</p>}
              {props.automaticResult.projectPath && <p className="mt-1 break-all text-[10px] text-slate-500">Registro aislado: {props.automaticResult.projectPath}</p>}
            </div>}
          </section>

          <section className="mt-4 rounded-xl border border-slate-800 bg-black/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">Ensayo técnico de Canvas</h3>
                <p className="mt-1 text-xs text-slate-400">Usa respuestas de selección declaradas como simuladas para comprobar motores reales, clips, guardado y edición localizada. No cuenta como selección de ChatGPT o Jev.</p>
              </div>
              <div className="flex gap-2">
                <button onClick={props.onReloadDemo} disabled={props.busy} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-50">Reabrir ensayo</button>
                <button onClick={props.onRunDemo} disabled={props.busy || !templatesReady}
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40">
                  {props.busy ? 'Renderizando…' : 'Renderizar prueba simulada'}
                </button>
              </div>
            </div>
            {props.progress && props.busy && <div className="mt-4" role="status">
              <div className="mb-1 flex justify-between text-[11px] text-slate-300"><span>{props.progress.message}</span><span>{progressPercent}%</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full bg-emerald-400 transition-all" style={{ width: `${progressPercent}%` }} /></div>
            </div>}
            {props.demoResult?.error && <p role="alert" className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">{props.demoResult.error}</p>}
            {props.demoState && <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                <div><p className="text-xs font-semibold text-emerald-200">Render Canvas real · dirección/selección simuladas</p>
                  <p className="mt-1 break-all text-[10px] text-slate-400">Ensayo guardado: {props.demoState.projectPath}</p></div>
                <Status ready={props.demoState.metrics?.otherClipsUnchanged !== false}>Escena editable y persistente</Status>
              </div>
              {props.demoState.sequencePath && <div className="rounded-xl border border-slate-800 bg-black/30 p-3">
                <p className="mb-2 text-xs font-semibold text-white">Secuencia de tres clips · sin audio de plantilla</p>
                <video controls preload="metadata" src={props.toFileUrl(props.demoState.sequencePath)} className="max-h-[420px] w-full rounded-lg bg-black" />
              </div>}
              <div className="grid gap-3 lg:grid-cols-3">
                {scenes.map((scene: any) => <article key={scene.id} className="overflow-hidden rounded-xl border border-slate-800 bg-black/20">
                  <img src={props.toFileUrl(scene.previewPath)} alt={`Preview ${scene.id}`} className="aspect-[9/16] max-h-[420px] w-full object-contain bg-black" />
                  <div className="space-y-2 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-bold text-white">{scene.id} · {scene.templateId}</span><span className="text-[10px] text-slate-500">{Number(scene.durationSeconds || 3).toFixed(2)} s</span></div>
                    <p className="text-[10px] text-slate-400">Recursos: {(scene.resourceIds || []).join(', ') || 'assets locales del paquete'}</p>
                    <label className="block text-[10px] font-semibold text-slate-400">Texto editable de este clip
                      <input maxLength={120} value={drafts[scene.id] || ''} onChange={event => setDrafts(previous => ({ ...previous, [scene.id]: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0b0d11] px-2.5 py-2 text-xs text-white outline-none focus:border-indigo-500" />
                    </label>
                    <button onClick={() => void applyTextEdit(scene.id)} disabled={props.busy || !drafts[scene.id]?.trim()}
                      className="w-full rounded-lg border border-slate-700 px-2.5 py-2 text-[11px] font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-40">Aplicar solo a este clip</button>
                    {editMessages[scene.id] && <p className="text-[10px] text-emerald-300">{editMessages[scene.id]}</p>}
                  </div>
                </article>)}
              </div>
            </div>}
            {!props.demoState && <p className="mt-4 rounded-lg border border-slate-800 p-4 text-xs text-slate-500">No hay un ensayo guardado. Ejecuta el render simulado; el resultado quedará fuera de los proyectos existentes.</p>}
            {props.demoState?.metrics && <p className="mt-3 text-[10px] text-slate-500">Tiempos persistidos: selección simulada {props.demoState.metrics.selectionMs ?? '—'} ms · render {props.demoState.metrics.renderMs ?? '—'} ms · repetición local {props.demoState.metrics.cacheRepeatMs ?? '—'} ms · edición localizada {props.demoState.lastLocalizedEdit?.renderMs ?? '—'} ms. La caché externa está pendiente.</p>}
          </section>
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-slate-800 px-5 py-3">
          <p className="text-[10px] text-slate-500">Biblioteca persistente: {props.readiness?.library.version || 'pendiente'} recursos · {props.readiness?.templates.version || 'sin plantillas'} plantillas</p>
          <div className="flex gap-2">
            <button onClick={props.onRefresh} disabled={props.readinessLoading} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-50">{props.readinessLoading ? 'Actualizando…' : 'Actualizar estado'}</button>
            <button onClick={props.onClose} className="rounded-lg bg-slate-700 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-600">Cerrar</button>
          </div>
        </footer>
      </section>
    </div>
  );
}
