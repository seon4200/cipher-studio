/**
 * DE LA TRANSCRIPCION A LOS BLOQUES DE SUBTITULO.
 *
 * El texto NO se vuelve a pedir a nadie: ya esta en el proyecto. Lo unico que hay que hacer es
 * cortarlo en trozos que quepan en pantalla y saber cuando entra y cuando sale cada trozo.
 *
 * CUAL DE LAS DOS TRANSCRIPCIONES: la buena es `newAudioSegments`, la del audio que DE VERDAD
 * suena en el video (la voz generada), y desde el 04-11-2026 lleva el texto literal del guion
 * repartido sobre sus tiempos -- o sea, dice "Sun Tzu" y no "es un chudijo".
 *
 * PERO NO SIEMPRE ESTA. Medido el 07-11-2026 sobre los proyectos del disco: de cuatro, DOS
 * traian `newAudioSegments` vacio (0 segmentos) aunque si tenian `transcriptSegments`. Por eso
 * `elegirFuente` existe: sin ella, esos proyectos exportarian un video sin una sola letra y
 * nadie sabria por que.
 */

import type { SegmentoTranscrito, PalabraConTiempo } from './subtitulos-estilo';

export type PalabraDeBloque = { texto: string; ini: number; fin: number; fuerte: boolean };
export type BloqueSubtitulo = { ini: number; fin: number; lineas: PalabraDeBloque[][] };

export type FuenteDeTexto = {
  segmentos: SegmentoTranscrito[];
  origen: 'voz-generada' | 'transcripcion-original' | 'ninguna';
  /** Por que se eligio esa, para poder enseñarlo en el panel en vez de fallar en silencio. */
  motivo: string;
};

function tienePalabras(segs: SegmentoTranscrito[] | null | undefined): boolean {
  return Array.isArray(segs) && segs.some((s) => Array.isArray(s.words) && s.words.length > 0);
}

/**
 * Decide de donde sale el texto de los subtitulos, y lo dice. Nunca devuelve vacio sin explicar.
 */
export function elegirFuente(
  newAudioSegments: SegmentoTranscrito[] | null | undefined,
  transcriptSegments: SegmentoTranscrito[] | null | undefined,
): FuenteDeTexto {
  if (tienePalabras(newAudioSegments)) {
    return {
      segmentos: newAudioSegments as SegmentoTranscrito[],
      origen: 'voz-generada',
      motivo: 'Tiempos de la voz generada: es la que suena en el video.',
    };
  }
  if (tienePalabras(transcriptSegments)) {
    return {
      segmentos: transcriptSegments as SegmentoTranscrito[],
      origen: 'transcripcion-original',
      motivo: 'La voz generada no trae palabras con tiempo; se usa la transcripcion original.',
    };
  }
  // Ultimo recurso: segmentos sin `words`. Se reparte el tiempo del segmento entre sus palabras.
  const conTexto = (newAudioSegments?.length ? newAudioSegments : transcriptSegments) ?? [];
  if (conTexto.length) {
    return {
      segmentos: conTexto,
      origen: 'transcripcion-original',
      motivo: 'Sin tiempos por palabra: se reparte el tiempo de cada frase entre sus palabras.',
    };
  }
  return { segmentos: [], origen: 'ninguna', motivo: 'Este proyecto todavia no tiene transcripcion.' };
}

/** Solo letras y cifras, en minusculas: para medir, la puntuacion y las tildes estorban. */
function soloLetras(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
}

/**
 * Empareja el texto bueno con los tiempos oidos CONTANDO LETRAS, no palabras.
 *
 * Se construye una regla con las letras de lo que Whisper oyo, cada tramo con su tiempo, y cada
 * palabra del texto bueno se lee en esa regla por la posicion de sus letras. Funciona aunque una
 * palabra se haya partido o juntado, porque los dos textos dicen casi lo mismo: lo que cambia son
 * nueve palabras de doscientas, no el orden ni el contenido.
 */
function emparejarPorLetras(
  trozos: string[],
  oidas: ReadonlyArray<PalabraConTiempo>,
): PalabraConTiempo[] | null {
  const tramos: Array<{ desde: number; hasta: number; ini: number; fin: number }> = [];
  let letrasOidas = 0;
  for (const w of oidas) {
    const n = soloLetras(w.word).length;
    if (!n) continue;
    tramos.push({ desde: letrasOidas, hasta: letrasOidas + n, ini: w.start, fin: w.end });
    letrasOidas += n;
  }
  const letrasTexto = trozos.reduce((a, t) => a + soloLetras(t).length, 0);
  if (!letrasOidas || !letrasTexto || !tramos.length) return null;

  // El tiempo en el que cae la letra numero `pos` de lo oido.
  const tiempoEn = (pos: number): number => {
    for (const t of tramos) {
      if (pos < t.hasta) {
        const dentro = t.hasta > t.desde ? (Math.max(pos, t.desde) - t.desde) / (t.hasta - t.desde) : 0;
        return t.ini + (t.fin - t.ini) * dentro;
      }
    }
    return tramos[tramos.length - 1].fin;
  };

  const escala = letrasOidas / letrasTexto;
  const salida: PalabraConTiempo[] = [];
  let letras = 0;
  for (const texto of trozos) {
    const n = soloLetras(texto).length;
    const ini = tiempoEn(letras * escala);
    const fin = tiempoEn(Math.max(letras + n, letras + 1) * escala);
    salida.push({ word: texto, start: ini, end: Math.max(fin, ini) });
    letras += n;
  }
  return salida;
}

/**
 * Las palabras de un segmento, con su tiempo.
 *
 * EL TEXTO MANDA, LOS TIEMPOS ACOMPAÑAN. `seg.text` es el bueno: es el corregido (o el del
 * guion, en la voz generada). `seg.words` es lo que Whisper OYO, y no se corrige nunca --
 * medido el 07-11-2026 en un proyecto real: 26 de 39 segmentos no coinciden. Si se cogiera el
 * texto de `words`, el subtitulo diria "es un chudijo" donde el guion dice "Sun Tzu".
 *
 * Asi que se parea: las palabras salen de `text` y los tiempos de `words`, uno a uno, SOLO si
 * hay el mismo numero. Si no cuadran, se reparte el tiempo del segmento entre las palabras de
 * `text` por su longitud -- peor, pero nunca pone una palabra que nadie escribio.
 */
function palabrasDelSegmento(seg: SegmentoTranscrito): PalabraConTiempo[] {
  const trozos = String(seg.text ?? '').trim().split(/\s+/).filter(Boolean);
  const oidas = Array.isArray(seg.words)
    ? seg.words.filter((w) => typeof w?.word === 'string' && w.word.trim().length > 0)
    : [];
  if (trozos.length && oidas.length === trozos.length) {
    return trozos.map((texto, i) => ({ word: texto, start: oidas[i].start, end: oidas[i].end }));
  }
  // No cuadran los numeros de palabras. Medido en un proyecto real (4 de 27 segmentos), pasa
  // por DOS motivos y los dos son normales: Whisper parte las cifras ("25 .000" son dos palabras
  // para el y una para el texto), y la correccion junta o separa ("rolas" -> "roba las",
  // "lap" -> "la app"). Antes de esto esos segmentos perdian el tiempo medido y se repartian a
  // ojo. Ahora se emparejan POR LETRAS: los dos textos dicen casi lo mismo, asi que la letra
  // numero N de uno cae practicamente donde la letra N del otro.
  if (trozos.length && oidas.length) {
    const emparejado = emparejarPorLetras(trozos, oidas);
    if (emparejado) return emparejado;
  }
  if (!trozos.length) return [];
  // Reparto proporcional a las letras: una palabra larga se tarda mas en decir que una corta.
  const total = trozos.reduce((a, t) => a + t.length, 0) || 1;
  const dura = Math.max(0, (seg.end ?? 0) - (seg.start ?? 0));
  let t = seg.start ?? 0;
  return trozos.map((texto) => {
    const d = (dura * texto.length) / total;
    const w = { word: texto, start: t, end: t + d };
    t += d;
    return w;
  });
}

/**
 * ¿Es una palabra "fuerte"? Hoy: las cifras, que es justo lo que marca la referencia de John
 * ("golpea a 200"). Deliberadamente NO adivina intensidad por el sentido: eso lo decidira el
 * guion mas adelante, y mientras tanto una regla que se entiende vale mas que una que sorprende.
 */
export function esPalabraFuerte(texto: string): boolean {
  const limpio = texto.replace(/[^\p{L}\p{N}%€$.,]/gu, '');
  if (!limpio) return false;
  return /\d/.test(limpio);
}

/**
 * LAS PALABRAS QUE NO SE MARCAN NUNCA. Artículos, preposiciones, pronombres y auxiliares: son
 * las que más se repiten y no dicen nada. Marcar «de» en rojo no destaca, ensucia.
 */
const VACIAS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'lo', 'al', 'del',
  'de', 'a', 'ante', 'bajo', 'con', 'contra', 'desde', 'en', 'entre', 'hacia', 'hasta',
  'para', 'por', 'segun', 'sin', 'sobre', 'tras', 'durante', 'mediante',
  'y', 'e', 'o', 'u', 'ni', 'que', 'qué', 'como', 'cómo', 'cuando', 'cuándo', 'donde', 'dónde',
  'porque', 'pero', 'aunque', 'si', 'sí', 'no', 'ya', 'mas', 'más', 'muy', 'tan', 'solo', 'sólo',
  'yo', 'tu', 'tú', 'el', 'ella', 'ello', 'nosotros', 'vosotros', 'ellos', 'ellas', 'usted',
  'me', 'te', 'se', 'nos', 'os', 'le', 'les', 'mi', 'mí', 'su', 'sus', 'mis', 'tus', 'nuestro',
  'este', 'esta', 'esto', 'estos', 'estas', 'ese', 'esa', 'eso', 'esos', 'esas', 'aquel',
  'es', 'son', 'era', 'eran', 'fue', 'fueron', 'ser', 'sido', 'soy', 'eres', 'somos',
  'esta', 'está', 'estan', 'están', 'estaba', 'estar', 'estoy',
  'ha', 'han', 'he', 'has', 'hay', 'habia', 'había', 'haber', 'hemos',
  'lo', 'todo', 'toda', 'todos', 'todas', 'algo', 'nada', 'alguien', 'nadie', 'cada', 'otro',
]);

/** Sin tildes y en minúsculas: para comparar, «qué» y «que» son la misma palabra. */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
}

/**
 * MARCA LA PALABRA CLAVE DE CADA BLOQUE, para que el rojo se vea.
 *
 * Antes sólo se marcaban las cifras, y John lo dijo claro el 07-11: «apenas sale». Es verdad y
 * estaba medido — en dos de sus tres vídeos sólo el 1 % de los bloques llevaba una cifra, así
 * que el estilo Rojo se veía igual que el Blanco.
 *
 * La regla: las cifras SIEMPRE van marcadas, y además, si en el bloque no hay ninguna, se marca
 * la palabra con más peso: la más larga de las que no son vacías (artículos, preposiciones,
 * pronombres, auxiliares). Una por bloque y no más: con dos o tres, deja de destacar nada.
 * No hace falta preguntarle a ninguna IA ni cuesta un céntimo.
 */
export function marcarClaves(bloque: BloqueSubtitulo): void {
  const todas = bloque.lineas.flat();
  const cifras = todas.filter((p) => p.fuerte);
  if (cifras.length) return; // ya hay algo marcado: las cifras mandan

  let mejor: PalabraDeBloque | null = null;
  let mejorLargo = 0;
  for (const p of todas) {
    const limpio = normalizar(p.texto);
    if (limpio.length < 4 || VACIAS.has(limpio)) continue;
    if (limpio.length > mejorLargo) { mejor = p; mejorLargo = limpio.length; }
  }
  if (mejor) mejor.fuerte = true;
}

/**
 * Corta las palabras en bloques de una o dos lineas. Un bloque entra cuando empieza su primera
 * palabra y sale cuando acaba la ultima; si el hueco hasta el bloque siguiente es grande, el
 * bloque se queda un poco mas en pantalla en vez de dejar el cuadro pelado y volver de golpe.
 */
export function agruparEnBloques(
  segmentos: SegmentoTranscrito[],
  palabrasPorLinea: number,
  lineasALaVez: number,
): BloqueSubtitulo[] {
  const palabras: PalabraDeBloque[] = [];
  for (const seg of segmentos ?? []) {
    for (const w of palabrasDelSegmento(seg)) {
      const texto = w.word.trim();
      if (texto) palabras.push({ texto, ini: w.start, fin: w.end, fuerte: esPalabraFuerte(texto) });
    }
  }
  const porBloque = Math.max(1, palabrasPorLinea) * Math.max(1, lineasALaVez);
  const bloques: BloqueSubtitulo[] = [];
  let i = 0;
  while (i < palabras.length) {
    // Cortar por puntuacion cuando se pueda: un bloque que acaba en "...comprometer a" se lee
    // mal, y la coma o el punto marcan justo donde la voz respira. Solo se busca en la ultima
    // mitad del bloque, para no dejar bloques ridiculamente cortos.
    let largo = Math.min(porBloque, palabras.length - i);
    const desde = i + Math.ceil(porBloque / 2);
    for (let j = i + largo - 1; j >= desde; j--) {
      if (/[.,;:!?…»"')]$/.test(palabras[j].texto)) {
        largo = j - i + 1;
        break;
      }
    }
    const trozo = palabras.slice(i, i + largo);
    const lineas: PalabraDeBloque[][] = [];
    for (let j = 0; j < trozo.length; j += palabrasPorLinea) lineas.push(trozo.slice(j, j + palabrasPorLinea));
    const bloque = { ini: trozo[0].ini, fin: trozo[trozo.length - 1].fin, lineas };
    marcarClaves(bloque);
    bloques.push(bloque);
    i += largo;
  }
  // Estirar hasta el siguiente, con tope: un bloque no se queda eternamente en un silencio largo.
  const MAX_ESTIRADO = 0.6;
  for (let i = 0; i < bloques.length - 1; i++) {
    const hueco = bloques[i + 1].ini - bloques[i].fin;
    if (hueco > 0) bloques[i].fin += Math.min(hueco, MAX_ESTIRADO);
  }
  return bloques;
}

/** El bloque que toca en el segundo `t`, o null si en ese momento no hay subtitulo. */
export function bloqueEn(bloques: BloqueSubtitulo[], t: number): BloqueSubtitulo | null {
  for (const b of bloques) if (t >= b.ini && t <= b.fin) return b;
  return null;
}
