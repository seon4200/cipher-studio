/**
 * ESTILOS NARRATIVOS · receta «legal-actos» («¿Qué pasaría legalmente si…?»).
 * Los tipos del PLAN LEGAL POR ESCENAS, compartidos entre el proceso principal (`src/main/plan-legal.ts`, que lo
 * prepara) y la pantalla de Crear con IA. Todo es JSON: el estado entero se guarda en el proyecto.
 *
 * DESDE EL 07-11-2026 SON ESCENAS, NO ACTOS (lo decidió John tras las pruebas): en vez de repartir la película
 * entera en 3 o 4 actos, se eligen las escenas PRINCIPALES donde alguien hace algo por lo que la ley lo podría
 * acusar, 2 en 1 minuto y 3 en 3. Es más rápido (un minuto y medio, no seis) y los guiones salieron mejores.
 * Plan: docs/ESTILOS-NARRATIVOS.md.
 */

/** Por ahora solo vídeos de 1 y 3 minutos (decisión de John, 07-11-2026). */
export type MinutosLegal = 1 | 3

/**
 * EL TEXTO DE ORIGEN EN BLOQUES. Con la transcripción de Whisper, un bloque es ~20 s de vídeo y `seg` es su
 * segundo de inicio; con un guion pegado, 50 palabras y `seg` es null. Las posiciones son NÚMEROS DE BLOQUE
 * (desde 0), nunca minutos que diga el modelo: medido, en un vídeo de 44 minutos puso el robo en el 05:28 y
 * estaba en el 08:24.
 */
export type BloqueFuente = { seg: number | null; texto: string }
export type TextoFuente = { bloques: BloqueFuente[]; tieneTiempos: boolean }

/**
 * La condición que pone la cita de la pena. EXISTENCIA: sin ella no hay delito («solo si hay violencia»).
 * GRADO: solo cambia cuánta pena hay («según el valor de lo robado»).
 */
export type TipoCondicion = 'existencia' | 'grado'
export type Cumple = 'sí' | 'no' | 'no se sabe'

/** Lo que la ley exige y el trozo LITERAL del texto que lo muestra; `comprobada`: la cita está en el texto. */
export type ElementoEscena = { elemento: string; cita: string; comprobada: boolean }

/** Una escena del guion: lo que pasa, de qué se acusaría a quién, y su pena investigada. */
export type EscenaLegal = {
  escena: string
  /** Frase LITERAL del texto donde se cuenta, y su bloque. */
  cita: string
  bloque: number
  delito: string
  acusado: string
  elementos: ElementoEscena[]
  /** La búsqueda para la pena. */
  consulta: string
  /** La pena con sus cifras, comprobadas en su cita, o «cárcel y multa». */
  pena: string
  verificada: boolean
  fuente?: string
  citaPena?: string
  condicion?: string
  condicionTipo?: TipoCondicion
  /** Lo que dijo el fiscal contrario: solo informa, nunca va al guion. */
  fiscal: string
}

/** Un ángulo del guion: la pregunta del gancho y cómo se abre la investigación. Cada versión lleva uno. */
export type AnguloLegal = { gancho: string; supongamos: string }

export type EstadoPlanLegal = {
  version: 2
  minutos: MinutosLegal
  creado: string
  fuente: TextoFuente
  protagonista: string
  /** Bloque donde termina la historia principal (un texto puede contar varias películas). */
  finBloque: number
  /** Las escenas que aguantaron al fiscal contrario, en el orden de la historia. */
  escenas: EscenaLegal[]
  /** Las que tumbó el fiscal, con su motivo. */
  caidas: string[]
  /** Algo que en esta historia parece delito y la ley no castiga, comprobado en el texto, o ''. */
  sorpresa: string
  /** Un ángulo por versión: la versión A usa el primero, la B el segundo. */
  angulos: AnguloLegal[]
  /** Un hecho del final que da la vuelta a la pregunta, comprobado en el texto, o ''. */
  giro: string
  citaGiro: string
  avisos: string[]
  coste: { llamadas: number; proveedores: string[] }
}

export type ProgresoPlanLegal = {
  fase: 'escenas' | 'fiscal' | 'penas' | 'gancho' | 'revisar' | 'listo' | 'error'
  detalle?: string
}
