import { contextBridge, ipcRenderer, webUtils } from 'electron'

// Expose safe, structured APIs to the React renderer
contextBridge.exposeInMainWorld('electronAPI', {
  // Ruta real en disco de un fichero arrastrado. webUtils.getPathForFile es el reemplazo
  // oficial de File.path, que Electron retiro en la 32. Medido en 31.7.7: las dos formas
  // existen y devuelven la MISMA ruta, asi que se usa esta primero para que actualizar
  // Electron no rompa la importacion. webUtils viene del modulo 'electron' y SI esta
  // disponible en el preload aunque vaya en sandbox — al contrario que los modulos de Node.
  rutaDeFichero: (f: File) => { try { return webUtils.getPathForFile(f) } catch { return '' } },
  onMainMessage: (callback: (message: string) => void) => {
    const listener = (_event: any, value: string) => callback(value)
    ipcRenderer.on('main-process-message', listener)
    return () => {
      ipcRenderer.removeListener('main-process-message', listener)
    }
  },
  startTranscription: (filePath: string) => {
    ipcRenderer.send('start-transcription', filePath)
  },
  onTranscriptionUpdate: (callback: (event: any, data: any) => void) => {
    ipcRenderer.on('transcription-update', callback)
    return () => {
      ipcRenderer.removeListener('transcription-update', callback)
    }
  },
  rewriteTranscript: (payload: string | { text: string; minutos?: number; ganchoOriginal?: string }) => ipcRenderer.invoke('rewrite-transcript', payload),
  generateVoice: (params: any) => ipcRenderer.invoke('generate-voice', params),
  generateMinimaxVideo: (params: { prompt: string }) => ipcRenderer.invoke('generate-minimax-video', params),
  loadBankClips: (params: { category: string }) => ipcRenderer.invoke('load-bank-clips', params),
  generateTimelineAssets: (params: any) => ipcRenderer.invoke('generate-timeline-assets', params),
  getBuildState: (params: { projectPath: string }) => ipcRenderer.invoke('get-build-state', params),
  cancelBuild: (params: { projectPath: string }) => ipcRenderer.invoke('cancel-build', params),
  getStockReviewPreview: (params: any) => ipcRenderer.invoke('get-stock-review-preview', params),
  getStockReviewPlaybackPreview: (params: any) => ipcRenderer.invoke('get-stock-review-playback-preview', params),
  resolveStockReview: (params: any) => ipcRenderer.invoke('resolve-stock-review', params),
  reformulateStockSearch: (params: any) => ipcRenderer.invoke('reformulate-stock-search', params),
  getDirectorState: () => ipcRenderer.invoke('director-state'),
  getVisualsReadiness: () => ipcRenderer.invoke('get-visuals-readiness'),
  buildLocalMix: (params: any) => ipcRenderer.invoke('local-mix-build', params),
  prepareStock: (params: any) => ipcRenderer.invoke('stock-prepare', params),
  prepareMotion: (params: any) => ipcRenderer.invoke('motion-prepare', params),
  abandonStockWait: (params: any) => ipcRenderer.invoke('stock-desistir', params),
  runVisualsDemo: () => ipcRenderer.invoke('visuals-run-demo'),
  getVisualsDemoState: () => ipcRenderer.invoke('visuals-demo-state'),
  editVisualsDemoText: (params: { sceneId: string; text: string }) => ipcRenderer.invoke('visuals-demo-edit-text', params),
  runVisualsAutomatic: (params: { providerId: string; modelId: string; soloConsultas?: boolean }) => ipcRenderer.invoke('visuals-run-automatic', params),
  onVisualsProgress: (callback: (progress: any) => void) => {
    const listener = (_event: any, value: any) => callback(value)
    ipcRenderer.on('visuals-progress', listener)
    return () => ipcRenderer.removeListener('visuals-progress', listener)
  },
  connectDirectorAccount: (profileId?: string) => ipcRenderer.invoke('director-connect', profileId),
  cancelDirectorLogin: () => ipcRenderer.invoke('director-cancel-login'),
  selectDirectorAccount: (profileId: string) => ipcRenderer.invoke('director-select-account', profileId),
  getDirectorModels: (profileId?: string) => ipcRenderer.invoke('director-models', profileId),
  disconnectDirectorAccount: (profileId?: string) => ipcRenderer.invoke('director-disconnect', profileId),
  generatePerfectSync: (params: any) => ipcRenderer.invoke('generate-perfect-sync', params),
  renderGraphicsBatch: (params: any) => ipcRenderer.invoke('render-graphics-batch', params),
  onGenerationProgress: (callback: (event: any, data: any) => void) => {
    const listener = (_event: any, value: any) => callback(_event, value)
    ipcRenderer.on('generation-progress', listener)
    return () => {
      ipcRenderer.removeListener('generation-progress', listener)
    }
  },
  onExportProgress: (callback: (event: any, data: any) => void) => {
    const listener = (_event: any, value: any) => callback(_event, value)
    ipcRenderer.on('export-progress', listener)
    return () => {
      ipcRenderer.removeListener('export-progress', listener)
    }
  },
  cutVideoClips: (params: { videoPath: string, timestamps?: number[], aspectRatio?: string }) => ipcRenderer.invoke('cut-video-clips', params),
  saveProjectState: (state: any) => ipcRenderer.invoke('save-project-state', state),
  loadProjectState: () => ipcRenderer.invoke('load-project-state'),
  saveProjectAs: (state: any) => ipcRenderer.invoke('save-project-as', state),
  openProject: () => ipcRenderer.invoke('open-project'),
  deleteBankClip: (params: { category: string, file: string }) => ipcRenderer.invoke('delete-bank-clip', params),
  exportVideo: (params: any) => ipcRenderer.invoke('export-video', params),
  pulirGuion: (params: { guion: string }) => ipcRenderer.invoke('pulir-guion', params),
  avisosDelGuion: (params: { guion: string; transcripcion?: string; minutos?: number | null }) =>
    ipcRenderer.invoke('avisos-del-guion', params),
  corregirTranscripcion: (params: { segmentos: Array<{ start?: number; end?: number; text?: string }> }) =>
    ipcRenderer.invoke('corregir-transcripcion', params),
  descargarVideo: (params: { url: string; carpeta: 'ideas' | 'intros' }) =>
    ipcRenderer.invoke('descargar-video', params),
  listarDescargas: (params: { carpeta: 'ideas' | 'intros' }) =>
    ipcRenderer.invoke('listar-descargas', params),
  abrirCarpetaDescargas: (params: { carpeta: 'ideas' | 'intros' }) =>
    ipcRenderer.invoke('abrir-carpeta-descargas', params),
  // Panel de Tendencias: lee Cipher Noticias en solo lectura (src/main/tendencias.ts).
  tendenciasListar: () => ipcRenderer.invoke('tendencias-listar'),
  tendenciasVotar: (params: { clave: string; estado: string; motivo?: string | null }) => ipcRenderer.invoke('tendencias-votar', params),
  tendenciasMostrar: (params: { fichero: string }) => ipcRenderer.invoke('tendencias-mostrar', params),
  tendenciasCopiar: (params: { texto: string }) => ipcRenderer.invoke('tendencias-copiar', params),
  tendenciasIdeas: () => ipcRenderer.invoke('tendencias-ideas'),
  tendenciasCategorias: () => ipcRenderer.invoke('tendencias-categorias'),
  tendenciasClasificar: (params: { piezas: Array<{ clave: string; gancho: string; resto: string }> }) => ipcRenderer.invoke('tendencias-clasificar', params),
  tendenciasAngulo: (params: { clave: string; titulo: string; texto: string; medios: number }) => ipcRenderer.invoke('tendencias-angulo', params),
  tendenciasHacerImagen: (params: { eventoId: number; gancho: string; resto: string }) => ipcRenderer.invoke('tendencias-hacer-imagen', params),
  replicaAnalizar: (params: { dataUrl: string }) => ipcRenderer.invoke('replica-analizar', params),
  replicaFotos: (params: { casilla: any; referencia: string }) => ipcRenderer.invoke('replica-fotos', params),
  replicaGuardar: (params: { id?: string; variante: string; jpgDataUrl: string; meta: any }) => ipcRenderer.invoke('replica-guardar', params),
  replicaListar: () => ipcRenderer.invoke('replica-listar'),
  replicaMostrar: (params: { fichero: string }) => ipcRenderer.invoke('replica-mostrar', params),
  youtubeTendencias: (params: { region?: string }) => ipcRenderer.invoke('youtube-tendencias', params),
  onDescargaProgreso: (cb: (p: any) => void) => {
    const h = (_e: any, p: any) => cb(p)
    ipcRenderer.on('descarga-progreso', h)
    return () => ipcRenderer.removeListener('descarga-progreso', h)
  },
  getElevenLabsVoices: () => ipcRenderer.invoke('get-elevenlabs-voices'),
  listProjects: () => ipcRenderer.invoke('list-projects'),
  createProject: (params: { name: string }) => ipcRenderer.invoke('create-project', params),
  loadProject: (params: { projectPath: string }) => ipcRenderer.invoke('load-project', params),
  closeProject: () => ipcRenderer.invoke('close-project'),
  extractMasterAudio: (params: { videoPath: string }) => ipcRenderer.invoke('extract-master-audio', params),
  deleteProject: (params: { projectPath: string }) => ipcRenderer.invoke('delete-project', params),
  deleteAllProjects: () => ipcRenderer.invoke('delete-all-projects'),
  clearGlobalStockCache: () => ipcRenderer.invoke('clear-global-stock-cache'),
  readFileAsBlob: (params: { filePath: string }) => ipcRenderer.invoke('read-file-as-blob', params),
  generateThumbnail: (videoPath: string) => ipcRenderer.invoke('generate-thumbnail', videoPath),
  regenerateGraphics: (params: any) => ipcRenderer.invoke('regenerate-graphics', params),
  // Apartado Publicar. Ninguno de estos cuatro devuelve tokens: el de cada Página se queda
  // cifrado en el proceso principal y aquí solo cruza nombre, id y permisos.
  publicarEstado: () => ipcRenderer.invoke('publicar-estado'),
  publicarConectar: (params: { userToken: string }) => ipcRenderer.invoke('publicar-conectar', params),
  publicarActiva: (params: { idPagina: string }) => ipcRenderer.invoke('publicar-activa', params),
  publicarDesconectar: () => ipcRenderer.invoke('publicar-desconectar'),
  publicarElegirImagen: () => ipcRenderer.invoke('publicar-elegir-imagen'),
  publicarImagen: (params: { idPagina: string; ruta: string; mensaje?: string; programarParaMs?: number | null; clave?: string }) =>
    ipcRenderer.invoke('publicar-imagen', params),
  publicarPiezasListas: () => ipcRenderer.invoke('publicar-piezas-listas'),
  publicarProgramadas: () => ipcRenderer.invoke('publicar-programadas'),
  publicarCancelar: (params: { idPagina: string; idPost: string }) => ipcRenderer.invoke('publicar-cancelar', params),
  publicarColaLeer: () => ipcRenderer.invoke('publicar-cola-leer'),
  publicarColaGuardar: (params: { cola: any }) => ipcRenderer.invoke('publicar-cola-guardar', params),
  publicarElegirVideo: () => ipcRenderer.invoke('publicar-elegir-video'),
  publicarTituloDelVideo: (params: { ruta: string }) => ipcRenderer.invoke('publicar-titulo-del-video', params),
  publicarMiniaturaVideo: (params: { ruta: string }) => ipcRenderer.invoke('publicar-miniatura-video', params),
  publicarVideo: (params: { idPagina: string; ruta: string; titulo?: string; descripcion?: string; programarParaMs?: number | null }) =>
    ipcRenderer.invoke('publicar-video', params),
  onPublicarProgreso: (callback: (progreso: { enviados: number; total: number; bloque: number }) => void) => {
    const listener = (_event: any, progreso: any) => callback(progreso)
    ipcRenderer.on('publicar-progreso', listener)
    return () => ipcRenderer.removeListener('publicar-progreso', listener)
  },
  onSaveBeforeClose: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('save-before-close', listener)
    return () => {
      ipcRenderer.removeListener('save-before-close', listener)
    }
  },
  readyToClose: () => ipcRenderer.send('ready-to-close'),
})
