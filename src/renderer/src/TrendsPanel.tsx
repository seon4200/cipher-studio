import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { X, RefreshCw, FolderOpen, Copy, Upload } from 'lucide-react';

// EL PANEL DE TENDENCIAS · lo que hace Cipher Noticias, para revisarlo, subirlo o convertirlo en video.
//   Imágenes  → lee la base de Noticias en SOLO LECTURA; tus votos van a un JSON de CIPHER.
//   Ideas     → eventos con sus señales REALES (medios, horas); «diamante» solo si las cumple.
//   Réplica   → subes una referencia, DeepSeek entiende la idea, busca fotos nuevas y aquí se compone.
//   Videos    → YouTube en tendencia, medido contra la media de su canal (hace falta YOUTUBE_API_KEY).
// Nada de datos de ejemplo: lo que no se puede medir, lo dice.

type Voto = { estado: 'aprobada' | 'rechazada' | 'subida'; motivo: string | null; hora: string };
type Pieza = {
  clave: string; id: number; eventoId: number | null; version: number; versiones: number; dia: string; creada: string; gancho: string; resto: string; cuerpo: string[];
  acento: string | null; fichero: string; url: string | null; existe: boolean; credito: string;
  estadoMotor: string; motivoMotor: string | null; categoria: string | null; tipo: string;
  fuente: { nombre: string | null; url: string | null; titulo: string | null; mediosDelEvento: number };
};
type Idea = { clave: string; eventoId: number; titulo: string; texto: string; horas: number; medios: number; sumados6h: number; diamante: boolean; motivo: string;
  pieza: { clave: string; fichero: string; url: string | null } | null; fuente: { nombre: string | null; url: string | null } };
type Angulo = { angulo: string; gancho: string; resto: string; porque: string };
type Estado = 'revisar' | 'aprobada' | 'rechazada' | 'subida';
type Pestana = 'imagenes' | 'citas' | 'ideas' | 'replica' | 'videos';
// La página fija de las citas. No está en PAGINA_DE porque no sale de una categoría: toda cita
// va a Desarrollo, y por eso el apartado ES la página (John, 8-11-2026).
const PAGINA_CITAS = 'Desarrollo';
export type IdeaParaVideo = { titulo: string; texto: string };

// «Todo lo pendiente» NO es «todas»: lo subido y lo rechazado ya están decididos y salen de la
// mesa de trabajo (John, 8-11-2026: «las que ya se subieron ya no deben aparecer»). Siguen a un
// clic, cada uno en su filtro; no se borra nada.
const ESTADOS: Array<[Estado | 'todas', string]> = [['revisar', 'Por revisar'], ['aprobada', 'Listas para subir'], ['todas', 'Todo lo pendiente'], ['subida', 'Subidas'], ['rechazada', 'Rechazadas']];
const PENDIENTE = (e: Estado) => e === 'revisar' || e === 'aprobada';
const MOTIVOS = ['la foto', 'el texto', 'el tema', 'el crédito', 'otra cosa'];
const PAGINA_DE: Record<string, string> = { 'ciencia': 'Seria', 'salud': 'Seria', 'biología': 'Seria', 'cultura general': 'Seria', 'legales': 'Seria',
  'emprendimiento': 'Emprende', 'negocios': 'Emprende', 'psicología': 'Mente y espíritu', 'filosofía': 'Mente y espíritu', 'religión': 'Mente y espíritu', 'sociales': 'Social', 'chismes': 'Chismes' };
const PAGINAS = ['Seria', 'Emprende', 'Mente y espíritu', 'Social', 'Chismes'];
const DE_RIESGO = new Set(['chismes', 'religión', 'legales']);
const COLOR_GANCHO: Record<string, string> = { amarillo: 'text-yellow-300', verde: 'text-lime-300', rojo: 'text-rose-400', cian: 'text-cyan-300' };
const ETIQUETA: Record<Estado, { t: string; c: string }> = {
  revisar: { t: 'revisar', c: 'bg-amber-500/25 text-amber-200' }, aprobada: { t: '✔ lista', c: 'bg-emerald-500/30 text-emerald-200' },
  rechazada: { t: '✖', c: 'bg-rose-500/30 text-rose-200' }, subida: { t: 'subida', c: 'bg-sky-500/30 text-sky-200' }
};
const caja = 'bg-[#1C1C1E] border border-[#3a3a3c] rounded-2xl';
const btn = 'rounded-lg px-3 py-2 text-[12px] font-semibold border transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

type Props = { isOpen: boolean; onClose: () => void; onCrearVideo?: (idea: IdeaParaVideo) => void };

export default function TrendsPanel ({ isOpen, onClose, onCrearVideo }: Props) {
  const api: any = (window as any).electronAPI;
  const [pestana, setPestana] = useState<Pestana>('imagenes');
  const [aviso, setAviso] = useState('');
  const decir = useCallback((t: string, ms = 2200) => { setAviso(t); window.setTimeout(() => setAviso(a => a === t ? '' : a), ms); }, []);
  const crearVideo = (idea: IdeaParaVideo) => {
    if (!onCrearVideo) { decir('Esta versión de CIPHER no puede crear el video desde aquí'); return; }
    onCrearVideo(idea);
  };
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0D0D0F] text-slate-100" onClick={e => e.stopPropagation()}>
      <div className="flex items-center gap-1 px-5 py-2 border-b border-[#3a3a3c] bg-[#1C1C1E]/80">
        <h2 className="text-base font-bold mr-4">📡 Tendencias</h2>
        {([['imagenes', '🖼️ Imágenes para subir'], ['citas', '❝ Citas'], ['ideas', '💎 Ideas nuevas'], ['replica', '🔁 Réplica de referencia'], ['videos', '🎬 Videos virales']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setPestana(k)} className={`text-[12px] px-3.5 py-1.5 rounded-lg border ${pestana === k ? 'bg-indigo-600/20 border-indigo-500/45 text-indigo-200' : 'border-transparent text-slate-400 hover:text-white'}`}>{l}</button>
        ))}
        <button onClick={onClose} className="ml-auto p-1.5 hover:bg-[#3a3a3c] rounded-lg text-slate-400 hover:text-white" title="Cerrar (Esc)"><X className="h-4 w-4" /></button>
      </div>
      {pestana === 'imagenes' && <Imagenes api={api} decir={decir} crearVideo={crearVideo} onClose={onClose} tipo="noticia" />}
      {pestana === 'citas' && <Imagenes api={api} decir={decir} crearVideo={crearVideo} onClose={onClose} tipo="cita" />}
      {pestana === 'ideas' && <Ideas api={api} decir={decir} crearVideo={crearVideo} />}
      {pestana === 'replica' && <Replica api={api} decir={decir} />}
      {pestana === 'videos' && <Videos api={api} decir={decir} />}
      {aviso && <div className="fixed bottom-5 left-1/2 -translate-x-1/2 bg-[#242426] border border-[#3a3a3c] rounded-xl px-4 py-2 text-[12px] shadow-xl z-[60]">{aviso}</div>}
    </div>
  );
}

// ═══ 1 · IMÁGENES PARA SUBIR ═══════════════════════════════════════════════════════════
function Imagenes ({ api, decir, crearVideo, onClose, tipo }: { api: any; decir: (t: string) => void; crearVideo: (i: IdeaParaVideo) => void; onClose: () => void; tipo: 'noticia' | 'cita' }) {
  // Las citas se revisan con la MISMA pantalla que las noticias: mismos votos, mismos atajos,
  // mismo flujo. Lo único que cambia es qué piezas entran y que no hay página que elegir,
  // porque toda cita va a Desarrollo.
  const esCitas = tipo === 'cita';
  const [piezas, setPiezas] = useState<Pieza[]>([]);
  const [dias, setDias] = useState<Array<{ dia: string; n: number }>>([]);
  const [votos, setVotos] = useState<Record<string, Voto>>({});
  const [cats, setCats] = useState<Record<string, string>>({});
  const [error, setError] = useState(''); const [raiz, setRaiz] = useState('');
  // POR QUÉ NO HAY PIEZAS NUEVAS. No es lo mismo que `error`: leer Noticias puede salir perfecto y
  // aun así el sondeo llevar dos días sin traer nada porque el buscador rechaza cada llamada. Eso
  // pasó el 5-11-2026 y la pantalla sólo decía «Nada en este filtro 🎉».
  const [aviso, setAviso] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false); const [clasificando, setClasificando] = useState(false);
  const [dia, setDia] = useState('todos'); const [fEstado, setFEstado] = useState<Estado | 'todas'>('revisar');
  const [fPagina, setFPagina] = useState('todas');
  const [selClave, setSelClave] = useState<string | null>(null); const [verMotivos, setVerMotivos] = useState(false);

  const cargar = useCallback(async () => {
    if (!api || typeof api.tendenciasListar !== 'function') { setError('Esta versión de CIPHER no tiene el lector de Tendencias.'); return; }
    setCargando(true);
    try {
      const [r, c] = await Promise.all([api.tendenciasListar(), api.tendenciasCategorias()]);
      // Una base vieja no trae `tipo`: entonces todo es noticia y el apartado de Citas sale vacío,
      // que es la verdad, en vez de enseñar noticias donde deberían ir citas.
      const soloDeEsteTipo = (r.piezas || []).filter((p: Pieza) => (p.tipo || 'noticia') === tipo);
      // Los días se vuelven a contar aquí: los que llegan de Noticias cuentan TODAS las piezas, y
      // en el apartado de Citas eso enseñaría días con noticias dentro.
      const porDia = new Map<string, number>();
      for (const p of soloDeEsteTipo) porDia.set(p.dia, (porDia.get(p.dia) ?? 0) + 1);
      setRaiz(r.raiz || ''); setPiezas(soloDeEsteTipo); setVotos(r.votos || {});
      setDias([...porDia.entries()].map(([d, n]) => ({ dia: d, n })).sort((a, b) => b.dia.localeCompare(a.dia)));
      setCats((c && c.categorias) || {});
      setError(r.success ? '' : (r.error || 'No se pudo leer Noticias'));
      setAviso(r.aviso || null);
    } catch (e: any) { setError(e?.message || 'No se pudo leer Noticias'); } finally { setCargando(false); }
  }, [api, tipo]);
  useEffect(() => { cargar(); }, [cargar]);

  const catDe = useCallback((p: Pieza) => p.categoria || cats[p.clave] || null, [cats]);
  const estadoDe = useCallback((p: Pieza): Estado => (votos[p.clave]?.estado as Estado) || 'revisar', [votos]);

  // NO ABRIR EN UN FILTRO VACÍO. Con todo votado, «por revisar» es 0 y el panel parecía muerto
  // aunque hubiera imágenes listas esperando (medido el 8-11-2026: 0 por revisar, 2 listas, 19
  // subidas, 38 rechazadas). Se salta al primer filtro que tenga algo, y sólo mientras el usuario
  // no haya tocado ninguno: en cuanto elige, manda él.
  const elegido = useRef(false);
  useEffect(() => {
    if (elegido.current || !piezas.length) return;
    const n = (e: Estado) => piezas.filter(p => estadoDe(p) === e).length;
    const primero = (['revisar', 'aprobada', 'subida', 'rechazada'] as Estado[]).find(e => n(e) > 0);
    if (primero && primero !== fEstado) setFEstado(primero);
    elegido.current = true;
  }, [piezas, estadoDe, fEstado]);
  const delDia = useMemo(() => piezas.filter(p => (dia === 'todos' || p.dia === dia) && (fPagina === 'todas' || (fPagina === 'sin' ? !catDe(p) : PAGINA_DE[catDe(p) || ''] === fPagina))), [piezas, dia, fPagina, catDe]);
  const visibles = useMemo(() => fEstado === 'todas' ? delDia.filter(p => PENDIENTE(estadoDe(p))) : delDia.filter(p => estadoDe(p) === fEstado), [delDia, fEstado, estadoDe]);
  const cuenta = (e: Estado) => delDia.filter(p => estadoDe(p) === e).length;
  const pendientes = useMemo(() => piezas.filter(p => PENDIENTE(estadoDe(p))), [piezas, estadoDe]);
  const sinCat = piezas.filter(p => !catDe(p));
  const sel = visibles.find(p => p.clave === selClave) || visibles[0] || null;

  const clasificar = async () => {
    if (!sinCat.length) return;
    setClasificando(true);
    const r = await api.tendenciasClasificar({ piezas: sinCat.map(p => ({ clave: p.clave, gancho: p.gancho, resto: p.resto })) });
    setClasificando(false);
    if (r && r.success) { setCats(c => ({ ...c, ...(r.categorias || {}) })); decir('🏷 Clasificadas ' + Object.keys(r.categorias || {}).length + ' imágenes'); }
    else decir('No se pudo clasificar: ' + (r?.error || ''));
  };

  const votar = useCallback(async (estado: Estado, motivo?: string) => {
    if (!sel) return;
    const i = visibles.findIndex(p => p.clave === sel.clave);
    const r = await api.tendenciasVotar({ clave: sel.clave, estado, motivo: motivo ?? null });
    if (!r || !r.success) { decir('No se pudo guardar: ' + (r?.error || '')); return; }
    setVotos(r.votos || {}); setVerMotivos(false);
    decir(estado === 'aprobada' ? '✔ Lista para subir' : estado === 'subida' ? '☁ Marcada como subida' : estado === 'revisar' ? '↩ Vuelve a «por revisar»' : motivo ? '✎ Anotado: falla ' + motivo : '✖ Rechazada');
    const siguiente = visibles[i + 1] || visibles[i - 1];
    if (fEstado !== 'todas' && fEstado !== estado) setSelClave(siguiente ? siguiente.clave : null);
  }, [sel, api, visibles, fEstado, decir]);

  // En una cita el gancho ES la frase y el resto ES el autor, así que pegarlos en una línea deja
  // «…ha comenzado Epicteto». Van como se citan: la frase entre comillas y la firma debajo.
  const textoDe = (p: Pieza) => (p.tipo === 'cita'
    ? [`«${p.gancho}»`, `— ${p.resto}`, ...p.cuerpo, p.credito]
    : [p.gancho + ' ' + p.resto, ...p.cuerpo, p.credito, p.fuente.url ? 'Fuente: ' + p.fuente.url : '']
  ).filter(Boolean).join('\n\n');
  const copiar = useCallback(async () => { if (!sel) return; const r = await api.tendenciasCopiar({ texto: textoDe(sel) }); decir(r && r.success ? '📋 Texto copiado' : 'No se pudo copiar'); }, [sel, api, decir]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const i = sel ? visibles.findIndex(p => p.clave === sel.clave) : -1;
      if (e.key === 'ArrowRight') votar('aprobada'); else if (e.key === 'ArrowLeft') votar('rechazada');
      else if (e.key === 'f' || e.key === 'F') setVerMotivos(v => !v); else if (e.key === 'c' || e.key === 'C') copiar();
      else if (e.key === 'ArrowDown' && visibles[i + 1]) setSelClave(visibles[i + 1].clave);
      else if (e.key === 'ArrowUp' && visibles[i - 1]) setSelClave(visibles[i - 1].clave);
      else if (e.key === 'Escape') onClose(); else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [sel, visibles, votar, copiar, onClose]);

  const filtro = (activo: boolean) => `w-full flex justify-between text-left text-[12px] px-3 py-1.5 rounded-lg border transition-all ${activo ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-200' : 'border-transparent text-slate-400 hover:bg-[#1C1C1E] hover:text-white'}`;
  const cat = sel ? catDe(sel) : null;
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center gap-3 px-5 py-2.5 border-b border-[#3a3a3c] flex-wrap">
        <select value={dia} onChange={e => { setDia(e.target.value); setSelClave(null); }} className="bg-[#242426] border border-[#3a3a3c] rounded-lg text-[11px] px-2 py-1">
          <option value="todos">Todos los días ({pendientes.length} pendientes de {piezas.length})</option>
          {dias.map(d => <option key={d.dia} value={d.dia}>{d.dia} ({pendientes.filter(p => p.dia === d.dia).length} de {d.n})</option>)}
        </select>
        <button onClick={cargar} className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-[#3a3a3c]" title="Volver a leer Noticias"><RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} /></button>
        <div className="flex gap-2 ml-auto">
          {([['revisar', 'por revisar', 'text-amber-400'], ['aprobada', 'listas para subir', 'text-emerald-400'], ['rechazada', 'rechazadas', 'text-rose-400'], ['subida', 'subidas', 'text-sky-400']] as const).map(([k, l, c]) => (
            <button key={k} onClick={() => { elegido.current = true; setFEstado(k); setSelClave(null); }} className="bg-[#1C1C1E] border border-[#3a3a3c] rounded-xl px-3 py-1.5 min-w-[96px] text-left hover:border-[#4a4a4c]">
              <div className={`text-lg font-bold leading-tight ${c}`}>{cuenta(k)}</div><div className="text-[9px] uppercase text-slate-500">{l}</div>
            </button>
          ))}
        </div>
      </div>
      {error && <div className="mx-5 mt-3 text-[12px] rounded-xl px-4 py-2.5 bg-amber-500/10 border border-amber-500/30 text-amber-300">⚠ {error}{raiz ? <span className="text-amber-200/60"> · Noticias se busca en {raiz}</span> : null}</div>}
      {aviso && <div className="mx-5 mt-3 text-[12px] rounded-xl px-4 py-2.5 bg-rose-500/10 border border-rose-500/30 text-rose-300">🛑 {aviso}</div>}
      <div className="flex-1 flex min-h-0">
        <div className="w-[210px] border-r border-[#3a3a3c] p-3 overflow-y-auto flex-shrink-0">
          <p className="text-[10px] uppercase text-slate-500 mb-1.5">Estado</p>
          {ESTADOS.map(([k, l]) => <button key={k} onClick={() => { elegido.current = true; setFEstado(k); setSelClave(null); }} className={filtro(fEstado === k)}>{l}<span className="text-slate-500 text-[11px]">{k === 'todas' ? delDia.filter(p => PENDIENTE(estadoDe(p))).length : cuenta(k)}</span></button>)}
          {/* Las citas no eligen página: todas van a Desarrollo, así que el filtro sobra. */}
          {esCitas ? <>
            <p className="text-[10px] uppercase text-slate-500 mt-4 mb-1.5">Página donde subes</p>
            <p className="text-[12px] text-slate-300 bg-[#1C1C1E] border border-[#3a3a3c] rounded-lg px-3 py-2">{PAGINA_CITAS}<span className="block text-[10px] text-slate-500 mt-0.5">todas las citas van aquí</span></p>
          </> : <>
            <p className="text-[10px] uppercase text-slate-500 mt-4 mb-1.5">Página donde subes</p>
            {['todas', ...PAGINAS, 'sin'].map(k => <button key={k} onClick={() => { setFPagina(k); setSelClave(null); }} className={filtro(fPagina === k)}>{k === 'todas' ? 'Todas' : k === 'sin' ? 'Sin clasificar' : k}
              <span className="text-slate-500 text-[11px]">{piezas.filter(p => (dia === 'todos' || p.dia === dia) && (k === 'todas' || (k === 'sin' ? !catDe(p) : PAGINA_DE[catDe(p) || ''] === k))).length}</span></button>)}
            {sinCat.length > 0 && <button disabled={clasificando} onClick={clasificar} className={`${btn} w-full mt-2 bg-violet-500/10 border-violet-500/40 text-violet-300 hover:bg-violet-500/20`}>{clasificando ? 'Clasificando…' : `🏷 Clasificar ${sinCat.length} con IA`}</button>}
            {sinCat.length > 0 && <p className="text-[10px] text-slate-500 mt-1 leading-snug">Las que el motor aún no trae clasificadas. DeepSeek las clasifica aquí (menos de 1 centavo) y se recuerda.</p>}
          </>}
          <div className="text-[11px] text-slate-500 leading-relaxed bg-[#1C1C1E] border border-[#3a3a3c] rounded-lg p-2.5 mt-4">
            <b className="text-slate-300">Revisar rápido</b><br />→ me gusta / lista<br />← no me gusta<br />F algo falla · C copiar<br />↑ ↓ anterior / siguiente<br />Al votar salta sola a la siguiente.
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3 grid gap-2.5 content-start" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(140px,1fr))', gridAutoRows: 'max-content' }}>
          {visibles.length === 0 && (cargando || piezas.length > 0 || !esCitas
            ? <p className="col-span-full text-center text-slate-500 text-sm py-12">{cargando ? 'Leyendo Noticias…' : piezas.length ? 'Nada en este filtro 🎉' : 'Sin piezas todavía.'}</p>
            // El vacío de Citas dice la verdad entera: qué falta y de quién depende, en vez de un
            // «sin piezas» que parecería una avería.
            : <div className="col-span-full text-center text-slate-400 text-[13px] py-12 px-6 leading-relaxed">
              <p className="text-2xl mb-2">❝</p>
              <p className="font-semibold text-slate-200 mb-1">Todavía no hay citas</p>
              <p>El apartado está montado y funciona igual que el de noticias: se revisan, se votan y se suben a <b className="text-slate-200">{PAGINA_CITAS}</b>.</p>
              <p className="mt-2 text-slate-500">Falta lo que sólo tú puedes decidir: <b className="text-slate-300">qué estilo</b> de los cuatro que te pasé, y <b className="text-slate-300">de dónde salen las citas</b>. Con eso, el motor empieza a llenarlo.</p>
            </div>)}
          {visibles.map(p => {
            const e = estadoDe(p); const c = catDe(p);
            return (
              <button key={p.clave} onClick={() => { setSelClave(p.clave); setVerMotivos(false); }} className={`relative rounded-xl overflow-hidden border-2 bg-[#1C1C1E] text-left ${sel?.clave === p.clave ? 'border-indigo-500 shadow-[0_0_0_3px_rgba(99,102,241,0.25)]' : 'border-transparent'} ${e === 'aprobada' ? 'opacity-60' : e === 'rechazada' ? 'opacity-35' : ''}`}>
                {p.url ? <img src={p.url} alt="" loading="lazy" className="w-full block object-cover" style={{ aspectRatio: '4/5' }} /> : <div className="w-full flex items-center justify-center text-[10px] text-slate-500" style={{ aspectRatio: '4/5' }}>imagen no encontrada</div>}
                <span className={`absolute top-1.5 left-1.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${ETIQUETA[e].c}`}>{c && DE_RIESGO.has(c) && e === 'revisar' ? '⚠ ' : ''}{ETIQUETA[e].t}</span>
                <span className="block text-[10px] text-slate-400 px-2 py-1 truncate">{p.versiones > 1 ? `v${p.version}/${p.versiones} · ` : ''}{c || p.dia} · {p.fuente.nombre || 'sin fuente'}</span>
              </button>
            );
          })}
        </div>
        <div className="w-[min(460px,40vw)] border-l border-[#3a3a3c] overflow-y-auto p-4 flex-shrink-0">
          {!sel ? <p className="text-slate-500 text-sm text-center py-12">Elige una imagen</p> : (
            <div>
              {sel.url ? <img src={sel.url} alt="" className="w-full rounded-xl border border-[#3a3a3c]" /> : <div className="rounded-xl border border-dashed border-[#3a3a3c] p-8 text-center text-slate-500 text-xs">La imagen no está en disco:<br />{sel.fichero}</div>}
              <div className="flex gap-1.5 flex-wrap my-3">
                <span className={`text-[10px] px-2 py-0.5 rounded-full ${ETIQUETA[estadoDe(sel)].c}`}>{estadoDe(sel)}{votos[sel.clave]?.motivo ? ' · falla ' + votos[sel.clave].motivo : ''}</span>
                {cat && <span className="text-[10px] px-2 py-0.5 rounded-full border border-[#3a3a3c] text-slate-300">{cat} · 📄 {PAGINA_DE[cat]}</span>}
                {cat && DE_RIESGO.has(cat) && <span className="text-[10px] px-2 py-0.5 rounded-full border border-amber-500/50 text-amber-300">⚠ revisión obligatoria</span>}
                <span className="text-[10px] px-2 py-0.5 rounded-full border border-[#3a3a3c] text-slate-400">motor: {sel.estadoMotor}</span>
                {sel.versiones > 1 && <span className="text-[10px] px-2 py-0.5 rounded-full border border-violet-500/40 text-violet-300">versión {sel.version} de {sel.versiones} de esta noticia</span>}
                {sel.fuente.mediosDelEvento > 1 && <span className="text-[10px] px-2 py-0.5 rounded-full border border-sky-500/40 text-sky-300">📰 {sel.fuente.mediosDelEvento} medios</span>}
              </div>
              {sel.motivoMotor && <div className="text-[11px] rounded-lg px-3 py-2 mb-2 bg-amber-500/10 border border-amber-500/30 text-amber-300">El motor la dejó para revisar: {sel.motivoMotor}</div>}
              <div className="grid grid-cols-3 gap-1.5">
                <button onClick={() => votar('aprobada')} className={`${btn} bg-emerald-500/15 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25`}>✔ Me gusta →</button>
                <button onClick={() => votar('rechazada')} className={`${btn} bg-rose-500/10 border-rose-500/45 text-rose-300 hover:bg-rose-500/20`}>✖ No me gusta ←</button>
                <button onClick={() => setVerMotivos(v => !v)} className={`${btn} bg-amber-500/10 border-amber-500/45 text-amber-300 hover:bg-amber-500/20`}>✎ Algo falla F</button>
              </div>
              {verMotivos && <div className="flex gap-1.5 flex-wrap mt-2">{MOTIVOS.map(m => <button key={m} onClick={() => votar('rechazada', m)} className="text-[11px] px-2.5 py-1 rounded-full border border-amber-500/45 text-amber-300 hover:bg-amber-500/15">{m}</button>)}</div>}
              <div className="grid grid-cols-2 gap-1.5 mt-1.5">
                <button onClick={copiar} className={`${btn} bg-[#1C1C1E] border-[#3a3a3c] text-slate-300 hover:border-slate-500 flex items-center justify-center gap-1`}><Copy className="h-3 w-3" />Copiar texto</button>
                <button disabled={!sel.existe} onClick={() => api.tendenciasMostrar({ fichero: sel.fichero })} className={`${btn} bg-[#1C1C1E] border-[#3a3a3c] text-slate-300 hover:border-slate-500 flex items-center justify-center gap-1`}><FolderOpen className="h-3 w-3" />En la carpeta</button>
                {estadoDe(sel) === 'revisar'
                  ? <button onClick={() => votar('subida')} className={`${btn} bg-[#1C1C1E] border-[#3a3a3c] text-slate-300 hover:border-slate-500`}>☁ Marcar subida</button>
                  : <button onClick={() => votar('revisar')} className={`${btn} bg-[#1C1C1E] border-[#3a3a3c] text-slate-300 hover:border-slate-500`}>↩ Deshacer</button>}
                <button onClick={() => crearVideo({ titulo: sel.gancho.replace(/[.!?…]+$/, ''), texto: textoDe(sel) })} className={`${btn} bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-500`}>🎬 Crear video</button>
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
    </div>
  );
}

// ═══ 2 · IDEAS NUEVAS ══════════════════════════════════════════════════════════════════
function Ideas ({ api, decir, crearVideo }: { api: any; decir: (t: string, ms?: number) => void; crearVideo: (i: IdeaParaVideo) => void }) {
  const [ideas, setIdeas] = useState<Idea[]>([]); const [angulos, setAngulos] = useState<Record<string, Angulo>>({});
  const [error, setError] = useState(''); const [cargando, setCargando] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  // Igual que en Imágenes: «no hay eventos recientes» es verdad, pero no dice por qué.
  const [aviso, setAviso] = useState<string | null>(null);
  const [votos, setVotos] = useState<Record<string, Voto>>({});
  const [verSubidas, setVerSubidas] = useState(false);
  const cargar = useCallback(async () => {
    setCargando(true);
    const r = await api.tendenciasIdeas();
    setCargando(false);
    setAviso((r && r.aviso) || null);
    if (r && r.success) { setIdeas(r.ideas || []); setAngulos(r.angulos || {}); setVotos(r.votos || {}); setError(''); } else setError(r?.error || 'No se pudo leer Noticias');
  }, [api]);
  useEffect(() => { cargar(); }, [cargar]);

  const angulo = async (i: Idea): Promise<Angulo | null> => {
    if (angulos[i.clave]) return angulos[i.clave];
    setOcupado(i.clave + ':angulo');
    const r = await api.tendenciasAngulo({ clave: i.clave, titulo: i.titulo, texto: i.texto, medios: i.medios });
    setOcupado(null);
    if (!r || !r.success) { decir('No se pudo escribir el ángulo: ' + (r?.error || '')); return null; }
    setAngulos(a => ({ ...a, [i.clave]: r.angulo })); return r.angulo;
  };
  const hacerImagen = async (i: Idea) => {
    const a = await angulo(i); if (!a) return;
    setOcupado(i.clave + ':imagen'); decir('🖼 Haciendo la imagen con el motor de Noticias… (hasta unos minutos)', 6000);
    const r = await api.tendenciasHacerImagen({ eventoId: i.eventoId, gancho: a.gancho, resto: a.resto });
    setOcupado(null);
    if (r && r.success) { decir('✔ Imagen hecha (pieza ' + r.piezaId + '): ya está en «Imágenes para subir»', 4000); cargar(); }
    else decir('No se hizo la imagen: ' + (r?.error || ''), 6000);
  };
  const video = async (i: Idea) => {
    const a = angulos[i.clave];
    crearVideo({ titulo: (a?.gancho || i.titulo).replace(/[.!?…]+$/, '').slice(0, 60),
      texto: [a ? 'ÁNGULO: ' + a.angulo : '', i.titulo, i.texto, i.fuente.url ? 'Fuente: ' + i.fuente.url : ''].filter(Boolean).join('\n\n') });
  };
  // YA SUBIDA = TRABAJO TERMINADO, y el trabajo terminado no se queda en la mesa (John, 8-11-2026).
  // Se esconde, no se borra: el botón de abajo las devuelve. Una idea RECHAZADA sí sigue, porque
  // esa noticia todavía necesita una imagen; lo rechazado fue la imagen, no la noticia.
  const subida = useCallback((i: Idea) => !!(i.pieza && votos[i.pieza.clave]?.estado === 'subida'), [votos]);
  const yaSubidas = ideas.filter(subida).length;
  const alaVista = verSubidas ? ideas : ideas.filter(i => !subida(i));
  const diamantes = alaVista.filter(i => i.diamante), resto = alaVista.filter(i => !i.diamante);
  const tarjeta = (i: Idea) => {
    const a = angulos[i.clave];
    return (
      <div key={i.clave} className={`${caja} p-3.5 flex gap-3`}>
        {i.pieza?.url ? <img src={i.pieza.url} alt="" className="w-[88px] h-[110px] object-cover rounded-lg flex-shrink-0" /> : <div className="w-[88px] h-[110px] rounded-lg flex-shrink-0 border border-dashed border-[#3a3a3c] flex items-center justify-center text-[10px] text-slate-500 text-center p-1">Aún sin imagen</div>}
        <div className="flex-1 min-w-0">
          {i.diamante && <span className="text-[10px] font-bold text-sky-300 bg-sky-500/15 border border-sky-500/35 rounded-full px-2 py-0.5">💎 Diamante</span>}
          <p className="text-[13px] font-bold leading-snug mt-1">{a ? <><span className="text-yellow-300">{a.gancho}</span> {a.resto}</> : i.titulo}</p>
          <div className="flex gap-3 text-[11px] text-slate-400 my-1.5 flex-wrap"><span>🕐 hace <b className="text-slate-200">{i.horas < 1 ? '<1' : Math.round(i.horas)} h</b></span><span>📰 <b className="text-slate-200">{i.medios}</b> medio{i.medios === 1 ? '' : 's'}</span><span>📈 <b className="text-slate-200">+{i.sumados6h}</b> en 6 h</span>{i.fuente.nombre && <span>· {i.fuente.nombre}</span>}</div>
          {!i.diamante && <p className="text-[10px] text-slate-500 mb-1">No es diamante: {i.motivo}</p>}
          {a ? <div className="text-[12px] text-slate-300 bg-[#242426] rounded-lg p-2 mb-1.5"><span className="block text-[10px] uppercase text-violet-300">Ángulo para video</span>{a.angulo}{a.porque ? <span className="block text-[10px] text-slate-500 mt-1">{a.porque}</span> : null}</div>
            : <button disabled={!!ocupado} onClick={() => angulo(i)} className="text-[11px] text-violet-300 hover:underline mb-1.5">{ocupado === i.clave + ':angulo' ? 'Escribiendo el ángulo…' : '✦ Escribir el ángulo (DeepSeek, < 1 centavo)'}</button>}
          <div className="grid grid-cols-2 gap-1.5">
            {i.pieza ? <span className={`${btn} text-center bg-emerald-500/10 border-emerald-500/40 text-emerald-300`}>🖼 Imagen hecha ✔</span>
              : <button disabled={!!ocupado} onClick={() => hacerImagen(i)} className={`${btn} bg-emerald-500/15 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25`}>{ocupado === i.clave + ':imagen' ? 'Haciendo…' : '🖼 Hacer imagen'}</button>}
            <button disabled={!!ocupado} onClick={() => video(i)} className={`${btn} bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-500`}>🎬 Crear video</button>
          </div>
        </div>
      </div>
    );
  };
  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="flex items-center gap-3 mb-1"><h3 className="text-[15px] font-bold">💎 Ideas nuevas</h3><button onClick={cargar} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#3a3a3c]"><RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} /></button></div>
      <p className="text-[12px] text-slate-500 mb-4">Los eventos de las últimas 72 h con sus señales medidas en la base. <b className="text-slate-300">Diamante</b> = 3 o más medios, 2 o más sumados en las últimas 6 h y 24 h o menos. Cada idea sirve para <b className="text-slate-300">hacer la imagen</b> (la hace el motor de Noticias y gasta créditos de Serper) o <b className="text-slate-300">crear un video</b>.</p>
      {error && <div className="text-[12px] rounded-xl px-4 py-2.5 mb-3 bg-amber-500/10 border border-amber-500/30 text-amber-300">⚠ {error}</div>}
      {aviso && <div className="text-[12px] rounded-xl px-4 py-2.5 mb-3 bg-rose-500/10 border border-rose-500/30 text-rose-300">🛑 {aviso}</div>}
      {yaSubidas > 0 && <div className="flex items-center gap-2 text-[11px] mb-3">
        <span className="text-slate-500">{yaSubidas} {yaSubidas === 1 ? 'idea ya subida, escondida' : 'ideas ya subidas, escondidas'}</span>
        <button onClick={() => setVerSubidas(v => !v)} className="text-sky-300 hover:underline">{verSubidas ? 'esconderlas otra vez' : 'verlas'}</button>
      </div>}
      {!cargando && !error && alaVista.length === 0 && ideas.length > 0 && <div className="text-[12px] rounded-xl px-4 py-2.5 mb-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-200">Nada pendiente: las {ideas.length} ideas de estos días ya están subidas.</div>}
      {!cargando && !error && diamantes.length === 0 && alaVista.length > 0 && <div className="text-[12px] rounded-xl px-4 py-2.5 mb-4 bg-sky-500/10 border border-sky-500/30 text-sky-200">Hoy no hay ningún diamante: todos los eventos los cuenta un solo medio. Llegarán cuando Noticias lea temas que cubren varios medios (Serper por tema, Google Tendencias).</div>}
      {!cargando && !error && ideas.length === 0 && <div className="text-[12px] rounded-xl px-4 py-2.5 mb-4 bg-sky-500/10 border border-sky-500/30 text-sky-200">No hay eventos recientes.</div>}
      {diamantes.length > 0 && <div className="grid gap-3 mb-6" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(380px,1fr))' }}>{diamantes.map(tarjeta)}</div>}
      {resto.length > 0 && <><p className="text-[10px] uppercase text-slate-500 mb-2">Otras noticias recientes ({resto.length})</p><div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(380px,1fr))' }}>{resto.map(tarjeta)}</div></>}
    </div>
  );
}

// ═══ 3 · RÉPLICA DE REFERENCIA ═════════════════════════════════════════════════════════
type Casilla = { lugar: string; muestra: string; consulta: string; rotulo: string | null; personas: boolean };
type Foto = { dataUrl: string; fuente: string; autor: string | null; pagina: string | null; licencia: string | null; licenciaConocida: boolean; motivo: string };
type Analisis = { formato: 'meme-2x2' | 'foto-texto'; idea: string; tono: string; titulo: string; casillas: Casilla[]; cambiar: string[]; riesgo: string[]; textosOriginales: string[] };

const cargarImg = (src: string) => new Promise<HTMLImageElement>((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('imagen rota')); i.src = src; });
function cubrir (g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.4, sw, sh, x, y, w, h);
}
function ajustar (g: CanvasRenderingContext2D, texto: string, fuente: (px: number) => string, ancho: number, max: number, min = 28): number {
  for (let px = max; px >= min; px -= 2) { g.font = fuente(px); if (g.measureText(texto).width <= ancho) return px; }
  return min;
}
function lineas (g: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const out: string[] = []; let l = '';
  for (const p of texto.split(/\s+/)) { const t = l ? l + ' ' + p : p; if (g.measureText(t).width > ancho && l) { out.push(l); l = p; } else l = t; }
  if (l) out.push(l); return out;
}
/** Compone la réplica en 1080×1350 (4:5) y la devuelve como JPG. Todo en la pantalla, sin librerías. */
export async function componerReplica (a: Analisis, titulo: string, rotulos: Record<string, string>, fotos: Record<string, string>): Promise<string> {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const impact = (px: number) => `${px}px Impact, "Arial Black", sans-serif`;
  if (a.formato === 'meme-2x2') {
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const M = 16, G = 12, ARR = 150;
    const px = ajustar(g, titulo, impact, W - 2 * M, 104);
    g.font = impact(px); g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(titulo, W / 2, ARR / 2 + 4);
    const cw = (W - 2 * M - G) / 2, ch = (H - ARR - M - G) / 2;
    const pos: Record<string, [number, number]> = { 'arriba-izquierda': [0, 0], 'arriba-derecha': [1, 0], 'abajo-izquierda': [0, 1], 'abajo-derecha': [1, 1] };
    for (const cas of a.casillas) {
      const [cx, cy] = pos[cas.lugar] || [0, 0]; const x = M + cx * (cw + G), y = ARR + cy * (ch + G);
      if (fotos[cas.lugar]) cubrir(g, await cargarImg(fotos[cas.lugar]), x, y, cw, ch); else { g.fillStyle = '#333'; g.fillRect(x, y, cw, ch); }
      const r = (rotulos[cas.lugar] || '').trim();
      if (r) {
        g.font = impact(78); const ls = lineas(g, r.toUpperCase(), cw - 40);
        const rp = ajustar(g, ls.reduce((m, l) => l.length > m.length ? l : m, ''), impact, cw - 40, 78);
        g.font = impact(rp); const paso = rp * 1.08; const y0 = y + ch - 30 - paso * ls.length;
        g.lineWidth = 10; g.strokeStyle = '#000'; g.fillStyle = '#fff'; g.lineJoin = 'round';
        ls.forEach((l, k) => { g.strokeText(l, x + cw / 2, y0 + k * paso + paso / 2); g.fillText(l, x + cw / 2, y0 + k * paso + paso / 2); });
      }
    }
  } else {
    // foto-texto: la foto arriba y el texto en blanco sobre negro, como las piezas de Noticias.
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const alto = 860; const f = fotos[a.casillas[0]?.lugar || 'principal'];
    if (f) cubrir(g, await cargarImg(f), 0, 0, W, alto);
    const grad = g.createLinearGradient(0, alto - 200, 0, alto); grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, '#000');
    g.fillStyle = grad; g.fillRect(0, alto - 200, W, 200);
    const texto = [titulo, ...Object.values(rotulos)].filter(Boolean).join(' ');
    const fuente = (px: number) => `bold ${px}px "Arial Black", Arial, sans-serif`;
    let px = 76; let ls: string[] = [];
    for (; px >= 40; px -= 4) { g.font = fuente(px); ls = lineas(g, texto, W - 120); if (ls.length * px * 1.15 <= H - alto - 40) break; }
    g.font = fuente(px); g.textAlign = 'center'; g.textBaseline = 'middle';
    const y0 = alto + (H - alto - ls.length * px * 1.15) / 2;
    ls.forEach((l, k) => { g.fillStyle = k === 0 ? '#fde047' : '#fff'; g.fillText(l, W / 2, y0 + k * px * 1.15 + px * 0.55); });
  }
  return c.toDataURL('image/jpeg', 0.92);
}

function Replica ({ api, decir }: { api: any; decir: (t: string, ms?: number) => void }) {
  const [ref, setRef] = useState<string | null>(null);
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [titulo, setTitulo] = useState(''); const [rotulos, setRotulos] = useState<Record<string, string>>({});
  const [fotos, setFotos] = useState<Record<string, Foto[]>>({}); // por casilla: [A, B]
  const [elegidaB, setElegidaB] = useState<Record<string, number>>({}); // índice usado por la versión B
  const [versiones, setVersiones] = useState<Record<string, string>>({}); // A/B → jpg
  const [fase, setFase] = useState<'nada' | 'analizando' | 'fotos' | 'listo'>('nada');
  const [error, setError] = useState(''); const [hechas, setHechas] = useState<any[]>([]); const [votos, setVotos] = useState<Record<string, Voto>>({});
  const [pagina, setPagina] = useState('Social'); const [guardadaId, setGuardadaId] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const listar = useCallback(async () => {
    const [r, v] = await Promise.all([api.replicaListar(), api.tendenciasListar()]);
    if (r && r.success) setHechas(r.replicas || []);
    if (v) setVotos(v.votos || {});
  }, [api]);
  useEffect(() => { listar(); }, [listar]);

  const leerArchivo = (f: File) => new Promise<string>((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => mal(new Error('no se pudo leer')); r.readAsDataURL(f); });
  // DeepSeek acepta JPG/PNG/WEBP; se reduce a 1280 px como mucho para no pagar de más.
  const normalizar = async (dataUrl: string) => { const img = await cargarImg(dataUrl); const s = Math.min(1, 1280 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.9); };

  const subir = async (f: File | undefined) => {
    if (!f) return;
    setError(''); setAnalisis(null); setFotos({}); setVersiones({}); setGuardadaId(null);
    try {
      const d = await normalizar(await leerArchivo(f)); setRef(d); setFase('analizando');
      const r = await api.replicaAnalizar({ dataUrl: d });
      if (!r || !r.success) throw new Error(r?.error || 'no se pudo analizar');
      const a: Analisis = r.analisis; setAnalisis(a); setTitulo(a.titulo);
      setRotulos(Object.fromEntries(a.casillas.map(c => [c.lugar, c.rotulo || ''])));
      setFase('fotos'); await buscarTodas(a, d);
    } catch (e: any) { setError(e.message); setFase('nada'); }
  };
  const buscarTodas = async (a: Analisis, referencia: string, solo?: string) => {
    const nuevas: Record<string, Foto[]> = { ...fotos };
    for (const c of a.casillas) {
      if (solo && c.lugar !== solo) continue;
      decir('🔎 Buscando fotos: ' + c.muestra, 4000);
      const r = await api.replicaFotos({ casilla: c, referencia });
      if (!r || !r.success) { setError((r?.error || 'sin fotos') + ' · puedes editar la búsqueda y reintentar esa casilla'); nuevas[c.lugar] = nuevas[c.lugar] || []; continue; }
      nuevas[c.lugar] = r.fotos;
    }
    setFotos(nuevas); setFase('listo');
  };
  const fotoDe = (lugar: string, variante: 'A' | 'B') => { const l = fotos[lugar] || []; if (!l.length) return null; return variante === 'A' ? l[0] : l[elegidaB[lugar] ?? Math.min(1, l.length - 1)]; };
  useEffect(() => {
    if (!analisis || fase !== 'listo') return;
    let vivo = true;
    (async () => {
      const salida: Record<string, string> = {};
      for (const v of ['A', 'B'] as const) {
        const mapa: Record<string, string> = {};
        for (const c of analisis.casillas) { const f = fotoDe(c.lugar, v); if (f) mapa[c.lugar] = f.dataUrl; }
        try { salida[v] = await componerReplica(analisis, titulo, rotulos, mapa); } catch (e) { /* una foto rota no tumba la otra */ }
      }
      if (vivo) setVersiones(salida);
    })();
    return () => { vivo = false; };
  }, [analisis, fase, titulo, rotulos, fotos, elegidaB]);

  const aprobar = async (v: 'A' | 'B') => {
    if (!analisis || !versiones[v]) return;
    const creditos = analisis.casillas.map(c => { const f = fotoDe(c.lugar, v); return f ? `${c.lugar}: ${f.autor || f.fuente}${f.pagina ? ' (' + f.pagina + ')' : ''}${f.licencia ? ' · ' + f.licencia : f.licenciaConocida ? '' : ' · licencia sin confirmar'}` : null; }).filter(Boolean);
    const r = await api.replicaGuardar({ id: guardadaId || undefined, variante: v, jpgDataUrl: versiones[v], meta: { idea: analisis.idea, titulo, rotulos, formato: analisis.formato, riesgo: analisis.riesgo, pagina, creditos } });
    if (!r || !r.success) { decir('No se pudo guardar: ' + (r?.error || '')); return; }
    setGuardadaId(r.id);
    const voto = await api.tendenciasVotar({ clave: 'r:' + r.id + ':' + v, estado: 'aprobada', motivo: null });
    if (voto && voto.success) setVotos(voto.votos || {});
    decir('✔ Versión ' + v + ' guardada y lista para subir' + (analisis.riesgo.length ? ' · ⚠ tema de riesgo: revísala' : ''), 3500);
    listar();
  };

  return (
    <div className="flex-1 overflow-y-auto p-5">
      <h3 className="text-[15px] font-bold mb-1">🔁 Réplica de referencia</h3>
      <p className="text-[12px] text-slate-500 mb-3">Subes algo que funcionó. DeepSeek entiende la idea, se buscan fotos NUEVAS (nunca las del original ni su marca de agua) y aquí se compone tu versión. Formatos: meme 2×2 y foto con texto.</p>
      <div className="flex gap-2 text-[11px] mb-4 flex-wrap">{['1 · Subir', '2 · CIPHER entiende la idea', '3 · Elegir versión', '4 · Lista para subir'].map((p, k) => <span key={p} className={`px-2.5 py-1 rounded-full border ${(['nada', 'analizando', 'fotos', 'listo'].indexOf(fase) >= k) || (k === 3 && guardadaId) ? 'border-indigo-500/50 text-indigo-200 bg-indigo-500/10' : 'border-[#3a3a3c] text-slate-500'}`}>{p}</span>)}</div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => subir(e.target.files?.[0])} />
      {error && <div className="text-[12px] rounded-xl px-4 py-2.5 mb-3 bg-amber-500/10 border border-amber-500/30 text-amber-300">⚠ {error}</div>}
      <div className="grid gap-4" style={{ gridTemplateColumns: 'minmax(260px,1fr) minmax(340px,1.4fr) minmax(240px,1fr)' }}>
        <div className={`${caja} p-3.5`}>
          <p className="text-[10px] uppercase text-slate-500 mb-2">1 · Referencia (no se publica)</p>
          <button onClick={() => input.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); subir(e.dataTransfer.files?.[0]); }}
            className="w-full border-2 border-dashed border-[#3a3a3c] rounded-xl py-3 text-[12px] text-slate-400 hover:border-slate-500 flex items-center justify-center gap-2 mb-2"><Upload className="h-4 w-4" />{ref ? 'Cambiar referencia' : 'Sube o arrastra una imagen'}</button>
          {ref && <img src={ref} alt="" className="w-full rounded-lg opacity-90" />}
          {fase === 'analizando' && <p className="text-[12px] text-indigo-300 mt-2">Mirando la referencia…</p>}
          {analisis && <div className="text-[12px] mt-3 space-y-1.5">
            <p className="text-[10px] uppercase text-violet-300">2 · Lo que entendió</p>
            <p><b className="text-slate-400">Idea:</b> {analisis.idea}</p>
            <p><b className="text-slate-400">Formato:</b> {analisis.formato === 'meme-2x2' ? 'meme 2×2' : 'foto con texto'} · <b className="text-slate-400">Tono:</b> {analisis.tono}</p>
            {analisis.textosOriginales.length > 0 && <p className="text-slate-500">Textos: «{analisis.textosOriginales.join('» · «')}»</p>}
            {analisis.cambiar.length > 0 && <div className="rounded-lg px-2.5 py-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-300">⚠ Se cambia sí o sí: {analisis.cambiar.join(' · ')}</div>}
            {analisis.riesgo.length > 0 && <div className="rounded-lg px-2.5 py-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-300">⚠ Tema de riesgo ({analisis.riesgo.join(', ')}): la revisas tú siempre.</div>}
          </div>}
        </div>
        <div className={`${caja} p-3.5`}>
          <p className="text-[10px] uppercase text-slate-500 mb-2">3 · Versiones nuevas</p>
          {!analisis && <p className="text-[12px] text-slate-500">Sube una referencia para empezar.</p>}
          {analisis && fase === 'fotos' && <p className="text-[12px] text-indigo-300">Buscando fotos nuevas para cada casilla… (unos segundos por casilla)</p>}
          {analisis && fase === 'listo' && <>
            <div className="grid grid-cols-2 gap-2.5">{(['A', 'B'] as const).map(v => (
              <div key={v} className="border border-[#3a3a3c] rounded-xl p-1.5">
                {versiones[v] ? <img src={versiones[v]} alt="" className="w-full rounded-lg" /> : <div className="aspect-[4/5] flex items-center justify-center text-[11px] text-slate-500">componiendo…</div>}
                <button disabled={!versiones[v]} onClick={() => aprobar(v)} className={`${btn} w-full mt-1.5 bg-emerald-500/15 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25`}>✔ Me gusta la {v}</button>
              </div>))}</div>
            <p className="text-[10px] uppercase text-slate-500 mt-3 mb-1">Textos (se pueden editar)</p>
            <label className="block text-[10px] text-slate-500">Título<input value={titulo} onChange={e => setTitulo(e.target.value)} className="block w-full mt-0.5 bg-[#242426] border border-[#3a3a3c] rounded-lg px-2 py-1.5 text-[12px] text-white" /></label>
            {analisis.casillas.map(c => (
              <div key={c.lugar} className="mt-1.5">
                <label className="block text-[10px] text-slate-500">{c.lugar} · {c.muestra}<input value={rotulos[c.lugar] || ''} onChange={e => setRotulos(r => ({ ...r, [c.lugar]: e.target.value }))} placeholder="(sin rótulo)" className="block w-full mt-0.5 bg-[#242426] border border-[#3a3a3c] rounded-lg px-2 py-1.5 text-[12px] text-white" /></label>
                <div className="flex gap-2 mt-0.5 text-[10px]">
                  <span className="text-slate-500 truncate">foto: {fotoDe(c.lugar, 'A')?.autor || fotoDe(c.lugar, 'A')?.fuente || 'ninguna'}</span>
                  {(fotos[c.lugar] || []).length > 1 && <button onClick={() => setElegidaB(b => ({ ...b, [c.lugar]: (b[c.lugar] ?? 1) === 1 ? 0 : 1 }))} className="text-violet-300 hover:underline">⇄ cambiar en la B</button>}
                  <button onClick={() => ref && buscarTodas(analisis, ref, c.lugar)} className="text-violet-300 hover:underline">🔄 otra búsqueda</button>
                </div>
              </div>))}
            <p className="text-[10px] uppercase text-slate-500 mt-3 mb-1">4 · ¿Dónde se sube?</p>
            <div className="flex gap-1.5 flex-wrap">{PAGINAS.map(p => <button key={p} onClick={() => setPagina(p)} className={`text-[11px] px-2.5 py-1 rounded-full border ${pagina === p ? 'border-indigo-500/50 text-indigo-200 bg-indigo-500/15' : 'border-[#3a3a3c] text-slate-400'}`}>{p}</button>)}</div>
          </>}
        </div>
        <div className={`${caja} p-3.5`}>
          <p className="text-[10px] uppercase text-slate-500 mb-2">Lo que comprueba antes de dártela</p>
          <ul className="text-[12px] text-slate-300 space-y-1 list-disc pl-4">
            <li>DeepSeek ve la referencia al lado: descarta la misma foto o un recorte suyo</li><li>Sin marcas de agua ni logos ajenos</li>
            <li>Sin caras reconocibles de víctimas reales</li><li>Fotos reales, no ilustraciones ni capturas</li><li>Si critica a un grupo, lo pasa a una postura («Algunos…»)</li>
          </ul>
          <p className="text-[10px] text-slate-500 mt-2">Coste: unos centavos de DeepSeek por réplica. Las fotos salen de la web, Wikimedia, Pexels y Pixabay: el crédito de cada una se guarda con la réplica.</p>
          <p className="text-[10px] uppercase text-slate-500 mt-4 mb-2">Réplicas hechas ({hechas.length})</p>
          <div className="grid grid-cols-3 gap-1.5">{hechas.flatMap(h => h.variantes.map((v: any) => {
            const voto = votos['r:' + h.id + ':' + v.variante];
            return <button key={h.id + v.variante} title={h.idea} onClick={() => api.replicaMostrar({ fichero: v.fichero })} className="relative">
              <img src={v.url} alt="" className="w-full rounded-md" /><span className={`absolute top-1 left-1 text-[8px] font-bold px-1 rounded ${voto ? ETIQUETA[voto.estado as Estado].c : ETIQUETA.revisar.c}`}>{v.variante} {voto ? ETIQUETA[voto.estado as Estado].t : ''}</span></button>;
          }))}</div>
        </div>
      </div>
    </div>
  );
}

// ═══ 4 · VIDEOS VIRALES (YouTube) ══════════════════════════════════════════════════════
function Videos ({ api, decir }: { api: any; decir: (t: string, ms?: number) => void }) {
  const [videos, setVideos] = useState<any[]>([]); const [error, setError] = useState(''); const [sinClave, setSinClave] = useState(false);
  const [cargando, setCargando] = useState(false); const [region, setRegion] = useState('MX');
  const cargar = useCallback(async () => {
    setCargando(true);
    const r = await api.youtubeTendencias({ region });
    setCargando(false);
    if (r && r.success) { setVideos(r.videos || []); setError(''); setSinClave(false); }
    else { setSinClave(r?.code === 'SIN_CLAVE'); setError(r?.error || 'No se pudo leer YouTube'); }
  }, [api, region]);
  useEffect(() => { cargar(); }, [cargar]);
  const descargar = async (v: any) => {
    decir('⬇ Descargando a «Idea para video»…', 4000);
    const r = await api.descargarVideo({ url: v.url, carpeta: 'ideas' });
    decir(r && r.success ? '✔ Descargado: lo tienes en el panel Descargar → Idea para video' : 'No se pudo descargar: ' + (r?.error || ''), 5000);
  };
  const SELLO: Record<string, string> = { diamante: '💎 Diamante en bruto', viral: '🔥 Viral confirmado', creciendo: '📈 Creciendo rápido' };
  const fmt = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n);
  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="flex items-center gap-3 mb-1"><h3 className="text-[15px] font-bold">🎬 Videos virales</h3>
        <select value={region} onChange={e => setRegion(e.target.value)} className="bg-[#242426] border border-[#3a3a3c] rounded-lg text-[11px] px-2 py-1">{['MX', 'US', 'ES', 'AR', 'CO', 'CL', 'PE'].map(r => <option key={r}>{r}</option>)}</select>
        <button onClick={cargar} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#3a3a3c]"><RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} /></button></div>
      <p className="text-[12px] text-slate-500 mb-4">Los 50 videos en tendencia de YouTube, ordenados por cuántas veces superan la media de su canal. 💎 = 8 h o menos y 8 veces o más.</p>
      {sinClave ? (
        <div className={`${caja} p-5 max-w-2xl text-[13px] text-slate-300 leading-relaxed`}>
          <h4 className="text-white font-bold mb-2">Falta la clave de YouTube</h4>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Entra en <b>console.cloud.google.com</b> con tu cuenta de Google y crea un proyecto (por ejemplo «CIPHER»).</li>
            <li>En «APIs y servicios → Biblioteca», activa <b>YouTube Data API v3</b>.</li>
            <li>En «Credenciales», crea una <b>clave de API</b> y restríngela a YouTube Data API v3.</li>
            <li>Añádela al <b>.env</b> de CIPHER como <code className="text-amber-300">YOUTUBE_API_KEY=…</code> y reinicia CIPHER.</li>
          </ol>
          <p className="text-[11px] text-slate-500 mt-2">Es gratis: 10.000 unidades al día y cada lectura de este panel gasta 2.</p>
        </div>
      ) : error ? <div className="text-[12px] rounded-xl px-4 py-2.5 bg-amber-500/10 border border-amber-500/30 text-amber-300">⚠ {error}</div> : (
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(320px,1fr))' }}>{videos.map(v => (
          <div key={v.id} className={`${caja} overflow-hidden`}>
            {v.miniatura && <img src={v.miniatura} alt="" className="w-full aspect-video object-cover" />}
            <div className="p-3">
              {v.sello && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-300">{SELLO[v.sello]}</span>}
              <p className="text-[13px] font-semibold leading-snug mt-1.5" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{v.titulo}</p>
              <p className="text-[11px] text-slate-400 mt-1">{v.canal} · hace {Math.round(v.horas)} h · 👁 {fmt(v.vistas)}{v.veces != null ? ` · ${v.veces}× su canal` : ''}</p>
              <div className="grid grid-cols-2 gap-1.5 mt-2">
                <a href={v.url} target="_blank" rel="noreferrer" className={`${btn} text-center bg-rose-600 border-rose-600 text-white hover:bg-rose-500`}>▶ Ver</a>
                <button onClick={() => descargar(v)} className={`${btn} bg-[#242426] border-[#3a3a3c] text-slate-200 hover:border-slate-500`}>⬇ A «Ideas»</button>
              </div>
            </div>
          </div>))}</div>
      )}
    </div>
  );
}
