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
  /** `false` cuando no se sabe si se puede publicar (una imagen suelta de la web). */
  licenciaConocida: boolean;
}

export interface IntentoPeldano {
  consulta: string;
  fuentes: FuenteImagen[];
  candidatas: number;
  verificadas: number;
  mejor?: { id: string; fuente: string; titulo: string; encaja: number; ve: string; problema?: string };
  resultado: 'elegida' | 'ninguna-llega' | 'sin-candidatas' | 'sin-miniaturas' | 'descarga-fallida';
  /** Se abandonó la escalera aquí porque el primer peldaño no se acercó. Ver `SIN_ESPERANZA`. */
  abandonado?: true;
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
/**
 * LA WEB ABIERTA ENTRA CON PRIORIDAD EN TODA BUSQUEDA DE IMAGEN.
 *
 * Aqui estaba `SIN_EMPUJON = {'web'}`, con la nota "la web abierta trae de todo: nunca empuja por
 * delante de un archivo con licencia". Es una regla de DERECHOS, no de calidad, y costaba
 * cobertura justo donde mas falta hace: Wikimedia tiene fotos de personas y lugares FAMOSOS, y de
 * todo lo demas -- alguien que no tiene articulo propio, un objeto corriente, una accion -- la web
 * abierta es la unica fuente que puede traerlo.
 *
 * MEDIDO el 23-10-2026 en un video real: sin empujon y compitiendo a pelo, la web abierta ya era
 * la que mas aportaba, 7 imagenes de 14 -- mas que las otras cuatro fuentes juntas (pexels 4,
 * pixabay 2, wikimedia 1).
 *
 * DECISION DE JOHN: prioridad para la web abierta. El precio es que sus candidatas vienen con
 * `licenciaConocida: false`, y ese dato viaja hasta el clip, que es donde se puede revisar antes
 * de publicar. 0,25 por delante del 0,2 de los archivos: gana, pero no arrasa la afinidad lexica.
 */
const EMPUJON_WEB = 0.25;
/** Plazas maximas de una misma fuente: una que devuelve mucho no se come toda la verificacion. */
const TOPE_POR_FUENTE = 4;

/**
 * Nota del PRIMER peldaño por debajo de la cual no vale la pena seguir subiendo la escalera.
 * La justificacion medida esta en el bucle de `resolverImagen`.
 */
const SIN_ESPERANZA = 3;

/**
 * Lado menor minimo de una imagen para entrar en el video.
 *
 * Estaba en 600 y se decidio sin mirar los huecos. MEDIDO en las plantillas instaladas: el hueco
 * MAS GRANDE es de 700x580 y los demas van de 265x342 a 405x370. Con 400 px, la peor ampliacion
 * posible es 1,45x en ese hueco grande y menos de 1x en todos los demas: no se nota.
 *
 * Y con 600 se perdia lo que mas falta hacia. MEDIDO sobre 143 candidatas reales: los archivos
 * (Wikimedia, NASA, Pexels, Pixabay) pasan el 100% con cualquier umbral porque sirven originales
 * enormes, pero de la web abierta solo pasa el 36% con 600 y el 62% con 400. La foto de Clarin de
 * Julio Ardita mide 720x404: con 600 se descartaba SIENDO LA CORRECTA, por 196 px de alto.
 */
const MIN_LADO = 400;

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
    p: afinidadLexica(c, consulta) - c.posicion * 0.01
      + (c.fuente === 'web' ? EMPUJON_WEB
        : (tipo === 'especifico') === FUENTES_ESPECIFICAS.has(c.fuente) ? 0.2 : 0) }))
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
  const minLado = o.minLado ?? MIN_LADO;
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
    if (!validas.length) {
      intento.resultado = 'ninguna-llega';
      // ── CUANDO EL PRIMER PELDAÑO NI SE ACERCA, NO HAY NADA QUE BUSCAR ──────────────────────
      //
      // Los peldaños siguientes son consultas MAS GENERALES de lo mismo. Si lo que devuelve la
      // consulta mas especifica no se parece en nada a la frase, generalizar no acerca: aleja.
      //
      // MEDIDO sobre 222 huecos de siete pasadas reales, segun la nota del PRIMER peldaño:
      //   1-3/10 → 53 huecos, 0 acabaron con imagen (CERO)     6-7/10 → 65 huecos, 16 con imagen
      //   4-5/10 → 72 huecos, 12 con imagen                    8+/10  → 32 huecos, 29 con imagen
      //
      // Cortar en 3 ahorra el 21% de los peldaños de todas las pasadas y cuesta 2 imagenes de 57
      // (esas dos venian de un primer peldaño SIN candidatas, no de uno flojo). Cortar en 5
      // ahorraria el 46% pero costaria 14 de 57: demasiado para la regla de John.
      //
      // Solo se corta con una nota REAL. "Sin candidatas" o "sin miniaturas" no dicen nada del
      // tema -- puede ser una fuente caida -- y ahi la escalera sigue, que para eso existe.
      if (i === 0 && mejor && mejor.encaja <= SIN_ESPERANZA) {
        intento.abandonado = true;
        d.alProgreso?.(`    la búsqueda más precisa no se acercó (${mejor.encaja}/10): no se insiste con consultas más generales`);
        break;
      }
      continue;
    }
    intento.resultado = 'descarga-fallida';
    for (const v of validas) {
      const c = porId.get(v.id)!;
      const clave = `${c.fuente}:${c.id}`;
      // ── SE RESERVA AL ELEGIRLA, NO AL TERMINAR DE BAJARLA ──────────────────────────────────
      //
      // Se apuntaba en `yaUsadas` DESPUES de la descarga. En serie daba igual; con varias escenas
      // buscando a la vez, dos pueden elegir la misma imagen mientras ninguna ha terminado de
      // bajarla, y el video sale con la misma foto repetida -- justo lo que `yaUsadas` existe para
      // impedir. Se reserva antes, y si la descarga falla se LIBERA para que otra pueda usarla.
      if (d.yaUsadas.has(clave)) continue;
      d.yaUsadas.add(clave);
      try {
        const f = await d.descargar(c);
        if (Math.min(f.width, f.height) < minLado) { d.yaUsadas.delete(clave); continue; }
        intento.resultado = 'elegida';
        return {
          elegida: { fuente: c.fuente, id: c.id, file: f.file, sha256: f.sha, width: f.width, height: f.height, transparente: f.transparente,
            consulta, encaja: v.encaja, ve: v.ve, titulo: c.titulo, pagina: c.pagina, autor: c.autor, licencia: c.licencia,
            licenciaConocida: c.licenciaConocida !== false },
          intentos,
        };
      } catch { d.yaUsadas.delete(clave); /* no se pudo bajar: que otra escena pueda intentarlo */ }
    }
  }
  const mejorGlobal = intentos.flatMap(x => x.mejor ? [x.mejor] : []).sort((a, b) => b.encaja - a.encaja)[0];
  const abandonado = intentos.some(x => x.abandonado);
  return { elegida: null, intentos, motivo: mejorGlobal
    ? `ninguna imagen llegó a ${umbral}/10 (la mejor, ${mejorGlobal.encaja}: ${mejorGlobal.ve}${mejorGlobal.problema ? '; ' + mejorGlobal.problema : ''})`
      + (abandonado ? '; la consulta más precisa no se acercó, así que no se insistió con consultas más generales' : '')
    : 'no se encontraron imágenes que pudieran verificarse' };
}
