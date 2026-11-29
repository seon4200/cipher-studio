/**
 * ESTILO DETECTIVE (docs/ESTILO-DETECTIVE.md, fase 1): un vídeo entero hecho por el motor de Python de
 * `detective/` -- director, búsqueda verificada, dibujo por capas con transiciones de cámara y sonidos --.
 * Horizontal (el de siempre) o, desde el 20-11-2026, vertical (`vertical: true` -> `--formato=vertical`): es en
 * vertical donde el director puede usar los 40 planos nuevos (`detective/recetas2.py`).
 *
 * CIPHER le da lo que ya tiene: la voz de ElevenLabs, SUS palabras con tiempo (la transcripción que se hizo al
 * generar la voz: Whisper no se repite) y el guion elegido. Python escribe `resultado.json` con un .mp4 por escena
 * y `mezcla.m4a` (voz + efectos + cama), y eso es lo que va al timeline.
 *
 * Igual que las pegatinas: un proceso de Python con progreso por líneas. Se puede cancelar (se mata el árbol
 * entero: el motor dibuja con varios procesos a la vez).
 */
import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';

export type EscenaDetective = { id: string; ruta: string; inicio: number; duracion: number; receta: string; texto: string };
export type ResultadoDetective = {
  escenas: EscenaDetective[]; audio: string; duracion: number; protagonista: string
  piezas: number; sin_material: string[]; fotos_de_prensa: string[]
};
export type SegmentoVoz = { start: number; end: number; text: string; words?: Array<{ word: string; start: number; end: number }> };

let enMarcha: ChildProcess | null = null;
let cancelado = false;

/** Donde vive el motor: junto a la app (en desarrollo, la carpeta del repo). DETECTIVE_DIR lo cambia. */
export function carpetaCodigo(): string {
  // `app` solo existe dentro de Electron (las pruebas lo cargan desde Node): sin él, valen DETECTIVE_DIR y la carpeta actual
  const deLaApp = (() => { try { return path.join(app.getAppPath(), 'detective'); } catch { return ''; } })();
  const candidatas = [process.env.DETECTIVE_DIR || '', deLaApp, path.join(process.cwd(), 'detective')];
  const c = candidatas.find(x => x && fs.existsSync(path.join(x, 'crear.py')));
  if (!c) throw new Error('No encuentro el motor del estilo Detective (falta detective/crear.py).');
  return c;
}

/** El mismo .env que carga CIPHER (`loadEnv`): las claves de DeepSeek, Serper y Pexels salen de ahí. */
export function rutaEnv(): string {
  const c = [path.join(process.cwd(), '.env'), path.join(process.cwd(), 'cipher-studio', '.env'), path.join(app.getAppPath(), '.env')]
    .find(x => fs.existsSync(x));
  if (!c) throw new Error('No encuentro el archivo .env con las claves.');
  return c;
}

function convertirVoz(origen: string, destino: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', '-i', origen, '-ac', '2', '-ar', '44100', '-b:a', '192k', destino]);
    let err = '';
    p.stderr.on('data', d => { err += d.toString(); });
    p.on('close', c => c === 0 ? resolve() : reject(new Error('No se pudo preparar la voz: ' + err.trim().slice(-200))));
    p.on('error', e => reject(e));
  });
}

/** Lo que se le pasa a `crear.py`. Puro: lo prueba `tests/detective-formato.cjs`. Sin `vertical` sale como siempre. */
export function argumentosDeCrear(codigo: string, dir: string, env: string, vertical?: boolean): string[] {
  return ['-u', path.join(codigo, 'crear.py'), `--proyecto=${dir}`, `--env=${env}`, ...(vertical ? ['--formato=vertical'] : [])];
}

export async function crearDetective(o: {
  projectPath: string; vozPath: string; segmentos: SegmentoVoz[]; guion: string; avisar: (m: string) => void;
  /** 1080×1920 en vez de 1920×1080. Sin él, horizontal: los vídeos guardados de antes no lo traen. */
  vertical?: boolean;
}): Promise<{ ok: boolean; motivo: string; resultado?: ResultadoDetective }> {
  if (enMarcha) return { ok: false, motivo: 'ya hay un vídeo Detective en marcha' };
  const palabras = o.segmentos.reduce((n, s) => n + (s.words?.length || 0), 0);
  if (!palabras) return { ok: false, motivo: 'la voz no trae palabras con tiempo (Whisper de la voz)' };
  if (!fs.existsSync(o.vozPath)) return { ok: false, motivo: 'no encuentro el archivo de la voz' };
  const codigo = carpetaCodigo();
  const env = rutaEnv();
  const dir = path.join(o.projectPath, 'detective');
  await fs.promises.mkdir(dir, { recursive: true });

  // EL CONTEXTO (quién es el protagonista) se saca del guion: si el guion cambió, el de antes ya no vale.
  const rutaGuion = path.join(dir, 'guion.txt');
  const antes = fs.existsSync(rutaGuion) ? await fs.promises.readFile(rutaGuion, 'utf8') : '';
  if (antes.trim() !== o.guion.trim()) await fs.promises.rm(path.join(dir, 'contexto.json'), { force: true });
  await fs.promises.writeFile(rutaGuion, o.guion, 'utf8');
  await fs.promises.writeFile(path.join(dir, 'transcripcion.json'), JSON.stringify({
    text: o.segmentos.map(s => s.text).join(' '),
    segments: o.segmentos.map(s => ({ start: s.start, end: s.end, text: s.text, words: s.words || [] })),
  }), 'utf8');
  o.avisar('Preparando la voz…');
  await convertirVoz(o.vozPath, path.join(dir, 'audio.mp3'));
  await fs.promises.rm(path.join(dir, 'resultado.json'), { force: true });

  cancelado = false;
  const python = process.env.DETECTIVE_PYTHON || 'python';
  const cola: string[] = [];
  const codigoSalida = await new Promise<number | null>((resolve) => {
    const p = spawn(python, argumentosDeCrear(codigo, dir, env, o.vertical),
      { cwd: codigo, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    enMarcha = p;
    let pendiente = '';
    let pasoActual = '';
    const leer = (d: Buffer) => {
      pendiente += d.toString('utf8');
      const lineas = pendiente.split(/\r?\n/);
      pendiente = lineas.pop() || '';
      for (const l of lineas.map(x => x.trim()).filter(Boolean)) {
        cola.push(l); if (cola.length > 40) cola.shift();
        const m = l.match(/^PASO (\d)\/6: (.*)$/);
        if (m) { pasoActual = `Detective ${m[1]}/6 · ${m[2]}`; o.avisar(pasoActual + '…'); }
        else if (pasoActual) o.avisar(`${pasoActual} — ${l.slice(0, 110)}`);
      }
    };
    p.stdout.on('data', leer);
    p.stderr.on('data', leer);
    p.on('close', c => { enMarcha = null; resolve(c); });
    p.on('error', e => { enMarcha = null; cola.push(String(e?.message || e)); resolve(null); });
  });
  if (cancelado) return { ok: false, motivo: 'cancelado' };
  if (codigoSalida !== 0) {
    const error = [...cola].reverse().find(l => l.startsWith('ERROR')) || cola.slice(-3).join(' | ');
    return { ok: false, motivo: error || `el motor terminó con código ${codigoSalida}` };
  }
  try {
    const resultado = JSON.parse(await fs.promises.readFile(path.join(dir, 'resultado.json'), 'utf8')) as ResultadoDetective;
    if (!resultado.escenas?.length) return { ok: false, motivo: 'el motor no dibujó ninguna escena' };
    return { ok: true, motivo: `${resultado.escenas.length} escenas`, resultado };
  } catch (e: any) {
    return { ok: false, motivo: 'no se pudo leer el resultado: ' + String(e?.message || e) };
  }
}

/**
 * DETECTIVE COMO ESTILO DE MOTION (18-11-2026). `detective/motion_detective.py` lee el acta del director (texto,
 * titular, rótulos y las fotos que CIPHER ya verificó en `scenes/<id>.json`), elige receta por reglas, dibuja cada
 * escena suelta con su duración exacta y deja `manifiesto-detective.json` en `destino`. No busca ni pregunta a la IA.
 * No lanza excepción: devuelve `ok: false` con el motivo, y quien llama usa objetos.
 */
export const TOPE_MOTION_DETECTIVE_MS = 30 * 60 * 1000;
export async function prepararMotionDetective(o: {
  acta: string; estado: string; destino: string; vertical: boolean; alProgreso: (m: string) => void;
  /** Dibuja TODAS las escenas, también las que no tienen foto (estilo Detective, 19-11). Sin esto, solo las que tienen foto (Automático). */
  todas?: boolean;
}): Promise<{ ok: boolean; motivo: string }> {
  let codigo: string;
  try { codigo = carpetaCodigo(); } catch (e: any) { return { ok: false, motivo: String(e?.message || e) }; }
  if (!fs.existsSync(path.join(codigo, 'motion_detective.py'))) return { ok: false, motivo: 'falta detective/motion_detective.py' };
  if (!fs.existsSync(o.acta)) return { ok: false, motivo: 'el director no ha dejado acta' };
  // Cada pasada empieza limpia: un clip viejo de otra acta no debe colarse en el manifiesto.
  await fs.promises.rm(o.destino, { recursive: true, force: true });
  await fs.promises.mkdir(o.destino, { recursive: true });
  const python = process.env.DETECTIVE_PYTHON || 'python';
  const cola: string[] = [];
  o.alProgreso('detective: eligiendo receta y dibujando cada escena…');
  const salida = await new Promise<number | string>(resolve => {
    let p: ChildProcess;
    try {
      p = spawn(python, ['-u', path.join(codigo, 'motion_detective.py'), `--acta=${o.acta}`, `--estado=${o.estado}`,
        `--destino=${o.destino}`, `--formato=${o.vertical ? 'vertical' : 'horizontal'}`, ...(o.todas ? ['--todas'] : [])],
      { cwd: codigo, env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, windowsHide: true });
    } catch (e: any) { resolve('no arranca: ' + String(e?.message || e)); return; }
    const plazo = setTimeout(() => {
      if (p.pid != null && process.platform === 'win32') spawn('taskkill', ['/PID', String(p.pid), '/T', '/F']); else p.kill('SIGKILL');
      resolve('pasó el tope de ' + Math.round(TOPE_MOTION_DETECTIVE_MS / 60000) + ' min');
    }, TOPE_MOTION_DETECTIVE_MS);
    let pendiente = '', dibujadas = 0;
    const leer = (d: Buffer) => {
      pendiente += d.toString('utf8');
      const lineas = pendiente.split(/\r?\n/); pendiente = lineas.pop() || '';
      for (const l of lineas.map(x => x.trim()).filter(Boolean)) {
        cola.push(l); if (cola.length > 40) cola.shift();
        // una línea por escena dibujada: se cuenta en vez de repetirla
        if (l.startsWith('escena ')) { dibujadas++; if (dibujadas % 5 === 0) o.alProgreso(`detective: ${dibujadas} escenas dibujadas`); }
        else o.alProgreso('detective: ' + l.slice(0, 200));
      }
    };
    p.stdout!.on('data', leer);
    p.stderr!.on('data', leer);
    p.on('error', e => { clearTimeout(plazo); resolve('no se pudo ejecutar: ' + String(e?.message || e)); });
    p.on('close', c => { clearTimeout(plazo); resolve(c ?? -1); });
  });
  if (typeof salida === 'string') return { ok: false, motivo: salida };
  if (salida !== 0) {
    const error = [...cola].reverse().find(l => l.startsWith('ERROR')) || cola.slice(-3).join(' | ');
    return { ok: false, motivo: error || `terminó con código ${salida}` };
  }
  return { ok: true, motivo: '' };
}

/** Cancelar mata el árbol entero: crear.py lanza los pasos, y el motor dibuja con varios procesos. */
export function cancelarDetective(): boolean {
  if (!enMarcha || enMarcha.pid == null) return false;
  cancelado = true;
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(enMarcha.pid), '/T', '/F']);
  else enMarcha.kill('SIGKILL');
  return true;
}
