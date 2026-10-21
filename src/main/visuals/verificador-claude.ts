import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import {
  INSTRUCCIONES_VERIFICACION, MAX_CANDIDATAS_POR_LLAMADA, leerVeredictos,
  type VerificacionImagenesInput, type VerificacionImagenesResult,
} from '../../shared/image-verification';

/**
 * EL VERIFICADOR VISUAL, CON CLAUDE.
 *
 * Misma pregunta y mismo contrato que el de ChatGPT (`SiwcRuntime.verifyImages`): se le muestran
 * hasta ocho miniaturas junto a la frase que se oye y puntua cada una de 0 a 10. La decision la
 * sigue calculando Cipher con `leerVeredictos`, que ademas trata la respuesta como dato NO
 * confiable: solo valen los ids que se enviaron.
 *
 * POR QUE EXISTE. El director es UNA llamada por video; esto son ~54 en un video de dos minutos y
 * ~135 en uno de cinco. Es lo que agoto el credito de ChatGPT tres veces seguidas y dejo pasadas de
 * 20 minutos sin terminar. Separar el proveedor de la verificacion del proveedor del director es lo
 * que permite que una cuenta sin saldo no tumbe el trabajo entero.
 *
 * POR QUE UN MODELO MAS PEQUEÑO. "¿Esta imagen muestra lo que dice la frase?" se responde mirando
 * el sujeto y la escena, no el detalle fino; por eso las miniaturas se piden a 500 px. Es trabajo
 * repetitivo y sencillo, al contrario que escribir el guion visual. `CIPHER_CLAUDE_MODELO_VISION`
 * lo cambia sin tocar codigo si alguna vez hace falta mas criterio.
 */
export const MODELO_VISION_POR_DEFECTO = 'claude-haiku-5-5';

/** La forma exacta que se espera de vuelta; `leerVeredictos` la vuelve a comprobar igualmente. */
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
        additionalProperties: false,
      },
    },
  },
  required: ['sceneId', 'veredictos', 'motivo'],
  additionalProperties: false,
} as const;

/** `data:image/jpeg;base64,AAAA` -> las dos piezas que pide el bloque de imagen. */
export function partirDataUrl(dataUrl: string): { media_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string } | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  return m ? { media_type: m[1] as 'image/jpeg' | 'image/png' | 'image/webp', data: m[2] } : null;
}

/**
 * Traduce el fallo al vocabulario que ya entiende `verificadorSeguro`: con esos codigos decide si
 * reintentar una vez o parar la pasada. Sin esto, un credito agotado se trataria como un fallo
 * pasajero y se reintentaria 54 veces.
 */
function codigoDe(error: unknown): string {
  // SE MIRA EL ESTADO, NO LA CLASE. `instanceof` falla en cuanto hay dos copias del SDK en memoria
  // -- un bundle y el paquete, que es justo lo que pasa al empaquetar el proceso principal --, y
  // ahi un credito agotado se habria tratado como fallo pasajero y reintentado en los ~54 huecos.
  const e = error as { status?: unknown; message?: unknown } | null;
  const estado = typeof e?.status === 'number' ? e.status : 0;
  const m = String(e?.message ?? '').toLowerCase();
  if (estado === 401 || estado === 403) return 'AUTH_FAILED';
  if (estado === 429) return 'USAGE_LIMIT';
  if (estado === 404) return 'MODEL_UNAVAILABLE';
  if (estado === 400) {
    // "credit balance is too low" llega como 400, no como 429.
    if (/credit|balance|quota|billing/.test(m)) return 'USAGE_LIMIT';
    if (/image|vision|media_type|unsupported/.test(m)) return 'IMAGE_UNSUPPORTED';
    return 'RESPONSE_INVALID';
  }
  if (estado >= 500) return 'NETWORK';
  return estado ? 'RESPONSE_INVALID' : 'NETWORK';
}

export interface OpcionesVerificadorClaude {
  apiKey?: string;
  modelo?: string;
  /** Para pruebas: sustituye al cliente real. */
  cliente?: Pick<Anthropic['messages'], 'parse'>;
}

/**
 * Devuelve la funcion que espera el resto del sistema. No envuelve en `verificadorSeguro`: de eso
 * se encarga quien la usa, igual que con el verificador de ChatGPT.
 */
export function crearVerificadorClaude(o: OpcionesVerificadorClaude = {}) {
  const apiKey = o.apiKey ?? process.env.ANTHROPIC_API_KEY;
  const modelo = o.modelo || process.env.CIPHER_CLAUDE_MODELO_VISION || MODELO_VISION_POR_DEFECTO;
  if (!o.cliente && !apiKey) throw Object.assign(new Error('Falta ANTHROPIC_API_KEY para verificar las imágenes con Claude.'), { code: 'AUTH_FAILED' });
  const mensajes = o.cliente ?? new Anthropic({ apiKey }).messages;

  return async function verificarConClaude(input: VerificacionImagenesInput): Promise<VerificacionImagenesResult> {
    const comenzado = Date.now();
    const evaluatedAt = new Date().toISOString();
    const { necesidad, candidatas } = input;
    if (!candidatas.length || candidatas.length > MAX_CANDIDATAS_POR_LLAMADA)
      throw Object.assign(new Error('La verificación visual no contiene candidatas válidas.'), { code: 'RESPONSE_INVALID' });

    const contenido: Anthropic.ContentBlockParam[] = [{
      type: 'text',
      text: JSON.stringify({
        sceneId: necesidad.escenaId, frase: necesidad.frase, contextoAntes: necesidad.contextoAntes,
        contextoDespues: necesidad.contextoDespues, intencionDelDirector: necesidad.intencion,
        relacion: necesidad.relacion, consultaUsada: necesidad.consulta,
        ...(necesidad.debeMostrar ? { debeMostrarLiteralmente: necesidad.debeMostrar } : {}),
        idsAPuntuar: candidatas.map(c => c.id),
      }),
    }];
    for (const c of candidatas) {
      const img = partirDataUrl(c.dataUrl);
      if (!img) throw Object.assign(new Error('Una candidata no trae una imagen legible.'), { code: 'RESPONSE_INVALID' });
      contenido.push({ type: 'text', text: `Imagen ${c.id}. Fuente: ${c.fuente}. Título de la fuente (pista, puede ser errónea): ` +
        `${c.titulo || '(sin título)'}.${c.descripcion ? ' Descripción de la fuente: ' + c.descripcion : ''} La siguiente imagen es ${c.id}.` });
      contenido.push({ type: 'image', source: { type: 'base64', media_type: img.media_type, data: img.data } });
    }

    let respuesta: Awaited<ReturnType<typeof mensajes.parse>>;
    try {
      respuesta = await mensajes.parse({
        model: modelo,
        max_tokens: 4000,
        // Puntuar ocho miniaturas no necesita razonar largo, y son decenas de llamadas por video.
        output_config: { effort: 'low', format: jsonSchemaOutputFormat(ESQUEMA) },
        system: INSTRUCCIONES_VERIFICACION,
        messages: [{ role: 'user', content: contenido }],
      });
    } catch (error) {
      throw Object.assign(new Error(error instanceof Error ? error.message : String(error)), { code: codigoDe(error) });
    }

    // ── UNA NEGATIVA NO TUMBA LA PASADA ──────────────────────────────────────────────────────
    //
    // Si el modelo declina juzgar estas imagenes, lo honesto es que el hueco quede VACIO y el
    // video siga: eso es exactamente lo que la regla pide ("mejor ninguna imagen que una
    // equivocada"). Tumbar una pasada de veinte minutos por una tanda seria peor y no mas seguro.
    if (respuesta.stop_reason === 'refusal') {
      return { veredictos: candidatas.map(c => ({ id: c.id, encaja: 0, ve: '', problema: 'el modelo no quiso juzgar esta imagen' })),
        elegida: null, motivo: 'el modelo declinó puntuar estas candidatas; el hueco se queda vacío',
        requestedModelId: modelo, actualModelId: respuesta.model, evaluatedAt, durationMs: Date.now() - comenzado,
        inputTokens: respuesta.usage?.input_tokens, outputTokens: respuesta.usage?.output_tokens };
    }

    const leido = leerVeredictos(candidatas.map(c => c.id), necesidad.escenaId, respuesta.parsed_output);
    return { ...leido, requestedModelId: modelo, actualModelId: respuesta.model,
      providerResponseId: respuesta.id, evaluatedAt, durationMs: Date.now() - comenzado,
      inputTokens: respuesta.usage?.input_tokens, outputTokens: respuesta.usage?.output_tokens,
      totalTokens: (respuesta.usage?.input_tokens ?? 0) + (respuesta.usage?.output_tokens ?? 0) };
  };
}
