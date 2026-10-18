import fs from 'node:fs/promises';
import path from 'node:path';
import { traerStockParaEscenas, type EscenaStock } from './stock-para-mezcla';
import { sceneIdFrom } from '../../shared/local-mix';
import type { SourceMix } from '../../shared/local-mix';

/**
 * EL PASE QUE LLENA LA CUOTA DE STOCK ANTES DE MEZCLAR.
 *
 * `buildLocalMix` solo reutiliza stock que YA este en `timelineVideoClips` en el segundo exacto
 * de la escena, y lo dice en su cabecera: "Never invokes a network stock provider". Es una
 * propiedad deliberada -- la mezcla es offline y reproducible -- y no se toca. Esto va ANTES y
 * deja el material puesto para que la mezcla lo encuentre.
 *
 * A QUE ESCENAS SE LES BUSCA STOCK. A las que NO tienen un Visual renderizado, empezando por
 * ahi: son las que de todos modos iban a quedar sin material propio. Si no bastan para la cuota,
 * se completa con las que si lo tienen, porque el planificador reparte y necesita candidatos
 * donde elegir. Se pide un 30% mas de los que marca la cuota, porque no todas las busquedas
 * aciertan: medido, dos tercios.
 */
export async function prepararStockParaMezcla(projectPath: string, mix: SourceMix,
  onProgress?: (mensaje: string) => void) {
  const statePath = path.join(projectPath, 'project-state.json');
  const state = JSON.parse(await fs.readFile(statePath, 'utf8'));
  const cuota = Number((mix as Record<string, unknown>).stock) || 0;
  if (cuota <= 0) return { clips: [], pendientes: [], omitido: 'la mezcla no pide stock' };

  const segmentos = state.localMixScenes?.length ? state.localMixScenes
    : state.newAudioSegments?.length ? state.newAudioSegments : state.transcriptSegments;
  if (!Array.isArray(segmentos) || !segmentos.length)
    return { clips: [], pendientes: [], omitido: 'el proyecto no tiene escenas temporizadas' };

  // Las consultas que escribio el director, por escena. Sin esto solo quedaria `visualIntent`,
  // que esta en español y describe la intencion, no lo que se ve.
  const porEscena = new Map<string, string[]>();
  for (const s of (state.visualsSelections || []) as Record<string, unknown>[]) {
    const q = Array.isArray(s.searchQueries) ? (s.searchQueries as string[]).filter(Boolean) : [];
    if (q.length) porEscena.set(String(s.sceneId), q);
  }
  const conVisual = new Set((state.visualsSelections || [])
    .filter((s: Record<string, unknown>) => s.renderPath).map((s: Record<string, unknown>) => String(s.sceneId)));

  // YA PUESTO: no se vuelve a descargar lo que este proyecto ya tiene en ese segundo.
  const yaHay = new Set(((state.timelineVideoClips || []) as Record<string, unknown>[])
    .filter(c => c.category === 'stock' && c.path)
    .map(c => Math.round(Number(c.startSeconds) * 30)));

  // MISMA REGLA QUE EL MEZCLADOR: la escena llega hasta donde empieza la siguiente. Si aqui se
  // usara la duracion de la frase y alli la estirada, el clip de stock saldria mas corto que su
  // hueco y el montaje quedaria con un salto en negro justo en el silencio.
  const candidatas: EscenaStock[] = segmentos.map((s: Record<string, unknown>, i: number) => {
    const inicio = Number(s.start) || 0;
    const siguiente = segmentos[i + 1] as Record<string, unknown> | undefined;
    const fin = siguiente ? Number(siguiente.start) || 0 : Number(s.end) || 0;
    const id = sceneIdFrom(s, i);
    return { id, startSeconds: inicio, durationSeconds: Math.max(0.5, fin - inicio),
      consultas: porEscena.get(id) || [] };
  }).filter((e: EscenaStock) => e.consultas.length && !yaHay.has(Math.round(e.startSeconds * 30)));

  // Primero las que no tienen Visual; luego el resto, hasta el objetivo.
  const sinVisual = candidatas.filter(e => !conVisual.has(e.id));
  const conVisualLista = candidatas.filter(e => conVisual.has(e.id));
  // SE BUSCA EN TODAS LAS ESCENAS CON CONSULTAS, no solo en las que marca la cuota.
  //
  // Antes el tope era `escenas × cuota × 1,3`: con 49 escenas y un 31 % pedido, 20. Se escribio
  // pensando que "no todas las busquedas aciertan", pero tiene un efecto que no vi: el stock
  // solo PODIA llegar a esas 20 escenas, aunque las otras 29 tuvieran material. Medido en un
  // video real, solo 18 escenas acabaron con stock -- y yo mismo di por hecho que "solo 18 de
  // 49 encontraron algo", cuando las otras 29 ni se habian intentado. Una medicion previa sobre
  // 17 escenas habia dado 15 con material (88 %).
  //
  // Buscar en todas cuesta unos tres minutos mas por video, y el planificador decide despues
  // donde cae el stock segun la cuota: lo que sobra se descarta sin mas coste que el disco.
  const escenas = [...sinVisual, ...conVisualLista];
  if (!escenas.length) return { clips: [], pendientes: [], omitido: 'no hay escenas con consultas del director' };

  onProgress?.('stock: ' + escenas.length + ' escenas a cubrir (cuota ' + cuota + '%, +30% de margen)');
  const r = await traerStockParaEscenas({
    escenas, carpeta: path.join(projectPath, 'materiales', 'stock'),
    aspectRatio: String(state.aspectRatio || '9:16'), onProgress,
  });

  if (r.clips.length) {
    // Entra al timeline como `category: 'stock'` en el segundo exacto, que es la unica forma en
    // que `mix-project.ts:36` lo reconoce.
    const nuevos = r.clips.map(c => ({
      id: c.id, name: 'Stock · ' + c.consulta, type: 'video', category: 'stock',
      path: c.path, url: null, startSeconds: c.startSeconds, durationSeconds: c.durationSeconds,
      sceneId: c.sceneId, resourceId: c.proveedor + ':' + c.id, sha256: c.sha256,
      stockProvider: c.proveedor, stockQuery: c.consulta, stockScore: c.puntuacion,
      stockAuthor: c.autor || null, stockPage: c.pagina || null,
      stockApproval: 'metadata-supported',
    }));
    state.timelineVideoClips = [...(state.timelineVideoClips || []), ...nuevos];
    state.stockAutoState = { generatedAt: new Date().toISOString(), cuota,
      pedidas: escenas.length, cubiertas: r.clips.length, pendientes: r.pendientes };
    await fs.writeFile(statePath, JSON.stringify(state, null, 2));
  }
  onProgress?.('stock: ' + r.clips.length + ' de ' + escenas.length + ' escenas cubiertas');
  return { clips: r.clips, pendientes: r.pendientes, omitido: null };
}
