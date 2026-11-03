import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

/**
 * MOTION IA · LA CUARTA FUENTE DE LA MEZCLA.
 *
 * POR QUE NO ES UNA TANDA DE PLANTILLAS. Motion tiene 39 maquetas y pasa el validador de tandas
 * sin un solo error, asi que podria instalarse como la 006 y dejar que Jev la elija. MEDIDO sobre
 * 78 actas reales de este CIPHER -- 2390 decisiones del director -- eso llena el 19 % de sus
 * ranuras de objeto, porque el director contesta con nombres de lucide (`user-round`, `plug`) y
 * el motor de Motion dibuja con los suyos (`figura`, `enchufe`), y sobre todo porque pide 0,78
 * iconos por escena cuando las maquetas piden 2,56.
 *
 * Leyendo la MISMA frase con su vocabulario de 179 piezas, Motion llena el 80 %. Por eso entra
 * como fuente y no como plantilla: el director de aqui pone el texto y las fotos -- titular en el
 * 78 % de las escenas, rotulos en el 69 %, pie en el 58 % -- y los dibujos los pone Motion.
 *
 * QUE HACE ESTE FICHERO. Ejecutar el motor y recoger lo que deja. Motion es Python, y lanzarlo
 * asi no es una excepcion: es como se llama a Whisper desde `index.ts`. Devuelve un clip por
 * escena, ya renderizado, que la mezcla coloca igual que los de `visuals`.
 */

/** Lo que la mezcla necesita de cada clip. Misma forma que `visualsSelections`. */
export interface ClipDeMotion {
  sceneId: string;
  maqueta: string;
  renderPath: string;
  sha256: string;
  frames: number;
  seconds: number;
}

/**
 * El techo. Motion renderiza fotograma a fotograma y un guion largo son minutos legitimos:
 * MEDIDO, ocho escenas (26 s de video) tardan algo menos de un minuto. Se deja generoso a
 * proposito, por la misma razon que el tope del director: cortar antes de tiempo es peor que
 * esperar.
 */
export const TOPE_MOTION_MS = 30 * 60 * 1000;

function leerManifiesto(carpeta: string): ClipDeMotion[] {
  const ruta = path.join(carpeta, 'manifiesto.json');
  const man = JSON.parse(fs.readFileSync(ruta, 'utf8')) as {
    clips?: Array<{ escena: unknown; maqueta: unknown; ruta: unknown; sha256: unknown; fotogramas: unknown; segundos: unknown }>;
  };
  const clips: ClipDeMotion[] = [];
  for (const c of man.clips || []) {
    const ruta2 = String(c.ruta || '');
    const frames = Number(c.fotogramas);
    // Un clip que no esta en disco no se ofrece: la mezcla lo contaria como capacidad y la
    // escena se quedaria pendiente con su hueco ya reservado.
    if (!ruta2 || !fs.existsSync(ruta2) || !Number.isFinite(frames) || frames <= 0) continue;
    clips.push({
      sceneId: String(c.escena),
      maqueta: String(c.maqueta || ''),
      renderPath: ruta2,
      sha256: String(c.sha256 || ''),
      frames,
      seconds: Number(c.segundos) || frames / 30,
    });
  }
  return clips;
}

export interface OpcionesDeMotion {
  /** La carpeta del motor. Sin ella no hay nada que ejecutar: `validar-mezcla` ya lo rechaza. */
  motionDir: string;
  /** El acta del director de esta pasada (`visuals-attempt.json`). */
  acta: string;
  /** Donde dejar los clips. Una carpeta por proyecto. */
  destino: string;
  /** Buscar fotos nuevas en internet. Cuesta dinero: se pide a proposito. */
  buscar?: boolean;
  /**
   * MIRAR LAS FOTOS ANTES DE MONTARLAS, que no es lo mismo que buscarlas.
   *
   * El motor tenia las dos en el mismo interruptor (`--buscar`), asi que pedirle un montaje sin
   * buscar fotos nuevas le apagaba tambien el verificador. MEDIDO el 02-11-2026: 24 escenas, 15
   * fotos puestas y "0 escenas miradas - 0 fotos fuera - 0 sin mirar". Las otras dos fuentes si
   * miran -- el stock descarto un plano por lo que se veia en el segundo 0,6, y los visuales
   * dejaron un hueco vacio antes que colar un 3/10 --, y Motion era la unica que no.
   */
  mirar?: boolean;
  python?: string;
  alProgreso?: (mensaje: string) => void;
}

/**
 * Lanza el motor y devuelve sus clips.
 *
 * No lanza excepcion si el motor falla: devuelve lista vacia y lo cuenta por `alProgreso`. Es la
 * misma regla que el stock -- una fuente que no entrega no para el montaje, su cuota se
 * redistribuye entre las demas.
 */
export async function prepararMotion(o: OpcionesDeMotion): Promise<ClipDeMotion[]> {
  const avisa = o.alProgreso || (() => {});
  if (!fs.existsSync(o.motionDir)) { avisa('motion: no existe la carpeta del motor: ' + o.motionDir); return []; }
  if (!fs.existsSync(o.acta)) { avisa('motion: el director no ha dejado acta todavía'); return []; }
  fs.mkdirSync(o.destino, { recursive: true });

  const args = ['motion_render.py', o.acta, o.destino];
  if (o.buscar) args.push('--buscar');
  if (o.mirar) args.push('--mirar');
  avisa('motion: montando y renderizando los clips…');

  const codigo = await new Promise<number>(resolve => {
    const p = spawn(o.python || 'python', args, { cwd: o.motionDir });
    const plazo = setTimeout(() => { avisa('motion: pasó el tope de ' + Math.round(TOPE_MOTION_MS / 60000) + ' min; se corta'); p.kill(); }, TOPE_MOTION_MS);
    // Se repite lo que el motor dice: sus líneas son la única traza de qué maqueta tocó cada
    // escena y cuántas ranuras quedaron vacías.
    p.stdout.on('data', (d: Buffer) => String(d).split('\n').filter(Boolean).forEach(l => avisa('motion: ' + l.trim())));
    p.stderr.on('data', (d: Buffer) => avisa('motion: ' + String(d).trim().slice(-300)));
    p.on('error', e => { clearTimeout(plazo); avisa('motion: no se pudo ejecutar: ' + String(e?.message || e)); resolve(-1); });
    p.on('close', c => { clearTimeout(plazo); resolve(c ?? -1); });
  });

  if (codigo !== 0) { avisa('motion: el motor terminó con código ' + codigo); return []; }
  try {
    const clips = leerManifiesto(o.destino);
    avisa('motion: ' + clips.length + ' clips listos');
    return clips;
  } catch (e: any) {
    avisa('motion: no se pudo leer el manifiesto: ' + String(e?.message || e));
    return [];
  }
}
