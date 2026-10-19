import { fuentesPara, type CandidatoImagen, type FuenteImagen, type OpcionesBusqueda } from './fuentes-imagen';
import {
  MAX_CANDIDATAS_POR_LLAMADA, UMBRAL_ENCAJE,
  type NecesidadVisual, type VerificacionImagenesInput, type VerificacionImagenesResult, type Veredicto,
} from '../../shared/image-verification';

/**
 * EL RESOLUTOR: DE "LO QUE DICE LA FRASE" A UNA IMAGEN QUE DE VERDAD LO MUESTRA.
 *
 * Antes: la primera imagen cuyas etiquetas compartieran palabras con la consulta. Ahora, por cada
 * imagen que hace falta:
 *
 *   1. ESCALERA DE CONSULTAS, de la mas especifica a la mas general. Cada peldaño busca en las
 *      fuentes que mejor conocen ese tipo de cosa (lo especifico: Wikimedia y NASA; lo comun: los
 *      bancos de fotos) y reune hasta 8 candidatas variadas.
 *   2. VERIFICACION VISUAL: un modelo con vision MIRA las candidatas junto a la frase y puntua cada
 *      una de 0 a 10. Se acepta la mejor SOLO si llega a UMBRAL_ENCAJE.
 *   3. Si ninguna llega, se sube al siguiente peldaño. Si se acaba la escalera, NO SE PONE NADA y
 *      se dice por que: una imagen equivocada es peor que ninguna.
 *
 * Todo lo externo (buscar, bajar miniaturas, verificar, descargar) entra por `Dependencias`, asi
 * se prueba sin red y sin ChatGPT, y la logica que decide es la misma que corre en produccion.
 */

export interface PeticionImagen {
  /** Lo que se oye, lo que quiere el director y que sujeto concreto se busca. Sin `consulta`: la pone cada peldaño. */
  necesidad: Omit<NecesidadVisual, 'consulta'>;
  /** De la mas especifica a la mas general (pero verdadera). */
  consultas: readonly string[];
  vertical: boolean;
}

export interface ImagenVerificada {
  fuente: FuenteImagen;
  id: string;
  file: string;
  sha256: string;
  width: number;
  height: number;
  transparente: boolean;
  consulta: string;
  /** 0-10, dada por el verificador. */
  encaja: number;
  /** Lo que el verificador dice que ve. */
  ve: string;
  titulo: string;
  pagina?: string;
  autor?: string;
  licencia?: string;
}

export interface IntentoPeldano {
  consulta: string;
  fuentes: FuenteImagen[];
  candidatas: number;
  verificadas: number;
  mejor?: { id: string; fuente: string; titulo: string; encaja: number; ve: string; problema?: string };
  resultado: 'elegida' | 'ninguna-llega' | 'sin-candidatas' | 'sin-miniaturas' | 'descarga-fallida';
}

export interface ResultadoImagen {
  elegida: ImagenVerificada | null;
  intentos: IntentoPeldano[];
  /** Si no hay imagen: por que, en una frase. */
  motivo?: string;
}

export interface Dependencias {
  buscar: (consulta: string, fuentes: FuenteImagen[], o: OpcionesBusqueda) => Promise<CandidatoImagen[]>;
  /** Devuelve `data:image/...;base64,...` o null si no se pudo. */
  bajarMiniatura: (c: CandidatoImagen) => Promise<string | null>;
  verificar: (input: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;
  /** Descarga la version grande y valida la cabecera. Lanza si falla. */
  descargar: (c: CandidatoImagen) => Promise<{ file: string; sha: string; width: number; height: number; transparente: boolean }>;
  /** `fuente:id` de lo ya usado en este video, para no repetir. */
  yaUsadas: Set<string>;
  alProgreso?: (mensaje: string) => void;
}

export interface OpcionesResolutor {
  maxPeldanos?: number;
  /** Lado menor minimo de la imagen final. */
  minLado?: number;
  umbral?: number;
}

const vocablos = (v: string) => new Set(String(v).normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2));

/** Cuanto se parecen las palabras de la consulta a lo que la fuente dice de la imagen (0..1). Solo ordena. */
export function afinidadLexica(c: CandidatoImagen, consulta: string): number {
  const pedido = [...vocablos(consulta)];
  if (!pedido.length) return 0;
  const texto = vocablos(`${c.titulo} ${c.descripcion} ${c.etiquetas}`);
  const casa = (p: string) => { for (const t of texto) if (t === p || t.startsWith(p) || p.startsWith(t)) return true; return false; };
  return pedido.filter(casa).length / pedido.length;
}

const FUENTES_ESPECIFICAS = new Set<FuenteImagen>(['wikimedia', 'nasa', 'openverse']);
/** Plazas maximas de una misma fuente: una que devuelve mucho no se come toda la verificacion. */
const TOPE_POR_FUENTE = 4;

/**
 * Hasta `max` candidatas para verificar: las que mas se parecen a lo pedido, con un empujon a las
 * fuentes que conocen ese tipo de cosa y un tope por fuente.
 *
 * ANTES SE REPARTIA POR TURNOS entre fuentes, y eso dio la mitad de las plazas a Pexels y Pixabay
 * aunque la otra mitad fuera oro. MEDIDO con consultas reales de un guion sobre el polvo del Sahara:
 * junto a "Saharan Dust over the Atlantic (MODIS)" y "Bodélé Depression" llegaban LOROS (Amazon),
 * un huracan y un hombre en Miami. Los bancos de fotos no dicen "no hay nada": caen a lo generico.
 *
 * La afinidad es la de las palabras de la consulta con lo que la fuente dice de la imagen; aqui solo
 * ORDENA -- decide el verificador, que mira la imagen.
 */
export function seleccionarParaVerificar(candidatas: readonly CandidatoImagen[], consulta: string,
  max = MAX_CANDIDATAS_POR_LLAMADA, tipo: 'especifico' | 'general' = 'especifico'): CandidatoImagen[] {
  const puntuadas = candidatas.map(c => ({ c,
    p: afinidadLexica(c, consulta) + ((tipo === 'especifico') === FUENTES_ESPECIFICAS.has(c.fuente) ? 0.2 : 0) - c.posicion * 0.01 }))
    .sort((a, b) => b.p - a.p);
  const porFuente = new Map<string, number>();
  const salida: CandidatoImagen[] = [];
  for (const { c } of puntuadas) {
    const n = porFuente.get(c.fuente) || 0;
    if (n >= TOPE_POR_FUENTE) continue;
    porFuente.set(c.fuente, n + 1); salida.push(c);
    if (salida.length >= max) break;
  }
  return salida;
}

export async function resolverImagen(p: PeticionImagen, d: Dependencias, o: OpcionesResolutor = {}): Promise<ResultadoImagen> {
  const umbral = o.umbral ?? UMBRAL_ENCAJE;
  const minLado = o.minLado ?? 600;
  const consultas = [...new Set(p.consultas.map(c => c.trim()).filter(Boolean))].slice(0, o.maxPeldanos ?? 4);
  const intentos: IntentoPeldano[] = [];
  if (!consultas.length) return { elegida: null, intentos, motivo: 'la escena no trae consultas de búsqueda' };

  for (const [i, consulta] of consultas.entries()) {
    // Los dos primeros peldaños buscan lo ESPECIFICO; los demas, lo comun pero verdadero.
    const fuentes = fuentesPara(i < 2 ? 'especifico' : 'general');
    d.alProgreso?.(`  buscando "${consulta}" en ${fuentes.join(', ')}`);
    const brutas = await d.buscar(consulta, fuentes, { vertical: p.vertical, alProgreso: d.alProgreso });
    // Sin repetidas (ni de otras escenas ni dentro de esta busqueda).
    const vistas = new Set<string>();
    const nuevas = brutas.filter(c => { const k = `${c.fuente}:${c.id}`; if (d.yaUsadas.has(k) || vistas.has(k)) return false; vistas.add(k); return true; });
    const intento: IntentoPeldano = { consulta, fuentes, candidatas: nuevas.length, verificadas: 0, resultado: 'sin-candidatas' };
    intentos.push(intento);
    if (!nuevas.length) continue;

    // Las miniaturas que no se puedan bajar se descartan: lo que no se puede mirar no se puede verificar.
    const elegibles = seleccionarParaVerificar(nuevas, consulta, MAX_CANDIDATAS_POR_LLAMADA, i < 2 ? 'especifico' : 'general');
    const bajadas = (await Promise.all(elegibles.map(async c => ({ c, dataUrl: await d.bajarMiniatura(c) }))))
      .filter((x): x is { c: CandidatoImagen; dataUrl: string } => !!x.dataUrl);
    if (!bajadas.length) { intento.resultado = 'sin-miniaturas'; continue; }
    const porId = new Map(bajadas.map((x, k) => [`c${k + 1}`, x.c]));
    intento.verificadas = bajadas.length;

    const veredicto = await d.verificar({
      necesidad: { ...p.necesidad, consulta },
      candidatas: bajadas.map((x, k) => ({ id: `c${k + 1}`, titulo: x.c.titulo, descripcion: x.c.descripcion, fuente: x.c.fuente, dataUrl: x.dataUrl })),
    });
    const ordenados = [...veredicto.veredictos].sort((a, b) => b.encaja - a.encaja);
    const mejor: Veredicto | undefined = ordenados[0];
    if (mejor) {
      const c = porId.get(mejor.id)!;
      intento.mejor = { id: c.id, fuente: c.fuente, titulo: c.titulo, encaja: mejor.encaja, ve: mejor.ve, ...(mejor.problema ? { problema: mejor.problema } : {}) };
    }
    d.alProgreso?.(`    mejor: ${mejor ? `${mejor.encaja}/10 — ${mejor.ve}` : 'nada'}`);

    // De las que llegan al umbral, de mejor a peor: si la mejor no se puede bajar o es chica, la siguiente.
    const validas = ordenados.filter(v => v.encaja >= umbral);
    if (!validas.length) { intento.resultado = 'ninguna-llega'; continue; }
    intento.resultado = 'descarga-fallida';
    for (const v of validas) {
      const c = porId.get(v.id)!;
      try {
        const f = await d.descargar(c);
        if (Math.min(f.width, f.height) < minLado) continue;
        d.yaUsadas.add(`${c.fuente}:${c.id}`);
        intento.resultado = 'elegida';
        return {
          elegida: { fuente: c.fuente, id: c.id, file: f.file, sha256: f.sha, width: f.width, height: f.height, transparente: f.transparente,
            consulta, encaja: v.encaja, ve: v.ve, titulo: c.titulo, pagina: c.pagina, autor: c.autor, licencia: c.licencia },
          intentos,
        };
      } catch { /* se prueba la siguiente que tambien llegaba */ }
    }
  }
  const mejorGlobal = intentos.flatMap(x => x.mejor ? [x.mejor] : []).sort((a, b) => b.encaja - a.encaja)[0];
  return { elegida: null, intentos, motivo: mejorGlobal
    ? `ninguna imagen llegó a ${umbral}/10 (la mejor, ${mejorGlobal.encaja}: ${mejorGlobal.ve}${mejorGlobal.problema ? '; ' + mejorGlobal.problema : ''})`
    : 'no se encontraron imágenes que pudieran verificarse' };
}
