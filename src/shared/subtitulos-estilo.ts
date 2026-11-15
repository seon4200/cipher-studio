/**
 * LAS FICHAS DE ESTILO DE LOS SUBTITULOS, Y DE DONDE SALE SU TEXTO.
 *
 * Un estilo de subtitulo NO es codigo: es un puñado de numeros. Todo lo que se puede tocar
 * (letra, cuerpo, color, grosor del borde, cuanto crece la palabra fuerte) vive aqui, en un
 * objeto plano que viaja en `project-state.json` como ya viaja `activeCrop`.
 *
 * Las dos fichas salen de las referencias que eligio John (07-11-2026):
 *   - `limpio`: blanco con borde negro, TODO del mismo color. Es la base.
 *   - `acento`: la misma, y solo las palabras fuertes en rojo y mas grandes.
 * El rojo (#EA0001) y el blanco puro no estan inventados: se midieron pixel a pixel sobre la
 * captura de referencia, y el borde mide el 15 % del cuerpo de letra.
 *
 * Este fichero lo comparten el proceso main y el renderer, asi que NO puede usar tipos del DOM:
 * el tsconfig del main no trae la libreria "DOM".
 */

/** Una palabra con su tiempo, tal y como la deja Whisper con `--word_timestamps True`. */
export type PalabraConTiempo = { word: string; start: number; end: number };

/** Un segmento de transcripcion. `words` es opcional: los proyectos viejos no lo traen. */
export type SegmentoTranscrito = {
  start: number;
  end: number;
  text: string;
  words?: PalabraConTiempo[];
};

/** Que letra usar. La ruta se resuelve en cada proceso; aqui solo viaja el nombre. */
export type FuenteSubtitulo = 'ArialBlack' | 'NimbusSansBold';

export type EstiloSubtitulo = {
  id: 'limpio' | 'acento';
  nombre: string;
  fuente: FuenteSubtitulo;
  /** Peso CSS. Arial Black ya ES negra: pedirle 700 encima no hace nada. */
  peso: number;
  /** Cuerpo de letra en pixeles, referido a un lienzo de 1080 px de ancho. */
  cuerpo: number;
  /** Espaciado entre letras, en tanto por uno del cuerpo. Negativo = apretado. */
  tracking: number;
  /** El color de TODAS las palabras. John pidio que la letra no cambie de color por el tema. */
  color: string;
  /** El color de la palabra fuerte, o null si este estilo no marca ninguna. */
  acento: string | null;
  /** Cuanto crece la palabra fuerte. 1 = no crece. */
  crecerFuerte: number;
  /** Grosor del borde, en tanto por uno del cuerpo. */
  contorno: number;
  colorContorno: string;
  /** Separacion entre lineas, en tanto por uno del cuerpo. */
  interlinea: number;
  /** Cuantas palabras caben en una linea antes de pasar a la siguiente. */
  palabrasPorLinea: number;
  /** Cuantas lineas se enseñan a la vez. */
  lineasALaVez: number;
  /**
   * Como entra el texto. 'palabra' va destapando palabra a palabra al ritmo de la voz y deja
   * las ya dichas en pantalla hasta que cambia la frase; 'bloque' lo enseña entero de golpe.
   * El hueco de cada palabra se reserva DESDE EL PRINCIPIO, asi que la linea no se mueve ni
   * se recentra al crecer: lo unico que cambia es que se ve o no se ve.
   */
  aparicion: 'palabra' | 'bloque';
  /**
   * Segundos que se adelanta cada palabra respecto a cuando Whisper la oyo. Whisper marca el
   * inicio donde ya SUENA la palabra, y a la vista le llega tarde.
   *
   * El numero no es a ojo. Medido sobre 178 palabras de un video real de John: una palabra dura
   * 0,180 s de mediana y habla a 3,75 palabras por segundo; ademas Whisper pega las palabras
   * unas con otras (142 de 177 huecos valen cero). O sea: el adelanto hay que medirlo EN
   * PALABRAS, no en milisegundos sueltos. Los 0,08 s de la primera version eran menos de media
   * palabra -- por eso John dijo que "se siente lento".
   *
   * 0,18 s = una palabra entera por delante. 0,28 s = palabra y media, y ESE es el que John
   * eligio mirando los dos videos seguidos (07-11-2026). Ojo si alguien quiere subirlo mas: a
   * 3,75 palabras por segundo, pasado ese punto el texto se adelanta tanto a la voz que se lee
   * al reves -- primero se ve la palabra y despues se oye.
   */
  adelanto: number;
};

/**
 * Por que 3 palabras por linea y no 5: con 5 por linea y dos lineas entran 10 palabras de golpe,
 * y el autoajuste las encoge tanto que el subtitulo se lee como un parrafo -- se probo el
 * 07-11-2026 sobre un proyecto real y quedaba la mitad de alto que en la referencia de John.
 * Con 3 la linea casi nunca necesita encoger, asi que la letra sale al cuerpo que dice la ficha.
 */

export const ESTILO_LIMPIO: EstiloSubtitulo = {
  id: 'limpio',
  nombre: 'Blanco',
  fuente: 'ArialBlack',
  peso: 400,
  cuerpo: 84,
  tracking: -0.02,
  color: '#FFFFFF',
  acento: null,
  crecerFuerte: 1,
  contorno: 0.15,
  colorContorno: '#0A0A0C',
  interlinea: 1.12,
  palabrasPorLinea: 3,
  lineasALaVez: 2,
  aparicion: 'palabra',
  adelanto: 0.28,
};

export const ESTILO_ACENTO: EstiloSubtitulo = {
  ...ESTILO_LIMPIO,
  id: 'acento',
  nombre: 'Rojo',
  acento: '#EA0001',
  crecerFuerte: 1.35,
};

export const ESTILOS_SUBTITULO: Record<EstiloSubtitulo['id'], EstiloSubtitulo> = {
  limpio: ESTILO_LIMPIO,
  acento: ESTILO_ACENTO,
};

/**
 * Lo que se guarda EN EL PROYECTO. La posicion va en % del cuadro, no en pixeles: asi el bloque
 * cae en el mismo sitio tanto en el preview (que mide lo que mida la ventana) como en el MP4 de
 * 1080x1920. Es exactamente lo que ya hace `activeCrop`.
 */
export type ConfigSubtitulos = {
  activo: boolean;
  estiloId: EstiloSubtitulo['id'];
  /** Si John cambia el color a mano, manda este y no el de la ficha. */
  colorPersonalizado: string | null;
  acentoPersonalizado: string | null;
  /** Centro del bloque, en % del ancho y del alto del cuadro. */
  x: number;
  y: number;
  /**
   * El estilo y la altura los pone el programa solo. En cuanto John toca CUALQUIER mando, esto
   * se apaga y no se vuelve a encender: lo automatico es un punto de partida, no una jaula.
   */
  auto: boolean;
  /**
   * Solo sobre original, stock y clips propios: NUNCA encima de visuales ni de Motion, que ya
   * traen su rotulo (John, 09-11-2026). Opcional para que los proyectos guardados antes carguen
   * igual: ausente cuenta como encendido. Ver `subtitulosSoloSobreVideo` y `subtitulos-tramos.ts`.
   */
  soloSobreVideo?: boolean;
  /** Tamaño de la letra, en % del cuerpo de la ficha. Ausente = 100 (como se veía antes del mando). */
  tamano?: number;
  /**
   * John los apagó A MANO con el interruptor del panel (14-11-2026). Mientras sea true, lo automático
   * no los vuelve a encender aunque haya texto. Ausente = no los ha apagado nadie. Va aparte de
   * `activo` a propósito: `activo` lo escribe el programa, esto sólo lo escribe quien usa la app.
   */
  apagados?: boolean;
};

/**
 * EL TAMAÑO DE LA LETRA, A MANO (13-11-2026). John: «las letras están muy grandes». La ficha dice
 * 84 px y no había dónde cambiarlo. Primero fueron tres botones (grande, mediano, pequeño); al
 * verlos pidió poder agrandarla y achicarla él: «mejor manualmente». Es un porcentaje del cuerpo de
 * la ficha, con tope por los dos lados para que no desaparezca ni se salga del cuadro. Un proyecto
 * guardado antes de esto no trae el campo y se queda en 100, que es como se veía.
 */
export const TAMANO_MINIMO = 40;
export const TAMANO_MAXIMO = 130;
/** El tamaño con el que nacen los vídeos nuevos: el «pequeño» que John eligió sobre la muestra. */
export const TAMANO_DE_NUEVOS = 66;
export function tamanoDeSubtitulos(config: { tamano?: unknown } | null | undefined): number {
  const n = typeof config?.tamano === 'number' ? config.tamano : NaN;
  return Number.isFinite(n) && n > 0 ? Math.max(TAMANO_MINIMO, Math.min(TAMANO_MAXIMO, Math.round(n))) : 100;
}

/** Ausente o true = encendido. Solo un `false` explicito los deja salir encima de todo. */
export function subtitulosSoloSobreVideo(config: Pick<ConfigSubtitulos, 'soloSobreVideo'> | null | undefined): boolean {
  return config?.soloSobreVideo !== false;
}

export const CONFIG_SUBTITULOS_POR_DEFECTO: ConfigSubtitulos = {
  activo: false,
  estiloId: 'limpio',
  colorPersonalizado: null,
  acentoPersonalizado: null,
  x: 50,
  y: 78,
  auto: true,
  soloSobreVideo: true,
  // Los vídeos NUEVOS nacen en pequeño: John los veía muy grandes y eligió ese tamaño sobre una
  // muestra (13-11-2026). Desde ahí lo sube o lo baja con la barra del panel.
  tamano: TAMANO_DE_NUEVOS,
};

/** La ficha efectiva: la del estilo elegido, con los colores que John haya tocado encima. */
export function estiloEfectivo(config: ConfigSubtitulos): EstiloSubtitulo {
  const base = ESTILOS_SUBTITULO[config.estiloId] ?? ESTILO_LIMPIO;
  return {
    ...base,
    cuerpo: Math.round(base.cuerpo * tamanoDeSubtitulos(config) / 100),
    color: config.colorPersonalizado ?? base.color,
    acento: config.acentoPersonalizado ?? base.acento,
  };
}
