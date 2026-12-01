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
  rewriteTranscript: (payload: string | { text: string; minutos?: number; ganchoOriginal?: string; yaCorregida?: boolean; idEstilo?: string; dosier?: unknown; esIdea?: boolean; planLegal?: unknown; versionLegal?: number; vozClonada?: boolean }) => ipcRenderer.invoke('rewrite-transcript', payload),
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
  antigravityComprobar: (params?: { probar?: boolean; modelo?: string }) => ipcRenderer.invoke('antigravity-comprobar', params || {}),
  nvidiaComprobar: (params?: { probar?: boolean; modelo?: string }) => ipcRenderer.invoke('nvidia-comprobar', params || {}),
  getVisualsReadiness: () => ipcRenderer.invoke('get-visuals-readiness'),
  buildLocalMix: (params: any) => ipcRenderer.invoke('local-mix-build', params),
  // Pegatinas de «Vídeos cortos»: ver src/main/visuals/pegatinas.ts
  pegatinasPreparar: (params: any) => ipcRenderer.invoke('pegatinas-preparar', params),
  pegatinasLeer: (params: any) => ipcRenderer.invoke('pegatinas-leer', params),
  pegatinasActivar: (params: any) => ipcRenderer.invoke('pegatinas-activar', params),
  onPegatinasProgreso: (callback: (mensaje: string) => void) => {
    const listener = (_event: any, value: any) => callback(String(value))
    ipcRenderer.on('pegatinas-progreso', listener)
    return () => { ipcRenderer.removeListener('pegatinas-progreso', listener) }
  },
  // Detective con stock: ver src/main/visuals/stock-detective.ts
  stockDetectivePreparar: (params: any) => ipcRenderer.invoke('stock-detective-preparar', params),
  onStockDetectiveProgreso: (callback: (mensaje: string) => void) => {
    const listener = (_event: any, value: any) => callback(String(value))
    ipcRenderer.on('stock-detective-progreso', listener)
    return () => { ipcRenderer.removeListener('stock-detective-progreso', listener) }
  },
  // Detective gráficos (elementos encima del montaje): ver src/main/visuals/detective-graficos.ts
  detectiveGraficosPreparar: (params: any) => ipcRenderer.invoke('detective-graficos-preparar', params),
  detectiveGraficosLeer: (params: any) => ipcRenderer.invoke('detective-graficos-leer', params),
  detectiveGraficosRedibujar: (params: any) => ipcRenderer.invoke('detective-graficos-redibujar', params),
  detectiveGraficosInstruir: (params: any) => ipcRenderer.invoke('detective-graficos-instruir', params),
  detectiveGraficosAgregar: (params: any) => ipcRenderer.invoke('detective-graficos-agregar', params),
  detectiveGraficosGuardarEnProyecto: (params: any) => ipcRenderer.invoke('detective-graficos-guardar-en-proyecto', params),
  onDetectiveGraficosProgreso: (callback: (mensaje: string) => void) => {
    const listener = (_event: any, value: any) => callback(String(value))
    ipcRenderer.on('detective-graficos-progreso', listener)
    return () => { ipcRenderer.removeListener('detective-graficos-progreso', listener) }
  },
  // Editor IA por instrucciones (Módulo A): ver src/main/editor-ia.ts
  editorIaEjecutar: (params: any) => ipcRenderer.invoke('editor-ia-ejecutar', params),
  editorIaElegirArchivos: (params?: any) => ipcRenderer.invoke('editor-ia-elegir-archivos', params),
  editorIaInspeccionarArchivos: (params: any) => ipcRenderer.invoke('editor-ia-inspeccionar-archivos', params),
  // Imágenes IA realistas (NVIDIA FLUX.1-schnell): ver src/main/visuals/imagenes-ia.ts
  imagenesIaPreparar: (params: any) => ipcRenderer.invoke('imagenes-ia-preparar', params),
  onImagenesIaProgreso: (callback: (mensaje: string) => void) => {
    const listener = (_event: any, value: any) => callback(String(value))
    ipcRenderer.on('imagenes-ia-progreso', listener)
    return () => { ipcRenderer.removeListener('imagenes-ia-progreso', listener) }
  },
  // Sonidos en preview y edición por segundo: ver src/main/sonidos-export.ts
  sonidosPrepararPreview: (params: any) => ipcRenderer.invoke('sonidos-preparar-preview', params),
  sonidosAplicarCambios: (params: any) => ipcRenderer.invoke('sonidos-aplicar-cambios', params),
  // Módulo D: parche de voz por tramo: ver src/main/parche-voz.ts
  vozParchearTramo: (params: any) => ipcRenderer.invoke('voz-parchear-tramo', params),
  // Momentos clave de YouTube: ver src/main/momentos-clave.ts
  momentosAnalizar: (params: any) => ipcRenderer.invoke('momentos-analizar', params),
  momentosDescargar: (params: any) => ipcRenderer.invoke('momentos-descargar', params),
  momentosListar: () => ipcRenderer.invoke('momentos-listar'),
  momentosGenerarGuionCritico: (params: any) => ipcRenderer.invoke('momentos-generar-guion-critico', params),
  momentosEnsamblarComentario: (params: any) => ipcRenderer.invoke('momentos-ensamblar-comentario', params),
  momentosEditarClip: (params: any) => ipcRenderer.invoke('momentos-editar-clip', params),
  momentosElegirLocal: () => ipcRenderer.invoke('momentos-elegir-local'),
  momentosImportarCorto: (params: { url?: string; rutaLocal?: string; usarWhisper?: boolean; recortarRelleno?: boolean }) =>
    ipcRenderer.invoke('momentos-importar-corto', params),
  onMomentosProgreso: (callback: (mensaje: string) => void) => {
    const listener = (_event: any, value: any) => callback(String(value))
    ipcRenderer.on('momentos-progreso', listener)
    return () => { ipcRenderer.removeListener('momentos-progreso', listener) }
  },
  // Estilo Detective de «Crear IA»: ver src/main/visuals/detective.ts
  detectiveCrear: (params: any) => ipcRenderer.invoke('detective-crear', params),
  detectiveCancelar: () => ipcRenderer.invoke('detective-cancelar'),
  onDetectiveProgreso: (callback: (mensaje: string) => void) => {
    const listener = (_event: any, value: any) => callback(String(value))
    ipcRenderer.on('detective-progreso', listener)
    return () => { ipcRenderer.removeListener('detective-progreso', listener) }
  },
  // Seguir tras un apagón: ver src/main/crear-ia-guardado.ts
  crearIaGuardar: (params: any) => ipcRenderer.invoke('crear-ia-guardar', params),
  crearIaLeer: (params: any) => ipcRenderer.invoke('crear-ia-leer', params),
  crearIaCerrar: (params: any) => ipcRenderer.invoke('crear-ia-cerrar', params),
  montajeCortado: (params: any) => ipcRenderer.invoke('montaje-cortado', params),
  montajeCortadoDescartar: (params: any) => ipcRenderer.invoke('montaje-cortado-descartar', params),
  // Varias ventanas (fase 2)
  abrirVentana: () => ipcRenderer.invoke('abrir-ventana'),
  marcarTrabajo: (enMarcha: boolean) => ipcRenderer.invoke('marcar-trabajo', enMarcha),
  ventanasLista: () => ipcRenderer.invoke('ventanas-lista'),
  enfocarVentana: (id: number) => ipcRenderer.invoke('enfocar-ventana', id),
  onVentanasCambiaron: (cb: (estado: any) => void) => {
    const h = (_e: any, estado: any) => cb(estado)
    ipcRenderer.on('ventanas-cambiaron', h)
    return () => ipcRenderer.removeListener('ventanas-cambiaron', h)
  },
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
  avisosDelGuion: (params: { guion: string; transcripcion?: string; minutos?: number | null; vozClonada?: boolean }) =>
    ipcRenderer.invoke('avisos-del-guion', params),
  corregirTranscripcion: (params: { segmentos: Array<{ start?: number; end?: number; text?: string }> }) =>
    ipcRenderer.invoke('corregir-transcripcion', params),
  descargarVideo: (params: { url: string; carpeta: 'ideas' | 'intros' }) =>
    ipcRenderer.invoke('descargar-video', params),
  listarDescargas: (params: { carpeta: 'ideas' | 'intros' }) =>
    ipcRenderer.invoke('listar-descargas', params),
  abrirCarpetaDescargas: (params: { carpeta: 'ideas' | 'intros' }) =>
    ipcRenderer.invoke('abrir-carpeta-descargas', params),
  // Estilos narrativos (src/main/estilos.ts): la ficha del estilo de un canal.
  estilosListar: () => ipcRenderer.invoke('estilos-listar'),
  estilosLeer: (params: { id: string }) => ipcRenderer.invoke('estilos-leer', params),
  estilosActualizar: (params: { id: string; cambios: any }) => ipcRenderer.invoke('estilos-actualizar', params),
  estilosBorrar: (params: { id: string }) => ipcRenderer.invoke('estilos-borrar', params),
  estilosVideos: (params: { texto: string }) => ipcRenderer.invoke('estilos-videos', params),
  estilosCrear: (params: { nombre: string; canal?: string; videos: any[] }) => ipcRenderer.invoke('estilos-crear', params),
  estilosCancelar: () => ipcRenderer.invoke('estilos-cancelar'),
  estilosElegirCarpeta: () => ipcRenderer.invoke('estilos-elegir-carpeta'),
  estilosTranscribir: (params: { archivos: string[] }) => ipcRenderer.invoke('estilos-transcribir', params),
  estilosLotes: () => ipcRenderer.invoke('estilos-lotes'),
  estilosLote: (params: { id: string }) => ipcRenderer.invoke('estilos-lote', params),
  estilosLoteCorregir: (params: { id: string; cambios: Array<{ ruta: string; texto?: string; descartado?: boolean }> }) => ipcRenderer.invoke('estilos-lote-corregir', params),
  estilosLoteBorrar: (params: { id: string }) => ipcRenderer.invoke('estilos-lote-borrar', params),
  estilosCrearDesdeLote: (params: { id: string; nombre: string }) => ipcRenderer.invoke('estilos-crear-lote', params),
  onEstilosProgreso: (cb: (p: any) => void) => {
    const h = (_e: any, p: any) => cb(p)
    ipcRenderer.on('estilos-progreso', h)
    return () => ipcRenderer.removeListener('estilos-progreso', h)
  },
  investigarTema: (params: { tema: string; pais?: string; idEstilo?: string; projectPath?: string; minutos?: number | null; breve?: boolean }) => ipcRenderer.invoke('investigar-tema', params),
  investigarCancelar: () => ipcRenderer.invoke('investigar-cancelar'),
  elegirDatos: (params: { tema: string; dosier: unknown; minutos: number | null }) => ipcRenderer.invoke('elegir-datos', params),
  onInvestigarProgreso: (cb: (p: any) => void) => {
    const h = (_e: any, p: any) => cb(p)
    ipcRenderer.on('investigar-progreso', h)
    return () => ipcRenderer.removeListener('investigar-progreso', h)
  },
  // El plan legal por escenas (receta «legal-actos»): src/main/plan-legal.ts.
  planLegalPreparar: (params: { segmentos?: unknown; texto?: string; minutos: number; pais?: string; projectPath?: string }) => ipcRenderer.invoke('plan-legal-preparar', params),
  planLegalCancelar: () => ipcRenderer.invoke('plan-legal-cancelar'),
  onPlanLegalProgreso: (cb: (p: any) => void) => {
    const h = (_e: any, p: any) => cb(p)
    ipcRenderer.on('plan-legal-progreso', h)
    return () => ipcRenderer.removeListener('plan-legal-progreso', h)
  },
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
  getOmniVoiceVoices: () => ipcRenderer.invoke('omnivoice-voces'),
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
  youtubeEstado: () => ipcRenderer.invoke('youtube-estado'),
  youtubeCredenciales: (params: { clientId: string; clientSecret: string }) => ipcRenderer.invoke('youtube-credenciales', params),
  youtubeConectar: () => ipcRenderer.invoke('youtube-conectar'),
  youtubeConectarCancelar: () => ipcRenderer.invoke('youtube-conectar-cancelar'),
  youtubeActivo: (params: { idCanal: string }) => ipcRenderer.invoke('youtube-activo', params),
  youtubeQuitar: (params: { idCanal: string }) => ipcRenderer.invoke('youtube-quitar', params),
  youtubeDesconectar: () => ipcRenderer.invoke('youtube-desconectar'),
  youtubeVideo: (params: { idCanal: string; ruta: string; titulo: string; descripcion?: string; programarParaMs?: number | null; paraNinos?: boolean }) =>
    ipcRenderer.invoke('youtube-video', params),
  onYoutubeProgreso: (callback: (progreso: { enviados: number; total: number; bloque: number }) => void) => {
    const listener = (_event: any, progreso: any) => callback(progreso)
    ipcRenderer.on('youtube-progreso', listener)
    return () => ipcRenderer.removeListener('youtube-progreso', listener)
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
