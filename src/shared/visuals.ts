export interface VisualsReadiness {
  readonly generatedAt: string;
  readonly readyForAutomaticRender: boolean;
  readonly library: {
    readonly installed: boolean;
    readonly version: string | null;
    readonly heroCore: number;
    readonly support: number;
    readonly verifiedFiles: number;
    readonly missingFiles: number;
    readonly path: string | null;
  };
  readonly templates: {
    readonly catalogVersion: string | null;
    readonly version: string | null;
    readonly path: string | null;
    readonly metadataCount: number;
    readonly referencesVerifiedCount: number;
    readonly renderReadyCount: number;
    readonly canvasDependencyVersion: string | null;
    readonly ffmpegAvailable: boolean;
    readonly contractSmokeTests: readonly {
      readonly contract: string;
      readonly passed: boolean;
      readonly durationMs: number | null;
      readonly error: string | null;
    }[];
    readonly missingPackages: readonly string[];
    readonly missingFiles: readonly string[];
  };
  readonly providers: {
    readonly chatgpt: { readonly connected: boolean; readonly connectedProfileCount: number };
    readonly deepseek: { readonly configured: boolean; readonly model: string };
    readonly jev: { readonly identified: boolean; readonly provider: string | null; readonly model: string | null; readonly keyStored?: boolean };
    readonly externalImageSearch: { readonly available: boolean; readonly configuredProviders: readonly string[] };
  };
  readonly blockers: readonly string[];
}

export interface VisualsProgress {
  readonly stage: string;
  readonly message: string;
  readonly current?: number;
  readonly total?: number;
}

export interface VisualsDemoScene {
  readonly id: string;
  readonly narration: string;
  readonly templateId: string;
  readonly resourceIds: readonly string[];
  readonly title: readonly string[];
  readonly clipPath: string;
  readonly previewPath: string;
  readonly durationSeconds: number;
  readonly renderMs: number;
}

export interface VisualsDemoResult {
  readonly success: boolean;
  readonly simulated: true;
  readonly projectPath?: string;
  readonly sequencePath?: string;
  readonly scenes?: readonly VisualsDemoScene[];
  readonly totalMs?: number;
  readonly stages?: Readonly<Record<string, number | null>>;
  readonly error?: string;
  readonly code?: string;
}

export interface VisualsAutomaticResult {
  readonly success: boolean;
  readonly simulated: false;
  readonly projectPath?: string;
  readonly directedClips?: number;
  readonly modelRequest?: {
    /** Quien dirigió de verdad: el acta y el parte lo dicen, o dos pasadas distintas se leerían igual. */
    readonly provider: 'chatgpt' | 'anthropic' | 'gemini' | 'antigravity' | 'nvidia';
    readonly requestedModel: string;
    readonly actualModel?: string;
    readonly durationMs: number;
    readonly requestId?: string;
    readonly responseId?: string;
  } | null;
  readonly error?: string;
  readonly code?: string;
}
