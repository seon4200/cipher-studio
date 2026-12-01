import React, { useState, useEffect, useMemo, useCallback } from 'react'
import ReactDOM from 'react-dom/client'
import { 
  Play, Pause, FastForward, Rewind, Video, Volume2, VolumeX, Sparkles, Clock, 
  Scissors, Type, Languages, Download, Upload, Plus, 
  FolderOpen, Trash2, Maximize, Copy, Clipboard, Crop, FlipHorizontal,
  Undo, Redo, Sliders, ChevronDown, Save, Music
} from 'lucide-react'
import './styles/globals.css'
import TrendsPanel from './TrendsPanel'
import { ORDENES_CORTOS, MEZCLA_CUERPO, cierreDelGuion, type OrdenCortos } from '../../shared/videos-cortos'
import type { ManifiestoPegatinas } from '../../main/visuals/pegatinas'
import type { ManifiestoDetectiveGraficos, PiezaCatalogoDetective, ElementoDetectiveGrafico } from '../../main/visuals/detective-graficos'
import FondoDifuminado from './FondoDifuminado'
import CrearIA, { AjustesCrear, MI_ESTILO, estiloValeEn, seReescribe, conPlanLegal, bloqueoPlanLegal, conVideoDeOrigen, valeDetective, detectiveEnVertical, type ArchivoCrear, type EstiloElegido, type FuenteCrear, type NoticiaElegida, type PasoCrear, type EstadoCrear, type Propuesta, type FormatoCrear } from './CrearIA'
import { AnimatedGraphic } from './AnimatedGraphic'
import type { BuildSummary } from '../../shared/build-plan'
import { previewAllocation, validateInput } from '../../shared/build-plan'
import { tituloDeVentana, type EstadoVentanas } from '../../shared/titulo-ventana'
import { DirectorSettingsPanel, type DirectorAvailability } from './components/DirectorSettingsPanel'
import { DEFAULT_DIRECTOR_MODEL, DEFAULT_DIRECTOR_PROVIDER, normalizeDirectorPreference, type DirectorProviderId } from '../../shared/director-provider'
import { DEFAULT_VERIFICADOR_FOTOS, normalizarVerificadorFotos, type VerificadorFotosId } from '../../shared/image-verification'
import type { VisualsAutomaticResult, VisualsDemoResult, VisualsProgress, VisualsReadiness } from '../../shared/visuals'
import { VisualsStatusPanel } from './components/VisualsStatusPanel'
import { CapaSubtitulos, PanelSubtitulos, useBloquesSubtitulo, decidirAutomatico, aplicarAutomatico, tramosSinSubtitulo, CONFIG_SUBTITULOS_POR_DEFECTO, type ConfigSubtitulos, type ClipDelMontaje } from './components/PanelSubtitulos'
import { estiloEfectivo, subtitulosSoloSobreVideo } from '../../shared/subtitulos-estilo'
import { COLORES_DE_FUENTE, colorDeClip } from './utils/colores-fuente'
import { VisualsStudioPanel } from './components/VisualsStudioPanel'
import { PublicarPanel } from './components/PublicarPanel'
import { EditorIAPanel, type ResultadoAplicacionAcciones } from './components/EditorIAPanel'
import type { AccionEditorIA, AdjuntoEditorIA, SolicitudEditorIA } from '../../main/editor-ia'
// LocalMixPanel YA NO SE PINTA: duplicaba los porcentajes del panel canonico y, al activarse,
// lo ocultaba entero. Su codigo sigue en el repositorio y en el historial.
import { emptyLocalMix, type LocalMixState } from './components/LocalMixPanel'
import { DURACIONES, caracteresPara, ganchoDeSegmentos, etiquetaDeDuracion, nombreDeDuracion, esEspanol, type MinutosGuion } from '../../shared/duracion-guion'
import { repartirTransiciones } from '../../shared/reparto-transiciones'
import { repartirCorreccion, textoDeSegmentos } from '../../shared/reparto-correccion'
import { repartirEnteros, repartirPesos, sanearPesos } from '../../shared/repartir-pesos'
import { partirClip } from './partir-clip'
import { encajarClip, type ClipDeTimeline } from './encajar-clip'
import { musicaValida, VOLUMEN_MUSICA_POR_DEFECTO, type PistaMusica } from '../../shared/musica'
import { capasValidas, cortesDelMontaje, capaSoltada, colocarCapa, recortarCapa, partirCapa, encuadreDeCapa, capaEn, segundoDeArchivo, pistaLibre, aFotograma, type Capa } from '../../shared/capas'
import { capasConStockDetective, quitarStockDetective, tramosSinSubtitulosConCapas, ORIGEN_STOCK_DETECTIVE } from '../../shared/stock-detective'
import VoiceStudio from './components/VoiceStudio'

/* ------------------------------------------------------------------
   App component (ya existente)
   ------------------------------------------------------------------ */

// Convierte una ruta de Windows en una url file:// que el reproductor pueda abrir.
// Concatenar la ruta a pelo NO carga si lleva espacios, acentos o '#': medido en un
// Chromium real, da MEDIA_ELEMENT_ERROR. Hoy no se nota porque el proyecto vive en
// C:\Proyectos\..., pero en C:\Users\Jose\... no se veria NADA.
//
// No se usa pathToFileURL de Node: el preload va en SANDBOX y su require('url') devuelve un
// polyfill de navegador SIN pathToFileURL — existe como funcion y revienta al llamarla.
// Esta version escapa por segmentos dejando la unidad ("C:") intacta. Sobre-escapa & + = [ ]
// respecto a pathToFileURL, y eso es INOCUO: medido cargando ficheros reales con esos
// caracteres, las dos formas cargan igual.
// Zoom de la línea de tiempo en % del ancho visible: 100 % = todo el vídeo cabe; 2000 % = 20 veces,
// para cortar casi fotograma a fotograma. Cada paso multiplica por 1,25, así se nota igual de cerca
// y de lejos. Fuera del componente a propósito: el atajo de teclado vive en un efecto que se crea
// una sola vez y tiene que usar siempre las mismas funciones.
const ZOOM_MIN = 100
const ZOOM_MAX = 2000
const PASO_ZOOM = 1.25
const acercarZoom = (z: number) => Math.min(ZOOM_MAX, Math.round(z * PASO_ZOOM))
const alejarZoom = (z: number) => Math.max(ZOOM_MIN, Math.round(z / PASO_ZOOM))
const zoomABarra = (z: number) =>
  (Math.log(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z)) / ZOOM_MIN) / Math.log(ZOOM_MAX / ZOOM_MIN)) * 1000
const barraAZoom = (v: number) => Math.round(ZOOM_MIN * Math.pow(ZOOM_MAX / ZOOM_MIN, Math.max(0, Math.min(1000, v)) / 1000))

const rutaAUrl = (p: string) =>
  'file:///' + p.replace(/\\/g, '/').split('/')
    .map((seg, i) => (i === 0 ? seg : encodeURIComponent(seg))).join('/')

interface Clip {
  id: string;
  name: string;
  duration: string;
  durationSeconds: number;
  type: 'video' | 'audio';
  path: string;
  size: string;
  url?: string;
  category?: string;
  thumbnailUrl?: string;
  graphicData?: any;
}

interface TimelineClip {
  buildPlanId?: string;
  id: string;
  name: string;
  startSeconds: number;
  durationSeconds: number;
  /** Tipo de clip, incluye 'graphic' para gráficos animados */
  type?: 'video' | 'audio' | 'graphic';
  path?: string;
  url?: string;
  origDurationSeconds?: number;
  segmentStartOffset?: number;
  segmentIndex?: number;
  text?: string;
  /** Datos específicos del gráfico (emoji, valor, label, etc.) */
  graphicData?: any;
  category?: string;
  originalCategory?: string;
  thumbnailUrl?: string;
}

interface GeneratedVoiceVersion {
  id: string;
  timestamp: number;
  voiceId?: string;
  speaker: string;
  model: string;
  speed: number;
  stability: number;
  text: string;
  filePath: string;
  audioUrl: string;
  durationSeconds?: number;
}

interface TimelineVersion {
  id: string;
  name: string;
  timestamp: number;
  timelineVideoClips: TimelineClip[];
}


function App() {
  const [isPlaying, setIsPlaying] = useState(false)
  const [appMode, setAppMode] = useState<'editor' | 'crear'>('editor');
  // EL BOTON DE TIEMPOS. Null = sin limite, que es como se comportaba antes.
  const [minutosGuion, setMinutosGuion] = useState<MinutosGuion | null>(null);
  const [abrirTiempos, setAbrirTiempos] = useState<boolean>(false);
  const [showVoiceStudio, setShowVoiceStudio] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState('00:00:15:22')
  const [perfectSyncMode, setPerfectSyncMode] = useState(false)
  const [showVideoV2Track, setShowVideoV2Track] = useState(false)
  const [syncWeights, setSyncWeights] = useState([40, 35, 25])
  
  // Project Management States
  const [activeProjectPath, setActiveProjectPath] = useState<string | null>(null)
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null)
  const [activeProjectName, setActiveProjectName] = useState<string | null>(null)
  const [projectsList, setProjectsList] = useState<any[]>([])
  const [showNewProjectModal, setShowNewProjectModal] = useState(false)
  const [showVisualsStatus, setShowVisualsStatus] = useState(false)
  const [showVisualsStudio, setShowVisualsStudio] = useState(false)
  const [visualsReadiness, setVisualsReadiness] = useState<VisualsReadiness | null>(null)
  const [visualsReadinessLoading, setVisualsReadinessLoading] = useState(false)
  const [visualsReadinessError, setVisualsReadinessError] = useState<string | null>(null)
  const [visualsDemoState, setVisualsDemoState] = useState<any>(null)
  const [visualsDemoResult, setVisualsDemoResult] = useState<VisualsDemoResult | null>(null)
  const [visualsAutomaticResult, setVisualsAutomaticResult] = useState<VisualsAutomaticResult | null>(null)
  const [visualsProgress, setVisualsProgress] = useState<VisualsProgress | null>(null)
  // Segundos desde que empezo el montaje. Sin un numero que avance, una pantalla quieta durante
  // minutos parece un cuelgue aunque todo vaya bien.
  const [segundosDeMontaje, setSegundosDeMontaje] = useState(0)
  const [visualsBusy, setVisualsBusy] = useState(false)
  const [visualsAccountBusy, setVisualsAccountBusy] = useState(false)
  const [visualsStudioError, setVisualsStudioError] = useState<string | null>(null)
  const [newProjectName, setNewProjectName] = useState('')
  const [mainProcessTime, setMainProcessTime] = useState<string>('Esperando...')
  const [selectedTool, setSelectedTool] = useState<string | null>(null)
  const refreshVisualsReadiness = useCallback(async () => {
    setVisualsReadinessLoading(true)
    setVisualsReadinessError(null)
    try {
      const result = await window.electronAPI.getVisualsReadiness()
      if (!result.success || !result.readiness) throw new Error(result.error || 'No se pudo leer el estado de Visuales.')
      setVisualsReadiness(result.readiness)
    } catch (error: any) {
      setVisualsReadinessError(String(error?.message || error))
    } finally {
      setVisualsReadinessLoading(false)
    }
  }, [])
  
  // State for imported files/clips
  const [clips, setClips] = useState<Clip[]>([])

  const [timelineVideoClips, setTimelineVideoClips] = useState<TimelineClip[]>([])
  // Los videos de ENCIMA (pistas v2, v3...), aparte de la pista de abajo. Ver `shared/capas.ts`.
  const [capas, setCapas] = useState<Capa[]>([])
  const [timelineVersions, setTimelineVersions] = useState<TimelineVersion[]>([])
  const [activeVersionId, setActiveVersionId] = useState<string>('')

  const handleSelectTimelineVersion = (versionId: string) => {
    setActiveVersionId(versionId);
    const targetVersion = timelineVersions.find(v => v.id === versionId);
    if (targetVersion) {
      setTimelineVideoClips(targetVersion.timelineVideoClips);
      pushHistory(targetVersion.timelineVideoClips);
    }
  };

  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  // Canvas Preview Active Video States
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null)
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const videoV2Ref = React.useRef<HTMLVideoElement>(null)
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  
  // Timeline zoom and container refs
  // ZOOM DE LA LÍNEA DE TIEMPO, en % del ancho visible (09-11-2026). Antes era un ancho mínimo en
  // píxeles (1200-6000): en una pantalla ancha la línea ya medía ~1780 px, así que de 100 % a casi
  // 150 % no cambiaba nada y John dijo «no sirve hacer zoom». Ahora 100 % = todo el vídeo cabe, y
  // cada paso (x1,25) se nota. Ver ZOOM_MIN, ZOOM_MAX, acercarZoom y alejarZoom.
  const [timelineZoom, setTimelineZoom] = useState(ZOOM_MIN)
  const timelineTracksRef = React.useRef<HTMLDivElement>(null)
  // El mismo elemento como ESTADO: la línea de tiempo aparece después de abrir un proyecto, y lo que
  // se le engancha (la rueda) tiene que enterarse de cuándo existe. Ver el efecto de la rueda.
  const [pistasEl, setPistasEl] = useState<HTMLDivElement | null>(null)
  
  // Track volume states
  const [videoTrackVolume, setVideoTrackVolume] = useState(1.0)
  const [isVideoTrackMuted, setIsVideoTrackMuted] = useState(false)
  const [audioTrackVolume, setAudioTrackVolume] = useState(1.0)
  const [isAudioTrackMuted, setIsAudioTrackMuted] = useState(false)

  // Zoom, pan, crop and mirror states
  const [zoom, setZoom] = useState(1)
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 })
  // El pan se PERSISTE en fraccion y se APLICA en pixeles. Al cargar un proyecto la caja del
  // preview aun no mide nada, asi que la fraccion espera aqui hasta poder convertirse.
  const [panFraccionPendiente, setPanFraccionPendiente] = useState<{ x: number; y: number } | null>(null)
  const [isPanning, setIsPanning] = useState(false)
  const [extrayendoAudio, setExtrayendoAudio] = useState(false)
  const [panStart, setPanStart] = useState({ x: 0, y: 0 })
  const [isCropping, setIsCropping] = useState(false)
  const [cropRect, setCropRect] = useState({ left: 10, top: 10, right: 10, bottom: 10 })
  const [activeCrop, setActiveCrop] = useState<{ left: number; top: number; right: number; bottom: number } | null>(null)
  const [isMirrored, setIsMirrored] = useState(false)
  const [pantallaDividida, setPantallaDividida] = useState<{
    activo: boolean;
    rutaYoutube?: string;
    tituloArriba?: string;
    subtituloArriba?: string;
    inicioYoutube?: number;
    finYoutube?: number;
    espejo?: boolean;
  }>({ activo: false, tituloArriba: '', subtituloArriba: '', espejo: false });
  const [mostrarPanelDividida, setMostrarPanelDividida] = useState(false);
  const splitTopVideoRef = React.useRef<HTMLVideoElement | null>(null);
  // SUBTITULOS: `isSubtitling` es solo "el apartado esta abierto" (como `isCropping`); lo que se
  // guarda en el proyecto es `subtitulos`, igual que `activeCrop`.
  const [isSubtitling, setIsSubtitling] = useState(false)
  const [subtitulos, setSubtitulos] = useState<ConfigSubtitulos>(CONFIG_SUBTITULOS_POR_DEFECTO)
  const [copiedClip, setCopiedClip] = useState<TimelineClip | null>(null)
  // Porcentaje global de generación de gráficos (valor por defecto 50%)
// ── GRAFICOS APAGADOS A PROPOSITO (pedido por John, 23/10/2026) ─────────────────────
// Incapacitados y escondidos mientras se mide la exportacion. Las TRANSICIONES NO se
// tocan: siguen normales, y comparten los botones de Generar y Limpiar de este mismo
// bloque, que por eso se conservan.
//
// Razon de fondo: los graficos no llegan hoy a la exportacion -- `graphicMovHash` se
// escribe y no lo lee nadie, y el exportador filtra `type !== 'graphic'` en sus tres
// sitios --, asi que generarlos solo gasta tiempo y confunde la medida. El reparto
// nuevo (forma, medida y tipografia) esta cerrado en
// `docs/graficos-forma-y-medida-20261023.md`, pendiente de implementar.
//
// Para volver a encenderlos: poner esta constante en true. Nada mas.
const GRAFICOS_VISIBLES = true;

  const [graphicsPercent, setGraphicsPercent] = useState<number>(0);

  // Estados para transiciones GL
  const [transitionsPercent, setTransitionsPercent] = useState<number>(0);
  const [showTransitionsPanel, setShowTransitionsPanel] = useState<boolean>(false);
  const [showImportPanel, setShowImportPanel] = useState<boolean>(false);
  // ── DESCARGAR DE UNA RED SOCIAL ──
  const [showDescargasPanel, setShowDescargasPanel] = useState<boolean>(false);
  const [descargaUrl, setDescargaUrl] = useState<string>('');
  const [descargaCarpeta, setDescargaCarpeta] = useState<'ideas' | 'intros'>('ideas');
  const [descargando, setDescargando] = useState<boolean>(false);
  const [descargaProgreso, setDescargaProgreso] = useState<{ fase: string; porcentaje?: number; detalle?: string } | null>(null);
  const [descargas, setDescargas] = useState<Array<{ nombre: string; ruta: string; dia: string; bytes: number; durationSeconds?: number; thumbnailUrl?: string | null; url?: string }>>([]);
  const [showTrendsPanel, setShowTrendsPanel] = useState<boolean>(false);
  const [showPublicarPanel, setShowPublicarPanel] = useState<boolean>(false);
  const [showEditorIAPanel, setShowEditorIAPanel] = useState<boolean>(false);
  const [editorIAYtUrl, setEditorIAYtUrl] = useState<string>('');
  const [editorIAYtKey, setEditorIAYtKey] = useState<number>(0);
  const iaImagesPercentRef = React.useRef<number>(0);
  const generarImagenesIaAhora = async (clipsBase?: TimelineClip[]) => {
    const proyecto = activeProjectPathRef.current;
    const pct = iaImagesPercentRef.current;
    if (!proyecto || pct <= 0) return;
    setIsGeneratingAssets(true);
    setGenerationError('');
    const quitar = window.electronAPI.onImagenesIaProgreso?.((m) => {
      setVisualsProgress({ stage: 'rendering', message: '🎨 ' + m });
    });
    try {
      const r = await window.electronAPI.imagenesIaPreparar({
        projectPath: proyecto,
        pct,
        clips: clipsBase ?? timelineClipsRef.current,
        vertical: aspectRatio === 'vertical',
        proveedor: directorProviderId,
        modelo: directorModelId,
      });
      if (activeProjectPathRef.current !== proyecto) return;
      if (!r?.success) {
        setGenerationError('Imágenes IA: ' + (r?.error || r?.motivo || 'No se pudieron generar las imágenes IA.'));
        return;
      }
      // Colocar las imágenes (Web/Brave o IA) directamente en el plano normal (Video v1), no encima (v2)
      const baseTimeline = [...(clipsBase ?? timelineClipsRef.current)];
      const indicesUsados = new Set<number>();
      let colocadasV1 = 0;
      for (const gen of r.generadas || []) {
        const inicio = aFotograma(gen.inicio);
        const duracion = aFotograma(gen.duracion);
        const fin = aFotograma(inicio + duracion);
        const urlGen = rutaAUrl(gen.rutaVideo);
        const nombreGen = `IA: ${gen.descripcion}`;

        // Buscar el clip de vídeo en v1 con mayor solape con [inicio, fin]
        let mejorIdx = -1;
        let mejorSolape = 0;
        for (let i = 0; i < baseTimeline.length; i++) {
          if (indicesUsados.has(i)) continue;
          const c = baseTimeline[i];
          if (c.type !== 'video' || c.category === 'v2_overlay') continue;
          const cIni = c.startSeconds;
          const cFin = c.startSeconds + c.durationSeconds;
          const solape = Math.min(fin, cFin) - Math.max(inicio, cIni);
          if (solape > mejorSolape) {
            mejorSolape = solape;
            mejorIdx = i;
          }
        }

        if (mejorIdx >= 0) {
          const orig = baseTimeline[mejorIdx];
          baseTimeline[mejorIdx] = {
            ...orig,
            name: nombreGen,
            category: 'ai',
            path: gen.rutaVideo,
            url: urlGen,
            segmentStartOffset: 0,
          };
          indicesUsados.add(mejorIdx);
          colocadasV1++;
        } else {
          baseTimeline.push({
            id: `ia-v1-${Date.now()}-${colocadasV1}`,
            name: nombreGen,
            startSeconds: inicio,
            durationSeconds: duracion,
            type: 'video',
            category: 'ai',
            path: gen.rutaVideo,
            url: urlGen,
            segmentStartOffset: 0,
          });
          colocadasV1++;
        }
      }
      baseTimeline.sort((a, b) => a.startSeconds - b.startSeconds);

      // Limpiar restos antiguos de imagenes-ia en v2 (Encima) si había
      const sinViejasV2 = capasRef.current.filter((c) => c.origen !== 'imagenes-ia');
      if (sinViejasV2.length !== capasRef.current.length) setCapas(sinViejasV2);

      setTimelineVideoClips(baseTimeline);
      setTimelineVersions((prev) =>
        prev.map((v) => (v.id === activeVersionId ? { ...v, timelineVideoClips: baseTimeline } : v)),
      );
      pushMilestone(`Imágenes Web/IA en v1 (${colocadasV1})`, {
        timelineVideoClips: baseTimeline,
        capas: sinViejasV2,
      });
      setIsDirty(true);
    } catch (e: any) {
      setGenerationError('Imágenes IA: ' + (e?.message || String(e)));
    } finally {
      quitar?.();
      setIsGeneratingAssets(false);
    }
  };
  const [introInstrucciones, setIntroInstrucciones] = useState<string>('');
  const [introAdjuntos, setIntroAdjuntos] = useState<AdjuntoEditorIA[]>([]);
  const introInstruccionesRef = React.useRef(introInstrucciones);
  introInstruccionesRef.current = introInstrucciones;
  const introAdjuntosRef = React.useRef(introAdjuntos);
  introAdjuntosRef.current = introAdjuntos;
  const elegirAdjuntosIntro = async () => {
    const esVert = appMode === 'crear' ? crearFormato === 'vertical' : aspectRatio === 'vertical';
    const res = await window.electronAPI.editorIaElegirArchivos({
      projectPath: activeProjectPathRef.current || undefined,
      vertical: esVert,
    });
    if (res?.success && Array.isArray(res.archivos) && res.archivos.length > 0) {
      setIntroAdjuntos((prev) => {
        const vistos = new Set(prev.map((x) => x.ruta.toLowerCase()));
        const copia = [...prev];
        for (const a of res.archivos) {
          if (!vistos.has(a.ruta.toLowerCase())) {
            vistos.add(a.ruta.toLowerCase());
            copia.push(a);
          }
        }
        return copia;
      });
    }
  };
  const [importedClips, setImportedClips] = useState<any[]>([]);
  const [transitionDuration, setTransitionDuration] = useState<number>(0.5);
  const [isTransitionActive, setIsTransitionActive] = useState<boolean>(false);
  const [transitionType, setTransitionType] = useState<string>('fade');
  const [transitionNextUrl, setTransitionNextUrl] = useState<string | null>(null);
  const videoRef2 = React.useRef<HTMLVideoElement>(null);
  const preloadedIndexRef = React.useRef<number | null>(null);
  const isTransitioningRef = React.useRef<boolean>(false);
  const [mainVideoOpacity, setMainVideoOpacity] = useState<number>(1);
  const [mainVideoTransition, setMainVideoTransition] = useState<string>('');
  const [video2Opacity, setVideo2Opacity] = useState<number>(0);
  const [video2Transition, setVideo2Transition] = useState<string>('');
  const [assignedTransitions, setAssignedTransitions] = useState<Record<string, string>>({});
  const [draggingTransition, setDraggingTransition] = useState<string | null>(null);
  const [selectedTransitions, setSelectedTransitions] = useState<string[]>([
    'fade','dissolve','morph','CrossZoom','pixelize',
    'GlitchDisplace','ripple','crosswarp','fadegrayscale',
    'fadecolor','burn','luma','flyeye','randomsquares',
    'wipeUp','LinearBlur','colorphase','rotate_scale_fade',
    'multiply_blend','kaleidoscope','powerKaleido','TVStatic',
    'static_wipe','SimpleZoom','SimpleZoomOut','zoomInOut',
    'StereoViewer','displacement','DirectionalScaled',
    'HSVfade','StaticFade','parametric_glitch','mosaic_transition',
    'ButterflyWaveScrawler','old_tv_lost_signal','DefocusBlur',
    'directionalwipe','Revolve_Left'
  ]);

  useEffect(() => {
    if (transitionNextUrl && videoRef2.current) {
      videoRef2.current.load();
    }
  }, [transitionNextUrl]);

  if (typeof window !== 'undefined' && (window as any).__never) {
    console.log(assignedTransitions, setAssignedTransitions, draggingTransition, setDraggingTransition, transitionType, setTransitionType, showImportPanel, setShowImportPanel, importedClips, setImportedClips, showTrendsPanel, setShowTrendsPanel);
  }


  // Estados para controlar el ciclo de vida y visibilidad de los gráficos animados
  const [graphicVisible, setGraphicVisible] = useState(false);
  const [graphicFading, setGraphicFading] = useState(false);

  // Reset panOffset when zoom resets to 1
  useEffect(() => {
    if (zoom <= 1) {
      setPanOffset({ x: 0, y: 0 })
    }
  }, [zoom])

  // Player premium controls states
  // Performance: currentTimeSeconds lives in a ref to avoid 60 re-renders/sec during playback.
  // currentTimeForUI is a low-frequency state updated ~5 times/sec for UI elements that need React re-render.
  const currentTimeRef = React.useRef(0)
  const [currentTimeForUI, setCurrentTimeForUI] = useState(0)
  const lastUIUpdateRef = React.useRef(0)
  const [durationSeconds, setDurationSeconds] = useState(0)
  const [volume, setVolume] = useState(0.8)
  const [isMuted, setIsMuted] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [aspectRatio, setAspectRatio] = useState<'horizontal' | 'vertical' | 'square'>('horizontal')
  const [formatSelectionConfirmed, setFormatSelectionConfirmed] = useState(false)
  const [showFormatDropdown, setShowFormatDropdown] = useState(false)

  // Timeline interactive states
  const [selectedTimelineClipIds, setSelectedTimelineClipIds] = useState<string[]>([])
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; clipId: string } | null>(null)

  const [showFullscreenControls, setShowFullscreenControls] = useState(false);
  const fullscreenTimerRef = React.useRef<NodeJS.Timeout | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(!!document?.fullscreenElement);

  useEffect(() => {
    const handleFs = () => setIsFullscreen(!!document?.fullscreenElement);
    document.addEventListener('fullscreenchange', handleFs);
    return () => document.removeEventListener('fullscreenchange', handleFs);
  }, []);

  const trackRef = React.useRef<HTMLDivElement>(null)
  const trackV2Ref = React.useRef<HTMLDivElement>(null)
  const playerWrapperRef = React.useRef<HTMLDivElement>(null)

  const hiddenVideoRef = React.useRef<HTMLVideoElement>(null)

  // Refs to allow stable keyboard listener dependencies
  const timelineClipsRef = React.useRef<TimelineClip[]>([])
  const currentTimeSecondsRef = currentTimeRef
  const selectedTimelineClipIdsRef = React.useRef<string[]>([])

  useEffect(() => {
    timelineClipsRef.current = timelineVideoClips
    selectedTimelineClipIdsRef.current = selectedTimelineClipIds
  }, [timelineVideoClips, selectedTimelineClipIds])

  // Magnetic timeline layout builder helper
  const applyMagneticLayout = useCallback((clips: TimelineClip[]): TimelineClip[] => {
    // Excluimos clips de tipo 'graphic' del cálculo magnético
    const videoClips = clips.filter(c => c.type !== 'audio' && c.type !== 'graphic');
    const audioClips = clips.filter(c => c.type === 'audio');
    
    // Sort video clips by their startSeconds
    videoClips.sort((a, b) => a.startSeconds - b.startSeconds);
    
    let currentStart = 0;
    const rebuiltVideoClips = videoClips.map(clip => {
      const updated = {
        ...clip,
        startSeconds: currentStart
      };
      currentStart += clip.durationSeconds;
      return updated;
    });
    
    const graphicClips = clips.filter(c => c.type === 'graphic');
    return [...rebuiltVideoClips, ...audioClips, ...graphicClips];
  }, []);

  // Export Settings States
  const [showExportModal, setShowExportModal] = useState(false)
  const [exportResolution, setExportResolution] = useState<'1080p' | '4K' | '720p'>('1080p')
  const [exportFormat, setExportFormat] = useState<'mp4' | 'mov'>('mp4')
  const [exportQuality, setExportQuality] = useState<'high' | 'medium' | 'low'>('medium')

  useEffect(() => {
    if (!activeVersionId) return;
    setTimelineVersions(prev => {
      const active = prev.find(v => v.id === activeVersionId);
      if (active && active.timelineVideoClips === timelineVideoClips) {
        return prev;
      }
      return prev.map(v => v.id === activeVersionId ? { ...v, timelineVideoClips } : v);
    });
  }, [timelineVideoClips, activeVersionId]);

  // Helper: update time ref + direct DOM updates (avoids React re-render)
  const updateCurrentTime = useCallback((newTime: number) => {
    currentTimeRef.current = newTime;
    
    // Direct DOM update for timecode display
    const timecodeEl = document.getElementById('cipher-timecode');
    if (timecodeEl) {
      const hrs = Math.floor(newTime / 3600);
      const mins = Math.floor((newTime % 3600) / 60);
      const secs = Math.floor(newTime % 60);
      const frames = Math.floor((newTime % 1) * 24);
      const pad = (n: number) => String(n).padStart(2, '0');
      timecodeEl.textContent = `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
    }
    
    // Direct DOM update for playhead line
    const playheadEl = document.getElementById('cipher-playhead');
    if (playheadEl) {
      const totalDur = Math.max(120, timelineClipsRef.current.reduce((max, c) => Math.max(max, c.startSeconds + c.durationSeconds), 0) + 10);
      const percent = totalDur > 0 ? (newTime / totalDur) * 100 : 0;
      playheadEl.style.left = `${percent}%`;
    }
    
    // Direct DOM update for scrubber position
    const scrubFill = document.getElementById('cipher-scrub-fill');
    const scrubThumb = document.getElementById('cipher-scrub-thumb');
    const durationSec = videoRef.current?.duration || 0;
    if (scrubFill) {
      scrubFill.style.width = `${durationSec > 0 ? (newTime / durationSec) * 100 : 0}%`;
    }
    if (scrubThumb) {
      scrubThumb.style.left = `${durationSec > 0 ? (newTime / durationSec) * 100 : 0}%`;
    }
    
    // Direct DOM update for time text
    const timeTextEl = document.getElementById('cipher-time-text');
    if (timeTextEl) {
      const fmins = Math.floor(newTime / 60);
      const fsecs = Math.floor(newTime % 60);
      timeTextEl.textContent = `${String(fmins).padStart(2, '0')}:${String(fsecs).padStart(2, '0')}`;
    }
    
    // Throttled React state update (~5 times/sec, every 200ms) for components that need re-render
    const now = performance.now();
    if (now - lastUIUpdateRef.current > 200) {
      lastUIUpdateRef.current = now;
      setCurrentTimeForUI(newTime);
    }
  }, []);

  // Force a React re-render with current time (for user actions like seek, pause, etc.)
  const flushCurrentTime = useCallback(() => {
    setCurrentTimeForUI(currentTimeRef.current);
  }, []);

  // Dynamic total timeline duration (minimum 120 seconds, or max clip end + 10s buffer)
  // Cuenta tambien las capas: una capa entera puede pasar del final del montaje y tiene que verse
  // completa para recortarla a mano (09-11-2026).
  const totalDuration = useMemo(() => Math.max(120, timelineVideoClips.reduce((max, c) => Math.max(max, c.startSeconds + c.durationSeconds), 0) + 10,
    capas.reduce((max, c) => Math.max(max, c.inicio + c.duracion + 5), 0)), [timelineVideoClips, capas]);
  const [currentClipIndex, setCurrentClipIndex] = useState(0);
  
  const sortedVideoClips = useMemo(() => {
    return timelineVideoClips
      .filter(c => c.type !== 'audio' && c.type !== 'graphic' && c.category !== 'v2_base')
      .sort((a, b) => a.startSeconds - b.startSeconds);
  }, [timelineVideoClips]);

  // La velocidad propia del clip que suena: un clip ralentizado al encajarlo (`encajar-clip.ts`)
  // avanza `origDurationSeconds / durationSeconds` de archivo por segundo de timeline. El salto
  // (`seekGlobalTime`) ya lo tenia en cuenta; al reproducir seguido iba a velocidad normal y se
  // quedaba congelado al final del archivo antes de acabar su hueco.
  const escalaClipActivo = useMemo(() => {
    const c = sortedVideoClips[currentClipIndex];
    const orig = Number(c?.origDurationSeconds), dur = Number(c?.durationSeconds);
    if (!(orig > 0) || !(dur > 0)) return 1;
    const e = orig / dur;
    return e >= 0.5 && e <= 2 ? e : 1;
  }, [sortedVideoClips, currentClipIndex]);

  const graphicClips = useMemo(() => {
    return timelineVideoClips.filter(c => c.type === 'graphic');
  }, [timelineVideoClips]);

  const activeGraphicClip = useMemo(() => {
    const activeTime = audioRef.current ? audioRef.current.currentTime : currentTimeForUI;
    return graphicClips.find(c => activeTime >= c.startSeconds && activeTime < c.startSeconds + c.durationSeconds) || null;
  }, [graphicClips, currentTimeForUI]);

  const activeV2OverlayClip = useMemo(() => {
    if (!perfectSyncMode) return null;
    const activeTime = audioRef.current 
      ? audioRef.current.currentTime 
      : currentTimeForUI;
    return timelineVideoClips.find(c => 
      c.category === 'v2_overlay' &&
      activeTime >= c.startSeconds && 
      activeTime < c.startSeconds + c.durationSeconds
    ) || null;
  }, [timelineVideoClips, currentTimeForUI, perfectSyncMode]);

  useEffect(() => {
    if (!perfectSyncMode || !videoV2Ref.current || !activeV2OverlayClip) return;
    const v2video = videoV2Ref.current;
    const masterTime = audioRef.current?.currentTime || 0;
    const offsetInClip = Math.max(0, masterTime - activeV2OverlayClip.startSeconds);
    const src = activeV2OverlayClip.url || 
      (activeV2OverlayClip.path ? rutaAUrl(activeV2OverlayClip.path) : '');
    if (v2video.src !== src) {
      v2video.src = src;
      v2video.load();
    }
    v2video.currentTime = offsetInClip;
    if (isPlaying) v2video.play().catch(() => {});
    else v2video.pause();
  }, [activeV2OverlayClip, perfectSyncMode, isPlaying]);

  useEffect(() => {
    if (perfectSyncMode) {
      const overlayClips = timelineVideoClips.filter(c => c.category === 'v2_overlay');
      console.log('[V2_OVERLAY] clips:', overlayClips.length, 
        overlayClips.slice(0,3).map(c => ({
          start: c.startSeconds, 
          dur: c.durationSeconds,
          cat: c.category
        })));
      console.log('[V2_OVERLAY] activeClip:', activeV2OverlayClip?.name, 
        'time:', audioRef.current?.currentTime);
    }
  }, [timelineVideoClips, activeV2OverlayClip, perfectSyncMode]);

  const videoV2Clip = useMemo(() => {
    return timelineVideoClips.find(c => c.category === 'v2_base') || null;
  }, [timelineVideoClips]);

  if (false as any) {
    console.log(perfectSyncMode, setPerfectSyncMode, showVideoV2Track, setShowVideoV2Track, syncWeights, setSyncWeights, videoV2Ref, videoV2Clip, activeV2OverlayClip, transitionDuration, setTransitionDuration, setIsTransitionActive, selectedTransitions, setSelectedTransitions, graphicVisible, setGraphicVisible, setGraphicFading);
  }

  useEffect(() => {
    const v = detectiveWebmRef.current
    const webm = activeGraphicClip?.graphicData?.webm
    if (!v || !webm) return
    const url = rutaAUrl(String(webm)) + (activeGraphicClip?.graphicData?._v ? `?v=${activeGraphicClip.graphicData._v}` : '')
    if (v.dataset.src !== url) {
      v.src = url
      v.dataset.src = url
    }
    const colocar = () => {
      if (!activeGraphicClip) return
      const t = audioRef.current ? audioRef.current.currentTime : currentTimeRef.current
      const rel = Math.max(0, t - activeGraphicClip.startSeconds)
      if (Math.abs(v.currentTime - rel) > 0.25) v.currentTime = rel
    }
    colocar()
    if (isPlaying) {
      void v.play().catch(() => {})
      const timer = window.setInterval(colocar, 300)
      return () => window.clearInterval(timer)
    }
    v.pause()
    return undefined
  }, [activeGraphicClip, isPlaying, isPlaying ? 0 : currentTimeForUI])

  interface MilestoneState {
    label: string;
    clips: Clip[];
    timelineVideoClips: TimelineClip[];
    transcriptionStatus: string;
    transcriptSegments: any[];
    newAudioSegments?: any[];
    aiScript: string;
    originalTranscriptText: string;
    generatedVoices: any[];
    /** optional percentage (0‑100) of graphic clips for this milestone */
    graphicsPercent?: number;
    /** Los videos de encima (09-11-2026). Opcional: un paso sin ellas no las toca al deshacer. */
    capas?: Capa[];
  }

  const [isDirty, setIsDirty] = useState(false)
  const [milestoneHistory, setMilestoneHistory] = useState<MilestoneState[]>([])
  const [milestoneIndex, setMilestoneIndex] = useState(-1)

  const milestoneHistoryRef = React.useRef(milestoneHistory)
  const milestoneIndexRef = React.useRef(milestoneIndex)

  useEffect(() => {
    milestoneHistoryRef.current = milestoneHistory
    milestoneIndexRef.current = milestoneIndex
  }, [milestoneHistory, milestoneIndex])

  // El valor de activeProjectPath queda CAPTURADO en la clausura de cada handler, asi que
  // leerlo despues de un await da el de cuando arranco, no el de ahora. Compararlo consigo
  // mismo seria un candado de atrezo: un if que nunca se cumple. Con un ref se puede preguntar
  // por el ACTUAL, que es lo que hace falta para saber si el usuario cambio de proyecto
  // durante los ~50 s que tarda un lote de graficos.
  const activeProjectPathRef = React.useRef(activeProjectPath)
  useEffect(() => { activeProjectPathRef.current = activeProjectPath }, [activeProjectPath])

  // ── DESHACER PASO A PASO: LOS REFS SE ACTUALIZAN EN EL MOMENTO ──
  //
  // El índice y la lista se leían de dos refs que solo se ponen al día DESPUÉS de pintar (el
  // useEffect de arriba). Dos pasos seguidos en el mismo evento -- p. ej. 'Timeline construido'
  // y la edición que va detrás -- recortaban la lista con el índice viejo: el primero se perdía
  // y el índice quedaba UNO MÁS ALLÁ del final, así que el primer Ctrl+Z "restauraba" el estado
  // actual y parecía no hacer nada. Ahora cada paso escribe los refs a la vez que el estado.
  const pushMilestone = (label: string, customState?: Partial<MilestoneState>) => {
    const nextHistory = milestoneHistoryRef.current.slice(0, milestoneIndexRef.current + 1)
    const newState: MilestoneState = {
      label,
      clips: customState?.clips ?? clips,
      timelineVideoClips: customState?.timelineVideoClips ?? timelineVideoClips,
      transcriptionStatus: customState?.transcriptionStatus ?? transcriptionStatus,
      transcriptSegments: customState?.transcriptSegments ?? transcriptSegments,
      newAudioSegments: customState?.newAudioSegments ?? newAudioSegments,
      aiScript: customState?.aiScript ?? aiScript,
      originalTranscriptText: customState?.originalTranscriptText ?? originalTranscriptText,
      generatedVoices: customState?.generatedVoices ?? generatedVoices,
      graphicsPercent: customState?.graphicsPercent ?? graphicsPercent,
      // Cada paso guarda tambien como estaban las capas, para que Ctrl+Z las devuelva.
      capas: customState?.capas ?? capas,
    }
    const next = [...nextHistory, newState]
    milestoneHistoryRef.current = next
    milestoneIndexRef.current = next.length - 1
    setMilestoneHistory(next)
    setMilestoneIndex(next.length - 1)
  }

  const pushHistory = (newClips: TimelineClip[]) => {
    pushMilestone('Edición de Timeline', { timelineVideoClips: newClips })
  }

  // ── CAMBIAR UN CLIP SOLTANDO OTRO ENCIMA (09-11-2026) ─────────────────────────────────────────
  // John arrastra un vídeo desde Windows, desde Descargas o desde Clips importados, y lo suelta
  // ENCIMA de un clip de la pista Vídeo. El nuevo ocupa justo ese hueco (ver `encajar-clip.ts`):
  // no hay que recortar a mano y nada de lo que viene detrás se mueve.
  const [clipBajoArrastre, setClipBajoArrastre] = useState<string | null>(null)
  const TIPO_CLIP_ARRASTRADO = 'application/x-cipher-clip'
  const esRutaDeVideo = (r: string) => /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(r)
  // Con TOPE de 6 s: si el reproductor no contesta, devuelve 0 y quien llama lo dice, en vez de
  // quedarse esperando para siempre sin aviso.
  const medirDuracion = (url: string) => new Promise<number>((resolve) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    let hecho = false
    const fin = (n: number) => {
      if (hecho) return
      hecho = true
      window.clearTimeout(tope)
      try { v.removeAttribute('src'); v.load() } catch { /* nada */ }
      resolve(n)
    }
    const tope = window.setTimeout(() => fin(0), 6000)
    v.onloadedmetadata = () => fin(Number.isFinite(v.duration) ? v.duration : 0)
    v.onerror = () => fin(0)
    v.src = url
  })
  // Lo que se ha soltado: un vídeo de Descargas / Clips importados (arrastre interno) o de Windows.
  const leerArrastrado = async (e: React.DragEvent): Promise<{ ruta: string; nombre: string; duracion: number; thumbnailUrl?: string } | null> => {
    let ruta = ''
    let nombre = ''
    const interno = e.dataTransfer.getData(TIPO_CLIP_ARRASTRADO)
    if (interno) {
      try { const d = JSON.parse(interno); ruta = String(d.ruta || ''); nombre = String(d.nombre || '') } catch { /* nada */ }
    } else if (e.dataTransfer.files?.length) {
      const f = e.dataTransfer.files[0]
      ruta = window.electronAPI.rutaDeFichero(f) || (f as any).path || ''
      nombre = f.name
    }
    if (!ruta) { alert('No se pudo saber qué archivo es. Arrástralo desde Windows, Descargas o Clips importados.'); return null }
    if (!esRutaDeVideo(ruta)) { alert('Solo se pueden poner vídeos encima (mp4, mov, webm…).'); return null }
    if (!nombre) nombre = ruta.split(/[\\/]/).pop() || 'clip'
    const duracion = await medirDuracion(rutaAUrl(ruta))
    if (!(duracion > 0)) { alert('No se pudo medir cuánto dura «' + nombre + '» (el reproductor no lo abrió en 6 s). ¿Es un vídeo válido?'); return null }
    // La miniatura es un adorno: como mucho 5 s, y sin ella también vale.
    let thumbnailUrl: string | undefined
    try {
      const t = await Promise.race([
        window.electronAPI.generateThumbnail(ruta),
        new Promise<null>(r => window.setTimeout(() => r(null), 5000)),
      ])
      if (t && t.success && t.thumbnail) thumbnailUrl = t.thumbnail
    } catch { /* sin miniatura tambien vale */ }
    return { ruta, nombre, duracion, thumbnailUrl }
  }
  const idDeCapa = () => 'capa-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
  const ponerCapas = (nuevas: Capa[], paso: string) => {
    setCapas(nuevas)
    pushMilestone(paso, { capas: nuevas })
  }
  // Soltado ENCIMA DE UN CLIP de abajo: la capa toma justo el tiempo de ese clip (encaje automático,
  // con hasta un 20 % de cámara lenta si le falta), en una pista de arriba. El de abajo no se toca.
  const soltarClipEncima = async (e: React.DragEvent, viejo: TimelineClip) => {
    e.preventDefault()
    // Que no llegue al soltar general de la ventana: ese lo importaria ademas a la biblioteca.
    e.stopPropagation()
    setClipBajoArrastre(null)
    setIsDragging(false)
    const a = await leerArrastrado(e)
    if (!a) return
    const r = encajarClip(viejo as ClipDeTimeline, { ruta: a.ruta, url: rutaAUrl(a.ruta), nombre: a.nombre, duracion: a.duracion }, idDeCapa())
    if (!r.ok) { alert(r.motivo); return }
    const inicio = aFotograma(viejo.startSeconds), duracion = aFotograma(viejo.durationSeconds)
    const capa: Capa = {
      id: r.clip.id, ruta: a.ruta, nombre: a.nombre, inicio, duracion, desde: 0, duracionArchivo: a.duracion,
      pista: pistaLibre(capas, { desde: inicio, hasta: inicio + duracion }),
      ...(r.clip.origDurationSeconds ? { cubre: r.clip.origDurationSeconds } : {}),
      ...(a.thumbnailUrl ? { thumbnailUrl: a.thumbnailUrl } : {}),
    }
    ponerCapas([...capas, capa], 'Vídeo encima: ' + a.nombre)
    if (r.aviso) console.log('[capas] ' + r.aviso)
  }
  // Soltado EN LAS PISTAS DE ARRIBA: cae donde se suelta, pegado al corte más cercano, con su duración.
  const [arrastreSobrePistas, setArrastreSobrePistas] = useState(false)
  const finDelMontaje = useMemo(() => sortedVideoClips.reduce((m, c) => Math.max(m, c.startSeconds + c.durationSeconds), 0), [sortedVideoClips])
  const cortesMontaje = useMemo(() => cortesDelMontaje(sortedVideoClips), [sortedVideoClips])
  const segundoEnPista = (clientX: number, pista: HTMLElement) => {
    const r = pista.getBoundingClientRect()
    return Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width))) * totalDuration
  }
  const soltarEnPistasDeArriba = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setArrastreSobrePistas(false)
    setIsDragging(false)
    if (!(finDelMontaje > 0)) { alert('Primero tiene que haber vídeo en la pista de abajo.'); return }
    const t = segundoEnPista(e.clientX, e.currentTarget as HTMLElement)
    const a = await leerArrastrado(e)
    if (!a) return
    // ENTERA: John la recorta a mano (09-11-2026). Lo que pase del final de la voz no sale al exportar.
    const capa = capaSoltada({ id: idDeCapa(), ruta: a.ruta, nombre: a.nombre, duracionArchivo: a.duracion, entera: true,
      thumbnailUrl: a.thumbnailUrl, t, cortes: cortesMontaje, finVideo: finDelMontaje, capas })
    if (!capa) { alert('Ahí no cabe: suéltalo antes del final del vídeo.'); return }
    ponerCapas([...capas, capa], 'Vídeo encima: ' + a.nombre)
  }
  // MOVER O RECORTAR UNA CAPA, FLUIDO COMO EN CAPCUT (09-11-2026). John: «no es fluido, es como si
  // estuvieran anclados». Dos causas: el imán (0,35 s) la hacía saltar de corte en corte, y cada
  // movimiento del ratón redibujaba TODA la pantalla de CIPHER. Ahora, mientras se arrastra, solo
  // se mueve la barra (estilo directo, sin estado de React) y sigue al ratón también en vertical;
  // al SOLTAR se decide todo una vez: imán de 10 px (Alt = sin imán), la pista que haya debajo y,
  // si debajo hay un clip de la pista de abajo, «bajarla» sobre él. Un solo paso de Ctrl+Z.
  const agarrarCapa = (e: React.PointerEvent, capa: Capa, modo: 'mover' | 'izquierda' | 'derecha') => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const pista = (e.currentTarget as HTMLElement).closest('[data-pista-capas]') as HTMLElement | null
    const barra = (e.currentTarget as HTMLElement).closest('[data-capa]') as HTMLElement | null
    if (!pista || !barra) return
    const base = capas
    const x0 = e.clientX, y0 = e.clientY
    const anchoFila = Math.max(1, pista.getBoundingClientRect().width)
    const segPorPx = totalDuration / anchoFila
    const iman = (ev: PointerEvent) => (ev.altKey ? 0 : 10 * segPorPx)
    // Los puntos donde se pega: los cortes del montaje, el cabezal y los bordes de las demás capas.
    const puntos = [...cortesMontaje, currentTimeRef.current,
      ...base.filter(c => c.id !== capa.id).flatMap(c => [c.inicio, c.inicio + c.duracion])]
    const pct = (s: number) => `${(s / totalDuration) * 100}%`
    const original = { left: barra.style.left, width: barra.style.width }
    barra.style.zIndex = '40'
    barra.style.opacity = '0.85'
    barra.style.pointerEvents = 'none' // para ver qué fila hay DEBAJO del ratón
    let marcada: HTMLElement | null = null
    const marcarFila = (fila: HTMLElement | null) => {
      if (marcada === fila) return
      marcada?.classList.remove('ring-2', 'ring-fuchsia-400')
      fila?.classList.add('ring-2', 'ring-fuchsia-400')
      marcada = fila
    }
    const filaBajo = (ev: PointerEvent) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
      return { fila: el?.closest('[data-pista-capas]') as HTMLElement | null, clip: el?.closest('[data-clip-v1]') as HTMLElement | null }
    }
    let ultimo = base
    let pendiente: PointerEvent | null = null
    const pintar = () => {
      const ev = pendiente
      pendiente = null
      if (!ev) return
      const dt = (ev.clientX - x0) * segPorPx
      if (modo === 'mover') {
        barra.style.left = pct(Math.max(0, capa.inicio + dt))
        barra.style.transform = `translateY(${ev.clientY - y0}px)`
        const { fila, clip } = filaBajo(ev)
        marcarFila(fila || clip)
      } else {
        ultimo = recortarCapa(base, capa.id, modo, segundoEnPista(ev.clientX, pista), puntos, Number.POSITIVE_INFINITY, iman(ev))
        const c = ultimo.find(x => x.id === capa.id)!
        barra.style.left = pct(c.inicio)
        barra.style.width = pct(c.duracion)
      }
    }
    // Se pinta en el acto: solo cambia el estilo de UNA barra (nada de React), así que es barato y
    // no depende de requestAnimationFrame, que no corre si la ventana no se está dibujando.
    const mover = (ev: PointerEvent) => {
      pendiente = ev
      pintar()
    }
    const soltar = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      pendiente = null
      const bajo = modo === 'mover' ? filaBajo(ev) : { fila: null, clip: null }
      marcarFila(null)
      barra.style.zIndex = ''
      barra.style.opacity = ''
      barra.style.pointerEvents = ''
      barra.style.transform = ''
      barra.style.left = original.left
      barra.style.width = original.width
      if (modo !== 'mover') {
        if (ultimo !== base) { setCapas(ultimo); pushMilestone('Vídeo de encima recortado', { capas: ultimo }) }
        return
      }
      // Fue un CLIC, no un arrastre: la capa queda SELECCIONADA (para Ctrl+B, Dividir, Supr o
      // Eliminar) y se suelta la selección de la pista de abajo, para que los botones sepan a quién.
      if (Math.abs(ev.clientX - x0) < 3 && Math.abs(ev.clientY - y0) < 3) {
        setCapaSeleccionada(capa.id)
        setSelectedTimelineClipIds([])
        return
      }
      setCapaSeleccionada(capa.id)
      setSelectedTimelineClipIds([])
      // BAJAR UNA CAPA: soltada sobre un clip de la pista de abajo, lo SUSTITUYE con el encaje
      // automático (su mismo hueco). La capa desaparece; Ctrl+Z lo deshace todo junto.
      const destino = bajo.clip
      const viejo = destino && timelineVideoClips.find(c => c.id === destino.dataset.clipV1)
      if (!viejo) {
        const n = bajo.fila ? Number(bajo.fila.dataset.pistaCapas) : capa.pista
        const destinoPista: number | 'nueva' = n === 0 ? 'nueva' : (Number.isFinite(n) && n >= 2 ? n : capa.pista)
        ultimo = colocarCapa(base, capa.id, capa.inicio + (ev.clientX - x0) * segPorPx, destinoPista, puntos, iman(ev))
        setCapas(ultimo)
        pushMilestone('Vídeo de encima movido', { capas: ultimo })
        return
      }
      if (viejo) {
        const r = encajarClip(viejo as ClipDeTimeline, { ruta: capa.ruta, url: rutaAUrl(capa.ruta), nombre: capa.nombre,
          duracion: Math.max(0, capa.duracionArchivo - capa.desde), thumbnailUrl: capa.thumbnailUrl }, 'manual-' + capa.id)
        if (!r.ok) { setCapas(base); alert(r.motivo); return }
        const nuevoClip = { ...r.clip, segmentStartOffset: capa.desde } as TimelineClip
        const abajo = timelineVideoClips.map(c => c.id === viejo.id ? nuevoClip : c)
        const sinEsta = base.filter(c => c.id !== capa.id)
        setTimelineVideoClips(abajo)
        setCapas(sinEsta)
        pushMilestone('Bajado a la pista de abajo: ' + capa.nombre, { timelineVideoClips: abajo, capas: sinEsta })
        return
      }
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
  }
  const quitarCapa = (id: string) => ponerCapas(capas.filter(c => c.id !== id), 'Vídeo de encima quitado')

  // ── SELECCIONAR, CORTAR (Ctrl+B / Dividir) Y BORRAR (Supr / Eliminar) UNA CAPA (09-11-2026) ──────
  // El atajo de teclado vive en un efecto que se crea UNA vez, así que lee todo por refs: si usara
  // `capas` o `pushMilestone` directamente, vería los del primer pintado (vacíos) y un Ctrl+Z
  // devolvería un proyecto vacío.
  const [capaSeleccionada, setCapaSeleccionada] = useState<string | null>(null)
  const capaSelRef = React.useRef<string | null>(null)
  capaSelRef.current = capaSeleccionada
  const capasRef = React.useRef<Capa[]>([])
  capasRef.current = capas
  const pushMilestoneRef = React.useRef(pushMilestone)
  pushMilestoneRef.current = pushMilestone
  const accionesCapa = React.useRef<{ partir: () => boolean; borrar: () => boolean }>({ partir: () => false, borrar: () => false })
  accionesCapa.current = {
    // true = había una capa seleccionada y la acción era suya (aunque no se pudiera hacer).
    partir: () => {
      const id = capaSelRef.current
      if (!id || !capasRef.current.some(c => c.id === id)) return false
      const r = partirCapa(capasRef.current, id, currentTimeRef.current, idDeCapa())
      if (!r) { alert('Para cortar, pon el cabezal dentro del vídeo de encima seleccionado.'); return true }
      setCapas(r.capas)
      setCapaSeleccionada(r.derecha)
      pushMilestoneRef.current('Vídeo de encima cortado', { capas: r.capas, timelineVideoClips: timelineClipsRef.current })
      return true
    },
    borrar: () => {
      const id = capaSelRef.current
      if (!id || !capasRef.current.some(c => c.id === id)) return false
      const quedan = capasRef.current.filter(c => c.id !== id)
      setCapas(quedan)
      setCapaSeleccionada(null)
      pushMilestoneRef.current('Vídeo de encima eliminado', { capas: quedan, timelineVideoClips: timelineClipsRef.current })
      return true
    },
  }
  // ── LA MUSICA (pista a2) ──────────────────────────────────────────────────────────────────────
  // Una por proyecto; null = sin musica. Ver `shared/musica.ts`. Se declara AQUI, antes de su
  // efecto: un `const` de estado declarado mas abajo romperia el componente al pintar.
  const [musica, setMusica] = useState<PistaMusica | null>(null)
  // SONIDOS EN PREVIEW Y AL EXPORTAR: efectos en los cambios de clip, cama sonora y ediciones del Editor IA.
  // Encendidos por defecto; suenan sincronizados al darle Play igual que la música.
  const [sonidosExport, setSonidosExport] = useState<boolean>(() => { try { return localStorage.getItem('cipher:sonidos-export') !== '0' } catch { return true } })
  useEffect(() => { try { localStorage.setItem('cipher:sonidos-export', sonidosExport ? '1' : '0') } catch { /* sin almacenamiento */ } }, [sonidosExport])
  const [sonidosPreviewUrl, setSonidosPreviewUrl] = useState<string | null>(null)
  const [sonidosPreviewCount, setSonidosPreviewCount] = useState<number>(0)
  const sonidosPreviewRef = React.useRef<HTMLAudioElement | null>(null)
  const refrescarPreviewSonidos = async (clipsOverride?: TimelineClip[], transOverride?: Record<string, string>) => {
    const proyecto = activeProjectPathRef.current
    if (!proyecto || !sonidosExport || !window.electronAPI?.sonidosPrepararPreview) return
    const lista = clipsOverride ?? timelineClipsRef.current
    const hayVideo = lista.some((c) => c.type === 'video' && c.path)
    const hayAudio = lista.some((c) => c.type === 'audio' && c.path)
    if (!hayVideo || !hayAudio) return
    try {
      const r = await window.electronAPI.sonidosPrepararPreview({
        projectPath: proyecto,
        clips: lista,
        assignedTransitions: transOverride ?? assignedTransitions,
        conMusica: !!musica,
      })
      if (activeProjectPathRef.current !== proyecto) return
      if (r?.success && r.rutaPreview) {
        setSonidosPreviewUrl(rutaAUrl(r.rutaPreview) + `?v=${Date.now()}`)
        setSonidosPreviewCount(r.cantidad || 0)
      }
    } catch { /* sin preview de sonidos */ }
  }
  const hayVideoYAudioParaSonidos = useMemo(
    () => timelineVideoClips.some((c) => c.type === 'video' && c.path) && timelineVideoClips.some((c) => c.type === 'audio' && c.path),
    [timelineVideoClips],
  )
  useEffect(() => {
    if (!activeProjectPath || !sonidosExport || !hayVideoYAudioParaSonidos) {
      setSonidosPreviewUrl(null)
      setSonidosPreviewCount(0)
      return
    }
    const t = window.setTimeout(() => { void refrescarPreviewSonidos() }, 350)
    return () => window.clearTimeout(t)
  }, [activeProjectPath, sonidosExport, !!musica, hayVideoYAudioParaSonidos])
  useEffect(() => {
    const a = sonidosPreviewRef.current
    if (!a || !sonidosPreviewUrl || !sonidosExport) return
    a.volume = 1
    const colocar = () => {
      const d = a.duration
      if (!(d > 0)) return
      const objetivo = Math.min(d, Math.max(0, currentTimeRef.current))
      if (Math.abs(a.currentTime - objetivo) > 0.25) a.currentTime = objetivo
    }
    if (isPlaying) {
      colocar()
      void a.play().catch(() => {})
      const t = window.setInterval(colocar, 400)
      return () => { window.clearInterval(t); a.pause() }
    }
    a.pause()
    colocar()
    return undefined
  }, [isPlaying, sonidosPreviewUrl, sonidosExport])
  const [musicaBajoArrastre, setMusicaBajoArrastre] = useState(false)
  const musicaRef = React.useRef<HTMLAudioElement | null>(null)
  const ponerMusica = async (f: File) => {
    const ruta = window.electronAPI.rutaDeFichero(f) || (f as any).path || ''
    if (!ruta) { alert('No se pudo saber dónde está ese audio en el disco.'); return }
    if (!/\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(ruta)) { alert('Eso no parece un audio (mp3, wav, m4a…).'); return }
    const duracion = await new Promise<number>((resolve) => {
      const a = document.createElement('audio')
      a.preload = 'metadata'
      a.onloadedmetadata = () => resolve(Number.isFinite(a.duration) ? a.duration : 0)
      a.onerror = () => resolve(0)
      a.src = rutaAUrl(ruta)
    })
    if (!(duracion > 0)) { alert('No se pudo leer «' + f.name + '». ¿Es un audio válido?'); return }
    setMusica({
      ruta, nombre: f.name, duracion,
      volumen: musica?.volumen ?? VOLUMEN_MUSICA_POR_DEFECTO,
      bajarAlHablar: musica?.bajarAlHablar ?? true,
    })
  }
  // En el preview suena a la vez que la voz: arranca, para y salta con ella. Se repite como en el
  // export. (El «baja cuando hablas» se aplica al exportar; aquí suena a su volumen.)
  useEffect(() => {
    const a = musicaRef.current
    if (!a || !musica) return
    a.volume = Math.max(0, Math.min(1, musica.volumen))
    const colocar = () => {
      const d = a.duration
      if (!(d > 0)) return
      const objetivo = currentTimeRef.current % d
      if (Math.abs(a.currentTime - objetivo) > 0.3) a.currentTime = objetivo
    }
    if (isPlaying) {
      colocar()
      void a.play().catch(() => {})
      const t = window.setInterval(colocar, 500)
      return () => { window.clearInterval(t); a.pause() }
    }
    a.pause()
    colocar()
    return undefined
  }, [isPlaying, musica])
  // El vídeo de encima en el preview: la capa de la pista más alta que cubre el segundo actual.
  const capaVideoRef = React.useRef<HTMLVideoElement | null>(null)
  // PEGATINAS de «Vídeos cortos» (src/main/visuals/pegatinas.ts): viven en el proyecto, en
  // `pegatinas/manifiesto.json`. Se leen al abrir un proyecto y al terminar el paso de Crear IA.
  const [pegatinas, setPegatinas] = useState<ManifiestoPegatinas | null>(null)
  useEffect(() => {
    let vivo = true
    setPegatinas(null)
    if (activeProjectPath && window.electronAPI?.pegatinasLeer)
      window.electronAPI.pegatinasLeer({ projectPath: activeProjectPath })
        .then(r => { if (vivo && r && r.success) setPegatinas(r.manifiesto || null) }).catch(() => {})
    return () => { vivo = false }
  }, [activeProjectPath])
  // El botón «Imágenes» del editor: ponerlas en un proyecto ya montado, y encenderlas o apagarlas.
  const [pegatinasOcupado, setPegatinasOcupado] = useState('')
  const hayClipsDelOriginal = useMemo(() => timelineVideoClips.some((c: any) => c.localMixPlanId && c.category === 'original'), [timelineVideoClips])
  const prepararImagenes = async () => {
    const proyecto = activeProjectPath
    if (!proyecto || pegatinasOcupado) return
    setPegatinasOcupado('Buscando imágenes…')
    const quitar = window.electronAPI.onPegatinasProgreso?.(m => setPegatinasOcupado(m))
    try {
      // Lee el montaje del disco: se guarda antes para que vea el de ahora.
      try { await handleSaveProjectDirectly() } catch (e) { /* usa lo último guardado */ }
      const r = await window.electronAPI.pegatinasPreparar({ projectPath: proyecto }).catch((e: any) => ({ success: false, error: e?.message } as any))
      if (activeProjectPathRef.current !== proyecto) return
      if (r && r.manifiesto) setPegatinas(r.manifiesto)
      alert(r && r.success
        ? `Imágenes: ${r.motivo}.` + (r.manifiesto?.sinImagen.length ? `\n\nSin imagen:\n${r.manifiesto.sinImagen.map((s: any) => '· «' + String(s.frase).slice(0, 50) + '» (' + s.motivo + ')').join('\n')}` : '')
        : `No se pudieron poner las imágenes: ${(r && r.error) || 'sin respuesta'}`)
    } finally { quitar?.(); setPegatinasOcupado('') }
  }
  const alternarImagenes = async () => {
    if (!activeProjectPath || !pegatinas) return
    const r = await window.electronAPI.pegatinasActivar({ projectPath: activeProjectPath, activo: !pegatinas.activo }).catch(() => null)
    if (r && r.success && r.manifiesto) setPegatinas(r.manifiesto)
  }
  // DETECTIVE CON STOCK (20-11-2026, src/shared/stock-detective.ts): un plano del Detective encima de cada clip de stock,
  // como capas. El montaje de abajo no se toca; Ctrl+Z las quita y el botón las rehace.
  const [stockDetOcupado, setStockDetOcupado] = useState('')
  const hayClipsDeStock = useMemo(() => timelineVideoClips.some((c: any) => c.category === 'stock' && c.path), [timelineVideoClips])
  const capasDelDetective = useMemo(() => capas.filter(c => c.origen === ORIGEN_STOCK_DETECTIVE).length, [capas])
  const prepararStockDetective = async () => {
    const proyecto = activeProjectPath
    if (!proyecto || stockDetOcupado || !window.electronAPI?.stockDetectivePreparar) return
    setStockDetOcupado('Preparando el Detective…')
    const quitar = window.electronAPI.onStockDetectiveProgreso?.(m => setStockDetOcupado(m))
    try {
      // Lee el montaje del disco: se guarda antes para que vea el de ahora.
      try { await handleSaveProjectDirectly() } catch (e) { /* usa lo último guardado */ }
      const r = await window.electronAPI.stockDetectivePreparar({ projectPath: proyecto }).catch((e: any) => ({ success: false, error: e?.message } as any))
      if (activeProjectPathRef.current !== proyecto) return
      if (r && r.success && Array.isArray(r.capas) && r.capas.length) {
        ponerCapas(capasConStockDetective(capasRef.current, r.capas, idDeCapa), 'Detective con stock')
        alert(`Detective con stock: ${r.motivo}.` + (r.credito ? `\n\nEste vídeo enseña banderas: pon en la descripción «${r.credito}».` : ''))
      } else alert(`No se pudo poner el Detective con stock: ${(r && (r.error || r.motivo)) || 'sin respuesta'}`)
    } finally { quitar?.(); setStockDetOcupado('') }
  }
  const quitarStockDetectiveDelMontaje = () => {
    if (!capasDelDetective) return
    ponerCapas(quitarStockDetective(capasRef.current), 'Quitar Detective con stock')
  }
  // DETECTIVE GRÁFICOS (28-11-2026, src/main/visuals/detective-graficos.ts): elementos encima del montaje.
  const [detectiveGraficos, setDetectiveGraficos] = useState<ManifiestoDetectiveGraficos | null>(null)
  const [catalogoDetective, setCatalogoDetective] = useState<PiezaCatalogoDetective[]>([])
  const [detectiveGraficosOcupado, setDetectiveGraficosOcupado] = useState('')
  const [detectiveInstrucciones, setDetectiveInstrucciones] = useState<string>('')
  const [editandoElementoId, setEditandoElementoId] = useState<string | null>(null)
  const [borradorElemento, setBorradorElemento] = useState<{
    esNuevo?: boolean;
    id: string;
    pieza: string;
    textos: string[];
    inicio: number;
    duracion: number;
    dy: number;
    frase: string;
  } | null>(null)
  const detectiveWebmRef = React.useRef<HTMLVideoElement | null>(null)
  useEffect(() => {
    let vivo = true
    setDetectiveGraficos(null)
    if (activeProjectPath && window.electronAPI?.detectiveGraficosLeer) {
      window.electronAPI.detectiveGraficosLeer({ projectPath: activeProjectPath })
        .then(r => {
          if (!vivo || !r || !r.success) return
          setDetectiveGraficos(r.manifiesto || null)
          if (Array.isArray(r.catalogo)) setCatalogoDetective(r.catalogo)
        }).catch(() => {})
    }
    return () => { vivo = false }
  }, [activeProjectPath])
  void detectiveGraficos; void catalogoDetective;
  // La misma animación que el export (`animar` en pegatinas-py.ts): entra con rebote, flota y sale con fundido.
  const pegatinasVisibles = useMemo(() => {
    if (!pegatinas || !pegatinas.activo) return []
    // Las cajas están en el cuadro del manifiesto (los de antes, 1080 x 1920). Si el formato del proyecto ya
    // no es ese (se cambió después de ponerlas), no se enseñan: en el export tampoco se pegan.
    const cuadro = pegatinas.cuadro || { w: 1080, h: 1920 }
    const formaProyecto = aspectRatio === 'vertical' ? 9 / 16 : aspectRatio === 'square' ? 1 : 16 / 9
    if (Math.abs(cuadro.w / cuadro.h - formaProyecto) > 0.02) return []
    const t = currentTimeForUI
    return pegatinas.pegatinas.filter(p => t >= p.inicio && t < p.inicio + p.duracion).map(p => {
      const u = t - p.inicio
      const v = Math.max(0, Math.min(1, u / 0.35)) - 1
      const s = 0.55 + 0.45 * (1 + 2.8 * v ** 3 + 1.8 * v ** 2)
      const alfa = Math.min(1, u / 0.15) * Math.max(0, Math.min(1, (p.duracion - u) / 0.3))
      return { p, s, alfa, dy: 6 * Math.sin(2 * Math.PI * u / 2.2), cw: cuadro.w, ch: cuadro.h }
    })
  }, [pegatinas, currentTimeForUI, aspectRatio])
  const capaVisible = useMemo(() => capaEn(capas, currentTimeForUI), [capas, currentTimeForUI])
  // La última capa que se vio: al desaparecer, su transición de SALIDA decide si se funde.
  const ultimaCapaVistaRef = React.useRef<Capa | null>(null)
  if (capaVisible) ultimaCapaVistaRef.current = capaVisible
  useEffect(() => {
    const v = capaVideoRef.current
    if (!v) return
    if (!capaVisible) { v.pause(); return }
    if (v.dataset.ruta !== capaVisible.ruta) { v.src = rutaAUrl(capaVisible.ruta); v.dataset.ruta = capaVisible.ruta }
    const enArchivo = capaVisible.cubre && capaVisible.cubre > 0 ? capaVisible.cubre : capaVisible.duracion
    v.playbackRate = playbackRate * (enArchivo / capaVisible.duracion)
    const colocar = () => {
      const objetivo = segundoDeArchivo(capaVisible, currentTimeRef.current)
      if (Math.abs(v.currentTime - objetivo) > 0.25) v.currentTime = objetivo
    }
    colocar()
    if (isPlaying) {
      void v.play().catch(() => {})
      const t = window.setInterval(colocar, 500)
      return () => window.clearInterval(t)
    }
    v.pause()
    return undefined
    // Parado, se recoloca al mover el cabezal; reproduciendo, lo corrige el intervalo.
  }, [capaVisible, isPlaying, playbackRate, isPlaying ? 0 : currentTimeForUI])
  const empezarArrastreDeClip = (e: React.DragEvent, ruta: string, nombre: string) => {
    e.dataTransfer.setData(TIPO_CLIP_ARRASTRADO, JSON.stringify({ ruta, nombre }))
    e.dataTransfer.effectAllowed = 'copy'
  }

  const handleUndo = () => {
    const idx = milestoneIndexRef.current
    const hist = milestoneHistoryRef.current
    if (idx > 0) {
      const newIndex = idx - 1
      milestoneIndexRef.current = newIndex
      setMilestoneIndex(newIndex)
      const state = hist[newIndex]
      setClips(state.clips)
      setTimelineVideoClips(state.timelineVideoClips)
      setTranscriptionStatus(state.transcriptionStatus)
      setTranscriptSegments(state.transcriptSegments)
      setNewAudioSegments(state.newAudioSegments || [])
      setAiScript(state.aiScript)
      setOriginalTranscriptText(state.originalTranscriptText)
      setGeneratedVoices(state.generatedVoices)
      if (GRAFICOS_VISIBLES && state.graphicsPercent !== undefined) setGraphicsPercent(state.graphicsPercent)
      if (state.capas) setCapas(state.capas)
    }
  }

  const handleRedo = () => {
    const idx = milestoneIndexRef.current
    const hist = milestoneHistoryRef.current
    if (idx < hist.length - 1) {
      const newIndex = idx + 1
      milestoneIndexRef.current = newIndex
      setMilestoneIndex(newIndex)
      const state = hist[newIndex]
      setClips(state.clips)
      setTimelineVideoClips(state.timelineVideoClips)
      setTranscriptionStatus(state.transcriptionStatus)
      setTranscriptSegments(state.transcriptSegments)
      setNewAudioSegments(state.newAudioSegments || [])
      setAiScript(state.aiScript)
      setOriginalTranscriptText(state.originalTranscriptText)
      setGeneratedVoices(state.generatedVoices)
      if (GRAFICOS_VISIBLES && state.graphicsPercent !== undefined) setGraphicsPercent(state.graphicsPercent)
      if (state.capas) setCapas(state.capas)
    }
  }

  // Seek video by offset (+10s / -10s)
  const seekForward = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.min(videoRef.current.duration || 0, videoRef.current.currentTime + 10)
    }
  }

  const seekBackward = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10)
    }
  }

  // Toggle Mute
  const toggleMute = () => {
    setIsMuted(!isMuted)
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value)
    setVolume(val)
    if (val > 0) {
      setIsMuted(false)
    }
  }

  // Toggle Fullscreen
  const toggleFullscreen = () => {
    if (playerWrapperRef.current) {
      if (document.fullscreenElement) {
        document.exitFullscreen()
      } else {
        playerWrapperRef.current.requestFullscreen().catch((err) => {
          console.error("Error enabling fullscreen mode:", err)
        })
      }
    }
  }

  const handleFullscreenMouseMove = () => {
    setShowFullscreenControls(true);
    if (fullscreenTimerRef.current) clearTimeout(fullscreenTimerRef.current);
    fullscreenTimerRef.current = setTimeout(() => {
      setShowFullscreenControls(false);
    }, 3000);
  };

  // Helper to format duration to mm:ss
  const formatTimeMinutesSeconds = (seconds: number): string => {
    if (isNaN(seconds) || !isFinite(seconds)) return '00:00'
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }

  // Seek global timeline time (Corrección 1)
  const seekGlobalTime = (time: number) => {
    const boundedTime = Math.max(0, Math.min(time, totalDuration));
    updateCurrentTime(boundedTime);
    flushCurrentTime();

    if (audioRef.current) {
      audioRef.current.currentTime = boundedTime;
    }

    const targetClip = sortedVideoClips.find(c => 
      boundedTime >= c.startSeconds && 
      boundedTime < c.startSeconds + c.durationSeconds
    );

    const video = videoRef.current;
    if (targetClip) {
      const newIdx = sortedVideoClips.findIndex(c => c.id === targetClip.id);
      setCurrentClipIndex(newIdx);
      
      if (targetClip.path) {
        const fileUrl = rutaAUrl(targetClip.path);
        const scale = targetClip.origDurationSeconds 
          ? (targetClip.origDurationSeconds / targetClip.durationSeconds) 
          : 1;
        const offsetInClip = boundedTime - targetClip.startSeconds;
        const targetVideoTime = (targetClip.segmentStartOffset || 0) + offsetInClip * scale;

        if (activeVideoUrl !== fileUrl) {
          setActiveVideoUrl(fileUrl);
          if (video) {
            video.src = fileUrl;
          }
        }

        if (video) {
          video.currentTime = targetVideoTime;
        }
      } else {
        if (activeVideoUrl !== null) {
          setActiveVideoUrl(null);
        }
      }
    } else {
      if (activeVideoUrl !== null) {
        setActiveVideoUrl(null);
      }
    }
  };

  // Scrubber dragging logic
  const handleScrubberSeek = (clientX: number, rect: DOMRect) => {
    const clickX = clientX - rect.left
    const percent = Math.max(0, Math.min(1, clickX / rect.width))
    const newTime = percent * totalDuration
    seekGlobalTime(newTime);
  };

  const handleScrubberMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (totalDuration <= 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    handleScrubberSeek(e.clientX, rect)
    
    const handleMouseMove = (moveEvent: MouseEvent) => {
      handleScrubberSeek(moveEvent.clientX, rect)
    }
    
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
    
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
  }

  // Timeline scrubbing logic
  const handleTimelineScrub = (clientX: number) => {
    if (!trackRef.current) return
    const rect = trackRef.current.getBoundingClientRect()
    const clickX = clientX - rect.left
    const percent = Math.max(0, Math.min(1, clickX / rect.width))
    const newTime = percent * totalDuration
    seekGlobalTime(newTime);
  }

  const handleTimelineScrubMouseDown = (e: React.MouseEvent) => {
    handleTimelineScrub(e.clientX)
    
    const handleMouseMove = (moveEvent: MouseEvent) => {
      handleTimelineScrub(moveEvent.clientX)
    }
    
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
    
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
  }

  // Clip dragging/trimming logic
  const handleClipMouseDown = (
    e: React.MouseEvent,
    clipId: string,
    action: 'move' | 'trim-left' | 'trim-right'
  ) => {
    e.stopPropagation()
    e.preventDefault()
    // Al tocar un clip de abajo, el vídeo de encima deja de estar seleccionado: Ctrl+B y Supr son
    // para este clip.
    setCapaSeleccionada(null)

    setSelectedTimelineClipIds(prev => {
      if (e.ctrlKey || e.metaKey) {
        if (prev.includes(clipId)) {
          return prev.filter(id => id !== clipId);
        } else {
          return [...prev, clipId];
        }
      }
      return [clipId];
    });
    
    // Find library clip and set active if needed
    const tClip = timelineVideoClips.find(c => c.id === clipId)
    if (tClip) {
      updateCurrentTime(tClip.startSeconds);
      flushCurrentTime();
      setIsPlaying(false);
    }
    
    if (!trackRef.current) return
    
    const rect = trackRef.current.getBoundingClientRect()
    const trackWidth = rect.width
    const startX = e.clientX
    
    const clip = timelineVideoClips.find(c => c.id === clipId)
    if (!clip) return
    
    const initialStart = clip.startSeconds
    const initialDuration = clip.durationSeconds
    
    const handleMouseMove = (moveEvent: MouseEvent) => {
      // Al pasar por encima de la fila «Encima», se ilumina: soltar ahí sube el clip.
      if (action === 'move') {
        const arriba = !!(document.elementFromPoint(moveEvent.clientX, moveEvent.clientY) as HTMLElement | null)?.closest('[data-pista-capas]')
        setArrastreSobrePistas(arriba)
      }
      const deltaX = moveEvent.clientX - startX
      const deltaSeconds = (deltaX / trackWidth) * totalDuration
      
      setTimelineVideoClips(prev => 
        prev.map(c => {
          if (c.id !== clipId) return c
          
          if (action === 'move') {
            const newStart = Math.max(0, initialStart + deltaSeconds)
            return { ...c, startSeconds: newStart }
          } else if (action === 'trim-left') {
            const newStart = Math.min(initialStart + initialDuration - 0.2, Math.max(0, initialStart + deltaSeconds))
            const newDuration = initialStart + initialDuration - newStart
            return { ...c, startSeconds: newStart, durationSeconds: newDuration }
          } else { // trim-right
            const newDuration = Math.max(0.2, initialDuration + deltaSeconds)
            return { ...c, durationSeconds: newDuration }
          }
        })
      )
    }
    
    const handleMouseUp = (upEvent: MouseEvent) => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
      setArrastreSobrePistas(false)

      // SUBIR UN CLIP (09-11-2026, como en CapCut): soltado en las pistas de arriba, pasa a ser un
      // vídeo de ENCIMA en el punto donde se suelta. Uno del montaje se COPIA (quitarlo correría todo
      // lo de detrás y lo desfasaría de la voz); uno añadido a mano se SUBE.
      const filaArriba = action === 'move'
        ? (document.elementFromPoint(upEvent.clientX, upEvent.clientY) as HTMLElement | null)?.closest('[data-pista-capas]') as HTMLElement | null
        : null
      if (filaArriba && clip.path) {
        // TODO SINCRONO: lo que dura el clip ya se sabe. Antes se medía el archivo con un <video> y,
        // si esa medición no contestaba, el paso se quedaba esperando sin decir nada (09-11-2026:
        // John soltó el clip y no pasó nada; el proyecto quedó sin capa y con el clip movido).
        try {
          const ruta = clip.path
          const delMontaje = !!(clip as any).localMixPlanId
          // Como en CapCut: cae donde queda el BORDE IZQUIERDO del clip arrastrado, no donde está el
          // ratón. Con un clip de 125 s cogido por el medio, el ratón caía al final del montaje y la
          // capa quedaba fuera de lo que suena (John: «queda anclado y no reproduce», 09-11-2026).
          const t = Math.max(0, initialStart + ((upEvent.clientX - startX) / trackWidth) * totalDuration)
          const desde = Number(clip.segmentStartOffset) || 0
          const enArchivo = Number(clip.origDurationSeconds) > 0 ? Number(clip.origDurationSeconds) : clip.durationSeconds
          const restaurados = timelineClipsRef.current.map(c => c.id === clip.id ? { ...c, startSeconds: initialStart, durationSeconds: initialDuration } : c)
          const abajo = delMontaje ? restaurados : applyMagneticLayout(restaurados.filter(c => c.id !== clip.id))
          // El final del vídeo es el de lo que QUEDA abajo: el clip que se sube ya no cuenta.
          const finAbajo = abajo.filter(c => c.type !== 'audio' && c.type !== 'graphic' && c.category !== 'v2_overlay')
            .reduce((m, c) => Math.max(m, c.startSeconds + c.durationSeconds), 0)
          const capa = capaSoltada({ id: idDeCapa(), ruta, nombre: clip.name, thumbnailUrl: clip.thumbnailUrl, entera: true,
            duracionArchivo: Math.max(0.1, enArchivo), t, cortes: cortesDelMontaje(abajo.filter(c => c.type !== 'audio' && c.type !== 'graphic')),
            finVideo: finAbajo, capas })
          setTimelineVideoClips(abajo)
          if (!capa) { pushHistory(abajo); alert('Ahí no cabe: suéltalo antes del final del vídeo de abajo (' + finAbajo.toFixed(1) + ' s).'); return }
          // La capa empieza en el archivo donde empezaba el clip.
          const nueva: Capa = { ...capa, desde, duracionArchivo: desde + enArchivo }
          const nuevasCapas = [...capas, nueva]
          setCapas(nuevasCapas)
          pushMilestone((delMontaje ? 'Copiado encima: ' : 'Subido encima: ') + clip.name, { timelineVideoClips: abajo, capas: nuevasCapas })
          console.log('[capas] ' + (delMontaje ? 'copiado' : 'subido') + ' encima: ' + clip.name + ' ' + nueva.inicio.toFixed(2) + '-' + (nueva.inicio + nueva.duracion).toFixed(2) + ' s, pista v' + nueva.pista)
        } catch (err: any) {
          alert('No se pudo subir el clip: ' + String(err?.message || err))
        }
        return
      }

      setTimelineVideoClips(prev => {
        const aligned = applyMagneticLayout(prev);
        setTimeout(() => {
          pushHistory(aligned);
        }, 0);
        return aligned;
      });
    }
    
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
  }

  // Delete Clips central handler
  const handleDeleteClips = (clipIdsToDelete: string[]) => {
    const clips = timelineClipsRef.current || [];
    const videoClips = clips.filter(c => c.type !== 'audio' && c.type !== 'graphic' && !clipIdsToDelete.includes(c.id));
    const audioClips = clips.filter(c => c.type === 'audio' && !clipIdsToDelete.includes(c.id));
    const graphicClips = clips.filter(c => c.type === 'graphic' && !clipIdsToDelete.includes(c.id));
    
    // Sort remaining video clips by start time
    videoClips.sort((a, b) => a.startSeconds - b.startSeconds);
    
    let currentStart = 0;
    const rebuiltVideoClips = videoClips.map(clip => {
      const updated = {
        ...clip,
        startSeconds: currentStart
      };
      currentStart += clip.durationSeconds;
      return updated;
    });
    
    const updated = [...rebuiltVideoClips, ...audioClips, ...graphicClips];
    setTimelineVideoClips(updated);
    setSelectedTimelineClipIds([]);
    pushHistory(updated);
  };

  // Duplicate timeline clip
  const duplicateTimelineClip = (clipId: string) => {
    const clip = timelineVideoClips.find(c => c.id === clipId)
    if (!clip) return
    
    const newClip: TimelineClip = {
      id: `timeline-${Math.random()}`,
      name: `${clip.name} (Copy)`,
      startSeconds: clip.startSeconds + clip.durationSeconds,
      durationSeconds: clip.durationSeconds,
      type: clip.type,
      path: clip.path,
      url: clip.url,
      category: clip.category,
      thumbnailUrl: clip.thumbnailUrl,
      graphicData: clip.graphicData
    }
    const updated = applyMagneticLayout([...timelineVideoClips, newClip])
    setTimelineVideoClips(updated)
    pushHistory(updated)
  }

  // Duplicate timeline clips batched
  const duplicateTimelineClips = (clipIds: string[]) => {
    let updated = [...timelineVideoClips];
    clipIds.forEach(clipId => {
      const clip = updated.find(c => c.id === clipId);
      if (!clip) return;
      
      const newClip: TimelineClip = {
        id: `timeline-${Math.random()}`,
        name: `${clip.name} (Copy)`,
        startSeconds: clip.startSeconds + clip.durationSeconds,
        durationSeconds: clip.durationSeconds,
        type: clip.type,
        path: clip.path,
        url: clip.url,
        category: clip.category,
        thumbnailUrl: clip.thumbnailUrl,
        graphicData: clip.graphicData
      };
      updated.push(newClip);
    });
    
    const finalClips = applyMagneticLayout(updated);
    setTimelineVideoClips(finalClips);
    pushHistory(finalClips);
  };

  // Split clip at current playhead
  const handleSplit = () => {
    // Con un vídeo de ENCIMA seleccionado, se corta él (09-11-2026). Si no, lo de siempre.
    if (accionesCapa.current.partir()) return
    const targetTime = currentTimeSecondsRef.current
    const clips = timelineClipsRef.current
    const selectedIds = selectedTimelineClipIdsRef.current

    let clipToSplit = clips.find(c => selectedIds.includes(c.id))
    if (!clipToSplit || targetTime < clipToSplit.startSeconds || targetTime > clipToSplit.startSeconds + clipToSplit.durationSeconds) {
      clipToSplit = clips.find(c => targetTime >= c.startSeconds && targetTime <= c.startSeconds + c.durationSeconds)
    }
    
    if (!clipToSplit) return
    
    const splitOffset = targetTime - clipToSplit.startSeconds
    if (splitOffset <= 0.1 || splitOffset >= clipToSplit.durationSeconds - 0.1) {
      return
    }
    
    // La segunda mitad empieza donde se cortó, no al principio del archivo: ver `partir-clip.ts`.
    const { primera, segunda } = partirClip(clipToSplit, splitOffset, `timeline-${Math.random()}`)
    const secondClip = segunda as TimelineClip

    const updated = clips.map(c => c.id === clipToSplit.id ? primera : c).concat(secondClip)
    
    const magneticallyAligned = applyMagneticLayout(updated)
    setTimelineVideoClips(magneticallyAligned)
    pushHistory(magneticallyAligned)
  }

  // Copy clip
  const handleCopyClip = () => {
    const clip = timelineVideoClips.find(c => selectedTimelineClipIds.includes(c.id))
    if (clip) {
      setCopiedClip(clip)
    }
  }

  // Paste clip at playhead
  const handlePasteClip = () => {
    if (!copiedClip) return
    const newClip: TimelineClip = {
      id: `timeline-${Math.random()}`,
      name: `${copiedClip.name} (Copy)`,
      startSeconds: currentTimeRef.current,
      durationSeconds: copiedClip.durationSeconds,
      type: copiedClip.type
    }
    const updated = [...timelineVideoClips, newClip]
    setTimelineVideoClips(updated)
    pushHistory(updated)
  }

  // ── ZOOM Y ENCUADRE DE UN VÍDEO DE ENCIMA (09-11-2026) ─────────────────────────────────────────
  // Con una capa SELECCIONADA, el zoom del preview (barra, rueda y arrastrar) es suyo. Cada capa
  // guarda el suyo; al exportar sale igual (`filtroZoomDeCapa`). Sin capa seleccionada, el zoom
  // sigue siendo el del original, como siempre.
  const capaEnEdicion = capaSeleccionada ? capas.find(c => c.id === capaSeleccionada) || null : null
  const pasoZoomCapaRef = React.useRef<number | null>(null)
  const ajustarCapa = (id: string, cambio: Partial<Capa>, paso: string | null) => {
    const nuevas = capasRef.current.map(c => c.id === id ? { ...c, ...encuadreDeCapa({ ...c, ...cambio }) } : c)
    setCapas(nuevas)
    // Un solo paso de Ctrl+Z por gesto: la rueda y la barra lo guardan al quedarse quietas.
    if (pasoZoomCapaRef.current) window.clearTimeout(pasoZoomCapaRef.current)
    if (paso) pasoZoomCapaRef.current = window.setTimeout(() => {
      pushMilestoneRef.current(paso, { capas: capasRef.current, timelineVideoClips: timelineClipsRef.current })
    }, 450)
  }

  // Preview zoom & pan
  const handlePreviewWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const zoomDelta = -e.deltaY * 0.001
    if (capaEnEdicion && capaVisible?.id === capaEnEdicion.id) {
      const z = encuadreDeCapa(capaEnEdicion).zoom
      ajustarCapa(capaEnEdicion.id, { zoom: Math.max(1, Math.min(4, z + zoomDelta)) }, 'Zoom del vídeo de encima')
      return
    }
    setZoom(prev => Math.max(1, Math.min(4, prev + zoomDelta)))
  }

  const handlePreviewMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Arrastrar en el preview con un vídeo de encima seleccionado y a la vista: mueve SU encuadre.
    if (capaEnEdicion && capaVisible?.id === capaEnEdicion.id && !isCropping && e.button === 0 &&
        !(e.target as HTMLElement).closest('button') && encuadreDeCapa(capaEnEdicion).zoom > 1) {
      e.preventDefault()
      const caja = capaVideoRef.current
      if (!caja?.clientWidth) return
      const id = capaEnEdicion.id
      const inicio = encuadreDeCapa(capaEnEdicion)
      const x0 = e.clientX, y0 = e.clientY
      // El vídeo de encima está escalado: su caja mide W·zoom; el desplazamiento se cuenta sobre W.
      const W = caja.clientWidth, H = caja.clientHeight
      const mover = (ev: MouseEvent) => ajustarCapa(id, { panX: inicio.panX + (ev.clientX - x0) / W, panY: inicio.panY + (ev.clientY - y0) / H }, null)
      const soltar = () => {
        window.removeEventListener('mousemove', mover)
        window.removeEventListener('mouseup', soltar)
        pushMilestoneRef.current('Encuadre del vídeo de encima', { capas: capasRef.current, timelineVideoClips: timelineClipsRef.current })
      }
      window.addEventListener('mousemove', mover)
      window.addEventListener('mouseup', soltar)
      return
    }
    if (zoom <= 1 || isCropping || e.button !== 0) return
    if ((e.target as HTMLElement).closest('button')) return
    e.preventDefault()
    setIsPanning(true)
    setPanStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y })
  }

  const handlePreviewMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning) return
    e.preventDefault()
    setPanOffset({
      x: e.clientX - panStart.x,
      y: e.clientY - panStart.y
    })
  }

  const handlePreviewMouseUpOrLeave = () => {
    setIsPanning(false)
  }

  // El pan se guarda en fraccion y se aplica en pixeles. La caja del preview no mide nada
  // hasta que el video esta montado, asi que la conversion espera a que lo este. Se reintenta
  // cuando cambia activeVideoUrl, que es lo que hace aparecer el reproductor.
  useEffect(() => {
    if (!panFraccionPendiente) return
    const caja = videoRef.current
    if (!caja?.clientWidth || !caja?.clientHeight) return
    setPanOffset({
      x: panFraccionPendiente.x * caja.clientWidth,
      y: panFraccionPendiente.y * caja.clientHeight
    })
    setPanFraccionPendiente(null)
  }, [panFraccionPendiente, activeVideoUrl])

  // El audio maestro se EXTRAE dentro del proyecto. Antes el clip apuntaba al video del
  // usuario, FUERA de la carpeta del proyecto, y su url era un blob: creado con
  // URL.createObjectURL, que muere con la pagina que lo creo. Por eso al reabrir un proyecto
  // no habia audio aunque el fichero de origen siguiera existiendo.
  // Vive aqui, en una sola funcion, porque hay DOS botones "Usar Audio Original" en paneles
  // distintos y antes cada uno duplicaba el mismo codigo roto.
  const usarAudioOriginal = async (video: { path: string; durationSeconds?: number }) => {
    if (extrayendoAudio || !video?.path) return
    setExtrayendoAudio(true)
    try {
      const res = await window.electronAPI.extractMasterAudio({ videoPath: video.path })
      if (!res?.success) {
        alert('No se pudo extraer el audio: ' + (res?.error || 'error desconocido'))
        return
      }
      const nuevo = {
        id: `timeline-voice-original-${Date.now()}`,
        name: 'Voz - Audio Original',
        startSeconds: 0,
        durationSeconds: res.durationSeconds || video.durationSeconds || 30,
        type: 'audio' as const,
        url: res.url,     // file:///, dentro del proyecto: sobrevive al cierre
        path: res.path,
        newAudioSegments: transcriptSegments,
      }
      const updated = [...timelineVideoClips, nuevo]
      setTimelineVideoClips(updated)
      pushHistory(updated)
    } catch (e: any) {
      alert('No se pudo extraer el audio: ' + (e?.message || e))
    } finally {
      setExtrayendoAudio(false)
    }
  }

  // Los ajustes de encuadre que viajan al export. El pan se convierte a FRACCION del cuadro
  // del preview: panOffset se guarda en pixeles de pantalla (e.clientX - panStart.x), asi
  // que en crudo significaria otra cosa con la ventana a otro tamano. El backend necesita la
  // fraccion de todos modos, porque multiplica por el ancho de EXPORT, no por el de pantalla.
  const construirAjustesVideo = () => {
    // videoRef ES el cuadro: lleva w-full h-full object-cover y es el mismo elemento sobre
    // el que se aplica el translate, asi que su caja es el denominador correcto.
    const box = videoRef.current
    if (zoom > 1 && (panOffset.x !== 0 || panOffset.y !== 0) && !box?.clientWidth) {
      console.warn('[EXPORT] El preview no es medible: el desplazamiento no se aplicara.')
    }
    return {
      crop: activeCrop,
      zoom,
      panXFrac: box?.clientWidth ? panOffset.x / box.clientWidth : 0,
      panYFrac: box?.clientHeight ? panOffset.y / box.clientHeight : 0,
      isMirrored,
      // DIFUMINADO, no negro (John, 11-11-2026): lo que el recorte o el zoom dejan sin cubrir se rellena
      // con el mismo vídeo desenfocado. El preview enseña lo mismo con `FondoDifuminado`.
      background: 'blur' as const
    }
  }

  // Crop resize handles
  const handleCropResizeMouseDown = (
    e: React.MouseEvent,
    handle: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  ) => {
    e.stopPropagation()
    e.preventDefault()
    
    const container = e.currentTarget.parentElement?.parentElement
    if (!container) return
    const rect = container.getBoundingClientRect()
    
    const handleMouseMove = (moveEvent: MouseEvent) => {
      const xPercent = ((moveEvent.clientX - rect.left) / rect.width) * 100
      const yPercent = ((moveEvent.clientY - rect.top) / rect.height) * 100
      
      setCropRect(prev => {
        let left = prev.left
        let right = prev.right
        let top = prev.top
        let bottom = prev.bottom
        
        if (handle === 'top-left') {
          left = Math.max(0, Math.min(100 - right - 10, xPercent))
          top = Math.max(0, Math.min(100 - bottom - 10, yPercent))
        } else if (handle === 'top-right') {
          right = Math.max(0, Math.min(100 - left - 10, 100 - xPercent))
          top = Math.max(0, Math.min(100 - bottom - 10, yPercent))
        } else if (handle === 'bottom-left') {
          left = Math.max(0, Math.min(100 - right - 10, xPercent))
          bottom = Math.max(0, Math.min(100 - top - 10, 100 - yPercent))
        } else if (handle === 'bottom-right') {
          right = Math.max(0, Math.min(100 - left - 10, 100 - xPercent))
          bottom = Math.max(0, Math.min(100 - top - 10, 100 - yPercent))
        }
        
        return { left, right, top, bottom }
      })
    }
    
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
    
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
  }

  const handleConfirmCrop = (e: React.MouseEvent) => {
    e.stopPropagation()
    setActiveCrop(cropRect)
    setIsCropping(false)
  }

  const handleCancelCrop = (e: React.MouseEvent) => {
    e.stopPropagation()
    setIsCropping(false)
  }

  // Global Keyboard Shortcuts (Undo, Redo, Split, Delete, Select All)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escribiendo en un cuadro de texto, las teclas son del texto. Las barras deslizantes y las
      // casillas no escriben nada: ahí el espacio sí es play/pausa.
      const activo = document.activeElement as HTMLElement | null
      const tipo = (activo?.getAttribute('type') || '').toLowerCase()
      const escribiendo = activo?.tagName === 'TEXTAREA' || activo?.tagName === 'SELECT' || activo?.getAttribute('contenteditable') === 'true' ||
        (activo?.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(tipo))
      if (escribiendo) {
        return
      }

      const key = e.key.toLowerCase()

      // ESPACIO = PLAY / PAUSA (09-11-2026, John: «la tecla espacio debe funcionar para darle play
      // o pausa al vídeo»). Hace lo mismo que el botón. Si hay un botón con el foco (p. ej. tras
      // pulsar «Dividir»), se le quita: si no, el navegador lo volvería a pulsar con el espacio.
      // Mantener la tecla no lo alterna en bucle.
      if (e.code === 'Space' || key === ' ') {
        e.preventDefault()
        if (e.repeat) return
        if (activo && activo.tagName !== 'BODY' && activo.tagName !== 'INPUT') activo.blur()
        setIsPlaying(p => !p)
        return
      }

      // Ctrl+B / Cmd+B -> Split
      if ((e.ctrlKey || e.metaKey) && (key === 'b' || e.code === 'KeyB')) {
        e.preventDefault()
        handleSplit()
      }

      // Ctrl+Z / Cmd+Z -> Undo
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault()
        handleUndo()
      }

      // Ctrl+Y / Cmd+Y -> Redo
      if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault()
        handleRedo()
      }

      // Ctrl+A / Cmd+A -> Select All Video Clips
      if ((e.ctrlKey || e.metaKey) && (key === 'a' || e.code === 'KeyA')) {
        e.preventDefault()
        const videoClips = timelineClipsRef.current.filter(c => c.type !== 'audio')
        const videoClipIds = videoClips.map(c => c.id)
        setSelectedTimelineClipIds(videoClipIds)
      }

      // Delete / Backspace -> Delete Selected Clips
      if (key === 'delete' || key === 'backspace') {
        // Con un vídeo de ENCIMA seleccionado, se borra él (09-11-2026).
        if (accionesCapa.current.borrar()) { e.preventDefault(); return }
        const selectedIds = selectedTimelineClipIdsRef.current
        if (selectedIds && selectedIds.length > 0) {
          e.preventDefault()
          handleDeleteClips(selectedIds)
        }
      }

      // Ctrl+= / Ctrl++ -> Timeline Zoom In
      if ((e.ctrlKey || e.metaKey) && (key === '=' || key === '+' || e.code === 'Equal' || e.code === 'NumpadAdd')) {
        e.preventDefault()
        setTimelineZoom(acercarZoom)
      }

      // Ctrl+- -> Timeline Zoom Out
      if ((e.ctrlKey || e.metaKey) && (key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract')) {
        e.preventDefault()
        setTimelineZoom(alejarZoom)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, []) // Stable!

  // Reset selected clips if they are no longer present in clips
  useEffect(() => {
    setSelectedTimelineClipIds(prev => {
      const filtered = prev.filter(id => timelineVideoClips.some(c => c.id === id));
      if (filtered.length !== prev.length) {
        return filtered;
      }
      return prev;
    });
  }, [timelineVideoClips]);

  // Al hacer zoom, la vista SIGUE AL CABEZAL: queda centrado, para no perder el punto que se edita.
  // Se mide después de pintar el nuevo ancho (requestAnimationFrame, con respaldo por si no corre).
  useEffect(() => {
    const cont = timelineTracksRef.current
    if (!cont) return
    const centrar = () => {
      const cabezal = document.getElementById('cipher-playhead')
      if (!cabezal) return
      const x = cabezal.getBoundingClientRect().left - cont.getBoundingClientRect().left
      cont.scrollLeft += x - cont.clientWidth / 2
    }
    const raf = requestAnimationFrame(centrar)
    const respaldo = window.setTimeout(centrar, 60)
    return () => { cancelAnimationFrame(raf); window.clearTimeout(respaldo) }
  }, [timelineZoom])

  // Bind non-passive wheel event to timeline tracks container to handle Ctrl+Scroll zoom
  // SE ENGANCHA CUANDO APARECE LA LÍNEA DE TIEMPO (09-11-2026). Antes era un efecto con [] que corría
  // al abrir CIPHER, en la pantalla de proyectos, cuando la línea de tiempo aún no existía: la rueda
  // no se enganchaba nunca y Ctrl+rueda no hacía zoom. Ahora depende del elemento (`pistasEl`).
  useEffect(() => {
    const element = pistasEl;
    if (!element) return;
    
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault(); // Blocks Electron page zoom
        setTimelineZoom(e.deltaY < 0 ? acercarZoom : alejarZoom);
      } else if (e.deltaY !== 0) {
        element.scrollLeft += e.deltaY;
      }
    };
    
    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', handleWheel);
    };
  }, [pistasEl]);

  // Handle right-click context menu
  const handleClipContextMenu = (e: React.MouseEvent, clipId: string) => {
    e.preventDefault()
    e.stopPropagation()
    setSelectedTimelineClipIds(prev => {
      if (prev.includes(clipId)) {
        return prev;
      }
      return [clipId];
    });
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      clipId
    })
  }

  // Close context menu on click
  useEffect(() => {
    const handleCloseMenu = () => {
      setContextMenu(null)
    }
    window.addEventListener('click', handleCloseMenu)
    return () => window.removeEventListener('click', handleCloseMenu)
  }, [])

  // HTML5 video handlers
  const loadClip = useCallback((index: number, autoPlay: boolean) => {
    const clip = sortedVideoClips[index];
    const video = videoRef.current;
    if (!clip || !video) {
      setIsPlaying(false);
      if (video) video.pause();
      if (audioRef.current) audioRef.current.pause();
      return;
    }

    setCurrentClipIndex(index);
    
    if (!isTransitioningRef.current) {
      preloadedIndexRef.current = null;
      setMainVideoTransition('');
      setMainVideoOpacity(1);
      setVideo2Transition('');
      setVideo2Opacity(0);
      setTransitionNextUrl(null);
      if (videoRef2.current) {
        videoRef2.current.src = '';
      }
    }
    
    if (clip.path) {
      const fileUrl = rutaAUrl(clip.path);
      setActiveVideoUrl(fileUrl);
      if (video.src !== fileUrl) {
        video.src = fileUrl;
        video.load();
      }
      const masterTime = audioRef.current ? audioRef.current.currentTime : currentTimeRef.current;
      const offsetInClip = Math.max(0, masterTime - clip.startSeconds);
      const targetVideoTime = Math.max(0, (Number(clip.segmentStartOffset) || 0) + offsetInClip);
      try { video.currentTime = targetVideoTime; } catch { /* se re-sincroniza en canplay */ }
      if (autoPlay) {
        video.play().catch(e => console.error("loadClip play error:", e));
      }
    } else {
      setActiveVideoUrl(null);
      if (video) video.pause();
    }
  }, [sortedVideoClips]);

  const handleVideoCanPlay = () => {
    const video = videoRef.current;
    if (video) {
      const clip = sortedVideoClips[currentClipIndex];
      if (clip && (Number(clip.segmentStartOffset) || 0) > 0) {
        const masterTime = audioRef.current ? audioRef.current.currentTime : currentTimeRef.current;
        const expected = Math.max(0, (Number(clip.segmentStartOffset) || 0) + Math.max(0, masterTime - clip.startSeconds));
        if (Math.abs(video.currentTime - expected) > 0.15) {
          try { video.currentTime = expected; } catch { /* ignore */ }
        }
      }
      if (isPlaying) {
        video.play().catch(e => console.error("canplay play error:", e));
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDurationSeconds(videoRef.current.duration || 0)
      handleVideoCanPlay();
    }
  }

  const handleDurationChange = () => {
    if (videoRef.current) {
      setDurationSeconds(videoRef.current.duration || 0)
    }
  }

  const handleEnded = () => {
    if (isTransitioningRef.current) return;
    const nextIdx = currentClipIndex + 1;
    if (nextIdx >= sortedVideoClips.length) {
      setIsPlaying(false);
      const video = videoRef.current;
      if (video) video.pause();
      if (audioRef.current) audioRef.current.pause();
      return;
    }
    const currentClip = sortedVideoClips[currentClipIndex];
    const nextClip = sortedVideoClips[nextIdx];
    const trKey = currentClip?.id + '->' + nextClip?.id;
    const assigned = assignedTransitions[trKey];
    
    if (!assigned) {
      loadClip(nextIdx, true);
    }
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (video && isPlaying) {
      const clip = sortedVideoClips[currentClipIndex];
      const audio = audioRef.current;
      const cursor = (audio && !audio.paused)
        ? audio.currentTime
        : (clip ? clip.startSeconds + Math.max(0, video.currentTime - (Number(clip.segmentStartOffset) || 0)) : video.currentTime);
      updateCurrentTime(cursor);

      if (clip) {
        const clipEnd = clip.startSeconds + clip.durationSeconds;
        const timeRemaining = clipEnd - cursor;

        const nextIdx = currentClipIndex + 1;
        const nextClip = sortedVideoClips[nextIdx];

        if (nextClip && nextClip.path) {
          const trKey = clip.id + '->' + nextClip.id;
          const assigned = assignedTransitions[trKey];

          if (assigned) {
            // 1. Precargar el siguiente clip en videoRef2 cuando falten 1.5 segundos o menos
            if (timeRemaining <= 1.5 && preloadedIndexRef.current !== nextIdx) {
              const nextUrl = rutaAUrl(nextClip.path);
              if (transitionNextUrl !== nextUrl) {
                setTransitionNextUrl(nextUrl);
                preloadedIndexRef.current = nextIdx;
              }
            }

            // 2. Disparar la transición crossfade al llegar al fin lógico
            if (cursor >= clipEnd && !isTransitioningRef.current) {
              isTransitioningRef.current = true;
              
              if (videoRef2.current) {
                videoRef2.current.currentTime = Math.max(0, Number(nextClip.segmentStartOffset) || 0);
                videoRef2.current.play().catch(e => console.error("videoRef2 play error during transition:", e));
              }

              // Aplicar transiciones CSS en los wrappers usando estados de React
              setMainVideoTransition(`opacity ${transitionDuration}s ease-in-out`);
              setVideo2Transition(`opacity ${transitionDuration}s ease-in-out`);

              requestAnimationFrame(() => {
                setMainVideoOpacity(0);
                setVideo2Opacity(1);
              });

              const dur = Math.max(300, transitionDuration * 1000);
              setTimeout(() => {
                setMainVideoTransition('');
                
                loadClip(nextIdx, true);
                
                const checkReady = () => {
                  const v = videoRef.current;
                  if (v && v.readyState >= 2) {
                    isTransitioningRef.current = false;
                    setMainVideoOpacity(1);
                    setVideo2Transition('');
                    setVideo2Opacity(0);
                    setTransitionNextUrl(null);
                    preloadedIndexRef.current = null;
                    if (videoRef2.current) {
                      videoRef2.current.src = '';
                    }
                  } else {
                    requestAnimationFrame(checkReady);
                  }
                };
                requestAnimationFrame(checkReady);
              }, dur);
            }
          } else if (cursor >= clipEnd && !isTransitioningRef.current) {
            // Sin transición: cambiar inmediatamente al clip que toca en `cursor`
            // (necesario cuando el archivo fuente dura más que el tramo, ej. vídeo original de YouTube)
            const idxExacto = sortedVideoClips.findIndex(
              (c) => cursor >= c.startSeconds && cursor < c.startSeconds + c.durationSeconds,
            );
            loadClip(idxExacto >= 0 ? idxExacto : nextIdx, true);
          }
        }
      }
    }
  };

  // Sincronización en vivo del vídeo superior de Pantalla Dividida (0 ms de desfase)
  useEffect(() => {
    const v = splitTopVideoRef.current;
    if (!v || !pantallaDividida.activo || !pantallaDividida.rutaYoutube) return;
    const ini = Number(pantallaDividida.inicioYoutube) || 0;
    const fin = Number(pantallaDividida.finYoutube) || 0;
    const dentro = fin <= ini || (currentTimeForUI >= ini - 0.05 && currentTimeForUI <= fin + 0.05);
    const objetivo = Math.max(0, currentTimeForUI - ini);
    if (Math.abs((v.currentTime || 0) - objetivo) > 0.22) {
      try { v.currentTime = objetivo; } catch { /* ignore */ }
    }
    if (isPlaying && dentro) {
      if (v.paused) v.play().catch(() => {});
    } else {
      if (!v.paused) v.pause();
    }
  }, [pantallaDividida.activo, pantallaDividida.rutaYoutube, pantallaDividida.inicioYoutube, pantallaDividida.finYoutube, currentTimeForUI, isPlaying]);

  // Sync global timecode string representation
  useEffect(() => {
    const hrs = Math.floor(currentTimeForUI / 3600)
    const mins = Math.floor((currentTimeForUI % 3600) / 60)
    const secs = Math.floor(currentTimeForUI % 60)
    const frames = Math.floor((currentTimeForUI % 1) * 24) // mock 24 fps
    const pad = (num: number) => String(num).padStart(2, '0')
    setCurrentTime(`${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`)
  }, [currentTimeForUI]);

  // Force video element to load new source immediately when activeVideoUrl changes (Bug 1)
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.load();
    }
  }, [activeVideoUrl]);

  // Sync volume, mute, and speed
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = isMuted;
    }
  }, [volume, isMuted, activeVideoUrl]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate * escalaClipActivo;
    }
  }, [playbackRate, activeVideoUrl, escalaClipActivo]);

  // AI Transcription States
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [transcriptionStatus, setTranscriptionStatus] = useState<string>('')
  const [transcriptSegments, setTranscriptSegments] = useState<{ start: number; end: number; text: string; words?: { word: string; start: number; end: number }[] }[]>([])
  const [newAudioSegments, setNewAudioSegments] = useState<{ start: number; end: number; text: string; words?: { word: string; start: number; end: number }[] }[]>([])
  const [originalTranscriptText, setOriginalTranscriptText] = useState<string>('')
  const transcription = originalTranscriptText
  // El texto de los subtitulos NO se pide a nadie: sale de lo que ya tiene el proyecto. La voz
  // generada manda; si ese proyecto no la tiene (medido: pasa en la mitad de los de disco), se
  // cae a la transcripcion original, y el panel dice cual esta usando.
  const estiloSubtitulos = useMemo(() => estiloEfectivo(subtitulos), [subtitulos])
  const { bloques: bloquesSubtitulo, fuente: fuenteSubtitulos } = useBloquesSubtitulo(
    newAudioSegments, transcriptSegments, estiloSubtitulos)
  // LO AUTOMATICO: el estilo y la altura se deciden solos a partir del texto y del montaje.
  // Se apaga en cuanto John toca un mando, y entonces esto ya no vuelve a pisarle nada.
  // Fuera de visuales y Motion (09-11-2026): con la casilla marcada no hay rotulos que pisar y la
  // altura automatica vuelve al sitio de siempre. Por eso la casilla entra en la decision.
  const subsSoloSobreVideo = subtitulosSoloSobreVideo(subtitulos)
  const decisionSubtitulos = useMemo(
    () => decidirAutomatico(bloquesSubtitulo, timelineVideoClips as ClipDelMontaje[], subsSoloSobreVideo),
    [bloquesSubtitulo, timelineVideoClips, subsSoloSobreVideo])
  // Los tramos donde la capa del preview se calla: la MISMA cuenta que usa el export, con los
  // mismos clips, para que lo que se ve aqui sea lo que sale en el MP4.
  // Sobre un vídeo de encima SÍ salen: se resta lo que tapan las capas.
  const tramosSinSubs = useMemo(
    () => (subsSoloSobreVideo ? tramosSinSubtitulosConCapas(tramosSinSubtitulo(timelineVideoClips), capas) : []),
    [timelineVideoClips, subsSoloSobreVideo, capas])
  // `subtitulos.auto` entra en las dependencias a proposito: sin el, pulsar «volver a
  // automatico» encendia la bandera pero la altura se quedaba donde John la habia dejado,
  // porque la decision no habia cambiado y el efecto no volvia a correr. Medido en el banco.
  useEffect(() => {
    if (!decisionSubtitulos) return
    setSubtitulos(prev => aplicarAutomatico(prev, decisionSubtitulos))
  }, [decisionSubtitulos, subtitulos.auto])
  const [aiScript, setAiScript] = useState<string>('')
  const [isRewriting, setIsRewriting] = useState(false)
  // Lo que está haciendo «Reescribir», para el botón: investigar, elegir o escribir.
  const [rewriteFase, setRewriteFase] = useState('')
  const [rewriteError, setRewriteError] = useState<string>('')
  // Lo que se corrigio por el camino. Se ENSEÑA: un arreglo que pasa en silencio no se puede
  // comprobar, y el usuario tiene que poder ver que no se le ha cambiado el guion de mas.
  const [rewriteInfo, setRewriteInfo] = useState<{ correccion: boolean; arreglos: Array<{ fragmento: string; correccion: string; motivo: string }> } | null>(null)
  const [isCopied, setIsCopied] = useState(false)

  // ── LA TRANSCRIPCION CORREGIDA ES LA QUE MANDA ──────────────────────────────────────────
  //
  // Al terminar Whisper se corrige una vez y lo corregido SUSTITUYE a `transcriptSegments` y a
  // `originalTranscriptText`. Asi todo lo que lee la transcripcion lee ya la version buena: el
  // gancho (sale de los segmentos), la reescritura, los graficos cuando no se reescribe, y los
  // cortes del montaje cuando se usa el audio original.
  //
  // La cruda se guarda al lado, no por nostalgia: es la unica forma de poder volver atras si
  // una correccion se pasa de lista, y de poder comparar las dos al mirar un proyecto viejo.
  const [transcripcionCruda, setTranscripcionCruda] = useState<{
    texto: string
    segmentos: { start: number; end: number; text: string; words?: { word: string; start: number; end: number }[] }[]
  } | null>(null)
  const [correccionTranscripcion, setCorreccionTranscripcion] = useState<
    { aplicada: boolean; cambios: number; motivo?: string } | null>(null)
  // Mientras llega la correccion: hay version cruda guardada y todavia no hay veredicto.
  const corrigiendoTranscripcion = transcripcionCruda !== null && correccionTranscripcion === null

  // ── LO QUE EL USUARIO ARREGLA A MANO TAMBIEN LLEGA A LOS SEGMENTOS ──
  // El cuadro de texto y los segmentos son cosas distintas: se edita el texto, pero el gancho,
  // el texto de cada escena y los cortes del audio original salen de los segmentos. Sin esto,
  // arreglar a mano un nombre que la correccion se dejo no cambiaria el arranque del video.
  // Se hace al SALIR del cuadro, no a cada tecla: a media palabra el reparto no tiene sentido.
  const llevarTextoASegmentos = (texto: string) => {
    if (!transcriptSegments.length) return
    if (texto.replace(/\s+/g, ' ').trim() === textoDeSegmentos(transcriptSegments)) return
    const nuevos = repartirCorreccion(transcriptSegments, texto)
    // Si no se puede repartir --el texto ya es otro, no un arreglo-- los segmentos se quedan:
    // siguen diciendo lo que dice el video, que es lo que cuadra con sus tiempos.
    if (nuevos) setTranscriptSegments(nuevos as typeof transcriptSegments)
  }

  // Volver a lo que oyo Whisper, por si una correccion se paso de lista.
  const volverATranscripcionCruda = () => {
    if (!transcripcionCruda) return
    setTranscriptSegments(transcripcionCruda.segmentos)
    setOriginalTranscriptText(transcripcionCruda.texto)
    setCorreccionTranscripcion({ aplicada: false, cambios: 0, motivo: 'volviste a la original' })
  }

  // AI Asset Generation States
  const [isGeneratingAssets, setIsGeneratingAssets] = useState(false)
  const [generationProgress, setGenerationProgress] = useState<{ current: number; total: number; paragraph: string; type: string } | null>(null)
  const [generationError, setGenerationError] = useState<string>('')
  const [buildSummary, setBuildSummary] = useState<BuildSummary | null>(null);
  const [directorRefreshVersion, setDirectorRefreshVersion] = useState(0);
  const [buildStateReady, setBuildStateReady] = useState(false);
  const buildRequestRef = React.useRef(0);
  const buildBusyRef = React.useRef(false);
  useEffect(() => {
    const request = ++buildRequestRef.current;
    buildBusyRef.current = false;
    setIsGeneratingAssets(false); setBuildSummary(null); setBuildStateReady(false);
    setGenerationError(''); setGenerationProgress(null);
    if (!activeProjectPath) return;
    window.electronAPI.getBuildState({ projectPath: activeProjectPath }).then(res => {
      if (request !== buildRequestRef.current) return;
      if (res.success) {
        setBuildSummary(res.summary || null);
        if (res.summary?.outputFormat) {
          const format = res.summary.outputFormat.aspectRatio === '9:16' ? 'vertical' :
            res.summary.outputFormat.aspectRatio === '1:1' ? 'square' : 'horizontal';
          setAspectRatio(format); setFormatSelectionConfirmed(true);
        }
        setBuildStateReady(true);
      }
      else setGenerationError(res.error || 'No se pudo leer el plan guardado.');
    }).catch(e => { if (request === buildRequestRef.current) setGenerationError(e.message); });
  }, [activeProjectPath]);


  useEffect(() => {
    if (window.electronAPI && window.electronAPI.onGenerationProgress) {
      const unsub = window.electronAPI.onGenerationProgress((_event, data) => {
        if (data.projectPath && (data.projectPath !== activeProjectPathRef.current || data.requestId !== buildRequestRef.current)) return;
        if (data.projectPath) setBuildSummary(data);
        setGenerationProgress({
          current: data.index + 1,
          total: data.total,
          paragraph: data.paragraph,
          type: data.type
        });
      });
      return () => unsub();
    }
    return undefined;
  }, []);

  useEffect(() => {
    const cleanup = window.electronAPI.onExportProgress((_event: any, data: any) => {
      setExportProgress(data);
      if (data.step === 'done') {
        setTimeout(() => setExportProgress(null), 3000);
      }
    });
    return cleanup;
  }, []);

  // Resizable panel dimensions
  const [libraryWidth, setLibraryWidth] = useState(360)
  const [toolsWidth, setToolsWidth] = useState(320)
  const [timelineHeight, setTimelineHeight] = useState(256)

  // Voice settings states (ElevenLabs style)
  const [voiceModel, setVoiceModel] = useState('Eleven Multilingual v2')
  const [voiceSpeaker, setVoiceSpeaker] = useState('Clon de mi Voz (Voz del Video)')
  const [elevenLabsVoices, setElevenLabsVoices] = useState<any[]>([])
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('')
  const [motorVoz, setMotorVoz] = useState<'elevenlabs' | 'omnivoice'>('elevenlabs')
  const [omniVoces, setOmniVoces] = useState<any[]>([])
  const [omniEstado, setOmniEstado] = useState<'cargando' | 'ok' | 'sin-conexion' | 'sin-configurar'>('cargando')
  const [omniError, setOmniError] = useState('')
  const [isVoiceDropdownOpen, setIsVoiceDropdownOpen] = useState(false)
  const [previewAudio, setPreviewAudio] = useState<HTMLAudioElement | null>(null)
  const [playingPreviewVoiceId, setPlayingPreviewVoiceId] = useState<string | null>(null)

  useEffect(() => {
    const fetchVoices = async () => {
      try {
        const res = await window.electronAPI.getElevenLabsVoices();
        if (res && res.success && res.voices) {
          setElevenLabsVoices(res.voices);
          // POR DEFECTO, LA PRIMERA VOZ PROPIA; NUNCA UN ID ESCRITO A MANO.
          // El respaldo era 'c9cmyX6CFsCvEKNVoCZ1', de otra cuenta: quedaba elegida sola y
          // generar fallaba con 404. El backend ya pone las propias delante.
          const savedVoiceId = localStorage.getItem('elevenlabs_selected_voice_id');
          if (savedVoiceId && savedVoiceId.startsWith('omnivoice:')) {
            // La última voz elegida era una clonada de OmniVoice: se respeta aunque el puente
            // todavía no haya contestado. Si luego no está, el apartado lo dice con su luz roja.
            setSelectedVoiceId(savedVoiceId);
            setMotorVoz('omnivoice');
          } else if (savedVoiceId && res.voices.some((v: any) => v.voice_id === savedVoiceId)) {
            setSelectedVoiceId(savedVoiceId);
          } else {
            const propia = res.voices.find((v: any) => v.is_my_voice) || res.voices[0];
            setSelectedVoiceId(propia ? propia.voice_id : '');
          }
        }
      } catch (err) {
        console.error('Error fetching ElevenLabs voices:', err);
      }
    };
    fetchVoices();
  }, []);

  const handleVoiceSelect = (voiceId: string) => {
    setSelectedVoiceId(voiceId);
    localStorage.setItem('elevenlabs_selected_voice_id', voiceId);
    // Cada motor recuerda su última voz, para volver a ella al cambiar de pestaña.
    const clonada = voiceId.startsWith('omnivoice:');
    localStorage.setItem(clonada ? 'voz_ultima_omnivoice' : 'voz_ultima_elevenlabs', voiceId);
    setMotorVoz(clonada ? 'omnivoice' : 'elevenlabs');
    const vozObj = [...elevenLabsVoices, ...omniVoces].find((v: any) => v?.voice_id === voiceId);
    if (vozObj?.name) setVoiceSpeaker(String(vozObj.name));
  };

  // ── VOCES CLONADAS (OmniVoice, en la PC de tarjeta gráfica) ─────────────────────────────
  // Apartado propio (18-11-2026). Antes iban mezcladas con las de ElevenLabs y solo se pedían
  // al abrir CIPHER: con el puente apagado en ese momento no salían y nadie avisaba. Ahora
  // tienen su lista, su luz de estado y un botón para volver a pedirlas sin cerrar CIPHER.
  const cargarVocesClonadas = useCallback(async () => {
    setOmniEstado(e => (e === 'ok' ? e : 'cargando'));
    try {
      const res = await window.electronAPI.getOmniVoiceVoices();
      if (!res.configurado) { setOmniVoces([]); setOmniEstado('sin-configurar'); setOmniError(''); return; }
      if (res.conectado) { setOmniVoces(res.voces || []); setOmniEstado('ok'); setOmniError(''); }
      else { setOmniVoces([]); setOmniEstado('sin-conexion'); setOmniError(res.error || ''); }
    } catch (err: any) {
      setOmniVoces([]); setOmniEstado('sin-conexion'); setOmniError(err?.message || '');
    }
  }, []);
  useEffect(() => { cargarVocesClonadas(); }, [cargarVocesClonadas]);
  // Sin conexión, se reintenta solo cada minuto: si la otra PC se enciende después, aparecen.
  useEffect(() => {
    if (omniEstado !== 'sin-conexion') return;
    const t = setInterval(cargarVocesClonadas, 60000);
    return () => clearInterval(t);
  }, [omniEstado, cargarVocesClonadas]);

  const elegirMotorVoz = (motor: 'elevenlabs' | 'omnivoice') => {
    setMotorVoz(motor);
    setIsVoiceDropdownOpen(false);
    if (motor === 'omnivoice') {
      cargarVocesClonadas();
      if (selectedVoiceId.startsWith('omnivoice:')) return;
      const ultima = localStorage.getItem('voz_ultima_omnivoice');
      const voz = omniVoces.find(v => v.voice_id === ultima) || omniVoces.find(v => v.is_my_voice) || omniVoces[0];
      // Sin voces todavía no se elige nada: generar pedirá una voz en vez de usar la de ElevenLabs.
      if (voz) handleVoiceSelect(voz.voice_id); else setSelectedVoiceId('');
    } else {
      if (selectedVoiceId && !selectedVoiceId.startsWith('omnivoice:')) return;
      const ultima = localStorage.getItem('voz_ultima_elevenlabs');
      const voz = elevenLabsVoices.find(v => v.voice_id === ultima) || elevenLabsVoices.find(v => v.is_my_voice) || elevenLabsVoices[0];
      if (voz) handleVoiceSelect(voz.voice_id); else setSelectedVoiceId('');
    }
  };
  // Al llegar las voces clonadas con la pestaña abierta y nada elegido, se elige la última o la primera.
  useEffect(() => {
    if (motorVoz !== 'omnivoice' || selectedVoiceId || !omniVoces.length) return;
    const ultima = localStorage.getItem('voz_ultima_omnivoice');
    const voz = omniVoces.find(v => v.voice_id === ultima) || omniVoces[0];
    setSelectedVoiceId(voz.voice_id);
    localStorage.setItem('elevenlabs_selected_voice_id', voz.voice_id);
  }, [motorVoz, selectedVoiceId, omniVoces]);

  const vocesDelMotor = motorVoz === 'omnivoice' ? omniVoces : elevenLabsVoices;

  const playVoicePreview = (voice: any) => {
    if (playingPreviewVoiceId === voice.voice_id && previewAudio) {
      previewAudio.pause();
      setPreviewAudio(null);
      setPlayingPreviewVoiceId(null);
      return;
    }

    if (previewAudio) {
      previewAudio.pause();
    }

    if (voice.preview_url) {
      const audio = new Audio(voice.preview_url);
      audio.volume = 0.8;
      audio.play().catch(e => console.error("Error playing voice preview:", e));
      audio.onended = () => {
        setPlayingPreviewVoiceId(null);
        setPreviewAudio(null);
      };
      setPreviewAudio(audio);
      setPlayingPreviewVoiceId(voice.voice_id);
    } else {
      alert("Esta voz no tiene un audio de demostración disponible.");
    }
  };
  const [voiceSpeed, setVoiceSpeed] = useState(1.0)
  const [voiceStability, setVoiceStability] = useState(50)
  const [voiceFormat] = useState('MP3 44.1 kHz')
  const [generatedVoices, setGeneratedVoices] = useState<GeneratedVoiceVersion[]>([])
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false)
  const [voiceGenerationError, setVoiceGenerationError] = useState<string>('')
  // Lo que MEJORA el audio pero no lo rompe: cifras sin escribir, frases que se leen
  // atropelladas, parejas de palabras que se oyen como otra. No frena la generación — el
  // propio módulo avisa de que «un aviso que da falsos positivos se ignora a la semana».
  const [avisosDeVoz, setAvisosDeVoz] = useState<string[]>([])

  // Bank Clips & Tabs states
  const [libraryTab, setLibraryTab] = useState('Principal')
  const [bankClips, setBankClips] = useState<Record<string, any[]>>({
    originales: [],
    stock: [],
    ia: [],
    veo3: []
  })
  const [isCuttingClips, setIsCuttingClips] = useState(false)
  const [cuttingClipsError, setCuttingClipsError] = useState('')
  const [isExporting, setIsExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState<{ step: string; current: number; total: number; message: string } | null>(null);

  // Timeline IA weights: [Original, Stock, IA]
  // Las ranuras por nombre: `timelineWeights[3]` no dice nada y `VISUALES` si. El indice suelto
  // ya costo una vez -- el manejador tenia un `index === 2` a pelo para clavar IA.
  const ORIGINAL = 0, STOCK = 1, IA = 2, VISUALES = 3, MOTION = 4;
  // MOTION ES UNA FUENTE VIVA. Estaba fuera de esta lista, y eso lo dejaba sin mando: el total
  // de 100 % no contaba su porcentaje, asi que con Motion al 60 el panel decia "total 100 %"
  // mientras la mezcla real sumaba 160 y el validador la rechazaba al lanzar.
  const VIVAS = [ORIGINAL, STOCK, IA, VISUALES, MOTION];
  // CINCO RANURAS, NO CUATRO. Cortaba a cuatro, y Motion es la quinta: abrir un proyecto
  // guardado con Motion al 60 lo devolvia a 0 sin avisar.
  const conVisuales = (pesos: unknown): number[] => {
    const base = Array.isArray(pesos) ? pesos.map(x => (Number.isFinite(Number(x)) ? Number(x) : 0)) : [];
    while (base.length < 5) base.push(0);
    // Un proyecto guardado con un negativo (el fallo del reparto viejo) se limpia al abrirlo:
    // ver `sanearPesos`. Sin negativos no cambia nada.
    return sanearPesos(base.slice(0, 5), VIVAS);
  };

  // CUATRO RANURAS: [Original, Stock, IA, Visuales]. Visuales entra al FINAL y no ocupando la
  // de IA: renombrar el tercer porcentaje habria reinterpretado los planes historicos de IA
  // como si siempre hubieran sido Visuales, y eso es falsear proyectos ya guardados.
  // Visuales arranca en 0 para que un proyecto existente se comporte exactamente igual.
  const [timelineWeights, setTimelineWeights] = useState<number[]>([30, 70, 0, 0, 0])
  // EL ESTILO DE MOTION: objetos (el de siempre), mapa o auto (mapa donde se nombran sitios y
  // objetos en el resto). Vive DENTRO del porcentaje de Motion: no toca los pesos. Un proyecto
  // guardado antes de esto se abre en objetos y se monta igual; uno nuevo empieza en auto.
  // Ver docs/MOTION-MAPA.md y src/main/visuals/motion-mapa.ts.
  const [motionEstilo, setMotionEstilo] = useState<'objetos' | 'mapa' | 'auto' | 'detective'>('objetos')
  // El estilo de Visuales (12-11-2026): plantillas, lo de siempre, o un solo tablero para el vídeo.
  const [visualsEstilo, setVisualsEstilo] = useState<'plantillas' | 'tablero'>('plantillas')
  // La pista de musica (`musica`) se declara arriba, junto a su reproductor: ver «LA MUSICA».
  // `localMixState` ya NO guarda porcentajes propios: conserva el plan y el manifiesto que
  // devuelve el montaje. Los porcentajes viven en UN solo sitio, `timelineWeights`.
  const [localMixState, setLocalMixState] = useState<LocalMixState>(emptyLocalMix)
  // LA MEZCLA, DERIVADA. Antes habia dos estados con los mismos numeros y la sincronizacion
  // iba en un solo sentido: el panel de abajo escribia `localMixState.mix` y NO
  // `timelineWeights`, que es lo que se guarda y lo que recibe el planificador. Escribir en el
  // sitio equivocado desfasaba el proyecto sin avisar. Derivar lo hace imposible.
  iaImagesPercentRef.current = timelineWeights[IA] ?? 0;
  const mezclaDeFuentes = useMemo(() => {
    const base = [
      timelineWeights[ORIGINAL] ?? 0,
      timelineWeights[STOCK] ?? 0,
      timelineWeights[VISUALES] ?? 0,
      timelineWeights[MOTION] ?? 0,
    ];
    const sumaBase = base.reduce((a, b) => a + b, 0);
    const [original, stock, visuals, motion] = sumaBase > 0 ? repartirEnteros(100, base) : [0, 100, 0, 0];
    return { original, stock, visuals, motion };
  }, [timelineWeights])
  const sumaDeLaMezcla = useMemo(
    () =>
      (timelineWeights[ORIGINAL] ?? 0) +
      (timelineWeights[STOCK] ?? 0) +
      (timelineWeights[IA] ?? 0) +
      (timelineWeights[VISUALES] ?? 0) +
      (timelineWeights[MOTION] ?? 0),
    [timelineWeights],
  )
  const [directorProviderId, setDirectorProviderId] = useState<DirectorProviderId>(DEFAULT_DIRECTOR_PROVIDER)
  const [directorModelId, setDirectorModelId] = useState(DEFAULT_DIRECTOR_MODEL)
  // QUIEN MIRA LAS FOTOS. Es otra decision que la del director, y hasta ahora no se podia tomar:
  // miraba DeepSeek porque habia clave suya, sin mas. Ahi van ~234 llamadas por video.
  const [verificadorFotosId, setVerificadorFotosId] = useState<VerificadorFotosId>(DEFAULT_VERIFICADOR_FOTOS)
  const [directorProfileId, setDirectorProfileId] = useState<string | null>(null)
  const [directorAvailability, setDirectorAvailability] = useState<DirectorAvailability>({ ready: false, reason: 'Comprobando proveedor y modelo.' })
  const reportDirectorAvailability = useCallback((value: DirectorAvailability) => {
    setDirectorAvailability(previous => previous.ready === value.ready && previous.reason === value.reason ? previous : value)
  }, [])
  const reloadVisualsDemo = useCallback(async () => {
    try {
      const result = await window.electronAPI.getVisualsDemoState()
      if (!result.success) throw new Error(result.error || 'No se pudo reabrir el ensayo de Visuales.')
      setVisualsDemoState(result.data || null)
    } catch (error: any) { setVisualsStudioError(String(error?.message || error)) }
  }, [])
  const handleRunVisualsDemo = async () => {
    setVisualsBusy(true); setVisualsStudioError(null); setVisualsProgress(null); setVisualsAutomaticResult(null)
    try {
      const result = await window.electronAPI.runVisualsDemo()
      setVisualsDemoResult(result)
      if (!result.success) throw new Error(result.error || 'No se pudo renderizar el ensayo Canvas.')
      await reloadVisualsDemo()
    } catch (error: any) { setVisualsStudioError(String(error?.message || error)) }
    finally { setVisualsBusy(false); setVisualsProgress(null) }
  }
  const handleRunVisualsAutomatic = async () => {
    setVisualsBusy(true); setVisualsStudioError(null); setVisualsProgress(null); setVisualsDemoResult(null)
    try {
      const result = await window.electronAPI.runVisualsAutomatic({ providerId: directorProviderId, modelId: directorModelId })
      setVisualsAutomaticResult(result)
      if (!result.success) setVisualsStudioError(result.error || 'El flujo automático quedó pendiente.')
      await refreshVisualsReadiness()
    } catch (error: any) { setVisualsStudioError(String(error?.message || error)) }
    finally { setVisualsBusy(false); setVisualsProgress(null) }
  }
  const handleConnectVisualsChatGPT = async () => {
    setVisualsAccountBusy(true); setVisualsStudioError(null)
    try {
      const result = await window.electronAPI.connectDirectorAccount()
      if (!result.success) throw new Error(result.error || 'No se pudo conectar la cuenta ChatGPT.')
      setDirectorRefreshVersion(value => value + 1)
      await refreshVisualsReadiness()
    } catch (error: any) { setVisualsStudioError(String(error?.message || error)) }
    finally { setVisualsAccountBusy(false) }
  }
  const handleEditVisualsDemoText = async (sceneId: string, text: string) => {
    setVisualsBusy(true); setVisualsStudioError(null)
    try {
      const result = await window.electronAPI.editVisualsDemoText({ sceneId, text })
      if (!result.success) throw new Error(result.error || 'No se pudo editar el clip.')
      await reloadVisualsDemo()
      return { success: true, otherClipsUnchanged: result.otherClipsUnchanged }
    } catch (error: any) {
      const message = String(error?.message || error); setVisualsStudioError(message)
      return { success: false, error: message }
    } finally { setVisualsBusy(false) }
  }
  useEffect(() => window.electronAPI.onVisualsProgress(progress => setVisualsProgress(progress)), [])
  useEffect(() => {
    if (!isGeneratingAssets) { setSegundosDeMontaje(0); return }
    const desde = Date.now()
    const reloj = setInterval(() => setSegundosDeMontaje(Math.round((Date.now() - desde) / 1000)), 1000)
    return () => clearInterval(reloj)
  }, [isGeneratingAssets])
  const [iaStyle, setIaStyle] = useState<'cartoon' | 'bw' | 'normal'>('normal')

  // Hub de IA — estados
  const [promptIa, setPromptIa] = useState<string>('')
  const [isGenerandoIa, setIsGenerandoIa] = useState(false)
  const [isOptimizingPrompt, setIsOptimizingPrompt] = useState(false)
  const [errorIa, setErrorIa] = useState<string>('')

  // Project persistence state
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [isFileMenuOpen, setIsFileMenuOpen] = useState(false)
  const hasLoaded = React.useRef(false)

  const firstLibraryClip = clips.find(c => c.type === 'video' || c.type === 'audio') || clips[0];
  const firstLibraryClipId = firstLibraryClip ? firstLibraryClip.id : null;
  const transcriptSourceRef = React.useRef<{ projectId: string | null; clipId: string | null }>({
    projectId: null,
    clipId: null
  });

  useEffect(() => {
    const previous = transcriptSourceRef.current;
    const current = { projectId: activeProjectId, clipId: firstLibraryClipId };
    transcriptSourceRef.current = current;

    // Reabrir un proyecto cambia el proyecto y sus medios como parte de la restauración.
    // Solo borrar el guion cuando cambia el medio dentro del mismo proyecto.
    if (!current.projectId || previous.projectId !== current.projectId || previous.clipId === current.clipId) return;
    // DE «NINGUN VIDEO» AL PRIMERO NO SE BORRA NADA. Sin medio no habia transcripcion que quedara
    // vieja; lo unico que puede haber es un guion hecho SIN video (Crear video desde Tendencias, o
    // escrito a mano), y es justo el que hay que conservar al meter el primer clip. Visto el
    // 5-11-2026: con un guion de Tendencias, importar o descargar el primer clip lo borraba.
    if (!previous.clipId) return;

    setIsTranscribing(false);
    setTranscriptionStatus('');
    setTranscriptSegments([]);
    setOriginalTranscriptText('');
    setTranscripcionCruda(null);
    setCorreccionTranscripcion(null);
    setAiScript('');
    setIsRewriting(false);
    setRewriteError('');
  }, [activeProjectId, firstLibraryClipId]);

  useEffect(() => {
    if (window.electronAPI && typeof window.electronAPI.onTranscriptionUpdate === 'function') {
      const unsubscribe = window.electronAPI.onTranscriptionUpdate((_event, data) => {
        if (data.status === 'starting') {
          setIsTranscribing(true);
          setTranscriptionStatus(data.message);
          setTranscriptSegments([]);
        } else if (data.status === 'progress') {
          setTranscriptionStatus(data.message);
        } else if (data.status === 'success') {
          setIsTranscribing(false);
          if (data.result && data.result.segments) {
            const crudos = data.result.segments;
            const compiled = crudos.map((s: any) => s.text).join(' ');
            // Se pinta lo crudo YA: la corrección tarda unos segundos y no hay razón para
            // tener la pantalla vacía mientras llega.
            setTranscriptSegments(crudos);
            setOriginalTranscriptText(compiled);
            setTranscripcionCruda({ texto: compiled, segmentos: crudos });
            setCorreccionTranscripcion(null);
            setTranscriptionStatus('Transcripción completada. Corrigiendo lo que Whisper oyó mal...');

            // ── LA CORRECCION, AQUI Y UNA SOLA VEZ ──
            // Antes esto vivía dentro de la reescritura y su resultado se tiraba, así que el
            // gancho y el director seguían leyendo lo que Whisper oyó mal. Ahora se corrige
            // aquí y lo corregido es lo que se guarda. Si falla, se queda lo crudo y el
            // proyecto sigue: la transcripción nunca se pierde por esto.
            // Se apunta en que proyecto empezo: la correccion tarda unos segundos y, si en ese
            // rato se abre otro proyecto, su resultado NO puede caer encima del otro.
            const proyectoAlCorregir = activeProjectPathRef.current;
            void (async () => {
              try {
                const r = await window.electronAPI.corregirTranscripcion({ segmentos: crudos });
                if (activeProjectPathRef.current !== proyectoAlCorregir) return;
                if (r && r.success && r.aplicada && r.segmentos && r.segmentos.length && r.texto) {
                  setTranscriptSegments(r.segmentos as any);
                  setOriginalTranscriptText(r.texto);
                  setCorreccionTranscripcion({ aplicada: true, cambios: r.cambios ?? 0 });
                  setTranscriptionStatus('Transcripción completada y corregida.');
                  pushMilestone('Transcripción corregida', {
                    transcriptionStatus: 'Transcripción completada y corregida.',
                    transcriptSegments: r.segmentos,
                    originalTranscriptText: r.texto
                  });
                } else {
                  setCorreccionTranscripcion({ aplicada: false, cambios: 0,
                    motivo: (r && (r.motivo || r.error)) || 'sin respuesta' });
                  setTranscriptionStatus('Transcripción completada con éxito.');
                  pushMilestone('Transcripción lista', {
                    transcriptionStatus: 'Transcripción completada con éxito.',
                    transcriptSegments: crudos,
                    originalTranscriptText: compiled
                  });
                }
              } catch (e: any) {
                if (activeProjectPathRef.current !== proyectoAlCorregir) return;
                setCorreccionTranscripcion({ aplicada: false, cambios: 0,
                  motivo: e?.message || 'la corrección no respondió' });
                setTranscriptionStatus('Transcripción completada con éxito.');
                pushMilestone('Transcripción lista', {
                  transcriptionStatus: 'Transcripción completada con éxito.',
                  transcriptSegments: crudos,
                  originalTranscriptText: compiled
                });
              }
            })();
          } else {
            setTranscriptionStatus('Transcripción completada con éxito.');
          }
        } else if (data.status === 'error') {
          setIsTranscribing(false);
          setTranscriptionStatus(`Error: ${data.error}`);
        }
      });
      return () => unsubscribe();
    }
  }, []);

  // Master Audio initialization and volume/mute sync
  useEffect(() => {
    const voiceClip = timelineVideoClips.find(c => c.type === 'audio');
    if (voiceClip && voiceClip.url) {
      if (!audioRef.current) {
        audioRef.current = new Audio(voiceClip.url);
        audioRef.current.addEventListener('ended', () => {
          setIsPlaying(false);
          if (videoRef.current) videoRef.current.pause();
        });
      } else if (audioRef.current.src !== voiceClip.url) {
        audioRef.current.src = voiceClip.url;
      }
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    }
  }, [timelineVideoClips]);

  // Synchronize HTML5 video and audio play state when isPlaying changes (Corrección 1)
  useEffect(() => {
    const video = videoRef.current;
    const audio = audioRef.current;
    
    if (isPlaying) {
      const currentT = currentTimeRef.current;
      if (audio) {
        audio.currentTime = currentT;
        audio.play().catch(e => console.error("Audio play error:", e));
      }
      
      const idx = Math.max(0, sortedVideoClips.findIndex((_, i) => {
        const next = sortedVideoClips[i + 1];
        return !next || currentT < next.startSeconds;
      }));
      loadClip(idx, true);
    } else {
      if (audio) {
        audio.pause();
      }
      if (video) {
        video.pause();
      }
    }
  }, [isPlaying, loadClip, sortedVideoClips]);

  // Sync volume, mute, and speed of video & audio elements
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = isVideoTrackMuted ? 0 : videoTrackVolume * volume;
      videoRef.current.muted = isMuted;
    }
  }, [volume, isMuted, isVideoTrackMuted, videoTrackVolume, activeVideoUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isAudioTrackMuted ? 0 : audioTrackVolume * volume;
      audioRef.current.muted = isMuted;
    }
  }, [volume, isMuted, isAudioTrackMuted, audioTrackVolume]);

  useEffect(() => {
    if (videoRef.current) {
      // La voz va a la velocidad elegida; el vídeo, además, a la del clip (ver `escalaClipActivo`).
      videoRef.current.playbackRate = playbackRate * escalaClipActivo;
    }
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, activeVideoUrl, escalaClipActivo]);



  const refreshProjectsList = async () => {
    try {
      if (window.electronAPI && window.electronAPI.listProjects) {
        const res = await window.electronAPI.listProjects();
        if (res && res.success && res.projects) {
          setProjectsList(res.projects);
        }
      }
    } catch (e) {
      console.error('Error refreshing projects list:', e);
    }
  };

  // Load project list on startup
  useEffect(() => {
    refreshProjectsList();
  }, []);

  // CapCut-style debounced auto-save (triggers 2 seconds after any changes)
  useEffect(() => {
    if (!hasLoaded.current) return;

    setIsDirty(true);
    const timer = setTimeout(() => {
      handleSaveProjectDirectly();
    }, 2000);

    return () => clearTimeout(timer);
  }, [clips, timelineVideoClips, timelineVersions, activeVersionId, transcriptionStatus, transcriptSegments, newAudioSegments, transcripcionCruda, correccionTranscripcion, activeProjectId, activeProjectName, aiScript, originalTranscriptText, libraryWidth, toolsWidth, timelineHeight, voiceModel, voiceSpeaker, voiceSpeed, voiceStability, generatedVoices, timelineWeights, localMixState, graphicsPercent, detectiveInstrucciones, directorProviderId, directorModelId, verificadorFotosId, visualsEstilo, aspectRatio, formatSelectionConfirmed, exportResolution, exportFormat, exportQuality, assignedTransitions, transitionDuration, selectedTransitions, transitionsPercent, motionEstilo, activeCrop, zoom, panOffset, isMirrored, subtitulos, musica, capas]);

  // UN solo sitio construye lo que se guarda. Estaba copiado en TRES (guardar al cerrar,
  // guardar, y guardar como), y por eso cada funcion nueva nacia sin persistencia en dos de
  // los tres caminos aunque alguien se acordara del primero.
  const construirEstadoAGuardar = () => ({
    projectPath: activeProjectPath,
    id: activeProjectId,
    name: activeProjectName,
    clips: clips.map(c => ({
      id: c.id, name: c.name, duration: c.duration, durationSeconds: c.durationSeconds,
      type: c.type, path: c.path, size: c.size,
      url: c.type === 'audio' ? c.url : undefined
    })),
    timelineVideoClips, timelineVersions, activeVersionId,
    transcriptionStatus, transcriptSegments, newAudioSegments,
    aiScript, originalTranscriptText,
    // `transcriptSegments` y `originalTranscriptText` son ya los CORREGIDOS. La cruda viaja al
    // lado para poder volver atrás y para poder comparar las dos en un proyecto viejo.
    transcripcionCruda, correccionTranscripcion,
    libraryWidth, toolsWidth, timelineHeight,
    voiceModel, voiceSpeaker, voiceSpeed, voiceStability,
    // SIN LA PUERTA DE `enabled`. Esa casilla era del panel duplicado: con ella sin marcar,
    // `sourceMix` viajaba undefined y los porcentajes NO gobernaban nada. Ahora la mezcla se
    // envia siempre, derivada de los deslizadores que el usuario ve.
    localMixState, sourceMix: mezclaDeFuentes,
    localMixScenes: localMixState.scenes || [],
    generatedVoices, graphicsPercent, detectiveInstrucciones, timelineWeights, transitionsPercent, directorProviderId, directorModelId,
    // El estilo de Motion. Va en las DOS listas de dependencias del guardado: sin eso, cambiarlo
    // no disparaba el autoguardado (lo que le pasó a `selectedTransitions` en 97 proyectos).
    motionEstilo,
    // El estilo de Visuales. Lo lee el orquestador de project-state.json. Tambien en las DOS listas.
    visualsEstilo,
    // La musica de la pista a2 (09-11-2026). Tambien en las DOS listas de dependencias.
    musica,
    // Los videos de encima (09-11-2026). Tambien en las DOS listas de dependencias.
    capas,
    // Lo leen el orquestador de visuales y `verificadorParaStock` directamente de project-state.json.
    verificadorFotosId,

    // ─── Lo que decide COMO sale el video exportado ───
    // aspectRatio es el mas peligroso de los siete: NO aparece en el modal de exportacion,
    // asi que un proyecto vertical reabria en horizontal y se exportaba mal sin que nada lo
    // dijera. Ademas entra en generate-timeline-assets y generate-perfect-sync, donde los
    // clips se cortan y escalan al formato equivocado, y eso SI queda escrito en disco.
    aspectRatio,
    formatSelectionConfirmed,
    exportResolution, exportFormat, exportQuality,
    // `selectedTransitions` ES UN AJUSTE DEL USUARIO Y NO SE GUARDABA. Medido sobre los
    // 97 proyectos del disco: la clave no existia en NINGUNO. Quien apagaba treinta de las
    // treinta y ocho se las encontraba todas encendidas al reabrir, y no habia forma de
    // saber por que. Las otras tres del bloque si viajaban desde siempre.
    assignedTransitions, transitionDuration, selectedTransitions,
    // El pan se guarda como FRACCION, no en pixeles: en crudo significaria otra cosa con la
    // ventana a otro tamano. Es la misma forma que ya consume el export.
    ajustesVideo: construirAjustesVideo(),
    pantallaDividida,
    // Los subtitulos (estilo, colores y posicion en % del cuadro). Va tambien en las DOS listas
    // de dependencias de abajo: es justo el olvido que dejo `selectedTransitions` sin guardar.
    subtitulos,
  })

  // Save-on-close handler
  useEffect(() => {
    if (window.electronAPI && typeof window.electronAPI.onSaveBeforeClose === 'function') {
      const unsubscribe = window.electronAPI.onSaveBeforeClose(async () => {
        const stateToSave = construirEstadoAGuardar();
        
        try {
          await window.electronAPI.saveProjectState(stateToSave);
        } catch (e) {
          console.error('Error saving on close:', e);
        }
        window.electronAPI.readyToClose();
      });
      return () => unsubscribe();
    }
  }, [clips, timelineVideoClips, timelineVersions, activeVersionId, transcriptionStatus, transcriptSegments, newAudioSegments, transcripcionCruda, correccionTranscripcion, aiScript, originalTranscriptText, libraryWidth, toolsWidth, timelineHeight, voiceModel, voiceSpeaker, voiceSpeed, voiceStability, generatedVoices, graphicsPercent, detectiveInstrucciones, activeProjectId, activeProjectName, timelineWeights, localMixState, directorProviderId, directorModelId, verificadorFotosId, visualsEstilo, aspectRatio, formatSelectionConfirmed, exportResolution, exportFormat, exportQuality, assignedTransitions, transitionDuration, selectedTransitions, transitionsPercent, motionEstilo, activeCrop, zoom, panOffset, isMirrored, subtitulos, musica, capas]);

  const handleSaveProjectDirectly = async (): Promise<boolean> => {
    setSaveStatus('saving');
    try {
      const stateToSave = construirEstadoAGuardar();

      const res = await window.electronAPI.saveProjectState(stateToSave);
      if (res && res.success) {
        setSaveStatus('saved');
        setIsDirty(false);
        setTimeout(() => setSaveStatus('idle'), 2500);
        return true;
      } else {
        setSaveStatus('error');
        setTimeout(() => setSaveStatus('idle'), 4000);
        return false;
      }
    } catch (e) {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 4000);
      return false;
    }
  };

  const handleSaveProjectAs = async () => {
    setSaveStatus('saving');
    try {
      const stateToSave = construirEstadoAGuardar();

      const res = await window.electronAPI.saveProjectAs(stateToSave);
      if (res && res.success) {
        setSaveStatus('saved');
        setIsDirty(false);
        setTimeout(() => setSaveStatus('idle'), 2500);
      } else {
        setSaveStatus('error');
        setTimeout(() => setSaveStatus('idle'), 4000);
      }
    } catch (e) {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 4000);
    }
  };

  const handleLoadProject = async (projectPath: string) => {
    try {
      const res = await window.electronAPI.loadProject({ projectPath });
      if (res && res.success && res.data) {
        const loadedData = res.data;
        
        // La url se DERIVA del path al cargar. El guardado descarta la url de los clips de
        // video, asi que al reabrir se quedaban sin nada que reproducir aunque el fichero
        // siguiera en su sitio.
        const restoredClips = (loadedData.clips || []).map((c: any) => ({
          ...c,
          url: c.url || (c.path ? rutaAUrl(c.path) : undefined)
        }));

        setClips(restoredClips);
        const restoredVersions = loadedData.timelineVersions || [
          {
            id: 'v-original',
            name: 'Timeline Original',
            timestamp: Date.now(),
            timelineVideoClips: loadedData.timelineVideoClips || []
          }
        ];
        const restoredActiveId = loadedData.activeVersionId || restoredVersions[0]?.id || 'v-original';
        setTimelineVersions(restoredVersions);
        setActiveVersionId(restoredActiveId);

        const activeVersion = restoredVersions.find((v: any) => v.id === restoredActiveId);
        const clipsDelTimeline = activeVersion ? activeVersion.timelineVideoClips : (loadedData.timelineVideoClips || []);
        setTimelineVideoClips(clipsDelTimeline);

        // El preview arranca vacio si nadie fija activeVideoUrl: el <video> lleva
        // display:none mientras sea null, asi que al reabrir un proyecto no se veia NADA
        // hasta mover el cursor. No era un fotograma que faltara — medido, el <video>
        // pinta con cualquier preload — sino que el elemento no estaba en pantalla.
        // Se apunta al primer clip por tiempo, que es lo que corresponde al cursor en 0.
        const primerVideo = (clipsDelTimeline || [])
          .filter((c: any) => c.type === 'video' && (c.url || c.path))
          .sort((a: any, b: any) => (a.startSeconds || 0) - (b.startSeconds || 0))[0];
        setActiveVideoUrl(primerVideo ? (primerVideo.url || rutaAUrl(primerVideo.path)) : null);
        setTranscriptionStatus(loadedData.transcriptionStatus || '');
        setTranscriptSegments(loadedData.transcriptSegments || []);
        setNewAudioSegments(loadedData.newAudioSegments || []);
        setAiScript(loadedData.aiScript || '');
        const rawProvider = loadedData.directorProviderId === 'deepseek' ? DEFAULT_DIRECTOR_PROVIDER : loadedData.directorProviderId;
        const directorPrefs = normalizeDirectorPreference(rawProvider, loadedData.directorProviderId === 'deepseek' ? '' : loadedData.directorModelId);
        setDirectorProviderId(directorPrefs.providerId); setDirectorModelId(directorPrefs.modelId);
        // Un proyecto de antes del interruptor no trae el campo: se queda con DeepSeek, que es lo
        // que venia haciendo, asi que reabrirlo no cambia nada de lo suyo.
        setVerificadorFotosId(normalizarVerificadorFotos(loadedData.verificadorFotosId));
        const loadedOriginalText = loadedData.originalTranscriptText || (loadedData.transcriptSegments || []).map((s: any) => s.text).join(' ') || '';
        setOriginalTranscriptText(loadedOriginalText);
        setTranscripcionCruda(loadedData.transcripcionCruda || null);
        // Un proyecto guardado A MEDIA correccion (se cerro en esos segundos) traeria version
        // cruda y ningun veredicto, y se quedaria «corrigiendo» para siempre con Reescribir
        // bloqueado. Se le da el veredicto que tuvo: no llego a terminar.
        setCorreccionTranscripcion(loadedData.correccionTranscripcion ||
          (loadedData.transcripcionCruda ? { aplicada: false, cambios: 0, motivo: 'la corrección no llegó a terminar' } : null));
        if (loadedData.libraryWidth) setLibraryWidth(loadedData.libraryWidth);
        if (loadedData.toolsWidth) setToolsWidth(loadedData.toolsWidth);
        if (loadedData.timelineHeight) setTimelineHeight(loadedData.timelineHeight);
        if (loadedData.voiceModel) setVoiceModel(loadedData.voiceModel);
        if (loadedData.voiceSpeaker) setVoiceSpeaker(loadedData.voiceSpeaker);
        if (loadedData.voiceSpeed !== undefined) setVoiceSpeed(loadedData.voiceSpeed);
        if (loadedData.voiceStability !== undefined) setVoiceStability(loadedData.voiceStability);
        setGeneratedVoices(loadedData.generatedVoices || []);
        setLocalMixState(loadedData.localMixState || emptyLocalMix());
        // Los proyectos guardados antes de Visuales traen TRES pesos. Se completa con 0, que
        // es "Visuales apagado": el proyecto se reabre comportandose igual que cuando se guardo.
        if (loadedData.timelineWeights !== undefined) setTimelineWeights(conVisuales(loadedData.timelineWeights));

        // ─── Lo que decide COMO sale el video exportado ───
        // Solo se restaura lo que VENGA: un proyecto guardado antes de esto no trae estos
        // campos, y machacar con undefined lo dejaria peor que con el valor por defecto.
        if (loadedData.aspectRatio) setAspectRatio(loadedData.aspectRatio);
        const loadedFormatKnown = ['horizontal', 'vertical', 'square'].includes(loadedData.aspectRatio);
        setFormatSelectionConfirmed(loadedData.formatSelectionConfirmed === undefined ? loadedFormatKnown : !!loadedData.formatSelectionConfirmed);
        if (loadedData.exportResolution) setExportResolution(loadedData.exportResolution);
        if (loadedData.exportFormat) setExportFormat(loadedData.exportFormat);
        if (loadedData.exportQuality) setExportQuality(loadedData.exportQuality);
        if (loadedData.assignedTransitions) setAssignedTransitions(loadedData.assignedTransitions);
        if (loadedData.transitionDuration !== undefined) setTransitionDuration(loadedData.transitionDuration);
        // Un proyecto anterior a este campo llega sin el: se queda con las 38 de siempre.
        if (Array.isArray(loadedData.selectedTransitions)) setSelectedTransitions(loadedData.selectedTransitions);
        // Sin el campo (proyecto anterior al selector), objetos: se monta como siempre.
        setMotionEstilo(loadedData.motionEstilo === 'mapa' ? 'mapa' : 'objetos');
        // Sin el campo (proyecto anterior al selector), plantillas: los visuales salen como siempre.
        setVisualsEstilo(loadedData.visualsEstilo === 'tablero' ? 'tablero' : 'plantillas');
        setMusica(musicaValida(loadedData.musica));
        setCapas(capasValidas(loadedData.capas));
        setTransitionsPercent(loadedData.transitionsPercent == null || loadedData.transitionsPercent < 0 ? 0 : loadedData.transitionsPercent);
        const aj = loadedData.ajustesVideo;
        if (aj) {
          setActiveCrop(aj.crop ?? null);
          setZoom(aj.zoom ?? 1);
          setIsMirrored(!!aj.isMirrored);
          setPanFraccionPendiente({ x: aj.panXFrac ?? 0, y: aj.panYFrac ?? 0 });
        }
        // Los subtitulos son de cada proyecto. Un proyecto viejo no trae la clave y entra con
        // los valores por defecto (apagados): no cambia nada de lo que ya funcionaba.
        // Un proyecto guardado antes del mando de tamaño no trae el campo: se queda al 100 %, como se veía.
        setSubtitulos({ ...CONFIG_SUBTITULOS_POR_DEFECTO, ...(loadedData.subtitulos ? { tamano: 100, ...loadedData.subtitulos } : {}) });
        setPantallaDividida(
          loadedData.pantallaDividida && typeof loadedData.pantallaDividida === 'object'
            ? { activo: false, tituloArriba: '', subtituloArriba: '', espejo: false, ...loadedData.pantallaDividida }
            : { activo: false, tituloArriba: '', subtituloArriba: '', espejo: false },
        );
        setGraphicsPercent(!GRAFICOS_VISIBLES || loadedData.graphicsPercent == null || loadedData.graphicsPercent < 0 ? 0 : loadedData.graphicsPercent);
        setDetectiveInstrucciones(typeof loadedData.detectiveInstrucciones === 'string' ? loadedData.detectiveInstrucciones : '');
        setEditandoElementoId(null);
        setBorradorElemento(null);
        
        setActiveProjectPath(projectPath);
        setActiveProjectId(loadedData.id || null);
        setActiveProjectName(loadedData.name || 'Proyecto Sin Nombre');

        const loadedMilestone: MilestoneState = {
          label: 'Proyecto cargado',
          clips: restoredClips,
          timelineVideoClips: activeVersion ? activeVersion.timelineVideoClips : (loadedData.timelineVideoClips || []),
          transcriptionStatus: loadedData.transcriptionStatus || '',
          transcriptSegments: loadedData.transcriptSegments || [],
          newAudioSegments: loadedData.newAudioSegments || [],
          aiScript: loadedData.aiScript || '',
          originalTranscriptText: loadedOriginalText,
          generatedVoices: loadedData.generatedVoices || [],
          graphicsPercent: loadedData.graphicsPercent == null || loadedData.graphicsPercent < 0 ? 0 : loadedData.graphicsPercent,
          capas: capasValidas(loadedData.capas)
        };
        // Los refs, a la vez: un paso que llegue antes de pintar no puede caer en la lista del proyecto anterior.
        milestoneHistoryRef.current = [loadedMilestone];
        milestoneIndexRef.current = 0;
        setMilestoneHistory([loadedMilestone]);
        setMilestoneIndex(0);
        setIsDirty(false);
        
        // Refresh bank clips for temp folders
        await loadClipsForCategory('originales');
        await loadClipsForCategory('ia');

        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2500);

        setTimeout(() => {
          hasLoaded.current = true;
          void ofrecerSeguirRef.current(projectPath); // «¿Seguir donde se quedó?»
        }, 1000);
      } else {
        alert('Error al cargar proyecto: ' + (res?.error || 'Desconocido'));
      }
    } catch (err: any) {
      console.error('Failed to load project:', err);
      alert('Excepción al cargar proyecto: ' + err.message);
    }
  };

  // Devuelve si se creó: «Crear IA» lo necesita para no seguir sobre el proyecto anterior.
  // Los demás que la llaman ignoran el valor, así que para ellos no cambia nada.
  const handleCreateProject = async (name: string): Promise<boolean> => {
    try {
      const res = await window.electronAPI.createProject({ name });
      if (res && res.success && res.data) {
        // Marca que la carga aún no terminó para evitar pantalla azul
        hasLoaded.current = false;
        const loadedData = res.data;
        
        setClips([]);
        const initialVersion = {
          id: 'v-original',
          name: 'Timeline Original',
          timestamp: Date.now(),
          timelineVideoClips: []
        };
        setTimelineVersions([initialVersion]);
        setActiveVersionId('v-original');
        setTimelineVideoClips([]);
        setTranscriptionStatus('');
        setTranscriptSegments([]);
        setAiScript('');
        setOriginalTranscriptText('');
        setTranscripcionCruda(null);
        setCorreccionTranscripcion(null);
        setGeneratedVoices([]);
        // EL ENCUADRE ES DE CADA PROYECTO. Sin esto, el recorte y el zoom del proyecto anterior
        // pasaban al nuevo y el autoguardado los guardaba dentro: MEDIDO el 05-11-2026, el mismo
        // recorte (21,9 % arriba, zoom 1,3) aparecio en cuatro proyectos seguidos, se aplico sin
        // querer a los clips del video de la pareja y bloqueo la exportacion de uno sin clips propios.
        setActiveCrop(null);
        setZoom(1);
        setPanOffset({ x: 0, y: 0 });
        setIsMirrored(false);
        setSubtitulos(CONFIG_SUBTITULOS_POR_DEFECTO);
        setTimelineWeights([30, 70, 0]);
        // Un proyecto NUEVO empieza en auto: el mapa solo entra donde la voz nombra sitios.
        setMotionEstilo('auto');
        setMusica(null);
        setCapas([]);
        setLocalMixState(emptyLocalMix());
        setTransitionsPercent(0);
        setNewAudioSegments([]);
        setGraphicsPercent(0);
        setDetectiveInstrucciones('');
        setEditandoElementoId(null);
        setBorradorElemento(null);
        setDirectorProviderId(DEFAULT_DIRECTOR_PROVIDER); setDirectorModelId(DEFAULT_DIRECTOR_MODEL);
        setAspectRatio('horizontal'); setFormatSelectionConfirmed(false);

        setActiveProjectPath(res.projectPath || null);
        setActiveProjectId(loadedData.id || null);
        setActiveProjectName(name);

        const initialMilestone: MilestoneState = {
          label: 'Proyecto vacío',
          clips: [],
          timelineVideoClips: [],
          transcriptionStatus: '',
          transcriptSegments: [],
          aiScript: '',
          originalTranscriptText: '',
          generatedVoices: [],
          graphicsPercent: 0,
          capas: []
        };
        milestoneHistoryRef.current = [initialMilestone];
        milestoneIndexRef.current = 0;
        setMilestoneHistory([initialMilestone]);
        setMilestoneIndex(0);
        setIsDirty(false);
        
        setBankClips({
          originales: [],
          stock: [],
          ia: [],
          veo3: []
        });

        console.log('Project created successfully:', res.projectPath);
        setShowNewProjectModal(false);
        setNewProjectName('');
        
        setTimeout(() => {
          hasLoaded.current = true;
        }, 1000);
        return true;
      } else {
        alert('Error al crear proyecto: ' + (res?.error || 'Desconocido'));
        return false;
      }
    } catch (err: any) {
      console.error('Failed to create project:', err);
      alert('Excepción al crear proyecto: ' + err.message);
      return false;
    }
  };

  const handleCloseProject = async () => {
    try {
      if (hasLoaded.current) {
        await handleSaveProjectDirectly();
      }
      if (window.electronAPI && window.electronAPI.closeProject) {
        await window.electronAPI.closeProject();
      }
      hasLoaded.current = false;
      setActiveProjectPath(null);
      setFormatSelectionConfirmed(false);
      setActiveProjectId(null);
      setActiveProjectName(null);
      setClips([]);
      setTimelineVersions([]);
      setActiveVersionId('');
      setTimelineVideoClips([]);
      setTranscriptionStatus('');
      setTranscriptSegments([]);
      setNewAudioSegments([]);
      setAiScript('');
      setOriginalTranscriptText('');
      setTranscripcionCruda(null);
      setCorreccionTranscripcion(null);
      setGeneratedVoices([]);
      // EL ENCUADRE ES DE CADA PROYECTO. Sin esto, el recorte y el zoom del proyecto anterior
      // pasaban al nuevo y el autoguardado los guardaba dentro: MEDIDO el 05-11-2026, el mismo
      // recorte (21,9 % arriba, zoom 1,3) aparecio en cuatro proyectos seguidos, se aplico sin
      // querer a los clips del video de la pareja y bloqueo la exportacion de uno sin clips propios.
      setActiveCrop(null);
      setZoom(1);
      setPanOffset({ x: 0, y: 0 });
      setIsMirrored(false);
      setSubtitulos(CONFIG_SUBTITULOS_POR_DEFECTO);
      setDetectiveInstrucciones('');
      setEditandoElementoId(null);
      setBorradorElemento(null);

      refreshProjectsList();
    } catch (err: any) {
      console.error('Failed to close project:', err);
    }
  };

  const handleDeleteProject = async (projectPath: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('¿Estás seguro de que deseas eliminar este proyecto de forma permanente?')) return;
    try {
      const res = await window.electronAPI.deleteProject({ projectPath });
      if (res && res.success) {
        if (activeProjectPath === projectPath) {
          handleCloseProject();
        } else {
          refreshProjectsList();
        }
      } else {
        alert('Error al eliminar proyecto: ' + (res?.error || 'Desconocido'));
      }
    } catch (err: any) {
      console.error('Failed to delete project:', err);
    }
  };

  const handleClearGlobalStockCache = async () => {
    if (!confirm('¿Estás seguro de que deseas borrar la caché global de videos de stock de Pexels? Los videos se volverán a descargar cuando sean requeridos.')) return;
    try {
      const res = await window.electronAPI.clearGlobalStockCache();
      if (res && res.success) {
        alert('Caché global de stock eliminada con éxito.');
      } else {
        alert('Error al borrar caché de stock: ' + (res?.error || 'Desconocido'));
      }
    } catch (err: any) {
      console.error('Failed to clear global stock cache:', err);
    }
  };

  const handleDeleteAllProjects = async () => {
    if (!confirm('¿Estás seguro de que deseas eliminar TODOS los proyectos de forma permanente? Esta acción no se puede deshacer.')) return;
    if (!confirm('¿De verdad quieres borrar absolutamente todos los proyectos y sus archivos del disco?')) return;
    try {
      const res = await window.electronAPI.deleteAllProjects();
      const borrados = (res as any)?.borrados ?? 0;

      // El estado se limpia tambien cuando el borrado es PARCIAL: lo que si se elimino ya
      // no existe, y dejar la UI apuntando a un proyecto borrado es peor que vaciarla.
      setClips([]);
      setTimelineVideoClips([]);
      setTimelineVersions([]);
      setActiveProjectPath(null);
      setActiveProjectId(null);
      setActiveProjectName(null);
      refreshProjectsList();

      if (res && res.success) {
        // Un 0 con exito TAMBIEN hay que decirlo: sin este aviso el boton parecia no hacer
        // nada y el usuario no podia distinguirlo de un fallo.
        alert(borrados > 0
          ? `${borrados} proyecto(s) eliminados.`
          : 'No habia ningun proyecto que eliminar.');
      } else {
        alert(res?.error || 'Error desconocido al eliminar los proyectos.');
      }
    } catch (err: any) {
      // Si el handler revienta, el usuario TIENE que enterarse. Antes esto solo iba a la
      // consola y el boton se quedaba mudo: ni borraba ni avisaba.
      console.error('Failed to delete all projects:', err);
      refreshProjectsList();
      alert('No se pudo completar el borrado: ' + (err?.message || err));
    }
  };

  const handleOpenProject = async () => {
    try {
      const res = await window.electronAPI.openProject();
      if (res && res.success && res.projectPath && res.data) {
        const loadedData = res.data;
        // La url se DERIVA del path al cargar. El guardado descarta la url de los clips de
        // video, asi que al reabrir se quedaban sin nada que reproducir aunque el fichero
        // siguiera en su sitio.
        const restoredClips = (loadedData.clips || []).map((c: any) => ({
          ...c,
          url: c.url || (c.path ? rutaAUrl(c.path) : undefined)
        }));

        setClips(restoredClips);
        const restoredVersions = loadedData.timelineVersions || [
          {
            id: 'v-original',
            name: 'Timeline Original',
            timestamp: Date.now(),
            timelineVideoClips: loadedData.timelineVideoClips || []
          }
        ];
        const restoredActiveId = loadedData.activeVersionId || restoredVersions[0]?.id || 'v-original';
        setTimelineVersions(restoredVersions);
        setActiveVersionId(restoredActiveId);

        const activeVersion = restoredVersions.find((v: any) => v.id === restoredActiveId);
        const clipsDelTimeline = activeVersion ? activeVersion.timelineVideoClips : (loadedData.timelineVideoClips || []);
        setTimelineVideoClips(clipsDelTimeline);

        // El preview arranca vacio si nadie fija activeVideoUrl: el <video> lleva
        // display:none mientras sea null, asi que al reabrir un proyecto no se veia NADA
        // hasta mover el cursor. No era un fotograma que faltara — medido, el <video>
        // pinta con cualquier preload — sino que el elemento no estaba en pantalla.
        // Se apunta al primer clip por tiempo, que es lo que corresponde al cursor en 0.
        const primerVideo = (clipsDelTimeline || [])
          .filter((c: any) => c.type === 'video' && (c.url || c.path))
          .sort((a: any, b: any) => (a.startSeconds || 0) - (b.startSeconds || 0))[0];
        setActiveVideoUrl(primerVideo ? (primerVideo.url || rutaAUrl(primerVideo.path)) : null);
        setTranscriptionStatus(loadedData.transcriptionStatus || '');
        setTranscriptSegments(loadedData.transcriptSegments || []);
        setNewAudioSegments(loadedData.newAudioSegments || []);
        setAiScript(loadedData.aiScript || '');
        const rawProvider = loadedData.directorProviderId === 'deepseek' ? DEFAULT_DIRECTOR_PROVIDER : loadedData.directorProviderId;
        const directorPrefs = normalizeDirectorPreference(rawProvider, loadedData.directorProviderId === 'deepseek' ? '' : loadedData.directorModelId);
        setDirectorProviderId(directorPrefs.providerId); setDirectorModelId(directorPrefs.modelId);
        // Un proyecto de antes del interruptor no trae el campo: se queda con DeepSeek, que es lo
        // que venia haciendo, asi que reabrirlo no cambia nada de lo suyo.
        setVerificadorFotosId(normalizarVerificadorFotos(loadedData.verificadorFotosId));
        const loadedOriginalText = loadedData.originalTranscriptText || (loadedData.transcriptSegments || []).map((s: any) => s.text).join(' ') || '';
        setOriginalTranscriptText(loadedOriginalText);
        setTranscripcionCruda(loadedData.transcripcionCruda || null);
        // Un proyecto guardado A MEDIA correccion (se cerro en esos segundos) traeria version
        // cruda y ningun veredicto, y se quedaria «corrigiendo» para siempre con Reescribir
        // bloqueado. Se le da el veredicto que tuvo: no llego a terminar.
        setCorreccionTranscripcion(loadedData.correccionTranscripcion ||
          (loadedData.transcripcionCruda ? { aplicada: false, cambios: 0, motivo: 'la corrección no llegó a terminar' } : null));
        if (loadedData.libraryWidth) setLibraryWidth(loadedData.libraryWidth);
        if (loadedData.toolsWidth) setToolsWidth(loadedData.toolsWidth);
        if (loadedData.timelineHeight) setTimelineHeight(loadedData.timelineHeight);
        if (loadedData.voiceModel) setVoiceModel(loadedData.voiceModel);
        if (loadedData.voiceSpeaker) setVoiceSpeaker(loadedData.voiceSpeaker);
        if (loadedData.voiceSpeed !== undefined) setVoiceSpeed(loadedData.voiceSpeed);
        if (loadedData.voiceStability !== undefined) setVoiceStability(loadedData.voiceStability);
        setGeneratedVoices(loadedData.generatedVoices || []);
        setLocalMixState(loadedData.localMixState || emptyLocalMix());
        // Los proyectos guardados antes de Visuales traen TRES pesos. Se completa con 0, que
        // es "Visuales apagado": el proyecto se reabre comportandose igual que cuando se guardo.
        if (loadedData.timelineWeights !== undefined) setTimelineWeights(conVisuales(loadedData.timelineWeights));

        // ─── Lo que decide COMO sale el video exportado ───
        // Solo se restaura lo que VENGA: un proyecto guardado antes de esto no trae estos
        // campos, y machacar con undefined lo dejaria peor que con el valor por defecto.
        if (loadedData.aspectRatio) setAspectRatio(loadedData.aspectRatio);
        const loadedFormatKnown = ['horizontal', 'vertical', 'square'].includes(loadedData.aspectRatio);
        setFormatSelectionConfirmed(loadedData.formatSelectionConfirmed === undefined ? loadedFormatKnown : !!loadedData.formatSelectionConfirmed);
        if (loadedData.exportResolution) setExportResolution(loadedData.exportResolution);
        if (loadedData.exportFormat) setExportFormat(loadedData.exportFormat);
        if (loadedData.exportQuality) setExportQuality(loadedData.exportQuality);
        if (loadedData.assignedTransitions) setAssignedTransitions(loadedData.assignedTransitions);
        if (loadedData.transitionDuration !== undefined) setTransitionDuration(loadedData.transitionDuration);
        // Un proyecto anterior a este campo llega sin el: se queda con las 38 de siempre.
        if (Array.isArray(loadedData.selectedTransitions)) setSelectedTransitions(loadedData.selectedTransitions);
        // Sin el campo (proyecto anterior al selector), objetos: se monta como siempre.
        setMotionEstilo(loadedData.motionEstilo === 'mapa' ? 'mapa' : 'objetos');
        // Sin el campo (proyecto anterior al selector), plantillas: los visuales salen como siempre.
        setVisualsEstilo(loadedData.visualsEstilo === 'tablero' ? 'tablero' : 'plantillas');
        setMusica(musicaValida(loadedData.musica));
        setCapas(capasValidas(loadedData.capas));
        setTransitionsPercent(loadedData.transitionsPercent == null || loadedData.transitionsPercent < 0 ? 0 : loadedData.transitionsPercent);
        const aj = loadedData.ajustesVideo;
        if (aj) {
          setActiveCrop(aj.crop ?? null);
          setZoom(aj.zoom ?? 1);
          setIsMirrored(!!aj.isMirrored);
          setPanFraccionPendiente({ x: aj.panXFrac ?? 0, y: aj.panYFrac ?? 0 });
        }
        // Los subtitulos son de cada proyecto. Un proyecto viejo no trae la clave y entra con
        // los valores por defecto (apagados): no cambia nada de lo que ya funcionaba.
        // Un proyecto guardado antes del mando de tamaño no trae el campo: se queda al 100 %, como se veía.
        setSubtitulos({ ...CONFIG_SUBTITULOS_POR_DEFECTO, ...(loadedData.subtitulos ? { tamano: 100, ...loadedData.subtitulos } : {}) });
        setPantallaDividida(
          loadedData.pantallaDividida && typeof loadedData.pantallaDividida === 'object'
            ? { activo: false, tituloArriba: '', subtituloArriba: '', espejo: false, ...loadedData.pantallaDividida }
            : { activo: false, tituloArriba: '', subtituloArriba: '', espejo: false },
        );
        setGraphicsPercent(!GRAFICOS_VISIBLES || loadedData.graphicsPercent == null || loadedData.graphicsPercent < 0 ? 0 : loadedData.graphicsPercent);
        setDetectiveInstrucciones(typeof loadedData.detectiveInstrucciones === 'string' ? loadedData.detectiveInstrucciones : '');
        setEditandoElementoId(null);
        setBorradorElemento(null);
        
        setActiveProjectPath(res.projectPath);
        setActiveProjectId(loadedData.id || null);
        setActiveProjectName(loadedData.name || 'Proyecto Sin Nombre');
        
        // Refresh bank clips for temp folders
        await loadClipsForCategory('originales');
        await loadClipsForCategory('ia');

        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2500);

        const abierto = res.projectPath;
        setTimeout(() => {
          hasLoaded.current = true;
          void ofrecerSeguirRef.current(abierto); // «¿Seguir donde se quedó?»
        }, 1000);
      }
    } catch (err: any) {
      console.error('Failed to open project:', err);
    }
  };

  const handleNewProject = () => {
    handleCloseProject().then(() => {
      setShowNewProjectModal(true);
    });
  };

  const handleTranscribeClick = () => {
    setSelectedTool('subtitles'); // Switch active tool in panel
  };

  const handleRewriteClick = async () => {
    if (!originalTranscriptText.trim()) return
    setIsRewriting(true)
    setRewriteError('')
    setRewriteInfo(null)
    
    try {
      // EL VIDEO DE ORIGEN YA FUNCIONO: su arranque viaja con la peticion.
      // `transcriptSegments` ya trae cada frase con su inicio, asi que el gancho real sale de
      // ahi sin pedir nada nuevo. Se cogen frases ENTERAS de los primeros 15 s: media frase no
      // es un gancho.
      // `transcriptSegments` ya son los CORREGIDOS: se corrigen al terminar Whisper y
      // sustituyen a los crudos. Así que el gancho sale ya bueno de aquí, y por eso se le dice
      // al backend que no vuelva a pagar la corrección.
      const ganchoOriginal = ganchoDeSegmentos(transcriptSegments, 15)
      // INVESTIGACIÓN BREVE (John, 20-11-2026): unos 30-40 s para que los paralelos, las fechas y quién gana
      // salgan de datos comprobados. MEDIDO sin ella: el guionista inventó «febrero de dos mil veintidós» para algo
      // de 2026 y un cargo que Cheney no tenía. Si falla, el guion se escribe como antes, solo con la transcripción.
      let dosier: any = undefined
      setRewriteFase('Investigando…')
      const ri = await window.electronAPI.investigarTema({ tema: originalTranscriptText, projectPath: activeProjectPath || undefined,
        minutos: minutosGuion ?? null, breve: true }).catch((e: any) => ({ success: false, error: e?.message } as any))
      if (ri && ri.success && ri.dosier && ri.dosier.datos.length) {
        dosier = ri.dosier
        setRewriteFase('Eligiendo…')
        const re = await window.electronAPI.elegirDatos({ tema: originalTranscriptText, dosier, minutos: minutosGuion ?? null }).catch(() => null)
        if (re && re.success && re.eleccion) dosier = { ...dosier, eleccion: re.eleccion }
      } else console.warn('[reescribir] sin investigación:', ri && ri.error)
      setRewriteFase('Escribiendo…')
      const res = await window.electronAPI.rewriteTranscript({
        dosier,
        text: originalTranscriptText,
        minutos: minutosGuion ?? undefined,
        ganchoOriginal,
        // Con una voz clonada, el guion se escribe con las reglas medidas contra ESA voz.
        vozClonada: selectedVoiceId.startsWith('omnivoice:'),
        // Solo si el cuadro y los segmentos dicen lo mismo: un texto pegado o cambiado
        // despues no esta corregido, y entonces la reescritura lo corrige por su cuenta.
        yaCorregida: correccionTranscripcion?.aplicada === true &&
          originalTranscriptText.replace(/\s+/g, ' ').trim() === textoDeSegmentos(transcriptSegments),
      })
      if (res && res.success && res.data) {
        setAiScript(res.data)
        pushMilestone('Guión reescrito', { aiScript: res.data })
        setRewriteInfo({
          correccion: !!(res as any).correccion?.aplicada,
          arreglos: (res as any).revision?.aplicados || []
        })
      } else {
        setRewriteError(res.error || 'Error al conectar con la API de DeepSeek.')
      }
    } catch (err: any) {
      setRewriteError(err.message || 'Error inesperado al solicitar reescritura.')
    } finally {
      setIsRewriting(false)
      setRewriteFase('')
    }
  }

  // ── PULIR EL GUION PARA LA VOZ ──
  // La voz obedece la puntuacion: coma = pausa corta, punto = media, punto y aparte =
  // LARGA. Un guion en un solo bloque se locuta de carrerilla por muy bien escrito que
  // este. Esto lo arregla, con los articulos, las concordancias y las cifras y siglas.
  const [isPuliendo, setIsPuliendo] = useState<boolean>(false);
  const handlePulirGuion = async () => {
    if (!aiScript.trim() || isPuliendo) return;
    setIsPuliendo(true);
    setRewriteError('');
    try {
      const res = await window.electronAPI.pulirGuion({ guion: aiScript });
      if (res && res.success && res.data) {
        setAiScript(res.data);
        pushMilestone('Guión pulido para voz', { aiScript: res.data });
        const r = res.resumen;
        if (r) {
          setRewriteError('');
          console.log(`[pulido] párrafos ${r.parrafosAntes}→${r.parrafosDespues}, ` +
            `comas ${r.comasAntes}→${r.comasDespues}`);
        }
      } else {
        setRewriteError(res?.error || 'No se pudo pulir el guion.');
      }
    } catch (e: any) {
      setRewriteError(e?.message || 'No se pudo pulir el guion.');
    } finally {
      setIsPuliendo(false);
    }
  };

  const handleCopyScript = () => {
    navigator.clipboard.writeText(aiScript)
    setIsCopied(true)
    setTimeout(() => setIsCopied(false), 2050)
  }

  const loadClipsForCategory = async (category: string) => {
    try {
      const res = await window.electronAPI.loadBankClips({ category });
      if (res && res.success && res.clips) {
        setBankClips(prev => ({
          ...prev,
          [category]: res.clips || []
        }));
      }
    } catch (e) {
      console.error(`Error al cargar clips para la categoría ${category}:`, e);
    }
  };

  useEffect(() => {
    if (libraryTab !== 'Principal') {
      loadClipsForCategory(libraryTab.toLowerCase());
    }
  }, [libraryTab]);

  const handleCutClipsClick = async () => {
    const firstVideoInLibrary = clips.find(c => c.type === 'video' || c.type === 'audio') || clips[0];
    if (!firstVideoInLibrary) return;
    setIsCuttingClips(true);
    setCuttingClipsError('');
    try {
      const res = await window.electronAPI.cutVideoClips({
        videoPath: firstVideoInLibrary.path,
        timestamps: transcriptSegments.map((s: any) => s.start),
        aspectRatio: aspectRatio
      });
      if (res && res.success && res.clips) {
        setBankClips(prev => ({
          ...prev,
          originales: res.clips || []
        }));
        setLibraryTab('Originales');
      } else {
        setCuttingClipsError(res?.error || 'Error al cortar el video en clips.');
      }
    } catch (err: any) {
      setCuttingClipsError(err.message || 'Excepción al realizar el corte del video.');
    } finally {
      setIsCuttingClips(false);
    }
  };

  const handleExportClick = async () => {
    if (timelineVideoClips.length === 0) {
      alert('No hay clips en el Timeline para exportar. Agrega clips primero.');
      return;
    }
    
    // ── LAS TRANSICIONES HUERFANAS SE DESCARTABAN EN SILENCIO ──
    // Una transicion se guarda como `idClipA->idClipB`. Si el montaje se rehace, los ids
    // cambian y esa pareja ya no existe: el export la tira y lo escribe en su registro, que
    // el usuario no ve. MEDIDO en un export real: 5 de 38 se perdieron asi y el video salio
    // con 33. Aqui se cuentan ANTES de empezar, con el mismo criterio que usa el export.
    const paresVivos = new Set<string>();
    {
      const enOrden = timelineVideoClips
        .filter(c => c.type !== 'audio' && c.type !== 'graphic')
        .sort((a2, b2) => a2.startSeconds - b2.startSeconds);
      for (let i = 0; i < enOrden.length - 1; i++) {
        paresVivos.add(enOrden[i].id + '->' + enOrden[i + 1].id);
      }
    }
    const asignadas = Object.keys(assignedTransitions);
    const huerfanas = asignadas.filter(k => !paresVivos.has(k));
    if (huerfanas.length > 0) {
      const sigue = window.confirm(
        huerfanas.length + ' de ' + asignadas.length + ' transiciones ya no encajan con ' +
        'el montaje actual y no se van a aplicar.' +
        '\n\nPasa cuando el montaje se rehace despues de asignarlas.' +
        ' Puedes cancelar y volver a crearlas.' +
        '\n\n¿Exportar de todas formas?');
      if (!sigue) return;
    }
    setIsExporting(true);
    setShowExportModal(false);
    
    try {
      console.log('Exportando timeline con aspecto:', aspectRatio, 'res:', exportResolution, 'fmt:', exportFormat, 'calidad:', exportQuality);
      const res = await window.electronAPI.exportVideo({
        projectPath: activeProjectPath || undefined,
        clips: timelineVideoClips,
        aspectRatio: aspectRatio,
        resolution: exportResolution,
        format: exportFormat,
        quality: exportQuality,
        assignedTransitions: assignedTransitions,
        transitionDuration: transitionDuration,
        ajustesVideo: construirAjustesVideo(),
    pantallaDividida,
        // Los subtitulos se mandan desde aqui y no se leen del project-state: el autoguardado
        // tarda 2 s, y exportar justo despues de mover el bloque grabaria la posicion vieja.
        subtitulos,
        segmentosVoz: newAudioSegments,
        segmentosOriginal: transcriptSegments,
        // La pista de musica (a2). null = sin musica, y el export sale como siempre.
        musica,
        // Efectos y cama (interruptor «Sonidos» de la pista a2). Apagado = el export sale como siempre.
        sonidos: sonidosExport,
        // Los videos de encima (pistas v2, v3...). Vacio = el export sale como siempre.
        capas
      });
      
      if (res && res.success && res.filePath) {
        alert(`¡Video exportado con éxito en:\n${res.filePath}`);
      } else {
        const errorMsg = res?.error || 'Error al exportar el video.';
        alert(`Error al exportar: ${errorMsg}`);
      }
    } catch (err: any) {
      const errorMsg = err.message || 'Excepción al exportar el video.';
      alert(`Error al exportar: ${errorMsg}`);
    } finally {
      setIsExporting(false);
    }
  };

  // El montaje del render ACTUAL, para lanzarlo desde «¿Seguir donde se quedó?» con el proyecto recién abierto.
  const handleLocalMixBuildRef = React.useRef<() => Promise<void>>(async () => {});
  /** `opciones.cierre`: con «Vídeos cortos», el texto del cierre, que se monta con su propio reparto. */
  const handleLocalMixBuild = async (opciones?: { cierre?: string }) => {
    const project = activeProjectPathRef.current;
    if (!project || isGeneratingAssets) return;
    setIsGeneratingAssets(true);
    setGenerationError('');
    try {
      if (!await handleSaveProjectDirectly()) throw new Error('No se pudo guardar el proyecto antes del montaje.');
      let directionError = '';
      // ── EL DIRECTOR TAMBIÉN CORRE CUANDO SOLO HAY STOCK ──────────────────────────────────
      //
      // El stock busca con las consultas que escribe el director, pero esto solo entraba si la
      // mezcla pedía Visuales. Con stock 100 / visuales 0 no arrancaba nadie: `prepareStock`
      // esperaba ocho minutos unas consultas que no iban a llegar y el montaje terminaba con
      // "Faltan 49,533 segundos de recursos compatibles". MEDIDO en un proyecto real, y escrito
      // tres veces en el registro: "stock omitido: no hay escenas con consultas del director".
      if (mezclaDeFuentes.visuals > 0 || mezclaDeFuentes.stock > 0 || mezclaDeFuentes.motion > 0) {
        // VISUALES EXIGE CHATGPT Y NO ACEPTA SUSTITUTO (`orchestrator.ts:87`), pero el selector
        // arranca en DeepSeek (`DEFAULT_DIRECTOR_PROVIDER`). Resultado: el primer intento de
        // cada proyecto nuevo fallaba con CHATGPT_REQUIRED hasta que el usuario cambiaba el
        // desplegable a mano, y la tirada se perdia entera. Le paso a quien escribe esto la
        // primera vez que condujo la aplicacion.
        //
        // Si la mezcla pide Visuales se usa ChatGPT sin preguntar. El modelo sale del que el
        // usuario tenga elegido; si tiene seleccionado DeepSeek se manda vacio, y el canal
        // responde CHATGPT_MODEL_REQUIRED, que es un mensaje claro y accionable.
        // Claude SÍ se respeta cuando está elegido: es el otro director admitido por Visuales, y
        // tiene su propio modelo. Con DeepSeek se sigue forzando ChatGPT, que es la regla de arriba.
        // Claude y Gemini SÍ se respetan cuando están elegidos: son los otros directores admitidos
        // por Visuales y cada uno trae su modelo. Con DeepSeek se sigue forzando ChatGPT.
        // Antigravity también se respeta: dirige con la suscripción de John, por el programa agy.
        const porClave = directorProviderId === 'anthropic' || directorProviderId === 'gemini' || directorProviderId === 'antigravity' || directorProviderId === 'nvidia';
        const modeloVisuales = porClave || directorProviderId === 'chatgpt' ? directorModelId : '';
        // ── EL STOCK ARRANCA A LA VEZ, NO DESPUÉS ──────────────────────────────────────────
        //
        // El stock solo necesita las consultas del director, que se guardan nada más validarlas
        // (los primeros 30 s a 3 min). Lo demás -- buscar planos, mirarlos, descargar y recortar --
        // no depende de los visuales para nada, y son minutos. Esperarlos era tiempo regalado.
        //
        // `prepareStock` espera por su cuenta a que las consultas existan, así que puede lanzarse
        // ya. Si falla, la mezcla sigue: el stock es un complemento, no un requisito.
        const stockEnMarcha = mezclaDeFuentes.stock > 0
          ? window.electronAPI.prepareStock({ projectPath: project, mix: mezclaDeFuentes })
              .catch((e: any) => ({ success: false, error: String(e?.message || e) }))
          : null;
        // Sin Visuales en la mezcla, el director dirige y PARA: lo único que hace falta son sus
        // consultas. Elegir plantilla y renderizar clips que nadie va a usar costaría minutos y
        // varias llamadas al modelo para tirarlo todo después.
        const soloConsultas = mezclaDeFuentes.visuals === 0;
        const direction = await window.electronAPI.runVisualsAutomatic({
          providerId: porClave ? directorProviderId : 'chatgpt', modelId: modeloVisuales, soloConsultas });
        if (activeProjectPathRef.current !== project) return;
        if (!direction.success) {
          directionError = direction.error
            || (soloConsultas ? 'El director no dejó consultas para el stock.' : 'Selección Visuales pendiente.');
          // El stock estaria esperando unas consultas que ya no van a llegar: se le corta la
          // espera en vez de dejarle agotar su tope (que cubre los 20 min del director).
          if (stockEnMarcha) void window.electronAPI.abandonStockWait({ projectPath: project }).catch(() => {});
        }
        // ── MOTION IA ARRANCA DESPUÉS DEL DIRECTOR, NO A LA VEZ ───────────────────────────
        //
        // El stock sólo necesita las CONSULTAS, que se guardan pronto. Motion necesita el ACTA
        // entera -- titular, rótulos, pie y elementos esenciales de cada escena --, y eso no
        // existe hasta que el director termina. Lanzarlo antes sería esperar con la carpeta
        // vacía, que es como el director de Gemini se quedó cinco minutos colgado.
        const motionEnMarcha = mezclaDeFuentes.motion > 0 && direction.success
          // `direction.projectPath` ES LA CARPETA DEL ACTA, no la del proyecto: el director
          // escribe cada pasada en `visuals-library/test-projects/direccion-...` y devuelve esa
          // ruta. Sin pasarla, Motion buscaba el acta en la carpeta del proyecto y no la
          // encontraba nunca.
          ? window.electronAPI.prepareMotion({ projectPath: project, mix: mezclaDeFuentes,
              actaDir: direction.projectPath, motionEstilo })
              .catch((e: any) => ({ success: false, error: String(e?.message || e) }))
          : null;
        // Se espera AQUÍ, antes de mezclar: el montaje necesita los clips de stock ya puestos.
        if (stockEnMarcha) {
          const s = await stockEnMarcha;
          if (!s.success) directionError = [directionError, 'Stock: ' + (s.error || 'no se pudo preparar')].filter(Boolean).join(' ');
        }
        if (motionEnMarcha) {
          const m = await motionEnMarcha;
          if (!m.success) directionError = [directionError, 'Motion: ' + (m.error || 'no se pudo preparar')].filter(Boolean).join(' ');
        }
      }
      const result = await window.electronAPI.buildLocalMix({ projectPath: project, mix: mezclaDeFuentes, cierre: opciones?.cierre || undefined });
      if (activeProjectPathRef.current !== project) return;
      const next = { ...localMixState, plan: result.plan, manifestPath: result.manifestPath };
      setLocalMixState(next);

      // ── RESCATE AUTOMÁTICO SI SOLO FALTARON UNAS POCAS ESCENAS ──
      // Si `buildLocalMix` canceló por pocos segundos pendientes (ej. 5 de 63 escenas donde DeepSeek
      // rechazó el stock), NO tiramos a la basura los 50+ clips verificados que `prepareStock` ya guardó:
      // armamos el timeline completo intercalando el clip original (con offset exacto al milisegundo)
      // y el stock verificado, para que enseguida corran IA Fotos (en v1), Detective y Transiciones.
      let clipsMontaje: TimelineClip[] | null = result.success && result.clips ? result.clips : null;
      let exitoMontaje = Boolean(clipsMontaje && clipsMontaje.length > 0);
      if (!exitoMontaje && newAudioSegments.length > 0) {
        try {
          const estadoDisco = await window.electronAPI.loadProjectState();
          const clipsDisco: any[] = Array.isArray(estadoDisco?.data?.timelineVideoClips)
            ? estadoDisco.data.timelineVideoClips
            : [];
          const stockDisco: TimelineClip[] = clipsDisco.filter(
            (c: any) => c && c.category === 'stock' && c.path && Number(c.durationSeconds) > 0,
          );
          const origV1 =
            timelineVideoClips.find((c) => c.type === 'video' && c.category === 'original' && c.path) ||
            clipsDisco.find((c: any) => c && c.type === 'video' && c.category === 'original' && c.path);

          if (stockDisco.length >= 3) {
            const origIni = origV1 ? Number(origV1.startSeconds) || 0 : -1;
            const origFin = origV1 ? origIni + (Number(origV1.durationSeconds) || 0) : -1;
            const segsEnOrig: number[] = [];
            if (origV1 && origFin > origIni) {
              newAudioSegments.forEach((seg, idx) => {
                const centro = (Number(seg.start) + Number(seg.end)) / 2;
                if (centro >= origIni && centro <= origFin) segsEnOrig.push(idx);
              });
            }
            const pctOrig = Math.max(0, Math.min(80, Number(mezclaDeFuentes.original) || 0));
            const cantOrig = Math.round((segsEnOrig.length * pctOrig) / 100);
            const elegidosOrig = new Set<number>();
            if (cantOrig > 0 && segsEnOrig.length > 0) {
              for (let k = 0; k < cantOrig; k++) {
                const pos = Math.min(segsEnOrig.length - 1, Math.floor((k * segsEnOrig.length) / cantOrig));
                elegidosOrig.add(segsEnOrig[pos]);
              }
            }

            let cursorPool = 0;
            let ultimaRuta = '';
            const rescatados: TimelineClip[] = [];
            for (let i = 0; i < newAudioSegments.length; i++) {
              const seg = newAudioSegments[i];
              const ini = Math.round(Number(seg.start) * 1000) / 1000;
              const dur = Math.max(0.2, Math.round((Number(seg.end) - Number(seg.start)) * 1000) / 1000);
              if (origV1 && elegidosOrig.has(i)) {
                const offsetExacto = Math.max(0, Math.round((ini - origIni) * 1000) / 1000);
                rescatados.push({
                  id: `rescate-orig-${i}-${Date.now()}`,
                  name: origV1.name || 'Original',
                  startSeconds: ini,
                  durationSeconds: dur,
                  type: 'video',
                  category: 'original',
                  path: origV1.path,
                  url: origV1.url || rutaAUrl(origV1.path),
                  segmentStartOffset: offsetExacto,
                  text: String(seg.text || ''),
                });
                ultimaRuta = String(origV1.path).toLowerCase();
                continue;
              }
              const exacto = stockDisco.find((c) => Math.abs(Number(c.startSeconds) - ini) < 0.35);
              let elegido = exacto && String(exacto.path).toLowerCase() !== ultimaRuta ? exacto : undefined;
              if (!elegido) {
                for (let t = 0; t < stockDisco.length; t++) {
                  const cand = stockDisco[(cursorPool + t) % stockDisco.length];
                  if (String(cand.path).toLowerCase() !== ultimaRuta) {
                    elegido = cand;
                    cursorPool = (cursorPool + t + 1) % stockDisco.length;
                    break;
                  }
                }
              }
              if (!elegido) elegido = stockDisco[cursorPool++ % stockDisco.length];
              rescatados.push({
                ...elegido,
                id: `rescate-stock-${i}-${Date.now()}`,
                startSeconds: ini,
                durationSeconds: dur,
                type: 'video',
                category: 'stock',
                url: elegido.url || rutaAUrl(elegido.path || ''),
                segmentStartOffset: 0,
                text: String(seg.text || ''),
              });
              ultimaRuta = String(elegido.path || '').toLowerCase();
            }
            if (rescatados.length > 0) {
              clipsMontaje = rescatados;
              exitoMontaje = true;
            }
          }
        } catch { /* si falla la lectura, se respeta el error original */ }
      }

      // Si ya había elementos Detective corregidos por John en la pista y la barra sigue > 0, se conservan
      // para que volver a construir no borre sus ediciones. Si no había, y Detective % > 0, se generan ahora.
      const graficosPrevios = graphicsPercent > 0
        ? timelineVideoClips.filter(c => c.type === 'graphic' && (c.graphicData as any)?.editadoPorJohn)
        : [];
      let nextTimeline = exitoMontaje && clipsMontaje
        ? [...clipsMontaje, ...timelineVideoClips.filter(c => c.type === 'audio'), ...graficosPrevios]
        : timelineVideoClips;
      let versions = timelineVersions;
      let versionId = activeVersionId;
      if (exitoMontaje && clipsMontaje) {
        versionId = 'local-mix-' + (result.plan?.id || Date.now());
        versions = [...timelineVersions, { id: versionId, name: 'Mezcla local', timestamp: Date.now(), timelineVideoClips: nextTimeline }];
        setTimelineVersions(versions);
        setActiveVersionId(versionId);
        setTimelineVideoClips(nextTimeline);
      }
      // ── LAS TRANSICIONES SE REPARTEN AL CONSTRUIR ──
      // Antes este boton no las repartia: solo lo hacia el camino viejo de «IA». Con 50 % o
      // 100 % elegido, el video salia sin ninguna, y las que hubiera quedaban huerfanas porque
      // el montaje crea clips nuevos. Ahora se reparten sobre los clips recien construidos; y
      // con 0 % se vacian, para no arrastrar parejas que ya no existen.
      const transicionesNuevas = exitoMontaje && clipsMontaje
        ? repartirTransiciones(nextTimeline, transitionsPercent, selectedTransitions)
        : assignedTransitions;
      if (exitoMontaje && clipsMontaje) setAssignedTransitions(transicionesNuevas);
      const saved = await window.electronAPI.saveProjectState({ ...construirEstadoAGuardar(),
        localMixState: next, timelineVideoClips: nextTimeline, timelineVersions: versions, activeVersionId: versionId,
        assignedTransitions: transicionesNuevas });
      if (!saved.success) throw new Error(saved.error || 'No se pudo guardar el plan.');

      // ── DETECTIVE GRÁFICOS AL CONSTRUIR MONTAJE (Fase 4) ──
      // Cuando la barra Detective % > 0, se generan y colocan automáticamente encima del montaje recién guardado,
      // salvo que ya tengamos la lista editada por John (que se conserva arriba).
      let detectiveError = '';
      if (exitoMontaje && clipsMontaje && graphicsPercent > 0 && graficosPrevios.length === 0) {
        setDetectiveGraficosOcupado('Detective: eligiendo y dibujando elementos…');
        const quitarDet = window.electronAPI.onDetectiveGraficosProgreso?.(m => {
          setDetectiveGraficosOcupado(m);
          setVisualsProgress({ stage: 'rendering', message: '🕵️ ' + m });
        });
        try {
          const dgRes = await window.electronAPI.detectiveGraficosPreparar({
            projectPath: project,
            pct: graphicsPercent,
            instrucciones: detectiveInstrucciones.trim() || undefined,
          });
          if (activeProjectPathRef.current !== project) {
            // John cambió de proyecto mientras Detective dibujaba: NO se pierde; se guarda en el proyecto donde se pidió.
            if (dgRes && dgRes.success && dgRes.manifiesto) {
              try {
                await window.electronAPI.detectiveGraficosGuardarEnProyecto({
                  projectPath: project,
                  versionId,
                  clips: elementosAClips(dgRes.manifiesto.elementos || []),
                });
              } catch (e) { /* si falla, los elementos siguen en su carpeta; se pueden regenerar */ }
            }
            return;
          }
          if (dgRes && dgRes.success && dgRes.manifiesto) {
            setDetectiveGraficos(dgRes.manifiesto);
            if (Array.isArray(dgRes.catalogo)) setCatalogoDetective(dgRes.catalogo);
            const clipsDet = elementosAClips(dgRes.manifiesto.elementos || []);
            nextTimeline = [...nextTimeline.filter(c => c.type !== 'graphic'), ...clipsDet];
            versions = versions.map(v => v.id === versionId ? { ...v, timelineVideoClips: nextTimeline } : v);
            setTimelineVersions(versions);
            setTimelineVideoClips(nextTimeline);
            await window.electronAPI.saveProjectState({
              ...construirEstadoAGuardar(),
              localMixState: next,
              timelineVideoClips: nextTimeline,
              timelineVersions: versions,
              activeVersionId: versionId,
              assignedTransitions: transicionesNuevas,
            });
          } else if (dgRes && (dgRes.error || dgRes.motivo)) {
            detectiveError = 'Detective: ' + (dgRes.error || dgRes.motivo);
          }
        } catch (dgErr: any) {
          detectiveError = 'Detective: ' + (dgErr?.message || String(dgErr));
        } finally {
          quitarDet?.();
          setDetectiveGraficosOcupado('');
        }
      }
      if (exitoMontaje && clipsMontaje) {
        // EL MONTAJE ES UN PASO DE DESHACER (incluyendo los elementos Detective si se generaron).
        pushMilestone('Montaje construido', { timelineVideoClips: nextTimeline });
      }
      // IMÁGENES IA REALISTAS AUTOMÁTICAS (Web/Brave -> NVIDIA FLUX.1-schnell) si el deslizador IA % > 0
      if (exitoMontaje && clipsMontaje && iaImagesPercentRef.current > 0) {
        timelineClipsRef.current = nextTimeline;
        await generarImagenesIaAhora(nextTimeline);
      }
      // SONIDOS EN PREVIEW: regenerar pista de efectos sincronizada al terminar el montaje
      if (exitoMontaje && clipsMontaje && sonidosExport) {
        void refrescarPreviewSonidos(nextTimeline, transicionesNuevas);
      }
      // INTRO PERSONALIZADO AUTOMÁTICO (si John dejó instrucciones o clips/imágenes antes de crear/montar)
      let introError = '';
      const instIntro = introInstruccionesRef.current.trim();
      const adjIntro = introAdjuntosRef.current;
      if (exitoMontaje && clipsMontaje && (instIntro || adjIntro.length > 0)) {
        try {
          setVisualsProgress({ stage: 'rendering', message: '✦ Editor IA construyendo tu intro personalizado…' });
          const ordenIntro = instIntro
            ? `${instIntro}\n(Aplica esto SOLO al intro / tramo pedido sin alterar el resto del vídeo ni mover la voz.)`
            : 'Analiza los clips/imágenes adjuntos y úsalos de la mejor forma posible para crear un intro impactante en los primeros 6 segundos, respetando el tiempo exacto sin mover la voz.';
          const clipsFrescos = nextTimeline
            .filter((c) => c.type !== 'audio' && c.type !== 'graphic' && Number(c.durationSeconds) > 0)
            .sort((a, b) => a.startSeconds - b.startSeconds);
          const durFresca = clipsFrescos.reduce((m, c) => Math.max(m, c.startSeconds + c.durationSeconds), 0);
          const resIntro = await window.electronAPI.editorIaEjecutar({
            projectPath: project,
            instruccion: ordenIntro,
            adjuntos: adjIntro,
            providerId: directorProviderId,
            modelId: directorModelId,
            estadoVivo: {
              duracionTotal: durFresca,
              aspectRatio: aspectRatio === 'vertical' ? '9:16' : '16:9',
              clips: clipsFrescos.map((c) => ({
                id: c.id, name: c.name, startSeconds: c.startSeconds, durationSeconds: c.durationSeconds,
                category: c.category, text: c.text,
              })),
              capas: capasRef.current.map((ca) => ({
                id: ca.id, nombre: ca.nombre, pista: ca.pista, inicio: ca.inicio, duracion: ca.duracion,
              })),
              weights: [...timelineWeights],
              motionEstilo,
              graphicsPercent,
              transitionsPercent,
              subtitulos: {
                activo: subtitulos.activo, estiloId: subtitulos.estiloId, tamano: subtitulos.tamano, y: subtitulos.y,
              },
            },
          });
          if (activeProjectPathRef.current !== project) return;
          if (resIntro?.success && Array.isArray(resIntro.acciones) && resIntro.acciones.length > 0) {
            timelineClipsRef.current = nextTimeline;
            await ejecutarAccionesEditorIA(resIntro.acciones);
          } else if (resIntro && !resIntro.success && resIntro.error) {
            introError = 'Intro IA: ' + resIntro.error;
          }
        } catch (errIntro: any) {
          introError = 'Intro IA: ' + (errIntro?.message || String(errIntro));
        }
      }
      setGenerationError([directionError, exitoMontaje ? '' : result.error, detectiveError, introError].filter(Boolean).join(' '));
    } catch (error: any) { setGenerationError(error.message); }
    finally { setIsGeneratingAssets(false); }
  };
  handleLocalMixBuildRef.current = handleLocalMixBuild;

  const handleWeightChange = (index: number, newValue: number) => {
    if (isGeneratingAssets) return;
    // Todas las 5 fuentes vivas (Original, Stock, IA Fotos, Visuales, Motion) se reparten hasta sumar 100 %.
    // EL RESTO SE REPARTE EN PROPORCION a lo que ya tenian, en CINCO casillas (con cuatro se
    // borraba Motion), y a partes iguales si las demas estaban a cero. Lo hace `repartirPesos`
    // (shared/repartir-pesos.ts), el mismo que usa Crear IA. Antes estaba escrito aqui y
    // redondeaba cada parte por su cuenta: la ultima se llevaba lo que sobrase, que podia ser
    // NEGATIVO -- con 33/33/34/0 y Visuales a 35 dejaba Motion en -1, el panel decia "100 %" y
    // el montaje se rechazaba. Ahora ninguna parte baja de 0 y la suma es siempre 100.
    const siguiente = repartirPesos(timelineWeights, index, newValue, VIVAS);
    // Y YA ESTA: `mezclaDeFuentes` se deriva de aqui, asi que el motor de cuotas
    // -- tests/local-mix.cjs, 11 casos, incluido 100 s -> 30 Stock / 70 Visuales / 0 Original --
    // recibe estos mismos numeros sin que nadie tenga que copiarlos a otro estado.
    setTimelineWeights(siguiente);
  };

  // Lo usaba el panel de Sincronizacion Perfecta, que se quito por inalcanzable.
  const handleSyncWeightChange = (index: number, newValue: number) => {
    const updated = [...syncWeights];
    const oldValue = updated[index];
    const diff = newValue - oldValue;
    updated[index] = newValue;
    const otherIndices = [0, 1, 2].filter(i => i !== index);
    const sumOthers = otherIndices.reduce((s, i) => s + updated[i], 0);
    if (sumOthers > 0) {
      let rem = diff;
      otherIndices.forEach((i, idx) => {
        const share = Math.round((updated[i] / sumOthers) * diff);
        const toSub = idx === otherIndices.length - 1 ? rem : share;
        updated[i] = Math.max(0, updated[i] - toSub);
        rem -= toSub;
      });
    }
    const total = updated.reduce((a, b) => a + b, 0);
    if (total !== 100) {
      const adj = 100 - total;
      const adjIdx = otherIndices.find(i => updated[i] + adj >= 0) ?? otherIndices[0];
      updated[adjIdx] = Math.max(0, updated[adjIdx] + adj);
    }
    setSyncWeights(updated);
  };
  void handleSyncWeightChange;

  /**
   * Renderiza los MOV de una tanda de clips de grafico y les sella el graphicMovHash.
   *
   * Devuelve null SOLO si el proyecto cambio durante el render: entonces el llamador no debe
   * escribir el estado. En cualquier otro caso devuelve los clips —con el campo puesto, o sin
   * el los que no se hicieron—, incluido un lote cancelado.
   *
   * Vive en UNA funcion porque hay TRES sitios que construyen clips de tipo 'graphic' y los
   * tres necesitan exactamente esto: handleBuildIATimeline los crea por DOS caminos (los que
   * llegan ya hechos de FASE 2 y los de su llamada a regenerateGraphics) y
   * handleRegenerateGraphics por un tercero. Copiarlo seria el patron que ya mordio con los
   * dos botones de "Usar Audio Original" y con las dos vias de carga de proyecto, aqui con
   * tres copias.
   *
   * Se declara ANTES de los tres handlers que la usan. Como es un `const`, colocarla despues
   * funcionaria igual —las clausuras se ejecutan al pulsar, cuando el cuerpo del componente ya
   * corrio entero— pero el compilador NO comprueba la zona muerta temporal a traves de una
   * clausura, asi que un build en verde no diria nada al respecto. Ponerla arriba elimina la
   * pregunta en vez de dejarla apoyada en un razonamiento.
   */
  const renderizarYSellar = async (
    clipsDeGrafico: any[],
    aspectRatioLote: string,
    resolutionLote: string,
    proyectoAlEmpezar: string | null
  ): Promise<any[] | null> => {
    if (!clipsDeGrafico.length) return clipsDeGrafico;

    // El frontend NO sabe de pixeles: manda formato y resolucion, y dimensionesDeExport
    // traduce en el backend — el MISMO sitio que usa el export, porque el WxH entra en el
    // hash del MOV.
    const lote = await window.electronAPI.renderGraphicsBatch({
      graficos: clipsDeGrafico.map(c => ({
        graphicData: c.graphicData,
        duracion: c.durationSeconds
      })),
      aspectRatio: aspectRatioLote,
      resolution: resolutionLote
    });

    // Por el REF, no por la clausura: leer activeProjectPath aqui devolveria el valor de
    // cuando arranco el handler, y compararlo consigo mismo seria un if que nunca se cumple.
    if (activeProjectPathRef.current !== proyectoAlEmpezar) {
      console.warn('[GRAFICOS] El proyecto cambio durante la generacion: no se toca el timeline.');
      return null;
    }

    if (lote && lote.cancelado) {
      console.warn('[GRAFICOS] Lote cancelado:', lote.motivo,
        '— los clips entran igual; volver a pulsar ⟳ los completa desde la cache.');
    }

    // rutas es POSICIONAL: rutas[i] corresponde a clipsDeGrafico[i], y es null si ese grafico
    // no se hizo —fallo, o lote cancelado y quedo sin intentar—. El clip entra igual SIN el
    // campo: ni se quita ni se marca. Quitarlo dejaria al export sin nada que echar de menos
    // y romperia la COBERTURA 2; marcarlo seria una segunda fuente de verdad que habria que
    // limpiar. Se guarda el HASH y no la ruta porque el proyecto es autocontenido y una ruta
    // absoluta seria el hash con un prefijo que se queda obsoleto al mover la carpeta. No se
    // usa path.basename: `path` es de Node y en el renderer no existe.
    const rutas = (lote && lote.rutas) || [];
    return clipsDeGrafico.map((c, i) => {
      const ruta = rutas[i];
      if (!ruta) return c;
      return { ...c, graphicMovHash: ruta.replace(/\\/g, '/').split('/').pop()!.replace(/\.mov$/, '') };
    });
  };

  const buildAudio = timelineVideoClips.find(c => c.type === 'audio');
  const buildSegments = buildAudio?.name === 'Voz - Audio Original' ? transcriptSegments : newAudioSegments;
  let inputError = '';
  const buildInput = { projectPath: activeProjectPath || '', scriptText: aiScript,
    audioPath: buildAudio?.path || '', audioDuration: buildAudio?.durationSeconds || 0,
    videoPath: clips.find(c => c.type === 'video')?.path || '', weights: timelineWeights,
    aspectRatio, segments: buildSegments, originalAudio: buildAudio?.name === 'Voz - Audio Original' };
  const buildAllocation = previewAllocation(buildInput.audioDuration, buildInput.weights);
  try { validateInput(buildInput); } catch (e) { inputError = (e as Error).message; }
  const buildInputRef = React.useRef('');
  buildInputRef.current = JSON.stringify(buildInput);
  const buildDisabledReason = !activeProjectPath ? 'Abre un proyecto.' :
    !buildStateReady ? (generationError ? 'No se pudo leer el plan guardado; resuelve el error antes de continuar.' : 'Leyendo el plan guardado.') : isGeneratingAssets ? 'Hay una ejecución activa.' :
    !formatSelectionConfirmed ? 'Elige el formato del proyecto antes de crear el plan.' :
    buildSummary && !buildSummary.outputFormat ? 'El plan antiguo no tiene un formato verificable. Elige uno para crear una nueva versión.' :
    !aiScript.trim() ? 'Selecciona el guion.' : !buildAudio?.path ? 'Añade el audio principal.' :
    buildAudio.startSeconds !== 0 ? 'Coloca el audio principal al inicio del montaje.' :
    !buildSegments.length ? 'Transcribe el audio principal.' :
    timelineWeights.length !== 3 || timelineWeights[2] !== 0 ? 'Pon IA en 0 %; esta entrega trabaja con Original y Stock.' :
    timelineWeights[0] > 0 && !clips.some(c => c.type === 'video') ? 'Importa el vídeo original.' :
    !directorAvailability.ready ? directorAvailability.reason : inputError;
  const canBuild = !buildDisabledReason;
  const handleBuildIATimeline = async (mode: 'new' | 'continue' | 'plan-only' | 'scene-only' = 'new', formatOverride?: 'horizontal' | 'vertical' | 'square', targetSceneId?: string) => {
    const mayVersionFormat = mode === 'plan-only' && !!formatOverride && !!buildSummary &&
      ['Elige el formato del proyecto antes de crear el plan.',
        'El plan antiguo no tiene un formato verificable. Elige uno para crear una nueva versión.'].includes(buildDisabledReason);
    const singleSceneReview = mode === 'scene-only';
    if ((!canBuild && !mayVersionFormat) || buildBusyRef.current ||
        (singleSceneReview && (!buildSummary || !targetSceneId || buildSummary.status === 'complete'))) return;
    // Se captura al EMPEZAR y por el REF: esta funcion tarda MINUTOS —cortar clips, DeepSeek,
    // descargar stock, generar IA— y toda esa ventana es tiempo en el que el usuario puede
    // abrir otro proyecto. Leerlo de la clausura daria el valor de cuando arranco y la
    // comparacion nunca se cumpliria.
    const proyectoAlEmpezar = activeProjectPathRef.current;
    const buildFormat = formatOverride || aspectRatio;
    const inputAtStart = JSON.stringify({ ...buildInput, aspectRatio: buildFormat });
    buildInputRef.current = inputAtStart;
    const directorAtStart = { providerId: directorProviderId, modelId: directorModelId, profileId: directorProfileId };

    const voiceClip = timelineVideoClips.find(c => c.type === 'audio');
    const isUsingOriginalAudio = voiceClip?.name === 'Voz - Audio Original';
    if (!voiceClip) {
      setGenerationError('Debes agregar un audio al timeline primero.');
      return;
    }
    if (!isUsingOriginalAudio && (!newAudioSegments || newAudioSegments.length === 0)) {
      setGenerationError('Debes generar la voz primero antes de construir el timeline.');
      return;
    }
    const effectiveAudioSegments = isUsingOriginalAudio ? transcriptSegments : newAudioSegments;

    if (mode === 'plan-only' && buildSummary &&
        !window.confirm('Se creará un plan nuevo. El plan anterior se conservará en el historial y sus clips y la timeline permanecerán guardados.')) return;
    if ((mode === 'new' || mode === 'plan-only') && buildAllocation.adjustmentMessage &&
        !window.confirm(buildAllocation.adjustmentMessage)) return;

    // Guarda: la transcripcion tiene que cubrir el audio del timeline. Si no, FASE 5
    // estira el ultimo clip para tapar el hueco y esa parte sale congelada.
    // Medido: un desfase de 645s convirtio un clip de 2.5s en uno de 648s (11 minutos).
    // Umbral 10s = el MAX_CLONADO del export (main/index.ts): por debajo, el tpad absorbe
    // el hueco clonando el ultimo frame y el video sale bien; por encima ya no puede.
    // El numero no sale de holgura estadistica sino de ahi: es el punto exacto en el que el
    // pipeline deja de poder arreglarlo solo.
    // El silencio final legitimo medido en 33 proyectos va de -0.07s a 8.56s, asi que el
    // margen real es de 1.44s y NINGUNO de ellos disparaba la guarda.
    // Sin segmentos y con audio, el desfase es el audio entero: la misma condicion lo
    // bloquea sin caso aparte, solo cambia el mensaje.
    const DESFASE_MAX = 10;
    const finSegmentos = effectiveAudioSegments.length > 0
      ? Number(effectiveAudioSegments[effectiveAudioSegments.length - 1]?.end) || 0
      : 0;
    const duracionAudio = voiceClip.durationSeconds || 0;
    if (duracionAudio > 0 && (duracionAudio - finSegmentos) > DESFASE_MAX) {
      const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      setGenerationError(
        finSegmentos === 0
          ? 'No hay transcripción del audio. Transcribe primero y después construye el timeline.'
          : `La transcripción no cubre todo el audio: termina en ${mmss(finSegmentos)} y el audio dura ${mmss(duracionAudio)}. ` +
            `Vuelve a transcribir antes de construir el timeline, o la parte final del vídeo se quedará congelada.`
      );
      return;
    }

    buildBusyRef.current = true;
    const requestId = ++buildRequestRef.current;
    setIsGeneratingAssets(true);
    setGenerationError('');
    setGenerationProgress(null);

    try {
      const firstVideoInLibrary = clips.find(c => c.type === 'video');
      const checkpoint = await window.electronAPI.saveProjectState({ ...construirEstadoAGuardar(),
        aspectRatio: buildFormat, formatSelectionConfirmed: true });
      if (!checkpoint.success) throw new Error(checkpoint.error || 'No se pudieron guardar los ajustes antes de construir.');
      if (requestId !== buildRequestRef.current || inputAtStart !== buildInputRef.current) return;
      console.log('[handleBuildIATimeline] Iniciando generación de assets de Timeline IA...');
      const audioDuration = voiceClip.durationSeconds;
      const res = await window.electronAPI.generateTimelineAssets({ 
        projectPath: proyectoAlEmpezar!, requestId, mode, expectedPlanId: buildSummary?.id || null,
        expectedPlanRevision: singleSceneReview ? buildSummary?.revision : undefined,
        targetSceneId: singleSceneReview ? targetSceneId : undefined,
        audioPath: voiceClip.path!, originalAudio: isUsingOriginalAudio,
        audioStartSeconds: voiceClip.startSeconds,
        scriptText: aiScript, 
        weights: timelineWeights, 
        aspectRatio: buildFormat,
        audioDuration,
        transcriptSegments,
        videoPath: firstVideoInLibrary?.path,
        iaStyle,
        graphicsPercent: 0,
        newAudioSegments: effectiveAudioSegments,
        director: directorAtStart
      });
      
      if (requestId !== buildRequestRef.current || activeProjectPathRef.current !== proyectoAlEmpezar) return;
      if (res.summary) setBuildSummary(res.summary);
      if (inputAtStart !== buildInputRef.current) {
        setGenerationError('Los ajustes cambiaron durante la ejecución. Conservamos el plan y los archivos sin aplicar un montaje antiguo.');
        return;
      }
      if (res?.planOnly) {
        setGenerationError(res.error || '');
        return;
      }
      if (res?.sceneOnly) {
        setGenerationError(res.error || '');
        return;
      }
      if (res && res.success && res.clips) {
        console.log('[handleBuildIATimeline] Generación completada con éxito. Clips recibidos:', res.clips.length);
        
        // Refresh library bank folders so generated clips appear in their tabs
        await loadClipsForCategory('originales');
        await loadClipsForCategory('ia');
        if (requestId !== buildRequestRef.current || inputAtStart !== buildInputRef.current) return;

        const newVideoClips: any[] = [];
        const newGraphicClips: any[] = [];

         for (let i = 0; i < res.clips.length; i++) {
          const item = res.clips[i];
          const clipInfo = item.clip || item;
          if (clipInfo) {
            if (clipInfo.type === 'graphic') {
              newGraphicClips.push({
                id: clipInfo.id || `timeline-graphic-${Math.random()}`,
                name: clipInfo.name,
                startSeconds: clipInfo.startSeconds || 0,
                graphicStartRelative: clipInfo.graphicStartRelative ?? 0,
                phraseIdx: clipInfo.phraseIdx ?? -1,
                durationSeconds: clipInfo.durationSeconds || 2.0,
                type: 'graphic',
                graphicData: clipInfo.graphicData
              });
            } else {
              newVideoClips.push({
                id: clipInfo.id,
                buildPlanId: clipInfo.buildPlanId,
                name: clipInfo.name,
                startSeconds: clipInfo.startSeconds || 0,
                phraseIdx: clipInfo.phraseIdx ?? -1,
                durationSeconds: clipInfo.durationSeconds || 3,
                type: 'video',
                url: clipInfo.url,
                path: clipInfo.path,
                category: clipInfo.category || item.type,
                thumbnailUrl: clipInfo.thumbnailUrl || ''
              });
            }
          }
        }

        // CAMINO A: estos graficos llegan YA HECHOS de FASE 2 (index.ts:3603), no pasan por
        // regenerateGraphics. Traen graphicData con las seis claves y durationSeconds, asi que
        // sirven tal cual para el lote.
        const graficosSellados = await renderizarYSellar(
          newGraphicClips, aspectRatio, exportResolution, proyectoAlEmpezar);
        // null = cambio el proyecto. Aqui se aborta el build ENTERO y eso cuesta minutos de
        // clips de video que no tienen cache que los recupere — pero escribirlos en el
        // proyecto equivocado seria peor. Anotado como deuda.
        if (!graficosSellados) return;
        if (requestId !== buildRequestRef.current || inputAtStart !== buildInputRef.current) return;

        // Keep all existing audio clips completely intact and untouched!
        const existingAudioClips = timelineVideoClips.filter(c => c.type === 'audio');
        const savedVersion = timelineVersions.find(v => v.id === `v-ai-${res.summary!.id}`);
        const retainedGraphics = mode === 'continue' && buildSummary?.status === 'complete'
          ? savedVersion?.timelineVideoClips.filter(c => c.type === 'graphic') || [] : [];
        const finalTimelineClips = [...newVideoClips, ...graficosSellados, ...retainedGraphics, ...existingAudioClips];

        const nextVersionNumber = timelineVersions.filter(v => v.id.startsWith('v-ai-')).length + 1;
        const newVersionId = `v-ai-${res.summary!.id}`;
        const newVersionName = `Versión IA ${nextVersionNumber}`;
        const newVersion: TimelineVersion = {
          id: newVersionId,
          name: newVersionName,
          timestamp: Date.now(),
          timelineVideoClips: finalTimelineClips
        };

        setTimelineVersions(prev => [...prev.filter(v => v.id !== newVersionId), newVersion]);
        setActiveVersionId(newVersionId);
        setTimelineVideoClips(finalTimelineClips);
        const saved = await window.electronAPI.saveProjectState({ ...construirEstadoAGuardar(),
          timelineVideoClips: finalTimelineClips, activeVersionId: newVersionId,
          timelineVersions: [...timelineVersions.filter(v => v.id !== newVersionId), newVersion] });
        if (!saved.success) throw new Error(saved.error || 'No se pudo guardar el montaje. El plan conserva los archivos.');
        if (requestId !== buildRequestRef.current || activeProjectPathRef.current !== proyectoAlEmpezar) return;
        // FASE 2: Gráficos
        if (graphicsPercent > 0 && !(mode === 'continue' && buildSummary?.status === 'complete')) {
          setGenerationProgress({ current: 0, total: 1, paragraph: 'Generando gráficos...', type: 'Gráficos' });
          try {
            const textToUse = aiScript.trim() || originalTranscriptText.trim();
            const voiceClip = finalTimelineClips.find(c => c.type === 'audio');
            const videoClips = finalTimelineClips.filter(c => c.type !== 'audio' && c.type !== 'graphic');
            const gRes = await window.electronAPI.regenerateGraphics({
              scriptText: textToUse,
              audioPath: voiceClip?.path || '',
              clips: videoClips.map(c => ({ id: c.id, name: c.name, startSeconds: c.startSeconds, phraseIdx: (c as any).phraseIdx ?? -1 })),
              graphicsPercent,
              audioSegments: effectiveAudioSegments.length > 0 ? effectiveAudioSegments : transcriptSegments
            });
            if (gRes && gRes.success && gRes.clips) {
              const newGClips = gRes.clips
                .filter((c: any) => c.graphicData)
                .map((c: any) => {
                  const matchV = finalTimelineClips.find((tc: any) => tc.id === c.id || tc.name === c.name);
                  return {
                    id: `timeline-graphic-${Math.random()}`,
                    name: `Gráfico: ${c.graphicData.label || c.graphicData.type}`,
                    startSeconds: c.graphicAbsoluteStart ?? (matchV?.startSeconds || 0),
                    durationSeconds: c.graphicDuration ?? Math.min(2.0, matchV?.durationSeconds || 2.0),
                    phraseIdx: c.phraseIdx ?? -1,
                    type: 'graphic' as const,
                    graphicData: c.graphicData
                  };
                });
              // CAMINO B. Si devuelve null NO se aborta: el timeline de video ya se escribio
              // arriba y es valido, asi que solo se deja de añadir los graficos.
              const sellados = await renderizarYSellar(
                newGClips, aspectRatio, exportResolution, proyectoAlEmpezar);
              if (sellados && requestId === buildRequestRef.current) setTimelineVideoClips(prev => [...prev, ...sellados]);
            }
          } catch (gErr) {
            console.error('Error generando gráficos:', gErr);
          }
        }

        // FASE 3: Transiciones
        if (requestId !== buildRequestRef.current || activeProjectPathRef.current !== proyectoAlEmpezar) return;
        if (transitionsPercent > 0 && selectedTransitions.length > 0 && !(mode === 'continue' && buildSummary?.status === 'complete')) {
          setGenerationProgress({ current: 0, total: 1, paragraph: 'Asignando transiciones...', type: 'Transiciones' });
          const videoOnly = finalTimelineClips
            .filter(c => c.type !== 'audio' && c.type !== 'graphic')
            .sort((a, b) => a.startSeconds - b.startSeconds);
          const totalCortes = videoOnly.length - 1;
          const cortesConTransicion = Math.round((transitionsPercent / 100) * totalCortes);
          const fisherYates = (arr: string[]) => {
            const a = [...arr];
            for (let i = a.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [a[i], a[j]] = [a[j], a[i]];
            }
            return a;
          };
          let queue = fisherYates(selectedTransitions);
          let lastPicked = '';
          const pickNext = () => {
            if (queue.length === 0) {
              queue = fisherYates(selectedTransitions);
              if (queue[0] === lastPicked && queue.length > 1) {
                const swapIdx = Math.floor(Math.random() * (queue.length - 1)) + 1;
                [queue[0], queue[swapIdx]] = [queue[swapIdx], queue[0]];
              }
            }
            lastPicked = queue.shift()!;
            return lastPicked;
          };
          const newAssigned: Record<string, string> = {};
          // Reparto uniforme: la transicion n cae en el corte (n+0.5)*total/cantidad,
          // asi quedan repartidas de punta a punta y no amontonadas al principio.
          for (let n = 0; n < cortesConTransicion; n++) {
            const i = Math.min(totalCortes - 1, Math.floor(((n + 0.5) * totalCortes) / cortesConTransicion));
            const key = videoOnly[i].id + '->' + videoOnly[i + 1].id;
            newAssigned[key] = pickNext();
          }
          setAssignedTransitions(newAssigned);
        }
        // UN SOLO PASO: aquí había además un `pushHistory` con el MISMO timeline, y deshacer
        // necesitaba dos Ctrl+Z para moverse (el primero "no hacía nada").
        pushMilestone('Timeline construido', {
          timelineVideoClips: finalTimelineClips
        });
      } else {
        const errorMsg = res?.error || 'Error al generar los clips de la IA.';
        setGenerationError(errorMsg);
        console.error('Error en Timeline IA:', errorMsg);
      }
    } catch (err: any) {
      if (requestId !== buildRequestRef.current || activeProjectPathRef.current !== proyectoAlEmpezar) return;
      const errorMsg = err.message || 'Excepción al generar assets.';
      setGenerationError(errorMsg);
      console.error('Excepción en Timeline IA:', errorMsg);
    } finally {
      if (requestId === buildRequestRef.current) {
        buildBusyRef.current = false; setIsGeneratingAssets(false); setGenerationProgress(null);
        setDirectorRefreshVersion(version => version + 1);
      }
    }
  };

  const handleChooseOutputFormat = (next: 'horizontal' | 'vertical' | 'square') => {
    setShowFormatDropdown(false);
    if (buildSummary && !buildSummary.outputFormat) {
      if (!window.confirm('El formato del plan antiguo no puede determinarse con seguridad. Su plan y medios se conservarán. Crearás una versión nueva en ' +
          (next === 'vertical' ? '9:16' : next === 'horizontal' ? '16:9' : '1:1') + '. ¿Continuar?')) return;
      setAspectRatio(next); setFormatSelectionConfirmed(true);
      window.setTimeout(() => { void handleBuildIATimeline('plan-only', next); }, 0);
      return;
    }
    if (next === aspectRatio && formatSelectionConfirmed) return;
    if (buildSummary && buildSummary.outputFormat && next !== aspectRatio) {
      if (!window.confirm('El formato queda fijado en cada plan. Crear una nueva versión conservará el plan anterior y sus medios. ¿Crear ahora una versión en ' +
          (next === 'vertical' ? '9:16' : next === 'horizontal' ? '16:9' : '1:1') + '?')) return;
      setAspectRatio(next); setFormatSelectionConfirmed(true);
      window.setTimeout(() => { void handleBuildIATimeline('plan-only', next); }, 0);
      return;
    }
    setAspectRatio(next); setFormatSelectionConfirmed(true);
  };

  const handleClearGraphics = () => {
    setTimelineVideoClips(prev => prev.filter(c => c.type !== 'graphic'));
  };

  // ── LA DESCARGA, DE PRINCIPIO A FIN ──────────────────────────────────────────────
  const refrescarDescargas = React.useCallback(async (carpeta: 'ideas' | 'intros') => {
    try {
      const r = await window.electronAPI.listarDescargas({ carpeta });
      setDescargas(r && r.success ? r.items : []);
    } catch (e) { setDescargas([]); }
  }, []);

  // Al abrir el panel y al cambiar de gaveta, se enseña lo que ya hay bajado.
  React.useEffect(() => {
    if (showDescargasPanel) void refrescarDescargas(descargaCarpeta);
  }, [showDescargasPanel, descargaCarpeta, refrescarDescargas]);

  // El progreso llega del proceso principal mientras yt-dlp trabaja. Sin esto, un video de
  // 80 MB deja la ventana sin decir nada y parece colgada.
  React.useEffect(() => {
    if (!window.electronAPI || typeof window.electronAPI.onDescargaProgreso !== 'function') return;
    return window.electronAPI.onDescargaProgreso(p => setDescargaProgreso(p));
  }, []);

  // UN VIDEO DESCARGADO ES UN CLIP COMO CUALQUIER OTRO, y entra igual que uno importado
  // (`processFiles`): a la BIBLIOTECA y a la linea de tiempo, con categoria `original`.
  // Antes solo iba a la linea de tiempo, y «Transcribir con IA» --que lee la biblioteca,
  // `clips`-- decia «No hay videos importados» con el video ya puesto. Va el primero de la
  // biblioteca, como un import, para que sea el que se transcribe; si ya estaba, no se repite.
  const usarDescarga = (d: { nombre: string; ruta: string; bytes?: number; durationSeconds?: number; url?: string; thumbnailUrl?: string | null }) => {
    const url = d.url || rutaAUrl(d.ruta);
    const clip: Clip = {
      id: 'descarga-' + d.ruta,
      name: d.nombre,
      path: d.ruta,
      url,
      type: 'video',
      category: 'original',
      durationSeconds: d.durationSeconds || 0,
      duration: formatTimeMinutesSeconds(d.durationSeconds || 0),
      size: d.bytes ? formatSize(d.bytes) : '',
      thumbnailUrl: d.thumbnailUrl || undefined
    };
    // OJO: cambiar el PRIMER clip de la biblioteca borra transcripcion y guion (el efecto de
    // `firstLibraryClipId`). Con guion ya hecho, la descarga es material extra para el montaje y
    // va al final; sin guion, va la primera y es la que se transcribe. Si ya estaba, no se mueve.
    const yaHayGuion = transcriptSegments.length > 0 || aiScript.trim() !== '';
    setClips(prev => {
      if (prev.some(c => c.path === d.ruta)) return prev;
      return yaHayGuion && prev.length > 0 ? [...prev, clip] : [clip, ...prev];
    });
    addClipToTimeline(clip);
    setActiveVideoUrl(url);
    setIsPlaying(false);
  };

  const lanzarDescarga = async () => {
    const url = descargaUrl.trim();
    if (!url || descargando) return;
    setDescargando(true);
    setDescargaProgreso({ fase: 'preparando' });
    try {
      const r = await window.electronAPI.descargarVideo({ url, carpeta: descargaCarpeta });
      if (r && r.success) {
        setDescargaUrl('');
        await refrescarDescargas(descargaCarpeta);
      } else {
        setDescargaProgreso({ fase: 'error', detalle: (r && r.error) || 'No se pudo descargar' });
      }
    } catch (e: any) {
      setDescargaProgreso({ fase: 'error', detalle: e?.message || 'No se pudo descargar' });
    } finally {
      setDescargando(false);
    }
  };

  const handleClearTransitions = () => {
    // LIMPIAR DEJABA EL MANDO ATASCADO. Ponia el porcentaje en -1, y los dos botones que
    // llaman aqui estan detras de `transitionsPercent > 0`: despues de limpiar, volver a
    // pulsar «crear» no hacia NADA y nada lo decia. Al reabrir el proyecto ese -1 se leia
    // como 0, asi que el video salia sin una sola transicion. MEDIDO: los dos ultimos
    // proyectos de John estaban en -1, y de 97 solo 5 tenian transiciones asignadas.
    // Cero es lo que de verdad significa: ninguna transicion, y el mando sigue respondiendo.
    setAssignedTransitions({});
    setTransitionsPercent(0);
  };

  const handleBuildTransitions = () => {
    // El reparto vive en `shared/reparto-transiciones`: el montaje lo usa igual al terminar.
    setAssignedTransitions(repartirTransiciones(timelineVideoClips, transitionsPercent, selectedTransitions));
  };

  const elementosAClips = (elementos: ElementoDetectiveGrafico[], sello = Date.now(), editadoPorJohn = false): TimelineClip[] =>
    elementos.map(el => {
      const textos = Array.isArray(el.textos) && el.textos.length ? el.textos.join(' · ') : el.pieza;
      return {
        id: `det-${el.id}`,
        name: `${el.pieza}: ${textos}`,
        startSeconds: Number(el.inicio) || 0,
        durationSeconds: Math.max(0.5, (Number(el.fin) || 0) - (Number(el.inicio) || 0)),
        type: 'graphic' as const,
        path: el.webm,
        url: el.webm ? rutaAUrl(el.webm) : undefined,
        text: el.frase,
        graphicData: {
          ...el,
          emoji: '🕵️',
          label: `${textos} (${el.pieza})`,
          _v: sello,
          editadoPorJohn: editadoPorJohn || (el as any).editadoPorJohn === true,
        },
      };
    });

  const manifiestoDesdeTimeline = (): ManifiestoDetectiveGraficos => {
    const clipsG = timelineClipsRef.current
      .filter(c => c.type === 'graphic')
      .sort((a, b) => a.startSeconds - b.startSeconds);
    const elementos: ElementoDetectiveGrafico[] = clipsG.map((c, idx) => {
      const gd = c.graphicData || {};
      const eid = String(gd.id || String(c.id || '').replace(/^det-/, '') || `el-${String(idx + 1).padStart(3, '0')}`);
      return {
        id: eid,
        pieza: String(gd.pieza || 'Nombre con rayita (naranja)'),
        textos: Array.isArray(gd.textos) ? gd.textos.map(String) : [String(gd.label || c.name || '')],
        inicio: Math.round((Number(c.startSeconds) || 0) * 100) / 100,
        fin: Math.round(((Number(c.startSeconds) || 0) + (Number(c.durationSeconds) || 2.0)) * 100) / 100,
        dy: Number(gd.dy) || 0,
        frase: String(gd.frase || c.text || ''),
        por: String(gd.por || 'editado por John'),
        sobre: gd.sobre,
        frames: gd.frames,
        carpeta: gd.carpeta,
        webm: gd.webm || c.path,
      };
    });
    return {
      version: 1,
      director: detectiveGraficos?.director || 'john',
      pct: graphicsPercent,
      instrucciones: detectiveInstrucciones,
      total: detectiveGraficos?.total || totalDuration,
      cuadro: detectiveGraficos?.cuadro || { w: 1080, h: 1920 },
      elementos,
      rechazados: detectiveGraficos?.rechazados || [],
    };
  };

  const abrirEditorElemento = (gClip?: TimelineClip) => {
    const piezasDisp = catalogoDetective.length
      ? catalogoDetective
      : [{ nombre: 'Nombre con rayita (naranja)', grupo: 'Personas', textos: ['Nombre', 'Cargo'] }];
    if (!gClip) {
      const p0 = piezasDisp[0];
      const nums = timelineVideoClips
        .filter(c => c.type === 'graphic')
        .map(c => Number(String(c.graphicData?.id || c.id).replace(/\D+/g, '')) || 0);
      const sig = Math.max(0, ...nums) + 1;
      const nuevoId = `el-${String(sig).padStart(3, '0')}`;
      const tActual = Math.round(Math.max(0, currentTimeRef.current) * 100) / 100;
      setEditandoElementoId(nuevoId);
      setBorradorElemento({
        esNuevo: true,
        id: nuevoId,
        pieza: p0.nombre,
        textos: [...p0.textos],
        inicio: tActual,
        duracion: 2.2,
        dy: 0,
        frase: '',
      });
      return;
    }
    const gd = gClip.graphicData || {};
    const eid = String(gd.id || String(gClip.id).replace(/^det-/, ''));
    const piezaActual = String(gd.pieza || piezasDisp[0].nombre);
    const fichaCat = piezasDisp.find(p => p.nombre === piezaActual);
    const textosBase = Array.isArray(gd.textos) && gd.textos.length
      ? gd.textos.map(String)
      : (fichaCat ? [...fichaCat.textos] : [String(gd.label || gClip.name || '')]);
    setEditandoElementoId(eid);
    setBorradorElemento({
      esNuevo: false,
      id: eid,
      pieza: piezaActual,
      textos: textosBase,
      inicio: Math.round((Number(gClip.startSeconds) || 0) * 100) / 100,
      duracion: Math.round((Number(gClip.durationSeconds) || 2.0) * 100) / 100,
      dy: Number(gd.dy) || 0,
      frase: String(gd.frase || gClip.text || ''),
    });
  };

  const guardarEdicionElemento = async () => {
    const proyecto = activeProjectPathRef.current;
    if (!proyecto || !borradorElemento) return;
    const manBase = manifiestoDesdeTimeline();
    const fin = Math.round((borradorElemento.inicio + Math.max(0.8, borradorElemento.duracion)) * 100) / 100;
    const elActualizado: ElementoDetectiveGrafico = {
      id: borradorElemento.id,
      pieza: borradorElemento.pieza,
      textos: borradorElemento.textos,
      inicio: Math.round(Math.max(0, borradorElemento.inicio) * 100) / 100,
      fin,
      dy: Math.round(Number(borradorElemento.dy) || 0),
      frase: borradorElemento.frase,
      por: 'editado por John',
    };
    const existe = manBase.elementos.some(e => e.id === elActualizado.id);
    const elementosNuevos = (existe
      ? manBase.elementos.map(e => (e.id === elActualizado.id ? { ...e, ...elActualizado } : e))
      : [...manBase.elementos, elActualizado]
    ).sort((a, b) => a.inicio - b.inicio);
    const manNuevo: ManifiestoDetectiveGraficos = { ...manBase, elementos: elementosNuevos };

    setDetectiveGraficosOcupado(`Redibujando ${elActualizado.pieza}…`);
    const quitar = window.electronAPI.onDetectiveGraficosProgreso?.(m => setDetectiveGraficosOcupado(m));
    try {
      const r = await window.electronAPI.detectiveGraficosRedibujar({
        projectPath: proyecto,
        manifiesto: manNuevo,
        soloIds: [elActualizado.id],
      });
      if (activeProjectPathRef.current !== proyecto) return;
      if (!r || !r.success || !r.manifiesto) {
        alert('No se pudo redibujar el elemento: ' + ((r && (r.error || r.motivo)) || 'sin respuesta'));
        return;
      }
      setDetectiveGraficos(r.manifiesto);
      const nonGraphic = timelineClipsRef.current.filter(c => c.type !== 'graphic');
      const nuevosClips = elementosAClips(r.manifiesto.elementos || [], Date.now(), true);
      const nextTimeline = [...nonGraphic, ...nuevosClips];
      setTimelineVideoClips(nextTimeline);
      pushMilestone(borradorElemento.esNuevo ? 'Elemento Detective agregado' : 'Elemento Detective editado', {
        timelineVideoClips: nextTimeline,
      });
      setIsDirty(true);
      setEditandoElementoId(null);
      setBorradorElemento(null);
    } catch (e: any) {
      alert('Error al guardar elemento: ' + (e?.message || String(e)));
    } finally {
      quitar?.();
      setDetectiveGraficosOcupado('');
    }
  };

  const aplicarInstruccionConClaude = async (instruccionForzada?: string, modoForzado?: 'agregar') => {
    const proyecto = activeProjectPathRef.current;
    let inst = (instruccionForzada ?? detectiveInstrucciones).trim();
    // El Editor IA manda «[AGREGAR] …» cuando John pide SUMAR cosas (más íconos, más texto…) sin tocar lo que ya hay.
    let modo: 'agregar' | undefined = modoForzado;
    if (/^\[AGREGAR\]\s*/i.test(inst)) { modo = 'agregar'; inst = inst.replace(/^\[AGREGAR\]\s*/i, '').trim(); }
    if (!proyecto || !inst) return;
    if (instruccionForzada) setDetectiveInstrucciones(inst);
    const hayElementos = timelineClipsRef.current.some(c => c.type === 'graphic');
    if (!hayElementos) {
      await handleRegenerateGraphics(inst);
      return;
    }
    setIsGeneratingAssets(true);
    setGenerationError('');
    setDetectiveGraficosOcupado(modo === 'agregar' ? 'Claude agregando elementos nuevos…' : 'Claude aplicando tu instrucción…');
    const quitar = window.electronAPI.onDetectiveGraficosProgreso?.(m => {
      setDetectiveGraficosOcupado(m);
      setVisualsProgress({ stage: 'rendering', message: '🕵️ ' + m });
    });
    try {
      const manActual = manifiestoDesdeTimeline();
      const r = modo === 'agregar'
        ? await window.electronAPI.detectiveGraficosAgregar({
            projectPath: proyecto,
            instrucciones: inst,
            manifiesto: manActual,
          })
        : await window.electronAPI.detectiveGraficosInstruir({
            projectPath: proyecto,
            instrucciones: inst,
            manifiesto: manActual,
          });
      if (activeProjectPathRef.current !== proyecto) return;
      if (!r || !r.success || !r.manifiesto) {
        setGenerationError('Detective gráficos: ' + ((r && (r.error || r.motivo)) || 'Claude no pudo aplicar el cambio'));
        return;
      }
      setDetectiveGraficos(r.manifiesto);
      const nonGraphic = timelineClipsRef.current.filter(c => c.type !== 'graphic');
      const nuevosClips = elementosAClips(r.manifiesto.elementos || [], Date.now(), true);
      const nextTimeline = [...nonGraphic, ...nuevosClips];
      setTimelineVideoClips(nextTimeline);
      pushMilestone(modo === 'agregar' ? 'Detective: elementos agregados' : 'Instrucción Detective aplicada', { timelineVideoClips: nextTimeline });
      setIsDirty(true);
    } catch (e: any) {
      setGenerationError('Detective gráficos: ' + (e?.message || String(e)));
    } finally {
      quitar?.();
      setDetectiveGraficosOcupado('');
      setIsGeneratingAssets(false);
    }
  };

  // ─── EDITOR IA POR INSTRUCCIONES (Módulo A) ───
  const obtenerEstadoVivoEditorIA = (): NonNullable<SolicitudEditorIA['estadoVivo']> => {
    const clipsActuales = timelineClipsRef.current
      .filter((c) => c.type !== 'audio' && c.type !== 'graphic' && Number(c.durationSeconds) > 0)
      .sort((a, b) => a.startSeconds - b.startSeconds);
    const durTotal = clipsActuales.reduce((m, c) => Math.max(m, c.startSeconds + c.durationSeconds), 0);
    return {
      duracionTotal: durTotal,
      aspectRatio: aspectRatio === 'vertical' ? '9:16' : '16:9',
      clips: clipsActuales.map((c) => ({
        id: c.id,
        name: c.name,
        startSeconds: c.startSeconds,
        durationSeconds: c.durationSeconds,
        category: c.category,
        text: c.text,
      })),
      capas: capasRef.current.map((ca) => ({
        id: ca.id,
        nombre: ca.nombre,
        pista: ca.pista,
        inicio: ca.inicio,
        duracion: ca.duracion,
      })),
      weights: [...timelineWeights],
      motionEstilo,
      graphicsPercent,
      transitionsPercent,
      subtitulos: {
        activo: subtitulos.activo,
        estiloId: subtitulos.estiloId,
        tamano: subtitulos.tamano,
        y: subtitulos.y,
      },
      vozActual: (() => {
        const todas = [...elevenLabsVoices, ...omniVoces];
        const orig = generatedVoices[0];
        const porId = (orig?.voiceId || selectedVoiceId)
          ? todas.find((v: any) => v?.voice_id === (orig?.voiceId || selectedVoiceId))
          : null;
        return String(porId?.name || orig?.speaker || voiceSpeaker || '');
      })(),
      vocesDisponibles: [...elevenLabsVoices, ...omniVoces]
        .filter((v: any) => v?.voice_id && v?.name)
        .map((v: any) => ({ id: String(v.voice_id), nombre: String(v.name) })),
    };
  };

  const ejecutarAccionesEditorIA = async (acciones: AccionEditorIA[]): Promise<ResultadoAplicacionAcciones> => {
    const aplicadas: string[] = [];
    const avisos: string[] = [];
    let nextTimeline = [...timelineClipsRef.current];
    let nextCapas = [...capasRef.current];
    let cambioTimeline = false;
    let cambioCapas = false;
    const pasosPendientes: Array<'montaje' | 'detective' | 'transiciones'> = [];
    const instruccionesDetective: string[] = [];
    const sonidosAgregar: Array<{ t: number; efecto: string; peso?: 'fuerte' | 'medio' | 'suave' }> = [];
    const sonidosQuitar: Array<{ desde: number; hasta: number }> = [];
    const sonidosRafagas: Array<{ desde: number; hasta: number; paso?: number; tipo?: 'collage' | 'rafaga' }> = [];
    const sonidosTramosCama: Array<{ desde: number; hasta: number; cama: import('../../main/sonidos-export').NombreCamaSonido | 'silencio' }> = [];
    let sonidoCama: import('../../main/sonidos-export').NombreCamaSonido | 'ninguna' | undefined;
    const parchesVoz: Array<{ desde: number; hasta: number; textoNuevo: string; voz?: string }> = [];
    const videosCriticos: Array<Extract<AccionEditorIA, { tipo: 'crear_video_critico' }>> = [];

    // Recorta limpiamente cualquier capa que pise [inicio, fin] SIN borrar la parte que queda fuera del hueco.
    const recortarHuecoEnCapas = (lista: Capa[], inicio: number, fin: number): Capa[] => {
      const out: Capa[] = [];
      for (const c of lista) {
        const cIni = c.inicio;
        const cFin = aFotograma(c.inicio + c.duracion);
        if (cFin <= inicio + 0.02 || cIni >= fin - 0.02) {
          out.push(c);
          continue;
        }
        // Parte que queda ANTES del hueco
        if (cIni < inicio - 0.15) {
          const dIzq = aFotograma(inicio - cIni);
          out.push({ ...c, duracion: dIzq });
        }
        // Parte que queda DESPUÉS del hueco
        if (cFin > fin + 0.15) {
          const salto = aFotograma(fin - cIni);
          const dDer = aFotograma(cFin - fin);
          out.push({
            ...c,
            id: idDeCapa(),
            inicio: fin,
            duracion: dDer,
            desde: Math.max(0, (Number(c.desde) || 0) + salto),
          });
        }
      }
      return out;
    };

    for (const acc of acciones) {
      if (acc.tipo === 'reemplazar_clip') {
        const candidatos = nextTimeline.filter((c) => c.type !== 'audio' && c.type !== 'graphic');
        const objetivo =
          (acc.clipId ? candidatos.find((c) => c.id === acc.clipId) : undefined) ??
          (acc.segundo !== undefined
            ? candidatos.find((c) => acc.segundo! >= c.startSeconds && acc.segundo! < c.startSeconds + c.durationSeconds)
            : undefined);
        if (!objetivo) {
          avisos.push(`No encontré el clip indicado para reemplazar (${acc.clipId || `${acc.segundo}s`}).`);
          continue;
        }
        const nuevoId = `eia-clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const durArch = Number(acc.duracionArchivo) || objetivo.durationSeconds;
        const r = encajarClip(
          objetivo as ClipDeTimeline,
          { ruta: acc.rutaArchivo, url: rutaAUrl(acc.rutaArchivo), nombre: acc.nombre || 'Clip IA', duracion: durArch },
          nuevoId,
        );
        if (!r.ok) {
          avisos.push(r.motivo);
          continue;
        }
        nextTimeline = nextTimeline.map((c) => (c.id === objetivo.id ? (r.clip as TimelineClip) : c));
        cambioTimeline = true;
        aplicadas.push(`Reemplazado "${objetivo.name}" (${objetivo.startSeconds.toFixed(1)}s) por "${r.clip.name}"`);
        if (r.aviso) avisos.push(r.aviso);
      } else if (acc.tipo === 'agregar_capa') {
        const inicio = aFotograma(Math.max(0, acc.inicio));
        const duracion = aFotograma(Math.max(0.2, acc.duracion));
        const fin = aFotograma(inicio + duracion);
        const hayVideoEnV1 = nextTimeline.some((c) => c.type === 'video' && c.category !== 'v2_overlay');
        if (!hayVideoEnV1) {
          // Si Video v1 está vacío, colocar el clip en v1 para que el reproductor lo muestre y reproduzca
          nextTimeline = [
            ...nextTimeline,
            {
              id: `eia-v1-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: acc.nombre || 'Clip IA',
              startSeconds: inicio,
              durationSeconds: duracion,
              type: 'video',
              category: 'original',
              path: acc.rutaArchivo,
              url: rutaAUrl(acc.rutaArchivo),
              segmentStartOffset: 0,
            },
          ];
          cambioTimeline = true;
          aplicadas.push(`Añadido "${acc.nombre || 'Clip IA'}" en pista principal v1 (${inicio.toFixed(2)}s–${fin.toFixed(2)}s)`);
          continue;
        }
        if (acc.reemplazarHueco) {
          nextCapas = recortarHuecoEnCapas(nextCapas, inicio, fin);
        }
        const durArch = Math.max(duracion, Number(acc.duracionArchivo) || duracion);
        const pista = pistaLibre(nextCapas, { desde: inicio, hasta: fin });
        const nuevaCapa: Capa = {
          id: idDeCapa(),
          ruta: acc.rutaArchivo,
          nombre: acc.nombre || 'Capa IA',
          pista,
          inicio,
          duracion,
          desde: 0,
          duracionArchivo: durArch,
          ...(acc.zoom && acc.zoom > 1.01 ? { zoom: acc.zoom, panX: 0, panY: 0 } : {}),
        };
        nextCapas = [...nextCapas, nuevaCapa];
        cambioCapas = true;
        aplicadas.push(`Añadida capa "${nuevaCapa.nombre}" en v${pista} (${inicio.toFixed(2)}s–${fin.toFixed(2)}s)`);
      } else if (acc.tipo === 'crear_escena_libre') {
        if (!acc.rutaGenerada || !(Number(acc.duracionExacta) > 0)) {
          avisos.push(`No se pudo renderizar la escena ${acc.modo} (${acc.inicio}s–${acc.fin}s).`);
          continue;
        }
        const inicio = aFotograma(Math.max(0, acc.inicio));
        const duracion = aFotograma(Number(acc.duracionExacta));
        const fin = aFotograma(inicio + duracion);
        // Regla de oro: recorta cualquier capa previa dentro del hueco [inicio, fin] sin borrar lo de fuera
        nextCapas = recortarHuecoEnCapas(nextCapas, inicio, fin);
        const pista = pistaLibre(nextCapas, { desde: inicio, hasta: fin });
        const nuevaCapa: Capa = {
          id: idDeCapa(),
          ruta: acc.rutaGenerada,
          nombre: acc.descripcion || `Escena ${acc.modo} (${inicio.toFixed(1)}s–${fin.toFixed(1)}s)`,
          pista,
          inicio,
          duracion,
          desde: 0,
          duracionArchivo: duracion,
        };
        nextCapas = [...nextCapas, nuevaCapa];
        cambioCapas = true;
        const nImg = acc.imagenesUsadas?.length ?? 0;
        const nFrames = acc.frames ?? Math.round(duracion * 30);
        aplicadas.push(
          `Escena ${acc.modo} (${inicio.toFixed(2)}s–${fin.toFixed(2)}s · ${nFrames} fotogramas · ${nImg} imágenes) colocada en v${pista}`,
        );
        // Ráfaga rítmica de sonidos (disparo de cámara / tarjeta / swipe) sincronizada automáticamente con el collage/ráfaga
        if (acc.modo === 'collage' || acc.modo === 'rafaga') {
          sonidosRafagas.push({
            desde: inicio,
            hasta: fin,
            paso: acc.ritmo || 0.28,
            tipo: acc.modo,
          });
        }
      } else if (acc.tipo === 'generar_imagen_ia') {
        if (!acc.rutaGenerada || !(Number(acc.duracionExacta) > 0)) {
          avisos.push(`No se pudo generar la imagen IA (${acc.inicio}s–${acc.fin}s).`);
          continue;
        }
        const inicio = aFotograma(Math.max(0, acc.inicio));
        const duracion = aFotograma(Number(acc.duracionExacta));
        const fin = aFotograma(inicio + duracion);
        const urlGen = rutaAUrl(acc.rutaGenerada);
        const nombreGen = `IA: ${acc.descripcion || 'Imagen'}`;

        // Colocar en el plano normal (Video v1) reemplazando el clip de ese tramo (o insertando si no hay)
        let mejorIdx = -1;
        let mejorSolape = 0;
        for (let i = 0; i < nextTimeline.length; i++) {
          const c = nextTimeline[i];
          if (c.type !== 'video' || c.category === 'v2_overlay') continue;
          const solape = Math.min(fin, c.startSeconds + c.durationSeconds) - Math.max(inicio, c.startSeconds);
          if (solape > mejorSolape) {
            mejorSolape = solape;
            mejorIdx = i;
          }
        }
        if (mejorIdx >= 0) {
          nextTimeline = nextTimeline.map((c, idx) =>
            idx === mejorIdx
              ? { ...c, name: nombreGen, category: 'ai', path: acc.rutaGenerada, url: urlGen, segmentStartOffset: 0 }
              : c,
          );
        } else {
          nextTimeline = [
            ...nextTimeline,
            {
              id: `eia-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: nombreGen,
              startSeconds: inicio,
              durationSeconds: duracion,
              type: 'video' as const,
              category: 'ai' as const,
              path: acc.rutaGenerada,
              url: urlGen,
              segmentStartOffset: 0,
            },
          ].sort((a, b) => a.startSeconds - b.startSeconds);
        }
        cambioTimeline = true;
        const nFrames = acc.frames ?? Math.round(duracion * 30);
        aplicadas.push(`Imagen Web/IA "${acc.descripcion || 'escena'}" (${inicio.toFixed(2)}s–${fin.toFixed(2)}s · ${nFrames} fotogramas) colocada en Video v1`);
      } else if (acc.tipo === 'reemplazar_por_visual') {
        if (!acc.rutaRenderizada) {
          avisos.push(`No se pudo renderizar el Visual "${acc.titulo || ''}".`);
          continue;
        }
        const objetivo =
          (acc.clipId ? nextTimeline.find((c) => c.id === acc.clipId && c.type !== 'audio' && c.type !== 'graphic') : undefined) ??
          (acc.segundo !== undefined
            ? nextTimeline.find(
                (c) =>
                  c.type !== 'audio' &&
                  c.type !== 'graphic' &&
                  c.category !== 'v2_overlay' &&
                  acc.segundo! >= c.startSeconds &&
                  acc.segundo! < c.startSeconds + c.durationSeconds,
              )
            : undefined);
        if (!objetivo) {
          avisos.push(`No encontré el clip para reemplazar por Visual (${acc.clipId || `${acc.segundo}s`}).`);
          continue;
        }
        const urlVis = rutaAUrl(acc.rutaRenderizada);
        const nombreVis = `Visual ${acc.plantillaId || ''}: ${acc.titulo || 'Plantilla'}`.trim();
        nextTimeline = nextTimeline.map((c) =>
          c.id === objetivo.id
            ? {
                ...c,
                name: nombreVis,
                category: 'visual' as const,
                path: acc.rutaRenderizada,
                url: urlVis,
                segmentStartOffset: 0,
              }
            : c,
        );
        cambioTimeline = true;
        aplicadas.push(
          `Clip en ${objetivo.startSeconds.toFixed(1)}s sustituido por ${nombreVis} (${acc.imagenesUsadas || 1} foto${(acc.imagenesUsadas || 1) === 1 ? '' : 's'})`,
        );
      } else if (acc.tipo === 'quitar_capa') {
        const objetivo =
          (acc.capaId ? nextCapas.find((c) => c.id === acc.capaId) : undefined) ??
          (acc.segundo !== undefined
            ? nextCapas.find((c) => acc.segundo! >= c.inicio && acc.segundo! < c.inicio + c.duracion)
            : undefined);
        if (!objetivo) {
          avisos.push(`No encontré capa encima para quitar (${acc.capaId || `${acc.segundo}s`}).`);
          continue;
        }
        nextCapas = nextCapas.filter((c) => c.id !== objetivo.id);
        cambioCapas = true;
        aplicadas.push(`Quitada capa "${objetivo.nombre}" (${objetivo.inicio.toFixed(1)}s)`);
      } else if (acc.tipo === 'cortar_clip') {
        const t = aFotograma(acc.segundo);
        const objetivo = nextTimeline.find(
          (c) => c.type !== 'audio' && c.type !== 'graphic' && t > c.startSeconds + 0.15 && t < c.startSeconds + c.durationSeconds - 0.15,
        );
        if (!objetivo) {
          avisos.push(`No se puede cortar en ${t.toFixed(1)}s (muy cerca de un borde o sin clip).`);
          continue;
        }
        const corteRel = aFotograma(t - objetivo.startSeconds);
        const nuevoId = `eia-split-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const { primera, segunda } = partirClip(objetivo, corteRel, nuevoId);
        const idx = nextTimeline.findIndex((c) => c.id === objetivo.id);
        nextTimeline = [...nextTimeline.slice(0, idx), primera, segunda as TimelineClip, ...nextTimeline.slice(idx + 1)];
        cambioTimeline = true;
        aplicadas.push(`Cortado "${objetivo.name}" en ${t.toFixed(1)}s`);
      } else if (acc.tipo === 'configurar_mezcla') {
        if (
          acc.original !== undefined ||
          acc.stock !== undefined ||
          acc.visuals !== undefined ||
          acc.motion !== undefined
        ) {
          const w = [...timelineWeights];
          while (w.length < 5) w.push(0);
          if (acc.original !== undefined) w[ORIGINAL] = acc.original;
          if (acc.stock !== undefined) w[STOCK] = acc.stock;
          if (acc.visuals !== undefined) w[VISUALES] = acc.visuals;
          if (acc.motion !== undefined) w[MOTION] = acc.motion;
          // Conservar el porcentaje de IA Fotos elegido por el usuario (no resetearlo a 0)
          const suma = w[ORIGINAL] + w[STOCK] + w[VISUALES] + w[MOTION];
          if (suma !== 100 && suma > 0) {
            const escala = 100 / suma;
            w[ORIGINAL] = Math.round(w[ORIGINAL] * escala);
            w[STOCK] = Math.round(w[STOCK] * escala);
            w[VISUALES] = Math.round(w[VISUALES] * escala);
            w[MOTION] = Math.max(0, 100 - w[ORIGINAL] - w[STOCK] - w[VISUALES]);
          }
          setTimelineWeights(w);
          aplicadas.push(`Mezcla: Orig ${w[ORIGINAL]}% · Stock ${w[STOCK]}% · Vis ${w[VISUALES]}% · Motion ${w[MOTION]}%`);
        }
        if (acc.motionEstilo) {
          setMotionEstilo(acc.motionEstilo);
          aplicadas.push(`Estilo Motion cambiado a "${acc.motionEstilo}"`);
        }
        if (acc.detectivePct !== undefined) {
          setGraphicsPercent(acc.detectivePct);
          aplicadas.push(`Detective gráficos ajustado al ${acc.detectivePct}%`);
        }
        setIsDirty(true);
      } else if (acc.tipo === 'ajustar_subtitulos') {
        setSubtitulos((prev) => ({
          ...prev,
          auto: false,
          ...(acc.activo !== undefined ? { activo: acc.activo, apagadoAMano: !acc.activo } : {}),
          ...(acc.estiloId ? { estiloId: acc.estiloId } : {}),
          ...(acc.tamano !== undefined ? { tamano: acc.tamano } : {}),
          ...(acc.y !== undefined ? { y: acc.y } : {}),
        }));
        setIsDirty(true);
        aplicadas.push('Subtítulos actualizados');
      } else if (acc.tipo === 'ajustar_transiciones') {
        setTransitionsPercent(acc.porcentaje);
        setIsDirty(true);
        aplicadas.push(`Transiciones ajustadas al ${acc.porcentaje}%`);
      } else if (acc.tipo === 'agregar_sonido') {
        sonidosAgregar.push({ t: acc.segundo, efecto: acc.efecto, peso: acc.intensidad || 'fuerte' });
        aplicadas.push(`Sonido "${acc.efecto}" añadido en ${acc.segundo.toFixed(1)}s`);
      } else if (acc.tipo === 'quitar_sonido') {
        sonidosQuitar.push({ desde: acc.desde, hasta: acc.hasta });
        aplicadas.push(`Sonidos quitados de ${acc.desde.toFixed(1)}s a ${acc.hasta.toFixed(1)}s`);
      } else if (acc.tipo === 'configurar_sonidos') {
        if (acc.activo !== undefined) {
          setSonidosExport(acc.activo);
          aplicadas.push(acc.activo ? 'Sonidos activados' : 'Sonidos desactivados');
        }
        if (acc.cama) {
          sonidoCama = acc.cama;
          aplicadas.push(`Cama sonora cambiada a "${acc.cama}"`);
        }
      } else if (acc.tipo === 'tramo_cama') {
        sonidosTramosCama.push({ desde: acc.desde, hasta: acc.hasta, cama: acc.cama });
        aplicadas.push(`Atmósfera "${acc.cama}" de ${acc.desde.toFixed(1)}s a ${acc.hasta.toFixed(1)}s`);
      } else if (acc.tipo === 'rafaga_sonido') {
        sonidosRafagas.push({ desde: acc.desde, hasta: acc.hasta, paso: acc.paso, tipo: acc.estilo || 'collage' });
        aplicadas.push(`Ráfaga de sonidos (${acc.estilo || 'collage'}) de ${acc.desde.toFixed(1)}s a ${acc.hasta.toFixed(1)}s`);
      } else if (acc.tipo === 'parchear_voz') {
        parchesVoz.push({ desde: acc.desde, hasta: acc.hasta, textoNuevo: acc.textoNuevo, ...(acc.voz ? { voz: acc.voz } : {}) });
      } else if (acc.tipo === 'restaurar_voz_original') {
        const vozOrig = generatedVoices[0];
        const rutaOrig = vozOrig?.filePath;
        const audioClip = nextTimeline.find((c) => c.type === 'audio');
        if (!rutaOrig || !audioClip) {
          avisos.push('No se encontró la grabación original guardada para restaurar.');
          continue;
        }
        nextTimeline = nextTimeline.map((c) =>
          c.id === audioClip.id ? { ...c, path: rutaOrig, url: rutaAUrl(rutaOrig) } : c,
        );
        cambioTimeline = true;
        aplicadas.push('Voz original restaurada (sin tocar clips de vídeo ni capas)');
      } else if (acc.tipo === 'crear_video_critico') {
        videosCriticos.push(acc);
      } else if (acc.tipo === 'instruir_detective') {
        instruccionesDetective.push(acc.modo === 'agregar' ? '[AGREGAR] ' + acc.instruccion : acc.instruccion);
      } else if (acc.tipo === 'ejecutar_paso') {
        pasosPendientes.push(acc.paso);
      }
    }

    if (cambioTimeline || cambioCapas) {
      if (cambioTimeline) setTimelineVideoClips(nextTimeline);
      if (cambioCapas) setCapas(nextCapas);
      pushMilestone('Editor IA', {
        ...(cambioTimeline ? { timelineVideoClips: nextTimeline } : {}),
        ...(cambioCapas ? { capas: nextCapas } : {}),
      });
      setIsDirty(true);
    }

    const normVoz = (s: string) =>
      s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const todasLasVoces = [...elevenLabsVoices, ...omniVoces];
    const buscarVozPorNombreOId = (consulta: string) => {
      const q = normVoz(consulta);
      if (!q || q === 'clon de mi voz voz del video') return null;
      const exacta = todasLasVoces.find(
        (v: any) => String(v?.voice_id || '') === consulta.trim() || normVoz(String(v?.name || '')) === q,
      );
      if (exacta) return exacta;
      const parcial = todasLasVoces.find((v: any) => {
        const n = normVoz(String(v?.name || ''));
        return n && (n.includes(q) || q.includes(n));
      });
      if (parcial) return parcial;
      const palabrasQ = q.split(' ').filter((w) => w.length >= 3 && w !== 'voz' && w !== 'del' && w !== 'con');
      if (!palabrasQ.length) return null;
      return todasLasVoces.find((v: any) => {
        const n = normVoz(String(v?.name || ''));
        return palabrasQ.every((w) => n.includes(w));
      }) || null;
    };

    for (const pv of parchesVoz) {
      const proyecto = activeProjectPathRef.current;
      const audioClip = nextTimeline.find((c) => c.type === 'audio' && c.path);
      if (!proyecto || !audioClip?.path || !window.electronAPI?.vozParchearTramo) {
        avisos.push('No se encontró pista de voz activa para aplicar el parche.');
        continue;
      }
      // Prioridad de voz: 1) voz pedida explícitamente por John, 2) voiceId guardado del proyecto, 3) speaker real guardado, 4) voz seleccionada en el editor
      const vozOriginalProy = generatedVoices[0];
      let voiceIdEfectivo = '';
      let nombreVozUsada = '';
      if (pv.voz) {
        const pedida = buscarVozPorNombreOId(pv.voz);
        if (!pedida?.voice_id) {
          const disponibles = todasLasVoces.slice(0, 12).map((v: any) => v?.name).filter(Boolean).join(', ');
          avisos.push(`No encontré la voz "${pv.voz}". Voces disponibles: ${disponibles || 'ninguna cargada'}.`);
          continue;
        }
        voiceIdEfectivo = String(pedida.voice_id);
        nombreVozUsada = String(pedida.name || pv.voz);
      } else if (vozOriginalProy?.voiceId) {
        voiceIdEfectivo = String(vozOriginalProy.voiceId);
        const encontrada = todasLasVoces.find((v: any) => v?.voice_id === voiceIdEfectivo);
        nombreVozUsada = String(encontrada?.name || vozOriginalProy.speaker || voiceIdEfectivo);
      } else {
        const vozMatch = vozOriginalProy?.speaker ? buscarVozPorNombreOId(String(vozOriginalProy.speaker)) : null;
        voiceIdEfectivo = String((vozMatch as any)?.voice_id || selectedVoiceId || '');
        const encontrada = todasLasVoces.find((v: any) => v?.voice_id === voiceIdEfectivo);
        nombreVozUsada = String(encontrada?.name || voiceIdEfectivo);
      }
      const segsBase = newAudioSegments.length > 0 ? newAudioSegments : transcriptSegments;
      const rPv = await window.electronAPI.vozParchearTramo({
        projectPath: proyecto,
        audioPath: audioClip.path,
        desde: pv.desde,
        hasta: pv.hasta,
        textoNuevo: pv.textoNuevo,
        voiceId: voiceIdEfectivo,
        voiceSpeed: vozOriginalProy?.speed ?? voiceSpeed,
        voiceStability: vozOriginalProy?.stability ?? voiceStability,
        voiceModel: vozOriginalProy?.model ?? voiceModel,
        segmentos: segsBase as any,
      });
      if (!rPv?.success || !rPv.rutaAudio) {
        avisos.push('Parche de voz: ' + (rPv?.error || 'No se pudo regenerar ese tramo.'));
        continue;
      }
      const nuevaUrl = rutaAUrl(rPv.rutaAudio);
      nextTimeline = nextTimeline.map((c) =>
        c.id === audioClip.id ? { ...c, path: rPv.rutaAudio, url: nuevaUrl } : c,
      );
      setTimelineVideoClips(nextTimeline);
      if (Array.isArray(rPv.segmentosActualizados) && rPv.segmentosActualizados.length > 0) {
        setNewAudioSegments(rPv.segmentosActualizados as any);
      }
      pushMilestone(`Parche de voz (${(rPv.tA ?? pv.desde).toFixed(1)}s–${(rPv.tB ?? pv.hasta).toFixed(1)}s)`, {
        timelineVideoClips: nextTimeline,
        ...(Array.isArray(rPv.segmentosActualizados) ? { newAudioSegments: rPv.segmentosActualizados as any } : {}),
      });
      setIsDirty(true);
      aplicadas.push(
        `Voz parcheada (${(rPv.tA ?? pv.desde).toFixed(1)}s–${(rPv.tB ?? pv.hasta).toFixed(1)}s · voz "${nombreVozUsada}"): "${pv.textoNuevo.slice(0, 60)}"`,
      );
      if (rPv.aviso) avisos.push(rPv.aviso);
      if (sonidosExport) void refrescarPreviewSonidos(nextTimeline);
    }

    for (const vc of videosCriticos) {
      const proyecto = activeProjectPathRef.current;
      if (!proyecto) {
        avisos.push('Abre o crea un proyecto antes de crear el vídeo crítico.');
        continue;
      }
      // 1) Resolver voz pedida por nombre o voz seleccionada actual (sin bloquear si cambia ligeramente el nombre)
      let voiceIdCritico = selectedVoiceId;
      let nombreVozCritico = voiceSpeaker;
      if (vc.voz) {
        const pedida = buscarVozPorNombreOId(vc.voz);
        if (pedida?.voice_id) {
          voiceIdCritico = String(pedida.voice_id);
          nombreVozCritico = String(pedida.name || vc.voz);
        } else if (normVoz(vc.voz) === 'clon de mi voz voz del video' || !normVoz(vc.voz)) {
          // Pedido genérico («mi voz», «la voz del vídeo»): se usa la voz que John tiene seleccionada.
        } else {
          // Pidió una voz con nombre y no existe: NO se cambia por otra en silencio.
          const nombres = (todasLasVoces as any[]).map((v: any) => String(v?.name || '')).filter(Boolean).slice(0, 12).join(', ');
          const msgVoz = `No encontré la voz "${vc.voz}", así que NO creé el vídeo crítico para no usar otra voz sin avisarte. ${
            nombres ? 'Voces disponibles: ' + nombres + '.' : 'No hay voces a la vista: si es una voz clonada, enciende la PC de tarjeta gráfica y pulsa Actualizar en Voces clonadas.'}`;
          setGenerationError(msgVoz);
          avisos.push(msgVoz);
          continue;
        }
      } else {
        const enc = todasLasVoces.find((v: any) => v?.voice_id === voiceIdCritico);
        if (enc?.name) nombreVozCritico = String(enc.name);
      }
      if (!voiceIdCritico) {
        const msgVoz = 'Selecciona o crea primero una voz en la pestaña + Voz para narrar el gancho y el cierre.';
        setGenerationError(msgVoz);
        avisos.push(msgVoz);
        continue;
      }

      // 2) Generar Gancho + Cierre crítico con investigación real si el chat no los trajo redactados
      setIsGeneratingAssets(true);
      setGenerationError('');
      let ganchoTxt = (vc.gancho || '').trim();
      let cierreTxt = (vc.cierreCritico || '').trim();
      let datosInv = 0;
      try {
      if (!ganchoTxt || !cierreTxt) {
        setVisualsProgress({ stage: 'rendering', message: '🔍 Investigando datos y escribiendo Gancho + Cierre crítico…' });
        const rGuion = await window.electronAPI.momentosGenerarGuionCritico({
          titulo: vc.titulo || 'Fragmento de YouTube',
          transcripcion: vc.transcripcion || vc.titulo || '',
          duracionFragmento: 60,
          instruccionUsuario: vc.enfoque,
          investigar: vc.investigar !== false,
          proveedor: directorProviderId,
          modelo: directorModelId,
        });
        if (!rGuion?.success || !rGuion.guion) {
          avisos.push('Guion crítico: ' + (rGuion?.error || 'No se pudo generar el guion.'));
          continue;
        }
        ganchoTxt = ganchoTxt || rGuion.guion.gancho;
        cierreTxt = cierreTxt || rGuion.guion.cierreCritico;
        datosInv = Number(rGuion.datosInvestigados) || 0;
      }

      // 3) Pulido fonético automático antes de narrar (y quitar etiquetas <break> si es OmniVoice)
      setVisualsProgress({ stage: 'rendering', message: '✍️ Puliendo fonética del guion…' });
      const esOmni = voiceIdCritico.startsWith('omnivoice:');
      const pulir = async (txt: string) => {
        let out = txt.trim();
        try {
          const p = await window.electronAPI.pulirGuion({ guion: out });
          if (p?.success && p.data?.trim()) out = p.data.trim();
        } catch { /* seguir con original */ }
        if (esOmni) {
          out = out.replace(/<break\b[^>]*\/?>/gi, ' ').replace(/\s{2,}/g, ' ').trim();
        }
        return out;
      };
      const ganchoLimpio = await pulir(ganchoTxt);
      const cierreLimpio = await pulir(cierreTxt);

      // 4) Narrar Gancho y Cierre con la voz elegida
      setVisualsProgress({ stage: 'rendering', message: `🎙️ Generando voz del gancho (${nombreVozCritico})…` });
      const rG = await window.electronAPI.generateVoice({
        text: ganchoLimpio,
        model: voiceModel,
        voiceId: voiceIdCritico,
        speed: voiceSpeed,
        stability: voiceStability,
      });
      if (!rG?.success || !rG.filePath) {
        avisos.push('Voz del gancho: ' + (rG?.error || 'fallo TTS'));
        continue;
      }
      setVisualsProgress({ stage: 'rendering', message: `🎙️ Generando voz del cierre crítico (${nombreVozCritico})…` });
      const rC = await window.electronAPI.generateVoice({
        text: cierreLimpio,
        model: voiceModel,
        voiceId: voiceIdCritico,
        speed: voiceSpeed,
        stability: voiceStability,
      });
      if (!rC?.success || !rC.filePath) {
        avisos.push('Voz del cierre crítico: ' + (rC?.error || 'fallo TTS'));
        continue;
      }

      // 5) Ensamblar pista maestra: Gancho + Audio del fragmento + Cierre crítico
      setVisualsProgress({ stage: 'rendering', message: '🎬 Ensamblando audio maestro (Gancho + Clip + Cierre)…' });
      const ens = await window.electronAPI.momentosEnsamblarComentario({
        projectPath: proyecto,
        rutaGanchoAudio: rG.filePath,
        rutaClipVideo: vc.clipRuta,
        rutaCierreAudio: rC.filePath,
      });
      if (!ens?.success || !ens.rutaAudio) {
        avisos.push('Ensamblado de audio: ' + (ens?.error || 'error FFmpeg'));
        continue;
      }

      const durG = Number(ens.durGancho) || 0;
      const durC = Number(ens.durClip) || 60;
      const durTotal = Number(ens.durTotal) || (durG + durC + (Number(ens.durCierre) || 0));
      const desplazar = (segs: any[], offset: number) =>
        (Array.isArray(segs) ? segs : []).map((s: any) => ({
          ...s,
          start: Math.round(((Number(s.start) || 0) + offset) * 1000) / 1000,
          end: Math.round(((Number(s.end) || 0) + offset) * 1000) / 1000,
          ...(Array.isArray(s.words)
            ? {
                words: s.words.map((w: any) => ({
                  ...w,
                  start: Math.round(((Number(w.start) || 0) + offset) * 1000) / 1000,
                  end: Math.round(((Number(w.end) || 0) + offset) * 1000) / 1000,
                })),
              }
            : {}),
        }));

      const trocearSegs = (segs: any[], maxSeg = 4.5): any[] => {
        const res: any[] = [];
        for (const s of segs) {
          const ini = Number(s.start) || 0;
          const fin = Number(s.end) || ini;
          const dur = fin - ini;
          const txt = String(s.text || '').replace(/\s+/g, ' ').trim();
          if (dur <= maxSeg || !txt) {
            res.push(s);
            continue;
          }
          const palabras = txt.split(' ').filter(Boolean);
          const nB = Math.max(2, Math.round(dur / 3.5));
          const porB = Math.max(1, Math.ceil(palabras.length / nB));
          const paso = dur / nB;
          for (let b = 0; b < nB; b++) {
            const trozo = palabras.slice(b * porB, (b + 1) * porB).join(' ').trim();
            if (!trozo) continue;
            res.push({
              start: Math.round((ini + b * paso) * 1000) / 1000,
              end: Math.round((ini + Math.min(dur, (b + 1) * paso)) * 1000) / 1000,
              text: trozo,
            });
          }
        }
        return res;
      };

      const segsGancho = trocearSegs(desplazar(rG.newAudioSegments || [{ start: 0, end: durG, text: ganchoLimpio }], 0));
      const segsClip: any[] = (() => {
        const txt = String(vc.transcripcion || '').replace(/\s+/g, ' ').trim();
        if (!txt) return [{ start: durG, end: Math.round((durG + durC) * 1000) / 1000, text: vc.titulo || 'Fragmento' }];
        const pals = txt.split(' ').filter(Boolean);
        const nB = Math.max(1, Math.round(durC / 3.5));
        const porB = Math.max(1, Math.ceil(pals.length / nB));
        const paso = durC / nB;
        const out: any[] = [];
        for (let b = 0; b < nB; b++) {
          const trozo = pals.slice(b * porB, (b + 1) * porB).join(' ').trim();
          if (!trozo) continue;
          out.push({
            start: Math.round((durG + b * paso) * 1000) / 1000,
            end: Math.round((durG + Math.min(durC, (b + 1) * paso)) * 1000) / 1000,
            text: trozo,
          });
        }
        return out;
      })();
      const segsCierre = trocearSegs(
        desplazar(
          rC.newAudioSegments || [{ start: 0, end: Number(ens.durCierre) || 30, text: cierreLimpio }],
          durG + durC,
        ),
      );
      const todosSegs = [...segsGancho, ...segsClip, ...segsCierre];
      const guionCompleto = `${ganchoLimpio}\n\n[FRAGMENTO: ${vc.titulo || 'YouTube'}]\n\n${cierreLimpio}`;
      const audioUrl = rutaAUrl(ens.rutaAudio);

      const nuevaVoz: GeneratedVoiceVersion = {
        id: `voice-critico-${Date.now()}`,
        timestamp: Date.now(),
        voiceId: voiceIdCritico,
        speaker: nombreVozCritico,
        model: voiceModel,
        speed: voiceSpeed,
        stability: voiceStability,
        text: guionCompleto,
        filePath: ens.rutaAudio,
        audioUrl,
        durationSeconds: durTotal,
      };
      const clipVideoParaV1 = ens.rutaClipMudo || vc.clipRuta;
      nextTimeline = [
        {
          id: `yt-frag-${Date.now()}`,
          name: vc.titulo || 'Fragmento YouTube',
          startSeconds: durG,
          durationSeconds: durC,
          type: 'video',
          category: 'original',
          path: clipVideoParaV1,
          url: rutaAUrl(clipVideoParaV1),
          segmentStartOffset: 0,
          text: vc.transcripcion || '',
        },
        {
          id: `audio-critico-${Date.now()}`,
          name: `Voz crítica (${nombreVozCritico}) + fragmento`,
          startSeconds: 0,
          durationSeconds: durTotal,
          type: 'audio',
          path: ens.rutaAudio,
          url: audioUrl,
        },
      ];

      // 6) Aplicar porcentajes pedidos para la respuesta (Stock, IA Fotos, Visuales, Motion, Detective)
      const pr = vc.porcentajesRespuesta;
      if (pr?.detective !== undefined) setGraphicsPercent(pr.detective);
      if (pr?.ia !== undefined && pr.ia >= 0) {
        iaImagesPercentRef.current = pr.ia;
        setTimelineWeights((prev) => {
          const next = [...prev];
          next[2] = pr.ia!;
          return next;
        });
      }

      setAiScript(guionCompleto);
      setNewAudioSegments(todosSegs as any);
      const updatedVoices = [nuevaVoz, ...generatedVoices];
      setGeneratedVoices(updatedVoices);
      setTimelineVideoClips(nextTimeline);
      timelineClipsRef.current = nextTimeline;
      if (vc.pantallaDividida && aspectRatio === 'vertical') {
        const titSplit =
          String(vc.tituloArriba || ganchoLimpio || vc.titulo || 'LO QUE NO TE CUENTAN')
            .split(/[.!?]/)[0]
            .trim()
            .slice(0, 38)
            .toUpperCase();
        const subSplit = String(vc.subtituloArriba || '(análisis real)').trim().slice(0, 50);
        setPantallaDividida({
          activo: true,
          rutaYoutube: clipVideoParaV1,
          inicioYoutube: durG,
          finYoutube: Math.round((durG + durC) * 1000) / 1000,
          tituloArriba: titSplit,
          subtituloArriba: subSplit,
          espejo: false,
        });
      }
      pushMilestone(`Vídeo crítico (${nombreVozCritico})`, {
        aiScript: guionCompleto,
        newAudioSegments: todosSegs as any,
        generatedVoices: updatedVoices,
        timelineVideoClips: nextTimeline,
      });
      setIsDirty(true);

      aplicadas.push(
        `Vídeo crítico creado con voz "${nombreVozCritico}" (${datosInv > 0 ? `${datosInv} datos investigados · ` : ''}Gancho ${durG.toFixed(1)}s + Fragmento ${durC.toFixed(1)}s + Cierre ${(Number(ens.durCierre) || 0).toFixed(1)}s)`,
      );

      if (vc.montarAutomatico !== false) {
        aplicadas.push('Lanzando montaje automático (YouTube intercalado + Intro/Cierre sin original + Detective)…');
        const detectiveObjetivo = pr?.detective !== undefined ? pr.detective : graphicsPercent;
        const origPctManual = Math.max(0, Math.min(100, Number(timelineWeights[0]) || 50));
        window.setTimeout(async () => {
          try {
            await handleSaveProjectDirectly();
            await handleLocalMixBuildRef.current();
            const fragIni = durG;
            const fragFin = Math.round((durG + durC) * 1000) / 1000;
            const actuales = timelineClipsRef.current;

            // Pool de clips NO-originales distintos (Stock / Visuales) para rotar sin repetir seguidos
            const poolNoOrig: TimelineClip[] = [];
            const rutasVistas = new Set<string>();
            for (const c of actuales) {
              if (c.type === 'video' && c.category !== 'original' && c.category !== 'v2_overlay' && c.path) {
                const k = String(c.path).toLowerCase();
                if (!rutasVistas.has(k)) {
                  rutasVistas.add(k);
                  poolNoOrig.push(c);
                }
              }
            }

            // 1) Identificar clips dentro del fragmento de YouTube para intercalar el vídeo original de forma pareja
            const indicesEnFrag: number[] = [];
            actuales.forEach((c, idx) => {
              if (c.type !== 'video' || c.category === 'v2_overlay') return;
              const centro = c.startSeconds + c.durationSeconds / 2;
              if (centro >= fragIni && centro <= fragFin) indicesEnFrag.push(idx);
            });
            const objetivoOrigEnFrag = Math.round((indicesEnFrag.length * origPctManual) / 100);
            const elegidosOrig = new Set<number>();
            if (objetivoOrigEnFrag > 0 && indicesEnFrag.length > 0) {
              // Distribución pareja (estilo Bresenham) a lo largo de TODO el fragmento [durG, durG + durC]
              for (let k = 0; k < objetivoOrigEnFrag; k++) {
                const pos = Math.min(indicesEnFrag.length - 1, Math.floor((k * indicesEnFrag.length) / objetivoOrigEnFrag));
                elegidosOrig.add(indicesEnFrag[pos]);
              }
            }

            let cursorPool = 0;
            let ultimaRutaUsada = '';
            const siguienteNoOrig = (): TimelineClip | null => {
              if (poolNoOrig.length === 0) return null;
              for (let intento = 0; intento < poolNoOrig.length; intento++) {
                const cand = poolNoOrig[(cursorPool + intento) % poolNoOrig.length];
                if (String(cand.path || '') !== ultimaRutaUsada || poolNoOrig.length === 1) {
                  cursorPool = (cursorPool + intento + 1) % poolNoOrig.length;
                  ultimaRutaUsada = String(cand.path || '');
                  return cand;
                }
              }
              return poolNoOrig[0];
            };

            const ajustados = actuales.map((c, idx) => {
              if (c.type !== 'video' || c.category === 'v2_overlay') return c;
              const centro = c.startSeconds + c.durationSeconds / 2;
              const dentroDelFragmento = centro >= fragIni && centro <= fragFin;

              if (dentroDelFragmento && elegidosOrig.has(idx)) {
                const offRel = Math.max(0, Math.min(Math.max(0, durC - 0.5), c.startSeconds - fragIni));
                ultimaRutaUsada = clipVideoParaV1;
                return {
                  ...c,
                  category: 'original' as const,
                  name: vc.titulo || 'Fragmento YouTube',
                  path: clipVideoParaV1,
                  url: rutaAUrl(clipVideoParaV1),
                  segmentStartOffset: Math.round(offRel * 1000) / 1000,
                };
              }

              // Fuera del fragmento (Gancho o Cierre) o hueco no-original dentro del fragmento: NUNCA original ni repetido seguido
              if (c.category === 'original' || String(c.path || '') === ultimaRutaUsada) {
                const rep = siguienteNoOrig();
                if (rep) {
                  return {
                    ...c,
                    category: rep.category,
                    name: rep.name,
                    path: rep.path,
                    url: rep.url,
                    segmentStartOffset: 0,
                  };
                }
              }
              ultimaRutaUsada = String(c.path || '');
              return c;
            });

            setTimelineVideoClips(ajustados);
            setTimelineVersions((prev) =>
              prev.map((v) => (v.id === activeVersionId ? { ...v, timelineVideoClips: ajustados } : v)),
            );
            setSonidosExport(true);
            pushMilestone('Montaje crítico finalizado (listo para seguir editando)', { timelineVideoClips: ajustados });
            setIsDirty(true);
            await handleSaveProjectDirectly();
            void refrescarPreviewSonidos(ajustados);

            // 2) Disparar Detective automáticamente si está > 0%
            if (detectiveObjetivo > 0) {
              window.setTimeout(() => void handleRegenerateGraphics(), 250);
            }
          } catch { /* error visible en barra de estado */ }
        }, 350);
      }
      } finally {
        setIsGeneratingAssets(false);
      }
    }

    const diferirDetectivePorMontaje = pasosPendientes.includes('montaje') && instruccionesDetective.length > 0;
    if (!diferirDetectivePorMontaje) {
      for (const inst of instruccionesDetective) {
        await aplicarInstruccionConClaude(inst);
        aplicadas.push(`Instrucción enviada a Detective gráficos`);
      }
    } else {
      if (!pasosPendientes.includes('detective')) pasosPendientes.push('detective');
      aplicadas.push('Instrucciones de Detective guardadas para aplicarse al terminar el montaje');
    }

    if (sonidosAgregar.length > 0 || sonidosQuitar.length > 0 || sonidosRafagas.length > 0 || sonidosTramosCama.length > 0 || sonidoCama) {
      const proyecto = activeProjectPathRef.current;
      if (proyecto && window.electronAPI?.sonidosAplicarCambios) {
        setSonidosExport(true);
        const rSon = await window.electronAPI.sonidosAplicarCambios({
          projectPath: proyecto,
          cambios: {
            ...(sonidosAgregar.length > 0 ? { agregar: sonidosAgregar } : {}),
            ...(sonidosQuitar.length > 0 ? { quitar: sonidosQuitar } : {}),
            ...(sonidosRafagas.length > 0 ? { rafagas: sonidosRafagas } : {}),
            ...(sonidosTramosCama.length > 0 ? { tramosCama: sonidosTramosCama } : {}),
            ...(sonidoCama ? { cama: sonidoCama } : {}),
          },
          clips: nextTimeline,
          assignedTransitions,
          conMusica: !!musica,
        });
        if (rSon?.success && rSon.rutaPreview) {
          setSonidosPreviewUrl(rutaAUrl(rSon.rutaPreview) + `?v=${Date.now()}`);
          setSonidosPreviewCount(rSon.cantidad || 0);
        } else if (rSon?.error) {
          avisos.push('Sonidos: ' + rSon.error);
        }
      }
    }

    if (pasosPendientes.length > 0) {
      // Orden estricto y SECUENCIAL (nunca en paralelo): montaje -> detective -> transiciones
      const ordenPaso: Record<'montaje' | 'detective' | 'transiciones', number> = {
        montaje: 1,
        detective: 2,
        transiciones: 3,
      };
      const unicosOrdenados = Array.from(new Set(pasosPendientes)).sort((a, b) => ordenPaso[a] - ordenPaso[b]);
      for (const p of unicosOrdenados) {
        if (p === 'montaje') aplicadas.push('Paso 1: construyendo montaje…');
        else if (p === 'detective') aplicadas.push('Paso 2: generando Detective gráficos al terminar el montaje…');
        else if (p === 'transiciones') aplicadas.push('Paso 3: aplicando transiciones al final…');
      }
      window.setTimeout(async () => {
        const esperar = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
        const desagruparClips = (lista: TimelineClip[]): TimelineClip[] => {
          const out = [...lista];
          const idxVid = out
            .map((c, i) => ({ c, i }))
            .filter((x) => x.c.type === 'video' && x.c.category !== 'v2_overlay');
          for (let k = 2; k < idxVid.length; k++) {
            const c0 = out[idxVid[k - 2].i];
            const c1 = out[idxVid[k - 1].i];
            const c2 = out[idxVid[k].i];
            if (c0.category && c0.category === c1.category && c1.category === c2.category) {
              // Buscar un clip posterior de distinta categoría (sin romper 'original' si tiene offset propio)
              const swap = idxVid.slice(k + 1).find((x) => {
                const cand = out[x.i];
                return cand.category !== c2.category && cand.category !== 'original' && c2.category !== 'original';
              });
              if (swap) {
                const a = out[idxVid[k].i];
                const b = out[swap.i];
                out[idxVid[k].i] = { ...a, category: b.category, name: b.name, path: b.path, url: b.url, segmentStartOffset: b.segmentStartOffset };
                out[swap.i] = { ...b, category: a.category, name: a.name, path: a.path, url: a.url, segmentStartOffset: a.segmentStartOffset };
              }
            }
          }
          return out;
        };

        for (const paso of unicosOrdenados) {
          try {
            if (paso === 'montaje') {
              if (newAudioSegments.length === 0 && transcriptSegments.length === 0) {
                setGenerationError('Aún no hay voz ni transcripción en este proyecto para construir el montaje. Pega primero el enlace en Momentos YT o genera la voz.');
                break;
              }
              await handleSaveProjectDirectly();
              await handleLocalMixBuildRef.current();
              await esperar(400);
              const balanceados = desagruparClips(timelineClipsRef.current);
              setTimelineVideoClips(balanceados);
              setTimelineVersions((prev) =>
                prev.map((v) => (v.id === activeVersionId ? { ...v, timelineVideoClips: balanceados } : v)),
              );
              setSonidosExport(true);
              await esperar(300);
              await handleSaveProjectDirectly();
            } else if (paso === 'detective') {
              await esperar(450);
              if (diferirDetectivePorMontaje && instruccionesDetective.length > 0) {
                for (const inst of instruccionesDetective) {
                  await aplicarInstruccionConClaude(inst);
                }
              } else {
                await handleRegenerateGraphics();
              }
              await esperar(350);
              await handleSaveProjectDirectly();
            } else if (paso === 'transiciones') {
              await esperar(450);
              handleBuildTransitions();
              await esperar(300);
              await handleSaveProjectDirectly();
            }
          } catch { /* el error queda visible en la barra de estado */ }
        }
      }, 120);
    }

    return { aplicadas, avisos };
  };

  const handleRegenerateGraphics = async (instruccionesExtra?: string) => {
    const proyecto = activeProjectPathRef.current;
    if (!proyecto || graphicsPercent <= 0) return;
    const v1Clips = timelineVideoClips.filter(c => c.type !== 'audio' && c.type !== 'graphic' && c.category !== 'v2_overlay');
    if (v1Clips.length === 0) return;
    setIsGeneratingAssets(true);
    setGenerationError('');
    setDetectiveGraficosOcupado('Detective: preparando elementos…');
    const quitar = window.electronAPI.onDetectiveGraficosProgreso?.(m => {
      setDetectiveGraficosOcupado(m);
      setVisualsProgress({ stage: 'rendering', message: '🕵️ ' + m });
    });
    try {
      try { await handleSaveProjectDirectly(); } catch (e) { /* usa lo último guardado */ }
      const res = await window.electronAPI.detectiveGraficosPreparar({
        projectPath: proyecto,
        pct: graphicsPercent,
        instrucciones: (instruccionesExtra ?? detectiveInstrucciones).trim() || undefined,
      });
      if (activeProjectPathRef.current !== proyecto) return;
      if (!res || !res.success || !res.manifiesto) {
        setGenerationError('Detective gráficos: ' + ((res && (res.error || res.motivo)) || 'no se pudieron generar'));
        return;
      }
      setDetectiveGraficos(res.manifiesto);
      if (Array.isArray(res.catalogo)) setCatalogoDetective(res.catalogo);
      const nonGraphicClips = timelineClipsRef.current.filter(c => c.type !== 'graphic');
      const nuevos = elementosAClips(res.manifiesto.elementos || []);
      const nextTimeline = [...nonGraphicClips, ...nuevos];
      setTimelineVideoClips(nextTimeline);
      pushMilestone('Detective gráficos generados', { timelineVideoClips: nextTimeline });
      setIsDirty(true);
    } catch (err: any) {
      console.error('Error generando Detective gráficos:', err);
      setGenerationError('Detective gráficos: ' + (err?.message || String(err)));
    } finally {
      quitar?.();
      setDetectiveGraficosOcupado('');
      setIsGeneratingAssets(false);
    }
  };

  const handleOptimizePromptWithDeepSeek = async () => {
    if (!promptIa.trim()) return;
    setIsOptimizingPrompt(true);
    setErrorIa('');
    try {
      const instructions = `Optimiza el siguiente texto y conviértelo en un prompt altamente detallado y visual en inglés para generación de video por IA (MiniMax). Agrega detalles de cámara, iluminación cinemática y estilo fotorrealista. IMPORTANTE: Responde ÚNICAMENTE con el prompt final optimizado en inglés. No incluyes explicaciones, introducciones ni comillas. Texto original: "${promptIa}"`;
      const res = await window.electronAPI.rewriteTranscript(instructions);
      if (res && res.success && res.data) {
        setPromptIa(res.data.trim());
      } else {
        setErrorIa(res?.error || 'Error al optimizar el prompt con DeepSeek.');
      }
    } catch (e: any) {
      setErrorIa(e.message || 'Excepción al optimizar prompt.');
    } finally {
      setIsOptimizingPrompt(false);
    }
  };

  const handleGenerarVideoIa = async () => {
    if (!promptIa.trim()) return;
    setIsGenerandoIa(true);
    setErrorIa('');
    try {
      const res = await window.electronAPI.generateMinimaxVideo({ prompt: promptIa });
      if (res && res.success && res.filePath) {
        const fileUrl = rutaAUrl(res.filePath);
        const newClip: Clip = {
          id: `minimax-${Date.now()}`,
          name: res.name || `minimax-${Date.now()}.mp4`,
          duration: formatTimeMinutesSeconds(res.durationSeconds || 6),
          durationSeconds: res.durationSeconds || 6,
          type: 'video',
          path: res.filePath,
          size: '12 MB',
          url: fileUrl,
          category: 'ia',
          thumbnailUrl: res.thumbnailUrl
        };
        
        // Add to media bank list
        setClips(prev => [...prev, newClip]);
        
        // Add to active library bank category
        await loadClipsForCategory('ia');
        
        // Automatically append to the end of the timeline
        const startSec = timelineVideoClips.filter(c => c.type !== 'audio').reduce((max, c) => Math.max(max, c.startSeconds + c.durationSeconds), 0);
        const newTimelineClip: TimelineClip = {
          id: `timeline-${Math.random()}`,
          name: newClip.name,
          startSeconds: startSec,
          durationSeconds: newClip.durationSeconds,
          type: 'video',
          url: newClip.url,
          path: newClip.path,
          category: 'ia',
          thumbnailUrl: newClip.thumbnailUrl,
          graphicData: newClip.graphicData
        };
        const updated = [...timelineVideoClips, newTimelineClip];
        setTimelineVideoClips(updated);
        pushHistory(updated);
        
        setPromptIa('');
      } else {
        setErrorIa(res?.error || 'Error al generar video con la API de MiniMax.');
      }
    } catch (e: any) {
      setErrorIa(e.message || 'Excepción al generar video con MiniMax.');
    } finally {
      setIsGenerandoIa(false);
    }
  };

  const handleGenerateVoiceClick = async () => {
    if (!aiScript.trim()) {
      setVoiceGenerationError('El guión está vacío. Por favor escribe o genera un guión primero.')
      return
    }
    // ── ANTES DE GASTAR UN CREDITO DE VOZ ──
    // El 03-11-2026 se locutaron guiones que eran la transcripcion cruda de Whisper: el
    // boton «Usar Transcripcion» la mete tal cual y nada lo decia. MEDIDO sobre los 97
    // proyectos del disco: cinco de los ocho guiones mas largos eran su transcripcion.
    // Mirar esto no cuesta nada; repetir una locucion si.
    try {
      const chequeo = await window.electronAPI.avisosDelGuion({
        guion: aiScript, transcripcion: originalTranscriptText, minutos: minutosGuion ?? null,
        vozClonada: selectedVoiceId.startsWith('omnivoice:')
      });
      if (chequeo && chequeo.hayAlgoGrave) {
        const lista = chequeo.avisos.map(a => '· ' + a.texto).join('\n\n');
        if (!window.confirm('Antes de generar la voz:' + '\n\n' + lista +
            '\n\n¿Generar la voz de todas formas? (se gastarán créditos)')) return;
        setAvisosDeVoz([]);
      } else {
        // Los que no son graves NO paran nada: se enseñan debajo del botón y ahí se quedan
        // mientras el guion siga igual. Meterlos en la ventana haría que saltara en casi
        // todas las locuciones --casi ningún guion viene sin un número-- y se acabaría
        // pulsando «aceptar» sin leer, que es como muere un aviso.
        setAvisosDeVoz((chequeo?.avisos || []).map((a: { texto: string }) => a.texto));
      }
    } catch (e) { /* si el chequeo falla, no se bloquea al usuario */ }

    setIsGeneratingVoice(true)
    setVoiceGenerationError('')
    try {
      // Repaso automático de fonética, cifras y pausas antes de narrar (incluso si John editó/pegó un guion nuevo)
      let textoParaVoz = aiScript
      try {
        const pulido = await window.electronAPI.pulirGuion({ guion: textoParaVoz })
        if (pulido && pulido.success && pulido.data && pulido.data.trim()) {
          textoParaVoz = pulido.data
          if (textoParaVoz !== aiScript) setAiScript(textoParaVoz)
        }
      } catch { /* si falla el pulido automático, sigue con aiScript sin bloquear */ }

      console.log('Generando voz con ElevenLabs...')
      const res = await window.electronAPI.generateVoice({
        text: textoParaVoz,
        model: voiceModel,
        voiceId: selectedVoiceId,
        speed: voiceSpeed,
        stability: voiceStability
      })
      
      if (res && res.success && res.filePath && res.audioUrl) {
        console.log('Audio generado con éxito y guardado en:', res.filePath)
        
        // Use exact duration from backend if available, fallback to estimate
        const durationSecs = typeof res.durationSeconds === 'number' && res.durationSeconds > 0
          ? res.durationSeconds
          : Math.max(2, Math.ceil(textoParaVoz.split(/\s+/).filter(Boolean).length / 2.5));

        const vozObjActual = [...elevenLabsVoices, ...omniVoces].find((v: any) => v?.voice_id === selectedVoiceId);
        const nombreVozReal = String(vozObjActual?.name || voiceSpeaker || 'Voz');
        const newVersion: GeneratedVoiceVersion = {
          id: `voice-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          timestamp: Date.now(),
          voiceId: selectedVoiceId,
          speaker: nombreVozReal,
          model: voiceModel,
          speed: voiceSpeed,
          stability: voiceStability,
          text: textoParaVoz,
          filePath: res.filePath,
          audioUrl: res.audioUrl,
          durationSeconds: durationSecs
        }
        const libraryClip: Clip = {
          id: newVersion.id,
          name: `Voz - ${nombreVozReal} (${new Date(newVersion.timestamp).toLocaleTimeString()})`,
          duration: formatTimeMinutesSeconds(durationSecs),
          durationSeconds: durationSecs,
          type: 'audio',
          path: res.filePath,
          url: res.audioUrl,
          size: '128 KB'
        };

        const voiceSegments = res.newAudioSegments || [];
        setNewAudioSegments(voiceSegments);

        const updatedClips = [...clips, libraryClip];
        const updatedVoices = [newVersion, ...generatedVoices];
        setClips(updatedClips);
        setGeneratedVoices(updatedVoices);
        pushMilestone('Audio generado', {
          clips: updatedClips,
          generatedVoices: updatedVoices,
          newAudioSegments: voiceSegments
        });
      } else {
        const errorMsg = res?.error || 'Error al generar la voz en ElevenLabs.'
        setVoiceGenerationError(errorMsg)
        console.error('Error al generar voz:', errorMsg)
      }
    } catch (err: any) {
      const errorMsg = err.message || 'Excepción al generar voz.'
      setVoiceGenerationError(errorMsg)
      console.error('Excepción al generar voz:', errorMsg)
    } finally {
      setIsGeneratingVoice(false)
    }
  }

  const addVoiceToTimeline = (voice: GeneratedVoiceVersion) => {
    // Use exact duration if available, fallback to estimate
    const durationSecs = voice.durationSeconds || Math.max(2, Math.ceil(voice.text.split(/\s+/).filter(Boolean).length / 2.5));

    const newTimelineClip: TimelineClip = {
      id: `timeline-voice-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: `Voz - ${voice.speaker}`,
      startSeconds: currentTimeRef.current,
      durationSeconds: durationSecs,
      type: 'audio',
      url: voice.audioUrl,
      path: voice.filePath
    }

    const updated = [...timelineVideoClips, newTimelineClip]
    setTimelineVideoClips(updated)
    pushHistory(updated)
  }

  // ══ CREAR IA: EL ENCADENADO ══════════════════════════════════════════════════════════════
  //
  // Hace en fila lo que en el editor son seis botones: descargar, transcribir (con su
  // corrección), reescribir, voz y montaje. NO trae lógica propia de ninguno: llama a las mismas
  // funciones que esos botones -- `usarDescarga`, `startTranscription`, `rewriteTranscript`,
  // `handleGenerateVoiceClick`, `handleLocalMixBuild` --, así que lo que se arregle en el editor
  // se arregla aquí.
  //
  // POR QUÉ CADA PASO VIVE EN UN EFECTO Y NO EN UNA FUNCIÓN LARGA: esas funciones leen el estado
  // de la clausura (`timelineVideoClips`, `aiScript`, `clips`...). Encadenadas con await dentro
  // de una sola función, la tercera leería el estado de cuando arrancó la primera -- el proyecto
  // anterior --. Cada paso termina cambiando `crearRun.paso`; React vuelve a pintar, y el
  // siguiente paso arranca desde un efecto con el estado ya al día.
  //
  // `intento` sube en cada cambio de paso: la clave `id:paso:intento` impide lanzar dos veces el
  // mismo paso cuando el efecto se repite por otro motivo.
  const [crearFuente, setCrearFuente] = useState<FuenteCrear>('enlace');
  const [crearEnlace, setCrearEnlace] = useState('');
  // Un vídeo del PC (fase 1 de docs/ESTILO-VIDEOS-CORTOS.md): solo su ruta, no se copia.
  const [crearArchivo, setCrearArchivo] = useState<ArchivoCrear | null>(null);
  const [crearGuionPropio, setCrearGuionPropio] = useState('');
  const [crearNoticia, setCrearNoticia] = useState<NoticiaElegida | null>(null);
  const [crearIdea, setCrearIdea] = useState('');
  const leerAjusteCrear = <T,>(clave: string, porDefecto: T): T => {
    try { const v = localStorage.getItem('crear-ia:' + clave); return v == null ? porDefecto : JSON.parse(v); } catch (e) { return porDefecto; }
  };
  const [crearMinutos, setCrearMinutos] = useState<MinutosGuion | null>(() => leerAjusteCrear<MinutosGuion | null>('minutos', 1));
  const [crearFormato, setCrearFormato] = useState<FormatoCrear>(() => leerAjusteCrear<FormatoCrear>('formato', 'vertical'));
  const [crearPesos, setCrearPesos] = useState<number[]>(() => conVisuales(leerAjusteCrear<number[]>('pesos', [0, 70, 0, 0, 30])));
  // TRANSICIONES: CADA VÍDEO NUEVO EMPIEZA EN 50 %. Antes arrancaba en 25 y RECORDABA la última
  // elección; John la había dejado en «ninguna» y el vídeo de Noah (08-11-2026) salió sin ninguna
  // sin que él lo supiera. Pidió: "en Crear con IA, por defecto transiciones al 50; desde el editor
  // se deben poder quitar o poner al 100". Aquí se elige para ESTE vídeo; al empezar vuelve a 50.
  const TRANSICIONES_CREAR = 50;
  const [crearTransiciones, setCrearTransiciones] = useState<number>(TRANSICIONES_CREAR);
  // El estilo de Visuales para los vídeos de Crear IA (docs/ESTILO-TABLERO.md). SE RECUERDA, como el formato.
  const [crearEstiloVisuales, setCrearEstiloVisuales] = useState<'plantillas' | 'tablero'>(
    () => leerAjusteCrear<string>('estilo-visuales', 'plantillas') === 'tablero' ? 'tablero' : 'plantillas');
  // El estilo de Motion para los vídeos de Crear IA (18-11-2026). Se recuerda, como el de Visuales.
  const [crearEstiloMotion, setCrearEstiloMotion] = useState<'auto' | 'mapa' | 'objetos' | 'detective'>(() => {
    const e = leerAjusteCrear<string>('estilo-motion', 'auto'); return e === 'mapa' || e === 'objetos' || e === 'detective' ? e : 'auto'; });
  // Fase 3 de docs/ESTILOS-NARRATIVOS.md: la ficha de estilo y la investigación del tema.
  const [crearEstilo, setCrearEstilo] = useState<EstiloElegido>(() => {
    const e = leerAjusteCrear<any>('estilo', MI_ESTILO);
    return e && typeof e.id === 'string' && typeof e.nombre === 'string'
      ? { id: e.id, nombre: e.nombre, formato: e.formato === 'corto' || e.formato === 'largo' ? e.formato : undefined,
          ...(e.receta === 'legal-actos' ? { receta: 'legal-actos' as const } : {}) } : MI_ESTILO;
  });
  const [crearInvestigar, setCrearInvestigar] = useState<boolean>(() => leerAjusteCrear<boolean>('investigar', false) === true);
  // Estilo «Vídeos cortos» (docs/ESTILO-VIDEOS-CORTOS.md, fase 2). SE RECUERDA, como la duración y el formato:
  // empezar siempre en «Normal» hizo que John creara dos vídeos sin imágenes creyendo que eran «Vídeos cortos»
  // (11-11-2026, `cortos: false` en los dos `crear-ia.json`).
  //
  // Y VIENE MARCADO DE ENTRADA (11-11-2026, más tarde): con «recordarlo» no bastó. John hizo otros dos vídeos sin
  // pulsarlo -- en el almacén de la pantalla, `crear-ia:cortos` solo se escribió una vez y como `false` --, porque
  // elegía el enlace y «Mi estilo» y esperaba las imágenes. Ahora con un vídeo de origen se hace «Vídeos cortos»
  // salvo que elija «Normal». La clave es nueva (`tipo-video`) para que aquel `false` guardado no lo apague.
  const [crearCortos, setCrearCortos] = useState<boolean>(() => leerAjusteCrear<string>('tipo-video', 'cortos') !== 'normal');
  // ESTILO DETECTIVE (docs/ESTILO-DETECTIVE.md): se recuerda en la misma clave ('detective'). Con él no hay
  // «Vídeos cortos» ni mezcla: el montaje lo hace el motor de `detective/`.
  const [crearDetective, setCrearDetective] = useState<boolean>(() => leerAjusteCrear<string>('tipo-video', 'cortos') === 'detective');
  const crearConDetective = crearDetective && valeDetective(crearFuente);
  // Con el plan legal no se combina (los dos deciden la estructura del guion): se apaga solo, sin bloquear.
  const crearConCortos = crearCortos && !crearConDetective && conVideoDeOrigen(crearFuente) && !conPlanLegal(crearEstilo);
  const [crearPais, setCrearPais] = useState<string>(() => { const v = leerAjusteCrear<any>('pais', 'México'); return typeof v === 'string' ? v : 'México'; });
  useEffect(() => {
    try {
      localStorage.setItem('crear-ia:minutos', JSON.stringify(crearMinutos));
      localStorage.setItem('crear-ia:formato', JSON.stringify(crearFormato));
      localStorage.setItem('crear-ia:pesos', JSON.stringify(crearPesos));
      localStorage.setItem('crear-ia:estilo', JSON.stringify(crearEstilo));
      localStorage.setItem('crear-ia:investigar', JSON.stringify(crearInvestigar));
      localStorage.setItem('crear-ia:pais', JSON.stringify(crearPais));
      localStorage.setItem('crear-ia:tipo-video', JSON.stringify(crearDetective ? 'detective' : crearCortos ? 'cortos' : 'normal'));
      localStorage.setItem('crear-ia:estilo-visuales', JSON.stringify(crearEstiloVisuales));
      localStorage.setItem('crear-ia:estilo-motion', JSON.stringify(crearEstiloMotion));
    } catch (e) { /* sin almacenamiento solo se pierde la preferencia */ }
  }, [crearMinutos, crearFormato, crearPesos, crearTransiciones, crearEstilo, crearInvestigar, crearPais, crearCortos, crearDetective, crearEstiloVisuales, crearEstiloMotion]);

  const [crearRun, setCrearRun] = useState<EstadoCrear | null>(null);
  const crearRunRef = React.useRef<EstadoCrear | null>(null);
  crearRunRef.current = crearRun;
  const crearLanzadoRef = React.useRef('');
  // Lo que un paso necesita mirar DESPUÉS de un await: la clausura ya es vieja, el ref no.
  const crearVistaRef = React.useRef<{ generatedVoices: GeneratedVoiceVersion[]; voiceGenerationError: string; activeVersionId: string; generationError: string }>(
    { generatedVoices: [], voiceGenerationError: '', activeVersionId: '', generationError: '' });
  crearVistaRef.current = { generatedVoices, voiceGenerationError, activeVersionId, generationError };

  const crearHayVideo = conVideoDeOrigen(crearFuente);
  // El reparto de los porcentajes es `repartirPesos` (shared/repartir-pesos.ts), el mismo que
  // `handleWeightChange`: aquí tenía su propia copia, con el mismo redondeo que podía dar -1.
  // Sin video de origen, Original no puede llevar nada: su parte se reparte entre las demás.
  const crearPesosEfectivos = crearHayVideo || !(crearPesos[ORIGINAL] > 0)
    ? crearPesos : repartirPesos(crearPesos, ORIGINAL, 0, VIVAS);
  const crearTotal = VIVAS.reduce((t, i) => t + (crearPesosEfectivos[i] || 0), 0);
  const crearEnMarcha = !!crearRun && crearRun.paso !== 'listo' && !crearRun.error;
  // EL REPRODUCTOR SE QUEDA AL ELEGIR EL GUION cuando hay un vídeo de origen (John, 11-11-2026): «cuando estoy
  // escogiendo el guion ya tengo el vídeo original; ahí se le debe poder hacer zoom y recorte». Antes se ocultaba
  // en ese paso para dejar sitio a las propuestas, y encuadrar solo se podía al final, con el montaje ya hecho.
  // Sin vídeo de origen (Tendencias, guion, idea) sigue ocultándose: no hay nada que encuadrar.
  const crearConReproductor = timelineVideoClips.some(c => c.type === 'video') &&
    !(crearRun && crearRun.paso === 'elegir' && !crearRun.error && !conVideoDeOrigen(crearRun.fuente));
  // El plan legal (por escenas) solo vale desde un enlace o un guion pegado, de 1 o 3 minutos.
  const crearBloqueoLegal = bloqueoPlanLegal(crearEstilo, crearFuente, crearMinutos);
  const crearBloqueo =
    crearEnMarcha ? 'Hay un video en marcha.' :
    crearBloqueoLegal ? crearBloqueoLegal :
    crearDetective && !valeDetective(crearFuente) ? 'El estilo Detective se hace desde un vídeo (enlace o de tu PC) o un guion propio.' :
    isGeneratingAssets || isTranscribing || isGeneratingVoice || isRewriting ? 'El editor está trabajando en el proyecto abierto; espera a que termine.' :
    crearFuente === 'enlace' && !/^https?:\/\/\S+$/i.test(crearEnlace.trim()) ? 'Pega un enlace que empiece por http.' :
    crearFuente === 'archivo' && !crearArchivo ? 'Elige un vídeo de tu PC (o suéltalo en el recuadro).' :
    crearFuente === 'tendencias' && !crearNoticia ? 'Elige una noticia o una imagen de Tendencias.' :
    crearFuente === 'guion' && crearGuionPropio.trim().length < 40 ? 'Pega tu guion (al menos un par de frases).' :
    crearFuente === 'idea' && crearIdea.trim().split(/\s+/).filter(Boolean).length < 5 ? 'Escribe la idea con algo más de detalle (5 palabras o más).' :
    crearFuente === 'idea' && crearMinutos == null ? 'Con una idea, elige una duración.' :
    !crearConDetective && crearTotal !== 100 ? `La mezcla tiene que sumar 100 % (ahora ${crearTotal} %).` :
    !selectedVoiceId ? 'Elige una voz.' : '';

  const crearIr = (paso: PasoCrear, extra: Partial<EstadoCrear> = {}) =>
    setCrearRun(r => r ? { ...r, paso, error: '', detalle: '', ...extra, intento: r.intento + 1 } : r);
  const crearFallar = (error: string) => setCrearRun(r => r ? { ...r, error: error || 'Error sin detalle.' } : r);
  const crearDetalle = (detalle: string) => setCrearRun(r => r && r.detalle !== detalle ? { ...r, detalle } : r);
  // Cancelar nunca corta una llamada que ya salió: se respeta al pasar al paso siguiente.
  const crearSiSigue = (paso: PasoCrear, extra: Partial<EstadoCrear> = {}) => {
    if (crearRunRef.current?.cancelado) { crearOlvidar(crearRunRef.current); setCrearRun(null); setAppMode('editor'); return; }
    crearIr(paso, extra);
  };

  const crearArrancar = () => {
    if (crearBloqueo) return;
    const estiloUsado = seReescribe(crearFuente, crearMinutos) && estiloValeEn(crearEstilo) ? crearEstilo : MI_ESTILO;
    setCrearRun({
      // Con un vídeo del PC la ruta se apunta desde el principio: al seguir tras un apagón, el recuadro ya está vacío.
      id: Date.now(), fuente: crearFuente, paso: 'proyecto', intento: 0, proyecto: null,
      video: crearFuente === 'archivo' && crearArchivo ? crearArchivo.ruta : null,
      enlace: crearFuente === 'enlace' ? crearEnlace.trim() : '',
      textoFuente: crearFuente === 'tendencias' && crearNoticia ? crearNoticia.texto
        : crearFuente === 'guion' ? crearGuionPropio.trim() : crearFuente === 'idea' ? crearIdea.trim() : '',
      minutos: crearMinutos, vozColocada: false,
      error: '', detalle: 'Creando el proyecto…', propuestas: [], elegida: 0, texto: '', puliendo: false, cancelado: false, avisos: [],
      // Lo que no vale con esta duración se apaga AQUÍ, no en el paso: el encadenado no decide nada.
      estilo: estiloUsado,
      // Con una idea se investiga siempre: es de donde salen todos los hechos. Con el plan legal, nunca
      // el tema: el plan investiga la pena de cada delito por su cuenta.
      // Con «Vídeos cortos», también siempre: el cierre sale de lo investigado.
      investigar: !conPlanLegal(estiloUsado) && (crearFuente === 'idea' || crearConCortos || (seReescribe(crearFuente, crearMinutos) && crearInvestigar)),
      pais: crearPais.trim() || 'México', dosier: null, planLegal: null,
      cortos: crearConCortos,
      detective: crearConDetective,
      // El Detective sale en el formato elegido aquí (vertical u horizontal); la pasada lo lleva apuntado.
      detectiveVertical: crearConDetective && detectiveEnVertical(crearFormato)
    });
  };

  // Abrir «Crear IA» con una noticia ya elegida: es lo que hace «🎬 Crear video» en Tendencias.
  const abrirCrearConNoticia = (idea: { titulo: string; texto: string }) => {
    if (!idea || !idea.texto.trim()) return;
    setShowTrendsPanel(false);
    setAppMode('crear');
    if (!crearEnMarcha) setCrearRun(null);
    setCrearFuente('tendencias');
    setCrearNoticia({ clave: 'panel-' + Date.now(), titulo: idea.titulo || 'Noticia de Tendencias', texto: idea.texto, origen: 'panel de Tendencias' });
  };

  useEffect(() => {
    const run = crearRun;
    if (!run || run.error || run.paso === 'elegir' || run.paso === 'listo') return;
    // El proyecto del encadenado se apunta en cuanto existe; si después cambia, se para.
    if (run.paso !== 'proyecto') {
      if (!activeProjectPath) { crearFallar('No se pudo crear el proyecto.'); return; }
      if (!run.proyecto) { setCrearRun(r => r ? { ...r, proyecto: activeProjectPath } : r); return; }
      if (run.proyecto !== activeProjectPath) {
        setCrearRun(null);
        alert('Se abrió otro proyecto: «Crear IA» se para. Lo hecho se quedó guardado en su proyecto.');
        return;
      }
    }
    const clave = `${run.id}:${run.paso}:${run.intento}`;
    if (crearLanzadoRef.current === clave) return;
    crearLanzadoRef.current = clave;
    const proyecto = run.proyecto;
    const sigueAqui = () => activeProjectPathRef.current === proyecto && crearRunRef.current?.id === run.id;

    void (async () => {
      try {
        if (run.paso === 'proyecto') {
          if (activeProjectPath && hasLoaded.current) { try { await handleSaveProjectDirectly(); } catch (e) { /* se crea igual */ } }
          const hoy = new Date().toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          // 40 caracteres, no 60: el nombre se vuelve carpeta, y la ruta de cada clip del montaje
          // (build/local-mix/<uuid>/<uuid>-N.mp4) suma ~90 más. MEDIDO en el banco: pasado el límite
          // de 260 de Windows, Chromium da «Format error» y el reproductor se queda negro.
          const nombre = run.fuente === 'tendencias' && crearNoticia ? crearNoticia.titulo.slice(0, 40).trim()
            : run.fuente === 'enlace' ? `Video desde enlace ${hoy}`
            // El nombre del vídeo, sin extensión, sin lo que Windows no deja en una carpeta y SIN EMOJIS: los
            // títulos bajados de TikTok traen muchos (los 3 del banco, «🇫🇷 France vs England 🇬🇧 🤯…»), y
            // cortar a 40 por la mitad de uno deja medio carácter en el nombre de la carpeta.
            : run.fuente === 'archivo' ? (Array.from(('Video ' + ((run.video || '').replace(/\\/g, '/').split('/').pop() || '').replace(/\.[^.]+$/, '')
                .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}️‍]/gu, ' ')
                .replace(/[\\/:*?"<>|¿¡!.,;]+/g, ' ').replace(/\s+/g, ' ').trim())).slice(0, 40).join('').trim() || `Video de tu PC ${hoy}`)
            : run.fuente === 'idea' ? ('Idea ' + run.textoFuente.replace(/[\\/:*?"<>|¿¡!.,;]+/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 40).trim()
            : `Guion propio ${hoy}`;
          // El director que John tenga elegido se conserva: un proyecto nuevo vuelve al de por
          // defecto, y con Visuales eso es ChatGPT aunque él trabaje con Gemini o Claude.
          const directorElegido = { providerId: directorProviderId, modelId: directorModelId };
          if (!await handleCreateProject(nombre)) { crearFallar('No se pudo crear el proyecto nuevo.'); return; }
          // `handleCreateProject` deja los ajustes por defecto; se ponen los de esta pantalla.
          setDirectorProviderId(directorElegido.providerId); setDirectorModelId(directorElegido.modelId);
          setAspectRatio(run.detective ? (run.detectiveVertical ? 'vertical' : 'horizontal') : crearFormato); setFormatSelectionConfirmed(true);
          // El estilo de Visuales elegido en esta pantalla pasa al proyecto, que es de donde lo lee el orquestador.
          setVisualsEstilo(crearFormato === 'vertical' ? crearEstiloVisuales : 'plantillas');
          // Y el de Motion igual: un proyecto nuevo nace en Automático, y aquí manda lo elegido en esta pantalla.
          setMotionEstilo(crearEstiloMotion);
          // «Vídeos cortos»: el reparto lo pone el estilo, no las barras. Las barras quedan con el del CUERPO
          // (es el que el montaje usa fuera del cierre, y el que hace que se prepare stock, Visuales y Motion);
          // el del cierre lo aplica el montaje con el texto del cierre (fase 3 de docs/ESTILO-VIDEOS-CORTOS.md).
          if (run.cortos) {
            const w = crearPesosEfectivos.map(() => 0);
            w[ORIGINAL] = MEZCLA_CUERPO.original; w[STOCK] = MEZCLA_CUERPO.stock;
            w[VISUALES] = MEZCLA_CUERPO.visuals; w[MOTION] = MEZCLA_CUERPO.motion;
            setTimelineWeights(w);
          } else setTimelineWeights(crearPesosEfectivos.slice());
          setMinutosGuion(run.minutos);
          setTransitionsPercent(crearTransiciones);
          setCrearTransiciones(TRANSICIONES_CREAR); // el siguiente vídeo vuelve a empezar en 50 %
          if (!conVideoDeOrigen(run.fuente)) setOriginalTranscriptText(run.textoFuente);
          // GUION PROPIO: «como el original» lo usa tal cual; con una duración se ajusta a ella con
          // la misma reescritura, en tres versiones, igual que una noticia.
          if (run.fuente === 'guion' && run.minutos == null) {
            const g = run.textoFuente;
            crearSiSigue('elegir', { propuestas: [{ texto: g }], elegida: 0, texto: g });
          } else {
            crearSiSigue(conVideoDeOrigen(run.fuente) ? 'descargar' : conPlanLegal(run.estilo) ? 'plan' : 'guiones');
          }
          return;
        }

        if (run.paso === 'descargar' && run.fuente === 'archivo') {
          // UN VÍDEO DEL PC: no se descarga nada. Se mide aquí, con el mismo reproductor que lo va a enseñar:
          // si lo borraron o lo movieron, o no es un vídeo que se pueda abrir, se para con el motivo en vez
          // de dejar que Whisper falle más tarde y sin decir por qué.
          const ruta = run.video || '';
          if (!ruta) { crearFallar('Falta el vídeo de tu PC: vuelve a elegirlo.'); return; }
          crearDetalle('Poniendo tu vídeo en el proyecto…');
          const url = rutaAUrl(ruta);
          const duracion = await new Promise<number>(res => {
            const v = document.createElement('video');
            const fin = (s: number) => { clearTimeout(plazo); v.removeAttribute('src'); v.load(); res(s); };
            const plazo = setTimeout(() => fin(-1), 15000);
            v.preload = 'metadata';
            v.onloadedmetadata = () => fin(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : -1);
            v.onerror = () => fin(-1);
            v.src = url;
          });
          if (!sigueAqui()) return;
          if (duracion <= 0) { crearFallar(`No se pudo abrir el vídeo:\n${ruta}\n¿Lo moviste o lo borraste? Vuelve a elegirlo.`); return; }
          const nombre = ruta.replace(/\\/g, '/').split('/').pop() || 'video';
          usarDescarga({ nombre, ruta, url, durationSeconds: duracion });
          crearSiSigue('transcribir', { video: ruta });
          return;
        }

        if (run.paso === 'descargar') {
          crearDetalle('Descargando el video…');
          // El enlace del propio encadenado: al seguir tras un apagón, la caja de texto ya está vacía.
          const r = await window.electronAPI.descargarVideo({ url: (run.enlace || crearEnlace).trim(), carpeta: 'ideas' });
          if (!sigueAqui()) return;
          if (!r || !r.success || !r.filePath) { crearFallar((r && r.error) || 'No se pudo descargar el video.'); return; }
          const lista = await window.electronAPI.listarDescargas({ carpeta: 'ideas' });
          const item: any = (lista && lista.success ? lista.items : []).find((i: any) => i.ruta === r.filePath)
            || { nombre: r.filePath.replace(/\\/g, '/').split('/').pop() || 'video', ruta: r.filePath, bytes: 0 };
          usarDescarga(item);
          crearSiSigue('transcribir', { video: r.filePath });
          return;
        }

        if (run.paso === 'transcribir') {
          if (!run.video) { crearFallar('Falta el video descargado.'); return; }
          // Al seguir tras un corte, si la transcripción ya terminó (está guardada en el proyecto) no se repite.
          if (run.reanudado && correccionTranscripcion && transcriptSegments.length > 0) {
            crearSiSigue(conPlanLegal(run.estilo) ? 'plan' : 'guiones');
            return;
          }
          // Se limpia lo de un intento anterior: un «Error:» viejo pararía este al instante.
          setTranscriptionStatus('');
          setCorreccionTranscripcion(null);
          crearDetalle('Transcribiendo con Whisper…');
          window.electronAPI.startTranscription(run.video);
          return; // lo termina el vigilante de abajo, que mira la transcripción
        }

        if (run.paso === 'plan') {
          // EL PLAN LEGAL POR ESCENAS (receta «legal-actos»), de una vez: escenas, fiscal, penas, gancho y giro
          // (un minuto y medio). Se guarda en el proyecto; «Reintentar» lo rehace entero.
          if (run.planLegal) { crearSiSigue('guiones'); return; }
          const desdeVideo = conVideoDeOrigen(run.fuente);
          crearDetalle('Buscando las escenas donde se podría acusar a alguien…');
          const rp = await window.electronAPI.planLegalPreparar({
            segmentos: desdeVideo ? transcriptSegments.map(s => ({ start: s.start, end: s.end, text: s.text })) : undefined,
            texto: desdeVideo ? undefined : run.textoFuente, minutos: run.minutos === 3 ? 3 : 1, pais: run.pais, projectPath: proyecto || undefined })
            .catch((e: any) => ({ success: false, error: e?.message } as any));
          if (!sigueAqui()) return;
          if (crearRunRef.current?.cancelado || rp?.cancelado) { crearSiSigue('guiones'); return; }
          if (!rp || !rp.success || !rp.estado) { crearFallar(`No se pudo hacer el plan legal: ${(rp && rp.error) || 'sin respuesta'}`); return; }
          crearSiSigue('guiones', { planLegal: rp.estado });
          return;
        }

        if (run.paso === 'guiones') {
          const desdeVideo = conVideoDeOrigen(run.fuente);
          const texto = desdeVideo ? originalTranscriptText : run.textoFuente;
          if (!texto.trim()) { crearFallar('No hay texto del que escribir el guion.'); return; }
          // INVESTIGAR ANTES DE ESCRIBIR (fase 3). Una sola vez por video: «Rehacer los 3» reutiliza
          // el dosier. Si falla, NO para nada: los guiones salen del texto de origen y se avisa.
          let dosier = run.dosier;
          const avisos: string[] = [];
          if (run.investigar && !dosier) {
            crearDetalle('Investigando el tema en la web (alrededor de 1 minuto)…');
            const ri = await window.electronAPI.investigarTema({ tema: texto, pais: run.pais,
              idEstilo: run.estilo.id || undefined, projectPath: proyecto || undefined, minutos: run.minutos ?? null }).catch((e: any) => ({ success: false, error: e?.message } as any));
            if (!sigueAqui()) return;
            if (crearRunRef.current?.cancelado) { crearSiSigue('elegir'); return; }
            if (ri && ri.success && ri.dosier && ri.dosier.datos.length) dosier = ri.dosier;
            else if (run.fuente === 'idea') {
              // Sin datos no hay guion: con una idea, todos los hechos tienen que salir de aquí.
              crearFallar(`No se pudo investigar la idea (${(ri && ri.error) || 'no salió ningún dato comprobado'}).\nCon una idea, sin datos comprobados no se escribe el guion: reintenta o cambia la idea.`);
              return;
            }
            else avisos.push(`No se pudo investigar el tema (${(ri && ri.error) || 'no salió ningún dato comprobado'}): los guiones salen solo del texto de origen.`);
          }
          // ELEGIR LOS DATOS QUE ENCAJAN, una vez por vídeo (fase 4): «Rehacer los 3» la reutiliza. Sin
          // esto, con todo el dosier el guion forzaba leyes que no encajaban. Si falla, siguen todos.
          if (dosier && !dosier.eleccion) {
            crearDetalle('Eligiendo los datos que encajan con el tema…');
            const re = await window.electronAPI.elegirDatos({ tema: texto, dosier, minutos: run.minutos ?? null })
              .catch((e: any) => ({ success: false, error: e?.message } as any));
            if (!sigueAqui()) return;
            if (crearRunRef.current?.cancelado) { crearSiSigue('elegir'); return; }
            if (re && re.success && re.eleccion) dosier = { ...dosier, eleccion: re.eleccion };
            else avisos.push(`No se pudieron elegir los datos (${(re && re.error) || 'sin respuesta'}): el guion los recibe todos.`);
          }
          // EL PLAN LEGAL: ya viene hecho del paso «plan». Sin la receta no se entra aquí.
          const planLegal = run.planLegal;
          if (conPlanLegal(run.estilo) && !planLegal) { crearFallar('Falta el plan legal de este vídeo: vuelve a crearlo.'); return; }
          crearDetalle(planLegal ? `Escribiendo 2 guiones con el estilo «${run.estilo.nombre}», uno por ángulo…`
            : run.estilo.id ? `Escribiendo 3 guiones con el estilo «${run.estilo.nombre}»…` : 'Escribiendo 3 guiones con tu prompt maestro…');
          // Igual que `handleRewriteClick`: el gancho real del video (sus 5 primeras palabras las
          // limita el backend) y, si el texto es el corregido tal cual, no se vuelve a corregir.
          // Con «Vídeos cortos» no: la historia empieza por otro punto, y el gancho probado pide conservar el arranque.
          const ganchoOriginal = desdeVideo && !run.cortos ? ganchoDeSegmentos(transcriptSegments, 15) : undefined;
          // Lo que dura el original: con «como el original», es lo que dura la voz, y de ahí sale el cierre (25 %).
          const segundosOriginal = transcriptSegments.length ? Math.round(transcriptSegments[transcriptSegments.length - 1].end) : undefined;
          const yaCorregida = desdeVideo
            ? correccionTranscripcion?.aplicada === true && texto.replace(/\s+/g, ' ').trim() === textoDeSegmentos(transcriptSegments)
            : true;
          const pedir = (version: number, orden?: OrdenCortos): Promise<Propuesta> => window.electronAPI.rewriteTranscript({
            text: texto, minutos: run.minutos ?? undefined, ganchoOriginal, yaCorregida, vozClonada: selectedVoiceId.startsWith('omnivoice:'),
            idEstilo: run.estilo.id || undefined, dosier: dosier || undefined, esIdea: run.fuente === 'idea' || undefined,
            planLegal: planLegal || undefined, versionLegal: planLegal ? version : undefined,
            videosCortos: orden ? { orden, segundosOriginal } : undefined })
            .then(r => r && r.success && r.data && r.data.trim()
              ? { texto: r.data.trim(), avisos: r.revisionLegal?.fallosFinales.length ? r.revisionLegal.fallosFinales : undefined, ...(orden ? { orden } : {}) }
              : { texto: '', error: (r && r.error) || 'Sin respuesta', ...(orden ? { orden } : {}) })
            .catch((e: any) => ({ texto: '', error: e?.message || 'Sin respuesta', ...(orden ? { orden } : {}) }));
          // Tres a la vez: la reescritura usa temperatura 0.7, así que salen distintas sin tocar el prompt. Con el
          // plan legal, dos, cada una con su ángulo, y John elige leyendo su inicio. Con «Vídeos cortos», tres, cada
          // una contada en su orden (A desde el final, B desde la mitad, C libre).
          const propuestasBrutas = await Promise.all(planLegal ? [pedir(0), pedir(1)]
            : run.cortos && desdeVideo ? ORDENES_CORTOS.map(o => pedir(0, o)) : [pedir(0), pedir(0), pedir(0)]);
          // EL GUION TIENE QUE SALIR EN ESPAÑOL (12-11-2026). MEDIDO: con un vídeo en inglés, una propuesta de cada
          // varias dejaba una frase en inglés al principio. Si una propuesta sale en otro idioma, se vuelve a pedir
          // UNA vez; si vuelve a salir igual, se enseña con un aviso en vez de pasar en silencio.
          const propuestas = await Promise.all(propuestasBrutas.map(async (pr, k) => {
            if (!pr.texto || pr.error || esEspanol(pr.texto)) return pr;
            const otra = await (planLegal ? pedir(k) : run.cortos && desdeVideo ? pedir(0, ORDENES_CORTOS[k]) : pedir(0));
            if (otra.texto && esEspanol(otra.texto)) return otra;
            return { ...pr, avisos: [...(pr.avisos || []), 'Esta propuesta sale en otro idioma (revísala antes de seguir).'] };
          }));
          if (!sigueAqui()) return;
          const primera = propuestas.findIndex(p => !p.error);
          if (primera === -1) { setCrearRun(r => r ? { ...r, dosier, planLegal } : r); crearFallar('Ninguna de las 3 propuestas salió: ' + propuestas[0].error); return; }
          // Lo que la revisión del plan legal no pudo arreglar se enseña, por propuesta: no para nada.
          const avisosLegales = propuestas.flatMap((pr, i) => (pr.avisos || []).map(a => `Propuesta ${String.fromCharCode(65 + i)}: ${a}`));
          crearSiSigue('elegir', { propuestas, elegida: primera, texto: propuestas[primera].texto, dosier, planLegal, avisos: [...run.avisos, ...avisos, ...avisosLegales] });
          return;
        }

        if (run.paso === 'voz') {
          // SEGUIR TRAS UN CORTE SIN PAGAR DOS VECES LA VOZ: si el corte llegó cuando la voz ya estaba
          // hecha (se guarda en el proyecto), se usa esa en vez de pedir otra a ElevenLabs. Solo al
          // reanudar: en el camino normal, «Seguir» siempre genera una voz nueva.
          const hecha = generatedVoices[0];
          if (run.reanudado && hecha && hecha.filePath && hecha.text.trim() === run.texto.trim()) {
            crearSiSigue('montaje', { vozColocada: timelineVideoClips.some(c => c.type === 'audio' && c.path === hecha.filePath) });
            return;
          }
          crearDetalle('Generando la voz con ElevenLabs y transcribiéndola…');
          const antes = generatedVoices[0]?.id;
          await handleGenerateVoiceClick();
          await new Promise(r => setTimeout(r, 0));
          if (!sigueAqui()) return;
          const vista = crearVistaRef.current;
          const nueva = vista.generatedVoices[0];
          if (nueva && nueva.id !== antes) { crearSiSigue('montaje', { vozColocada: false }); return; }
          if (vista.voiceGenerationError) { crearFallar(vista.voiceGenerationError); return; }
          // Ni voz ni error: John dijo que no en el aviso previo a la voz. Vuelve al guion.
          crearIr('elegir', { avisos: ['No se generó la voz. Revisa el guion y vuelve a pulsar «Seguir».'] });
          return;
        }

        if (run.paso === 'montaje' && run.detective) {
          // ESTILO DETECTIVE: el montaje de mezcla no se usa; la voz va dentro de la mezcla del estilo.
          crearIr('detective');
          return;
        }

        if (run.paso === 'detective') {
          // EL MOTOR DE `detective/` (docs/ESTILO-DETECTIVE.md): contexto, director, búsqueda verificada, dibujo y
          // sonidos. Usa la voz y SUS palabras con tiempo (las que dejó Whisper al generarla): no se transcribe otra vez.
          const voz = generatedVoices[0];
          if (!voz || !voz.filePath) { crearFallar('No hay voz generada.'); return; }
          if (!newAudioSegments.some(sg => sg.words && sg.words.length)) {
            crearFallar('La voz no tiene sus palabras con tiempo (la transcripción de Whisper de la voz). Vuelve a generar la voz.');
            return;
          }
          crearDetalle('🕵️ Detective: preparando…');
          try { await handleSaveProjectDirectly(); } catch (e) { /* lo que importa va en la llamada */ }
          const quitar = window.electronAPI.onDetectiveProgreso?.(m => crearDetalle(m));
          const rd = await window.electronAPI.detectiveCrear({ projectPath: proyecto || '', vozPath: voz.filePath, segmentos: newAudioSegments, guion: run.texto,
            vertical: run.detectiveVertical === true })
            .catch((e: any) => ({ success: false, error: e?.message } as any));
          quitar?.();
          if (!sigueAqui()) return;
          if (crearRunRef.current?.cancelado) { crearSiSigue('listo'); return; }
          if (!rd || !rd.success || !rd.resultado) { crearFallar('Detective: ' + ((rd && rd.error) || 'sin respuesta')); return; }
          const res = rd.resultado;
          const sello = Date.now();
          // Cada escena es un clip suelto (se puede borrar o mover) y el audio es la voz con los efectos y la cama.
          const escenas: TimelineClip[] = res.escenas.map((e: { id: string; ruta: string; inicio: number; duracion: number; texto: string }) => ({
            id: `detective-${sello}-${e.id}`, name: `🕵️ ${e.id}`, startSeconds: e.inicio, durationSeconds: e.duracion,
            origDurationSeconds: e.duracion, segmentStartOffset: 0, type: 'video', path: e.ruta, url: rutaAUrl(e.ruta), text: e.texto,
          }));
          const audio: TimelineClip = {
            id: `detective-${sello}-audio`, name: 'Voz + sonidos (Detective)', startSeconds: 0, durationSeconds: res.duracion,
            origDurationSeconds: res.duracion, type: 'audio', path: res.audio, url: rutaAUrl(res.audio),
          };
          const updated = [...escenas, audio];
          setTimelineVideoClips(updated);
          pushHistory(updated);
          const avisos: string[] = [];
          if (res.sin_material.length) avisos.push(`Detective: ${res.sin_material.length} de ${res.piezas} imágenes no se encontraron o no pasaron la verificación; esas escenas van con menos material.`);
          if (res.fotos_de_prensa.length) avisos.push(`Detective: hay fotos de prensa (${res.fotos_de_prensa.join(', ')}); no son libres, revisa antes de publicar.`);
          setCrearRun(r => r ? { ...r, paso: 'listo', detalle: '', intento: r.intento + 1, avisos } : r);
          return;
        }

        if (run.paso === 'montaje') {
          if (!run.vozColocada) {
            // La voz al principio, sola: el montaje cuadra las escenas con ella.
            const voz = generatedVoices[0];
            if (!voz) { crearFallar('No hay voz generada.'); return; }
            const clipVoz: TimelineClip = {
              id: `timeline-voice-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
              name: `Voz - ${voz.speaker}`, startSeconds: 0,
              durationSeconds: voz.durationSeconds || Math.max(2, Math.ceil(voz.text.split(/\s+/).filter(Boolean).length / 2.5)),
              type: 'audio', url: voz.audioUrl, path: voz.filePath
            };
            const updated = [...timelineVideoClips.filter(c => c.type !== 'audio'), clipVoz];
            setTimelineVideoClips(updated);
            pushHistory(updated);
            crearIr('montaje', { vozColocada: true });
            return;
          }
          crearDetalle('Montando: director, stock, visuales y motion. Tarda unos minutos…');
          const versionAntes = activeVersionId;
          // «Vídeos cortos»: el último párrafo del guion es el cierre (lo pide el bloque del guionista).
          await handleLocalMixBuild(run.cortos ? { cierre: cierreDelGuion(run.texto) } : undefined);
          await new Promise(r => setTimeout(r, 0));
          if (!sigueAqui()) return;
          const vista = crearVistaRef.current;
          if (vista.activeVersionId.startsWith('local-mix-') && vista.activeVersionId !== versionAntes) {
            // «Vídeos cortos»: después del montaje van las pegatinas (fase 5), que necesitan saber qué clips son del original.
            setCrearRun(r => r ? { ...r, paso: r.cortos ? 'pegatinas' : 'listo', detalle: '', intento: r.intento + 1,
              avisos: vista.generationError ? [vista.generationError] : [] } : r);
          } else {
            crearFallar(vista.generationError || 'El montaje no devolvió clips.');
          }
          return;
        }

        if (run.paso === 'pegatinas') {
          // IMÁGENES RECORTADAS ENCIMA DE LOS CLIPS DEL ORIGINAL (docs/ESTILO-VIDEOS-CORTOS.md, fase 5). El montaje ya
          // está hecho y guardado; si esto falla, el vídeo sigue valiendo sin ellas: se avisa y se termina.
          crearDetalle('Pegatinas: eligiendo, buscando y verificando una imagen por clip de tu vídeo (1-3 minutos)…');
          try { await handleSaveProjectDirectly(); } catch (e) { /* lo lee del disco; si no se guardó, usa lo último guardado */ }
          const quitar = window.electronAPI.onPegatinasProgreso?.(m => crearDetalle(m));
          const rp = await window.electronAPI.pegatinasPreparar({ projectPath: proyecto || '' })
            .catch((e: any) => ({ success: false, error: e?.message } as any));
          quitar?.();
          if (!sigueAqui()) return;
          if (rp && rp.manifiesto) setPegatinas(rp.manifiesto);
          const aviso = rp && rp.success
            ? `Pegatinas: ${rp.motivo}.` + (rp.manifiesto?.sinImagen.length ? ` Sin imagen: ${rp.manifiesto.sinImagen.map((s: any) => '«' + String(s.frase).slice(0, 40) + '» (' + s.motivo + ')').join(', ')}.` : '')
            : `Pegatinas: no se pusieron (${(rp && rp.error) || 'sin respuesta'}). El vídeo está montado igual.`;
          // Los avisos de una búsqueda anterior de imágenes se quitan: «Volver a buscar» no los va apilando.
          setCrearRun(r => r ? { ...r, paso: 'listo', detalle: '', intento: r.intento + 1, imagenes: true,
            avisos: [...r.avisos.filter(a => !a.startsWith('Pegatinas:')), aviso] } : r);
          return;
        }
      } catch (e: any) {
        crearFallar(e?.message || String(e));
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crearRun, activeProjectPath]);

  // ── SEGUIR TRAS UN APAGÓN: el encadenado se guarda en su proyecto cada vez que cambia ──
  // (`crear-ia.json`, ver src/main/crear-ia-guardado.ts). Lo que cambia cada segundo -- el texto de
  // «qué se está haciendo», «puliendo», «cancelado» -- no cuenta: solo se escribe cuando avanza el
  // paso, llega un error, salen las propuestas o John retoca el guion elegido. Con un respiro de
  // medio segundo para no escribir en cada tecla.
  const crearGuardadoRef = React.useRef('');
  useEffect(() => {
    const run = crearRun;
    if (!run || !run.proyecto) return;
    const { detalle: _d, puliendo: _p, cancelado: _c, ...resto } = run;
    const firma = JSON.stringify(resto);
    if (firma === crearGuardadoRef.current) return;
    const proyecto = run.proyecto;
    const t = setTimeout(() => {
      crearGuardadoRef.current = firma;
      void window.electronAPI.crearIaGuardar?.({ projectPath: proyecto, estado: resto }).catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [crearRun]);
  /** El encadenado se acabó sin terminar (cancelado, o cerrado para seguir a mano): no se vuelve a ofrecer. */
  const crearOlvidar = (run: EstadoCrear | null) => {
    if (run?.proyecto) void window.electronAPI.crearIaCerrar?.({ projectPath: run.proyecto, como: 'descartado' }).catch(() => {});
  };

  // AL TERMINAR, EL REPRODUCTOR ENSEÑA EL PRIMER CLIP. El montaje cambia el timeline pero no
  // `activeVideoUrl`, y con ella vacía el <video> no se pinta hasta mover el cursor -- es lo mismo
  // que arregla `handleOpenProject` al reabrir --.
  useEffect(() => {
    if (!crearRun || crearRun.paso !== 'listo') return;
    const primero = timelineVideoClips.filter(c => c.type === 'video' && (c.url || c.path))
      .sort((a, b) => (a.startSeconds || 0) - (b.startSeconds || 0))[0];
    if (primero) { setActiveVideoUrl(primero.url || rutaAUrl(primero.path!)); setIsPlaying(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crearRun?.paso, crearRun?.id]);

  // EL FIN DE LA TRANSCRIPCIÓN LO DICE SU PROPIO ESTADO. El oyente de Whisper no se toca (está en la
  // lista de NO TOCAR): se mira lo que deja escrito. Terminado = la corrección dio su veredicto.
  useEffect(() => {
    const run = crearRun;
    if (!run || run.paso !== 'transcribir' || run.error) return;
    if (transcriptionStatus.startsWith('Error')) { crearFallar(transcriptionStatus); return; }
    if (correccionTranscripcion && transcriptSegments.length > 0) { crearSiSigue(conPlanLegal(run.estilo) ? 'plan' : 'guiones'); return; }
    if (!isTranscribing && transcriptionStatus === 'Transcripción completada con éxito.' && transcriptSegments.length === 0) {
      crearFallar('Whisper no encontró voz que transcribir en el video.'); return;
    }
    if (transcriptionStatus) crearDetalle(transcriptionStatus);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crearRun, isTranscribing, transcriptionStatus, correccionTranscripcion, transcriptSegments]);

  const crearPulir = async () => {
    const run = crearRunRef.current;
    if (!run || run.puliendo || !run.texto.trim()) return;
    setCrearRun(r => r ? { ...r, puliendo: true } : r);
    try {
      const r = await window.electronAPI.pulirGuion({ guion: run.texto });
      setCrearRun(x => x ? { ...x, puliendo: false, texto: r && r.success && r.data ? r.data : x.texto,
        avisos: r && r.success ? x.avisos : [...x.avisos, r?.error || 'No se pudo pulir el guion.'] } : x);
    } catch (e: any) {
      setCrearRun(x => x ? { ...x, puliendo: false, avisos: [...x.avisos, e?.message || 'No se pudo pulir el guion.'] } : x);
    }
  };
  const crearSeguir = async () => {
    const run = crearRunRef.current;
    if (!run || !run.texto.trim()) return;
    let textoFinal = run.texto;
    try {
      setCrearRun(r => r ? { ...r, puliendo: true } : r);
      const pulido = await window.electronAPI.pulirGuion({ guion: textoFinal });
      if (pulido && pulido.success && pulido.data && pulido.data.trim()) {
        textoFinal = pulido.data;
      }
    } catch { /* seguir con el texto actual si falla el pulido */ }
    setCrearRun(r => r ? { ...r, puliendo: false, texto: textoFinal } : r);
    setAiScript(textoFinal);
    pushMilestone('Guión de Crear IA', { aiScript: textoFinal });
    crearIr('voz', { avisos: [] });
  };
  const crearCancelar = () => {
    const run = crearRunRef.current;
    if (!run) return;
    if (run.paso === 'elegir' || run.error) {
      // Lo elegido no se pierde: queda como guion del proyecto para seguir a mano. El plan legal ya
      // está guardado en el proyecto (plan-legal.json).
      if (run.texto.trim()) setAiScript(run.texto);
      crearOlvidar(run);
      setCrearRun(null); setAppMode('editor'); return;
    }
    // La investigación sí se puede cortar a medias: es un minuto y no ha gastado lo caro.
    if (run.paso === 'guiones') void window.electronAPI.investigarCancelar();
    // El plan legal también: se para entre un acto y el siguiente.
    if (run.paso === 'plan' || (run.paso === 'guiones' && run.planLegal)) void window.electronAPI.planLegalCancelar();
    // Detective: son minutos de búsqueda y dibujo; se mata el proceso.
    if (run.paso === 'detective') void window.electronAPI.detectiveCancelar();
    setCrearRun(r => r ? { ...r, cancelado: true } : r);
  };
  // El avance del plan legal (escenas, fiscal, penas…), en la línea de lo que se está haciendo.
  useEffect(() => {
    if (!window.electronAPI?.onPlanLegalProgreso) return;
    return window.electronAPI.onPlanLegalProgreso(p => {
      const run = crearRunRef.current;
      if (!run || (run.paso !== 'plan' && run.paso !== 'guiones') || run.error || !p.detalle) return;
      crearDetalle(p.detalle + '…');
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const crearCerrar = () => {
    const run = crearRunRef.current;
    if (run && run.paso === 'elegir' && run.texto.trim()) setAiScript(run.texto);
    // Cerrar a medias es seguir a mano: no se vuelve a ofrecer «¿Seguir?». Si ya estaba listo, da igual.
    if (run && run.paso !== 'listo') crearOlvidar(run);
    setCrearRun(null); setAppMode('editor');
  };

  // ── AL ABRIR UN PROYECTO: «¿Seguir donde se quedó?» ──
  // Se mira DESPUÉS de cargarlo (el encadenado necesita el proyecto ya puesto) y con las funciones
  // del render ACTUAL: un `handleLocalMixBuild` de antes de cargar montaría con los ajustes del
  // proyecto anterior. Por eso pasa por un ref.
  const NOMBRE_PASO: Record<string, string> = { descargar: 'bajar el vídeo', transcribir: 'transcribir', plan: 'el plan legal',
    guiones: 'escribir los guiones', elegir: 'elegir el guion', voz: 'la voz', montaje: 'el montaje', pegatinas: 'las pegatinas' };
  const ofrecerSeguirRef = React.useRef<(p: string) => Promise<void>>(async () => {});
  ofrecerSeguirRef.current = async (projectPath: string) => {
    // Otro «Crear con IA» en marcha en esta ventana: no se le pisa.
    const enMarcha = crearRunRef.current;
    if (enMarcha && enMarcha.paso !== 'listo' && !enMarcha.error) return;
    const r = await window.electronAPI.crearIaLeer?.({ projectPath }).catch(() => null);
    if (activeProjectPathRef.current !== projectPath) return;
    const e = r && r.success ? r.estado : null;
    if (e) {
      const seguir = window.confirm(`Este vídeo de «Crear con IA» se quedó en: ${NOMBRE_PASO[e.paso] || e.paso}` +
        (e.error ? ' (con un error).' : '.') + '\n\n¿Seguir desde ahí? Lo que ya estaba hecho no se repite.' +
        '\n\nCancelar = dejarlo como está y no volver a preguntar.');
      if (activeProjectPathRef.current !== projectPath) return;
      if (seguir) {
        setCrearRun({ ...e, proyecto: projectPath, detalle: '', puliendo: false, cancelado: false, reanudado: true, intento: (e.intento || 0) + 1 });
        setAppMode('crear');
      } else void window.electronAPI.crearIaCerrar?.({ projectPath, como: 'descartado' }).catch(() => {});
      return;
    }
    const m = await window.electronAPI.montajeCortado?.({ projectPath }).catch(() => null);
    if (activeProjectPathRef.current !== projectPath || !m || !m.success || !m.cortado) return;
    const rehacer = window.confirm('El último montaje de este proyecto se cortó a medias (se fue la luz o se cerró Cipher).' +
      '\n\n¿Rehacerlo ahora? Lo que ya se bajó y el encuadre salen de la caché.' +
      '\n\nCancelar = dejarlo así y no volver a preguntar.');
    if (activeProjectPathRef.current !== projectPath) return;
    if (rehacer) void handleLocalMixBuildRef.current();
    else void window.electronAPI.montajeCortadoDescartar?.({ projectPath, id: m.cortado.id }).catch(() => {});
  };

  // Panel drag-resize handlers
  const handleLibraryResizeMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const handleMouseMove = (moveEvent: MouseEvent) => {
      // Size limits: minWidth 200px, maxWidth 500px
      const newWidth = Math.max(200, Math.min(500, moveEvent.clientX));
      setLibraryWidth(newWidth);
    };
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleToolsResizeMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const handleMouseMove = (moveEvent: MouseEvent) => {
      // Size limits: minWidth 200px, maxWidth 500px
      const newWidth = Math.max(200, Math.min(500, window.innerWidth - moveEvent.clientX));
      setToolsWidth(newWidth);
    };
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleTimelineResizeMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const handleMouseMove = (moveEvent: MouseEvent) => {
      // Size limits: minHeight 150px, maxHeight 500px
      const newHeight = Math.max(150, Math.min(500, window.innerHeight - moveEvent.clientY));
      setTimelineHeight(newHeight);
    };
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };



  const formatDuration = (seconds: number): string => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const frames = Math.floor((seconds % 1) * 24); // mock 24 fps
    const pad = (num: number) => String(num).padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
  };

  const formatSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const processFiles = (filesList: File[]) => {
    filesList.forEach(file => {
      const nameLower = file.name.toLowerCase();
      const isVideo = file.type.startsWith('video/') || nameLower.endsWith('.mp4') || nameLower.endsWith('.mov') || nameLower.endsWith('.mkv') || nameLower.endsWith('.avi') || nameLower.endsWith('.webm');
      const isAudio = file.type.startsWith('audio/') || nameLower.endsWith('.mp3') || nameLower.endsWith('.wav') || nameLower.endsWith('.ogg') || nameLower.endsWith('.m4a') || nameLower.endsWith('.flac');
      if (!isVideo && !isAudio) {
        return;
      }

      // Ruta real en disco. Antes se caia en `file.name` cuando no habia ruta: un nombre
      // suelto sin carpeta, que falla mas tarde, en otro sitio y sin decir por que.
      const rutaReal = window.electronAPI.rutaDeFichero(file) || (file as any).path || '';
      if (!rutaReal) {
        alert(`No se pudo obtener la ruta de "${file.name}". Importalo desde el boton de archivo.`);
        return;
      }

      // file:// en vez de URL.createObjectURL: el blob muere con la pagina que lo creo, y al
      // reabrir el proyecto el clip apuntaba a una referencia muerta.
      const url = rutaAUrl(rutaReal);
      const element = isAudio ? document.createElement('audio') : document.createElement('video');
      element.src = url;
      element.onloadedmetadata = () => {
        let duration = element.duration;
        if (isNaN(duration) || !isFinite(duration) || duration <= 0) {
          duration = 10;
        }
        const formattedDuration = formatDuration(duration);
        const clipId = Math.random().toString();
        
        const newClip: Clip = {
          id: clipId,
          name: file.name,
          duration: formattedDuration,
          durationSeconds: duration,
          type: isAudio ? 'audio' : 'video',
          path: rutaReal,
          size: formatSize(file.size),
          url: url
        };

        const updatedClips = [newClip, ...clips];
        setClips(updatedClips);

        // Automatically add video clips to Video v1 track and load into preview canvas
        if (isVideo) {
          setActiveVideoUrl(url);
          setIsPlaying(false);
          
          const lastClip = timelineClipsRef.current[timelineClipsRef.current.length - 1];
          const startSeconds = lastClip ? (lastClip.startSeconds + lastClip.durationSeconds + 2) : 0;
          const updated = [...timelineClipsRef.current, {
            id: `timeline-${Math.random()}`,
            name: file.name,
            startSeconds,
            durationSeconds: duration,
            type: 'video' as const,
            path: rutaReal,
            url: url,
            category: 'original'
          }];
          setTimelineVideoClips(updated);
          pushMilestone('Video importado', {
            clips: updatedClips,
            timelineVideoClips: updated
          });
        }
      };
    });
  };

  const addClipToTimeline = (clip: Clip) => {
    const lastClip = timelineVideoClips[timelineVideoClips.length - 1];
    const startSeconds = lastClip ? (lastClip.startSeconds + lastClip.durationSeconds + 2) : 0;
    
    let cat = clip.category;
    if (!cat && libraryTab) {
      const tabLower = libraryTab.toLowerCase();
      if (tabLower === 'principal' || tabLower === 'originales') {
        cat = 'original';
      } else {
        cat = tabLower;
      }
    }

    const updated = [...timelineVideoClips, {
      id: `timeline-${Math.random()}`,
      name: clip.name,
      startSeconds,
      durationSeconds: clip.durationSeconds,
      type: clip.type,
      path: clip.path,
      url: clip.url,
      category: cat,
      thumbnailUrl: clip.thumbnailUrl
    }];
    setTimelineVideoClips(updated);
    pushHistory(updated);
  };

  const handleClipClick = (clip: Clip) => {
    if (clip.url) {
      setActiveVideoUrl(clip.url);
    } else {
      setActiveVideoUrl(null);
    }
    setIsPlaying(false);
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      processFiles(Array.from(e.target.files));
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      processFiles(Array.from(e.dataTransfer.files));
    }
  };
  
  useEffect(() => {
    // Listen for the active message from Main Process using the Preload bridge API
    if (window.electronAPI && typeof window.electronAPI.onMainMessage === 'function') {
      const unsubscribe = window.electronAPI.onMainMessage((time: string) => {
        setMainProcessTime(time)
      })
      return () => unsubscribe()
    }
  }, [])

  // ── VARIAS VENTANAS (fase 2) ──────────────────────────────────────────────────────────────────
  // El nombre del proyecto en la barra de la ventana y en la de tareas de Windows: con dos o tres
  // ventanas abiertas, es lo que dice cuál es cuál.
  useEffect(() => {
    document.title = tituloDeVentana(activeProjectPath ? activeProjectName : null);
  }, [activeProjectPath, activeProjectName]);
  // La tira de ventanas de la barra de arriba: todas las ventanas de Cipher abiertas, cuál es esta y
  // cuál tiene un vídeo en marcha. Pulsar otra la trae delante.
  const [ventanasCipher, setVentanasCipher] = useState<EstadoVentanas>({ yo: -1, ventanas: [] });
  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.ventanasLista) return;
    let vivo = true;
    api.ventanasLista().then(e => { if (vivo && e) setVentanasCipher(e); }).catch(() => {});
    const quitar = api.onVentanasCambiaron?.(e => setVentanasCipher(e));
    return () => { vivo = false; quitar?.(); };
  }, []);
  // Si esta ventana tiene un vídeo en marcha, se lo dice al proceso principal: así pregunta antes de
  // cerrarla y no deja que otra vacíe la caché de stock mientras tanto.
  const ventanaTrabajando = crearEnMarcha || isGeneratingAssets || isExporting || isGeneratingVoice || isTranscribing ||
    isCuttingClips || isGenerandoIa || isSubtitling || isRewriting;
  useEffect(() => {
    window.electronAPI?.marcarTrabajo?.(ventanaTrabajando).catch(() => {});
  }, [ventanaTrabajando]);
  const handleAbrirVentana = async () => {
    try {
      const res = await window.electronAPI.abrirVentana();
      if (!res?.success) alert(res?.error || 'No se pudo abrir otra ventana.');
    } catch (err: any) {
      alert('No se pudo abrir otra ventana: ' + (err?.message || err));
    }
  };
  const botonOtraVentana = (grande: boolean) => (
    <button
      onClick={handleAbrirVentana}
      className={grande
        ? 'text-xs font-semibold text-slate-300 hover:text-white px-4 py-2 rounded-xl hover:bg-[#1C1C1E] border border-[#3a3a3c] transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95'
        : 'text-[10px] bg-[#3a3a3c] hover:bg-slate-700 hover:text-indigo-400 text-slate-300 font-bold px-2 py-1 rounded-md border border-slate-700/50 active:scale-95 transition-all cursor-pointer flex items-center space-x-1'}
      title="Abre otra ventana de Cipher para trabajar en otro proyecto a la vez (como mucho 3)"
    >
      <span>＋ Ventana</span>
    </button>
  );
  // Con una sola ventana, solo el botón. Con dos o tres, la tira: una pestaña por ventana (la de esta,
  // resaltada) y un «＋» al final.
  const barraVentanas = (grande: boolean) => {
    const lista = ventanasCipher.ventanas;
    if (lista.length < 2) return botonOtraVentana(grande);
    const alto = grande ? 'text-xs px-3 py-2 rounded-xl' : 'text-[10px] px-2 py-1 rounded-md';
    return (
      <div className="flex items-center space-x-1" role="tablist" aria-label="Ventanas de Cipher abiertas">
        {lista.map(v => {
          const esta = v.id === ventanasCipher.yo;
          const nombre = v.nombre || 'Proyectos';
          return (
            <button
              key={v.id}
              role="tab"
              aria-selected={esta}
              onClick={() => { if (!esta) window.electronAPI.enfocarVentana(v.id).catch(() => {}); }}
              title={(esta ? 'Esta ventana: ' : 'Ir a la ventana: ') + nombre + (v.trabajando ? ' (tiene un vídeo en marcha)' : '')}
              className={`${alto} font-bold border transition-all active:scale-95 flex items-center space-x-1.5 ${
                esta ? 'bg-indigo-600 border-indigo-500 text-white cursor-default'
                     : 'bg-[#2c2c2e] border-slate-700/50 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer'}`}
            >
              {v.trabajando && <span className="w-2.5 h-2.5 rounded-full border border-white/30 border-t-white animate-spin" aria-hidden="true" />}
              <span className="max-w-[120px] truncate">{nombre}</span>
            </button>
          );
        })}
        <button
          onClick={handleAbrirVentana}
          className={`${alto} font-bold bg-[#3a3a3c] hover:bg-slate-700 hover:text-indigo-400 text-slate-300 border border-slate-700/50 active:scale-95 transition-all cursor-pointer`}
          title="Abre otra ventana de Cipher para trabajar en otro proyecto a la vez (como mucho 3)"
          aria-label="Abrir otra ventana"
        >
          ＋
        </button>
      </div>
    );
  };

  if (activeProjectPath === null) {
    return (
      <div className="flex flex-col h-screen w-screen bg-[#020712] text-slate-100 overflow-hidden font-sans select-none relative">
        {/* Background glow effects */}
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-[#6366f1]/5 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-[#c084fc]/5 rounded-full blur-[120px] pointer-events-none" />
        
        {/* Header */}
        <header className="flex justify-between items-center px-8 py-4 bg-[#0D0D0F]/40 border-b border-slate-900/60 backdrop-blur-md">
          <div className="flex items-center space-x-3">
            <div className="bg-gradient-to-tr from-[#6366f1] to-[#c084fc] p-2 rounded-xl shadow-lg shadow-indigo-500/10">
              <Sparkles className="h-5 w-5 text-white animate-pulse" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-wider bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent uppercase">
                CIPHER STUDIO
              </h1>
              <p className="text-[10px] text-[#6366f1]/80 font-medium">AI VIDEO EDITOR • v1.0.0</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
          {barraVentanas(true)}
          <button
            onClick={handleOpenProject}
            className="text-xs font-semibold text-slate-300 hover:text-white px-4 py-2 rounded-xl hover:bg-[#1C1C1E] border border-[#3a3a3c] transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95"
          >
            <FolderOpen className="h-4 w-4 text-[#6366f1]" />
            <span>Abrir desde Archivo</span>
          </button>
          </div>
        </header>

        {/* Dashboard Content */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-8 py-10 flex flex-col space-y-8 overflow-hidden">
          {/* Hero Actions */}
          <div className="grid grid-cols-2 gap-6">
            <div 
              onClick={() => setShowNewProjectModal(true)}
              className="group bg-gradient-to-br from-slate-950 to-slate-900 hover:from-slate-900 hover:to-slate-950 border border-[#3a3a3c] hover:border-[#6366f1]/40 rounded-2xl p-8 flex flex-col justify-between items-start space-y-12 cursor-pointer shadow-xl transition-all duration-300 transform hover:-translate-y-1 hover:shadow-indigo-500/5"
            >
              <div className="bg-indigo-500/10 group-hover:bg-[#6366f1]/20 p-4 rounded-2xl transition-all duration-300">
                <Plus className="h-8 w-8 text-[#6366f1]" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-white mb-2 tracking-tight group-hover:text-indigo-350 transition-colors">
                  Nuevo Proyecto
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
                  Crea un nuevo proyecto en CIPHER Studio. Tus clips temporales y audios se guardarán de forma organizada.
                </p>
              </div>
            </div>

            <div 
              onClick={handleOpenProject}
              className="group bg-gradient-to-br from-slate-950 to-slate-900 hover:from-slate-900 hover:to-slate-950 border border-[#3a3a3c] hover:border-[#c084fc]/40 rounded-2xl p-8 flex flex-col justify-between items-start space-y-12 cursor-pointer shadow-xl transition-all duration-300 transform hover:-translate-y-1 hover:shadow-purple-500/5"
            >
              <div className="bg-purple-500/10 group-hover:bg-[#c084fc]/20 p-4 rounded-2xl transition-all duration-300">
                <FolderOpen className="h-8 w-8 text-[#c084fc]" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-white mb-2 tracking-tight group-hover:text-purple-350 transition-colors">
                  Abrir Proyecto
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
                  Busca un archivo <code className="font-mono text-[10px] text-purple-400">project-state.json</code> en tu sistema para reanudar tu edición anterior.
                </p>
              </div>
            </div>
          </div>

          {/* Recent Projects List */}
          <div className="flex-1 flex flex-col space-y-4 overflow-hidden">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-350 tracking-wider flex items-center space-x-2">
                <span className="w-1.5 h-3 bg-[#6366f1] rounded-full" />
                <span>PROYECTOS RECIENTES</span>
              </h3>
              <div className="flex items-center space-x-2.5">
                <button
                  onClick={handleClearGlobalStockCache}
                  className="text-[10px] bg-[#1C1C1E]/60 hover:bg-[#3a3a3c] border border-[#3a3a3c] text-slate-400 hover:text-white px-2 py-1 rounded-md transition-all cursor-pointer active:scale-95 font-medium"
                  title="Borrar todos los videos descargados de Pexels en disco para liberar espacio"
                >
                  Limpiar Caché Stock
                </button>
                <button
                  onClick={handleDeleteAllProjects}
                  className="text-[10px] bg-red-950/20 hover:bg-red-900/20 border border-red-900/30 hover:border-red-900/60 text-red-400 px-2 py-1 rounded-md transition-all cursor-pointer active:scale-95 font-medium"
                  title="Eliminar de forma permanente todos los proyectos y sus archivos"
                >
                  Eliminar Todo
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto pr-2 space-y-2.5">
              {projectsList.length === 0 ? (
                <div className="h-48 border border-dashed border-slate-900 rounded-2xl flex flex-col items-center justify-center space-y-2 bg-[#0D0D0F]/20">
                  <FolderOpen className="h-8 w-8 text-slate-600" />
                  <p className="text-xs text-slate-550 font-medium">Aún no tienes proyectos creados</p>
                </div>
              ) : (
                projectsList.map((project) => {
                  const formattedDate = new Date(project.date).toLocaleDateString('es-ES', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  });
                  
                  return (
                    <div 
                      key={project.id}
                      onClick={() => handleLoadProject(project.projectPath)}
                      className="group bg-[#0D0D0F]/60 hover:bg-[#1C1C1E] border border-slate-900 hover:border-[#3a3a3c] rounded-xl p-4 flex items-center justify-between cursor-pointer transition-all duration-200 animate-fade-in"
                    >
                      <div className="flex items-center space-x-4">
                        {/* Thumbnail or Placeholder */}
                        <div className="w-16 h-10 rounded-lg overflow-hidden bg-[#1C1C1E] flex-shrink-0 flex items-center justify-center border border-[#3a3a3c] relative group-hover:border-[#3a3a3c] transition-colors">
                          {project.thumbnailUrl ? (
                            <img src={project.thumbnailUrl} alt={project.name} className="w-full h-full object-cover" />
                          ) : (
                            <Video className="h-4 w-4 text-slate-500" />
                          )}
                        </div>
                        
                        <div>
                          <h4 className="text-xs font-bold text-white group-hover:text-[#6366f1] transition-colors leading-tight">
                            {project.name}
                          </h4>
                          <div className="flex items-center space-x-3 text-[10px] text-slate-500 font-medium mt-1">
                            <span className="font-mono">{formattedDate}</span>
                            <span className="w-1 h-1 rounded-full bg-slate-700" />
                            <span className="font-mono text-[#34d399]">{formatTimeMinutesSeconds(project.durationSeconds)}</span>
                          </div>
                        </div>
                      </div>

                      <button 
                        onClick={(e) => handleDeleteProject(project.projectPath, e)}
                        className="p-2 hover:bg-red-500/10 hover:text-red-405 text-slate-500 rounded-lg cursor-pointer active:scale-95 transition-all"
                        title="Eliminar proyecto"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </main>

        {/* New Project Modal */}
        {showNewProjectModal && (
          <div className="fixed inset-0 bg-[#0D0D0F]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[#020712] border border-[#3a3a3c] rounded-2xl w-full max-w-md p-6 space-y-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
              <h3 className="text-base font-extrabold text-white tracking-tight flex items-center space-x-2">
                <Sparkles className="h-4 w-4 text-[#6366f1] animate-pulse" />
                <span>Crear Nuevo Proyecto</span>
              </h3>
              
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-[#6366f1] uppercase tracking-wider">Nombre del Proyecto</label>
                <input 
                  type="text" 
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="Mi impresionante video..."
                  className="w-full bg-[#0D0D0F] border border-[#3a3a3c] focus:border-[#6366f1]/50 rounded-xl px-4 py-3 text-xs text-white placeholder-slate-650 outline-none transition-all font-sans"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleCreateProject(newProjectName || 'Nuevo Proyecto');
                    }
                  }}
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-2">
                <button 
                  onClick={() => {
                    setShowNewProjectModal(false);
                    setNewProjectName('');
                  }}
                  className="text-xs font-semibold text-slate-400 hover:text-white px-4 py-2 rounded-xl hover:bg-[#1C1C1E] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button 
                  onClick={() => handleCreateProject(newProjectName || 'Nuevo Proyecto')}
                  className="bg-indigo-650 hover:bg-[#6366f1] text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-all cursor-pointer shadow-lg shadow-indigo-600/10 active:scale-95"
                >
                  Crear Proyecto
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const firstVideoInLibrary = clips.find(c => c.type === 'video' || c.type === 'audio') || clips[0];

  if (typeof window !== 'undefined' && (window as any).__never) {
    console.log(durationSeconds, handleScrubberMouseDown, isTransitionActive, setIsTransitionActive, handleClearTransitions, handleBuildTransitions);
  }

  return (
    <div className="flex flex-col h-screen w-screen bg-[#1C1C1E] text-slate-100 overflow-hidden font-sans select-none">
      {/* Hidden File Input */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
        accept="video/*,audio/*" 
        multiple
        className="hidden" 
      />
      {/* Title Bar / Header */}
      <header className="flex justify-between items-center px-4 py-2 bg-[#242426] border-b border-[#3a3a3c] backdrop-blur-md">
        <div className="flex items-center space-x-5">
          <div className="flex items-center space-x-2">
            <div className="bg-gradient-to-tr from-indigo-500 to-violet-500 p-1.5 rounded-lg shadow-lg shadow-indigo-500/20">
              <Sparkles className="h-5 w-5 text-white animate-pulse" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-wider bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
                CIPHER STUDIO
              </h1>
              <p className="text-[10px] text-slate-500 font-medium">Editor de Video IA</p>
            </div>
          </div>

          {/* Close Project / Back to Dashboard Button */}
          <button 
            onClick={handleCloseProject}
            className="text-[10px] bg-[#3a3a3c] hover:bg-slate-700 hover:text-indigo-400 text-slate-300 font-bold px-2 py-1 rounded-md border border-slate-700/50 active:scale-95 transition-all cursor-pointer flex items-center space-x-1"
            title="Volver al inicio (Cierra y guarda el proyecto actual)"
          >
            <span>&larr; Proyectos</span>
          </button>
          {barraVentanas(false)}

          {activeProjectName && (
            <div className="flex items-center space-x-2.5 px-3 border-l border-[#3a3a3c]/80">
              <span className="text-xs font-bold text-slate-350 select-none tracking-wide">
                {activeProjectName}
              </span>
              <button
                onClick={handleSaveProjectDirectly}
                disabled={!isDirty && saveStatus === 'idle'}
                className={`text-[10px] font-bold px-2 py-1 rounded-md transition-all active:scale-95 flex items-center space-x-1 ${
                  isDirty
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer shadow-lg shadow-indigo-600/20'
                    : saveStatus === 'saving'
                    ? 'bg-amber-600 text-white cursor-wait'
                    : saveStatus === 'saved'
                    ? 'bg-emerald-600 text-white cursor-default'
                    : 'bg-[#3a3a3c] text-slate-500 cursor-not-allowed border border-slate-750/30'
                }`}
                title={
                  isDirty
                    ? 'Guardar cambios pendientes'
                    : saveStatus === 'saving'
                    ? 'Guardando...'
                    : saveStatus === 'saved'
                    ? '¡Guardado!'
                    : 'Sin cambios pendientes'
                }
              >
                <Save className="h-3 w-3" />
                <span>
                  {saveStatus === 'saving'
                    ? 'Guardando...'
                    : saveStatus === 'saved'
                    ? '¡Guardado!'
                    : 'Guardar'}
                </span>
              </button>
            </div>
          )}

          {/* Selector de Versiones del Timeline */}
          {timelineVersions.length > 0 && (
            <div className="flex items-center space-x-2 bg-[#0D0D0F]/40 px-2.5 py-1 rounded-lg border border-[#3a3a3c]/80 text-xs">
              <span className="text-[10px] text-slate-500 font-bold select-none uppercase tracking-wider">Versión:</span>
              <div className="relative flex items-center">
                <select
                  value={activeVersionId}
                  onChange={(e) => handleSelectTimelineVersion(e.target.value)}
                  className="bg-transparent text-slate-200 font-bold pr-6 outline-none appearance-none cursor-pointer hover:text-indigo-400 text-[11px] font-sans"
                >
                  {timelineVersions.map(v => (
                    <option key={v.id} value={v.id} className="bg-[#0D0D0F] text-slate-200 font-sans text-xs">
                      {v.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500 absolute right-0 pointer-events-none" />
              </div>
            </div>
          )}

          {/* File Dropdown Menu */}
          <div className="relative">
            <button 
              onClick={() => setIsFileMenuOpen(!isFileMenuOpen)}
              className="text-xs font-semibold text-slate-300 hover:text-white px-2.5 py-1 rounded-md hover:bg-[#3a3a3c]/80 border border-transparent hover:border-[#3a3a3c] transition-all flex items-center space-x-1"
            >
              <span>Archivo</span>
              <span className="text-[8px] text-slate-500">▼</span>
            </button>
            
            {isFileMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsFileMenuOpen(false)} />
                <div className="absolute left-0 mt-1 w-52 bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl shadow-2xl p-1.5 z-50 flex flex-col space-y-0.5 backdrop-blur-md">
                  <button 
                    onClick={() => {
                      setIsFileMenuOpen(false);
                      handleNewProject();
                    }}
                    className="w-full text-left text-[11px] text-slate-300 hover:text-white hover:bg-indigo-600 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    Nuevo Proyecto
                  </button>
                  <button 
                    onClick={() => {
                      setIsFileMenuOpen(false);
                      handleOpenProject();
                    }}
                    className="w-full text-left text-[11px] text-slate-300 hover:text-white hover:bg-indigo-600 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    Abrir proyecto
                  </button>
                  <button
                    onClick={() => {
                      setIsFileMenuOpen(false);
                      setShowVisualsStatus(true);
                      void refreshVisualsReadiness();
                    }}
                    className="w-full text-left text-[11px] text-slate-300 hover:text-white hover:bg-indigo-600 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    Estado de Visuales
                  </button>
                  <button 
                    onClick={() => {
                      setIsFileMenuOpen(false);
                      handleSaveProjectDirectly();
                    }}
                    className="w-full text-left text-[11px] text-slate-300 hover:text-white hover:bg-indigo-600 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    Guardar
                  </button>
                  <button 
                    onClick={() => {
                      setIsFileMenuOpen(false);
                      handleSaveProjectAs();
                    }}
                    className="w-full text-left text-[11px] text-slate-300 hover:text-white hover:bg-indigo-600 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    Guardar como
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center space-x-4">
          {/* IPC Bridge oculto - variable mantenida para el sistema */}
          <span className="hidden">{mainProcessTime}</span>

          {/* Auto-save Status Indicator */}
          <div className="flex items-center space-x-1.5 bg-[#0D0D0F]/40 px-2.5 py-1.5 rounded-xl border border-[#3a3a3c]/50 text-[10px]">
            <span className={`w-1.5 h-1.5 rounded-full ${
              saveStatus === 'saved' 
                ? 'bg-emerald-500 shadow-[0_0_6px_#10b981]' 
                : saveStatus === 'saving'
                ? 'bg-sky-500 animate-pulse shadow-[0_0_6px_#0ea5e9]'
                : saveStatus === 'error'
                ? 'bg-rose-500 shadow-[0_0_6px_#f43f5e]'
                : 'bg-emerald-500/60'
            }`} />
            <span className="text-slate-400 font-medium">
              {saveStatus === 'saving' ? 'Guardando...'
              : saveStatus === 'error' ? 'Error'
              : 'Guardado'}
            </span>
          </div>
 
          <button 
            onClick={handleTranscribeClick}
            className="flex items-center space-x-1.5 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-500/30 shadow-lg shadow-indigo-600/5 active:scale-95 transition-all"
          >
            <Sparkles className="h-3.5 w-3.5 animate-pulse" />
            <span>Transcribir con IA</span>
          </button>
 
          <button 
            onClick={() => setShowExportModal(true)}
            disabled={isExporting}
            className="flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-lg shadow-indigo-600/20 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? 'Exportando...' : 'Exportar'}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Workspace layout */}
      <main className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Side: Project Media & Library */}
        <section 
          style={{ width: `${libraryWidth}px` }} 
          className="bg-[#1C1C1E]/50 border-r border-[#3a3a3c]/80 flex flex-col flex-shrink-0 min-h-0 overflow-hidden"
        >
          <div className="p-2 border-b border-[#3a3a3c]/80">
            <div className="grid grid-cols-5 gap-1">
              <button
                onClick={() => setShowTrendsPanel(true)}
                className={`py-2.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  showTrendsPanel
                    ? 'bg-rose-500/25 border border-rose-400 text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.5)] ring-1 ring-rose-400/50'
                    : 'bg-[#242426] border border-[#3a3a3c] text-slate-400 hover:text-rose-300'
                }`}
              >
                📡 <span className="hidden xl:inline">Tendencias</span><span className="xl:hidden">Ideas</span>
              </button>
              <button
                onClick={() => setAppMode(appMode === 'crear' ? 'editor' : 'crear')}
                className={`py-2.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  appMode === 'crear'
                    ? 'bg-indigo-600 border border-indigo-400 text-white shadow-[0_0_12px_rgba(99,102,241,0.5)] ring-1 ring-indigo-400/50'
                    : 'bg-[#242426] border border-[#3a3a3c] text-slate-400 hover:text-indigo-300'
                }`}
              >
                ✦ Crear IA
              </button>
              <button
                onClick={() => { setShowVoiceStudio(!showVoiceStudio); if (!showVoiceStudio) { setShowImportPanel(false); setShowTransitionsPanel(false) } }}
                className={`py-2.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  showVoiceStudio
                    ? 'bg-violet-500/25 border border-violet-400 text-violet-300 shadow-[0_0_12px_rgba(139,92,246,0.5)] ring-1 ring-violet-400/50'
                    : 'bg-[#242426] border border-[#3a3a3c] text-slate-400 hover:text-violet-300'
                }`}
              >
                ✦ Voz
              </button>
              <button
                onClick={() => { setShowTransitionsPanel(!showTransitionsPanel); if (!showTransitionsPanel) { setShowImportPanel(false); setShowVoiceStudio(false) } }}
                className={`py-2.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  showTransitionsPanel
                    ? 'bg-sky-500/25 border border-sky-400 text-sky-300 shadow-[0_0_12px_rgba(14,165,233,0.5)] ring-1 ring-sky-400/50'
                    : 'bg-[#242426] border border-[#3a3a3c] text-slate-400 hover:text-sky-300'
                }`}
              >
                ✦ Efectos
              </button>
              <button
                onClick={() => { setShowImportPanel(!showImportPanel); if (!showImportPanel) setShowTransitionsPanel(false); }}
                className={`py-2.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  showImportPanel
                    ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.5)] ring-1 ring-emerald-400/50'
                    : 'bg-[#242426] border border-[#3a3a3c] text-slate-400 hover:text-emerald-300'
                }`}
              >
                📥 Importar
              </button>
              <button
                onClick={() => {
                  const abrir = !showDescargasPanel;
                  setShowDescargasPanel(abrir);
                  if (abrir) { setShowImportPanel(false); setShowTransitionsPanel(false); setShowVoiceStudio(false); }
                }}
                className={`py-2.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  showDescargasPanel
                    ? 'bg-rose-500/25 border border-rose-400 text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.5)] ring-1 ring-rose-400/50'
                    : 'bg-[#242426] border border-[#3a3a3c] text-slate-400 hover:text-rose-300'
                }`}
              >
                ⬇ Descargar
              </button>
              <button
                onClick={() => {
                  setShowVisualsStudio(true); setShowTransitionsPanel(false); setShowImportPanel(false); setShowTrendsPanel(false)
                  void refreshVisualsReadiness(); void reloadVisualsDemo()
                }}
                className="py-2.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 bg-[#242426] border border-indigo-500/30 text-indigo-200 hover:border-indigo-400 hover:bg-indigo-600/15"
              >
                ✦ <span>Visuales</span>
              </button>
              <button
                onClick={() => setShowPublicarPanel(true)}
                className="py-2.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 bg-[#242426] border border-sky-500/30 text-sky-200 hover:border-sky-400 hover:bg-sky-600/15"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 2 11 13" /><path d="M22 2l-7 20-4-9-9-4z" />
                </svg>
                <span>Publicar</span>
              </button>
              <button
                onClick={() => setShowEditorIAPanel((v) => !v)}
                className={`py-2.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 col-span-2 ${
                  showEditorIAPanel
                    ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.45)] ring-1 ring-emerald-400/50'
                    : 'bg-[#242426] border border-emerald-500/35 text-emerald-200 hover:border-emerald-400 hover:bg-emerald-600/15'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                <span>Editor IA</span>
              </button>
            </div>
          </div>
          {appMode === 'crear' ? (
            <AjustesCrear
              pesos={crearPesosEfectivos} hayVideo={crearHayVideo} bloqueado={crearEnMarcha}
              onPeso={(indice, valor) => setCrearPesos(p => repartirPesos(crearHayVideo ? p : crearPesosEfectivos, indice, valor,
                crearHayVideo ? VIVAS : VIVAS.filter(x => x !== ORIGINAL)))}
              voces={elevenLabsVoices} vocesClonadas={omniVoces} vozId={selectedVoiceId} onVoz={handleVoiceSelect}
              motorVoz={motorVoz} onMotorVoz={elegirMotorVoz} estadoClonadas={omniEstado} errorClonadas={omniError} onActualizarClonadas={cargarVocesClonadas}
              estiloMotion={crearEstiloMotion} onEstiloMotion={setCrearEstiloMotion}
              velocidad={voiceSpeed} onVelocidad={setVoiceSpeed} estabilidad={voiceStability} onEstabilidad={setVoiceStability}
              modelo={voiceModel} onModelo={setVoiceModel}
              transiciones={crearTransiciones} onTransiciones={setCrearTransiciones}
              estiloVisuales={crearEstiloVisuales} onEstiloVisuales={setCrearEstiloVisuales} vertical={crearFormato === 'vertical'}
              congelado={crearConDetective}
              introInstrucciones={introInstrucciones} onIntroInstrucciones={setIntroInstrucciones}
              introAdjuntos={introAdjuntos} onElegirAdjuntosIntro={() => void elegirAdjuntosIntro()}
              onQuitarAdjuntoIntro={(ruta) => setIntroAdjuntos((prev) => prev.filter((x) => x.ruta !== ruta))} />
          ) : (
            <>
          {/* Library Tabs */}
          <div className="flex border-b border-[#3a3a3c]/80 bg-[#1C1C1E]/40 p-1 overflow-x-auto scrollbar-none space-x-1 flex-shrink-0">
            {['Principal', 'Originales', 'Stock', 'IA'].map(tab => (
              <button
                key={tab}
                onClick={() => setLibraryTab(tab)}
                className={`text-[10px] font-bold px-2 py-1 rounded-md transition-all cursor-pointer whitespace-nowrap ${
                  libraryTab === tab 
                    ? 'bg-indigo-600 text-white shadow-sm' 
                    : 'text-slate-400 hover:text-slate-205 hover:bg-[#3a3a3c]/50'
                }`}
              >
                {tab}
              </button>
            ))}

            {/* Veo 3 tab - disabled, red dot, Próximamente */}
            <button
              disabled
              className="text-[10px] font-bold px-2 py-1 rounded-md text-slate-500/70 flex items-center space-x-1 cursor-not-allowed whitespace-nowrap opacity-60 bg-transparent border-none"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse flex-shrink-0" />
              <span>Veo 3 (Próximamente)</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <DirectorSettingsPanel providerId={directorProviderId} modelId={directorModelId} refreshToken={directorRefreshVersion}
            verificadorFotosId={verificadorFotosId} onVerificadorFotosChange={setVerificadorFotosId}

            onProviderChange={setDirectorProviderId} onModelChange={setDirectorModelId}

            onAccountChange={setDirectorProfileId} onAvailabilityChange={reportDirectorAvailability} />


          {/* Mix del montaje Section */}
          {!perfectSyncMode && (
          <div className="p-3 border-b border-[#3a3a3c]/80 bg-[#0D0D0F]/20 space-y-3 flex-shrink-0">
            <div className="flex items-center space-x-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              <Sliders className="h-3.5 w-3.5 text-indigo-400" />
              <span>Mix del montaje</span>
            </div>

            <div className="space-y-2.5">
              {/* Slider 1: Original */}
              <div className="flex items-center space-x-2.5">
                <span className={`w-2 h-2 rounded-full ${COLORES_DE_FUENTE.original.punto} flex-shrink-0`} />
                <span className="text-[10px] font-semibold text-slate-400 w-16 select-none">Original</span>
                <input 
                  type="range" 
                  min="0" 
                  max="100" 
                  value={timelineWeights[0]} disabled={isGeneratingAssets}
                  onChange={(e) => handleWeightChange(0, parseInt(e.target.value))}
                  className={`flex-1 h-1 bg-[#2c2c2e] rounded-lg appearance-none cursor-pointer ${COLORES_DE_FUENTE.original.acento} transition-all outline-none`} 
                  style={{
                    background: `linear-gradient(to right, rgb(16, 185, 129) ${timelineWeights[0]}%, rgb(30, 41, 59) 0%)`
                  }}
                />
                <span className={`font-mono text-[10px] ${COLORES_DE_FUENTE.original.texto} font-bold w-8 text-right select-none`}>{timelineWeights[0]}%</span>
              </div>

              {/* Slider 2: Stock */}
              <div className="flex items-center space-x-2.5">
                <span className={`w-2 h-2 rounded-full ${COLORES_DE_FUENTE.stock.punto} flex-shrink-0`} />
                <span className="text-[10px] font-semibold text-slate-400 w-16 select-none">Stock</span>
                <input 
                  type="range" 
                  min="0" 
                  max="100" 
                  value={timelineWeights[1]} disabled={isGeneratingAssets}
                  onChange={(e) => handleWeightChange(1, parseInt(e.target.value))}
                  className={`flex-1 h-1 bg-[#2c2c2e] rounded-lg appearance-none cursor-pointer ${COLORES_DE_FUENTE.stock.acento} transition-all outline-none`} 
                  style={{
                    background: `linear-gradient(to right, rgb(14, 165, 233) ${timelineWeights[1]}%, rgb(30, 41, 59) 0%)`
                  }}
                />
                <span className={`font-mono text-[10px] ${COLORES_DE_FUENTE.stock.texto} font-bold w-8 text-right select-none`}>{timelineWeights[1]}%</span>
              </div>

              {/* Slider 3: IA Fotos (Imágenes realistas NVIDIA FLUX.1-schnell, repartido al 100 % con las demás) */}
              <div className="flex items-center space-x-2" title="Genera imágenes fotorrealistas con NVIDIA FLUX.1-schnell y zoom suave para los momentos clave del guion">
                <span className={`w-2 h-2 rounded-full ${COLORES_DE_FUENTE.ia.punto} flex-shrink-0`} />
                <span className="text-[10px] font-semibold text-amber-200 w-16 select-none">IA Fotos</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={timelineWeights[IA] ?? 0} disabled={isGeneratingAssets}
                  onChange={(e) => handleWeightChange(IA, parseInt(e.target.value))}
                  className={`flex-1 h-1 bg-[#2c2c2e] rounded-lg appearance-none cursor-pointer ${COLORES_DE_FUENTE.ia.acento} transition-all outline-none`}
                  style={{
                    background: `linear-gradient(to right, rgb(245, 158, 11) ${timelineWeights[IA] ?? 0}%, rgb(30, 41, 59) 0%)`
                  }}
                />
                <span className={`font-mono text-[10px] ${COLORES_DE_FUENTE.ia.texto} font-bold w-8 text-right select-none`}>{timelineWeights[IA] ?? 0}%</span>
                {(timelineWeights[IA] ?? 0) > 0 && activeProjectPath && (
                  <button
                    type="button"
                    disabled={isGeneratingAssets}
                    onClick={() => void generarImagenesIaAhora()}
                    title="Generar ahora las imágenes IA realistas sobre el montaje actual"
                    className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-[9px] font-bold text-amber-200 disabled:opacity-40"
                  >
                    Generar
                  </button>
                )}
              </div>

              {/* Slider 4: Visuales. Va DESPUES de IA y no en su sitio: la ranura de IA
                  conserva los planes historicos y no se reinterpreta. */}
              <div className="flex items-center space-x-2.5">
                <span className={`w-2 h-2 rounded-full ${COLORES_DE_FUENTE.visuals.punto} flex-shrink-0`} />
                <span className="text-[10px] font-semibold text-slate-400 w-16 select-none">Visuales</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={timelineWeights[VISUALES] ?? 0} disabled={isGeneratingAssets}
                  onChange={(e) => handleWeightChange(VISUALES, parseInt(e.target.value))}
                  className={`flex-1 h-1 bg-[#2c2c2e] rounded-lg appearance-none cursor-pointer ${COLORES_DE_FUENTE.visuals.acento} transition-all outline-none`}
                  style={{
                    background: `linear-gradient(to right, rgb(203, 213, 225) ${timelineWeights[VISUALES] ?? 0}%, rgb(30, 41, 59) 0%)`
                  }}
                />
                <span className={`font-mono text-[10px] ${COLORES_DE_FUENTE.visuals.texto} font-bold w-8 text-right select-none`}>{timelineWeights[VISUALES] ?? 0}%</span>
              </div>

              {/* EL ESTILO DE VISUALES (12-11-2026), solo con Visuales por encima de 0. No toca los
                  porcentajes: el tablero sale DENTRO de la parte de Visuales. Lo lee el orquestador
                  directamente de project-state.json (`visualsEstilo`). Fuera de vertical va apagado:
                  el tablero es 1080 x 1920. Ver docs/ESTILO-TABLERO.md. */}
              {(timelineWeights[VISUALES] ?? 0) > 0 && (() => {
                const vertical = aspectRatio === 'vertical';
                const opciones: { id: 'plantillas' | 'tablero'; nombre: string; ayuda: string }[] = [
                  { id: 'plantillas', nombre: 'Plantillas', ayuda: 'Visuales de siempre: una plantilla por escena' },
                  { id: 'tablero', nombre: 'Tablero', ayuda: 'Un solo tablero para todo el vídeo: fotos unidas por un hilo, con zoom' },
                ];
                return (
                  <div className="flex items-center space-x-2.5 pl-[18px]">
                    <span className="text-[9px] text-slate-500 w-[50px] select-none">Estilo</span>
                    <div className="flex-1 flex gap-1">
                      {opciones.map(o => {
                        const apagado = isGeneratingAssets || (!vertical && o.id !== 'plantillas');
                        const activo = (vertical ? visualsEstilo : 'plantillas') === o.id;
                        return (
                          <button key={o.id} type="button" disabled={apagado}
                            onClick={() => setVisualsEstilo(o.id)}
                            title={!vertical && o.id !== 'plantillas' ? 'De momento el tablero solo sale en vídeos verticales' : o.ayuda}
                            className={`flex-1 text-[9px] font-semibold rounded px-1 py-0.5 border transition-colors select-none ${activo
                              ? 'bg-slate-300/20 border-slate-300 text-slate-100'
                              : 'bg-transparent border-slate-700 text-slate-400 hover:border-slate-500'} ${apagado ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                            {o.nombre}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Slider 5: Motion IA. El motor y el reparto ya lo trataban como cuarta fuente
                  viva; lo que faltaba era ESTO -- sin deslizador no habia forma de ponerlo por
                  encima de 0 desde la interfaz, y la mezcla llegaba al montaje con motion: 0
                  por mucho que el proyecto guardase otra cosa. */}
              <div className="flex items-center space-x-2.5">
                <span className={`w-2 h-2 rounded-full ${COLORES_DE_FUENTE.motion.punto} flex-shrink-0`} />
                <span className="text-[10px] font-semibold text-slate-400 w-16 select-none">Motion IA</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={timelineWeights[MOTION] ?? 0} disabled={isGeneratingAssets}
                  onChange={(e) => handleWeightChange(MOTION, parseInt(e.target.value))}
                  className={`flex-1 h-1 bg-[#2c2c2e] rounded-lg appearance-none cursor-pointer ${COLORES_DE_FUENTE.motion.acento} transition-all outline-none`}
                  style={{
                    background: `linear-gradient(to right, rgb(244, 63, 94) ${timelineWeights[MOTION] ?? 0}%, rgb(30, 41, 59) 0%)`
                  }}
                />
                <span className={`font-mono text-[10px] ${COLORES_DE_FUENTE.motion.texto} font-bold w-8 text-right select-none`}>{timelineWeights[MOTION] ?? 0}%</span>
              </div>

              {/* EL ESTILO DE MOTION, solo con Motion por encima de 0. No toca los porcentajes:
                  el mapa sale DENTRO de la parte de Motion. Fuera de vertical, Mapa y Automatico
                  van apagados y dicen por que (el mapa es 1080 x 1920; horizontal es la fase 6). */}
              {(timelineWeights[MOTION] ?? 0) > 0 && (() => {
                const vertical = aspectRatio === 'vertical';
                const opciones: { id: 'auto' | 'mapa' | 'objetos' | 'detective'; nombre: string; ayuda: string }[] = [
                  // MOTION = OBJETOS Y MAPA (28-11-2026, John): Detective sale de Motion (pasa a ser elementos encima) y
                  // Automatico tambien se quita porque metia Detective en las escenas con foto.
                  { id: 'mapa', nombre: 'Mapa', ayuda: 'Todas las escenas de Motion sobre el mapamundi' },
                  { id: 'objetos', nombre: 'Objetos', ayuda: 'Motion de siempre, con piezas dibujadas' },
                ];
                return (
                  <div className="flex items-center space-x-2.5 pl-[18px]">
                    <span className="text-[9px] text-slate-500 w-[50px] select-none">Estilo</span>
                    <div className="flex-1 flex gap-1">
                      {opciones.map(o => {
                        // el mapa solo es vertical; Detective y Objetos valen en los dos formatos
                        const soloVertical = o.id === 'mapa' || o.id === 'auto';
                        const apagado = isGeneratingAssets || (!vertical && soloVertical);
                        const activo = (vertical || motionEstilo === 'detective' ? motionEstilo : 'objetos') === o.id;
                        return (
                          <button key={o.id} type="button" disabled={apagado}
                            onClick={() => setMotionEstilo(o.id)}
                            title={!vertical && soloVertical ? 'De momento el mapa solo sale en vídeos verticales' : o.ayuda}
                            className={`flex-1 text-[9px] font-semibold rounded px-1 py-0.5 border transition-colors select-none ${activo
                              ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                              : 'bg-transparent border-slate-700 text-slate-400 hover:border-slate-500'} ${apagado ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                            {o.nombre}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* EL TOTAL, A LA VISTA. Un reparto que no suma 100 es el fallo que este panel
                  existe para impedir, y hasta ahora no se mostraba en ninguna parte. */}
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-[9px] text-slate-500 select-none">
                  IA queda en 0: se conserva para leer proyectos antiguos.
                </span>
                <span className={'font-mono text-[10px] font-bold select-none ' +
                  (VIVAS.reduce((t, i) => t + (timelineWeights[i] || 0), 0) === 100
                    ? 'text-slate-400' : 'text-rose-400')}>
                  total {VIVAS.reduce((t, i) => t + (timelineWeights[i] || 0), 0)}%
                </span>
              </div>
            </div>

            {/* Proportional Color Bar */}
            <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#3a3a3c] mt-2">
              <div style={{ width: `${timelineWeights[0]}%` }} className="h-full bg-emerald-500 transition-all duration-300" title={`Original: ${timelineWeights[0]}%`} />
              <div style={{ width: `${timelineWeights[1]}%` }} className="h-full bg-sky-500 transition-all duration-300" title={`Stock: ${timelineWeights[1]}%`} />
              <div style={{ width: `${timelineWeights[2]}%` }} className="h-full bg-amber-500 transition-all duration-300" title={`MiniMax: ${timelineWeights[2]}%`} />
              <div style={{ width: `${timelineWeights[VISUALES] ?? 0}%` }} className="h-full bg-slate-300 transition-all duration-300" title={`Visuales: ${timelineWeights[VISUALES] ?? 0}%`} />
              <div style={{ width: `${timelineWeights[MOTION] ?? 0}%` }} className="h-full bg-rose-500 transition-all duration-300" title={`Motion IA: ${timelineWeights[MOTION] ?? 0}%`} />
            </div>

            {/* MONTAR CON ESTAS FUENTES. El boton vivia en el panel duplicado; al retirarlo se
                trae aqui, que es donde estan los numeros que usa. Usa los segmentos temporizados
                del proyecto -- el guion paralelo de tres segundos por linea se retiro con el
                panel: no sustituia al guion real y competia con el. */}
            {/* El boton "Planificar y montar fuentes locales" se retiro de aqui: hacia
              * exactamente lo mismo que "Construir montaje", que ahora apunta a este mismo
              * camino. Tener dos botones para un solo proceso ya costo tiempo: se pulsaba el
              * que estaba activo sin saber por que el otro no lo estaba. */}

            {/* Selector de Estilo IA */}
            <div className="mt-3 flex items-center justify-between space-x-2">
              <span className="text-[10px] font-semibold text-slate-400 select-none">Estilo de Video IA</span>
              <select
                value={iaStyle}
                onChange={(e) => setIaStyle(e.target.value as any)}
                className="bg-[#1C1C1E] border border-[#3a3a3c] text-[10px] text-slate-200 rounded-lg px-2 py-1 outline-none cursor-pointer focus:border-indigo-500 transition-all font-medium"
              >
                <option value="normal">Cinemático (Normal)</option>
                <option value="cartoon">Cartoon 3D / Animación</option>
                <option value="bw">Blanco y Negro (Noir)</option>
              </select>
            </div>

            {/* EL PANEL VIEJO (BuildStatus) SE FUE el 22-10-2026 a petición de John ('elimina el
              * panel viejo, deja solo uno claro'): enseñaba el plan del pipeline VIEJO (clips de
              * 2-3 s, porcentajes de otro motor) junto al botón del nuevo, y sus botones
              * Continuar/Solo plan lanzaban aquel constructor. El progreso real se ve en la
              * línea viva del director/stock y el contador de segundos junto al botón. */}
            {/* Botón Construir Timeline IA */}
            {isGeneratingAssets ? (
              <div className="w-full mt-3 p-3 bg-[#1C1C1E]/60 border border-[#3a3a3c] rounded-xl space-y-2 select-none">
                <div className="flex items-center space-x-2">
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500/20 border-t-indigo-500 animate-spin" />
                  <span className="text-[10px] font-semibold text-indigo-300">Generando clips...</span>
                </div>
                {generationProgress && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[8px] text-slate-500 font-mono">
                      <span>{generationProgress.current}/{generationProgress.total}</span>
                      <span className="uppercase text-[7px] bg-[#2c2c2e] px-1 py-0.5 rounded text-indigo-400 font-bold">{generationProgress.type}</span>
                    </div>
                    <div className="h-1 w-full bg-[#0D0D0F] rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-indigo-500 transition-all duration-300"
                        style={{ width: `${(generationProgress.current / generationProgress.total) * 100}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* UN SOLO BOTON DE MONTAJE.
                  *
                  * Habia dos y no hacian lo mismo: `handleBuildIATimeline` maneja
                  * original + stock + IA y NO conoce Visuales -- cero referencias a "visuals"
                  * en `runner.ts` y `build-plan.ts` --, mientras que `handleLocalMixBuild`
                  * maneja original + stock + VISUALES y no conoce la capa IA. Por eso el panel
                  * tiene cuatro deslizadores y ningun camino podia servirlos todos.
                  *
                  * La capa IA necesita FAL_KEY, que no esta configurada, asi que hoy el camino
                  * viejo no ofrece nada que el de Visuales no cubra y le falta justo lo que se
                  * usa. El boton apunta al de Visuales.
                  *
                  * `handleBuildIATimeline` queda intacto y sus otras llamadas siguen
                  * funcionando: esto cambia a donde apunta el boton visible y se revierte en
                  * una linea. Transiciones, graficos y sequencer no se tocan, porque van por la
                  * exportacion y por la pista g1, no por aqui. */}
                <div className="mt-3 p-2.5 rounded-xl bg-[#141416] border border-emerald-500/35 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider">✦ Editor IA (intro o cualquier tramo)</span>
                    <button
                      type="button"
                      onClick={() => void elegirAdjuntosIntro()}
                      disabled={isGeneratingAssets}
                      className="px-2 py-0.5 rounded bg-[#242426] hover:bg-[#2c2c2e] border border-emerald-500/35 text-[10px] text-emerald-200 disabled:opacity-40"
                    >
                      + Clip / Imagen
                    </button>
                  </div>
                  <textarea
                    value={introInstrucciones}
                    onChange={(e) => setIntroInstrucciones(e.target.value)}
                    disabled={isGeneratingAssets}
                    rows={2}
                    placeholder="Ej: Cambia del 0:05 al 0:08 por un collage rápido del tema, o del 0:00 al 0:03 antes de montar…"
                    className="w-full resize-none rounded-lg bg-[#0D0D0F] border border-[#3a3a3c] focus:border-emerald-500/60 focus:outline-none px-2 py-1.5 text-[11px] text-slate-200 placeholder-slate-500 disabled:opacity-50"
                  />
                  {introAdjuntos.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {introAdjuntos.map((a) => (
                        <span key={a.ruta} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#242426] border border-[#3a3a3c] text-[10px] text-slate-200 max-w-full">
                          <span className="truncate max-w-[130px]" title={a.ruta}>{a.tipo === 'imagen' ? '🖼️' : '🎬'} {a.nombre}</span>
                          <button type="button" onClick={() => setIntroAdjuntos((prev) => prev.filter((x) => x.ruta !== a.ruta))} disabled={isGeneratingAssets} className="text-slate-400 hover:text-rose-300">×</button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isGeneratingAssets || !activeProjectPath || (!introInstrucciones.trim() && introAdjuntos.length === 0)}
                      onClick={async () => {
                        const orden = introInstrucciones.trim() || 'Usa los clips/imágenes adjuntos de la mejor forma posible en el vídeo sin mover la voz.';
                        // Si la instrucción incluye un enlace de YouTube, abrir directamente Momentos YT y analizarlo
                        const mYt = orden.match(/https?:\/\/(?:www\.|m\.|vm\.|vt\.)?(?:youtube\.com\/(?:watch\?[^\s]+|shorts\/[^\s]+)|youtu\.be\/[^\s]+|tiktok\.com\/[^\s]+|instagram\.com\/(?:reel|p|tv)\/[^\s]+|facebook\.com\/[^\s]+|fb\.watch\/[^\s]+)/i);
                        if (mYt && mYt[0]) {
                          setGenerationError('');
                          setEditorIAYtUrl(mYt[0].replace(/[),.;]+$/, ''));
                          setEditorIAYtKey((k) => k + 1);
                          setShowEditorIAPanel(true);
                          return;
                        }
                        const proyecto = activeProjectPathRef.current;
                        if (!proyecto) return;
                        setIsGeneratingAssets(true);
                        setGenerationError('');
                        setVisualsProgress({ stage: 'rendering', message: '✦ Editor IA aplicando tu instrucción…' });
                        try {
                          const res = await window.electronAPI.editorIaEjecutar({
                            projectPath: proyecto,
                            instruccion: orden,
                            adjuntos: introAdjuntos,
                            providerId: directorProviderId,
                            modelId: directorModelId,
                            estadoVivo: obtenerEstadoVivoEditorIA(),
                          });
                          if (activeProjectPathRef.current !== proyecto) return;
                          if (!res?.success) {
                            setGenerationError('Editor IA: ' + (res?.error || 'No se pudo aplicar la instrucción.'));
                            return;
                          }
                          if (Array.isArray(res.acciones) && res.acciones.length > 0) {
                            await ejecutarAccionesEditorIA(res.acciones);
                          } else if (res.respuesta) {
                            setGenerationError('Editor IA: ' + res.respuesta);
                          }
                        } catch (e: any) {
                          setGenerationError('Editor IA: ' + (e?.message || String(e)));
                        } finally {
                          setIsGeneratingAssets(false);
                        }
                      }}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-[#242426] disabled:text-slate-500 text-white text-[10px] font-bold transition-colors"
                    >
                      Aplicar ahora
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEditorIAPanel(true)}
                      className="py-1.5 px-2.5 rounded-lg bg-[#242426] hover:bg-[#2c2c2e] border border-emerald-500/35 text-emerald-200 text-[10px] font-semibold"
                    >
                      Abrir chat ✦
                    </button>
                  </div>
                </div>
                <button
                  onClick={() => void handleLocalMixBuild()}
                  disabled={!activeProjectPath || isGeneratingAssets ||
                    sumaDeLaMezcla !== 100}
                  title={!activeProjectPath ? 'Abre un proyecto.'
                    : sumaDeLaMezcla !== 100
                      ? 'Original, Stock, Visuales y Motion IA deben sumar 100 %.'
                      : 'Dirige, busca material y monta la línea de tiempo.'}
                  className="w-full mt-3 bg-gradient-to-r from-indigo-600 to-violet-650 hover:from-indigo-500 hover:to-violet-550 text-white text-xs py-2 px-3 rounded-xl font-bold active:scale-95 transition-all shadow-lg shadow-indigo-600/10 cursor-pointer flex items-center justify-center space-x-2 border border-indigo-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Sparkles className="h-3.5 w-3.5 text-indigo-250 animate-pulse" />
                  <span>{buildSummary ? 'Nuevo plan y montaje' : 'Construir montaje'}</span>
                </button>
                {/* ----- Transiciones GL ----- */}
                <div className='mt-4'>
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      onClick={() => setShowTransitionsPanel(!showTransitionsPanel)}
                      className={`flex-1 flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                        showTransitionsPanel
                          ? 'bg-violet-500/20 border-violet-500/40 text-violet-300'
                          : 'bg-[#1C1C1E]/60 border-[#3a3a3c] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span>✦ Transiciones</span>
                      <span className='text-[10px] font-normal opacity-70'>{transitionsPercent}% activo</span>
                    </button>
                    <button
                      className="text-xs px-2.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-sm shadow-indigo-500/30 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                      title="Aplicar transiciones al montaje"
                      disabled={
                        timelineVideoClips.filter(c => c.type !== 'audio' && c.type !== 'graphic').length === 0 ||
                        isGeneratingAssets ||
                        transitionsPercent <= 0
                      }
                      onClick={() => {
                        if (transitionsPercent > 0) handleBuildTransitions();
                        else alert('Elige antes cuántas transiciones quieres: 50 % o 100 %.');
                      }}
                    >
                      ⟳
                    </button>
                    <button
                      className="text-xs px-2.5 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/40 border border-red-500/40 text-red-400 font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                      title="Quitar transiciones"
                      disabled={transitionsPercent <= 0 || Object.keys(assignedTransitions).length === 0}
                      onClick={() => handleClearTransitions()}
                    >
                      🗑
                    </button>
                  </div>
                  {!showTransitionsPanel && (
                    <div className='mt-2 grid grid-cols-3 gap-1 bg-[#1C1C1E]/60 p-1 rounded-xl border border-[#3a3a3c]'>
                      {[0,50,100].map((val) => (
                        <button key={val} onClick={() => setTransitionsPercent(val)}
                          disabled={!timelineVideoClips.find(c => c.type === 'audio')}
                          className={`py-1.5 text-xs font-bold rounded-lg transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                            transitionsPercent===val
                              ? 'bg-violet-600 text-white shadow-md'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-[#3a3a3c]/50'
                          }`}>
                          {val}%
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {/* ----- Barra Detective % (elementos encima del vídeo) ----- */}
                {(() => {
                  const frasesVoz = (newAudioSegments && newAudioSegments.length > 0 ? newAudioSegments : transcriptSegments).length;
                  const estimados = graphicsPercent <= 0 ? 0 : frasesVoz > 0 ? Math.max(1, Math.round((frasesVoz * graphicsPercent) / 100)) : 0;
                  return (
                    <div className="mt-4 p-2.5 bg-[#1C1C1E]/60 border border-[#3a3a3c] rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                          <label className="text-xs font-bold text-slate-200 select-none">
                            Detective %
                          </label>
                          <span className="font-mono text-[11px] font-bold text-cyan-400 select-none">
                            {graphicsPercent}%
                          </span>
                        </div>
                        <div className="flex gap-1">
                          <button
                            className="text-[11px] px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-medium shadow-sm shadow-cyan-500/30 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1"
                            disabled={
                              (!aiScript?.trim() && !originalTranscriptText?.trim()) ||
                              timelineVideoClips.filter(c => c.type !== 'audio' && c.type !== 'graphic').length === 0 ||
                              isGeneratingAssets ||
                              graphicsPercent <= 0
                            }
                            onClick={() => handleRegenerateGraphics()}
                          >
                            {isGeneratingAssets ? '...' : '⟳ Generar'}
                          </button>
                          <button
                            className="text-[11px] px-2 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/40 border border-red-500/40 text-red-400 font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1"
                            disabled={timelineVideoClips.filter(c => c.type === 'graphic').length === 0}
                            onClick={() => handleClearGraphics()}
                            title="Limpiar elementos de Detective gráficos"
                          >
                            🗑
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="5"
                          value={graphicsPercent}
                          disabled={isGeneratingAssets}
                          onChange={(e) => setGraphicsPercent(parseInt(e.target.value, 10) || 0)}
                          className="flex-1 h-1.5 bg-[#2c2c2e] rounded-lg appearance-none cursor-pointer accent-cyan-400 transition-all outline-none"
                          style={{
                            background: `linear-gradient(to right, rgb(34, 211, 238) ${graphicsPercent}%, rgb(30, 41, 59) 0%)`
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 select-none">
                        <span>
                          {graphicsPercent <= 0
                            ? '0 % · Sin elementos encima'
                            : frasesVoz > 0
                              ? `~${estimados} de ${frasesVoz} frases llevarán elemento`
                              : `${graphicsPercent} % de las frases llevarán elemento`}
                        </span>
                        {timelineVideoClips.filter(c => c.type === 'graphic').length > 0 && (
                          <span className="text-cyan-300 font-semibold">
                            {timelineVideoClips.filter(c => c.type === 'graphic').length} en pista
                          </span>
                        )}
                      </div>
                      {detectiveGraficosOcupado && (
                        <div className="text-[10px] text-cyan-300 font-mono truncate">
                          🕵️ {detectiveGraficosOcupado}
                        </div>
                      )}
                      {/* Apartado de Instrucciones para Claude (Fase 6) */}
                      <div className="pt-1.5 border-t border-[#3a3a3c]/60 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold text-slate-300 select-none">
                            Solo elementos Detective
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => abrirEditorElemento()}
                              disabled={!activeProjectPath || isGeneratingAssets || !!detectiveGraficosOcupado}
                              className="text-[9px] px-1.5 py-0.5 rounded bg-[#2c2c2e] hover:bg-cyan-600/30 border border-[#3a3a3c] hover:border-cyan-500/40 text-cyan-300 font-semibold disabled:opacity-40 cursor-pointer"
                              title="Agregar un elemento nuevo en el segundo actual del cabezal"
                            >
                              + Agregar
                            </button>
                            <button
                              type="button"
                              onClick={() => void aplicarInstruccionConClaude(undefined, 'agregar')}
                              disabled={!activeProjectPath || !detectiveInstrucciones.trim() || isGeneratingAssets || !!detectiveGraficosOcupado}
                              className="text-[9px] px-2 py-0.5 rounded bg-[#2c2c2e] hover:bg-emerald-600/30 border border-[#3a3a3c] hover:border-emerald-500/40 text-emerald-300 font-semibold disabled:opacity-40 cursor-pointer"
                              title="Solo SUMA elementos nuevos en los huecos libres (más íconos, más texto, 2 por clip…). No borra ni mueve los que ya tienes."
                            >
                              Agregar más
                            </button>
                            <button
                              type="button"
                              onClick={() => void aplicarInstruccionConClaude()}
                              disabled={!activeProjectPath || !detectiveInstrucciones.trim() || isGeneratingAssets || !!detectiveGraficosOcupado}
                              className="text-[9px] px-2 py-0.5 rounded bg-cyan-600/80 hover:bg-cyan-500 text-white font-semibold disabled:opacity-40 cursor-pointer"
                              title="Pedir a Claude que aplique esta instrucción a la lista de elementos"
                            >
                              Aplicar con Claude
                            </button>
                          </div>
                        </div>
                        <textarea
                          value={detectiveInstrucciones}
                          onChange={(e) => setDetectiveInstrucciones(e.target.value)}
                          rows={2}
                          placeholder="Ej: «cambia el color del elemento 3 a rojo» (Aplicar) · «más íconos y más texto, 2 por clip» (Agregar más)"
                          className="w-full bg-[#0D0D0F]/80 border border-[#3a3a3c] focus:border-cyan-500/60 rounded-lg px-2 py-1 text-[10px] text-slate-200 outline-none resize-y"
                        />
                      </div>
                      {/* Editor de un elemento individual (Fase 5: pieza/color, textos, hora, duración, posición dy) */}
                      {borradorElemento && (
                        <div className="p-2 rounded-lg bg-[#0D0D0F]/95 border border-cyan-500/50 space-y-2 text-[10px]">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-cyan-300">
                              {borradorElemento.esNuevo ? 'Nuevo elemento' : `Editar ${borradorElemento.id}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => { setEditandoElementoId(null); setBorradorElemento(null); }}
                              className="text-slate-400 hover:text-white px-1"
                            >
                              ✕
                            </button>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 block">Pieza (forma / color):</label>
                            <select
                              value={borradorElemento.pieza}
                              onChange={(e) => {
                                const nuevaPieza = e.target.value;
                                const ficha = catalogoDetective.find(p => p.nombre === nuevaPieza);
                                const nTextos = ficha ? ficha.textos.length : borradorElemento.textos.length;
                                const ajustados = Array.from({ length: Math.max(1, nTextos) }, (_, k) =>
                                  borradorElemento.textos[k] ?? (ficha?.textos[k] || '')
                                );
                                setBorradorElemento({ ...borradorElemento, pieza: nuevaPieza, textos: ajustados });
                              }}
                              className="w-full bg-[#1C1C1E] border border-[#3a3a3c] rounded px-1.5 py-1 text-[10px] text-slate-200 outline-none"
                            >
                              {(catalogoDetective.length ? catalogoDetective : [{ nombre: borradorElemento.pieza, grupo: 'General', textos: borradorElemento.textos }]).map(p => (
                                <option key={p.nombre} value={p.nombre}>
                                  [{p.grupo}] {p.nombre}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 block">Textos:</label>
                            {borradorElemento.textos.map((txt, idxT) => (
                              <input
                                key={idxT}
                                type="text"
                                value={txt}
                                onChange={(e) => {
                                  const copia = [...borradorElemento.textos];
                                  copia[idxT] = e.target.value;
                                  setBorradorElemento({ ...borradorElemento, textos: copia });
                                }}
                                placeholder={`Texto ${idxT + 1}`}
                                className="w-full bg-[#1C1C1E] border border-[#3a3a3c] rounded px-1.5 py-1 text-[10px] text-slate-200 outline-none"
                              />
                            ))}
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            <div>
                              <label className="text-[8px] text-slate-400 block">Inicio (s)</label>
                              <input
                                type="number"
                                step="0.1"
                                min="0"
                                value={borradorElemento.inicio}
                                onChange={(e) => setBorradorElemento({ ...borradorElemento, inicio: Math.max(0, parseFloat(e.target.value) || 0) })}
                                className="w-full bg-[#1C1C1E] border border-[#3a3a3c] rounded px-1.5 py-0.5 text-[10px] text-slate-200 outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] text-slate-400 block">Duración (s)</label>
                              <input
                                type="number"
                                step="0.1"
                                min="0.8"
                                max="8"
                                value={borradorElemento.duracion}
                                onChange={(e) => setBorradorElemento({ ...borradorElemento, duracion: Math.max(0.8, parseFloat(e.target.value) || 2.0) })}
                                className="w-full bg-[#1C1C1E] border border-[#3a3a3c] rounded px-1.5 py-0.5 text-[10px] text-slate-200 outline-none font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[8px] text-slate-400 block">Posición Y (px)</label>
                              <input
                                type="number"
                                step="40"
                                min="-900"
                                max="900"
                                value={borradorElemento.dy}
                                onChange={(e) => setBorradorElemento({ ...borradorElemento, dy: parseInt(e.target.value, 10) || 0 })}
                                className="w-full bg-[#1C1C1E] border border-[#3a3a3c] rounded px-1.5 py-0.5 text-[10px] text-slate-200 outline-none font-mono"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => { setEditandoElementoId(null); setBorradorElemento(null); }}
                              className="px-2 py-1 rounded bg-[#2c2c2e] text-slate-300 hover:text-white text-[9px] font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={!!detectiveGraficosOcupado}
                              onClick={() => void guardarEdicionElemento()}
                              className="px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-[9px] font-bold cursor-pointer disabled:opacity-40"
                            >
                              Guardar y redibujar
                            </button>
                          </div>
                        </div>
                      )}
                      {timelineVideoClips.filter(c => c.type === 'graphic').length > 0 && (
                        <div className="mt-2 max-h-48 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin border-t border-[#3a3a3c]/60 pt-2">
                          {timelineVideoClips
                            .filter(c => c.type === 'graphic')
                            .sort((a, b) => a.startSeconds - b.startSeconds)
                            .map((gClip, idx) => {
                              const gd = gClip.graphicData || {};
                              const eid = String(gd.id || String(gClip.id).replace(/^det-/, ''));
                              const textos = Array.isArray(gd.textos) ? gd.textos.join(' · ') : (gd.label || gClip.name);
                              const pieza = gd.pieza || gd.type || 'Elemento';
                              const dy = Number(gd.dy) || 0;
                              const activo = editandoElementoId === eid;
                              return (
                                <div
                                  key={gClip.id}
                                  onClick={() => seekGlobalTime(gClip.startSeconds + 0.1)}
                                  className={`p-1.5 rounded-lg bg-[#0D0D0F]/70 border cursor-pointer transition-all text-[10px] space-y-0.5 ${
                                    activo ? 'border-cyan-400 ring-1 ring-cyan-400/50' : 'border-[#3a3a3c]/80 hover:border-cyan-500/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-bold text-cyan-300 truncate">
                                      #{idx + 1} · {textos}
                                    </span>
                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      <span className="font-mono text-[9px] text-slate-400">
                                        {formatTimeMinutesSeconds(gClip.startSeconds)} ({gClip.durationSeconds.toFixed(1)}s)
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          abrirEditorElemento(gClip);
                                        }}
                                        className="px-1 text-slate-400 hover:text-cyan-300 font-bold"
                                        title="Editar texto, color, hora o posición"
                                      >
                                        ✎
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const next = timelineVideoClips.filter(tc => tc.id !== gClip.id);
                                          setTimelineVideoClips(next);
                                          pushMilestone('Elemento Detective eliminado', { timelineVideoClips: next });
                                          setIsDirty(true);
                                        }}
                                        className="px-1 text-slate-500 hover:text-rose-400 font-bold"
                                        title="Borrar elemento"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between text-[9px] text-slate-400">
                                    <span className="truncate" title={pieza}>{pieza}</span>
                                    <span className="font-mono text-[8px] text-slate-500 flex-shrink-0">
                                      pos: {dy === 0 ? 'centro' : `${dy > 0 ? '+' : ''}${dy}px`}
                                    </span>
                                  </div>
                                  {(gd.frase || gClip.text) && (
                                    <div className="text-[9px] text-slate-500 italic truncate" title={gd.frase || gClip.text}>
                                      «{gd.frase || gClip.text}»
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            )}
            {/* ── QUE ESTA HACIENDO AHORA MISMO ──────────────────────────────────────────────
                Un montaje son varios minutos en los que no se mueve nada en pantalla: el stock
                puede pasar minutos buscando y descartando sin llegar a bajar un solo fichero.
                Sin esta linea, "sigue cargando" es indistinguible de "se colgo". */}
            {isGeneratingAssets && (
              <div className="w-full mt-2 p-2 bg-slate-900/60 border border-slate-700/60 rounded-xl" role="status" aria-live="polite">
                <div className="h-1 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full w-1/3 animate-pulse rounded-full bg-emerald-400" />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-[9px] text-slate-300 truncate">
                    {visualsProgress?.message || 'Preparando…'}
                  </span>
                  <span className="text-[9px] tabular-nums text-slate-500 flex-shrink-0">{segundosDeMontaje}s</span>
                </div>
              </div>
            )}
            {generationError && (
              <div className="w-full mt-2 p-2 bg-red-950/20 border border-red-900/50 rounded-xl text-[9px] text-red-400 font-medium text-center select-text leading-relaxed">
                Error: {generationError}
              </div>
            )}
          </div>
          )}
          {/* EL PANEL DE SINCRONIZACION PERFECTA SE QUITO, Y CON EL SU COPIA DE LAS
              TRANSICIONES. `perfectSyncMode` nace en false y `setPerfectSyncMode` no se
              llama desde ningun boton: solo aparece en el console.log de variables sin
              usar. Eran 221 lineas inalcanzables, y entre ellas un segundo selector de
              0/50/100 y unos botones de crear/limpiar transiciones identicos a los de
              arriba. Dos mandos para lo mismo, uno de ellos muerto, es justo lo que hace
              dudar de si un ajuste se aplico. El flujo vivo es el de «Construir montaje».
              La logica (generatePerfectSync y su estado) queda intacta. */}

          {/* Media Items List */}
          <div 
            className="p-3 space-y-3"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            {libraryTab === 'Principal' && (
              <div 
                onClick={handleUploadClick}
                className={`border border-dashed rounded-xl p-6 text-center flex flex-col items-center justify-center space-y-2 group cursor-pointer transition-all ${
                  isDragging 
                    ? 'border-indigo-500 bg-indigo-500/10 scale-[0.98]' 
                    : 'border-[#3a3a3c] hover:border-indigo-500/50 hover:bg-indigo-500/5'
                }`}
              >
                <FolderOpen className={`h-8 w-8 transition-colors ${isDragging ? 'text-indigo-400' : 'text-slate-500 group-hover:text-indigo-400'}`} />
                <p className="text-xs text-slate-400 font-medium">Arrastra clips de video o haz clic aquí</p>
                <p className="text-[10px] text-slate-600">MP4, MOV, WAV, MP3</p>
              </div>
            )}

            {/* Clips List */}
            {(() => {
              if (libraryTab === 'IA') {
                const currentClips = bankClips.ia || [];
                return (
                  <div className="space-y-3">
                    <div className="bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl p-3 space-y-3 select-none mb-3">
                      <div className="flex items-center space-x-1.5 text-amber-500">
                        <Sparkles className="h-4 w-4 animate-pulse" />
                        <span className="text-xs font-bold uppercase tracking-wider">IA Video Hub</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        Genera videos fotorrealistas por IA de 6 segundos en resolución 1080p usando MiniMax.
                      </p>

                      <div className="space-y-1.5">
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Prompt del Video</label>
                        <textarea
                          value={promptIa}
                          onChange={(e) => setPromptIa(e.target.value)}
                          placeholder="Describe la escena a generar..."
                          className="w-full bg-[#0D0D0F] border border-[#3a3a3c] focus:border-amber-500/50 rounded-lg p-2 text-xs text-white placeholder-slate-650 outline-none transition-all resize-none h-18 font-sans"
                        />
                      </div>

                      <div className="flex space-x-2">
                        <button
                          onClick={handleGenerarVideoIa}
                          disabled={isGenerandoIa || !promptIa.trim()}
                          className="flex-1 bg-gradient-to-r from-amber-600 to-orange-650 hover:from-amber-500 hover:to-orange-550 text-white text-[11px] py-1.5 px-2.5 rounded-lg font-bold transition-all active:scale-95 flex items-center justify-center space-x-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer border-none"
                        >
                          {isGenerandoIa ? (
                            <>
                              <div className="w-3 h-3 rounded-full border border-white/20 border-t-white animate-spin mr-1" />
                              <span>Generando...</span>
                            </>
                          ) : (
                            <>
                              <Video className="h-3 w-3" />
                              <span>Generar Video</span>
                            </>
                          )}
                        </button>

                        <button
                          onClick={handleOptimizePromptWithDeepSeek}
                          disabled={isOptimizingPrompt || !promptIa.trim()}
                          className="bg-[#3a3a3c] hover:bg-slate-700 text-slate-200 text-[11px] py-1.5 px-2.5 rounded-lg font-bold transition-all active:scale-95 flex items-center justify-center space-x-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer border-none"
                          title="Optimizar prompt con DeepSeek"
                        >
                          {isOptimizingPrompt ? (
                            <div className="w-3 h-3 rounded-full border border-white/20 border-t-white animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3 text-amber-400" />
                          )}
                        </button>
                      </div>

                      {errorIa && (
                        <div className="text-[9px] text-red-400 font-medium bg-red-950/20 border border-red-900/40 p-2 rounded-lg leading-relaxed select-text">
                          Error: {errorIa}
                        </div>
                      )}
                    </div>

                    {currentClips.length === 0 ? (
                      <div className="text-center py-10 text-slate-500 text-xs italic">
                        No hay videos de IA generados aún.
                      </div>
                    ) : (
                      currentClips.map(clip => (
                        <div 
                          key={clip.id}
                          onClick={() => handleClipClick(clip)}
                          // Se puede ARRASTRAR a la fila «Encima» de la línea de tiempo, o sobre un clip (09-11-2026).
                          draggable={!!clip.path && clip.type !== 'audio'}
                          onDragStart={(e) => { if (clip.path) empezarArrastreDeClip(e, clip.path, clip.name); }}
                          className={`border rounded-xl overflow-hidden p-2 flex space-x-3 transition-all cursor-pointer relative group/clip ${
                            activeVideoUrl === clip.url && clip.url
                              ? 'bg-indigo-950/30 border-indigo-500/55'
                              : 'bg-[#1C1C1E] border-[#3a3a3c]/60 hover:border-slate-700'
                          }`}
                        >
                          <div className="w-20 h-14 bg-indigo-950/80 rounded-lg flex items-center justify-center relative overflow-hidden group flex-shrink-0">
                            {clip.thumbnailUrl ? (
                              <img src={clip.thumbnailUrl} className="w-full h-full object-cover" alt="miniatura" />
                            ) : (
                              <Video className="h-5 w-5 text-indigo-400" />
                            )}
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <Play className="h-4 w-4 text-white fill-white" />
                            </div>
                          </div>
                          <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                            <div className="pr-12">
                              <h4 className="text-xs font-semibold truncate" title={clip.name}>{clip.name}</h4>
                              <p className="text-[10px] text-slate-500 truncate" title={clip.path}>{clip.size || 'N/A'} • Video</p>
                            </div>
                            <span className="text-[10px] font-mono text-indigo-400 bg-indigo-500/10 self-start px-1.5 py-0.5 rounded-md">{clip.duration}</span>
                          </div>
                          <div className="absolute top-2 right-2 flex space-x-1 opacity-0 group-hover/clip:opacity-100 transition-opacity z-20">
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                addClipToTimeline(clip);
                              }}
                              className="p-1 bg-indigo-600 border border-indigo-500 hover:bg-indigo-500 rounded-md text-white shadow-sm"
                              title="Añadir al Timeline"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button 
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  const res = await window.electronAPI.deleteBankClip({
                                    category: 'ia',
                                    file: clip.name
                                  });
                                  if (res && res.success) {
                                    await loadClipsForCategory('ia');
                                    setTimelineVideoClips(prev => prev.filter(t => t.name !== `${clip.name} (ia)`));
                                  }
                                } catch (err) {
                                  console.error(err);
                                }
                              }}
                              className="p-1 bg-red-650 hover:bg-red-500 rounded-md text-white border-none cursor-pointer"
                              title="Eliminar de biblioteca"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                );
              }

              if (libraryTab === 'Transiciones') {
                return (
                  <div className="space-y-3 p-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                        {selectedTransitions.length} transiciones activas
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        'fade','dissolve','morph','CrossZoom','pixelize',
                        'GlitchDisplace','ripple','crosswarp','fadegrayscale',
                        'fadecolor','burn','luma','flyeye','randomsquares',
                        'wipeUp','LinearBlur','colorphase','rotate_scale_fade',
                        'multiply_blend','kaleidoscope','powerKaleido','TVStatic',
                        'static_wipe','SimpleZoom','SimpleZoomOut','zoomInOut',
                        'StereoViewer','displacement','DirectionalScaled',
                        'HSVfade','StaticFade','parametric_glitch','mosaic_transition',
                        'ButterflyWaveScrawler','old_tv_lost_signal','DefocusBlur',
                        'directionalwipe','Revolve_Left'
                      ].map(name => {
                        const isActive = selectedTransitions.includes(name);
                        return (
                          <div
                            key={name}
                            draggable
                            onDragStart={() => setDraggingTransition(name)}
                            onDragEnd={() => setDraggingTransition(null)}
                            onClick={() => {
                              setSelectedTransitions(prev =>
                                prev.includes(name)
                                  ? prev.filter(n => n !== name)
                                  : [...prev, name]
                              );
                            }}
                            className={`aspect-square rounded-lg overflow-hidden relative cursor-grab active:cursor-grabbing group/card ${
                              isActive
                                ? 'ring-2 ring-sky-500/60'
                                : 'ring-1 ring-slate-700/50 hover:ring-slate-500/50'
                            } ${draggingTransition === name ? 'opacity-40 scale-90' : ''}`}
                          >
                            <div className='absolute inset-0 bg-black' />
                            <div className={`absolute inset-0 bg-gradient-to-br from-white/90 via-slate-300/80 to-white/70 ${
                              name === 'fade' ? 'opacity-100 group-hover/card:opacity-0 transition-opacity duration-1000'
                              : name === 'dissolve' ? 'opacity-100 group-hover/card:opacity-0 transition-opacity duration-[1500ms]'
                              : name === 'HSVfade' ? 'group-hover/card:opacity-0 group-hover/card:hue-rotate-180 transition-all duration-1000'
                              : name === 'StaticFade' ? 'group-hover/card:opacity-0 group-hover/card:grayscale transition-all duration-700'
                              : name === 'fadegrayscale' ? 'group-hover/card:opacity-30 group-hover/card:grayscale transition-all duration-1000'
                              : name === 'fadecolor' ? 'group-hover/card:opacity-0 group-hover/card:saturate-[3] transition-all duration-800'
                              : name === 'CrossZoom' ? 'group-hover/card:scale-[4] group-hover/card:opacity-0 transition-all duration-700 origin-center'
                              : name === 'SimpleZoom' ? 'group-hover/card:scale-[2] group-hover/card:opacity-0 transition-all duration-1000 origin-center'
                              : name === 'SimpleZoomOut' ? 'group-hover/card:scale-[0.2] group-hover/card:opacity-0 transition-all duration-1000 origin-center'
                              : name === 'zoomInOut' ? 'group-hover/card:scale-[3] group-hover/card:rotate-6 group-hover/card:opacity-0 transition-all duration-800 origin-center'
                              : name === 'directionalwipe' ? 'group-hover/card:[clip-path:inset(0_100%_0_0)] transition-all duration-1000 [clip-path:inset(0_0_0_0)]'
                              : name === 'static_wipe' ? 'group-hover/card:[clip-path:inset(0_0_0_100%)] transition-all duration-1000 [clip-path:inset(0_0_0_0)]'
                              : name === 'wipeUp' ? 'group-hover/card:[clip-path:inset(100%_0_0_0)] transition-all duration-1000 [clip-path:inset(0_0_0_0)]'
                              : name === 'GlitchDisplace' ? 'group-hover/card:translate-x-3 group-hover/card:-translate-y-2 group-hover/card:skew-x-12 transition-all duration-300'
                              : name === 'TVStatic' ? 'group-hover/card:opacity-0 group-hover/card:contrast-[5] group-hover/card:brightness-[2] transition-all duration-500'
                              : name === 'parametric_glitch' ? 'group-hover/card:skew-y-6 group-hover/card:hue-rotate-90 group-hover/card:translate-x-1 transition-all duration-400'
                              : name === 'old_tv_lost_signal' ? 'group-hover/card:scale-y-[0.02] group-hover/card:brightness-[3] transition-all duration-500 origin-center'
                              : name === 'pixelize' ? 'group-hover/card:blur-[6px] group-hover/card:opacity-0 transition-all duration-700'
                              : name === 'mosaic_transition' ? 'group-hover/card:blur-[3px] group-hover/card:scale-110 group-hover/card:opacity-0 transition-all duration-800'
                              : name === 'randomsquares' ? 'group-hover/card:opacity-0 group-hover/card:blur-[1px] transition-all duration-500 [transition-timing-function:steps(8)]'
                              : name === 'flyeye' ? 'group-hover/card:blur-lg group-hover/card:scale-90 group-hover/card:opacity-0 transition-all duration-600'
                              : name === 'ripple' ? 'group-hover/card:scale-[1.3] group-hover/card:rotate-3 group-hover/card:opacity-0 transition-all duration-1000'
                              : name === 'kaleidoscope' ? 'group-hover/card:rotate-90 group-hover/card:scale-75 group-hover/card:opacity-0 transition-all duration-1000'
                              : name === 'powerKaleido' ? 'group-hover/card:rotate-180 group-hover/card:scale-50 group-hover/card:opacity-0 transition-all duration-1000'
                              : name === 'ButterflyWaveScrawler' ? 'group-hover/card:rotate-[30deg] group-hover/card:skew-y-6 group-hover/card:opacity-0 transition-all duration-1000'
                              : name === 'burn' ? 'group-hover/card:brightness-[5] group-hover/card:contrast-[2] group-hover/card:opacity-0 transition-all duration-1000'
                              : name === 'colorphase' ? 'group-hover/card:hue-rotate-[270deg] group-hover/card:opacity-0 transition-all duration-1000'
                              : name === 'morph' ? 'group-hover/card:scale-y-0 group-hover/card:scale-x-150 transition-all duration-700 origin-center'
                              : name === 'displacement' ? 'group-hover/card:translate-y-full group-hover/card:skew-x-6 transition-all duration-700'
                              : name === 'StereoViewer' ? 'group-hover/card:scale-x-0 group-hover/card:rotate-y-90 transition-all duration-700 origin-center [transform-style:preserve-3d]'
                              : name === 'rotate_scale_fade' ? 'group-hover/card:rotate-[360deg] group-hover/card:scale-0 group-hover/card:opacity-0 transition-all duration-1000'
                              : name === 'Revolve_Left' ? 'group-hover/card:rotate-[-180deg] group-hover/card:translate-x-full group-hover/card:opacity-0 transition-all duration-1000 origin-left'
                              : name === 'multiply_blend' ? 'group-hover/card:mix-blend-multiply group-hover/card:opacity-0 transition-all duration-800'
                              : name === 'luma' ? 'group-hover/card:contrast-[4] group-hover/card:invert group-hover/card:opacity-0 transition-all duration-700'
                              : name === 'crosswarp' ? 'group-hover/card:scale-[0.5] group-hover/card:rotate-12 group-hover/card:opacity-0 transition-all duration-800 origin-center'
                              : name === 'LinearBlur' ? 'group-hover/card:blur-xl group-hover/card:opacity-0 transition-all duration-1000'
                              : name === 'DefocusBlur' ? 'group-hover/card:blur-[8px] group-hover/card:scale-105 group-hover/card:opacity-0 transition-all duration-1200'
                              : name === 'DirectionalScaled' ? 'group-hover/card:scale-x-0 group-hover/card:translate-x-full transition-all duration-700 origin-left'
                              : 'group-hover/card:opacity-0 transition-opacity duration-700'
                            }`} />
                            <div className='absolute inset-0 flex items-end justify-center pb-1'>
                              <span className='text-[7px] font-bold text-white bg-black/60 px-1.5 py-0.5 rounded-full truncate max-w-[90%]'>{name}</span>
                            </div>
                            {isActive && <div className='absolute top-1 right-1 w-3 h-3 bg-sky-500 rounded-full flex items-center justify-center text-[6px] text-white font-bold'>✓</div>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              const currentClips = libraryTab === 'Principal' 
                ? clips 
                : (bankClips[libraryTab.toLowerCase()] || []);

              if (libraryTab === 'Stock' && currentClips.length === 0) {
                return (
                  <div className="flex flex-col items-center justify-center py-10 text-slate-500 space-y-2.5 bg-[#1C1C1E]/10 rounded-xl p-6 border border-dashed border-[#3a3a3c]/40 select-none">
                    <FolderOpen className="h-8 w-8 text-slate-600" />
                    <span className="text-xs font-semibold text-slate-400">Sin clips de stock aún</span>
                    <span className="text-[10px] text-slate-500 text-center max-w-[220px]">
                      Ajusta el slider de Stock en el panel de Timeline IA para buscar y descargar B-roll automáticamente de Pexels.
                    </span>
                  </div>
                );
              }
              
              if (currentClips.length === 0) {
                return (
                  <div className="text-center py-10 text-slate-500 text-xs italic">
                    No hay clips en esta carpeta.
                  </div>
                );
              }

              return currentClips.map(clip => (
                <div 
                  key={clip.id}
                  onClick={() => handleClipClick(clip)}
                  // Se puede ARRASTRAR a la fila «Encima» de la línea de tiempo, o sobre un clip (09-11-2026).
                  draggable={!!clip.path && clip.type !== 'audio'}
                  onDragStart={(e) => { if (clip.path) empezarArrastreDeClip(e, clip.path, clip.name); }}
                  className={`border rounded-xl overflow-hidden p-2 flex space-x-3 transition-all cursor-pointer relative group/clip ${
                    activeVideoUrl === clip.url && clip.url
                      ? 'bg-indigo-950/30 border-indigo-500/55'
                      : 'bg-[#1C1C1E] border-[#3a3a3c]/60 hover:border-slate-700'
                  }`}
                >
                  <div className="w-20 h-14 bg-indigo-950/80 rounded-lg flex items-center justify-center relative overflow-hidden group flex-shrink-0">
                    {clip.thumbnailUrl ? (
                      <img src={clip.thumbnailUrl} className="w-full h-full object-cover" alt="miniatura" />
                    ) : (
                      <Video className="h-5 w-5 text-indigo-400" />
                    )}
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="h-4 w-4 text-white fill-white" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                    <div className="pr-12">
                      <h4 className="text-xs font-semibold truncate" title={clip.name}>{clip.name}</h4>
                      <p className="text-[10px] text-slate-500 truncate" title={clip.path}>{clip.size || 'N/A'} • {clip.type === 'video' ? 'Video' : 'Audio'}</p>
                    </div>
                    <span className="text-[10px] font-mono text-indigo-400 bg-indigo-500/10 self-start px-1.5 py-0.5 rounded-md">{clip.duration}</span>
                  </div>
                  <div className="absolute top-2 right-2 flex space-x-1 opacity-0 group-hover/clip:opacity-100 transition-opacity z-20">
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        addClipToTimeline(clip);
                      }}
                      className="p-1 bg-indigo-600 border border-indigo-500 hover:bg-indigo-500 rounded-md text-white shadow-sm"
                      title="Añadir al Timeline"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    {(
                      <button 
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (libraryTab === 'Principal') {
                            setClips(prev => prev.filter(c => c.id !== clip.id));
                            setTimelineVideoClips(prev => prev.filter(t => t.name !== clip.name));
                          } else {
                            try {
                              const cat = libraryTab.toLowerCase();
                              const res = await window.electronAPI.deleteBankClip({
                                category: cat,
                                file: clip.name
                              });
                              if (res && res.success) {
                                await loadClipsForCategory(cat);
                                setTimelineVideoClips(prev => prev.filter(t => t.name !== `${clip.name} (${cat})`));
                              } else {
                                console.error('Error al eliminar clip:', res?.error);
                              }
                            } catch (err) {
                              console.error('Excepción al eliminar clip:', err);
                            }
                          }
                        }}
                        className="p-1 bg-[#0D0D0F]/85 border border-[#3a3a3c] hover:border-red-500/50 hover:text-red-400 rounded-md text-slate-400 cursor-pointer"
                        title="Eliminar de la biblioteca"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              ));
            })()}
          </div>
          </div>
          </>
          )}
        </section>

        {/* Resizer 1: Library Resizer */}
        <div
          onMouseDown={handleLibraryResizeMouseDown}
          className="w-1 bg-[#0D0D0F] hover:bg-indigo-500/85 active:bg-indigo-650 transition-colors cursor-col-resize flex-shrink-0 z-40 relative group"
        >
          <div className="absolute inset-y-0 -left-1 -right-1 cursor-col-resize" />
        </div>

        {/* Panel de Voice Studio */}
        {showVoiceStudio && (
          <section className='w-[300px] bg-[#1C1C1E]/70 border-r border-[#3a3a3c]/80 flex flex-col flex-shrink-0 overflow-hidden'>
            <VoiceStudio />
          </section>
        )}

        {/* Panel de Transiciones */}
        {showTransitionsPanel && (
          <section className='w-[280px] bg-[#1C1C1E]/70 border-r border-[#3a3a3c]/80 flex flex-col flex-shrink-0 overflow-hidden'>
            <div className='p-3 border-b border-[#3a3a3c]/80 flex justify-between items-center'>
              <span className='text-xs font-bold text-sky-300 uppercase tracking-wider'>✦ Transiciones</span>
              <button
                onClick={() => setShowTransitionsPanel(false)}
                className='text-slate-500 hover:text-red-400 text-sm transition-colors'
              >✕</button>
            </div>
            <div className='flex-1 overflow-y-auto p-2'>
              <div className='grid grid-cols-3 gap-1.5'>
                {[
                  'fade','dissolve','morph','CrossZoom','pixelize',
                  'GlitchDisplace','ripple','crosswarp','fadegrayscale',
                  'fadecolor','burn','luma','flyeye','randomsquares',
                  'wipeUp','LinearBlur','colorphase','rotate_scale_fade',
                  'multiply_blend','kaleidoscope','powerKaleido','TVStatic',
                  'static_wipe','SimpleZoom','SimpleZoomOut','zoomInOut',
                  'StereoViewer','displacement','DirectionalScaled',
                  'HSVfade','StaticFade','parametric_glitch','mosaic_transition',
                  'ButterflyWaveScrawler','old_tv_lost_signal','DefocusBlur',
                  'directionalwipe','Revolve_Left'
                ].map(name => {
                  const isActive = selectedTransitions.includes(name);
                  return (
                    <div
                      key={name}
                      draggable
                      onDragStart={() => setDraggingTransition(name)}
                      onDragEnd={() => setDraggingTransition(null)}
                      onClick={() => {
                        setSelectedTransitions(prev =>
                          prev.includes(name)
                            ? prev.filter(n => n !== name)
                            : [...prev, name]
                        );
                      }}
                      className={`aspect-square rounded-lg overflow-hidden relative cursor-grab active:cursor-grabbing group/card ${
                        isActive
                          ? 'ring-2 ring-sky-500/60'
                          : 'ring-1 ring-slate-700/50 hover:ring-slate-500/50'
                      } ${draggingTransition === name ? 'opacity-40 scale-90' : ''}`}
                    >
                      <div className='absolute inset-0 bg-black' />
                      <div className={`absolute inset-0 bg-gradient-to-br from-white/90 via-slate-300/80 to-white/70 ${
                        name === 'fade' ? 'opacity-100 group-hover/card:opacity-0 transition-opacity duration-1000'
                        : name === 'dissolve' ? 'opacity-100 group-hover/card:opacity-0 transition-opacity duration-[1500ms]'
                        : name === 'HSVfade' ? 'group-hover/card:opacity-0 group-hover/card:hue-rotate-180 transition-all duration-1000'
                        : name === 'StaticFade' ? 'group-hover/card:opacity-0 group-hover/card:grayscale transition-all duration-700'
                        : name === 'fadegrayscale' ? 'group-hover/card:opacity-30 group-hover/card:grayscale transition-all duration-1000'
                        : name === 'fadecolor' ? 'group-hover/card:opacity-0 group-hover/card:saturate-[3] transition-all duration-800'
                        : name === 'CrossZoom' ? 'group-hover/card:scale-[4] group-hover/card:opacity-0 transition-all duration-700 origin-center'
                        : name === 'SimpleZoom' ? 'group-hover/card:scale-[2] group-hover/card:opacity-0 transition-all duration-1000 origin-center'
                        : name === 'SimpleZoomOut' ? 'group-hover/card:scale-[0.2] group-hover/card:opacity-0 transition-all duration-1000 origin-center'
                        : name === 'zoomInOut' ? 'group-hover/card:scale-[3] group-hover/card:rotate-6 group-hover/card:opacity-0 transition-all duration-800 origin-center'
                        : name === 'directionalwipe' ? 'group-hover/card:[clip-path:inset(0_100%_0_0)] transition-all duration-1000 [clip-path:inset(0_0_0_0)]'
                        : name === 'static_wipe' ? 'group-hover/card:[clip-path:inset(0_0_0_100%)] transition-all duration-1000 [clip-path:inset(0_0_0_0)]'
                        : name === 'wipeUp' ? 'group-hover/card:[clip-path:inset(100%_0_0_0)] transition-all duration-1000 [clip-path:inset(0_0_0_0)]'
                        : name === 'GlitchDisplace' ? 'group-hover/card:translate-x-3 group-hover/card:-translate-y-2 group-hover/card:skew-x-12 transition-all duration-300'
                        : name === 'TVStatic' ? 'group-hover/card:opacity-0 group-hover/card:contrast-[5] group-hover/card:brightness-[2] transition-all duration-500'
                        : name === 'parametric_glitch' ? 'group-hover/card:skew-y-6 group-hover/card:hue-rotate-90 group-hover/card:translate-x-1 transition-all duration-400'
                        : name === 'old_tv_lost_signal' ? 'group-hover/card:scale-y-[0.02] group-hover/card:brightness-[3] transition-all duration-500 origin-center'
                        : name === 'pixelize' ? 'group-hover/card:blur-[6px] group-hover/card:opacity-0 transition-all duration-700'
                        : name === 'mosaic_transition' ? 'group-hover/card:blur-[3px] group-hover/card:scale-110 group-hover/card:opacity-0 transition-all duration-800'
                        : name === 'randomsquares' ? 'group-hover/card:opacity-0 group-hover/card:blur-[1px] transition-all duration-500 [transition-timing-function:steps(8)]'
                        : name === 'flyeye' ? 'group-hover/card:blur-lg group-hover/card:scale-90 group-hover/card:opacity-0 transition-all duration-600'
                        : name === 'ripple' ? 'group-hover/card:scale-[1.3] group-hover/card:rotate-3 group-hover/card:opacity-0 transition-all duration-1000'
                        : name === 'kaleidoscope' ? 'group-hover/card:rotate-90 group-hover/card:scale-75 group-hover/card:opacity-0 transition-all duration-1000'
                        : name === 'powerKaleido' ? 'group-hover/card:rotate-180 group-hover/card:scale-50 group-hover/card:opacity-0 transition-all duration-1000'
                        : name === 'ButterflyWaveScrawler' ? 'group-hover/card:rotate-[30deg] group-hover/card:skew-y-6 group-hover/card:opacity-0 transition-all duration-1000'
                        : name === 'burn' ? 'group-hover/card:brightness-[5] group-hover/card:contrast-[2] group-hover/card:opacity-0 transition-all duration-1000'
                        : name === 'colorphase' ? 'group-hover/card:hue-rotate-[270deg] group-hover/card:opacity-0 transition-all duration-1000'
                        : name === 'morph' ? 'group-hover/card:scale-y-0 group-hover/card:scale-x-150 transition-all duration-700 origin-center'
                        : name === 'displacement' ? 'group-hover/card:translate-y-full group-hover/card:skew-x-6 transition-all duration-700'
                        : name === 'StereoViewer' ? 'group-hover/card:scale-x-0 group-hover/card:rotate-y-90 transition-all duration-700 origin-center [transform-style:preserve-3d]'
                        : name === 'rotate_scale_fade' ? 'group-hover/card:rotate-[360deg] group-hover/card:scale-0 group-hover/card:opacity-0 transition-all duration-1000'
                        : name === 'Revolve_Left' ? 'group-hover/card:rotate-[-180deg] group-hover/card:translate-x-full group-hover/card:opacity-0 transition-all duration-1000 origin-left'
                        : name === 'multiply_blend' ? 'group-hover/card:mix-blend-multiply group-hover/card:opacity-0 transition-all duration-800'
                        : name === 'luma' ? 'group-hover/card:contrast-[4] group-hover/card:invert group-hover/card:opacity-0 transition-all duration-700'
                        : name === 'crosswarp' ? 'group-hover/card:scale-[0.5] group-hover/card:rotate-12 group-hover/card:opacity-0 transition-all duration-800 origin-center'
                        : name === 'LinearBlur' ? 'group-hover/card:blur-xl group-hover/card:opacity-0 transition-all duration-1000'
                        : name === 'DefocusBlur' ? 'group-hover/card:blur-[8px] group-hover/card:scale-105 group-hover/card:opacity-0 transition-all duration-1200'
                        : name === 'DirectionalScaled' ? 'group-hover/card:scale-x-0 group-hover/card:translate-x-full transition-all duration-700 origin-left'
                        : 'group-hover/card:opacity-0 transition-opacity duration-700'
                      }`} />
                      <div className='absolute inset-0 flex items-end justify-center pb-1'>
                        <span className='text-[7px] font-bold text-white bg-black/60 px-1.5 py-0.5 rounded-full truncate max-w-[90%]'>{name}</span>
                      </div>
                      {isActive && <div className='absolute top-1 right-1 w-3 h-3 bg-sky-500 rounded-full flex items-center justify-center text-[6px] text-white font-bold'>✓</div>}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className='p-2 border-t border-[#3a3a3c]/80 text-[9px] text-slate-500 text-center'>
              {selectedTransitions.length} de 38 activas
            </div>
          </section>
        )}

        {/* ── DESCARGAR UN VIDEO DE UNA RED SOCIAL ──────────────────────────────
            Pegas el enlace, eliges la gaveta y se baja a
            <userData>/descargas/<gaveta>/<dia>/. El nombre sale de la fecha, la hora y
            la red, para que el fichero siga diciendo de donde vino aunque lo muevas. */}
        {showDescargasPanel && (
          <section className='w-[300px] bg-[#1C1C1E]/70 border-r border-[#3a3a3c]/80 flex flex-col flex-shrink-0 overflow-hidden'>
            <div className='p-3 border-b border-[#3a3a3c]/80 flex justify-between items-center'>
              <span className='text-xs font-bold text-rose-300 uppercase tracking-wider'>⬇ Descargar vídeo</span>
              <button onClick={() => setShowDescargasPanel(false)}
                className='text-slate-500 hover:text-red-400 text-sm transition-colors'>✕</button>
            </div>

            <div className='p-3 space-y-3 border-b border-[#3a3a3c]/60'>
              <input
                type='text' value={descargaUrl} placeholder='Pega aquí el enlace'
                onChange={e => setDescargaUrl(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !descargando) void lanzarDescarga(); }}
                className='w-full bg-[#242426] border border-[#3a3a3c] rounded-lg px-2.5 py-2 text-[11px] text-slate-200 placeholder-slate-600 focus:border-rose-400/60 focus:outline-none'
              />
              <div className='grid grid-cols-2 gap-1 bg-[#1C1C1E]/60 p-1 rounded-xl border border-[#3a3a3c]'>
                {([['ideas', 'Idea para vídeo'], ['intros', 'Intro']] as const).map(([valor, texto]) => (
                  <button key={valor} onClick={() => setDescargaCarpeta(valor)}
                    className={`py-1.5 text-[10px] font-bold rounded-lg transition-all ${
                      descargaCarpeta === valor ? 'bg-rose-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
                    }`}>{texto}</button>
                ))}
              </div>
              <button
                onClick={() => void lanzarDescarga()}
                disabled={descargando || !descargaUrl.trim()}
                className='w-full py-2 bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white text-xs font-bold rounded-xl disabled:opacity-40 disabled:cursor-not-allowed transition-all'
              >
                {descargando ? 'Descargando…' : 'Descargar'}
              </button>
              {descargaProgreso && (
                <div className='space-y-1'>
                  <div className='h-1.5 bg-[#242426] rounded-full overflow-hidden'>
                    <div className='h-full bg-rose-500 transition-all'
                      style={{ width: `${descargaProgreso.porcentaje ?? 0}%` }} />
                  </div>
                  <p className={`text-[10px] ${descargaProgreso.fase === 'error' ? 'text-red-400' : 'text-slate-400'}`}>
                    {descargaProgreso.fase === 'error' ? 'Error: ' : ''}{descargaProgreso.detalle || descargaProgreso.fase}
                  </p>
                </div>
              )}
            </div>

            <div className='px-3 py-2 flex items-center justify-between'>
              <span className='text-[10px] text-slate-500 font-bold uppercase tracking-wider'>
                {descargas.length} en {descargaCarpeta === 'ideas' ? 'ideas' : 'intros'}
              </span>
              <button onClick={() => void window.electronAPI.abrirCarpetaDescargas({ carpeta: descargaCarpeta })}
                className='text-[10px] text-slate-500 hover:text-rose-300 transition-colors'>abrir carpeta</button>
            </div>
            <div className='flex-1 overflow-y-auto px-2 pb-2 space-y-1'>
              {descargas.length === 0 ? (
                <p className='text-[10px] text-slate-600 text-center py-8'>Todavía no hay nada aquí</p>
              ) : descargas.map(d => (
                <div
                  key={d.ruta}
                  onClick={() => { if (d.url) { setActiveVideoUrl(d.url); setIsPlaying(false); } }}
                  // Arrastrarlo ENCIMA de un clip de la pista Vídeo lo cambia por este (encaje automático).
                  draggable
                  onDragStart={(e) => empezarArrastreDeClip(e, d.ruta, d.nombre)}
                  title='Arrástralo encima de un clip de la pista Vídeo para cambiarlo'
                  className='group/desc bg-[#242426]/60 border border-[#3a3a3c]/60 hover:border-rose-500/50 rounded-lg p-1.5 flex gap-2 cursor-pointer transition-all relative'
                >
                  <div className='w-16 h-11 bg-rose-950/40 rounded-md overflow-hidden flex-shrink-0 flex items-center justify-center'>
                    {d.thumbnailUrl
                      ? <img src={d.thumbnailUrl} className='w-full h-full object-cover' alt='' />
                      : <Video className='h-4 w-4 text-rose-400/70' />}
                  </div>
                  <div className='flex-1 min-w-0'>
                    <p className='text-[10px] text-slate-300 truncate' title={d.nombre}>{d.nombre}</p>
                    <p className='text-[9px] text-slate-600'>
                      {d.dia} · {(d.bytes / 1048576).toFixed(1)} MB
                      {d.durationSeconds ? ` · ${Math.round(d.durationSeconds)}s` : ''}
                    </p>
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); usarDescarga(d); }}
                    title='Usar en el montaje'
                    className='absolute top-1 right-1 p-1 bg-rose-600 hover:bg-rose-500 rounded-md text-white opacity-0 group-hover/desc:opacity-100 transition-opacity'
                  >
                    <Plus className='h-3 w-3' />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {showImportPanel && (
          <section className='w-[280px] bg-[#1C1C1E]/70 border-r border-[#3a3a3c]/80 flex flex-col flex-shrink-0 overflow-hidden'>
            <div className='p-3 border-b border-[#3a3a3c]/80 flex justify-between items-center'>
              <span className='text-xs font-bold text-emerald-300 uppercase tracking-wider'>📥 Clips Importados</span>
              <button
                onClick={() => setShowImportPanel(false)}
                className='text-slate-500 hover:text-red-400 text-sm transition-colors'
              >✕</button>
            </div>
            <div className='flex-1 overflow-y-auto p-2'>
              {importedClips.length === 0 ? (
                <div className='flex flex-col items-center justify-center h-full py-12'>
                  <div className='text-3xl mb-3'>📁</div>
                  <p className='text-xs text-slate-500 text-center mb-3'>No hay clips importados</p>
                  <button
                    onClick={() => {
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.multiple = true;
                      input.accept = 'video/*,image/*';
                      input.onchange = async (e: any) => {
                        const files = Array.from(e.target.files || []) as File[];
                        const newClips: any[] = [];
                        for (const f of files) {
                          const clip: any = {
                            id: `import-${Date.now()}-${Math.random()}`,
                            name: f.name,
                            path: (f as any).path || f.name,
                            type: f.type.startsWith('video') ? 'video' : 'image',
                            size: f.size,
                            thumbnail: null,
                          };
                          if (clip.type === 'video' && clip.path) {
                            try {
                              const res = await window.electronAPI.generateThumbnail(clip.path);
                              if (res && res.success && res.thumbnail) {
                                clip.thumbnail = res.thumbnail;
                              }
                            } catch (err) {
                              console.error('Error generando thumbnail:', err);
                            }
                          }
                          newClips.push(clip);
                        }
                        setImportedClips(prev => [...prev, ...newClips]);
                      };
                      input.click();
                    }}
                    className='px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-lg transition-all shadow-sm shadow-emerald-500/30'
                  >
                    Importar archivos
                  </button>
                </div>
              ) : (
                <div>
                  <div className='grid grid-cols-3 gap-2'>
                    {importedClips.map(clip => (
                      <div key={clip.id}
                        // Tenía el cursor de «agarrar» sin poder arrastrarse. Ahora, soltado encima
                        // de un clip de la pista Vídeo, lo cambia por este (encaje automático).
                        draggable={clip.type === 'video' && !!clip.path}
                        onDragStart={(e) => empezarArrastreDeClip(e, clip.path, clip.name)}
                        title='Arrástralo encima de un clip de la pista Vídeo para cambiarlo'
                        className='relative aspect-square bg-[#0D0D0F] rounded-lg border border-[#3a3a3c]/50 hover:border-emerald-500/40 cursor-grab transition-all overflow-hidden group'>
                        <div className='absolute inset-0'>
                          {clip.thumbnail ? (
                            <img src={clip.thumbnail} className='w-full h-full object-cover' alt={clip.name} />
                          ) : (
                            <div className='w-full h-full flex flex-col items-center justify-center'>
                              <div className='text-2xl mb-1'>{clip.type === 'video' ? '🎬' : '🖼️'}</div>
                            </div>
                          )}
                          <div className='absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-1'>
                            <div className='text-[8px] text-white truncate'>{clip.name.replace(/\.[^/.]+$/, '')}</div>
                          </div>
                        </div>
                        <button
                          onClick={() => setImportedClips(prev => prev.filter(c => c.id !== clip.id))}
                          className='absolute top-1 right-1 w-4 h-4 bg-[#0D0D0F]/80 rounded-full text-slate-600 hover:text-red-400 text-[10px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all'
                        >✕</button>
                      </div>
                    ))}
                    <button
                      onClick={() => {
                        const input = document.createElement('input');
                        input.type = 'file';
                        input.multiple = true;
                        input.accept = 'video/*,image/*';
                        input.onchange = async (e: any) => {
                          const files = Array.from(e.target.files || []) as File[];
                          const newClips: any[] = [];
                          for (const f of files) {
                            const clip: any = {
                              id: `import-${Date.now()}-${Math.random()}`,
                              name: f.name,
                              path: (f as any).path || f.name,
                              type: f.type.startsWith('video') ? 'video' : 'image',
                              size: f.size,
                              thumbnail: null,
                            };
                            if (clip.type === 'video' && clip.path) {
                              try {
                                const res = await window.electronAPI.generateThumbnail(clip.path);
                                if (res && res.success && res.thumbnail) {
                                  clip.thumbnail = res.thumbnail;
                                }
                              } catch (err) {
                                console.error('Error generando thumbnail:', err);
                              }
                            }
                            newClips.push(clip);
                          }
                          setImportedClips(prev => [...prev, ...newClips]);
                        };
                        input.click();
                      }}
                      className='aspect-square bg-[#0D0D0F] border border-dashed border-[#3a3a3c] rounded-lg flex flex-col items-center justify-center hover:border-emerald-500/40 hover:text-emerald-400 text-slate-600 transition-all cursor-pointer'
                    >
                      <div className='text-lg mb-0.5'>+</div>
                      <div className='text-[9px]'>Agregar</div>
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className='p-2 border-t border-[#3a3a3c]/80 text-[9px] text-slate-500 text-center'>
              {importedClips.length} clips importados
            </div>
          </section>
        )}

        {/* Center: Canvas Player */}
        {/* CON VIDEO EN EL TIMELINE, «Crear IA» SE PONE AL LADO DEL REPRODUCTOR Y NO EN SU SITIO:
            John lo pidió el 5-11-2026 -- sin esto no había play, ni atrás ni adelante para ver lo
            que acababa de montar --. Mientras elige guion se queda sola: las tres propuestas
            necesitan el ancho. */}
        {appMode === 'crear' && (
          <section className={`${crearConReproductor ? 'w-[42%] min-w-[440px] border-r border-[#3a3a3c]' : 'flex-1'} bg-[#0D0D0F] flex flex-col p-6 overflow-y-auto`}>
            <div className="flex-1 flex items-center justify-center">
              <CrearIA
                estrecho={crearConReproductor}
                fuente={crearFuente} onFuente={setCrearFuente}
                enlace={crearEnlace} onEnlace={setCrearEnlace}
                archivo={crearArchivo} onArchivo={setCrearArchivo}
                cortos={crearCortos} onCortos={setCrearCortos}
                detective={crearDetective} onDetective={setCrearDetective}
                guionPropio={crearGuionPropio} onGuionPropio={setCrearGuionPropio}
                idea={crearIdea} onIdea={setCrearIdea}
                noticia={crearNoticia} onNoticia={setCrearNoticia}
                duracion={crearMinutos} onDuracion={setCrearMinutos}
                formato={crearFormato} onFormato={setCrearFormato}
                estilo={crearEstilo} onEstilo={setCrearEstilo}
                investigar={crearInvestigar} onInvestigar={setCrearInvestigar}
                pais={crearPais} onPais={setCrearPais}
                run={crearRun} bloqueo={crearBloqueo} descarga={descargaProgreso}
                onCrear={crearArrancar}
                onElegir={i => setCrearRun(r => r && r.propuestas[i] && !r.propuestas[i].error ? { ...r, elegida: i, texto: r.propuestas[i].texto } : r)}
                onEditar={t => setCrearRun(r => r ? { ...r, texto: t } : r)}
                onPulir={() => { void crearPulir(); }}
                onRehacer={() => crearIr('guiones', { propuestas: [], avisos: [] })}
                onSeguir={crearSeguir}
                onReintentar={() => setCrearRun(r => r ? { ...r, error: '', intento: r.intento + 1 } : r)}
                onCancelar={crearCancelar}
                onCerrar={crearCerrar}
                onPegatinas={() => crearIr('pegatinas', { imagenes: true })} />
            </div>
          </section>
        )}
        {(appMode !== 'crear' || crearConReproductor) && (
        <section className="flex-1 bg-[#0D0D0F] flex flex-col p-4 overflow-hidden">
          <div 
            ref={playerWrapperRef}
            onMouseMove={handleFullscreenMouseMove}
            className="flex-1 bg-[#0D0D0F] border border-[#3a3a3c] rounded-2xl relative overflow-hidden flex items-center justify-center group shadow-inner"
          >
            {/* Player Canvas Mockup / Real Player */}

            
            {activeVideoUrl ? (
              <div 
                onWheel={handlePreviewWheel}
                onMouseDown={handlePreviewMouseDown}
                onMouseMove={handlePreviewMouseMove}
                onMouseUp={handlePreviewMouseUpOrLeave}
                onMouseLeave={handlePreviewMouseUpOrLeave}
                className={`relative z-10 bg-black shadow-2xl transition-all duration-300 flex items-center justify-center overflow-hidden border border-[#3a3a3c] ${
                  aspectRatio === 'vertical' 
                    ? 'h-[95%] aspect-[9/16]' 
                    : aspectRatio === 'square' 
                    ? 'h-[95%] aspect-square' 
                    : 'w-[95%] aspect-video'
                }`}
              >
                {perfectSyncMode && activeV2OverlayClip && (
                  <video
                    key={activeV2OverlayClip.id}
                    ref={videoV2Ref}
                    src={activeV2OverlayClip.url || (activeV2OverlayClip.path ? rutaAUrl(activeV2OverlayClip.path) : '')}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      zIndex: 10
                    }}
                    muted
                    controls={false}
                    className='pointer-events-none'
                  />
                )}
                <video
                  ref={hiddenVideoRef}
                  style={{ display: 'none' }}
                  muted
                  preload='auto'
                />
                {/* ── PANTALLA DIVIDIDA: Cabecera negra con título gancho + Vídeo YouTube arriba con difuminado central ── */}
                {pantallaDividida.activo && aspectRatio === 'vertical' && pantallaDividida.rutaYoutube && (
                  <>
                    <div
                      className="absolute inset-x-0 top-0 pointer-events-none flex flex-col items-center justify-center px-3 text-center"
                      style={{
                        height: '18%',
                        zIndex: 15,
                        background: 'linear-gradient(to bottom, #000000 72%, rgba(0,0,0,0) 100%)',
                      }}
                    >
                      {pantallaDividida.tituloArriba && (
                        <div className="text-white font-black uppercase tracking-tight leading-tight text-[15px] drop-shadow">
                          {pantallaDividida.tituloArriba}
                        </div>
                      )}
                      {pantallaDividida.subtituloArriba && (
                        <div className="text-slate-200/90 italic text-[11px] leading-tight mt-0.5 drop-shadow">
                          {pantallaDividida.subtituloArriba}
                        </div>
                      )}
                    </div>
                    <div
                      className="absolute inset-x-0 pointer-events-none overflow-hidden"
                      style={{
                        top: '14%',
                        height: '43%',
                        zIndex: 12,
                        WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 10%, black 74%, transparent 100%)',
                        maskImage: 'linear-gradient(to bottom, transparent 0%, black 10%, black 74%, transparent 100%)',
                      }}
                    >
                      <video
                        ref={splitTopVideoRef}
                        src={rutaAUrl(pantallaDividida.rutaYoutube)}
                        muted
                        playsInline
                        controls={false}
                        className="w-full h-full object-cover select-none pointer-events-none"
                        style={{
                          transform: pantallaDividida.espejo ? 'scaleX(-1)' : 'none',
                        }}
                      />
                    </div>
                  </>
                )}

                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: pantallaDividida.activo && aspectRatio === 'vertical' && pantallaDividida.rutaYoutube ? '48%' : 0,
                    bottom: 0,
                    width: '100%',
                    height: pantallaDividida.activo && aspectRatio === 'vertical' && pantallaDividida.rutaYoutube ? '52%' : '100%',
                    opacity: mainVideoOpacity,
                    transition: mainVideoTransition,
                    zIndex: 9,
                    ...(pantallaDividida.activo && aspectRatio === 'vertical' && pantallaDividida.rutaYoutube
                      ? {
                          WebkitMaskImage: 'linear-gradient(to top, black 78%, transparent 100%)',
                          maskImage: 'linear-gradient(to top, black 78%, transparent 100%)',
                        }
                      : {}),
                  }}
                  className="pointer-events-none"
                >
                  {/* El relleno difuminado: detrás del vídeo, asoma donde el recorte o el zoom dejan hueco.
                      Solo con clips de tu vídeo original, que son los únicos que llevan recorte y zoom. */}
                  <FondoDifuminado video={videoRef} activo={!!activeVideoUrl && (!!activeCrop || zoom !== 1) && (() => {
                    const cat = sortedVideoClips[currentClipIndex]?.category?.toLowerCase(); return cat === 'original' || cat === 'originales' })()} />
                  <video 
                    id="preview-video"
                    ref={videoRef}
                    src={activeVideoUrl || ''}
                    style={{
                      display: activeVideoUrl ? 'block' : 'none',
                      transform: (() => { const cat = sortedVideoClips[currentClipIndex]?.category?.toLowerCase(); return (cat === 'original' || cat === 'originales') ? `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom}) ${isMirrored ? 'scaleX(-1)' : 'scaleX(1)'}` : 'translate(0px, 0px) scale(1)'; })(),
                      clipPath: (() => { const cat = sortedVideoClips[currentClipIndex]?.category?.toLowerCase(); return activeCrop && (cat === 'original' || cat === 'originales') ? `inset(${activeCrop.top}% ${activeCrop.right}% ${activeCrop.bottom}% ${activeCrop.left}%)` : 'none'; })(),
                    }}
                    className="w-full h-full object-cover select-none pointer-events-none transition-transform duration-75 ease-out"
                    controls={false}
                    onLoadedMetadata={handleLoadedMetadata}
                    onCanPlay={handleVideoCanPlay}
                    onDurationChange={handleDurationChange}
                    onEnded={handleEnded}
                    onTimeUpdate={handleTimeUpdate}
                  />
                </div>

                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: pantallaDividida.activo && aspectRatio === 'vertical' && pantallaDividida.rutaYoutube ? '48%' : 0,
                    bottom: 0,
                    width: '100%',
                    height: pantallaDividida.activo && aspectRatio === 'vertical' && pantallaDividida.rutaYoutube ? '52%' : '100%',
                    opacity: video2Opacity,
                    transition: video2Transition,
                    zIndex: 10,
                    ...(pantallaDividida.activo && aspectRatio === 'vertical' && pantallaDividida.rutaYoutube
                      ? {
                          WebkitMaskImage: 'linear-gradient(to top, black 78%, transparent 100%)',
                          maskImage: 'linear-gradient(to top, black 78%, transparent 100%)',
                        }
                      : {}),
                  }}
                  className="pointer-events-none"
                >
                  <video 
                    id="preview-video-2"
                    ref={videoRef2}
                    src={transitionNextUrl || ''}
                    style={{
                      display: transitionNextUrl ? 'block' : 'none',
                      transform: (() => {
                        const nextIdx = currentClipIndex + 1;
                        const nextClip = sortedVideoClips[nextIdx];
                        const cat = nextClip?.category?.toLowerCase();
                        return (cat === 'original' || cat === 'originales')
                          ? `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom}) ${isMirrored ? 'scaleX(-1)' : 'scaleX(1)'}`
                          : 'translate(0px, 0px) scale(1)';
                      })(),
                      clipPath: (() => {
                        const nextIdx = currentClipIndex + 1;
                        const nextClip = sortedVideoClips[nextIdx];
                        const cat = nextClip?.category?.toLowerCase();
                        return activeCrop && (cat === 'original' || cat === 'originales')
                          ? `inset(${activeCrop.top}% ${activeCrop.right}% ${activeCrop.bottom}% ${activeCrop.left}%)`
                          : 'none';
                      })(),
                    }}
                    className="w-full h-full object-cover select-none pointer-events-none"
                    controls={false}
                    muted
                  />
                </div>

                {/* El vídeo de ENCIMA (capas, pistas v2, v3...): tapa al de abajo mientras dura, como
                    en el MP4. Por debajo de los subtítulos (z-20) y por encima de las transiciones. */}
                {/* Con transición de entrada o salida, en el preview se ve como un fundido corto; el
                    efecto exacto (zoom, barrido…) es el del vídeo exportado. */}
                <div style={{
                  position: 'absolute', inset: 0, zIndex: 15,
                  display: capas.length ? 'block' : 'none',
                  opacity: capaVisible ? 1 : 0,
                  transition: (capaVisible ? capaVisible.transicionEntrada : ultimaCapaVistaRef.current?.transicionSalida) ? 'opacity 0.3s ease' : 'none',
                }} className="pointer-events-none">
                  <video ref={capaVideoRef} muted playsInline className="w-full h-full object-cover select-none pointer-events-none"
                    // Su zoom y su encuadre propios: translate en % de su propio tamaño + scale desde
                    // el centro, la misma cuenta que `filtroZoomDeCapa` aplica al exportar.
                    style={(() => {
                      const e = capaVisible ? encuadreDeCapa(capaVisible) : { zoom: 1, panX: 0, panY: 0 }
                      // scaleX(-1) al final = se voltea primero y luego se amplía y desplaza (igual que el export).
                      return { transform: `translate(${e.panX * 100}%, ${e.panY * 100}%) scale(${e.zoom})${capaVisible?.espejo ? ' scaleX(-1)' : ''}` }
                    })()} />
                </div>

                {/* Las PEGATINAS de «Vídeos cortos»: encima del vídeo y de las capas, por debajo de los subtítulos.
                    Las cajas vienen en el cuadro del formato (cw x ch), así que van en % del reproductor. */}
                {pegatinasVisibles.length > 0 && (
                  <div style={{ position: 'absolute', inset: 0, zIndex: 16 }} className="pointer-events-none">
                    {pegatinasVisibles.map(({ p, s, alfa, dy, cw, ch }) => (
                      <img key={p.id} src={rutaAUrl(p.archivo)} alt="" draggable={false}
                        style={{ position: 'absolute', left: `${p.caja.x / cw * 100}%`, top: `${p.caja.y / ch * 100}%`, width: `${p.caja.w / cw * 100}%`,
                          opacity: alfa, transform: `translateY(${dy / p.caja.h * 100}%) scale(${s})`, transformOrigin: 'center',
                          filter: 'drop-shadow(4px 6px 6px rgba(0,0,0,0.55))' }} />
                    ))}
                  </div>
                )}

                {/* Subtítulos: un solo <canvas> encima del vídeo. Al arrastrarlo se mueve el
                    bloque entero (es un dibujo, no palabras sueltas), como en CapCut. */}
                <CapaSubtitulos
                  config={subtitulos}
                  onConfig={setSubtitulos}
                  bloques={bloquesSubtitulo}
                  tiempo={currentTimeForUI}
                  tiempoRef={currentTimeRef}
                  editando={isSubtitling && !isCropping}
                  ocultarEn={tramosSinSubs}
                />
                {isSubtitling && (
                  <PanelSubtitulos
                    config={subtitulos}
                    onConfig={setSubtitulos}
                    fuente={fuenteSubtitulos}
                    totalBloques={bloquesSubtitulo.length}
                    onCerrar={() => setIsSubtitling(false)}
                    hayVideo={!!firstVideoInLibrary?.path}
                    transcribiendo={isTranscribing}
                    onTranscribir={() => {
                      if (firstVideoInLibrary?.path) window.electronAPI.startTranscription(firstVideoInLibrary.path)
                    }}
                  />
                )}

                {/* Crop Editor Overlay */}
                {isCropping && (
                   <div className="absolute inset-0 z-30 select-none cursor-crosshair">
                     {/* Dark surrounding panels */}
                     <div 
                       className="absolute left-0 right-0 top-0 bg-black/70 border-b border-white/10" 
                       style={{ height: `${cropRect.top}%` }}
                     />
                     <div 
                       className="absolute left-0 right-0 bottom-0 bg-black/70 border-t border-white/10" 
                       style={{ height: `${cropRect.bottom}%` }}
                     />
                     <div 
                       className="absolute left-0 bg-black/70 border-r border-white/10" 
                       style={{ 
                         top: `${cropRect.top}%`, 
                         bottom: `${cropRect.bottom}%`, 
                         width: `${cropRect.left}%` 
                       }}
                     />
                     <div 
                       className="absolute right-0 bg-black/70 border-l border-white/10" 
                       style={{ 
                         top: `${cropRect.top}%`, 
                         bottom: `${cropRect.bottom}%`, 
                         width: `${cropRect.right}%` 
                       }}
                     />

                     {/* Draggable Crop Box Area */}
                     <div 
                       className="absolute border-2 border-indigo-500 border-dashed"
                       style={{
                         left: `${cropRect.left}%`,
                         right: `${cropRect.right}%`,
                         top: `${cropRect.top}%`,
                         bottom: `${cropRect.bottom}%`
                       }}
                     >
                       {/* Interactive Crop Handles */}
                       <div 
                         onMouseDown={(e) => handleCropResizeMouseDown(e, 'top-left')}
                         className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-indigo-500 rounded-full cursor-nwse-resize shadow"
                       />
                       <div 
                         onMouseDown={(e) => handleCropResizeMouseDown(e, 'top-right')}
                         className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-indigo-500 rounded-full cursor-nesw-resize shadow"
                       />
                       <div 
                         onMouseDown={(e) => handleCropResizeMouseDown(e, 'bottom-left')}
                         className="absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-indigo-500 rounded-full cursor-nesw-resize shadow"
                       />
                       <div 
                         onMouseDown={(e) => handleCropResizeMouseDown(e, 'bottom-right')}
                         className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-indigo-500 rounded-full cursor-nwse-resize shadow"
                       />

                       {/* Confirm/Cancel */}
                       <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-[#1C1C1E]/90 border border-[#3a3a3c] rounded-xl px-2.5 py-1.5 shadow-2xl flex items-center space-x-2 z-45">
                         <button 
                           onClick={handleConfirmCrop}
                           className="bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold px-2 py-1 rounded transition-colors active:scale-95 cursor-pointer"
                         >
                           Aplicar
                         </button>
                         <button 
                           onClick={handleCancelCrop}
                           className="bg-[#3a3a3c] hover:bg-slate-700 text-slate-355 text-[10px] font-bold px-2 py-1 rounded transition-colors active:scale-95 cursor-pointer"
                         >
                           Cancelar
                         </button>
                       </div>
                     </div>
                   </div>
                 )}

                 {/* Overlay de Detective Gráficos (WebM con transparencia) o Gráficos Animados antiguos */}
                 {activeGraphicClip && activeGraphicClip.graphicData && (
                   activeGraphicClip.graphicData.webm ? (
                     <video
                       ref={detectiveWebmRef}
                       key={activeGraphicClip.id}
                       muted
                       playsInline
                       className="absolute inset-x-0 w-full object-contain z-20 select-none pointer-events-none"
                       style={
                         pantallaDividida.activo && aspectRatio === 'vertical' && pantallaDividida.rutaYoutube
                           ? { top: '48%', height: '52%' }
                           : { top: 0, height: '100%' }
                       }
                     />
                   ) : (
                     <div 
                       key={activeGraphicClip.id}
                       className={`absolute inset-0 z-20 flex items-end justify-center pb-[20%] transition-opacity duration-300 select-none pointer-events-none ${
                         graphicFading ? 'opacity-0' : 'opacity-100'
                       }`}
                     >
                       <AnimatedGraphic graphic={activeGraphicClip.graphicData} />
                     </div>
                   )
                 )}
              </div>
            ) : (
              /* Beautiful visualizer block inside player */
              <div className="relative text-center z-10 space-y-4">
                <div className="w-24 h-24 rounded-full border-4 border-indigo-500/30 border-t-indigo-500 animate-spin flex items-center justify-center shadow-lg shadow-indigo-500/20">
                  <Video className="h-8 w-8 text-indigo-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold tracking-wider text-indigo-300">PREVISUALIZACIÓN DE CANVAS</p>
                  <p className="text-xs text-slate-400">Listo para reproducir contenido del proyecto</p>
                </div>
              </div>
            )}

            {/* Overlay controller */}
            <div className="absolute bottom-4 right-4 bg-[#0D0D0F]/80 px-3 py-1.5 rounded-xl border border-[#3a3a3c] text-[11px] font-mono text-slate-350 flex items-center space-x-2 z-20">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span>{activeVideoUrl ? 'Reproductor Activo' : 'Full Res (1080p)'}</span>
            </div>

            {isFullscreen && (
              <div
                className={`absolute inset-0 z-50 flex flex-col justify-between p-4 transition-opacity duration-300 ${
                  showFullscreenControls ? 'opacity-100' : 'opacity-0'
                }`}
                style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.7) 0%, transparent 40%, transparent 60%, rgba(0,0,0,0.3) 100%)' }}
              >
                <div className='flex justify-end'>
                  <button
                    onClick={toggleFullscreen}
                    className='text-white bg-black/40 hover:bg-black/60 rounded-lg px-3 py-1.5 text-xs font-bold'
                  >
                    ✕ Salir
                  </button>
                </div>
                <div className='flex flex-col space-y-3'>
                  <div className='flex items-center space-x-2'>
                    <span className='text-white text-xs font-mono'>{currentTimeForUI.toFixed(0)}s</span>
                    <div className='flex-1 h-1 bg-white/20 rounded-full overflow-hidden cursor-pointer'
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pct = (e.clientX - rect.left) / rect.width;
                        seekGlobalTime(pct * totalDuration);
                      }}
                    >
                      <div
                        className='h-full bg-white rounded-full'
                        style={{ width: `${(currentTimeForUI / totalDuration) * 100}%` }}
                      />
                    </div>
                    <span className='text-white text-xs font-mono'>{totalDuration.toFixed(0)}s</span>
                  </div>
                  <div className='flex items-center justify-center space-x-6'>
                    <button
                      onClick={() => seekGlobalTime(Math.max(0, currentTimeForUI - 10))}
                      className='text-white text-2xl hover:scale-110 transition-transform'
                    >⏪</button>
                    <button
                      onClick={() => setIsPlaying(!isPlaying)}
                      className='text-white text-4xl hover:scale-110 transition-transform'
                    >
                      {isPlaying ? '⏸' : '▶'}
                    </button>
                    <button
                      onClick={() => seekGlobalTime(Math.min(totalDuration, currentTimeForUI + 10))}
                      className='text-white text-2xl hover:scale-110 transition-transform'
                    >⏩</button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Player controls */}
          <div className="flex flex-col mt-4 p-3 bg-[#1C1C1E]/60 border border-[#3a3a3c]/80 rounded-xl space-y-3">

            {/* Controls row */}
            <div className="flex items-center justify-between">
              {/* Playback Controls */}
              <div className="flex items-center space-x-3">
                <button 
                  onClick={seekBackward}
                  className="p-1.5 hover:bg-[#3a3a3c] text-slate-400 hover:text-slate-200 rounded-lg transition-all active:scale-90"
                  title="Retroceder 10s"
                >
                  <Rewind className="h-4 w-4" />
                </button>
                <button 
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="p-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-all active:scale-95 shadow-md shadow-indigo-600/30"
                  title={isPlaying ? "Pausar" : "Reproducir"}
                >
                  {isPlaying ? <Pause className="h-4 w-4 fill-white" /> : <Play className="h-4 w-4 fill-white" />}
                </button>
                <button 
                  onClick={seekForward}
                  className="p-1.5 hover:bg-[#3a3a3c] text-slate-400 hover:text-slate-200 rounded-lg transition-all active:scale-90"
                  title="Adelantar 10s"
                >
                  <FastForward className="h-4 w-4" />
                </button>
              </div>

              {/* Timecode */}
              <div 
                id="cipher-timecode"
                className="text-base font-mono tracking-wider font-semibold text-slate-100 bg-[#0D0D0F]/40 px-3 py-1 rounded-lg border border-[#3a3a3c]/60"
              >
                {currentTime}
              </div>

              {/* Extras Controls (Volume, Speed, Aspect, Fullscreen) */}
              <div className="flex items-center space-x-3.5">
                {/* Volume Slider */}
                <div className="flex items-center space-x-2 group/volume relative">
                  <button 
                    onClick={toggleMute}
                    className="p-1.5 hover:bg-[#2c2c2e] text-slate-400 hover:text-slate-200 rounded-lg transition-colors"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <input 
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={isMuted ? 0 : volume}
                    onChange={handleVolumeChange}
                    className="w-16 h-1 bg-slate-700 hover:bg-slate-650 rounded-lg appearance-none cursor-pointer accent-indigo-500 transition-all outline-none"
                    style={{
                      background: `linear-gradient(to right, rgb(99, 102, 241) ${Math.round((isMuted ? 0 : volume) * 100)}%, rgb(51, 65, 85) 0%)`
                    }}
                  />
                </div>

                {/* Speed Dropdown */}
                <div className="flex items-center">
                  <select 
                    value={playbackRate}
                    onChange={(e) => setPlaybackRate(parseFloat(e.target.value))}
                    className="bg-[#0D0D0F] border border-[#3a3a3c] text-xs rounded-lg p-1.5 text-slate-300 font-semibold cursor-pointer outline-none hover:border-indigo-500/50 transition-colors"
                  >
                    <option value="0.5">0.5x</option>
                    <option value="1">1.0x</option>
                    <option value="1.5">1.5x</option>
                    <option value="2">2.0x</option>
                  </select>
                </div>

                {/* Fullscreen / Aspect Ratio Dropdown */}
                <div className="relative">
                  <button 
                    disabled={isGeneratingAssets}
                    onClick={() => setShowFormatDropdown(!showFormatDropdown)}
                    className={`p-1.5 rounded-lg transition-all flex items-center space-x-1 cursor-pointer ${
                      showFormatDropdown ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'hover:bg-[#3a3a3c] text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                    title="Formato y Pantalla Completa"
                  >
                    <Maximize className="h-4 w-4" />
                    <span className="text-[10px] font-mono font-semibold opacity-75">
                      {aspectRatio === 'vertical' ? '9:16' : aspectRatio === 'square' ? '1:1' : '16:9'}
                    </span>
                  </button>
                  
                  {showFormatDropdown && (
                    <>
                      {/* Invisible backdrop to close dropdown */}
                      <div 
                        className="fixed inset-0 z-40" 
                        onClick={() => setShowFormatDropdown(false)}
                      />
                      <div className="absolute right-0 bottom-full mb-2 w-48 bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl shadow-2xl p-1.5 z-50 flex flex-col space-y-1 animate-in fade-in slide-in-from-bottom-2 duration-150">
                        <div className="px-2.5 py-1 text-[9px] font-bold text-slate-500 uppercase tracking-wider select-none">
                          Formato del proyecto
                        </div>
                        <button
                          disabled={isGeneratingAssets}
                          onClick={() => {
                            handleChooseOutputFormat('horizontal');
                          }}
                          className={`flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg font-medium transition-colors text-left ${
                            aspectRatio === 'horizontal' 
                              ? 'bg-indigo-600 text-white' 
                              : 'text-slate-350 hover:bg-[#3a3a3c] hover:text-white'
                          }`}
                        >
                          <span>16:9 Horizontal</span>
                          <span className="text-[9px] opacity-70">Largo</span>
                        </button>
                        <button
                          disabled={isGeneratingAssets}
                          onClick={() => {
                            handleChooseOutputFormat('vertical');
                          }}
                          className={`flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg font-medium transition-colors text-left ${
                            aspectRatio === 'vertical' 
                              ? 'bg-indigo-600 text-white' 
                              : 'text-slate-350 hover:bg-[#3a3a3c] hover:text-white'
                          }`}
                        >
                          <span>9:16 Vertical</span>
                          <span className="text-[9px] opacity-70">Shorts / Reels</span>
                        </button>
                        <button
                          disabled={isGeneratingAssets}
                          onClick={() => {
                            handleChooseOutputFormat('square');
                          }}
                          className={`flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg font-medium transition-colors text-left ${
                            aspectRatio === 'square' 
                              ? 'bg-indigo-600 text-white' 
                              : 'text-slate-350 hover:bg-[#3a3a3c] hover:text-white'
                          }`}
                        >
                          <span>1:1 Cuadrado</span>
                          <span className="text-[9px] opacity-70">Post / Feed</span>
                        </button>
                        
                        <div className="border-t border-[#3a3a3c] my-1" />
                        
                        <button
                          onClick={() => {
                            toggleFullscreen();
                            setShowFormatDropdown(false);
                          }}
                          className="flex items-center space-x-2 px-2.5 py-1.5 text-xs rounded-lg font-medium text-slate-300 hover:bg-[#3a3a3c] hover:text-white transition-colors text-left"
                        >
                          <Maximize className="h-3.5 w-3.5 text-slate-400" />
                          <span>Pantalla Completa</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
        )}

        {/* Resizer 2: Tools Resizer */}
        <div
          onMouseDown={handleToolsResizeMouseDown}
          className="w-1 bg-[#0D0D0F] hover:bg-indigo-500/85 active:bg-indigo-650 transition-colors cursor-col-resize flex-shrink-0 z-40 relative group"
        >
          <div className="absolute inset-y-0 -left-1 -right-1 cursor-col-resize" />
        </div>

        {/* Right Side: AI Tools Panel */}
        {appMode === 'editor' && (
        <section 
          style={{ width: `${toolsWidth}px` }} 
          className="bg-[#242426] border-l border-[#3a3a3c]/80 flex flex-col h-full overflow-hidden flex-shrink-0"
        >
          <div className="p-3 border-b border-[#3a3a3c]/80 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Sparkles className="h-4 w-4 text-indigo-400 animate-pulse" />
              <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">Caja de Herramientas IA</h2>
            </div>
            {selectedTool && (
              <button 
                onClick={() => setSelectedTool(null)}
                className="text-[10px] text-indigo-400 hover:text-indigo-300 font-semibold transition-colors bg-indigo-500/10 px-2 py-0.5 rounded-md border border-indigo-500/20 active:scale-95"
              >
                &larr; Volver
              </button>
            )}
          </div>

          {/* Selector de Modo de Sincronización */}
          <div className="px-3.5 py-2 bg-[#0D0D0F]/40 border-b border-[#3a3a3c]/80">
            <div className="flex w-full bg-[#0D0D0F] p-0.5 rounded-lg border border-[#3a3a3c]">
              <button
                onClick={() => setPerfectSyncMode(false)}
                className={`flex-1 text-[9px] font-bold px-2 py-1 rounded-md transition-all cursor-pointer ${
                  !perfectSyncMode
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/15'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Normal
              </button>
              <button
                onClick={() => setPerfectSyncMode(true)}
                className={`flex-1 text-[9px] font-bold px-2 py-1 rounded-md transition-all cursor-pointer ${
                  perfectSyncMode
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/15'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sync Perfecta
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col overflow-hidden">
            {!perfectSyncMode ? (
              !selectedTool ? (
              // List of Tool Cards
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Smart Cut Tool */}
                <div 
                  onClick={() => setSelectedTool('smart-cut')}
                  className="p-3 rounded-xl border bg-[#1C1C1E] border-[#3a3a3c]/60 hover:border-slate-700 transition-all cursor-pointer flex flex-col space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Scissors className="h-4 w-4 text-slate-400" />
                      <span className="text-xs font-bold">Auto Smart-Cut</span>
                    </div>
                    <span className="text-[9px] bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded-full font-semibold uppercase font-sans">Listo</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Corta silencios y pausas automáticamente usando transcripción acústica en milisegundos.</p>
                </div>

                {/* Transcript/Subtitles Tool */}
                <div 
                  onClick={() => setSelectedTool('subtitles')}
                  className="p-3 rounded-xl border bg-[#1C1C1E] border-[#3a3a3c]/60 hover:border-slate-700 transition-all cursor-pointer flex flex-col space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Type className="h-4 w-4 text-slate-400" />
                      <span className="text-xs font-bold">Transcripción de Voz</span>
                    </div>
                    <span className="text-[9px] bg-[#3a3a3c] text-slate-400 px-1.5 py-0.5 rounded-full font-semibold uppercase font-sans">Whisper</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Genera subtítulos editables y marcas de tiempo precisas para todo el audio detectado.</p>
                </div>

                {/* Style Transfer */}
                <div 
                  onClick={() => setSelectedTool('translate')}
                  className="p-3 rounded-xl border bg-[#1C1C1E] border-[#3a3a3c]/60 hover:border-slate-700 transition-all cursor-pointer flex flex-col space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Languages className="h-4 w-4 text-slate-400" />
                      <span className="text-xs font-bold">Traductor / Doblaje IA</span>
                    </div>
                    <span className="text-[9px] bg-[#3a3a3c] text-slate-400 px-1.5 py-0.5 rounded-full font-semibold uppercase font-sans">Traducción</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Traduce diálogos a múltiples idiomas manteniendo la clonación de la voz original.</p>
                </div>

                {/* Voice Generation Tool */}
                <div 
                  onClick={() => setSelectedTool('voice')}
                  className="p-3 rounded-xl border bg-[#1C1C1E] border-[#3a3a3c]/60 hover:border-slate-700 transition-all cursor-pointer flex flex-col space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Volume2 className="h-4 w-4 text-slate-400" />
                      <span className="text-xs font-bold">Generación de Voz</span>
                    </div>
                    <span className="text-[9px] bg-[#3a3a3c] text-slate-400 px-1.5 py-0.5 rounded-full font-semibold uppercase font-sans">Voz IA</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Genera una pista de voz en off profesional a partir de tu guion reescrito usando clonación de voz.</p>
                </div>

                {/* Timeline IA Tool */}
                <div 
                  onClick={() => setSelectedTool('timeline-ia')}
                  className="p-3 rounded-xl border bg-[#1C1C1E] border-[#3a3a3c]/60 hover:border-slate-700 transition-all cursor-pointer flex flex-col space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Sparkles className="h-4 w-4 text-slate-400" />
                      <span className="text-xs font-bold">Timeline IA / Montaje</span>
                    </div>
                    <span className="text-[9px] bg-[#3a3a3c] text-slate-400 px-1.5 py-0.5 rounded-full font-semibold uppercase font-sans">Montaje</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Distribuye y organiza de forma inteligente tus clips en la línea de tiempo basado en la reescritura del guión.</p>
                </div>
              </div>
             ) : (
              // Detailed Workspace for the Selected Tool (takes full height!)
              <div className="flex-1 flex flex-col overflow-hidden p-4">
                {selectedTool === 'subtitles' && (() => {
                   const firstVideoInLibrary = clips.find(c => c.type === 'video' || c.type === 'audio') || clips[0];
                   return (
                     <div className="flex-1 flex flex-col overflow-hidden">
                       <div className="flex items-center justify-between mb-3 border-b border-[#3a3a3c] pb-2">
                         <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wide">Transcripción Whisper</h3>
                         <span className="text-[9px] bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded-full font-semibold uppercase font-sans">Whisper AI</span>
                       </div>
                       
                       {!firstVideoInLibrary ? (
                         <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-[#3a3a3c] rounded-xl space-y-3 bg-[#0D0D0F]/20">
                           <Type className="h-8 w-8 text-slate-650" />
                           <div>
                             <p className="text-xs font-semibold text-slate-300">No hay videos importados</p>
                             <p className="text-[10px] text-slate-500 mt-1">Por favor, importa al menos un video a la biblioteca para comenzar.</p>
                           </div>
                           <button 
                             onClick={handleUploadClick}
                             className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-3 py-1.5 rounded-lg font-semibold active:scale-95 transition-all shadow-md shadow-indigo-600/25 cursor-pointer flex items-center space-x-1"
                           >
                             <Upload className="h-3.5 w-3.5" />
                             <span>Importar Video</span>
                           </button>
                         </div>
                       ) : isTranscribing ? (
                         <div className="flex-1 flex flex-col overflow-hidden p-2 bg-[#0D0D0F]/20 rounded-xl border border-slate-900 space-y-4">
                           <div className="flex flex-col items-center justify-center text-center p-4 space-y-3 bg-[#1C1C1E]/30 rounded-lg">
                             <div className="w-8 h-8 rounded-full border-4 border-indigo-500/20 border-t-indigo-500 animate-spin flex items-center justify-center shadow-lg shadow-indigo-500/20" />
                             <div className="space-y-1">
                               <p className="text-xs font-semibold text-indigo-300">Ejecutando Whisper local...</p>
                               <p className="text-[9px] text-slate-500 truncate max-w-[220px] font-mono" title={firstVideoInLibrary.name}>
                                 {firstVideoInLibrary.name}
                               </p>
                             </div>
                           </div>
                           <div className="flex-1 flex flex-col min-h-0 bg-[#0D0D0F]/60 rounded-lg p-3 border border-slate-900/80 font-mono text-[10px]">
                             <span className="text-[9px] text-slate-500 font-bold uppercase mb-1.5 block tracking-wider">Log de progreso Whisper:</span>
                             <div className="flex-1 overflow-y-auto space-y-1 scrollbar-thin text-indigo-400 select-text leading-relaxed whitespace-pre-wrap break-all">
                               {transcriptionStatus || 'Iniciando proceso...'}
                             </div>
                           </div>
                         </div>
                       ) : (originalTranscriptText || transcriptSegments.length > 0) ? (
                          <div className="flex-1 flex flex-col overflow-y-auto space-y-4 pr-1 scrollbar-thin">
                            {/* Transcripción Original Panel */}
                            <div className="bg-[#1C1C1E]/90 border border-[#3a3a3c] rounded-xl p-3 flex flex-col space-y-2 shadow-xl">
                              <div className="flex justify-between items-center pb-1.5 border-b border-[#3a3a3c]/80">
                                <div className="flex items-center space-x-1.5">
                                  <Type className="h-3.5 w-3.5 text-indigo-400" />
                                  <span className="text-[10px] font-bold text-slate-300 tracking-wider uppercase">Transcripción Original</span>
                                </div>
                                <div className="flex items-center space-x-1">
                                  <button
                                    onClick={() => {
                                      navigator.clipboard.writeText(originalTranscriptText);
                                    }}
                                    className="p-1 hover:bg-[#3a3a3c] text-slate-400 hover:text-slate-200 rounded transition-colors cursor-pointer"
                                    title="Copiar"
                                  >
                                    <Copy className="h-3 w-3" />
                                  </button>
                                  <button
                                    onClick={async () => {
                                      try {
                                        const text = await navigator.clipboard.readText();
                                        setOriginalTranscriptText(prev => prev + text);
                                      } catch (e) {}
                                    }}
                                    className="p-1 hover:bg-[#3a3a3c] text-slate-400 hover:text-slate-205 rounded transition-colors cursor-pointer"
                                    title="Pegar"
                                  >
                                    <Clipboard className="h-3 w-3" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      // Con la transcripcion se va su marca de «ya corregida»: si
                                      // no, un texto pegado despues pasaria por corregido sin serlo.
                                      setOriginalTranscriptText('');
                                      setCorreccionTranscripcion(null);
                                      setTranscripcionCruda(null);
                                    }}
                                    className="p-1 hover:bg-[#3a3a3c] text-slate-400 hover:text-red-400 rounded transition-colors cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                              <textarea
                                value={originalTranscriptText}
                                onChange={(e) => setOriginalTranscriptText(e.target.value)}
                                onBlur={(e) => llevarTextoASegmentos(e.target.value)}
                                readOnly={corrigiendoTranscripcion}
                                className="w-full h-36 bg-[#0D0D0F]/80 border border-[#3a3a3c] rounded-lg p-2 text-xs text-slate-200 outline-none focus:border-indigo-500/50 resize-y leading-relaxed font-sans scrollbar-thin select-text"
                                placeholder="La transcripción de Whisper aparecerá aquí..."
                              />
                              {/* LO QUE PASO CON LA CORRECCION. Se enseña siempre: es la
                                  version que van a usar el gancho, la reescritura y el montaje,
                                  y es aqui donde se ve un nombre que la correccion se dejo. */}
                              {corrigiendoTranscripcion && (
                                <div className="flex items-center space-x-1.5 text-[10px] text-indigo-300">
                                  <div className="w-3 h-3 rounded-full border-2 border-indigo-500/20 border-t-indigo-500 animate-spin" />
                                  <span>Corrigiendo lo que Whisper oyó mal…</span>
                                </div>
                              )}
                              {correccionTranscripcion?.aplicada && (
                                <div className="text-[10px] bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2 py-1.5 space-y-1">
                                  <p className="text-emerald-300">
                                    {correccionTranscripcion.cambios > 0
                                      ? `Corregida: ${correccionTranscripcion.cambios} palabra${correccionTranscripcion.cambios === 1 ? '' : 's'} cambiada${correccionTranscripcion.cambios === 1 ? '' : 's'}.`
                                      : 'Corregida: sólo mayúsculas y puntuación.'}
                                    {' '}Revisa los nombres: lo que dice aquí es lo que usarán el gancho, la reescritura y el montaje.
                                  </p>
                                  {transcripcionCruda && (
                                    <button onClick={volverATranscripcionCruda}
                                      className="text-slate-400 hover:text-slate-200 underline cursor-pointer">
                                      Volver a la que oyó Whisper
                                    </button>
                                  )}
                                </div>
                              )}
                              {correccionTranscripcion && !correccionTranscripcion.aplicada && correccionTranscripcion.motivo && (
                                <p className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2 py-1.5">
                                  Sin corregir ({correccionTranscripcion.motivo}): se usa tal como la oyó Whisper.
                                </p>
                              )}
                            {/* Actions Group */}
                            <div className="space-y-2">
                              <div className="flex space-x-2">
                                {!isRewriting ? (
                                  <button
                                    onClick={handleRewriteClick}
                                    disabled={!originalTranscriptText.trim() || corrigiendoTranscripcion}
                                    title={corrigiendoTranscripcion ? 'Espera: se está corrigiendo la transcripción' : undefined}
                                    className={`flex-1 bg-gradient-to-r from-indigo-600 via-indigo-650 to-violet-650 hover:from-indigo-500 hover:to-violet-500 text-white text-xs py-2 px-3 rounded-xl font-bold active:scale-95 transition-all shadow-lg shadow-indigo-600/10 flex items-center justify-center space-x-1.5 border border-indigo-500/20 ${
                                      originalTranscriptText.trim() && !corrigiendoTranscripcion ? 'cursor-pointer opacity-100' : 'cursor-not-allowed opacity-55'
                                    }`}
                                  >
                                    <Sparkles className="h-3.5 w-3.5 animate-pulse text-indigo-250 flex-shrink-0" />
                                    <span>Reescribir</span>
                                  </button>
                                ) : (
                                  <div className="flex-1 bg-[#1C1C1E] border border-indigo-500/30 rounded-xl py-2 px-3 flex items-center justify-center space-x-2">
                                    <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500/20 border-t-indigo-500 animate-spin" />
                                    <span className="text-[10px] text-indigo-300 font-semibold animate-pulse">Reescribiendo...</span>
                                  </div>
                                )}

                                {!isCuttingClips ? (
                                  <button
                                    onClick={handleCutClipsClick}
                                    disabled={transcriptSegments.length === 0}
                                    className={`flex-1 bg-[#3a3a3c] hover:bg-slate-700 hover:text-indigo-400 text-slate-205 text-xs py-2 px-3 rounded-xl font-bold active:scale-95 transition-all flex items-center justify-center space-x-1.5 border border-slate-700/50 ${
                                      transcriptSegments.length > 0 ? 'cursor-pointer opacity-100' : 'cursor-not-allowed opacity-55'
                                    }`}
                                    title="Analiza y segmenta el video usando los timestamps de la transcripción"
                                  >
                                    <Scissors className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                                    <span>Cortar en Clips</span>
                                  </button>
                                ) : (
                                  <div className="flex-1 bg-[#1C1C1E] border border-slate-700/30 rounded-xl py-2 px-3 flex items-center justify-center space-x-2">
                                    <div className="w-3.5 h-3.5 rounded-full border-2 border-slate-550/20 border-t-indigo-500 animate-spin" />
                                    <span className="text-[10px] text-slate-400 font-semibold animate-pulse">Cortando...</span>
                                  </div>
                                )}
                              </div>

                              {rewriteInfo && (rewriteInfo.correccion || rewriteInfo.arreglos.length > 0) && (
                                <div className="text-[10px] text-teal-300 bg-teal-500/10 border border-teal-500/20 p-2.5 rounded-xl break-words space-y-1">
                                  {rewriteInfo.correccion && (
                                    <p>✔ La transcripción se corrigió antes de reescribir (lo que Whisper oyó mal).</p>
                                  )}
                                  {rewriteInfo.arreglos.length > 0 && (
                                    <>
                                      <p className="font-bold">✔ El revisor arregló {rewriteInfo.arreglos.length} {rewriteInfo.arreglos.length === 1 ? 'cosa' : 'cosas'} del guion:</p>
                                      {rewriteInfo.arreglos.map((a, i) => (
                                        <p key={i} className="text-[9px] text-teal-200/80">
                                          «{a.fragmento}» → «{a.correccion}» <span className="text-slate-500">({a.motivo})</span>
                                        </p>
                                      ))}
                                    </>
                                  )}
                                </div>
                              )}

                              {rewriteError && (
                                <div className="text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-xl break-words">
                                  <p className="font-bold mb-0.5">Error de reescritura:</p>
                                  <p className="font-mono text-[9px] select-text">{rewriteError}</p>
                                </div>
                              )}

                              {cuttingClipsError && (
                                <div className="text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-xl break-words">
                                  <p className="font-bold mb-0.5">Error al cortar clips:</p>
                                  <p className="font-mono text-[9px] select-text">{cuttingClipsError}</p>
                                </div>
                              )}
                            </div>
                          </div>

                             {/* Guión IA Panel */}
                            <div className="bg-[#1C1C1E]/90 border border-[#3a3a3c] rounded-xl p-3 flex flex-col space-y-2.5 shadow-xl">
                              <div className="flex justify-between items-center pb-1 border-b border-[#3a3a3c]/80">
                                <div className="flex items-center space-x-1.5">
                                  <Sparkles className="h-3.5 w-3.5 text-indigo-400 animate-pulse" />
                                  <span className="text-[10px] font-bold text-slate-300 tracking-wider uppercase font-sans">Guión IA</span>
                                </div>
                              </div>

                              {/* Action Buttons Row */}
                              <div className="flex flex-wrap gap-1.5 py-1">
                                <button
                                  onClick={handleCopyScript}
                                  className="flex-1 min-w-[70px] bg-[#3a3a3c] hover:bg-slate-700 text-slate-200 text-[10px] py-1 px-2 rounded-lg font-semibold active:scale-95 transition-all flex items-center justify-center space-x-1 cursor-pointer border border-slate-700/50"
                                  title="Copiar todo el texto"
                                >
                                  <Copy className="h-3 w-3 text-slate-450" />
                                  <span>{isCopied ? '¡Copiado!' : 'Copiar'}</span>
                                </button>
                                <button
                                  onClick={() => setAiScript('')}
                                  className="flex-1 min-w-[70px] bg-[#3a3a3c] hover:bg-red-955 hover:text-red-300 hover:border-red-900/40 text-slate-200 text-[10px] py-1 px-2 rounded-lg font-semibold active:scale-95 transition-all flex items-center justify-center space-x-1 cursor-pointer border border-slate-700/50"
                                  title="Limpiar el panel"
                                >
                                  <Trash2 className="h-3 w-3 text-slate-450" />
                                  <span>Borrar</span>
                                </button>
                                {/* ----- TIEMPOS -----
                                  * Se elige la duracion ANTES de reescribir. Sin elegir nada
                                  * se comporta como siempre (sin limite), que es lo que hacia
                                  * antes de que esto existiera. */}
                                <div className="relative flex-1 min-w-[80px]">
                                  <button
                                    onClick={() => setAbrirTiempos(v => !v)}
                                    disabled={isRewriting}
                                    className={`w-full text-[10px] py-1 px-2 rounded-lg font-semibold active:scale-95 transition-all flex items-center justify-center space-x-1 cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed ${
                                      minutosGuion
                                        ? 'bg-sky-900/50 text-sky-300 border-sky-700/40'
                                        : 'bg-[#3a3a3c] text-slate-200 border-slate-700/50 hover:bg-[#4a4a4c]'
                                    }`}
                                    title="Cuanto debe durar el guion"
                                  >
                                    <Clock className="h-3 w-3" />
                                    <span>{minutosGuion ? etiquetaDeDuracion(minutosGuion) : 'Tiempos'}</span>
                                  </button>
                                  {abrirTiempos && (
                                    <div className="absolute left-0 right-0 bottom-full mb-1 bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl shadow-2xl z-50 p-1 space-y-0.5 min-w-[150px]">
                                      {DURACIONES.map(m => (
                                        <div key={m}
                                          onClick={() => { setMinutosGuion(m); setAbrirTiempos(false); }}
                                          className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-[10px] cursor-pointer transition-all ${
                                            minutosGuion === m
                                              ? 'bg-sky-950/50 text-sky-300 border border-sky-500/20'
                                              : 'text-slate-300 hover:bg-[#3a3a3c]'
                                          }`}>
                                          <span className="font-semibold">{etiquetaDeDuracion(m)}</span>
                                          <span className="text-[9px] text-slate-500">
                                            ~{caracteresPara(m).toLocaleString('es-ES')} car
                                          </span>
                                        </div>
                                      ))}
                                      <div
                                        onClick={() => { setMinutosGuion(null); setAbrirTiempos(false); }}
                                        className="px-2 py-1.5 rounded-lg text-[10px] text-slate-500 hover:bg-[#3a3a3c] cursor-pointer italic">
                                        sin limite
                                      </div>
                                    </div>
                                  )}
                                </div>
                                <button
                                  onClick={handleRewriteClick}
                                  disabled={isRewriting}
                                  className="flex-1 min-w-[80px] bg-indigo-900/40 hover:bg-indigo-805 text-indigo-300 text-[10px] py-1 px-2 rounded-lg font-semibold active:scale-95 transition-all flex items-center justify-center space-x-1 cursor-pointer border border-indigo-700/30 disabled:opacity-50 disabled:cursor-not-allowed"
                                  title={minutosGuion ? `Reescribir para ${nombreDeDuracion(minutosGuion)}` : 'Reescribir con DeepSeek'}
                                >
                                  <Sparkles className="h-3 w-3" />
                                  <span>{isRewriting ? (rewriteFase || 'Procesando...') : 'Reescribir'}</span>
                                </button>
                                <button
                                  onClick={() => {
                                    if (transcriptSegments && transcriptSegments.length > 0) {
                                      const text = transcriptSegments.map((s: any) => s.text).join(' ');
                                      setAiScript(text);
                                    } else if (transcription) {
                                      setAiScript(transcription);
                                    }
                                  }}
                                  className="bg-slate-700/50 hover:bg-slate-600 text-slate-300 hover:text-white border border-slate-600/30 text-[10px] font-bold py-1.5 px-3 rounded-lg active:scale-95 transition-all cursor-pointer flex items-center space-x-1"
                                >
                                  <span>📋 Usar Transcripción</span>
                                </button>
                                <button
                                  onClick={handlePulirGuion}
                                  disabled={isPuliendo || !aiScript.trim()}
                                  title="Corrige artículos, concordancias, cifras y siglas, y mete los puntos y aparte que la voz necesita para respirar"
                                  className="bg-teal-700/40 hover:bg-teal-600/60 text-teal-200 hover:text-white border border-teal-600/40 text-[10px] font-bold py-1.5 px-3 rounded-lg active:scale-95 transition-all cursor-pointer flex items-center space-x-1 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <span>{isPuliendo ? 'Puliendo…' : '🎙 Pulir para voz'}</span>
                                </button>
                                <button
                                  onClick={() => setSelectedTool('voice')}
                                  className="flex-1 min-w-[100px] bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] py-1 px-2 rounded-lg font-semibold active:scale-95 transition-all flex items-center justify-center space-x-1 cursor-pointer border border-emerald-500/20"
                                  title="Confirmar y pasar a voz"
                                >
                                  <span>Confirmar Guión</span>
                                </button>
                              </div>

                              <textarea
                                value={aiScript}
                                onChange={(e) => setAiScript(e.target.value)}
                                className="w-full h-40 bg-[#0D0D0F]/80 border border-[#3a3a3c] rounded-lg p-2.5 text-xs text-slate-200 outline-none focus:border-indigo-500/50 resize-y leading-relaxed font-sans scrollbar-thin select-text"
                                placeholder="El guión generado aparecerá aquí..."
                              />
                            </div>
                          </div>
                       ) : (
                         <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-[#3a3a3c] rounded-xl space-y-4 bg-[#0D0D0F]/20">
                           <Type className="h-8 w-8 text-indigo-400 animate-pulse" />
                           <div className="space-y-2">
                             <p className="text-xs font-semibold text-slate-300 leading-relaxed">
                               Listo para transcribir: <span className="text-indigo-400 font-mono font-bold block mt-1 break-all">{firstVideoInLibrary.name}</span>
                             </p>
                             <p className="text-[10px] text-slate-500 italic">
                               La transcripción real se conectará con Whisper local.
                             </p>
                           </div>
                           
                           {transcriptionStatus && transcriptionStatus.startsWith('Error:') && (
                             <p className="text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/25 px-2 py-1 rounded max-w-[220px] select-text break-all">
                               {transcriptionStatus}
                             </p>
                           )}

                           <button 
                             onClick={() => {
                               if (firstVideoInLibrary) {
                                 window.electronAPI.startTranscription(firstVideoInLibrary.path);
                               }
                             }}
                             className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-4 py-2 rounded-lg font-semibold active:scale-95 transition-all shadow-md shadow-indigo-600/25 cursor-pointer"
                           >
                             Iniciar Transcripción
                           </button>
                         </div>
                       )}
                     </div>
                   );
                })()}

                {selectedTool === 'smart-cut' && (
                  <div className="flex-1 flex flex-col justify-center items-center text-center p-6 space-y-3">
                    <Scissors className="h-8 w-8 text-indigo-450 mb-1" />
                    <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wide">Auto Smart-Cut</h3>
                    <p className="text-xs text-slate-400 max-w-[200px] leading-relaxed">Remueve silencios y pausas automáticamente usando transcripción acústica.</p>
                    <button className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-4 py-2 rounded-lg font-semibold active:scale-95 transition-all shadow-md shadow-indigo-600/25 cursor-pointer">
                      Analizar Silencios
                    </button>
                  </div>
                )}

                {selectedTool === 'translate' && (
                  <div className="flex-1 flex flex-col justify-center items-center text-center p-6 space-y-4">
                    <Languages className="h-8 w-8 text-indigo-450 mb-1" />
                    <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wide">Doblaje e Idiomas</h3>
                    <p className="text-xs text-slate-400 max-w-[200px] leading-relaxed">Traduce tus pistas de audio a otros idiomas manteniendo tu tono de voz original.</p>
                    
                    <div className="w-full space-y-2 text-left">
                      <label className="text-[10px] text-slate-500 font-bold uppercase">Idioma Destino</label>
                      <select className="w-full bg-[#1C1C1E] border border-[#3a3a3c] text-xs rounded-lg p-2 text-slate-300 outline-none">
                        <option>Inglés (EE.UU.)</option>
                        <option>Español (España)</option>
                        <option>Portugués (Brasil)</option>
                        <option>Francés (Francia)</option>
                        <option>Alemán (Alemania)</option>
                      </select>
                    </div>

                    <button className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs py-2 rounded-lg font-semibold active:scale-95 transition-all shadow-md shadow-indigo-600/25 cursor-pointer">
                      Iniciar Traducción
                    </button>
                  </div>
                )}

                {selectedTool === 'voice' && (
                  <div className="flex-1 flex flex-col overflow-hidden">
                    <div className="flex items-center justify-between mb-3 border-b border-[#3a3a3c]/60 pb-2">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setSelectedTool('subtitles')}
                          className="text-[10px] bg-[#3a3a3c] hover:bg-slate-700 hover:text-indigo-400 text-slate-300 font-bold px-2 py-0.5 rounded-md border border-slate-700/50 active:scale-95 transition-all cursor-pointer flex items-center space-x-1"
                          title="Volver a editar/reescribir el guion"
                        >
                          <span>&larr; Volver al Guión</span>
                        </button>
                        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wide">Generador de Voz IA</h3>
                      </div>
                      <span className="text-[9px] bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded-full font-semibold uppercase font-sans">Voice AI</span>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-4 pr-1 scrollbar-thin">
                      <div className="bg-[#1C1C1E]/90 border border-slate-805 rounded-xl p-3 flex flex-col space-y-2.5 shadow-xl">
                        <span className="text-[10px] text-slate-400 font-bold uppercase font-sans">Guión de Entrada</span>
                        <textarea
                          value={aiScript}
                          onChange={(e) => setAiScript(e.target.value)}
                          className="w-full h-32 bg-[#0D0D0F]/80 border border-[#3a3a3c] rounded-lg p-2 text-xs text-slate-200 outline-none focus:border-indigo-500/50 resize-y leading-relaxed font-sans scrollbar-thin select-text"
                          placeholder="El guion a procesar aparecerá aquí..."
                        />
                      </div>

                      <div className="bg-[#1C1C1E]/90 border border-slate-805 rounded-xl p-3.5 flex flex-col space-y-4 shadow-xl">
                        <span className="text-[10px] text-slate-400 font-bold uppercase font-sans tracking-wide">Configuración de Voz</span>
                        
                        {/* Motor de voz: ElevenLabs o las voces clonadas de OmniVoice (PC de tarjeta gráfica) */}
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-2 gap-1 bg-[#0D0D0F] border border-slate-805 rounded-lg p-0.5">
                            {([['elevenlabs', 'ElevenLabs'], ['omnivoice', 'Voces clonadas']] as const).map(([id, nombre]) => (
                              <button key={id} type="button" onClick={() => elegirMotorVoz(id)}
                                className={`text-[10px] font-bold rounded-md py-1.5 transition-colors cursor-pointer ${
                                  motorVoz === id ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/30' : 'text-slate-500 hover:text-slate-300 border border-transparent'}`}>
                                {nombre}
                              </button>
                            ))}
                          </div>
                          {motorVoz === 'omnivoice' && (
                            <div className="flex items-start justify-between gap-2 text-[10px]">
                              <div className="flex items-start gap-1.5 min-w-0">
                                <span className={`mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                                  omniEstado === 'ok' ? 'bg-emerald-500' : omniEstado === 'cargando' ? 'bg-amber-400 animate-pulse' : 'bg-rose-500'}`} />
                                <span className={omniEstado === 'ok' ? 'text-emerald-400' : omniEstado === 'cargando' ? 'text-amber-300' : 'text-rose-400'}>
                                  {omniEstado === 'ok' && `Conectado a la PC de tarjeta gráfica · ${omniVoces.length} voces`}
                                  {omniEstado === 'cargando' && 'Buscando la PC de tarjeta gráfica…'}
                                  {omniEstado === 'sin-conexion' && 'Sin conexión. ¿Está encendida la PC de tarjeta gráfica y abierto el puente de OmniVoice?'}
                                  {omniEstado === 'sin-configurar' && 'Falta configurar el puente: OMNIVOICE_PUENTE_URL y OMNIVOICE_PUENTE_TOKEN en el .env.'}
                                </span>
                              </div>
                              <button type="button" onClick={cargarVocesClonadas} disabled={omniEstado === 'cargando'} title={omniError || 'Volver a pedir las voces clonadas'}
                                className="flex-shrink-0 px-2 py-0.5 rounded border border-[#3a3a3c] text-slate-300 hover:bg-[#3a3a3c] disabled:opacity-40 cursor-pointer">
                                Actualizar
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Selector de Modelo (Eleven Multilingual v2): solo ElevenLabs */}
                        {motorVoz === 'elevenlabs' && (
                        <div className="space-y-1">
                          <label className="text-[9px] text-slate-500 font-bold uppercase font-sans">Modelo</label>
                          <select 
                            value={voiceModel}
                            onChange={(e) => setVoiceModel(e.target.value)}
                            className="w-full bg-[#0D0D0F] border border-slate-805 text-xs rounded-lg p-2 text-slate-300 outline-none focus:border-indigo-500/50 cursor-pointer"
                          >
                            <option value="Eleven Multilingual v2">Eleven Multilingual v2</option>
                            <option value="Eleven English v1">Eleven English v1</option>
                            <option value="Eleven Turbo v2">Eleven Turbo v2</option>
                          </select>
                        </div>
                        )}

                        {/* Selector de Voz: la lista es la del motor elegido */}
                        <div className="space-y-1 relative">
                          <label className="text-[9px] text-slate-500 font-bold uppercase font-sans">{motorVoz === 'omnivoice' ? 'Voz clonada' : 'Clon o Locutor'}</label>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setIsVoiceDropdownOpen(!isVoiceDropdownOpen)}
                              className="w-full bg-[#0D0D0F] border border-slate-805 text-xs rounded-lg p-2 text-slate-355 flex items-center justify-between hover:bg-[#1C1C1E] transition-colors cursor-pointer select-none text-left"
                            >
                              <span>
                                {vocesDelMotor.find(v => v.voice_id === selectedVoiceId)?.name
                                  || (motorVoz === 'omnivoice'
                                    ? (omniEstado === 'ok' ? 'Elige una voz clonada' : omniEstado === 'cargando' ? 'Buscando voces clonadas...' : 'Sin voces: no hay conexión')
                                    : (elevenLabsVoices.length ? 'Elige una voz' : 'Cargando voces...'))}
                              </span>
                              <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                            </button>
                            
                            {isVoiceDropdownOpen && (
                              <div className="absolute left-0 right-0 mt-1 bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl shadow-2xl z-50 max-h-48 overflow-y-auto p-1 space-y-0.5 scrollbar-thin">
                                {vocesDelMotor.length === 0 ? (
                                  <div className="text-[10px] text-slate-500 italic p-2 text-center">
                                    {motorVoz === 'omnivoice'
                                      ? (omniEstado === 'cargando' ? 'Buscando voces clonadas...' : 'No hay voces clonadas a la vista. Enciende la PC de tarjeta gráfica y pulsa Actualizar.')
                                      : 'Cargando voces desde ElevenLabs...'}
                                  </div>
                                ) : (
                                  vocesDelMotor.map(voice => (
                                    <div
                                      key={voice.voice_id}
                                      onClick={() => {
                                        handleVoiceSelect(voice.voice_id);
                                        setIsVoiceDropdownOpen(false);
                                      }}
                                      className={`flex items-center justify-between p-2 rounded-lg text-xs hover:bg-[#3a3a3c] transition-all cursor-pointer ${
                                        selectedVoiceId === voice.voice_id
                                          ? 'bg-indigo-950/40 text-indigo-400 border border-indigo-500/20'
                                          : 'text-slate-300'
                                      }`}
                                    >
                                      <div className="flex items-center space-x-1.5 min-w-0 pr-2">
                                        {voice.is_my_voice && (
                                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 flex-shrink-0 animate-pulse" />
                                        )}
                                        <span className="truncate font-semibold">{voice.name}</span>
                                        <span className="text-[8px] px-1 py-0.2 bg-[#0D0D0F] text-slate-500 rounded text-right capitalize truncate font-mono">
                                          {voice.category}
                                        </span>
                                      </div>
                                      
                                      {voice.preview_url && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            playVoicePreview(voice);
                                          }}
                                          className={`p-1 bg-[#0D0D0F] hover:bg-[#3a3a3c] hover:text-white rounded border border-[#3a3a3c] flex items-center justify-center cursor-pointer transition-colors ${
                                            playingPreviewVoiceId === voice.voice_id ? 'text-indigo-400 border-indigo-500/30' : 'text-slate-500'
                                          }`}
                                          title="Escuchar demostración"
                                        >
                                          {playingPreviewVoiceId === voice.voice_id ? (
                                            <Pause className="h-2.5 w-2.5 fill-current" />
                                          ) : (
                                            <Play className="h-2.5 w-2.5 fill-current" />
                                          )}
                                        </button>
                                      )}
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Slider de Velocidad */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-[9px] text-slate-500 font-bold uppercase font-sans">
                            <span>Velocidad</span>
                            <span className="font-mono text-indigo-400 font-bold">{voiceSpeed.toFixed(1)}x</span>
                          </div>
                          <input 
                            type="range" 
                            min="0.5" 
                            max="2.0" 
                            step="0.1" 
                            value={voiceSpeed}
                            onChange={(e) => setVoiceSpeed(parseFloat(e.target.value))}
                            className="w-full h-1 bg-[#3a3a3c] rounded-lg appearance-none cursor-pointer accent-indigo-500 transition-all outline-none" 
                            style={{
                              background: `linear-gradient(to right, rgb(99, 102, 241) ${Math.round(((voiceSpeed - 0.5) / 1.5) * 100)}%, rgb(30, 41, 59) 0%)`
                            }}
                          />
                          <div className="flex justify-between text-[8px] text-slate-600 font-medium font-sans">
                            <span>Más lento</span>
                            <span>Más rápido</span>
                          </div>
                        </div>

                        {/* Slider de Estabilidad */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-[9px] text-slate-500 font-bold uppercase font-sans">
                            <span>Estabilidad</span>
                            <span className="font-mono text-indigo-400 font-bold">{voiceStability}%</span>
                          </div>
                          <input 
                            type="range" 
                            min="0" 
                            max="100" 
                            value={voiceStability}
                            onChange={(e) => setVoiceStability(parseInt(e.target.value))}
                            className="w-full h-1 bg-[#3a3a3c] rounded-lg appearance-none cursor-pointer accent-indigo-500 transition-all outline-none" 
                            style={{
                              background: `linear-gradient(to right, rgb(99, 102, 241) ${voiceStability}%, rgb(30, 41, 59) 0%)`
                            }}
                          />
                          <div className="flex justify-between text-[8px] text-slate-600 font-medium font-sans">
                            <span>Más variable</span>
                            <span>Más estable</span>
                          </div>
                        </div>

                        {/* Formato de Salida (Fijo) */}
                        <div className="space-y-1">
                          <label className="text-[9px] text-slate-500 font-bold uppercase font-sans">Formato de Salida</label>
                          <input 
                            type="text" 
                            readOnly 
                            value={voiceFormat}
                            className="w-full bg-[#0D0D0F]/50 border border-slate-805 text-xs rounded-lg p-2 text-slate-400 outline-none select-none font-mono cursor-not-allowed" 
                          />
                        </div>
                      </div>

                      {/* Botón Generar Voz */}
                      <button 
                        onClick={handleGenerateVoiceClick}
                        disabled={isGeneratingVoice}
                        className="w-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs py-2.5 px-3 rounded-xl font-bold active:scale-95 transition-all shadow-lg shadow-indigo-600/10 cursor-pointer flex items-center justify-center space-x-2 border border-indigo-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{isGeneratingVoice ? 'Generando Voz...' : 'Generar Voz'}</span>
                      </button>

                      {voiceGenerationError && (
                        <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 text-[10px] text-rose-400 break-words leading-relaxed">
                          <span className="font-bold block mb-1">Error de generación:</span>
                          <span className="font-mono text-[9px] select-text">{voiceGenerationError}</span>
                        </div>
                      )}

                      {/* Lo que haría sonar mejor la voz. En ámbar y sin botón: no hay nada que
                          confirmar, es para leerlo y decidir si merece la pena retocar el guion. */}
                      {avisosDeVoz.length > 0 && (
                        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 text-[10px] text-amber-300/90 break-words leading-relaxed">
                          <span className="font-bold block mb-1">Así sonará mejor:</span>
                          <ul className="space-y-1">
                            {avisosDeVoz.map((t, i) => <li key={i}>· {t}</li>)}
                          </ul>
                        </div>
                      )}

                      {firstVideoInLibrary && (
                        <button
                          onClick={() => usarAudioOriginal(firstVideoInLibrary)}
                          disabled={extrayendoAudio}
                          className="w-full bg-emerald-600/25 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/20 hover:border-emerald-500 text-[10px] font-bold py-2 px-3 rounded-lg active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait"
                        >
                          {extrayendoAudio ? 'Extrayendo audio…' : '🎙️ Usar Audio Original'}
                        </button>
                      )}

                      {/* Lista de Versiones Generadas (Mini Reproductor) */}
                      <div className="bg-[#1C1C1E]/90 border border-slate-805 rounded-xl p-3.5 flex flex-col space-y-3 shadow-xl">
                        <span className="text-[10px] text-slate-400 font-bold uppercase font-sans tracking-wide">
                          Versiones Generadas ({generatedVoices.length})
                        </span>
                        
                        {generatedVoices.length === 0 ? (
                          <div className="text-center py-6 text-slate-500 text-[10px] italic">
                            No hay versiones generadas aún. Presiona "Generar Voz" para crear una.
                          </div>
                        ) : (
                          <div className="space-y-3.5 divide-y divide-slate-800/60 max-h-72 overflow-y-auto pr-1 scrollbar-thin">
                            {generatedVoices.map((voice, idx) => (
                              <div key={voice.id} className={`${idx > 0 ? 'pt-3.5' : ''} flex flex-col space-y-2`}>
                                <div className="flex justify-between items-start">
                                  <div className="flex flex-col">
                                    <span className="text-[10px] font-bold text-slate-205">
                                      Take {generatedVoices.length - idx} &bull; {voice.speaker}
                                    </span>
                                    <span className="text-[8px] text-slate-550 font-mono">
                                      {voice.model} &bull; Estab: {voice.stability}% &bull; {new Date(voice.timestamp).toLocaleTimeString()}
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => {
                                      setGeneratedVoices(prev => prev.filter(v => v.id !== voice.id));
                                    }}
                                    className="p-1 text-slate-500 hover:text-red-400 rounded transition-colors cursor-pointer"
                                    title="Eliminar esta versión"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                                
                                <div className="text-[9px] text-slate-450 bg-[#0D0D0F]/40 p-2 rounded border border-[#3a3a3c] line-clamp-2 select-text" title={voice.text}>
                                  "{voice.text}"
                                </div>

                                <div className="flex items-center space-x-2">
                                  <audio 
                                    controls 
                                    src={voice.audioUrl} 
                                    className="flex-1 h-7 rounded bg-[#0D0D0F]" 
                                    style={{ outline: 'none' }}
                                  />
                                  <button
                                    onClick={() => addVoiceToTimeline(voice)}
                                    className="bg-indigo-600/25 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/20 hover:border-indigo-500 text-[10px] font-bold py-1 px-2.5 rounded-lg active:scale-95 transition-all cursor-pointer flex-shrink-0"
                                  >
                                    Añadir al Timeline
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {selectedTool === 'timeline-ia' && (
                  <div className="flex-1 flex flex-col overflow-hidden">
                    <div className="flex items-center justify-between mb-3 border-b border-[#3a3a3c]/60 pb-2">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setSelectedTool(null)}
                          className="text-[10px] bg-[#3a3a3c] hover:bg-slate-700 hover:text-indigo-400 text-slate-300 font-bold px-2 py-0.5 rounded-md border border-slate-700/50 active:scale-95 transition-all cursor-pointer flex items-center space-x-1"
                          title="Volver a la caja de herramientas"
                        >
                          <span>&larr; Volver</span>
                        </button>
                        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wide">Timeline IA / Montaje</h3>
                      </div>
                      <span className="text-[9px] bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded-full font-semibold uppercase font-sans">IA Assembly</span>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-4 pr-1 scrollbar-thin">
                      <div className="bg-[#1C1C1E]/90 border border-[#3a3a3c] rounded-xl p-3.5 flex flex-col space-y-3 shadow-xl">
                        <div>
                          <h4 className="text-xs font-bold text-slate-200">Mezcla del Montaje</h4>
                          <p className="text-[10px] text-slate-400 mt-1">El sistema organizará los clips en el timeline utilizando los porcentajes que configures en el panel izquierdo ("Mix del montaje").</p>
                        </div>
                      </div>

                      {/* Build Timeline IA Button */}
                      {isGeneratingAssets ? (
                        <div className="flex flex-col items-center justify-center text-center p-6 space-y-4 bg-[#1C1C1E]/90 border border-[#3a3a3c] rounded-xl shadow-xl select-none">
                          <div className="w-8 h-8 rounded-full border-4 border-indigo-500/20 border-t-indigo-500 animate-spin flex items-center justify-center shadow-lg shadow-indigo-500/20" />
                          <div className="space-y-2 w-full">
                            <p className="text-xs font-semibold text-indigo-300">Construyendo el montaje…</p>
                            {/* El mensaje VIVO del pase (director, búsqueda, stock) y el reloj:
                              * lo mismo que cuenta la línea de progreso junto al botón principal. */}
                            <p className="text-[10px] text-slate-400 font-mono truncate" title={visualsProgress?.message || ''}>
                              {visualsProgress?.message || 'Preparando…'}
                            </p>
                            <p className="text-[9px] text-slate-500 tabular-nums">{segundosDeMontaje}s</p>
                          </div>
                        </div>
                      ) : (
                        <button 
                          onClick={() => void handleLocalMixBuild()}
                          disabled={!activeProjectPath || isGeneratingAssets ||
                            sumaDeLaMezcla !== 100}
                          title={!activeProjectPath ? 'Abre un proyecto.'
                            : sumaDeLaMezcla !== 100
                              ? 'Original, Stock, Visuales y Motion IA deben sumar 100 %.'
                              : 'Dirige, busca material y monta la línea de tiempo.'}
                          className="w-full bg-gradient-to-r from-indigo-600 to-violet-650 hover:from-indigo-500 hover:to-violet-550 text-white text-xs py-2.5 px-3 rounded-xl font-bold active:scale-95 transition-all shadow-lg shadow-indigo-600/10 cursor-pointer flex items-center justify-center space-x-2 border border-indigo-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-indigo-250 animate-pulse" />
                          <span>{buildSummary ? 'Nuevo plan y montaje' : 'Construir montaje'}</span>
                        </button>
                      )}

                      {!aiScript.trim() && (
                        <div className="text-center py-2 text-[10px] text-slate-500 italic leading-relaxed">
                          * Genera o reescribe un guión en el panel de transcripción antes de construir el Timeline IA.
                        </div>
                      )}

                      {generationError && (
                        <div className="text-center py-2 px-3 text-[10px] text-red-400 font-medium leading-relaxed bg-red-950/20 border border-red-900/50 rounded-xl mt-2 select-text">
                          Error de generación: {generationError}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )) : (
              <div className='flex-1 flex flex-col overflow-hidden'>
                <div className='flex-1 overflow-y-auto p-4 space-y-4'>
                  <div
                    onClick={() => setSelectedTool('subtitles')}
                    className='p-3 rounded-xl border bg-[#1C1C1E] border-[#3a3a3c]/60 hover:border-slate-700 transition-all cursor-pointer flex flex-col space-y-2'
                  >
                    <div className='flex items-center justify-between'>
                      <div className='flex items-center space-x-2'>
                        <Type className='h-4 w-4 text-slate-400' />
                        <span className='text-xs font-bold'>Transcripción de Voz</span>
                      </div>
                      <span className='text-[9px] bg-[#3a3a3c] text-slate-400 px-1.5 py-0.5 rounded-full font-semibold uppercase'>Whisper</span>
                    </div>
                    <p className='text-[11px] text-slate-400'>Transcribe el audio con timestamps exactos.</p>
                  </div>
                </div>
                {selectedTool === 'subtitles' && (() => {
                  const firstVideoInLibrary = clips.find(c => c.type === 'video' || c.type === 'audio') || clips[0];
                  return (
                    <div className='flex-1 flex flex-col overflow-hidden p-4'>
                      {!firstVideoInLibrary ? (
                        <p className='text-[10px] text-slate-500'>Importa un video para transcribir.</p>
                      ) : isTranscribing ? (
                        <div className='flex items-center space-x-2'>
                          <div className='w-3.5 h-3.5 rounded-full border-2 border-indigo-500/20 border-t-indigo-500 animate-spin' />
                          <span className='text-[10px] text-indigo-300'>Transcribiendo...</span>
                        </div>
                      ) : (originalTranscriptText || transcriptSegments.length > 0) ? (
                        <div className='space-y-3'>
                          <textarea
                            value={originalTranscriptText}
                            onChange={(e) => setOriginalTranscriptText(e.target.value)}
                            onBlur={(e) => llevarTextoASegmentos(e.target.value)}
                            readOnly={corrigiendoTranscripcion}
                            className='w-full h-32 bg-[#0D0D0F]/80 border border-[#3a3a3c] rounded-lg p-2 text-xs text-slate-200 outline-none resize-y'
                            placeholder='Transcripción aparecerá aquí...'
                          />
                          <button
                            onClick={async () => {
                              const existingAudio = timelineVideoClips.find(c => c.type === 'audio');
                              const firstVideo = clips.find(c => c.type === 'video') || clips[0];
                              if (!existingAudio && firstVideo) await usarAudioOriginal(firstVideo);
                            }}
                            disabled={extrayendoAudio}
                            className='w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg disabled:opacity-50 disabled:cursor-wait'
                          >
                            {extrayendoAudio ? 'Extrayendo audio…' : 'Usar Audio Original'}
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            if (firstVideoInLibrary) {
                              window.electronAPI.startTranscription(firstVideoInLibrary.path);
                            }
                          }}
                          className='w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg'
                        >
                          Iniciar Transcripción
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </section>
        )}
      </main>

      {/* Resizer 3: Timeline Resizer */}
      <div
        onMouseDown={handleTimelineResizeMouseDown}
        className="h-1 bg-[#0D0D0F] hover:bg-indigo-500/85 active:bg-indigo-650 transition-colors cursor-row-resize flex-shrink-0 z-40 relative group"
      >
        <div className="absolute inset-x-0 -top-1 -bottom-1 cursor-row-resize" />
      </div>

      {/* Bottom Timeline Editor */}
      <footer 
        style={{ height: `${timelineHeight}px` }} 
        className="bg-[#1C1C1E] flex flex-col flex-shrink-0 overflow-hidden"
      >
        {/* Timeline toolbar */}
        <div className="px-4 py-2 border-b border-[#3a3a3c]/60 flex items-center justify-between text-xs text-slate-455">
          <div className="flex items-center space-x-4 flex-wrap">
            {/* Undo */}
            <button 
              disabled={milestoneIndex <= 0}
              onClick={handleUndo}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                milestoneIndex > 0 
                  ? 'text-slate-300 hover:text-indigo-400 cursor-pointer' 
                  : 'text-slate-650 cursor-not-allowed'
              }`}
              title="Deshacer (Ctrl+Z)"
            >
              <Undo className="h-3.5 w-3.5" />
            </button>

            {/* Redo */}
            <button 
              disabled={milestoneIndex >= milestoneHistory.length - 1}
              onClick={handleRedo}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                milestoneIndex < milestoneHistory.length - 1 
                  ? 'text-slate-300 hover:text-indigo-400 cursor-pointer' 
                  : 'text-slate-655 cursor-not-allowed'
              }`}
              title="Rehacer (Ctrl+Y)"
            >
              <Redo className="h-3.5 w-3.5" />
            </button>

            <div className="w-[1px] h-4 bg-[#3a3a3c] mx-1" />

            {/* Split / Tijeras */}
            <button 
              onClick={handleSplit}
              className="flex items-center space-x-1 text-slate-300 hover:text-indigo-400 cursor-pointer transition-all active:scale-95"
              title="Dividir clip en la línea de tiempo (Ctrl+B)"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Dividir</span>
            </button>

            {/* Copiar Clip */}
            <button 
              disabled={selectedTimelineClipIds.length === 0}
              onClick={handleCopyClip}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                selectedTimelineClipIds.length > 0 
                  ? 'text-slate-300 hover:text-indigo-400 cursor-pointer' 
                  : 'text-slate-600 cursor-not-allowed'
              }`}
              title="Copiar clip seleccionado"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copiar</span>
            </button>

            {/* Pegar Clip */}
            <button 
              disabled={!copiedClip}
              onClick={handlePasteClip}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                copiedClip 
                  ? 'text-slate-300 hover:text-indigo-400 cursor-pointer' 
                  : 'text-slate-600 cursor-not-allowed'
              }`}
              title="Pegar clip copiado en el cabezal de reproducción"
            >
              <Clipboard className="h-3.5 w-3.5" />
              <span>Pegar</span>
            </button>

            {/* Espejo */}
            <button 
              // Con un vídeo de ENCIMA seleccionado, voltea ese (09-11-2026); si no, el original.
              onClick={() => {
                if (capaEnEdicion) {
                  const id = capaEnEdicion.id
                  const nuevas = capasRef.current.map(c => c.id === id ? { ...c, espejo: !c.espejo } : c)
                  setCapas(nuevas)
                  pushMilestoneRef.current('Espejo del vídeo de encima', { capas: nuevas, timelineVideoClips: timelineClipsRef.current })
                  return
                }
                setIsMirrored(!isMirrored)
              }}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                (capaEnEdicion ? !!capaEnEdicion.espejo : isMirrored)
                  ? 'text-indigo-400 hover:text-indigo-300 font-bold' 
                  : 'text-slate-300 hover:text-indigo-400 cursor-pointer'
              }`}
              title="Voltear horizontalmente (Espejo)"
            >
              <FlipHorizontal className="h-3.5 w-3.5" />
              <span>Espejo</span>
            </button>

            {/* Pantalla Dividida (YouTube arriba + CIPHER abajo con difuminado central) */}
            <div className="relative">
              <button
                onClick={() => {
                  if (!pantallaDividida.activo) {
                    const origClip =
                      timelineVideoClips.find((c) => c.type === 'video' && c.category === 'original' && c.path) ||
                      clips.find((c) => c.type === 'video' && c.path);
                    const iniYt = origClip && 'startSeconds' in origClip
                      ? Math.max(0, Number((origClip as any).startSeconds || 0) - Number((origClip as any).segmentStartOffset || 0))
                      : 0;
                    const durYt = origClip ? Number(origClip.durationSeconds) || 0 : 0;
                    setPantallaDividida((prev) => ({
                      ...prev,
                      activo: true,
                      rutaYoutube: prev.rutaYoutube || origClip?.path || '',
                      inicioYoutube: prev.inicioYoutube ?? iniYt,
                      finYoutube: prev.finYoutube ?? (durYt > 0 ? iniYt + durYt : 0),
                      tituloArriba: prev.tituloArriba || (origClip?.name || 'LO QUE NO TE CUENTAN').slice(0, 34).toUpperCase(),
                      subtituloArriba: prev.subtituloArriba || '(análisis real)',
                    }));
                    setMostrarPanelDividida(true);
                  } else {
                    setMostrarPanelDividida((v) => !v);
                  }
                  setIsDirty(true);
                }}
                className={`flex items-center space-x-1 transition-all active:scale-95 ${
                  pantallaDividida.activo
                    ? 'text-purple-400 hover:text-purple-300 font-bold'
                    : 'text-slate-300 hover:text-purple-400 cursor-pointer'
                }`}
                title="Formato Pantalla Dividida: YouTube arriba + CIPHER abajo difuminados en el centro"
              >
                <span className="text-xs leading-none">⬓</span>
                <span>Dividida</span>
              </button>
              {mostrarPanelDividida && (
                <div className="absolute bottom-8 left-0 z-50 w-72 rounded-xl border border-purple-500/40 bg-[#18181c] p-3 shadow-2xl space-y-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-purple-300">Pantalla Dividida (difuminada)</span>
                    <button
                      onClick={() => setMostrarPanelDividida(false)}
                      className="text-slate-400 hover:text-white px-1"
                    >
                      ✕
                    </button>
                  </div>
                  <label className="flex items-center justify-between text-slate-200 cursor-pointer">
                    <span>Activar pantalla dividida</span>
                    <input
                      type="checkbox"
                      checked={pantallaDividida.activo}
                      onChange={(e) => {
                        setPantallaDividida((p) => ({ ...p, activo: e.target.checked }));
                        setIsDirty(true);
                      }}
                    />
                  </label>
                  <label className="flex items-center justify-between text-slate-200 cursor-pointer">
                    <span>Espejo en vídeo de arriba</span>
                    <input
                      type="checkbox"
                      checked={!!pantallaDividida.espejo}
                      onChange={(e) => {
                        setPantallaDividida((p) => ({ ...p, espejo: e.target.checked }));
                        setIsDirty(true);
                      }}
                    />
                  </label>
                  <div>
                    <div className="text-[10px] text-slate-400 mb-0.5">Título arriba (mayúsculas negrita)</div>
                    <input
                      type="text"
                      value={pantallaDividida.tituloArriba || ''}
                      onChange={(e) => {
                        setPantallaDividida((p) => ({ ...p, tituloArriba: e.target.value }));
                        setIsDirty(true);
                      }}
                      placeholder="PARECÍA CIENCIA"
                      className="w-full rounded bg-[#0f0f13] border border-slate-700 px-2 py-1 text-white text-[11px]"
                    />
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 mb-0.5">Subtítulo (cursiva)</div>
                    <input
                      type="text"
                      value={pantallaDividida.subtituloArriba || ''}
                      onChange={(e) => {
                        setPantallaDividida((p) => ({ ...p, subtituloArriba: e.target.value }));
                        setIsDirty(true);
                      }}
                      placeholder="(era publicidad)"
                      className="w-full rounded bg-[#0f0f13] border border-slate-700 px-2 py-1 text-slate-200 italic text-[11px]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Crop */}
            <button 
              onClick={() => { setIsCropping(!isCropping); if (!isCropping) setIsSubtitling(false) }}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                isCropping 
                  ? 'text-indigo-400 hover:text-indigo-300 font-bold' 
                  : 'text-slate-300 hover:text-indigo-400 cursor-pointer'
              }`}
              title="Recortar video (Crop)"
            >
              <Crop className="h-3.5 w-3.5" />
              <span>Crop</span>
            </button>
            {activeCrop && (
              <button 
                onClick={() => setActiveCrop(null)}
                className="text-[9px] bg-[#3a3a3c] hover:bg-slate-750 text-indigo-400 border border-slate-700 px-1.5 py-0.5 rounded transition-all active:scale-95 cursor-pointer"
                title="Restaurar recorte original"
              >
                Reset Crop
              </button>
            )}

            {/* Subtítulos — justo al lado de Crop, como pidió John.
                Va apagado mientras no haya nada en el cuadro: el panel vive DENTRO del preview,
                así que con el Timeline vacío el botón se encendía y no aparecía nada. */}
            <button
              disabled={!activeVideoUrl}
              onClick={() => { setIsSubtitling(!isSubtitling); if (!isSubtitling) setIsCropping(false) }}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                !activeVideoUrl
                  ? 'text-slate-600 cursor-not-allowed'
                  : isSubtitling
                    ? 'text-indigo-400 hover:text-indigo-300 font-bold'
                    : 'text-slate-300 hover:text-indigo-400 cursor-pointer'
              }`}
              title={activeVideoUrl
                ? 'Subtítulos: estilo, color y posición (usa el texto ya transcrito del proyecto)'
                : 'Pon un vídeo en el Timeline para poder ponerle subtítulos'}
            >
              <Type className="h-3.5 w-3.5" />
              <span>Subtítulos</span>
            </button>

            {/* Imágenes (pegatinas) encima de los clips del original: ponerlas en un proyecto ya montado, apagarlas
                o volver a buscarlas. Es lo mismo que hace el paso «Pegatinas» de Crear IA en «Vídeos cortos». */}
            <button
              disabled={!hayClipsDelOriginal || !!pegatinasOcupado}
              onClick={() => { if (pegatinas && pegatinas.pegatinas.length) void alternarImagenes(); else void prepararImagenes(); }}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                !hayClipsDelOriginal ? 'text-slate-600 cursor-not-allowed'
                  : pegatinasOcupado ? 'text-amber-300 cursor-wait'
                    : pegatinas?.activo && pegatinas.pegatinas.length ? 'text-emerald-400 hover:text-emerald-300 font-bold'
                      : 'text-slate-300 hover:text-emerald-400 cursor-pointer'}`}
              title={!hayClipsDelOriginal ? 'Hace falta un montaje con clips de tu vídeo original'
                : pegatinasOcupado ? pegatinasOcupado
                  : pegatinas && pegatinas.pegatinas.length
                    ? `${pegatinas.pegatinas.length} imágenes encima de tu vídeo (${pegatinas.activo ? 'encendidas: pulsa para apagarlas' : 'apagadas: pulsa para encenderlas'}). Salen en la vista previa y al exportar.`
                    : 'Poner imágenes recortadas encima de los clips de tu vídeo (1-3 minutos; busca, recorta y verifica una por clip)'}
            >
              <span>🖼️</span>
              <span>{pegatinasOcupado ? 'Buscando imágenes…'
                : pegatinas && pegatinas.pegatinas.length ? `Imágenes ${pegatinas.pegatinas.length}${pegatinas.activo ? '' : ' (apagadas)'}` : 'Imágenes'}</span>
            </button>
            {pegatinas && pegatinas.pegatinas.length > 0 && !pegatinasOcupado && (
              <button onClick={() => { void prepararImagenes(); }} className="text-slate-400 hover:text-emerald-400 transition-all active:scale-95"
                title="Volver a buscar las imágenes de este vídeo (sustituye a las de ahora)">↻</button>
            )}

            {/* Detective con stock (20-11-2026): un plano del Detective encima de cada clip de stock, como capas. */}
            <button
              disabled={!hayClipsDeStock || !!stockDetOcupado || aspectRatio !== 'vertical'}
              onClick={() => { void prepararStockDetective(); }}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                !hayClipsDeStock || aspectRatio !== 'vertical' ? 'text-slate-600 cursor-not-allowed'
                  : stockDetOcupado ? 'text-amber-300 cursor-wait'
                    : capasDelDetective ? 'text-amber-400 hover:text-amber-300 font-bold'
                      : 'text-slate-300 hover:text-amber-400 cursor-pointer'}`}
              title={aspectRatio !== 'vertical' ? 'El Detective con stock, por ahora, solo en vertical'
                : !hayClipsDeStock ? 'Hace falta un montaje con clips de stock'
                  : stockDetOcupado ? stockDetOcupado
                    : capasDelDetective ? `${capasDelDetective} planos del Detective encima del stock. Pulsa para rehacerlos (Ctrl+Z o ✕ para quitarlos).`
                      : 'Poner el Detective encima de cada clip de stock: el vídeo detrás de los planos de poco texto, el tablero cuando hay varias fotos, y nombres, banderas, cifras e iconos en su palabra (1-3 minutos)'}
            >
              <span>🕵️</span>
              <span>{stockDetOcupado ? 'Detective…' : capasDelDetective ? `Detective ${capasDelDetective}` : 'Detective'}</span>
            </button>
            {capasDelDetective > 0 && !stockDetOcupado && (
              <button onClick={quitarStockDetectiveDelMontaje} className="text-slate-400 hover:text-red-400 transition-all active:scale-95"
                title="Quitar los planos del Detective de encima del stock">✕</button>
            )}

            <div className="w-[1px] h-4 bg-[#3a3a3c] mx-1" />

            {/* Duplicar */}
            <button 
              disabled={selectedTimelineClipIds.length === 0}
              onClick={() => duplicateTimelineClips(selectedTimelineClipIds)}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                selectedTimelineClipIds.length > 0 
                  ? 'text-slate-300 hover:text-indigo-400 cursor-pointer' 
                  : 'text-slate-600 cursor-not-allowed'
              }`}
              title="Duplicar clip seleccionado"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Duplicar</span>
            </button>

            {/* Eliminar */}
            <button 
              disabled={selectedTimelineClipIds.length === 0 && !capaSeleccionada}
              // Con un vídeo de ENCIMA seleccionado, borra ese; si no, los clips de abajo de siempre.
              onClick={() => { if (accionesCapa.current.borrar()) return; handleDeleteClips(selectedTimelineClipIds) }}
              className={`flex items-center space-x-1 transition-all active:scale-95 ${
                selectedTimelineClipIds.length > 0 || capaSeleccionada
                  ? 'text-rose-450 hover:text-rose-400 cursor-pointer' 
                  : 'text-slate-600 cursor-not-allowed'
              }`}
              title="Eliminar clip seleccionado (Delete)"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Eliminar</span>
            </button>

            {/* Zoom Slider Control */}
            <div className="flex items-center space-x-2 text-slate-400 pl-4 border-l border-[#3a3a3c]">
              {/* Con un vídeo de ENCIMA seleccionado, la barra es su zoom (09-11-2026); si no, el del original. */}
              <span className={`text-[10px] font-semibold uppercase select-none ${capaEnEdicion ? 'text-fuchsia-300' : 'text-slate-500'}`}
                title={capaEnEdicion ? 'Zoom del vídeo de encima seleccionado. Arrastra en la vista previa para encuadrarlo.' : undefined}>
                {capaEnEdicion ? 'Zoom capa:' : 'Zoom Preview:'}
              </span>
              <input
                type="range"
                min="1"
                max="4"
                step="0.05"
                value={capaEnEdicion ? encuadreDeCapa(capaEnEdicion).zoom : zoom}
                onChange={(e) => {
                  const v = parseFloat(e.target.value)
                  if (capaEnEdicion) ajustarCapa(capaEnEdicion.id, { zoom: v }, 'Zoom del vídeo de encima')
                  else setZoom(v)
                }}
                className="w-16 h-1 bg-slate-700 hover:bg-slate-650 rounded-lg appearance-none cursor-pointer accent-indigo-500 transition-all outline-none"
                style={{
                  background: `linear-gradient(to right, ${capaEnEdicion ? 'rgb(232, 121, 249)' : 'rgb(99, 102, 241)'} ${Math.round((((capaEnEdicion ? encuadreDeCapa(capaEnEdicion).zoom : zoom) - 1) / 3) * 100)}%, rgb(51, 65, 85) 0%)`
                }}
              />
              <span className="text-[10px] font-mono text-slate-400 w-8">
                {Math.round((capaEnEdicion ? encuadreDeCapa(capaEnEdicion).zoom : zoom) * 100)}%
              </span>
              {capaEnEdicion && encuadreDeCapa(capaEnEdicion).zoom > 1 && (
                <button
                  onClick={() => ajustarCapa(capaEnEdicion.id, { zoom: 1, panX: 0, panY: 0 }, 'Zoom del vídeo de encima quitado')}
                  className="text-[9px] bg-[#3a3a3c] hover:bg-slate-750 text-fuchsia-300 px-1.5 py-0.5 rounded font-bold border border-slate-700 transition-all active:scale-95 cursor-pointer"
                  title="Quitar el zoom de este vídeo de encima"
                >
                  Reset
                </button>
              )}
              {!capaEnEdicion && zoom > 1 && (
                <button
                  onClick={() => setZoom(1)}
                  className="text-[9px] bg-[#3a3a3c] hover:bg-slate-750 text-indigo-400 px-1.5 py-0.5 rounded font-bold border border-slate-700 transition-all active:scale-95 cursor-pointer"
                  title="Restablecer zoom a 100%"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <span className="font-mono text-[10px] text-slate-500">Escala de Tiempo: 1s</span>
            
            {/* Timeline Zoom Slider Control (Regla 6) */}
            <div className="flex items-center space-x-2 pl-4 border-l border-[#3a3a3c] text-slate-400">
              <span className="text-[10px] font-semibold text-slate-500 uppercase select-none">Zoom Timeline:</span>
              <button 
                onClick={() => setTimelineZoom(alejarZoom)}
                className="text-xs text-slate-400 hover:text-white px-1.5 py-0.5 hover:bg-[#3a3a3c] rounded select-none cursor-pointer font-bold transition-colors"
                title="Alejar"
              >
                -
              </button>
              <input 
                type="range"
                min="0"
                max="1000"
                step="1"
                // Escala logarítmica: cada tramo de la barra multiplica el zoom lo mismo.
                value={Math.round(zoomABarra(timelineZoom))}
                onChange={(e) => setTimelineZoom(barraAZoom(parseInt(e.target.value)))}
                className="w-24 h-1 bg-slate-700 hover:bg-slate-650 rounded-lg appearance-none cursor-pointer accent-indigo-500 transition-all outline-none"
                style={{
                  background: `linear-gradient(to right, rgb(99, 102, 241) ${Math.round(zoomABarra(timelineZoom) / 10)}%, rgb(51, 65, 85) 0%)`
                }}
              />
              <button 
                onClick={() => setTimelineZoom(acercarZoom)}
                className="text-xs text-slate-400 hover:text-white px-1.5 py-0.5 hover:bg-[#3a3a3c] rounded select-none cursor-pointer font-bold transition-colors"
                title="Acercar"
              >
                +
              </button>
              <span className="text-[9px] font-mono text-slate-400 w-8 select-none">
                {Math.round(timelineZoom)}%
              </span>
            </div>
          </div>
        </div>

        {/* Tracks area */}
        <div 
          ref={(el) => {
            (timelineTracksRef as React.MutableRefObject<HTMLDivElement | null>).current = el
            if (el !== pistasEl) setPistasEl(el)
          }}
          className="flex-1 overflow-x-auto overflow-y-auto p-4 bg-[#0D0D0F]/40 relative scrollbar-timeline"
        >
          <div className="relative" style={{ minWidth: `${timelineZoom}%` }}>
            {/* Timeline Ruler */}
            <div className="flex items-center space-x-3 mb-2 select-none">
              <div className="w-28 flex-shrink-0" />
              <div 
                ref={trackRef}
                onMouseDown={handleTimelineScrubMouseDown}
                className="flex-1 h-6 relative cursor-col-resize border-b border-[#3a3a3c]"
              >
                {/* Ruler Ticks */}
                {(() => {
                  const ticks = [];
                  const numTicks = Math.floor(totalDuration / 10);
                  for (let i = 0; i <= numTicks; i++) {
                    ticks.push(i * 10);
                  }
                  return ticks.map(tick => (
                    <div 
                      key={tick} 
                      style={{ left: `${(tick / totalDuration) * 100}%` }} 
                      className="absolute top-0 bottom-0 flex flex-col justify-between"
                    >
                      <div className="w-[1px] h-1.5 bg-slate-700" />
                      <span className="text-[8px] text-slate-500 font-mono transform -translate-x-1/2 select-none">
                        {tick}s
                      </span>
                    </div>
                  ));
                })()}
              </div>
            </div>

            {/* Tracks wrapper */}
            <div className="relative space-y-3">
              {/* Playhead Overlay Area (aligned with the tracks, starts after the header - Corrección 5) */}
              <div 
                className="absolute top-0 bottom-0 z-30 pointer-events-none"
                style={{
                  left: 'calc(7rem + 12px)',
                  right: 0,
                }}
              >
                {/* Vertical Playhead Play Line */}
                {(() => {
                  const playheadPercent = totalDuration > 0 ? (currentTimeForUI / totalDuration) * 100 : 0;
                  return (
                    <div 
                      id="cipher-playhead"
                      style={{ left: `${playheadPercent}%` }} 
                      className="absolute top-0 bottom-0 w-[2px] bg-indigo-500 pointer-events-none shadow-[0_0_10px_#6366f1]"
                    >
                      <div className="w-3 h-3 bg-indigo-500 rounded-full -ml-[5px] -mt-[4px] border border-white shadow-lg" />
                    </div>
                  );
                })()}
              </div>

              {/* LAS PISTAS DE ENCIMA (09-11-2026), como en CapCut: soltar un vídeo aquí crea su pista
                  arriba y el vídeo tapa al de abajo mientras dura. Se pega solo a los cortes. La de
                  más arriba se ve primero. Ver `shared/capas.ts`. */}
              {(() => {
                // Arriba del todo, la fila vacía donde soltar (0); debajo, las pistas de la más alta a la v2.
                const filas = [0, ...[...new Set(capas.map(c => c.pista))].sort((a, b) => b - a)];
                return filas.map(pista => (
                  <div key={'pista-capas-' + pista} className="flex items-center space-x-3">
                    <div className="w-28 text-[11px] font-bold text-slate-400 flex items-center space-x-1 flex-shrink-0 pr-2">
                      <Video className="h-3.5 w-3.5 text-fuchsia-400" />
                      <span>{pista === 0 ? 'Encima' : 'Vídeo v' + pista}</span>
                    </div>
                    <div
                      data-pista-capas={pista}
                      className={`flex-1 ${pista === 0 ? 'h-8' : 'h-11'} border rounded-xl relative overflow-hidden transition-colors ${
                        arrastreSobrePistas && pista === 0 ? 'bg-fuchsia-500/10 border-fuchsia-400' : 'bg-[#1C1C1E]/40 border-dashed border-[#3a3a3c]/80'}`}
                      onDragOver={(e) => { if (draggingTransition) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; if (!arrastreSobrePistas) setArrastreSobrePistas(true); }}
                      onDragLeave={() => setArrastreSobrePistas(false)}
                      onDrop={(e) => { if (draggingTransition) return; soltarEnPistasDeArriba(e).catch(err => alert('No se pudo poner el vídeo encima: ' + String(err?.message || err))); }}
                    >
                      {pista === 0 && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="text-[10px] text-slate-600 font-medium">Suelta aquí un vídeo para ponerlo encima (o suéltalo sobre un clip de abajo)</span>
                        </div>
                      )}
                      {capas.filter(c => c.pista === pista).map(c => {
                        const huerfana = c.inicio >= finDelMontaje;
                        return (
                          <div
                            key={c.id}
                            data-capa={c.id}
                            style={{ left: `${(c.inicio / totalDuration) * 100}%`, width: `${(c.duracion / totalDuration) * 100}%` }}
                            onPointerDown={(e) => agarrarCapa(e, c, 'mover')}
                            // TRANSICIONES MANUALES: una transición soltada en la mitad izquierda es la de
                            // ENTRADA; en la derecha, la de SALIDA. Un paso de Ctrl+Z.
                            onDragOver={(e) => { if (!draggingTransition) return; e.preventDefault(); e.stopPropagation(); }}
                            onDrop={(e) => {
                              if (!draggingTransition) return;
                              e.preventDefault(); e.stopPropagation();
                              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                              const lado = e.clientX < r.left + r.width / 2 ? 'transicionEntrada' : 'transicionSalida';
                              const nuevas = capas.map(x => x.id === c.id ? { ...x, [lado]: draggingTransition } : x);
                              setCapas(nuevas);
                              setDraggingTransition(null);
                              pushMilestone('Transición en el vídeo de encima', { capas: nuevas });
                            }}
                            title={`${c.nombre} · ${c.inicio.toFixed(2)}–${(c.inicio + c.duracion).toFixed(2)} s` +
                              (c.cubre ? ' · un poco más lento para llenar el hueco' : '') + (huerfana ? ' · FUERA del vídeo: no se exporta' : '')}
                            className={`absolute h-full border rounded-lg flex items-center px-2 group/capa cursor-move select-none ${
                              capaSeleccionada === c.id ? 'ring-2 ring-white shadow-[0_0_12px_rgba(232,121,249,0.6)] ' : ''}${
                              huerfana ? 'bg-rose-500/30 border-rose-400' : 'bg-fuchsia-500/25 border-fuchsia-400/60 text-fuchsia-100'}`}
                          >
                            <div onPointerDown={(e) => agarrarCapa(e, c, 'izquierda')}
                              className="absolute left-0 top-0 bottom-0 w-2 bg-fuchsia-400/80 cursor-ew-resize opacity-0 group-hover/capa:opacity-100 rounded-l-lg" />
                            {c.thumbnailUrl && <img src={c.thumbnailUrl} alt="" className="h-7 w-10 object-cover rounded mr-1.5 flex-shrink-0 pointer-events-none" />}
                            <span className="text-[10px] truncate font-medium pointer-events-none">{c.nombre}</span>
                            {/* Las transiciones de entrada y salida, en su borde. Clic = quitarla. */}
                            {(['transicionEntrada', 'transicionSalida'] as const).map(lado => c[lado] ? (
                              <div key={lado}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nuevas = capas.map(x => { if (x.id !== c.id) return x; const { [lado]: _q, ...resto } = x; return resto as Capa; });
                                  setCapas(nuevas);
                                  pushMilestone('Transición quitada del vídeo de encima', { capas: nuevas });
                                }}
                                className={`absolute top-0.5 ${lado === 'transicionEntrada' ? 'left-2.5' : 'right-2.5'} z-10 bg-violet-500 hover:bg-red-500 text-[7px] text-white px-1 py-0.5 rounded font-bold cursor-pointer max-w-[52px] truncate`}
                                title={(lado === 'transicionEntrada' ? 'Entrada: ' : 'Salida: ') + c[lado] + ' — clic para quitarla'}
                              >{(lado === 'transicionEntrada' ? '▶ ' : '') + String(c[lado]).slice(0, 6) + (lado === 'transicionSalida' ? ' ▶' : '')}</div>
                            ) : null)}
                            {/* Lo que pasa del final del montaje: rayado, porque ahí ya no hay voz ni
                                vídeo y al exportar no sale. Así se ve qué parte hay que recortar. */}
                            {c.inicio + c.duracion > finDelMontaje && finDelMontaje > 0 && (
                              <div
                                className="absolute top-0 bottom-0 right-0 rounded-r-lg pointer-events-none flex items-center justify-center overflow-hidden"
                                style={{
                                  width: `${Math.min(100, ((c.inicio + c.duracion - Math.max(c.inicio, finDelMontaje)) / c.duracion) * 100)}%`,
                                  background: 'repeating-linear-gradient(135deg, rgba(100,116,139,.55) 0 6px, rgba(30,41,59,.75) 6px 12px)',
                                }}
                              >
                                <span className="text-[9px] font-semibold text-slate-200 whitespace-nowrap px-1">no sale en el vídeo</span>
                              </div>
                            )}
                            <button
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => { e.stopPropagation(); quitarCapa(c.id); }}
                              className="ml-auto mr-1 p-0.5 rounded hover:bg-rose-500/40 text-fuchsia-200 opacity-0 group-hover/capa:opacity-100 flex-shrink-0"
                              title="Quitar este vídeo de encima (el de abajo vuelve a verse)"
                            >✕</button>
                            <div onPointerDown={(e) => agarrarCapa(e, c, 'derecha')}
                              className="absolute right-0 top-0 bottom-0 w-2 bg-fuchsia-400/80 cursor-ew-resize opacity-0 group-hover/capa:opacity-100 rounded-r-lg" />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ));
              })()}

              {/* Track 1: Video Track */}
              <div className="flex items-center space-x-3">
                <div className="w-28 text-[11px] font-bold text-slate-400 flex flex-col justify-center space-y-1.5 flex-shrink-0 pr-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1">
                      <Video className="h-3.5 w-3.5 text-sky-400" />
                      <span>Video v1</span>
                      {perfectSyncMode && (
                        <button
                          onClick={() => setShowVideoV2Track(!showVideoV2Track)}
                          className={`ml-2 text-[13px] transition-all px-2 py-1 rounded-lg font-bold ${
                            showVideoV2Track 
                              ? 'text-sky-400 bg-sky-500/20 border border-sky-500/40 shadow-sm shadow-sky-500/20' 
                              : 'text-slate-400 hover:text-sky-400 bg-[#3a3a3c]/60 border border-slate-700/50'
                          }`}
                          title={showVideoV2Track ? 'Cerrar pista v2' : 'Abrir pista v2 overlay'}
                        >
                          {showVideoV2Track ? '👁 v2' : '👁'}
                        </button>
                      )}
                    </div>
                    <button 
                      onClick={() => setIsVideoTrackMuted(!isVideoTrackMuted)}
                      className="p-1 hover:bg-[#3a3a3c] rounded text-slate-400 hover:text-white cursor-pointer"
                      title={isVideoTrackMuted ? "Desmutear pista" : "Mutear pista"}
                    >
                      {isVideoTrackMuted || videoTrackVolume === 0 ? (
                        <VolumeX className="h-3 w-3 text-rose-400" />
                      ) : (
                        <Volume2 className="h-3 w-3 text-sky-400" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <input 
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={isVideoTrackMuted ? 0 : videoTrackVolume}
                      onChange={(e) => {
                        setVideoTrackVolume(parseFloat(e.target.value));
                        setIsVideoTrackMuted(false);
                      }}
                      className="w-full h-1 bg-[#3a3a3c] rounded appearance-none cursor-pointer accent-sky-500 transition-all outline-none"
                      style={{
                        background: `linear-gradient(to right, rgb(56, 189, 248) ${Math.round((isVideoTrackMuted ? 0 : videoTrackVolume) * 100)}%, rgb(30, 41, 59) 0%)`
                      }}
                    />
                    <span className="font-mono text-[8px] text-sky-400 w-5 text-right">{Math.round((isVideoTrackMuted ? 0 : videoTrackVolume) * 100)}%</span>
                  </div>
                </div>
                <div className="flex-1 h-12 bg-[#1C1C1E]/60 border border-[#3a3a3c]/80 rounded-xl relative overflow-hidden">
                  {timelineVideoClips.filter(tClip => tClip.type !== 'audio' && tClip.type !== 'graphic').length === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <span className="text-[10px] text-slate-600 font-medium">Arrastra o añade videos aquí</span>
                    </div>
                  )}
                  {timelineVideoClips
                    .filter(tClip => tClip.type !== 'audio' && tClip.type !== 'graphic' && tClip.category !== 'v2_overlay')
                    .map(tClip => {
                      const leftPercent = (tClip.startSeconds / totalDuration) * 100;
                      const widthPercent = (tClip.durationSeconds / totalDuration) * 100;
                      
                      // EL MISMO COLOR QUE SU PORCENTAJE, SIEMPRE: tabla única en
                      // `utils/colores-fuente.ts`. Antes `visuals` no tenía rama y caía a un
                      // `else` que alternaba azul o violeta según la posición par o impar del
                      // clip, así que salía con el color del stock; y el original cambiaba a
                      // azul -- el del stock -- cuando estaba activa la sincronización.
                      const bgClass = (colorDeClip(tClip.category) ?? { clip:
                        'bg-slate-500/20 border-slate-400/50 text-slate-300 hover:bg-slate-500/30' }).clip;
                      
                      return (
                        <div 
                          key={tClip.id}
                          style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                          onMouseDown={(e) => {
                            if (perfectSyncMode && !showVideoV2Track) return;
                            handleClipMouseDown(e, tClip.id, 'move');
                          }}
                          onContextMenu={(e) => handleClipContextMenu(e, tClip.id)}
                          // Para «bajar» un vídeo de encima: se suelta sobre este clip y lo sustituye.
                          data-clip-v1={tClip.id}
                          // Soltar un vídeo ENCIMA de este clip crea un vídeo de encima con su hueco exacto.
                          // Si lo que se arrastra es una TRANSICIÓN, el clip no se mete: la deja pasar a
                          // su hueco entre clips. Sin esto el clip se quedaba con ella y nunca llegaba.
                          onDragOver={(e) => {
                            if (draggingTransition) return;
                            e.preventDefault();
                            e.stopPropagation();
                            e.dataTransfer.dropEffect = 'copy';
                            if (clipBajoArrastre !== tClip.id) setClipBajoArrastre(tClip.id);
                          }}
                          onDragLeave={() => { if (clipBajoArrastre === tClip.id) setClipBajoArrastre(null); }}
                          onDrop={(e) => {
                            if (draggingTransition) return;
                            soltarClipEncima(e, tClip).catch(err => alert('No se pudo poner el vídeo encima: ' + String(err?.message || err)));
                          }}
                          title={tClip.name + ' — suelta un vídeo encima para cambiarlo'}
                          className={`absolute h-full border rounded-lg flex items-center px-2 justify-between group/tclip ${perfectSyncMode && !showVideoV2Track ? 'cursor-default' : 'cursor-move'} transition-shadow ${
                            clipBajoArrastre === tClip.id
                              ? 'ring-2 ring-rose-400 border-rose-300 z-30 shadow-[0_0_14px_rgba(251,113,133,0.45)]'
                              : selectedTimelineClipIds.includes(tClip.id)
                              ? 'ring-2 ring-indigo-500 border-indigo-400 z-20 shadow-[0_0_12px_rgba(99,102,241,0.25)]'
                              : 'border-[#3a3a3c]'
                          } ${bgClass}`}
                        >
                          {/* Left Trim Handle */}
                          <div 
                            onMouseDown={(e) => handleClipMouseDown(e, tClip.id, 'trim-left')}
                            className="absolute left-0 top-0 bottom-0 w-2.5 bg-indigo-500/85 cursor-ew-resize opacity-0 group-hover/tclip:opacity-100 transition-opacity rounded-l-lg flex items-center justify-center hover:bg-indigo-400 z-10"
                          >
                            <div className="w-[1.5px] h-3 bg-white/60" />
                          </div>

                          <div className="flex items-center min-w-0 flex-1 select-none pointer-events-none">
                            {tClip.thumbnailUrl && (
                              <img 
                                src={tClip.thumbnailUrl} 
                                alt="" 
                                className="h-8 w-12 object-cover rounded mr-2 flex-shrink-0" 
                              />
                            )}
                            <span className="text-[10px] truncate font-medium pr-1" title={tClip.name}>
                              {tClip.name}
                            </span>
                          </div>
                          
                          <span className="text-[9px] font-mono px-1 rounded flex-shrink-0 select-none pointer-events-none bg-[#0D0D0F]/60 text-slate-350 z-10">
                            {tClip.durationSeconds.toFixed(1)}s
                          </span>

                          {/* Right Trim Handle */}
                          <div 
                            onMouseDown={(e) => handleClipMouseDown(e, tClip.id, 'trim-right')}
                            className="absolute right-0 top-0 bottom-0 w-2.5 bg-indigo-500/85 cursor-ew-resize opacity-0 group-hover/tclip:opacity-100 transition-opacity rounded-r-lg flex items-center justify-center hover:bg-indigo-400 z-10"
                          >
                            <div className="w-[1.5px] h-3 bg-white/60" />
                          </div>
                        </div>
                      );
                    })}

                    {sortedVideoClips.length > 1 && sortedVideoClips.map((clip, idx) => {
                      if (idx === 0) return null;
                      const prevClip = sortedVideoClips[idx - 1];
                      const dropPos = ((prevClip.startSeconds + prevClip.durationSeconds) / totalDuration) * 100;
                      const trKey = prevClip.id + '->' + clip.id;
                      const assigned = assignedTransitions[trKey];
                      if (!assigned && !draggingTransition) return null;
                      return (
                        <div
                          key={'trdrop-' + trKey}
                          style={{ left: `${Math.max(0, dropPos - 1)}%`, width: '2%', minWidth: '18px' }}
                          className='absolute h-full flex items-center justify-center z-30'
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.currentTarget.style.background = 'rgba(56,189,248,0.25)';
                          }}
                          onDragLeave={(e) => {
                            e.currentTarget.style.background = 'transparent';
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.currentTarget.style.background = 'transparent';
                            if (draggingTransition) {
                              setAssignedTransitions(prev => ({ ...prev, [trKey]: draggingTransition }));
                              setDraggingTransition(null);
                            }
                          }}
                        >
                          {assigned ? (
                            <div
                              className='bg-violet-500 text-[5px] text-white px-1 py-0.5 rounded font-bold truncate max-w-[44px] cursor-pointer hover:bg-red-500 transition-colors shadow-sm shadow-violet-500/30 z-40'
                              title={'Click para eliminar: ' + assigned}
                              onClick={() => setAssignedTransitions(prev => {
                                const c = { ...prev };
                                delete c[trKey];
                                return c;
                              })}
                            >
                              {assigned.slice(0, 5)}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  {perfectSyncMode && !showVideoV2Track && 
                    timelineVideoClips
                      .filter(c => c.category === 'v2_overlay')
                      .map(clip => {
                        const lp = (clip.startSeconds / totalDuration) * 100;
                        const wp = (clip.durationSeconds / totalDuration) * 100;
                        const bgCol = clip.originalCategory === 'ia'
                          ? 'bg-slate-500/40 border-slate-400/30'
                          : 'bg-emerald-500/40 border-emerald-400/30';
                        return (
                          <div
                            key={'shadow-' + clip.id}
                            style={{ left: lp + '%', width: wp + '%', opacity: 0.4 }}
                            className={'absolute h-full border rounded-lg pointer-events-none ' + bgCol}
                          />
                        );
                      })
                  }
                </div>
              </div>

              {perfectSyncMode && showVideoV2Track && (
                <div className='flex items-center space-x-3'>
                  <div className='w-28 text-[10px] text-slate-400 flex-shrink-0 pr-2 flex items-center space-x-1'>
                    <span>🎬</span>
                    <span>v2 overlay</span>
                  </div>
                  <div ref={trackV2Ref} className='flex-1 h-10 bg-[#1C1C1E]/40 border border-slate-700/40 rounded-xl relative overflow-hidden'>
                    {timelineVideoClips
                      .filter(c => c.category === 'v2_overlay')
                      .sort((a,b) => a.startSeconds - b.startSeconds)
                      .map((clip) => {
                        const leftPct = (clip.startSeconds / totalDuration) * 100;
                        const widthPct = (clip.durationSeconds / totalDuration) * 100;
                        const bgCol = clip.originalCategory === 'ia'
                          ? 'bg-slate-500/40 border-slate-400/50 text-slate-300'
                          : 'bg-emerald-500/30 border-emerald-400/50 text-emerald-300';
                        return (
                          <div
                            key={clip.id}
                            style={{ left: leftPct + '%', width: widthPct + '%' }}
                            className={'absolute h-full border rounded-lg flex items-center px-1 justify-between group/v2clip ' + bgCol}
                            title={clip.name}
                            onMouseDown={(e) => {
                              if (!showVideoV2Track || !trackV2Ref.current) return;
                              e.stopPropagation();
                              const rect = trackV2Ref.current.getBoundingClientRect();
                              const trackWidth = rect.width;
                              const startX = e.clientX;
                              const initialStart = clip.startSeconds;
                              const handleMove = (me: MouseEvent) => {
                                const delta = ((me.clientX - startX) / trackWidth) * totalDuration;
                                setTimelineVideoClips(prev => prev.map(c => 
                                  c.id === clip.id 
                                    ? {...c, startSeconds: Math.max(0, initialStart + delta)}
                                    : c
                                ));
                              };
                              const handleUp = () => {
                                window.removeEventListener('mousemove', handleMove);
                                window.removeEventListener('mouseup', handleUp);
                              };
                              window.addEventListener('mousemove', handleMove);
                              window.addEventListener('mouseup', handleUp);
                            }}
                          >
                            <span className='text-[8px] truncate'>{clip.durationSeconds?.toFixed(1)}s</span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setTimelineVideoClips(prev => 
                                  prev.filter(c => c.id !== clip.id));
                              }}
                              className='text-[8px] opacity-0 group-hover/v2clip:opacity-100 hover:text-red-400 ml-1 flex-shrink-0'
                            >✕</button>
                          </div>
                        );
                      })
                    }
                  </div>
                </div>
              )}

              {/* Track 1.5: Detective gráficos Track */}
              <div className="flex items-center space-x-3">
                <div className="w-28 text-[11px] font-bold text-slate-400 flex flex-col justify-center space-y-1 flex-shrink-0 pr-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1 min-w-0">
                      <Sparkles className="h-3.5 w-3.5 text-cyan-400 animate-pulse flex-shrink-0" />
                      <span className="truncate" title="Detective gráficos">Detective gráficos</span>
                    </div>
                  </div>
                  <div className="flex items-center space-x-1.5" title={`Detective %: ${graphicsPercent}% de las frases con elemento`}>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={graphicsPercent}
                      disabled={isGeneratingAssets}
                      onChange={(e) => setGraphicsPercent(parseInt(e.target.value, 10) || 0)}
                      className="w-full h-1 bg-[#3a3a3c] rounded appearance-none cursor-pointer accent-cyan-400 transition-all outline-none"
                      style={{
                        background: `linear-gradient(to right, rgb(34, 211, 238) ${graphicsPercent}%, rgb(30, 41, 59) 0%)`
                      }}
                    />
                    <span className="font-mono text-[8px] text-cyan-400 w-6 text-right select-none">{graphicsPercent}%</span>
                  </div>
                </div>
                <div className="flex-1 h-12 bg-[#1C1C1E]/60 border border-[#3a3a3c]/80 rounded-xl relative overflow-hidden">
                  {timelineVideoClips.filter(tClip => tClip.type === 'graphic').length === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <span className="text-[10px] text-slate-600 font-medium">
                        {graphicsPercent > 0
                          ? `Detective al ${graphicsPercent} % (${(() => {
                              const nFrases = (newAudioSegments && newAudioSegments.length > 0 ? newAudioSegments : transcriptSegments).length;
                              return nFrases > 0 ? `~${Math.max(1, Math.round((nFrases * graphicsPercent) / 100))} elementos al construir montaje` : 'se generará al construir montaje';
                            })()})`
                          : 'Sin elementos Detective (sube Detective % para activarlos)'}
                      </span>
                    </div>
                  )}
                  {timelineVideoClips
                    .filter(tClip => tClip.type === 'graphic')
                    .map((tClip) => {
                      const leftPercent = (tClip.startSeconds / totalDuration) * 100;
                      const widthPercent = (tClip.durationSeconds / totalDuration) * 100;
                      const emoji = tClip.graphicData?.emoji || '📊';
                      const label = tClip.graphicData?.label || tClip.graphicData?.type || tClip.name;
                      
                      return (
                        <div 
                          key={tClip.id}
                          style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                          onMouseDown={(e) => handleClipMouseDown(e, tClip.id, 'move')}
                          onDoubleClick={() => abrirEditorElemento(tClip)}
                          className={`absolute h-full border border-cyan-500/35 bg-cyan-950/15 text-cyan-300 rounded-lg flex items-center px-2 justify-between group/tclip cursor-move transition-shadow z-10 hover:bg-cyan-950/25`}
                        >
                          {/* Left Trim Handle */}
                          <div 
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              handleClipMouseDown(e, tClip.id, 'trim-left');
                            }}
                            className="absolute left-0 top-0 bottom-0 w-2 bg-cyan-500/50 cursor-ew-resize opacity-0 group-hover/tclip:opacity-100 transition-opacity rounded-l-lg flex items-center justify-center hover:bg-cyan-400 z-10"
                          >
                            <div className="w-[1px] h-3 bg-white/60" />
                          </div>

                          <div className="flex items-center min-w-0 flex-1 select-none pointer-events-none">
                            <span className="text-xs mr-1">{emoji}</span>
                            <span className="text-[10px] truncate font-medium pr-1" title={label}>
                              {label}
                            </span>
                          </div>
                          
                          {tClip.durationSeconds >= 2.0 && (
                            <span className="text-[9px] font-mono px-1 rounded flex-shrink-0 select-none pointer-events-none bg-[#0D0D0F]/60 text-slate-350 z-10 mr-1.5">
                              {tClip.durationSeconds.toFixed(1)}s
                            </span>
                          )}

                          {/* Delete button (X) */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const next = timelineVideoClips.filter(tc => tc.id !== tClip.id);
                              setTimelineVideoClips(next);
                              pushMilestone('Elemento Detective eliminado', { timelineVideoClips: next });
                              setIsDirty(true);
                            }}
                            className="w-3.5 h-3.5 rounded-full bg-[#0D0D0F]/40 hover:bg-rose-500/80 hover:text-white flex items-center justify-center text-[8px] font-bold transition-all z-20 cursor-pointer border-none"
                            title="Eliminar elemento Detective"
                          >
                            ×
                          </button>

                          {/* Right Trim Handle */}
                          <div 
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              handleClipMouseDown(e, tClip.id, 'trim-right');
                            }}
                            className="absolute right-0 top-0 bottom-0 w-2 bg-cyan-500/50 cursor-ew-resize opacity-0 group-hover/tclip:opacity-100 transition-opacity rounded-r-lg flex items-center justify-center hover:bg-cyan-400 z-10"
                          >
                            <div className="w-[1px] h-3 bg-white/60" />
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Track 2: Audio Track */}
              <div className="flex items-center space-x-3">
                <div className="w-28 text-[11px] font-bold text-slate-400 flex flex-col justify-center space-y-1.5 flex-shrink-0 pr-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1">
                      <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Audio a1</span>
                    </div>
                    <button 
                      onClick={() => setIsAudioTrackMuted(!isAudioTrackMuted)}
                      className="p-1 hover:bg-[#3a3a3c] rounded text-slate-400 hover:text-white cursor-pointer"
                      title={isAudioTrackMuted ? "Desmutear pista" : "Mutear pista"}
                    >
                      {isAudioTrackMuted || audioTrackVolume === 0 ? (
                        <VolumeX className="h-3 w-3 text-rose-400" />
                      ) : (
                        <Volume2 className="h-3 w-3 text-emerald-400" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <input 
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={isAudioTrackMuted ? 0 : audioTrackVolume}
                      onChange={(e) => {
                        setAudioTrackVolume(parseFloat(e.target.value));
                        setIsAudioTrackMuted(false);
                      }}
                      className="w-full h-1 bg-[#3a3a3c] rounded appearance-none cursor-pointer accent-emerald-500 transition-all outline-none"
                      style={{
                        background: `linear-gradient(to right, rgb(52, 211, 153) ${Math.round((isAudioTrackMuted ? 0 : audioTrackVolume) * 100)}%, rgb(30, 41, 59) 0%)`
                      }}
                    />
                    <span className="font-mono text-[8px] text-emerald-400 w-5 text-right">{Math.round((isAudioTrackMuted ? 0 : audioTrackVolume) * 100)}%</span>
                  </div>
                </div>
                <div className="flex-1 h-12 bg-[#1C1C1E]/60 border border-[#3a3a3c]/80 rounded-xl relative overflow-hidden">
                  {timelineVideoClips.filter(tClip => tClip.type === 'audio').length === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <span className="text-[10px] text-slate-600 font-medium">Arrastra o añade audios aquí</span>
                    </div>
                  )}
                  {timelineVideoClips
                    .filter(tClip => tClip.type === 'audio')
                    .map((tClip) => {
                      const leftPercent = (tClip.startSeconds / totalDuration) * 100;
                      const widthPercent = (tClip.durationSeconds / totalDuration) * 100;
                      const bgClass = 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/30';
                      
                      return (
                        <div 
                          key={tClip.id}
                          style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                          onMouseDown={(e) => handleClipMouseDown(e, tClip.id, 'move')}
                          onContextMenu={(e) => handleClipContextMenu(e, tClip.id)}
                          className={`absolute h-full border rounded-lg flex items-center px-3 justify-between group/tclip cursor-move transition-shadow ${
                            selectedTimelineClipIds.includes(tClip.id) 
                              ? 'ring-2 ring-indigo-500 border-indigo-400 z-20 shadow-[0_0_12px_rgba(99,102,241,0.25)]' 
                              : 'border-[#3a3a3c]'
                          } ${bgClass}`}
                        >
                          {/* Left Trim Handle */}
                          <div 
                            onMouseDown={(e) => handleClipMouseDown(e, tClip.id, 'trim-left')}
                            className="absolute left-0 top-0 bottom-0 w-2.5 bg-indigo-500/85 cursor-ew-resize opacity-0 group-hover/tclip:opacity-100 transition-opacity rounded-l-lg flex items-center justify-center hover:bg-indigo-400 z-10"
                          >
                            <div className="w-[1.5px] h-3 bg-white/60" />
                          </div>

                          <span className="text-[10px] truncate font-medium pr-1 select-none pointer-events-none" title={tClip.name}>
                            {tClip.name}
                          </span>
                          <span className="text-[9px] font-mono px-1 rounded flex-shrink-0 select-none pointer-events-none bg-[#0D0D0F]/60 text-slate-350">
                            {tClip.durationSeconds.toFixed(1)}s
                          </span>

                          {/* Right Trim Handle */}
                          <div 
                            onMouseDown={(e) => handleClipMouseDown(e, tClip.id, 'trim-right')}
                            className="absolute right-0 top-0 bottom-0 w-2.5 bg-indigo-500/85 cursor-ew-resize opacity-0 group-hover/tclip:opacity-100 transition-opacity rounded-r-lg flex items-center justify-center hover:bg-indigo-400 z-10"
                          >
                            <div className="w-[1.5px] h-3 bg-white/60" />
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {musica && <audio ref={musicaRef} src={rutaAUrl(musica.ruta)} loop preload="auto" className="hidden" />}
              {sonidosExport && sonidosPreviewUrl && <audio ref={sonidosPreviewRef} src={sonidosPreviewUrl} preload="auto" className="hidden" />}
              {/* Pista de MUSICA (a2), 09-11-2026: solo audio, debajo de la voz. Se arrastra un
                  audio desde Windows o se elige con el botón. Empieza con el vídeo, se repite si es
                  más corta y se corta (con fundido) donde acaba la voz. Ver `shared/musica.ts`. */}
              <div className="flex items-center space-x-3">
                <div className="w-28 text-[11px] font-bold text-slate-400 flex flex-col justify-center space-y-1.5 flex-shrink-0 pr-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1">
                      <Music className="h-3.5 w-3.5 text-amber-400" />
                      <span>Música a2</span>
                    </div>
                    {musica && (
                      <button
                        onClick={() => setMusica(null)}
                        className="p-1 hover:bg-[#3a3a3c] rounded text-slate-400 hover:text-rose-400 cursor-pointer"
                        title="Quitar la música"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <label className="flex items-center gap-1 text-[8px] font-medium text-slate-400 cursor-pointer"
                    title="Al exportar: un efecto en cada cambio de clip y una cama de fondo que baja cuando hablas. Si pones música, la cama no entra.">
                    <input type="checkbox" className="accent-amber-500 h-2.5 w-2.5"
                      checked={sonidosExport} onChange={(e) => setSonidosExport(e.target.checked)} />
                    Sonidos (Play + Export){sonidosExport && sonidosPreviewCount > 0 ? ` · ${sonidosPreviewCount}` : ''}
                  </label>
                  {sonidosExport && sonidosPreviewCount > 0 && (
                    <span className="text-[8px] font-semibold text-emerald-400">🔊 {sonidosPreviewCount} SFX activos</span>
                  )}
                  {musica && (
                    <>
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="range" min="0" max="1" step="0.05"
                          value={musica.volumen}
                          onChange={(e) => setMusica({ ...musica, volumen: parseFloat(e.target.value) })}
                          className="w-full h-1 bg-[#3a3a3c] rounded appearance-none cursor-pointer accent-amber-500 outline-none"
                          style={{ background: `linear-gradient(to right, rgb(251, 191, 36) ${Math.round(musica.volumen * 100)}%, rgb(30, 41, 59) 0%)` }}
                          title="Volumen de la música"
                        />
                        <span className="font-mono text-[8px] text-amber-400 w-6 text-right">{Math.round(musica.volumen * 100)}%</span>
                      </div>
                      <label className="flex items-center gap-1 text-[8px] font-medium text-slate-400 cursor-pointer" title="La música baja sola mientras se oye la voz (al exportar)">
                        <input type="checkbox" className="accent-amber-500 h-2.5 w-2.5"
                          checked={musica.bajarAlHablar}
                          onChange={(e) => setMusica({ ...musica, bajarAlHablar: e.target.checked })} />
                        Baja cuando hablas
                      </label>
                    </>
                  )}
                </div>
                <div
                  className={`flex-1 h-12 border rounded-xl relative overflow-hidden transition-colors ${musicaBajoArrastre ? 'bg-amber-500/10 border-amber-400' : 'bg-[#1C1C1E]/60 border-[#3a3a3c]/80'}`}
                  onDragOver={(e) => { if (draggingTransition) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; if (!musicaBajoArrastre) setMusicaBajoArrastre(true); }}
                  onDragLeave={() => setMusicaBajoArrastre(false)}
                  onDrop={(e) => {
                    e.preventDefault(); e.stopPropagation(); setMusicaBajoArrastre(false); setIsDragging(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void ponerMusica(f);
                  }}
                >
                  {!musica ? (
                    <button
                      onClick={() => {
                        const input = document.createElement('input');
                        input.type = 'file';
                        input.accept = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac';
                        input.onchange = () => { const f = input.files?.[0]; if (f) void ponerMusica(f); };
                        input.click();
                      }}
                      className="absolute inset-0 flex items-center justify-center text-[10px] text-slate-600 hover:text-amber-300 font-medium cursor-pointer"
                    >
                      Arrastra aquí la música, o haz clic para elegirla
                    </button>
                  ) : (
                    <div
                      className="absolute inset-y-0 left-0 right-0 bg-amber-500/15 border border-amber-400/40 rounded-lg flex items-center px-3 overflow-hidden"
                      title={musica.ruta}
                    >
                      {/* Las vueltas, si la música es más corta que el vídeo: se ve que se repite. */}
                      {musica.duracion > 0 && totalDuration > musica.duracion && Array.from(
                        { length: Math.min(40, Math.floor(totalDuration / musica.duracion)) },
                        (_, k) => (
                          <div key={k} className="absolute inset-y-1 border-l border-dashed border-amber-300/40"
                            style={{ left: `${((k + 1) * musica.duracion / totalDuration) * 100}%` }} />
                        ))}
                      <Music className="h-3 w-3 text-amber-300 mr-1.5 flex-shrink-0" />
                      <span className="text-[10px] text-amber-200 font-medium truncate">{musica.nombre}</span>
                      <span className="text-[9px] text-amber-400/70 ml-2 flex-shrink-0">
                        {musica.duracion ? Math.round(musica.duracion) + ' s' : ''}
                        {musica.duracion > 0 && totalDuration > musica.duracion ? ' · en bucle' : ''}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Track 3: AI Effects Track */}
              <div className="flex items-center space-x-3">
                <div className="w-28 text-[11px] font-bold text-slate-400 flex items-center space-x-1 flex-shrink-0 pr-2">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  <span>AI FX</span>
                </div>
                <div className="flex-1 h-10 bg-[#1C1C1E]/30 border border-[#3a3a3c]/40 rounded-xl relative overflow-hidden">
                  <div className="absolute left-[20%] w-[12%] h-full bg-indigo-500/10 border-l-2 border-indigo-400 flex items-center px-2">
                    <span className="text-[9px] text-indigo-300 font-semibold uppercase truncate">Smart-Cut</span>
                  </div>
                  <div className="absolute left-[62%] w-[15%] h-full bg-pink-500/10 border-l-2 border-pink-400 flex items-center px-2">
                    <span className="text-[9px] text-pink-300 font-semibold uppercase truncate">Doblaje</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Floating Context Menu */}
        {contextMenu && (
          <div 
            style={{ top: contextMenu.y, left: contextMenu.x }}
            className="fixed bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl shadow-2xl p-1 z-50 flex flex-col space-y-0.5 min-w-[120px] backdrop-blur-md"
          >
            <button 
              onClick={() => {
                duplicateTimelineClip(contextMenu.clipId);
                setContextMenu(null);
              }}
              className="w-full text-left text-xs text-slate-350 hover:text-white hover:bg-indigo-600 px-3 py-2 rounded-lg transition-colors cursor-pointer"
            >
              Duplicar
            </button>
            <button 
              onClick={() => {
                handleDeleteClips([contextMenu.clipId]);
                setContextMenu(null);
              }}
              className="w-full text-left text-xs text-rose-400 hover:text-white hover:bg-rose-600 px-3 py-2 rounded-lg transition-colors cursor-pointer"
            >
              Eliminar
            </button>
          </div>
        )}
      </footer>

      {/* Export Settings Modal */}
      {showExportModal && (
        <div className="fixed inset-0 bg-[#0D0D0F]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#020712] border border-[#3a3a3c] rounded-2xl w-full max-w-md p-6 space-y-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-base font-extrabold text-white tracking-tight flex items-center space-x-2">
              <Download className="h-4 w-4 text-[#6366f1]" />
              <span>Ajustes de Exportación Avanzados</span>
            </h3>
            
            <div className="space-y-4">
              {/* Resolution Selector */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-[#6366f1] uppercase tracking-wider">Resolución</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['1080p', '4K', '720p'] as const).map(res => (
                    <button
                      key={res}
                      onClick={() => setExportResolution(res)}
                      className={`text-xs font-bold py-2 px-3 rounded-xl border transition-all cursor-pointer ${
                        exportResolution === res
                          ? 'bg-white border-transparent text-black'
                          : 'bg-[#0D0D0F] border-[#3a3a3c] hover:border-slate-700 text-slate-400'
                      }`}
                    >
                      {res === '1080p' ? '1080p (FHD)' : res === '4K' ? '4K (UHD)' : '720p (HD)'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Format Selector */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-[#6366f1] uppercase tracking-wider">Formato</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['mp4', 'mov'] as const).map(fmt => (
                    <button
                      key={fmt}
                      onClick={() => setExportFormat(fmt)}
                      className={`text-xs font-bold py-2 px-3 rounded-xl border transition-all cursor-pointer capitalize ${
                        exportFormat === fmt
                          ? 'bg-white border-transparent text-black'
                          : 'bg-[#0D0D0F] border-[#3a3a3c] hover:border-slate-700 text-slate-400'
                      }`}
                    >
                      {fmt.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quality Selector */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-[#6366f1] uppercase tracking-wider">Calidad (H.264 Rate)</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['high', 'medium', 'low'] as const).map(qual => (
                    <button
                      key={qual}
                      onClick={() => setExportQuality(qual)}
                      className={`text-xs font-bold py-2 px-3 rounded-xl border transition-all cursor-pointer ${
                        exportQuality === qual
                          ? 'bg-white border-transparent text-black'
                          : 'bg-[#0D0D0F] border-[#3a3a3c] hover:border-slate-700 text-slate-400'
                      }`}
                    >
                      {qual === 'high' ? 'Alta' : qual === 'medium' ? 'Media' : 'Baja'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button 
                onClick={() => setShowExportModal(false)}
                className="text-xs font-semibold text-slate-400 hover:text-white px-4 py-2 rounded-xl hover:bg-[#1C1C1E] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button 
                onClick={handleExportClick}
                className="bg-white text-black font-bold text-xs px-5 py-2.5 rounded-xl transition-all cursor-pointer hover:bg-slate-200 active:scale-95"
              >
                Exportar Video
              </button>
            </div>
          </div>
        </div>
      )}

      {(isExporting || exportProgress) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-[#1C1C1E] border border-[#3a3a3c] rounded-2xl p-8 w-[480px] shadow-2xl">
            <h3 className="text-white text-lg font-bold mb-6 flex items-center gap-2">
              {exportProgress?.step === 'done' ? '✅' : '🎬'} 
              {exportProgress?.step === 'done' ? 'Exportación Completada' : 'Exportando Video...'}
            </h3>

            <div className="w-full bg-[#3a3a3c] rounded-full h-3 mb-4 overflow-hidden">
              <div 
                className={`h-3 rounded-full transition-all duration-500 ${exportProgress?.step === 'done' ? 'bg-emerald-500' : 'bg-white'}`}
                style={{ width: `${exportProgress ? Math.round((exportProgress.current / exportProgress.total) * 100) : 0}%` }}
              />
            </div>

            <div className="flex justify-between items-center mb-6">
              <p className="text-slate-300 text-sm">
                {exportProgress?.message || 'Preparando exportación...'}
              </p>
              <span className="text-white text-sm font-bold">
                {exportProgress ? `${Math.round((exportProgress.current / exportProgress.total) * 100)}%` : '0%'}
              </span>
            </div>

            {exportProgress?.step !== 'done' && (
              <div className="bg-[#141416] border border-[#3a3a3c] rounded-xl p-4 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Clips procesados</span>
                  <span className="text-slate-300">{exportProgress?.current || 0} / {exportProgress?.total || 0}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Paso actual</span>
                  <span className="text-slate-300">{exportProgress?.step === 'normalizing' ? 'Normalizando clips' : exportProgress?.step === 'concatenating' ? 'Concatenando' : 'Preparando'}</span>
                </div>
              </div>
            )}

            {exportProgress?.step === 'done' && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 text-center">
                <p className="text-emerald-400 text-sm font-medium">Video exportado exitosamente</p>
              </div>
            )}
          </div>
        </div>
      )}

      <TrendsPanel isOpen={showTrendsPanel} onClose={() => setShowTrendsPanel(false)} onCrearVideo={abrirCrearConNoticia} />
      {showPublicarPanel && <PublicarPanel onClose={() => setShowPublicarPanel(false)} />}
      {showEditorIAPanel && (
        <EditorIAPanel
          projectPath={activeProjectPath}
          providerId={directorProviderId}
          modelId={directorModelId}
          vertical={aspectRatio === 'vertical'}
          ytUrlExterno={editorIAYtUrl}
          ytAutoKeyExterno={editorIAYtKey}
          obtenerEstadoVivo={obtenerEstadoVivoEditorIA}
          onAplicarAcciones={ejecutarAccionesEditorIA}
          resumenMezcla={`Original ${timelineWeights[0] ?? 0}% · Stock ${timelineWeights[1] ?? 0}% · IA Fotos ${timelineWeights[2] ?? 0}% · Visuales ${timelineWeights[3] ?? 0}% · Motion ${timelineWeights[4] ?? 0}% · Detective ${graphicsPercent}%`}
          onImportarMomentos={(items) => {
            if (!Array.isArray(items) || items.length === 0) return;
            setClips((prev) => {
              const vistos = new Set(prev.map((c) => String(c.path || '').toLowerCase()));
              const nuevos: Clip[] = [];
              for (const it of items) {
                if (!it.ruta || vistos.has(it.ruta.toLowerCase())) continue;
                vistos.add(it.ruta.toLowerCase());
                const dur = Number(it.duracion) > 0 ? Number(it.duracion) : 60;
                nuevos.push({
                  id: `momento-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                  name: it.titulo || it.nombre,
                  duration: formatTimeMinutesSeconds(dur),
                  durationSeconds: dur,
                  type: 'video',
                  path: it.ruta,
                  url: rutaAUrl(it.ruta),
                  size: `${(it.bytes / (1024 * 1024)).toFixed(1)} MB`,
                });
              }
              return nuevos.length > 0 ? [...nuevos, ...prev] : prev;
            });
            setIsDirty(true);
          }}
          onCrearComentarioCritico={async ({ clip, gancho, cierreCritico, porcentajesRespuestaTexto, montarAutomatico }) => {
            const proyecto = activeProjectPathRef.current;
            if (!proyecto) return { ok: false, error: 'Abre o crea un proyecto primero para montar el vídeo crítico.' };
            if (!selectedVoiceId) return { ok: false, error: 'Selecciona primero tu voz clonada en la pestaña de Voz.' };
            try {
              const esOmni = selectedVoiceId.startsWith('omnivoice:');
              const pulir = async (txt: string) => {
                let out = txt.trim();
                try {
                  const p = await window.electronAPI.pulirGuion({ guion: out });
                  if (p?.success && p.data?.trim()) out = p.data.trim();
                } catch { /* seguir con el texto original */ }
                if (esOmni) {
                  out = out.replace(/<break\b[^>]*\/?>/gi, ' ').replace(/\s{2,}/g, ' ').trim();
                }
                return out;
              };
              const ganchoLimpio = await pulir(gancho);
              const cierreLimpio = await pulir(cierreCritico);

              const rGancho = await window.electronAPI.generateVoice({
                text: ganchoLimpio,
                model: voiceModel,
                voiceId: selectedVoiceId,
                speed: voiceSpeed,
                stability: voiceStability,
              });
              if (!rGancho?.success || !rGancho.filePath) {
                return { ok: false, error: 'Error generando la voz del gancho: ' + (rGancho?.error || 'fallo TTS') };
              }

              const rCierre = await window.electronAPI.generateVoice({
                text: cierreLimpio,
                model: voiceModel,
                voiceId: selectedVoiceId,
                speed: voiceSpeed,
                stability: voiceStability,
              });
              if (!rCierre?.success || !rCierre.filePath) {
                return { ok: false, error: 'Error generando la voz del cierre crítico: ' + (rCierre?.error || 'fallo TTS') };
              }

              const ens = await window.electronAPI.momentosEnsamblarComentario({
                projectPath: proyecto,
                rutaGanchoAudio: rGancho.filePath,
                rutaClipVideo: clip.ruta,
                rutaCierreAudio: rCierre.filePath,
              });
              if (!ens?.success || !ens.rutaAudio) {
                return { ok: false, error: ens?.error || 'No se pudo ensamblar la pista maestra de audio.' };
              }

              const durG = Number(ens.durGancho) || 0;
              const durC = Number(ens.durClip) || Number(clip.duracion) || 60;
              const durTotal = Number(ens.durTotal) || (durG + durC + (Number(ens.durCierre) || 0));

              const desplazarSegs = (segs: any[], offset: number) =>
                (Array.isArray(segs) ? segs : []).map((s: any) => ({
                  ...s,
                  start: Math.round(((Number(s.start) || 0) + offset) * 1000) / 1000,
                  end: Math.round(((Number(s.end) || 0) + offset) * 1000) / 1000,
                  ...(Array.isArray(s.words)
                    ? {
                        words: s.words.map((w: any) => ({
                          ...w,
                          start: Math.round(((Number(w.start) || 0) + offset) * 1000) / 1000,
                          end: Math.round(((Number(w.end) || 0) + offset) * 1000) / 1000,
                        })),
                      }
                    : {}),
                }));

              const segsGancho = desplazarSegs(rGancho.newAudioSegments || [{ start: 0, end: durG, text: ganchoLimpio }], 0);
              // Dividir la transcripción del fragmento en bloques de ~3.5s para que Visuales/Stock/Motion tengan escenas temporizadas reales
              const segsClip: any[] = (() => {
                const txt = String(clip.transcripcion || '').replace(/\s+/g, ' ').trim();
                if (!txt) return [{ start: durG, end: Math.round((durG + durC) * 1000) / 1000, text: clip.titulo || clip.nombre }];
                const palabras = txt.split(' ').filter(Boolean);
                const nBloques = Math.max(1, Math.round(durC / 3.5));
                const porBloque = Math.max(1, Math.ceil(palabras.length / nBloques));
                const out: any[] = [];
                const paso = durC / nBloques;
                for (let b = 0; b < nBloques; b++) {
                  const trozo = palabras.slice(b * porBloque, (b + 1) * porBloque).join(' ').trim();
                  if (!trozo) continue;
                  out.push({
                    start: Math.round((durG + b * paso) * 1000) / 1000,
                    end: Math.round((durG + Math.min(durC, (b + 1) * paso)) * 1000) / 1000,
                    text: trozo,
                  });
                }
                return out;
              })();
              const segsCierre = desplazarSegs(
                rCierre.newAudioSegments || [{ start: 0, end: Number(ens.durCierre) || 30, text: cierreLimpio }],
                durG + durC,
              );
              const todosSegs = [...segsGancho, ...segsClip, ...segsCierre];

              const guionCompleto = `${ganchoLimpio}\n\n[FRAGMENTO: ${clip.titulo || clip.nombre}]\n\n${cierreLimpio}`;
              const vozObj = [...elevenLabsVoices, ...omniVoces].find((v: any) => v?.voice_id === selectedVoiceId);
              const nombreVoz = String(vozObj?.name || voiceSpeaker || 'Voz');
              const audioUrl = rutaAUrl(ens.rutaAudio);

              const nuevaVoz: GeneratedVoiceVersion = {
                id: `voice-critico-${Date.now()}`,
                timestamp: Date.now(),
                voiceId: selectedVoiceId,
                speaker: nombreVoz,
                model: voiceModel,
                speed: voiceSpeed,
                stability: voiceStability,
                text: guionCompleto,
                filePath: ens.rutaAudio,
                audioUrl,
                durationSeconds: durTotal,
              };

              const nuevoTimeline: TimelineClip[] = [
                {
                  id: `yt-frag-${Date.now()}`,
                  name: clip.titulo || clip.nombre,
                  startSeconds: durG,
                  durationSeconds: durC,
                  type: 'video',
                  category: 'original',
                  path: clip.ruta,
                  url: rutaAUrl(clip.ruta),
                  segmentStartOffset: 0,
                  text: clip.transcripcion || '',
                },
                {
                  id: `audio-critico-${Date.now()}`,
                  name: `Voz crítica + fragmento (${formatTimeMinutesSeconds(durTotal)})`,
                  startSeconds: 0,
                  durationSeconds: durTotal,
                  type: 'audio',
                  path: ens.rutaAudio,
                  url: audioUrl,
                },
              ];

              setAiScript(guionCompleto);
              setNewAudioSegments(todosSegs as any);
              const updatedVoices = [nuevaVoz, ...generatedVoices];
              setGeneratedVoices(updatedVoices);
              setTimelineVideoClips(nuevoTimeline);
              pushMilestone('Vídeo crítico montado (Gancho + Clip + Cierre)', {
                aiScript: guionCompleto,
                newAudioSegments: todosSegs as any,
                generatedVoices: updatedVoices,
                timelineVideoClips: nuevoTimeline,
              });
              setIsDirty(true);
              if (montarAutomatico) {
                // 1) Fragmento de YouTube [durG, durG + durC]: se mezcla con los sliders manuales actuales del usuario
                //    (Original = fragmento YouTube + Stock / IA / Visuales / Motion según sus sliders).
                // 2) Gancho [0, durG] y Cierre crítico [durG + durC, durTotal] (voz clonada): 0% vídeo original,
                //    respetando los porcentajes escritos por el usuario (o repartiendo sus otros sliders sin original).
                const textoResp = String(porcentajesRespuestaTexto || '').toLowerCase();
                const mDet = textoResp.match(/detective\s*(?:al|a|=|:)?\s*(\d{1,3})\s*%?/i) || textoResp.match(/(\d{1,3})\s*%?\s*(?:de\s+)?detective\b/i);
                if (mDet) {
                  const pctDet = Math.max(0, Math.min(100, Number(mDet[1])));
                  setGraphicsPercent(pctDet);
                }
                window.setTimeout(async () => {
                  try {
                    await handleSaveProjectDirectly();
                    await handleLocalMixBuildRef.current();
                    const fragIni = durG;
                    const fragFin = Math.round((durG + durC) * 1000) / 1000;
                    const actuales = timelineClipsRef.current;
                    // En el tramo de voz clonada (Gancho y Cierre), aseguramos que no se cuele vídeo original de YouTube:
                    // si algún clip del Gancho/Cierre quedó como 'original', lo sustituimos por un clip de stock/visual ya presente.
                    const respaldoNoOrig = actuales.find(
                      (c) => c.type === 'video' && c.category !== 'original' && c.category !== 'v2_overlay' && c.path,
                    );
                    const ajustados = actuales.map((c) => {
                      if (c.type !== 'video' || c.category !== 'original') return c;
                      const centro = c.startSeconds + c.durationSeconds / 2;
                      const dentroDelFragmento = centro >= fragIni && centro <= fragFin;
                      if (dentroDelFragmento) {
                        // Dentro del fragmento: usar el vídeo de YouTube recortado al offset relativo dentro del fragmento
                        const offRel = Math.max(0, Math.min(Math.max(0, durC - 0.5), c.startSeconds - fragIni));
                        return {
                          ...c,
                          path: clip.ruta,
                          url: rutaAUrl(clip.ruta),
                          segmentStartOffset: Math.round(offRel * 1000) / 1000,
                        };
                      }
                      // Fuera del fragmento (Gancho o Cierre con voz clonada): 0% vídeo original
                      if (respaldoNoOrig) {
                        return {
                          ...c,
                          category: respaldoNoOrig.category,
                          name: respaldoNoOrig.name,
                          path: respaldoNoOrig.path,
                          url: respaldoNoOrig.url,
                          segmentStartOffset: 0,
                        };
                      }
                      return c;
                    });
                    setTimelineVideoClips(ajustados);
                    pushMilestone('Montaje crítico completado (YouTube con sliders + respuesta sin original)', {
                      timelineVideoClips: ajustados,
                    });
                    setIsDirty(true);
                  } catch { /* el usuario ve el error del montaje si ocurre */ }
                }, 250);
              }
              return {
                ok: true,
                mensaje: montarAutomatico
                  ? `Listo: Fragmento de YouTube (${durC.toFixed(1)}s) con tus sliders manuales + Gancho (${durG.toFixed(1)}s) y Cierre (${(Number(ens.durCierre) || 0).toFixed(1)}s) sin vídeo original. Montaje lanzado.`
                  : `Listo: Gancho (${durG.toFixed(1)}s) + Fragmento (${durC.toFixed(1)}s) + Cierre crítico (${(Number(ens.durCierre) || 0).toFixed(1)}s) montados en el timeline.`,
              };
            } catch (e: any) {
              return { ok: false, error: String(e?.message || e || 'Error montando el vídeo crítico.') };
            }
          }}
          onUndo={handleUndo}
          canUndo={milestoneIndex > 0}
          onClose={() => setShowEditorIAPanel(false)}
        />
      )}
      {showVisualsStatus && (
        <VisualsStatusPanel
          readiness={visualsReadiness}
          loading={visualsReadinessLoading}
          error={visualsReadinessError}
          onRefresh={() => void refreshVisualsReadiness()}
          onClose={() => setShowVisualsStatus(false)}
        />
      )}
      {showVisualsStudio && (
        <VisualsStudioPanel
          readiness={visualsReadiness}
          readinessLoading={visualsReadinessLoading}
          readinessError={visualsReadinessError}
          sourceProjectName={activeProjectName}
          hasSourceProject={!!activeProjectPath}
          segmentCount={(newAudioSegments?.length || transcriptSegments.length)}
          aspectRatio={aspectRatio}
          providerId={directorProviderId}
          modelId={directorModelId}
          demoState={visualsDemoState}
          demoResult={visualsDemoResult}
          automaticResult={visualsAutomaticResult}
          progress={visualsProgress}
          busy={visualsBusy}
          accountBusy={visualsAccountBusy}
          error={visualsStudioError}
          toFileUrl={rutaAUrl}
          onRefresh={() => void refreshVisualsReadiness()}
          onRunAutomatic={() => void handleRunVisualsAutomatic()}
          onRunDemo={() => void handleRunVisualsDemo()}
          onReloadDemo={() => void reloadVisualsDemo()}
          onConnectChatGPT={() => void handleConnectVisualsChatGPT()}
          onEditText={handleEditVisualsDemoText}
          onClose={() => setShowVisualsStudio(false)}
        />
      )}
    </div>
  )
}

const root = ReactDOM.createRoot(document.getElementById('root')!)
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
