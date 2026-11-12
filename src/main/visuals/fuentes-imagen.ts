import { createHash } from 'node:crypto';
import { clavesSerper, conClaveSerper } from '../claves-serper';
/**
 * LAS FUENTES DE IMAGEN, CON LO UNICO QUE IMPORTA PARA ELEGIR BIEN: QUE DICE CADA UNA DE SI MISMA.
 *
 * Hasta ahora Cipher buscaba solo en Pexels y Pixabay -- bancos de stock de estilo de vida -- y
 * ponia la primera imagen que pasara un filtro de palabras. Eso da "manos tecleando" para casi
 * todo, pero no "la depresion de Bodele vista desde satelite": un banco de stock no tiene eso.
 * MEDIDO con consultas reales de un guion sobre el polvo del Sahara, Wikimedia Commons devuelve
 * justo lo pedido -- la foto de Copernicus del penacho de polvo sobre el Atlantico, el mapa
 * rotulado de la depresion, las tormentas de polvo de la NASA -- con titulo, descripcion y
 * licencia. Sin clave.
 *
 * CADA FUENTE ES BUENA EN UNA COSA:
 *   wikimedia   lugares, personas, fenomenos, mapas, ciencia, historia -- lo ESPECIFICO y factual
 *   nasa        espacio, satelites, ciencia de la Tierra
 *   openverse   fotografia libre de uso general, con licencia
 *   pexels      fotografia de estilo de vida y conceptos comunes
 *   pixabay     idem
 *
 * Este fichero NO decide cual imagen vale: solo trae candidatas homogeneas. Quien decide es la
 * verificacion visual (`verificar-imagenes.ts`), que mira la imagen y la compara con la frase.
 */

export type FuenteImagen = 'wikimedia' | 'nasa' | 'openverse' | 'pexels' | 'pixabay' | 'web';

export interface CandidatoImagen {
  fuente: FuenteImagen;
  id: string;
  /** Lo que la fuente dice que es: titulo, descripcion, etiquetas. Es pista, no verdad. */
  titulo: string;
  descripcion: string;
  etiquetas: string;
  /** Version pequena (~500-650 px) para que la VEA el verificador. */
  miniatura: string;
  /** Version para usar en el video (grande, pero acotada). */
  url: string;
  /** Otras direcciones de la misma imagen, de mejor a peor, por si `miniatura` o `url` no existen. */
  alternativas?: string[];
  width: number;
  height: number;
  pagina?: string;
  autor?: string;
  licencia?: string;
  /**
   * `false` cuando NO se sabe si la imagen se puede publicar.
   *
   * Wikimedia, NASA, Pexels y Pixabay dicen su licencia; una imagen suelta de la web no. La
   * diferencia viaja hasta el clip para que quede por escrito de donde salio cada fotograma.
   */
  licenciaConocida: boolean;
  /** Posicion en los resultados de su fuente (0 = la mas pertinente segun ella). */
  posicion: number;
}

export interface OpcionesBusqueda {
  vertical?: boolean;
  fetcher?: typeof fetch;
  limite?: number;
  alProgreso?: (mensaje: string) => void;
  /** Plazo de cada fuente; ver `PLAZO_FUENTE_MS`. Las pruebas lo acortan para no esperar de verdad. */
  plazoMs?: number;
}

const UA = 'CipherStudio/1.0 (editor de video; busqueda de imagenes con licencia libre)';
const sinHtml = (s: unknown) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const recortar = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/**
 * `…/thumb/a/ab/F.jpg/1600px-F.jpg` -> la misma imagen a otro ancho. Solo para miniaturas de Wikimedia.
 *
 * WIKIMEDIA SOLO SIRVE MINIATURAS EN ANCHOS ESTANDAR (120, 250, 330, 500, 960, 1280, 1920, 3840): pedir
 * 640 devuelve HTTP 400. Se descubrio al ver que se perdian candidatas excelentes sin motivo aparente.
 */
/**
 * EL ANCHO DE LA MINIATURA QUE MIRA EL VERIFICADOR.
 *
 * Se pedian a 960 px, aunque este mismo fichero documenta la miniatura como "~500-650 px": 960 era
 * una contradiccion, no una decision. MEDIDO: a 960 px pesan de 71 a 365 KB cada una y bajar ocho
 * cuesta 2,3 s. Y pesan dos veces, porque la miniatura viaja TAMBIEN dentro de la llamada de vision,
 * que es el otro trozo grande del peldaño.
 *
 * 500 px es el ancho estandar de Wikimedia mas cercano a lo documentado. Para la pregunta que se le
 * hace al modelo -- "¿esta imagen muestra lo que dice la frase?" -- sobra: se juzga el sujeto y la
 * escena, no el detalle fino. Si alguna vez se ven fallos de verificacion por imagen pequeña, subir
 * al siguiente ancho estandar (960) y medirlo, en vez de ajustar a ojo.
 */
const ANCHO_MINIATURA = 500;
export function miniaturaWikimedia(url: string, ancho: number): string {
  return /\/thumb\//.test(url) ? url.replace(/\/\d+px-([^/]+)$/, `/${ancho}px-$1`) : url;
}

/**
 * PLAZO POR FUENTE: una lenta no puede frenar a las demas.
 *
 * Las fuentes se consultan EN PARALELO y se espera a todas, asi que cada peldaño cuesta lo que la
 * mas lenta. MEDIDO el 2026-10-20 desde el equipo de John, con consultas nuevas (sin cache):
 *
 *   openverse   9,5 s · 15,5 s · 26,7 s        wikimedia (las mismas)   1,9 s · 1,3 s · 0,9 s
 *
 * Sin plazo, un peldaño entero tardaba 28 s y la mayor parte era espera. Con 7 s, la fuente que no
 * llegue a tiempo simplemente no aporta candidatas: NO es un error, y el resto del peldaño sigue.
 * Quedarse sin una fuente lenta no baja la calidad -- quien decide es la verificacion visual, que
 * mira la imagen --, pero esperarla si cuesta minutos en cada video.
 */
const PLAZO_FUENTE_MS = 7_000;

async function pedirJson(fetcher: typeof fetch, url: string, cabeceras: Record<string, string> = {},
  plazoMs = PLAZO_FUENTE_MS): Promise<any | null> {
  try {
    const r = await fetcher(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...cabeceras },
      signal: AbortSignal.timeout(plazoMs) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// ── Wikimedia Commons ──────────────────────────────────────────────────────────────────────────
export async function buscarWikimedia(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6' +
    `&gsrlimit=${limite}&gsrsearch=${encodeURIComponent(consulta + ' filetype:bitmap')}` +
    '&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600';
  const d = await pedirJson(f, url, {}, o.plazoMs);
  const paginas: any[] = Object.values(d?.query?.pages || {});
  return paginas.sort((a, b) => (a.index ?? 99) - (b.index ?? 99)).flatMap((p: any, i: number): CandidatoImagen[] => {
    const ii = p.imageinfo?.[0];
    if (!ii?.thumburl || !/^image\/(jpeg|png|webp)$/.test(String(ii.mime))) return [];
    const em = ii.extmetadata || {};
    const titulo = sinHtml(em.ObjectName?.value) || String(p.title || '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '');
    return [{
      fuente: 'wikimedia', id: String(p.pageid), titulo, descripcion: recortar(sinHtml(em.ImageDescription?.value), 400),
      etiquetas: sinHtml(em.Categories?.value).replace(/\|/g, ', '), miniatura: miniaturaWikimedia(ii.thumburl, ANCHO_MINIATURA), url: ii.thumburl,
      width: Number(ii.thumbwidth || ii.width) || 0, height: Number(ii.thumbheight || ii.height) || 0,
      pagina: ii.descriptionshorturl || ii.descriptionurl, autor: sinHtml(em.Artist?.value) || undefined,
      licencia: sinHtml(em.LicenseShortName?.value) || undefined, licenciaConocida: true, posicion: i,
    }];
  });
}

// ── NASA ───────────────────────────────────────────────────────────────────────────────────────
export async function buscarNasa(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const d = await pedirJson(f, 'https://images-api.nasa.gov/search?media_type=image&q=' + encodeURIComponent(consulta), {}, o.plazoMs);
  const items: any[] = d?.collection?.items || [];
  return items.slice(0, limite).flatMap((it: any, i: number): CandidatoImagen[] => {
    const data = it.data?.[0]; const href: string | undefined = it.links?.[0]?.href;
    if (!data || !href) return [];
    // Los ficheros de la NASA siguen la convencion `~thumb`, `~medium`, `~large`.
    const con = (tam: string) => href.replace(/~(thumb|small|medium|large|orig)(\.\w+)$/, `~${tam}$2`);
    // No todas las imagenes tienen todas las variantes (algunas responden 403): se cae a las menores y, al final, a la que da la busqueda.
    const alternativas = [con('medium'), con('small'), href].filter((u, i, a) => a.indexOf(u) === i);
    return [{
      fuente: 'nasa', id: String(data.nasa_id), titulo: sinHtml(data.title), descripcion: recortar(sinHtml(data.description), 400),
      etiquetas: Array.isArray(data.keywords) ? data.keywords.join(', ') : '', miniatura: con('medium'), url: con('large'), alternativas,
      width: 0, height: 0, pagina: `https://images.nasa.gov/details/${encodeURIComponent(String(data.nasa_id))}`,
      autor: sinHtml(data.photographer || data.secondary_creator || data.center) || 'NASA', licencia: 'NASA (dominio público)', licenciaConocida: true, posicion: i,
    }];
  });
}

// ── Openverse ──────────────────────────────────────────────────────────────────────────────────
export async function buscarOpenverse(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const d = await pedirJson(f, 'https://api.openverse.org/v1/images/?page_size=' + limite + '&mature=false&q=' + encodeURIComponent(consulta), {}, o.plazoMs);
  return (d?.results || []).flatMap((r: any, i: number): CandidatoImagen[] => {
    if (!r?.url) return [];
    return [{ fuente: 'openverse', id: String(r.id), titulo: sinHtml(r.title), descripcion: '',
      etiquetas: (r.tags || []).map((t: any) => t?.name).filter(Boolean).join(', '), miniatura: r.thumbnail || r.url, url: r.url,
      width: Number(r.width) || 0, height: Number(r.height) || 0, pagina: r.foreign_landing_url, autor: r.creator || undefined,
      licencia: [r.license, r.license_version].filter(Boolean).join(' ').toUpperCase() || undefined, licenciaConocida: true, posicion: i }];
  });
}

// ── Pexels y Pixabay: las mismas claves que ya usa el stock de video ───────────────────────────
export async function buscarPexels(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  if (!process.env.PEXELS_API_KEY) return [];
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const d = await pedirJson(f, `https://api.pexels.com/v1/search?query=${encodeURIComponent(consulta)}&per_page=${limite}` +
    `&orientation=${o.vertical === false ? 'landscape' : 'portrait'}`, { Authorization: process.env.PEXELS_API_KEY }, o.plazoMs);
  return (d?.photos || []).flatMap((p: any, i: number): CandidatoImagen[] => {
    const url = p.src?.large2x || p.src?.large || p.src?.original; if (!url) return [];
    return [{ fuente: 'pexels', id: String(p.id), titulo: sinHtml(p.alt), descripcion: sinHtml(p.alt), etiquetas: '',
      // `medium` ronda el ancho documentado; `large` eran ~940 px, el mismo exceso que en Wikimedia.
      miniatura: p.src?.medium || p.src?.large || url, url, width: p.width, height: p.height, pagina: p.url, autor: p.photographer,
      licencia: 'Pexels License', licenciaConocida: true, posicion: i }];
  });
}

export async function buscarPixabay(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  if (!process.env.PIXABAY_API_KEY) return [];
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const d = await pedirJson(f, `https://pixabay.com/api/?key=${encodeURIComponent(process.env.PIXABAY_API_KEY)}&q=${encodeURIComponent(consulta)}` +
    `&image_type=photo&orientation=${o.vertical === false ? 'horizontal' : 'vertical'}&per_page=${limite}&safesearch=true`, {}, o.plazoMs);
  return (d?.hits || []).flatMap((h: any, i: number): CandidatoImagen[] => {
    const url = h.largeImageURL || h.webformatURL; if (!url) return [];
    return [{ fuente: 'pixabay', id: String(h.id), titulo: sinHtml(h.tags), descripcion: '', etiquetas: sinHtml(h.tags),
      miniatura: h.webformatURL || url, url, width: h.imageWidth || 0, height: h.imageHeight || 0, pagina: h.pageURL,
      autor: h.user, licencia: 'Pixabay Content License', licenciaConocida: true, posicion: i }];
  });
}

// ── La web abierta (Brave Search) ──────────────────────────────────────────────────────────────
/**
 * CUALQUIER IMAGEN DE INTERNET, Y DICIENDO QUE NO SE SABE SU LICENCIA.
 *
 * Las otras fuentes son archivos con licencia declarada, y por eso son las primeras. Pero no tienen
 * lo noticioso ni lo reciente: MEDIDO con el guion del primer hacker argentino, 23 busquedas
 * seguidas en Wikimedia, NASA, Pexels y Pixabay no pasaron de 6/10 y la pasada acabo con CERO
 * imagenes. La misma consulta en Brave devuelve en 0,6 s las fotos de Clarin y La Nacion del caso.
 *
 * LO QUE DEVUELVE NO TRAE LICENCIA. Son fotos de periodicos, blogs y agencias, casi todas con
 * derechos de autor. Por eso cada candidata sale con `licenciaConocida: false`, el dato viaja hasta
 * el clip y quien monta decide. Cipher NO decide eso por nadie, pero tampoco lo oculta.
 */
/**
 * QUIEN SIRVE LA WEB ABIERTA: SERPER SI HAY CLAVE, SI NO BRAVE.
 *
 * Es la MISMA fuente -- 'web' --, servida por uno o por otro, porque lo que cambia es el
 * proveedor, no el papel que cumple. Serper va primero cuando esta configurado porque cuesta
 * cinco veces menos: MEDIDO el 23-10-2026, Brave son 5 USD por 1.000 consultas y el pack pequeño
 * de Serper 1 USD por 1.000 (50.000 por 50 USD). Para los 1.800 videos al mes que John quiere,
 * eso es 369 USD contra 74.
 *
 * `CIPHER_BUSCADOR_WEB` manda sobre esto: 'brave' o 'serper', para comparar sin tocar codigo.
 */
function buscadorWebElegido(): 'serper' | 'brave' | null {
  const pedido = String(process.env.CIPHER_BUSCADOR_WEB || '').trim().toLowerCase();
  // Cualquiera de las claves de Serper vale (`SERPER_API_KEY`, `_2`, `_3`...: ver `claves-serper.ts`).
  const haySerper = clavesSerper().length > 0;
  if (pedido === 'serper') return haySerper ? 'serper' : null;
  if (pedido === 'brave') return process.env.BRAVE_API_KEY ? 'brave' : null;
  if (haySerper) return 'serper';
  return process.env.BRAVE_API_KEY ? 'brave' : null;
}

/**
 * SERPER: LAS IMAGENES DE GOOGLE, Y UN CREDITO DA DIEZ.
 *
 * MEDIDO contra la API real el 23-10-2026: pedir 10 resultados cuesta 1 credito y pedir de 11 a
 * 100 cuesta 2, asi que se piden SIEMPRE diez -- el maximo por credito -- y se recorta despues al
 * limite que pida quien llama. Pedir ocho costaria lo mismo que pedir diez y traeria dos menos.
 *
 * El ritmo no estorba: 25 peticiones por segundo, y una pasada hace 41 busquedas de cuatro en
 * cuatro. Tarda de 1,1 a 6 s por consulta, 2,4 s de media.
 *
 * LO QUE DEVUELVE NO TRAE LICENCIA, igual que Brave: son fotos de la web abierta. Sale con
 * `licenciaConocida: false` y el dato viaja hasta el clip. Serper SI trae `creator` y `credit`
 * cuando Google los conoce, y se aprovechan para la atribucion.
 */
/** `null` = Serper FALLO (sin creditos, clave mala, caido); `[]` = respondio sin resultados. */
async function buscarConSerper(consulta: string, o: OpcionesBusqueda): Promise<CandidatoImagen[] | null> {
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  // Con varias claves, la que se queda sin créditos se aparta y la MISMA búsqueda sale con la siguiente.
  const r = await conClaveSerper(clavesSerper(), clave => f('https://google.serper.dev/images', {
    method: 'POST',
    headers: { 'X-API-KEY': clave, 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: consulta, num: 10 }),
    signal: AbortSignal.timeout(o.plazoMs ?? 20_000),
  }), { avisar: m => o.alProgreso?.('  web: ' + m) });
  if (!r || !r.ok) return null;
  const d: any = await r.json().catch(() => null);
  return (d?.images || []).slice(0, limite).flatMap((x: any, i: number): CandidatoImagen[] => {
    const url = x?.imageUrl; const mini = x?.thumbnailUrl;
    if (typeof url !== 'string' || !/^https:\/\//.test(url)) return [];
    const autor = sinHtml(x.creator) || sinHtml(x.credit) || sinHtml(x.source);
    return [{
      // La identidad es la DIRECCION, no el puesto en los resultados: con el puesto dentro, la
      // misma foto hallada por otra consulta tenia otro id y salia repetida en el video.
      fuente: 'web', id: createHash('sha1').update(url).digest('hex').slice(0, 16),
      titulo: sinHtml(x.title), descripcion: '', etiquetas: sinHtml(x.source),
      // Si no hay miniatura se usa la grande: lo que no se puede mirar no se puede verificar.
      miniatura: typeof mini === 'string' ? mini : url, url,
      alternativas: typeof mini === 'string' ? [mini] : undefined,
      width: Number(x.imageWidth) || 0, height: Number(x.imageHeight) || 0,
      pagina: typeof x.link === 'string' ? x.link : undefined,
      autor: autor || undefined,
      licencia: undefined, licenciaConocida: false, posicion: i,
    }];
  });
}

// ── FUERA LOS BANCOS DE PAGO: SUS VISTAS PREVIAS LLEVAN MARCA DE AGUA ──────────────────────
//
// La web abierta devuelve tambien la vista previa de los bancos de pago, y esa vista previa es
// la imagen con la marca encima. MEDIDO el 04-11-2026 en tres videos reales: 14 de 73 fotos
// colocadas (el 19 %) venian de dreamstime, shutterstock, istockphoto, photos.com o vecteezy,
// entre ellas la estatua de Sun Tzu, que en el video final lleva «dreamstime» escrito en el
// centro, y el empresario de la escena de Jesús, con la tira del banco al pie. El verificador no
// lo ve como fallo porque la foto SI muestra lo que dice la frase.
//
// Se mira la pagina y la direccion de la imagen: el banco puede servirla desde otro dominio
// (`thumbs.dreamstime.com`, `ftcdn.net` de Adobe). La lista es de bancos cuya vista previa va
// marcada; los gratuitos (pexels, pixabay, unsplash, wikimedia) no estan.
const BANCOS_DE_PAGO = ['dreamstime.com', 'shutterstock.com', 'istockphoto.com', 'gettyimages.com',
  'gettyimages.es', 'gettyimages.co.uk', 'alamy.com', 'alamy.es', 'depositphotos.com', '123rf.com',
  'stock.adobe.com', 'ftcdn.net', 'bigstockphoto.com', 'canstockphoto.com', 'agefotostock.com',
  'superstock.com', 'pond5.com', 'vectorstock.com', 'vecteezy.com', 'photos.com', 'stockfresh.com',
  'colourbox.com', 'mostphotos.com', 'panthermedia.net', 'masterfile.com'];

export function esBancoDePago(direccion: string | undefined): boolean {
  if (!direccion) return false;
  let host = '';
  try { host = new URL(direccion).hostname.toLowerCase(); } catch { return false; }
  return BANCOS_DE_PAGO.some(d => host === d || host.endsWith('.' + d));
}

export async function buscarWeb(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  const todos = await buscarWebSinFiltro(consulta, o);
  const limpios = todos.filter(c => !esBancoDePago(c.pagina) && !esBancoDePago(c.url) &&
    !(c.alternativas || []).some(esBancoDePago));
  if (limpios.length < todos.length)
    o.alProgreso?.(`  web: ${todos.length - limpios.length} de ${todos.length} eran de bancos de pago (marca de agua) y no se miran`);
  return limpios;
}

async function buscarWebSinFiltro(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  const cual = buscadorWebElegido();
  if (!cual) return [];
  if (cual === 'serper') {
    // SI SERPER FALLA, BRAVE. MEDIDO el 05-11-2026: Serper se quedo en -4 creditos y la web abierta
    // devolvia vacio en silencio, en el montaje y en Tendencias. Solo entra cuando Serper FALLA (no
    // cuando responde sin resultados) y si no se pidio Serper a proposito con CIPHER_BUSCADOR_WEB.
    const r = await buscarConSerper(consulta, o);
    if (r) return r;
    const forzado = String(process.env.CIPHER_BUSCADOR_WEB || '').trim().toLowerCase() === 'serper';
    if (forzado || !process.env.BRAVE_API_KEY) return [];
    o.alProgreso?.('  web: Serper no respondió (¿sin créditos?); se busca con Brave');
  }
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const d = await pedirJson(f, 'https://api.search.brave.com/res/v1/images/search?safesearch=strict' +
    `&count=${limite}&q=${encodeURIComponent(consulta)}`,
    { 'X-Subscription-Token': String(process.env.BRAVE_API_KEY) }, o.plazoMs);
  return (d?.results || []).flatMap((r: any, i: number): CandidatoImagen[] => {
    const url = r?.properties?.url; const mini = r?.thumbnail?.src;
    if (typeof url !== 'string' || !/^https:\/\//.test(url)) return [];
    return [{
      // LA IDENTIDAD ES LA DIRECCION DE LA IMAGEN, no su puesto en los resultados. Con el puesto
      // dentro, la MISMA foto encontrada por otra consulta tenia otro id y el control de repetidas
      // la dejaba pasar: es como salian ocho veces la misma imagen en un video.
      fuente: 'web', id: createHash('sha1').update(url).digest('hex').slice(0, 16),
      titulo: sinHtml(r.title), descripcion: '', etiquetas: sinHtml(r.source),
      // Si no hay miniatura se usa la grande: lo que no se puede mirar no se puede verificar.
      miniatura: typeof mini === 'string' ? mini : url, url, alternativas: typeof mini === 'string' ? [mini] : undefined,
      width: Number(r.properties?.width) || 0, height: Number(r.properties?.height) || 0,
      pagina: typeof r.url === 'string' ? r.url : undefined, autor: sinHtml(r.source) || undefined,
      licencia: undefined, licenciaConocida: false, posicion: i,
    }];
  });
}

const BUSCADORES: Record<FuenteImagen, (c: string, o?: OpcionesBusqueda) => Promise<CandidatoImagen[]>> = {
  wikimedia: buscarWikimedia, nasa: buscarNasa, openverse: buscarOpenverse, pexels: buscarPexels,
  pixabay: buscarPixabay, web: buscarWeb,
};

/** Todas las fuentes pedidas, en paralelo. Una que falle no tumba a las demas. */
export async function buscarEnFuentes(consulta: string, fuentes: FuenteImagen[], o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  const grupos = await Promise.all(fuentes.map(async f => {
    try { return await BUSCADORES[f](consulta, o); }
    catch (e) { o.alProgreso?.(`  ${f} no respondió (${String((e as Error).message).slice(0, 60)})`); return []; }
  }));
  return grupos.flat();
}

/**
 * QUE FUENTES PROBAR, EN QUE ORDEN, SEGUN LO QUE SE BUSCA.
 *
 * Lo especifico y factual -- un lugar, una persona, un fenomeno, un mapa -- esta en Wikimedia y en
 * la NASA; el stock de estilo de vida casi nunca lo tiene. Lo comun y conceptual esta en los
 * bancos. Se empieza por donde es mas probable acertar, pero SIEMPRE se mira el resultado.
 *
 * ── OPENVERSE NO ENTRA POR DEFECTO ─────────────────────────────────────────────────────────────
 *
 * Costaba de 10 a 27 s por consulta (ver `PLAZO_FUENTE_MS`) y aportaba casi nada: 1 de 18 imagenes
 * colocadas en el video del Sahara y 1 de 9 en `prueba-dia-20`. Pagar 15 s en CADA peldaño -- los
 * fallidos tambien -- por esa proporcion no sale a cuenta. Su buscador se conserva entero y
 * `CIPHER_IMAGENES_OPENVERSE=1` lo vuelve a activar, por si mejora o hace falta medirlo de nuevo.
 */
export function fuentesPara(tipo: 'especifico' | 'general'): FuenteImagen[] {
  const base: FuenteImagen[] = tipo === 'especifico'
    ? ['wikimedia', 'nasa', 'pexels', 'pixabay']
    : ['pexels', 'pixabay', 'wikimedia'];
  // La web abierta va DESPUES de los archivos con licencia, no en su lugar: si Wikimedia tiene la
  // foto, se prefiere la que se puede publicar sin dudas. Entra si hay clave de CUALQUIERA de los
  // dos buscadores (ver `buscadorWebElegido`).
  if (buscadorWebElegido()) base.push('web');
  return process.env.CIPHER_IMAGENES_OPENVERSE === '1' ? [...base, 'openverse'] : base;
}
