import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { deflateSync } from 'node:zlib';
import { buscarEnFuentes, type CandidatoImagen, type FuenteImagen } from './fuentes-imagen';
import { descargar, type ImagenExterna } from './buscar-externo';
import { resolverImagen, type Dependencias, type ResultadoImagen } from './resolver-imagenes';
import {
  UMBRAL_ENCAJE, type NecesidadVisual, type VerificacionImagenesInput, type VerificacionImagenesResult,
} from '../../shared/image-verification';
import type { ImageSearchPlan } from '../../shared/director';

/**
 * LO QUE ENTRE EL RESOLUTOR Y EL ORQUESTADOR: de los huecos de UNA escena a imagenes verificadas.
 *
 * El resolutor (`resolver-imagenes.ts`) decide QUE imagen vale para UNA necesidad y no sabe nada de
 * plantillas ni de la red. Aqui se le conecta con lo real: la red, las miniaturas, la descarga, y
 * el reparto de una escena entre sus huecos. Tambien se verifica una imagen del CATALOGO local:
 * un busto con una bombilla paso por "la selva crece sobre un suelo pobre" porque nadie la miro.
 */

const UA = 'CipherStudio/1.0 (editor de video; busqueda de imagenes con licencia libre)';
const MAX_MINIATURA = 1_800_000;

/** Un error que NO se puede disfrazar de "escena sin imagen": sin verificar, no se sigue colocando a ciegas. */
export class VerificacionNoDisponible extends Error {
  readonly fatalVerificacion = true;
  constructor(readonly causa: string, mensaje: string) { super(mensaje); }
}

/** Los codigos de SIWC que significan "esto no va a funcionar si se repite": se para la pasada. */
const FATALES = new Set(['IMAGE_UNSUPPORTED', 'USAGE_LIMIT', 'SESSION_EXPIRED', 'AUTH_FAILED', 'DISCONNECTED', 'MODEL_UNAVAILABLE', 'ACCOUNT_MODEL', 'PERMISSION_REQUIRED']);

/** Envuelve el verificador: un fallo pasajero se reintenta una vez; uno fatal para la pasada con su motivo. */
export function verificadorSeguro(verificar: (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>) {
  return async (input: VerificacionImagenesInput): Promise<VerificacionImagenesResult> => {
    for (let intento = 0; ; intento++) {
      try { return await verificar(input); }
      catch (e: any) {
        const codigo = String(e?.code || '');
        if (FATALES.has(codigo)) throw new VerificacionNoDisponible(codigo, mensajeFatal(codigo, String(e?.message || e)));
        // Respuesta mal formada o caida de red: una segunda oportunidad, y despues se rinde.
        if (intento >= 1) throw new VerificacionNoDisponible(codigo || 'DESCONOCIDO',
          'La verificación visual de imágenes falló dos veces seguidas: ' + String(e?.message || e));
      }
    }
  };
}
// Los mensajes hablan DEL VERIFICADOR, no de ChatGPT: desde el 22-10-2026 verifican tambien
// Gemini y DeepSeek, y culpar siempre a ChatGPT mandaba a mirar donde no era.
const mensajeFatal = (codigo: string, detalle: string) => codigo === 'IMAGE_UNSUPPORTED'
  ? 'El verificador elegido no acepta imágenes, y sin mirarlas Cipher no puede asegurar que concuerden con lo que se dice. Elige un modelo con visión.'
  : codigo === 'USAGE_LIMIT' ? 'El verificador de imágenes alcanzó su límite de uso. La pasada se detuvo para no colocar imágenes sin comprobar.'
  : 'La verificación visual de imágenes no está disponible (' + codigo + '): ' + detalle;

// ── LA PRUEBA INICIAL: ¿el modelo sabe MIRAR? ───────────────────────────────────────────────────
//
// No se ha podido probar la verificacion contra el modelo real hasta que corre dentro de Cipher, asi
// que antes de la primera escena se le ensena un cuadrado rojo y uno azul y se le pide que diga cual es
// "una superficie roja". Si no distingue -- el modelo no acepta imagenes, contesta mal, o la respuesta no
// cumple el contrato --, se para en tres segundos con un motivo claro, no a mitad de un video de media hora.

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** Un PNG liso de un color, como data URL, sin dependencias. */
export function pngSolido(r: number, g: number, b: number, lado = 64): string {
  const trozo = (tipo: string, datos: Buffer) => {
    const cuerpo = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
    const largo = Buffer.alloc(4); largo.writeUInt32BE(datos.length);
    const suma = Buffer.alloc(4); suma.writeUInt32BE(crc32(cuerpo));
    return Buffer.concat([largo, cuerpo, suma]);
  };
  const cab = Buffer.alloc(13); cab.writeUInt32BE(lado, 0); cab.writeUInt32BE(lado, 4); cab[8] = 8; cab[9] = 2;      // 8 bits, RGB
  const fila = Buffer.alloc(1 + lado * 3); for (let x = 0; x < lado; x++) { fila[1 + x * 3] = r; fila[2 + x * 3] = g; fila[3 + x * 3] = b; }
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo('IHDR', cab),
    trozo('IDAT', deflateSync(Buffer.concat(Array.from({ length: lado }, () => fila)))), trozo('IEND', Buffer.alloc(0))]);
  return 'data:image/png;base64,' + png.toString('base64');
}

export async function comprobarVerificacion(verificar: (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>): Promise<void> {
  const r = await verificadorSeguro(verificar)({
    necesidad: { escenaId: 'prueba-inicial', frase: 'Una superficie completamente roja.', contextoAntes: [], contextoDespues: [],
      intencion: 'Mostrar un cuadrado rojo liso', relacion: 'literal', consulta: 'plain red square',
      debeMostrar: 'Un cuadrado completamente rojo, sin nada más.' },
    candidatas: [{ id: 'c1', titulo: 'imagen 1', descripcion: '', fuente: 'prueba', dataUrl: pngSolido(220, 30, 30) },
      { id: 'c2', titulo: 'imagen 2', descripcion: '', fuente: 'prueba', dataUrl: pngSolido(30, 60, 220) }],
  });
  const rojo = r.veredictos.find(v => v.id === 'c1')?.encaja ?? -1;
  const azul = r.veredictos.find(v => v.id === 'c2')?.encaja ?? -1;
  // ── LO QUE ESTA PRUEBA COMPRUEBA ES QUE EL MODELO DISTINGUE, NO COMO PUNTUA ────────────────
  //
  // Pedia que el rojo llegara al umbral de produccion (8). Eso era calibrarla contra UN modelo:
  // MEDIDO, Gemini da 7 al rojo y 3 al azul, de forma constante, y aun asi VE perfectamente -- lo
  // describe como "un cuadrado liso de color rojo uniforme" y al azul le pone "el color es
  // completamente azul en vez de rojo". Con imagenes REALES ese mismo modelo da 10 a la foto
  // correcta. Un cuadrado de 64 px no es una fotografia, y un modelo prudente le baja la nota con
  // razon; exigir 8 ahi habria bloqueado TODAS las pasadas con Gemini por un defecto de la prueba.
  //
  // Lo que de verdad hay que descartar es un modelo que no mira: ese puntua igual las dos, o al
  // azar. Por eso se exige SEPARACION clara entre la correcta y la equivocada, mas un suelo para
  // que un "2 contra 1" no cuente como distinguir. El umbral de produccion no se toca.
  const SEPARACION = 4, SUELO = 6;
  if (rojo < SUELO || azul >= UMBRAL_ENCAJE || rojo - azul < SEPARACION)
    throw new VerificacionNoDisponible('PRUEBA_INICIAL', `La prueba inicial de verificación visual falló (el cuadrado rojo sacó ${rojo}/10 y el azul ${azul}/10). ` +
      'El modelo no distingue lo que se le muestra, así que no se colocará ninguna imagen sin comprobar. Prueba con otro modelo con visión.');
}

// ── Dependencias reales ────────────────────────────────────────────────────────────────────────

export const bajarMiniatura = (c: CandidatoImagen, fetcher: typeof fetch = fetch): Promise<string | null> =>
  bajarDataUrl([c.miniatura, ...(c.alternativas || []), c.url], fetcher);

/** La primera direccion que responda con una imagen razonable, como `data:image/...;base64,...`. */
export async function bajarDataUrl(direcciones: readonly (string | undefined)[], fetcher: typeof fetch = fetch): Promise<string | null> {
  for (const url of [...new Set(direcciones.filter((x): x is string => !!x))]) {
    try {
      let r = await fetcher(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25_000) });
      // Wikimedia responde 429/503 cuando se le piden varias seguidas: una espera corta y un segundo intento.
      if (r.status === 429 || r.status === 503) {
        await new Promise(res => setTimeout(res, 900));
        r = await fetcher(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25_000) });
      }
      if (!r.ok) continue;
      const tipo = /^image\/(jpeg|png|webp)/.exec(r.headers.get('content-type') || '');
      if (!tipo) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 800 || buf.length > MAX_MINIATURA) continue;
      return `data:${tipo[0]};base64,${buf.toString('base64')}`;
    } catch { /* se prueba la siguiente direccion */ }
  }
  return null;
}

/**
 * Miniatura de un fichero LOCAL (el catalogo son PNG con transparencia, a veces de varios MB). Se
 * compone sobre un gris neutro para que lo que se ve sea lo que veria el espectador y no un fondo negro.
 */
export async function miniaturaLocal(file: string, ffmpeg: string): Promise<string | null> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-mini-'));
  const out = path.join(dir, 'mini.jpg');
  try {
    await new Promise<void>((resolve, reject) => execFile(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0xc8c8c8:s=640x640', '-i', file,
      '-filter_complex', '[1:v]scale=600:600:force_original_aspect_ratio=decrease[a];[0:v][a]overlay=(W-w)/2:(H-h)/2',
      '-frames:v', '1', '-q:v', '4', out], { windowsHide: true, timeout: 30_000 }, e => e ? reject(e) : resolve()));
    const buf = await fs.readFile(out);
    return buf.length > MAX_MINIATURA ? null : 'data:image/jpeg;base64,' + buf.toString('base64');
  } catch { return null; }
  finally { await fs.rm(dir, { recursive: true, force: true }); }
}

export function dependenciasProduccion(o: {
  carpeta: string; vertical: boolean; yaUsadas: Set<string>;
  verificar: (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;
  alProgreso?: (m: string) => void; fetcher?: typeof fetch;
}): Dependencias {
  const f = o.fetcher || fetch;
  return {
    yaUsadas: o.yaUsadas, alProgreso: o.alProgreso,
    buscar: (consulta: string, fuentes: FuenteImagen[], op) => buscarEnFuentes(consulta, fuentes, { ...op, fetcher: f }),
    bajarMiniatura: c => bajarMiniatura(c, f),
    verificar: verificadorSeguro(o.verificar),
    descargar: async c => {
      await fs.mkdir(o.carpeta, { recursive: true });
      // La grande primero; si no existe, las alternativas de la misma imagen (de mejor a peor).
      let ultimo: unknown;
      for (const url of [...new Set([c.url, ...(c.alternativas || [])])]) {
        try {
          const r = await descargar({ proveedor: c.fuente, id: c.id, url, width: c.width, height: c.height }, o.carpeta, f);
          return { file: r.file, sha: r.sha, width: r.cab.width, height: r.cab.height, transparente: r.cab.alfa };
        } catch (e) { ultimo = e; }
      }
      throw ultimo;
    },
  };
}

// ── Una escena: sus huecos ─────────────────────────────────────────────────────────────────────

export interface EscenaParaImagenes {
  id: string; frase: string; contextoAntes: string[]; contextoDespues: string[];
  intencion: string; relacion: 'literal' | 'metaphorical';
  /** Lo esencial que debe verse (1-3); el hueco i se verifica contra el elemento i. */
  elementos: string[];
  imageSearch?: ImageSearchPlan;
  /** Las de siempre: se usan SOLO si el director no mando `imageSearch`. */
  searchQueries: string[];
}
export interface HuecoPorCubrir { slot: string; role: string; kind: string }
export interface DetalleHueco { slot: string; role: string; resultado: ResultadoImagen }

/** De la escena y el hueco, lo que se le pide ver al verificador. */
export function necesidadDeHueco(e: EscenaParaImagenes, indice: number): Omit<NecesidadVisual, 'consulta'> {
  return { escenaId: e.id, frase: e.frase, contextoAntes: e.contextoAntes, contextoDespues: e.contextoDespues, intencion: e.intencion, relacion: e.relacion,
    debeMostrar: (e.elementos[indice] || e.imageSearch?.mustShow || '').trim() || undefined };
}

/**
 * LAS IMAGENES DE UNA ESCENA, RESUELTAS ANTES DE SABER QUE PLANTILLA LAS USARA.
 *
 * La busqueda NO depende de la plantilla: `necesidadDeHueco` solo mira la frase, el contexto y el
 * elemento esencial numero i. El `slot` y el `role` sirven para COLOCAR la imagen, no para
 * encontrarla. Por eso se puede buscar mientras Jev todavia no ha elegido estructura, que es lo
 * que permite hacerlo en paralelo entre escenas.
 *
 * MEDIDO en una pasada real de 37 escenas: las 18 escenas de foto declaran 2 elementos esenciales
 * cada una y los huecos reales fueron 1,8 de media (7 escenas con 1, 6 con 2, 3 con 3). Resolver
 * DOS por escena cubre el 89% de los huecos; lo que falte se busca despues, como hasta ahora.
 */
export async function resolverImagenesDeEscena(o: {
  escena: EscenaParaImagenes; cuantas: number; deps: Dependencias; vertical: boolean;
}): Promise<ResultadoImagen[]> {
  const consultas = o.escena.imageSearch?.queries?.length ? [...o.escena.imageSearch.queries] : o.escena.searchQueries;
  const salida: ResultadoImagen[] = [];
  // EN SERIE DENTRO DE LA ESCENA, en paralelo ENTRE escenas: la segunda imagen de una escena tiene
  // que ver lo que ya se llevo la primera, o las dos acaban siendo la misma foto.
  for (let i = 0; i < o.cuantas; i++)
    salida.push(await resolverImagen({ necesidad: necesidadDeHueco(o.escena, i), consultas, vertical: o.vertical }, o.deps));
  return salida;
}

export async function cubrirHuecosVerificados(o: {
  escena: EscenaParaImagenes; huecos: HuecoPorCubrir[]; deps: Dependencias; vertical: boolean;
  /** Lo ya resuelto por `resolverImagenesDeEscena`; el hueco i usa la previa i y no se vuelve a buscar. */
  previas?: readonly ResultadoImagen[];
}): Promise<{ cubiertos: ImagenExterna[]; pendientes: { slot: string; role: string; motivo: string }[]; detalle: DetalleHueco[] }> {
  const cubiertos: ImagenExterna[] = [];
  const pendientes: { slot: string; role: string; motivo: string }[] = [];
  const detalle: DetalleHueco[] = [];
  // Las consultas precisas del director; si no las mando (plan antiguo), las de siempre.
  const consultas = o.escena.imageSearch?.queries?.length ? [...o.escena.imageSearch.queries] : o.escena.searchQueries;
  for (const [i, hueco] of o.huecos.entries()) {
    const resultado = o.previas?.[i]
      ?? await resolverImagen({ necesidad: necesidadDeHueco(o.escena, i), consultas, vertical: o.vertical }, o.deps);
    detalle.push({ slot: hueco.slot, role: hueco.role, resultado });
    const g = resultado.elegida;
    if (!g) { pendientes.push({ slot: hueco.slot, role: hueco.role, motivo: resultado.motivo || 'sin imagen que concuerde' }); continue; }
    cubiertos.push({ slot: hueco.slot, code: 'externo-' + g.sha256.slice(0, 12), file: g.file, sha256: g.sha256, width: g.width, height: g.height,
      transparente: g.transparente, proveedor: g.fuente, idRemoto: g.id, consulta: g.consulta, pagina: g.pagina, autor: g.autor, licencia: g.licencia,
      licenciaConocida: g.licenciaConocida });
  }
  return { cubiertos, pendientes, detalle };
}

/**
 * LAS IMAGENES QUE SI SE CONSIGUIERON, en el orden de los huecos de la plantilla, listas para
 * repartirlas en otra. Un hueco cuenta si recibio una imagen del catalogo (por codigo) o una de internet
 * (por fichero); los vacios no cuentan, y la lista queda compacta.
 */
export function ordenarObtenidas(huecos: readonly { path?: unknown }[], colocadas: readonly { slot: unknown }[],
  imagenesCatalogo: readonly (string | null)[], externas: readonly { slot: unknown; file: unknown }[]): { codigo?: string; archivo?: string }[] {
  const puestos = new Set(colocadas.map(c => String(c.slot)));
  const salida: { codigo?: string; archivo?: string }[] = [];
  huecos.forEach((h, i) => {
    const slot = String(h.path || '');
    const ext = externas.find(e => String(e.slot) === slot);
    if (ext && puestos.has(slot)) salida.push({ archivo: String(ext.file) });
    else if (imagenesCatalogo[i] && puestos.has(slot)) salida.push({ codigo: String(imagenesCatalogo[i]) });
  });
  return salida;
}

/**
 * ¿La imagen del CATALOGO que Jev eligio muestra de verdad lo que dice esta escena? Una sola
 * candidata: se acepta solo si llega al umbral. Devuelve el motivo para dejarlo en el parte.
 */
export async function verificarDelCatalogo(o: {
  escena: EscenaParaImagenes; indiceHueco: number; archivo: string; titulo: string; descripcion: string; ffmpeg: string;
  verificar: (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;
  /** Para pruebas: sustituye la preparacion de la miniatura con ffmpeg. */
  miniatura?: (archivo: string) => Promise<string | null>;
}): Promise<{ acepta: boolean; encaja: number | null; ve: string; motivo: string }> {
  const dataUrl = await (o.miniatura ?? ((f: string) => miniaturaLocal(f, o.ffmpeg)))(o.archivo);
  if (!dataUrl) return { acepta: false, encaja: null, ve: '', motivo: 'no se pudo preparar la miniatura del catálogo para mirarla' };
  const consulta = o.escena.imageSearch?.queries?.[0] || o.escena.searchQueries[0] || '';
  const r = await verificadorSeguro(o.verificar)({
    necesidad: { ...necesidadDeHueco(o.escena, o.indiceHueco), consulta },
    candidatas: [{ id: 'c1', titulo: o.titulo, descripcion: o.descripcion, fuente: 'catalogo', dataUrl }],
  });
  const v = r.veredictos[0];
  return { acepta: v.encaja >= UMBRAL_ENCAJE, encaja: v.encaja, ve: v.ve, motivo: v.encaja >= UMBRAL_ENCAJE ? '' : (v.problema || r.motivo || 'no muestra lo que dice la frase') };
}

