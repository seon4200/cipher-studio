import { GoogleGenAI } from '@google/genai';
import {
  INSTRUCCIONES_VERIFICACION, MAX_CANDIDATAS_POR_LLAMADA, leerVeredictos,
  type VerificacionImagenesInput, type VerificacionImagenesResult,
} from '../../shared/image-verification';
import { partirDataUrl } from './verificador-claude';
import { clavesGemini, conClaveGemini } from '../gemini-claves';

/**
 * EL VERIFICADOR VISUAL, CON GEMINI.
 *
 * Misma pregunta y mismo contrato que los de ChatGPT y Claude: se le muestran hasta ocho miniaturas
 * junto a la frase que se oye y puntua cada una de 0 a 10. La decision la sigue calculando Cipher
 * con `leerVeredictos`, que trata la respuesta como dato NO confiable.
 *
 * POR QUE EXISTE. Es el unico camino GRATIS de los tres. El director es una llamada por video, pero
 * esto son ~54 en uno de dos minutos: es la parte que agoto el credito de ChatGPT tres veces, y una
 * cuenta de Claude con saldo cuesta dinero. Los modelos Flash de Gemini aceptan imagenes en el
 * nivel gratuito y su clave no pide tarjeta.
 *
 * DOS COSAS QUE HAY QUE SABER DEL NIVEL GRATUITO:
 *   · Google NO publica los limites por minuto, y aqui se hacen decenas de llamadas seguidas. Por
 *     eso `esperaEntreLlamadas` las espacia y un 429 se reintenta con espera creciente, en vez de
 *     dar la tanda por perdida.
 *   · El contenido enviado puede usarse para mejorar los productos de Google: aqui son las
 *     miniaturas y las frases del guion. En las otras dos fuentes no ocurre.
 */
/**
 * FLASH-LITE, Y NO EL MODELO MAYOR, POR DOS RAZONES MEDIDAS.
 *
 * El limite. `gemini-3.8-flash` da **20 peticiones al dia** en el nivel gratuito, y un video de
 * dos minutos necesita unas 54: no sale ni uno. Flash-Lite responde con holgura.
 *
 * La velocidad, y aqui la sorpresa. Puntuar ocho miniaturas reales:
 *   gemini-3.5-flash-lite   4-6 s   (ChatGPT: 17 s)
 *   gemini-3.6-flash        21 s
 *   gemini-3.8-flash      124-158 s
 * Y no pierde criterio: con las fotos del caso del hacker argentino dio 10 al retrato de Ardita,
 * 4 al documento judicial y 3 a un mazo de juez sobre un portatil. Es la pregunta mas sencilla del
 * sistema -- mirar, no deducir -- y por eso el modelo pequeño la contesta igual de bien y antes.
 */
export const MODELO_VISION_POR_DEFECTO = 'gemini-3.5-flash-lite';

/**
 * HUECO MINIMO ENTRE LLAMADAS, Y POR QUE SE REPARTE ENTRE LAS CUENTAS.
 *
 * El nivel gratuito limita por minuto y no dice cuanto, asi que se deja un hueco. Pero ese hueco
 * se puso cuando habia UNA sola cuenta: el limite es por cuenta, asi que con nueve se puede ir
 * nueve veces mas rapido sin acercarse mas al limite de ninguna. Con una sola clave esto da
 * exactamente los 1.200 ms de siempre.
 *
 * El suelo de 150 ms no es por el limite, es por educacion con el servidor.
 */
const ESPERA_UNA_CUENTA_MS = 1_200;
const ESPERA_MINIMA_MS = 150;
function esperaSegunCuentas(cuantas: number): number {
  return Math.max(ESPERA_MINIMA_MS, Math.round(ESPERA_UNA_CUENTA_MS / Math.max(1, cuantas)));
}
const REINTENTOS_429 = 3;

/**
 * PLAZO POR LLAMADA DE VISION: nunca carga infinita.
 *
 * Estas llamadas no tenian plazo NINGUNO: una colgada dejaba el pase de stock "cargando" para
 * siempre, sin error y sin pista. MEDIDO (simulacion del 22-10-2026, cuentas degradadas): las
 * llamadas que TERMINARON BIEN tardaron de 34 a 122 s -- sanas, 4-6 s --, asi que el plazo va por
 * encima del peor exito visto, no de la media. A los 180 s no se ha cortado jamas una llamada
 * buena; una colgada se declara PROVIDER_BUSY, que no quema la clave, y `verificadorSeguro`
 * reintenta una vez (la rotacion hara que toque OTRA cuenta). Al segundo vencimiento la pasada
 * para con su motivo: a los 6 minutos, no nunca.
 */
export const PLAZO_VISION_MS = 180_000;

/** La promesa, o PROVIDER_BUSY si vence el plazo. Mismo patron que el director. */
async function conPlazoVision<T>(tarea: Promise<T>, ms: number, modelo: string, escena: string): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      tarea,
      new Promise<never>((_, rechazar) => {
        reloj = setTimeout(() => rechazar(Object.assign(
          new Error(`Gemini no respondió en ${Math.round(ms / 1000)} s mirando las imágenes de ${escena} (${modelo}).`),
          { code: 'PROVIDER_BUSY' })), ms);
      }),
    ]);
  } finally { clearTimeout(reloj); }
}

const ESQUEMA = {
  type: 'object',
  properties: {
    sceneId: { type: 'string' },
    motivo: { type: 'string' },
    veredictos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          encaja: { type: 'integer' },
          ve: { type: 'string' },
          problema: { type: 'string' },
        },
        required: ['id', 'encaja', 've', 'problema'],
      },
    },
  },
  required: ['sceneId', 'veredictos', 'motivo'],
};

/** Mismo vocabulario de codigos que los otros verificadores: `verificadorSeguro` decide con ellos. */
function codigoDe(error: unknown): string {
  const e = error as { status?: unknown; code?: unknown; message?: unknown } | null;
  const estado = typeof e?.status === 'number' ? e.status : typeof e?.code === 'number' ? e.code : 0;
  const m = String(e?.message ?? '').toLowerCase();
  if (estado === 401 || estado === 403 || /api key|permission/.test(m)) return 'AUTH_FAILED';
  if (estado === 429 || /quota|rate limit|resource.?exhausted/.test(m)) return 'USAGE_LIMIT';
  if (estado === 404 || /not found|unsupported model/.test(m)) return 'MODEL_UNAVAILABLE';
  if (estado >= 500) return 'NETWORK';
  if (estado === 400) return /image|mime|media/.test(m) ? 'IMAGE_UNSUPPORTED' : 'RESPONSE_INVALID';
  return estado ? 'RESPONSE_INVALID' : 'NETWORK';
}

const dormir = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/**
 * EL FRENO ES DE TODO CIPHER, NO DE CADA VERIFICADOR.
 *
 * Estaba dentro de `crearVerificadorGemini`, asi que cada verificador llevaba su propio reloj. En
 * un montaje con visuales y stock a la vez hay DOS, y cada uno creia tener para si el hueco
 * entero: la presion sobre las mismas cuentas se duplicaba. MEDIDO: el stock hizo 8 clips en
 * 2 min corriendo solo, y 2 clips en 7 min corriendo junto a los visuales.
 *
 * Al ser del modulo, el hueco se respeta aunque haya cinco verificadores vivos.
 */
let ultimaLlamadaGlobal = 0;

export interface OpcionesVerificadorGemini {
  apiKey?: string;
  modelo?: string;
  /** Para pruebas: sustituye al cliente real y quita las esperas. */
  cliente?: { interactions: { create: (p: any) => Promise<any> } };
  esperaMs?: number;
  plazoMs?: number;
  /** Para decir en voz alta que se cambio de cuenta de Gemini. Nunca lleva la clave. */
  avisar?: (mensaje: string) => void;
}

export function crearVerificadorGemini(o: OpcionesVerificadorGemini = {}) {
  const modelo = o.modelo || process.env.CIPHER_GEMINI_MODELO_VISION || MODELO_VISION_POR_DEFECTO;
  // VARIAS CUENTAS: se gasta una y se sigue con la siguiente. Con una sola clave, el dia se para
  // a medias -- sin verificador no hay stock ni imagenes --, y el nivel gratuito no da para 60
  // videos diarios. Ver `gemini-claves.ts`.
  if (!o.cliente && !o.apiKey && !clavesGemini().length)
    throw Object.assign(new Error('Falta GEMINI_API_KEY para verificar las imágenes con Gemini.'), { code: 'AUTH_FAILED' });
  const hacerCliente = (apiKey: string) => o.cliente
    ?? new GoogleGenAI({ apiKey }) as unknown as { interactions: { create: (p: any) => Promise<any> } };
  const esperaMs = o.esperaMs ?? (o.cliente ? 0 : esperaSegunCuentas(clavesGemini().length));
  const plazoMs = o.plazoMs ?? PLAZO_VISION_MS;

  return async function verificarConGemini(input: VerificacionImagenesInput): Promise<VerificacionImagenesResult> {
    const comenzado = Date.now();
    const evaluatedAt = new Date().toISOString();
    const { necesidad, candidatas } = input;
    if (!candidatas.length || candidatas.length > MAX_CANDIDATAS_POR_LLAMADA)
      throw Object.assign(new Error('La verificación visual no contiene candidatas válidas.'), { code: 'RESPONSE_INVALID' });

    const entrada: any[] = [{ type: 'text', text: INSTRUCCIONES_VERIFICACION }, { type: 'text', text: JSON.stringify({
      sceneId: necesidad.escenaId, frase: necesidad.frase, contextoAntes: necesidad.contextoAntes,
      contextoDespues: necesidad.contextoDespues, intencionDelDirector: necesidad.intencion,
      relacion: necesidad.relacion, consultaUsada: necesidad.consulta,
      ...(necesidad.debeMostrar ? { debeMostrarLiteralmente: necesidad.debeMostrar } : {}),
      idsAPuntuar: candidatas.map(c => c.id),
    }) }];
    for (const c of candidatas) {
      const img = partirDataUrl(c.dataUrl);
      if (!img) throw Object.assign(new Error('Una candidata no trae una imagen legible.'), { code: 'RESPONSE_INVALID' });
      entrada.push({ type: 'text', text: `Imagen ${c.id}. Fuente: ${c.fuente}. Título de la fuente (pista, puede ser errónea): ` +
        `${c.titulo || '(sin título)'}.${c.descripcion ? ' Descripción de la fuente: ' + c.descripcion : ''} La siguiente imagen es ${c.id}.` });
      entrada.push({ type: 'image', data: img.data, mime_type: img.media_type });
    }

    // UNA CLAVE A LA VEZ, Y SI SE AGOTA SE SIGUE CON OTRA CUENTA. Dentro de cada clave se
    // reintenta el 429 unas veces (puede ser "vas muy rapido este minuto"); solo si insiste se
    // considera agotada y se pasa a la siguiente.
    const texto = await conClaveGemini({ codigoDe, avisar: o.avisar,
      // Con un cliente inyectado o una clave concreta no hay nada que rotar.
      clavesFijas: o.cliente ? [''] : o.apiKey ? [o.apiKey] : undefined,
      tarea: async apiKey => {
      const cliente = hacerCliente(apiKey);
      for (let intento = 0; ; intento++) {
      // El hueco se mide desde la llamada ANTERIOR, no desde esta: si la escena tardo en preparar
      // las miniaturas, no hay nada que esperar.
      const pendiente = esperaMs - (Date.now() - ultimaLlamadaGlobal);
      if (pendiente > 0) await dormir(pendiente);
      ultimaLlamadaGlobal = Date.now();
      try {
        const r = await conPlazoVision(cliente.interactions.create({ model: modelo, input: entrada,
          // RAZONAR POCO, A PROPOSITO. Los Flash razonan en nivel MEDIO por defecto, y eso para
          // puntuar ocho miniaturas es desproporcionado: MEDIDO con imagenes reales, una llamada
          // tardaba de 124 a 158 s, frente a los 17 s de ChatGPT. "¿Esta imagen muestra lo que dice
          // la frase?" se responde mirando, no deduciendo. (3.8-flash admite low, medium y high.)
          generation_config: { thinking_level: 'low' },
          response_format: { type: 'text', mime_type: 'application/json', schema: ESQUEMA } }),
          plazoMs, modelo, necesidad.escenaId);
        return String(r?.output_text ?? '');
      } catch (error) {
        // El vencimiento del plazo ya viene con su codigo; `codigoDe` lo confundiria con NETWORK.
        const codigo = (error as any)?.code === 'PROVIDER_BUSY' ? 'PROVIDER_BUSY' : codigoDe(error);
        // El limite del nivel gratuito NO es un fallo definitivo: se espera mas y se vuelve a
        // probar. Si insiste, se propaga y `conClaveGemini` cambia de cuenta.
        if (codigo === 'USAGE_LIMIT' && intento < REINTENTOS_429) { await dormir(2_000 * (intento + 1)); continue; }
        throw Object.assign(new Error(error instanceof Error ? error.message : String(error)), { code: codigo });
      }
      }
    } });

    let crudo: unknown;
    try { crudo = JSON.parse(texto); }
    catch { throw Object.assign(new Error('Gemini no devolvió un JSON legible al verificar imágenes.'), { code: 'RESPONSE_INVALID' }); }

    const leido = leerVeredictos(candidatas.map(c => c.id), necesidad.escenaId, crudo);
    return { ...leido, requestedModelId: modelo, actualModelId: modelo, evaluatedAt, durationMs: Date.now() - comenzado };
  };
}
