import type { BuildSummary } from '../shared/build-plan';
import type { DirectorAuthState, DirectorModelOption, DirectorProviderId } from '../shared/director-provider';
import type { VisualsAutomaticResult, VisualsDemoResult, VisualsProgress, VisualsReadiness } from '../shared/visuals';
import type { EstadoPublicar } from '../shared/publicar';

/** Lo que devuelven los cuatro canales de Publicar. Sin tokens, por diseño. */
export interface RespuestaPublicar {
  success: boolean;
  estado?: EstadoPublicar;
  error?: string;
  codigo?: string;
  /** true cuando Facebook rechazó el token y hay que pegar uno nuevo. */
  reconectar?: boolean;
}

/** Un archivo elegido: su ruta y su tamaño. Los bytes se leen en el proceso principal. */
export interface ArchivoElegido {
  ruta: string;
  nombre: string;
  bytes: number;
}

/** Lo que devuelve el diálogo. Siempre una lista, aunque el usuario elija uno solo. */
export interface ArchivosElegidos {
  success: boolean;
  cancelado?: boolean;
  archivos?: ArchivoElegido[];
  /** Cuántos quedaron fuera por pasarse del tope de la tanda. */
  sobrantes?: number;
  error?: string;
  codigo?: string;
}

/** Lo que devuelve publicar o programar una imagen o un vídeo. */
export interface RespuestaPublicacion {
  success: boolean;
  resultado?: { idMedio: string | null; idPost: string | null; programadaPara: number | null };
  error?: string;
  codigo?: string;
  reconectar?: boolean;
}

/** Una pieza de Tendencias marcada como lista para subir, con su texto ya armado. */
export interface PiezaLista {
  clave: string;
  titular: string;
  texto: string;
  fichero: string;
  dia: string;
  fuente: string | null;
}

/** Una publicación que Facebook tiene guardada esperando su hora. */
export interface Programada {
  id: string;
  texto: string;
  /** Unix en segundos. */
  cuando: number;
  miniatura: string | null;
  pagina?: string;
  idPagina?: string;
}

/** Cuántas piezas de Tendencias hay en cada estado. Explica una lista vacía. */
export interface ResumenDeTendencias {
  aprobada: number;
  rechazada: number;
  subida: number;
  revisar: number;
}

/** Un archivo tal y como se guarda en la cola, para recuperarlo al volver a abrir. */
export interface ArchivoGuardado {
  ruta: string;
  nombre: string;
  bytes: number;
  texto?: string;
  clave?: string;
  titulo?: string;
}

/** La cola guardada en disco: lo que ibas a publicar y cómo lo ibas a repartir. */
export interface ColaGuardada {
  version: 1;
  imagenes: ArchivoGuardado[];
  videos: ArchivoGuardado[];
  textoImagen: string;
  destino: string | null;
  cuandoImagen: 'ahora' | 'programar';
  cuandoVideo: 'ahora' | 'programar';
  fechaImagen: string;
  horaImagen: string;
  fechaVideo: string;
  horaVideo: string;
  cadaMinutos: number;
  titulosAuto: boolean;
  guardadaEn: string;
}

/** Avance de la subida de un vídeo, bloque a bloque. */
export interface ProgresoSubida {
  enviados: number;
  total: number;
  bloque: number;
}

export interface IElectronAPI {
  rutaDeFichero: (f: File) => string;
  onMainMessage: (callback: (message: string) => void) => () => void;
  startTranscription: (filePath: string) => void;
  onTranscriptionUpdate: (callback: (event: any, data: any) => void) => () => void;
  rewriteTranscript: (payload: string | { text: string; minutos?: number; ganchoOriginal?: string; yaCorregida?: boolean }) => Promise<{ success: boolean; data?: string; error?: string }>;
  generateVoice: (params: { text: string; model: string; voiceId: string; speed: number; stability: number }) => Promise<{ success: boolean; filePath?: string; audioUrl?: string; durationSeconds?: number; newAudioSegments?: any[]; error?: string }>;
  generateMinimaxVideo: (params: { prompt: string }) => Promise<{ success: boolean; filePath?: string; durationSeconds?: number; thumbnailUrl?: string; name?: string; error?: string }>;
  loadBankClips: (params: { category: string }) => Promise<{ success: boolean; clips?: any[]; error?: string }>;
  generateTimelineAssets: (params: { projectPath: string; requestId: number; mode: 'new' | 'continue' | 'plan-only' | 'scene-only'; expectedPlanId: string | null; expectedPlanRevision?: number; targetSceneId?: string; scriptText: string; weights: number[]; aspectRatio: string; audioPath: string; audioDuration: number; audioStartSeconds: number; originalAudio: boolean; transcriptSegments?: any[]; videoPath?: string; iaStyle?: 'cartoon' | 'bw' | 'normal'; graphicsPercent?: number; newAudioSegments?: any[]; director?: { providerId: string; modelId: string; profileId: string | null } }) => Promise<{ success: boolean; planOnly?: boolean; sceneOnly?: boolean; clips?: any[]; summary?: BuildSummary; error?: string; code?: string }>;
  getBuildState: (params: { projectPath: string }) => Promise<{ success: boolean; summary?: BuildSummary | null; error?: string }>;
  cancelBuild: (params: { projectPath: string }) => Promise<{ success: boolean; error?: string }>;
  getStockReviewPreview: (params: { projectPath: string; planId: string; revision: number; sceneId: string; sampleId: string }) => Promise<{ success: boolean; dataUrl?: string; error?: string }>;
  getStockReviewPlaybackPreview: (params: { projectPath: string; planId: string; revision: number; sceneId: string }) => Promise<{ success: boolean; dataUrl?: string; error?: string }>;
  resolveStockReview: (params: { projectPath: string; planId: string; revision: number; sceneId: string; candidateId: string; intervalId: string; cropId: string }) => Promise<{ success: boolean; summary?: BuildSummary; error?: string }>;
  reformulateStockSearch: (params: { projectPath: string; planId: string; revision: number; sceneId: string; queries: string[] }) => Promise<{ success: boolean; summary?: BuildSummary; error?: string }>;
  getDirectorState: () => Promise<{ success: boolean; state?: DirectorAuthState; deepseekConfigured?: boolean; error?: string }>;
  getVisualsReadiness: () => Promise<{ success: boolean; readiness?: VisualsReadiness; error?: string }>;
  buildLocalMix: (params: { projectPath: string; mix: import('../shared/local-mix').SourceMix }) => Promise<{ success: boolean; plan?: any; clips?: any[]; manifestPath?: string; error?: string }>;
  /** El pase de stock por separado, para poder lanzarlo a la vez que los visuales. */
  prepareStock: (params: { projectPath: string; mix: import('../shared/local-mix').SourceMix }) => Promise<{ success: boolean; clips?: any[]; pendientes?: any[]; omitido?: string | null; durationMs?: number; error?: string }>;
  prepareMotion: (params: { projectPath: string; mix: import('../shared/local-mix').SourceMix; buscar?: boolean; actaDir?: string }) => Promise<{ success: boolean; clips?: import('../main/visuals/motion').ClipDeMotion[]; omitido?: string | null; durationMs?: number; error?: string }>;
  abandonStockWait: (params: { projectPath: string }) => Promise<{ success: boolean; error?: string }>;
  runVisualsDemo: () => Promise<VisualsDemoResult>;
  getVisualsDemoState: () => Promise<{ success: boolean; data?: any; error?: string }>;
  editVisualsDemoText: (params: { sceneId: string; text: string }) => Promise<{ success: boolean; sceneId?: string; title?: string[]; clipPath?: string; renderMs?: number; otherClipsUnchanged?: boolean; error?: string; code?: string }>;
  runVisualsAutomatic: (params: { providerId: DirectorProviderId; modelId: string; soloConsultas?: boolean }) => Promise<VisualsAutomaticResult>;
  onVisualsProgress: (callback: (progress: VisualsProgress) => void) => () => void;
  connectDirectorAccount: (profileId?: string) => Promise<{ success: boolean; state?: DirectorAuthState; code?: string; error?: string }>;
  cancelDirectorLogin: () => Promise<{ success: boolean; error?: string }>;
  selectDirectorAccount: (profileId: string) => Promise<{ success: boolean; state?: DirectorAuthState; error?: string }>;
  getDirectorModels: (profileId?: string) => Promise<{ success: boolean; models?: DirectorModelOption[]; code?: string; error?: string }>;
  disconnectDirectorAccount: (profileId?: string) => Promise<{ success: boolean; state?: DirectorAuthState; revocationConfirmed?: boolean; error?: string }>;
  generatePerfectSync: (params: { videoPath: string; transcriptSegments: any[]; syncWeights: number[]; aspectRatio?: string; audioPath?: string; iaStyle?: 'cartoon' | 'bw' | 'normal'; activeProjectPath?: string }) => Promise<{ success: boolean; v1Clip?: any; v2Clips?: any[]; audioClip?: any; error?: string }>;
  /** rutas es POSICIONAL: rutas[i] es null si ese grafico falto. Los huecos no desplazan. */
  renderGraphicsBatch: (params: { graficos: { graphicData: any; duracion?: number }[]; aspectRatio?: string; resolution?: string; fps?: number; modo?: 'overlay' | 'pantalla' }) => Promise<{ success: boolean; rutas?: (string | null)[]; total?: number; renderizados?: number; aciertos?: number; fallos?: number; sinIntentar?: number; cancelado?: boolean; motivo?: string; error?: string }>;
  onGenerationProgress: (callback: (event: any, data: any) => void) => () => void;
  onExportProgress: (callback: (event: any, data: { step: string; current: number; total: number; message: string }) => void) => () => void;
  cutVideoClips: (params: { videoPath: string; timestamps?: number[]; aspectRatio?: string }) => Promise<{ success: boolean; clips?: any[]; error?: string }>;
  saveProjectState: (state: any) => Promise<{ success: boolean; error?: string }>;
  loadProjectState: () => Promise<{ success: boolean; data?: any; error?: string }>;
  saveProjectAs: (state: any) => Promise<{ success: boolean; error?: string }>;
  openProject: () => Promise<{ success: boolean; data?: any; projectPath?: string; error?: string }>;
  onSaveBeforeClose: (callback: () => void) => () => void;
  readyToClose: () => void;
  deleteBankClip: (params: { category: string; file: string }) => Promise<{ success: boolean; error?: string }>;
  exportVideo: (params: { projectPath?: string; clips: any[]; aspectRatio: string; resolution?: string; format?: string; quality?: string; assignedTransitions?: Record<string, string>; transitionDuration?: number; ajustesVideo?: { crop?: { left: number; top: number; right: number; bottom: number } | null; zoom?: number; panXFrac?: number; panYFrac?: number; isMirrored?: boolean; background?: 'blur' | 'black' } }) => Promise<{ success: boolean; filePath?: string; error?: string }>;
  pulirGuion: (params: { guion: string }) => Promise<{ success: boolean; data?: string; error?: string; resumen?: { parrafosAntes: number; parrafosDespues: number; comasAntes: number; comasDespues: number; caracteresAntes: number; caracteresDespues: number } }>;
  avisosDelGuion: (params: { guion: string; transcripcion?: string; minutos?: number | null }) => Promise<{ success: boolean; hayAlgoGrave: boolean; avisos: Array<{ clave: string; texto: string; nivel: 'grave' | 'aviso' }> }>;
  corregirTranscripcion: (params: { segmentos: Array<{ start?: number; end?: number; text?: string }> }) => Promise<{ success: boolean; error?: string; aplicada?: boolean; motivo?: string; texto?: string; segmentos?: Array<{ start?: number; end?: number; text?: string }>; cambios?: number }>;
  descargarVideo: (params: { url: string; carpeta: 'ideas' | 'intros' }) => Promise<{ success: boolean; filePath?: string; carpeta?: string; error?: string }>;
  listarDescargas: (params: { carpeta: 'ideas' | 'intros' }) => Promise<{ success: boolean; error?: string; items: Array<{ nombre: string; ruta: string; dia: string; bytes: number }> }>;
  abrirCarpetaDescargas: (params: { carpeta: 'ideas' | 'intros' }) => Promise<{ success: boolean; ruta: string }>;
  tendenciasListar: () => Promise<{ success: boolean; error?: string; raiz: string; dias: Array<{ dia: string; n: number }>; piezas: any[]; votos: Record<string, { estado: string; motivo: string | null; hora: string }> }>;
  tendenciasVotar: (params: { clave: string; estado: string; motivo?: string | null }) => Promise<{ success: boolean; error?: string; votos?: Record<string, { estado: string; motivo: string | null; hora: string }> }>;
  tendenciasMostrar: (params: { fichero: string }) => Promise<{ success: boolean; error?: string }>;
  tendenciasCopiar: (params: { texto: string }) => Promise<{ success: boolean }>;
  tendenciasIdeas: () => Promise<{ success: boolean; error?: string; ideas?: any[]; angulos?: Record<string, any> }>;
  tendenciasCategorias: () => Promise<{ success: boolean; error?: string; categorias?: Record<string, string> }>;
  tendenciasClasificar: (params: { piezas: Array<{ clave: string; gancho: string; resto: string }> }) => Promise<{ success: boolean; error?: string; categorias?: Record<string, string> }>;
  tendenciasAngulo: (params: { clave: string; titulo: string; texto: string; medios: number }) => Promise<{ success: boolean; error?: string; angulo?: { angulo: string; gancho: string; resto: string; porque: string } }>;
  tendenciasHacerImagen: (params: { eventoId: number; gancho: string; resto: string }) => Promise<{ success: boolean; error?: string; piezaId?: number; salida?: string }>;
  replicaAnalizar: (params: { dataUrl: string }) => Promise<{ success: boolean; error?: string; analisis?: any }>;
  replicaFotos: (params: { casilla: any; referencia: string }) => Promise<{ success: boolean; error?: string; fotos?: any[] }>;
  replicaGuardar: (params: { id?: string; variante: string; jpgDataUrl: string; meta: any }) => Promise<{ success: boolean; error?: string; id?: string; fichero?: string }>;
  replicaListar: () => Promise<{ success: boolean; error?: string; replicas?: any[] }>;
  replicaMostrar: (params: { fichero: string }) => Promise<{ success: boolean; error?: string }>;
  youtubeTendencias: (params: { region?: string }) => Promise<{ success: boolean; error?: string; code?: string; videos?: any[] }>;
  onDescargaProgreso: (cb: (p: { fase: 'preparando' | 'descargando' | 'listo' | 'error'; porcentaje?: number; detalle?: string }) => void) => () => void;
  getElevenLabsVoices: () => Promise<{ success: boolean; voices?: any[]; error?: string }>;
  listProjects: () => Promise<{ success: boolean; projects?: any[]; error?: string }>;
  createProject: (params: { name: string }) => Promise<{ success: boolean; data?: any; projectPath?: string; error?: string }>;
  loadProject: (params: { projectPath: string }) => Promise<{ success: boolean; data?: any; projectPath?: string; error?: string }>;
  closeProject: () => Promise<{ success: boolean; error?: string }>;
  extractMasterAudio: (params: { videoPath: string }) => Promise<{ success: boolean; path?: string; url?: string; durationSeconds?: number; error?: string }>;
  deleteProject: (params: { projectPath: string }) => Promise<{ success: boolean; error?: string }>;
  deleteAllProjects: () => Promise<{ success: boolean; error?: string }>;
  clearGlobalStockCache: () => Promise<{ success: boolean; error?: string }>;
  readFileAsBlob: (params: { filePath: string }) => Promise<{ success: boolean; buffer?: Uint8Array; error?: string }>;
  generateThumbnail: (videoPath: string) => Promise<{ success: boolean; thumbnail?: string; error?: string }>;
  regenerateGraphics: (params: { scriptText: string; clips: any[]; graphicsPercent: number; totalPhrases?: number; audioSegments?: any[]; audioPath?: string }) => Promise<{ success: boolean; clips?: any[]; error?: string }>;
  publicarEstado: () => Promise<RespuestaPublicar>;
  publicarConectar: (params: { userToken: string }) => Promise<RespuestaPublicar>;
  publicarActiva: (params: { idPagina: string }) => Promise<RespuestaPublicar>;
  publicarDesconectar: () => Promise<RespuestaPublicar>;
  publicarElegirImagen: () => Promise<ArchivosElegidos>;
  publicarImagen: (params: { idPagina: string; ruta: string; mensaje?: string; programarParaMs?: number | null; clave?: string }) => Promise<RespuestaPublicacion>;
  publicarPiezasListas: () => Promise<{ success: boolean; piezas?: PiezaLista[]; resumen?: ResumenDeTendencias; error?: string; codigo?: string }>;
  publicarProgramadas: () => Promise<{ success: boolean; programadas?: Programada[]; fallos?: string[]; error?: string; codigo?: string }>;
  publicarCancelar: (params: { idPagina: string; idPost: string }) => Promise<{ success: boolean; error?: string; codigo?: string }>;
  publicarColaLeer: () => Promise<{ success: boolean; cola?: ColaGuardada | null; faltan?: number; error?: string; codigo?: string }>;
  publicarColaGuardar: (params: { cola: ColaGuardada }) => Promise<{ success: boolean; error?: string; codigo?: string }>;
  publicarElegirVideo: () => Promise<ArchivosElegidos>;
  publicarTituloDelVideo: (params: { ruta: string }) => Promise<{ success: boolean; titulo?: string; error?: string; codigo?: string }>;
  publicarMiniaturaVideo: (params: { ruta: string }) => Promise<{ success: boolean; miniatura?: string; error?: string; codigo?: string }>;
  publicarVideo: (params: { idPagina: string; ruta: string; titulo?: string; descripcion?: string; programarParaMs?: number | null }) => Promise<RespuestaPublicacion>;
  onPublicarProgreso: (callback: (progreso: ProgresoSubida) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI: IElectronAPI;
  }
}
