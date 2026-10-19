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

export type FuenteImagen = 'wikimedia' | 'nasa' | 'openverse' | 'pexels' | 'pixabay';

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
  /** Posicion en los resultados de su fuente (0 = la mas pertinente segun ella). */
  posicion: number;
}

export interface OpcionesBusqueda {
  vertical?: boolean;
  fetcher?: typeof fetch;
  limite?: number;
  alProgreso?: (mensaje: string) => void;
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
export function miniaturaWikimedia(url: string, ancho: number): string {
  return /\/thumb\//.test(url) ? url.replace(/\/\d+px-([^/]+)$/, `/${ancho}px-$1`) : url;
}

async function pedirJson(fetcher: typeof fetch, url: string, cabeceras: Record<string, string> = {}): Promise<any | null> {
  try {
    const r = await fetcher(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...cabeceras } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// ── Wikimedia Commons ──────────────────────────────────────────────────────────────────────────
export async function buscarWikimedia(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6' +
    `&gsrlimit=${limite}&gsrsearch=${encodeURIComponent(consulta + ' filetype:bitmap')}` +
    '&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600';
  const d = await pedirJson(f, url);
  const paginas: any[] = Object.values(d?.query?.pages || {});
  return paginas.sort((a, b) => (a.index ?? 99) - (b.index ?? 99)).flatMap((p: any, i: number): CandidatoImagen[] => {
    const ii = p.imageinfo?.[0];
    if (!ii?.thumburl || !/^image\/(jpeg|png|webp)$/.test(String(ii.mime))) return [];
    const em = ii.extmetadata || {};
    const titulo = sinHtml(em.ObjectName?.value) || String(p.title || '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '');
    return [{
      fuente: 'wikimedia', id: String(p.pageid), titulo, descripcion: recortar(sinHtml(em.ImageDescription?.value), 400),
      etiquetas: sinHtml(em.Categories?.value).replace(/\|/g, ', '), miniatura: miniaturaWikimedia(ii.thumburl, 960), url: ii.thumburl,
      width: Number(ii.thumbwidth || ii.width) || 0, height: Number(ii.thumbheight || ii.height) || 0,
      pagina: ii.descriptionshorturl || ii.descriptionurl, autor: sinHtml(em.Artist?.value) || undefined,
      licencia: sinHtml(em.LicenseShortName?.value) || undefined, posicion: i,
    }];
  });
}

// ── NASA ───────────────────────────────────────────────────────────────────────────────────────
export async function buscarNasa(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const d = await pedirJson(f, 'https://images-api.nasa.gov/search?media_type=image&q=' + encodeURIComponent(consulta));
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
      autor: sinHtml(data.photographer || data.secondary_creator || data.center) || 'NASA', licencia: 'NASA (dominio público)', posicion: i,
    }];
  });
}

// ── Openverse ──────────────────────────────────────────────────────────────────────────────────
export async function buscarOpenverse(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const d = await pedirJson(f, 'https://api.openverse.org/v1/images/?page_size=' + limite + '&mature=false&q=' + encodeURIComponent(consulta));
  return (d?.results || []).flatMap((r: any, i: number): CandidatoImagen[] => {
    if (!r?.url) return [];
    return [{ fuente: 'openverse', id: String(r.id), titulo: sinHtml(r.title), descripcion: '',
      etiquetas: (r.tags || []).map((t: any) => t?.name).filter(Boolean).join(', '), miniatura: r.thumbnail || r.url, url: r.url,
      width: Number(r.width) || 0, height: Number(r.height) || 0, pagina: r.foreign_landing_url, autor: r.creator || undefined,
      licencia: [r.license, r.license_version].filter(Boolean).join(' ').toUpperCase() || undefined, posicion: i }];
  });
}

// ── Pexels y Pixabay: las mismas claves que ya usa el stock de video ───────────────────────────
export async function buscarPexels(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  if (!process.env.PEXELS_API_KEY) return [];
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const d = await pedirJson(f, `https://api.pexels.com/v1/search?query=${encodeURIComponent(consulta)}&per_page=${limite}` +
    `&orientation=${o.vertical === false ? 'landscape' : 'portrait'}`, { Authorization: process.env.PEXELS_API_KEY });
  return (d?.photos || []).flatMap((p: any, i: number): CandidatoImagen[] => {
    const url = p.src?.large2x || p.src?.large || p.src?.original; if (!url) return [];
    return [{ fuente: 'pexels', id: String(p.id), titulo: sinHtml(p.alt), descripcion: sinHtml(p.alt), etiquetas: '',
      miniatura: p.src?.large || url, url, width: p.width, height: p.height, pagina: p.url, autor: p.photographer,
      licencia: 'Pexels License', posicion: i }];
  });
}

export async function buscarPixabay(consulta: string, o: OpcionesBusqueda = {}): Promise<CandidatoImagen[]> {
  if (!process.env.PIXABAY_API_KEY) return [];
  const f = o.fetcher || fetch; const limite = o.limite ?? 8;
  const d = await pedirJson(f, `https://pixabay.com/api/?key=${encodeURIComponent(process.env.PIXABAY_API_KEY)}&q=${encodeURIComponent(consulta)}` +
    `&image_type=photo&orientation=${o.vertical === false ? 'horizontal' : 'vertical'}&per_page=${limite}&safesearch=true`);
  return (d?.hits || []).flatMap((h: any, i: number): CandidatoImagen[] => {
    const url = h.largeImageURL || h.webformatURL; if (!url) return [];
    return [{ fuente: 'pixabay', id: String(h.id), titulo: sinHtml(h.tags), descripcion: '', etiquetas: sinHtml(h.tags),
      miniatura: h.webformatURL || url, url, width: h.imageWidth || 0, height: h.imageHeight || 0, pagina: h.pageURL,
      autor: h.user, licencia: 'Pixabay Content License', posicion: i }];
  });
}

const BUSCADORES: Record<FuenteImagen, (c: string, o?: OpcionesBusqueda) => Promise<CandidatoImagen[]>> = {
  wikimedia: buscarWikimedia, nasa: buscarNasa, openverse: buscarOpenverse, pexels: buscarPexels, pixabay: buscarPixabay,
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
 */
export function fuentesPara(tipo: 'especifico' | 'general'): FuenteImagen[] {
  return tipo === 'especifico' ? ['wikimedia', 'nasa', 'openverse', 'pexels', 'pixabay']
    : ['pexels', 'pixabay', 'wikimedia', 'openverse'];
}
