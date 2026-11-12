// EL ESTILO «TABLERO» DE VISUALES (12-11-2026). Plan y porqués: docs/ESTILO-TABLERO.md.
//
// Un segundo estilo, al lado de las plantillas: todo el vídeo comparte un tablero oscuro con las
// fotos clavadas, un hilo rojo de una a otra y la cámara viajando por el hilo.
//
// QUÉ SUSTITUYE Y QUÉ NO. Sólo al dibujante. El director, Jev, la búsqueda y la verificación de
// fotos corren igual; al terminar la pasada, si el proyecto pide tablero, los clips de las escenas
// se vuelven a dibujar aquí con los MISMOS datos (frase, fotos, icono, rótulos) y el MISMO número
// de fotogramas. El montaje no se entera. Y si esto falla, se quedan los clips de plantilla que ya
// estaban hechos: un fallo del tablero nunca deja el vídeo sin visuales.
import { spawn } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { MOTOR_TABLERO } from './tablero-motor';

export type EstiloVisuales = 'plantillas' | 'tablero';
/** Sin el campo (proyecto anterior al selector) o con cualquier otra cosa: plantillas, como siempre. */
export const estiloDeVisuales = (v: unknown): EstiloVisuales => v === 'tablero' ? 'tablero' : 'plantillas';

export interface PiezaTablero {
  id: string; frames: number; frase: [string, string];
  /** Rutas absolutas; la primera es la principal y la segunda va montada en la esquina. */
  fotos: string[]; icono: string; dato: string;
}

/**
 * EL TÍTULO DEL DIRECTOR, EN DOS LÍNEAS. La primera va en negrita y la segunda en cursiva de color,
 * como en las plantillas. Se parte por la palabra que deja las dos mitades más parejas; un título
 * de una o dos palabras se queda en una línea.
 */
export function partirFrase(titulo: string): [string, string] {
  const palabras = String(titulo || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (palabras.length < 3) return [palabras.join(' '), ''];
  let mejor = 1, menor = Infinity;
  for (let i = 1; i < palabras.length; i++) {
    const a = palabras.slice(0, i).join(' ').length, b = palabras.slice(i).join(' ').length;
    // Un poco más larga la de arriba se lee mejor que al revés, y no se deja una palabra suelta de dos letras al final.
    const coste = Math.abs(a - b) + (palabras[i - 1].length <= 2 ? 6 : 0);
    if (coste < menor) { menor = coste; mejor = i; }
  }
  return [palabras.slice(0, mejor).join(' '), palabras.slice(mejor).join(' ')];
}

/**
 * EL DATO DE LA PIEZA: uno o dos rótulos cortos del director, en mayúsculas. Los largos son
 * descripciones de la imagen («Título de la hipótesis»), no rótulos, y no caben bajo una foto.
 */
export function datoDe(rotulos: readonly unknown[]): string {
  const cortos: string[] = [];
  for (const r of rotulos || []) {
    const s = String(r || '').replace(/\s+/g, ' ').trim();
    if (!s || s.length > 16 || cortos.some(c => c.toLowerCase() === s.toLowerCase())) continue;
    cortos.push(s.toUpperCase());
    if (cortos.length === 2 || cortos.join(' · ').length > 24) break;
  }
  while (cortos.length > 1 && cortos.join(' · ').length > 28) cortos.pop();
  return cortos.join(' · ');
}

/** El primer icono que mandó el director, por orden de importancia de su función. */
export function iconoDe(iconos: unknown): string {
  if (!iconos || typeof iconos !== 'object') return '';
  const r = iconos as Record<string, unknown>;
  for (const k of ['sujeto', 'meta', 'contrario', 'opcion1', 'opcion2', 'opcion3'])
    if (typeof r[k] === 'string' && r[k]) return String(r[k]);
  return '';
}

/**
 * LA NOTA MÍNIMA DE UNA FOTO EN EL TABLERO, cuando la búsqueda normal (8 sobre 10) no dejó ninguna.
 *
 * REGLA DE JOHN (12-11-2026): «debe salir siempre imágenes; los iconos pueden ir, pero de
 * acompañamiento». En el primer vídeo real, 8 de 14 piezas se quedaron sin foto y en casi todas la
 * mejor candidata tenía un 7: el verificador las descartaba por un punto. En el tablero la foto es
 * pequeña y va de apoyo junto a la frase, así que se acepta un 6. Sólo aquí: las plantillas siguen en 8.
 */
export const UMBRAL_FOTO_TABLERO = 6;

/** Los nombres del catálogo de iconos instalado (lucide), para poder buscar en él. */
export async function nombresDeIconos(templateRoot: string): Promise<Set<string>> {
  const recursos = await recursosDelTablero(templateRoot);
  if (!recursos) return new Set();
  try {
    const j = JSON.parse(await fs.readFile(path.join(recursos, 'iconos.json'), 'utf8'));
    return new Set(Object.keys(j.iconos || j));
  } catch { return new Set(); }
}

// Palabras de una consulta que no dicen QUÉ se ve, y nombres de icono que valen para cualquier cosa.
const PALABRAS_VACIAS = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'photo', 'image', 'picture', 'close', 'view',
  'old', 'new', 'big', 'small', 'real', 'people', 'person', 'man', 'woman', 'day', 'time', 'type', 'text', 'link', 'x', 'dot', 'plus', 'minus']);

/**
 * EL ICONO DE UNA PIEZA: QUE ACOMPAÑE Y QUE NO SE REPITA.
 *
 * En el primer vídeo real el director mandó el mismo icono («users») a siete piezas. Aquí se elige, por
 * orden: (1) el primer icono del director que aún no haya salido en el vídeo; (2) si todos han salido ya,
 * uno del catálogo cuyo NOMBRE sea una palabra de las consultas de la escena -- están en inglés, igual
 * que el catálogo: «snail shell» da `shell`, «town park» da `trees` no, pero `house`, `church` o `bell`
 * sí --; (3) si tampoco, el del director aunque se repita. `usados` se actualiza aquí.
 */
export function iconoParaPieza(o: { iconos: unknown; consultas: readonly string[]; usados: Map<string, number>; catalogo: ReadonlySet<string> }): string {
  const delDirector: string[] = [];
  if (o.iconos && typeof o.iconos === 'object') {
    const r = o.iconos as Record<string, unknown>;
    for (const k of ['sujeto', 'meta', 'contrario', 'opcion1', 'opcion2', 'opcion3'])
      if (typeof r[k] === 'string' && r[k] && !delDirector.includes(String(r[k]))) delDirector.push(String(r[k]));
  }
  const vale = (n: string) => !o.catalogo.size || o.catalogo.has(n);
  let elegido = delDirector.find(n => vale(n) && !o.usados.has(n)) || '';
  if (!elegido && o.catalogo.size) {
    const palabras = o.consultas.flatMap(c => String(c).toLowerCase().split(/[^a-z]+/)).filter(w => w.length > 2 && !PALABRAS_VACIAS.has(w));
    for (const w of palabras) {
      const candidatos = [w, w.replace(/s$/, ''), w.replace(/es$/, '')];
      const n = candidatos.find(x => x.length > 2 && o.catalogo.has(x) && !o.usados.has(x));
      if (n) { elegido = n; break; }
    }
  }
  if (!elegido) elegido = delDirector.find(vale) || '';
  if (elegido) o.usados.set(elegido, (o.usados.get(elegido) || 0) + 1);
  return elegido;
}

/** Un paquete instalado que traiga el catálogo de iconos, el dibujante y las fuentes. */
export async function recursosDelTablero(templateRoot: string): Promise<string | null> {
  const raiz = path.join(templateRoot, 'packages');
  const dirs = await fs.readdir(raiz).catch(() => [] as string[]);
  // De la más nueva a la más vieja: las tandas recientes traen el catálogo completo.
  for (const d of dirs.sort().reverse()) {
    const p = path.join(raiz, d);
    if (fsSync.existsSync(path.join(p, 'iconos.json')) && fsSync.existsSync(path.join(p, 'dibujar-icono.js')) &&
        fsSync.existsSync(path.join(p, 'fonts', 'Sans-Bold.otf'))) return p;
  }
  return null;
}

async function huella(fichero: string) {
  return createHash('sha256').update(await fs.readFile(fichero)).digest('hex');
}

export interface ClipTablero { id: string; clipPath: string; sha256: string; miniatura: string; conFoto: number }

/**
 * DIBUJA TODAS LAS PIEZAS DE UN VÍDEO. Devuelve un clip por pieza, en `carpeta/clips-tablero`.
 * Lanza si el motor falla: quien llama decide quedarse con lo que tenía.
 */
export async function renderTablero(o: {
  piezas: readonly PiezaTablero[]; carpeta: string; templateRoot: string; ffmpegPath: string;
  /** El ejecutable de Node: en la app es Electron con ELECTRON_RUN_AS_NODE. */
  ejecutable?: string; alProgreso?: (m: string) => void;
}): Promise<{ clips: ClipTablero[]; ms: number }> {
  const empezado = Date.now();
  if (!o.piezas.length) return { clips: [], ms: 0 };
  const canvas = path.join(o.templateRoot, 'node_modules', '@napi-rs', 'canvas');
  if (!fsSync.existsSync(canvas)) throw new Error('El tablero necesita el lienzo de las plantillas y no está instalado.');
  const recursos = await recursosDelTablero(o.templateRoot);
  if (!recursos) throw new Error('El tablero no encuentra las fuentes ni los iconos de las plantillas instaladas.');
  const dir = path.join(o.carpeta, 'tablero');
  const clipsDir = path.join(o.carpeta, 'clips-tablero'), minisDir = path.join(o.carpeta, 'previews-tablero');
  await fs.mkdir(dir, { recursive: true });
  const guion = path.join(dir, 'motor-tablero.cjs'), trabajo = path.join(dir, 'trabajo.json');
  await fs.writeFile(guion, MOTOR_TABLERO, 'utf8');
  const piezas = o.piezas.map(p => ({ ...p, fotos: p.fotos.filter(f => fsSync.existsSync(f)),
    salida: path.join(clipsDir, p.id + '.mp4'), miniatura: path.join(minisDir, p.id + '.jpg') }));
  await fs.writeFile(trabajo, JSON.stringify({ canvas, recursos, ffmpeg: o.ffmpegPath, fps: 30, piezas }, null, 1), 'utf8');

  const conFoto = new Map<string, number>();
  await new Promise<void>((resolve, reject) => {
    const hijo = spawn(o.ejecutable || process.execPath, [guion, trabajo], { cwd: dir, windowsHide: true,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', PATH: path.dirname(o.ffmpegPath) + path.delimiter + (process.env.PATH || '') } });
    let error = '';
    hijo.stdout.on('data', (b: Buffer) => {
      for (const linea of b.toString('utf8').split(/\r?\n/)) {
        const m = linea.match(/^PIEZA (\d+)\/(\d+) (\S+) fotos=(\d+)/);
        if (!m) continue;
        conFoto.set(m[3], Number(m[4]));
        o.alProgreso?.('Tablero dibuja ' + m[1] + ' de ' + m[2]);
      }
    });
    hijo.stderr.on('data', (b: Buffer) => { error = (error + b.toString('utf8')).slice(-1500); });
    hijo.once('error', reject);
    hijo.once('close', codigo => codigo === 0 ? resolve() : reject(new Error('El motor del tablero falló (' + codigo + '): ' + error.trim().slice(-400))));
  });

  const clips: ClipTablero[] = [];
  for (const p of piezas) {
    const st = await fs.stat(p.salida).catch(() => null);
    if (!st || st.size < 1024) throw new Error('El tablero no dejó el clip de ' + p.id + '.');
    clips.push({ id: p.id, clipPath: p.salida, sha256: await huella(p.salida), miniatura: p.miniatura, conFoto: conFoto.get(p.id) ?? 0 });
  }
  return { clips, ms: Date.now() - empezado };
}
