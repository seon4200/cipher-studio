import { useEffect, useMemo, useState, useCallback } from 'react';
import { X, RefreshCw, FolderOpen, Copy } from 'lucide-react';

// EL PANEL DE TENDENCIAS · las imagenes que hace Cipher Noticias, para revisarlas y subirlas.
// Lee la base de Noticias en SOLO LECTURA (src/main/tendencias.ts); lo que decides aqui
// --me gusta, no me gusta, algo falla, subida-- se guarda en un JSON propio de CIPHER.
// Nada de datos de ejemplo: lo que no existe todavia lo dice en su pestaña.

type Voto = { estado: 'aprobada' | 'rechazada' | 'subida'; motivo: string | null; hora: string };
type Pieza = {
  clave: string; id: number; dia: string; creada: string; gancho: string; resto: string; cuerpo: string[];
  acento: string | null; fichero: string; url: string | null; existe: boolean; credito: string;
  estadoMotor: string; motivoMotor: string | null; categoria: string | null;
  fuente: { nombre: string | null; url: string | null; titulo: string | null; mediosDelEvento: number };
};
type Estado = 'revisar' | 'aprobada' | 'rechazada' | 'subida';
type Pestana = 'imagenes' | 'ideas' | 'replica' | 'videos';

const ESTADOS: Array<[Estado | 'todas', string]> = [['revisar', 'Por revisar'], ['aprobada', 'Listas para subir'], ['rechazada', 'Rechazadas'], ['subida', 'Subidas'], ['todas', 'Todas']];
const MOTIVOS = ['la foto', 'el texto', 'el tema', 'el crédito', 'otra cosa'];
const COLOR_GANCHO: Record<string, string> = { amarillo: 'text-yellow-300', verde: 'text-lime-300', rojo: 'text-rose-400', cian: 'text-cyan-300' };
const ETIQUETA: Record<Estado, { t: string; c: string }> = {
  revisar: { t: 'revisar', c: 'bg-amber-500/25 text-amber-200' }, aprobada: { t: '✔ lista', c: 'bg-emerald-500/30 text-emerald-200' },
  rechazada: { t: '✖', c: 'bg-rose-500/30 text-rose-200' }, subida: { t: 'subida', c: 'bg-sky-500/30 text-sky-200' }
};

type Props = { isOpen: boolean; onClose: () => void };

export default function TrendsPanel ({ isOpen, onClose }: Props) {
  const api: any = (window as any).electronAPI;
  const [piezas, setPiezas] = useState<Pieza[]>([]);
  const [dias, setDias] = useState<Array<{ dia: string; n: number }>>([]);
  const [votos, setVotos] = useState<Record<string, Voto>>({});
  const [error, setError] = useState<string>('');
  const [raiz, setRaiz] = useState<string>('');
  const [cargando, setCargando] = useState(false);
  const [pestana, setPestana] = useState<Pestana>('imagenes');
  const [dia, setDia] = useState<string>('todos');
  const [fEstado, setFEstado] = useState<Estado | 'todas'>('revisar');
  const [selClave, setSelClave] = useState<string | null>(null);
  const [verMotivos, setVerMotivos] = useState(false);
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async () => {
    if (!api || typeof api.tendenciasListar !== 'function') { setError('Esta versión de CIPHER no tiene el lector de Tendencias.'); return; }
    setCargando(true);
    try {
      const r = await api.tendenciasListar();
      setRaiz(r.raiz || '');
      setPiezas(r.piezas || []); setDias(r.dias || []); setVotos(r.votos || {});
      setError(r.success ? '' : (r.error || 'No se pudo leer Noticias'));
    } catch (e: any) { setError(e?.message || 'No se pudo leer Noticias'); }
    finally { setCargando(false); }
  }, [api]);

  useEffect(() => { if (isOpen) cargar(); }, [isOpen, cargar]);

  const estadoDe = useCallback((p: Pieza): Estado => (votos[p.clave]?.estado as Estado) || 'revisar', [votos]);
  const delDia = useMemo(() => dia === 'todos' ? piezas : piezas.filter(p => p.dia === dia), [piezas, dia]);
  const visibles = useMemo(() => fEstado === 'todas' ? delDia : delDia.filter(p => estadoDe(p) === fEstado), [delDia, fEstado, estadoDe]);
  const cuenta = (e: Estado) => delDia.filter(p => estadoDe(p) === e).length;
  const sel = visibles.find(p => p.clave === selClave) || visibles[0] || null;

  const decir = (t: string) => { setAviso(t); window.setTimeout(() => setAviso(a => a === t ? '' : a), 1800); };

  const votar = useCallback(async (estado: Estado, motivo?: string) => {
    if (!sel || !api) return;
    const i = visibles.findIndex(p => p.clave === sel.clave);
    const r = await api.tendenciasVotar({ clave: sel.clave, estado, motivo: motivo ?? null });
    if (!r || !r.success) { decir('No se pudo guardar: ' + (r?.error || '')); return; }
    setVotos(r.votos || {}); setVerMotivos(false);
    decir(estado === 'aprobada' ? '✔ Lista para subir' : estado === 'subida' ? '☁ Marcada como subida' : estado === 'revisar' ? '↩ Vuelve a «por revisar»' : motivo ? '✎ Anotado: falla ' + motivo : '✖ Rechazada');
    // Salta sola a la siguiente del mismo filtro: con 100 al día, eso es lo que hace que se pueda.
    const siguiente = visibles[i + 1] || visibles[i - 1];
    if (fEstado !== 'todas' && fEstado !== estado) setSelClave(siguiente ? siguiente.clave : null);
  }, [sel, api, visibles, fEstado]);

  const copiar = useCallback(async () => {
    if (!sel || !api) return;
    const t = [sel.gancho + ' ' + sel.resto, ...sel.cuerpo, sel.credito, sel.fuente.url ? 'Fuente: ' + sel.fuente.url : ''].filter(Boolean).join('\n\n');
    const r = await api.tendenciasCopiar({ texto: t });
    decir(r && r.success ? '📋 Texto copiado' : 'No se pudo copiar');
  }, [sel, api]);

  // El teclado solo vale con el panel abierto, en esta pestaña y fuera de un campo de texto.
  useEffect(() => {
    if (!isOpen || pestana !== 'imagenes') return;
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const i = sel ? visibles.findIndex(p => p.clave === sel.clave) : -1;
      if (e.key === 'ArrowRight') votar('aprobada');
      else if (e.key === 'ArrowLeft') votar('rechazada');
      else if (e.key === 'f' || e.key === 'F') setVerMotivos(v => !v);
      else if (e.key === 'c' || e.key === 'C') copiar();
      else if (e.key === 'ArrowDown' && visibles[i + 1]) setSelClave(visibles[i + 1].clave);
      else if (e.key === 'ArrowUp' && visibles[i - 1]) setSelClave(visibles[i - 1].clave);
      else if (e.key === 'Escape') onClose();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [isOpen, pestana, sel, visibles, votar, copiar, onClose]);

  if (!isOpen) return null;

  const boton = (activo: boolean) => `w-full flex justify-between text-left text-[12px] px-3 py-1.5 rounded-lg border transition-all ${activo ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-200' : 'border-transparent text-slate-400 hover:bg-[#1C1C1E] hover:text-white'}`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0D0D0F] text-slate-100" onClick={e => e.stopPropagation()}>
      {/* CABECERA: contadores del día */}
      <div className="flex items-center gap-4 px-5 py-3 border-b border-[#3a3a3c] bg-[#1C1C1E]/80 flex-wrap">
        <h2 className="text-base font-bold">📡 Tendencias</h2>
        <select value={dia} onChange={e => { setDia(e.target.value); setSelClave(null); }} className="bg-[#242426] border border-[#3a3a3c] rounded-lg text-[11px] px-2 py-1">
          <option value="todos">Todos los días ({piezas.length})</option>
          {dias.map(d => <option key={d.dia} value={d.dia}>{d.dia} ({d.n})</option>)}
        </select>
        <button onClick={cargar} className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-[#3a3a3c]" title="Volver a leer Noticias"><RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} /></button>
        <div className="flex gap-2 ml-auto">
          {([['revisar', 'por revisar', 'text-amber-400'], ['aprobada', 'listas para subir', 'text-emerald-400'], ['rechazada', 'rechazadas', 'text-rose-400'], ['subida', 'subidas', 'text-sky-400']] as const).map(([k, l, c]) => (
            <button key={k} onClick={() => { setPestana('imagenes'); setFEstado(k); setSelClave(null); }} className="bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl px-3 py-1.5 min-w-[96px] text-left hover:border-[#4a4a4c]">
              <div className={`text-lg font-bold leading-tight ${c}`}>{cuenta(k)}</div><div className="text-[9px] uppercase text-slate-500">{l}</div>
            </button>
          ))}
        </div>
        <button onClick={onClose} className="p-1.5 hover:bg-[#3a3a3c] rounded-lg text-slate-400 hover:text-white" title="Cerrar (Esc)"><X className="h-4 w-4" /></button>
      </div>

      {/* PESTAÑAS */}
      <div className="flex gap-1 px-5 py-2 border-b border-[#3a3a3c]">
        {([['imagenes', '🖼️ Imágenes para subir'], ['ideas', '💎 Ideas nuevas'], ['replica', '🔁 Réplica de referencia'], ['videos', '🎬 Videos']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setPestana(k)} className={`text-[12px] px-3.5 py-1.5 rounded-lg border ${pestana === k ? 'bg-indigo-600/20 border-indigo-500/45 text-indigo-200' : 'border-transparent text-slate-400 hover:text-white'}`}>{l}</button>
        ))}
      </div>

      {error && <div className="mx-5 mt-3 text-[12px] rounded-xl px-4 py-2.5 bg-amber-500/10 border border-amber-500/30 text-amber-300">⚠ {error}{raiz ? <span className="text-amber-200/60"> · Noticias se busca en {raiz}</span> : null}</div>}

      {pestana === 'imagenes' && (
        <div className="flex-1 flex min-h-0">
          {/* FILTROS */}
          <div className="w-[210px] border-r border-[#3a3a3c] p-3 overflow-y-auto flex-shrink-0">
            <p className="text-[10px] uppercase text-slate-500 mb-1.5">Estado</p>
            {ESTADOS.map(([k, l]) => (
              <button key={k} onClick={() => { setFEstado(k); setSelClave(null); }} className={boton(fEstado === k)}>{l}<span className="text-slate-500 text-[11px]">{k === 'todas' ? delDia.length : cuenta(k)}</span></button>
            ))}
            <p className="text-[10px] uppercase text-slate-500 mt-4 mb-1.5">Página / categoría</p>
            <p className="text-[11px] text-slate-500 leading-snug bg-[#1C1C1E] border border-[#3a3a3c] rounded-lg p-2">Aún no: el motor de Noticias no guarda la categoría de cada pieza. Cuando la guarde, aquí se filtra por Seria, Emprende, Mente y espíritu, Social y Chismes.</p>
            <div className="text-[11px] text-slate-500 leading-relaxed bg-[#1C1C1E] border border-[#3a3a3c] rounded-lg p-2.5 mt-4">
              <b className="text-slate-300">Revisar rápido</b><br />→ me gusta / lista<br />← no me gusta<br />F algo falla · C copiar<br />↑ ↓ anterior / siguiente<br />Al votar salta sola a la siguiente.
            </div>
          </div>

          {/* REJILLA */}
          <div className="flex-1 overflow-y-auto p-3 grid gap-2.5 content-start" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(140px,1fr))', gridAutoRows: 'max-content' }}>
            {visibles.length === 0 && <p className="col-span-full text-center text-slate-500 text-sm py-12">{cargando ? 'Leyendo Noticias…' : piezas.length ? 'Nada en este filtro 🎉' : 'Sin piezas todavía.'}</p>}
            {visibles.map(p => {
              const e = estadoDe(p);
              return (
                <button key={p.clave} onClick={() => { setSelClave(p.clave); setVerMotivos(false); }} className={`relative rounded-xl overflow-hidden border-2 bg-[#1C1C1E] text-left ${sel?.clave === p.clave ? 'border-indigo-500 shadow-[0_0_0_3px_rgba(99,102,241,0.25)]' : 'border-transparent'} ${e === 'aprobada' ? 'opacity-60' : e === 'rechazada' ? 'opacity-35' : ''}`}>
                  {p.url ? <img src={p.url} alt="" loading="lazy" className="w-full block object-cover" style={{ aspectRatio: '4/5' }} /> : <div className="w-full flex items-center justify-center text-[10px] text-slate-500" style={{ aspectRatio: '4/5' }}>imagen no encontrada</div>}
                  <span className={`absolute top-1.5 left-1.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${ETIQUETA[e].c}`}>{ETIQUETA[e].t}</span>
                  <span className="block text-[10px] text-slate-400 px-2 py-1 truncate">{p.dia} · {p.fuente.nombre || 'sin fuente'}</span>
                </button>
              );
            })}
          </div>

          {/* DETALLE */}
          <div className="w-[min(460px,40vw)] border-l border-[#3a3a3c] overflow-y-auto p-4 flex-shrink-0">
            {!sel ? <p className="text-slate-500 text-sm text-center py-12">Elige una imagen</p> : (
              <div>
                {sel.url ? <img src={sel.url} alt="" className="w-full rounded-xl border border-[#3a3a3c]" /> : <div className="rounded-xl border border-dashed border-[#3a3a3c] p-8 text-center text-slate-500 text-xs">La imagen no está en disco:<br />{sel.fichero}</div>}
                <div className="flex gap-1.5 flex-wrap my-3">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${ETIQUETA[estadoDe(sel)].c}`}>{estadoDe(sel)}{votos[sel.clave]?.motivo ? ' · falla ' + votos[sel.clave].motivo : ''}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full border border-[#3a3a3c] text-slate-400">motor: {sel.estadoMotor}</span>
                  {sel.fuente.mediosDelEvento > 1 && <span className="text-[10px] px-2 py-0.5 rounded-full border border-sky-500/40 text-sky-300">📰 {sel.fuente.mediosDelEvento} medios</span>}
                </div>
                {sel.motivoMotor && <div className="text-[11px] rounded-lg px-3 py-2 mb-2 bg-amber-500/10 border border-amber-500/30 text-amber-300">El motor la dejó para revisar: {sel.motivoMotor}</div>}
                <div className="grid grid-cols-3 gap-1.5">
                  <button onClick={() => votar('aprobada')} className="rounded-lg py-2 text-[12px] font-semibold bg-emerald-500/15 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25">✔ Me gusta →</button>
                  <button onClick={() => votar('rechazada')} className="rounded-lg py-2 text-[12px] font-semibold bg-rose-500/10 border border-rose-500/45 text-rose-300 hover:bg-rose-500/20">✖ No me gusta ←</button>
                  <button onClick={() => setVerMotivos(v => !v)} className="rounded-lg py-2 text-[12px] font-semibold bg-amber-500/10 border border-amber-500/45 text-amber-300 hover:bg-amber-500/20">✎ Algo falla F</button>
                </div>
                {verMotivos && <div className="flex gap-1.5 flex-wrap mt-2">{MOTIVOS.map(m => <button key={m} onClick={() => votar('rechazada', m)} className="text-[11px] px-2.5 py-1 rounded-full border border-amber-500/45 text-amber-300 hover:bg-amber-500/15">{m}</button>)}</div>}
                <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                  <button onClick={copiar} className="rounded-lg py-2 text-[11px] border border-[#3a3a3c] bg-[#1C1C1E] text-slate-300 hover:border-slate-500 flex items-center justify-center gap-1"><Copy className="h-3 w-3" />Copiar texto</button>
                  <button disabled={!sel.existe} onClick={() => api.tendenciasMostrar({ fichero: sel.fichero })} className="rounded-lg py-2 text-[11px] border border-[#3a3a3c] bg-[#1C1C1E] text-slate-300 hover:border-slate-500 disabled:opacity-40 flex items-center justify-center gap-1"><FolderOpen className="h-3 w-3" />En la carpeta</button>
                  {estadoDe(sel) === 'revisar'
                    ? <button onClick={() => votar('subida')} className="rounded-lg py-2 text-[11px] border border-[#3a3a3c] bg-[#1C1C1E] text-slate-300 hover:border-slate-500">☁ Marcar subida</button>
                    : <button onClick={() => votar('revisar')} className="rounded-lg py-2 text-[11px] border border-[#3a3a3c] bg-[#1C1C1E] text-slate-300 hover:border-slate-500">↩ Deshacer</button>}
                </div>
                <p className="text-[15px] font-bold leading-snug mt-4"><span className={COLOR_GANCHO[sel.acento || ''] || 'text-yellow-300'}>{sel.gancho}</span> {sel.resto}</p>
                <div className="mt-2 space-y-2">{sel.cuerpo.length ? sel.cuerpo.map((t, i) => <p key={i} className="text-[13px] text-slate-300 leading-relaxed">{t}</p>) : <p className="text-[12px] text-slate-500">Esta pieza no trae texto largo.</p>}</div>
                <div className="text-[11px] text-slate-500 border-t border-[#3a3a3c] pt-2 mt-3 space-y-0.5">
                  {sel.credito && <p>{sel.credito}</p>}
                  {sel.fuente.url && <p>Fuente: <a href={sel.fuente.url} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline">{sel.fuente.nombre || sel.fuente.url}</a>{sel.fuente.titulo ? ' · ' + sel.fuente.titulo : ''}</p>}
                  <p>Pieza {sel.id} · {sel.dia}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {pestana !== 'imagenes' && (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-2xl bg-[#1C1C1E] border border-[#3a3a3c] rounded-2xl p-5 text-[13px] text-slate-300 leading-relaxed">
            {pestana === 'ideas' && <><h3 className="text-white font-bold mb-2">💎 Ideas nuevas · todavía no</h3><p>Aquí irán las noticias que se están haciendo virales, cada una con dos botones: <b>Hacer imagen</b> y <b>Crear video</b>. Falta que el motor de Noticias mida cuántos medios se suman a cada evento hora a hora y lea Google Tendencias; sin eso, cualquier «diamante» sería inventado.</p></>}
            {pestana === 'replica' && <><h3 className="text-white font-bold mb-2">🔁 Réplica de referencia · todavía no</h3><p>Subirás una imagen que funcionó y CIPHER hará versiones propias con fotos nuevas, conservando la idea y sin copiar fotos ni marcas de agua del original. Falta el motor que entiende la referencia, busca las fotos y compone (lo que hicimos a mano con el meme).</p></>}
            {pestana === 'videos' && <><h3 className="text-white font-bold mb-2">🎬 Videos virales · todavía no</h3><p>Hace falta una fuente con las vistas del video y de su cuenta: la API de YouTube o el Creative Center de TikTok. Serper no las da.</p></>}
          </div>
        </div>
      )}

      {aviso && <div className="fixed bottom-5 left-1/2 -translate-x-1/2 bg-[#242426] border border-[#3a3a3c] rounded-xl px-4 py-2 text-[12px] shadow-xl">{aviso}</div>}
    </div>
  );
}
