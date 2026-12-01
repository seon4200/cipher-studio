export type DirectorProviderId = 'chatgpt' | 'deepseek' | 'anthropic' | 'gemini' | 'antigravity' | 'nvidia';

export const DIRECTOR_PROVIDERS: readonly { id: DirectorProviderId; label: string; status: 'available' | 'planned' }[] = [
  { id: 'nvidia', label: 'NVIDIA', status: 'available' },
  { id: 'chatgpt', label: 'ChatGPT', status: 'available' },
  { id: 'deepseek', label: 'DeepSeek', status: 'available' },
  { id: 'anthropic', label: 'Claude', status: 'available' },
  { id: 'gemini', label: 'Gemini', status: 'available' },
  // La suscripcion de Antigravity de John, por su programa oficial `agy`: ver `main/director/agy.ts`.
  { id: 'antigravity', label: 'Antigravity', status: 'available' },
];

/**
 * Lo que se usa cuando el proyecto no eligió modelo. Para ChatGPT se deja vacío a propósito: su
 * catálogo se consulta a la cuenta y se coge el primero. Claude no tiene catálogo que consultar
 * -- entra por clave de API --, así que el valor por defecto vive aquí.
 */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';
/**
 * Gemini tampoco tiene catálogo que consultar: entra por clave, como Claude. Este es el modelo del
 * DIRECTOR (una llamada por vídeo); el que mira las imágenes es otro y más pequeño, porque el
 * nivel gratuito de este da 20 peticiones al día. Ver `verificador-gemini.ts`.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
/**
 * ANTIGRAVITY: SOLO ESTOS DOS MODELOS, decision de John del 20-11-2026 ("solo los creditos de
 * Gemini Carbon", y despues "deja los dos para ver como va"; el cree que Hydrogen es el mas rapido,
 * y eso esta POR MEDIR). Los nombres son los de `agy models`. "medium" es el esfuerzo de
 * razonamiento, el mismo en los dos, para que la comparacion sea de modelo y no de esfuerzo.
 * Un modelo fuera de esta lista no se respeta, ni aqui ni en el director.
 */
export const MODELOS_ANTIGRAVITY: readonly { id: string; nombre: string }[] = [
  { id: 'gemini-4-hydrogen-medium', nombre: 'Gemini 4 Hydrogen (Medium)' },
  { id: 'gemini-4-hydrogen-high', nombre: 'Gemini 4 Hydrogen (High)' },
  { id: 'gemini-3.8-flash-medium', nombre: 'Gemini 3.8 Flash (Medium)' },
  { id: 'gemini-3.8-flash-high', nombre: 'Gemini 3.8 Flash (High)' },
  { id: 'gemini-4-carbon-medium', nombre: 'Gemini 4 Carbon' },
  { id: 'gemini-4-argon-medium', nombre: 'Gemini 4 Argon' },
  { id: 'gemini-4-neon-medium', nombre: 'Gemini 4 Neon' },
  { id: 'claude-sonnet-5-5-medium', nombre: 'Claude Sonnet 5.5 (Antigravity)' },
  { id: 'claude-opus-5-5-medium', nombre: 'Claude Opus 5.5 (Antigravity)' },
];
export const DEFAULT_ANTIGRAVITY_MODEL = 'gemini-4-hydrogen-medium';
export const esModeloAntigravity = (modelo: unknown): modelo is string =>
  typeof modelo === 'string' && MODELOS_ANTIGRAVITY.some(m => m.id === modelo);

/**
 * NVIDIA NIM API (integrate.api.nvidia.com/v1): los dos mejores modelos probados en vivo con la
 * clave de John el 20-11-2026:
 * - Nemotron 3.5 Super 120B (~0,78 s en prueba JSON, el más rápido, predeterminado)
 * - Nemotron 3 Ultra 550B (~1,57 s en prueba JSON, 550B de máxima capacidad)
 */
export const MODELOS_NVIDIA: readonly { id: string; nombre: string }[] = [
  { id: 'nvidia/nemotron-3.5-super-vl-120b-a12b', nombre: 'Nemotron 3.5 Super 120B · el más rápido' },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b', nombre: 'Nemotron 3 Ultra 550B · muy potente' },
];
export const DEFAULT_NVIDIA_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
export const esModeloNvidia = (modelo: unknown): modelo is string =>
  typeof modelo === 'string' && MODELOS_NVIDIA.some(m => m.id === modelo);

export const DEFAULT_DEEPSEEK_MODEL = 'deepseek-chat';
export const DEFAULT_DIRECTOR_PROVIDER: DirectorProviderId = 'nvidia';
export const DEFAULT_DIRECTOR_MODEL = DEFAULT_NVIDIA_MODEL;

export function normalizeDirectorPreference(provider: unknown, model: unknown) {
  const validProvider = DIRECTOR_PROVIDERS.some(item => item.id === provider && item.status === 'available');
  if (!validProvider) return { providerId: DEFAULT_DIRECTOR_PROVIDER, modelId: DEFAULT_DIRECTOR_MODEL };
  if (provider === 'nvidia') return { providerId: 'nvidia' as const,
    modelId: esModeloNvidia(model) ? model : DEFAULT_NVIDIA_MODEL };
  if (provider === 'deepseek') return { providerId: 'deepseek' as const,
    modelId: typeof model === 'string' && model ? model : DEFAULT_DEEPSEEK_MODEL };
  if (provider === 'anthropic') return { providerId: 'anthropic' as const,
    modelId: typeof model === 'string' && model ? model : DEFAULT_ANTHROPIC_MODEL };
  if (provider === 'gemini') return { providerId: 'gemini' as const,
    modelId: typeof model === 'string' && model ? model : DEFAULT_GEMINI_MODEL };
  if (provider === 'antigravity') return { providerId: 'antigravity' as const,
    modelId: esModeloAntigravity(model) ? model : DEFAULT_ANTIGRAVITY_MODEL };
  return { providerId: 'chatgpt' as const, modelId: typeof model === 'string' ? model : '' };
}

export interface DirectorAccountProfile { id: string; email: string; connected: boolean; planUsageEnabled: boolean; expiresAt: number | null }
export interface DirectorInferenceRecord {
  provider: 'chatgpt'; model: string; completedAt: string; durationMs: number;
  status?: 'completed' | 'failed' | 'cancelled';
  actualModelId?: string;
  providerRequestId?: string;
  providerResponseId?: string;
  errorCode?: string;
  inputTokens?: number; outputTokens?: number; totalTokens?: number;
}
export interface DirectorAuthState { activeProfileId: string | null; profiles: DirectorAccountProfile[]; lastInference: DirectorInferenceRecord | null }
export interface DirectorModelOption { slug: string; displayName: string }
