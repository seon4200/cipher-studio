export type DirectorProviderId = 'chatgpt' | 'deepseek' | 'anthropic' | 'gemini';

export const DIRECTOR_PROVIDERS: readonly { id: DirectorProviderId; label: string; status: 'available' | 'planned' }[] = [
  { id: 'chatgpt', label: 'ChatGPT', status: 'available' },
  { id: 'deepseek', label: 'DeepSeek', status: 'available' },
  { id: 'anthropic', label: 'Claude', status: 'available' },
  { id: 'gemini', label: 'Gemini', status: 'available' },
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

export const DEFAULT_DIRECTOR_PROVIDER: DirectorProviderId = 'deepseek';
export const DEFAULT_DIRECTOR_MODEL = 'deepseek-chat';

export function normalizeDirectorPreference(provider: unknown, model: unknown) {
  const validProvider = DIRECTOR_PROVIDERS.some(item => item.id === provider && item.status === 'available');
  if (!validProvider) return { providerId: DEFAULT_DIRECTOR_PROVIDER, modelId: DEFAULT_DIRECTOR_MODEL };
  if (provider === 'deepseek') return { providerId: 'deepseek' as const,
    modelId: typeof model === 'string' && model ? model : DEFAULT_DIRECTOR_MODEL };
  if (provider === 'anthropic') return { providerId: 'anthropic' as const,
    modelId: typeof model === 'string' && model ? model : DEFAULT_ANTHROPIC_MODEL };
  if (provider === 'gemini') return { providerId: 'gemini' as const,
    modelId: typeof model === 'string' && model ? model : DEFAULT_GEMINI_MODEL };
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
