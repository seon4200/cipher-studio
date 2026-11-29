import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { DIRECTOR_PROVIDERS, MODELOS_ANTIGRAVITY, MODELOS_NVIDIA, normalizeDirectorPreference } from '../../../shared/director-provider';
import type { DirectorAuthState, DirectorModelOption, DirectorProviderId } from '../../../shared/director-provider';
import { VERIFICADORES_FOTOS, type VerificadorFotosId } from '../../../shared/image-verification';

/**
 * Los modelos que se pueden elegir para DIRIGIR con Claude y con Gemini.
 *
 * Son los que entran por clave de API, así que no hay catálogo que consultarle a una cuenta como
 * se hace con ChatGPT. Dirigir es UNA llamada por vídeo y es la decisión difícil (escribir el guion
 * visual y decidir si de cada frase puede existir una fotografía), así que aquí interesa el modelo
 * más capaz que quepa. El que MIRA las imágenes es otro, lo elige Cipher y no se toca desde aquí:
 * son ~54 llamadas por vídeo y manda la velocidad y el límite diario.
 */
const MODELOS_CLAUDE = [
  { id: 'claude-opus-5-5', nombre: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', nombre: 'Claude Sonnet 5.5' },
  { id: 'claude-haiku-5-5', nombre: 'Claude Haiku 5.5 · el más barato' },
];
const MODELOS_GEMINI = [
  // 20 peticiones al día en el nivel gratuito: para dirigir sobra, para verificar no.
  { id: 'gemini-3.8-flash', nombre: 'Gemini 3.8 Flash · gratis, 20 al día' },
  { id: 'gemini-3.6-flash', nombre: 'Gemini 3.6 Flash · gratis' },
  { id: 'gemini-3.5-flash-lite', nombre: 'Gemini 3.5 Flash-Lite · gratis, el más rápido' },
];

export interface DirectorAvailability { ready: boolean; reason: string }
interface Props {
  providerId: DirectorProviderId;
  modelId: string;
  /** Quien MIRA las fotos. Es otra decisión que la del director: ver `image-verification.ts`. */
  verificadorFotosId: VerificadorFotosId;
  onVerificadorFotosChange: (id: VerificadorFotosId) => void;
  onProviderChange: (provider: DirectorProviderId) => void;
  onModelChange: (model: string) => void;
  onAccountChange: (profileId: string | null) => void;
  onAvailabilityChange: (value: DirectorAvailability) => void;
  refreshToken?: number;
  disabled?: boolean;
}

export function DirectorSettingsPanel(props: Props) {
  const { providerId, modelId, onProviderChange, onModelChange, onAccountChange, onAvailabilityChange } = props;
  const { verificadorFotosId, onVerificadorFotosChange } = props;
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return typeof window === 'undefined' || window.localStorage.getItem('cipher_director_panel_collapsed_v1') !== 'false';
    } catch { return true; }
  });
  const [auth, setAuth] = useState<DirectorAuthState | null>(null);
  const [models, setModels] = useState<DirectorModelOption[]>([]);
  const [deepseekConfigured, setDeepseekConfigured] = useState(false);
  const [targetProfileId, setTargetProfileId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // ANTIGRAVITY: si está el programa `agy` y qué versión. null mientras se busca.
  const [agy, setAgy] = useState<{ encontrado: boolean; version?: string; motivo?: string } | null>(null);
  const [probandoAgy, setProbandoAgy] = useState(false);
  const [pruebaAgy, setPruebaAgy] = useState<{ ok: boolean; texto: string } | null>(null);
  const [nvidia, setNvidia] = useState<{ configurado: boolean; motivo?: string } | null>(null);
  const [probandoNvidia, setProbandoNvidia] = useState(false);
  const [pruebaNvidia, setPruebaNvidia] = useState<{ ok: boolean; texto: string } | null>(null);

  const activeProfile = auth?.profiles.find(profile => profile.id === auth.activeProfileId) || null;
  const listedModel = models.find(model => model.slug === modelId);
  // Claude, Gemini, Antigravity, NVIDIA y DeepSeek tienen una lista FIJA: un modelo de esa lista no es "no
  // disponible" aunque no salga de ningún catálogo. Antes salía así, delante del nombre bueno.
  const listaFija: readonly { id: string }[] | null = providerId === 'anthropic' ? MODELOS_CLAUDE
    : providerId === 'gemini' ? MODELOS_GEMINI : providerId === 'antigravity' ? MODELOS_ANTIGRAVITY
      : providerId === 'nvidia' ? MODELOS_NVIDIA
      : providerId === 'deepseek' ? [{ id: 'deepseek-chat' }] : null;
  const modeloConocido = listaFija ? listaFija.some(m => m.id === modelId) : !!listedModel;

  useEffect(() => {
    try { window.localStorage.setItem('cipher_director_panel_collapsed_v1', String(collapsed)); }
    catch { /* The panel remains usable when browser storage is unavailable. */ }
  }, [collapsed]);

  const refresh = useCallback(async (preferProfileId?: string | null) => {
    setLoading(true);
    try {
      const stateResult = await window.electronAPI.getDirectorState();
      if (!stateResult.success || !stateResult.state) throw new Error(stateResult.error || 'No se pudo leer el estado del director.');
      let next = stateResult.state;
      setDeepseekConfigured(!!stateResult.deepseekConfigured);
      const requestedId = preferProfileId === undefined ? next.activeProfileId : preferProfileId;
      if (requestedId && requestedId !== next.activeProfileId) {
        const chosen = await window.electronAPI.selectDirectorAccount(requestedId);
        if (chosen.success && chosen.state) next = chosen.state;
      }
      setAuth(next);
      setTargetProfileId('');
      onAccountChange(next.activeProfileId);
      if (providerId === 'chatgpt' && next.activeProfileId) {
        const catalog = await window.electronAPI.getDirectorModels(next.activeProfileId);
        setModels(catalog.success ? catalog.models || [] : []);
        if (!catalog.success) setError(catalog.error || 'No se pudo consultar el catálogo de modelos.');
        else setError('');
      } else setModels([]);
    } catch (e: any) { setError(e?.message || 'No se pudo comprobar el director.'); }
    finally { setLoading(false); }
  }, [onAccountChange, providerId]);

  useEffect(() => { void refresh(); }, [refresh]);

  // ── ANTIGRAVITY: ¿ESTÁ agy? ─────────────────────────────────────────────────────────────
  // Solo se busca el programa y se mira su versión, que no gasta cupo. Probarlo es un botón.
  const buscarProgramaAgy = useCallback(async () => {
    setAgy(null);
    try {
      const r = await window.electronAPI.antigravityComprobar({ probar: false });
      setAgy({ encontrado: !!(r.success && r.encontrado), version: r.version, motivo: r.success ? r.motivo : r.error });
    } catch (e: any) { setAgy({ encontrado: false, motivo: String(e?.message || e) }); }
  }, []);
  useEffect(() => { if (providerId === 'antigravity') void buscarProgramaAgy(); }, [buscarProgramaAgy, providerId]);

  const comprobarClaveNvidia = useCallback(async () => {
    setNvidia(null);
    try {
      const r = await window.electronAPI.nvidiaComprobar({ probar: false });
      setNvidia({ configurado: !!(r.success && r.configurado), motivo: r.success ? r.motivo : r.error });
    } catch (e: any) { setNvidia({ configurado: false, motivo: String(e?.message || e) }); }
  }, []);
  useEffect(() => { if (providerId === 'nvidia') void comprobarClaveNvidia(); }, [comprobarClaveNvidia, providerId]);
  useEffect(() => {
    if (listaFija && listaFija.length > 0 && !listaFija.some(m => m.id === modelId)) {
      onModelChange(listaFija[0].id);
    }
  }, [listaFija, modelId, onModelChange]);

  // A completed direction run only refreshes safe SIWC metadata; it never refreshes
  // the model catalog, reconnects an account, or starts another request.
  useEffect(() => {
    if (props.refreshToken === undefined || props.refreshToken === 0) return;
    let cancelled = false;
    void window.electronAPI.getDirectorState().then(result => {
      if (cancelled) return;
      if (result.success && result.state) {
        setAuth(result.state);
        setDeepseekConfigured(!!result.deepseekConfigured);
      } else if (result.error) setError(result.error);
    }).catch((cause: any) => {
      if (!cancelled) setError(cause?.message || 'No se pudo actualizar el estado del director.');
    });
    return () => { cancelled = true; };
  }, [props.refreshToken]);

  const availability = useMemo<DirectorAvailability>(() => {
    if (loading) return { ready: false, reason: 'Comprobando proveedor y modelo.' };
    if (providerId === 'deepseek') {
      if (!deepseekConfigured) return { ready: false, reason: 'DeepSeek no está configurado en el entorno de Cipher.' };
      if (modelId !== 'deepseek-chat') return { ready: false, reason: 'Elige el modelo implementado de DeepSeek.' };
      return { ready: true, reason: '' };
    }
    if (providerId === 'chatgpt') {
      if (!activeProfile?.connected) return { ready: false, reason: 'Conecta una cuenta de ChatGPT.' };
      if (!activeProfile.planUsageEnabled) return { ready: false, reason: 'Autoriza el permiso de uso de tu plan en ChatGPT.' };
      if (!models.length) return { ready: false, reason: error || 'No hay modelos disponibles para esta cuenta.' };
      if (!modelId) return { ready: false, reason: 'Selecciona un modelo de ChatGPT.' };
      if (!listedModel) return { ready: false, reason: 'El modelo guardado no está disponible; elige uno del catálogo actual.' };
      return { ready: true, reason: '' };
    }
    // ── ANTIGRAVITY: HACE FALTA EL PROGRAMA agy, NO UNA CLAVE ────────────────────────────────
    if (providerId === 'antigravity') {
      if (!agy) return { ready: false, reason: 'Buscando agy, el programa de Antigravity…' };
      if (!agy.encontrado) return { ready: false, reason: 'Falta instalar agy, el programa de Antigravity (las instrucciones están arriba).' };
      if (!modelId) return { ready: false, reason: 'Elige Gemini 4 Carbon o Gemini 4 Hydrogen.' };
      return { ready: true, reason: '' };
    }
    // ── CLAUDE Y GEMINI ENTRAN POR CLAVE, NO POR CUENTA ──────────────────────────────────────
    //
    // No hay sesión que comprobar desde aquí ni catálogo que pedir: basta con que haya un modelo
    // elegido. Si falta la clave en el `.env`, lo dice el propio pase con el nombre de la variable,
    // que es un mensaje más útil que un "no conectado" en un panel.
    if (providerId === 'nvidia') {
      if (nvidia && !nvidia.configurado) return { ready: false, reason: nvidia.motivo || 'Falta NVIDIA_API_KEY en el archivo .env.' };
      if (!modelId) return { ready: false, reason: 'Elige un modelo de NVIDIA.' };
      return { ready: true, reason: '' };
    }
    if (providerId === 'anthropic' || providerId === 'gemini') {
      if (!modelId) return { ready: false, reason: 'Elige un modelo de ' + (providerId === 'gemini' ? 'Gemini' : 'Claude') + '.' };
      return { ready: true, reason: '' };
    }
    return { ready: false, reason: 'Este proveedor todavía no está conectado.' };
  }, [activeProfile, agy, deepseekConfigured, error, listedModel, loading, modelId, models.length, nvidia, providerId]);

  useEffect(() => { onAvailabilityChange(availability); }, [availability, onAvailabilityChange]);

  const handleConnect = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await window.electronAPI.connectDirectorAccount(targetProfileId || undefined);
      if (result.state) setAuth(result.state);
      if (!result.success) setError(result.error || 'No se pudo conectar ChatGPT.');
      if (result.state?.activeProfileId) await refresh(result.state.activeProfileId);
    } catch (e: any) { setError(e?.message || 'No se pudo conectar ChatGPT.'); }
    finally { setBusy(false); }
  };

  const handleCancel = async () => {
    await window.electronAPI.cancelDirectorLogin();
    setNotice('Se solicitó cancelar el inicio de sesión.');
  };

  const handleProfileChange = async (profileId: string) => {
    setError(''); setNotice(''); setModels([]);
    const profile = auth?.profiles.find(item => item.id === profileId);
    if (!profileId) { setTargetProfileId(''); return; }
    if (profile && !profile.connected) { setTargetProfileId(profileId); return; }
    setBusy(true);
    try {
      const result = await window.electronAPI.selectDirectorAccount(profileId);
      if (!result.success || !result.state) throw new Error(result.error || 'No se pudo seleccionar la cuenta.');
      setAuth(result.state); setTargetProfileId(''); onAccountChange(result.state.activeProfileId);
      if (providerId === 'chatgpt') {
        const catalog = await window.electronAPI.getDirectorModels(profileId);
        if (catalog.success) setModels(catalog.models || []);
        else setError(catalog.error || 'No se pudo actualizar el catálogo.');
      }
    } catch (e: any) { setError(e?.message || 'No se pudo seleccionar la cuenta.'); }
    finally { setBusy(false); }
  };

  const handleDisconnect = async () => {
    if (!activeProfile) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await window.electronAPI.disconnectDirectorAccount(activeProfile.id);
      if (!result.success || !result.state) throw new Error(result.error || 'No se pudo desconectar la cuenta.');
      setAuth(result.state); setModels([]); onAccountChange(null);
      setNotice(result.revocationConfirmed ? 'Cuenta desconectada y sesión revocada.' : 'Cuenta desconectada localmente. ChatGPT no confirmó la revocación; puedes retirarla también desde sus ajustes.');
    } catch (e: any) { setError(e?.message || 'No se pudo desconectar la cuenta.'); }
    finally { setBusy(false); }
  };

  const probarAgy = async () => {
    setProbandoAgy(true); setPruebaAgy(null);
    const nombre = MODELOS_ANTIGRAVITY.find(m => m.id === modelId)?.nombre || modelId;
    try {
      const r = await window.electronAPI.antigravityComprobar({ probar: true, modelo: modelId });
      if (!r.success) setPruebaAgy({ ok: false, texto: r.error || 'No se pudo probar.' });
      else {
        setAgy({ encontrado: !!r.encontrado, version: r.version, motivo: r.motivo });
        setPruebaAgy(r.ok ? { ok: true, texto: `${nombre} respondió en ${Math.round((r.ms || 0) / 1000)} s.` }
          : { ok: false, texto: r.motivo || 'No respondió.' });
      }
    } catch (e: any) { setPruebaAgy({ ok: false, texto: String(e?.message || e) }); }
    finally { setProbandoAgy(false); }
  };

  const probarNvidia = async () => {
    setProbandoNvidia(true); setPruebaNvidia(null);
    const nombre = MODELOS_NVIDIA.find(m => m.id === modelId)?.nombre || modelId;
    try {
      const r = await window.electronAPI.nvidiaComprobar({ probar: true, modelo: modelId });
      if (!r.success) setPruebaNvidia({ ok: false, texto: r.error || 'No se pudo probar NVIDIA.' });
      else {
        setNvidia({ configurado: !!r.configurado, motivo: r.motivo });
        setPruebaNvidia(r.ok ? { ok: true, texto: `${nombre} respondió en ${((r.ms || 0) / 1000).toFixed(1)} s.` }
          : { ok: false, texto: r.motivo || 'No respondió.' });
      }
    } catch (e: any) { setPruebaNvidia({ ok: false, texto: String(e?.message || e) }); }
    finally { setProbandoNvidia(false); }
  };

  const statusText = loading ? 'Comprobando…' : providerId === 'deepseek'
    ? (deepseekConfigured ? 'Configurado en este entorno' : 'Sin configurar')
    : providerId === 'chatgpt'
      ? activeProfile
        ? activeProfile.planUsageEnabled ? 'Cuenta conectada · permiso de plan concedido' : 'Cuenta conectada · falta permiso de plan'
        : 'Cuenta sin conectar'
      : providerId === 'nvidia'
        ? (nvidia?.configurado ? 'Por clave de API (NVIDIA_API_KEY) · listo para dirigir' : nvidia ? 'Falta NVIDIA_API_KEY en .env' : 'Comprobando clave de NVIDIA…')
      : providerId === 'anthropic' ? 'Por clave de API (ANTHROPIC_API_KEY)'
        : providerId === 'gemini' ? 'Por clave de API (GEMINI_API_KEY) · nivel gratuito'
          : providerId === 'antigravity' ? (agy?.encontrado ? 'Con tu suscripción de Antigravity, por su programa agy'
            + (agy.version ? ' · ' + agy.version : '') : agy ? 'Falta el programa agy' : 'Buscando agy…')
          : 'Integración pendiente';
  const providerLabel = providerId === 'chatgpt' ? 'ChatGPT'
    : providerId === 'deepseek' ? 'DeepSeek'
    : providerId === 'nvidia' ? 'NVIDIA'
      : providerId === 'anthropic' ? 'Claude' : providerId === 'antigravity' ? 'Antigravity' : 'Gemini';
  const modelLabel = listedModel?.displayName || (providerId === 'deepseek' && modelId === 'deepseek-chat'
    ? 'DeepSeek Chat'
    // Claude, Gemini y NVIDIA no tienen catálogo OAuth que consultar: el modelo elegido ES el modelo.
    : providerId === 'nvidia' && modelId ? (MODELOS_NVIDIA.find(m => m.id === modelId)?.nombre || modelId)
    : providerId === 'antigravity' && modelId ? (MODELOS_ANTIGRAVITY.find(m => m.id === modelId)?.nombre || modelId)
    : (providerId === 'anthropic' || providerId === 'gemini') && modelId ? modelId
      : modelId ? (loading ? modelId : 'Modelo no disponible') : 'Sin modelo');
  const connectionSummary = loading ? 'Comprobando…' : providerId === 'chatgpt'
    ? activeProfile?.connected
      ? activeProfile.planUsageEnabled ? 'Conectado' : 'Falta permiso'
      : 'Sin conectar'
    : providerId === 'deepseek' ? deepseekConfigured ? 'Configurado' : 'Sin configurar'
      : providerId === 'nvidia' ? (nvidia?.configurado ? 'Clave lista' : nvidia ? 'Sin clave' : 'Comprobando…')
      : providerId === 'anthropic' || providerId === 'gemini' ? 'Por clave'
        : providerId === 'antigravity' ? (agy?.encontrado ? 'agy listo' : agy ? 'Sin agy' : 'Buscando agy…') : 'Pendiente';
  const last = auth?.lastInference;

  return <section className="mx-2 my-2 rounded-xl border border-[#3a3a3c] bg-[#151517] overflow-hidden">
    <button type="button" aria-expanded={!collapsed} aria-controls="director-settings-details"
      onClick={() => setCollapsed(value => !value)}
      className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500">
      <ChevronDown className={`h-3.5 w-3.5 flex-shrink-0 text-slate-400 transition-transform ${collapsed ? '-rotate-90' : ''}`} />
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-300">Director del montaje</span>
        {collapsed && <span className="block truncate text-[9px] text-slate-400" title={`${providerLabel} · ${modelLabel} · ${connectionSummary}`}>
          {providerLabel} · {modelLabel} · {connectionSummary}
        </span>}
      </span>
    </button>
    {collapsed && !!error && <div role="alert" className="px-3 pb-2 text-[9px] leading-snug text-rose-300 break-words">{error}</div>}
    <div id="director-settings-details" hidden={collapsed} className="px-3 pb-3 space-y-2.5">
    <label className="block space-y-1">
      <span className="text-[9px] text-slate-500">Proveedor del director</span>
      <select value={providerId} disabled={props.disabled} onChange={e => {
          const next = e.target.value as DirectorProviderId;
          const pref = normalizeDirectorPreference(next, '');
          onProviderChange(pref.providerId);
          onModelChange(pref.modelId);
        }}
        className="w-full rounded-md border border-[#3a3a3c] bg-[#1c1c1e] px-2 py-1.5 text-[10px] text-slate-200">
        {/* SALE DE LA LISTA COMPARTIDA, no de una copia escrita aquí. Estaban a mano y con
            `disabled`, así que activar Claude y Gemini en `DIRECTOR_PROVIDERS` no bastaba: el
            desplegable seguía diciendo "próximamente" y no se podían elegir. */}
        {DIRECTOR_PROVIDERS.map(p => (
          <option key={p.id} value={p.id} disabled={p.status !== 'available'}>
            {p.label}{p.id === 'nvidia' ? ' · API predeterminado' : p.id === 'chatgpt' ? ' · Sign in with ChatGPT' : p.id === 'gemini' ? ' · gratis' : p.id === 'antigravity' ? ' · tu suscripción' : ''}
          </option>
        ))}
      </select>
    </label>
    <label className="block space-y-1">
      <span className="text-[9px] text-slate-500">Modelo del proveedor</span>
      <select value={modelId} disabled={props.disabled || loading || (providerId === 'chatgpt' && models.length === 0)}
        onChange={e => onModelChange(e.target.value)}
        className="w-full rounded-md border border-[#3a3a3c] bg-[#1c1c1e] px-2 py-1.5 text-[10px] text-slate-200">
        {!modelId && <option value="">Selecciona un modelo</option>}
        {modelId && !modeloConocido && <option value={modelId}>No disponible: {modelId}</option>}
        {providerId === 'deepseek' && <option value="deepseek-chat">DeepSeek Chat · deepseek-chat</option>}
        {providerId === 'chatgpt' && models.map(model => <option key={model.slug} value={model.slug}>{model.displayName} · {model.slug}</option>)}
        {/* Claude y Gemini entran por clave de API, así que no hay catálogo que consultarle a una
            cuenta: los modelos útiles se listan aquí. El de VISIÓN (que mira las imágenes) es otro
            y lo elige Cipher, porque son ~54 llamadas por vídeo y tiene sus propios límites. */}
        {providerId === 'anthropic' && MODELOS_CLAUDE.map(m =>
          <option key={m.id} value={m.id}>{m.nombre} · {m.id}</option>)}
        {providerId === 'gemini' && MODELOS_GEMINI.map(m =>
          <option key={m.id} value={m.id}>{m.nombre} · {m.id}</option>)}
        {providerId === 'nvidia' && MODELOS_NVIDIA.map(m =>
          <option key={m.id} value={m.id}>{m.nombre} · {m.id}</option>)}
        {providerId === 'antigravity' && MODELOS_ANTIGRAVITY.map(m =>
          <option key={m.id} value={m.id}>{m.nombre} · {m.id}</option>)}
      </select>
    </label>
    <div className="text-[9px] text-slate-400">{statusText}</div>
    {/* ── DEEPSEEK NO PUEDE DIRIGIR, Y HASTA AHORA NO SE DECIA ────────────────────────────────
        `orchestrator.ts` lo rechaza por escrito ("Visuales requiere ChatGPT, Claude o Gemini"),
        y la interfaz, en vez de avisar, lo cambiaba por ChatGPT por detrás (`main.tsx`). Así que
        se podía tener DeepSeek elegido y creer que dirigía. Se queda en la lista -- es el valor
        por defecto de todos los proyectos guardados y quitarlo es otra decisión -- pero lo dice. */}
    {providerId === 'deepseek' && (
      <div role="note" className="rounded-md border border-amber-500/30 bg-amber-500/[0.07] px-2 py-1.5 text-[9px] leading-snug text-amber-200/90">
        DeepSeek no puede dirigir los visuales: esa parte la dirige ChatGPT, y hace falta su sesión activa.
        Para dirigir con clave propia, elige Claude o Gemini.
      </div>
    )}
    {/* ── ANTIGRAVITY: LO QUE HACE Y LO QUE FALTA ───────────────────────────────────────────────
        Dirige con la suscripción de John por el programa oficial `agy`, sin tocar su sesión. Las
        fotos las siguen mirando DeepSeek o Jev. Probar gasta una pregunta de una palabra. */}
    {providerId === 'nvidia' && (
      <div role="note" className="space-y-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/[0.07] px-2 py-1.5 text-[9px] leading-snug text-emerald-200/90">
        <div>Dirige con tu clave de NVIDIA NIM API (en partes de 16 escenas, 2 a la vez). Las fotos las siguen mirando DeepSeek o Jev.</div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={probandoNvidia || props.disabled || !modelId} onClick={() => void probarNvidia()}
            className="rounded-md border border-emerald-400/40 px-2 py-1 text-[9px] font-semibold text-emerald-100 disabled:opacity-50">
            {probandoNvidia ? 'Probando…' : 'Probar NVIDIA'}
          </button>
          {pruebaNvidia && <span className={pruebaNvidia.ok ? 'text-emerald-300' : 'text-rose-300'}>{pruebaNvidia.texto}</span>}
        </div>
      </div>
    )}
    {providerId === 'antigravity' && (
      <div role="note" className="space-y-1.5 rounded-md border border-sky-500/30 bg-sky-500/[0.07] px-2 py-1.5 text-[9px] leading-snug text-sky-200/90">
        <div>Dirige con tu suscripción de Antigravity a través de su programa oficial agy: CIPHER no toca tu sesión ni tus claves. Las fotos las siguen mirando DeepSeek o Jev.</div>
        {agy && !agy.encontrado && <div className="space-y-1">
          <div>Para instalarlo, abre PowerShell y escribe: <code className="select-all break-all text-sky-100">irm https://antigravity.google/cli/install.ps1 | iex</code>. Después escribe <code className="text-sky-100">agy</code> una vez para entrar con tu cuenta.</div>
          <button type="button" onClick={() => void buscarProgramaAgy()}
            className="rounded-md border border-sky-400/40 px-2 py-1 text-[9px] font-semibold text-sky-100">Ya lo instalé: buscar otra vez</button>
        </div>}
        {agy?.encontrado && <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={probandoAgy || props.disabled || !modelId} onClick={() => void probarAgy()}
            className="rounded-md border border-sky-400/40 px-2 py-1 text-[9px] font-semibold text-sky-100 disabled:opacity-50">
            {probandoAgy ? 'Probando…' : 'Probar Antigravity'}
          </button>
          {pruebaAgy && <span className={pruebaAgy.ok ? 'text-emerald-300' : 'text-rose-300'}>{pruebaAgy.texto}</span>}
        </div>}
      </div>
    )}
    {/* ── QUIEN MIRA LAS FOTOS ────────────────────────────────────────────────────────────────
        Es la decisión donde está el dinero y el tiempo (~234 llamadas por vídeo) y hasta el
        4-11-2026 no se podía tomar: miraba DeepSeek porque había clave suya. */}
    <label className="block space-y-1 border-t border-white/[0.06] pt-2.5">
      <span className="text-[9px] text-slate-500">Quien mira las fotos</span>
      <select value={verificadorFotosId} disabled={props.disabled}
        onChange={e => onVerificadorFotosChange(e.target.value as VerificadorFotosId)}
        className="w-full rounded-md border border-[#3a3a3c] bg-[#1c1c1e] px-2 py-1.5 text-[10px] text-slate-200">
        {VERIFICADORES_FOTOS.map(v => (
          <option key={v.id} value={v.id} disabled={v.estado !== 'disponible'}>
            {v.etiqueta}{v.estado === 'pendiente' ? ' · aún no' : ''}
          </option>
        ))}
      </select>
      <span className="block text-[9px] leading-snug text-slate-400">
        {VERIFICADORES_FOTOS.find(v => v.id === verificadorFotosId)?.detalle}
      </span>
    </label>
    {providerId === 'chatgpt' && <>
      <label className="block space-y-1">
        <span className="text-[9px] text-slate-500">Cuenta ChatGPT</span>
        <select value={targetProfileId || auth?.activeProfileId || ''} disabled={busy || loading}
          onChange={e => void handleProfileChange(e.target.value)}
          className="w-full rounded-md border border-[#3a3a3c] bg-[#1c1c1e] px-2 py-1.5 text-[10px] text-slate-200">
          <option value="">Selecciona cuenta</option>
          {auth?.profiles.map(profile => <option key={profile.id} value={profile.id}>
            {profile.email}{profile.connected ? '' : ' · desconectada'}
          </option>)}
        </select>
      </label>
      {activeProfile && <div className="text-[9px] text-slate-500">Cuenta activa: <span className="text-slate-300">{activeProfile.email}</span></div>}
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => void handleConnect()}
          className="flex-1 rounded-md bg-indigo-600 px-2 py-1.5 text-[9px] font-semibold text-white disabled:opacity-50">
          {busy ? 'Conectando…' : activeProfile?.planUsageEnabled ? 'Añadir cuenta' : activeProfile ? 'Autorizar / reconectar' : targetProfileId ? 'Reconectar cuenta' : 'Conectar con ChatGPT'}
        </button>
        {busy && <button type="button" onClick={() => void handleCancel()} className="rounded-md border border-slate-600 px-2 py-1.5 text-[9px] text-slate-200">Cancelar</button>}
        {activeProfile && <button type="button" disabled={busy} onClick={() => void handleDisconnect()}
          className="rounded-md border border-slate-600 px-2 py-1.5 text-[9px] text-slate-200 disabled:opacity-50">Desconectar</button>}
      </div>
      {auth?.profiles.length ? <div className="text-[9px] text-slate-500">{models.length} modelos visibles para la cuenta seleccionada. El catálogo se actualiza al cambiar de cuenta.</div> : null}
      {last ? <div className="text-[9px] text-slate-500 break-words">
        Última solicitud global (no acredita el origen de este plan): {{ completed: 'respuesta recibida', failed: 'fallida', cancelled: 'cancelada' }[last.status || 'completed']} · solicitado {last.model}
        {last.actualModelId ? ` · devuelto ${last.actualModelId}` : ''} · {new Date(last.completedAt).toLocaleString()} · {last.durationMs} ms
        {last.totalTokens !== undefined ? ` · ${last.totalTokens} tokens` : ' · uso no informado'}
        {last.providerRequestId ? ` · solicitud ${last.providerRequestId}` : ''}
        {last.providerResponseId ? ` · respuesta ${last.providerResponseId}` : ''}
        {last.errorCode ? ` · ${last.errorCode}` : ''}
      </div> : <div className="text-[9px] text-slate-500">Última solicitud global: sin registro.</div>}
    </>}
    {providerId === 'deepseek' && <div className="text-[9px] text-slate-500">Modelo configurado: deepseek-chat.</div>}
    {!availability.ready && availability.reason && <div className="text-[9px] text-amber-300">{availability.reason}</div>}
    {!!error && <div role="alert" className="text-[9px] text-rose-300">{error}</div>}
    {!!notice && <div className="text-[9px] text-emerald-300">{notice}</div>}
    {providerId === 'chatgpt' && <a href="https://chatgpt.com/#settings/Usage" target="_blank" rel="noreferrer" className="block text-[9px] text-indigo-300 underline">Revisar uso y permisos en ChatGPT</a>}
    </div>
  </section>;
}
