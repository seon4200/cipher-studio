import React, { useCallback, useEffect, useState } from 'react';
import type { EstadoPublicar, PaginaPublicable } from '../../../shared/publicar';

/**
 * APARTADO PUBLICAR · Facebook (imágenes y vídeo)
 *
 * FASE 2 — LA CONEXIÓN YA ES REAL. La pestaña «Páginas» habla con Facebook de verdad: lee
 * los permisos concedidos y las Páginas que administras, y las guarda cifradas.
 *
 * Lo que TODAVÍA no envía nada: las pestañas Imágenes y Vídeo (sus botones siguen
 * desactivados) y la lista de «Programadas», que aún muestra datos de muestra. Eso es la
 * fase 3. Mientras tanto la franja de arriba lo dice, para que la pantalla no prometa algo
 * que no hace.
 *
 * El token NUNCA llega aquí: el proceso principal devuelve `EstadoPublicar`, que por su tipo
 * no puede llevarlo. Y el token de usuario que se pega para conectar se borra de este estado
 * de React en cuanto Facebook contesta.
 *
 * Decisión que gobierna la pestaña «Programadas»: CIPHER no guarda cola, ni copia del
 * archivo, ni base de datos de publicaciones. Una vez programado, el post vive en los
 * servidores de Facebook y esa lista se LEE de allí. La verdad es la suya.
 */

type Pestana = 'paginas' | 'imagenes' | 'video' | 'programadas';
type Cuando = 'ahora' | 'programar';

interface Props {
  onClose: () => void;
}

interface ProgramadaDeMuestra {
  id: string;
  tipo: 'imagen' | 'video';
  pagina: string;
  texto: string;
  cuando: string;
  dentroDe: string;
}

/** Datos de muestra. Se borran en la fase 3, cuando esta lista se lea de Facebook. */
const PROGRAMADAS_DE_MUESTRA: ProgramadaDeMuestra[] = [
  { id: 'p1', tipo: 'imagen', pagina: 'Tu Página', texto: 'El gancho del guion entra aquí y lo editas antes de enviarlo.', cuando: '8 nov · 19:00', dentroDe: 'en 3 días' },
  { id: 'p2', tipo: 'video', pagina: 'Tu Página', texto: 'El título corto del vídeo', cuando: '9 nov · 20:30', dentroDe: 'en 4 días' },
  { id: 'p3', tipo: 'imagen', pagina: 'Otra Página', texto: 'El texto que escribiste para esta Página.', cuando: '11 nov · 08:00', dentroDe: 'en 6 días' },
];

/**
 * Los permisos que hay que marcar en el Graph API Explorer. Esta lista se gana a golpes:
 *
 * - `publish_video` ESTUVO aquí y se quitó el 5-11-2026. Meta ya no lo ofrece en el caso de
 *   uso «Administrar todos los aspectos de tu página», así que pedirlo mandaba a buscar una
 *   casilla que no existe. El vídeo en una Página va por `pages_manage_posts`, igual que una foto.
 * - `business_management` ENTRÓ el 5-11-2026. Sin él, Facebook no lista las Páginas que
 *   pertenecen a un portfolio comercial: devolvía una sola Página de tres y sin explicar por qué.
 */
const PERMISOS_QUE_PEDIR = 'pages_show_list, pages_manage_posts, pages_read_engagement, business_management';

/* ─────────────────────────── piezas pequeñas ─────────────────────────── */

const IconoPagina = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V4s-1 1-4 1-5-2-8-2-4 1-4 1z" /><path d="M4 22v-7" />
  </svg>
);

const IconoImagen = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" />
  </svg>
);

const IconoVideo = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m10 8 6 4-6 4z" /><circle cx="12" cy="12" r="9" />
  </svg>
);

const IconoCalendario = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4" /><path d="M8 2v4" /><path d="M3 10h18" />
  </svg>
);

const IconoReleer = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 3v6h-6" />
  </svg>
);

const IconoCandado = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="10" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const Etiqueta = ({ children }: { children: React.ReactNode }) => (
  <span className="mb-[7px] block text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">{children}</span>
);

const SelloVerde = ({ children }: { children: React.ReactNode }) => (
  <span className="rounded-full border border-emerald-500/45 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">{children}</span>
);

const SelloAmbar = ({ children }: { children: React.ReactNode }) => (
  <span className="rounded-full border border-amber-500/45 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">{children}</span>
);

const Aviso = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center gap-2.5 border-b border-amber-500/30 bg-amber-500/[0.07] px-6 py-2.5">
    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
    <p className="text-[11px] leading-relaxed text-amber-200/90">{children}</p>
  </div>
);

const Fallo = ({ texto }: { texto: string }) => (
  <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-[11.5px] leading-relaxed text-rose-200">
    {texto}
  </p>
);

/** Un trozo de nombre técnico dentro de una frase. */
const Mono = ({ children }: { children: React.ReactNode }) => (
  <code className="rounded border border-[#3a3a3c] bg-[#1C1C1E] px-1.5 py-0.5 font-mono text-[11px] text-slate-300">{children}</code>
);

/**
 * Un paso de «dónde sacar el token». Vive en el panel y no en la documentación a propósito:
 * esto se hace una vez cada muchos meses, y para entonces nadie se acuerda del tercer paso
 * —el que hace que el token dure— que es justo el que todo el mundo se salta.
 */
const PasoToken = ({ numero, aviso, children }: { numero: number; aviso?: boolean; children: React.ReactNode }) => (
  <li className="flex gap-3">
    <span className={`mt-px flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${aviso
      ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
      : 'border-[#3a3a3c] bg-[#1C1C1E] text-slate-300'}`}>
      {numero}
    </span>
    <div className="text-[11.5px] leading-relaxed text-slate-400">{children}</div>
  </li>
);

const BotonEnviar = ({ children }: { children: React.ReactNode }) => (
  <button
    type="button"
    disabled
    title="Llega en el siguiente paso"
    className="mt-auto flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-[10px] border border-sky-400/40 bg-sky-700/40 px-3 py-3 text-[12.5px] font-bold text-white/60"
  >
    <IconoCalendario size={15} />
    {children}
  </button>
);

const PastillaCuando = ({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={activa}
    className={`rounded-[9px] border px-[15px] py-[9px] text-[11.5px] font-bold transition-all ${activa
      ? 'border-sky-500 bg-sky-500/[0.16] text-sky-300 shadow-[0_0_12px_rgba(14,165,233,0.28)]'
      : 'border-[#3a3a3c] bg-[#242426] text-slate-400 hover:text-slate-200'}`}
  >
    {children}
  </button>
);

const BloqueProgramar = ({ idFecha, idHora, fecha, hora, nota }: {
  idFecha: string; idHora: string; fecha: string; hora: string; nota: string;
}) => (
  <div className="rounded-[11px] border border-[#3a3a3c] bg-[#242426] p-[13px]">
    <div className="flex gap-3">
      <div className="grow">
        <label htmlFor={idFecha} className="mb-[5px] block text-[10.5px] text-slate-400">Fecha</label>
        <input type="date" id={idFecha} defaultValue={fecha}
          className="w-full rounded-lg border border-slate-600 bg-[#1C1C1E] px-2.5 py-2 text-xs text-slate-100" />
      </div>
      <div className="grow">
        <label htmlFor={idHora} className="mb-[5px] block text-[10.5px] text-slate-400">Hora</label>
        <input type="time" id={idHora} defaultValue={hora}
          className="w-full rounded-lg border border-slate-600 bg-[#1C1C1E] px-2.5 py-2 text-xs text-slate-100" />
      </div>
    </div>
    <p className="mt-[11px] text-[10.5px] leading-relaxed text-slate-400">{nota}</p>
  </div>
);

const NotaPuntoDeVerdad = () => (
  <div className="mt-auto rounded-[11px] border border-sky-500/35 bg-sky-500/[0.07] p-[13px]">
    <div className="mb-1.5 text-[11px] font-bold text-sky-300">Qué pasará al pulsar</div>
    <p className="text-[10.5px] leading-[1.65] text-slate-300">
      El archivo viajará a Facebook y el post programado quedará guardado en <strong className="text-slate-100">sus</strong> servidores.
      CIPHER no se queda con una copia ni con una cola: puedes cerrar la app y saldrá igual.
    </p>
  </div>
);

/** Sin Páginas conectadas no hay a dónde publicar: se dice y se manda a la pestaña Páginas. */
const SinConexion = ({ onIr }: { onIr: () => void }) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#3a3a3c] bg-[#242426] text-slate-400">
      <IconoPagina />
    </div>
    <p className="max-w-[420px] text-[12.5px] leading-relaxed text-slate-400">
      Todavía no hay Páginas conectadas, así que no hay a dónde publicar.
    </p>
    <button type="button" onClick={onIr}
      className="rounded-[9px] border border-sky-500 bg-sky-500/[0.16] px-4 py-2 text-[11.5px] font-bold text-sky-300 hover:bg-sky-500/25">
      Ir a Páginas
    </button>
  </div>
);

const SelectorDePagina = ({ id, paginas }: { id: string; paginas: PaginaPublicable[] }) => (
  <div>
    <label htmlFor={id} className="mb-[7px] block text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">
      Página de destino
    </label>
    <select id={id} className="w-full rounded-[9px] border border-[#3a3a3c] bg-[#242426] px-3 py-2.5 text-[12.5px] text-slate-100">
      {paginas.map(p => (
        <option key={p.id} value={p.id} disabled={!p.puedePublicar}>
          {p.nombre}{p.puedePublicar ? '' : ' — no puedes publicar en esta'}
        </option>
      ))}
    </select>
  </div>
);

const fechaLegible = (iso: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('es-CO', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
};

/* ─────────────────────────── el panel ─────────────────────────── */

export function PublicarPanel({ onClose }: Props) {
  const [pestana, setPestana] = useState<Pestana>('paginas');
  const [estado, setEstado] = useState<EstadoPublicar | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string>('');
  const [trabajando, setTrabajando] = useState<boolean>(false);
  const [pidiendoToken, setPidiendoToken] = useState<boolean>(false);
  const [cuandoImagen, setCuandoImagen] = useState<Cuando>('programar');
  const [cuandoVideo, setCuandoVideo] = useState<Cuando>('programar');

  const refrescar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const r = await window.electronAPI.publicarEstado();
      if (r.success && r.estado) setEstado(r.estado);
      else setError(r.error || 'No se pudo leer el estado de Publicar.');
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { void refrescar(); }, [refrescar]);

  const conectar = async () => {
    setTrabajando(true);
    setError(null);
    try {
      const r = await window.electronAPI.publicarConectar({ userToken: token });
      // El token se borra en cuanto Facebook contesta, pase lo que pase.
      setToken('');
      if (r.success && r.estado) {
        setEstado(r.estado);
        setPidiendoToken(false);
      } else {
        setError(r.error || 'No se pudo conectar con Facebook.');
      }
    } catch (e: any) {
      setToken('');
      setError(String(e?.message || e));
    } finally {
      setTrabajando(false);
    }
  };

  const elegirActiva = async (idPagina: string) => {
    setError(null);
    try {
      const r = await window.electronAPI.publicarActiva({ idPagina });
      if (r.success && r.estado) setEstado(r.estado);
      else setError(r.error || 'No se pudo cambiar la Página activa.');
    } catch (e: any) {
      setError(String(e?.message || e));
    }
  };

  const desconectar = async () => {
    setTrabajando(true);
    setError(null);
    try {
      const r = await window.electronAPI.publicarDesconectar();
      if (r.success && r.estado) setEstado(r.estado);
      else setError(r.error || 'No se pudo desconectar.');
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setTrabajando(false);
    }
  };

  const conectado = !!estado?.conectado;
  const paginas = estado?.paginas ?? [];
  const sinCifrado = !!estado && !estado.cifradoDisponible;
  // Páginas que Facebook listó pero sin darnos su llave. No se tapan: se explican.
  const sinToken = estado?.sinToken ?? [];

  const pestanas: { clave: Pestana; texto: string; icono: React.ReactNode }[] = [
    { clave: 'paginas', texto: 'Páginas', icono: <IconoPagina /> },
    { clave: 'imagenes', texto: 'Imágenes', icono: <IconoImagen /> },
    { clave: 'video', texto: 'Vídeo', icono: <IconoVideo /> },
    { clave: 'programadas', texto: 'Programadas', icono: <IconoCalendario /> },
  ];

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="publicar-title"
        className="flex h-[min(760px,92vh)] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl border border-[#3a3a3c] bg-[#1C1C1E] shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-[#3a3a3c] px-6 py-[18px]">
          <div className="flex items-center gap-3">
            <div className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] border border-sky-500 bg-sky-500/[0.16] text-sky-300">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 2 11 13" /><path d="M22 2l-7 20-4-9-9-4z" />
              </svg>
            </div>
            <div>
              <h2 id="publicar-title" className="text-[15px] font-bold tracking-tight text-white">Publicar</h2>
              <p className="mt-0.5 text-[11px] text-slate-400">Facebook · publica y programa sin salir de CIPHER</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Cerrar"
            className="flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-[#3a3a3c] bg-[#242426] text-slate-400 hover:text-white">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18" /><path d="M6 6l12 12" />
            </svg>
          </button>
        </header>

        <Aviso>
          {conectado
            ? 'Conexión lista: las Páginas son reales. Enviar imágenes y vídeo llega en el siguiente paso, así que esos botones siguen desactivados.'
            : 'Todavía sin conectar. Empieza por la pestaña Páginas.'}
        </Aviso>

        <nav aria-label="Secciones de Publicar" className="flex shrink-0 gap-2 border-b border-[#3a3a3c] px-6 py-3">
          {pestanas.map(p => (
            <button
              key={p.clave}
              type="button"
              onClick={() => setPestana(p.clave)}
              aria-current={pestana === p.clave ? 'page' : undefined}
              className={`inline-flex items-center gap-[7px] rounded-[9px] border px-3.5 py-2 text-[11px] font-bold transition-all ${pestana === p.clave
                ? 'border-sky-500 bg-sky-500/[0.16] text-sky-300 shadow-[0_0_12px_rgba(14,165,233,0.3)]'
                : 'border-[#3a3a3c] bg-[#242426] text-slate-400 hover:text-slate-200'}`}
            >
              {p.icono}
              {p.texto}
            </button>
          ))}
        </nav>

        {/* ───────────── Páginas ───────────── */}
        {pestana === 'paginas' && (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
            {cargando && <p role="status" className="text-[12.5px] text-slate-300">Leyendo lo que hay guardado…</p>}
            {error && <Fallo texto={error} />}
            {sinCifrado && (
              <Fallo texto="El cifrado de Windows no está disponible en esta sesión. Sin él no se guarda ningún token: preferimos no conectar antes que dejarlos en claro." />
            )}

            {sinToken.length > 0 && (
              <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/[0.08] p-3.5">
                <div className="mb-1.5 text-xs font-bold text-amber-300">
                  Facebook no dio la llave de {sinToken.length === 1 ? 'una Página' : `${sinToken.length} Páginas`}
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  <strong className="text-slate-100">{sinToken.join(', ')}</strong> {sinToken.length === 1 ? 'aparece' : 'aparecen'} en
                  tu cuenta, pero Facebook no entregó su token, así que no {sinToken.length === 1 ? 'se puede' : 'se pueden'} publicar
                  desde aquí. Suele pasar cuando la Página pertenece a un portfolio comercial. Al generar el token marca también{' '}
                  <code className="font-mono text-[11px] text-slate-200">business_management</code> y usa «Volver a leer».
                </p>
              </div>
            )}

            {!cargando && (!conectado || pidiendoToken) && (
              <section className="rounded-xl border border-[#3a3a3c] bg-[#242426] p-[18px]">
                <h3 className="text-[12.5px] font-bold text-white">
                  {conectado ? 'Volver a leer tus Páginas' : 'Conectar con Facebook'}
                </h3>
                <p className="mt-2 max-w-[760px] text-[11.5px] leading-relaxed text-slate-400">
                  Pega un token de usuario de larga duración. Se usa una sola vez, para preguntarle a Facebook qué Páginas
                  administras, y <strong className="text-slate-200">no se guarda</strong>: lo que se guarda cifrado es el token
                  de cada Página, que no caduca.
                </p>

                <ol className="mt-4 flex max-w-[760px] flex-col gap-3">
                  <PasoToken numero={1}>
                    Entra en <Mono>developers.facebook.com</Mono>, abre tu app y ve al <strong className="text-slate-200">Graph API Explorer</strong>.
                  </PasoToken>
                  <PasoToken numero={2}>
                    Marca estos cuatro permisos y pulsa <strong className="text-slate-200">Generate Access Token</strong>:
                    <code className="mt-2 block rounded-lg border border-[#3a3a3c] bg-[#1C1C1E] px-3 py-2 font-mono text-[11px] text-slate-300">
                      {PERMISOS_QUE_PEDIR}
                    </code>
                  </PasoToken>
                  <PasoToken numero={3} aviso>
                    Lleva ese token al <strong className="text-slate-200">Access Token Debugger</strong> y pulsa{' '}
                    <strong className="text-slate-200">Extend Access Token</strong>. Es el paso que casi todo el mundo se
                    salta: sin él, el token caduca en unas horas y aquí verás el error 190.
                  </PasoToken>
                </ol>

                <label htmlFor="token-publicar" className="mt-3.5 mb-[7px] block text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">
                  Token de usuario
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    id="token-publicar"
                    value={token}
                    onChange={e => setToken(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Se pega aquí y no se vuelve a mostrar"
                    className="grow rounded-[9px] border border-[#3a3a3c] bg-[#1C1C1E] px-3 py-2.5 font-mono text-[12px] text-slate-100 placeholder:font-sans placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => void conectar()}
                    disabled={trabajando || !token.trim() || sinCifrado}
                    className="shrink-0 rounded-[9px] border border-sky-400 bg-sky-600 px-4 py-2.5 text-[12px] font-bold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:border-slate-600 disabled:bg-[#2e2e30] disabled:text-slate-500"
                  >
                    {trabajando ? 'Leyendo…' : 'Leer mis Páginas'}
                  </button>
                  {conectado && (
                    <button type="button" onClick={() => { setPidiendoToken(false); setToken(''); }}
                      className="shrink-0 rounded-[9px] border border-slate-600 px-3 py-2.5 text-[12px] font-bold text-slate-400 hover:text-slate-200">
                      Dejarlo
                    </button>
                  )}
                </div>
              </section>
            )}

            {conectado && !pidiendoToken && (
              <section className="flex items-start justify-between gap-6 rounded-xl border border-[#3a3a3c] bg-[#242426] px-[18px] py-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] border border-emerald-400 bg-emerald-400/[0.14] text-emerald-400">
                    <IconoCandado />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-[12.5px] font-bold text-white">Conexión establecida</h3>
                      <SelloVerde>{paginas.length === 1 ? '1 Página' : paginas.length + ' Páginas'}</SelloVerde>
                      {estado?.puedePublicar ? <SelloVerde>puede publicar</SelloVerde> : <SelloAmbar>sin permiso para publicar</SelloAmbar>}
                    </div>
                    <p className="mt-1.5 max-w-[620px] text-[11.5px] leading-relaxed text-slate-400">
                      El token de cada Página está cifrado con el almacén de Windows y vive solo en este equipo. No está en
                      el <code className="font-mono text-[11px] text-slate-300">.env</code>, no viaja al repositorio y no sale
                      del proceso principal: esta pantalla solo ha recibido el nombre y el id.
                      {estado?.guardadoEn ? ' Leído el ' + fechaLegible(estado.guardadoEn) + '.' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => setPidiendoToken(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#3a3a3c] bg-[#2e2e30] px-3 py-2 text-[11px] font-bold text-slate-300 hover:text-white">
                    <IconoReleer />
                    Volver a leer
                  </button>
                  <button type="button" onClick={() => void desconectar()} disabled={trabajando}
                    className="rounded-lg border border-slate-600 px-3 py-2 text-[11px] font-bold text-slate-400 hover:border-rose-500/60 hover:text-rose-300 disabled:cursor-not-allowed">
                    Desconectar
                  </button>
                </div>
              </section>
            )}

            {conectado && (
              <>
                <div className="flex items-baseline justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-slate-300">Tus Páginas</h3>
                  <p className="text-[11px] text-slate-400">La marcada es la que proponen las pestañas Imágenes y Vídeo</p>
                </div>

                <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
                  <legend className="sr-only">Página activa</legend>
                  {paginas.map((p, i) => {
                    const marcada = estado?.activa === p.id;
                    return (
                      <label
                        key={p.id}
                        htmlFor={`pagina-${p.id}`}
                        className={`flex cursor-pointer items-center gap-3.5 rounded-xl border px-4 py-[13px] transition-all ${marcada
                          ? 'border-sky-500 bg-sky-500/10 shadow-[0_0_12px_rgba(14,165,233,0.18)]'
                          : 'border-[#3a3a3c] bg-[#242426]'}`}
                      >
                        <input
                          type="radio"
                          id={`pagina-${p.id}`}
                          name="pagina-activa"
                          checked={marcada}
                          onChange={() => void elegirActiva(p.id)}
                          className="h-4 w-4 shrink-0 accent-sky-500"
                        />
                        <div className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border text-[13px] font-bold ${marcada
                          ? 'border-sky-500 bg-sky-950 text-sky-300'
                          : 'border-slate-600 bg-[#2e2e30] text-slate-300'}`}>
                          {i + 1}
                        </div>
                        <div className="min-w-0 grow">
                          <div className="truncate text-[13px] font-bold text-slate-100">{p.nombre}</div>
                          <div className="mt-[3px] font-mono text-[11px] text-slate-400">id {p.id}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          {p.puedePublicar
                            ? <SelloVerde>Puedes publicar</SelloVerde>
                            : <SelloAmbar>Sin permiso para publicar aquí</SelloAmbar>}
                          {marcada && (
                            <span className="rounded-full border border-sky-500 bg-sky-500/[0.16] px-2.5 py-[3px] text-[10.5px] font-bold text-sky-300">Activa</span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </fieldset>

                <p className="mt-auto border-t border-[#3a3a3c] pt-3.5 text-[11px] leading-relaxed text-slate-400">
                  Llegaron de una sola lectura de tu cuenta, y cada una trae su propio token. Añadir o quitar una Página se
                  hace en Facebook: aquí solo se vuelve a leer. El sello de cada fila es lo que Facebook dice que puedes
                  hacer en ella, no lo que pediste.
                </p>
              </>
            )}
          </div>
        )}

        {/* ───────────── Imágenes ───────────── */}
        {pestana === 'imagenes' && (!conectado ? <SinConexion onIr={() => setPestana('paginas')} /> : (
          <div className="flex min-h-0 flex-1 gap-[22px] overflow-y-auto px-6 py-[18px]">
            <div className="flex min-w-0 grow flex-col gap-3.5">
              <SelectorDePagina id="destino-imagen" paginas={paginas} />

              <div>
                <Etiqueta>Imagen</Etiqueta>
                <div className="flex items-center gap-3 rounded-[11px] border border-[#3a3a3c] bg-[#242426] p-[11px]">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-600 bg-[#2e2e30] text-slate-400">
                    <IconoImagen size={20} />
                  </div>
                  <div className="min-w-0 grow">
                    <div className="text-[12.5px] font-semibold text-slate-100">Ninguna elegida todavía</div>
                    <div className="mt-[3px] text-[11px] text-slate-400">Se podrá traer del proyecto abierto o del disco</div>
                  </div>
                  <div className="flex shrink-0 gap-[7px]">
                    <button type="button" disabled className="cursor-not-allowed rounded-lg border border-[#3a3a3c] bg-[#2e2e30] px-[11px] py-[7px] text-[11px] font-bold text-slate-500">Del proyecto</button>
                    <button type="button" disabled className="cursor-not-allowed rounded-lg border border-slate-600 px-[11px] py-[7px] text-[11px] font-bold text-slate-500">Del disco</button>
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-[7px] flex items-center justify-between">
                  <label htmlFor="texto-imagen" className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">Texto del post</label>
                  <button type="button" disabled className="cursor-not-allowed rounded-md border border-sky-500/30 bg-sky-500/[0.08] px-2.5 py-1 text-[10.5px] font-bold text-sky-300/50">
                    Traer del guion
                  </button>
                </div>
                <textarea id="texto-imagen" rows={3}
                  placeholder="El gancho del guion entrará aquí y lo editas antes de enviarlo."
                  className="w-full resize-none rounded-[9px] border border-[#3a3a3c] bg-[#242426] px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-100 placeholder:text-slate-500" />
              </div>

              <div>
                <Etiqueta>Cuándo</Etiqueta>
                <div className="mb-3 flex gap-2">
                  <PastillaCuando activa={cuandoImagen === 'ahora'} onClick={() => setCuandoImagen('ahora')}>Publicar ahora</PastillaCuando>
                  <PastillaCuando activa={cuandoImagen === 'programar'} onClick={() => setCuandoImagen('programar')}>Programar</PastillaCuando>
                </div>
                {cuandoImagen === 'programar' && (
                  <BloqueProgramar
                    idFecha="fecha-imagen" idHora="hora-imagen" fecha="2026-11-08" hora="19:00"
                    nota="Hora de Bogotá (UTC−5); se enviará en UTC. Lo antes posible son 10 minutos a partir de ahora. Si Facebook rechaza la hora, el motivo aparecerá aquí mismo."
                  />
                )}
              </div>

              <BotonEnviar>{cuandoImagen === 'programar' ? 'Programar la publicación' : 'Publicar ahora'}</BotonEnviar>
            </div>

            <div className="flex w-[352px] shrink-0 flex-col gap-3">
              <Etiqueta>Vista previa</Etiqueta>
              <div className="overflow-hidden rounded-xl border border-[#3a3a3c] bg-[#242426]">
                <div className="flex items-center gap-2.5 px-[13px] py-3">
                  <div className="h-[34px] w-[34px] shrink-0 rounded-full border border-sky-500 bg-sky-950" />
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-bold text-slate-100">
                      {paginas.find(p => p.id === estado?.activa)?.nombre ?? paginas[0]?.nombre}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">
                      {cuandoImagen === 'programar' ? 'Programado · 8 nov, 19:00' : 'Se publica al pulsar'}
                    </div>
                  </div>
                </div>
                <p className="px-[13px] pb-[11px] text-xs leading-relaxed text-slate-200">
                  El gancho del guion entrará aquí y lo editas antes de enviarlo.
                </p>
                <div className="flex h-[196px] items-center justify-center border-y border-[#3a3a3c] bg-[#2e2e30] text-[11px] text-slate-400">
                  La imagen elegida
                </div>
              </div>
              <p className="text-[10.5px] leading-relaxed text-slate-400">
                Es una referencia, no el resultado exacto: Facebook recorta distinto según dónde se vea el post.
              </p>
              <NotaPuntoDeVerdad />
            </div>
          </div>
        ))}

        {/* ───────────── Vídeo ───────────── */}
        {pestana === 'video' && (!conectado ? <SinConexion onIr={() => setPestana('paginas')} /> : (
          <div className="flex min-h-0 flex-1 gap-[22px] overflow-y-auto px-6 py-[18px]">
            <div className="flex min-w-0 grow flex-col gap-3">
              {!estado?.puedePublicar && (
                <Fallo texto="El token con el que conectaste no concedió pages_manage_posts, así que esta pestaña no podrá enviar. Vuelve a generarlo marcando ese permiso." />
              )}
              <SelectorDePagina id="destino-video" paginas={paginas} />

              <div>
                <Etiqueta>Vídeo exportado</Etiqueta>
                <div className="flex items-center gap-3 rounded-[11px] border border-[#3a3a3c] bg-[#242426] p-[11px]">
                  <div className="flex h-[62px] w-[46px] shrink-0 items-center justify-center rounded-lg border border-slate-600 bg-[#2e2e30] text-slate-400">
                    <IconoVideo size={18} />
                  </div>
                  <div className="min-w-0 grow">
                    <div className="text-[12.5px] font-semibold text-slate-100">Ninguno elegido todavía</div>
                    <div className="mt-1 text-[11px] text-slate-400">Se podrá elegir el último export del proyecto abierto</div>
                  </div>
                  <button type="button" disabled className="shrink-0 cursor-not-allowed rounded-lg border border-[#3a3a3c] bg-[#2e2e30] px-[11px] py-[7px] text-[11px] font-bold text-slate-500">
                    Otro export
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="titulo-video" className="mb-[7px] block text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">Título</label>
                <input type="text" id="titulo-video" placeholder="El título corto del vídeo"
                  className="w-full rounded-[9px] border border-[#3a3a3c] bg-[#242426] px-3 py-2.5 text-[12.5px] text-slate-100 placeholder:text-slate-500" />
              </div>

              <div>
                <div className="mb-[7px] flex items-center justify-between">
                  <label htmlFor="desc-video" className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">Descripción</label>
                  <button type="button" disabled className="cursor-not-allowed rounded-md border border-sky-500/30 bg-sky-500/[0.08] px-2.5 py-1 text-[10.5px] font-bold text-sky-300/50">
                    Traer del guion
                  </button>
                </div>
                <textarea id="desc-video" rows={2}
                  placeholder="El gancho del guion entrará aquí y lo editas antes de enviarlo."
                  className="w-full resize-none rounded-[9px] border border-[#3a3a3c] bg-[#242426] px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-100 placeholder:text-slate-500" />
              </div>

              <div>
                <Etiqueta>Cuándo</Etiqueta>
                <div className="mb-2.5 flex gap-2">
                  <PastillaCuando activa={cuandoVideo === 'ahora'} onClick={() => setCuandoVideo('ahora')}>Publicar ahora</PastillaCuando>
                  <PastillaCuando activa={cuandoVideo === 'programar'} onClick={() => setCuandoVideo('programar')}>Programar</PastillaCuando>
                </div>
                {cuandoVideo === 'programar' && (
                  <BloqueProgramar
                    idFecha="fecha-video" idHora="hora-video" fecha="2026-11-09" hora="20:30"
                    nota="El vídeo se subirá ahora y quedará en Facebook esperando su hora. La subida no se puede dejar para luego: tiene que terminar en esta sesión."
                  />
                )}
              </div>

              <BotonEnviar>{cuandoVideo === 'programar' ? 'Subir y programar' : 'Subir y publicar ahora'}</BotonEnviar>
            </div>

            <div className="flex w-[352px] shrink-0 flex-col gap-3">
              <Etiqueta>Vista previa</Etiqueta>
              <div className="overflow-hidden rounded-xl border border-[#3a3a3c] bg-[#242426]">
                <div className="flex items-center gap-2.5 px-[13px] py-[11px]">
                  <div className="h-8 w-8 shrink-0 rounded-full border border-sky-500 bg-sky-950" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-100">
                      {paginas.find(p => p.id === estado?.activa)?.nombre ?? paginas[0]?.nombre}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">
                      {cuandoVideo === 'programar' ? 'Programado · 9 nov, 20:30' : 'Se publica al terminar la subida'}
                    </div>
                  </div>
                </div>
                <div className="flex h-[260px] items-center justify-center border-y border-[#3a3a3c] bg-[#141415]">
                  <div className="flex h-[260px] w-[146px] items-center justify-center bg-[#2e2e30] text-slate-400">
                    <IconoVideo size={30} />
                  </div>
                </div>
              </div>

              <div className="rounded-[11px] border border-amber-500/35 bg-amber-500/[0.07] p-[13px]">
                <div className="mb-1.5 text-[11px] font-bold text-amber-300">Irá al muro de la Página</div>
                <p className="text-[10.5px] leading-[1.65] text-slate-300">
                  Los Reels son otro destino con sus propias reglas. De momento el vídeo se publicará como vídeo de la Página,
                  aunque sea vertical.
                </p>
              </div>

              <div className="mt-auto rounded-[11px] border border-sky-500/35 bg-sky-500/[0.07] p-[13px]">
                <div className="mb-1.5 text-[11px] font-bold text-sky-300">Diferencia con las imágenes</div>
                <p className="text-[10.5px] leading-[1.65] text-slate-300">
                  Un export pesa cientos de megas, así que irá partido en bloques y con posibilidad de reanudar. Una vez dentro,
                  lo programado lo guarda Facebook igual que una foto: CIPHER no almacena nada.
                </p>
              </div>
            </div>
          </div>
        ))}

        {/* ───────────── Programadas ───────────── */}
        {pestana === 'programadas' && (
          <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 py-[18px]">
            <section className="flex items-start justify-between gap-6 rounded-xl border border-sky-500/40 bg-sky-500/[0.07] px-4 py-3.5">
              <div className="flex items-start gap-3">
                <div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] border border-sky-500 bg-sky-500/[0.14] text-sky-300">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 17.6A5 5 0 0 0 18 8h-1.3A8 8 0 1 0 3 15.3" /><path d="M12 12v9" /><path d="m8 17 4 4 4-4" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-[12.5px] font-bold text-white">Esta lista no vivirá en CIPHER</h3>
                  <p className="mt-1.5 max-w-[660px] text-[11.5px] leading-relaxed text-slate-300">
                    Se leerá de Facebook cada vez que abras la pestaña. CIPHER no guarda una cola, ni una copia del archivo, ni
                    una base de datos de publicaciones: el único sitio donde existe lo programado es Facebook. Por eso puedes
                    cerrar la app, apagar el equipo, y el post saldrá a su hora.
                  </p>
                </div>
              </div>
              <button type="button" disabled title="Llega en el siguiente paso"
                className="inline-flex shrink-0 cursor-not-allowed items-center gap-1.5 rounded-lg border border-[#3a3a3c] bg-[#2e2e30] px-3 py-2 text-[11px] font-bold text-slate-500">
                <IconoReleer />
                Volver a leer
              </button>
            </section>

            <div className="flex items-baseline justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-slate-300">Programadas en tus Páginas</h3>
              <p className="text-[11px] text-slate-400">Datos de muestra · todavía no se lee de Facebook</p>
            </div>

            <div className="flex flex-col gap-2.5">
              {PROGRAMADAS_DE_MUESTRA.map(p => (
                <article key={p.id} className="flex items-center gap-3 rounded-[11px] border border-[#3a3a3c] bg-[#242426] px-[13px] py-[11px] opacity-70">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-600 bg-[#2e2e30] text-slate-400">
                    {p.tipo === 'imagen' ? <IconoImagen size={17} /> : <IconoVideo size={17} />}
                  </div>
                  <div className="min-w-0 grow">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${p.tipo === 'imagen'
                        ? 'border-sky-500/45 bg-sky-500/[0.14] text-sky-300'
                        : 'border-violet-400/45 bg-violet-400/[0.14] text-violet-300'}`}>
                        {p.tipo === 'imagen' ? 'Imagen' : 'Vídeo'}
                      </span>
                      <span className="text-[11.5px] font-bold text-slate-100">{p.pagina}</span>
                    </div>
                    <p className="mt-[5px] truncate text-[11.5px] text-slate-400">{p.texto}</p>
                  </div>
                  <div className="min-w-[104px] shrink-0 text-right">
                    <div className="text-xs font-bold text-slate-100">{p.cuando}</div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">{p.dentroDe}</div>
                  </div>
                  <div className="flex shrink-0 gap-[7px]">
                    <button type="button" disabled className="cursor-not-allowed rounded-lg border border-[#3a3a3c] bg-[#2e2e30] px-[11px] py-[7px] text-[11px] font-bold text-slate-500">Abrir</button>
                    <button type="button" disabled className="cursor-not-allowed rounded-lg border border-slate-600 px-[11px] py-[7px] text-[11px] font-bold text-slate-500">Cancelar</button>
                  </div>
                </article>
              ))}
            </div>

            <p className="mt-auto border-t border-[#3a3a3c] pt-3.5 text-[11px] leading-relaxed text-slate-400">
              Cancelar borrará el post programado en Facebook, no un registro de aquí. Si alguien lo cambia desde Meta Business
              Suite, al volver a leer aparecerá como esté allí: la verdad es la suya.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
