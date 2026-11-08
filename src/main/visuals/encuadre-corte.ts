/**
 * EL ENCUADRE LLEGA AL CORTE (fase 3 del recorte y el encuadre).
 *
 * Une lo que ya estaba hecho:
 *   · fase 1 (`encuadre-original.ts`): las franjas negras y la marca del canal del original;
 *   · fase 2 (`encuadre-planos.ts`): los planos de cada clip y dónde está lo importante en cada uno;
 * y lo convierte en lo que `cutMedia` entiende: una ventana del original por plano, con el
 * fotograma donde empieza.
 *
 * LAS TRES REGLAS QUE NO SE NEGOCIAN:
 *   1. Un clip sin franjas en el que nadie contestó dónde está lo importante se corta COMO HOY
 *      (sin encuadre). El encuadre solo entra cuando mejora algo.
 *   2. Si algo falla —el análisis, la red, una clave—, se avisa y ese vídeo se corta como hoy.
 *      El montaje nunca se cae por el encuadre.
 *   3. Lo decidido se escribe aparte (`build/local-mix/<id>/encuadre.json`), ni en `plan.json` ni
 *      en `project-state.json`: el autoguardado y la comprobación del export no cambian.
 *
 * Interruptor: `CIPHER_ENCUADRE=0` en el entorno lo apaga entero.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { probe, comprobarEncuadre, type EncuadreDelCorte, type VentanaDelCorte } from '../build/media';
import { BUILD_FPS } from '../../shared/build-plan';
import { analisisDelProyecto, type AnalisisOriginal, type Rect } from './encuadre-original';
import { encuadreDelProyecto, proporcionDe, ventanaDelPlano, type Eje, type EncuadreClip, type FuentePunto, type OpcionesEncuadre } from './encuadre-planos';

/** Lo que el montaje sabe de cada corte; solo interesan los del original. */
export interface CorteParaEncuadrar {
  clipId: string;
  fichero: string;
  /** El segundo que se le pedirá a `cutMedia`. */
  desde: number;
  frames: number;
  category: string;
}

/** Lo que queda en `encuadre.json`, para la pantalla de la fase 4 y para reconstruir una decisión. */
export interface DetalleClip {
  clipId: string;
  desde: number;
  frames: number;
  /** `null` = se corta como hoy, y `motivo` dice por qué. */
  ventanas: VentanaDelCorte[] | null;
  motivo: string;
  /** Cuánto se amplió el clip para que no se vea la marca (0 = nada; 0,2 = un 20 %). */
  ampliado: number;
  planos: { desde: number; hasta: number; punto: number; fuente: FuentePunto; ve?: string }[];
}

/** Tope de todo el encuadre de un montaje: pasado, se corta como hoy. Medido: 15 planos, 6-41 s. */
const TOPE_MS = 5 * 60_000;

const par = (v: number) => v - (v % 2);

/**
 * LO QUE TIENE QUE MOVERSE LA VENTANA ENTRE DOS PLANOS PARA QUE MEREZCA LA PENA MOVERLA: un 20 % de
 * su ancho (unos 100 px en un original de 1920 a vertical).
 *
 * Medido en el montaje del enlace (8-11): FFmpeg partió una toma continua en dos (un destello) y
 * Gemini contestó 63 y 65. La ventana saltaba 58 px a mitad de la toma, y en vertical eso es un
 * tirón que se ve. Gemini varía ±5 puntos de una llamada a otra (~96 px), así que un cambio menor
 * que eso es ruido: la ventana se queda donde estaba. En un corte de plano de verdad tampoco
 * importa: lo importante sigue dentro, a menos de un 20 % del centro.
 */
const MOVIMIENTO_MINIMO = 0.2;

const solapa = (a: Rect, b: Rect | null | undefined) => !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// ── LA MARCA NO SE VE NUNCA ──────────────────────────────────────────────────────────────────
//
// REGLA DE JOHN (8-11-2026): "se amplía o se recorta con crop para que no tenga marca, porque es
// problema; eso debería ser regla". Antes mandaba lo importante: si estaba debajo de la marca, la
// ventana se quedaba y la marca salía. Medido en el montaje del enlace: 1 plano de 45 (el 22a,
// Gemini dijo 87 con el maletero hacia el 65) enseñaba «AHORA VEREMOS», y hoy, al centro, no.
//
// Ahora, si la ventana de algún plano tapa la marca y no puede apartarse sin dejar fuera lo
// importante, el clip se amplía lo justo para que la ventana quepa AL LADO de la marca (entera de
// alto) o ENCIMA/DEBAJO (entera de ancho), la que menos amplíe y deje dentro lo importante. La
// ventana de `crop` mide lo mismo en todo el clip, así que se amplían todos sus planos por igual.
//
// AMPLIAR, NO DIFUMINAR: lo confirmó John después de verlo con el vídeo de Noah (8-11). Ahí la marca
// está pegada arriba (y 4-180) y, al bajar la ventana por debajo, 2 de los 6 clips ampliados
// perdieron la cabeza (el camarero y el chico de la camisa). Difuminarla con `delogo` las conservaba
// y casi no se notaba, y aun así eligió "seguir ampliando". No cambiar a `delogo` sin preguntarle.

/** Lo que tiene que quedar entre lo importante y el borde de la ventana; el mismo 18 % de la fase 2. */
const MARGEN_SUJETO = 0.18;
/** Ampliar más que esto se avisa: la imagen pierde nitidez. */
const AMPLIACION_AVISO = 0.35;

/** La ventana más grande con la proporción de salida que cabe en `zona`, en medidas pares. */
function tamañoEn(zona: Rect, tr: number): { w: number; h: number } {
  if (zona.w / zona.h > tr) { const alto = par(zona.h); return { w: par(Math.floor(alto * tr)), h: alto }; }
  const ancho = par(zona.w);
  return { w: ancho, h: par(Math.floor(ancho / tr)) };
}

/** Los dos trozos del recorte sin la marca: encima o debajo de ella (entero de ancho) y a su lado (entero de alto). */
function huecosSinMarca(base: Rect, m: Rect): Rect[] {
  const x1 = base.x + base.w, y1 = base.y + base.h, mx1 = m.x + m.w, my1 = m.y + m.h;
  const huecos: Rect[] = [];
  if (m.y - base.y >= y1 - my1) huecos.push({ x: base.x, y: base.y, w: base.w, h: Math.min(y1, m.y) - base.y });
  else { const y0 = Math.max(base.y, my1); huecos.push({ x: base.x, y: y0, w: base.w, h: y1 - y0 }); }
  if (m.x - base.x >= x1 - mx1) huecos.push({ x: base.x, y: base.y, w: Math.min(x1, m.x) - base.x, h: base.h });
  else { const x0 = Math.max(base.x, mx1); huecos.push({ x: x0, y: base.y, w: x1 - x0, h: base.h }); }
  return huecos.filter(h => h.w >= 2 && h.h >= 2);
}

const encajar = (v: number, desde: number, hasta: number) => Math.max(desde, Math.min(hasta, Math.round(v)));

/** Una ventana de `tam` dentro de `zona`: centrada en lo importante en su eje, y al centro en el otro. */
function colocar(tam: { w: number; h: number }, zona: Rect, eje: Eje | null, sujeto: number | null): Rect {
  const cx = eje === 'x' && sujeto !== null ? sujeto : zona.x + zona.w / 2;
  const cy = eje === 'y' && sujeto !== null ? sujeto : zona.y + zona.h / 2;
  return { x: encajar(cx - tam.w / 2, zona.x, zona.x + zona.w - tam.w), y: encajar(cy - tam.h / 2, zona.y, zona.y + zona.h - tam.h), w: tam.w, h: tam.h };
}

/** Cuánto le sobra a lo importante hasta el borde más cercano de la ventana (negativo = se sale). */
function holgura(v: Rect, eje: Eje | null, sujeto: number | null): number {
  if (eje === null || sujeto === null) return Infinity;
  return eje === 'x' ? Math.min(sujeto - v.x, v.x + v.w - sujeto) : Math.min(sujeto - v.y, v.y + v.h - sujeto);
}

/**
 * La ventana de `tam` para un plano, sin la marca. Primero donde caería sin ella; si la enseña, en el
 * hueco que deje dentro lo importante (con su margen, o al menos con el que tendría sin la marca) y
 * que menos se aparte. `null` si no hay ninguna (no pasa: un hueco siempre ocupa el eje entero).
 */
function sinMarca(tam: { w: number; h: number }, base: Rect, marca: Rect, eje: Eje | null, sujeto: number | null): Rect | null {
  const libre = colocar(tam, base, eje, sujeto);
  if (!solapa(libre, marca)) return libre;
  const pedido = Math.min(MARGEN_SUJETO * (eje === 'y' ? tam.h : tam.w), holgura(libre, eje, sujeto));
  return huecosSinMarca(base, marca)
    .filter(z => z.w >= tam.w && z.h >= tam.h)
    .map(z => colocar(tam, z, eje, sujeto))
    .filter(v => !solapa(v, marca) && holgura(v, eje, sujeto) >= pedido)
    .sort((a, b) => Math.abs(a.x - libre.x) + Math.abs(a.y - libre.y) - Math.abs(b.x - libre.x) - Math.abs(b.y - libre.y))[0] ?? null;
}

/**
 * De los planos de un clip a las ventanas del corte. Devuelve `null` cuando el clip se tiene que
 * cortar como hoy (regla 1).
 */
export function ventanasDelClip(e: EncuadreClip, analisis: Pick<AnalisisOriginal, 'ancho' | 'alto' | 'franjas' | 'marca'>,
    formato: string, frames: number): { ventanas: VentanaDelCorte[] | null; motivo: string; ampliado: number } {
  const franjas = analisis.franjas.recorte;
  const contestado = e.planos.some(p => p.fuente !== 'centro');
  const recorte: Rect = franjas ?? { x: 0, y: 0, w: analisis.ancho, h: analisis.alto };
  // Las medidas pares las exige h264; `cropdetect` casi siempre las da, pero no se supone.
  const base: Rect = { x: recorte.x, y: recorte.y, w: par(recorte.w), h: par(recorte.h) };
  const marca = analisis.marca?.caja ?? null;
  const eje = e.eje;
  const tr = proporcionDe(formato);
  const sujetoDe = (punto: number) => eje === 'x' ? base.x + punto / 100 * base.w : eje === 'y' ? base.y + punto / 100 * base.h : null;
  // REGLA 1, con la marca: sin franjas y sin respuesta, como hoy... salvo que hoy se vea la marca.
  const hoy = eje ? ventanaDelPlano(50, eje, base, formato, null) : base;
  if (!franjas && !contestado && !solapa(hoy, marca))
    return { ventanas: null, ampliado: 0, motivo: eje ? 'nadie contestó dónde está lo importante: al centro, como hoy' : 'mismo formato, sin franjas ni marca a la vista: como hoy' };

  // La ventana de cada plano como la deja la fase 2 (sin eje, el recorte entero).
  let porPlano: Rect[] = e.planos.map(p => eje ? ventanaDelPlano(p.punto, eje, base, formato, marca) : { ...base });
  let ampliado = 0;
  const avisos: string[] = [];
  if (marca && porPlano.some(v => solapa(v, marca))) {
    // EL TAMAÑO: el más grande que deja fuera la marca en TODOS los planos que la enseñan.
    const normal = { w: porPlano[0].w, h: porPlano[0].h };
    let tam = normal;
    e.planos.forEach((p, i) => {
      if (!solapa(porPlano[i], marca)) return;
      const s = sujetoDe(p.punto);
      const libre = colocar(normal, base, eje, s);
      const pedido = Math.min(MARGEN_SUJETO * (eje === 'y' ? normal.h : normal.w), holgura(libre, eje, s));
      const mejor = huecosSinMarca(base, marca).map(z => {
        const t0 = tamañoEn(z, tr);
        const t = t0.w > normal.w ? normal : t0;
        const v = colocar(t, z, eje, s);
        return !solapa(v, marca) && holgura(v, eje, s) >= Math.min(pedido, MARGEN_SUJETO * (eje === 'y' ? t.h : t.w)) ? t : null;
      }).filter((t): t is { w: number; h: number } => !!t).sort((a, b) => b.w - a.w)[0];
      if (mejor && mejor.w < tam.w) tam = mejor;
    });
    porPlano = e.planos.map((p, i) => sinMarca(tam, base, marca, eje, sujetoDe(p.punto)) ??
      (avisos.push('plano ' + (i + 1) + ': no cabe sin la marca'), colocar(tam, base, eje, sujetoDe(p.punto))));
    ampliado = 1 - tam.w / normal.w;
  }

  const ventanas: VentanaDelCorte[] = [];
  e.planos.forEach((p, i) => {
    const v = porPlano[i];
    // EL PLANO EMPIEZA EN EL FOTOGRAMA DONDE CAE SU CORTE. `fps=30` pone el fotograma de entrada
    // del segundo t en el fotograma de salida round(t × 30), sea cual sea el fps del original.
    const desdeFotograma = i === 0 ? 0 : Math.round(p.desde * BUILD_FPS);
    const anterior = ventanas[ventanas.length - 1];
    // Un plano que cae fuera del clip o en el mismo fotograma que el anterior no tiene ventana propia.
    if (anterior && (desdeFotograma <= anterior.desdeFotograma || desdeFotograma >= frames)) return;
    // Dos planos seguidos con la misma ventana, o casi (ver MOVIMIENTO_MINIMO), son para el corte
    // uno solo. Salvo que la nueva esquive la marca y la de antes no: eso sí merece el salto.
    const lado = eje === 'x' ? v.w : v.h;
    if (anterior && Math.abs(v.x - anterior.x) + Math.abs(v.y - anterior.y) < MOVIMIENTO_MINIMO * lado &&
        solapa(v, marca) === solapa(anterior, marca)) return;
    ventanas.push({ desdeFotograma, x: v.x, y: v.y, w: v.w, h: v.h });
  });
  const quien = [...new Set(e.planos.map(p => p.fuente))].join(' + ');
  const pct = Math.round(ampliado * 100);
  return { ventanas, ampliado, motivo: [franjas ? 'sin franjas' : '', e.planos.length + ' planos, punto de ' + quien,
    pct ? 'ampliado un ' + pct + ' % para que no se vea la marca' : '',
    ampliado > AMPLIACION_AVISO ? 'OJO: mucha ampliación, pierde nitidez' : '', ...avisos].filter(Boolean).join('; ') };
}

/**
 * El encuadre de los clips del original de un montaje. Nunca lanza: lo que no se pueda encuadrar
 * no está en el mapa, y `cutMedia` lo corta como hoy.
 */
export async function encuadrarCortes(proyecto: string, cortes: readonly CorteParaEncuadrar[], formato: string,
    carpetaMontaje: string, o: Partial<OpcionesEncuadre> = {}): Promise<Map<string, EncuadreDelCorte>> {
  const resultado = new Map<string, EncuadreDelCorte>();
  const entorno = o.entorno ?? process.env;
  const avisos: string[] = [];
  const avisar = (m: string) => { avisos.push(m); (o.avisar ?? (x => console.log('[encuadre] ' + x)))(m); };
  if (entorno.CIPHER_ENCUADRE === '0') return resultado;
  const originales = cortes.filter(c => c.category === 'original');
  if (!originales.length) return resultado;

  const comenzado = Date.now();
  const signal = o.signal ? AbortSignal.any([o.signal, AbortSignal.timeout(TOPE_MS)]) : AbortSignal.timeout(TOPE_MS);
  const informe: any = { version: 1, formato, fecha: new Date().toISOString(), videos: [] as any[], avisos };
  for (const fichero of [...new Set(originales.map(c => c.fichero))]) {
    const delVideo = originales.filter(c => c.fichero === fichero);
    try {
      // EL MISMO INICIO QUE USARA `cutMedia`: con el mismo `probe` y el mismo tope al final del
      // video. Si los planos se midieran desde otro segundo, caerian en otro fotograma.
      const meta = await probe(fichero, signal);
      const tramos = delVideo.map(c => ({ c, desde: Math.max(0, Math.min(c.desde, meta.duration - c.frames / BUILD_FPS)) }));
      const analisis = await analisisDelProyecto(proyecto, fichero, signal);
      if (analisis.ancho !== meta.width || analisis.alto !== meta.height)
        throw new Error(`el análisis guardado mide ${analisis.ancho}×${analisis.alto} y el vídeo ${meta.width}×${meta.height}`);
      const r = await encuadreDelProyecto(proyecto, fichero, analisis,
        tramos.map(t => ({ id: t.c.clipId, desde: t.desde, duracion: t.c.frames / BUILD_FPS })),
        { ...o, formato, signal, entorno, avisar });
      const clips: DetalleClip[] = r.clips.map((e, i) => {
        const { c, desde } = tramos[i];
        let { ventanas, motivo, ampliado } = ventanasDelClip(e, analisis, formato, c.frames);
        // LA MISMA COMPROBACION QUE HARA `cutMedia`, AQUI: alli un encuadre rechazado tumbaria el
        // montaje entero ("un recorte que falla tumba el montaje"); aqui solo deja ese clip como hoy.
        if (ventanas) {
          try { comprobarEncuadre({ desde, ventanas }, meta.width, meta.height, c.frames); }
          catch (error: any) { motivo = 'encuadre descartado (' + String(error?.message || error) + '): como hoy'; ventanas = null; avisar(c.clipId + ': ' + motivo); }
        }
        if (ventanas) resultado.set(c.clipId, { desde, ventanas });
        return { clipId: c.clipId, desde, frames: c.frames, ventanas, motivo, ampliado: ventanas ? ampliado : 0,
          planos: e.planos.map(p => ({ desde: p.desde, hasta: p.hasta, punto: p.punto, fuente: p.fuente, ...(p.ve ? { ve: p.ve } : {}) })) };
      });
      informe.videos.push({ fichero, ancho: analisis.ancho, alto: analisis.alto, franjas: analisis.franjas.recorte,
        marca: analisis.marca?.caja ?? null, clips, deCache: r.deCache, ms: r.ms, gasto: r.gasto });
      avisar(`${clips.filter(x => x.ventanas).length} de ${clips.length} clips del original encuadrados` +
        (r.deCache ? ` (${r.deCache} de la caché)` : '') + `, ${((Date.now() - comenzado) / 1000).toFixed(1)} s`);
    } catch (error: any) {
      // REGLA 2: el vídeo entero se corta como hoy. Se quitan los que se hubieran puesto ya.
      for (const c of delVideo) resultado.delete(c.clipId);
      avisar('no se pudo encuadrar ' + path.basename(fichero) + ' (' + String(error?.message || error).slice(0, 200) + '); se corta como hoy');
      informe.videos.push({ fichero, error: String(error?.message || error).slice(0, 500) });
    }
  }
  informe.ms = Date.now() - comenzado;
  try {
    await fs.mkdir(carpetaMontaje, { recursive: true });
    const destino = path.join(carpetaMontaje, 'encuadre.json');
    await fs.writeFile(destino + '.tmp', JSON.stringify(informe, null, 1));
    await fs.rename(destino + '.tmp', destino);
  } catch { /* el informe es para mirar; sin él, el montaje sigue */ }
  return resultado;
}
