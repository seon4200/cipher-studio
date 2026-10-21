// FASE 4 — BUSCAR FUERA LO QUE EL CATALOGO NO TIENE.
//
// Se activa SOLO cuando un hueco declarado de una plantilla se queda sin imagen local: Jev dijo
// "ninguna adecuada" o no habia candidatos. No sustituye al catalogo, lo completa.
//
// ── POR QUE ESTE FICHERO ES PEQUEÑO ─────────────────────────────────────────────────────────
//
// Casi todo lo caro ya existia y se reutiliza:
//   · `request` de build/request trae reintentos y limites
//   · el ENLAZADOR de demo.ts coloca la imagen en su hueco -- lo unico que cambia es de donde
//     sale el fichero
//   · el hueco ya declara `role` (QUE buscar) y `kind` (QUE FORMA sirve)
// Lo unico nuevo es traer el fichero y dejarlo donde el enlazador lo encuentre.
//
  // ── LOS HUECOS `cutout` ─────────────────────────────────────────────────────────────────────
  //
  // Antes NO se rellenaban: el catalogo son PNG RGBA y una foto de archivo es un rectangulo con
  // fondo. Se revirtio por decision del usuario ("no me importa que las imagenes que buscas en
  // internet tengan fondo"): dejarlos vacios mantenia en pantalla el personaje del preset, que es
  // peor que una foto con fondo. Quitar fondos sigue siendo otra herramienta y otra decision.

import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';

export interface HuecoFaltante {
  slot: string;
  role: string;
  kind: string;
  /** Consultas en ingles que el director ya produjo para la escena. */
  consultas: string[];
}

export interface ImagenExterna {
  slot: string;
  code: string;
  file: string;
  sha256: string;
  width: number;
  height: number;
  transparente: boolean;
  proveedor: string;
  idRemoto: string;
  consulta: string;
  pagina?: string;
  autor?: string;
  licencia?: string;
  /** `false` cuando no se sabe si se puede publicar; queda por escrito en el proyecto. */
  licenciaConocida?: boolean;
}

const PNG = '89504e470d0a1a0a';
const JPG = 'ffd8ff';

/** Cabecera de imagen: tipo, medidas y si trae canal alfa. No decodifica, solo lee. */
export function leerCabecera(buf: Buffer): { tipo: 'png' | 'jpeg' | null; width: number; height: number; alfa: boolean } {
  if (buf.subarray(0, 8).toString('hex') === PNG) {
    // IHDR: ancho 16-19, alto 20-23, tipo de color en el 25 (6 = RGBA, 4 = gris+alfa).
    return { tipo: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), alfa: buf[25] === 6 || buf[25] === 4 };
  }
  if (buf.subarray(0, 3).toString('hex') === JPG) {
    // Se recorren los segmentos hasta un SOF, que es donde viven las medidas.
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marca = buf[i + 1];
      if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc)
        return { tipo: 'jpeg', height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), alfa: false };
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return { tipo: 'jpeg', width: 0, height: 0, alfa: false };
  }
  return { tipo: null, width: 0, height: 0, alfa: false };
}

type Candidato = { proveedor: string; id: string; url: string; width: number; height: number;
  pagina?: string; autor?: string; licencia?: string; etiquetas?: string };

const vocablos = (v: string) => new Set(String(v).normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 3));

/**
 * ¿HABLA ESTE RESULTADO DE LO QUE SE PIDIO?
 *
 * HACE FALTA, Y LO DEMOSTRO UNA PRUEBA CON UNA PALABRA INVENTADA: a la consulta
 * "zzxqv nonexistent gibberish term" Pexels devolvio una foto perfectamente normal. Los
 * buscadores de stock NO dicen "no hay nada": caen a resultados genericos. Sin esta puerta, el
 * sistema rellenaria el hueco con una imagen que no tiene que ver y lo daria por cubierto --
 * que es peor que dejarlo vacio, porque el vacio al menos se ve y se puede arreglar.
 *
 * Se compara contra la descripcion que da el proveedor -- `alt` en Pexels, `tags` en Pixabay --
 * y basta UN termino compartido: no se busca precision, se busca descartar el relleno.
 */
function hablaDeLoPedido(c: Candidato, consulta: string): boolean {
  const descripcion = vocablos((c.etiquetas || '') + ' ' + (c.pagina || ''));
  if (!descripcion.size) return false;   // sin descripcion no hay forma de saberlo: no se acepta
  const pedido = [...vocablos(consulta)];
  if (!pedido.length) return false;
  // COINCIDENCIA POR RAIZ, no exacta: una foto etiquetada "study" responde a "studying", y
  // exigir la forma literal tiraria resultados buenos por una `-ing`.
  const casa = (p: string) => {
    for (const d of descripcion) if (d === p || d.startsWith(p) || p.startsWith(d)) return true;
    return false;
  };
  const aciertos = pedido.filter(casa).length;
  // LA MITAD DE LOS TERMINOS, NO UNO SUELTO. Con un solo token bastaba, y se colo esto:
  // a la consulta inventada "zzxqv nonexistent gibberish term", Pixabay devolvio una foto
  // etiquetada "pink casino day return, hepatica flower, THE TERM hell" -- coincidia `term` y
  // pasaba. Los buscadores de stock no dicen "no hay nada": caen a resultados genericos, y una
  // palabra comun del propio pedido basta para que parezca pertinente.
  return aciertos >= Math.ceil(pedido.length / 2);
}

/**
 * Pexels y Pixabay, con las MISMAS claves que ya usa el stock de video. Cero credenciales
 * nuevas: lo que cambia es el extremo -- /v1/search en vez de /videos/search.
 */
async function buscarEnProveedores(consulta: string, vertical: boolean,
  fetcher: typeof fetch = fetch): Promise<Candidato[]> {
  const salida: Candidato[] = [];
  const orientacion = vertical ? 'portrait' : 'landscape';

  if (process.env.PEXELS_API_KEY) {
    try {
      const r = await fetcher(`https://api.pexels.com/v1/search?query=${encodeURIComponent(consulta)}` +
        `&per_page=6&orientation=${orientacion}`, { headers: { Authorization: process.env.PEXELS_API_KEY } });
      if (r.ok) {
        const d: any = await r.json();
        for (const f of (d.photos || []).slice(0, 6)) {
          const url = f.src?.large2x || f.src?.large || f.src?.original;
          if (url) salida.push({ proveedor: 'pexels', id: String(f.id), url, width: f.width, height: f.height,
            pagina: f.url, autor: f.photographer, licencia: 'Pexels License', etiquetas: String(f.alt || '') });
        }
      }
    } catch { /* un proveedor caido no tumba la busqueda */ }
  }

  if (process.env.PIXABAY_API_KEY) {
    try {
      const r = await fetcher(`https://pixabay.com/api/?key=${encodeURIComponent(process.env.PIXABAY_API_KEY)}` +
        `&q=${encodeURIComponent(consulta)}&image_type=photo&orientation=${vertical ? 'vertical' : 'horizontal'}` +
        `&per_page=6&safesearch=true`);
      if (r.ok) {
        const d: any = await r.json();
        for (const h of (d.hits || []).slice(0, 6)) {
          const url = h.largeImageURL || h.webformatURL;
          if (url) salida.push({ proveedor: 'pixabay', id: String(h.id), url,
            width: h.imageWidth || 0, height: h.imageHeight || 0, pagina: h.pageURL,
            autor: h.user, licencia: 'Pixabay Content License', etiquetas: h.tags });
        }
      }
    } catch { /* idem */ }
  }
  return salida;
}

/** Descarga con tope y validacion de cabecera. El fichero se nombra por su hash: dedup gratis. */
export async function descargar(c: Pick<Candidato, 'proveedor' | 'id' | 'url'> & Partial<Candidato>, destino: string, fetcher: typeof fetch = fetch) {
  const r = await fetcher(c.url);
  if (!r.ok || !r.body) throw new Error('el proveedor no entregó la imagen (' + r.status + ')');
  const parcial = path.join(destino, 'descarga-' + createHash('sha1').update(c.proveedor + c.id).digest('hex') + '.part');
  let bytes = 0;
  const limite = new (require('node:stream').Transform)({
    transform(chunk: Buffer, _e: unknown, cb: (e?: Error | null, d?: Buffer) => void) {
      bytes += chunk.length;
      cb(bytes > 24 * 1024 * 1024 ? new Error('la imagen supera el límite de 24 MB') : null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(r.body as any), limite, createWriteStream(parcial));
  const buf = await fs.readFile(parcial);
  const cab = leerCabecera(buf);
  if (!cab.tipo) { await fs.rm(parcial, { force: true }); throw new Error('lo descargado no es PNG ni JPEG'); }
  const sha = createHash('sha256').update(buf).digest('hex');
  const file = path.join(destino, sha + (cab.tipo === 'png' ? '.png' : '.jpg'));
  await fs.rename(parcial, file).catch(async () => { await fs.rm(parcial, { force: true }); });
  return { file, sha, cab, bytes };
}

/**
 * Busca, descarga y prepara una imagen para CADA hueco faltante.
 *
 * Devuelve lo encontrado y lo que sigue pendiente CON SU MOTIVO. Nunca inventa: si no hay nada,
 * el hueco se queda vacio y se dice por que.
 */
export async function cubrirHuecosFuera(opciones: {
  faltantes: HuecoFaltante[];
  carpeta: string;
  vertical: boolean;
  /** Temas de respaldo del guion, para cuando las consultas de la escena no dan nada. */
  temasDeRespaldo?: string[];
  yaUsadas?: Set<string>;
  fetcher?: typeof fetch;
  onProgress?: (mensaje: string) => void;
}): Promise<{ cubiertos: ImagenExterna[]; pendientes: { slot: string; role: string; motivo: string }[] }> {
  const { faltantes, carpeta, vertical } = opciones;
  const fetcher = opciones.fetcher || fetch;
  const usadas = opciones.yaUsadas || new Set<string>();
  await fs.mkdir(carpeta, { recursive: true });
  const cubiertos: ImagenExterna[] = [];
  const pendientes: { slot: string; role: string; motivo: string }[] = [];

  for (const hueco of faltantes) {
    // LOS HUECOS `cutout` SI SE BUSCAN. Antes se saltaban aqui mismo -- "el stock entrega fotos con
    // fondo" --, y el hueco se quedaba con el personaje anime del preset. El usuario lo decidio
    // expresamente: "no me importa que las imagenes que buscas en internet tengan fondo". Esos
    // huecos declaran solo `contain`, asi que la foto cabe entera dentro del marco.
    // LA ESCALERA: primero las consultas de la escena; si fallan, los temas del guion. Sin este
    // segundo peldaño, una escena abstracta se queda sin nada aunque el tema general si tenga
    // imagenes.
    const peldanos = [...hueco.consultas.filter(Boolean), ...(opciones.temasDeRespaldo || [])];
    let puesto = false;
    for (const consulta of peldanos) {
      if (puesto) break;
      opciones.onProgress?.('buscando "' + consulta + '" para ' + hueco.role);
      const brutos = await buscarEnProveedores(consulta, vertical, fetcher);
      const candidatos = brutos
        .filter(c => !usadas.has(c.proveedor + ':' + c.id))
        // La puerta va ANTES de descargar: no se gasta ancho de banda en relleno.
        .filter(c => hablaDeLoPedido(c, consulta));
      if (brutos.length && !candidatos.length)
        opciones.onProgress?.('  ' + brutos.length + ' resultados, ninguno habla de "' + consulta + '"');
      for (const c of candidatos) {
        try {
          const { file, sha, cab } = await descargar(c, carpeta, fetcher);
          if (cab.width < 600 || cab.height < 600) { await fs.rm(file, { force: true }); continue; }
          usadas.add(c.proveedor + ':' + c.id);
          cubiertos.push({ slot: hueco.slot, code: 'externo-' + sha.slice(0, 12), file, sha256: sha,
            width: cab.width, height: cab.height, transparente: cab.alfa,
            proveedor: c.proveedor, idRemoto: c.id, consulta, pagina: c.pagina,
            autor: c.autor, licencia: c.licencia });
          puesto = true;
          break;
        } catch { /* se prueba el siguiente candidato */ }
      }
    }
    if (!puesto) pendientes.push({ slot: hueco.slot, role: hueco.role,
      motivo: peldanos.length
        ? 'ningún resultado de ' + peldanos.length + ' consulta(s) habla de lo pedido; no se rellena con genéricos'
        : 'la escena no tiene consultas de búsqueda guardadas' });
  }
  return { cubiertos, pendientes };
}
