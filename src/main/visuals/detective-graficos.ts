/**
 * DETECTIVE GRÁFICOS (28-11-2026): elementos gráficos (textos, nombres, lugares, cifras, íconos)
 * encima del montaje ya hecho, generados y dibujados por `detective/elementos/graficos.py`.
 *
 *   - `prepararDetectiveGraficos`: lanza `graficos.py crear` sobre `project-state.json` y escribe
 *     `<proyecto>/detective-graficos/manifiesto.json`, `<id>/%04d.png` y `<id>.webm`.
 *   - `redibujarDetectiveGraficos`: guarda el manifiesto editado y lanza `graficos.py dibujar [--solo=...]`.
 *   - `pegarDetectiveGraficos`: en el export (`export-video`), pega las secuencias `%04d.png` sobre el MP4
 *     ya concatenado (siguiendo el modelo de `pegarPegatinas`), respetando los tiempos `startSeconds` y
 *     `durationSeconds` actuales de los clips en la pista `Detective gráficos`.
 */
import { execFile, spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import { carpetaCodigo } from './detective';

const ejecutar = promisify(execFile);

export interface ElementoDetectiveGrafico {
  id: string;
  pieza: string;
  textos: string[];
  inicio: number;
  fin: number;
  dy: number;
  frase: string;
  por: string;
  sobre?: string;
  frames?: number;
  carpeta?: string;
  webm?: string;
}

export interface ManifiestoDetectiveGraficos {
  version: number;
  director: string;
  pct: number;
  instrucciones: string;
  total: number;
  cuadro: { w: number; h: number };
  elementos: ElementoDetectiveGrafico[];
  rechazados?: Array<Record<string, unknown>>;
}

export interface PiezaCatalogoDetective {
  nombre: string;
  grupo: string;
  textos: string[];
  cuando?: string;
}

export const TOPE_DETECTIVE_GRAFICOS_MS = 15 * 60 * 1000;

export const carpetaDetectiveGraficos = (projectPath: string) => path.join(projectPath, 'detective-graficos');
const rutaManifiesto = (projectPath: string) => path.join(carpetaDetectiveGraficos(projectPath), 'manifiesto.json');

async function escribirAtomico(ruta: string, texto: string) {
  await fs.promises.mkdir(path.dirname(ruta), { recursive: true });
  const tmp = `${ruta}.${process.pid}.tmp`;
  await fs.promises.writeFile(tmp, texto, 'utf8');
  await fs.promises.rename(tmp, ruta);
}

export async function leerDetectiveGraficos(projectPath: string): Promise<ManifiestoDetectiveGraficos | null> {
  if (!projectPath) return null;
  try {
    return JSON.parse(await fs.promises.readFile(rutaManifiesto(projectPath), 'utf8')) as ManifiestoDetectiveGraficos;
  } catch {
    return null;
  }
}

let catalogoCache: PiezaCatalogoDetective[] | null = null;
export function leerCatalogoDetectiveGraficos(): PiezaCatalogoDetective[] {
  if (catalogoCache) return catalogoCache;
  try {
    const dir = path.join(carpetaCodigo(), 'elementos');
    const esp = JSON.parse(fs.readFileSync(path.join(dir, 'espacios.json'), 'utf8'));
    const el = JSON.parse(fs.readFileSync(path.join(dir, 'elementos.json'), 'utf8'));
    const piezas: any[] = esp.piezas || [];
    const cuandoPorPieza = new Map<number, string>();
    for (const fam of el.elementos || []) {
      const c = String(fam.cuando || '');
      for (const fo of fam.formas || []) {
        if (typeof fo.pieza === 'number') cuandoPorPieza.set(fo.pieza, c);
      }
    }
    const sinFotoNo = ['silueta', 'sobre una cara', 'Recorte de persona'];
    const out: PiezaCatalogoDetective[] = [];
    piezas.forEach((p, idx) => {
      if (p.tipo !== 'pieza') return;
      if ((p.fotos && p.fotos.length) || (p.banderas && p.banderas.length)) return;
      if (sinFotoNo.some(x => String(p.nombre || '').includes(x))) return;
      out.push({
        nombre: String(p.nombre),
        grupo: String(p.grupo || ''),
        textos: Array.isArray(p.textos) ? p.textos.map(String) : [],
        cuando: cuandoPorPieza.get(idx) || '',
      });
    });
    catalogoCache = out;
    return out;
  } catch {
    return [];
  }
}

function leerResultadoLinea(todo: string): { ok: boolean; motivo: string; elementos?: number; director?: string } | null {
  const lineas = todo.trim().split(/\r?\n/).reverse();
  for (const l of lineas) {
    const idx = l.indexOf('RESULTADO ');
    if (idx >= 0) {
      try { return JSON.parse(l.slice(idx + 'RESULTADO '.length)); } catch { /* sigue */ }
    }
  }
  return null;
}

async function ejecutarGraficosPy(args: string[], avisar: (m: string) => void): Promise<{ ok: boolean; motivo: string }> {
  let codigo: string;
  try { codigo = carpetaCodigo(); } catch (e: any) { return { ok: false, motivo: String(e?.message || e) }; }
  const script = path.join(codigo, 'elementos', 'graficos.py');
  if (!fs.existsSync(script)) return { ok: false, motivo: 'falta detective/elementos/graficos.py' };
  const python = process.env.DETECTIVE_PYTHON || 'python';
  let todo = '';
  const salida = await new Promise<number | string>((resolve) => {
    let p: ChildProcess;
    try {
      p = spawn(python, ['-u', script, ...args], {
        cwd: path.join(codigo, 'elementos'),
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        windowsHide: true,
      });
    } catch (e: any) { resolve('no arranca: ' + String(e?.message || e)); return; }
    const plazo = setTimeout(() => {
      if (p.pid != null && process.platform === 'win32') spawn('taskkill', ['/PID', String(p.pid), '/T', '/F']);
      else p.kill('SIGKILL');
      resolve('pasó el tope de ' + Math.round(TOPE_DETECTIVE_GRAFICOS_MS / 60000) + ' min');
    }, TOPE_DETECTIVE_GRAFICOS_MS);
    let pendiente = '';
    const leer = (d: Buffer) => {
      const s = d.toString('utf8');
      todo += s;
      if (todo.length > 200000) todo = todo.slice(-100000);
      pendiente += s;
      const lineas = pendiente.split(/\r?\n/);
      pendiente = lineas.pop() || '';
      for (const l of lineas.map(x => x.trim()).filter(Boolean)) {
        if (l.startsWith('detective-graficos: ')) avisar(l.slice('detective-graficos: '.length).slice(0, 200));
      }
    };
    p.stdout!.on('data', leer);
    p.stderr!.on('data', leer);
    p.on('error', e => { clearTimeout(plazo); resolve('no se pudo ejecutar: ' + String(e?.message || e)); });
    p.on('close', c => { clearTimeout(plazo); resolve(c ?? -1); });
  });
  if (typeof salida === 'string') return { ok: false, motivo: salida };
  const r = leerResultadoLinea(todo);
  if (!r) {
    const cola = todo.trim().split(/\r?\n/).slice(-3).join(' | ');
    return { ok: false, motivo: `terminó con código ${salida} sin resultado${cola ? ': ' + cola.slice(-300) : ''}` };
  }
  return { ok: r.ok, motivo: r.motivo };
}

export async function prepararDetectiveGraficos(o: {
  projectPath: string;
  pct: number;
  instrucciones?: string;
  director?: 'claude' | 'reglas';
  avisar?: (m: string) => void;
}): Promise<{ ok: boolean; motivo: string; manifiesto?: ManifiestoDetectiveGraficos }> {
  const avisar = o.avisar ?? (() => {});
  const destino = carpetaDetectiveGraficos(o.projectPath);
  await fs.promises.mkdir(destino, { recursive: true });
  const estado = path.join(o.projectPath, 'project-state.json');
  if (!fs.existsSync(estado)) return { ok: false, motivo: 'No existe project-state.json en el proyecto.' };

  const args = ['crear', `--estado=${estado}`, `--destino=${destino}`, `--pct=${Math.max(0, Math.min(100, Math.round(o.pct)))}`];
  if (o.director) args.push(`--director=${o.director}`);
  if (o.instrucciones && o.instrucciones.trim()) {
    const rutaInst = path.join(destino, '_instrucciones.txt');
    await fs.promises.writeFile(rutaInst, o.instrucciones.trim(), 'utf8');
    args.push(`--instrucciones=${rutaInst}`);
  }
  const r = await ejecutarGraficosPy(args, avisar);
  if (!r.ok) return { ok: false, motivo: r.motivo };
  const man = await leerDetectiveGraficos(o.projectPath);
  if (!man) return { ok: false, motivo: 'No se pudo leer el manifiesto de Detective gráficos.' };
  return { ok: true, motivo: r.motivo, manifiesto: man };
}

export async function redibujarDetectiveGraficos(o: {
  projectPath: string;
  manifiesto?: ManifiestoDetectiveGraficos;
  soloIds?: string[];
  avisar?: (m: string) => void;
}): Promise<{ ok: boolean; motivo: string; manifiesto?: ManifiestoDetectiveGraficos }> {
  const avisar = o.avisar ?? (() => {});
  const destino = carpetaDetectiveGraficos(o.projectPath);
  if (o.manifiesto) {
    await escribirAtomico(rutaManifiesto(o.projectPath), JSON.stringify(o.manifiesto, null, 1));
  }
  if (!fs.existsSync(rutaManifiesto(o.projectPath))) {
    return { ok: false, motivo: 'No hay manifiesto de Detective gráficos para redibujar.' };
  }
  const args = ['dibujar', `--destino=${destino}`];
  if (o.soloIds && o.soloIds.length) {
    args.push(`--solo=${o.soloIds.join(',')}`);
  }
  const r = await ejecutarGraficosPy(args, avisar);
  if (!r.ok) return { ok: false, motivo: r.motivo };
  const man = await leerDetectiveGraficos(o.projectPath);
  return { ok: true, motivo: r.motivo, manifiesto: man || undefined };
}

export async function instruirDetectiveGraficos(o: {
  projectPath: string;
  instrucciones: string;
  manifiesto?: ManifiestoDetectiveGraficos;
  avisar?: (m: string) => void;
}): Promise<{ ok: boolean; motivo: string; manifiesto?: ManifiestoDetectiveGraficos }> {
  const avisar = o.avisar ?? (() => {});
  const destino = carpetaDetectiveGraficos(o.projectPath);
  await fs.promises.mkdir(destino, { recursive: true });
  if (o.manifiesto) {
    await escribirAtomico(rutaManifiesto(o.projectPath), JSON.stringify(o.manifiesto, null, 1));
  }
  if (!fs.existsSync(rutaManifiesto(o.projectPath))) {
    return { ok: false, motivo: 'Aún no hay elementos Detective generados para aplicar la instrucción.' };
  }
  const rutaInst = path.join(destino, '_instrucciones.txt');
  await fs.promises.writeFile(rutaInst, (o.instrucciones || '').trim(), 'utf8');
  const r = await ejecutarGraficosPy(['instruir', `--destino=${destino}`, `--instrucciones=${rutaInst}`], avisar);
  if (!r.ok) return { ok: false, motivo: r.motivo };
  const man = await leerDetectiveGraficos(o.projectPath);
  return { ok: true, motivo: r.motivo, manifiesto: man || undefined };
}

export async function agregarDetectiveGraficos(o: {
  projectPath: string;
  instrucciones: string;
  pct?: number;
  manifiesto?: ManifiestoDetectiveGraficos;
  avisar?: (m: string) => void;
}): Promise<{ ok: boolean; motivo: string; manifiesto?: ManifiestoDetectiveGraficos }> {
  const avisar = o.avisar ?? (() => {});
  const destino = carpetaDetectiveGraficos(o.projectPath);
  await fs.promises.mkdir(destino, { recursive: true });
  if (o.manifiesto) {
    await escribirAtomico(rutaManifiesto(o.projectPath), JSON.stringify(o.manifiesto, null, 1));
  }
  if (!fs.existsSync(rutaManifiesto(o.projectPath))) {
    return { ok: false, motivo: 'Aún no hay elementos Detective generados; usa «Construir montaje» o «Regenerar» primero.' };
  }
  const estado = path.join(o.projectPath, 'project-state.json');
  if (!fs.existsSync(estado)) return { ok: false, motivo: 'No existe project-state.json en el proyecto.' };
  const rutaInst = path.join(destino, '_instrucciones.txt');
  await fs.promises.writeFile(rutaInst, (o.instrucciones || '').trim(), 'utf8');
  const args = ['agregar', `--estado=${estado}`, `--destino=${destino}`, `--instrucciones=${rutaInst}`];
  if (typeof o.pct === 'number') args.push(`--pct=${Math.max(0, Math.min(100, Math.round(o.pct)))}`);
  const r = await ejecutarGraficosPy(args, avisar);
  if (!r.ok) return { ok: false, motivo: r.motivo };
  const man = await leerDetectiveGraficos(o.projectPath);
  return { ok: true, motivo: r.motivo, manifiesto: man || undefined };
}

/**
 * EL EXPORT: pega los elementos de Detective gráficos encima del MP4 ya montado
 * (igual que `pegarPegatinas`: después de las capas, antes de los sonidos, la música y los subtítulos).
 *
 * Lee los tiempos `startSeconds` y `durationSeconds` de los clips `type === 'graphic'` del timeline si
 * vienen, para que cualquier movimiento o borrado hecho en la pista se respete en el vídeo final.
 */
export async function pegarDetectiveGraficos(o: {
  entrada: string;
  projectPath: string;
  clips?: any[];
  avisar?: (m: string) => void;
}): Promise<{ ok: boolean; motivo: string; segundos?: number }> {
  const avisar = o.avisar ?? (() => {});
  const m = await leerDetectiveGraficos(o.projectPath);
  if (!m || !Array.isArray(m.elementos) || !m.elementos.length) {
    return { ok: false, motivo: 'Sin elementos Detective.' };
  }
  const destino = carpetaDetectiveGraficos(o.projectPath);
  // Si el timeline trae clips de tipo 'graphic' con id de Detective, respetamos los que siguen en pista y su hora actual.
  const clipsGraficos = Array.isArray(o.clips) ? o.clips.filter(c => c && c.type === 'graphic') : [];
  const porIdEnTimeline = new Map<string, { inicio: number; duracion: number }>();
  for (const c of clipsGraficos) {
    const elId = String(c.graphicData?.id || String(c.id || '').replace(/^det-/, ''));
    if (elId) {
      porIdEnTimeline.set(elId, {
        inicio: Number(c.startSeconds) || 0,
        duracion: Number(c.durationSeconds) || 0,
      });
    }
  }
  // Si hay clips en timeline, solo exportamos los que están en la pista; si ningún clip coincide, usamos el manifiesto.
  const filtrarPorTimeline = porIdEnTimeline.size > 0 || (Array.isArray(o.clips) && clipsGraficos.length === 0);
  if (Array.isArray(o.clips) && clipsGraficos.length === 0) {
    return { ok: false, motivo: 'Pista Detective gráficos vacía.' };
  }

  const vivas = m.elementos
    .filter(el => !filtrarPorTimeline || porIdEnTimeline.has(el.id))
    .map(el => {
      const t = porIdEnTimeline.get(el.id);
      const carpeta = el.carpeta && fs.existsSync(el.carpeta) ? el.carpeta : path.join(destino, el.id);
      return {
        ...el,
        carpeta,
        inicio: t ? t.inicio : Number(el.inicio) || 0,
        duracion: t ? t.duracion : Math.max(0, (Number(el.fin) || 0) - (Number(el.inicio) || 0)),
      };
    })
    .filter(el => fs.existsSync(path.join(el.carpeta, '0000.png')) && el.duracion > 0.2)
    .sort((a, b) => a.inicio - b.inicio);

  if (!vivas.length) return { ok: false, motivo: 'Sin elementos Detective válidos en disco.' };

  const comienzo = Date.now();
  const { stdout } = await ejecutar('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', o.entrada,
  ]);
  const [W, H] = String(stdout).trim().split(',').map(Number);
  const cuadro = m.cuadro || { w: 1080, h: 1920 };
  if (W > 0 && H > 0 && Math.abs(W / H - cuadro.w / cuadro.h) > 0.02) {
    return {
      ok: false,
      motivo: `Los elementos Detective se dibujaron para ${cuadro.w}x${cuadro.h} y el vídeo es de ${W}x${H}.`,
    };
  }
  const k = W > 0 ? W / cuadro.w : 1;
  const args = ['-y', '-v', 'error', '-i', o.entrada];
  for (const el of vivas) {
    args.push('-framerate', '30', '-i', path.join(el.carpeta, '%04d.png'));
  }
  const filtros: string[] = [];
  let ultimo = '0:v';
  vivas.forEach((el, n) => {
    filtros.push(`[${n + 1}:v]${k !== 1 ? `scale=iw*${k.toFixed(4)}:-1,` : ''}setpts=PTS-STARTPTS+${el.inicio.toFixed(4)}/TB[dg${n}]`);
    filtros.push(`[${ultimo}][dg${n}]overlay=0:0:eof_action=pass[vdg${n}]`);
    ultimo = 'vdg' + n;
  });
  const salida = o.entrada.replace(/(\.[^.]+)$/, '.detective-graficos$1');
  args.push(
    '-filter_complex', filtros.join(';'),
    '-map', `[${ultimo}]`, '-map', '0:a?',
    '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p',
    '-c:a', 'copy', salida,
  );
  await new Promise<void>((resolve, reject) => {
    const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    ff.stderr.on('data', d => { err += String(d); if (err.length > 8000) err = err.slice(-4000); });
    ff.once('error', reject);
    ff.once('close', c => (c === 0 ? resolve() : reject(new Error('ffmpeg ' + c + ' ' + err.slice(-400)))));
  });
  await fs.promises.rename(salida, o.entrada);
  avisar(`[DETECTIVE-GRAFICOS] ${vivas.length} elementos pegados${H && H !== cuadro.h ? ` (vídeo de ${W}x${H})` : ''}`);
  return { ok: true, motivo: `${vivas.length} elementos Detective`, segundos: (Date.now() - comienzo) / 1000 };
}
