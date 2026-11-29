/**
 * DETECTIVE CON STOCK (20-11-2026, docs/ESTILO-DETECTIVE.md). Lanza `detective/stock_detective.py` sobre el montaje ya
 * hecho y devuelve un vídeo por cada clip de STOCK, para ponerlo ENCIMA como capa (`shared/stock-detective.ts`).
 * El montaje de abajo no se toca. Igual que las pegatinas: un proceso de Python con progreso por líneas.
 */
import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { carpetaCodigo, rutaEnv } from './detective';
import { leerResultadoStockDetective, type CapaStockDetective } from '../../shared/stock-detective';

export type ManifiestoStockDetective = {
  version: number; creado: string; capas: CapaStockDetective[]; cosas: number; banderas: string[]; credito: string;
};

export const TOPE_STOCK_DETECTIVE_MS = 20 * 60 * 1000;

/**
 * El acta del director de este proyecto. No vive en la carpeta del proyecto (`orchestrator.ts` la escribe en
 * `visuals-library/test-projects/direccion-…/`): la apuntan los manifiestos de Motion. `actaDir` manda si llega.
 */
export function actaDelProyecto(projectPath: string, actaDir?: string): string | null {
  const candidatas = [actaDir ? path.join(actaDir, 'visuals-attempt.json') : ''];
  for (const m of ['manifiesto.json', 'manifiesto-objetos.json']) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(projectPath, 'motion', m), 'utf8'));
      if (j && typeof j.acta === 'string') candidatas.push(j.acta);
    } catch { /* sin ese manifiesto */ }
  }
  return candidatas.find((c) => !!c && fs.existsSync(c)) || null;
}

/** Lo que se le pasa a `stock_detective.py`. Puro: lo prueba `tests/stock-detective.cjs`. */
export function argumentosStockDetective(codigo: string, o: { acta: string; estado: string; destino: string; env?: string;
  mapa?: string; node?: string }): string[] {
  return ['-u', path.join(codigo, 'stock_detective.py'), `--acta=${o.acta}`, `--estado=${o.estado}`, `--destino=${o.destino}`,
    ...(o.env ? [`--env=${o.env}`] : []), ...(o.mapa ? [`--mapa=${o.mapa}`] : []), ...(o.node ? [`--node=${o.node}`] : [])];
}

/** Cada pasada va a su propia carpeta: un Ctrl+Z a las capas de antes sigue encontrando sus vídeos. Se guardan las 3 últimas. */
async function carpetaDePasada(projectPath: string): Promise<string> {
  const raiz = path.join(projectPath, 'stock-detective');
  await fs.promises.mkdir(raiz, { recursive: true });
  const viejas = (await fs.promises.readdir(raiz)).filter((n) => /^\d{8}-\d{6}$/.test(n)).sort();
  for (const n of viejas.slice(0, Math.max(0, viejas.length - 2))) {
    await fs.promises.rm(path.join(raiz, n), { recursive: true, force: true }).catch(() => {});
  }
  const d = new Date();
  const p2 = (n: number) => String(n).padStart(2, '0');
  const nombre = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
  return path.join(raiz, nombre);
}

export async function prepararStockDetective(o: { projectPath: string; actaDir?: string; avisar: (m: string) => void }):
  Promise<{ ok: boolean; motivo: string; manifiesto?: ManifiestoStockDetective }> {
  let codigo: string;
  try { codigo = carpetaCodigo(); } catch (e: any) { return { ok: false, motivo: String(e?.message || e) }; }
  if (!fs.existsSync(path.join(codigo, 'stock_detective.py'))) return { ok: false, motivo: 'falta detective/stock_detective.py' };
  const acta = actaDelProyecto(o.projectPath, o.actaDir);
  if (!acta) return { ok: false, motivo: 'no encuentro el acta del director de este proyecto: hace falta un montaje hecho con el director' };
  let env = '';
  try { env = rutaEnv(); } catch { o.avisar('sin .env: van los planos, sin las cosas del director'); }
  const destino = await carpetaDePasada(o.projectPath);
  const args = argumentosStockDetective(codigo, { acta, estado: path.join(o.projectPath, 'project-state.json'), destino, env,
    mapa: String(process.env.MAPA_DIR || ''), node: String(process.env.MAPA_NODE || 'node') });
  const python = process.env.DETECTIVE_PYTHON || 'python';
  let todo = '';
  const salida = await new Promise<number | string>((resolve) => {
    let p: ChildProcess;
    try {
      p = spawn(python, args, { cwd: codigo, env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, windowsHide: true });
    } catch (e: any) { resolve('no arranca: ' + String(e?.message || e)); return; }
    const plazo = setTimeout(() => {
      if (p.pid != null && process.platform === 'win32') spawn('taskkill', ['/PID', String(p.pid), '/T', '/F']); else p.kill('SIGKILL');
      resolve('pasó el tope de ' + Math.round(TOPE_STOCK_DETECTIVE_MS / 60000) + ' min');
    }, TOPE_STOCK_DETECTIVE_MS);
    let pendiente = '';
    const leer = (d: Buffer) => {
      const s = d.toString('utf8');
      todo += s; if (todo.length > 200000) todo = todo.slice(-100000);
      pendiente += s;
      const lineas = pendiente.split(/\r?\n/); pendiente = lineas.pop() || '';
      for (const l of lineas.map((x) => x.trim()).filter(Boolean)) {
        if (l.startsWith('stock-detective: ')) o.avisar(l.slice('stock-detective: '.length).slice(0, 200));
      }
    };
    p.stdout!.on('data', leer);
    p.stderr!.on('data', leer);
    p.on('error', (e) => { clearTimeout(plazo); resolve('no se pudo ejecutar: ' + String(e?.message || e)); });
    p.on('close', (c) => { clearTimeout(plazo); resolve(c ?? -1); });
  });
  if (typeof salida === 'string') return { ok: false, motivo: salida };
  const r = leerResultadoStockDetective(todo);
  if (!r) {
    const cola = todo.trim().split(/\r?\n/).slice(-3).join(' | ');
    return { ok: false, motivo: `terminó con código ${salida} sin resultado${cola ? ': ' + cola.slice(-300) : ''}` };
  }
  if (!r.ok) return { ok: false, motivo: r.motivo };
  try {
    const man = JSON.parse(await fs.promises.readFile(path.join(destino, 'manifiesto.json'), 'utf8')) as ManifiestoStockDetective;
    return { ok: true, motivo: r.motivo, manifiesto: man };
  } catch (e: any) {
    return { ok: false, motivo: 'no se pudo leer el manifiesto: ' + String(e?.message || e) };
  }
}
