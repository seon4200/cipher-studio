import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Paperclip, Send, Undo, Trash2, X, Film, Image as ImageIcon, CheckCircle2, AlertTriangle, Loader2, Youtube } from 'lucide-react';
import type { AccionEditorIA, AdjuntoEditorIA, MensajeHistorialEditorIA, SolicitudEditorIA } from '../../../main/editor-ia';
import type { MomentoDescargado } from '../../../main/momentos-clave';
import { MomentosClavePanel, type SolicitudComentarioCriticoUI } from './MomentosClavePanel';

export interface ResultadoAplicacionAcciones {
  aplicadas: string[];
  avisos: string[];
}

interface MensajeUI {
  id: string;
  rol: 'usuario' | 'asistente';
  texto: string;
  adjuntos?: Array<{ nombre: string; tipo: 'video' | 'imagen'; duracion: number }>;
  aplicadas?: string[];
  avisos?: string[];
  muestras?: string[];
  motorUsado?: string;
  error?: string;
}

function rutaAUrlLocal(p: string): string {
  const norm = String(p || '').replace(/\\/g, '/');
  const segs = norm.split('/').map((s, i) => (i === 0 && /^[a-zA-Z]:$/.test(s) ? s : encodeURIComponent(s)));
  return 'file:///' + segs.join('/');
}

export interface EditorIAPanelProps {
  projectPath: string | null;
  providerId: string;
  modelId: string;
  vertical: boolean;
  ytUrlExterno?: string;
  ytAutoKeyExterno?: number;
  obtenerEstadoVivo: () => NonNullable<SolicitudEditorIA['estadoVivo']>;
  onAplicarAcciones: (acciones: AccionEditorIA[]) => Promise<ResultadoAplicacionAcciones>;
  resumenMezcla?: string;
  onImportarMomentos?: (items: MomentoDescargado[]) => void;
  onCrearComentarioCritico?: (params: SolicitudComentarioCriticoUI) => Promise<{ ok: boolean; mensaje?: string; error?: string }>;
  onUndo: () => void;
  canUndo: boolean;
  onClose: () => void;
}

const SUGERENCIAS_RAPIDAS = [
  'Cambia del 0:00 al 0:03 por un collage rápido de imágenes del tema',
  'Revisa los primeros 15 segundos y dime qué mejorar',
  'Pon Detective gráficos al 70% y genéralo',
  'Activa subtítulos con acento rojo',
];

function etiquetaMotorActivo(providerId: string, modelId: string): string {
  const p = String(providerId || 'anthropic').toLowerCase();
  if (p === 'antigravity') return `Antigravity · ${modelId || 'gemini-4-hydrogen-medium'}`;
  const m = String(modelId || '').toLowerCase().includes('haiku') ? 'haiku' : 'sonnet';
  return `Claude Code · ${m}`;
}

export const EditorIAPanel: React.FC<EditorIAPanelProps> = ({
  projectPath,
  providerId,
  modelId,
  vertical,
  ytUrlExterno,
  ytAutoKeyExterno,
  obtenerEstadoVivo,
  onAplicarAcciones,
  resumenMezcla,
  onImportarMomentos,
  onCrearComentarioCritico,
  onUndo,
  canUndo,
  onClose,
}) => {
  const [pestana, setPestana] = useState<'chat' | 'momentos'>(ytUrlExterno ? 'momentos' : 'chat');
  const [ytUrlAuto, setYtUrlAuto] = useState<string>(ytUrlExterno || '');
  const [ytAutoKey, setYtAutoKey] = useState<number>(ytAutoKeyExterno || 0);
  const [mensajes, setMensajes] = useState<MensajeUI[]>([]);
  const [texto, setTexto] = useState('');
  const [adjuntos, setAdjuntos] = useState<AdjuntoEditorIA[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const finRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (ytUrlExterno && ytAutoKeyExterno) {
      setYtUrlAuto(ytUrlExterno);
      setYtAutoKey(ytAutoKeyExterno);
      setPestana('momentos');
    }
  }, [ytUrlExterno, ytAutoKeyExterno]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mensajes, enviando]);

  const agregarAdjuntosSinDuplicar = (nuevos: AdjuntoEditorIA[]) => {
    setAdjuntos((prev) => {
      const vistos = new Set(prev.map((x) => x.ruta.toLowerCase()));
      const copia = [...prev];
      for (const n of nuevos) {
        if (!vistos.has(n.ruta.toLowerCase())) {
          vistos.add(n.ruta.toLowerCase());
          copia.push(n);
        }
      }
      return copia;
    });
  };

  const handleElegirArchivos = async () => {
    if (enviando) return;
    const res = await window.electronAPI.editorIaElegirArchivos({
      projectPath: projectPath || undefined,
      vertical,
    });
    if (res?.success && Array.isArray(res.archivos) && res.archivos.length > 0) {
      agregarAdjuntosSinDuplicar(res.archivos);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setArrastrando(false);
    if (enviando) return;
    const files = Array.from(e.dataTransfer?.files || []);
    const rutas: string[] = [];
    for (const f of files) {
      try {
        const p = (window.electronAPI as any)?.getPathForFile
          ? (window.electronAPI as any).getPathForFile(f)
          : (f as any).path;
        if (typeof p === 'string' && p) rutas.push(p);
      } catch {
        // ignorar archivo sin ruta
      }
    }
    if (!rutas.length) return;
    const res = await window.electronAPI.editorIaInspeccionarArchivos({
      rutas,
      projectPath: projectPath || undefined,
      vertical,
    });
    if (res?.success && Array.isArray(res.archivos) && res.archivos.length > 0) {
      agregarAdjuntosSinDuplicar(res.archivos);
    }
  };

  const enviar = async (instruccionForzada?: string) => {
    const orden = (instruccionForzada ?? texto).trim();
    if (!orden || enviando) return;
    // Si John pega un enlace de YouTube, TikTok, Instagram o Facebook directamente en Chat IA,
    // abrir automáticamente Momentos YT y descargarlo/analizarlo
    const mYt = orden.match(/https?:\/\/(?:www\.|m\.|vm\.|vt\.)?(?:youtube\.com\/(?:watch\?[^\s]+|shorts\/[^\s]+)|youtu\.be\/[^\s]+|tiktok\.com\/[^\s]+|instagram\.com\/(?:reel|p|tv)\/[^\s]+|facebook\.com\/[^\s]+|fb\.watch\/[^\s]+)/i);
    if (mYt && mYt[0]) {
      const urlLimpia = mYt[0].replace(/[),.;]+$/, '');
      setTexto('');
      setYtUrlAuto(urlLimpia);
      setYtAutoKey((k) => k + 1);
      setPestana('momentos');
      return;
    }
    if (!projectPath) {
      setMensajes((prev) => [
        ...prev,
        {
          id: 'err-' + Date.now(),
          rol: 'asistente',
          texto: '',
          error: 'Abre o crea un proyecto primero para poder editarlo con IA.',
        },
      ]);
      return;
    }

    const adjuntosEnviados = [...adjuntos];
    const msgUsuario: MensajeUI = {
      id: 'u-' + Date.now(),
      rol: 'usuario',
      texto: orden,
      ...(adjuntosEnviados.length > 0
        ? { adjuntos: adjuntosEnviados.map((a) => ({ nombre: a.nombre, tipo: a.tipo, duracion: a.duracion })) }
        : {}),
    };

    const historial: MensajeHistorialEditorIA[] = mensajes
      .filter((m) => m.texto)
      .slice(-8)
      .map((m) => ({ rol: m.rol, texto: m.texto }));

    setMensajes((prev) => [...prev, msgUsuario]);
    setTexto('');
    setEnviando(true);

    try {
      const res = await window.electronAPI.editorIaEjecutar({
        projectPath,
        instruccion: orden,
        adjuntos: adjuntosEnviados,
        historial,
        providerId,
        modelId,
        estadoVivo: obtenerEstadoVivo(),
      });

      if (!res?.success) {
        setMensajes((prev) => [
          ...prev,
          {
            id: 'a-' + Date.now(),
            rol: 'asistente',
            texto: '',
            motorUsado: res?.motorUsado,
            error: res?.error || 'No se pudo completar la orden.',
          },
        ]);
        return;
      }

      let aplicadas: string[] = [];
      let avisos: string[] = [];
      const muestras: string[] = [];
      if (Array.isArray(res.acciones) && res.acciones.length > 0) {
        for (const acc of res.acciones) {
          if ((acc.tipo === 'crear_escena_libre' || acc.tipo === 'generar_imagen_ia') && Array.isArray(acc.muestras)) {
            muestras.push(...acc.muestras);
          }
        }
        const exec = await onAplicarAcciones(res.acciones);
        aplicadas = exec.aplicadas;
        avisos = exec.avisos;
        // Limpiar adjuntos si ya se usaron en acciones exitosas
        if (aplicadas.length > 0 && adjuntosEnviados.length > 0) {
          setAdjuntos([]);
        }
      }

      setMensajes((prev) => [
        ...prev,
        {
          id: 'a-' + Date.now(),
          rol: 'asistente',
          texto: res.respuesta,
          aplicadas,
          avisos,
          ...(muestras.length > 0 ? { muestras: muestras.slice(0, 6) } : {}),
          motorUsado: res.motorUsado,
        },
      ]);
    } catch (err: any) {
      setMensajes((prev) => [
        ...prev,
        {
          id: 'a-' + Date.now(),
          rol: 'asistente',
          texto: '',
          error: err?.message || 'Error inesperado ejecutando el Editor IA.',
        },
      ]);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div
      className={`fixed top-0 right-0 bottom-0 w-[400px] max-w-[92vw] z-40 bg-[#141416] border-l shadow-2xl flex flex-col transition-colors ${
        arrastrando ? 'border-emerald-400 ring-2 ring-emerald-500/40' : 'border-[#3a3a3c]'
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setArrastrando(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setArrastrando(false);
      }}
      onDrop={handleDrop}
    >
      {/* Header */}
      <div className="px-3.5 py-3 border-b border-[#2c2c2e] bg-[#1C1C1E] flex items-center justify-between gap-2 flex-shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-bold text-white">
            <Sparkles className="h-4 w-4 text-emerald-400 flex-shrink-0" />
            <span>Editor IA</span>
          </div>
          <div className="text-[10px] text-slate-400 truncate mt-0.5" title="Cambia el motor en el panel de Motor IA a la izquierda">
            Motor: <span className="text-emerald-300/90 font-medium">{etiquetaMotorActivo(providerId, modelId)}</span>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={onUndo}
            disabled={!canUndo || enviando}
            title="Deshacer último cambio (Ctrl+Z)"
            className="px-2 py-1 text-[11px] font-medium rounded-md bg-[#242426] border border-[#3a3a3c] text-slate-300 hover:text-white hover:border-slate-500 disabled:opacity-40 flex items-center gap-1"
          >
            <Undo className="h-3 w-3" />
            <span>Deshacer</span>
          </button>
          {mensajes.length > 0 && (
            <button
              onClick={() => setMensajes([])}
              disabled={enviando}
              title="Limpiar conversación"
              className="p-1.5 rounded-md bg-[#242426] border border-[#3a3a3c] text-slate-400 hover:text-rose-300 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={onClose}
            title="Cerrar Editor IA"
            className="p-1.5 rounded-md bg-[#242426] border border-[#3a3a3c] text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Pestañas: Chat IA | Momentos YouTube */}
      <div className="px-3 py-1.5 border-b border-[#2c2c2e] bg-[#18181a] flex items-center gap-1.5 flex-shrink-0">
        <button
          onClick={() => setPestana('chat')}
          className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            pestana === 'chat'
              ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-[#242426] border border-transparent'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Chat IA</span>
        </button>
        <button
          onClick={() => setPestana('momentos')}
          className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            pestana === 'momentos'
              ? 'bg-red-500/20 text-red-300 border border-red-500/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-[#242426] border border-transparent'
          }`}
        >
          <Youtube className="h-3.5 w-3.5" />
          <span>Momentos YT</span>
        </button>
      </div>

      {pestana === 'momentos' ? (
        <MomentosClavePanel
          providerId={providerId}
          modelId={modelId}
          urlInicial={ytUrlAuto}
          autoAnalizarKey={ytAutoKey}
          resumenMezcla={resumenMezcla}
          onCrearComentarioCritico={onCrearComentarioCritico}
          onUsarClips={(items, abrirChat) => {
            onImportarMomentos?.(items);
            const nuevosAdj: AdjuntoEditorIA[] = items.map((it) => ({
              ruta: it.ruta,
              nombre: it.titulo ? `${it.titulo}.mp4` : it.nombre,
              tipo: 'video',
              duracion: Number(it.duracion) > 0 ? Number(it.duracion) : 60,
            }));
            agregarAdjuntosSinDuplicar(nuevosAdj);
            if (abrirChat) {
              const titulos = items.map((it) => `"${it.titulo || it.nombre}"`).join(', ');
              setTexto((prev) =>
                prev.trim()
                  ? prev
                  : `Usa ${items.length === 1 ? 'este clip' : 'estos clips'} de YouTube (${titulos}) en el vídeo: `,
              );
              setPestana('chat');
            }
          }}
        />
      ) : (
      <>
      {/* Mensajes */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
        {mensajes.length === 0 ? (
          <div className="space-y-3 pt-2">
            <div className="p-3 rounded-xl bg-[#1C1C1E] border border-[#2c2c2e] text-xs text-slate-300 leading-relaxed">
              Dime qué quieres cambiar en el vídeo en español normal. Puedes adjuntar clips o imágenes y pedirme que los ponga en la intro, encima de un segundo concreto, cortar un clip, revisar qué falla o ajustar la mezcla y Detective gráficos.
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Ejemplos rápidos</div>
              {SUGERENCIAS_RAPIDAS.map((sug) => (
                <button
                  key={sug}
                  onClick={() => void enviar(sug)}
                  disabled={enviando || !projectPath}
                  className="w-full text-left px-2.5 py-2 rounded-lg bg-[#1C1C1E] hover:bg-[#242426] border border-[#2c2c2e] hover:border-emerald-500/40 text-[11px] text-slate-300 transition-colors disabled:opacity-40"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>
        ) : (
          mensajes.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.rol === 'usuario' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[92%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.rol === 'usuario'
                    ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-50'
                    : m.error
                      ? 'bg-rose-950/50 border border-rose-500/40 text-rose-200'
                      : 'bg-[#1C1C1E] border border-[#2c2c2e] text-slate-200'
                }`}
              >
                {m.adjuntos && m.adjuntos.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-1.5">
                    {m.adjuntos.map((a, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/30 border border-emerald-400/30 text-[10px] text-emerald-200"
                      >
                        {a.tipo === 'imagen' ? <ImageIcon className="h-2.5 w-2.5" /> : <Film className="h-2.5 w-2.5" />}
                        {a.nombre}
                      </span>
                    ))}
                  </div>
                )}

                {m.error ? m.error : m.texto}

                {m.aplicadas && m.aplicadas.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-[#2c2c2e] space-y-1">
                    {m.aplicadas.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-[11px] text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                )}

                {m.avisos && m.avisos.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-[#2c2c2e] space-y-1">
                    {m.avisos.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-[11px] text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                )}

                {m.muestras && m.muestras.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-[#2c2c2e]">
                    <div className="text-[10px] text-slate-400 mb-1.5">Vista previa de lo colocado:</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {m.muestras.map((rutaM, idx) => (
                        <img
                          key={idx}
                          src={rutaAUrlLocal(rutaM)}
                          alt={`Muestra ${idx + 1}`}
                          className="w-full h-24 object-cover rounded-md border border-[#3a3a3c] bg-black"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {m.motorUsado && (
                  <div className="mt-1.5 text-[9px] text-slate-500 text-right">{m.motorUsado}</div>
                )}
              </div>
            </div>
          ))
        )}

        {enviando && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1C1C1E] border border-[#2c2c2e] text-xs text-slate-300 w-fit">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            <span>Analizando el proyecto y preparando cambios…</span>
          </div>
        )}
        <div ref={finRef} />
      </div>

      {/* Adjuntos + Caja de entrada */}
      <div className="p-3 border-t border-[#2c2c2e] bg-[#1C1C1E] space-y-2 flex-shrink-0">
        {adjuntos.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {adjuntos.map((a) => (
              <div
                key={a.ruta}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#242426] border border-[#3a3a3c] text-[10px] text-slate-200 max-w-full"
              >
                {a.tipo === 'imagen' ? (
                  <ImageIcon className="h-3 w-3 text-sky-400 flex-shrink-0" />
                ) : (
                  <Film className="h-3 w-3 text-emerald-400 flex-shrink-0" />
                )}
                <span className="truncate max-w-[160px]" title={a.ruta}>
                  {a.nombre}
                </span>
                <span className="text-slate-500">{a.tipo === 'imagen' ? 'img' : `${a.duracion.toFixed(1)}s`}</span>
                <button
                  onClick={() => setAdjuntos((prev) => prev.filter((x) => x.ruta !== a.ruta))}
                  className="text-slate-400 hover:text-rose-300"
                  title="Quitar adjunto"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => void handleElegirArchivos()}
            disabled={enviando}
            className="px-2.5 py-1.5 rounded-lg bg-[#242426] hover:bg-[#2c2c2e] border border-[#3a3a3c] text-[11px] font-medium text-slate-200 flex items-center gap-1.5 disabled:opacity-40"
          >
            <Paperclip className="h-3.5 w-3.5 text-emerald-400" />
            <span>Adjuntar clip / imagen</span>
          </button>
          <span className="text-[10px] text-slate-500">o arrastra archivos aquí</span>
        </div>

        <div className="flex items-end gap-2">
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void enviar();
              }
            }}
            disabled={enviando}
            rows={2}
            placeholder={projectPath ? 'Ej: Cambia los primeros 4s por este clip y sube Detective al 70%…' : 'Abre un proyecto primero…'}
            className="flex-1 resize-none rounded-lg bg-[#121214] border border-[#3a3a3c] focus:border-emerald-500/60 focus:outline-none px-2.5 py-2 text-xs text-slate-100 placeholder-slate-500"
          />
          <button
            onClick={() => void enviar()}
            disabled={enviando || !texto.trim() || !projectPath}
            className="px-3 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-[#242426] disabled:text-slate-500 text-white font-semibold text-xs flex items-center gap-1 transition-colors flex-shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      </>
      )}
    </div>
  );
};
