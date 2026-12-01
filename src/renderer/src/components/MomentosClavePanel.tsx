import React, { useEffect, useState } from 'react';
import {
  Youtube,
  Sparkles,
  Download,
  Play,
  CheckSquare,
  Square,
  AlertTriangle,
  Loader2,
  FolderOpen,
  X,
  RefreshCw,
  CheckCircle2,
  Volume2,
  Scissors,
  FlipHorizontal,
  ZoomIn,
  Crop,
  Save,
  Undo2,
  Move,
} from 'lucide-react';
import type {
  GuionCriticoMomento,
  MomentoAnalizado,
  MomentoDescargado,
  ResultadoAnalisisMomentos,
} from '../../../main/momentos-clave';

function rutaAUrlLocal(p: string): string {
  const norm = String(p || '').replace(/\\/g, '/');
  const segs = norm.split('/').map((s, i) => (i === 0 && /^[a-zA-Z]:$/.test(s) ? s : encodeURIComponent(s)));
  return 'file:///' + segs.join('/');
}

function fmtTiempo(seg?: number): string {
  const s = Math.max(0, Math.round(Number(seg) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${p(h)}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}

export interface SolicitudComentarioCriticoUI {
  clip: MomentoDescargado;
  gancho: string;
  cierreCritico: string;
  conclusiones: string[];
  paralelismos: string[];
  porcentajesRespuestaTexto?: string;
  montarAutomatico?: boolean;
}

export interface MomentosClavePanelProps {
  providerId?: string;
  modelId?: string;
  urlInicial?: string;
  autoAnalizarKey?: number;
  resumenMezcla?: string;
  onUsarClips: (items: MomentoDescargado[], abrirChatConResumen?: boolean) => void;
  onCrearComentarioCritico?: (params: SolicitudComentarioCriticoUI) => Promise<{ ok: boolean; mensaje?: string; error?: string }>;
}

export const MomentosClavePanel: React.FC<MomentosClavePanelProps> = ({
  providerId,
  modelId,
  urlInicial,
  autoAnalizarKey,
  resumenMezcla,
  onUsarClips,
  onCrearComentarioCritico,
}) => {
  const [url, setUrl] = useState(urlInicial || '');
  const [rangoDuracion, setRangoDuracion] = useState<'corto' | 'medio' | 'largo'>('largo');
  const [analizando, setAnalizando] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [progreso, setProgreso] = useState('');
  const [error, setError] = useState('');
  const [analisis, setAnalisis] = useState<ResultadoAnalisisMomentos | null>(null);
  const [marcadosCandidatos, setMarcadosCandidatos] = useState<Record<number, boolean>>({});

  // Clips ya descargados en descargas/momentos/YYYY-MM-DD/
  const [guardados, setGuardados] = useState<MomentoDescargado[]>([]);
  const [cargandoGuardados, setCargandoGuardados] = useState(false);

  // Modal grande para reproducir/escuchar 1–3 clips descargados y elegir cuáles usar ahora
  const [modalAbierto, setModalAbierto] = useState(false);
  const [clipsParaEscuchar, setClipsParaEscuchar] = useState<MomentoDescargado[]>([]);
  const [seleccionadosModal, setSeleccionadosModal] = useState<Record<string, boolean>>({});
  const [clipReproduciendo, setClipReproduciendo] = useState<string | null>(null);

  // Fase 4: Generador de Gancho + Cierre crítico con conclusiones y paralelismos
  const [enfoqueCritico, setEnfoqueCritico] = useState('');
  const [porcentajesRespuestaTexto, setPorcentajesRespuestaTexto] = useState('40% stock, 30% IA fotos, 30% visuales');
  const [generandoGuion, setGenerandoGuion] = useState(false);
  const [armandoCritico, setArmandoCritico] = useState(false);
  const [guionCritico, setGuionCritico] = useState<GuionCriticoMomento | null>(null);
  const [guionCriticoRuta, setGuionCriticoRuta] = useState<string>('');
  const [errorCritico, setErrorCritico] = useState('');
  const [okCritico, setOkCritico] = useState('');
  const [montarAuto, setMontarAuto] = useState(true);

  // Bloque 1: Editor rápido del clip dentro del modal (recorte, zoom, mover/pan, espejo, crop arrastrable y Ctrl+Z)
  const [edDesde, setEdDesde] = useState<string>('0');
  const [edHasta, setEdHasta] = useState<string>('');
  const [edZoom, setEdZoom] = useState<number>(1.0);
  const [edPan, setEdPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [edCrop, setEdCrop] = useState<{ left: number; top: number; right: number; bottom: number } | null>(null);
  const [edCropping, setEdCropping] = useState<boolean>(false);
  const [edCropDraft, setEdCropDraft] = useState<{ left: number; top: number; right: number; bottom: number }>({
    left: 8,
    top: 8,
    right: 8,
    bottom: 8,
  });
  const [edEspejo, setEdEspejo] = useState<boolean>(false);
  const [edFormato, setEdFormato] = useState<'original' | '16:9' | '9:16'>('original');
  const [guardandoEdicion, setGuardandoEdicion] = useState<boolean>(false);
  const [msgEdicion, setMsgEdicion] = useState<string>('');
  const [arrastrandoPan, setArrastrandoPan] = useState<boolean>(false);
  const [usarWhisper, setUsarWhisper] = useState<boolean>(false);
  const [importandoCorto, setImportandoCorto] = useState<boolean>(false);
  const modalVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const modalPreviewRef = React.useRef<HTMLDivElement | null>(null);

  type SnapshotEdicion = {
    edDesde: string;
    edHasta: string;
    edZoom: number;
    edPan: { x: number; y: number };
    edCrop: { left: number; top: number; right: number; bottom: number } | null;
    edEspejo: boolean;
    edFormato: 'original' | '16:9' | '9:16';
    clipsParaEscuchar: MomentoDescargado[];
    seleccionadosModal: Record<string, boolean>;
    clipReproduciendo: string | null;
  };
  const [histEdicion, setHistEdicion] = useState<SnapshotEdicion[]>([]);

  const capturarSnapshot = (): SnapshotEdicion => ({
    edDesde,
    edHasta,
    edZoom,
    edPan: { ...edPan },
    edCrop: edCrop ? { ...edCrop } : null,
    edEspejo,
    edFormato,
    clipsParaEscuchar: [...clipsParaEscuchar],
    seleccionadosModal: { ...seleccionadosModal },
    clipReproduciendo,
  });

  const pushHistEdicion = () => {
    const snap = capturarSnapshot();
    setHistEdicion((prev) => [...prev.slice(-24), snap]);
  };

  const deshacerEdicion = () => {
    setHistEdicion((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setEdDesde(last.edDesde);
      setEdHasta(last.edHasta);
      setEdZoom(last.edZoom);
      setEdPan(last.edPan);
      setEdCrop(last.edCrop);
      setEdCropping(false);
      setEdEspejo(last.edEspejo);
      setEdFormato(last.edFormato);
      setClipsParaEscuchar(last.clipsParaEscuchar);
      setSeleccionadosModal(last.seleccionadosModal);
      setClipReproduciendo(last.clipReproduciendo);
      setMsgEdicion('Cambio deshecho (Ctrl+Z)');
      return prev.slice(0, -1);
    });
  };

  useEffect(() => {
    if (!modalAbierto) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const activo = document.activeElement as HTMLElement | null;
        const tipo = (activo?.getAttribute('type') || '').toLowerCase();
        const escribiendoTexto =
          activo?.tagName === 'TEXTAREA' ||
          (activo?.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'number'].includes(tipo));
        if (escribiendoTexto) return;
        e.preventDefault();
        deshacerEdicion();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalAbierto, histEdicion.length]);

  const handlePanMouseDown = (e: React.MouseEvent) => {
    if (edCropping || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    pushHistEdicion();
    setArrastrandoPan(true);
    const startX = e.clientX - edPan.x;
    const startY = e.clientY - edPan.y;
    const onMove = (mv: MouseEvent) => {
      setEdPan({ x: mv.clientX - startX, y: mv.clientY - startY });
    };
    const onUp = () => {
      setArrastrandoPan(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleCropHandleMouseDown = (
    e: React.MouseEvent,
    handle: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right',
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const container = modalPreviewRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const onMove = (mv: MouseEvent) => {
      const xp = ((mv.clientX - rect.left) / rect.width) * 100;
      const yp = ((mv.clientY - rect.top) / rect.height) * 100;
      setEdCropDraft((prev) => {
        let { left, right, top, bottom } = prev;
        if (handle === 'top-left') {
          left = Math.max(0, Math.min(100 - right - 12, xp));
          top = Math.max(0, Math.min(100 - bottom - 12, yp));
        } else if (handle === 'top-right') {
          right = Math.max(0, Math.min(100 - left - 12, 100 - xp));
          top = Math.max(0, Math.min(100 - bottom - 12, yp));
        } else if (handle === 'bottom-left') {
          left = Math.max(0, Math.min(100 - right - 12, xp));
          bottom = Math.max(0, Math.min(100 - top - 12, 100 - yp));
        } else {
          right = Math.max(0, Math.min(100 - left - 12, 100 - xp));
          bottom = Math.max(0, Math.min(100 - top - 12, 100 - yp));
        }
        return {
          left: Math.round(left * 10) / 10,
          right: Math.round(right * 10) / 10,
          top: Math.round(top * 10) / 10,
          bottom: Math.round(bottom * 10) / 10,
        };
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleImportarCorto = async (desdeArchivoLocal = false, urlForzada?: string, forzarWhisper?: boolean) => {
    if (!window.electronAPI?.momentosImportarCorto || importandoCorto || analizando || descargando) return;
    setError('');
    setProgreso('');
    const urlUsar = String(urlForzada ?? url).trim();
    const conWhisper = forzarWhisper !== undefined ? forzarWhisper : usarWhisper;
    let rutaLocal: string | undefined;
    if (desdeArchivoLocal) {
      const pick = await window.electronAPI.momentosElegirLocal?.();
      if (!pick?.success || !pick.ruta) return;
      rutaLocal = pick.ruta;
    } else if (!urlUsar) {
      setError('Pega primero el enlace de TikTok, Instagram, Facebook o YouTube.');
      return;
    }
    setImportandoCorto(true);
    setProgreso(desdeArchivoLocal ? 'Importando vídeo local…' : 'Descargando vídeo corto…');
    try {
      const r = await window.electronAPI.momentosImportarCorto({
        url: desdeArchivoLocal ? undefined : urlUsar,
        rutaLocal,
        usarWhisper: conWhisper,
        recortarRelleno: true,
      });
      if (!r?.success || !r.item) {
        setError(r?.error || 'No se pudo importar el vídeo.');
        return;
      }
      await cargarGuardados();
      const nuevo = r.item;
      setClipsParaEscuchar([nuevo]);
      setSeleccionadosModal({ [nuevo.ruta]: true });
      setClipReproduciendo(nuevo.ruta);
      resetEdicionParaClip(nuevo);
      setModalAbierto(true);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setImportandoCorto(false);
      setProgreso('');
    }
  };

  const resetEdicionParaClip = (clip: MomentoDescargado | undefined) => {
    setEdDesde('0');
    setEdHasta(clip?.duracion ? String(Math.round(clip.duracion * 10) / 10) : '');
    setEdZoom(1.0);
    setEdPan({ x: 0, y: 0 });
    setEdCrop(null);
    setEdCropping(false);
    setEdEspejo(false);
    setEdFormato('original');
    setMsgEdicion('');
  };

  const guardarClipEditado = async (clip: MomentoDescargado) => {
    if (!window.electronAPI?.momentosEditarClip || guardandoEdicion) return;
    pushHistEdicion();
    setGuardandoEdicion(true);
    setMsgEdicion('');
    try {
      const box = modalVideoRef.current || modalPreviewRef.current;
      const panXFrac = box?.clientWidth ? edPan.x / box.clientWidth : 0;
      const panYFrac = box?.clientHeight ? edPan.y / box.clientHeight : 0;
      const r = await window.electronAPI.momentosEditarClip({
        rutaOrigen: clip.ruta,
        desde: Math.max(0, Number(edDesde) || 0),
        hasta: edHasta.trim() ? Number(edHasta) : undefined,
        zoom: edZoom,
        panXFrac,
        panYFrac,
        crop: edCrop,
        espejo: edEspejo,
        formato: edFormato,
        titulo: clip.titulo || clip.nombre,
        motivo: clip.motivo,
        transcripcion: clip.transcripcion,
        url: clip.url,
        verificar: clip.verificar,
      });
      if (!r?.success || !r.item) {
        setMsgEdicion('Error: ' + (r?.error || 'No se pudo guardar el clip editado.'));
        return;
      }
      const nuevo = r.item;
      setClipsParaEscuchar((prev) => [nuevo, ...prev]);
      // Seleccionar SOLO el tramo recién recortado para usar ese tramo solamente
      setSeleccionadosModal({ [nuevo.ruta]: true });
      setClipReproduciendo(nuevo.ruta);
      resetEdicionParaClip(nuevo);
      setMsgEdicion(`Tramo listo y seleccionado: ${nuevo.nombre}`);
      await cargarGuardados();
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const generarGuionParaClip = async (clip: MomentoDescargado) => {
    if (!window.electronAPI?.momentosGenerarGuionCritico || generandoGuion) return;
    setErrorCritico('');
    setOkCritico('');
    if (!clip.transcripcion?.trim()) {
      setErrorCritico('Este clip no tiene transcripción guardada para generar el análisis crítico.');
      return;
    }
    setGenerandoGuion(true);
    try {
      const r = await window.electronAPI.momentosGenerarGuionCritico({
        titulo: clip.titulo || clip.nombre,
        transcripcion: clip.transcripcion,
        duracionFragmento: Number(clip.duracion) || 60,
        instruccionUsuario: enfoqueCritico.trim() || undefined,
        proveedor: providerId,
        modelo: modelId,
      });
      if (!r?.success || !r.guion) {
        setErrorCritico(r?.error || 'No se pudo generar el guion crítico.');
        return;
      }
      setGuionCritico(r.guion);
      setGuionCriticoRuta(clip.ruta);
    } catch (e: any) {
      setErrorCritico(String(e?.message || e || 'Error generando el guion crítico.'));
    } finally {
      setGenerandoGuion(false);
    }
  };

  const montarComentarioCritico = async (clip: MomentoDescargado) => {
    if (!onCrearComentarioCritico || !guionCritico || armandoCritico) return;
    setErrorCritico('');
    setOkCritico('');
    setArmandoCritico(true);
    try {
      const r = await onCrearComentarioCritico({
        clip,
        gancho: guionCritico.gancho,
        cierreCritico: guionCritico.cierreCritico,
        conclusiones: guionCritico.conclusiones,
        paralelismos: guionCritico.paralelismos,
        porcentajesRespuestaTexto: porcentajesRespuestaTexto.trim() || undefined,
        montarAutomatico: montarAuto,
      });
      if (!r.ok) {
        setErrorCritico(r.error || 'No se pudo armar el vídeo crítico.');
        return;
      }
      setOkCritico(r.mensaje || 'Gancho + clip + cierre crítico montados con tu voz clonada.');
      setModalAbierto(false);
    } finally {
      setArmandoCritico(false);
    }
  };

  const cargarGuardados = async () => {
    if (!window.electronAPI?.momentosListar) return;
    setCargandoGuardados(true);
    try {
      const r = await window.electronAPI.momentosListar();
      if (r?.success && Array.isArray(r.items)) setGuardados(r.items);
    } finally {
      setCargandoGuardados(false);
    }
  };

  useEffect(() => {
    void cargarGuardados();
    if (!window.electronAPI?.onMomentosProgreso) return;
    const off = window.electronAPI.onMomentosProgreso((msg) => setProgreso(msg));
    return () => { off?.(); };
  }, []);

  useEffect(() => {
    if (urlInicial && autoAnalizarKey) {
      setUrl(urlInicial);
      const esRedSocial = /(?:tiktok\.com|instagram\.com|facebook\.com|fb\.watch)/i.test(urlInicial);
      if (esRedSocial) {
        setUsarWhisper(true);
        void handleImportarCorto(false, urlInicial, true);
      } else {
        void handleAnalizar(urlInicial);
      }
    }
  }, [urlInicial, autoAnalizarKey]);

  const handleAnalizar = async (urlForzada?: string) => {
    const limpio = String(urlForzada ?? url).trim();
    if (!limpio || analizando || descargando) return;
    // TikTok / Instagram / Facebook no tienen subtítulos: van directo a descarga + Whisper.
    // Y si John marcó «Usar Whisper», también se usa Whisper en vez de exigir subtítulos.
    const esRedSocial = /(?:tiktok\.com|instagram\.com|facebook\.com|fb\.watch)/i.test(limpio);
    if (esRedSocial || usarWhisper) {
      if (!usarWhisper) setUsarWhisper(true);
      await handleImportarCorto(false, limpio, true);
      return;
    }
    setError('');
    setProgreso('Conectando con YouTube…');
    setAnalizando(true);
    const limites =
      rangoDuracion === 'corto'
        ? { min: 45, max: 90 }
        : rangoDuracion === 'medio'
          ? { min: 90, max: 150 }
          : { min: 120, max: 180 };
    try {
      const r = await window.electronAPI.momentosAnalizar({
        url: limpio,
        minSegundos: limites.min,
        maxSegundos: limites.max,
        cantidad: 5,
        proveedor: providerId,
        modelo: modelId,
      });
      if (!r?.success) {
        setError(r?.error || 'No se pudieron analizar los momentos de este enlace.');
        setAnalisis(null);
        return;
      }
      setAnalisis(r);
      // Pre-marcar los 3 primeros válidos por comodidad
      const init: Record<number, boolean> = {};
      (r.momentos || []).forEach((m, idx) => {
        if (idx < 3 && m.valido) init[idx] = true;
      });
      setMarcadosCandidatos(init);
    } catch (e: any) {
      setError(String(e?.message || e || 'Error analizando el enlace.'));
    } finally {
      setAnalizando(false);
      setProgreso('');
    }
  };

  const descargarVarios = async (lista: MomentoAnalizado[], abrirModalEscucha: boolean) => {
    if (!analisis?.url || lista.length === 0 || descargando) return;
    setError('');
    setDescargando(true);
    const bajados: MomentoDescargado[] = [];
    try {
      for (let i = 0; i < lista.length; i++) {
        const m = lista[i];
        setProgreso(`Bajando clip ${i + 1}/${lista.length}: "${m.titulo}"…`);
        const r = await window.electronAPI.momentosDescargar({
          url: analisis.url,
          inicio: m.inicio,
          fin: m.fin,
          titulo: m.titulo,
          motivo: m.motivo,
          transcripcion: m.transcripcion,
          verificar: m.verificar,
        });
        if (r?.success && r.item) {
          bajados.push(r.item);
        } else {
          setError((prev) => (prev ? `${prev} · ` : '') + (r?.error || `No se pudo bajar "${m.titulo}"`));
        }
      }
      await cargarGuardados();
      if (bajados.length === 0) return;

      if (!abrirModalEscucha) {
        // Flujo rápido: usar 1 clip directo sin abrir panel extra
        onUsarClips(bajados, true);
      } else {
        // Abrir panel de escucha para reproducir y escoger 1, 2 o 3
        setClipsParaEscuchar(bajados);
        const sel: Record<string, boolean> = {};
        bajados.forEach((b) => { sel[b.ruta] = true; });
        setSeleccionadosModal(sel);
        setClipReproduciendo(bajados[0]?.ruta || null);
        setModalAbierto(true);
      }
    } finally {
      setDescargando(false);
      setProgreso('');
    }
  };

  const abrirModalConGuardados = (items: MomentoDescargado[]) => {
    if (!items.length) return;
    setClipsParaEscuchar(items);
    const sel: Record<string, boolean> = {};
    items.forEach((b, idx) => { sel[b.ruta] = idx === 0; });
    setSeleccionadosModal(sel);
    setClipReproduciendo(items[0]?.ruta || null);
    setModalAbierto(true);
  };

  const toggleCandidato = (idx: number) => {
    setMarcadosCandidatos((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const candidatosMarcados = (analisis?.momentos || []).filter((_, i) => marcadosCandidatos[i]);

  // Agrupar clips guardados por día
  const guardadosPorDia = guardados.reduce<Record<string, MomentoDescargado[]>>((acc, item) => {
    const k = item.dia || 'Sin fecha';
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {});
  const diasOrdenados = Object.keys(guardadosPorDia).sort().reverse();

  const elegidosEnModal = clipsParaEscuchar.filter((c) => seleccionadosModal[c.ruta]);

  return (
    <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 text-xs text-slate-200">
      {/* Entrada de enlace de YouTube */}
      <div className="rounded-lg border border-[#2c2c2e] bg-[#1C1C1E] p-2.5 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
          <Youtube className="h-3.5 w-3.5 text-red-400" />
          <span>Sacar momentos clave de YouTube</span>
        </div>
        <p className="text-[10px] text-slate-400 leading-relaxed">
          Pega un vídeo largo de YouTube. Saco los subtítulos, propongo 3–5 momentos y bajas solo los clips que quieras escuchar o usar.
        </p>
        <div className="flex items-center gap-1 text-[10px]">
          <span className="text-slate-400 mr-1">Duración del clip:</span>
          {(
            [
              { id: 'largo', label: '2–3 min' },
              { id: 'medio', label: '1.5–2.5 min' },
              { id: 'corto', label: '45–90 s' },
            ] as const
          ).map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => setRangoDuracion(op.id)}
              disabled={analizando || descargando}
              className={`px-2 py-0.5 rounded border font-medium transition-colors ${
                rangoDuracion === op.id
                  ? 'bg-emerald-600/25 border-emerald-500/60 text-emerald-200'
                  : 'bg-[#141416] border-[#3a3a3c] text-slate-400 hover:text-slate-200'
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void handleAnalizar(); }}
            placeholder="https://www.youtube.com/watch?v=..."
            disabled={analizando || descargando}
            className="flex-1 bg-[#141416] border border-[#3a3a3c] rounded-md px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            onClick={() => void handleAnalizar()}
            disabled={!url.trim() || analizando || descargando || importandoCorto}
            className="px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] disabled:opacity-40 flex items-center gap-1 flex-shrink-0"
          >
            {analizando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>Analizar</span>
          </button>
        </div>
        {/* Vídeos cortos (TikTok / Instagram / Facebook / MP4 local) + Whisper opcional */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-[#2c2c2e] text-[10px]">
          <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={usarWhisper}
              onChange={(e) => setUsarWhisper(e.target.checked)}
              disabled={analizando || descargando || importandoCorto}
              className="accent-purple-500"
            />
            <span>Usar Whisper (TikTok / IG / FB / sin subtítulos)</span>
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handleImportarCorto(false)}
              disabled={!url.trim() || analizando || descargando || importandoCorto}
              className="px-2 py-1 rounded bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/50 text-purple-200 font-semibold disabled:opacity-40"
              title="Descargar enlace corto (TikTok / Instagram / Facebook / YouTube) y transcribir si Whisper está marcado"
            >
              {importandoCorto ? 'Importando…' : 'Importar corto'}
            </button>
            <button
              type="button"
              onClick={() => void handleImportarCorto(true)}
              disabled={analizando || descargando || importandoCorto}
              className="px-2 py-1 rounded bg-[#252529] hover:bg-[#323238] border border-[#3a3a3c] text-slate-200 font-semibold disabled:opacity-40"
              title="Subir un vídeo MP4 de tu PC para recortar, aplicar zoom/espejo y transcribir con Whisper"
            >
              Subir MP4
            </button>
          </div>
        </div>
        {progreso && (
          <div className="flex items-center gap-1.5 text-[10px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded px-2 py-1">
            <Loader2 className="h-3 w-3 animate-spin flex-shrink-0" />
            <span className="truncate">{progreso}</span>
          </div>
        )}
        {error && (
          <div className="flex items-start gap-1.5 text-[10px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Resultados del análisis (3–5 momentos candidatos) */}
      {analisis?.success && (analisis.momentos || []).length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-white truncate" title={analisis.titulo}>
                {analisis.titulo}
              </div>
              <div className="text-[10px] text-slate-400">
                {fmtTiempo(analisis.duracion)} · {analisis.idioma} ({analisis.tipoSubtitulo}) · {analisis.momentos?.length} momentos
              </div>
            </div>
            <button
              onClick={() => void descargarVarios(candidatosMarcados, true)}
              disabled={candidatosMarcados.length === 0 || descargando}
              className="px-2.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-semibold text-[10px] disabled:opacity-40 flex items-center gap-1 flex-shrink-0"
              title="Descarga los clips marcados y abre el panel para escucharlos y elegir"
            >
              {descargando ? <Loader2 className="h-3 w-3 animate-spin" /> : <Volume2 className="h-3 w-3" />}
              <span>Bajar ({candidatosMarcados.length}) y escuchar</span>
            </button>
          </div>

          <div className="space-y-2">
            {(analisis.momentos || []).map((m, idx) => {
              const marcado = Boolean(marcadosCandidatos[idx]);
              return (
                <div
                  key={`${m.inicio}-${m.fin}-${idx}`}
                  className={`rounded-lg border p-2.5 space-y-1.5 transition-colors ${
                    marcado
                      ? 'border-emerald-500/50 bg-emerald-500/5'
                      : 'border-[#2c2c2e] bg-[#1C1C1E]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <button
                      onClick={() => toggleCandidato(idx)}
                      className="mt-0.5 text-emerald-400 hover:text-emerald-300 flex-shrink-0"
                      title="Marcar para descargar y escuchar"
                    >
                      {marcado ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-slate-500" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-semibold text-[11px] text-white leading-snug">
                          #{idx + 1} · {m.titulo}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#2c2c2e] text-emerald-300 flex-shrink-0">
                          {fmtTiempo(m.inicio)}–{fmtTiempo(m.fin)} ({Math.round(m.duracion)}s)
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-300 mt-1 leading-relaxed">{m.motivo}</p>
                      {m.verificar.length > 0 && (
                        <div className="mt-1.5 text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded px-2 py-1">
                          <span className="font-semibold">Verificar:</span> {m.verificar.join(' · ')}
                        </div>
                      )}
                      {m.avisos.length > 0 && (
                        <div className="mt-1 text-[10px] text-rose-300">
                          Aviso: {m.avisos.join(' · ')}
                        </div>
                      )}
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          onClick={() => void descargarVarios([m], false)}
                          disabled={descargando}
                          className="px-2 py-1 rounded bg-emerald-600/90 hover:bg-emerald-500 text-white text-[10px] font-medium disabled:opacity-40 flex items-center gap-1"
                          title="Baja solo este clip y llévalo directo al chat sin abrir el panel de escucha"
                        >
                          <Download className="h-3 w-3" />
                          <span>Usar solo este (directo)</span>
                        </button>
                        <button
                          onClick={() => void descargarVarios([m], true)}
                          disabled={descargando}
                          className="px-2 py-1 rounded bg-[#2c2c2e] hover:bg-[#3a3a3c] text-slate-200 text-[10px] disabled:opacity-40 flex items-center gap-1"
                        >
                          <Play className="h-3 w-3" />
                          <span>Bajar y escuchar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Clips ya descargados y guardados por día */}
      <div className="rounded-lg border border-[#2c2c2e] bg-[#1C1C1E] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
            <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
            <span>Guardados por día ({guardados.length})</span>
          </div>
          <div className="flex items-center gap-1">
            {guardados.length > 0 && (
              <button
                onClick={() => abrirModalConGuardados(guardados.slice(0, 6))}
                className="px-2 py-0.5 rounded bg-sky-600/20 border border-sky-500/40 text-sky-300 hover:bg-sky-600/30 text-[10px] flex items-center gap-1"
              >
                <Play className="h-2.5 w-2.5" />
                <span>Abrir panel de escucha</span>
              </button>
            )}
            <button
              onClick={() => void cargarGuardados()}
              disabled={cargandoGuardados}
              className="p-1 rounded bg-[#242426] hover:bg-[#2c2c2e] text-slate-400 hover:text-white"
              title="Actualizar lista"
            >
              <RefreshCw className={`h-3 w-3 ${cargandoGuardados ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {guardados.length === 0 ? (
          <p className="text-[10px] text-slate-500">
            Aún no hay momentos descargados. Cada clip que bajes se guarda en <span className="font-mono text-slate-400">descargas/momentos/AAAA-MM-DD</span> para reutilizarlo después.
          </p>
        ) : (
          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {diasOrdenados.map((dia) => (
              <div key={dia} className="space-y-1">
                <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                  {dia} ({guardadosPorDia[dia].length})
                </div>
                {guardadosPorDia[dia].map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded bg-[#141416] border border-[#2c2c2e] px-2 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-slate-200 truncate" title={item.titulo || item.nombre}>
                        {item.titulo || item.nombre}
                      </div>
                      <div className="text-[9px] text-slate-500">
                        {item.inicio !== undefined && item.fin !== undefined
                          ? `${fmtTiempo(item.inicio)}–${fmtTiempo(item.fin)} (${Math.round(item.duracion || item.fin - item.inicio)}s)`
                          : `${(item.bytes / (1024 * 1024)).toFixed(1)} MB`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        onClick={() => abrirModalConGuardados([item])}
                        className="px-1.5 py-1 rounded bg-[#242426] hover:bg-[#3a3a3c] text-slate-300 text-[10px]"
                        title="Reproducir y escuchar"
                      >
                        <Play className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => onUsarClips([item], true)}
                        className="px-2 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white text-[10px] font-medium"
                      >
                        Usar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal grande para reproducir/escuchar los clips descargados y escoger 1, 2 o 3 */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[88vh] bg-[#141416] border border-[#3a3a3c] rounded-xl shadow-2xl flex flex-col overflow-hidden">
            {/* Header modal */}
            <div className="px-4 py-3 border-b border-[#2c2c2e] bg-[#1C1C1E] flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                  <span>Escuchar y elegir clips para este vídeo</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Escucha cada clip y marca cuáles quieres usar ahora (los demás quedan guardados en Descargas por día para otros vídeos).
                </div>
              </div>
              <button
                onClick={() => setModalAbierto(false)}
                className="p-1.5 rounded-md bg-[#242426] text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Cuerpo: reproductor a la izquierda + lista seleccionable a la derecha */}
            <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-3 p-4">
              <div className="md:col-span-7 flex flex-col gap-2">
                {(() => {
                  const activo = clipsParaEscuchar.find((c) => c.ruta === clipReproduciendo) || clipsParaEscuchar[0];
                  if (!activo) return null;
                  return (
                    <>
                      <div
                        onWheel={(e) => {
                          e.preventDefault();
                          const delta = e.deltaY < 0 ? 0.1 : -0.1;
                          setEdZoom((z) => {
                            const nz = Math.max(1.0, Math.min(2.5, Math.round((z + delta) * 100) / 100));
                            if (nz <= 1.01) setEdPan({ x: 0, y: 0 });
                            return nz;
                          });
                        }}
                        className="relative w-full h-[360px] rounded-lg bg-black border border-[#2c2c2e] overflow-hidden flex items-center justify-center select-none"
                      >
                        <div
                          ref={modalPreviewRef}
                          className="relative inline-flex items-center justify-center max-h-[360px] max-w-full overflow-hidden"
                        >
                          <video
                            ref={modalVideoRef}
                            key={activo.ruta}
                            src={rutaAUrlLocal(activo.ruta)}
                            controls
                            autoPlay
                            style={{
                              transform: `translate(${edPan.x}px, ${edPan.y}px) scale(${edZoom}) ${edEspejo ? 'scaleX(-1)' : ''}`.trim(),
                              clipPath: edCrop
                                ? `inset(${edCrop.top}% ${edCrop.right}% ${edCrop.bottom}% ${edCrop.left}%)`
                                : 'none',
                              aspectRatio: edFormato === '9:16' ? '9 / 16' : edFormato === '16:9' ? '16 / 9' : undefined,
                              objectFit: edFormato !== 'original' ? 'cover' : 'contain',
                            }}
                            className="max-h-[360px] max-w-full transition-transform duration-75"
                          />
                          {/* Zona superior arrastrable para mover/reencuadrar sin tapar los controles de play/volumen */}
                          {!edCropping && (
                            <div
                              onMouseDown={handlePanMouseDown}
                              style={{ cursor: arrastrandoPan ? 'grabbing' : 'grab' }}
                              title="Arrastra para mover / reencuadrar el vídeo (o usa la rueda del ratón para zoom)"
                              className="absolute inset-x-0 top-0 bottom-11 z-10"
                            />
                          )}
                          {/* Caja interactiva de Crop arrastrable sobre el área exacta del vídeo */}
                          {edCropping && (
                            <div className="absolute inset-0 z-20 pointer-events-none">
                              <div
                                style={{
                                  position: 'absolute',
                                  top: `${edCropDraft.top}%`,
                                  bottom: `${edCropDraft.bottom}%`,
                                  left: `${edCropDraft.left}%`,
                                  right: `${edCropDraft.right}%`,
                                  border: '2px solid #38bdf8',
                                  boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)',
                                }}
                                className="pointer-events-auto"
                              >
                                {(['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const).map((h) => (
                                  <div
                                    key={h}
                                    onMouseDown={(e) => handleCropHandleMouseDown(e, h)}
                                    className="w-3.5 h-3.5 bg-sky-400 border-2 border-white rounded-full absolute shadow"
                                    style={{
                                      top: h.includes('top') ? '-7px' : undefined,
                                      bottom: h.includes('bottom') ? '-7px' : undefined,
                                      left: h.includes('left') ? '-7px' : undefined,
                                      right: h.includes('right') ? '-7px' : undefined,
                                      cursor:
                                        h === 'top-left' || h === 'bottom-right' ? 'nwse-resize' : 'nesw-resize',
                                    }}
                                  />
                                ))}
                                <div className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      pushHistEdicion();
                                      setEdCrop({ ...edCropDraft });
                                      setEdCropping(false);
                                      setMsgEdicion('Crop aplicado en vista previa (dale a Aplicar y usar este clip para guardarlo)');
                                    }}
                                    className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-semibold shadow"
                                  >
                                    ✓ Aplicar crop
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEdCropping(false)}
                                    className="px-2 py-0.5 rounded bg-[#252529] hover:bg-[#323238] text-slate-200 text-[10px] border border-[#3a3a3c] shadow"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Barra rápida de edición del clip: Recorte, Zoom, Mover, Espejo, Crop, Ctrl+Z y Guardar */}
                      <div className="rounded-lg bg-[#1C1C1E] border border-[#2c2c2e] p-2.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[11px] font-semibold text-white flex items-center gap-1.5">
                            <Scissors className="h-3.5 w-3.5 text-sky-400" />
                            <span>Ajuste rápido del clip (antes de usar)</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={deshacerEdicion}
                              disabled={histEdicion.length === 0 || guardandoEdicion}
                              className="px-2 py-1 rounded bg-[#252529] hover:bg-[#323238] border border-[#3a3a3c] text-slate-200 text-[10px] disabled:opacity-35 flex items-center gap-1"
                              title="Deshacer último cambio (Ctrl+Z)"
                            >
                              <Undo2 className="h-3 w-3" />
                              <span>Deshacer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const t = modalVideoRef.current?.currentTime;
                                if (typeof t === 'number' && Number.isFinite(t)) {
                                  pushHistEdicion();
                                  setEdDesde((Math.round(t * 10) / 10).toString());
                                }
                              }}
                              className="px-2 py-1 rounded bg-[#252529] hover:bg-[#323238] border border-[#3a3a3c] text-slate-200 text-[10px]"
                              title="Marcar el segundo actual del reproductor como inicio del tramo"
                            >
                              [ Inicio aquí
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const t = modalVideoRef.current?.currentTime;
                                if (typeof t === 'number' && Number.isFinite(t)) {
                                  pushHistEdicion();
                                  setEdHasta((Math.round(t * 10) / 10).toString());
                                }
                              }}
                              className="px-2 py-1 rounded bg-[#252529] hover:bg-[#323238] border border-[#3a3a3c] text-slate-200 text-[10px]"
                              title="Marcar el segundo actual del reproductor como fin del tramo"
                            >
                              Fin aquí ]
                            </button>
                            <button
                              onClick={() => void guardarClipEditado(activo)}
                              disabled={guardandoEdicion}
                              className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-semibold disabled:opacity-40 flex items-center gap-1"
                            >
                              {guardandoEdicion ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                              <span>{guardandoEdicion ? 'Aplicando…' : 'Aplicar y usar este clip'}</span>
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                          <label className="space-y-0.5">
                            <span className="text-slate-400">Desde (s)</span>
                            <input
                              type="number"
                              min={0}
                              step={0.5}
                              value={edDesde}
                              onChange={(e) => setEdDesde(e.target.value)}
                              className="w-full bg-[#141416] border border-[#3a3a3c] rounded px-1.5 py-1 text-white"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-slate-400">Hasta (s)</span>
                            <input
                              type="number"
                              min={0.5}
                              step={0.5}
                              value={edHasta}
                              onChange={(e) => setEdHasta(e.target.value)}
                              placeholder={activo.duracion ? String(Math.round(activo.duracion)) : 'fin'}
                              className="w-full bg-[#141416] border border-[#3a3a3c] rounded px-1.5 py-1 text-white"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-slate-400 flex items-center justify-between">
                              <span className="flex items-center gap-1"><ZoomIn className="h-3 w-3" /> Zoom ({edZoom.toFixed(1)}x)</span>
                              {(edZoom !== 1 || edPan.x !== 0 || edPan.y !== 0) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    pushHistEdicion();
                                    setEdZoom(1.0);
                                    setEdPan({ x: 0, y: 0 });
                                  }}
                                  className="text-sky-400 hover:text-sky-300"
                                >
                                  Reset
                                </button>
                              )}
                            </span>
                            <input
                              type="range"
                              min={1}
                              max={2.5}
                              step={0.05}
                              value={edZoom}
                              onMouseDown={pushHistEdicion}
                              onChange={(e) => {
                                const nz = Number(e.target.value);
                                setEdZoom(nz);
                                if (nz <= 1.01) setEdPan({ x: 0, y: 0 });
                              }}
                              className="w-full accent-sky-400 mt-1"
                            />
                          </label>
                          <div className="space-y-0.5">
                            <span className="text-slate-400 flex items-center gap-1">Formato / Encuadre</span>
                            <select
                              value={edFormato}
                              onChange={(e) => {
                                pushHistEdicion();
                                setEdFormato(e.target.value as any);
                              }}
                              className="w-full bg-[#141416] border border-[#3a3a3c] rounded px-1.5 py-1 text-white text-[10px]"
                            >
                              <option value="original">Original</option>
                              <option value="9:16">9:16 (Vertical)</option>
                              <option value="16:9">16:9 (Horizontal)</option>
                            </select>
                          </div>
                        </div>
                        {/* Fila de herramientas visuales: Crop arrastrable, Mover/Centrar, Modo Espejo */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#2c2c2e] text-[10px]">
                          <button
                            type="button"
                            onClick={() => {
                              if (!edCropping) {
                                setEdCropDraft(edCrop ? { ...edCrop } : { left: 8, top: 8, right: 8, bottom: 8 });
                                setEdCropping(true);
                              } else {
                                setEdCropping(false);
                              }
                            }}
                            className={`px-2 py-1 rounded border flex items-center gap-1 font-medium ${
                              edCropping || edCrop
                                ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                                : 'bg-[#141416] border-[#3a3a3c] text-slate-300 hover:text-white'
                            }`}
                            title="Recortar bordes del vídeo (arrastra las esquinas)"
                          >
                            <Crop className="h-3 w-3" />
                            <span>{edCropping ? 'Editando Crop…' : edCrop ? 'Crop activo' : 'Crop'}</span>
                          </button>
                          {edCrop && (
                            <button
                              type="button"
                              onClick={() => {
                                pushHistEdicion();
                                setEdCrop(null);
                                setEdCropping(false);
                              }}
                              className="px-1.5 py-1 rounded bg-[#252529] border border-[#3a3a3c] text-slate-300 hover:text-white"
                            >
                              Reset Crop
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              pushHistEdicion();
                              setEdEspejo((v) => !v);
                            }}
                            title="Modo espejo (voltear horizontalmente)"
                            className={`px-2 py-1 rounded border flex items-center gap-1 font-medium ${
                              edEspejo
                                ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                                : 'bg-[#141416] border-[#3a3a3c] text-slate-300 hover:text-white'
                            }`}
                          >
                            <FlipHorizontal className="h-3 w-3" />
                            <span>Espejo{edEspejo ? ' ✓' : ''}</span>
                          </button>
                          <span className="text-slate-400 flex items-center gap-1 ml-auto">
                            <Move className="h-3 w-3 text-slate-400" />
                            <span>
                              {edPan.x !== 0 || edPan.y !== 0
                                ? `Movido (${Math.round(edPan.x)}, ${Math.round(edPan.y)}px)`
                                : 'Arrastra el vídeo para mover'}
                            </span>
                            {(edPan.x !== 0 || edPan.y !== 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  pushHistEdicion();
                                  setEdPan({ x: 0, y: 0 });
                                }}
                                className="text-sky-400 hover:text-sky-300 ml-1"
                              >
                                Centrar
                              </button>
                            )}
                          </span>
                        </div>
                        {msgEdicion && (
                          <div className={`text-[10px] ${msgEdicion.startsWith('Error') ? 'text-amber-300' : 'text-emerald-300'}`}>
                            {msgEdicion}
                          </div>
                        )}
                      </div>

                      <div className="rounded-lg bg-[#1C1C1E] border border-[#2c2c2e] p-2.5 space-y-1">
                        <div className="text-xs font-semibold text-white">{activo.titulo || activo.nombre}</div>
                        <div className="text-[10px] text-slate-400">
                          Guardado en: <span className="font-mono text-slate-300">descargas/momentos/{activo.dia}/{activo.nombre}</span>
                        </div>
                        {activo.motivo && (
                          <div className="text-[11px] text-slate-300 pt-1">{activo.motivo}</div>
                        )}
                        {activo.transcripcion && (
                          <div className="text-[10px] text-slate-400 max-h-20 overflow-y-auto border-t border-[#2c2c2e] pt-1.5 mt-1">
                            <span className="text-slate-300 font-semibold">Transcripción: </span>
                            {activo.transcripcion}
                          </div>
                        )}
                      </div>

                      {/* Fase 4: Gancho + Cierre crítico con conclusiones y paralelismos */}
                      {onCrearComentarioCritico && (
                        <div className="rounded-lg bg-[#1C1C1E] border border-emerald-500/30 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>Vídeo crítico (Gancho + Clip + Cierre con tu voz)</span>
                            </div>
                            <button
                              onClick={() => void generarGuionParaClip(activo)}
                              disabled={generandoGuion || armandoCritico || !activo.transcripcion}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold disabled:opacity-40 flex items-center gap-1"
                            >
                              {generandoGuion ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                              <span>{guionCritico && guionCriticoRuta === activo.ruta ? 'Regenerar guion' : 'Generar gancho y cierre'}</span>
                            </button>
                          </div>
                          <input
                            type="text"
                            value={enfoqueCritico}
                            onChange={(e) => setEnfoqueCritico(e.target.value)}
                            placeholder="Opcional: qué enfoque, crítica o paralelismo quieres darle…"
                            className="w-full bg-[#141416] border border-[#3a3a3c] rounded px-2 py-1 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                          />
                          {errorCritico && (
                            <div className="text-[10px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1">
                              {errorCritico}
                            </div>
                          )}
                          {okCritico && (
                            <div className="text-[10px] text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded px-2 py-1">
                              {okCritico}
                            </div>
                          )}
                          {guionCritico && guionCriticoRuta === activo.ruta && (
                            <div className="space-y-2 pt-1">
                              <div>
                                <div className="text-[10px] font-semibold text-slate-300 mb-1">1) Gancho inicial (tu voz clonada · 5–9s):</div>
                                <textarea
                                  rows={2}
                                  value={guionCritico.gancho}
                                  onChange={(e) => setGuionCritico({ ...guionCritico, gancho: e.target.value })}
                                  className="w-full bg-[#141416] border border-[#3a3a3c] rounded p-1.5 text-[11px] text-slate-100 focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                              <div>
                                <div className="text-[10px] font-semibold text-slate-300 mb-1">2) Cierre crítico con conclusiones y paralelismos (tu voz clonada):</div>
                                <textarea
                                  rows={4}
                                  value={guionCritico.cierreCritico}
                                  onChange={(e) => setGuionCritico({ ...guionCritico, cierreCritico: e.target.value })}
                                  className="w-full bg-[#141416] border border-[#3a3a3c] rounded p-1.5 text-[11px] text-slate-100 focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                              {(guionCritico.conclusiones.length > 0 || guionCritico.paralelismos.length > 0) && (
                                <div className="text-[10px] text-slate-400 space-y-0.5">
                                  {guionCritico.conclusiones.length > 0 && (
                                    <div><span className="text-emerald-300 font-semibold">Conclusiones:</span> {guionCritico.conclusiones.join(' · ')}</div>
                                  )}
                                  {guionCritico.paralelismos.length > 0 && (
                                    <div><span className="text-sky-300 font-semibold">Paralelismos:</span> {guionCritico.paralelismos.join(' · ')}</div>
                                  )}
                                </div>
                              )}
                              <div className="rounded bg-[#141416] border border-[#2c2c2e] px-2.5 py-2 text-[10px] text-slate-300 space-y-1.5">
                                {resumenMezcla && (
                                  <div>
                                    <div className="font-semibold text-white">1) Fragmento de YouTube (usa tus porcentajes manuales):</div>
                                    <div className="text-sky-300/90 font-mono text-[10px]">{resumenMezcla}</div>
                                  </div>
                                )}
                                <div className="space-y-1">
                                  <div className="font-semibold text-white">2) Tu respuesta con voz clonada (Gancho + Cierre · 0% original, por escrito):</div>
                                  <input
                                    type="text"
                                    value={porcentajesRespuestaTexto}
                                    onChange={(e) => setPorcentajesRespuestaTexto(e.target.value)}
                                    placeholder="Ej: 40% stock, 30% IA fotos, 30% visuales, detective 70%"
                                    className="w-full bg-[#1C1C1E] border border-[#3a3a3c] rounded px-2 py-1 text-[10px] text-emerald-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                                  />
                                </div>
                                <label className="flex items-center gap-1.5 pt-0.5 cursor-pointer text-slate-300">
                                  <input
                                    type="checkbox"
                                    checked={montarAuto}
                                    onChange={(e) => setMontarAuto(e.target.checked)}
                                    className="accent-emerald-500"
                                  />
                                  <span>Lanzar montaje completo automáticamente (puedes dejarlo corriendo solo)</span>
                                </label>
                              </div>
                              <button
                                onClick={() => void montarComentarioCritico(activo)}
                                disabled={armandoCritico || !guionCritico.gancho.trim() || !guionCritico.cierreCritico.trim()}
                                className="w-full py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] disabled:opacity-40 flex items-center justify-center gap-1.5"
                              >
                                {armandoCritico ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                                <span>
                                  {armandoCritico
                                    ? 'Generando voz clonada y montando…'
                                    : montarAuto
                                      ? 'Sí, haz todo el vídeo solo (Gancho + Clip + Cierre + Montaje)'
                                      : 'Generar voz clonada y preparar en timeline'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="md:col-span-5 space-y-2">
                <div className="text-[11px] font-semibold text-slate-300">
                  Clips descargados ({clipsParaEscuchar.length}) — marca los que usarás hoy:
                </div>
                <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
                  {clipsParaEscuchar.map((clip, i) => {
                    const marcado = Boolean(seleccionadosModal[clip.ruta]);
                    const viendo = clipReproduciendo === clip.ruta;
                    return (
                      <div
                        key={clip.ruta}
                        className={`rounded-lg border p-2.5 cursor-pointer transition-colors ${
                          viendo
                            ? 'border-sky-400 bg-sky-500/10'
                            : marcado
                              ? 'border-emerald-500/50 bg-emerald-500/5'
                              : 'border-[#2c2c2e] bg-[#1C1C1E]'
                        }`}
                        onClick={() => setClipReproduciendo(clip.ruta)}
                      >
                        <div className="flex items-start gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSeleccionadosModal((prev) => ({ ...prev, [clip.ruta]: !prev[clip.ruta] }));
                            }}
                            className="mt-0.5 text-emerald-400 flex-shrink-0"
                          >
                            {marcado ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-slate-500" />}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold text-white leading-snug">
                              Clip #{i + 1} · {clip.titulo || clip.nombre}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                              {clip.inicio !== undefined && clip.fin !== undefined && (
                                <span className="font-mono text-emerald-300">
                                  {fmtTiempo(clip.inicio)}–{fmtTiempo(clip.fin)} ({Math.round(clip.duracion || clip.fin - clip.inicio)}s)
                                </span>
                              )}
                              <span>· {clip.dia}</span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setClipReproduciendo(clip.ruta);
                                }}
                                className="px-2 py-0.5 rounded bg-[#242426] hover:bg-[#3a3a3c] text-slate-200 text-[10px] flex items-center gap-1"
                              >
                                <Play className="h-2.5 w-2.5" />
                                <span>{viendo ? 'Escuchando…' : 'Escuchar'}</span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setModalAbierto(false);
                                  onUsarClips([clip], true);
                                }}
                                className="px-2 py-0.5 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white text-[10px] font-medium"
                              >
                                Usar solo este
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer modal */}
            <div className="px-4 py-3 border-t border-[#2c2c2e] bg-[#1C1C1E] flex items-center justify-between gap-2">
              <div className="text-[11px] text-slate-400">
                Seleccionados ahora: <span className="text-white font-semibold">{elegidosEnModal.length}</span> de {clipsParaEscuchar.length}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setModalAbierto(false)}
                  className="px-3 py-1.5 rounded-md bg-[#242426] hover:bg-[#2c2c2e] text-slate-300 text-xs"
                >
                  Guardar para después
                </button>
                <button
                  disabled={elegidosEnModal.length === 0}
                  onClick={() => {
                    setModalAbierto(false);
                    onUsarClips(elegidosEnModal, true);
                  }}
                  className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs disabled:opacity-40 flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {elegidosEnModal.length === 1
                      ? 'Hacer vídeo con este clip'
                      : `Hacer vídeo con estos ${elegidosEnModal.length} clips`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
