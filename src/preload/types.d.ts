import type { BuildSummary } from '../shared/build-plan';
import type { DirectorAuthState, DirectorModelOption, DirectorProviderId } from '../shared/director-provider';
import type { VisualsAutomaticResult, VisualsDemoResult, VisualsProgress, VisualsReadiness } from '../shared/visuals';
import type { EstadoPublicar, EstadoYoutube } from '../shared/publicar';

/** Lo que devuelven los cuatro canales de Publicar. Sin tokens, por diseño. */
export interface RespuestaPublicar {
  success: boolean;
  estado?: EstadoPublicar;
  error?: string;
  codigo?: string;
  /** true cuando Facebook rechazó el token y hay que pegar uno nuevo. */
  reconectar?: boolean;
}

/** Lo que devuelven los canales de YouTube. Sin el secreto de la app ni permisos, por diseño. */
export interface RespuestaYoutube {
  success: boolean;
  estado?: EstadoYoutube;
  error?: string;
  codigo?: string;
  /** true cuando Google rechazó el permiso y hay que volver a conectar el canal. */
  reconectar?: boolean;
}

/** Lo que devuelve subir o programar un vídeo en YouTube. */
export interface RespuestaVideoYoutube {
  success: boolean;
  resultado?: { idVideo: string | null; programadaPara: number | null };
  error?: string;
  codigo?: string;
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
  rewriteTranscript: (payload: string | { text: string; minutos?: number; ganchoOriginal?: string; yaCorregida?: boolean; idEstilo?: string; dosier?: import('../shared/estilos-tipos').Dosier; esIdea?: boolean; planLegal?: import('../shared/plan-legal-tipos').EstadoPlanLegal; versionLegal?: number; vozClonada?: boolean; videosCortos?: { orden: import('../shared/videos-cortos').OrdenCortos; segundosOriginal?: number } }) => Promise<{ success: boolean; data?: string; error?: string; revisionLegal?: { fallos: string[]; fallosFinales: string[]; hechos: number; arreglos: number; avisos: string[] } }>;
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
  /** Antigravity: ¿está el programa agy? Con `probar`, una pregunta de una palabra con el modelo elegido. */
  antigravityComprobar: (params?: { probar?: boolean; modelo?: string }) => Promise<{ success: boolean; encontrado?: boolean;
    binario?: string; version?: string; probado?: boolean; ok?: boolean; ms?: number; motivo?: string; error?: string }>;
  /** NVIDIA NIM API: comprueba si está NVIDIA_API_KEY y, con `probar`, mide cuántos segundos tarda el modelo elegido. */
  nvidiaComprobar: (params?: { probar?: boolean; modelo?: string }) => Promise<{ success: boolean; configurado?: boolean;
    probado?: boolean; ok?: boolean; ms?: number; motivo?: string; error?: string }>;
  getVisualsReadiness: () => Promise<{ success: boolean; readiness?: VisualsReadiness; error?: string }>;
  pegatinasPreparar: (params: { projectPath: string }) => Promise<{ success: boolean; error?: string; motivo?: string; manifiesto?: import('../main/visuals/pegatinas').ManifiestoPegatinas }>;
  pegatinasLeer: (params: { projectPath: string }) => Promise<{ success: boolean; error?: string; manifiesto?: import('../main/visuals/pegatinas').ManifiestoPegatinas | null }>;
  detectiveCrear: (params: { projectPath: string; vozPath: string; segmentos: any[]; guion: string; vertical?: boolean }) => Promise<{ success: boolean; error?: string; resultado?: import('../main/visuals/detective').ResultadoDetective }>;
  detectiveCancelar: () => Promise<{ success: boolean; error?: string }>;
  onDetectiveProgreso: (callback: (mensaje: string) => void) => () => void;
  pegatinasActivar: (params: { projectPath: string; activo: boolean }) => Promise<{ success: boolean; error?: string; manifiesto?: import('../main/visuals/pegatinas').ManifiestoPegatinas | null }>;
  onPegatinasProgreso: (callback: (mensaje: string) => void) => () => void;
  stockDetectivePreparar: (params: { projectPath: string; actaDir?: string }) => Promise<{ success: boolean; error?: string; motivo?: string; capas?: import('../shared/stock-detective').CapaStockDetective[]; credito?: string }>;
  onStockDetectiveProgreso: (callback: (mensaje: string) => void) => () => void;
  detectiveGraficosPreparar: (params: { projectPath: string; pct: number; instrucciones?: string; director?: 'claude' | 'reglas' }) => Promise<{ success: boolean; error?: string; motivo?: string; manifiesto?: import('../main/visuals/detective-graficos').ManifiestoDetectiveGraficos; catalogo?: import('../main/visuals/detective-graficos').PiezaCatalogoDetective[] }>;
  detectiveGraficosLeer: (params: { projectPath: string }) => Promise<{ success: boolean; error?: string; manifiesto?: import('../main/visuals/detective-graficos').ManifiestoDetectiveGraficos | null; catalogo?: import('../main/visuals/detective-graficos').PiezaCatalogoDetective[] }>;
  detectiveGraficosRedibujar: (params: { projectPath: string; manifiesto?: import('../main/visuals/detective-graficos').ManifiestoDetectiveGraficos; soloIds?: string[] }) => Promise<{ success: boolean; error?: string; motivo?: string; manifiesto?: import('../main/visuals/detective-graficos').ManifiestoDetectiveGraficos }>;
  detectiveGraficosInstruir: (params: { projectPath: string; instrucciones: string; manifiesto?: import('../main/visuals/detective-graficos').ManifiestoDetectiveGraficos }) => Promise<{ success: boolean; error?: string; motivo?: string; manifiesto?: import('../main/visuals/detective-graficos').ManifiestoDetectiveGraficos }>;
  detectiveGraficosAgregar: (params: { projectPath: string; instrucciones: string; pct?: number; manifiesto?: import('../main/visuals/detective-graficos').ManifiestoDetectiveGraficos }) => Promise<{ success: boolean; error?: string; motivo?: string; manifiesto?: import('../main/visuals/detective-graficos').ManifiestoDetectiveGraficos }>;
  detectiveGraficosGuardarEnProyecto: (params: { projectPath: string; versionId?: string; clips: any[] }) => Promise<{ success: boolean; error?: string }>;
  onDetectiveGraficosProgreso: (callback: (mensaje: string) => void) => () => void;
  editorIaEjecutar: (params: import('../main/editor-ia').SolicitudEditorIA) => Promise<import('../main/editor-ia').ResultadoEditorIA>;
  editorIaElegirArchivos: (params?: { projectPath?: string; vertical?: boolean }) => Promise<{ success: boolean; archivos: import('../main/editor-ia').AdjuntoEditorIA[]; error?: string }>;
  editorIaInspeccionarArchivos: (params: { rutas: string[]; projectPath?: string; vertical?: boolean }) => Promise<{ success: boolean; archivos: import('../main/editor-ia').AdjuntoEditorIA[]; error?: string }>;
  imagenesIaPreparar: (params: { projectPath: string; pct: number; clips?: any[]; vertical?: boolean; proveedor?: string; modelo?: string }) => Promise<{ success: boolean; motivo?: string; generadas: import('../main/visuals/imagenes-ia').ImagenIaGenerada[]; error?: string }>;
  onImagenesIaProgreso: (callback: (mensaje: string) => void) => () => void;
  sonidosPrepararPreview: (params: { projectPath: string; clips: any[]; assignedTransitions?: Record<string, string> | null; conMusica?: boolean }) => Promise<{ success: boolean; rutaPreview?: string; cantidad?: number; cama?: string; motivo?: string; error?: string }>;
  sonidosAplicarCambios: (params: { projectPath: string; cambios: import('../main/sonidos-export').CambioSonidoPersonalizado; clips: any[]; assignedTransitions?: Record<string, string> | null; conMusica?: boolean }) => Promise<{ success: boolean; rutaPreview?: string; cantidad?: number; cama?: string; motivo?: string; error?: string }>;
  vozParchearTramo: (params: import('../main/parche-voz').SolicitudParcheVoz) => Promise<import('../main/parche-voz').ResultadoParcheVoz>;
  momentosAnalizar: (params: { url: string; minSegundos?: number; maxSegundos?: number; cantidad?: number; proveedor?: string; modelo?: string }) => Promise<import('../main/momentos-clave').ResultadoAnalisisMomentos>;
  momentosDescargar: (params: { url: string; inicio: number; fin: number; titulo?: string; motivo?: string; transcripcion?: string; verificar?: string[] }) => Promise<import('../main/momentos-clave').ResultadoDescargaMomento>;
  momentosListar: () => Promise<{ success: boolean; items: import('../main/momentos-clave').MomentoDescargado[]; error?: string }>;
  momentosGenerarGuionCritico: (params: { titulo: string; transcripcion: string; duracionFragmento: number; instruccionUsuario?: string; investigar?: boolean; proveedor?: string; modelo?: string }) => Promise<import('../main/momentos-clave').ResultadoGuionCritico>;
  momentosEnsamblarComentario: (params: { projectPath: string; rutaGanchoAudio: string; rutaClipVideo: string; rutaCierreAudio: string; espejo?: boolean }) => Promise<import('../main/momentos-clave').ResultadoEnsambladoComentario>;
  momentosEditarClip: (params: Omit<import('../main/momentos-clave').OpcionesEditarClipMomento, 'userData'>) => Promise<import('../main/momentos-clave').ResultadoDescargaMomento>;
  momentosElegirLocal: () => Promise<{ success: boolean; canceled?: boolean; ruta?: string; error?: string }>;
  momentosImportarCorto: (params: { url?: string; rutaLocal?: string; usarWhisper?: boolean; recortarRelleno?: boolean }) => Promise<import('../main/momentos-clave').ResultadoDescargaMomento>;
  onMomentosProgreso: (callback: (mensaje: string) => void) => () => void;
  buildLocalMix: (params: { projectPath: string; mix: import('../shared/local-mix').SourceMix; cierre?: string }) => Promise<{ success: boolean; plan?: any; clips?: any[]; manifestPath?: string; error?: string }>;
  /** Seguir tras un apagón: el estado de «Crear con IA» en `crear-ia.json` del proyecto. */
  crearIaGuardar: (params: { projectPath: string; estado: any }) => Promise<{ success: boolean; error?: string }>;
  crearIaLeer: (params: { projectPath: string }) => Promise<{ success: boolean; estado?: any | null; error?: string }>;
  crearIaCerrar: (params: { projectPath: string; como: 'descartado' | 'listo' }) => Promise<{ success: boolean; error?: string }>;
  /** El último montaje, si se cortó a medias (`plan.json` en `rendering` y nadie trabajando). */
  montajeCortado: (params: { projectPath: string }) => Promise<{ success: boolean; cortado?: { id: string; createdAt: string } | null; error?: string }>;
  montajeCortadoDescartar: (params: { projectPath: string; id: string }) => Promise<{ success: boolean; error?: string }>;
  /** Otra ventana de Cipher, con su propio proyecto; como mucho tres. */
  abrirVentana: () => Promise<{ success: boolean; error?: string }>;
  /** Esta ventana empieza (`true`) o acaba (`false`) un vídeo: para avisar antes de cerrarla. */
  marcarTrabajo: (enMarcha: boolean) => Promise<{ success: boolean }>;
  /** La tira de ventanas: todas las ventanas de Cipher abiertas y cuál es esta. */
  ventanasLista: () => Promise<import('../shared/titulo-ventana').EstadoVentanas>;
  /** Trae delante otra ventana de Cipher (al pulsarla en la tira). */
  enfocarVentana: (id: number) => Promise<{ success: boolean; error?: string }>;
  onVentanasCambiaron: (cb: (estado: import('../shared/titulo-ventana').EstadoVentanas) => void) => () => void;
  /** El pase de stock por separado, para poder lanzarlo a la vez que los visuales. */
  prepareStock: (params: { projectPath: string; mix: import('../shared/local-mix').SourceMix }) => Promise<{ success: boolean; clips?: any[]; pendientes?: any[]; omitido?: string | null; durationMs?: number; error?: string }>;
  prepareMotion: (params: { projectPath: string; mix: import('../shared/local-mix').SourceMix; buscar?: boolean; actaDir?: string; motionEstilo?: 'objetos' | 'mapa' | 'auto' | 'detective' }) => Promise<{ success: boolean; clips?: import('../main/visuals/motion').ClipDeMotion[]; omitido?: string | null; durationMs?: number; error?: string }>;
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
  exportVideo: (params: { projectPath?: string; clips: any[]; aspectRatio: string; resolution?: string; format?: string; quality?: string; assignedTransitions?: Record<string, string>; transitionDuration?: number; ajustesVideo?: { crop?: { left: number; top: number; right: number; bottom: number } | null; zoom?: number; panXFrac?: number; panYFrac?: number; isMirrored?: boolean; background?: 'blur' | 'black' }; pantallaDividida?: { activo: boolean; rutaYoutube?: string; tituloArriba?: string; subtituloArriba?: string; inicioYoutube?: number; finYoutube?: number; espejo?: boolean }; subtitulos?: import('../shared/subtitulos-estilo').ConfigSubtitulos; segmentosVoz?: import('../shared/subtitulos-estilo').SegmentoTranscrito[]; segmentosOriginal?: import('../shared/subtitulos-estilo').SegmentoTranscrito[]; musica?: import('../shared/musica').PistaMusica | null; capas?: import('../shared/capas').Capa[]; sonidos?: boolean }) => Promise<{ success: boolean; filePath?: string; error?: string }>;
  pulirGuion: (params: { guion: string }) => Promise<{ success: boolean; data?: string; error?: string; resumen?: { parrafosAntes: number; parrafosDespues: number; comasAntes: number; comasDespues: number; caracteresAntes: number; caracteresDespues: number } }>;
  avisosDelGuion: (params: { guion: string; transcripcion?: string; minutos?: number | null; vozClonada?: boolean }) => Promise<{ success: boolean; hayAlgoGrave: boolean; avisos: Array<{ clave: string; texto: string; nivel: 'grave' | 'aviso' }> }>;
  corregirTranscripcion: (params: { segmentos: Array<{ start?: number; end?: number; text?: string }> }) => Promise<{ success: boolean; error?: string; aplicada?: boolean; motivo?: string; texto?: string; segmentos?: Array<{ start?: number; end?: number; text?: string }>; cambios?: number }>;
  descargarVideo: (params: { url: string; carpeta: 'ideas' | 'intros' }) => Promise<{ success: boolean; filePath?: string; carpeta?: string; error?: string }>;
  listarDescargas: (params: { carpeta: 'ideas' | 'intros' }) => Promise<{ success: boolean; error?: string; items: Array<{ nombre: string; ruta: string; dia: string; bytes: number }> }>;
  abrirCarpetaDescargas: (params: { carpeta: 'ideas' | 'intros' }) => Promise<{ success: boolean; ruta: string }>;
  estilosListar: () => Promise<{ success: boolean; estilos: Array<import('../shared/estilos-tipos').ResumenEstilo> }>;
  estilosLeer: (params: { id: string }) => Promise<{ success: boolean; error?: string; estilo?: import('../shared/estilos-tipos').Estilo }>;
  estilosActualizar: (params: { id: string; cambios: { nombre?: string; ficha?: import('../shared/estilos-tipos').CambiosFicha } }) => Promise<{ success: boolean; error?: string; estilo?: import('../shared/estilos-tipos').Estilo }>;
  estilosBorrar: (params: { id: string }) => Promise<{ success: boolean }>;
  estilosVideos: (params: { texto: string }) => Promise<{ success: boolean; error?: string; canal?: string; videos?: import('../shared/estilos-tipos').VideoElegible[] }>;
  estilosCrear: (params: { nombre: string; canal?: string; videos: import('../shared/estilos-tipos').VideoFuente[] }) => Promise<{ success: boolean; error?: string; cancelado?: boolean; estilo?: import('../shared/estilos-tipos').Estilo }>;
  estilosCancelar: () => Promise<{ success: boolean }>;
  estilosElegirCarpeta: () => Promise<{ success: boolean; cancelado?: boolean; error?: string; carpeta?: string; archivos?: Array<import('../shared/estilos-tipos').ArchivoCarpeta> }>;
  estilosTranscribir: (params: { archivos: string[] }) => Promise<{ success: boolean; error?: string; cancelado?: boolean; lote?: import('../shared/estilos-tipos').Lote }>;
  estilosLotes: () => Promise<{ success: boolean; lotes: Array<import('../shared/estilos-tipos').ResumenLote> }>;
  estilosLote: (params: { id: string }) => Promise<{ success: boolean; error?: string; lote?: import('../shared/estilos-tipos').Lote }>;
  estilosLoteCorregir: (params: { id: string; cambios: Array<{ ruta: string; texto?: string; descartado?: boolean }> }) => Promise<{ success: boolean; error?: string; lote?: import('../shared/estilos-tipos').Lote }>;
  estilosLoteBorrar: (params: { id: string }) => Promise<{ success: boolean }>;
  estilosCrearDesdeLote: (params: { id: string; nombre: string }) => Promise<{ success: boolean; error?: string; cancelado?: boolean; estilo?: import('../shared/estilos-tipos').Estilo }>;
  onEstilosProgreso: (cb: (p: import('../shared/estilos-tipos').Progreso) => void) => () => void;
  investigarTema: (params: { tema: string; pais?: string; idEstilo?: string; projectPath?: string; minutos?: number | null; breve?: boolean }) => Promise<{ success: boolean; error?: string; cancelado?: boolean; dosier?: import('../shared/estilos-tipos').Dosier }>;
  investigarCancelar: () => Promise<{ success: boolean }>;
  elegirDatos: (params: { tema: string; dosier: import('../shared/estilos-tipos').Dosier; minutos: number | null }) => Promise<{ success: boolean; error?: string; eleccion?: import('../shared/estilos-tipos').EleccionDatos }>;
  onInvestigarProgreso: (cb: (p: import('../shared/estilos-tipos').ProgresoInvestigacion) => void) => () => void;
  // El plan legal por escenas (receta «legal-actos»): un solo paso, de la transcripción (o el guion pegado) al plan.
  planLegalPreparar: (params: { segmentos?: Array<{ start: number; end?: number; text: string }>; texto?: string; minutos: 1 | 3; pais?: string; projectPath?: string }) => Promise<{ success: boolean; error?: string; cancelado?: boolean; estado?: import('../shared/plan-legal-tipos').EstadoPlanLegal }>;
  planLegalCancelar: () => Promise<{ success: boolean }>;
  onPlanLegalProgreso: (cb: (p: import('../shared/plan-legal-tipos').ProgresoPlanLegal) => void) => () => void;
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
  getOmniVoiceVoices: () => Promise<{ configurado: boolean; conectado: boolean; voces: any[]; error?: string }>;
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
  youtubeEstado: () => Promise<RespuestaYoutube>;
  youtubeCredenciales: (params: { clientId: string; clientSecret: string }) => Promise<RespuestaYoutube>;
  youtubeConectar: () => Promise<RespuestaYoutube>;
  youtubeConectarCancelar: () => Promise<{ success: boolean; error?: string; codigo?: string }>;
  youtubeActivo: (params: { idCanal: string }) => Promise<RespuestaYoutube>;
  youtubeQuitar: (params: { idCanal: string }) => Promise<RespuestaYoutube>;
  youtubeDesconectar: () => Promise<RespuestaYoutube>;
  youtubeVideo: (params: { idCanal: string; ruta: string; titulo: string; descripcion?: string; programarParaMs?: number | null; paraNinos?: boolean }) => Promise<RespuestaVideoYoutube>;
  onYoutubeProgreso: (callback: (progreso: ProgresoSubida) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI: IElectronAPI;
  }
}
