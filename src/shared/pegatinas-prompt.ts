/**
 * PEGATINAS (fase 5 de docs/ESTILO-VIDEOS-CORTOS.md): QUÉ IMAGEN VA ENCIMA DE CADA CLIP DEL ORIGINAL.
 *
 * La regla de John (11-11-2026): «las imágenes deben buscarse en base a cada clip, y cada clip nombra
 * algo relevante; se busca en base a eso y también en base al tema central». Así que se pide UNA vez
 * por vídeo, con el guion entero delante (para saber el tema) y la lista de clips (para que cada imagen
 * siga lo que se dice en ESE momento).
 *
 * Por qué una sola llamada y no una por clip: el tema central y sus personas/lugares/cosas solo se ven
 * leyendo todo el guion, y así además el modelo puede repartir las imágenes sin repetir la misma en
 * clips seguidos.
 *
 * Las consultas van en INGLÉS (los bancos y Wikimedia responden mucho mejor) y piden UN SUJETO CLARO:
 * medido con rembg el 11-11-2026, una persona, una figura o un objeto se recortan bien; un cuadro, un
 * mapa, un documento o una escena amplia salen rotos.
 */

export type TipoPegatina = 'foto' | 'icono'

export interface ClipParaPegatina {
  /** Índice del clip (el de la escena en la voz). */
  i: number
  /** Lo que se oye mientras se ve este clip. */
  texto: string
}

export interface ElementoDelTema {
  nombre: string
  tipo: string
  consulta: string
}

export interface PegatinaElegida {
  i: number
  /** Lo concreto que nombra el clip ('' si no nombra nada). */
  nombra: string
  /** Qué se ve, en una frase. */
  imagen: string
  tipo: TipoPegatina
  /** Para foto: la búsqueda en inglés, de 2 a 6 palabras, con un sujeto claro. */
  consulta: string
  /** Para icono: un nombre de icono de lucide (p. ej. `banknote`, `scale`, `shield`). */
  icono: string
}

export interface PlanPegatinas {
  tema: string
  elementos: ElementoDelTema[]
  clips: PegatinaElegida[]
}

export function promptPegatinas (guion: string, clips: readonly ClipParaPegatina[]): string {
  const lista = clips.map(c => `${c.i}: «${c.texto.replace(/\s+/g, ' ').trim()}»`).join('\n')
  return [
    'Eres el editor gráfico de un vídeo corto. Encima del vídeo original van a aparecer imágenes recortadas (sin fondo) que acompañan lo que dice la voz.',
    'Lee el GUION entero para entender el TEMA CENTRAL, y después elige UNA imagen para cada CLIP de la lista.',
    '',
    'PASO 1 · EL TEMA CENTRAL: en una frase, de qué trata el vídeo. Y sus ELEMENTOS: las personas, lugares, organizaciones y cosas concretas del tema (por ejemplo, en un vídeo sobre deportaciones con Trump: Donald Trump, la Casa Blanca, agentes de ICE, la frontera). Solo los que salen o se deducen claramente del guion; nunca inventes personas.',
    '',
    'PASO 2 · UNA IMAGEN POR CLIP. Cada imagen sigue lo que se dice EN ESE CLIP, pero siempre dentro del tema central:',
    '- Si el clip nombra algo concreto (una persona, un lugar, una organización, un objeto), la imagen es ESO. En la consulta, el nombre propio exacto.',
    '- Si el clip no nombra nada concreto (una frase de paso como «pero la realidad es otra»), la imagen es el elemento del tema MÁS RELACIONADO con lo que se dice ahí. Nunca una idea suelta que no sea del tema.',
    '- La imagen tiene que encajar a la vez con lo que se dice y con el tema. Por ejemplo, «el dinero ya está aprobado» en un vídeo sobre la frontera: billetes de dólar o el Capitolio, no una hucha.',
    // SIEMPRE FOTO (11-11-2026): en la prueba completa el modelo pidió «icono» en 2 de 15 clips («dura solo tres o
    // cuatro horas», «demasiado poco») y, como los iconos no existen aún, se quedaron sin imagen.
    '- tipo SIEMPRE "foto" (el campo icono va vacío). Para una cifra, un tiempo o una idea abstracta, el OBJETO real que la representa dentro del tema: un reloj para «tres horas», un calendario para una fecha, una balanza para una comparación, billetes para dinero.',
    '- La consulta, EN INGLÉS, de 2 a 6 palabras, con UN SOLO SUJETO CLARO que se pueda recortar y que salga ENTERO: una persona con su cara (de cuerpo entero o de medio cuerpo), un edificio, un objeto completo. Nada de escenas amplias, mapas, cuadros, documentos, texto, ni ropa o uniformes sin persona.',
    '- Una imagen de APOYO de lo que ya se ve en el vídeo también vale (si el vídeo enseña una nevera, una nevera; si enseña dinero, billetes).',
    '- No pongas la MISMA imagen en dos clips seguidos: alterna entre los elementos del tema. Una persona puede volver a salir más adelante.',
    '',
    'Responde SOLO con JSON, con esta forma exacta:',
    '{"tema": "…", "elementos": [{"nombre": "…", "tipo": "persona|lugar|organizacion|cosa", "consulta": "… (inglés)"}], "clips": [{"i": 0, "nombra": "… o vacío", "imagen": "qué se ve, en español", "tipo": "foto|icono", "consulta": "… (inglés, vacío si icono)", "icono": "nombre lucide o vacío"}]}',
    '',
    'GUION:',
    guion.trim(),
    '',
    'CLIPS (índice: lo que se oye):',
    lista,
  ].join('\n')
}

// ── EL VERIFICADOR CON VISIÓN Y EL SITIO (11-11-2026) ─────────────────────────────────────────
//
// La primera prueba (vídeo de los inmigrantes) dio 4 buenas de 9 con solo la regla del recorte: un
// letrero con texto, un brazo en vez de una cámara corporal, el Capitolio encima de un Capitolio ya
// dibujado y un policía tapando el dibujo del centro. John: «ese brazo no tiene que ver nada»; el
// policía «debe quedar donde no tape las cosas, al lado, que se mire». Así que la pegatina se mira
// JUNTO AL FOTOGRAMA real del clip, y en la misma llamada se elige la zona libre.

/**
 * Las zonas donde puede ir una pegatina, en un cuadro de 1080 x 1920. Están dentro de los márgenes
 * de TikTok, Instagram y Facebook (x 50-890, sin la columna de botones de la derecha; desde y 200,
 * debajo de la cabecera) y paran en y 1350 para no pisar los subtítulos (centro en el 78 % del alto).
 * Dos columnas y tres filas. Primero los lados (John), así que el orden de preferencia es ese.
 */
export interface Zona { id: number; nombre: string; x: number; y: number; w: number; h: number }
export interface Cuadro { w: number; h: number }

/**
 * EN CUALQUIER FORMATO (John, 12-11-2026: «no solo en vídeos verticales… debe aparecer siempre en cualquier
 * formato»). El cuadro es el del export a 1080p (`dimensionesDeExport` en index.ts) y sigue su misma regla:
 * vertical si dice vertical o 9:16, cuadrado si dice square o 1:1, y si no, horizontal (también si no dice nada).
 */
export function cuadroDeFormato (formato: unknown): Cuadro {
  const f = String(formato ?? '')
  if (/vertical|9:16/.test(f)) return { w: 1080, h: 1920 }
  if (/square|1:1/.test(f)) return { w: 1080, h: 1080 }
  return { w: 1920, h: 1080 }
}
export const CUADRO_VERTICAL: Cuadro = { w: 1080, h: 1920 }

/**
 * Las 6 zonas de un cuadro. Vertical: 2 columnas y 3 filas, dentro de los márgenes de TikTok, Instagram y
 * Facebook (las de siempre). Horizontal y cuadrado: 3 columnas y 2 filas, con un margen alrededor y parando
 * por encima de los subtítulos (que van abajo, en el último 20 % del alto).
 */
export function zonasPara (cuadro: Cuadro): Zona[] {
  if (cuadro.h > cuadro.w) {
    const X0 = 50, X1 = 890, Y0 = 200, Y1 = 1350
    const AW = (X1 - X0) / 2, AH = (Y1 - Y0) / 3
    return [
      { id: 1, nombre: 'arriba a la izquierda' }, { id: 2, nombre: 'arriba a la derecha' },
      { id: 3, nombre: 'en medio a la izquierda' }, { id: 4, nombre: 'en medio a la derecha' },
      { id: 5, nombre: 'abajo a la izquierda' }, { id: 6, nombre: 'abajo a la derecha' },
    ].map((z, k) => ({ ...z, x: X0 + (k % 2) * AW, y: Y0 + Math.floor(k / 2) * AH, w: AW, h: AH }))
  }
  const X0 = Math.round(cuadro.w * 0.04), X1 = cuadro.w - X0
  const Y0 = Math.round(cuadro.h * 0.06), Y1 = Math.round(cuadro.h * 0.78)
  const AW = (X1 - X0) / 3, AH = (Y1 - Y0) / 2
  return [
    { id: 1, nombre: 'arriba a la izquierda' }, { id: 2, nombre: 'arriba en el centro' }, { id: 3, nombre: 'arriba a la derecha' },
    { id: 4, nombre: 'abajo a la izquierda' }, { id: 5, nombre: 'abajo en el centro' }, { id: 6, nombre: 'abajo a la derecha' },
  ].map((z, k) => ({ ...z, x: Math.round(X0 + (k % 3) * AW), y: Math.round(Y0 + Math.floor(k / 3) * AH), w: Math.round(AW), h: Math.round(AH) }))
}
/** Preferencia cuando varias están libres: los LADOS primero (John), el centro lo último. */
export function preferenciaZonas (cuadro: Cuadro): number[] {
  return cuadro.h > cuadro.w ? [3, 4, 1, 2, 5, 6] : [1, 3, 4, 6, 2, 5]
}
/** Las de vertical, como antes (las usan los tests y quien no pase cuadro). */
export const ZONAS: readonly Zona[] = zonasPara(CUADRO_VERTICAL)
export const PREFERENCIA_ZONAS = preferenciaZonas(CUADRO_VERTICAL)

/**
 * EL TAMAÑO VA POR SUPERFICIE, NO POR ANCHO: una imagen ancha (unos billetes) a un 40 % de ancho
 * salía diminuta. Se busca el 9 % del cuadro, sin salirse de la zona (con un margen).
 */
export const SUPERFICIE_PEGATINA = 0.09
export function tamanoPegatina (ancho: number, alto: number, zona: Zona, cuadro = { w: 1080, h: 1920 }, superficie = SUPERFICIE_PEGATINA): { w: number; h: number } {
  const r = ancho > 0 && alto > 0 ? ancho / alto : 1
  const area = superficie * cuadro.w * cuadro.h
  let w = Math.sqrt(area * r), h = w / r
  const maxW = zona.w * 0.95, maxH = zona.h * 0.95
  const k = Math.min(1, maxW / w, maxH / h)
  return { w: Math.round(w * k), h: Math.round(h * k) }
}

export function promptVerificarPegatina (o: { texto: string; tema: string; imagen: string; candidatas: readonly string[] }): string {
  return [
    'Te paso primero un FOTOGRAMA de un vídeo, dividido en 6 zonas numeradas, y después ' + o.candidatas.length + ' imágenes recortadas (sin fondo), llamadas ' + o.candidatas.join(', ') + '.',
    `Una de esas imágenes va a aparecer ENCIMA del vídeo mientras la voz dice: «${o.texto}».`,
    `El tema del vídeo: ${o.tema}`,
    `Lo que se pidió: ${o.imagen}`,
    '',
    'Para CADA imagen, di:',
    '- "muestra": qué se ve de verdad, en pocas palabras.',
    '- "es_lo_pedido": true si muestra lo pedido (o algo claramente del tema que encaja con la frase). Un trozo de cuerpo suelto, un objeto distinto o un dibujo que no se entiende es false.',
    '- "completa": true SOLO si el sujeto se ve ENTERO y se entiende solo: una persona con su cabeza y su cara, un objeto sin cortar por ningún borde. Es false un uniforme o una ropa sin persona dentro, un cuerpo sin cabeza, un brazo o una mano sueltos, medio objeto cortado por el borde, o un recorte con agujeros o trozos de fondo pegados.',
    '- "solo_texto": true si es sobre todo letras o un logotipo de texto.',
    '- "repite": true si eso mismo ya se ve dibujado en el fotograma. NO es malo: una imagen de apoyo de lo mismo (una nevera pequeña junto a la nevera dibujada, más billetes donde ya hay dinero) vale. Solo es informativo.',
    '- "nota": de 0 a 10, lo bien que acompaña a la frase dentro del tema.',
    '',
    'Y del FOTOGRAMA:',
    '- "zonas_libres": las zonas donde una imagen NO taparía nada importante (ni texto, ni la figura o el dibujo principal, ni personas). Si ninguna está libre, lista vacía.',
    '- "mejor_zona": si ninguna está libre del todo, la zona donde la imagen taparía LO MENOS importante (un borde, el fondo, un trozo de ropa). NUNCA una zona con texto ni con una cara. Si todas tienen texto o caras, 0.',
    '',
    'Dentro de los textos NO uses comillas dobles (si una imagen tiene un letrero, escríbelo con «»).',
    'Responde SOLO con JSON: {"candidatas": [{"id": "A", "muestra": "…", "es_lo_pedido": true, "completa": true, "solo_texto": false, "repite": false, "nota": 8}], "zonas_libres": [3, 4], "mejor_zona": 3}',
  ].join('\n')
}

export interface VeredictoPegatina { id: string; muestra: string; es_lo_pedido: boolean; completa: boolean; solo_texto: boolean; repite: boolean; nota: number }
export function leerVerificacion (crudo: string, ids: readonly string[], zonas: readonly Zona[] = ZONAS): { candidatas: VeredictoPegatina[]; zonasLibres: number[]; mejorZona: number } | null {
  const m = /\{[\s\S]*\}/.exec(String(crudo || ''))
  if (!m) return null
  let o: any
  // MEDIDO el 11-11-2026: el clip con letreros («PROTECT IMMIGRANTS») no se leía nunca, porque el modelo
  // copiaba las comillas del letrero dentro de "muestra" y el JSON quedaba roto. Si pasa, se cambian las
  // comillas de DENTRO de un texto por «» (las que no van pegadas a : , { [ ni a otra comilla).
  try { o = JSON.parse(m[0]) } catch {
    const arreglado = m[0].replace(/[“”]/g, '"').replace(/(?<=[^\s:,{[]\s*)"(?=[^\s:,}\]])/g, '«').replace(/(?<=[^\s"«])"(?=\s+[^\s:,}\]])/g, '»')
    try { o = JSON.parse(arreglado) } catch { return null }
  }
  const candidatas = (Array.isArray(o.candidatas) ? o.candidatas : [])
    .filter((c: any) => ids.includes(String(c?.id)))
    .map((c: any) => ({ id: String(c.id), muestra: String(c.muestra || '').slice(0, 120), es_lo_pedido: c.es_lo_pedido === true,
      completa: c.completa === true, solo_texto: c.solo_texto === true, repite: c.repite === true, nota: Math.max(0, Math.min(10, Number(c.nota) || 0)) }))
  const zonasLibres = (Array.isArray(o.zonas_libres) ? o.zonas_libres : []).map(Number).filter((z: number) => zonas.some(x => x.id === z))
  const mejorZona = zonas.some(x => x.id === Number(o.mejor_zona)) ? Number(o.mejor_zona) : 0
  return { candidatas, zonasLibres, mejorZona }
}

/**
 * La que vale: lo pedido, sin ser texto, sin repetir lo que ya se ve, y con nota de 7 o más. La de más nota.
 * El sitio: una zona libre (por preferencia) o, si no hay, la que menos tapa; en ese caso la pegatina sale más
 * pequeña (`apretada`). MEDIDO el 11-11-2026: con solo zonas libres, 5 de 9 clips se quedaban sin imagen,
 * porque los vídeos de John llenan el cuadro de dibujo.
 */
export const NOTA_MINIMA_PEGATINA = 7
export const SUPERFICIE_APRETADA = 0.06
// John (11-11-2026), al ver un uniforme sin persona: «la imagen está incompleta, debes crear un verificador
// de la imagen». Y al ver que se descartaban la nevera y los billetes por repetir el dibujo: son imágenes
// de APOYO y valen. Así que `completa` manda y `repite` ya no descarta.
export function elegirPegatina (v: { candidatas: VeredictoPegatina[]; zonasLibres: number[]; mejorZona?: number }, preferencia: readonly number[] = PREFERENCIA_ZONAS): { id: string; zona: number; apretada: boolean } | null {
  const buena = v.candidatas.filter(c => c.es_lo_pedido && c.completa && !c.solo_texto && c.nota >= NOTA_MINIMA_PEGATINA)
    .sort((a, b) => b.nota - a.nota)[0]
  const libre = preferencia.find(z => v.zonasLibres.includes(z))
  const zona = libre || v.mejorZona || 0
  return buena && zona ? { id: buena.id, zona, apretada: !libre } : null
}

/** Lo que devuelve el modelo, limpio: un clip por cada pedido, en su orden; lo que falte o venga raro, fuera. */
export function leerPlanPegatinas (crudo: unknown, clips: readonly ClipParaPegatina[]): PlanPegatinas {
  const o = crudo && typeof crudo === 'object' ? crudo as any : {}
  const txt = (v: unknown, n = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
  const porIndice = new Map<number, any>()
  for (const c of Array.isArray(o.clips) ? o.clips : []) if (Number.isInteger(c?.i)) porIndice.set(c.i, c)
  return {
    tema: txt(o.tema, 300),
    elementos: (Array.isArray(o.elementos) ? o.elementos : []).slice(0, 20)
      .map((e: any) => ({ nombre: txt(e?.nombre, 80), tipo: txt(e?.tipo, 20), consulta: txt(e?.consulta, 80) }))
      .filter((e: ElementoDelTema) => e.nombre),
    clips: clips.flatMap(c => {
      const x = porIndice.get(c.i)
      if (!x) return []
      const tipo: TipoPegatina = x.tipo === 'icono' && txt(x.icono, 40) ? 'icono' : 'foto'
      const consulta = txt(x.consulta, 80)
      if (tipo === 'foto' && !consulta) return []
      return [{ i: c.i, nombra: txt(x.nombra, 80), imagen: txt(x.imagen, 160), tipo, consulta: tipo === 'foto' ? consulta : '',
        icono: tipo === 'icono' ? txt(x.icono, 40).toLowerCase() : '' }]
    }),
  }
}
