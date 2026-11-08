import fs from 'node:fs/promises';
import path from 'node:path';
import { atomicJson } from '../build/storage';
import { traerStockParaEscenas, type EscenaStock } from './stock-para-mezcla';
import { sceneIdFrom, cuadrosDeEscena } from '../../shared/local-mix';
import type { SourceMix } from '../../shared/local-mix';
import type { VerificacionImagenesInput, VerificacionImagenesResult } from '../../shared/image-verification';

/**
 * EL PASE QUE LLENA LA CUOTA DE STOCK ANTES DE MEZCLAR.
 *
 * `buildLocalMix` solo reutiliza stock que YA este en `timelineVideoClips` en el segundo exacto
 * de la escena, y lo dice en su cabecera: "Never invokes a network stock provider". Es una
 * propiedad deliberada -- la mezcla es offline y reproducible -- y no se toca. Esto va ANTES y
 * deja el material puesto para que la mezcla lo encuentre.
 *
 * ── EL STOCK SOLO SE USA SI SE PUEDE VERIFICAR ──────────────────────────────────────────────────
 *
 * Antes cada plano se aprobaba por sus etiquetas ("el stock es ambiente, un plano generico hace su
 * trabajo"). Medido en un video real sobre el polvo del Sahara, eso dejo un globo terraqueo que
 * mostraba Asia en una frase sobre Chad, humo de un incendio para "cae menos polvo del que se
 * calculaba" y una hoja con una gota de agua para "en ese polvo viaja fosforo". La regla ahora es
 * que cada imagen concuerde con lo que se dice, y eso solo lo decide quien MIRA el plano: un modelo
 * con vision que compara la miniatura con la frase. Sin esa verificacion NO se usa stock -- la cuota
 * la reparte el planificador entre las otras fuentes --, porque stock sin comprobar es el relleno que
 * se quiere evitar.
 *
 * A QUE ESCENAS SE LES BUSCA STOCK. A todas las que tengan consultas del director: el planificador
 * reparte despues y necesita candidatos donde elegir. Se prefieren las consultas precisas
 * (`imageSearch`) y despues las genericas de siempre (`searchQueries`); la verificacion descarta lo
 * que no encaja, que es lo que antes dejaba pasar a un plano cualquiera.
 */
/**
 * GUARDA LOS CLIPS DE STOCK SIN BORRAR LO QUE OTRO PASE HAYA ESCRITO MIENTRAS TANTO.
 *
 * El estado del proyecto se lee al EMPEZAR el pase de stock, y desde entonces pasan minutos en
 * los que el pase de visuales -- que corre A LA VEZ -- guarda sus selecciones con el clip de cada
 * escena. Escribir aqui aquella copia vieja las borraba.
 *
 * MEDIDO en una pasada real con stock 66 / visuales 34: los catorce clips de visuales estaban en
 * disco y su acta decia `complete`, pero el proyecto solo conservaba las consultas del director.
 * El mezclador solo acepta una seleccion que traiga `renderPath`, asi que veia "visuals: 0
 * cuadros" en las catorce escenas, dejaba 19,1 s sin cubrir y el montaje se negaba a cerrar.
 *
 * Por eso se vuelve a LEER aqui y solo se tocan los dos campos que son de este pase. Lo demas se
 * queda como lo dejo quien haya escrito mas recientemente.
 */
export async function guardarClipsDeStock(statePath: string, nuevos: unknown[], resumen: unknown): Promise<void> {
  const fresco = JSON.parse(await fs.readFile(statePath, 'utf8'));
  fresco.timelineVideoClips = [...(fresco.timelineVideoClips || []), ...nuevos];
  fresco.stockAutoState = resumen;
  // ESCRITURA ATOMICA, como todos los demas que guardan el proyecto. Con `fs.writeFile` el
  // fichero (11 MB, la voz va dentro) se escribia a trozos de 512 KB, y quien lo leyera en ese
  // momento lo encontraba cortado. MEDIDO en xcccc (6-11-2026): "Unterminated string in JSON
  // at position 524288", justo el primer trozo. `atomicJson` escribe una copia aparte y la
  // cambia de golpe, y ademas pone en cola las escrituras al mismo fichero.
  await atomicJson(statePath, fresco);
}

export async function prepararStockParaMezcla(projectPath: string, mix: SourceMix,
  onProgress?: (mensaje: string) => void,
  verificar?: (input: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>,
  /** Para mirar tres fotogramas del clip ya recortado. Sin ruta, esa comprobacion se salta. */
  ffmpeg?: string) {
  const statePath = path.join(projectPath, 'project-state.json');
  const state = JSON.parse(await fs.readFile(statePath, 'utf8'));
  const cuota = Number((mix as Record<string, unknown>).stock) || 0;
  if (cuota <= 0) return { clips: [], pendientes: [], omitido: 'la mezcla no pide stock' };
  if (!verificar) return { clips: [], pendientes: [],
    omitido: 'el stock solo se usa si cada plano se puede verificar mirándolo (hace falta un verificador con visión: DeepSeek, Gemini, ChatGPT o Claude); su cuota se reparte entre las otras fuentes' };

  const segmentos = state.localMixScenes?.length ? state.localMixScenes
    : state.newAudioSegments?.length ? state.newAudioSegments : state.transcriptSegments;
  if (!Array.isArray(segmentos) || !segmentos.length)
    return { clips: [], pendientes: [], omitido: 'el proyecto no tiene escenas temporizadas' };

  // Lo que el director escribio por escena: consultas, intencion y lo que debe verse.
  const seleccion = new Map<string, Record<string, any>>();
  for (const s of (state.visualsSelections || []) as Record<string, any>[]) seleccion.set(String(s.sceneId), s);
  const conVisual = new Set((state.visualsSelections || [])
    .filter((s: Record<string, unknown>) => s.renderPath).map((s: Record<string, unknown>) => String(s.sceneId)));

  // YA PUESTO: no se vuelve a descargar lo que este proyecto ya tiene en ese segundo.
  const yaHay = new Set(((state.timelineVideoClips || []) as Record<string, unknown>[])
    .filter(c => c.category === 'stock' && c.path)
    .map(c => Math.round(Number(c.startSeconds) * 30)));

  const texto = (i: number) => String((segmentos[i] as Record<string, unknown>)?.text ?? '').trim();
  // MISMA REGLA QUE EL MEZCLADOR: la escena llega hasta donde empieza la siguiente. Si aqui se
  // usara la duracion de la frase y alli la estirada, el clip de stock saldria mas corto que su
  // hueco y el montaje quedaria con un salto en negro justo en el silencio.
  const candidatas: EscenaStock[] = segmentos.map((s: Record<string, unknown>, i: number): EscenaStock => {
    const inicio = Number(s.start) || 0;
    const id = sceneIdFrom(s, i);
    const sel = seleccion.get(id);
    const precisas: string[] = Array.isArray(sel?.imageSearch?.queries) ? sel!.imageSearch.queries : [];
    const genericas: string[] = Array.isArray(sel?.searchQueries) ? sel!.searchQueries : [];
    const consultas = [...new Set([...precisas, ...genericas].map(q => String(q || '').trim()).filter(Boolean))];
    // La red de seguridad NO entra aqui: va aparte porque es el ultimo peldaño, el que solo se
    // prueba antes de que la escena se rinda. Mezclarla con estas la adelantaria.
    const rescate = String((sel as { consultaRescate?: unknown })?.consultaRescate || '').trim();
    const elementos: string[] = Array.isArray(sel?.elementos) ? sel!.elementos : [];
    // ── LA DURACION SE CUENTA EN FOTOGRAMAS, IGUAL QUE EN EL MONTAJE ────────────────────────
    //
    // Restar en SEGUNDOS y redondear al final no da lo mismo que redondear cada extremo y
    // restar, y el montaje hace lo segundo porque las escenas tienen que ser CONTIGUAS en
    // cuadros: el final de una es el principio de la siguiente (`mix-project.ts`). Con la resta
    // en segundos, el clip salia a veces un fotograma mas corto que la escena.
    //
    // Y UN FOTOGRAMA COSTABA LA ESCENA ENTERA. El reparto deja fuera de la eleccion a las
    // fuentes que no cubren la escena completa -- para no dejar un hueco al final --, asi que un
    // clip de 86 cuadros en una escena de 87 no competia: la escena se la llevaba otra fuente
    // con sus 87, y los 86 cuadros de stock ya descargados se tiraban.
    //
    // MEDIDO en el montaje del 22-10-2026, con los dos calculos sobre los mismos segmentos: de
    // 14 escenas con stock, los dos numeros discrepaban en CUATRO -- las escenas 6, 8, 22 y 27 --
    // y el fichero en disco coincidia SIEMPRE con el calculo de aqui: 86, 88, 61 y 50 cuadros.
    // ffmpeg entregaba exactamente lo que se le pedia; lo que estaba mal era lo que se le pedia.
    // Las tres que se quedaban cortas perdian su escena completa: 6,6 s de 72,7, nueve puntos de
    // la mezcla, que es justo la diferencia entre el 35 % de stock que salio y el 44 % que habia.
    const { cuadros } = cuadrosDeEscena(segmentos as Array<{ start?: unknown; end?: unknown }>, i);
    return { id, startSeconds: inicio, durationSeconds: Math.max(0.5, cuadros / 30), consultas,
      ...(rescate ? { rescate } : {}),
      contexto: { frase: texto(i), contextoAntes: [texto(i - 2), texto(i - 1)].filter(Boolean),
        contextoDespues: [texto(i + 1), texto(i + 2)].filter(Boolean),
        intencion: String(sel?.visualIntent || ''), relacion: sel?.relacion === 'metaphorical' ? 'metaphorical' : 'literal',
        // ── AL STOCK SE LE PIDE RELACION, NO LITERALIDAD ────────────────────────────────────
        //
        // `mustShow` es "lo que debe verse LITERALMENTE en la imagen" y esta escrito para las
        // IMAGENES precisas, donde la exactitud es la regla. Pedirselo igual al video de stock
        // es imposible por definicion: VISTO en un montaje real de John, el director pedia "un
        // avion comercial asociado a la ruta Lisboa-Lyon" y "un avion aterrizando en el
        // aeropuerto de Lyon", y ningun banco de stock del mundo tiene identificada esa ruta ni
        // ese aeropuerto. Con ese liston, hasta los aviones comerciales correctos caian.
        //
        // John lo zanjo asi: "debe tener sentido o mucha relacion el video de stock que se
        // coloca, no podemos buscar exactamente lo que buscamos".
        //
        // Se le pasa la INTENCION del director -- que es tematica: "mostrar el aterrizaje de
        // emergencia" -- en vez del literal. Lo que NO cambia es el umbral: un plano sigue
        // necesitando 8 sobre 10, asi que un distractor sin relacion sigue fuera. MEDIDO sobre
        // planos reales de Pixabay: el mejor "airplane landing" pasaba de 7 a 8 con este
        // cambio, y los que no venian a cuento seguian en 1-5.
        //
        // Las IMAGENES precisas no se tocan: ahi `mustShow` sigue mandando.
        debeMostrar: String(sel?.visualIntent || sel?.imageSearch?.mustShow || elementos[0] || '') || undefined } };
  }).filter((e: EscenaStock) => e.consultas.length && !yaHay.has(Math.round(e.startSeconds * 30)));

  // Primero las que no tienen Visual renderizado; luego el resto, para que el planificador elija.
  const sinVisual = candidatas.filter(e => !conVisual.has(e.id));
  const conVisualLista = candidatas.filter(e => conVisual.has(e.id));
  const escenas = [...sinVisual, ...conVisualLista];
  if (!escenas.length) return { clips: [], pendientes: [], omitido: 'no hay escenas con consultas del director' };

  onProgress?.('stock: ' + escenas.length + ' escenas a cubrir, verificando cada plano mirándolo (cuota ' + cuota + '%)');
  const r = await traerStockParaEscenas({
    escenas, carpeta: path.join(projectPath, 'materiales', 'stock'),
    aspectRatio: String(state.aspectRatio || '9:16'), onProgress, verificar, ffmpeg,
  });

  if (r.clips.length) {
    // Entra al timeline como `category: 'stock'` en el segundo exacto, que es la unica forma en
    // que `mix-project.ts` lo reconoce.
    const nuevos = r.clips.map(c => ({
      id: c.id, name: 'Stock · ' + c.consulta, type: 'video', category: 'stock',
      path: c.path, url: null, startSeconds: c.startSeconds, durationSeconds: c.durationSeconds,
      sceneId: c.sceneId, resourceId: c.proveedor + ':' + c.id, sha256: c.sha256,
      stockProvider: c.proveedor, stockQuery: c.consulta, stockScore: c.puntuacion,
      stockAuthor: c.autor || null, stockPage: c.pagina || null,
      stockVerification: c.verificacion || null,
      stockApproval: c.verificacion ? 'visually-verified' : 'metadata-supported',
    }));
    await guardarClipsDeStock(statePath, nuevos, { generatedAt: new Date().toISOString(), cuota,
      verificada: true, pedidas: escenas.length, cubiertas: r.clips.length, pendientes: r.pendientes });
  }
  onProgress?.('stock: ' + r.clips.length + ' de ' + escenas.length + ' escenas cubiertas con planos verificados');
  return { clips: r.clips, pendientes: r.pendientes, omitido: null };
}
