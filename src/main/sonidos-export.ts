/**
 * LA PASADA DE SONIDOS DEL EXPORT (18-11-2026). John: «los sonidos deben estar en todo, normal, como los subtítulos».
 *
 * Va DESPUÉS de pegar los clips y ANTES de la música y de los subtítulos (que copian el audio tal cual): así cada
 * sonido se mide contra la voz limpia. `detective/sonidos_timeline.py` lee los clips que se exportan -- dónde cambia
 * cada uno, cuáles llevan transición, cuáles son plantillas y cuáles escenas Detective de Motion -- y mezcla encima los
 * efectos y una cama que baja cuando se habla. Si el vídeo lleva música, no pone cama. Ver docs/ESTILO-DETECTIVE.md.
 *
 * Igual que la música y los subtítulos: si algo falla, el vídeo ya exportado se queda como estaba y el log dice por qué.
 */
import * as fs from 'fs';
import * as path from 'path';
import { spawn } from 'child_process';
import { carpetaCodigo } from './visuals/detective';

/** Un vídeo largo son muchos sonidos, pero es solo audio: con esto sobra. */
export const TOPE_SONIDOS_MS = 10 * 60 * 1000;

/**
 * UN VÍDEO DEL ESTILO DETECTIVE YA TRAE SUS SONIDOS (20-11-2026). Crear IA → Detective deja en el montaje la pista
 * «Voz + sonidos (Detective)» (`detective-<sello>-audio`): la voz con SUS efectos y su cama. Esta pasada le ponía
 * encima otros 26 sonidos (uno por cambio de escena) y una segunda cama: medido con el vídeo del CEO, 25 escenas.
 * Con esa pista en el montaje no se añade nada. Puro: lo prueba `tests/sonidos-export.cjs`.
 */
export function yaTraeSonidos(clips: unknown[]): boolean {
  return (clips || []).some((c: any) => !!c && c.type === 'audio' && /^detective-\d+-audio$/.test(String(c.id || '')));
}

export async function ponerSonidos(o: {
  entrada: string; projectPath: string; clips: unknown[]; assignedTransitions?: Record<string, string> | null;
  conMusica: boolean; avisar?: (m: string) => void;
}): Promise<{ ok: boolean; motivo: string; segundos?: number }> {
  const avisar = o.avisar ?? (() => {});
  if (yaTraeSonidos(o.clips)) return { ok: true, motivo: 'no hizo falta: es un vídeo del estilo Detective y ya trae sus sonidos', segundos: 0 };
  let codigo: string;
  try { codigo = carpetaCodigo(); } catch (e: any) { return { ok: false, motivo: String(e?.message || e) }; }
  const script = path.join(codigo, 'sonidos_timeline.py');
  if (!fs.existsSync(script)) return { ok: false, motivo: 'falta detective/sonidos_timeline.py' };
  if (!o.projectPath || !fs.existsSync(o.projectPath)) return { ok: false, motivo: 'no hay carpeta de proyecto' };
  const comienzo = Date.now();
  const dir = path.join(o.projectPath, 'sonidos');
  await fs.promises.mkdir(dir, { recursive: true });
  // LOS CLIPS QUE SE EXPORTAN, no los del disco: el autoguardado va 2 s por detrás (lo mismo que con los subtítulos).
  const estado = path.join(dir, 'estado-export.json');
  await fs.promises.writeFile(estado, JSON.stringify({ timelineVideoClips: o.clips, assignedTransitions: o.assignedTransitions || {},
    musica: o.conMusica ? { ruta: 'si' } : null }), 'utf8');
  const salida = o.entrada.replace(/\.mp4$/i, '') + '.sonidos.tmp.mp4';
  const args = ['-u', script, `--estado=${estado}`, `--raiz=${o.projectPath}`, `--destino=${dir}`, `--video=${o.entrada}`, `--salida=${salida}`];
  if (o.conMusica) args.push('--sin-cama');
  const cola: string[] = [];
  const codigoSalida = await new Promise<number | string>(resolve => {
    const p = spawn(process.env.DETECTIVE_PYTHON || 'python', args, { cwd: codigo, env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, windowsHide: true });
    const plazo = setTimeout(() => {
      if (p.pid != null && process.platform === 'win32') spawn('taskkill', ['/PID', String(p.pid), '/T', '/F']); else p.kill('SIGKILL');
      resolve('pasó el tope de ' + Math.round(TOPE_SONIDOS_MS / 60000) + ' min');
    }, TOPE_SONIDOS_MS);
    const leer = (d: Buffer) => String(d).split(/\r?\n/).map(x => x.trim()).filter(Boolean).forEach(l => { cola.push(l); if (cola.length > 20) cola.shift(); });
    p.stdout.on('data', leer);
    p.stderr.on('data', leer);
    p.on('error', e => { clearTimeout(plazo); resolve('no se pudo ejecutar: ' + String(e?.message || e)); });
    p.on('close', c => { clearTimeout(plazo); resolve(c ?? -1); });
  });
  const fallo = async (motivo: string) => { await fs.promises.rm(salida, { force: true }); return { ok: false, motivo }; };
  if (typeof codigoSalida === 'string') return fallo(codigoSalida);
  if (codigoSalida !== 0) return fallo([...cola].reverse().find(l => l.startsWith('ERROR')) || cola.slice(-2).join(' | ') || `terminó con código ${codigoSalida}`);
  if (!fs.existsSync(salida) || (await fs.promises.stat(salida)).size < 1000) return fallo('no salió el vídeo con sonidos');
  const resumen = cola.find(l => l.startsWith('sonidos:')) || '';
  avisar(`[SONIDOS] ${resumen}`);
  // Solo se cambia si salió entero: hasta aquí el vídeo exportado sigue intacto.
  await fs.promises.rm(o.entrada, { force: true });
  await fs.promises.rename(salida, o.entrada);
  return { ok: true, motivo: resumen.split('|')[0].trim(), segundos: (Date.now() - comienzo) / 1000 };
}
