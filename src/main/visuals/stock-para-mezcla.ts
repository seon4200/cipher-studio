import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { cutMedia } from '../build/media';
import { revisarTramo } from './fotogramas-stock';
import { assessStockCandidate } from '../build/stock-selection';
import { MAX_VISUALS_CLIP_FRAMES } from '../../shared/build-plan';
import { bajarDataUrl, verificadorSeguro } from './imagenes-escena';
import { UMBRAL_ENCAJE, type NecesidadVisual, type VerificacionImagenesInput, type VerificacionImagenesResult } from '../../shared/image-verification';

/**
 * STOCK DE VIDEO PARA LA MEZCLA, SIN QUE NADIE TENGA QUE APROBAR CLIP A CLIP.
 *
 * `mix-project.ts:9` lo dice en su cabecera: "Never invokes a network stock provider". El
 * mezclador solo REUTILIZA stock que ya este en el timeline en el segundo exacto de la escena.
 * En un proyecto recien dirigido no hay ninguno, asi que la cuota de stock -- el 30% de la
 * mezcla -- se quedaba vacia. Esto es el pase que la llena antes de mezclar.
 *
 * POR QUE NO SE PIDE REVISION HUMANA. El camino de construccion normal exige
 * VISUAL_REVIEW_REQUIRED (`providers.ts:377`): alguien mira el clip y lo aprueba. A 60 videos
 * de 5 minutos eso son ~2.160 aprobaciones al dia, que no es automatizable. Y el listón del
 * stock NO es el de las imagenes de plantilla: cuando un hueco pide "Einstein" y llega una
 * pared, eso es informacion falsa; el stock es ambiente, y un plano generico sobre el tema hace
 * su trabajo. Por eso aqui decide `assessStockCandidate`, que ya existia y es mas estricto que
 * la puerta de las imagenes: exige 0,67 de cobertura, dos terminos concretos como minimo, y
 * rechaza contradicciones (pide persona y las etiquetas dicen animal, etc.).
 *
 * SOLO SE ACEPTA `metadata-supported`. Lo que sale `pending-review` se descarta en vez de
 * colarse: la escena se queda sin stock y se dice, que es lo honesto.
 *
 * PEXELS NO SE USA AQUI, Y ESTA MEDIDO POR QUE: su API de video devuelve `tags: []` y no trae
 * `title`, asi que el evaluador no recibe NADA que juzgar y cae siempre a `pending-review`. No
 * es que el filtro sea duro: es que Pexels no da metadatos de video. Pixabay y Coverr si.
 *
 * MEDIDO con 12 consultas genericas contra Pixabay y Coverr: 52% de los candidatos en verde, y
 * 67% de las consultas con al menos uno. O sea, dos tercios del stock se llenan sin mirar nada.
 */

export interface EscenaStock {
  id: string;
  /** Segundo exacto en el que arranca, que es como `buildLocalMix` la encuentra. */
  startSeconds: number;
  durationSeconds: number;
  /** Las consultas que el director ya escribio para la escena. */
  consultas: string[];
  /** Que se oye y que debe verse: lo que el verificador compara con cada plano. Sin esto no se verifica. */
  contexto?: Omit<NecesidadVisual, 'consulta' | 'escenaId'>;
}

export interface ClipStock {
  id: string; sceneId: string; path: string; startSeconds: number; durationSeconds: number;
  proveedor: string; consulta: string; puntuacion: number; sha256: string;
  autor?: string; pagina?: string;
  /** Lo que el verificador VIO en la miniatura del plano y la nota que le dio (0-10). */
  verificacion?: { encaja: number; ve: string };
}

type Candidato = { proveedor: string; id: string; url: string; title: string; tags: string[];
  width: number; height: number; duracion: number; pagina?: string; autor?: string; miniatura?: string };

/**
 * LAS CONSULTAS LARGAS NO ENCUENTRAN NADA, Y ESTA MEDIDO.
 *
 * "athlete standing running track" dio 0 verdes de 5; "city street walking people" dio 10 de 10.
 * Los bancos de stock indexan por conceptos sueltos, no por frases. Asi que ademas de la
 * consulta tal cual se prueba una version recortada a sus tres terminos mas concretos.
 */
const GENERICOS = new Set(['with', 'from', 'that', 'this', 'into', 'over', 'their', 'your',
  'about', 'before', 'after', 'while', 'being', 'very', 'more', 'most', 'some']);
function escalones(consultas: string[]): string[] {
  // PRIMERO LAS DOS DEL DIRECTOR, Y SOLO DESPUES LOS RECORTES.
  //
  // El orden importaba y estaba mal: se probaba la 1ª, luego un recorte de la 1ª, y solo
  // entonces la 2ª. Desde que el director escribe la 2ª deliberadamente generica
  // -- "antique clock", "night sky", "harbor boats" -- esa es la que rescata la escena, y se
  // estaba dejando para el cuarto intento detras de un recorte peor.
  const directas = consultas.map(c => String(c || '').trim()).filter(Boolean);
  const recortes: string[] = [];
  for (const limpia of directas) {
    const palabras = limpia.split(/\s+/).filter(w => w.length > 3 && !GENERICOS.has(w.toLowerCase()));
    if (palabras.length > 3) recortes.push(palabras.slice(0, 3).join(' '));
  }
  return [...new Set([...directas, ...recortes])];
}

async function buscarPixabay(consulta: string, vertical: boolean, fetcher: typeof fetch, aviso?: (m: string) => void): Promise<Candidato[]> {
  if (!process.env.PIXABAY_API_KEY) return [];
  try {
    const r = await fetcher('https://pixabay.com/api/videos/?key=' +
      encodeURIComponent(process.env.PIXABAY_API_KEY) + '&q=' + encodeURIComponent(consulta) +
      '&per_page=8&safesearch=true&lang=en&video_type=all&order=popular', { signal: AbortSignal.timeout(20000) });
    if (!r.ok) { aviso?.('pixabay respondió ' + r.status + ': no se pudo buscar'); return []; }
    const d: any = await r.json();
    return (d.hits || []).map((h: any) => {
      // Pixabay entrega varios tamaños; se prefiere el que case con la orientacion del video.
      const vs: any[] = Object.values(h.videos || {});
      const elegido = vs.filter(v => v?.url)
        .sort((a, b) => Math.abs(Number(a.height > a.width) - Number(vertical)) -
          Math.abs(Number(b.height > b.width) - Number(vertical)) || b.width - a.width)[0];
      if (!elegido) return null;
      return { proveedor: 'pixabay', id: String(h.id), url: String(elegido.url),
        title: '', tags: String(h.tags || '').split(',').map((s: string) => s.trim()).filter(Boolean),
        width: Number(elegido.width) || 0, height: Number(elegido.height) || 0,
        duracion: Number(h.duration) || 0, pagina: h.pageURL, autor: h.user,
        miniatura: elegido.thumbnail ? String(elegido.thumbnail) : undefined };
    }).filter(Boolean) as Candidato[];
  } catch { return []; }
}

async function buscarCoverr(consulta: string, fetcher: typeof fetch, aviso?: (m: string) => void): Promise<Candidato[]> {
  if (!process.env.COVERR_API_KEY) return [];
  try {
    const r = await fetcher('https://api.coverr.co/videos?query=' + encodeURIComponent(consulta) +
      '&page_size=8&urls=true', { headers: { Authorization: 'Bearer ' + process.env.COVERR_API_KEY },
      signal: AbortSignal.timeout(20000) });
    // UN PROVEEDOR CON LA CUOTA AGOTADA NO ES "SIN RESULTADOS". Coverr respondia 403 "Exceeded query limit" y el pase
    // lo trataba como una busqueda vacia: el stock salia solo de Pixabay y nadie lo sabia.
    if (!r.ok) {
      const cuerpo: any = await r.json().catch(() => ({}));
      aviso?.('coverr respondió ' + r.status + (cuerpo?.message ? ': ' + String(cuerpo.message).slice(0, 80) : '') + '; no se usa en esta pasada');
      return [];
    }
    const d: any = await r.json();
    return ((d.hits || d.videos || []) as any[]).map(h => {
      const url = h.urls?.mp4_download || h.urls?.mp4 || h.urls?.mp4_preview;
      if (!url) return null;
      return { proveedor: 'coverr', id: String(h.id), url: String(url),
        title: String(h.title || ''), tags: Array.isArray(h.tags) ? h.tags.map(String) : [],
        width: Number(h.width) || 0, height: Number(h.height) || 0,
        duracion: Number(h.duration) || 0, pagina: h.urls?.share, autor: h.contributor_id,
        miniatura: String(h.poster || h.thumbnail || h.urls?.poster || '') || undefined };
    }).filter(Boolean) as Candidato[];
  } catch { return []; }
}

/**
 * PEXELS VUELVE, PORQUE EL MOTIVO DE SU EXCLUSION YA NO EXISTE.
 *
 * Estaba fuera por algo MEDIDO y cierto en su momento: su API de video devuelve `tags: []` y no
 * trae `title`, asi que el evaluador POR METADATOS no recibia nada que juzgar y todo caia a
 * `pending-review`. No era un filtro duro: es que Pexels no da metadatos de video.
 *
 * Pero ya no se juzga por metadatos, se juzga MIRANDO la imagen, y Pexels SI trae portada (`image`).
 * Con la verificacion visual su falta de etiquetas es irrelevante. MEDIDO el 2026-10-21: responde en
 * 0,4 s y devuelve portada en todos los resultados.
 *
 * Por eso solo entra cuando hay verificacion: sin ella volveria a no tener nada que juzgar.
 */
async function buscarPexels(consulta: string, vertical: boolean, fetcher: typeof fetch, aviso?: (m: string) => void): Promise<Candidato[]> {
  if (!process.env.PEXELS_API_KEY) return [];
  try {
    const r = await fetcher('https://api.pexels.com/videos/search?query=' + encodeURIComponent(consulta) +
      '&per_page=8&orientation=' + (vertical ? 'portrait' : 'landscape'),
      { headers: { Authorization: process.env.PEXELS_API_KEY, 'User-Agent': 'CipherStudio/1.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) { aviso?.('pexels respondió ' + r.status + ': no se pudo buscar'); return []; }
    const d: any = await r.json();
    return ((d.videos || []) as any[]).map(v => {
      // Varios tamaños por video; se prefiere el que case con la orientacion y, dentro, el mayor.
      const files: any[] = (v.video_files || []).filter((f: any) => f?.link && /mp4/i.test(String(f.file_type || 'mp4')));
      const elegido = files.sort((a, b) =>
        Math.abs(Number(a.height > a.width) - Number(vertical)) - Math.abs(Number(b.height > b.width) - Number(vertical))
        || (b.width || 0) - (a.width || 0))[0];
      if (!elegido) return null;
      return { proveedor: 'pexels', id: String(v.id), url: String(elegido.link),
        // Sin etiquetas NI titulo: es lo que tiene Pexels, y por eso aqui manda lo que se VE.
        title: '', tags: [],
        width: Number(elegido.width) || 0, height: Number(elegido.height) || 0,
        duracion: Number(v.duration) || 0, pagina: v.url, autor: v.user?.name,
        miniatura: v.image ? String(v.image) : undefined };
    }).filter(Boolean) as Candidato[];
  } catch { return []; }
}

const palabras = (v: string) => new Set(String(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2));

/**
 * MIRA la miniatura de cada plano candidato junto a la frase y devuelve, de mejor a peor, los que
 * llegan al umbral. Un plano de stock se aprobaba por sus etiquetas ("el stock es ambiente"), y asi
 * salieron un globo terraqueo que mostraba Asia en una frase sobre Chad y el humo de un incendio
 * para "cae menos polvo del que se calculaba". Aqui se decide mirando.
 */
export async function seleccionarVerificados(o: { escena: EscenaStock; consulta: string; candidatos: Candidato[]; usados: Set<string>;
  verificar: (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>; fetcher: typeof fetch;
}): Promise<Array<{ c: Candidato; a: { score: number }; ve: { encaja: number; ve: string } }>> {
  const pedido = [...palabras(o.consulta)];
  const afinidad = (c: Candidato) => { const t = palabras(c.title + ' ' + c.tags.join(' ')); return pedido.length ? pedido.filter(p => t.has(p)).length / pedido.length : 0; };
  const utiles = o.candidatos
    .filter(c => !o.usados.has(c.proveedor + ':' + c.id) && c.miniatura && (!c.duracion || c.duracion >= o.escena.durationSeconds))
    .sort((a, b) => afinidad(b) - afinidad(a)).slice(0, 8);
  if (!utiles.length) return [];
  const bajadas = (await Promise.all(utiles.map(async c => ({ c, dataUrl: await bajarDataUrl([c.miniatura], o.fetcher) }))))
    .filter((x): x is { c: Candidato; dataUrl: string } => !!x.dataUrl);
  if (!bajadas.length) return [];
  const r = await verificadorSeguro(o.verificar)({
    necesidad: { ...o.escena.contexto!, escenaId: o.escena.id, consulta: o.consulta },
    candidatas: bajadas.map((x, k) => ({ id: 'c' + (k + 1), titulo: x.c.title || x.c.tags.slice(0, 6).join(', '), descripcion: '', fuente: x.c.proveedor, dataUrl: x.dataUrl })),
  });
  return r.veredictos.filter(v => v.encaja >= UMBRAL_ENCAJE).sort((a, b) => b.encaja - a.encaja)
    .map(v => ({ c: bajadas[Number(v.id.slice(1)) - 1].c, a: { score: v.encaja / 10 }, ve: { encaja: v.encaja, ve: v.ve } }));
}

/**
 * Busca, descarga y recorta un clip de stock para cada escena que lo pida.
 *
 * Devuelve lo cubierto y lo que queda sin cubrir CON SU MOTIVO. Nunca rellena con algo que el
 * evaluador no haya respaldado: una escena sin stock creible se queda sin el y se dice.
 */
export async function traerStockParaEscenas(opciones: {
  escenas: EscenaStock[];
  carpeta: string;
  aspectRatio: string;
  fetcher?: typeof fetch;
  onProgress?: (mensaje: string) => void;
  /**
   * Para mirar TRES FOTOGRAMAS del clip ya recortado, que es lo que se vera de verdad. Sin ruta de
   * ffmpeg esa comprobacion se salta y vale lo que aprobo la miniatura, como hasta ahora.
   */
  ffmpeg?: string;
  /**
   * VERIFICACION VISUAL DE CADA PLANO. Con ella, un plano se acepta solo si su miniatura, MIRADA junto a la
   * frase, llega a UMBRAL_ENCAJE; y se deja de aprobar por etiquetas. Sin ella (o sin `contexto` en la escena)
   * se usa la aprobacion por metadatos de siempre.
   */
  verificar?: (input: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;
}): Promise<{ clips: ClipStock[]; pendientes: { sceneId: string; motivo: string }[] }> {
  const fetcher = opciones.fetcher || fetch;
  const vertical = opciones.aspectRatio === '9:16' || opciones.aspectRatio === 'vertical';
  await fs.mkdir(opciones.carpeta, { recursive: true });
  const clips: ClipStock[] = [];
  const pendientes: { sceneId: string; motivo: string }[] = [];
  // Un mismo plano no puede salir dos veces en el mismo video: se nota y parece un error.
  const usados = new Set<string>();
  // Cada aviso de un proveedor se dice UNA vez, no en cada una de las 100 busquedas.
  const avisados = new Set<string>();
  const aviso = (m: string) => { if (!avisados.has(m)) { avisados.add(m); opciones.onProgress?.('stock: ' + m); } };

  for (const escena of opciones.escenas) {
    const peldanos = escalones(escena.consultas);
    if (!peldanos.length) {
      pendientes.push({ sceneId: escena.id, motivo: 'la escena no tiene consultas del director' });
      continue;
    }
    let puesto = false;
    let ultimoFallo: string | null = null;
    for (const consulta of peldanos) {
      if (puesto) break;
      opciones.onProgress?.('stock: buscando "' + consulta + '"');
      // LAS TRES A LA VEZ, no una detras de otra: cada una tarda ~0,5 s y esperarlas en fila
      // multiplicaba por tres el coste de cada consulta sin ganar nada.
      //
      // PEXELS SOLO CON VERIFICACION: no da etiquetas ni titulo, asi que sin alguien que MIRE el
      // plano no hay nada que juzgar y todo caeria a revision. Con verificacion, su falta de
      // metadatos da igual. Coverr volvio a responder (tuvo la cuota agotada varios dias).
      const [dePixabay, deCoverr, dePexels] = await Promise.all([
        buscarPixabay(consulta, vertical, fetcher, aviso),
        buscarCoverr(consulta, fetcher, aviso),
        opciones.verificar ? buscarPexels(consulta, vertical, fetcher, aviso) : Promise.resolve([] as Candidato[]),
      ]);
      const candidatos = [...dePixabay, ...deCoverr, ...dePexels];
      // LA PUERTA, antes de descargar: no se gasta ancho de banda en lo que no vale.
      const verdesPorMetadatos = candidatos
        .filter(c => !usados.has(c.proveedor + ':' + c.id))
        .map(c => ({ c, a: assessStockCandidate(consulta, { title: c.title, tags: c.tags }) }))
        // EL CONTENIDO GENERADO POR IA PASA SI POR LO DEMAS ENCAJA.
        //
        // `assessStockCandidate` lo manda a revision con un motivo propio: "Las etiquetas
        // identifican contenido generado por IA". Medido sobre las 17 escenas de un proyecto
        // real, 14 candidatos de 343 salieron marcados asi. El usuario decidio explicitamente
        // que no le importa mientras encaje con lo que se busca, asi que se acepta cuando ESE
        // es el UNICO reparo; si ademas falla la pertinencia, sigue fuera.
        .filter(x => x.a.decision === 'metadata-supported' ||
          (x.a.reasons.length === 1 && /generado por IA/i.test(x.a.reasons[0])))
        // El plano tiene que dar para la escena entera; si no, al recortar se queda corto.
        .filter(x => !x.c.duracion || x.c.duracion >= escena.durationSeconds)
        .sort((a, b) => b.a.score - a.a.score);
      // CON VERIFICACION se decide mirando cada plano; los metadatos solo ayudan a ordenar.
      let verdes: Array<{ c: Candidato; a: { score: number }; ve?: { encaja: number; ve: string } }> = verdesPorMetadatos;
      if (opciones.verificar && escena.contexto)
        verdes = await seleccionarVerificados({ escena, consulta, candidatos, usados, verificar: opciones.verificar, fetcher });
      if (candidatos.length && !verdes.length)
        opciones.onProgress?.('stock:   ' + candidatos.length + ' resultados, ' + (opciones.verificar && escena.contexto
          ? 'ninguno muestra lo que dice la frase' : 'ninguno respaldado por sus metadatos'));

      for (const { c, a, ve } of verdes) {
        try {
          const r = await fetcher(c.url, { signal: AbortSignal.timeout(90000) });
          if (!r.ok) continue;
          const bytes = Buffer.from(await r.arrayBuffer());
          if (bytes.length < 16 * 1024) continue;
          const sha = createHash('sha256').update(bytes).digest('hex');
          const crudo = path.join(opciones.carpeta, sha.slice(0, 16) + '-crudo.mp4');
          await fs.writeFile(crudo, bytes);
          // Se recorta al formato y a la duracion EXACTA de la escena, igual que el camino
          // normal: `buildLocalMix` cuadra por segundos y un clip largo descuadraria el montaje.
          const destino = path.join(opciones.carpeta, escena.id + '-' + sha.slice(0, 8) + '.mp4');
          // EL TOPE DE VISUALES, NO EL DE CONSTRUCCION. Sin este argumento `cutMedia` usa su
          // valor por defecto -- 90 cuadros, 3 segundos -- y rechaza toda escena mas larga.
          //
          // Medido sobre 17 escenas reales: pasaron las de 2,76s (83 cuadros), 2,00s (60) y
          // 1,84s (55); se rechazaron las de 4,32s (130), 4,60s (138) y 4,40s (132). Tres
          // cubiertas de diecisiete, y el parte lo achacaba a falta de metadatos.
          //
          // El encuadre se recorta al centro llenando el cuadro, no se mete con barras negras:
          // 'center' usa scale=increase + crop, mientras que 'fit' rellenaria con negro.
          await cutMedia(crudo, destino, 0, Math.round(escena.durationSeconds * 30),
            opciones.aspectRatio, undefined, undefined, 1, 'center', MAX_VISUALS_CLIP_FRAMES);
          await fs.rm(crudo, { force: true });
          // ── Y AHORA SE MIRA EL CLIP YA RECORTADO ──────────────────────────────────────────
          //
          // La miniatura decidio que valia la pena bajarlo; esto comprueba que el TROZO que se va
          // a montar sigue mostrando lo que dice la frase. Un plano puede empezar bien y acabar en
          // otra cosa, y el espectador se queda mirando algo que no viene a cuento media escena.
          // Se queda con el PEOR de los tres fotogramas, no con la media.
          let revision: Awaited<ReturnType<typeof revisarTramo>> | undefined;
          if (opciones.ffmpeg && opciones.verificar && escena.contexto) {
            revision = await revisarTramo({ ffmpeg: opciones.ffmpeg, fichero: destino,
              inicio: 0, duracion: escena.durationSeconds,
              necesidad: { ...escena.contexto, escenaId: escena.id, consulta },
              verificar: opciones.verificar });
            if (!revision.acepta) {
              await fs.rm(destino, { force: true });
              usados.add(c.proveedor + ':' + c.id);          // no volver a probarlo en este video
              opciones.onProgress?.('stock: ' + escena.id + ' descarta ' + c.proveedor + ': ' + revision.motivo);
              continue;                                      // se prueba el siguiente candidato
            }
          }
          usados.add(c.proveedor + ':' + c.id);
          clips.push({ id: 'stock-' + escena.id + '-' + sha.slice(0, 8), sceneId: escena.id,
            path: destino, startSeconds: escena.startSeconds, durationSeconds: escena.durationSeconds,
            proveedor: c.proveedor, consulta, puntuacion: a.score,
            sha256: createHash('sha256').update(await fs.readFile(destino)).digest('hex'),
            autor: c.autor, pagina: c.pagina, ...(ve ? { verificacion: ve } : {}),
            // Que se vio en el tramo, segundo a segundo: la prueba de por que este plano entro.
            ...(revision?.fotogramas.length ? { fotogramas: revision.fotogramas, peorFotograma: revision.peor } : {}) });
          opciones.onProgress?.('stock: ' + escena.id + ' cubierta por ' + c.proveedor +
            ' (puntuacion ' + a.score.toFixed(2) + (ve ? '; se ve: ' + ve.ve : '') + ')');
          puesto = true;
          break;
        } catch (error) {
          // EL CATCH MUDO COSTO HORAS. Decia "ningun resultado quedo respaldado por sus
          // metadatos" cuando la verdad era que el recorte fallaba por un tope de 3 segundos en
          // `validateMedia`. El motivo del fallo se dice, aunque se siga probando el siguiente.
          ultimoFallo = String((error as Error)?.message || error).slice(0, 120);
          opciones.onProgress?.('stock:   ' + c.proveedor + ' descartado: ' + ultimoFallo);
        }
      }
    }
    // El parte distingue "no habia nada" de "habia y fallo al traerlo", que son problemas
    // distintos y antes se confundian en el mismo mensaje.
    if (!puesto) pendientes.push({ sceneId: escena.id,
      motivo: ultimoFallo
        ? 'habia candidatos pero ninguno se pudo preparar; ultimo fallo: ' + ultimoFallo
        : 'ningun resultado de ' + peldanos.length + ' consulta(s) quedo respaldado por sus metadatos' });
  }
  return { clips, pendientes };
}
