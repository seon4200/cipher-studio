import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { prepararMotion, type ClipDeMotion, type OpcionesDeMotion } from './motion';

/**
 * MOTION MAPA · EL MISMO PORCENTAJE DE MOTION, OTRO ESTILO.
 *
 * Motion tiene cuatro estilos (plan: docs/MOTION-MAPA.md y docs/ESTILO-DETECTIVE.md):
 *   - objetos:   el de siempre (`motion.ts`, el motor de Python).
 *   - mapa:      todas las escenas de Motion sobre el mapamundi.
 *   - detective: todas las escenas en estilo Detective (tablero de corcho y laminas de expediente).
 *                SEPARADO: no se mezcla con los otros (John, 19-11-2026).
 *   - auto:      la mezcla. En cada escena, por este orden: Detective si la escena tiene foto, mapa si
 *                nombra un sitio, un camino o un recurso de mapa, y objetos en el resto. Es el de por
 *                defecto en proyectos nuevos: solo 3 de 47 videos medidos nombran sitios en un tercio
 *                de sus escenas, y un video entero de mapa "queda aburrido" (John, 06-11-2026).
 *
 * EL MAPA VIVE DENTRO DE MOTION. No es una quinta fuente: sus clips salen en `motion/manifiesto.json`
 * con `maqueta: 'mapa'`, y la mezcla los coloca con la cuota de Motion. Original, stock y visuales
 * no se enteran.
 *
 * EL MAPAMUNDI ES OTRO REPOSITORIO (`MAPA_DIR`, en el .env). Se lanza con `node cipher.js`, que
 * hace el director de mapa y los clips y deja `motion/mapa/manifiesto-mapa.json`. Lo que se le pasa
 * va por argumentos y por el entorno, nunca por rutas escritas a mano (F10 y F15 del plan).
 *
 * LO QUE NO PARA EL MONTAJE. Si el mapa falla (no esta, se pasa del tope, DeepSeek no contesta),
 * se usa objetos y se avisa: es la misma regla que el stock -- una fuente que no entrega no para el
 * montaje. Solo se RECHAZA al arrancar que `MAPA_DIR` no este configurado (`validar-mezcla.ts`).
 */

export type EstiloMotion = 'objetos' | 'mapa' | 'auto' | 'detective';

/** Lo que no sea `mapa`, `auto` ni `detective` es `objetos`: un proyecto guardado antes del selector sigue igual. */
export function estiloDeMotion(v: unknown): EstiloMotion {
  return v === 'mapa' || v === 'auto' || v === 'detective' ? v : 'objetos';
}

/**
 * El mapa solo es vertical de momento (1080 x 1920; el horizontal es la fase 6 del plan). Horizontal
 * y cuadrado van con objetos. Sin formato guardado cuenta como vertical: es lo que asume la mezcla
 * (`state.aspectRatio || '9:16'`).
 */
export function noEsVertical(aspectRatio: unknown): boolean {
  const a = String(aspectRatio || '').toLowerCase();
  return !(a === '' || a === 'vertical' || a === '9:16');
}

/**
 * El techo del proceso entero. MEDIDO el 07-11-2026: 165 s de video con 27 escenas, 9 min de render
 * mas 1 min de Whisper; `cipher.js` lleva ademas su propio tope por clip. Generoso a proposito, como
 * el de Motion: cortar antes de tiempo es peor que esperar.
 */
export const TOPE_MAPA_MS = 45 * 60 * 1000;

// ── UNA PASADA POR PROYECTO (F12 del plan) ────────────────────────────────────────────────────
// Dos clics en Construir lanzaron una vez dos pases de stock y quemaron la cuota de Pexels. El
// mapa tarda minutos y paga una llamada a DeepSeek: un segundo pase sobre el mismo proyecto se
// rechaza. `cipher.js` tiene ademas su cerrojo en la carpeta, por si otro proceso lo lanza.
const enCurso = new Set<string>();
export function tomarTurno(projectPath: string): boolean {
  const k = path.resolve(projectPath).toLowerCase();
  if (enCurso.has(k)) return false;
  enCurso.add(k);
  return true;
}
export function soltarTurno(projectPath: string): void { enCurso.delete(path.resolve(projectPath).toLowerCase()); }

/** Node, Chromium y ffmpeg: al cortar se cierra el arbol entero (F16). */
function matarArbol(p: ChildProcess | null): void {
  if (!p || p.exitCode !== null || !p.pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
  else try { process.kill(-p.pid, 'SIGKILL'); } catch { p.kill('SIGKILL'); }
}

/** Los clips de un manifiesto (de Motion o del mapa), solo los que estan en disco. */
export function leerClipsDe(rutaManifiesto: string): ClipDeMotion[] {
  const man = JSON.parse(fs.readFileSync(rutaManifiesto, 'utf8')) as { clips?: Array<Record<string, unknown>> };
  const clips: ClipDeMotion[] = [];
  for (const c of man.clips || []) {
    const ruta = String(c.ruta || '');
    const frames = Number(c.fotogramas);
    if (!ruta || !fs.existsSync(ruta) || !Number.isFinite(frames) || frames <= 0) continue;
    clips.push({ sceneId: String(c.escena), maqueta: String(c.maqueta || ''), renderPath: ruta,
      sha256: String(c.sha256 || ''), frames, seconds: Number(c.segundos) || frames / 30 });
  }
  return clips;
}

export interface OpcionesDeMapa {
  /** La carpeta del mapamundi (`MAPA_DIR`). */
  mapaDir: string;
  /** El acta del director (`visuals-attempt.json`). */
  acta: string;
  /** El `project-state.json` del proyecto: de ahi salen las palabras de la voz y el audio. */
  estado: string;
  /** `<proyecto>/motion/mapa`. */
  destino: string;
  /** Solo las escenas que el director de mapa lleno (estilo Automatico). */
  soloMapa: boolean;
  /** La clave de DeepSeek. Se pasa explicita: el mapa no la busca en ningun otro sitio. */
  claveDeepSeek?: string;
  /** El paquete de Motion que dibuja las piezas (si no, el de siempre del mapamundi). */
  motionPaquete?: string;
  /** El ejecutable de Node. Electron no es Node, asi que hace falta el de verdad. */
  node?: string;
  /** Para las pruebas: reutilizar la respuesta de la IA guardada y grabar solo estas escenas. */
  reusar?: boolean;
  escenas?: string[];
  topeMs?: number;
  alProgreso?: (mensaje: string) => void;
}

export interface ResultadoDeMapa {
  ok: boolean;
  clips: ClipDeMotion[];
  /** Las escenas que el director lleno con algo de mapa. */
  mapaEn: string[];
  motivo?: string;
}

/**
 * Lanza `cipher.js` del mapamundi y recoge sus clips. No lanza excepcion: si algo falla devuelve
 * `ok: false` con el motivo, y quien llama usa objetos.
 */
export async function prepararMapa(o: OpcionesDeMapa): Promise<ResultadoDeMapa> {
  const avisa = o.alProgreso || (() => {});
  const vacio = (motivo: string): ResultadoDeMapa => { avisa('mapa: ' + motivo); return { ok: false, clips: [], mapaEn: [], motivo }; };
  if (!o.mapaDir || !fs.existsSync(path.join(o.mapaDir, 'cipher.js'))) return vacio('no encuentro el mapamundi en ' + (o.mapaDir || '(MAPA_DIR vacío)'));
  if (!fs.existsSync(o.acta)) return vacio('el director no ha dejado acta');
  if (!o.reusar && !o.claveDeepSeek) return vacio('falta la clave de DeepSeek');
  fs.mkdirSync(o.destino, { recursive: true });

  const args = [path.join(o.mapaDir, 'cipher.js'), '--acta', o.acta, '--estado', o.estado, '--salida', o.destino];
  if (o.soloMapa) args.push('--solo-mapa');
  if (o.reusar) args.push('--reusar');
  if (o.escenas && o.escenas.length) args.push('--escenas', o.escenas.join(','));
  const entorno: NodeJS.ProcessEnv = { ...process.env };
  if (o.claveDeepSeek) entorno.MAPA_DEEPSEEK_KEY = o.claveDeepSeek;
  if (o.motionPaquete) entorno.MOTION_PAQUETE = o.motionPaquete;
  avisa('mapa: director de mapa y clips' + (o.soloMapa ? ' (solo las escenas con sitios)' : '') + '…');

  const tope = o.topeMs || TOPE_MAPA_MS;
  let salida = '';
  const codigo = await new Promise<number | string>(resolve => {
    let p: ChildProcess;
    try {
      p = spawn(o.node || 'node', args, { cwd: o.mapaDir, env: entorno, stdio: ['ignore', 'pipe', 'pipe'],
        detached: process.platform !== 'win32', windowsHide: true });
    } catch (e: any) { resolve('no arranca: ' + String(e?.message || e)); return; }
    const plazo = setTimeout(() => { matarArbol(p); resolve('pasó el tope de ' + Math.round(tope / 60000) + ' min'); }, tope);
    p.stdout!.on('data', (d: Buffer) => { salida += String(d); });
    // Las líneas del mapa son su única traza (qué escenas, qué avisos). La de la cámara es enorme
    // y no le sirve a nadie en el registro.
    let resto = '';
    p.stderr!.on('data', (d: Buffer) => {
      const lineas = (resto + String(d)).split(/\r?\n/); resto = lineas.pop() || '';
      for (const l of lineas) if (l.trim() && !l.startsWith('cámara ')) avisa('mapa: ' + l.trim().slice(0, 300));
    });
    p.on('error', e => { clearTimeout(plazo); resolve('no se pudo ejecutar: ' + String(e?.message || e)); });
    p.on('close', c => { clearTimeout(plazo); resolve(c ?? -1); });
  });
  if (typeof codigo === 'string') return vacio(codigo);

  // La última línea de stdout es el resumen en JSON (ver la cabecera de cipher.js).
  let resumen: any = null;
  try { resumen = JSON.parse(salida.trim().split(/\r?\n/).pop() || ''); } catch { /* sin resumen */ }
  if (codigo !== 0 && codigo !== 4) return vacio('terminó con código ' + codigo + (resumen?.error ? ': ' + resumen.error : ''));
  try {
    const clips = leerClipsDe(path.join(o.destino, 'manifiesto-mapa.json'));
    const mapaEn: string[] = Array.isArray(resumen?.mapaEn) ? resumen.mapaEn.map(String) : [];
    (resumen?.avisos || []).slice(0, 8).forEach((a: string) => avisa('mapa: aviso: ' + a));
    avisa('mapa: ' + clips.length + ' clips listos · mapa en ' + mapaEn.length + ' de ' + (resumen?.escenas ?? '?') + ' escenas'
      + (resumen?.palabrasDe === 'whisper-mapa' ? ' · palabras de una pasada de Whisper' : ''));
    return { ok: true, clips, mapaEn };
  } catch (e: any) {
    return vacio('no se pudo leer su manifiesto: ' + String(e?.message || e));
  }
}

/**
 * QUÉ CLIP VA EN CADA ESCENA. Puro: lo prueba `tests/motion-mapa.cjs`.
 *   - auto: el del mapa si la escena es de mapa y su clip existe; si no, el de objetos.
 *   - mapa: el del mapa; si una escena no tiene clip de mapa, el de objetos (si se hizo).
 * Una escena aparece una vez como mucho: la mezcla empareja por id y dos clips de la misma escena
 * serían dos candidatos para un solo hueco.
 */
export function combinarClips(estilo: EstiloMotion, objetos: ClipDeMotion[], mapa: ClipDeMotion[], mapaEn: string[]):
  { clips: ClipDeMotion[]; fuentes: Record<string, 'mapa' | 'objetos'> } {
  const deMapa = new Map(mapa.map(c => [c.sceneId, c]));
  const usarMapa = (id: string) => deMapa.has(id) && (estilo === 'mapa' || mapaEn.includes(id));
  const ids: string[] = [];
  for (const c of [...objetos, ...mapa]) if (!ids.includes(c.sceneId)) ids.push(c.sceneId);
  const clips: ClipDeMotion[] = [], fuentes: Record<string, 'mapa' | 'objetos'> = {};
  for (const id of ids) {
    if (usarMapa(id)) { clips.push(deMapa.get(id)!); fuentes[id] = 'mapa'; continue; }
    const ob = objetos.find(c => c.sceneId === id);
    if (ob) { clips.push(ob); fuentes[id] = 'objetos'; }
  }
  return { clips, fuentes };
}

/**
 * DETECTIVE CON OBJETOS DE RESPALDO. Puro (lo prueba `tests/motion-mapa.cjs`): en cada escena el clip Detective
 * si lo hay, si no el de objetos. Una escena sale una vez como mucho, en el orden de las escenas.
 */
export function combinarDetective(objetos: ClipDeMotion[], detective: ClipDeMotion[]):
  { clips: ClipDeMotion[]; fuentes: Record<string, 'detective' | 'objetos'> } {
  const deDet = new Map(detective.map(c => [c.sceneId, c]));
  const ids: string[] = [];
  for (const c of [...objetos, ...detective]) if (!ids.includes(c.sceneId)) ids.push(c.sceneId);
  ids.sort((a, b) => (Number(a) - Number(b)) || a.localeCompare(b));
  const clips: ClipDeMotion[] = [], fuentes: Record<string, 'detective' | 'objetos'> = {};
  for (const id of ids) {
    const d = deDet.get(id);
    if (d) { clips.push(d); fuentes[id] = 'detective'; continue; }
    const ob = objetos.find(c => c.sceneId === id);
    if (ob) { clips.push(ob); fuentes[id] = 'objetos'; }
  }
  return { clips, fuentes };
}

/**
 * AUTOMÁTICO CON DETECTIVE (19-11-2026, John: «solo cuando se escoge automático se puede hacer que prefiera
 * las escenas de Detective»). Puro (lo prueba `tests/motion-mapa.cjs`). En cada escena, por este orden: el clip
 * Detective si lo hay (en Automático solo se dibuja para las escenas con foto), si no el del mapa si la escena
 * es de mapa, si no el de objetos. Una escena sale una vez como mucho.
 */
export function combinarAuto(objetos: ClipDeMotion[], mapa: ClipDeMotion[], mapaEn: string[], detective: ClipDeMotion[]):
  { clips: ClipDeMotion[]; fuentes: Record<string, 'detective' | 'mapa' | 'objetos'> } {
  const deDet = new Map(detective.map(c => [c.sceneId, c]));
  const deMapa = new Map(mapa.map(c => [c.sceneId, c]));
  const ids: string[] = [];
  for (const c of [...objetos, ...mapa, ...detective]) if (!ids.includes(c.sceneId)) ids.push(c.sceneId);
  ids.sort((a, b) => (Number(a) - Number(b)) || a.localeCompare(b));
  const clips: ClipDeMotion[] = [], fuentes: Record<string, 'detective' | 'mapa' | 'objetos'> = {};
  for (const id of ids) {
    const d = deDet.get(id);
    if (d) { clips.push(d); fuentes[id] = 'detective'; continue; }
    if (deMapa.has(id) && mapaEn.includes(id)) { clips.push(deMapa.get(id)!); fuentes[id] = 'mapa'; continue; }
    const ob = objetos.find(c => c.sceneId === id);
    if (ob) { clips.push(ob); fuentes[id] = 'objetos'; }
  }
  return { clips, fuentes };
}

/** Se escribe a un temporal y se renombra: la mezcla nunca lee un manifiesto a medias (F7). */
function escribirAtomico(ruta: string, texto: string): void {
  const tmp = ruta + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, texto);
  fs.renameSync(tmp, ruta);
}

export interface OpcionesDeEstilo {
  estilo: EstiloMotion;
  /** El proyecto no es vertical (ver `noEsVertical`): el mapa no se usa. */
  horizontal: boolean;
  /** Lo de siempre, para objetos. `destino` es `<proyecto>/motion`. */
  motion: OpcionesDeMotion;
  mapaDir: string;
  estado: string;
  claveDeepSeek?: string;
  motionPaquete?: string;
  node?: string;
}

/**
 * Motion con su estilo. EL ÚNICO QUE ESCRIBE `motion/manifiesto.json` cuando hay mapa es esto, al
 * final y de golpe: objetos lo escribe primero (el motor de Python) y aquí se sustituye por la
 * combinación. Se guardan al lado `manifiesto-objetos.json` y `mapa/manifiesto-mapa.json`, para
 * saber de dónde salió cada clip.
 */
export async function prepararMotionConEstilo(o: OpcionesDeEstilo): Promise<ClipDeMotion[]> {
  const avisa = o.motion.alProgreso || (() => {});
  if (o.estilo === 'objetos') return prepararMotion(o.motion);
  if (o.estilo === 'detective') {
    // ESTILO DETECTIVE (docs/ESTILO-DETECTIVE.md, «Detective en Motion»).
    //
    // SEPARADO (19-11-2026, John: «Motion Detective tiene sus escenas, debe estar separado»). En vertical dibuja
    // TODAS las escenas él solo (`todas`): las que tienen foto, con sus tableros, y las que no, con los planos de
    // papel, bandas y láminas (detective/recetas2.py). Ya no se mezcla con Objetos. En horizontal esos planos aún
    // no existen: ahí sigue como antes (Detective en las escenas con foto y Objetos en el resto).
    //
    // OBJETOS SOLO DE RED. Si el Detective no entrega (nada, o alguna escena suelta), esas escenas las cubre
    // Objetos y se avisa. Una escena que nadie cubría paraba la mezcla: «Faltan 0.900 segundos de recursos
    // compatibles» (vídeo «fff», 18-11). Una fuente que no entrega no para el montaje.
    const dir = o.motion.destino;
    const manObj = path.join(dir, 'manifiesto.json');
    const manDet = path.join(dir, 'detective', 'manifiesto-detective.json');
    const todas = !o.horizontal;
    const { prepararMotionDetective } = await import('./detective');
    const r = await prepararMotionDetective({ acta: o.motion.acta, estado: o.estado, destino: path.join(dir, 'detective'),
      vertical: !o.horizontal, todas, alProgreso: avisa });
    let det: ClipDeMotion[] = [];
    let faltan = 0;
    if (r.ok) try {
      det = leerClipsDe(manDet);
      faltan = (JSON.parse(fs.readFileSync(manDet, 'utf8')).faltan || []).length;
    } catch (e: any) { avisa('detective: ' + String(e?.message || e)); }
    const escribir = (clips: ClipDeMotion[], fuentes: Record<string, string>) => {
      fs.mkdirSync(dir, { recursive: true });
      escribirAtomico(manObj, JSON.stringify({ schemaVersion: 1, fps: 30, estilo: 'detective', fuentes,
        clips: clips.map(c => ({ escena: c.sceneId, maqueta: c.maqueta, ruta: c.renderPath, sha256: c.sha256, fotogramas: c.frames, segundos: c.seconds })) }, null, 1));
    };
    if (todas && det.length && !faltan) {
      escribir(det, Object.fromEntries(det.map(c => [c.sceneId, 'detective'])));
      avisa(`motion: ${det.length} clips, todos Detective`);
      return det;
    }
    const objetos = await prepararMotion(o.motion);
    if (objetos.length && fs.existsSync(manObj)) fs.copyFileSync(manObj, path.join(dir, 'manifiesto-objetos.json'));
    // se vuelven a leer: si el motor de objetos hubiera tocado la carpeta, valen solo los clips que siguen en disco
    if (det.length) try { det = leerClipsDe(manDet); } catch { det = []; }
    if (!det.length) { avisa('detective: ' + (r.ok ? 'sin clips' : r.motivo) + '; Motion va entero con objetos'); return objetos; }
    const { clips, fuentes } = combinarDetective(objetos, det);
    escribir(clips, fuentes);
    const n = Object.values(fuentes).filter(f => f === 'detective').length;
    avisa(`motion: ${clips.length} clips · ${n} Detective y ${clips.length - n} de objetos (`
      + (todas ? 'las que el Detective no entregó' : 'las escenas sin foto') + ')');
    return clips;
  }
  if (o.horizontal) {
    avisa('mapa: de momento el mapa solo sale en vertical; este proyecto no lo es y va con objetos');
    return prepararMotion(o.motion);
  }
  const dir = o.motion.destino;
  const opcMapa: OpcionesDeMapa = { mapaDir: o.mapaDir, acta: o.motion.acta, estado: o.estado, destino: path.join(dir, 'mapa'),
    soloMapa: o.estilo === 'auto', claveDeepSeek: o.claveDeepSeek, motionPaquete: o.motionPaquete, node: o.node, alProgreso: avisa };

  let objetos: ClipDeMotion[] = [];
  if (o.estilo === 'auto') {
    objetos = await prepararMotion(o.motion);
    // Lo que dejó objetos, aparte: `manifiesto.json` se va a sustituir.
    const manObj = path.join(dir, 'manifiesto.json');
    if (objetos.length && fs.existsSync(manObj)) fs.copyFileSync(manObj, path.join(dir, 'manifiesto-objetos.json'));
  }
  const mapa = await prepararMapa(opcMapa);
  if (o.estilo === 'auto') {
    // AUTOMÁTICO PREFIERE DETECTIVE (19-11-2026): además del mapa y de objetos se dibujan en estilo Detective las
    // escenas que tienen foto (sin `todas`), y en esas gana el Detective. Si el Detective falla, queda el
    // Automático de siempre (mapa y objetos).
    let det: ClipDeMotion[] = [];
    try {
      const { prepararMotionDetective } = await import('./detective');
      const r = await prepararMotionDetective({ acta: o.motion.acta, estado: o.estado, destino: path.join(dir, 'detective'),
        vertical: true, todas: false, alProgreso: avisa });
      if (r.ok) det = leerClipsDe(path.join(dir, 'detective', 'manifiesto-detective.json'));
      else avisa('detective: ' + r.motivo + '; Automático sigue con mapa y objetos');
    } catch (e: any) { avisa('detective: ' + String(e?.message || e) + '; Automático sigue con mapa y objetos'); }
    const hayMapa = mapa.ok && mapa.clips.length > 0;
    if (!hayMapa && !det.length) { avisa('mapa: sin clips de mapa; Motion va entero con objetos'); return objetos; }
    const { clips, fuentes } = combinarAuto(objetos, hayMapa ? mapa.clips : [], hayMapa ? mapa.mapaEn : [], det);
    let base: Record<string, unknown> = {};
    if (objetos.length) try { base = JSON.parse(fs.readFileSync(path.join(dir, 'manifiesto-objetos.json'), 'utf8')); } catch { /* sin base */ }
    fs.mkdirSync(dir, { recursive: true });
    escribirAtomico(path.join(dir, 'manifiesto.json'), JSON.stringify({ ...base, schemaVersion: 1, fps: 30, estilo: o.estilo, fuentes,
      clips: clips.map(c => ({ escena: c.sceneId, maqueta: c.maqueta, ruta: c.renderPath, sha256: c.sha256, fotogramas: c.frames, segundos: c.seconds })) }, null, 1));
    const cuenta = (f: string) => Object.values(fuentes).filter(x => x === f).length;
    avisa(`motion: ${clips.length} clips · ${cuenta('detective')} Detective, ${cuenta('mapa')} de mapa y ${cuenta('objetos')} de objetos`);
    return clips;
  }
  if (!mapa.ok || !mapa.clips.length) {
    avisa('mapa: sin clips de mapa; uso objetos');
    return prepararMotion(o.motion);
  }
  const { clips, fuentes } = combinarClips(o.estilo, objetos, mapa.clips, mapa.mapaEn);
  // Los campos de objetos (la ruta del acta, etc.) se conservan; los clips se sustituyen.
  let base: Record<string, unknown> = {};
  if (objetos.length) try { base = JSON.parse(fs.readFileSync(path.join(dir, 'manifiesto-objetos.json'), 'utf8')); } catch { /* sin base */ }
  fs.mkdirSync(dir, { recursive: true });
  escribirAtomico(path.join(dir, 'manifiesto.json'), JSON.stringify({ ...base, schemaVersion: 1, fps: 30, estilo: o.estilo, fuentes,
    clips: clips.map(c => ({ escena: c.sceneId, maqueta: c.maqueta, ruta: c.renderPath, sha256: c.sha256, fotogramas: c.frames, segundos: c.seconds })) }, null, 1));
  const n = Object.values(fuentes).filter(f => f === 'mapa').length;
  avisa(`motion: ${clips.length} clips · ${n} de mapa y ${clips.length - n} de objetos`);
  return clips;
}
