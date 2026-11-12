/**
 * SEGUIR DONDE SE QUEDÓ TRAS UN APAGÓN (fase 0 de la fila de vídeos).
 *
 * «Crear con IA» es una máquina de pasos que vive en la pantalla (`crearRun` en `main.tsx`) y no se
 * guardaba: un apagón, cerrar Cipher o recargar la ventana la perdía. Lo caro que ya estaba hecho
 * se quedaba sin usar: las propuestas de guion, el plan legal y lo investigado SOLO vivían ahí, y
 * volver a pedirlos es volver a pagar DeepSeek.
 *
 * Aquí se guarda el estado del encadenado en la carpeta de su proyecto (`crear-ia.json`) cada vez
 * que avanza, y se lee al abrir el proyecto para ofrecer «¿Seguir?». No toca `project-state.json`
 * (lista NO TOCAR: autoguardado): es un archivo aparte, del mismo proyecto.
 *
 * También se mira si el último montaje se cortó: `buildLocalMix` deja `plan.json` en `rendering`
 * y solo lo pasa a `complete` al final, así que un `rendering` sin nadie trabajando es un corte.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { atomicJson, projectBusy } from './build/storage';

export const ARCHIVO_CREAR = 'crear-ia.json';
const VERSION = 1;
/** Lo que cambia cada segundo y no sirve para seguir: no se guarda. */
const TRANSITORIOS = ['detalle', 'puliendo', 'cancelado'];
/** Pasos de los que SÍ se puede seguir. `listo` no está: ese vídeo ya terminó. */
// 'pegatinas' (11-11-2026): el paso de «Vídeos cortos» después del montaje; tras un corte se rehace (no paga voz).
const PASOS_PENDIENTES = ['descargar', 'transcribir', 'plan', 'guiones', 'elegir', 'voz', 'montaje', 'pegatinas'];

const mismoProyecto = (a: unknown, b: string) => typeof a === 'string' && path.resolve(a) === path.resolve(b);

/** Guarda el estado del encadenado. Solo el del propio proyecto: otro proyecto no se escribe aquí. */
export async function guardarCrear(proyecto: string, estado: Record<string, any>): Promise<void> {
  if (!estado || typeof estado !== 'object' || !mismoProyecto(estado.proyecto, proyecto))
    throw new Error('El estado de «Crear con IA» no es de este proyecto.');
  const limpio: Record<string, any> = {};
  for (const [k, v] of Object.entries(estado)) if (!TRANSITORIOS.includes(k)) limpio[k] = v;
  await atomicJson(path.join(proyecto, ARCHIVO_CREAR), { version: VERSION, guardado: new Date().toISOString(), estado: limpio });
}

/** El encadenado a medias de este proyecto, o `null` si no hay, ya terminó o se descartó. */
export async function leerCrear(proyecto: string): Promise<Record<string, any> | null> {
  let datos: any;
  try { datos = JSON.parse(await fs.readFile(path.join(proyecto, ARCHIVO_CREAR), 'utf8')); }
  catch { return null; }
  const e = datos?.estado;
  if (datos?.version !== VERSION || datos?.cerrado || !e || !PASOS_PENDIENTES.includes(e.paso) || !mismoProyecto(e.proyecto, proyecto)) return null;
  return e;
}

/** «No seguir»: se deja el archivo (por si hay que mirar qué pasó) pero no se vuelve a preguntar. */
export async function cerrarCrear(proyecto: string, como: 'descartado' | 'listo'): Promise<void> {
  const fichero = path.join(proyecto, ARCHIVO_CREAR);
  let datos: any;
  try { datos = JSON.parse(await fs.readFile(fichero, 'utf8')); } catch { return; }
  await atomicJson(fichero, { ...datos, cerrado: como, cerradoEn: new Date().toISOString() });
}

/** El último montaje, si se cortó a medias y nadie lo está haciendo ahora. */
export async function montajeCortado(proyecto: string): Promise<{ id: string; createdAt: string } | null> {
  const carpeta = path.join(proyecto, 'build', 'local-mix');
  let ids: string[];
  try { ids = await fs.readdir(carpeta); } catch { return null; }
  const planes: any[] = [];
  for (const id of ids) {
    try { planes.push(JSON.parse(await fs.readFile(path.join(carpeta, id, 'plan.json'), 'utf8'))); } catch { /* sin plan legible */ }
  }
  const ultimo = planes.filter(p => p && typeof p.createdAt === 'string').sort((a, b) => a.createdAt.localeCompare(b.createdAt)).pop();
  if (!ultimo || ultimo.status !== 'rendering' || typeof ultimo.id !== 'string') return null;
  if (await projectBusy(proyecto)) return null; // alguien lo está montando ahora mismo
  return { id: ultimo.id, createdAt: ultimo.createdAt };
}

/** «No rehacer»: el plan cortado pasa a `interrupted` y no se vuelve a preguntar. */
export async function descartarMontajeCortado(proyecto: string, id: string): Promise<void> {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Montaje inválido.');
  const fichero = path.join(proyecto, 'build', 'local-mix', id, 'plan.json');
  const plan = JSON.parse(await fs.readFile(fichero, 'utf8'));
  if (plan.status !== 'rendering') return;
  await atomicJson(fichero, { ...plan, status: 'interrupted', interruptedAt: new Date().toISOString() });
}
