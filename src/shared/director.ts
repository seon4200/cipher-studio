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

export interface DirectorInput {
  readonly schemaVersion: 1;
  readonly scriptText: string;
  readonly fps: number;
  readonly scenes: readonly DirectorScene[];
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
  readonly visualProposal: VisualProposal;
  /** One or two short English alternatives that preserve the scene's meaning. */
  readonly searchQueries: readonly string[];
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
