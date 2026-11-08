/**
 * LA FUNCION QUE DIBUJA EL SUBTITULO. UNA SOLA, PARA EL PREVIEW Y PARA EL MP4.
 *
 * Esta es la pieza que hace que lo que John ve en la ventana sea exactamente lo que sale en el
 * archivo. Si el preview y la exportacion dibujaran cada uno por su lado, se desincronizarian al
 * primer ajuste -- es el error que ya costo caro con las plantillas.
 *
 * Trabaja contra un contexto 2D "a secas", descrito aqui como `Ctx2D`: vale el del <canvas> del
 * navegador y vale el de @napi-rs/canvas en el main. No se puede usar `CanvasRenderingContext2D`
 * porque el tsconfig del proceso main no incluye la libreria "DOM".
 *
 * Tres cosas que se midieron el 07-11-2026 y que estan resueltas aqui dentro:
 *  1. Una linea de 5 palabras a 86 px pedia 1180 px de ancho y se salia de un cuadro de 1080.
 *     Por eso `autoajustar` encoge la linea ENTERA de golpe en vez de partir una palabra.
 *  2. Pillow ancla el texto al ascendente y canvas no: con `textBaseline` alto la tinta se va
 *     22 px. Aqui se usa siempre `alphabetic`, que es el unico que cuadra en los dos motores.
 *  3. El hueco entre palabras NO se mide con `measureText(' ')`: sale raquitico en muchas letras.
 */

import type { EstiloSubtitulo, ConfigSubtitulos } from './subtitulos-estilo';
import { estiloEfectivo } from './subtitulos-estilo';
import type { BloqueSubtitulo, PalabraDeBloque } from './subtitulos-bloques';

/** Lo minimo que necesitamos de un contexto 2D. Lo cumplen el del DOM y el de @napi-rs/canvas. */
export type Ctx2D = {
  font: string;
  letterSpacing?: string;
  textBaseline: string;
  textAlign: string;
  lineWidth: number;
  lineJoin: string;
  strokeStyle: string;
  fillStyle: string;
  measureText(texto: string): { width: number };
  strokeText(texto: string, x: number, y: number): void;
  fillText(texto: string, x: number, y: number): void;
};

export type Lienzo = { ancho: number; alto: number };

/** El ancho de referencia de las fichas. A otro tamaño, todo escala por igual. */
const ANCHO_REFERENCIA = 1080;
/** Margen lateral intocable, en % del ancho. Deja sitio a la interfaz de TikTok y Shorts. */
const MARGEN_LATERAL = 0.065;

/** El nombre de familia que hay que pedirle al contexto para cada letra de la ficha. */
export const FAMILIA_CSS: Record<EstiloSubtitulo['fuente'], string> = {
  ArialBlack: '"Arial Black", ArialBlack, Arial, sans-serif',
  NimbusSansBold: 'NimbusSansBold, "Nimbus Sans", Arial, sans-serif',
};

type Pieza = { texto: string; cuerpo: number; ancho: number; fuerte: boolean; dicha: boolean };

function ponerFuente(ctx: Ctx2D, estilo: EstiloSubtitulo, cuerpo: number): void {
  // `letterSpacing` no existe en contextos viejos; si no esta, el texto sale un pelin mas suelto
  // pero no se rompe nada.
  if ('letterSpacing' in ctx) ctx.letterSpacing = (cuerpo * estilo.tracking).toFixed(2) + 'px';
  ctx.font = `${estilo.peso} ${Math.round(cuerpo)}px ${FAMILIA_CSS[estilo.fuente]}`;
}

function medirLinea(
  ctx: Ctx2D, estilo: EstiloSubtitulo, linea: PalabraDeBloque[], escala: number, t: number,
): Pieza[] {
  return linea.map((p) => {
    const cuerpo = estilo.cuerpo * escala * (p.fuerte && estilo.acento ? estilo.crecerFuerte : 1);
    ponerFuente(ctx, estilo, cuerpo);
    // Se MIDE siempre, se pinte o no: asi la palabra que falta ya tiene su hueco reservado y la
    // linea no se mueve cuando aparece. Lo que cambia es solo si se ve.
    const dicha = estilo.aparicion === 'bloque' || t + estilo.adelanto >= p.ini;
    return { texto: p.texto, cuerpo, ancho: ctx.measureText(p.texto).width, fuerte: p.fuerte, dicha };
  });
}

/**
 * Dibuja el bloque que toca en el segundo `t`. Si en ese momento no hay bloque, no dibuja nada
 * y devuelve false (asi quien llama sabe que el cuadro va limpio).
 */
export function dibujarSubtitulo(
  ctx: Ctx2D,
  lienzo: Lienzo,
  config: ConfigSubtitulos,
  bloque: BloqueSubtitulo | null,
  /** El segundo que se esta dibujando. Manda en la aparicion palabra a palabra. */
  t = Number.POSITIVE_INFINITY,
): boolean {
  if (!bloque || !bloque.lineas.length) return false;
  const estilo = estiloEfectivo(config);
  const escala = lienzo.ancho / ANCHO_REFERENCIA;
  const util = lienzo.ancho * (1 - MARGEN_LATERAL * 2);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';

  const alturaLinea = estilo.cuerpo * escala * estilo.interlinea;
  const centroY = (lienzo.alto * config.y) / 100;
  const centroX = (lienzo.ancho * config.x) / 100;

  bloque.lineas.forEach((linea, fila) => {
    if (!linea.length) return;
    const piezas = medirLinea(ctx, estilo, linea, escala, t);
    let hueco = estilo.cuerpo * escala * 0.26;
    let total = piezas.reduce((a, p) => a + p.ancho, 0) + hueco * (piezas.length - 1);

    // AUTOAJUSTE: la linea entera encoge a la vez, para no partir palabras ni romper el ritmo.
    if (total > util) {
      const k = util / total;
      for (const p of piezas) {
        p.cuerpo *= k;
        p.ancho *= k;
      }
      hueco *= k;
      total = util;
    }

    const y = centroY + (fila - (bloque.lineas.length - 1) / 2) * alturaLinea;
    let x = centroX - total / 2;
    // El bloque no se sale por los lados aunque John lo arrastre hasta el borde.
    const minX = lienzo.ancho * MARGEN_LATERAL;
    const maxX = lienzo.ancho - minX - total;
    x = Math.max(minX, Math.min(maxX, x));

    for (const p of piezas) {
      if (!p.dicha) { x += p.ancho + hueco; continue; }
      ponerFuente(ctx, estilo, p.cuerpo);
      if (estilo.contorno > 0) {
        ctx.lineWidth = p.cuerpo * estilo.contorno;
        ctx.strokeStyle = estilo.colorContorno;
        ctx.strokeText(p.texto, x, y);
      }
      ctx.fillStyle = p.fuerte && estilo.acento ? estilo.acento : estilo.color;
      ctx.fillText(p.texto, x, y);
      x += p.ancho + hueco;
    }
  });

  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  return true;
}
