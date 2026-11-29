/**
 * LOS TIPOS DE LOS ESTILOS NARRATIVOS. Aqui y no en `main/estilos.ts` porque los usan los dos
 * lados: el backend que crea la ficha y la pantalla de Crear IA que la enseña y la corrige.
 */

/**
 * CORTA: sale de vídeos de menos de 3 min (TikTok, Reels, Facebook). LARGA: de vídeos de 3 min o más.
 * Solo dice DE QUÉ VÍDEOS SALE la ficha (y cuánto se mide como gancho al crearla). NO limita la
 * duración del guion: desde el 06-11-2026 (lo pidió John) cualquier ficha vale para cualquier
 * duración, de 30 s a 15 min, y la reescritura la adapta (`bloqueAdaptacion` en prompt-estilo.ts).
 * Las fichas de antes de esto no traen formato: salieron de YouTube con 3 min o más, son largas.
 */
export type FormatoEstilo = 'corto' | 'largo'

export type VideoFuente = {
  url: string; id: string; titulo: string
  segundos: number | null; vistas: number | null; canal?: string
}
export type VideoElegible = VideoFuente & { marcado: boolean; motivo?: string }
export type Medidas = {
  segundos: number; palabras: number; ppm: number; pausasPorMinuto: number
  palabrasPorFrase: number | null; preguntasPorCien: number | null
  /** Ya calculado: la IA no hace bien la cuenta de «% de frases» a «cada cuanto». */
  preguntasPorMinuto: number | null
  segundaPersonaPorCien: number; puntuado: boolean
}
/**
 * LA RECETA: un camino de escritura propio para una ficha, además de su texto. Hoy solo hay una:
 * LEGAL-ACTOS, el estilo «¿Qué pasaría legalmente si…?» (plan v3, 07-11-2026): plan de actos, un
 * delito investigado por acto y el guion escrito con ese plan. Sin receta, la ficha se usa como
 * siempre. La marca John con el interruptor «Plan legal por actos» del editor de la ficha.
 */
export type RecetaEstilo = 'legal-actos'
export type Ficha = {
  forma: { gancho: string; estructura: string; ritmo: string; tono: string; puentes: string; espectador: string; cierre: string }
  puntosFuertes: string[]; temas: string[]; tipoDeInformacion: string[]
  ticsQueNoSeCopian: string[]; bloquePrompt: string
  receta?: RecetaEstilo
  /**
   * EL VÍNCULO (20-11-2026, estilo «Noticia crítica»): el guion compara el tema con un PARALELO real (historia,
   * psicología, filosofía, ciencia). Con esto encendido, la investigación busca además ese paralelo y lo
   * comprueba contra sus páginas, igual que cualquier otro dato. Sin esto, la investigación es la de siempre.
   */
  vinculo?: boolean
}
/** Lo que se puede corregir de una ficha a mano. `receta: null` la quita (por IPC no viaja undefined). */
export type CambiosFicha = Omit<Partial<Ficha>, 'receta'> & { receta?: RecetaEstilo | null }
export type Estilo = {
  version: 1; id: string; nombre: string; canal: string; creado: string; actualizado: string
  videos: Array<VideoFuente & { texto: 'subtitulos' | 'whisper'; medidas: Medidas }>
  medidas: Medidas; ficha: Ficha
  modelo: { proveedor: string; tokensEntrada?: number; tokensSalida?: number }
  avisos: string[]
  formato?: FormatoEstilo
}
export type Progreso = {
  fase: 'lista' | 'texto' | 'ficha' | 'revision' | 'listo' | 'error' | 'cancelado'
  hechos?: number; total?: number; detalle?: string
}
export type ResumenEstilo = { id: string; nombre: string; canal: string; creado: string; actualizado: string; videos: number; formato: FormatoEstilo; receta?: RecetaEstilo }

/**
 * DESDE UNA CARPETA: los vídeos que John bajó, transcritos con Whisper y guardados 5 días para
 * revisarlos y crear la ficha (ver docs/ESTILOS-NARRATIVOS.md). Los vídeos no se copian ni se
 * tocan: se guarda solo el texto, con el tiempo de cada palabra.
 */
export type ArchivoCarpeta = { ruta: string; nombre: string; bytes: number }
export type VideoDeLote = {
  ruta: string; nombre: string; segundos: number | null; palabras: number
  /** El de Whisper ya corregido por la IA o, si John lo corrigió a mano, el suyo. */
  texto: string; corregido: boolean; descartado: boolean; error?: string
  /** Cuántas palabras arregló la corrección automática (0: no se aplicó o no hizo falta). */
  corregidoPorIA: number
}
export type Lote = { id: string; carpeta: string; creado: string; seBorra: string; videos: VideoDeLote[] }
export type ResumenLote = { id: string; carpeta: string; creado: string; seBorra: string; videos: number; validos: number }

/** Fase 2: una pagina leida para el dosier. `deFragmentos`: no se dejo leer y solo hay lo que trajo el buscador. */
export type FuenteDosier = { n: number; url: string; dominio: string; titulo: string; deFragmentos: boolean; usada?: boolean }
/** Un dato, con la cita literal de cada pagina que lo dice. `unaFuente`: solo un sitio lo respalda. */
export type DatoDosier = { dato: string; apoyos: Array<{ fuente: number; cita: string }>; unaFuente: boolean }
export type Dosier = {
  version: 1; tema: string; pais: string; creado: string; busquedas: string[]
  fuentes: FuenteDosier[]; datos: DatoDosier[]; descartados: number; avisos: string[]
  coste: { busquedas: number; paginas: number; proveedor: string; tokensEntrada?: number; tokensSalida?: number }
  /** Los datos elegidos para ESTE guion (fase 4): solo esos llegan al guionista. */
  eleccion?: EleccionDatos
}
/**
 * `n` es el número del dato en `datos` (desde 1). DIRECTO: habla de lo mismo que pasa en el guion.
 * ANALOGÍA: habla de algo parecido; el guion solo puede decir «lo más parecido es…».
 */
export type EleccionDatos = { minutos: number | null; datos: Array<{ n: number; encaje: 'directo' | 'analogia' }>; proveedor?: string }
export type ProgresoInvestigacion = {
  fase: 'busquedas' | 'web' | 'paginas' | 'datos' | 'listo' | 'error'
  hechos?: number; total?: number; detalle?: string
}
