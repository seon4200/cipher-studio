import React from 'react';
import type { VisualsReadiness } from '../../../shared/visuals';

interface Props {
  readiness: VisualsReadiness | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onClose: () => void;
}

const StatePill = ({ ready, children }: { ready: boolean; children: React.ReactNode }) => (
  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ready
    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'}`}>
    {children}
  </span>
);

export function VisualsStatusPanel({ readiness, loading, error, onRefresh, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="visuals-status-title"
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#111319] p-5 shadow-2xl">
        <header className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="visuals-status-title" className="text-base font-bold text-white">Visuales · disponibilidad</h2>
            <p className="mt-1 text-xs text-slate-400">Diagnostico de catalogos, motores y conexiones de Cipher.</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-white/10 hover:text-white">×</button>
        </header>

        {loading && <p role="status" className="mb-4 text-sm text-slate-300">Verificando biblioteca y conexiones…</p>}
        {error && <p role="alert" className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}

        {readiness && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 bg-black/20 p-3">
              <div>
                <p className="text-xs font-semibold text-white">Render automatico de clips</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {readiness.readyForAutomaticRender ? 'Listo' : 'Bloqueado por componentes no disponibles'}
                </p>
              </div>
              <StatePill ready={readiness.readyForAutomaticRender}>
                {readiness.readyForAutomaticRender ? 'Listo' : 'Pendiente'}
              </StatePill>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-700 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">Biblioteca de imagenes</p>
                  <StatePill ready={readiness.library.installed}>
                    {readiness.library.installed ? 'Validada' : 'Incompleta'}
                  </StatePill>
                </div>
                <p className="text-[11px] text-slate-300">
                  {readiness.library.verifiedFiles} archivos · {readiness.library.heroCore} hero-core · {readiness.library.support} support
                </p>
                <p className="mt-1 text-[10px] text-slate-500">Version {readiness.library.version || 'sin instalar'}; maestros excluidos.</p>
              </div>
              <div className="rounded-xl border border-slate-700 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">Plantillas y motores</p>
                  <StatePill ready={readiness.templates.referencesVerifiedCount === readiness.templates.metadataCount && readiness.templates.metadataCount > 0}>
                    {readiness.templates.referencesVerifiedCount}/{readiness.templates.metadataCount} refs
                  </StatePill>
                </div>
                <p className="text-[11px] text-slate-300">Índice {readiness.templates.catalogVersion || 'no disponible'} · versión persistente {readiness.templates.version || 'sin activar'}.</p>
                <p className="mt-1 text-[10px] text-slate-400">{readiness.templates.renderReadyCount}/{readiness.templates.metadataCount} con referencias, dependencia y prueba de contrato. Canvas {readiness.templates.canvasDependencyVersion || 'pendiente'} · FFmpeg {readiness.templates.ffmpegAvailable ? 'disponible' : 'pendiente'}.</p>
                <div className="mt-2 space-y-1">
                  {readiness.templates.contractSmokeTests.map(test => (
                    <p key={test.contract} className={`text-[10px] ${test.passed ? 'text-emerald-300' : 'text-amber-200'}`}>
                      {test.passed ? '✓' : '•'} {test.contract} · {test.durationMs == null ? 'sin tiempo' : `${(test.durationMs / 1000).toFixed(2)} s`}
                    </p>
                  ))}
                </div>
                <p className="mt-2 text-[10px] text-slate-500">Muestras representativas; no equivalen a revisión visual completa de las 40 opciones.</p>
                {readiness.templates.missingPackages.length > 0 && (
                  <p className="mt-2 break-words text-[10px] text-amber-200">Paquetes faltantes: {readiness.templates.missingPackages.join(', ')}</p>
                )}
              </div>
              <div className="rounded-xl border border-slate-700 p-3">
                <p className="mb-2 text-xs font-semibold text-white">Direccion</p>
                <p className="text-[11px] text-slate-300">ChatGPT en Cipher: {readiness.providers.chatgpt.connected ? 'conectado' : 'sin cuenta activa'}.</p>
                <p className="mt-1 text-[11px] text-slate-300">DeepSeek ({readiness.providers.deepseek.model}): {readiness.providers.deepseek.configured ? 'credencial configurada' : 'sin credencial'}.</p>
                <p className="mt-1 text-[11px] text-amber-200">Jev: proveedor/modelo no identificado; sin adaptador verificado.</p>
              </div>
              <div className="rounded-xl border border-slate-700 p-3">
                <p className="mb-2 text-xs font-semibold text-white">Busqueda externa de imagenes</p>
                <p className="text-[11px] text-slate-300">
                  {readiness.providers.externalImageSearch.available ? 'Hay un adaptador de búsqueda de imágenes conectado.' : 'Cipher aún no tiene adaptador de búsqueda y descarga de imágenes; los conectores Pexels existentes buscan video.'}
                </p>
                {readiness.providers.externalImageSearch.configuredProviders.length > 0 && (
                  <p className="mt-1 text-[10px] text-slate-500">Proveedores configurados: {readiness.providers.externalImageSearch.configuredProviders.join(', ')}</p>
                )}
              </div>
            </div>

            {readiness.blockers.length > 0 && (
              <section className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
                <h3 className="mb-2 text-xs font-semibold text-amber-200">Bloqueos comprobados</h3>
                <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-300">
                  {readiness.blockers.map((blocker, index) => <li key={index}>{blocker}</li>)}
                </ul>
              </section>
            )}

            {readiness.templates.missingFiles.length > 0 && (
              <details className="rounded-xl border border-slate-700 p-3">
                <summary className="cursor-pointer text-[11px] font-semibold text-slate-300">Referencias de motor ausentes ({readiness.templates.missingFiles.length})</summary>
                <ul className="mt-2 max-h-28 list-disc space-y-1 overflow-y-auto pl-4 text-[10px] text-slate-500">
                  {readiness.templates.missingFiles.slice(0, 12).map(file => <li key={file}>{file}</li>)}
                </ul>
              </details>
            )}
            <p className="text-[10px] text-slate-500">La selección real depende de los proveedores indicados arriba. Las muestras Canvas se presentan por separado como simuladas.</p>
          </div>
        )}

        <footer className="mt-5 flex justify-end gap-2 border-t border-slate-800 pt-4">
          <button onClick={onRefresh} disabled={loading} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-50">Actualizar estado</button>
          <button onClick={onClose} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500">Cerrar</button>
        </footer>
      </section>
    </div>
  );
}
