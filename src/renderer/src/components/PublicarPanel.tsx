import React, { useCallback, useEffect, useState } from 'react';
import { repartirHoras, VENTANA_POR_DEFECTO } from '../../../shared/reparto-horas';
import type { EstadoPublicar, PaginaPublicable } from '../../../shared/publicar';
import { rutaAUrl } from '../utils/ruta-a-url';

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

/** Un archivo de la cola: del disco, o traído de Tendencias con su texto puesto. */
interface Archivo {
  ruta: string;
  nombre: string;
  bytes: number;
  /** Texto propio de la pieza. Si lo trae, manda sobre el texto común de la pestaña. */
  texto?: string;
  /** La clave en Tendencias. Si la trae, al publicarse se marca allí como subida. */
  clave?: string;
  /** Título propio (vídeos). Cada uno el suyo, como en el panel de Meta. */
  titulo?: string;
  /** Ruta de un fotograma sacado con ffmpeg, solo para reconocerlo en la lista. */
  miniatura?: string;
}

/** Cómo va cada pieza de la tanda. Se muestra fila a fila mientras se envían. */
interface MarchaPieza {
  estado: 'pendiente' | 'enviando' | 'hecho' | 'fallo';
  nota?: string;
}

/**
 * Pausa entre una pieza y la siguiente. Facebook corta si le llegan muchas seguidas, y es
 * preferible tardar unos segundos de más que quedarse a mitad de una tanda de cuarenta.
 */
const PAUSA_ENTRE_PIEZAS_MS = 1500;

interface Props {
  onClose: () => void;
}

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

/** Dos dígitos, para armar las cadenas que quieren los <input type="date"|"time">. */
const dd = (n: number) => String(n).padStart(2, '0');
const fechaDe = (d: Date) => `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
const horaDe = (d: Date) => `${dd(d.getHours())}:${dd(d.getMinutes())}`;
const pesoLegible = (bytes: number) =>
  bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
const horaCorta = (ms: number) =>
  new Date(ms).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Una publicación que Facebook tiene guardada esperando su hora. */
interface Programada {
  id: string;
  texto: string;
  cuando: number;
  miniatura: string | null;
  pagina?: string;
  idPagina?: string;
}

/** «en 25 minutos», «en 3 horas»… Saber cuánto falta importa más que la hora exacta. */
const faltaPara = (ms: number): string => {
  const minutos = Math.round((ms - Date.now()) / 60000);
  if (minutos < 0) return 'ya debería haber salido';
  if (minutos < 60) return 'en ' + minutos + ' min';
  const horas = Math.round(minutos / 60);
  if (horas < 24) return 'en ' + horas + (horas === 1 ? ' hora' : ' horas');
  const dias = Math.round(horas / 24);
  return 'en ' + dias + (dias === 1 ? ' día' : ' días');
};

/** La cola: cada archivo con su hora prevista y cómo le fue cuando se envió. */
const ListaDeTanda = ({ archivos, marcha, horaDe: horaDePieza, onQuitar, bloqueada }: {
  archivos: Archivo[];
  marcha: Record<string, MarchaPieza>;
  horaDe: (indice: number) => string | null;
  onQuitar: (ruta: string) => void;
  bloqueada: boolean;
}) => (
  <div className="flex max-h-[230px] flex-col gap-1.5 overflow-y-auto pr-1">
    {archivos.map((a, i) => {
      const m = marcha[a.ruta];
      const borde = m?.estado === 'hecho' ? 'border-emerald-500/50 bg-emerald-500/[0.07]'
        : m?.estado === 'fallo' ? 'border-rose-500/50 bg-rose-500/[0.07]'
        : m?.estado === 'enviando' ? 'border-sky-500 bg-sky-500/[0.08]'
        : 'border-[#3a3a3c] bg-[#242426]';
      const cuando = horaDePieza(i);
      return (
        <div key={a.ruta} className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 ${borde}`}>
          <span className="w-5 shrink-0 text-center font-mono text-[10.5px] text-slate-500">{i + 1}</span>
          <div className="min-w-0 grow">
            <div className="truncate text-[11.5px] font-semibold text-slate-100">{a.nombre}</div>
            <div className="truncate text-[10.5px] text-slate-400">
              {m?.nota ?? (cuando ? 'saldrá el ' + cuando : 'se publica al enviar')}
              {a.bytes > 0 ? ' · ' + pesoLegible(a.bytes) : ''}
              {a.texto ? ' · con su texto' : ''}
            </div>
          </div>
          {m?.estado === 'enviando' && <span className="shrink-0 text-[10px] font-bold text-sky-300">enviando…</span>}
          {m?.estado === 'hecho' && <span className="shrink-0 text-[10px] font-bold text-emerald-300">hecha</span>}
          {m?.estado === 'fallo' && <span className="shrink-0 text-[10px] font-bold text-rose-300">falló</span>}
          {!bloqueada && (
            <button type="button" onClick={() => onQuitar(a.ruta)} aria-label={'Quitar ' + a.nombre}
              className="shrink-0 rounded px-1.5 text-[14px] leading-none text-slate-500 hover:text-rose-300">×</button>
          )}
        </div>
      );
    })}
  </div>
);

/** Una pieza de Tendencias marcada como lista para subir. */
interface PiezaLista {
  clave: string;
  titular: string;
  texto: string;
  fichero: string;
  dia: string;
  fuente: string | null;
}

/**
 * El puente con Tendencias: enseña lo que marcaste como «Listas para subir» y lo pasa a la
 * cola con su texto y su fuente ya dentro. Antes había que buscar el archivo a mano y volver
 * a escribir el texto que la pieza ya tenía.
 */
const SelectorDeTendencias = ({ piezas, resumen, cargando, error, onCerrar, onAnadir }: {
  piezas: PiezaLista[];
  resumen: { aprobada: number; rechazada: number; subida: number; revisar: number } | null;
  cargando: boolean;
  error: string | null;
  onCerrar: () => void;
  onAnadir: (elegidas: PiezaLista[]) => void;
}) => {
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  const elegidas = piezas.filter(p => marcadas[p.clave]);

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="tendencias-title"
        className="flex h-[min(680px,88vh)] w-full max-w-[780px] flex-col overflow-hidden rounded-2xl border border-[#3a3a3c] bg-[#1C1C1E] shadow-2xl">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#3a3a3c] px-5 py-4">
          <div>
            <h3 id="tendencias-title" className="text-[13.5px] font-bold text-white">Listas para subir</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Lo que marcaste en Tendencias. Cada una viene con su titular, su cuerpo y su fuente ya puestos.
            </p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"
            className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-lg border border-[#3a3a3c] bg-[#242426] text-slate-400 hover:text-white">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18" /><path d="M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {cargando && <p role="status" className="text-[12px] text-slate-300">Leyendo lo que marcaste…</p>}
          {error && <Fallo texto={error} />}
          {!cargando && !error && piezas.length === 0 && (
            <div className="rounded-xl border border-dashed border-[#3a3a3c] bg-[#242426] px-5 py-7 text-center">
              <p className="text-[12.5px] font-semibold text-slate-200">No hay ninguna marcada como «Listas para subir».</p>
              {resumen && (
                <>
                  {/* Los números son el porqué: una lista vacía sin explicación parece un fallo. */}
                  <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[11.5px]">
                    <span className="text-amber-300">{resumen.revisar} por revisar</span>
                    <span className="text-rose-300">{resumen.rechazada} rechazadas</span>
                    <span className="text-sky-300">{resumen.subida} ya publicadas</span>
                  </div>
                  <p className="mx-auto mt-4 max-w-[460px] text-[11.5px] leading-relaxed text-slate-400">
                    {resumen.revisar > 0
                      ? 'Tienes piezas sin votar: ve al panel de Tendencias y dale a ✔ Me gusta a las que quieras publicar.'
                      : resumen.subida > 0
                        ? 'Las que publicaste salieron de esta lista para que no se repitan. Para publicar más, cambia el voto de alguna rechazada o espera piezas nuevas de Noticias.'
                        : 'Aprueba alguna en el panel de Tendencias y aparecerá aquí.'}
                  </p>
                </>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            {piezas.map(p => {
              const marcada = !!marcadas[p.clave];
              return (
                <label key={p.clave} htmlFor={'pieza-' + p.clave}
                  className={`flex cursor-pointer gap-2.5 rounded-xl border p-2.5 transition-all ${marcada
                    ? 'border-sky-500 bg-sky-500/10'
                    : 'border-[#3a3a3c] bg-[#242426] hover:border-slate-600'}`}>
                  <input type="checkbox" id={'pieza-' + p.clave} checked={marcada}
                    onChange={e => setMarcadas(prev => ({ ...prev, [p.clave]: e.target.checked }))}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-sky-500" />
                  <img src={rutaAUrl(p.fichero)} alt=""
                    className="h-[62px] w-[62px] shrink-0 rounded-lg border border-[#3a3a3c] object-cover" />
                  <div className="min-w-0 grow">
                    <div className="line-clamp-3 text-[11.5px] font-semibold leading-snug text-slate-100">{p.titular}</div>
                    <div className="mt-1 truncate text-[10px] text-slate-400">
                      {p.dia}{p.fuente ? ' · ' + p.fuente : ''}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-[#3a3a3c] px-5 py-3.5">
          <span className="text-[11px] text-slate-400">
            {elegidas.length ? elegidas.length + ' marcada(s)' : 'Marca las que quieras publicar'}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onCerrar}
              className="rounded-lg border border-slate-600 px-3.5 py-2 text-[11.5px] font-bold text-slate-400 hover:text-slate-200">
              Dejarlo
            </button>
            <button type="button" onClick={() => onAnadir(elegidas)} disabled={!elegidas.length}
              className="rounded-lg border border-sky-400 bg-sky-600 px-4 py-2 text-[11.5px] font-bold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:border-slate-600 disabled:bg-[#2e2e30] disabled:text-slate-500">
              Pasar {elegidas.length || ''} a la cola
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
};

/**
 * Una fila de vídeo, al estilo del panel de Meta: su fotograma, su título y su texto propios.
 * Un título común para cuarenta vídeos no sirve de nada, y por eso cada uno lleva el suyo.
 */
const FilaDeVideo = ({ archivo, indice, marcha, cuando, progreso, bloqueada, sacando, onCambio, onSacarTitulo, onQuitar }: {
  archivo: Archivo;
  indice: number;
  marcha?: MarchaPieza;
  cuando: string | null;
  progreso: { enviados: number; total: number; bloque: number } | null;
  bloqueada: boolean;
  sacando: boolean;
  onCambio: (ruta: string, cambios: Partial<Archivo>) => void;
  onSacarTitulo: (ruta: string) => void;
  onQuitar: (ruta: string) => void;
}) => {
  const borde = marcha?.estado === 'hecho' ? 'border-emerald-500/50 bg-emerald-500/[0.07]'
    : marcha?.estado === 'fallo' ? 'border-rose-500/50 bg-rose-500/[0.07]'
    : marcha?.estado === 'enviando' ? 'border-sky-500 bg-sky-500/[0.08]'
    : 'border-[#3a3a3c] bg-[#242426]';

  return (
    <div className={`flex gap-3 rounded-xl border p-2.5 ${borde}`}>
      <div className="flex w-[64px] shrink-0 flex-col gap-1">
        {archivo.miniatura
          ? <img src={rutaAUrl(archivo.miniatura)} alt="" className="h-[86px] w-[64px] rounded-lg border border-[#3a3a3c] object-cover" />
          : <div className="flex h-[86px] w-[64px] items-center justify-center rounded-lg border border-[#3a3a3c] bg-[#2e2e30] text-slate-500">
              <IconoVideo size={18} />
            </div>}
        <span className="text-center font-mono text-[10px] text-slate-500">{indice + 1}</span>
      </div>

      <div className="flex min-w-0 grow flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="min-w-0 grow truncate text-[11px] text-slate-400" title={archivo.ruta}>{archivo.nombre}</span>
          {marcha?.estado === 'enviando' && <span className="shrink-0 text-[10px] font-bold text-sky-300">enviando…</span>}
          {marcha?.estado === 'hecho' && <span className="shrink-0 text-[10px] font-bold text-emerald-300">hecha</span>}
          {marcha?.estado === 'fallo' && <span className="shrink-0 text-[10px] font-bold text-rose-300">falló</span>}
          {!bloqueada && (
            <button type="button" onClick={() => onQuitar(archivo.ruta)} aria-label={'Quitar ' + archivo.nombre}
              className="shrink-0 rounded px-1 text-[14px] leading-none text-slate-500 hover:text-rose-300">×</button>
          )}
        </div>

        <div className="flex gap-1.5">
          <input
            type="text"
            value={archivo.titulo ?? ''}
            onChange={e => onCambio(archivo.ruta, { titulo: e.target.value })}
            disabled={bloqueada}
            placeholder="Título de este vídeo"
            aria-label={'Título de ' + archivo.nombre}
            className="min-w-0 grow rounded-lg border border-[#3a3a3c] bg-[#1C1C1E] px-2.5 py-1.5 text-[11.5px] text-slate-100 placeholder:text-slate-500 disabled:opacity-60"
          />
          <button type="button" onClick={() => onSacarTitulo(archivo.ruta)} disabled={bloqueada || sacando}
            title="Escucha los primeros segundos y propone la primera frase"
            className="shrink-0 rounded-lg border border-sky-500/50 bg-sky-500/10 px-2.5 text-[10.5px] font-bold text-sky-300 hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:border-slate-600 disabled:bg-transparent disabled:text-slate-500">
            {sacando ? 'Escuchando…' : 'Del audio'}
          </button>
        </div>

        <textarea
          rows={2}
          value={archivo.texto ?? ''}
          onChange={e => onCambio(archivo.ruta, { texto: e.target.value })}
          disabled={bloqueada}
          placeholder="Descripción de este vídeo"
          aria-label={'Descripción de ' + archivo.nombre}
          className="w-full resize-none rounded-lg border border-[#3a3a3c] bg-[#1C1C1E] px-2.5 py-1.5 text-[11.5px] leading-relaxed text-slate-100 placeholder:text-slate-500 disabled:opacity-60"
        />

        {marcha?.estado === 'enviando' && progreso && progreso.total > 0 ? (
          <div>
            <div className="h-[5px] overflow-hidden rounded-full border border-[#3a3a3c] bg-[#1C1C1E]">
              <div className="h-full bg-sky-500 transition-all"
                style={{ width: Math.min(100, Math.round((progreso.enviados / progreso.total) * 100)) + '%' }} />
            </div>
            <div className="mt-1 font-mono text-[10px] text-slate-400">
              {pesoLegible(progreso.enviados)} de {pesoLegible(progreso.total)} · bloque {progreso.bloque}
            </div>
          </div>
        ) : (
          <div className="truncate text-[10.5px] text-slate-400">
            {marcha?.nota ?? (cuando ? 'saldrá el ' + cuando : 'se publica al enviar')}
            {archivo.bytes > 0 ? ' · ' + pesoLegible(archivo.bytes) : ''}
          </div>
        )}
      </div>
    </div>
  );
};

/** Cuándo sale la tanda: al momento, o a partir de una hora y cada tantos minutos. */
const BloqueCuando = ({ cuando, onCuando, varias, idFecha, idHora, fecha, hora, onFecha, onHora, cadaMinutos, onCada, nota }: {
  cuando: Cuando; onCuando: (c: Cuando) => void; varias: boolean;
  idFecha: string; idHora: string; fecha: string; hora: string;
  onFecha: (v: string) => void; onHora: (v: string) => void;
  cadaMinutos: number; onCada: (n: number) => void; nota: string;
}) => (
  <div>
    <Etiqueta>Cuándo</Etiqueta>
    <div className="mb-3 flex gap-2">
      <PastillaCuando activa={cuando === 'ahora'} onClick={() => onCuando('ahora')}>
        {varias ? 'Todas ahora' : 'Publicar ahora'}
      </PastillaCuando>
      <PastillaCuando activa={cuando === 'programar'} onClick={() => onCuando('programar')}>
        {varias ? 'Repartirlas' : 'Programar'}
      </PastillaCuando>
    </div>
    {cuando === 'programar' && (
      <div className="rounded-[11px] border border-[#3a3a3c] bg-[#242426] p-[13px]">
        <div className="flex gap-3">
          <div className="grow">
            <label htmlFor={idFecha} className="mb-[5px] block text-[10.5px] text-slate-400">
              {varias ? 'La primera, el día' : 'Fecha'}
            </label>
            <input type="date" id={idFecha} value={fecha} onChange={e => onFecha(e.target.value)}
              className="w-full rounded-lg border border-slate-600 bg-[#1C1C1E] px-2.5 py-2 text-xs text-slate-100" />
          </div>
          <div className="grow">
            <label htmlFor={idHora} className="mb-[5px] block text-[10.5px] text-slate-400">
              {varias ? 'a las' : 'Hora'}
            </label>
            <input type="time" id={idHora} value={hora} onChange={e => onHora(e.target.value)}
              className="w-full rounded-lg border border-slate-600 bg-[#1C1C1E] px-2.5 py-2 text-xs text-slate-100" />
          </div>
          {varias && (
            <div className="w-[112px] shrink-0">
              <label htmlFor={idFecha + '-cada'} className="mb-[5px] block text-[10.5px] text-slate-400">y luego cada</label>
              <select id={idFecha + '-cada'} value={cadaMinutos} onChange={e => onCada(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-600 bg-[#1C1C1E] px-2 py-2 text-xs text-slate-100">
                <option value={15}>15 minutos</option>
                <option value={30}>media hora</option>
                <option value={60}>1 hora</option>
                <option value={120}>2 horas</option>
                <option value={180}>3 horas</option>
                <option value={360}>6 horas</option>
                <option value={1440}>1 día</option>
              </select>
            </div>
          )}
        </div>
        <p className="mt-[11px] text-[10.5px] leading-relaxed text-slate-400">{nota}</p>
      </div>
    )}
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

const SelectorDePagina = ({ id, paginas, valor, onCambio }: {
  id: string; paginas: PaginaPublicable[]; valor: string; onCambio?: (id: string) => void;
}) => (
  <div>
    <label htmlFor={id} className="mb-[7px] block text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">
      Página de destino
    </label>
    <select
      id={id}
      value={valor}
      onChange={e => onCambio?.(e.target.value)}
      disabled={!onCambio}
      className="w-full rounded-[9px] border border-[#3a3a3c] bg-[#242426] px-3 py-2.5 text-[12.5px] text-slate-100 disabled:text-slate-500"
    >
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

  // La pestaña Imágenes. La fecha y la hora arrancan en «dentro de una hora», que siempre es
  // una programación válida: así nadie se estrella de entrada contra el mínimo de 10 minutos.
  const enUnaHora = new Date(Date.now() + 60 * 60 * 1000);
  const [destinoElegido, setDestinoElegido] = useState<string>('');
  const [imagenes, setImagenes] = useState<Archivo[]>([]);
  const [textoImagen, setTextoImagen] = useState<string>('');
  const [fechaImagen, setFechaImagen] = useState<string>(() => fechaDe(enUnaHora));
  const [horaImagen, setHoraImagen] = useState<string>(() => horaDe(enUnaHora));
  const [enviando, setEnviando] = useState<boolean>(false);
  const [envioOk, setEnvioOk] = useState<string | null>(null);
  const [envioError, setEnvioError] = useState<string | null>(null);

  // La pestaña Vídeo.
  const [videos, setVideos] = useState<Archivo[]>([]);
  const [fechaVideo, setFechaVideo] = useState<string>(() => fechaDe(enUnaHora));
  const [horaVideo, setHoraVideo] = useState<string>(() => horaDe(enUnaHora));
  const [progreso, setProgreso] = useState<{ enviados: number; total: number; bloque: number } | null>(null);
  // La ruta del vídeo cuyo título se está escuchando, para que solo esa fila lo diga.
  const [sacandoTitulo, setSacandoTitulo] = useState<string | null>(null);
  // Hasta que no se recupera lo guardado no se guarda nada, o el primer render vacío
  // machacaría la cola que había en disco.
  const [colaCargada, setColaCargada] = useState<boolean>(false);
  const [avisoCola, setAvisoCola] = useState<string | null>(null);

  // La pestaña Programadas. Nada de esto se guarda: viene de Facebook cada vez.
  const [programadas, setProgramadas] = useState<Programada[]>([]);
  const [cargandoProg, setCargandoProg] = useState<boolean>(false);
  const [errorProg, setErrorProg] = useState<string | null>(null);
  const [fallosProg, setFallosProg] = useState<string[]>([]);
  const [cancelando, setCancelando] = useState<string | null>(null);
  // Borrar un post no se hace de un clic: primero se pregunta.
  const [porConfirmar, setPorConfirmar] = useState<string | null>(null);

  // La tanda: cada cuánto se reparten las piezas, y cómo va cada una.
  const [cadaMinutos, setCadaMinutos] = useState<number>(60);
  // El puente con Tendencias.
  const [mostrarTendencias, setMostrarTendencias] = useState<boolean>(false);
  const [piezasTendencias, setPiezasTendencias] = useState<PiezaLista[]>([]);
  const [resumenTendencias, setResumenTendencias] = useState<{ aprobada: number; rechazada: number; subida: number; revisar: number } | null>(null);
  const [cargandoPiezas, setCargandoPiezas] = useState<boolean>(false);
  const [errorPiezas, setErrorPiezas] = useState<string | null>(null);
  const [titulosAuto, setTitulosAuto] = useState<boolean>(true);
  const [marcha, setMarcha] = useState<Record<string, MarchaPieza>>({});

  // El proceso principal va avisando bloque a bloque mientras sube el vídeo.
  useEffect(() => window.electronAPI.onPublicarProgreso(p => setProgreso(p)), []);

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

  /** Cambiar de Página es querer enviar otra vez: suelta el seguro del doble envío. */
  const cambiarDestino = (id: string) => {
    setDestinoElegido(id);
    setEnvioOk(null);
    setEnvioError(null);
  };

  /** Abre el diálogo y se queda con todo lo que elijas: uno o cuarenta, da igual. */
  const elegirArchivos = async (tipo: 'imagen' | 'video') => {
    setEnvioError(null);
    setEnvioOk(null);
    setMarcha({});
    try {
      const r = tipo === 'imagen'
        ? await window.electronAPI.publicarElegirImagen()
        : await window.electronAPI.publicarElegirVideo();
      if (!r.success) { setEnvioError(r.error || 'No se pudo abrir el diálogo de archivos.'); return; }
      if (r.cancelado || !r.archivos || !r.archivos.length) return;

      if (tipo === 'imagen') {
        setImagenes(r.archivos);
      } else {
        setVideos(r.archivos);
        void ponerMiniaturas(r.archivos);
      }
      if (r.sobrantes) {
        setEnvioError('Elegiste ' + r.sobrantes + ' archivo(s) de más: una tanda admite 50 como mucho, '
          + 'así que esos se quedaron fuera.');
      }
    } catch (e: any) {
      setEnvioError(String(e?.message || e));
    }
  };

  // Al abrir, se recupera la cola que quedó de la última vez.
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const r = await window.electronAPI.publicarColaLeer();
        if (!vivo) return;
        if (r.success && r.cola) {
          const c = r.cola;
          setImagenes(c.imagenes);
          setVideos(c.videos);
          // Las miniaturas no se guardan: son ficheros temporales que el sistema puede
          // limpiar. Se vuelven a sacar, que cuesta poco.
          if (c.videos.length) void ponerMiniaturas(c.videos);
          setTextoImagen(c.textoImagen);
          if (c.destino) setDestinoElegido(c.destino);
          setCuandoImagen(c.cuandoImagen);
          setCuandoVideo(c.cuandoVideo);
          if (c.fechaImagen) setFechaImagen(c.fechaImagen);
          if (c.horaImagen) setHoraImagen(c.horaImagen);
          if (c.fechaVideo) setFechaVideo(c.fechaVideo);
          if (c.horaVideo) setHoraVideo(c.horaVideo);
          setCadaMinutos(c.cadaMinutos);
          setTitulosAuto(c.titulosAuto);
        }
        if (r.faltan) {
          setAvisoCola(r.faltan === 1
            ? 'Un archivo de la cola ya no está en el disco y se quitó de la lista.'
            : r.faltan + ' archivos de la cola ya no están en el disco y se quitaron de la lista.');
        }
      } catch { /* sin cola guardada se empieza vacío, que es lo correcto */ }
      finally { if (vivo) setColaCargada(true); }
    })();
    return () => { vivo = false; };
    // Solo al montar: recuperar la cola es cosa de una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Y cada cambio se guarda, con un respiro para no escribir en cada tecla.
  useEffect(() => {
    if (!colaCargada) return;
    const guardar = setTimeout(() => {
      const sinMiniatura = (a: Archivo) => ({
        ruta: a.ruta, nombre: a.nombre, bytes: a.bytes, texto: a.texto, clave: a.clave, titulo: a.titulo,
      });
      void window.electronAPI.publicarColaGuardar({
        cola: {
          version: 1,
          imagenes: imagenes.map(sinMiniatura),
          videos: videos.map(sinMiniatura),
          textoImagen,
          destino: destinoElegido || null,
          cuandoImagen, cuandoVideo,
          fechaImagen, horaImagen, fechaVideo, horaVideo,
          cadaMinutos, titulosAuto,
          guardadaEn: '',
        },
      }).catch(() => undefined);
    }, 600);
    return () => clearTimeout(guardar);
  }, [colaCargada, imagenes, videos, textoImagen, destinoElegido, cuandoImagen, cuandoVideo,
    fechaImagen, horaImagen, fechaVideo, horaVideo, cadaMinutos, titulosAuto]);

  /**
   * Envía la tanda entera, una pieza detrás de otra, repartiéndolas en el tiempo.
   *
   * Si una falla, la cadena NO se para: las demás siguen y la fallida queda marcada en rojo
   * con su motivo. Pararlo todo porque la séptima dio error dejaría treinta sin enviar y sin
   * saber cuáles.
   */
  const enviarTanda = async (tipo: 'imagen' | 'video', destinoTanda: string) => {
    const lista = tipo === 'imagen' ? imagenes : videos;
    if (!lista.length) { setEnvioError('Elige al menos un archivo antes de enviar.'); return; }

    const programar = (tipo === 'imagen' ? cuandoImagen : cuandoVideo) === 'programar';
    let base = 0;
    if (programar) {
      // El <input> da hora local, que es la de John. getTime() la pasa a epoch, y el proceso
      // principal la manda en UTC: la conversión de zona la hace el navegador, no nosotros.
      const fecha = tipo === 'imagen' ? fechaImagen : fechaVideo;
      const hora = tipo === 'imagen' ? horaImagen : horaVideo;
      base = new Date(`${fecha}T${hora}`).getTime();
      if (!Number.isFinite(base)) { setEnvioError('La fecha o la hora no son válidas.'); return; }
    }

    // Las horas se reparten SALTANDO LA MADRUGADA. El 8-11-2026, «15 cada hora desde las 19:00»
    // dejó siete publicaciones entre medianoche y las seis: la cuenta estaba bien y el resultado
    // no servía. La primera se respeta tal cual; la ventana manda sobre las demás.
    const horas = programar ? repartirHoras(base, lista.length, cadaMinutos, VENTANA_POR_DEFECTO) : [];

    setEnviando(true);
    setEnvioOk(null);
    setEnvioError(null);
    setMarcha(Object.fromEntries(lista.map(a => [a.ruta, { estado: 'pendiente' as const }])));

    let bien = 0;
    let mal = 0;
    for (let i = 0; i < lista.length; i++) {
      const pieza = lista[i];
      setMarcha(prev => ({ ...prev, [pieza.ruta]: { estado: 'enviando' } }));
      setProgreso(null);
      const cuando = programar ? horas[i] : null;
      try {
        let r;
        if (tipo === 'imagen') {
          r = await window.electronAPI.publicarImagen({
            idPagina: destinoTanda, ruta: pieza.ruta,
            // Una pieza de Tendencias trae su propio texto; el común es para las del disco.
            mensaje: pieza.texto ?? textoImagen,
            programarParaMs: cuando, clave: pieza.clave,
          });
        } else {
          // Cada fila lleva su título. Si la dejaste vacía y la casilla está marcada, se saca
          // del audio en ese momento, justo antes de subirlo.
          let titulo = (pieza.titulo ?? '').trim();
          if (!titulo && titulosAuto) {
            const t = await window.electronAPI.publicarTituloDelVideo({ ruta: pieza.ruta });
            if (t.success && t.titulo) titulo = t.titulo;
          }
          r = await window.electronAPI.publicarVideo({
            idPagina: destinoTanda, ruta: pieza.ruta, titulo,
            // Cada fila lleva también su propia descripción; no hay una común que la pise.
            descripcion: pieza.texto ?? '', programarParaMs: cuando,
          });
        }
        if (r.success) {
          bien++;
          setMarcha(prev => ({ ...prev, [pieza.ruta]: { estado: 'hecho', nota: cuando ? horaCorta(cuando) : 'publicada' } }));
        } else {
          mal++;
          setMarcha(prev => ({ ...prev, [pieza.ruta]: { estado: 'fallo', nota: r.error || 'no se pudo enviar' } }));
        }
      } catch (e: any) {
        mal++;
        setMarcha(prev => ({ ...prev, [pieza.ruta]: { estado: 'fallo', nota: String(e?.message || e) } }));
      }
      if (i < lista.length - 1) {
        await new Promise(res => setTimeout(res, PAUSA_ENTRE_PIEZAS_MS));
      }
    }

    setEnviando(false);
    setProgreso(null);
    setEnvioOk(bien + (bien === 1 ? ' pieza enviada' : ' piezas enviadas') +
      (mal ? ', y ' + mal + ' con error: las fallidas están marcadas abajo.' : '. Ninguna falló.') +
      ' El botón queda bloqueado para no repetir: elige otros archivos u otra Página para volver a enviar.');
  };

  /** Le pregunta a Facebook qué hay esperando su hora, en las tres Páginas. */
  const cargarProgramadas = useCallback(async () => {
    setCargandoProg(true);
    setErrorProg(null);
    setPorConfirmar(null);
    try {
      const r = await window.electronAPI.publicarProgramadas();
      if (r.success) {
        setProgramadas(r.programadas ?? []);
        setFallosProg(r.fallos ?? []);
      } else {
        setErrorProg(r.error || 'No se pudo leer lo programado.');
      }
    } catch (e: any) {
      setErrorProg(String(e?.message || e));
    } finally {
      setCargandoProg(false);
    }
  }, []);

  // Se lee al entrar en la pestaña, no al abrir el panel: no tiene sentido gastar llamadas
  // a Facebook cada vez que abres Publicar para mandar una foto.
  useEffect(() => {
    if (pestana === 'programadas' && estado?.conectado) void cargarProgramadas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pestana, estado?.conectado]);

  /** Borra una programada en Facebook. No hay deshacer, por eso se confirma antes. */
  const cancelarProgramada = async (p: Programada) => {
    if (!p.idPagina) { setErrorProg('No sé de qué Página es esa publicación.'); return; }
    setCancelando(p.id);
    setErrorProg(null);
    try {
      const r = await window.electronAPI.publicarCancelar({ idPagina: p.idPagina, idPost: p.id });
      if (r.success) setProgramadas(prev => prev.filter(x => x.id !== p.id));
      else setErrorProg(r.error || 'No se pudo cancelar esa publicación.');
    } catch (e: any) {
      setErrorProg(String(e?.message || e));
    } finally {
      setCancelando(null);
      setPorConfirmar(null);
    }
  };

  const abrirTendencias = async () => {
    setMostrarTendencias(true);
    setCargandoPiezas(true);
    setErrorPiezas(null);
    try {
      const r = await window.electronAPI.publicarPiezasListas();
      if (r.success && r.piezas) {
        setPiezasTendencias(r.piezas);
        setResumenTendencias(r.resumen ?? null);
      } else {
        setErrorPiezas(r.error || 'No se pudieron leer las piezas de Tendencias.');
      }
    } catch (e: any) {
      setErrorPiezas(String(e?.message || e));
    } finally {
      setCargandoPiezas(false);
    }
  };

  /** Pasa las piezas marcadas a la cola, sin repetir las que ya estén. */
  const anadirDeTendencias = (elegidas: PiezaLista[]) => {
    setImagenes(prev => {
      const yaEstan = new Set(prev.map(a => a.ruta));
      const nuevas = elegidas
        .filter(p => !yaEstan.has(p.fichero))
        .map(p => ({ ruta: p.fichero, nombre: p.titular || p.fichero, bytes: 0, texto: p.texto, clave: p.clave }));
      return [...prev, ...nuevas].slice(0, 50);
    });
    setMostrarTendencias(false);
    setEnvioOk(null);
    setEnvioError(null);
    setMarcha({});
  };

  /** Cambia un campo de una fila de vídeo sin tocar las demás. */
  const actualizarVideo = (ruta: string, cambios: Partial<Archivo>) =>
    setVideos(prev => prev.map(v => (v.ruta === ruta ? { ...v, ...cambios } : v)));

  /**
   * Pide un fotograma de cada vídeo y los va pintando según llegan.
   * Si alguno no sale, esa fila se queda con el icono: es cosmético y no merece parar nada.
   */
  const ponerMiniaturas = async (lista: Archivo[]) => {
    for (const a of lista) {
      try {
        const r = await window.electronAPI.publicarMiniaturaVideo({ ruta: a.ruta });
        if (r.success && r.miniatura) actualizarVideo(a.ruta, { miniatura: r.miniatura });
      } catch { /* sin miniatura se ve el icono */ }
    }
  };

  /** Escucha los primeros segundos de ESE vídeo y propone su primera frase como título. */
  const sacarTitulo = async (ruta: string) => {
    setSacandoTitulo(ruta);
    setEnvioError(null);
    try {
      const r = await window.electronAPI.publicarTituloDelVideo({ ruta });
      if (r.success && r.titulo) actualizarVideo(ruta, { titulo: r.titulo });
      else setEnvioError(r.error || 'No se pudo sacar el título del vídeo.');
    } catch (e: any) {
      setEnvioError(String(e?.message || e));
    } finally {
      setSacandoTitulo(null);
    }
  };

  const conectado = !!estado?.conectado;
  const paginas = estado?.paginas ?? [];
  const sinCifrado = !!estado && !estado.cifradoDisponible;
  // Páginas que Facebook listó pero sin darnos su llave. No se tapan: se explican.
  const sinToken = estado?.sinToken ?? [];
  // A dónde va el envío: lo que elijas en el desplegable, y si no, la Página marcada como activa.
  const destino = destinoElegido || estado?.activa || paginas[0]?.id || '';
  const paginaDestino = paginas.find(p => p.id === destino) ?? paginas[0];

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
            // Este aviso decía que enviar imágenes y vídeo «llega en el siguiente paso» y que los
            // botones seguían desactivados. Era texto viejo: hace tiempo que los dos funcionan, y
            // el 8-11-2026 hizo dudar a John de si sus 15 imágenes se habían enviado de verdad.
            // Un aviso que ya no es cierto confunde más que no poner ninguno.
            ? 'Conexión lista: las Páginas son reales. Lo que envíes desde aquí sale de verdad.'
            : 'Todavía sin conectar. Empieza por la pestaña Páginas.'}
        </Aviso>

        {avisoCola && (
          <div role="status" className="flex items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/[0.07] px-6 py-2">
            <p className="text-[11px] leading-relaxed text-amber-200/90">{avisoCola}</p>
            <button type="button" onClick={() => setAvisoCola(null)}
              className="shrink-0 rounded px-2 text-[11px] font-bold text-amber-200/70 hover:text-amber-100">Vale</button>
          </div>
        )}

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
              <SelectorDePagina id="destino-imagen" paginas={paginas} valor={destino} onCambio={cambiarDestino} />

              <div>
                <div className="mb-[7px] flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">
                    Imágenes{imagenes.length ? ' · ' + imagenes.length : ''}
                  </span>
                  <div className="flex gap-2">
                    {imagenes.length > 0 && !enviando && (
                      <button type="button" onClick={() => { setImagenes([]); setMarcha({}); setEnvioOk(null); }}
                        className="rounded-md border border-slate-600 px-2.5 py-1 text-[10.5px] font-bold text-slate-400 hover:text-slate-200">
                        Vaciar
                      </button>
                    )}
                    <button type="button" onClick={() => void abrirTendencias()} disabled={enviando}
                      className="rounded-md border border-violet-400/50 bg-violet-400/10 px-2.5 py-1 text-[10.5px] font-bold text-violet-300 hover:bg-violet-400/20 disabled:cursor-not-allowed disabled:opacity-50">
                      De Tendencias
                    </button>
                    <button type="button" onClick={() => void elegirArchivos('imagen')} disabled={enviando}
                      className="rounded-md border border-sky-500/50 bg-sky-500/10 px-2.5 py-1 text-[10.5px] font-bold text-sky-300 hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-50">
                      Del equipo
                    </button>
                  </div>
                </div>
                {imagenes.length === 0
                  ? (
                    <p className="rounded-[11px] border border-dashed border-[#3a3a3c] bg-[#242426] px-4 py-7 text-center text-[11.5px] leading-relaxed text-slate-400">
                      Ninguna elegida todavía.<br />
                      <span className="text-slate-500">
                        Tráelas de Tendencias con su texto puesto, o elígelas de tu equipo. Hasta 50.
                      </span>
                    </p>
                  ) : (
                    <ListaDeTanda
                      archivos={imagenes} marcha={marcha} bloqueada={enviando}
                      horaDe={i => cuandoImagen === 'programar'
                        ? horaCorta(new Date(`${fechaImagen}T${horaImagen}`).getTime() + i * cadaMinutos * 60000)
                        : null}
                      onQuitar={ruta => setImagenes(prev => prev.filter(a => a.ruta !== ruta))}
                    />
                  )}
              </div>

              <div>
                <label htmlFor="texto-imagen" className="mb-[7px] block text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">
                  Texto del post{imagenes.length > 1 ? ' · el mismo para todas' : ''}
                </label>
                <textarea id="texto-imagen" rows={2} value={textoImagen} onChange={e => setTextoImagen(e.target.value)}
                  placeholder="Lo que quieras que acompañe a la imagen. Puede ir vacío."
                  className="w-full resize-none rounded-[9px] border border-[#3a3a3c] bg-[#242426] px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-100 placeholder:text-slate-500" />
              </div>

              <BloqueCuando
                cuando={cuandoImagen} onCuando={setCuandoImagen} varias={imagenes.length > 1}
                idFecha="fecha-imagen" idHora="hora-imagen"
                fecha={fechaImagen} hora={horaImagen} onFecha={setFechaImagen} onHora={setHoraImagen}
                cadaMinutos={cadaMinutos} onCada={setCadaMinutos}
                nota={imagenes.length > 1
                  ? `La primera sale a esa hora y las demás detrás, separadas por ese rato. Las que caerían de madrugada saltan al día siguiente a las ${VENTANA_POR_DEFECTO.desde}:00. Lo antes posible son 10 minutos a partir de ahora.`
                  : 'Tu hora local; se envía en UTC. Lo antes posible son 10 minutos a partir de ahora.'}
              />

              {envioOk && (
                <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-[11.5px] leading-relaxed text-emerald-200">
                  {envioOk}
                </p>
              )}
              {envioError && <Fallo texto={envioError} />}

              <button
                type="button"
                onClick={() => void enviarTanda('imagen', destino)}
                disabled={enviando || !imagenes.length || !destino || !paginaDestino?.puedePublicar || !!envioOk}
                className="mt-auto flex w-full items-center justify-center gap-2 rounded-[10px] border border-sky-400 bg-sky-600 px-3 py-3 text-[12.5px] font-bold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:border-sky-400/30 disabled:bg-sky-700/30 disabled:text-white/50"
              >
                <IconoCalendario size={15} />
                {enviando
                  ? 'Enviando…'
                  : imagenes.length > 1
                    ? (cuandoImagen === 'programar' ? `Repartir las ${imagenes.length}` : `Publicar las ${imagenes.length} ahora`)
                    : (cuandoImagen === 'programar' ? 'Programar la publicación' : 'Publicar ahora')}
              </button>
            </div>

            <div className="flex w-[352px] shrink-0 flex-col gap-3">
              <Etiqueta>Vista previa{imagenes.length > 1 ? ' · la primera' : ''}</Etiqueta>
              <div className="overflow-hidden rounded-xl border border-[#3a3a3c] bg-[#242426]">
                <div className="flex items-center gap-2.5 px-[13px] py-3">
                  <div className="h-[34px] w-[34px] shrink-0 rounded-full border border-sky-500 bg-sky-950" />
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-bold text-slate-100">
                      {paginaDestino?.nombre ?? '—'}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">
                      {cuandoImagen === 'programar'
                        ? 'Programado · ' + fechaImagen + ', ' + horaImagen
                        : 'Se publica al pulsar'}
                    </div>
                  </div>
                </div>
                <p className="whitespace-pre-line px-[13px] pb-[11px] text-xs leading-relaxed text-slate-200">
                  {textoImagen || <span className="text-slate-500">Sin texto</span>}
                </p>
                <div className="flex max-h-[260px] min-h-[160px] items-center justify-center border-y border-[#3a3a3c] bg-[#141415]">
                  {imagenes[0]
                    ? <img src={rutaAUrl(imagenes[0].ruta)} alt={'Vista previa de ' + imagenes[0].nombre}
                        className="max-h-[260px] w-full object-contain" />
                    : <span className="px-4 text-center text-[11px] text-slate-400">Todavía no has elegido imagen</span>}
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
              <SelectorDePagina id="destino-video" paginas={paginas} valor={destino} onCambio={cambiarDestino} />

              <div>
                <div className="mb-[7px] flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-300">
                    Vídeos{videos.length ? ' · ' + videos.length : ''}
                  </span>
                  <div className="flex gap-2">
                    {videos.length > 0 && !enviando && (
                      <button type="button" onClick={() => { setVideos([]); setMarcha({}); setEnvioOk(null); }}
                        className="rounded-md border border-slate-600 px-2.5 py-1 text-[10.5px] font-bold text-slate-400 hover:text-slate-200">
                        Vaciar
                      </button>
                    )}
                    <button type="button" onClick={() => void elegirArchivos('video')} disabled={enviando}
                      className="rounded-md border border-sky-500/50 bg-sky-500/10 px-2.5 py-1 text-[10.5px] font-bold text-sky-300 hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-50">
                      Elegir del equipo
                    </button>
                  </div>
                </div>
                {videos.length === 0
                  ? (
                    <p className="rounded-[11px] border border-dashed border-[#3a3a3c] bg-[#242426] px-4 py-7 text-center text-[11.5px] leading-relaxed text-slate-400">
                      Ninguno elegido todavía.<br />
                      <span className="text-slate-500">Abre la carpeta y marca todos los que quieras: hasta 50.</span>
                    </p>
                  ) : (
                    <div className="flex max-h-[340px] flex-col gap-2 overflow-y-auto pr-1">
                      {videos.map((v, i) => (
                        <FilaDeVideo
                          key={v.ruta}
                          archivo={v}
                          indice={i}
                          marcha={marcha[v.ruta]}
                          cuando={cuandoVideo === 'programar'
                            ? horaCorta(new Date(`${fechaVideo}T${horaVideo}`).getTime() + i * cadaMinutos * 60000)
                            : null}
                          progreso={progreso}
                          bloqueada={enviando}
                          sacando={sacandoTitulo === v.ruta}
                          onCambio={actualizarVideo}
                          onSacarTitulo={ruta => void sacarTitulo(ruta)}
                          onQuitar={ruta => setVideos(prev => prev.filter(a => a.ruta !== ruta))}
                        />
                      ))}
                    </div>
                  )}
              </div>

              {videos.length > 0 && (
                <label htmlFor="titulos-auto" className="flex cursor-pointer items-start gap-2.5 rounded-[11px] border border-[#3a3a3c] bg-[#242426] px-3 py-2.5">
                  <input type="checkbox" id="titulos-auto" checked={titulosAuto} onChange={e => setTitulosAuto(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-sky-500" />
                  <span className="text-[11.5px] leading-relaxed text-slate-300">
                    Rellenar con el audio los títulos que dejes vacíos
                    <span className="block text-[10.5px] text-slate-400">
                      Justo antes de subir cada vídeo, Whisper le escucha los primeros segundos. Los que hayas escrito a mano no se tocan.
                    </span>
                  </span>
                </label>
              )}

              <BloqueCuando
                cuando={cuandoVideo} onCuando={setCuandoVideo} varias={videos.length > 1}
                idFecha="fecha-video" idHora="hora-video"
                fecha={fechaVideo} hora={horaVideo} onFecha={setFechaVideo} onHora={setHoraVideo}
                cadaMinutos={cadaMinutos} onCada={setCadaMinutos}
                nota="Los vídeos se suben TODOS ahora, aunque salgan repartidos. La subida tiene que terminar en esta sesión: con varios archivos grandes, esto puede tardar un buen rato."
              />

              {progreso && progreso.total > 0 && (
                <div className="rounded-[11px] border border-sky-500 bg-[#242426] p-[14px] shadow-[0_0_14px_rgba(14,165,233,0.16)]">
                  <div className="mb-2 flex items-baseline justify-between">
                    <span className="text-xs font-bold text-sky-300">Subiendo por bloques</span>
                    <span className="font-mono text-[11px] text-slate-300">
                      {pesoLegible(progreso.enviados)} de {pesoLegible(progreso.total)} · bloque {progreso.bloque}
                    </span>
                  </div>
                  <div className="h-[7px] overflow-hidden rounded-full border border-[#3a3a3c] bg-[#1C1C1E]">
                    <div className="h-full bg-sky-500 transition-all"
                      style={{ width: Math.min(100, Math.round((progreso.enviados / progreso.total) * 100)) + '%' }} />
                  </div>
                  <p className="mt-2.5 text-[10.5px] leading-relaxed text-slate-400">
                    No cierres CIPHER hasta que termine. Si se corta, el vídeo no llega entero y hay que empezar de nuevo.
                  </p>
                </div>
              )}

              {envioOk && (
                <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-[11.5px] leading-relaxed text-emerald-200">
                  {envioOk}
                </p>
              )}
              {envioError && <Fallo texto={envioError} />}

              <button
                type="button"
                onClick={() => void enviarTanda('video', destino)}
                disabled={enviando || !videos.length || !destino || !paginaDestino?.puedePublicar || !!envioOk}
                className="mt-auto flex w-full items-center justify-center gap-2 rounded-[10px] border border-sky-400 bg-sky-600 px-3 py-3 text-[12.5px] font-bold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:border-sky-400/30 disabled:bg-sky-700/30 disabled:text-white/50"
              >
                <IconoCalendario size={15} />
                {enviando
                  ? 'Subiendo…'
                  : videos.length > 1
                    ? `Subir los ${videos.length} y ${cuandoVideo === 'programar' ? 'repartirlos' : 'publicarlos'}`
                    : (cuandoVideo === 'programar' ? 'Subir y programar' : 'Subir y publicar ahora')}
              </button>
            </div>

            <div className="flex w-[352px] shrink-0 flex-col gap-3">
              <Etiqueta>Vista previa{videos.length > 1 ? ' · el primero' : ''}</Etiqueta>
              <div className="overflow-hidden rounded-xl border border-[#3a3a3c] bg-[#242426]">
                <div className="flex items-center gap-2.5 px-[13px] py-[11px]">
                  <div className="h-8 w-8 shrink-0 rounded-full border border-sky-500 bg-sky-950" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-100">
                      {paginaDestino?.nombre ?? '—'}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">
                      {cuandoVideo === 'programar'
                        ? 'Programado · ' + fechaVideo + ', ' + horaVideo
                        : 'Se publica al terminar la subida'}
                    </div>
                  </div>
                </div>
                <div className="flex h-[260px] items-center justify-center border-y border-[#3a3a3c] bg-[#141415]">
                  {videos[0]
                    ? <video key={videos[0].ruta} src={rutaAUrl(videos[0].ruta)} controls preload="metadata"
                        className="h-[260px] max-w-full bg-black" />
                    : <div className="flex h-[260px] w-[146px] items-center justify-center bg-[#2e2e30] text-slate-400">
                        <IconoVideo size={30} />
                      </div>}
                </div>
              </div>

              <div className="rounded-[11px] border border-emerald-500/35 bg-emerald-500/[0.07] p-[13px]">
                <div className="mb-1.5 text-[11px] font-bold text-emerald-300">Vídeo y Reel son lo mismo</div>
                <p className="text-[10.5px] leading-[1.65] text-slate-300">
                  Meta unificó los dos formatos en junio de 2025: lo que subas se reparte en el feed y en Reels a la vez. No hay
                  que elegir destino ni perder alcance por publicarlo desde aquí.
                </p>
              </div>

              <div className="mt-auto rounded-[11px] border border-sky-500/35 bg-sky-500/[0.07] p-[13px]">
                <div className="mb-1.5 text-[11px] font-bold text-sky-300">Diferencia con las imágenes</div>
                <p className="text-[10.5px] leading-[1.65] text-slate-300">
                  Las fotos se mandan y listo. Los vídeos hay que subirlos enteros antes de que Facebook guarde su hora, así que
                  una tanda de vídeos tarda de verdad. Una vez dentro, lo programado lo guarda Facebook igual que una foto.
                </p>
              </div>
            </div>
          </div>
        ))}

        {/* ───────────── Programadas ───────────── */}
        {pestana === 'programadas' && (!conectado ? <SinConexion onIr={() => setPestana('paginas')} /> : (
          <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 py-[18px]">
            <section className="flex items-start justify-between gap-6 rounded-xl border border-sky-500/40 bg-sky-500/[0.07] px-4 py-3.5">
              <div className="flex items-start gap-3">
                <div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] border border-sky-500 bg-sky-500/[0.14] text-sky-300">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 17.6A5 5 0 0 0 18 8h-1.3A8 8 0 1 0 3 15.3" /><path d="M12 12v9" /><path d="m8 17 4 4 4-4" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-[12.5px] font-bold text-white">Esto se lee de Facebook, no de aquí</h3>
                  <p className="mt-1.5 max-w-[660px] text-[11.5px] leading-relaxed text-slate-300">
                    CIPHER no guarda ninguna lista de lo programado: se la pide a Facebook cada vez que abres esta pestaña.
                    Es lo mismo que ves en el Planificador de Business Suite, en otra ventana. Si cancelas aquí, desaparece allí.
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => void cargarProgramadas()} disabled={cargandoProg}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#3a3a3c] bg-[#2e2e30] px-3 py-2 text-[11px] font-bold text-slate-300 hover:text-white disabled:cursor-not-allowed disabled:text-slate-500">
                <IconoReleer />
                {cargandoProg ? 'Leyendo…' : 'Volver a leer'}
              </button>
            </section>

            {errorProg && <Fallo texto={errorProg} />}
            {fallosProg.length > 0 && (
              <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/[0.08] p-3">
                <div className="mb-1 text-[11.5px] font-bold text-amber-300">Alguna Página no contestó</div>
                {fallosProg.map(f => <p key={f} className="text-[11px] leading-relaxed text-slate-300">{f}</p>)}
              </div>
            )}

            <div className="flex items-baseline justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-slate-300">
                Programadas en tus Páginas{programadas.length ? ' · ' + programadas.length : ''}
              </h3>
              <p className="text-[11px] text-slate-400">De la más próxima a la más lejana</p>
            </div>

            {cargandoProg && programadas.length === 0 && (
              <p role="status" className="text-[12px] text-slate-300">Preguntándole a Facebook…</p>
            )}

            {!cargandoProg && programadas.length === 0 && !errorProg && (
              <p className="rounded-xl border border-dashed border-[#3a3a3c] bg-[#242426] px-5 py-8 text-center text-[11.5px] leading-relaxed text-slate-400">
                No tienes nada esperando su hora.<br />
                <span className="text-slate-500">Lo que programes desde Imágenes o Vídeo aparecerá aquí.</span>
              </p>
            )}

            <div className="flex flex-col gap-2.5">
              {programadas.map(p => (
                <article key={p.id} className="flex items-center gap-3 rounded-[11px] border border-[#3a3a3c] bg-[#242426] px-[13px] py-[11px]">
                  {p.miniatura
                    ? <img src={p.miniatura} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-[#3a3a3c] object-cover" />
                    : <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-600 bg-[#2e2e30] text-slate-400">
                        <IconoImagen size={17} />
                      </div>}
                  <div className="min-w-0 grow">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[11.5px] font-bold text-slate-100">{p.pagina ?? 'Página'}</span>
                    </div>
                    <p className="mt-[5px] truncate text-[11.5px] text-slate-400">
                      {p.texto || <span className="text-slate-500">Sin texto</span>}
                    </p>
                  </div>
                  <div className="min-w-[128px] shrink-0 text-right">
                    <div className="text-xs font-bold text-slate-100">{p.cuando ? horaCorta(p.cuando * 1000) : '—'}</div>
                    <div className="mt-0.5 text-[10.5px] text-slate-400">{p.cuando ? faltaPara(p.cuando * 1000) : ''}</div>
                  </div>
                  <div className="flex shrink-0 gap-[7px]">
                    {porConfirmar === p.id ? (
                      <>
                        <button type="button" onClick={() => void cancelarProgramada(p)} disabled={cancelando === p.id}
                          className="rounded-lg border border-rose-500 bg-rose-500/20 px-[11px] py-[7px] text-[11px] font-bold text-rose-200 hover:bg-rose-500/30 disabled:cursor-not-allowed">
                          {cancelando === p.id ? 'Borrando…' : 'Sí, bórrala'}
                        </button>
                        <button type="button" onClick={() => setPorConfirmar(null)} disabled={cancelando === p.id}
                          className="rounded-lg border border-slate-600 px-[11px] py-[7px] text-[11px] font-bold text-slate-400 hover:text-slate-200">
                          No
                        </button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setPorConfirmar(p.id)} disabled={!!cancelando}
                        className="rounded-lg border border-slate-600 px-[11px] py-[7px] text-[11px] font-bold text-slate-400 hover:border-rose-500/60 hover:text-rose-300 disabled:cursor-not-allowed">
                        Cancelar
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <p className="mt-auto border-t border-[#3a3a3c] pt-3.5 text-[11px] leading-relaxed text-slate-400">
              Cancelar borra la publicación en Facebook y no tiene vuelta atrás. Si alguien la cambia desde Business Suite,
              al volver a leer aparecerá como esté allí: la verdad es la suya.
            </p>
          </div>
        ))}

      </section>

      {mostrarTendencias && (
        <SelectorDeTendencias
          piezas={piezasTendencias}
          resumen={resumenTendencias}
          cargando={cargandoPiezas}
          error={errorPiezas}
          onCerrar={() => setMostrarTendencias(false)}
          onAnadir={anadirDeTendencias}
        />
      )}
    </div>
  );
}
