import type { SourceKind } from './build-plan';

// Provider-independent editorial boundary. Cipher owns IDs, timing and category.
// Only text and scene metadata cross this boundary, never local paths or secrets.
export interface DirectorScene {
  readonly id: string;
  readonly phraseIndex: number;
  readonly text: string;
  readonly category: SourceKind;
  readonly startFrame: number;
  readonly frames: number;
  readonly contextBefore: readonly string[];
  readonly contextAfter: readonly string[];
}

/** Una frase del video ORIGINAL, con el segundo en que se dice. */
export interface SourceTranscriptLine {
  readonly startSeconds: number;
  readonly endSeconds: number;
  readonly text: string;
}

export interface DirectorInput {
  readonly schemaVersion: 1;
  readonly scriptText: string;
  readonly fps: number;
  readonly scenes: readonly DirectorScene[];
  /**
   * LA TRANSCRIPCION DEL VIDEO ORIGINAL, CON SUS TIEMPOS REALES.
   *
   * Hace falta para poder reutilizar material propio cuando el guion se ha reescrito, que es
   * lo habitual: el usuario reescribe el 95% de las veces y despues quiere aprovechar entre el
   * 35% y el 60% de su grabacion.
   *
   * Sin esto, las escenas que ve el director llevan los tiempos del audio NUEVO y no hay forma
   * de saber a que momento del original corresponde cada una. `mix-project.ts:88` bloqueaba
   * "Original" por ese motivo, y hacia bien: sin emparejamiento se mostraria el momento
   * equivocado.
   *
   * Es opcional a proposito: los planes guardados antes de este campo siguen cargando, y
   * cuando no viaja el director se comporta como siempre.
   */
  readonly sourceTranscript?: readonly SourceTranscriptLine[];
}

export interface VisualProposal {
  readonly idea: string;
  readonly visibleTarget: string;
  readonly relation: 'literal' | 'metaphorical';
  readonly rationale: string;
  /** Visible content needed to understand the proposal; optional composition is not mandatory. */
  readonly essentialElements: readonly string[];
  readonly optionalDetails: readonly string[];
}

/** Que buscar para que una imagen muestre EXACTAMENTE lo que dice la escena. */
export interface ImageSearchPlan {
  /** Dos consultas en inglés, las dos precisas. Vacío cuando `kind` es 'diagrama'. */
  readonly queries: readonly string[];
  /** Una frase en español con lo que debe verse literalmente; la usa el verificador. Puede ir vacía. */
  readonly mustShow: string;
  /**
   * ¿PUEDE EXISTIR UNA FOTOGRAFIA DE LO QUE DICE ESTA FRASE?
   *
   * MEDIDO comparando las frases que encontraron imagen con las que no, en siete pasadas reales:
   *
   *   SI encuentran   un LUGAR ("Bodélé es el fondo seco de un lago gigante", "Los Álamos",
   *                   "el Chimborazo"), un fenomeno visible, una escena cotidiana.
   *   NO encuentran   un PROCESO ("el calcio avanza como una ola hasta el otro lado"), algo
   *                   INVISIBLE ("el móvil guarda una carga eléctrica diminuta"), una METAFORA
   *                   ("con una clave robada se abre en otras puertas"), una IDEA ("es un engaño").
   *
   * De esas segundas no hay foto, y no la habra en ninguna fuente: buscarla gasta ~20 s por
   * consulta para acabar sin nada y dejar la escena vacia. Son justo las escenas para las que
   * existen las plantillas de diagrama (domino, palanca, embudo, estimulo y respuesta).
   *
   * 'diagrama' significa: no busques foto, da la escena a una estructura que la explique.
   * Opcional: un plan guardado antes de este campo sigue cargando y se trata como 'foto'.
   */
  readonly kind?: 'foto' | 'diagrama';
}

export interface DirectorDecision {
  readonly id: string;
  /** Editorial meaning of the scene, separate from provider search terms. */
  readonly visualIntent: string;
  /**
   * EL TITULO QUE SE VE EN PANTALLA, escrito para quien mira.
   *
   * No es `visualIntent`. `visualIntent` es una INSTRUCCION al sistema -- "Abrir con una accion
   * dificil", "Mostrar que el entusiasmo no sostiene la accion" -- y se estaba renderizando tal
   * cual sobre el video, asi que el espectador leia una acotacion de guion en vez de contenido.
   */
  readonly onScreenTitle: string;
  /**
   * Los rotulos cortos de la plantilla, de cero a cuatro.
   *
   * Sin esto sobrevivian los del preset: una escena sobre ciclismo britanico salia rotulada
   * FIJO / MOVIL / SMARTPHONE porque la plantilla venia de un ejemplo sobre la evolucion del
   * telefono. Van en mayusculas y cortos; la plantilla declara su propio tope por campo.
   */
  readonly onScreenLabels: readonly string[];
  /**
   * El pie de imagen de la escena, una linea corta. Opcional: vacio si no aporta.
   *
   * Hace falta porque varias plantillas dibujan un pie y NADIE lo escribia: medido, 29 de 49
   * escenas de un video real mostraban el del preset ("Color, textura y patrón.", "Tres hitos
   * del proceso."), que hablan de otra cosa.
   */
  readonly onScreenCaption: string;
  readonly visualProposal: VisualProposal;
  /** One or two short English alternatives that preserve the scene's meaning. */
  readonly searchQueries: readonly string[];
  /**
   * LA RED DE SEGURIDAD DEL STOCK, cuando `searchQueries[1]` no sirve de red.
   *
   * No la escribe el director: la añade `red-de-seguridad.ts` despues de validar, y solo para
   * las escenas cuya segunda consulta lleva nombres propios o años. Es la unica consulta que el
   * stock prueba ANTES DE RENDIRSE, y Visuales no la mira nunca -- una generica como imagen es
   * justo el relleno que su prompt prohibe.
   */
  readonly consultaRescate?: string;
  /**
   * LA BUSQUEDA DE IMAGENES PRECISAS, aparte de `searchQueries`.
   *
   * `searchQueries` sirve al stock de VIDEO y al flujo antiguo, conserva su tope de dos y su
   * segunda consulta es genérica a propósito (red de seguridad: que nunca quede vacío). Para una
   * imagen que debe MOSTRAR lo que dice la frase eso es justo lo contrario de lo que hace falta:
   * da relleno. Opcional: un plan guardado antes de este campo sigue cargando y cae a
   * `searchQueries`.
   */
  readonly imageSearch?: ImageSearchPlan;
  /**
   * ICONOS POR FUNCION, no por ranura.
   *
   * Las plantillas que no llevan fotografia dibujan geometria abstracta que sale igual hable el
   * guion de lo que hable, y el icono es lo unico que las ata al tema. Pero el director responde
   * ANTES de que Jev elija plantilla, asi que no puede saber que ranuras habra.
   *
   * Por eso las claves son FUNCIONES de la frase, que se contestan sin conocer la plantilla:
   * `sujeto` (de que habla), `contrario` (que se le opone o viene despues), `meta` (hacia donde
   * va) y `opcion1..3` (las alternativas que enumera). Cada ranura del catalogo declara cual le
   * toca, y el orquestador las empareja. Todas son opcionales y el valor es un nombre de lucide.
   */
  readonly icons?: Readonly<Record<string, string>>;
  /** First search query, retained for saved-plan and adapter compatibility. */
  readonly keyword: string;
  // A suggestion; the media runner checks it against the actual source duration.
  readonly sourceStart: number;
}

export interface DirectorProposal {
  readonly scenes: readonly DirectorDecision[];
}

/** Safe provider response identifiers; never includes prompts, paths or credentials. */
export interface DirectorResponseMetadata {
  readonly actualModelId?: string;
  readonly providerRequestId?: string;
  readonly providerResponseId?: string;
}

export type DirectorMetadataObserver = (metadata: DirectorResponseMetadata) => void;

export interface Director {
  readonly id: string;
  // External output is untrusted until Cipher validates the whole proposal.
  propose(input: DirectorInput, signal: AbortSignal, onMetadata?: DirectorMetadataObserver): Promise<unknown>;
}

export interface VisualReviewCropOption { readonly id: string; readonly label: string }
export interface VisualReviewIntervalOption {
  readonly id: string; readonly startSeconds: number; readonly durationSeconds: number;
}
export interface VisualReviewCandidateOption {
  readonly id: string; readonly title?: string; readonly tags?: readonly string[];
  readonly width: number; readonly height: number; readonly durationSeconds: number;
  readonly intervals: readonly VisualReviewIntervalOption[];
  readonly crops: readonly VisualReviewCropOption[];
}
export interface VisualReviewSample {
  readonly id: string; readonly candidateId: string; readonly intervalId: string;
  readonly cropId: string; readonly timeSeconds: number; readonly dataUrl: string;
}
export interface VisualReviewInput {
  readonly planId: string; readonly planRevision: number; readonly sceneId: string;
  readonly scriptText: string; readonly sceneText: string;
  readonly contextBefore: readonly string[]; readonly contextAfter: readonly string[];
  /** Editorial meaning and the concrete search phrase that produced these candidates. */
  readonly visualIntent: string; readonly searchQuery: string;
  readonly proposal: VisualProposal; readonly outputFormat: { aspectRatio: string; width: number; height: number };
  readonly clipDurationSeconds: number;
  /** Each sample is one labeled crop, not a collage of alternatives. */
  readonly sampleLayout: 'single-crop';
  readonly candidates: readonly VisualReviewCandidateOption[];
  readonly samples: readonly VisualReviewSample[];
}
export interface VisualReviewDecision {
  readonly planId: string; readonly planRevision: number; readonly sceneId: string;
  readonly decision: 'choose' | 'reject' | 'pending';
  readonly candidateId?: string; readonly intervalId?: string; readonly cropId?: string; readonly reason: string;
}
export interface VisualReviewResult extends VisualReviewDecision {
  readonly requestedModelId: string; readonly actualModelId?: string;
  readonly providerRequestId?: string; readonly providerResponseId?: string;
  readonly evaluatedAt: string; readonly durationMs: number;
  readonly inputTokens?: number; readonly outputTokens?: number; readonly totalTokens?: number;
}
